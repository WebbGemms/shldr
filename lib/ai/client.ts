import { GoogleGenAI } from '@google/genai';

export type GeminiModelTier = 'flash' | 'pro';

const DEFAULT_FLASH_MODEL = 'gemini-2.5-flash';
const DEFAULT_PRO_MODEL = 'gemini-2.5-pro';

let cachedClient: GoogleGenAI | null = null;

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({ apiKey });
  }
  return cachedClient;
}

export function getGeminiModel(tier: GeminiModelTier = 'flash'): string {
  if (tier === 'pro') {
    return process.env.GEMINI_MODEL_PRO?.trim() || DEFAULT_PRO_MODEL;
  }
  return process.env.GEMINI_MODEL_FLASH?.trim() || DEFAULT_FLASH_MODEL;
}
