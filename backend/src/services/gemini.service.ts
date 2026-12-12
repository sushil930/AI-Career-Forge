import { GenerateContentConfig, GoogleGenAI, HarmBlockThreshold, HarmCategory } from '@google/genai';

export const DEFAULT_GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';

export interface GenerateTextOptions {
    model?: string;
    temperature?: number;
    topP?: number;
    topK?: number;
    maxOutputTokens?: number;
    responseMimeType?: 'text/plain' | 'application/json';
}

const DEFAULT_SAFETY_SETTINGS = [
    { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
    { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
    { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
    { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
];

let cachedClient: GoogleGenAI | null = null;
let cachedKeySignature = '';

/**
 * Returns a lazily initialized GoogleGenAI client for the current GEMINI_API_KEY.
 */
export const getGenAIClient = (): GoogleGenAI => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
        throw new Error('GEMINI_API_KEY is not configured.');
    }

    const useVertexAI = process.env.GEMINI_VERTEX_AI === 'true';
    const keySignature = `${useVertexAI}:${apiKey}`;
    if (!cachedClient || cachedKeySignature !== keySignature) {
        cachedClient = new GoogleGenAI({
            apiKey,
            ...(useVertexAI ? { vertexai: true } : {}),
        });
        cachedKeySignature = keySignature;
    }

    return cachedClient;
};

/**
 * Generates text from Gemini using the unified @google/genai SDK.
 */
export const generateGeminiText = async (
    prompt: string,
    options: GenerateTextOptions = {}
): Promise<string> => {
    const ai = getGenAIClient();
    const model = options.model || DEFAULT_GEMINI_MODEL;

    const config: GenerateContentConfig = {
        safetySettings: DEFAULT_SAFETY_SETTINGS,
    };

    if (options.temperature !== undefined) config.temperature = options.temperature;
    if (options.topP !== undefined) config.topP = options.topP;
    if (options.topK !== undefined) config.topK = options.topK;
    if (options.maxOutputTokens !== undefined) config.maxOutputTokens = options.maxOutputTokens;
    if (options.responseMimeType !== undefined) config.responseMimeType = options.responseMimeType;

    const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config,
    });

    return response.text ?? '';
};

/**
 * Extracts and parses a JSON object from a Gemini text response.
 */
export const parseGeminiJson = <T>(rawText: string, failureMessage: string): T => {
    const fencedMatch = rawText.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    const candidate = fencedMatch?.[1] ?? rawText.match(/\{[\s\S]*\}/)?.[0];

    if (!candidate) {
        throw new Error(failureMessage);
    }

    return JSON.parse(candidate) as T;
};

/**
 * Detects invalid or unconfigured Gemini API key errors across SDK versions.
 */
export const isInvalidGeminiKeyError = (error: unknown): boolean => {
    if (!(error instanceof Error)) return false;
    const msg = error.message;
    return (
        msg.includes('GOOGLE_API_KEY_INVALID') ||
        msg.includes('API_KEY_INVALID') ||
        msg.includes('API key not valid') ||
        msg.includes('GEMINI_API_KEY is not configured')
    );
};
