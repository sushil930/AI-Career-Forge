# Multi-Provider BYOK Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add multi-provider Bring Your Own API Key (BYOK) support across all four AI features (Resume Analysis, Job Match, Resume Builder, Cover Letter) with `localStorage`-only key storage, a live pre-use JSON-compatibility verification popup, and automatic rate-limit bypass when a user key is active.

**Architecture:** Keep `@google/genai` for Gemini and introduce a thin backend `llm.service.ts` using Node 24's built-in `fetch` for Anthropic Messages and OpenAI-compatible Chat Completions (OpenAI, OpenRouter, Groq, DeepSeek, Mistral, Together, xAI, and SSRF-validated custom HTTPS URLs). The frontend stores config in `localStorage`, attaches `x-ai-*` headers in the existing Axios interceptor, verifies keys via `POST /api/ai/verify` in a modal before use, and bypasses `resumeAnalyzeLimiter` when a user key header is sent without ever falling back to the server `GEMINI_API_KEY`.

**Tech Stack:** Express 5 / TypeScript / Node.js 24 (`@google/genai`, native `fetch`, `node:dns/promises`, `node:net`, Jest), React 18 / Vite / TypeScript / Axios / Radix Dialog / Tailwind (`paper.*`, `graphite.*`, `cobalt.*`, `Instrument Sans`, `IBM Plex Mono`).

