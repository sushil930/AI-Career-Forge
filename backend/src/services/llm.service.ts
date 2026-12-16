import https from 'node:https';
import { Request, Response } from 'express';
import {
    GenerateContentConfig,
    GoogleGenAI,
    HarmBlockThreshold,
    HarmCategory,
} from '@google/genai';
import {
    AI_PROVIDER_PRESETS,
    AiProviderId,
    ByokConfig,
    LlmRequestError,
    isValidProviderId,
    resolveChatCompletionsEndpoint,
} from '../config/aiProviders';
import {
    GenerateTextOptions,
    generateGeminiText,
    parseGeminiJson,
} from './gemini.service';
import { PinnedBaseUrlResult, resolvePinnedCustomBaseUrl } from './urlSafety.service';

export type JsonModeStatus = 'native' | 'prompt-guided' | 'failed';

export interface GenerateTextResult {
    text: string;
    jsonMode: JsonModeStatus;
}

export interface VerifyCheckResult {
    passed: boolean;
    message: string;
}

export interface VerifyByokResponse {
    ok: boolean;
    provider: AiProviderId;
    model: string;
    jsonMode: JsonModeStatus;
    latencyMs: number;
    checks: {
        auth: VerifyCheckResult;
        modelAndQuota: VerifyCheckResult;
        jsonAnalysis: VerifyCheckResult;
    };
    message: string;
}

export const BYOK_VERIFY_TIMEOUT_MS = 30_000;
export const BYOK_GENERATE_TIMEOUT_MS = 90_000;

const JSON_ONLY_SYSTEM_INSTRUCTION =
    'Respond with a single valid JSON object only. Do not include markdown fences or extra commentary.';

