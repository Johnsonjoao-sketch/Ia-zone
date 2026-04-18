import { GoogleGenAI } from '@google/genai';

declare global {
  interface Window {
    aistudio?: {
      hasSelectedApiKey: () => Promise<boolean>;
      openSelectKey: () => Promise<void>;
    };
  }
}

/**
 * Returns the active API key. 
 * Due to the behavior of dynamic injection in AI Studio, it might be in either env var.
 */
export function getApiKey(): string {
  // @ts-ignore
  return process.env.API_KEY || process.env.GEMINI_API_KEY;
}

/**
 * Helper to ensure the user has selected an API key if required by a specific model.
 * Call this from UI components before instantiating GoogleGenAI for models like Veo, Lyria, or Pro Image.
 */
export async function ensureUserSelectedApiKey(): Promise<boolean> {
  if (!window.aistudio) return true; // Outside of AI Studio, assume already configured
  
  const hasKey = await window.aistudio.hasSelectedApiKey();
  if (!hasKey) {
    await window.aistudio.openSelectKey();
    // Assuming successful selection to avoid race conditions per documentation
    return true; 
  }
  return true;
}

/**
 * Instantiates the GoogleGenAI instance.
 * Call this RIGHT BEFORE making an API call to ensure it uses the most up-to-date API key.
 */
export function getGeminiClient(): GoogleGenAI {
  return new GoogleGenAI({ apiKey: getApiKey() });
}
