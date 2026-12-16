import dns from 'node:dns/promises';
import express, { type Request } from 'express';
import request from 'supertest';
import { GoogleGenAI } from '@google/genai';
import {
    isValidProviderId,
    resolveChatCompletionsEndpoint,
    LlmRequestError,
} from '../config/aiProviders';
import {
    isBlockedIpAddress,
    validateCustomBaseUrl,
    resolvePinnedCustomBaseUrl,
} from '../services/urlSafety.service';
import {
    extractByokConfig,
    generateText,
    generateTextWithMeta,
    scrubApiKey,
    verifyByokConfig,
} from '../services/llm.service';
import {
    hasUserApiKeyHeader,
    getResumeAnalyzeRateStatus,
    resumeAnalyzeLimiter,
} from '../middleware/rateLimit.middleware';
import aiRoutes from '../routes/ai.routes';

const mockGenerateContent = jest.fn();

jest.mock('@google/genai', () => ({
    GoogleGenAI: jest.fn().mockImplementation(() => ({
        models: {
            generateContent: (...args: unknown[]) => mockGenerateContent(...args),
        },
    })),
    HarmCategory: {
        HARM_CATEGORY_HARASSMENT: 'HARM_CATEGORY_HARASSMENT',
        HARM_CATEGORY_HATE_SPEECH: 'HARM_CATEGORY_HATE_SPEECH',
        HARM_CATEGORY_SEXUALLY_EXPLICIT: 'HARM_CATEGORY_SEXUALLY_EXPLICIT',
        HARM_CATEGORY_DANGEROUS_CONTENT: 'HARM_CATEGORY_DANGEROUS_CONTENT',
    },
    HarmBlockThreshold: {
        BLOCK_MEDIUM_AND_ABOVE: 'BLOCK_MEDIUM_AND_ABOVE',
    },
}));

const mockGoogleGenAIConstructor = GoogleGenAI as unknown as jest.Mock;

jest.mock('node:dns/promises', () => ({
    __esModule: true,
    default: {
        lookup: jest.fn(),
    },
    lookup: jest.fn(),
}));

const mockedLookup = dns.lookup as jest.Mock;

describe('Task 1: provider registry', () => {
    it('accepts all 10 supported provider IDs and rejects unknown IDs', () => {
        const validIds = [
            'gemini',
            'anthropic',
            'openai',
            'openrouter',
            'groq',
            'deepseek',
            'mistral',
            'together',
            'xai',
            'custom',
        ];
        for (const id of validIds) {
            expect(isValidProviderId(id)).toBe(true);
        }
        expect(isValidProviderId('ollama')).toBe(false);
        expect(isValidProviderId('')).toBe(false);
    });

    it('normalizes chat completions endpoints without doubling the suffix', () => {
        expect(resolveChatCompletionsEndpoint('https://api.example.com/v1/')).toBe(
            'https://api.example.com/v1/chat/completions'
        );
        expect(resolveChatCompletionsEndpoint('https://api.example.com/v1/chat/completions')).toBe(
            'https://api.example.com/v1/chat/completions'
        );
        expect(resolveChatCompletionsEndpoint('https://api.example.com/v1/chat/completions/')).toBe(
            'https://api.example.com/v1/chat/completions'
        );
    });
});

