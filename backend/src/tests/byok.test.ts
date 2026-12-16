import dns from 'node:dns/promises';
import {
    isValidProviderId,
    resolveChatCompletionsEndpoint,
    LlmRequestError,
} from '../config/aiProviders';
import { validateCustomBaseUrl } from '../services/urlSafety.service';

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
});
