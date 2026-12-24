import { groq } from '@ai-sdk/groq';

export const AI_GATEWAY_MODEL =
  process.env.AI_GATEWAY_MODEL || 'openai/gpt-4.1-mini';

export const AI_GATEWAY_FALLBACK_MODELS = [
  'google/gemini-2.5-flash',
  'openai/gpt-4o-mini',
];

export const GROQ_MODEL =
  process.env.GROQ_MODEL || 'openai/gpt-oss-120b';

export function hasGatewayAuth(): boolean {
  return Boolean(
    process.env.AI_GATEWAY_API_KEY?.trim() ||
      process.env.VERCEL_OIDC_TOKEN?.trim()
  );
}

export function hasGroqAuth(): boolean {
  return Boolean(process.env.GROQ_API_KEY?.trim());
}

export function getActiveModelConfig() {
  if (hasGroqAuth()) {
    return {
      engine: 'groq' as const,
      model: groq(GROQ_MODEL),
      modelName: GROQ_MODEL,
      providerOptions: undefined,
    };
  }

  if (hasGatewayAuth()) {
    return {
      engine: 'ai-gateway' as const,
      model: AI_GATEWAY_MODEL,
      modelName: AI_GATEWAY_MODEL,
      providerOptions: {
        gateway: {
          models: AI_GATEWAY_FALLBACK_MODELS,
        },
      },
    };
  }

  return {
    engine: 'local-fallback' as const,
    model: null,
    modelName: 'local-rule-engine',
    providerOptions: undefined,
  };
}