describe('Task 1: SSRF URL safety validator', () => {
    beforeEach(() => {
        mockedLookup.mockReset();
        mockedLookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
    });

    const blockedUrls = [
        'http://api.example.com/v1',
        'https://user:pass@api.example.com/v1',
        'https://localhost/v1',
        'https://127.0.0.1/v1',
        'https://10.0.0.5/v1',
        'https://172.16.0.1/v1',
        'https://192.168.1.1/v1',
        'https://169.254.169.254/latest/meta-data',
        'https://100.64.0.1/v1',
        'https://0.0.0.0/v1',
        'https://[::1]/v1',
        'https://[fc00::1]/v1',
        'https://[fe80::1]/v1',
        'https://[::ffff:169.254.169.254]/v1',
        'https://[::ffff:7f00:1]/v1',
    ];

    it.each(blockedUrls)('rejects blocked URL %s', async (url) => {
        await expect(validateCustomBaseUrl(url)).rejects.toThrow(LlmRequestError);
        await expect(validateCustomBaseUrl(url)).rejects.toMatchObject({
            status: 400,
            code: 'INVALID_BYOK_CONFIG',
        });
    });

    it('rejects a hostname whose DNS resolves to a private IP', async () => {
        mockedLookup.mockResolvedValue([{ address: '10.0.0.5', family: 4 }]);
        await expect(validateCustomBaseUrl('https://internal.example.com/v1')).rejects.toMatchObject({
            status: 400,
            code: 'INVALID_BYOK_CONFIG',
        });
    });

    it('accepts a valid public HTTPS URL', async () => {
        mockedLookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
        await expect(validateCustomBaseUrl('https://api.example.com/v1/')).resolves.toBe(
            'https://api.example.com/v1'
        );
    });

    it.each([
        '::0',
        '0::0',
        '::127.0.0.1',
        '::7f00:1',
        '::a9fe:a9fe',
        '::ffff:0:169.254.169.254',
        '::ffff:0:a9fe:a9fe',
        '64:ff9b::169.254.169.254',
        '64:ff9b:1::1',
        '100::1',
        '2001:db8::1',
        '2001::1',
        '2002:7f00:1::',
        'fec0::1',
    ])('isBlockedIpAddress blocks special/IPv4-embedding IPv6 address %s', (ip) => {
        expect(isBlockedIpAddress(ip)).toBe(true);
    });

    it('resolvePinnedCustomBaseUrl returns validated pinned IP metadata alongside normalized base URL', async () => {
        mockedLookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
        await expect(resolvePinnedCustomBaseUrl('https://api.example.com/v1/')).resolves.toEqual({
            baseUrl: 'https://api.example.com/v1',
            hostname: 'api.example.com',
            pinnedAddress: '93.184.216.34',
            pinnedFamily: 4,
        });
    });
});

const makeMockRequest = (headers: Record<string, string | undefined>): Request => {
    const normalized = new Map<string, string>();
    for (const [key, value] of Object.entries(headers)) {
        if (value !== undefined) {
            normalized.set(key.toLowerCase(), value);
        }
    }
    return {
        header: (name: string) => normalized.get(name.toLowerCase()),
        headers: Object.fromEntries(normalized.entries()),
    } as unknown as Request;
};

const makeJsonResponse = (status: number, body: unknown): Response =>
    ({
        ok: status >= 200 && status < 300,
        status,
        text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
        json: async () => body,
    }) as unknown as Response;

describe('Task 2: llm.service extractByokConfig & scrubApiKey', () => {
    beforeEach(() => {
        mockedLookup.mockReset();
        mockedLookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
    });

    it('returns null when neither x-ai-api-key nor x-ai-provider is present', async () => {
        const req = makeMockRequest({});
        await expect(extractByokConfig(req)).resolves.toBeNull();
    });

    it.each([
        ['missing api key with provider', { 'x-ai-provider': 'openai' }],
        ['whitespace-only api key header', { 'x-ai-api-key': '   ' }],
        ['whitespace-only provider header', { 'x-ai-provider': '   ' }],
        ['short api key', { 'x-ai-provider': 'openai', 'x-ai-api-key': 'short' }],
        ['control char in api key', { 'x-ai-provider': 'openai', 'x-ai-api-key': 'sk-valid\nnewline' }],
        ['unknown provider', { 'x-ai-provider': 'unknown', 'x-ai-api-key': 'sk-valid-12345' }],
        ['custom missing baseUrl', { 'x-ai-provider': 'custom', 'x-ai-api-key': 'sk-valid-12345', 'x-ai-model': 'my-model' }],
        ['custom missing model', { 'x-ai-provider': 'custom', 'x-ai-api-key': 'sk-valid-12345', 'x-ai-base-url': 'https://api.example.com/v1' }],
    ])('throws INVALID_BYOK_CONFIG for %s', async (_label, headers) => {
        const req = makeMockRequest(headers);
        await expect(extractByokConfig(req)).rejects.toMatchObject({
            status: 400,
            code: 'INVALID_BYOK_CONFIG',
        });
    });

    it('ignores x-ai-base-url for built-in presets and fills defaultModel', async () => {
        const req = makeMockRequest({
            'x-ai-provider': 'openai',
            'x-ai-api-key': 'sk-valid-123456',
            'x-ai-base-url': 'https://169.254.169.254/latest/meta-data',
        });
        const config = await extractByokConfig(req);
        expect(config).toEqual({
            provider: 'openai',
            apiKey: 'sk-valid-123456',
            model: 'gpt-4o-mini',
        });
    });

    it('scrubs occurrences of the user API key from error strings', () => {
        expect(scrubApiKey('Invalid token sk-secret-99999 provided', 'sk-secret-99999')).toBe(
            'Invalid token [REDACTED] provided'
        );
    });
});

