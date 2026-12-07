import { useCallback, useEffect, useRef, useState } from 'react';
import { LanguageFocus, ToneNuance } from '../data/claireProfile';

export type ConnectionState = 'idle' | 'connecting' | 'connected' | 'error';

export interface TranscriptEntry {
  id: string;
  speaker: 'claire' | 'jarvis';
  text: string;
  timestamp: string;
  isFinal: boolean;
}

interface UseJarvisLiveOptions {
  voiceName: string;
  languageFocus: LanguageFocus;
  toneNuance: ToneNuance;
}

function formatTimeNow(): string {
  const now = new Date();
  return now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function createAudioContext(preferredRate: number): AudioContext {
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  try {
    return new Ctx({ sampleRate: preferredRate });
  } catch {
    return new Ctx();
  }
}

function downsampleFloat32(
  input: Float32Array,
  inputSampleRate: number,
  targetSampleRate = 16000
): Float32Array {
  if (inputSampleRate === targetSampleRate) {
    return input;
  }
  const ratio = inputSampleRate / targetSampleRate;
  const outputLength = Math.max(1, Math.round(input.length / ratio));
  const result = new Float32Array(outputLength);
  for (let i = 0; i < outputLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      sum += input[j];
      count++;
    }
    result[i] = count > 0 ? sum / count : input[Math.min(start, input.length - 1)];
  }
  return result;
}

function float32ToPcm16Base64(float32: Float32Array): string {
  const pcm16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    pcm16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }

  const bytes = new Uint8Array(pcm16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const float32 = new Float32Array(new ArrayBuffer(sampleCount * 4));
  for (let i = 0; i < sampleCount; i++) {
    const int16 = view.getInt16(i * 2, true);
    float32[i] = int16 / 32768;
  }
  return float32;
}

