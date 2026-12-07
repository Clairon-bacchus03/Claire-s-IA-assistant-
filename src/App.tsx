import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Mic, MicOff, Send, Square, Trash2 } from 'lucide-react';
import { AcousticOrb } from './components/AcousticOrb';
import { ClaireDossier } from './components/ClaireDossier';
import { VoiceSettings } from './components/VoiceSettings';
import {
  LanguageFocus,
  STARTER_PROMPTS,
  ToneNuance,
} from './data/claireProfile';
import { useJarvisLive } from './hooks/useJarvisLive';

const LANGUAGE_OPTIONS: { id: LanguageFocus; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'fr', label: 'Français' },
  { id: 'en', label: 'English' },
  { id: 'zh', label: '中文' },
];

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function App() {
  const [selectedVoice, setSelectedVoice] = useState('Charon');
  const [languageFocus, setLanguageFocus] = useState<LanguageFocus>('auto');
  const [toneNuance, setToneNuance] = useState<ToneNuance>('parisian');
  const [draftText, setDraftText] = useState('');

  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  const {
    connectionState,
    isMuted,
    isJarvisSpeaking,
    errorMessage,
    transcript,
    elapsedSeconds,
    inputAnalyserRef,
    outputAnalyserRef,
    connect,
    disconnect,
    toggleMute,
    sendTextMessage,
    updateLiveContext,
    clearTranscript,
  } = useJarvisLive({
    voiceName: selectedVoice,
    languageFocus,
    toneNuance,
  });

  const isConnected = connectionState === 'connected';
  const isConnecting = connectionState === 'connecting';

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcript]);

  const handleToggleSession = () => {
    if (isConnected || isConnecting) {
      disconnect();
    } else {
      connect();
    }
  };

  const handleLanguageChange = (nextLang: LanguageFocus) => {
    setLanguageFocus(nextLang);
    updateLiveContext(nextLang, toneNuance);
  };

  const handleToneChange = (nextTone: ToneNuance) => {
    setToneNuance(nextTone);
    updateLiveContext(languageFocus, nextTone);
  };

  const handleStarterPrompt = (prompt: string) => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (isConnected) {
      sendTextMessage(prompt);
    } else {
      connect(prompt);
    }
  };

  const handleSendText = (event: React.FormEvent) => {
    event.preventDefault();
    if (!draftText.trim()) return;
    sendTextMessage(draftText);
    setDraftText('');
  };

  return (
    <div className="min-h-screen bg-[#050505] text-[#F4F1EA]">
      {/* 3-Zone Top Bar Contract */}
      <header className="border-b border-white/[0.08]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="#conversation"
            className="font-serif text-2xl font-normal tracking-tight text-[#F4F1EA] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D4AF37]"
          >
            Jarvis
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-8 text-sm text-[#A19E95]"
          >
            <a
              href="#conversation"
              className="transition-colors duration-200 hover:text-[#F4F1EA] hover:underline underline-offset-8 whitespace-nowrap shrink-0"
            >
              Conversation
            </a>
            <a
              href="#dossier"
              className="transition-colors duration-200 hover:text-[#F4F1EA] hover:underline underline-offset-8 whitespace-nowrap shrink-0"
            >
              Dossier
            </a>
            <a
              href="#voice"
              className="transition-colors duration-200 hover:text-[#F4F1EA] hover:underline underline-offset-8 whitespace-nowrap shrink-0"
            >
              Voice & Tone
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleToggleSession}
              className={`inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium transition-colors duration-200 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D4AF37] ${
                isConnected || isConnecting
                  ? 'border border-white/[0.16] bg-[#0B0B0D] text-[#F4F1EA] hover:border-[#D4AF37]/60'
                  : 'bg-[#F4F1EA] text-[#050505] hover:bg-[#D4AF37]'
              }`}
            >
              {isConnected || isConnecting ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  <span>End Session</span>
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  <span>Start Session</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6">
        {/* Main Voice Studio Split */}
        <section
          id="conversation"
          className="py-10 md:py-14"
        >
          {errorMessage && (
            <div
              role="alert"
              className="mb-8 flex flex-col justify-between gap-3 border border-amber-500/35 bg-[#0D0D10] px-5 py-4 text-sm text-amber-200 sm:flex-row sm:items-center"
            >
              <span>{errorMessage}</span>
              <button
                type="button"
                onClick={() => connect()}
                className="text-xs font-medium text-[#D4AF37] hover:underline whitespace-nowrap shrink-0 text-left"
              >
                Retry connection
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-stretch">
            {/* Left Column: Editorial Lead, Harmonic Orb & Controls */}
            <div className="flex flex-col justify-between lg:col-span-5">
              <div>
                <h1 className="font-serif text-4xl font-normal tracking-tight text-[#F4F1EA] [text-wrap:balance] sm:text-5xl">
                  Bonjour Claire.
                </h1>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs tracking-wide text-[#A19E95]">
                  <span>Français</span>
                  <span aria-hidden="true">·</span>
                  <span>English</span>
                  <span aria-hidden="true">·</span>
                  <span>中文</span>
                  <span aria-hidden="true">·</span>
                  <span>Voice: {selectedVoice}</span>
                </div>

                <AcousticOrb
                  connectionState={connectionState}
                  isMuted={isMuted}
                  isJarvisSpeaking={isJarvisSpeaking}
                  inputAnalyserRef={inputAnalyserRef}
                  outputAnalyserRef={outputAnalyserRef}
                  onToggleSession={handleToggleSession}
                />

                {/* Session Controls & Language Focus */}
                <div className="flex flex-col gap-4 border-t border-white/[0.08] pt-5">
                  <div className="flex items-center justify-between gap-4">
                    <div
                      role="group"
                      aria-label="Language focus"
                      className="inline-flex items-center border border-white/[0.1] bg-[#0B0B0D] p-1"
                    >
                      {LANGUAGE_OPTIONS.map((lang) => {
                        const active = languageFocus === lang.id;
                        return (
                          <button
                            key={lang.id}
                            type="button"
                            onClick={() => handleLanguageChange(lang.id)}
                            className={`px-3 py-1.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D4AF37] ${
                              active
                                ? 'bg-[#F4F1EA] text-[#050505]'
                                : 'text-[#A19E95] hover:text-[#F4F1EA]'
                            }`}
                          >
                            {lang.label}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={isConnected ? toggleMute : handleToggleSession}
                      className="inline-flex items-center gap-2 border border-white/[0.12] bg-[#0B0B0D] px-4 py-2 text-xs font-medium text-[#F4F1EA] transition-colors duration-150 hover:border-[#D4AF37]/60 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D4AF37]"
                    >
                      {isConnected ? (
                        isMuted ? (
                          <>
                            <MicOff className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                            <span>Unmute</span>
                          </>
                        ) : (
                          <>
                            <Mic className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
                            <span>Mute Mic</span>
                          </>
                        )
                      ) : (
                        <>
                          <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{isConnecting ? 'Connecting...' : 'Speak'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Starter Prompts */}
              <div className="mt-8 border-t border-white/[0.08] pt-5">
                <p className="text-xs tracking-[0.12em] text-[#A19E95] uppercase">
                  Suggested Prompts
                </p>
                <div className="mt-3 divide-y divide-white/[0.08]">
                  {STARTER_PROMPTS.map((starter) => (
                    <button
                      key={starter.id}
                      type="button"
                      onClick={() => handleStarterPrompt(starter.prompt)}
                      className="group flex w-full items-center justify-between gap-4 py-3 text-left transition-colors hover:text-[#D4AF37] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D4AF37]"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#F4F1EA] group-hover:text-[#D4AF37] truncate">
                          {starter.title}
                        </p>
                        <p className="mt-0.5 text-xs text-[#A19E95]">
                          {starter.languageLabel}
                        </p>
                      </div>
                      <ArrowRight
                        className="h-4 w-4 shrink-0 text-[#6E6B63] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-[#D4AF37]"
                        aria-hidden="true"
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Column: Live Editorial Transcript */}
            <div className="flex min-h-[540px] flex-col border border-white/[0.08] bg-[#0B0B0D] lg:col-span-7">
              <div className="flex items-center justify-between border-b border-white/[0.08] px-6 py-4">
                <div className="flex items-center gap-3 text-xs text-[#A19E95]">
                  <span className="font-medium text-[#F4F1EA]">Dialogue</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {isConnected
                      ? 'Live audio active'
                      : isConnecting
                        ? 'Opening session'
                        : 'Standby'}
                  </span>
                </div>

                <div className="flex items-center gap-4">
                  <span className="font-mono text-xs text-[#A19E95] tabular-nums">
                    {formatDuration(elapsedSeconds)}
                  </span>
                  {transcript.length > 0 && (
                    <button
                      type="button"
                      onClick={clearTranscript}
                      aria-label="Clear conversation transcript"
                      className="inline-flex items-center gap-1.5 text-xs text-[#A19E95] transition-colors hover:text-[#F4F1EA] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D4AF37]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-6 py-6">
                {transcript.length === 0 ? (
                  <div className="flex h-full flex-col justify-center py-12">
                    <p className="font-serif text-2xl font-normal text-[#F4F1EA]">
                      “À votre écoute, Claire.”
                    </p>
                    <p className="mt-3 max-w-md text-[15px] leading-relaxed text-[#A19E95]">
                      Start a voice session or pick a prompt to converse in
                      French, English with a subtle Parisian cadence, or
                      conversational Mandarin Chinese.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-white/[0.06]">
                    {transcript.map((entry) => (
                      <div key={entry.id} className="py-5 first:pt-0 last:pb-0">
                        <div className="flex items-baseline justify-between gap-4">
                          <span
                            className={`text-xs font-medium tracking-wide uppercase ${
                              entry.speaker === 'jarvis'
                                ? 'text-[#D4AF37]'
                                : 'text-[#F4F1EA]'
                            }`}
                          >
                            {entry.speaker === 'jarvis' ? 'Jarvis' : 'Claire'}
                          </span>
                          <span className="font-mono text-[11px] text-[#6E6B63] tabular-nums">
                            {entry.timestamp}
                          </span>
                        </div>
                        <p className="mt-2 max-w-[68ch] text-[15px] leading-relaxed text-[#E7E3DA]">
                          {entry.text}
                        </p>
                      </div>
                    ))}
                    <div ref={transcriptEndRef} />
                  </div>
                )}
              </div>

              {/* Optional Text Input for Silent Prompts or Clarifications */}
              <form
                onSubmit={handleSendText}
                className="flex items-center gap-3 border-t border-white/[0.08] px-5 py-3.5"
              >
                <input
                  type="text"
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  placeholder="Write to Jarvis in Français, English, or 中文..."
                  aria-label="Write a message to Jarvis"
                  className="flex-1 bg-transparent text-sm text-[#F4F1EA] placeholder-[#6E6B63] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!draftText.trim()}
                  className="inline-flex items-center gap-1.5 border border-white/[0.12] px-3.5 py-2 text-xs font-medium text-[#F4F1EA] transition-colors hover:border-[#D4AF37]/60 hover:text-[#D4AF37] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D4AF37]"
                >
                  <span>Send</span>
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </form>
            </div>
          </div>
        </section>

        {/* Claire Dumont Career Dossier & Original PDF */}
        <ClaireDossier onAskJarvis={handleStarterPrompt} />

        {/* Male Voice & Nuance Settings */}
        <VoiceSettings
          selectedVoice={selectedVoice}
          onSelectVoice={setSelectedVoice}
          toneNuance={toneNuance}
          onSelectTone={handleToneChange}
          isConnected={isConnected}
        />
      </main>

      <footer className="border-t border-white/[0.08] py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-6 text-xs text-[#6E6B63] sm:flex-row sm:items-center">
          <span>Claire Dumont · Personal Voice Edition</span>
          <div className="flex items-center gap-6">
            <a href="#conversation" className="hover:text-[#F4F1EA]">
              Conversation
            </a>
            <a href="#dossier" className="hover:text-[#F4F1EA]">
              Dossier
            </a>
            <a href="#voice" className="hover:text-[#F4F1EA]">
              Voice & Tone
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
