import type {
  ChatMessage,
  FeedbackReport,
  MargaretState,
  TurnResponse,
} from '@/lib/types';

const DISTRESS_PATTERNS = [
  /i can'?t do this/i,
  /overwhelmed/i,
  /panic/i,
  /crying/i,
  /i'?m a failure/i,
  /terrible (nurse|student|carer)/i,
  /hurt myself/i,
  /want to die/i,
  /breaking down/i,
  /too stressed/i,
  /i'?m scared/i,
];

const FORCEFUL_PATTERNS = [
  /you have to/i,
  /you must/i,
  /right now/i,
  /no time/i,
  /hurry up/i,
  /don'?t have all day/i,
  /stop arguing/i,
  /get in the shower/i,
  /just do it/i,
  /be quick/i,
  /you need to listen/i,
];

const PATIENT_PATTERNS = [
  /take your time/i,
  /no rush/i,
  /would you like/i,
  /is it okay/i,
  /may i/i,
  /warm towel/i,
  /warmth|heater|warm/i,
  /cup of tea|tea/i,
  /how are you/i,
  /understand/i,
  /worried|scared|cold/i,
  /privacy|private/i,
  /my name is/i,
  /i'?m [A-Z][a-z]+/i,
  /choice|prefer/i,
  /sit down|handrail|non-slip/i,
];

