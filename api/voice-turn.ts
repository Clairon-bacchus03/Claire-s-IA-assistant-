import {
  processVoiceTurn,
  type VoiceTurnInput,
} from '../src/server/voiceTurnService.ts';

interface ApiRequest {
  method?: string;
  body?: unknown;
}

interface ApiResponse {
  status(code: number): ApiResponse;
  json(data: unknown): void;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured in Vercel Environment Variables.',
      });
      return;
    }

    const payload = (
      typeof req.body === 'string' ? JSON.parse(req.body) : req.body ?? {}
    ) as VoiceTurnInput;

    const result = await processVoiceTurn(payload);
    res.status(200).json(result);
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Voice turn processing failed.';
    console.error('Vercel voice-turn error:', error);
    res.status(502).json({ error: message });
  }
}
