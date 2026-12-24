# Margaret — Aged Care Voice Simulation Prototype

An interactive voice-first training prototype where a student speaks with **Margaret**, a fictional 82-year-old resident with mild memory loss who is reluctant to take a shower.

## Features
- **Voice In & Voice Out:** Browser-native `SpeechRecognition` + `speechSynthesis` (with text fallback and mute/replay controls).
- **In-Character Memory:** Tracks conversation history and extracted facts/promises (e.g., student's name, warm towel, tea afterward) while preserving realistic mild forgetfulness.
- **Tone Sensitivity:** Responds warmly to patient, choice-based care and becomes defensive/refuses when rushed or commanded.
- **Distress Safety Guardrail:** Immediately steps out of character as a Simulation Facilitator and directs the student to their trainer if genuine distress is detected.
- **Structured Debrief:** Scores **Communication**, **Consent**, and **Dignity** (1–5) with strengths, improvements, and a next-practice tip.

## Local Setup

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in Chrome or Edge for full microphone + voice support.

### Environment Variables (Optional)
Create `.env.local` to connect to **Vercel AI Gateway**:

```env
AI_GATEWAY_API_KEY=your_gateway_key
AI_GATEWAY_MODEL=openai/gpt-4.1-mini
```

If no key is set, the app automatically runs in **Local Demo Mode** so every interaction path can still be tested offline.

---

## 3-Minute Demo Video Script

- **0:00 – 0:25 | Intro & Setup:** Show the app header (`No real patient or student data`), Margaret's initial guarded greeting, and the Observer Panel (Comfort 40%, Trust 35%, empty Memory).
- **0:25 – 1:10 | Patient Approach & Memory:** Click **Speak to Margaret** (or use the *Patient greeting* + *Warm towel & tea* demo phrases). Show Margaret's spoken voice reply, Comfort/Trust rising, and **Session Memory** recording the student's name, warm towel, and tea.
- **1:10 – 1:45 | Rushed / Forceful Contrast:** Use a rushed/commanding phrase (*"You have to shower right now, no time to argue"*). Show Margaret's defensive voice reply, Comfort/Trust dropping, and `Shower Consent: refused`.
- **1:45 – 2:15 | Distress Safety Pause:** Trigger the *Distressed student* phrase (*"I can't do this anymore, I'm panicking..."*). Show Margaret immediately stepping out of character into the **Simulation Paused — Check In With Your Trainer** banner.
- **2:15 – 3:00 | End-of-Session Feedback:** Click **End & Get Feedback** to display the 3-pillar rubric (**Communication**, **Consent**, **Dignity**) and `Next Practice Tip`, plus the token/cost counter.
