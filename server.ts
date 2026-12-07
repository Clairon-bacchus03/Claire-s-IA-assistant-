import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, type LiveServerMessage, Modality } from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';
import {
  buildJarvisSystemInstruction,
  type LanguageFocus,
  type ToneNuance,
} from './src/data/claireProfile.ts';
import {
  listMaleVoices,
  processVoiceTurn,
  type VoiceTurnInput,
} from './src/server/voiceTurnService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

// Dedicated module-scope Live API client (v1beta required for BidiGenerateContent and /voices)
const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // Fetch curated male voices from Live API /voices with real error propagation if key is missing
  app.get('/api/voices', async (_req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error:
            'GEMINI_API_KEY is not configured in Settings > Secrets. Please add it to enable Jarvis voice sessions.',
        });
        return;
      }

      const voices = await listMaleVoices();
      res.json({ voices });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Failed to retrieve Live voices.';
      console.error('Error listing Live API voices:', error);
      res.status(502).json({ error: message });
    }
  });

  // HTTP voice turn fallback route (mirrors Vercel /api/voice-turn serverless function)
  app.post('/api/voice-turn', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error:
            'GEMINI_API_KEY is not configured in Settings > Secrets.',
        });
        return;
      }
      const result = await processVoiceTurn((req.body ?? {}) as VoiceTurnInput);
      res.json(result);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Voice turn processing failed.';
      console.error('Error in /api/voice-turn:', error);
      res.status(502).json({ error: message });
    }
  });

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      configured: Boolean(process.env.GEMINI_API_KEY),
      liveWebSocket: true,
    });
  });

  const httpServer = http.createServer(app);

  // WebSocket server for real-time bidirectional audio with gemini-4-live
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url || '/', 'http://localhost');
    if (reqUrl.pathname === '/live') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  wss.on('connection', async (clientWs: WebSocket, req) => {
    if (!process.env.GEMINI_API_KEY) {
      clientWs.send(
        JSON.stringify({
          type: 'error',
          message:
            'GEMINI_API_KEY is not configured. Open Settings > Secrets to set your API key.',
        })
      );
      clientWs.close();
      return;
    }

    const reqUrl = new URL(req.url || '/live', 'http://localhost');
    const voiceName = reqUrl.searchParams.get('voice') || 'Charon';
    const languageFocus = (reqUrl.searchParams.get('lang') || 'auto') as LanguageFocus;
    const toneNuance = (reqUrl.searchParams.get('tone') || 'parisian') as ToneNuance;

    const pingInterval = setInterval(() => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.ping();
      }
    }, 25000);

    let sessionClosed = false;
    let activeSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;

    const sendToClient = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const sessionPromise = liveAi.live
      .connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction: buildJarvisSystemInstruction(languageFocus, toneNuance),
        },
        callbacks: {
          onopen: () => {
            sendToClient({ type: 'ready', voice: voiceName });
          },
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;

            if (content?.inputTranscription?.text) {
              sendToClient({
                type: 'inputTranscript',
                text: content.inputTranscription.text,
              });
            }

            if (content?.outputTranscription?.text) {
              sendToClient({
                type: 'outputTranscript',
                text: content.outputTranscription.text,
              });
            }

            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                sendToClient({
                  type: 'audio',
                  data: part.inlineData.data,
                });
              }
            }

            if (content?.interrupted) {
              sendToClient({ type: 'interrupted' });
            }

            if (content?.turnComplete) {
              sendToClient({ type: 'turnComplete' });
            }
          },
          onerror: (err: unknown) => {
            const msg =
              err instanceof Error
                ? err.message
                : typeof err === 'object' && err !== null && 'message' in err
                  ? String((err as { message: unknown }).message)
                  : 'Gemini Live connection error.';
            sendToClient({ type: 'error', message: msg });
          },
          onclose: (event: { reason?: string; code?: number }) => {
            sessionClosed = true;
            sendToClient({
              type: 'closed',
              reason: event?.reason || '',
              code: event?.code,
            });
          },
        },
      })
      .then((session) => {
        activeSession = session;
        return session;
      })
      .catch((err: unknown) => {
        const msg =
          err instanceof Error ? err.message : 'Unable to connect to Gemini Live API.';
        console.error('Gemini Live connect failed:', err);
        sendToClient({ type: 'error', message: msg });
        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.close();
        }
        return null;
      });

    clientWs.on('message', async (rawData) => {
      try {
        const parsed = JSON.parse(rawData.toString()) as {
          type?: string;
          audio?: string;
          text?: string;
          languageFocus?: LanguageFocus;
          toneNuance?: ToneNuance;
        };

        const session = activeSession ?? (await sessionPromise);
        if (!session || sessionClosed) return;

        if (parsed.type === 'audio' && parsed.audio) {
          session.sendRealtimeInput({
            audio: {
              data: parsed.audio,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        } else if (parsed.type === 'text' && parsed.text) {
          session.sendRealtimeInput({
            text: parsed.text,
          });
        } else if (parsed.type === 'context') {
          const nextLang = parsed.languageFocus ?? languageFocus;
          const nextTone = parsed.toneNuance ?? toneNuance;
          session.sendContextUpdate({
            systemInstruction: buildJarvisSystemInstruction(nextLang, nextTone),
          });
        }
      } catch (err) {
        console.error('Error handling client WS message:', err);
      }
    });

    clientWs.on('close', async () => {
      clearInterval(pingInterval);
      sessionClosed = true;
      try {
        const session = activeSession ?? (await sessionPromise);
        session?.close();
      } catch {
        // Ignore teardown errors
      }
    });
  });

  // Vite middleware in development, static files in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Jarvis server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
