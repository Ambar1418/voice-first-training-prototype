# Design Note: "Margaret" Aged-Care Voice Simulation Prototype

**Context:** A lightweight, zero-PII web prototype where an aged-care or nursing student practices a voice conversation with **Margaret**, a fictional 82-year-old resident with mild memory loss who is reluctant to take a shower.

---

## 1. Design Choices

- **Voice Input & Output (Web Speech API):** Uses browser-native `SpeechRecognition` for speech-to-text (STT) and `window.speechSynthesis` (tuned to an English female voice at `0.9x` rate) for text-to-speech (TTS), paired with an accessible text fallback. This delivers instant, zero-cost voice interaction without requiring microphone audio uploads or third-party voice keys for local evaluation.
- **Structured Turn State & Memory (`ai` SDK `generateText` + `Output.object()`):** Each turn returns a Zod-validated JSON object containing Margaret's spoken reply (1–3 plain sentences for natural TTS), detected student tone (`patient`, `neutral`, `rushed`, `forceful`, `distressed`), comfort/trust deltas, mood, shower consent state, and `newFacts`. Passing both the full message history and extracted `rememberedFacts` in the system prompt ensures Margaret recalls names, promises (e.g., warm towel, tea afterward), and emotional impressions while still exhibiting mild forgetfulness.
- **Tone-Responsive Behavior:** Patient, choice-oriented turns increase comfort and trust, moving Margaret from `guarded` to `warming`/`cooperative`. Rushed or commanding turns trigger negative deltas and a `defensive` refusal.
- **Safety Guardrail (Out-of-Character Escalation):** If the model (or local fallback) detects genuine student distress, panic, or overwhelm, `safetyPause` immediately activates. Margaret steps out of character, a calm Simulation Facilitator message directs the student to their trainer/clinical educator, and roleplay input is paused until they choose to end or resume.
- **End-of-Session Rubric:** A dedicated `/api/feedback` endpoint evaluates the full transcript and final state across **Communication**, **Consent**, and **Dignity** (1–5 scale, strengths, improvements, and one concrete next-practice tip).
- **Resilient Dual-Mode Backend:** Routes through Vercel AI Gateway (`openai/gpt-4.1-mini` with `google/gemini-2.5-flash` and `openai/gpt-4o-mini` fallbacks) when `AI_GATEWAY_API_KEY` or `VERCEL_OIDC_TOKEN` is present, and automatically falls back to a deterministic local engine when no API key is configured.

---

## 2. Limitations

- **Text-Only Tone Inference:** Because Web Speech API transcribes speech to text, the model infers "rushed" vs. "patient" from phrasing and word choice rather than acoustic prosody (speaking speed, vocal volume, or sighs).
- **Browser Compatibility:** `SpeechRecognition` is best supported in Chromium-based browsers (Chrome, Edge) and Safari; Firefox users rely on the text input fallback.
- **Turn Latency:** Using request-response `generateText` + `Output.object()` introduces ~0.6–1.2s pause before TTS begins, rather than full-duplex barge-in streaming.
- **No Persistent Storage:** By design, all state is ephemeral in-memory to guarantee zero storage of student or resident data.

---

## 3. Cost per Session

Based on a typical **10-turn training session** (~1,500 input tokens/turn average including system prompt + growing history = 15,000 input tokens; ~80 output tokens/turn = 800 output tokens) plus 1 feedback generation (~2,000 input, ~350 output tokens) — **~17,000 input tokens and ~1,150 output tokens total**:

| Component | Prototype (`openai/gpt-4.1-mini` + Web Speech) | Lower-Cost (`openai/gpt-4o-mini`) | Production Voice Upgrade (STT + TTS + LLM) |
| :--- | :--- | :--- | :--- |
| **LLM (17k in / 1.15k out)** | `$0.0068` + `$0.0018` = **~$0.0086** | `$0.0026` + `$0.0007` = **~$0.0033** | **~$0.0086** (`gpt-4.1-mini`) |
| **Voice STT + TTS** | **$0.00** (Browser Web Speech) | **$0.00** (Browser Web Speech) | **~$0.04 – $0.08** (e.g., Whisper/Deepgram + Neural TTS for ~3 min) |
| **Total / Session** | **~$0.009 (< 1 cent)** | **~$0.003 (~0.3 cents)** | **~$0.05 – $0.09 / session** |

*(Pricing sourced from Vercel AI Gateway `/v1/models`: `openai/gpt-4.1-mini` at $0.40/1M input, $1.60/1M output; `openai/gpt-4o-mini` at $0.15/1M input, $0.60/1M output.)*

---

## 4. Next Steps

1. **Prosody & Barge-In Voice:** Upgrade to WebRTC / Realtime audio streaming so Margaret can detect vocal pace/tone directly and allow natural interruptions.
2. **Clinical Validation & Scenario Library:** Co-design additional resident personas (e.g., sundowning, mealtime refusal, medication questions) with aged-care educators and validate scoring rubrics against real competency frameworks.
3. **Trainer Dashboard (Opt-In):** Add de-identified cohort analytics, safety-pause notifications to the supervising trainer, and LMS/LTI export for formal assessment.
