export type AiProviderId =
    | 'gemini'
    | 'anthropic'
    | 'openai'
    | 'openrouter'
    | 'groq'
    | 'deepseek'
    | 'mistral'
    | 'together'
    | 'xai'
    | 'custom';

export type LlmErrorCode =
    | 'INVALID_BYOK_CONFIG'
    | 'INVALID_API_KEY'
    | 'INSUFFICIENT_QUOTA'
    | 'MODEL_NOT_FOUND'
    | 'PROVIDER_RATE_LIMIT'
    | 'PROVIDER_TIMEOUT'
    | 'PROVIDER_ERROR'
    | 'INVALID_JSON_OUTPUT'
    | 'JSON_UNSUPPORTED';

export interface AiProviderPreset {
    id: AiProviderId;
    label: string;
    protocol: 'gemini' | 'anthropic' | 'openai-compatible';
    endpoint?: string;
    defaultModel?: string;
}

export interface ByokConfig {
    provider: AiProviderId;
    apiKey: string;
    model: string;
    baseUrl?: string;
}

export class LlmRequestError extends Error {
    public readonly status: number;
    public readonly code: LlmErrorCode;
    public readonly provider?: AiProviderId;

    constructor(
        status: number,
        code: LlmErrorCode,
        message: string,
        provider?: AiProviderId
    ) {
        super(message);
        this.name = 'LlmRequestError';
        this.status = status;
        this.code = code;
        this.provider = provider;
    }
}

export const AI_PROVIDER_PRESETS: Record<AiProviderId, AiProviderPreset> = {
    gemini: {
        id: 'gemini',
        label: 'Google Gemini',
        protocol: 'gemini',
        defaultModel: 'gemini-2.5-flash',
    },
    anthropic: {
        id: 'anthropic',
        label: 'Anthropic Claude',
        protocol: 'anthropic',
        endpoint: 'https://api.anthropic.com/v1/messages',
        defaultModel: 'claude-sonnet-4-20250514',
    },
    openai: {
        id: 'openai',
        label: 'OpenAI',
        protocol: 'openai-compatible',
        endpoint: 'https://api.openai.com/v1/chat/completions',
        defaultModel: 'gpt-4o-mini',
    },
    openrouter: {
        id: 'openrouter',
        label: 'OpenRouter',
        protocol: 'openai-compatible',
        endpoint: 'https://openrouter.ai/api/v1/chat/completions',
        defaultModel: 'openai/gpt-4o-mini',
    },
    groq: {
        id: 'groq',
        label: 'Groq',
        protocol: 'openai-compatible',
        endpoint: 'https://api.groq.com/openai/v1/chat/completions',
        defaultModel: 'llama-3.3-70b-versatile',
    },
    deepseek: {
        id: 'deepseek',
        label: 'DeepSeek',
        protocol: 'openai-compatible',
        endpoint: 'https://api.deepseek.com/chat/completions',
        defaultModel: 'deepseek-chat',
    },
    mistral: {
        id: 'mistral',
        label: 'Mistral',
        protocol: 'openai-compatible',
        endpoint: 'https://api.mistral.ai/v1/chat/completions',
        defaultModel: 'mistral-small-latest',
    },
    together: {
        id: 'together',
        label: 'Together AI',
        protocol: 'openai-compatible',
        endpoint: 'https://api.together.xyz/v1/chat/completions',
        defaultModel: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    },
    xai: {
        id: 'xai',
        label: 'xAI',
        protocol: 'openai-compatible',
        endpoint: 'https://api.x.ai/v1/chat/completions',
        defaultModel: 'grok-3-mini',
    },
    custom: {
        id: 'custom',
        label: 'Custom (OpenAI-compatible)',
        protocol: 'openai-compatible',
    },
};

export const isValidProviderId = (value: string): value is AiProviderId =>
    Object.prototype.hasOwnProperty.call(AI_PROVIDER_PRESETS, value);

export const resolveChatCompletionsEndpoint = (baseUrl: string): string => {
    const trimmed = baseUrl.trim().replace(/\/+$/, '');
    if (trimmed.endsWith('/chat/completions')) {
        return trimmed;
    }
    return `${trimmed}/chat/completions`;
};
