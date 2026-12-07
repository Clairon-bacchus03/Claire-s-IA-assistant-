import React, { useEffect, useState } from 'react';
import { ToneNuance } from '../data/claireProfile';

export interface LiveVoiceOption {
  id: string;
  display_name: string;
  description: string;
  gender: string;
  language_code: string;
  accent: string;
  pitch: string;
}

interface VoiceSettingsProps {
  selectedVoice: string;
  onSelectVoice: (voiceId: string) => void;
  toneNuance: ToneNuance;
  onSelectTone: (tone: ToneNuance) => void;
  isConnected: boolean;
}

const TONE_OPTIONS: { id: ToneNuance; label: string; summary: string }[] = [
  {
    id: 'parisian',
    label: 'Parisian Warmth',
    summary:
      'Composed French sensibility, understated humour, and gentle bilingual expressions.',
  },
  {
    id: 'executive',
    label: 'Executive Brief',
    summary:
      'Crisp, structured, and concise—tailored for high-stakes ACO interview preparation.',
  },
  {
    id: 'coach',
    label: 'Bilingual Coach',
    summary:
      'Patient, encouraging cadence across French, English, and intermediate Mandarin.',
  },
];

export const VoiceSettings: React.FC<VoiceSettingsProps> = ({
  selectedVoice,
  onSelectVoice,
  toneNuance,
  onSelectTone,
  isConnected,
}) => {
  const [voices, setVoices] = useState<LiveVoiceOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadVoices() {
      setIsLoading(true);
      setFetchError(null);
      try {
        const res = await fetch('/api/voices');
        const data = (await res.json()) as {
          voices?: LiveVoiceOption[];
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || 'Unable to fetch Live API male voices.');
        }
        if (!cancelled && data.voices) {
          setVoices(data.voices);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setFetchError(
            err instanceof Error ? err.message : 'Failed to load voice catalogue.'
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    loadVoices();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section id="voice" className="border-t border-white/[0.08] py-16 md:py-20">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs tracking-[0.14em] text-[#D4AF37] uppercase">
            Vocal Register & Nuance
          </p>
          <h2 className="mt-3 font-serif text-3xl font-normal tracking-tight text-[#F4F1EA]">
            Tone & Male Voice Selection
          </h2>
        </div>
        {isConnected && (
          <p className="text-xs text-[#A19E95]">
            Tone updates immediately · Voice timbre applies on next session
          </p>
        )}
      </div>

      {/* Tone Nuance Selector */}
      <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
        {TONE_OPTIONS.map((option) => {
          const active = toneNuance === option.id;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => onSelectTone(option.id)}
              className={`flex flex-col items-start border p-6 text-left transition-colors duration-200 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D4AF37] ${
                active
                  ? 'border-[#D4AF37]/70 bg-[#0D0D10]'
                  : 'border-white/[0.08] bg-[#070709] hover:border-white/[0.2]'
              }`}
            >
              <span className="font-serif text-xl font-normal text-[#F4F1EA]">
                {option.label}
              </span>
              <span className="mt-2 text-sm leading-relaxed text-[#A19E95]">
                {option.summary}
              </span>
              <span
                className={`mt-4 text-xs font-medium ${
                  active ? 'text-[#D4AF37]' : 'text-[#6E6B63]'
                }`}
              >
                {active ? 'Active nuance' : 'Select nuance'}
              </span>
            </button>
          );
        })}
      </div>

      {/* Live API Male Voices */}
      <div className="mt-12">
        <div className="flex items-baseline justify-between border-b border-white/[0.08] pb-3">
          <h3 className="font-serif text-xl font-normal text-[#F4F1EA]">
            Male Vocal Timbres
          </h3>
          <span className="text-xs text-[#A19E95]">
            Curated from Gemini Live API
          </span>
        </div>

        {isLoading && (
          <p className="py-8 text-sm text-[#A19E95]">
            Loading male voice registers...
          </p>
        )}

        {fetchError && (
          <div className="mt-4 border border-amber-500/30 bg-[#0B0B0D] px-5 py-4 text-sm text-amber-200">
            {fetchError}
          </div>
        )}

        {!isLoading && !fetchError && voices.length > 0 && (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {voices.map((voice) => {
              const isSelected = selectedVoice === voice.id;
              return (
                <button
                  key={voice.id}
                  type="button"
                  onClick={() => onSelectVoice(voice.id)}
                  className={`flex flex-col justify-between border p-5 text-left transition-colors duration-200 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D4AF37] ${
                    isSelected
                      ? 'border-[#D4AF37]/70 bg-[#0D0D10]'
                      : 'border-white/[0.08] bg-[#070709] hover:border-white/[0.2]'
                  }`}
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-base font-medium text-[#F4F1EA]">
                        {voice.display_name}
                      </span>
                      <span className="font-mono text-xs text-[#A19E95]">
                        {voice.pitch}
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[#A19E95]">
                      {voice.description}
                    </p>
                  </div>
                  <p className="mt-4 text-xs text-[#A19E95]">
                    {voice.accent} · {isSelected ? 'Selected' : 'Use voice'}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