describe('Task 2: llm.service provider adapters and verify probe', () => {
    const originalFetch = global.fetch;
    const originalVertex = process.env.GEMINI_VERTEX_AI;
    const originalServerKey = process.env.GEMINI_API_KEY;
    let mockFetch: jest.Mock;

    beforeEach(() => {
        mockFetch = jest.fn();
        global.fetch = mockFetch as unknown as typeof fetch;
        mockGoogleGenAIConstructor.mockClear();
        mockGenerateContent.mockReset();
        mockedLookup.mockReset();
        mockedLookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
        process.env.GEMINI_VERTEX_AI = 'true';
        process.env.GEMINI_API_KEY = 'server-gemini-key-should-not-be-used';
    });

    afterEach(() => {
        global.fetch = originalFetch;
        process.env.GEMINI_VERTEX_AI = originalVertex;
        process.env.GEMINI_API_KEY = originalServerKey;
    });

    it('creates per-request Gemini client without vertexai for BYOK keys', async () => {
        mockGenerateContent.mockResolvedValue({ text: '{"ok":true}' });
        const out = await generateText(
            'Return ok',
            { responseMimeType: 'application/json', temperature: 0.2 },
            { provider: 'gemini', apiKey: 'AIzaTestKey1234', model: 'gemini-2.5-flash' }
        );
        expect(out).toBe('{"ok":true}');
        expect(mockGoogleGenAIConstructor).toHaveBeenCalledWith({ apiKey: 'AIzaTestKey1234' });
        expect(mockGenerateContent).toHaveBeenCalledTimes(1);
    });

    it('calls Anthropic Messages API with x-api-key, omits top_p when temperature is set, and concatenates text blocks', async () => {
        mockFetch.mockResolvedValue(
            makeJsonResponse(200, {
                content: [
                    { type: 'text', text: '{"ok":' },
                    { type: 'text', text: 'true}' },
                ],
            })
        );
        const out = await generateText(
            'Return JSON',
            { temperature: 0.3, topP: 0.9, responseMimeType: 'application/json', maxOutputTokens: 2048 },
            { provider: 'anthropic', apiKey: 'sk-ant-test-12345', model: 'claude-sonnet-4-20250514' }
        );
        expect(out).toBe('{"ok":true}');
        expect(mockFetch).toHaveBeenCalledTimes(1);
        const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
        expect(url).toBe('https://api.anthropic.com/v1/messages');
        expect(init.redirect).toBe('error');
        const headers = init.headers as Record<string, string>;
        expect(headers['x-api-key']).toBe('sk-ant-test-12345');
        expect(headers['anthropic-version']).toBe('2023-06-01');
        const body = JSON.parse(init.body as string) as Record<string, unknown>;
        expect(body.temperature).toBe(0.3);
        expect(body.top_p).toBeUndefined();
        expect(typeof body.system).toBe('string');
        expect(body.max_tokens).toBe(2048);
    });

    it('handles OpenAI-compatible array content and chained 400 fallbacks (max_tokens, temperature, response_format)', async () => {
        mockFetch
            .mockResolvedValueOnce(
                makeJsonResponse(400, { error: { message: "Unsupported parameter: 'max_tokens'. Use 'max_completion_tokens'." } })
            )
            .mockResolvedValueOnce(
                makeJsonResponse(400, { error: { message: "Unsupported value: 'temperature' does not support 0.2" } })
            )
            .mockResolvedValueOnce(
                makeJsonResponse(400, { error: { message: 'response_format json_object is not supported by this model' } })
            )
            .mockResolvedValueOnce(
                makeJsonResponse(200, {
                    choices: [
                        {
                            message: {
                                content: [
                                    { type: 'text', text: '{"ok":true,' },
                                    { type: 'text', text: '"supported":true}' },
                                ],
                            },
                        },
                    ],
                })
            );

        const result = await generateTextWithMeta(
            'Return JSON',
            { temperature: 0.2, maxOutputTokens: 1024, responseMimeType: 'application/json' },
            { provider: 'openai', apiKey: 'sk-openai-test-1234', model: 'o4-mini' }
        );

        expect(result.text).toBe('{"ok":true,"supported":true}');
        expect(result.jsonMode).toBe('prompt-guided');
        expect(mockFetch).toHaveBeenCalledTimes(4);

        const firstBody = JSON.parse((mockFetch.mock.calls[0][1] as RequestInit).body as string);
        const fourthBody = JSON.parse((mockFetch.mock.calls[3][1] as RequestInit).body as string);
        expect(firstBody.max_tokens).toBe(1024);
        expect(firstBody.response_format).toEqual({ type: 'json_object' });
        expect(fourthBody.max_tokens).toBeUndefined();
        expect(fourthBody.max_completion_tokens).toBe(1024);
        expect(fourthBody.temperature).toBeUndefined();
        expect(fourthBody.response_format).toBeUndefined();
    });

    it('handles OpenAI-compatible array content and ignores reasoning/thinking parts', async () => {
        mockFetch.mockResolvedValue(
            makeJsonResponse(200, {
                choices: [
                    {
                        message: {
                            content: [
                                { type: 'reasoning', text: 'Let me think {not: valid json}' },
                                { type: 'thinking', text: '{"wrong":true}' },
                                { type: 'text', text: '{"ok":true,' },
                                { type: 'output_text', text: '"supported":true}' },
                            ],
                        },
                    },
                ],
            })
        );

        const result = await generateTextWithMeta(
            'Return JSON',
            { maxOutputTokens: 1024, responseMimeType: 'application/json' },
            { provider: 'openrouter', apiKey: 'sk-or-test-123456', model: 'openai/gpt-4o-mini' }
        );

        expect(result.text).toBe('{"ok":true,"supported":true}');
    });

    it('turns non-JSON 200 OK HTML responses into 502 PROVIDER_ERROR instead of SyntaxError', async () => {
        mockFetch.mockResolvedValue(
            makeJsonResponse(200, '<html><body>Landing page</body></html>')
        );

        await expect(
            generateTextWithMeta(
                'Return JSON',
                { maxOutputTokens: 128, responseMimeType: 'application/json' },
                { provider: 'openai', apiKey: 'sk-test-123456', model: 'gpt-4o-mini' }
            )
        ).rejects.toMatchObject({
            status: 502,
            code: 'PROVIDER_ERROR',
        });
    });

    it('turns Anthropic non-JSON 200 OK responses into 502 PROVIDER_ERROR', async () => {
        mockFetch.mockResolvedValue(makeJsonResponse(200, '<html>proxy error</html>'));

        await expect(
            generateTextWithMeta(
                'Hello',
                { maxOutputTokens: 128 },
                { provider: 'anthropic', apiKey: 'sk-ant-test-12345', model: 'claude-sonnet-4-20250514' }
            )
        ).rejects.toMatchObject({
            status: 502,
            code: 'PROVIDER_ERROR',
        });
    });

    it('verifyByokConfig sends 1024 max tokens and reports all checks passed on valid JSON', async () => {
        mockFetch.mockResolvedValue(
            makeJsonResponse(200, {
                choices: [{ message: { content: '{"ok":true,"supported":true}' } }],
            })
        );

        const result = await verifyByokConfig({
            provider: 'openrouter',
            apiKey: 'sk-or-test-123456',
            model: 'openai/gpt-4o-mini',
        });

        expect(result.ok).toBe(true);
        expect(result.jsonMode).toBe('native');
        expect(result.checks.auth.passed).toBe(true);
        expect(result.checks.modelAndQuota.passed).toBe(true);
        expect(result.checks.jsonAnalysis.passed).toBe(true);

        const sentBody = JSON.parse((mockFetch.mock.calls[0][1] as RequestInit).body as string);
        expect(sentBody.max_tokens).toBe(1024);
    });

    it('verifyByokConfig marks jsonAnalysis failed when provider returns non-JSON text', async () => {
        mockFetch.mockResolvedValue(
            makeJsonResponse(200, {
                choices: [{ message: { content: 'Sure! Here is my answer.' } }],
            })
        );

        const result = await verifyByokConfig({
            provider: 'openai',
            apiKey: 'sk-test-123456',
            model: 'gpt-4o-mini',
        });

        expect(result.ok).toBe(false);
        expect(result.jsonMode).toBe('failed');
        expect(result.checks.auth.passed).toBe(true);
        expect(result.checks.modelAndQuota.passed).toBe(true);
        expect(result.checks.jsonAnalysis.passed).toBe(false);
    });

    it.each([
        [401, { error: { message: 'Incorrect API key sk-bad-key-12345' } }, 422, 'INVALID_API_KEY'],
        [403, { error: { message: 'Forbidden' } }, 422, 'INVALID_API_KEY'],
        [402, { error: { message: 'Insufficient credit balance' } }, 402, 'INSUFFICIENT_QUOTA'],
        [429, { error: { message: 'You exceeded your current quota insufficient_quota' } }, 402, 'INSUFFICIENT_QUOTA'],
        [404, { error: { message: 'model_not_found' } }, 400, 'MODEL_NOT_FOUND'],
        [429, { error: { message: 'Rate limit reached' } }, 429, 'PROVIDER_RATE_LIMIT'],
    ])('normalizes upstream status %i properly without leaking the key', async (upstreamStatus, body, expectedStatus, expectedCode) => {
        mockFetch.mockResolvedValue(makeJsonResponse(upstreamStatus, body));
        try {
            await verifyByokConfig({
                provider: 'openai',
                apiKey: 'sk-bad-key-12345',
                model: 'gpt-4o-mini',
            });
            throw new Error('Expected verifyByokConfig to throw');
        } catch (err) {
            expect(err).toBeInstanceOf(LlmRequestError);
            const llmErr = err as LlmRequestError;
            expect(llmErr.status).toBe(expectedStatus);
            expect(llmErr.code).toBe(expectedCode);
            expect(llmErr.message).not.toContain('sk-bad-key-12345');
        }
    });

    it('normalizes AbortError to 504 PROVIDER_TIMEOUT', async () => {
        const abortErr = new Error('The operation was aborted');
        abortErr.name = 'AbortError';
        mockFetch.mockRejectedValue(abortErr);

        await expect(
            verifyByokConfig({
                provider: 'openai',
                apiKey: 'sk-timeout-12345',
                model: 'o4-mini',
            })
        ).rejects.toMatchObject({
            status: 504,
            code: 'PROVIDER_TIMEOUT',
        });
    });
});

