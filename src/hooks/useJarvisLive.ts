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

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function float32ToPcm16Base64(float32: Float32Array): string {
  const pcm16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    pcm16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  return bytesToBase64(new Uint8Array(pcm16.buffer));
}

function encodeWav16kBase64(chunks: Float32Array[], sampleRate = 16000): string {
  let totalSamples = 0;
  for (const c of chunks) totalSamples += c.length;

  const dataByteLength = totalSamples * 2;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeStr(36, 'data');
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (const chunk of chunks) {
    for (let i = 0; i < chunk.length; i++) {
      const clamped = Math.max(-1, Math.min(1, chunk[i]));
      const int16 = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
      view.setInt16(offset, int16, true);
      offset += 2;
    }
  }

  return bytesToBase64(new Uint8Array(buffer));
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const len = binary.length;
  const buffer = new ArrayBuffer(len);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return buffer;
}

function base64Pcm16ToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const buffer = base64ToArrayBuffer(base64);
  const view = new DataView(buffer);
  const sampleCount = Math.floor(buffer.byteLength / 2);
  const float32 = new Float32Array(new ArrayBuffer(sampleCount * 4));
  for (let i = 0; i < sampleCount; i++) {
    const int16 = view.getInt16(i * 2, true);
    float32[i] = int16 / 32768;
  }
  return float32;
}

