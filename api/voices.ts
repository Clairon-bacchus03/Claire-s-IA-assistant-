import { listMaleVoices } from '../src/server/voiceTurnService.ts';

interface ApiRequest {
  method?: string;
}

interface ApiResponse {
  status(code: number): ApiResponse;
  json(data: unknown): void;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method && req.method !== 'GET') {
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

    const voices = await listMaleVoices();
    res.status(200).json({ voices });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Failed to retrieve Live voices.';
    res.status(502).json({ error: message });
  }
}
