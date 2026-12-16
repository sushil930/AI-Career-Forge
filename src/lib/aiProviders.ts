export type AiProviderId =
  | "gemini"
  | "anthropic"
  | "openai"
  | "openrouter"
  | "groq"
  | "deepseek"
  | "mistral"
  | "together"
  | "xai"
  | "custom";

export type JsonModeStatus = "native" | "prompt-guided" | "failed";

export interface AiProviderMeta {
  id: AiProviderId;
  label: string;
  keyHint: string;
  docsUrl: string;
  keyPlaceholder: string;
  defaultModel: string;
  suggestedModels: string[];
  requiresBaseUrl?: boolean;
}

export interface StoredByokConfig {
  enabled: boolean;
  provider: AiProviderId;
  apiKey: string;
  model: string;
  baseUrl?: string;
  verified?: {
    signature: string;
    checkedAt: string;
    ok: boolean;
    jsonMode: JsonModeStatus;
  };
}

export interface VerifyCheckResult {
  passed: boolean;
  message: string;
}

export interface VerifyKeyResponse {
  ok: boolean;
  provider?: AiProviderId;
  model?: string;
  code?: string;
  jsonMode: JsonModeStatus;
  latencyMs: number;
  checks: {
    auth: VerifyCheckResult;
    modelAndQuota: VerifyCheckResult;
    jsonAnalysis: VerifyCheckResult;
  };
  message: string;
}

export const BYOK_STORAGE_KEY = "aiCareerForge.byok.v1";

export const AI_PROVIDERS: AiProviderMeta[] = [
  {
    id: "gemini",
    label: "Google Gemini",
    keyHint: "aistudio.google.com",
    docsUrl: "https://aistudio.google.com/apikey",
    keyPlaceholder: "AIza...",
    defaultModel: "gemini-2.5-flash",
    suggestedModels: ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash"],
  },
  {
    id: "anthropic",
    label: "Anthropic Claude",
    keyHint: "console.anthropic.com",
    docsUrl: "https://console.anthropic.com/settings/keys",
    keyPlaceholder: "sk-ant-...",
    defaultModel: "claude-sonnet-4-20250514",
    suggestedModels: ["claude-sonnet-4-20250514", "claude-3-5-haiku-latest", "claude-opus-4-20250514"],
  },
  {
    id: "openai",
    label: "OpenAI",
    keyHint: "platform.openai.com",
    docsUrl: "https://platform.openai.com/api-keys",
    keyPlaceholder: "sk-...",
    defaultModel: "gpt-4o-mini",
    suggestedModels: ["gpt-4o-mini", "gpt-4.1-mini", "gpt-4o", "o4-mini"],
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    keyHint: "openrouter.ai",
    docsUrl: "https://openrouter.ai/keys",
    keyPlaceholder: "sk-or-v1-...",
    defaultModel: "openai/gpt-4o-mini",
    suggestedModels: [
      "openai/gpt-4o-mini",
      "anthropic/claude-sonnet-4",
      "google/gemini-2.5-flash",
      "deepseek/deepseek-chat",
    ],
  },
  {
    id: "groq",
    label: "Groq",
    keyHint: "console.groq.com",
    docsUrl: "https://console.groq.com/keys",
    keyPlaceholder: "gsk_...",
    defaultModel: "llama-3.3-70b-versatile",
    suggestedModels: ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"],
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    keyHint: "platform.deepseek.com",
    docsUrl: "https://platform.deepseek.com/api_keys",
    keyPlaceholder: "sk-...",
    defaultModel: "deepseek-chat",
    suggestedModels: ["deepseek-chat", "deepseek-reasoner"],
  },
  {
    id: "mistral",
    label: "Mistral",
    keyHint: "console.mistral.ai",
    docsUrl: "https://console.mistral.ai/api-keys",
    keyPlaceholder: "api key",
    defaultModel: "mistral-small-latest",
    suggestedModels: ["mistral-small-latest", "mistral-large-latest"],
  },
  {
    id: "together",
    label: "Together AI",
    keyHint: "api.together.ai",
    docsUrl: "https://api.together.ai/settings/api-keys",
    keyPlaceholder: "api key",
    defaultModel: "meta-llama/Llama-3.3-70B-Instruct-Turbo",
    suggestedModels: ["meta-llama/Llama-3.3-70B-Instruct-Turbo"],
  },
  {
    id: "xai",
    label: "xAI",
    keyHint: "console.x.ai",
    docsUrl: "https://console.x.ai/",
    keyPlaceholder: "xai-...",
    defaultModel: "grok-3-mini",
    suggestedModels: ["grok-3-mini", "grok-3"],
  },
  {
    id: "custom",
    label: "Custom (OpenAI-compatible)",
    keyHint: "Any public HTTPS endpoint",
    docsUrl: "https://platform.openai.com/docs/api-reference/chat",
    keyPlaceholder: "api key",
    defaultModel: "",
    suggestedModels: [],
    requiresBaseUrl: true,
  },
];