const GEMINI_SAFETY_SETTINGS = [
    { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
    { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
    { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
    { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
];

const hasControlChar = (value: string): boolean => {
    for (let i = 0; i < value.length; i += 1) {
        const code = value.charCodeAt(i);
        if (code < 32 || code === 127) {
            return true;
        }
    }
    return false;
};

/**
 * Replaces any occurrence of the user-supplied API key in an error string before logging or returning it.
 */
export const scrubApiKey = (message: string, apiKey?: string): string => {
    if (!apiKey) return message;
    const trimmed = apiKey.trim();
    if (!trimmed) return message;
    return message.split(trimmed).join('[REDACTED]');
};

const readHeaderValue = (req: Request, name: string): string | undefined => {
    const raw = typeof req.header === 'function' ? req.header(name) : req.headers?.[name.toLowerCase()];
    if (Array.isArray(raw)) return raw[0];
    return typeof raw === 'string' ? raw : undefined;
};

const pickStringField = (
    bodyValue: unknown,
    headerValue: string | undefined
): string | undefined => {
    if (typeof bodyValue === 'string') return bodyValue;
    return headerValue;
};

/**
 * Extracts and validates BYOK configuration from request headers (or optional body override).
 * Returns null only when neither provider nor API key is supplied; malformed configs throw 400.
 */
export const extractByokConfig = async (
    req: Request,
    bodyOverride?: Partial<ByokConfig>
): Promise<ByokConfig | null> => {
    const rawProvider = pickStringField(
        bodyOverride?.provider,
        readHeaderValue(req, 'x-ai-provider')
    );
    const rawApiKey = pickStringField(
        bodyOverride?.apiKey,
        readHeaderValue(req, 'x-ai-api-key')
    );
    const rawModel = pickStringField(
        bodyOverride?.model,
        readHeaderValue(req, 'x-ai-model')
    );
    const rawBaseUrl = pickStringField(
        bodyOverride?.baseUrl,
        readHeaderValue(req, 'x-ai-base-url')
    );

    const hasProvider = rawProvider !== undefined;
    const hasApiKey = rawApiKey !== undefined;

    if (!hasProvider && !hasApiKey) {
        return null;
    }

    const providerId = (rawProvider ?? '').trim().toLowerCase();
    if (!isValidProviderId(providerId)) {
        throw new LlmRequestError(
            400,
            'INVALID_BYOK_CONFIG',
            'Select a supported AI provider for your API key.'
        );
    }

    const apiKey = (rawApiKey ?? '').trim();
    if (apiKey.length < 8 || hasControlChar(apiKey)) {
        throw new LlmRequestError(
            400,
            'INVALID_BYOK_CONFIG',
            'API key must be at least 8 characters and contain no control characters.',
            providerId
        );
    }

    const preset = AI_PROVIDER_PRESETS[providerId];
    const model = (rawModel ?? '').trim() || preset.defaultModel || '';
    if (!model) {
        throw new LlmRequestError(
            400,
            'INVALID_BYOK_CONFIG',
            `A model ID is required for ${preset.label}.`,
            providerId
        );
    }

    if (providerId === 'custom') {
        const resolved = await resolvePinnedCustomBaseUrl(rawBaseUrl ?? '');
        return {
            provider: providerId,
            apiKey,
            model,
            baseUrl: resolved.baseUrl,
        };
    }

    // Built-in presets always ignore x-ai-base-url / bodyOverride.baseUrl
    return {
        provider: providerId,
        apiKey,
        model,
    };
};

export const parseAiJson = parseGeminiJson;

const parseUpstreamErrorText = (rawText: string): string => {
    try {
        const parsed = JSON.parse(rawText) as {
            error?: { message?: string } | string;
            message?: string;
        };
        if (typeof parsed.error === 'string') return parsed.error;
        if (parsed.error && typeof parsed.error.message === 'string') return parsed.error.message;
        if (typeof parsed.message === 'string') return parsed.message;
    } catch {
        // Non-JSON error body
    }
    return rawText.slice(0, 400);
};

const normalizeProviderError = (
    status: number | undefined,
    rawMessage: string,
    byokConfig: ByokConfig
): LlmRequestError => {
    const label = AI_PROVIDER_PRESETS[byokConfig.provider].label;
    const scrubbed = scrubApiKey(rawMessage, byokConfig.apiKey);
    const lower = scrubbed.toLowerCase();

    if (
        status === 401 ||
        status === 403 ||
        lower.includes('api_key_invalid') ||
        lower.includes('invalid_api_key') ||
        lower.includes('incorrect api key') ||
        lower.includes('api key not valid') ||
        lower.includes('authentication_error') ||
        lower.includes('invalid x-api-key')
    ) {
        // Intentionally HTTP 422 (never 401) so Firebase session 401 handling is never triggered.
        return new LlmRequestError(
            422,
            'INVALID_API_KEY',
            `Your API key was rejected by ${label}.`,
            byokConfig.provider
        );
    }

    if (
        status === 402 ||
        lower.includes('insufficient_quota') ||
        lower.includes('credit balance') ||
        lower.includes('exceeded your current quota') ||
        lower.includes('billing')
    ) {
        return new LlmRequestError(
            402,
            'INSUFFICIENT_QUOTA',
            `Your ${label} account has no remaining credits or quota.`,
            byokConfig.provider
        );
    }

    if (
        status === 404 ||
        lower.includes('model_not_found') ||
        lower.includes('model not found') ||
        (lower.includes('model') && lower.includes('does not exist'))
    ) {
        return new LlmRequestError(
            400,
            'MODEL_NOT_FOUND',
            `Model "${byokConfig.model}" was not found on ${label}.`,
            byokConfig.provider
        );
    }

    if (status === 429 || lower.includes('rate limit') || lower.includes('rate_limit')) {
        return new LlmRequestError(
            429,
            'PROVIDER_RATE_LIMIT',
            `${label} rate-limited this request. Wait a moment and try again.`,
            byokConfig.provider
        );
    }

    const detail = scrubbed.trim() ? ` ${scrubbed.trim()}` : '';
    return new LlmRequestError(
        502,
        'PROVIDER_ERROR',
        `${label} returned an error.${detail}`,
        byokConfig.provider
    );
};

const fetchWithTimeout = async (
    url: string,
    init: RequestInit,
    timeoutMs: number,
    byokConfig: ByokConfig
): Promise<globalThis.Response> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(url, {
            ...init,
            redirect: 'error',
            signal: controller.signal,
        });
    } catch (error: unknown) {
        const err = error as { name?: string; message?: string };
        if (err?.name === 'AbortError' || err?.name === 'TimeoutError') {
            const label = AI_PROVIDER_PRESETS[byokConfig.provider].label;
            throw new LlmRequestError(
                504,
                'PROVIDER_TIMEOUT',
                `${label} took too long to respond.`,
                byokConfig.provider
            );
        }
        const label = AI_PROVIDER_PRESETS[byokConfig.provider].label;
        const scrubbed = scrubApiKey(err?.message || 'Network request failed.', byokConfig.apiKey);
        throw new LlmRequestError(
            502,
            'PROVIDER_ERROR',
            `Could not reach ${label}: ${scrubbed}`,
            byokConfig.provider
        );
    } finally {
        clearTimeout(timer);
    }
};

interface SimpleHttpResponse {
    ok: boolean;
    status: number;
    text: () => Promise<string>;
}

const requestPinnedHttps = (
    urlString: string,
    headers: Record<string, string>,
    body: string,
    pinned: PinnedBaseUrlResult,
    timeoutMs: number,
    byokConfig: ByokConfig
): Promise<SimpleHttpResponse> =>
    new Promise((resolve, reject) => {
        const parsed = new URL(urlString);
        const label = AI_PROVIDER_PRESETS[byokConfig.provider].label;
        const bodyBuffer = Buffer.from(body, 'utf8');
        let settled = false;

        const finishReject = (err: LlmRequestError) => {
            if (settled) return;
            settled = true;
            reject(err);
        };

        const req = https.request(
            {
                protocol: 'https:',
                hostname: parsed.hostname,
                port: parsed.port ? Number(parsed.port) : 443,
                path: `${parsed.pathname}${parsed.search}`,
                method: 'POST',
                headers: {
                    ...headers,
                    'Content-Length': String(bodyBuffer.byteLength),
                },
                servername: parsed.hostname,
                lookup: (_host, opts, cb) => {
                    if (opts && typeof opts === 'object' && 'all' in opts && opts.all) {
                        (cb as unknown as (
                            err: NodeJS.ErrnoException | null,
                            addresses: Array<{ address: string; family: number }>
                        ) => void)(null, [{ address: pinned.pinnedAddress, family: pinned.pinnedFamily }]);
                        return;
                    }
                    cb(null, pinned.pinnedAddress, pinned.pinnedFamily);
                },
            },
            (res) => {
                const status = res.statusCode ?? 0;
                if (status >= 300 && status < 400) {
                    res.resume();
                    finishReject(
                        new LlmRequestError(
                            502,
                            'PROVIDER_ERROR',
                            `${label} attempted a redirect, which is blocked for custom endpoints.`,
                            byokConfig.provider
                        )
                    );
                    return;
                }
                const chunks: Buffer[] = [];
                res.on('data', (chunk: Buffer) => chunks.push(chunk));
                res.on('end', () => {
                    if (settled) return;
                    settled = true;
                    const textBody = Buffer.concat(chunks).toString('utf8');
                    resolve({
                        ok: status >= 200 && status < 300,
                        status,
                        text: async () => textBody,
                    });
                });
                res.on('error', (err) => {
                    finishReject(
                        new LlmRequestError(
                            502,
                            'PROVIDER_ERROR',
                            `Could not reach ${label}: ${scrubApiKey(err.message, byokConfig.apiKey)}`,
                            byokConfig.provider
                        )
                    );
                });
            }
        );

        const timer = setTimeout(() => {
            req.destroy();
            finishReject(
                new LlmRequestError(
                    504,
                    'PROVIDER_TIMEOUT',
                    `${label} took too long to respond.`,
                    byokConfig.provider
                )
            );
        }, timeoutMs);

        req.on('close', () => clearTimeout(timer));
        req.on('error', (err) => {
            finishReject(
                new LlmRequestError(
                    502,
                    'PROVIDER_ERROR',
                    `Could not reach ${label}: ${scrubApiKey(err.message, byokConfig.apiKey)}`,
                    byokConfig.provider
                )
            );
        });

        req.write(bodyBuffer);
        req.end();
    });

const parseJsonBodyOrThrow = async <T>(
    res: SimpleHttpResponse,
    byokConfig: ByokConfig
): Promise<T> => {
    const rawText = await res.text();
    const label = AI_PROVIDER_PRESETS[byokConfig.provider].label;
    let parsed: T & { error?: { message?: string } | string };
    try {
        parsed = JSON.parse(rawText) as T & { error?: { message?: string } | string };
    } catch {
        throw new LlmRequestError(
            502,
            'PROVIDER_ERROR',
            `${label} returned a non-JSON response. Confirm the endpoint URL and model.`,
            byokConfig.provider
        );
    }
    if (parsed && typeof parsed === 'object' && parsed.error) {
        const errMsg =
            typeof parsed.error === 'string'
                ? parsed.error
                : parsed.error.message || 'Upstream returned an error payload.';
        throw normalizeProviderError(res.status, errMsg, byokConfig);
    }
    return parsed;
};

const extractOpenAiContent = (payload: {
    choices?: Array<{ message?: { content?: string | Array<{ type?: string; text?: string }> } }>;
}): string => {
    const content = payload.choices?.[0]?.message?.content;
    if (typeof content === 'string') return content;
    if (Array.isArray(content)) {
        return content
            .filter((part) => part && (!part.type || part.type === 'text' || part.type === 'output_text'))
            .map((part) => (typeof part.text === 'string' ? part.text : ''))
            .join('');
    }
    return '';
};

const callGeminiByok = async (
    prompt: string,
    options: GenerateTextOptions,
    byokConfig: ByokConfig,
    timeoutMs: number
): Promise<GenerateTextResult> => {
    const ai = new GoogleGenAI({ apiKey: byokConfig.apiKey });
    const wantsJson = options.responseMimeType === 'application/json';
    let includeTemperature = options.temperature !== undefined;

    for (let attempt = 0; attempt < 2; attempt += 1) {
        const config: GenerateContentConfig = {
            safetySettings: GEMINI_SAFETY_SETTINGS,
        };
        if (includeTemperature && options.temperature !== undefined) {
            config.temperature = options.temperature;
        }
        if (options.topP !== undefined) config.topP = options.topP;
        if (options.topK !== undefined) config.topK = options.topK;
        if (options.maxOutputTokens !== undefined) config.maxOutputTokens = options.maxOutputTokens;
        if (options.responseMimeType !== undefined) config.responseMimeType = options.responseMimeType;

        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
            const response = await Promise.race([
                ai.models.generateContent({
                    model: byokConfig.model,
                    contents: prompt,
                    config,
                }),
                new Promise<never>((_, reject) => {
                    timer = setTimeout(() => {
                        const timeoutErr = new Error('Timeout');
                        timeoutErr.name = 'AbortError';
                        reject(timeoutErr);
                    }, timeoutMs);
                }),
            ]);
            return {
                text: response.text ?? '',
                jsonMode: wantsJson ? 'native' : 'prompt-guided',
            };
        } catch (error: unknown) {
            const err = error as { name?: string; status?: number; message?: string };
            if (err?.name === 'AbortError') {
                throw new LlmRequestError(
                    504,
                    'PROVIDER_TIMEOUT',
                    'Google Gemini took too long to respond.',
                    'gemini'
                );
            }
            const msg = err?.message || '';
            if (includeTemperature && attempt === 0 && msg.toLowerCase().includes('temperature')) {
                includeTemperature = false;
                continue;
            }
            const status = typeof err?.status === 'number' ? err.status : undefined;
            throw normalizeProviderError(status, msg, byokConfig);
        } finally {
            if (timer) clearTimeout(timer);
        }
    }

    throw new LlmRequestError(502, 'PROVIDER_ERROR', 'Google Gemini request failed.', 'gemini');
};

const callAnthropicByok = async (
    prompt: string,
    options: GenerateTextOptions,
    byokConfig: ByokConfig,
    timeoutMs: number
): Promise<GenerateTextResult> => {
    const endpoint = AI_PROVIDER_PRESETS.anthropic.endpoint!;
    const wantsJson = options.responseMimeType === 'application/json';
    let includeTemperature = options.temperature !== undefined;

    for (let attempt = 0; attempt < 2; attempt += 1) {
        const body: Record<string, unknown> = {
            model: byokConfig.model,
            max_tokens: options.maxOutputTokens ?? 4096,
            messages: [{ role: 'user', content: prompt }],
        };
        if (wantsJson) {
            body.system = JSON_ONLY_SYSTEM_INSTRUCTION;
        }
        // Newer Claude models reject sending both temperature and top_p together.
        if (includeTemperature && options.temperature !== undefined) {
            body.temperature = options.temperature;
        } else if (options.topP !== undefined && options.temperature === undefined) {
            body.top_p = options.topP;
        }

        const res = await fetchWithTimeout(
            endpoint,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-api-key': byokConfig.apiKey,
                    'anthropic-version': '2023-06-01',
                },
                body: JSON.stringify(body),
            },
            timeoutMs,
            byokConfig
        );

        if (res.ok) {
            const payload = await parseJsonBodyOrThrow<{
                content?: Array<{ type?: string; text?: string }>;
            }>(res, byokConfig);
            const text = (payload.content ?? [])
                .filter((block) => !block.type || block.type === 'text')
                .map((block) => block.text ?? '')
                .join('');
            return {
                text,
                jsonMode: wantsJson ? 'prompt-guided' : 'native',
            };
        }

        const errorText = parseUpstreamErrorText(await res.text());
        if (
            res.status === 400 &&
            includeTemperature &&
            attempt === 0 &&
            errorText.toLowerCase().includes('temperature')
        ) {
            includeTemperature = false;
            continue;
        }

        throw normalizeProviderError(res.status, errorText, byokConfig);
    }

    throw new LlmRequestError(502, 'PROVIDER_ERROR', 'Anthropic Claude request failed.', 'anthropic');
};

const getOpenRouterHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = { 'X-Title': 'AI Career Forge' };
    const origin =
        process.env.VERCEL_PROJECT_PRODUCTION_URL
            ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
            : process.env.FRONTEND_URL?.split(',')[0]?.trim();
    if (origin) {
        headers['HTTP-Referer'] = origin;
    }
    return headers;
};

const callOpenAiCompatibleByok = async (
    prompt: string,
    options: GenerateTextOptions,
    byokConfig: ByokConfig,
    timeoutMs: number
): Promise<GenerateTextResult> => {
    const preset = AI_PROVIDER_PRESETS[byokConfig.provider];
    const pinnedCustom =
        byokConfig.provider === 'custom'
            ? await resolvePinnedCustomBaseUrl(byokConfig.baseUrl ?? '')
            : null;
    const endpoint = pinnedCustom
        ? resolveChatCompletionsEndpoint(pinnedCustom.baseUrl)
        : preset.endpoint!;

    const wantsJson = options.responseMimeType === 'application/json';
    let useMaxCompletionTokens = false;
    let includeTemperature = options.temperature !== undefined;
    let useResponseFormat = wantsJson;

    let retriedMaxTokens = false;
    let retriedTemperature = false;
    let retriedJsonFormat = false;

    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${byokConfig.apiKey}`,
        ...(byokConfig.provider === 'openrouter' ? getOpenRouterHeaders() : {}),
    };

    for (let attempt = 0; attempt < 4; attempt += 1) {
        const messages: Array<{ role: 'system' | 'user'; content: string }> = [];
        if (wantsJson) {
            messages.push({ role: 'system', content: JSON_ONLY_SYSTEM_INSTRUCTION });
        }
        messages.push({ role: 'user', content: prompt });

        const body: Record<string, unknown> = {
            model: byokConfig.model,
            messages,
        };
        if (options.maxOutputTokens !== undefined) {
            if (useMaxCompletionTokens) {
                body.max_completion_tokens = options.maxOutputTokens;
            } else {
                body.max_tokens = options.maxOutputTokens;
            }
        }
        if (includeTemperature && options.temperature !== undefined) {
            body.temperature = options.temperature;
        }
        if (useResponseFormat) {
            body.response_format = { type: 'json_object' };
        }

        const serializedBody = JSON.stringify(body);
        const res: SimpleHttpResponse = pinnedCustom
            ? await requestPinnedHttps(endpoint, headers, serializedBody, pinnedCustom, timeoutMs, byokConfig)
            : await fetchWithTimeout(
                  endpoint,
                  {
                      method: 'POST',
                      headers,
                      body: serializedBody,
                  },
                  timeoutMs,
                  byokConfig
              );

        if (res.ok) {
            const payload = await parseJsonBodyOrThrow<{
                choices?: Array<{ message?: { content?: string | Array<{ type?: string; text?: string }> } }>;
            }>(res, byokConfig);
            return {
                text: extractOpenAiContent(payload),
                jsonMode: wantsJson
                    ? useResponseFormat
                        ? 'native'
                        : 'prompt-guided'
                    : 'prompt-guided',
            };
        }

        const errorText = parseUpstreamErrorText(await res.text());
        const lower = errorText.toLowerCase();

        if (res.status === 400) {
            if (!retriedMaxTokens && !useMaxCompletionTokens && lower.includes('max_tokens')) {
                retriedMaxTokens = true;
                useMaxCompletionTokens = true;
                continue;
            }
            if (!retriedTemperature && includeTemperature && lower.includes('temperature')) {
                retriedTemperature = true;
                includeTemperature = false;
                continue;
            }
            if (
                !retriedJsonFormat &&
                useResponseFormat &&
                (lower.includes('response_format') || lower.includes('json_object') || lower.includes('structured'))
            ) {
                retriedJsonFormat = true;
                useResponseFormat = false;
                continue;
            }
        }

        throw normalizeProviderError(res.status, errorText, byokConfig);
    }

    throw new LlmRequestError(
        502,
        'PROVIDER_ERROR',
        `${preset.label} request failed after parameter retries.`,
        byokConfig.provider
    );
};

/**
 * Generates text using either the configured server Gemini key or a user-supplied BYOK config.
 */
export const generateTextWithMeta = async (
    prompt: string,
    options: GenerateTextOptions,
    byokConfig: ByokConfig | null,
    timeoutMs: number = BYOK_GENERATE_TIMEOUT_MS
): Promise<GenerateTextResult> => {
    if (byokConfig === null) {
        const text = await generateGeminiText(prompt, options);
        return { text, jsonMode: 'native' };
    }

    const preset = AI_PROVIDER_PRESETS[byokConfig.provider];
    if (preset.protocol === 'gemini') {
        return callGeminiByok(prompt, options, byokConfig, timeoutMs);
    }
    if (preset.protocol === 'anthropic') {
        return callAnthropicByok(prompt, options, byokConfig, timeoutMs);
    }
    return callOpenAiCompatibleByok(prompt, options, byokConfig, timeoutMs);
};

export const generateText = async (
    prompt: string,
    options: GenerateTextOptions,
    byokConfig: ByokConfig | null
): Promise<string> => {
    const result = await generateTextWithMeta(prompt, options, byokConfig);
    return result.text;
};

/**
 * Runs a lightweight live probe verifying authentication, model/quota, and JSON output compatibility.
 */
export const verifyByokConfig = async (byokConfig: ByokConfig): Promise<VerifyByokResponse> => {
    const startedAt = Date.now();
    const result = await generateTextWithMeta(
        'Return strictly this JSON object and nothing else: {"ok":true,"supported":true}',
        {
            temperature: 0,
            maxOutputTokens: 1024,
            responseMimeType: 'application/json',
        },
        byokConfig,
        BYOK_VERIFY_TIMEOUT_MS
    );
    const latencyMs = Math.max(0, Date.now() - startedAt);

    try {
        const parsed = parseAiJson<{ ok?: boolean }>(
            result.text,
            'Response did not contain valid JSON.'
        );
        if (parsed?.ok !== true) {
            throw new Error('JSON response did not confirm {"ok":true}.');
        }
        return {
            ok: true,
            provider: byokConfig.provider,
            model: byokConfig.model,
            jsonMode: result.jsonMode,
            latencyMs,
            checks: {
                auth: { passed: true, message: 'API key authenticated.' },
                modelAndQuota: { passed: true, message: 'Model responded within quota.' },
                jsonAnalysis: {
                    passed: true,
                    message:
                        result.jsonMode === 'native'
                            ? 'Structured JSON output verified.'
                            : 'JSON output verified via prompt instructions.',
                },
            },
            message: 'Ready for resume analysis and all AI tools.',
        };
    } catch {
        return {
            ok: false,
            provider: byokConfig.provider,
            model: byokConfig.model,
            jsonMode: 'failed',
            latencyMs,
            checks: {
                auth: { passed: true, message: 'API key authenticated.' },
                modelAndQuota: { passed: true, message: 'Model responded within quota.' },
                jsonAnalysis: {
                    passed: false,
                    message: 'Model did not return valid JSON needed for resume analysis and job matching.',
                },
            },
            message: 'Key works, but this model did not return valid JSON for analysis.',
        };
    }
};

/**
 * Handles typed LlmRequestError instances inside Express controllers without leaking secrets.
 */
export const handleLlmControllerError = (
    res: Response,
    error: unknown,
    contextLabel: string
): boolean => {
    if (error instanceof LlmRequestError) {
        console.error(`${contextLabel}: LLM error [${error.code}] (${error.provider ?? 'server'}): ${error.message}`);
        res.status(error.status).json({
            message: error.message,
            code: error.code,
            ...(error.provider ? { provider: error.provider } : {}),
        });
        return true;
    }
    return false;
};
