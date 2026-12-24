import { NextResponse } from 'next/server';
import { generateText, Output } from 'ai';
import { z } from 'zod';
import { getActiveModelConfig } from '@/lib/ai/config';
import { runLocalTurn } from '@/lib/ai/fallback-engine';
import { buildMargaretSystemPrompt } from '@/lib/ai/margaret-prompt';
import {
  MargaretMoodSchema,
  ShowerAgreementSchema,
  StudentToneSchema,
  TurnResponseSchema,
  type ChatMessage,
  type MargaretState,
} from '@/lib/types';

const RequestSchema = z.object({
  message: z.string().min(1).max(2000),
  history: z.array(
    z.object({
      id: z.string(),
      role: z.enum(['student', 'margaret', 'facilitator']),
      text: z.string(),
      timestamp: z.string(),
      tone: StudentToneSchema.optional(),
    })
  ),
  state: z.object({
    comfortLevel: z.number().min(0).max(100),
    trustLevel: z.number().min(0).max(100),
    currentMood: MargaretMoodSchema,
    rememberedFacts: z.array(z.string()),
    showerAgreement: ShowerAgreementSchema,
    safetyPauseActive: z.boolean(),
  }),
  forceLocalDemo: z.boolean().optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = RequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { message, history, state, forceLocalDemo } = parsed.data;
    const config = getActiveModelConfig();

    if (forceLocalDemo || config.engine === 'local-fallback' || !config.model) {
      const turn = runLocalTurn(
        message,
        history as ChatMessage[],
        state as MargaretState
      );
      return NextResponse.json({
        ...turn,
        engine: 'local-fallback',
        model: 'local-rule-engine',
        usage: { inputTokens: 0, outputTokens: 0 },
      });
    }

    const messages = [
      ...history.map((m) => ({
        role: (m.role === 'student' ? 'user' : 'assistant') as
          | 'user'
          | 'assistant',
        content: m.text,
      })),
      { role: 'user' as const, content: message },
    ];

    const result = await generateText({
      model: config.model,
      system: buildMargaretSystemPrompt(state as MargaretState),
      messages,
      output: Output.object({ schema: TurnResponseSchema }),
      ...(config.providerOptions
        ? { providerOptions: config.providerOptions }
        : {}),
    });

    return NextResponse.json({
      ...result.output,
      engine: config.engine,
      model: config.modelName,
      usage: {
        inputTokens: result.usage?.inputTokens ?? 0,
        outputTokens: result.usage?.outputTokens ?? 0,
      },
    });
  } catch (err) {
    console.error('Chat API error:', err);
    return NextResponse.json(
      { error: 'Failed to process conversation turn.' },
      { status: 500 }
    );
  }
}
