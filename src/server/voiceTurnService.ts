import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  buildJarvisSystemInstruction,
  type LanguageFocus,
  type ToneNuance,
} from '../data/claireProfile.ts';

export const CURATED_MALE_VOICES = [
  {
    id: 'Charon',
    display_name: 'Charon',
    description: 'Calm, poised baritone suited to French-inflected executive dialogue.',
    gender: 'male',
    language_code: 'multilingual',
    accent: 'Warm / Measured',
    pitch: 'Low-Mid',
  },
  {
    id: 'Fenrir',
    display_name: 'Fenrir',
    description: 'Resonant, confident male voice with crisp articulation.',
    gender: 'male',
    language_code: 'multilingual',
    accent: 'Direct / Grounded',
    pitch: 'Deep',
  },
  {
    id: 'Orus',
    display_name: 'Orus',
    description: 'Refined, steady cadence ideal for interview coaching and briefings.',
    gender: 'male',
    language_code: 'multilingual',
    accent: 'Balanced / Formal',
    pitch: 'Medium',
  },
  {
    id: 'Puck',
    display_name: 'Puck',
    description: 'Expressive, lighter male register with natural conversational warmth.',
    gender: 'male',
    language_code: 'multilingual',
    accent: 'Light / Conversational',
    pitch: 'Mid-High',
  },
];

let sharedAi: GoogleGenAI | null = null;
let sharedV1BetaAi: GoogleGenAI | null = null;

function getAiClients() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add GEMINI_API_KEY to your environment variables.'
    );
  }
  if (!sharedAi) {
    sharedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  if (!sharedV1BetaAi) {
    sharedV1BetaAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return { ai: sharedAi, v1betaAi: sharedV1BetaAi };
}

export async function listMaleVoices() {
  const { v1betaAi } = getAiClients();
  const response = await v1betaAi.voices.list({
    type: ['prebuilt'],
    gender: ['male'],
    page_size: 100,
  });

  const apiVoices = response.voices ?? [];
  const curatedIds = new Set(CURATED_MALE_VOICES.map((v) => v.id.toLowerCase()));

  const frenchOrMultilingual = apiVoices
    .filter((v) => {
      const lang = (v.language_code ?? '').toLowerCase();
      const accent = (v.accent ?? '').toLowerCase();
      const id = (v.id ?? '').toLowerCase();
      return (
        curatedIds.has(id) ||
        lang.startsWith('fr') ||
        accent.includes('french') ||
        lang === 'en-us' ||
        lang === 'en-gb'
      );
    })
    .slice(0, 12)
    .map((v) => ({
      id: v.id ?? 'Charon',
      display_name: v.display_name || v.id || 'Voice',
      description: v.description || 'Preset male voice from Gemini Live.',
      gender: v.gender || 'male',
      language_code: v.language_code || 'multilingual',
      accent: v.accent || 'Natural',
      pitch: v.pitch || 'Medium',
    }));

  const mergedMap = new Map<string, (typeof CURATED_MALE_VOICES)[number]>();
  for (const preset of CURATED_MALE_VOICES) {
    const matched = apiVoices.find(
      (v) => (v.id ?? '').toLowerCase() === preset.id.toLowerCase()
    );
    mergedMap.set(preset.id, {
      ...preset,
      description: matched?.description || preset.description,
      language_code: matched?.language_code || preset.language_code,
      accent: matched?.accent || preset.accent,
      pitch: matched?.pitch || preset.pitch,
    });
  }
  for (const v of frenchOrMultilingual) {
    if (!mergedMap.has(v.id)) {
      mergedMap.set(v.id, v);
    }
  }

  return Array.from(mergedMap.values());
}

export interface VoiceTurnInput {
  audioBase64?: string;
  audioMimeType?: string;
  text?: string;
  history?: Array<{ speaker: 'claire' | 'jarvis'; text: string }>;
  voiceName?: string;
  languageFocus?: LanguageFocus;
  toneNuance?: ToneNuance;
}

async function withRetry<T>(fn: () => Promise<T>, attempts = 2): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i <= attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('429');
      if (!isTransient || i === attempts) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 500 * (i + 1)));
    }
  }
  throw lastError;
}

export async function processVoiceTurn(input: VoiceTurnInput) {
  const { ai, v1betaAi } = getAiClients();
  const languageFocus = input.languageFocus ?? 'auto';
  const toneNuance = input.toneNuance ?? 'parisian';
  const voiceName = input.voiceName || 'Charon';

  let userText = (input.text ?? '').trim();

  if (!userText && input.audioBase64) {
    const transcribeResp = await withRetry(() =>
      ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: input.audioMimeType || 'audio/wav',
                data: input.audioBase64,
              },
            },
            {
              text: 'Transcribe the spoken audio accurately in its original language (French, English, or Mandarin Chinese). Output only the spoken transcript without commentary. If there is no intelligible speech, output nothing.',
            },
          ],
        },
      })
    );
    userText = (transcribeResp.text ?? '').trim();
  }

  if (!userText) {
    return {
      userText: '',
      replyText: '',
      audioBase64: '',
      audioMimeType: 'audio/wav',
    };
  }

  const contents = (input.history ?? [])
    .slice(-12)
    .filter((item) => item.text.trim().length > 0)
    .map((item) => ({
      role: item.speaker === 'jarvis' ? ('model' as const) : ('user' as const),
      parts: [{ text: item.text }],
    }));

  contents.push({
    role: 'user' as const,
    parts: [{ text: userText }],
  });

  const textResp = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents,
      config: {
        systemInstruction: buildJarvisSystemInstruction(languageFocus, toneNuance),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    })
  );

  const replyText =
    (textResp.text ?? '').trim() ||
    "Avec plaisir, Claire. Pourriez-vous répéter cela ?";

  const ttsStyle =
    toneNuance === 'executive'
      ? 'Calm, articulate, professional French male executive assistant speaking with measured precision'
      : toneNuance === 'coach'
        ? 'Warm, attentive, encouraging French male mentor speaking clearly with gentle Parisian warmth'
        : 'Refined, warm, poised French male voice assistant with natural Parisian cadence and subtle French accent when speaking English';

  const ttsResp = await withRetry(() =>
    v1betaAi.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: replyText,
              speechMetadata: {
                style: ttsStyle,
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
      },
    })
  );

  const audioBase64 =
    ttsResp.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data ?? '';

  return {
    userText,
    replyText,
    audioBase64,
    audioMimeType: 'audio/wav',
  };
}