**Spec:** [docs/superpowers/specs/2026-12-16-byok-multi-provider-design.md](file:///home/suseal/Projects/AI-Career-Forge/docs/superpowers/specs/2026-12-16-byok-multi-provider-design.md)

## Global Constraints

- Zero new runtime npm dependencies in `package.json` or `backend/package.json`.
- Store API keys **only** in browser `localStorage` under `aiCareerForge.byok.v1`; never save in Firestore, server memory beyond one request, or console logs.
- Keep `aiCareerForge.byok.v1` intact across `AuthContext.logout()`; provide explicit Pause and Clear controls in `ByokModal`.
- Any request carrying a user BYOK header (`x-ai-api-key` or `x-ai-provider`) must **never** fall back to `process.env.GEMINI_API_KEY`.
- Reserve HTTP `401` strictly for Firebase session auth (`src/lib/api.ts` logs out on any `401`). Upstream provider key rejections return HTTP **`422`** with `code: 'INVALID_API_KEY'`.
- Support reasoning/thinking models: verify probe uses `maxOutputTokens: 1024`, timeouts are `30s` (verify) and `90s` (generate), and OpenAI-compatible adapter retries once per rejected parameter (`response_format`, `max_tokens` → `max_completion_tokens`, `temperature`).
- Custom OpenAI-compatible `baseUrl` must use `https:`, reject URL credentials, reject private/loopback/link-local/CGNAT/reserved IPv4 & IPv6 addresses (including DNS lookup and `::ffff:*` mapped forms), and fetch with `redirect: 'error'`. Built-in presets ignore `x-ai-base-url`.
- `resumeAnalyzeLimiter` (`10 / 15 min`) skips requests with a non-empty `x-ai-api-key`; `resumeUploadLimiter` (`15 / 15 min`) skips to a `120 / 15 min` BYOK safety limiter; `POST /api/ai/verify` uses `aiVerifyLimiter` (`30 / 15 min` per IP).
- Follow the `unslop` design tokens (`paper.*`, `graphite.*`, `cobalt.*`, `Instrument Sans`, `IBM Plex Mono`, 44px controls where appropriate, no hue gradients, no pulsing dots, no emoji labels).
- Pre-existing `backend/src/tests/{auth,resume,server}.test.ts` fail on missing `apps: []` in their `firebase-admin` mocks; keep new BYOK tests self-contained and passing (`npx jest src/tests/byok.test.ts`).

## Review Focus

1. **IPv4-mapped IPv6 & DNS resolving to private IPs** (`::ffff:169.254.169.254`, `::ffff:7f00:1`, hostname resolving to `10.0.0.5`) — SSRF validator must reject them before `fetch` runs (tested in Task 1).
2. **Whitespace-only vs short `x-ai-api-key` headers** (`"   "` or `"abc"`) — whitespace-only must NOT bypass `resumeAnalyzeLimiter`, and short/malformed keys must throw `400 INVALID_BYOK_CONFIG` instead of falling back to server `GEMINI_API_KEY` (tested in Task 2 and Task 3).
3. **OpenAI-compatible array `message.content`** (`[{ type: 'text', text: '{"ok":true}' }]`) — adapter must concatenate text parts cleanly (tested in Task 2).
4. **Chained reasoning-model `400` rejections** (rejecting `max_tokens` then `temperature` then `response_format`) — verify probe and generation must retry cleanly once per category and report `jsonMode: 'prompt-guided'` when JSON fallback ran (tested in Task 2).
5. **Editing any field of a verified config (`apiKey`, `model`, `provider`, `baseUrl`)** — `computeConfigSignature` changes so `isVerified` drops to `false` and `ensureKeyReadyForUse()` pops the compatibility modal before calling any AI endpoint (pinned in Task 5; verified in Task 7).

---

### Task 1: Provider Registry & SSRF URL Safety Validator

**Files:**
- Create: `backend/src/config/aiProviders.ts`
- Create: `backend/src/services/urlSafety.service.ts`
- Test: `backend/src/tests/byok.test.ts` (initial suite for registry + URL safety)

**Interfaces:**
- Produces from `backend/src/config/aiProviders.ts`:
  - `export type AiProviderId = 'gemini' | 'anthropic' | 'openai' | 'openrouter' | 'groq' | 'deepseek' | 'mistral' | 'together' | 'xai' | 'custom'`
  - `export type LlmErrorCode = 'INVALID_BYOK_CONFIG' | 'INVALID_API_KEY' | 'INSUFFICIENT_QUOTA' | 'MODEL_NOT_FOUND' | 'PROVIDER_RATE_LIMIT' | 'PROVIDER_TIMEOUT' | 'PROVIDER_ERROR' | 'INVALID_JSON_OUTPUT' | 'JSON_UNSUPPORTED'`
  - `export interface AiProviderPreset { id: AiProviderId; label: string; protocol: 'gemini' | 'anthropic' | 'openai-compatible'; endpoint?: string; defaultModel?: string }`
  - `export interface ByokConfig { provider: AiProviderId; apiKey: string; model: string; baseUrl?: string }`
  - `export class LlmRequestError extends Error { status: number; code: LlmErrorCode; provider?: AiProviderId; constructor(status: number, code: LlmErrorCode, message: string, provider?: AiProviderId) }`
  - `export const AI_PROVIDER_PRESETS: Record<AiProviderId, AiProviderPreset>`
  - `export const isValidProviderId(value: string): value is AiProviderId`
  - `export const resolveChatCompletionsEndpoint(baseUrl: string): string` (strips trailing slashes, appends `/chat/completions` if not already ending with `/chat/completions`)
- Produces from `backend/src/services/urlSafety.service.ts`:
  - `export const validateCustomBaseUrl(rawUrl: string): Promise<string>` (returns normalized HTTPS URL string or throws `LlmRequestError` with `status: 400`, `code: 'INVALID_BYOK_CONFIG'`)
  - `export const isBlockedIpAddress(ip: string): boolean`

- [ ] **Step 1: Write failing tests for provider registry and SSRF checks in `backend/src/tests/byok.test.ts`**

Assertions to cover:
- `isValidProviderId` returns `true` for all 10 IDs (`gemini`, `anthropic`, `openai`, `openrouter`, `groq`, `deepseek`, `mistral`, `together`, `xai`, `custom`) and `false` for `'ollama'`.
- `resolveChatCompletionsEndpoint('https://api.example.com/v1/')` → `'https://api.example.com/v1/chat/completions'`; `resolveChatCompletionsEndpoint('https://api.example.com/v1/chat/completions')` does not double the suffix.
- `validateCustomBaseUrl` rejects:
  - `'http://api.example.com/v1'` (non-HTTPS)
  - `'https://user:pass@api.example.com/v1'` (embedded credentials)
  - `'https://localhost/v1'` (loopback)
  - `'https://127.0.0.1/v1'`, `'https://10.0.0.5/v1'`, `'https://172.16.0.1/v1'`, `'https://192.168.1.1/v1'`, `'https://169.254.169.254/latest/meta-data'`, `'https://100.64.0.1/v1'`, `'https://0.0.0.0/v1'`
  - `'https://[::1]/v1'`, `'https://[fc00::1]/v1'`, `'https://[fe80::1]/v1'`, `'https://[::ffff:169.254.169.254]/v1'`, `'https://[::ffff:7f00:1]/v1'`
  - A hostname whose mocked `dns.lookup` returns `[{ address: '10.0.0.5', family: 4 }]`
- `validateCustomBaseUrl` accepts `'https://api.example.com/v1'` when mocked `dns.lookup` returns `[{ address: '93.184.216.34', family: 4 }]`.

- [ ] **Step 2: Run Jest to verify tests fail**

Run: `npm --prefix backend test -- src/tests/byok.test.ts`
Expected: FAIL (cannot find modules `../config/aiProviders` / `../services/urlSafety.service`).

- [ ] **Step 3: Implement `backend/src/config/aiProviders.ts` and `backend/src/services/urlSafety.service.ts`**

- In `aiProviders.ts`, hardcode exact trusted endpoints from Spec §5.1:
  - `anthropic`: `https://api.anthropic.com/v1/messages`
  - `openai`: `https://api.openai.com/v1/chat/completions`
  - `openrouter`: `https://openrouter.ai/api/v1/chat/completions`
  - `groq`: `https://api.groq.com/openai/v1/chat/completions`
  - `deepseek`: `https://api.deepseek.com/chat/completions`
  - `mistral`: `https://api.mistral.ai/v1/chat/completions`
  - `together`: `https://api.together.xyz/v1/chat/completions`
  - `xai`: `https://api.x.ai/v1/chat/completions`
- In `urlSafety.service.ts`, parse with `new URL`, check `protocol === 'https:'`, `!username && !password`, check literal IP with `net.isIP`, and resolve hostnames with `dns.lookup(hostname, { all: true })`. Handle both dotted IPv4-mapped IPv6 (`::ffff:127.0.0.1`) and hex IPv4-mapped IPv6 (`::ffff:7f00:1`) when calling `isBlockedIpAddress`. Strip brackets if Node returns `[::1]` on `url.hostname`.

- [ ] **Step 4: Run Jest to verify Task 1 tests pass**

Run: `npm --prefix backend test -- src/tests/byok.test.ts`
Expected: PASS (0 failures).

- [ ] **Step 5: Commit**

```bash
git add backend/src/config/aiProviders.ts backend/src/services/urlSafety.service.ts backend/src/tests/byok.test.ts
git commit -m "feat(byok): add provider registry and SSRF-safe custom URL validator"
```

---

### Task 2: Unified LLM Adapter, Config Extractor & Verify Probe

**Files:**
- Create: `backend/src/services/llm.service.ts`
- Modify: `backend/src/tests/byok.test.ts`

**Interfaces:**
- Consumes: `AI_PROVIDER_PRESETS`, `AiProviderId`, `ByokConfig`, `LlmRequestError`, `isValidProviderId`, `resolveChatCompletionsEndpoint` from `../config/aiProviders`; `validateCustomBaseUrl` from `./urlSafety.service`; `GenerateTextOptions`, `generateGeminiText`, `parseGeminiJson` from `./gemini.service`.
- Produces from `backend/src/services/llm.service.ts`:
  - `export type JsonModeStatus = 'native' | 'prompt-guided' | 'failed'`
  - `export interface GenerateTextResult { text: string; jsonMode: JsonModeStatus }`
  - `export interface VerifyCheckResult { passed: boolean; message: string }`
  - `export interface VerifyByokResponse { ok: boolean; provider: AiProviderId; model: string; jsonMode: JsonModeStatus; latencyMs: number; checks: { auth: VerifyCheckResult; modelAndQuota: VerifyCheckResult; jsonAnalysis: VerifyCheckResult }; message: string }`
  - `export const BYOK_VERIFY_TIMEOUT_MS = 30_000`
  - `export const BYOK_GENERATE_TIMEOUT_MS = 90_000`
  - `export const scrubApiKey(message: string, apiKey?: string): string`
  - `export const extractByokConfig(req: Request, bodyOverride?: Partial<ByokConfig>): Promise<ByokConfig | null>`
  - `export const parseAiJson: typeof parseGeminiJson`
  - `export const generateTextWithMeta(prompt: string, options: GenerateTextOptions, byokConfig: ByokConfig | null, timeoutMs?: number): Promise<GenerateTextResult>`
  - `export const generateText(prompt: string, options: GenerateTextOptions, byokConfig: ByokConfig | null): Promise<string>`
  - `export const verifyByokConfig(byokConfig: ByokConfig): Promise<VerifyByokResponse>`
  - `export const handleLlmControllerError(res: Response, error: unknown, contextLabel: string): boolean` (returns `true` if handled as `LlmRequestError`, sending `res.status(error.status).json({ message, code, provider })`)

- [ ] **Step 1: Add failing tests for `llm.service.ts` to `backend/src/tests/byok.test.ts`**

Assertions to cover (mock `global.fetch` and `@google/genai`):
- `extractByokConfig` returns `null` when neither `x-ai-api-key` nor `x-ai-provider` is present.
- `extractByokConfig` throws `LlmRequestError(400, 'INVALID_BYOK_CONFIG')` for:
  - `x-ai-provider: 'openai'` with missing `x-ai-api-key`
  - `x-ai-api-key: 'short'` (< 8 chars)
  - `x-ai-api-key: 'sk-valid\nnewline'` (control character)
  - `x-ai-provider: 'unknown'`
  - `x-ai-provider: 'custom'` missing `baseUrl` or missing `model`
- `extractByokConfig` ignores `x-ai-base-url` when `provider !== 'custom'`.
- `extractByokConfig` uses preset `defaultModel` when `x-ai-model` is omitted for built-in presets.
- `generateText` with `byokConfig = { provider: 'gemini', apiKey: 'AIzaTestKey1234', model: 'gemini-2.5-flash' }` constructs `new GoogleGenAI({ apiKey: 'AIzaTestKey1234' })` **without** `vertexai: true` (even when `process.env.GEMINI_VERTEX_AI = 'true'`), and does not fall back to `process.env.GEMINI_API_KEY`.
- `generateText` with `anthropic` calls `https://api.anthropic.com/v1/messages` with headers `x-api-key` and `anthropic-version: 2023-06-01`, omits `top_p` when `temperature` is set, sets a JSON system prompt when `responseMimeType === 'application/json'`, and concatenates `content[].text`.
- `generateTextWithMeta` with `openai` sends `Authorization: Bearer ...` and `response_format: { type: 'json_object' }`, handles array `choices[0].message.content`, and when mocked upstream returns:
  1. `400` mentioning `max_tokens` → swaps to `max_completion_tokens` and retries
  2. `400` mentioning `temperature` → omits `temperature` and retries
  3. `400` mentioning `response_format` → omits `response_format` (adds strict JSON system prompt) and retries, returning `jsonMode: 'prompt-guided'`.
- `verifyByokConfig` sends `maxOutputTokens: 1024`, expects JSON `{ ok: true }`, returns `{ ok: true, jsonMode: 'native' | 'prompt-guided', checks: { auth: passed, modelAndQuota: passed, jsonAnalysis: passed } }`.
- `verifyByokConfig` returns `{ ok: false, jsonMode: 'failed', checks: { auth: passed, modelAndQuota: passed, jsonAnalysis: failed } }` when upstream responds with non-JSON text (`"Sure! Here is my answer."`).
- `verifyByokConfig` throws `LlmRequestError(422, 'INVALID_API_KEY')` (never `401`!) when upstream returns `401` or `403`, and `scrubApiKey` replaces occurrences of the key with `[REDACTED]`.
- Error normalization maps `402` / `insufficient_quota` / `credit balance` → `402 INSUFFICIENT_QUOTA`, `404` / `model_not_found` → `400 MODEL_NOT_FOUND`, `429` → `429 PROVIDER_RATE_LIMIT`, and `AbortError` → `504 PROVIDER_TIMEOUT`.

- [ ] **Step 2: Run Jest to verify new tests fail**

Run: `npm --prefix backend test -- src/tests/byok.test.ts`
Expected: FAIL (cannot find `../services/llm.service`).

- [ ] **Step 3: Implement `backend/src/services/llm.service.ts`**

- Keep `fetch` calls using `{ redirect: 'error', signal: controller.signal }`.
- For `openrouter`, include `X-Title: AI Career Forge` (and `HTTP-Referer` if `process.env.VERCEL_PROJECT_PRODUCTION_URL` or `FRONTEND_URL` is set).
- Enforce bounded retries per rejected parameter category (`retriedMaxTokens`, `retriedTemperature`, `retriedJsonFormat` booleans) so retries terminate deterministically in at most 4 attempts.
- For Gemini `400` errors rejecting `temperature`, omit `temperature` and retry once (reasoning/thinking Gemini models).
- Never log `apiKey`; run `scrubApiKey(rawMessage, byokConfig.apiKey)` on every error message surfaced or logged.
- `generateText` delegates to `generateGeminiText` only when `byokConfig === null`.
- Check `handleLlmControllerError`: if `error instanceof LlmRequestError`, respond `res.status(error.status).json({ message: error.message, code: error.code, provider: error.provider })` and return `true`.

- [ ] **Step 4: Run Jest to verify Task 2 tests pass**

Run: `npm --prefix backend test -- src/tests/byok.test.ts`
Expected: PASS (0 failures).

- [ ] **Step 5: Commit**

```bash
git add backend/src/services/llm.service.ts backend/src/tests/byok.test.ts
git commit -m "feat(byok): add unified multi-provider LLM adapter and verify probe"
```

---

### Task 3: Rate-Limit Bypass Middleware & `POST /api/ai/verify` Route

**Files:**
- Modify: `backend/src/middleware/rateLimit.middleware.ts:1-84`
- Modify: `backend/src/routes/resume.routes.ts:1-42`
- Create: `backend/src/controllers/ai.controller.ts`
- Create: `backend/src/routes/ai.routes.ts`
- Modify: `backend/src/server.ts:1-70`
- Modify: `backend/src/tests/byok.test.ts`

**Interfaces:**
- Consumes: `extractByokConfig`, `verifyByokConfig`, `handleLlmControllerError` from `../services/llm.service`; `LlmRequestError` from `../config/aiProviders`.
- Produces from `backend/src/middleware/rateLimit.middleware.ts`:
  - `export interface RateLimitStatus { mode: 'server' | 'byok'; bypassed: boolean; limit: number | null; remaining: number | null; used: number; resetSeconds: number | null; resetAt: string | null }`
  - `export const hasUserApiKeyHeader(req: Request): boolean` (returns `true` only when `req.header('x-ai-api-key')?.trim()` has length `> 0`)
  - `export const resumeUploadByokLimiter: RateLimitRequestHandler` (`120 / 15 min`, `skip: (req) => !hasUserApiKeyHeader(req)`)
  - `export const aiVerifyLimiter: RateLimitRequestHandler` (`30 / 15 min` per IP)
  - Updated `resumeAnalyzeLimiter` (`skip: hasUserApiKeyHeader`), `resumeUploadLimiter` (`skip: hasUserApiKeyHeader`), and `getResumeAnalyzeRateStatus(req)` (returns `{ mode: 'byok', bypassed: true, limit: null, remaining: null, used: 0, resetSeconds: null, resetAt: null }` when `hasUserApiKeyHeader(req)`).
- Produces route: `POST /api/ai/verify` (no Firebase auth required, guarded by `aiVerifyLimiter`).

- [ ] **Step 1: Add failing tests for rate-limit bypass and `POST /api/ai/verify` in `backend/src/tests/byok.test.ts`**

Assertions to cover:
- `hasUserApiKeyHeader` returns `false` for absent or whitespace-only `x-ai-api-key`, `true` for `'sk-12345678'`.
- `getResumeAnalyzeRateStatus` returns `{ mode: 'byok', bypassed: true, limit: null, remaining: null, used: 0, resetSeconds: null, resetAt: null }` when `x-ai-api-key` is present, and `{ mode: 'server', bypassed: false, limit: 10, remaining: ... }` when absent.
- Using `supertest` against a minimal Express app mounting `resumeAnalyzeLimiter`: 12 requests with `x-ai-api-key: 'sk-test-12345678'` all return `200` (bypassed); 11th request without the header returns `429`.
- Request with whitespace-only `x-ai-api-key: '   '` does NOT bypass `resumeAnalyzeLimiter`.
- `POST /api/ai/verify` mounted via `aiRoutes`:
  - Returns `200` with `ok: true` and all 3 `checks` passed when mocked upstream returns valid JSON `{"ok":true,"supported":true}`.
  - Returns `200` with `ok: false`, `jsonMode: 'failed'`, `checks.auth.passed: true`, `checks.jsonAnalysis.passed: false` when mocked upstream returns plain text.
  - Returns `422` (never `401`) with `code: 'INVALID_API_KEY'` and `checks.auth.passed: false` when mocked upstream returns `401`.
  - Returns `400` with `code: 'INVALID_BYOK_CONFIG'` when body and headers omit `apiKey`.

- [ ] **Step 2: Run Jest to verify Task 3 tests fail**

Run: `npm --prefix backend test -- src/tests/byok.test.ts`
Expected: FAIL (missing `hasUserApiKeyHeader`, `ai.routes`, `ai.controller`).

- [ ] **Step 3: Update `rateLimit.middleware.ts` and `resume.routes.ts`; create `ai.controller.ts` and `ai.routes.ts`; mount `/api/ai` in `server.ts`**

- In `ai.controller.ts`, `verifyKeyController` passes `req.body` as `bodyOverride` to `extractByokConfig(req, req.body)`. If `extractByokConfig` returns `null`, throw `new LlmRequestError(400, 'INVALID_BYOK_CONFIG', 'Provide an API key to verify.')`. On `LlmRequestError`, build the matching `checks` payload (`auth.passed = false` for `INVALID_API_KEY`; `auth.passed = true` & `modelAndQuota.passed = false` for `INSUFFICIENT_QUOTA`, `MODEL_NOT_FOUND`, `PROVIDER_RATE_LIMIT`, `PROVIDER_TIMEOUT`, `PROVIDER_ERROR`; all `false` for `INVALID_BYOK_CONFIG`) and respond with `error.status` (never `401`).
- In `resume.routes.ts`, chain `resumeUploadLimiter, resumeUploadByokLimiter` on `POST /upload`.
- In `server.ts`, import `aiRoutes` and add `app.use('/api/ai', aiRoutes);` alongside the other route mounts.

- [ ] **Step 4: Run Jest to verify Task 3 tests pass**

Run: `npm --prefix backend test -- src/tests/byok.test.ts`
Expected: PASS (0 failures).

- [ ] **Step 5: Commit**

```bash
git add backend/src/middleware/rateLimit.middleware.ts backend/src/routes/resume.routes.ts backend/src/controllers/ai.controller.ts backend/src/routes/ai.routes.ts backend/src/server.ts backend/src/tests/byok.test.ts
git commit -m "feat(byok): add rate-limit bypass and POST /api/ai/verify endpoint"
```

---

### Task 4: Wire All Four AI Controllers to `llm.service.ts`

**Files:**
- Modify: `backend/src/controllers/resume.controller.ts:20-212`
- Modify: `backend/src/controllers/match.controller.ts:15-178`
- Modify: `backend/src/controllers/builder.controller.ts:1-97`
- Modify: `backend/src/controllers/coverLetter.controller.ts:12-150`

**Interfaces:**
- Consumes: `extractByokConfig`, `generateText`, `parseAiJson`, `handleLlmControllerError` from `../services/llm.service`; `isInvalidGeminiKeyError` from `../services/gemini.service` (kept for server-key errors only).
- Produces: unchanged route URLs and success response shapes, plus `rateLimit` now includes `mode` and `bypassed`, and BYOK failures return `LlmRequestError` JSON `{ message, code, provider }` with status `400`/`402`/`422`/`429`/`502`/`504`.

- [ ] **Step 1: Update `resume.controller.ts` (`analyzeResume`)**

Call `const byokConfig = await extractByokConfig(req);` before invoking the AI call, replace `generateGeminiText(...)` with `generateText(prompt, { ... }, byokConfig)`, replace `parseGeminiJson` with `parseAiJson`, and in `catch` call `if (handleLlmControllerError(res, error, '[analyze]')) return;` before the existing `isInvalidGeminiKeyError` branch. Also ensure invalid `parseError` on a BYOK response returns `502` with `code: 'INVALID_JSON_OUTPUT'`.

- [ ] **Step 2: Update `match.controller.ts`, `builder.controller.ts`, and `coverLetter.controller.ts`**

Apply the same pattern (`extractByokConfig(req)` → `generateText(prompt, options, byokConfig)` → `handleLlmControllerError(res, error, label)` before existing `isInvalidGeminiKeyError` checks). Use `parseAiJson` in `match.controller.ts` and return `502` with `code: 'INVALID_JSON_OUTPUT'` on BYOK parse failure.

- [ ] **Step 3: Verify backend TypeScript build and BYOK tests pass**

Run: `npm --prefix backend run build && npm --prefix backend test -- src/tests/byok.test.ts`
Expected: both exit `0`; `byok.test.ts` passes cleanly.

- [ ] **Step 4: Commit**

```bash
git add backend/src/controllers/resume.controller.ts backend/src/controllers/match.controller.ts backend/src/controllers/builder.controller.ts backend/src/controllers/coverLetter.controller.ts
git commit -m "feat(byok): route all four AI controllers through unified LLM adapter"
```

---

### Task 5: Frontend Provider Registry, `api.ts` Interceptor, `ByokContext` & `ByokModal`

**Files:**
- Create: `src/lib/aiProviders.ts`
- Modify: `src/lib/api.ts:1-84`
- Create: `src/context/ByokContext.tsx`
- Create: `src/components/ByokModal.tsx`
- Modify: `src/App.tsx:20-35`

**Interfaces:**
- Produces from `src/lib/aiProviders.ts`:
  - `export type AiProviderId = 'gemini' | 'anthropic' | 'openai' | 'openrouter' | 'groq' | 'deepseek' | 'mistral' | 'together' | 'xai' | 'custom'`
  - `export type JsonModeStatus = 'native' | 'prompt-guided' | 'failed'`
  - `export interface AiProviderMeta { id: AiProviderId; label: string; keyHint: string; docsUrl: string; keyPlaceholder: string; defaultModel: string; suggestedModels: string[]; requiresBaseUrl?: boolean }`
  - `export interface StoredByokConfig { enabled: boolean; provider: AiProviderId; apiKey: string; model: string; baseUrl?: string; verified?: { signature: string; checkedAt: string; ok: boolean; jsonMode: JsonModeStatus } }`
  - `export interface VerifyCheckResult { passed: boolean; message: string }`
  - `export interface VerifyKeyResponse { ok: boolean; provider: AiProviderId; model: string; jsonMode: JsonModeStatus; latencyMs: number; checks: { auth: VerifyCheckResult; modelAndQuota: VerifyCheckResult; jsonAnalysis: VerifyCheckResult }; message: string }`
  - `export const BYOK_STORAGE_KEY = 'aiCareerForge.byok.v1'`
  - `export const AI_PROVIDERS: AiProviderMeta[]`
  - `export const getProviderMeta(id: AiProviderId): AiProviderMeta`
  - `export const readStoredByokConfig(): StoredByokConfig | null`
  - `export const writeStoredByokConfig(config: StoredByokConfig | null): void`
  - `export const computeConfigSignature(input: { provider: AiProviderId; model: string; baseUrl?: string; apiKey: string }): Promise<string>` (uses `crypto.subtle.digest('SHA-256', ...)` with deterministic FNV-1a fallback if `crypto.subtle` is absent)
  - `export const BYOK_ERROR_CODES: Set<string>` (`INVALID_BYOK_CONFIG`, `INVALID_API_KEY`, `INSUFFICIENT_QUOTA`, `MODEL_NOT_FOUND`, `PROVIDER_RATE_LIMIT`, `PROVIDER_TIMEOUT`, `INVALID_JSON_OUTPUT`, `JSON_UNSUPPORTED`)
  - `export const isByokError(error: unknown): boolean`
- Produces from `src/context/ByokContext.tsx`:
  - `export function ByokProvider({ children }: { children: React.ReactNode }): JSX.Element`
  - `export function useByok(): { config: StoredByokConfig | null; isUsingByok: boolean; isVerified: boolean; openKeyModal: (options?: { initialView?: 'setup' | 'verify'; autoVerify?: boolean }) => void; saveConfig: (next: StoredByokConfig) => void; toggleEnabled: (enabled: boolean) => void; clearConfig: () => void; verifyConfig: (candidate: { provider: AiProviderId; apiKey: string; model: string; baseUrl?: string }) => Promise<VerifyKeyResponse>; ensureKeyReadyForUse: () => Promise<boolean> }`

- [ ] **Step 1: Create `src/lib/aiProviders.ts`**

Define all 10 provider metadata entries (current valid default/suggested model IDs, editable free-text model field), `localStorage` read/write helpers with safe `try/catch` JSON parsing, `computeConfigSignature`, and `isByokError`.

- [ ] **Step 2: Update `src/lib/api.ts` request interceptor**

Read `readStoredByokConfig()`. When `config?.enabled && config.apiKey.trim()`, set headers `x-ai-provider`, `x-ai-api-key`, `x-ai-model`, and (when `config.provider === 'custom' && config.baseUrl?.trim()`) `x-ai-base-url`. Do not alter the existing `401` Firebase handler (since backend BYOK rejections return `422`). Also guard against sending headers on `/api/ai/verify` requests where the body carries an unsaved candidate config (still harmless, or skip when URL ends with `/api/ai/verify`).

- [ ] **Step 3: Create `src/context/ByokContext.tsx` and `src/components/ByokModal.tsx`**

- `ByokContext` recomputes `isVerified` whenever `config` changes (`Boolean(config?.verified?.ok && config.verified.signature === activeSignature)`).
- `ensureKeyReadyForUse()`:
  - If `!isUsingByok`, return `true`.
  - If `isVerified`, return `true`.
  - Otherwise open `ByokModal` in `'verify'` view, automatically trigger `verifyConfig` against the saved config, and return a `Promise<boolean>` resolved when the user clicks **Use this key** (`true` after passing), **Use app default key** (toggles `enabled: false`, returns `true`), or dismisses/cancels (`false`).
- `ByokModal` uses existing `Dialog` (`@/components/ui/dialog`) styled strictly with `paper.*`, `graphite.*`, `cobalt.*`, `Instrument Sans`, and `IBM Plex Mono` (`44px` / `h-10`–`h-11` buttons, no hue gradients, no pulsing animations, no emojis):
  - **Setup view**: Provider select, password-masked API key input with show/hide eye toggle, editable Model input with clickable starter model chips, Base URL input (shown only when `provider === 'custom'`, noting HTTPS-only), plain privacy copy (*"Stored only in this browser's localStorage. Never saved to our database."*), Active/Paused switch, **Clear key** button, and primary **Verify & save** button.
  - **Compatibility check view**: Displays three status rows (**Authentication**, **Model & quota**, **Analysis compatibility (JSON output)**), latency in `ms`, and `native` vs `prompt-guided` badge when verified.
    - All 3 pass → **Use this key** (saves verified signature and resolves pending action).
    - Auth/quota/model fail → error details + **Edit settings**, **Retry**, **Use app default key (10/15m limit)**.
    - Auth & model pass, JSON fails → clear warning that this model may not support structured resume analysis/matching + **Pick another model**, **Retry**, **Remove key**, **Use app default key**.

- [ ] **Step 4: Mount `<ByokProvider>` inside `src/App.tsx`**

Wrap `<BrowserRouter>...</BrowserRouter>` (inside `<TooltipProvider>` so `Sonner` toasts and tooltips work inside `ByokModal`).

- [ ] **Step 5: Typecheck, build, and lint the new frontend files**

Run: `npx tsc --noEmit && npm run build && npx eslint src/lib/aiProviders.ts src/lib/api.ts src/context/ByokContext.tsx src/components/ByokModal.tsx src/App.tsx`
Expected: exit `0`, zero errors.

- [ ] **Step 6: Commit**

```bash
git add src/lib/aiProviders.ts src/lib/api.ts src/context/ByokContext.tsx src/components/ByokModal.tsx src/App.tsx
git commit -m "feat(byok): add frontend BYOK context, header interceptor, and verification modal"
```

---

### Task 6: Surface `API Key` Controls & Integrate Across All Four AI Pages

**Files:**
- Modify: `src/components/Navbar.tsx:120-282`
- Modify: `src/components/dashboard/TopNav.tsx:45-80`
- Modify: `src/pages/AnalyzeResume.tsx:35-48,82-135,215-260,295-325`
- Modify: `src/pages/JobMatch.tsx:88-125`
- Modify: `src/pages/ResumeBuilder.tsx:300-350`
- Modify: `src/pages/dashboard/CoverLetterGenerator.tsx:100-145`

**Interfaces:**
- Consumes: `useByok` from `@/context/ByokContext`, `getProviderMeta`, `isByokError` from `@/lib/aiProviders`.

- [ ] **Step 1: Add compact `API Key` button to `Navbar.tsx` (desktop + mobile drawer) and `TopNav.tsx`**

Show a subtle static dot next to `API Key`: cobalt dot when `isUsingByok && isVerified`, amber dot when `isUsingByok && !isVerified`, no dot when using the server key. Clicking opens `openKeyModal()`.

- [ ] **Step 2: Update `AnalyzeResume.tsx` quota badge, pre-use gate, and error action**

- Extend `RateLimitState` with optional `mode?: 'server' | 'byok'` and `bypassed?: boolean`.
- Refetch `fetchAnalyzeLimit()` whenever `isUsingByok` changes (so toggling/clearing a key immediately switches between `Your key · Unlimited` and `Analyses left: X / 10`).
- In the header status badge (`lines 299-320`):
  - When `isUsingByok`: clickable button showing `Your key · Unlimited` + `<Provider label> · <model>` (amber `Verify` cue when `!isVerified`).
  - When server mode: existing `Analyses left: X / 10` (with countdown) plus a subtle `Use your own key` button opening `ByokModal`.
- In `handleAnalysisTrigger`: call `const ready = await ensureKeyReadyForUse(); if (!ready) return;` before `setIsLoading(true)`.
- On catch: when `isByokError(error)`, attach a Sonner toast `action: { label: 'Check API key', onClick: () => openKeyModal() }`.

- [ ] **Step 3: Add `ensureKeyReadyForUse()` gate and BYOK error toast action to `JobMatch.tsx`, `ResumeBuilder.tsx`, and `CoverLetterGenerator.tsx`**

Call `const ready = await ensureKeyReadyForUse(); if (!ready) return;` right before each AI POST request (`/api/match/resume-job`, `/api/builder/generate`, `/api/cover-letter/generate`), and add the `Check API key` toast action when `isByokError(error)`.

- [ ] **Step 4: Typecheck, build, and lint modified frontend files**

Run: `npx tsc --noEmit && npm run build && npx eslint src/components/Navbar.tsx src/components/dashboard/TopNav.tsx src/pages/AnalyzeResume.tsx src/pages/JobMatch.tsx src/pages/ResumeBuilder.tsx src/pages/dashboard/CoverLetterGenerator.tsx`
Expected: exit `0`, zero errors.

- [ ] **Step 5: Commit**

```bash
git add src/components/Navbar.tsx src/components/dashboard/TopNav.tsx src/pages/AnalyzeResume.tsx src/pages/JobMatch.tsx src/pages/ResumeBuilder.tsx src/pages/dashboard/CoverLetterGenerator.tsx
git commit -m "feat(byok): integrate API key modal, unlimited badge, and pre-use checks across tools"
```

---

### Task 7: Final Full-Stack Verification

**Files:** none (verification only)

- [ ] **Step 1: Run backend build and BYOK tests**

Run: `npm --prefix backend run build && npm --prefix backend test -- src/tests/byok.test.ts`
Expected: exit `0`; all BYOK unit/route tests pass.

- [ ] **Step 2: Run frontend typecheck, production build, and ESLint on all touched frontend files**

Run: `npx tsc --noEmit && npm run build && npx eslint src/lib/aiProviders.ts src/lib/api.ts src/context/ByokContext.tsx src/components/ByokModal.tsx src/App.tsx src/components/Navbar.tsx src/components/dashboard/TopNav.tsx src/pages/AnalyzeResume.tsx src/pages/JobMatch.tsx src/pages/ResumeBuilder.tsx src/pages/dashboard/CoverLetterGenerator.tsx`
Expected: exit `0`, zero errors or warnings in touched files.

- [ ] **Step 3: Smoke-test the flow locally (no secrets logged)**

Verify:
- Server mode on `/analyze` shows `Analyses left: X / 10` and `Use your own key`.
- Opening `API Key` modal shows all 10 providers, `localStorage` privacy note, and **Verify & save** runs `POST /api/ai/verify`.
- Invalid key returns HTTP `422` (`INVALID_API_KEY`) and does **not** log out a signed-in user or redirect to `/login`.
- Valid key switches `/analyze` to `Your key · Unlimited` and persists across reload; editing the model invalidates verification and opens the compatibility popup before the next AI action; clearing/pausing restores `Analyses left: X / 10`.