export function useJarvisLive({
  voiceName,
  languageFocus,
  toneNuance,
}: UseJarvisLiveOptions) {
  const [connectionState, setConnectionState] = useState<ConnectionState>('idle');
  const [isMuted, setIsMuted] = useState(false);
  const [isJarvisSpeaking, setIsJarvisSpeaking] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const inputAnalyserRef = useRef<AnalyserNode | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);

  const isMutedRef = useRef(false);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const pendingPromptRef = useRef<string | null>(null);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  // Session duration timer
  useEffect(() => {
    if (connectionState !== 'connected') {
      if (connectionState === 'idle') {
        setElapsedSeconds(0);
      }
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [connectionState]);

  const stopQueuedOutputAudio = useCallback(() => {
    for (const source of activeSourcesRef.current) {
      try {
        source.stop();
        source.disconnect();
      } catch {
        // Ignore already stopped nodes
      }
    }
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
    setIsJarvisSpeaking(false);
  }, []);

  const cleanupAudioAndSocket = useCallback(() => {
    stopQueuedOutputAudio();

    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      try {
        processorRef.current.disconnect();
      } catch {
        // Ignore
      }
      processorRef.current = null;
    }

    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }

    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }

    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }

    inputAnalyserRef.current = null;
    outputAnalyserRef.current = null;

    if (wsRef.current) {
      const ws = wsRef.current;
      wsRef.current = null;
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
    }
  }, [stopQueuedOutputAudio]);

  useEffect(() => {
    return () => {
      cleanupAudioAndSocket();
    };
  }, [cleanupAudioAndSocket]);

  const appendTranscriptDelta = useCallback(
    (speaker: 'claire' | 'jarvis', delta: string) => {
      if (!delta) return;
      setTranscript((prev) => {
        const last = prev[prev.length - 1];
        if (last && last.speaker === speaker && !last.isFinal) {
          const updated = [...prev];
          updated[updated.length - 1] = {
            ...last,
            text: last.text + delta,
          };
          return updated;
        }
        // Finalize any previous open turn from the other speaker
        const finalized = prev.map((item, idx) =>
          idx === prev.length - 1 ? { ...item, isFinal: true } : item
        );
        return [
          ...finalized,
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            speaker,
            text: delta,
            timestamp: formatTimeNow(),
            isFinal: false,
          },
        ];
      });
    },
    []
  );

  const finalizeCurrentTurns = useCallback(() => {
    setTranscript((prev) =>
      prev.map((entry) => (entry.isFinal ? entry : { ...entry, isFinal: true }))
    );
  }, []);

  const playPcmChunk = useCallback((base64Audio: string) => {
    const outputCtx = outputCtxRef.current;
    const outputAnalyser = outputAnalyserRef.current;
    if (!outputCtx || !outputAnalyser) return;

    if (outputCtx.state === 'suspended') {
      outputCtx.resume().catch(() => {});
    }

    const float32 = base64Pcm16ToFloat32(base64Audio);
    if (float32.length === 0) return;

    const buffer = outputCtx.createBuffer(1, float32.length, 24000);
    buffer.copyToChannel(float32, 0);

    const source = outputCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(outputAnalyser);

    const now = outputCtx.currentTime;
    if (nextStartTimeRef.current < now) {
      nextStartTimeRef.current = now + 0.02;
    }

    const startTime = nextStartTimeRef.current;
    nextStartTimeRef.current = startTime + buffer.duration;

    activeSourcesRef.current.add(source);
    setIsJarvisSpeaking(true);

    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0) {
        setIsJarvisSpeaking(false);
      }
    };

    source.start(startTime);
  }, []);

  const connect = useCallback(
    async (initialPrompt?: string) => {
      if (connectionState === 'connecting' || connectionState === 'connected') {
        if (initialPrompt && wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'text', text: initialPrompt }));
          setTranscript((prev) => [
            ...prev.map((e) => ({ ...e, isFinal: true })),
            {
              id: `${Date.now()}-typed`,
              speaker: 'claire',
              text: initialPrompt,
              timestamp: formatTimeNow(),
              isFinal: true,
            },
          ]);
        }
        return;
      }

      setErrorMessage(null);
      setConnectionState('connecting');
      pendingPromptRef.current = initialPrompt ?? null;

      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error(
            'Microphone access is unavailable in this browser. Please open the link in Safari or Chrome over HTTPS.'
          );
        }

        // Create and unlock AudioContexts synchronously inside the tap gesture (critical for iOS Safari / mobile)
        const inputCtx = createAudioContext(16000);
        const outputCtx = createAudioContext(24000);
        inputCtxRef.current = inputCtx;
        outputCtxRef.current = outputCtx;
        inputCtx.resume().catch(() => {});
        outputCtx.resume().catch(() => {});

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        mediaStreamRef.current = stream;

        if (inputCtx.state === 'suspended') {
          await inputCtx.resume().catch(() => {});
        }
        if (outputCtx.state === 'suspended') {
          await outputCtx.resume().catch(() => {});
        }

        const inputAnalyser = inputCtx.createAnalyser();
        inputAnalyser.fftSize = 128;
        inputAnalyser.smoothingTimeConstant = 0.8;
        inputAnalyserRef.current = inputAnalyser;

        const outputAnalyser = outputCtx.createAnalyser();
        outputAnalyser.fftSize = 128;
        outputAnalyser.smoothingTimeConstant = 0.8;
        outputAnalyser.connect(outputCtx.destination);
        outputAnalyserRef.current = outputAnalyser;

        const source = inputCtx.createMediaStreamSource(stream);
        const processor = inputCtx.createScriptProcessor(4096, 1, 1);
        const silentGain = inputCtx.createGain();
        silentGain.gain.value = 0;

        source.connect(inputAnalyser);
        inputAnalyser.connect(processor);
        processor.connect(silentGain);
        silentGain.connect(inputCtx.destination);
        processorRef.current = processor;

        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const params = new URLSearchParams({
          voice: voiceName,
          lang: languageFocus,
          tone: toneNuance,
        });
        const ws = new WebSocket(`${protocol}//${window.location.host}/live?${params.toString()}`);
        wsRef.current = ws;

        processor.onaudioprocess = (event) => {
          if (isMutedRef.current) return;
          if (ws.readyState !== WebSocket.OPEN) return;
          const rawChannel = event.inputBuffer.getChannelData(0);
          const resampled = downsampleFloat32(rawChannel, inputCtx.sampleRate, 16000);
          const base64Audio = float32ToPcm16Base64(resampled);
          ws.send(JSON.stringify({ type: 'audio', audio: base64Audio }));
        };

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data) as {
              type: string;
              data?: string;
              text?: string;
              message?: string;
              reason?: string;
            };

            if (msg.type === 'ready') {
              setConnectionState('connected');
              if (pendingPromptRef.current) {
                const textToSend = pendingPromptRef.current;
                pendingPromptRef.current = null;
                ws.send(JSON.stringify({ type: 'text', text: textToSend }));
                setTranscript((prev) => [
                  ...prev.map((e) => ({ ...e, isFinal: true })),
                  {
                    id: `${Date.now()}-starter`,
                    speaker: 'claire',
                    text: textToSend,
                    timestamp: formatTimeNow(),
                    isFinal: true,
                  },
                ]);
              }
            } else if (msg.type === 'audio' && msg.data) {
              playPcmChunk(msg.data);
            } else if (msg.type === 'inputTranscript' && msg.text) {
              appendTranscriptDelta('claire', msg.text);
            } else if (msg.type === 'outputTranscript' && msg.text) {
              appendTranscriptDelta('jarvis', msg.text);
            } else if (msg.type === 'interrupted') {
              stopQueuedOutputAudio();
              finalizeCurrentTurns();
            } else if (msg.type === 'turnComplete') {
              finalizeCurrentTurns();
            } else if (msg.type === 'error') {
              setErrorMessage(msg.message || 'Voice session encountered an error.');
              setConnectionState('error');
              cleanupAudioAndSocket();
            } else if (msg.type === 'closed') {
              setConnectionState((curr) => (curr === 'error' ? 'error' : 'idle'));
              cleanupAudioAndSocket();
            }
          } catch {
            // Ignore malformed message
          }
        };

        ws.onerror = () => {
          setErrorMessage('Unable to establish real-time voice WebSocket connection.');
          setConnectionState('error');
          cleanupAudioAndSocket();
        };

        ws.onclose = () => {
          setConnectionState((curr) => (curr === 'error' ? 'error' : 'idle'));
          cleanupAudioAndSocket();
        };
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : 'Microphone permission or audio initialization failed.';
        setErrorMessage(message);
        setConnectionState('error');
        cleanupAudioAndSocket();
      }
    },
    [
      appendTranscriptDelta,
      cleanupAudioAndSocket,
      connectionState,
      finalizeCurrentTurns,
      languageFocus,
      playPcmChunk,
      stopQueuedOutputAudio,
      toneNuance,
      voiceName,
    ]
  );

  const disconnect = useCallback(() => {
    finalizeCurrentTurns();
    cleanupAudioAndSocket();
    setConnectionState('idle');
    setIsMuted(false);
  }, [cleanupAudioAndSocket, finalizeCurrentTurns]);

  const sendTextMessage = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'text', text: trimmed }));
        setTranscript((prev) => [
          ...prev.map((e) => ({ ...e, isFinal: true })),
          {
            id: `${Date.now()}-msg`,
            speaker: 'claire',
            text: trimmed,
            timestamp: formatTimeNow(),
            isFinal: true,
          },
        ]);
      } else {
        connect(trimmed);
      }
    },
    [connect]
  );

  const updateLiveContext = useCallback(
    (nextLang: LanguageFocus, nextTone: ToneNuance) => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'context',
            languageFocus: nextLang,
            toneNuance: nextTone,
          })
        );
      }
    },
    []
  );

  const clearTranscript = useCallback(() => {
    setTranscript([]);
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  return {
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
  };
}
