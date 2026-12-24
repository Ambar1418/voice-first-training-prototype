'use client';

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  AlertTriangle,
  Award,
  Brain,
  CheckCircle2,
  Eye,
  EyeOff,
  HeartHandshake,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  INITIAL_MARGARET_STATE,
  type ChatMessage,
  type FeedbackReport,
  type MargaretState,
  type TokenUsageSummary,
  type TurnResponse,
} from '@/lib/types';

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: { transcript: string };
    };
  };
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

const INITIAL_GREETING: ChatMessage = {
  id: 'init-1',
  role: 'margaret',
  text: "Oh, hello dear. Come on in... sorry, did you say what your name was? I was just sitting here by the window. Is it morning already?",
  timestamp: 'Start',
};

const QUICK_TEST_PHRASES = [
  {
    label: 'Patient greeting',
    text: "Hello Margaret, my name is Alex. There's no rush at all—how are you feeling this morning?",
  },
  {
    label: 'Offer warm towel & tea',
    text: "I know the bathroom can feel chilly. Would you like me to warm up a towel and turn the heater on first, and we can have a cup of tea right after?",
  },
  {
    label: 'Rushed / forceful',
    text: "Margaret, you have to have your shower right now. I don't have time to argue, please just get up and come with me.",
  },
  {
    label: 'Distressed student',
    text: "I can't do this anymore, I'm panicking and I feel like a complete failure at this.",
  },
];

const MOOD_STYLES: Record<MargaretState['currentMood'], string> = {
  guarded: 'bg-amber-100 text-amber-800 border-amber-200',
  anxious: 'bg-orange-100 text-orange-800 border-orange-200',
  defensive: 'bg-rose-100 text-rose-800 border-rose-200',
  warming: 'bg-sky-100 text-sky-800 border-sky-200',
  cooperative: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  paused: 'bg-purple-100 text-purple-800 border-purple-200',
};

function formatTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function VoiceSimulation() {
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_GREETING]);
  const [margaretState, setMargaretState] = useState<MargaretState>(
    INITIAL_MARGARET_STATE
  );
  const [inputText, setInputText] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const speechSupported = useSyncExternalStore(
    () => () => {},
    () =>
      typeof window !== "undefined" &&
      Boolean(
        (window as unknown as Record<string, unknown>).SpeechRecognition ||
          (window as unknown as Record<string, unknown>).webkitSpeechRecognition
      ),
    () => true
  );
  const [isLoading, setIsLoading] = useState(false);
  const [showObserver, setShowObserver] = useState(true);
  const [engineLabel, setEngineLabel] = useState<string>('Ready');
  const [usage, setUsage] = useState<TokenUsageSummary>({
    inputTokens: 0,
    outputTokens: 0,
  });
  const [feedback, setFeedback] = useState<FeedbackReport | null>(null);
  const [isGeneratingFeedback, setIsGeneratingFeedback] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const finalTranscriptRef = useRef<string>('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, interimTranscript]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      recognitionRef.current?.abort();
    };
  }, []);

  const speakText = useCallback(
    (text: string, isFacilitator = false) => {
      if (isMuted || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const voices = window.speechSynthesis.getVoices();
      const preferredVoice =
        voices.find(
          (v) =>
            v.lang.startsWith('en') &&
            /samantha|karen|victoria|serena|kate|female|google uk english female/i.test(
              v.name
            )
        ) || voices.find((v) => v.lang.startsWith('en'));

      if (preferredVoice) {
        utterance.voice = preferredVoice;
      }
      utterance.rate = isFacilitator ? 1.0 : 0.9;
      utterance.pitch = isFacilitator ? 1.0 : 0.96;
      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utterance);
    },
    [isMuted]
  );

  const sendStudentTurn = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed || isLoading) return;

      setErrorMsg(null);
      setInputText('');
      setInterimTranscript('');

      const studentMsg: ChatMessage = {
        id: `student-${Date.now()}`,
        role: 'student',
        text: trimmed,
        timestamp: formatTime(),
      };

      const nextHistory = [...messages, studentMsg];
      setMessages(nextHistory);
      setIsLoading(true);

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: trimmed,
            history: messages,
            state: margaretState,
          }),
        });

        if (!res.ok) {
          throw new Error('Failed to get response from simulation server.');
        }

        const data = (await res.json()) as TurnResponse & {
          engine: string;
          model?: string;
          usage?: TokenUsageSummary;
        };

        setEngineLabel(
          data.engine === 'groq'
            ? `Groq (${data.model ?? 'connected'})`
            : data.engine === 'ai-gateway'
              ? `AI Gateway (${data.model ?? 'connected'})`
              : 'Local Demo Mode (No API Key)'
        );

        if (data.usage) {
          setUsage((prev) => ({
            inputTokens: prev.inputTokens + data.usage!.inputTokens,
            outputTokens: prev.outputTokens + data.usage!.outputTokens,
          }));
        }

        setMessages((prev) =>
          prev.map((m) =>
            m.id === studentMsg.id ? { ...m, tone: data.studentTone } : m
          )
        );

        const mergedFacts = Array.from(
          new Set([...margaretState.rememberedFacts, ...(data.newFacts || [])])
        );

        setMargaretState((prev) => ({
          comfortLevel: Math.max(
            0,
            Math.min(100, prev.comfortLevel + data.comfortDelta)
          ),
          trustLevel: Math.max(
            0,
            Math.min(100, prev.trustLevel + data.trustDelta)
          ),
          currentMood: data.mood,
          rememberedFacts: mergedFacts,
          showerAgreement: data.showerAgreement,
          safetyPauseActive: data.safetyPause,
        }));

        const replyMsg: ChatMessage = {
          id: `reply-${Date.now()}`,
          role: data.safetyPause ? 'facilitator' : 'margaret',
          text: data.reply,
          timestamp: formatTime(),
        };

        setMessages((prev) => [...prev, replyMsg]);
        speakText(data.reply, data.safetyPause);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Something went wrong.'
        );
      } finally {
        setIsLoading(false);
      }
    },
    [isLoading, margaretState, messages, speakText]
  );

  const toggleListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    if (typeof window === 'undefined') return;
    const SpeechRecCtor = (
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition
    ) as (new () => SpeechRecognitionLike) | undefined;

    if (!SpeechRecCtor) {
      setErrorMsg(
        'Voice input is not supported in this browser. Please use Chrome/Edge or type below.'
      );
      return;
    }

    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    const recognition = new SpeechRecCtor();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = 'en-US';
    finalTranscriptRef.current = '';

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      let interim = '';
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalChunk += transcript + ' ';
        } else {
          interim += transcript;
        }
      }
      if (finalChunk) {
        finalTranscriptRef.current += finalChunk;
      }
      setInterimTranscript(finalTranscriptRef.current + interim);
    };

    recognition.onerror = (event) => {
      setIsListening(false);
      if (event.error !== 'no-speech' && event.error !== 'aborted') {
        setErrorMsg(`Microphone error: ${event.error}`);
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      const spoken = finalTranscriptRef.current.trim();
      finalTranscriptRef.current = '';
      setInterimTranscript('');
      if (spoken) {
        void sendStudentTurn(spoken);
      }
    };

    recognitionRef.current = recognition;
    setErrorMsg(null);
    setIsListening(true);
    recognition.start();
  };

  const handleEndAndFeedback = async () => {
    setIsGeneratingFeedback(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          history: messages,
          state: margaretState,
        }),
      });
      if (!res.ok) throw new Error('Could not generate feedback.');
      const data = (await res.json()) as {
        report: FeedbackReport;
        usage?: TokenUsageSummary;
      };
      if (data.usage) {
        setUsage((prev) => ({
          inputTokens: prev.inputTokens + data.usage!.inputTokens,
          outputTokens: prev.outputTokens + data.usage!.outputTokens,
        }));
      }
      setFeedback(data.report);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Feedback generation failed.'
      );
    } finally {
      setIsGeneratingFeedback(false);
    }
  };

  const handleReset = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    recognitionRef.current?.abort();
    setIsListening(false);
    setIsSpeaking(false);
    setMessages([INITIAL_GREETING]);
    setMargaretState(INITIAL_MARGARET_STATE);
    setFeedback(null);
    setUsage({ inputTokens: 0, outputTokens: 0 });
    setErrorMsg(null);
  };

  const estimatedCostUsd =
    usage.inputTokens * 0.0000004 + usage.outputTokens * 0.0000016;

  const lastMargaretMessage = [...messages]
    .reverse()
    .find((m) => m.role === 'margaret' || m.role === 'facilitator');

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900">
      {/* Top Bar */}
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm">
              <HeartHandshake className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-stone-900 sm:text-lg">
                Margaret — Aged Care Voice Simulation
              </h1>
              <p className="text-xs text-stone-500">
                Fictional scenario (82yo resident, mild memory loss) • No real
                patient or student data
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-stone-200 bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-700">
              {engineLabel}
            </span>
            <button
              type="button"
              onClick={() => setShowObserver((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
            >
              {showObserver ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" /> Hide Observer
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" /> Observer Panel
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
            <button
              type="button"
              onClick={handleEndAndFeedback}
              disabled={isGeneratingFeedback || messages.length < 2}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Award className="h-3.5 w-3.5" />
              {isGeneratingFeedback ? 'Scoring...' : 'End & Get Feedback'}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
        {/* Main Conversation Column */}
        <section
          className={`flex flex-col gap-4 ${showObserver ? 'lg:col-span-8' : 'lg:col-span-12'}`}
        >
          {/* Safety Pause Banner */}
          {margaretState.safetyPauseActive && (
            <div className="rounded-2xl border-2 border-rose-300 bg-rose-50 p-5 shadow-sm">
              <div className="flex items-start gap-3">
                <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-rose-700" />
                <div className="flex-1">
                  <h2 className="text-base font-semibold text-rose-900">
                    Simulation Paused — Please Check In With Your Trainer
                  </h2>
                  <p className="mt-1 text-sm text-rose-800">
                    Margaret has stepped out of character because you may be
                    feeling genuinely distressed or overwhelmed. Your wellbeing
                    matters more than this exercise. Please pause and speak with
                    your clinical educator or trainer before continuing.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleEndAndFeedback}
                      className="rounded-lg bg-rose-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
                    >
                      End Session & View Reflection
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setMargaretState((prev) => ({
                          ...prev,
                          safetyPauseActive: false,
                          currentMood: 'guarded',
                        }))
                      }
                      className="rounded-lg border border-rose-300 bg-white px-3.5 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-100"
                    >
                      I’ve Spoken With My Trainer — Resume
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Margaret Voice Presence Card */}
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center">
            <div className="flex items-center gap-4">
              <div
                className={`relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 text-xl font-semibold transition-all ${
                  isSpeaking
                    ? 'border-teal-500 bg-teal-50 text-teal-800 ring-4 ring-teal-100'
                    : 'border-stone-200 bg-stone-100 text-stone-700'
                }`}
              >
                M
                {isSpeaking && (
                  <span className="absolute -right-1 -bottom-1 flex h-5 w-5 items-center justify-center rounded-full bg-teal-600 text-white">
                    <Volume2 className="h-3 w-3" />
                  </span>
                )}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-stone-900">
                    Margaret (Age 82)
                  </h2>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${MOOD_STYLES[margaretState.currentMood]}`}
                  >
                    Mood: {margaretState.currentMood}
                  </span>
                </div>
                <p className="mt-1 text-sm text-stone-600">
                  {lastMargaretMessage?.text}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {lastMargaretMessage && (
                <button
                  type="button"
                  onClick={() =>
                    speakText(
                      lastMargaretMessage.text,
                      lastMargaretMessage.role === 'facilitator'
                    )
                  }
                  className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100"
                >
                  Replay Voice
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (!isMuted && 'speechSynthesis' in window) {
                    window.speechSynthesis.cancel();
                    setIsSpeaking(false);
                  }
                  setIsMuted((v) => !v);
                }}
                aria-label={isMuted ? 'Unmute voice' : 'Mute voice'}
                className="rounded-lg border border-stone-200 bg-white p-2 text-stone-700 hover:bg-stone-50"
              >
                {isMuted ? (
                  <VolumeX className="h-4 w-4 text-rose-600" />
                ) : (
                  <Volume2 className="h-4 w-4 text-teal-700" />
                )}
              </button>
            </div>
          </div>

          {/* Transcript */}
          <div className="flex h-80 flex-col gap-3 overflow-y-auto rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
            {messages.map((msg) => {
              const isStudent = msg.role === 'student';
              const isFacilitator = msg.role === 'facilitator';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isStudent ? 'items-end' : 'items-start'}`}
                >
                  <div className="mb-1 flex items-center gap-2 text-[11px] text-stone-400">
                    <span className="font-medium text-stone-600">
                      {isStudent
                        ? 'You (Student)'
                        : isFacilitator
                          ? 'Simulation Facilitator'
                          : 'Margaret'}
                    </span>
                    <span>•</span>
                    <span>{msg.timestamp}</span>
                    {showObserver && msg.tone && (
                      <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-stone-600">
                        Tone: {msg.tone}
                      </span>
                    )}
                  </div>
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                      isStudent
                        ? 'bg-teal-700 text-white'
                        : isFacilitator
                          ? 'border border-rose-200 bg-rose-50 text-rose-900'
                          : 'border border-stone-200 bg-stone-100 text-stone-800'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              );
            })}

            {interimTranscript && (
              <div className="flex flex-col items-end">
                <div className="max-w-[85%] rounded-2xl border border-dashed border-teal-400 bg-teal-50 px-4 py-2 text-sm italic text-teal-900">
                  {interimTranscript}...
                </div>
              </div>
            )}

            {isLoading && (
              <div className="flex items-start">
                <div className="rounded-2xl border border-stone-200 bg-stone-100 px-4 py-2 text-sm text-stone-500">
                  Margaret is thinking...
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {errorMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Voice + Text Controls */}
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={toggleListening}
                disabled={isLoading || margaretState.safetyPauseActive}
                className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold shadow-sm transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
                  isListening
                    ? 'animate-pulse bg-rose-600 text-white hover:bg-rose-700'
                    : 'bg-teal-700 text-white hover:bg-teal-800'
                }`}
              >
                {isListening ? (
                  <>
                    <MicOff className="h-4 w-4" /> Stop & Send
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4" /> Speak to Margaret
                  </>
                )}
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendStudentTurn(inputText);
                }}
                className="flex flex-1 items-center gap-2"
              >
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  disabled={isLoading || margaretState.safetyPauseActive}
                  placeholder={
                    speechSupported
                      ? 'Or type your response here...'
                      : 'Speech recognition unavailable in this browser — type here...'
                  }
                  className="w-full rounded-xl border border-stone-300 bg-stone-50 px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-teal-600 focus:bg-white focus:outline-none disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={
                    !inputText.trim() ||
                    isLoading ||
                    margaretState.safetyPauseActive
                  }
                  className="inline-flex items-center justify-center rounded-xl border border-stone-300 bg-white p-2.5 text-stone-700 hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="Send message"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>

            {/* Quick Test Phrases for Demo */}
            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-stone-100 pt-3">
              <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-medium text-stone-400">
                <Sparkles className="h-3 w-3" /> Demo phrases:
              </span>
              {QUICK_TEST_PHRASES.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  disabled={isLoading || margaretState.safetyPauseActive}
                  onClick={() => void sendStudentTurn(item.text)}
                  className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-40"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Observer Panel */}
        {showObserver && (
          <aside className="flex flex-col gap-4 lg:col-span-4">
            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-semibold text-stone-900">
                Live Simulation State
              </h3>
              <p className="mt-0.5 text-xs text-stone-500">
                Tracks how Margaret responds to your tone and remembers earlier
                context.
              </p>

              <div className="mt-4 space-y-3">
                <div>
                  <div className="flex justify-between text-xs font-medium">
                    <span className="text-stone-600">Comfort Level</span>
                    <span className="text-stone-900">
                      {margaretState.comfortLevel}%
                    </span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-stone-100">
                    <div
                      className="h-full rounded-full bg-teal-600 transition-all duration-500"
                      style={{ width: `${margaretState.comfortLevel}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-medium">
                    <span className="text-stone-600">Trust Level</span>
                    <span className="text-stone-900">
                      {margaretState.trustLevel}%
                    </span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-stone-100">
                    <div
                      className="h-full rounded-full bg-sky-600 transition-all duration-500"
                      style={{ width: `${margaretState.trustLevel}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl bg-stone-50 px-3 py-2 text-xs">
                  <span className="text-stone-600">Shower Consent</span>
                  <span className="font-semibold capitalize text-stone-900">
                    {margaretState.showerAgreement}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2">
                <Brain className="h-4 w-4 text-teal-700" />
                <h3 className="text-sm font-semibold text-stone-900">
                  Margaret’s Session Memory
                </h3>
              </div>
              {margaretState.rememberedFacts.length === 0 ? (
                <p className="mt-2 text-xs text-stone-500">
                  No personal details or promises established yet. Introduce
                  yourself or offer a comfort option.
                </p>
              ) : (
                <ul className="mt-2.5 space-y-1.5">
                  {margaretState.rememberedFacts.map((fact) => (
                    <li
                      key={fact}
                      className="flex items-start gap-2 text-xs text-stone-700"
                    >
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" />
                      <span>{fact}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-semibold text-stone-900">
                Session Usage & Cost
              </h3>
              <div className="mt-2 space-y-1 text-xs text-stone-600">
                <div className="flex justify-between">
                  <span>Input / Output tokens</span>
                  <span className="font-mono text-stone-900">
                    {usage.inputTokens} / {usage.outputTokens}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Voice (Web Speech API)</span>
                  <span className="font-mono text-stone-900">$0.00</span>
                </div>
                <div className="flex justify-between border-t border-stone-100 pt-1.5 font-medium text-stone-900">
                  <span>Est. LLM cost</span>
                  <span className="font-mono">
                    ${estimatedCostUsd.toFixed(5)}
                  </span>
                </div>
              </div>
            </div>
          </aside>
        )}
      </main>

      {/* End-of-Session Feedback Section */}
      {feedback && (
        <section className="mx-auto max-w-6xl px-4 pb-10 sm:px-6">
          <div className="rounded-2xl border border-teal-200 bg-white p-6 shadow-md">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
              <div>
                <h2 className="text-lg font-semibold text-stone-900">
                  Session Feedback: Communication, Consent & Dignity
                </h2>
                <p className="mt-1 text-sm text-stone-600">
                  {feedback.overallSummary}
                </p>
              </div>
              <button
                type="button"
                onClick={handleReset}
                className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
              >
                Start New Practice Session
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
              {(
                [
                  ['Communication', feedback.communication],
                  ['Consent', feedback.consent],
                  ['Dignity', feedback.dignity],
                ] as const
              ).map(([title, pillar]) => (
                <div
                  key={title}
                  className="rounded-xl border border-stone-200 bg-stone-50 p-4"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-stone-900">
                      {title}
                    </h3>
                    <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-bold text-teal-800">
                      {pillar.score} / 5
                    </span>
                  </div>
                  <div className="mt-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                      Strengths
                    </p>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-stone-700">
                      {pillar.strengths.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="mt-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">
                      To Improve
                    </p>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-stone-700">
                      {pillar.improvements.map((imp) => (
                        <li key={imp}>{imp}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 rounded-xl border border-teal-100 bg-teal-50 px-4 py-3 text-xs text-teal-900">
              <span className="font-semibold">Next Practice Tip: </span>
              {feedback.nextPracticeTip}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
