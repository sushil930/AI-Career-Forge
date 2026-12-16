# Multi-Provider Bring Your Own API Key (BYOK) Design

**Date:** 2026-12-16  
**Status:** Ready for user approval (builder check complete)  
**Scope:** Project (backend + frontend + tests)

---

## 1. Intent & Why

Users should be able to supply their own AI API key across all four AI-powered features in AI Career Forge — **Resume analysis**, **Job match**, **Resume builder**, and **Cover letter generation** — without relying on the app's server-side `GEMINI_API_KEY` or hitting the app's 10-analyses-per-15-minutes rate limit.

Key goals established by the user:
- Store the user's API key **only** in their browser's `localStorage` (never stored in Firestore, server memory beyond the single request, or logs).
- Once a user supplies their own key, **remove the resume-analysis rate limit** (`10` per 15 min) and reflect BYOK/unlimited mode in the UI.
- Support popular AI providers: **Google Gemini**, **Anthropic Claude**, **OpenAI**, **OpenRouter**, and other **OpenAI-compatible** providers (Groq, DeepSeek, Mistral, Together, xAI, plus a custom HTTPS base URL).
- Before using a key, show a **popup compatibility check** that verifies whether the key and selected model can actually support resume analysis (auth, reachability/quota, and structured JSON output).
- Architecture chosen by the user: **Unified Backend Adapter with built-in `fetch`** (Option 1 from brainstorming).

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- Single backend LLM abstraction supporting Google Gemini (`@google/genai`), Anthropic Messages API (`/v1/messages`), and OpenAI-compatible Chat Completions API (`/chat/completions`).
- Zero new runtime npm dependencies in `backend/package.json` or root `package.json` (use Node 24's built-in `fetch`).
- Strict local-only key storage (`localStorage`), transmitted per request via custom headers over HTTPS.
- Pre-use compatibility verification popup powered by `POST /api/ai/verify` that checks authentication, model availability/quota, and structured JSON output.
- Immediate bypass of `resumeAnalyzeLimiter` when a user supplies their own non-empty API key header, plus UI display showing BYOK / unlimited status on `/analyze`.
- Clear, actionable user-facing errors when a user-supplied key fails (422 invalid key, 402/billing quota exhausted, 404/400 model not found, 429 rate limited, 422 incompatible JSON response, timeout).
- Support both standard chat models and **reasoning/thinking models** (e.g., OpenAI `o*`/`gpt-5*`, DeepSeek Reasoner, thinking Gemini) via parameter negotiation and generous token/timeout budgets.
- Keep the user's saved key in `localStorage` across Firebase logout (single-user and guest-friendly), with explicit **Pause** and **Clear key** actions in `ByokModal`.
- Consistent BYOK management accessible from both public pages (`Navbar`) and dashboard pages (`TopNav`), plus directly from the quota indicator on `/analyze`.

### Non-Goals
- Storing user API keys in Firestore or encrypting/syncing them across devices.
- Supporting local-only servers (e.g., `http://localhost:11434` Ollama, LM Studio) because the deployed Vercel backend cannot reach a user's local machine.
- Adding streaming responses, tool calling, or multi-step agents.
- Migrating to Vercel AI SDK (`ai`).
- Allowing users to supply multiple fallback keys or run provider-to-provider automatic failover.

### Anti-Goals (Failure Modes to Prevent)
- **Silent server-key fallback:** A request carrying a user key header must **never** silently fall back to `process.env.GEMINI_API_KEY` if the user's key is invalid, empty after trimming, or fails. Otherwise an invalid/fake key could bypass rate limits and drain the server's quota.
- **Secret leakage:** API keys must never be logged (`console.log`/`console.error`), written to Firestore, included in error stack traces/JSON responses, or persisted outside browser `localStorage`.
- **SSRF via custom base URL:** A custom OpenAI-compatible `baseUrl` must never allow requests to `http://`, loopback, private RFC 1918 networks, link-local metadata endpoints (`169.254.169.254`), credentials in URL, or redirects.

---

## 3. Constraints

- **Runtime:** Production backend runs on **Vercel Services** (`backend` Express 5 service on **Node.js 24.x**). Node 24 provides native `fetch`, `AbortController`, and `node:dns/promises`.
- **Serverless timeout & payload:** Verification probe times out at `30s`; generation calls time out at `90s` (accommodating reasoning/thinking models; Vercel Fluid Compute allows longer function durations — verify project `functionDefaultTimeout` if needed).
- **HTTP `401` reserved for Firebase session auth:** [src/lib/api.ts](file:///home/suseal/Projects/AI-Career-Forge/src/lib/api.ts#L44-L65) clears `firebaseIdToken` and redirects logged-in users to `/login` on any HTTP `401`. *(Builder/engineer call: upstream provider key rejections return HTTP **`422`** with `code: 'INVALID_API_KEY'`, keeping `401` strictly for Firebase session expiration.)*
- **CORS:** [backend/src/server.ts](file:///home/suseal/Projects/AI-Career-Forge/backend/src/server.ts) already configures `cors` with `credentials: true` and `exposedHeaders`. Standard `cors` echoes requested headers for preflight, and we will also list the BYOK headers explicitly if `allowedHeaders` is configured.
- **Design system:** All modals, buttons, inputs, status indicators, and badges must follow the established `unslop` design tokens (`paper.*`, `graphite.*`, `cobalt.*`, `Instrument Sans`, `IBM Plex Mono`, 44px controls where appropriate, no hue gradients, no pulsing dots, no emoji labels).
- **Backward compatibility:** Users with **no** BYOK key configured keep the exact current behavior (server `GEMINI_API_KEY`, `DEFAULT_GEMINI_MODEL`, `10` analyses / 15 min quota, countdown timer).
- **Open design detail left clean for existing `server.ts` tests:** Note that `backend/src/tests/*.test.ts` currently fail due to missing `apps: []` in their `firebase-admin` Jest mocks; any new backend tests added for BYOK must mock cleanly and pass independently (builder decides whether to touch pre-existing test mocks or scope fixes strictly to new tests + any edited route test).

---

## 4. Approaches Considered

1. **Unified Backend Adapter with built-in `fetch` (Selected)**
   - Keep `@google/genai` for Gemini; add `backend/src/services/llm.service.ts` using native `fetch` for Anthropic and OpenAI-compatible Chat Completions.
   - *Trade-offs:* Keys transit through the Vercel backend in memory for the duration of a single HTTPS request, and local-only endpoints (`localhost`) are unreachable from Vercel. In return: zero CORS errors across providers, zero new npm dependencies, lean serverless bundle, centralized prompts/JSON validation, and strict SSRF controls.
2. **Direct Browser-to-Provider Calls (Rejected)**
   - Call providers directly from the browser for BYOK requests.
   - *Trade-offs:* Keeps keys entirely off the server, but hits CORS blocks on providers like Anthropic and custom hosts, duplicates prompt engineering/JSON validation/Firestore persistence across frontend and backend, and complicates file-text extraction flows.
3. **Vercel AI SDK (`ai` + provider packages) (Rejected)**
   - Replace `gemini.service.ts` with `ai`, `@ai-sdk/google`, `@ai-sdk/anthropic`, `@ai-sdk/openai`, and an OpenRouter adapter.
   - *Trade-offs:* Strong foundation if streaming/agents are planned later, but pulls in 5+ new dependencies and larger serverless bundles for four one-shot generation calls.

---

## 5. Architecture & Behavior

### 5.1 Supported Provider Registry (Shared Contract)

Canonical provider IDs:
- `gemini` — Google Gemini (`@google/genai`, native API; does **not** set `vertexai: true` for user keys even if server `GEMINI_VERTEX_AI === 'true'`).
- `anthropic` — Anthropic Claude (`POST https://api.anthropic.com/v1/messages`, `anthropic-version: 2023-06-01`, `x-api-key` header).
- `openai` — OpenAI (`POST https://api.openai.com/v1/chat/completions`, `Bearer` token).
- `openrouter` — OpenRouter (`POST https://openrouter.ai/api/v1/chat/completions`, `Bearer` token, optional `HTTP-Referer` and `X-Title: AI Career Forge` headers).
- `groq` — Groq (`POST https://api.groq.com/openai/v1/chat/completions`, `Bearer` token).
- `deepseek` — DeepSeek (`POST https://api.deepseek.com/chat/completions`, `Bearer` token).
- `mistral` — Mistral (`POST https://api.mistral.ai/v1/chat/completions`, `Bearer` token).
- `together` — Together AI (`POST https://api.together.xyz/v1/chat/completions`, `Bearer` token).
- `xai` — xAI (`POST https://api.x.ai/v1/chat/completions`, `Bearer` token).
- `custom` — Custom OpenAI-compatible endpoint (user enters HTTPS base URL; server appends `/chat/completions` cleanly, trimming trailing slashes and avoiding double `/chat/completions`).

Each preset defines:
- Display label & short key-page hint (e.g., `aistudio.google.com`, `console.anthropic.com`, `platform.openai.com`, `openrouter.ai`).
- Default recommended model ID + editable model text input (plus a short dropdown/datalist of popular models — **builder's call** on exact starter model IDs, ensuring current valid IDs and allowing arbitrary custom model strings for providers like OpenRouter).
- For `custom`, both `baseUrl` and `model` are required fields.

*(Note: For any built-in preset where `provider !== 'custom'`, the backend always uses its hardcoded endpoint URL and ignores any `x-ai-base-url` header.)*

### 5.2 Request Transport & Header Contract

Frontend Axios request interceptor in [src/lib/api.ts](file:///home/suseal/Projects/AI-Career-Forge/src/lib/api.ts) reads the active BYOK config from `localStorage` (key: `aiCareerForge.byok.v1`) and attaches headers **only** when `enabled === true` and `apiKey` is non-empty:
- `x-ai-provider`: provider ID (e.g., `gemini`, `openai`, `anthropic`, `openrouter`, `custom`)
- `x-ai-api-key`: raw trimmed API key
- `x-ai-model`: trimmed model ID
- `x-ai-base-url`: trimmed HTTPS base URL (sent only when `provider === 'custom'`)

If a user saved a key with `enabled === false` (paused / toggled off to use the server key), no BYOK headers are attached.

### 5.3 Backend LLM Adapter & Security

1. **Config extractor (`extractByokConfig(req)`):**
   - Reads the four `x-ai-*` headers case-insensitively.
   - Returns `null` when **none** of `x-ai-api-key` or `x-ai-provider` are present (meaning: use server `GEMINI_API_KEY` as today).
   - If `x-ai-provider` is present or `x-ai-api-key` is present (even if malformed/short/whitespace), throws a typed `LlmRequestError` (`status: 400`, code `INVALID_BYOK_CONFIG`) — **never** returns `null` to fall back to the server key.
   - Validates:
     - `provider` is in the allowed registry.
     - `apiKey` trimmed length is at least `8` characters and contains no control characters/newlines.
     - `model` is non-empty (or defaults to the preset's default model ID; required for `custom`).
     - If `provider === 'custom'`, `baseUrl` passes SSRF validation.
2. **SSRF validation for `custom` `baseUrl`:**
   - Parse with `new URL(raw)`.
   - Require `protocol === 'https:'` and empty `username` / `password`.
   - Resolve hostname via `dns.lookup(hostname, { all: true })` (or check literal IP via `net.isIP`).
   - Reject IPv4 loopback (`127.0.0.0/8`), private (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), link-local (`169.254.0.0/16`), CGNAT (`100.64.0.0/10`), `0.0.0.0/8`, and IPv6 loopback (`::1`), unique-local (`fc00::/7`), link-local (`fe80::/10`), unspecified (`::`), or IPv4-mapped forms (`::ffff:*` wrapping any blocked IPv4).
   - Call `fetch` with `redirect: 'error'` and `AbortController` timeout (`30s` verify / `90s` generate).
3. **Provider adapters in `backend/src/services/llm.service.ts`:**
   - `generateText(prompt, options, byokConfig?)`:
     - When `byokConfig === null`: delegates to existing `generateGeminiText(...)` using server `GEMINI_API_KEY` and `DEFAULT_GEMINI_MODEL`.
     - When `byokConfig.provider === 'gemini'`: creates a per-request `new GoogleGenAI({ apiKey: byokConfig.apiKey })` (no cross-request caching of user keys, never sets `vertexai: true`) and passes `model`, `contents`, `safetySettings`, and `config` (`temperature`, `topP`, `topK`, `maxOutputTokens`, `responseMimeType`).
     - When `byokConfig.provider === 'anthropic'`: sends `POST https://api.anthropic.com/v1/messages` with `anthropic-version: 2023-06-01`, `x-api-key`, `max_tokens` (defaults to `4096` for JSON analysis or `options.maxOutputTokens ?? 3072`), `temperature`, `top_p` (builder's call: omit `top_p` when Anthropic rejects both `temperature` and `top_p` together on newer Claude models — safest is passing `temperature` only when both are provided), and a `system` instruction enforcing strict raw JSON when `responseMimeType === 'application/json'`. Extracts concatenated `content[].text`.
     - When `byokConfig.provider` is OpenAI-compatible (`openai`, `openrouter`, `groq`, `deepseek`, `mistral`, `together`, `xai`, `custom`): sends `POST <endpoint>/chat/completions` with `Authorization: Bearer <apiKey>`, `model`, `messages`, `temperature`, `max_tokens` (if supported/specified), and `response_format: { type: 'json_object' }` when `responseMimeType === 'application/json'`.
       - **JSON-mode & reasoning-model parameter fallback:**
         - If a provider responds with HTTP `400` mentioning `response_format` or `json_object`, retry once without `response_format`, adding a strict system instruction to return only valid JSON.
         - If a provider responds with HTTP `400` mentioning `max_tokens` (e.g., OpenAI reasoning models requiring `max_completion_tokens`), swap `max_tokens` → `max_completion_tokens` and retry.
         - If a provider responds with HTTP `400` rejecting `temperature` (e.g., reasoning models that only accept default temperature), omit `temperature` and retry.
         - Bound retries strictly (at most 1 retry per rejected parameter category, combined with the JSON fallback so total attempts stay small and deterministic) and report `jsonMode` accurately.
       - Extract text from `choices[0].message.content` (handling string or text-part array forms).
   - **Shared `parseAiJson<T>(rawText, failureMessage)`**: reuses existing `parseGeminiJson` logic (strips markdown fences or extracts the outermost `{ ... }` object and `JSON.parse`s it).
   - **Error normalization (`LlmRequestError`):**
     Maps upstream HTTP / SDK errors cleanly without exposing the key string:
     - `401` / `403` / invalid key → **`422`**, code `INVALID_API_KEY` ("Your API key was rejected by <Provider>.") — *keeps HTTP `401` strictly reserved for Firebase auth expiration in [src/lib/api.ts](file:///home/suseal/Projects/AI-Career-Forge/src/lib/api.ts).*
     - `402` / insufficient quota / credit balance → `402`, code `INSUFFICIENT_QUOTA` ("Your <Provider> account has no remaining credits or quota.")
     - `404` / model not found → `400`, code `MODEL_NOT_FOUND` ("Model `<model>` was not found on <Provider>.")
     - `429` / rate limit → `429`, code `PROVIDER_RATE_LIMIT` ("<Provider> rate-limited this request. Wait a moment and try again.")
     - Timeout / abort → `504`, code `PROVIDER_TIMEOUT` ("<Provider> took too long to respond.")
     - Invalid JSON output from model → `422`, code `JSON_UNSUPPORTED` (in verify) or `502`, code `INVALID_JSON_OUTPUT` (in analysis/match).
     - Any error message is scrubbed to replace occurrences of `byokConfig.apiKey` with `[REDACTED]` before logging or returning.
4. **Update all four AI controllers:**
   - [resume.controller.ts](file:///home/suseal/Projects/AI-Career-Forge/backend/src/controllers/resume.controller.ts) (`analyzeResume`, `getAnalyzeLimitStatus`)
   - [match.controller.ts](file:///home/suseal/Projects/AI-Career-Forge/backend/src/controllers/match.controller.ts)
   - [builder.controller.ts](file:///home/suseal/Projects/AI-Career-Forge/backend/src/controllers/builder.controller.ts)
   - [coverLetter.controller.ts](file:///home/suseal/Projects/AI-Career-Forge/backend/src/controllers/coverLetter.controller.ts)
   - Each extracts `byokConfig = extractByokConfig(req)`, calls `generateText(prompt, options, byokConfig)`, and maps `LlmRequestError` directly to its HTTP status + JSON `{ message, code, provider? }`.
   - When `byokConfig` is used in `analyzeResume`, return `rateLimit: { bypassed: true, limit: null, remaining: null, resetSeconds: null, resetAt: null }` (or `mode: 'byok'` — see Section 5.5).

### 5.4 Verification Endpoint (`POST /api/ai/verify`)

New route file `backend/src/routes/ai.routes.ts` mounted at `/api/ai` in [backend/src/server.ts](file:///home/suseal/Projects/AI-Career-Forge/backend/src/server.ts).
- Rate-limited by `aiVerifyLimiter` (`30` requests / 15 min per IP) to prevent abuse as an outbound probe.
- Accepts BYOK config via request body `{ provider, apiKey, model, baseUrl? }` (so the popup can test unsaved edits without touching active `localStorage` state) — falls back to reading `x-ai-*` headers if body fields are omitted.
- **Does not require Firebase login** (guests on `/analyze` must be able to verify their key).
- Performs a **single** lightweight live JSON probe (`responseMimeType: 'application/json'`, `maxOutputTokens: 1024` so reasoning/thinking models do not exhaust the budget before emitting JSON, prompt asking strictly for `{"ok":true,"supported":true}`). Omits `temperature: 0` automatically on retry (or passes `temperature: 0` with fallback per Section 5.3) when a reasoning model rejects it.
  - Runs the JSON-mode and reasoning-model parameter fallback retries when the provider rejects `response_format`, `max_tokens`, or `temperature` with a `400`.
  - Parses result with `parseAiJson` and checks `parsed?.ok === true`.
- Response (`200 OK` when auth & model work; structured `checks` even on partial/JSON failure):
  ```json
  {
    "ok": true,
    "provider": "openrouter",
    "model": "openai/gpt-4o-mini",
    "jsonMode": "native",
    "latencyMs": 842,
    "checks": {
      "auth": { "passed": true, "message": "API key authenticated." },
      "modelAndQuota": { "passed": true, "message": "Model responded within quota." },
      "jsonAnalysis": { "passed": true, "message": "Structured JSON output verified." }
    },
    "message": "Ready for resume analysis and all AI tools."
  }
  ```
  - `jsonMode` is `"native"` (provider accepted `responseMimeType` / `response_format`), `"prompt-guided"` (fallback succeeded and parsed valid JSON), or `"failed"`.
  - When auth, quota, model, or timeout fails, returns HTTP `400`/`402`/`422`/`429`/`504` (`422` for `INVALID_API_KEY`, never `401`) with the same `checks` shape marking which step failed and a clear message (never echoing the API key).
  - When auth & model succeeded **but** the response could not be parsed as valid JSON, returns HTTP `200` with `ok: false`, `jsonMode: "failed"`, `checks.auth.passed: true`, `checks.modelAndQuota.passed: true`, `checks.jsonAnalysis.passed: false`, and an explanation that this model may not reliably support structured resume analysis/matching.

### 5.5 Rate Limit Bypass Rules

In [backend/src/middleware/rateLimit.middleware.ts](file:///home/suseal/Projects/AI-Career-Forge/backend/src/middleware/rateLimit.middleware.ts):
- Helper `hasUserApiKeyHeader(req)`: returns `true` when `req.header('x-ai-api-key')?.trim()` is present and non-empty (note: actual validity is enforced inside `extractByokConfig` + the provider call, with zero fallback to the server key!).
- **`resumeAnalyzeLimiter`**: add `skip: hasUserApiKeyHeader`. Requests carrying a user key do **not** check or increment the 10-per-15-min server-key counter.
- **`resumeUploadLimiter`**: also add `skip: hasUserApiKeyHeader` so BYOK users analyzing more than 15 resumes in 15 minutes are not blocked on upload either (**builder's call**: keep a very high safety ceiling or just skip when valid key format `>= 8` chars is present; since upload writes to Firestore, a safety cap like `120 / 15 min` for BYOK uploads prevents runaway DB spam while feeling unlimited — **my call:** `skip` the 15-upload limiter and guard BYOK uploads with a `120 / 15 min` safety limiter, while keeping `resumeAnalyzeLimiter` fully skipped).
- **`GET /api/resumes/analyze-limit`**: when `hasUserApiKeyHeader(req)` is `true`, return:
  ```json
  {
    "mode": "byok",
    "bypassed": true,
    "limit": null,
    "remaining": null,
    "used": 0,
    "resetSeconds": null,
    "resetAt": null
  }
  ```
  *(When no BYOK header is sent, return the exact existing fields plus `mode: "server"`, `bypassed: false`.)*

### 5.6 Frontend State, Storage & Pre-Use Verification Popup

1. **`src/lib/aiProviders.ts`** — Shared provider metadata (IDs, labels, docs URLs, default model, starter model suggestions, `requiresBaseUrl` flag for `custom`, `keyPlaceholder`).
2. **`src/context/ByokContext.tsx`** (wrapped in `src/App.tsx`):
   - Persists one object in `localStorage` under `aiCareerForge.byok.v1`:
     ```ts
     interface StoredByokConfig {
       enabled: boolean;
       provider: AiProviderId;
       apiKey: string;
       model: string;
       baseUrl?: string;
       verified?: {
         signature: string; // non-secret SHA-256 or simple hash of provider|model|baseUrl|apiKey
         checkedAt: string; // ISO string
         ok: boolean;
         jsonMode: "native" | "prompt-guided" | "failed";
       };
     }
     ```
     *Note:* Store a digest (`signature`) computed via Web Crypto `crypto.subtle.digest('SHA-256', ...)` (or deterministic fallback) so editing the key, model, provider, or base URL automatically invalidates `isVerified`. `AuthContext.logout()` leaves `aiCareerForge.byok.v1` intact so single-user devices and guests do not have to re-enter and re-verify their key after signing out.
   - Exposes `config`, `isUsingByok` (`enabled && apiKey.trim().length > 0`), `isVerified`, `openKeyModal(options?)`, `saveConfig`, `toggleEnabled`, `clearConfig`, `verifyConfig(candidate)`, and `ensureKeyReadyForUse(): Promise<boolean>`.
   - `ensureKeyReadyForUse()` is called right before triggering AI operations on:
     - `AnalyzeResume.tsx` (`handleAnalysisTrigger`)
     - `JobMatch.tsx`
     - `ResumeBuilder.tsx`
     - `CoverLetterGenerator.tsx`
     - If `!isUsingByok`, resolves `true` immediately (uses server key).
     - If `isUsingByok && isVerified && verified.ok`, resolves `true` immediately (no repeat popup on every click).
     - If `isUsingByok` and either unverified (signature mismatch) or previously failed, opens the **Compatibility Check Popup** automatically, runs `POST /api/ai/verify`, and waits for the user's choice / result!
3. **`src/components/ByokModal.tsx`** — Clean modal built with existing Radix `Dialog` (`src/components/ui/dialog.tsx`) matching `paper.*` / `graphite.*` / `cobalt.*` styling:
   - Two tabs or progressive flow inside one focused modal:
     - **Setup view**: Provider selector (`Gemini`, `Anthropic`, `OpenAI`, `OpenRouter`, `Groq`, `DeepSeek`, `Mistral`, `Together`, `xAI`, `Custom (OpenAI-compatible)`), password-masked API key input with show/hide toggle, Model input (with starter preset chips/suggestions), Base URL input (shown only for `custom` with HTTPS note), local-storage privacy note (*"Stored only in this browser's localStorage. Never saved to our database."*), Enable/Pause toggle, **Clear key** button, and primary **Verify & save** button.
     - **Compatibility check view (the popup check)**: Shows live progress / pass-warn-fail rows for:
       1. Authentication (`API key`)
       2. Model & quota (`Model access & credits`)
       3. Analysis compatibility (`Structured JSON output`)
       Plus latency (`ms`) and `native` vs `prompt-guided` JSON mode badge when verified.
       - If **all 3 pass**: enables **Use this key** (already saves as verified and closes / resumes the pending AI action if triggered by `ensureKeyReadyForUse`).
       - If **auth/quota/model fails**: keeps error visible with **Edit settings**, **Retry**, or **Use app default key (10/15m limit)**.
       - If **auth & model pass but JSON analysis fails**: shows warning clearly with **Pick another model**, **Retry**, **Remove key**, or **Use app default key** (does not pretend it supports resume analysis!).
4. **Entry points & UI indicators:**
   - **Quota badge on [AnalyzeResume.tsx](file:///home/suseal/Projects/AI-Career-Forge/src/pages/AnalyzeResume.tsx#L299-L320):**
     - Server mode (no key): shows `Analyses left: X / 10` (with countdown) plus a subtle clickable `Use your own key` link/button next to it.
     - BYOK mode (key active): replaces the counter with `Your key · Unlimited` showing `<Provider> · <model>` (with a subtle amber `Verify` indicator if unverified) — clicking opens `ByokModal`.
   - **`Navbar.tsx`** (public pages) and **`TopNav.tsx`** (dashboard pages): compact `API Key` button (with subtle cobalt dot when BYOK is active & verified, amber dot if unverified) opening `ByokModal`. On mobile, include it in the mobile menu drawer.
   - **Error handling across the 4 tools:** If an AI request fails with `INVALID_API_KEY`, `INSUFFICIENT_QUOTA`, `MODEL_NOT_FOUND`, or `INVALID_JSON_OUTPUT` while using BYOK, show a toast/action with a quick button to open `ByokModal`.

---

## 6. Testing & Verification Plan

### Backend Tests
- Unit tests for `extractByokConfig` (absent headers → `null`, malformed/short key → throws `400`, non-custom ignores `x-ai-base-url`, valid custom passes).
- Unit tests for SSRF URL validator (blocks `http://`, `localhost`, `127.0.0.1`, `10.x`, `169.254.169.254`, `::1`, `::ffff:127.0.0.1`, credentials in URL; allows valid HTTPS host).
- Unit tests for `llm.service.ts` with mocked `fetch` and mocked `@google/genai`:
  - Gemini BYOK creates per-request client with `vertexai` omitted.
  - Anthropic sends `x-api-key` + `anthropic-version`, extracts `content[0].text`.
  - OpenAI-compatible sends `Bearer` + `response_format: { type: 'json_object' }`, retries once without `response_format` when upstream returns `400` mentioning `response_format`, swaps `max_tokens` → `max_completion_tokens` on reasoning-model `400`, and omits `temperature` when rejected.
  - Error normalization maps upstream `401`/`403` to HTTP `422` (`INVALID_API_KEY`) and scrubs the key from messages.
- Route/controller tests for `POST /api/ai/verify` (`200 ok: true`, `200 ok: false` when JSON parse fails, `422` invalid key — never `401`) and `resumeAnalyzeLimiter` `skip` behavior when `x-ai-api-key` header is present.

### Frontend Checks
- `npx tsc --noEmit`
- `npm run build`
- `npx eslint` on all created/modified files.
- Manual end-to-end verification on local dev server (`npm run dev` + backend) or Vercel preview:
  - Server mode still shows `10 / 10` limit and decrements normally.
  - Entering a key opens the compatibility check popup and hits `POST /api/ai/verify`.
  - Verified key persists in `localStorage` across reload and switches `/analyze` to `Your key · Unlimited`.
  - Editing the key or model invalidates verification and triggers the compatibility popup before the next AI call.
  - Disabling/clearing the key restores `X / 10` limit display immediately.

---

## 7. Decisions Left to the Builder

- Exact starter model ID suggestions shown in the dropdown/chips for each preset provider (must be valid current model strings; field stays free-text editable).
- Exact `localStorage` key digest fallback if `window.crypto.subtle` is unavailable (non-HTTPS local contexts — though note `localhost` is a secure context in modern browsers).
- Exact placement/wording of the compact `API Key` button in `TopNav.tsx` and mobile drawer in `Navbar.tsx` to preserve spacing without crowding.
- Whether to fix the pre-existing `firebase-admin` Jest mock (`apps: []`) in `backend/src/tests/*.test.ts` or leave them untouched and verify new tests separately.