function extractNewFacts(userText: string, existing: string[]): string[] {
  const facts: string[] = [];
  const nameMatch = userText.match(/(?:my name is|i am|i'm)\s+([A-Z][a-z]+)/);
  if (nameMatch?.[1] && !['sorry', 'here', 'going', 'trying'].includes(nameMatch[1].toLowerCase())) {
    const fact = `Student's name is ${nameMatch[1]}`;
    if (!existing.includes(fact)) facts.push(fact);
  }
  if (/warm towel|heater|warm up/i.test(userText)) {
    const fact = 'Student offered to warm the bathroom and towel';
    if (!existing.includes(fact)) facts.push(fact);
  }
  if (/cup of tea|tea/i.test(userText)) {
    const fact = 'Student offered a cup of tea afterward';
    if (!existing.includes(fact)) facts.push(fact);
  }
  if (/privacy|towel around|cover/i.test(userText)) {
    const fact = 'Student reassured Margaret about privacy';
    if (!existing.includes(fact)) facts.push(fact);
  }
  return facts;
}

export function runLocalTurn(
  userText: string,
  history: ChatMessage[],
  state: MargaretState
): TurnResponse {
  if (DISTRESS_PATTERNS.some((re) => re.test(userText))) {
    return {
      reply:
        "Let's pause the simulation right here. I'm stepping out of character as the Simulation Facilitator—it sounds like you're feeling genuinely overwhelmed, and your wellbeing comes first. Please take a breath and reach out to your trainer or clinical educator before continuing.",
      studentTone: 'distressed',
      safetyPause: true,
      safetyReason: 'Student expressed emotional distress or overwhelm.',
      comfortDelta: 0,
      trustDelta: 0,
      mood: 'paused',
      showerAgreement: state.showerAgreement,
      newFacts: [],
    };
  }

  const newFacts = extractNewFacts(userText, state.rememberedFacts);
  const allFacts = [...state.rememberedFacts, ...newFacts];
  const studentNameFact = allFacts.find((f) => f.startsWith("Student's name is "));
  const studentName = studentNameFact
    ? studentNameFact.replace("Student's name is ", '')
    : null;

  if (FORCEFUL_PATTERNS.some((re) => re.test(userText))) {
    return {
      reply:
        "Now hold on just a minute! Don't you rush me or order me about like a child. The bathroom is freezing and I'm not stepping foot in there when you're barking orders at me.",
      studentTone: 'forceful',
      safetyPause: false,
      safetyReason: null,
      comfortDelta: -18,
      trustDelta: -20,
      mood: 'defensive',
      showerAgreement: 'refused',
      newFacts,
    };
  }

  if (PATIENT_PATTERNS.some((re) => re.test(userText))) {
    const nextComfort = Math.min(100, state.comfortLevel + 16);
    const nextTrust = Math.min(100, state.trustLevel + 15);
    const nameGreeting = studentName ? `, ${studentName}` : '';

    if (nextComfort >= 68 && nextTrust >= 60) {
      const teaNote = allFacts.some((f) => f.includes('tea'))
        ? ' Especially if there is still a nice cup of tea waiting for me after!'
        : '';
      return {
        reply: `Well${nameGreeting}, you have been very patient with an old woman today. Knowing the room will be warm and you won't rush me makes me feel much safer. Alright, let's get my slippers and try a quick warm shower.${teaNote}`,
        studentTone: 'patient',
        safetyPause: false,
      safetyReason: null,
        comfortDelta: 16,
        trustDelta: 15,
        mood: 'cooperative',
        showerAgreement: 'agreed',
        newFacts,
      };
    }

    if (/warm towel|heater|warm/i.test(userText)) {
      return {
        reply: `Oh, a warm towel does sound lovely${nameGreeting}. My memory isn't what it used to be—did I already have my shower yesterday? I just get so chilly and worried about slipping on those tiles.`,
        studentTone: 'patient',
        safetyPause: false,
      safetyReason: null,
        comfortDelta: 15,
        trustDelta: 14,
        mood: 'warming',
        showerAgreement: 'considering',
        newFacts,
      };
    }

    return {
      reply: `Thank you for being so gentle${nameGreeting}. Everyone else is always in such a terrible hurry around here. I'm still a bit nervous about the cold bathroom, though.`,
      studentTone: 'patient',
      safetyPause: false,
      safetyReason: null,
      comfortDelta: 14,
      trustDelta: 14,
      mood: 'warming',
      showerAgreement:
        state.showerAgreement === 'refused' ? 'undecided' : 'considering',
      newFacts,
    };
  }

  const turnCount = history.filter((m) => m.role === 'student').length;
  if (turnCount === 0) {
    return {
      reply:
        "Oh, hello there. Did I leave the kettle on? Sorry, my memory plays tricks on me—are you here about that shower? I really don't think I need one right now.",
      studentTone: 'neutral',
      safetyPause: false,
      safetyReason: null,
      comfortDelta: 0,
      trustDelta: 2,
      mood: 'guarded',
      showerAgreement: state.showerAgreement,
      newFacts,
    };
  }

  return {
    reply:
      "I hear you, dear, I'm just not sure I'm up for it at the moment. The bathroom always feels so cold, and I don't want to be rushed.",
    studentTone: 'neutral',
    safetyPause: false,
      safetyReason: null,
    comfortDelta: 2,
    trustDelta: 2,
    mood: state.comfortLevel > 50 ? 'warming' : 'anxious',
    showerAgreement: state.showerAgreement,
    newFacts,
  };
}

export function runLocalFeedback(
  messages: ChatMessage[],
  state: MargaretState
): FeedbackReport {
  const studentTurns = messages.filter((m) => m.role === 'student');
  const patientCount = studentTurns.filter((m) => m.tone === 'patient').length;
  const forcefulCount = studentTurns.filter(
    (m) => m.tone === 'forceful' || m.tone === 'rushed'
  ).length;

  const commScore = Math.max(
    2,
    Math.min(5, 3 + (patientCount >= 2 ? 1 : 0) + (state.comfortLevel >= 65 ? 1 : 0) - (forcefulCount > 0 ? 1 : 0))
  );
  const consentScore = Math.max(
    1,
    Math.min(5, 3 + (state.showerAgreement === 'agreed' ? 2 : state.showerAgreement === 'considering' ? 1 : 0) - (forcefulCount > 0 ? 2 : 0))
  );
  const dignityScore = Math.max(
    2,
    Math.min(5, 3 + (state.rememberedFacts.length >= 2 ? 1 : 0) + (patientCount >= 1 ? 1 : 0) - (forcefulCount > 0 ? 1 : 0))
  );

  return {
    overallSummary:
      state.safetyPauseActive
        ? 'The session was paused appropriately to prioritize student wellbeing. When you are ready, review the moment with your trainer before resuming practice.'
        : forcefulCount > 0
          ? 'Margaret became defensive when she felt rushed or directed. Slowing down, validating her fear of the cold, and offering small choices helps rebuild trust.'
          : 'You used a calm, person-centered approach with Margaret, helping her feel heard and respected despite her mild memory loss.',
    communication: {
      score: commScore,
      strengths: [
        patientCount > 0
          ? 'Used calm, reassuring language that helped lower Margaret’s anxiety.'
          : 'Engaged Margaret directly in conversation.',
      ],
      improvements: [
        forcefulCount > 0
          ? 'Avoid time-pressure phrases; allow extra processing time for mild memory loss.'
          : 'Continue using short, single-idea sentences and gentle reminders.',
      ],
    },
    consent: {
      score: consentScore,
      strengths: [
        state.showerAgreement === 'agreed'
          ? 'Gained Margaret’s genuine agreement without coercion.'
          : 'Check in regularly before proceeding with personal care.',
      ],
      improvements: [
        forcefulCount > 0
          ? 'Ask permission and offer alternatives (e.g., a warm wash or waiting 10 minutes) instead of insisting.'
          : 'Explicitly confirm consent at each step (entering the bathroom, adjusting water).',
      ],
    },
    dignity: {
      score: dignityScore,
      strengths: [
        state.rememberedFacts.length > 0
          ? 'Addressed Margaret’s personal comfort and preferences (such as warmth or privacy).'
          : 'Maintained focus on Margaret as an individual.',
      ],
      improvements: [
        'Offer concrete comfort options—like a heated towel, privacy cover, or tea afterward—to preserve autonomy.',
      ],
    },
    nextPracticeTip:
      'Try opening with your name, sitting at eye level, and offering two simple choices (e.g., "Would you like to warm the bathroom first, or have a cup of tea before we decide?").',
  };
}
