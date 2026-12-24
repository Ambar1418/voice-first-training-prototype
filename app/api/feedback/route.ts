import { NextResponse } from 'next/server';
import { generateText, Output } from 'ai';
import { z } from 'zod';
import { getActiveModelConfig } from '@/lib/ai/config';
import { runLocalFeedback } from '@/lib/ai/fallback-engine';
import { buildFeedbackPrompt } from '@/lib/ai/margaret-prompt';
import {
  FeedbackReportSchema,
  MargaretMoodSchema,
  ShowerAgreementSchema,
  StudentToneSchema,
  type ChatMessage,
  type MargaretState,
} from '@/lib/types';

const RequestSchema = z.object({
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
        { error: 'Invalid feedback request', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { history, state, forceLocalDemo } = parsed.data;
    const config = getActiveModelConfig();

    if (forceLocalDemo || config.engine === 'local-fallback' || !config.model) {
      const report = runLocalFeedback(
        history as ChatMessage[],
        state as MargaretState
      );
      return NextResponse.json({
        report,
        engine: 'local-fallback',
        usage: { inputTokens: 0, outputTokens: 0 },
      });
    }

    const result = await generateText({
      model: config.model,
      prompt: buildFeedbackPrompt(
        history as ChatMessage[],
        state as MargaretState
      ),
      output: Output.object({ schema: FeedbackReportSchema }),
      ...(config.providerOptions
        ? { providerOptions: config.providerOptions }
        : {}),
    });

    return NextResponse.json({
      report: result.output,
      engine: config.engine,
      usage: {
        inputTokens: result.usage?.inputTokens ?? 0,
        outputTokens: result.usage?.outputTokens ?? 0,
      },
    });
  } catch (err) {
    console.error('Feedback API error:', err);
    return NextResponse.json(
      { error: 'Failed to generate feedback report.' },
      { status: 500 }
    );
  }
}