function computeRms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    sum += samples[i] * samples[i];
  }
  return Math.sqrt(sum / samples.length);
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
  const transportModeRef = useRef<'websocket' | 'serverless'>('websocket');
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const inputAnalyserRef = useRef<AnalyserNode | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);

  const isMutedRef = useRef(false);
  const isJarvisSpeakingRef = useRef(false);
  const isTurnBusyRef = useRef(false);
  const isSessionActiveRef = useRef(false);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const pendingPromptRef = useRef<string | null>(null);

  // Refs for latest settings inside async/audio callbacks
  const transcriptRef = useRef<TranscriptEntry[]>([]);
  const voiceNameRef = useRef(voiceName);
  const languageFocusRef = useRef(languageFocus);
  const toneNuanceRef = useRef(toneNuance);

  // Serverless VAD buffers
  const preRollRef = useRef<Float32Array[]>([]);
  const utteranceChunksRef = useRef<Float32Array[]>([]);
  const vadActiveRef = useRef(false);
  const silenceMsRef = useRef(0);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    isJarvisSpeakingRef.current = isJarvisSpeaking;
  }, [isJarvisSpeaking]);

  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  useEffect(() => {
    voiceNameRef.current = voiceName;
  }, [voiceName]);

  useEffect(() => {
    languageFocusRef.current = languageFocus;
  }, [languageFocus]);

  useEffect(() => {
    toneNuanceRef.current = toneNuance;
  }, [toneNuance]);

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
    isSessionActiveRef.current = false;
    isTurnBusyRef.current = false;
    vadActiveRef.current = false;
    silenceMsRef.current = 0;
    preRollRef.current = [];
    utteranceChunksRef.current = [];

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

  const playWavBase64 = useCallback(async (base64Wav: string) => {
    const outputCtx = outputCtxRef.current;
    const outputAnalyser = outputAnalyserRef.current;
    if (!outputCtx || !outputAnalyser || !base64Wav) return;

    if (outputCtx.state === 'suspended') {
      await outputCtx.resume().catch(() => {});
    }

    const wavBuffer = base64ToArrayBuffer(base64Wav);
    const decoded = await outputCtx.decodeAudioData(wavBuffer);
    const source = outputCtx.createBufferSource();
    source.buffer = decoded;
    source.connect(outputAnalyser);

    stopQueuedOutputAudio();
    activeSourcesRef.current.add(source);
    setIsJarvisSpeaking(true);

    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0) {
        setIsJarvisSpeaking(false);
      }
    };

    source.start();
  }, [stopQueuedOutputAudio]);

  const submitServerlessTurn = useCallback(
    async (opts: { audioBase64?: string; text?: string }) => {
      if (isTurnBusyRef.current) return;
      isTurnBusyRef.current = true;

      try {
        const res = await fetch('/api/voice-turn', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64: opts.audioBase64,
            audioMimeType: opts.audioBase64 ? 'audio/wav' : undefined,
            text: opts.text,
            history: transcriptRef.current.map((t) => ({
              speaker: t.speaker,
              text: t.text,
            })),
            voiceName: voiceNameRef.current,
            languageFocus: languageFocusRef.current,
            toneNuance: toneNuanceRef.current,
          }),
        });

        const data = (await res.json()) as {
          userText?: string;
          replyText?: string;
          audioBase64?: string;
          error?: string;
        };

        if (!res.ok) {
          throw new Error(data.error || 'Voice request failed.');
        }

        const spokenUser = (data.userText ?? '').trim();
        const reply = (data.replyText ?? '').trim();
        if (!spokenUser && !reply) {
          return;
        }

        setTranscript((prev) => {
          const next = [...prev.map((e) => ({ ...e, isFinal: true }))];
          if (spokenUser && !opts.text) {
            next.push({
              id: `${Date.now()}-u`,
              speaker: 'claire',
              text: spokenUser,
              timestamp: formatTimeNow(),
              isFinal: true,
            });
          }
          if (reply) {
            next.push({
              id: `${Date.now()}-j`,
              speaker: 'jarvis',
              text: reply,
              timestamp: formatTimeNow(),
              isFinal: true,
            });
          }
          return next;
        });

        if (data.audioBase64 && isSessionActiveRef.current) {
          await playWavBase64(data.audioBase64);
        }
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to reach Jarvis voice endpoint.';
        setErrorMessage(msg);
      } finally {
        isTurnBusyRef.current = false;
      }
    },
    [playWavBase64]
  );

  const connect = useCallback(
    async (initialPrompt?: string) => {
      if (connectionState === 'connecting' || connectionState === 'connected') {
        if (initialPrompt) {
          if (
            transportModeRef.current === 'websocket' &&
            wsRef.current?.readyState === WebSocket.OPEN
          ) {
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
          } else if (transportModeRef.current === 'serverless') {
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
            submitServerlessTurn({ text: initialPrompt });
          }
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

        // Create and unlock AudioContexts synchronously inside the tap gesture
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

        // Detect whether persistent WebSocket (/live) is supported by this host
        let supportsLiveWebSocket = true;
        try {
          const healthRes = await fetch('/api/health');
          if (healthRes.ok) {
            const health = (await healthRes.json()) as {
              configured?: boolean;
              liveWebSocket?: boolean;
            };
            if (health.configured === false) {
              throw new Error(
                'GEMINI_API_KEY is not configured in environment variables.'
              );
            }
            supportsLiveWebSocket = Boolean(health.liveWebSocket);
          }
        } catch (err) {
          if (err instanceof Error && err.message.includes('GEMINI_API_KEY')) {
            throw err;
          }
          supportsLiveWebSocket = false;
        }

        const activateServerlessMode = () => {
          transportModeRef.current = 'serverless';
          isSessionActiveRef.current = true;
          setConnectionState('connected');

          processor.onaudioprocess = (event) => {
            if (!isSessionActiveRef.current || isMutedRef.current) return;
            if (isJarvisSpeakingRef.current || isTurnBusyRef.current) return;

            const rawChannel = event.inputBuffer.getChannelData(0);
            const resampled = downsampleFloat32(rawChannel, inputCtx.sampleRate, 16000);
            const copy = new Float32Array(resampled);
            const rms = computeRms(copy);
            const frameMs = (copy.length / 16000) * 1000;

            if (!vadActiveRef.current) {
              preRollRef.current.push(copy);
              if (preRollRef.current.length > 2) {
                preRollRef.current.shift();
              }
              if (rms > 0.018) {
                vadActiveRef.current = true;
                silenceMsRef.current = 0;
                utteranceChunksRef.current = [...preRollRef.current];
              }
            } else {
              utteranceChunksRef.current.push(copy);
              if (rms > 0.015) {
                silenceMsRef.current = 0;
              } else {
                silenceMsRef.current += frameMs;
                if (silenceMsRef.current >= 1000) {
                  const chunks = utteranceChunksRef.current;
                  vadActiveRef.current = false;
                  silenceMsRef.current = 0;
                  utteranceChunksRef.current = [];
                  preRollRef.current = [];

                  const totalSamples = chunks.reduce((acc, c) => acc + c.length, 0);
                  if (totalSamples >= 16000 * 0.35) {
                    const wavBase64 = encodeWav16kBase64(chunks, 16000);
                    submitServerlessTurn({ audioBase64: wavBase64 });
                  }
                }
              }
            }
          };

          if (pendingPromptRef.current) {
            const textToSend = pendingPromptRef.current;
            pendingPromptRef.current = null;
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
            submitServerlessTurn({ text: textToSend });
          }
        };

        if (!supportsLiveWebSocket) {
          activateServerlessMode();
          return;
        }

        // Primary path: Real-time Gemini Live WebSocket
        transportModeRef.current = 'websocket';
        isSessionActiveRef.current = true;
        let wsOpened = false;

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
            };

            if (msg.type === 'ready') {
              wsOpened = true;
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
          // If WebSocket failed before opening (e.g., proxy blocked WS), fall back cleanly to serverless voice turns
          if (!wsOpened && isSessionActiveRef.current) {
            wsRef.current = null;
            activateServerlessMode();
            return;
          }
          setErrorMessage('Unable to establish real-time voice WebSocket connection.');
          setConnectionState('error');
          cleanupAudioAndSocket();
        };

        ws.onclose = () => {
          if (transportModeRef.current === 'serverless') return;
          if (!wsOpened && isSessionActiveRef.current) {
            wsRef.current = null;
            activateServerlessMode();
            return;
          }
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
      submitServerlessTurn,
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
      if (
        transportModeRef.current === 'websocket' &&
        wsRef.current?.readyState === WebSocket.OPEN
      ) {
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
      } else if (
        transportModeRef.current === 'serverless' &&
        connectionState === 'connected'
      ) {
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
        submitServerlessTurn({ text: trimmed });
      } else {
        connect(trimmed);
      }
    },
    [connect, connectionState, submitServerlessTurn]
  );

  const updateLiveContext = useCallback(
    (nextLang: LanguageFocus, nextTone: ToneNuance) => {
      if (
        transportModeRef.current === 'websocket' &&
        wsRef.current?.readyState === WebSocket.OPEN
      ) {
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