describe('Task 3: rate-limit bypass and POST /api/ai/verify', () => {
    const originalFetch = global.fetch;
    let mockFetch: jest.Mock;

    beforeEach(() => {
        mockFetch = jest.fn();
        global.fetch = mockFetch as unknown as typeof fetch;
        mockedLookup.mockReset();
        mockedLookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
    });

    afterEach(() => {
        global.fetch = originalFetch;
    });

    it('hasUserApiKeyHeader ignores absent or whitespace-only headers', () => {
        expect(hasUserApiKeyHeader(makeMockRequest({}))).toBe(false);
        expect(hasUserApiKeyHeader(makeMockRequest({ 'x-ai-api-key': '   ' }))).toBe(false);
        expect(hasUserApiKeyHeader(makeMockRequest({ 'x-ai-api-key': 'sk-12345678' }))).toBe(true);
    });

    it('getResumeAnalyzeRateStatus returns bypassed BYOK status or server quota', async () => {
        const byokStatus = await getResumeAnalyzeRateStatus(
            makeMockRequest({ 'x-ai-api-key': 'sk-12345678' })
        );
        expect(byokStatus).toEqual({
            mode: 'byok',
            bypassed: true,
            limit: null,
            remaining: null,
            used: 0,
            resetSeconds: null,
            resetAt: null,
        });

        const serverReq = {
            ...makeMockRequest({}),
            ip: '203.0.113.10',
            socket: { remoteAddress: '203.0.113.10' },
        } as unknown as Request;
        const serverStatus = await getResumeAnalyzeRateStatus(serverReq);
        expect(serverStatus.mode).toBe('server');
        expect(serverStatus.bypassed).toBe(false);
        expect(serverStatus.limit).toBe(10);
    });

    it('skips resumeAnalyzeLimiter only for non-empty x-ai-api-key headers', async () => {
        const app = express();
        app.set('trust proxy', 1);
        app.post('/test-analyze', resumeAnalyzeLimiter, (_req, res) => {
            res.status(200).json({ ok: true });
        });

        for (let i = 0; i < 12; i += 1) {
            const byokRes = await request(app)
                .post('/test-analyze')
                .set('X-Forwarded-For', '198.51.100.25')
                .set('x-ai-api-key', 'sk-test-12345678');
            expect(byokRes.status).toBe(200);
        }

        for (let i = 0; i < 10; i += 1) {
            const res = await request(app)
                .post('/test-analyze')
                .set('X-Forwarded-For', '198.51.100.25')
                .set('x-ai-api-key', '   ');
            expect(res.status).toBe(200);
        }

        const blocked = await request(app)
            .post('/test-analyze')
            .set('X-Forwarded-For', '198.51.100.25');
        expect(blocked.status).toBe(429);
    });

    it('POST /api/ai/verify returns 200 ok:true on valid JSON probe', async () => {
        mockFetch.mockResolvedValue(
            makeJsonResponse(200, {
                choices: [{ message: { content: '{"ok":true,"supported":true}' } }],
            })
        );

        const app = express();
        app.use(express.json());
        app.use('/api/ai', aiRoutes);

        const res = await request(app).post('/api/ai/verify').send({
            provider: 'openai',
            apiKey: 'sk-verify-123456',
            model: 'gpt-4o-mini',
        });

        expect(res.status).toBe(200);
        expect(res.body.ok).toBe(true);
        expect(res.body.checks.auth.passed).toBe(true);
        expect(res.body.checks.modelAndQuota.passed).toBe(true);
        expect(res.body.checks.jsonAnalysis.passed).toBe(true);
    });

    it('POST /api/ai/verify returns 200 ok:false when model emits non-JSON text', async () => {
        mockFetch.mockResolvedValue(
            makeJsonResponse(200, {
                choices: [{ message: { content: 'Not JSON at all' } }],
            })
        );

        const app = express();
        app.use(express.json());
        app.use('/api/ai', aiRoutes);

        const res = await request(app).post('/api/ai/verify').send({
            provider: 'openai',
            apiKey: 'sk-verify-123456',
            model: 'gpt-4o-mini',
        });

        expect(res.status).toBe(200);
        expect(res.body.ok).toBe(false);
        expect(res.body.jsonMode).toBe('failed');
        expect(res.body.checks.auth.passed).toBe(true);
        expect(res.body.checks.jsonAnalysis.passed).toBe(false);
    });

    it('POST /api/ai/verify returns 422 (never 401) on rejected API key with auth check failed', async () => {
        mockFetch.mockResolvedValue(
            makeJsonResponse(401, { error: { message: 'Invalid key sk-bad-999999' } })
        );

        const app = express();
        app.use(express.json());
        app.use('/api/ai', aiRoutes);

        const res = await request(app).post('/api/ai/verify').send({
            provider: 'openai',
            apiKey: 'sk-bad-999999',
            model: 'gpt-4o-mini',
        });

        expect(res.status).toBe(422);
        expect(res.body.code).toBe('INVALID_API_KEY');
        expect(res.body.checks.auth.passed).toBe(false);
        expect(JSON.stringify(res.body)).not.toContain('sk-bad-999999');
    });

    it('POST /api/ai/verify returns 400 INVALID_BYOK_CONFIG when key is omitted', async () => {
        const app = express();
        app.use(express.json());
        app.use('/api/ai', aiRoutes);

        const res = await request(app).post('/api/ai/verify').send({ provider: 'openai' });

        expect(res.status).toBe(400);
        expect(res.body.code).toBe('INVALID_BYOK_CONFIG');
    });
});