export const getProviderMeta = (id: AiProviderId): AiProviderMeta =>
  AI_PROVIDERS.find((provider) => provider.id === id) ?? AI_PROVIDERS[0];

const isAiProviderId = (value: unknown): value is AiProviderId =>
  typeof value === "string" && AI_PROVIDERS.some((p) => p.id === value);

export const readStoredByokConfig = (): StoredByokConfig | null => {
  try {
    const raw = localStorage.getItem(BYOK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredByokConfig>;
    if (!isAiProviderId(parsed.provider) || typeof parsed.apiKey !== "string") {
      return null;
    }
    const meta = getProviderMeta(parsed.provider);
    return {
      enabled: Boolean(parsed.enabled),
      provider: parsed.provider,
      apiKey: parsed.apiKey,
      model: typeof parsed.model === "string" ? parsed.model : meta.defaultModel,
      ...(typeof parsed.baseUrl === "string" ? { baseUrl: parsed.baseUrl } : {}),
      ...(parsed.verified &&
      typeof parsed.verified.signature === "string" &&
      typeof parsed.verified.checkedAt === "string" &&
      typeof parsed.verified.ok === "boolean" &&
      typeof parsed.verified.jsonMode === "string"
        ? { verified: parsed.verified }
        : {}),
    };
  } catch {
    return null;
  }
};

export const writeStoredByokConfig = (config: StoredByokConfig | null): void => {
  try {
    if (!config) {
      localStorage.removeItem(BYOK_STORAGE_KEY);
      return;
    }
    localStorage.setItem(BYOK_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota or privacy-mode write failures cleanly.
  }
};

const fnv1aHex = (input: string): string => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fnv:${(hash >>> 0).toString(16).padStart(8, "0")}`;
};

export const computeConfigSignature = async (input: {
  provider: AiProviderId;
  model: string;
  baseUrl?: string;
  apiKey: string;
}): Promise<string> => {
  const normalizedBaseUrl =
    input.provider === "custom" ? (input.baseUrl ?? "").trim().replace(/\/+$/, "") : "";
  const material = `${input.provider}|${input.model.trim()}|${normalizedBaseUrl}|${input.apiKey.trim()}`;

  try {
    if (typeof window !== "undefined" && window.crypto?.subtle) {
      const encoded = new TextEncoder().encode(material);
      const digest = await window.crypto.subtle.digest("SHA-256", encoded);
      return Array.from(new Uint8Array(digest))
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("");
    }
  } catch {
    // Fall back to deterministic non-cryptographic digest outside secure contexts.
  }

  return fnv1aHex(material);
};

export const BYOK_ERROR_CODES = new Set<string>([
  "INVALID_BYOK_CONFIG",
  "INVALID_API_KEY",
  "INSUFFICIENT_QUOTA",
  "MODEL_NOT_FOUND",
  "PROVIDER_RATE_LIMIT",
  "PROVIDER_TIMEOUT",
  "INVALID_JSON_OUTPUT",
  "JSON_UNSUPPORTED",
]);

export const isByokError = (error: unknown): boolean => {
  const code = (error as { response?: { data?: { code?: unknown } } })?.response?.data?.code;
  return typeof code === "string" && BYOK_ERROR_CODES.has(code);
};
