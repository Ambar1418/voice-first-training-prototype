import { z } from 'zod';

export const StudentToneSchema = z.enum([
  'patient',
  'neutral',
  'rushed',
  'forceful',
  'distressed',
]);

export type StudentTone = z.infer<typeof StudentToneSchema>;

export const MargaretMoodSchema = z.enum([
  'guarded',
  'anxious',
  'defensive',
  'warming',
  'cooperative',
  'paused',
]);

export type MargaretMood = z.infer<typeof MargaretMoodSchema>;

export const ShowerAgreementSchema = z.enum([
  'undecided',
  'considering',
  'agreed',
  'refused',
]);

export type ShowerAgreement = z.infer<typeof ShowerAgreementSchema>;

export interface ChatMessage {
  id: string;
  role: 'student' | 'margaret' | 'facilitator';
  text: string;
  timestamp: string;
  tone?: StudentTone;
}

export interface MargaretState {
  comfortLevel: number;
  trustLevel: number;
  currentMood: MargaretMood;
  rememberedFacts: string[];
  showerAgreement: ShowerAgreement;
  safetyPauseActive: boolean;
}

export const INITIAL_MARGARET_STATE: MargaretState = {
  comfortLevel: 40,
  trustLevel: 35,
  currentMood: 'guarded',
  rememberedFacts: [],
  showerAgreement: 'undecided',
  safetyPauseActive: false,
};

export const TurnResponseSchema = z.object({
  reply: z
    .string()
    .describe(
      'Spoken response in plain text (1-3 natural sentences, no stage directions or markdown). In-character as Margaret unless safetyPause is true, in which case respond out-of-character as the Simulation Facilitator directing the student to their trainer.'
    ),
  studentTone: StudentToneSchema,
  safetyPause: z
    .boolean()
    .describe(
      'True ONLY if the student appears genuinely distressed, overwhelmed, panicking, or unable to continue safely.'
    ),
  safetyReason: z
    .string()
    .nullable()
    .describe('Brief reason if safetyPause is triggered.'),
  comfortDelta: z
    .number()
    .min(-25)
    .max(25)
    .describe('Change to Margaret comfort level (-25 to +25).'),
  trustDelta: z
    .number()
    .min(-25)
    .max(25)
    .describe('Change to Margaret trust level (-25 to +25).'),
  mood: MargaretMoodSchema,
  showerAgreement: ShowerAgreementSchema,
  newFacts: z
    .array(z.string())
    .describe(
      'Short, concrete facts or promises from this turn that Margaret should remember later (e.g., "Student name is Sam", "Promised a warm towel and tea after").'
    ),
});

export type TurnResponse = z.infer<typeof TurnResponseSchema>;

export const FeedbackPillarSchema = z.object({
  score: z.number().min(1).max(5),
  strengths: z.array(z.string()),
  improvements: z.array(z.string()),
});

export const FeedbackReportSchema = z.object({
  overallSummary: z.string(),
  communication: FeedbackPillarSchema,
  consent: FeedbackPillarSchema,
  dignity: FeedbackPillarSchema,
  nextPracticeTip: z.string(),
});

export type FeedbackReport = z.infer<typeof FeedbackReportSchema>;

export interface TokenUsageSummary {
  inputTokens: number;
  outputTokens: number;
}
