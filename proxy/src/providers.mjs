/* Smart Dictation Player — curated AI provider catalogue.
 *
 * This replaces the 23-provider `ai-pool.json` that was supplied as untrusted
 * input. Every entry here was checked live on 2027-01-01 (see
 * evidence/research/PROVIDER_RESEARCH.md). Removed on purpose:
 *   - free_elevenlabs_local  (http://127.0.0.1 — SSRF / meaningless in a Worker)
 *   - uncensored_llm_sbs     (no key, no verifiable operator, unsafe for a school)
 *   - aihorde                (volunteer queue, 3–20 s+ latency, unsuitable for a tutor)
 *   - eleven other keyed providers whose free tiers could not be verified today
 *
 * Keys never live in this file. They are added at runtime through the admin
 * API and stored encrypted in the server-side vault (Cloudflare KV).
 */

export const CATALOGUE_VERSION = '3.1.0';

/* Verified live on 2027-01-01 (evidence: evidence2/research/PROVIDER_RESEARCH.md):
 *   WORKS   glm-5.3-flash (fast), gpt-6-luna (fast), deepseek-v4.1-flash (slow, ~30 s)
 *   BROKEN  deepseek-v4.1-flash-1214 (402), gpt-6.1-sol (503), gpt-6.3-astra (404),
 *           nemochonk-nano (404), sensenova-6.9-flash (timeout), subq-savant-1.5 (403 guard)
 *   UNSAFE  auto + model-nakal (abusive guard banner + hidden prompt injection),
 *           deepseek-v4-1-flash-uncensored (injected admin announcement)
 * The unsafe/broken models are deliberately NOT in the catalogue. Bariska replies
 * are sanitised (invisible watermark chars stripped) and guard banners are treated
 * as failures — see src/sanitise.mjs. Bariska is paced (1 concurrent, 5 s spacing,
 * no hedging) because rapid parallel probing trips its per-IP guard.
 *
 * Keyed failover providers re-checked live on 2027-01-02
 * (evidence2/research/keyed-providers-live.json + keyed-proxy-live.json in the
 * evidence bundle):
 *   Kitani   https://api.kitani.ai/v1 — /models 200; qwen/qwen4-35b-a3b (fast, stream,
 *            tool calling, word JSON) and qwen/qwen3.8-27b-uncensored work; paid models
 *            return 402 (would cool the key) and openai/gpt-oss-20b returns 503 → dropped.
 *   Xevo     https://api.xevopay.ru/v1 — /models 200; gpt-6.1-sol / gpt-6.2-sol /
 *            gpt-6.2-astra / gpt-6.3-astra all answer, stream, tool-call and return word
 *            JSON. Rejects {"thinking":...} with 400 → no extraBody; reasoning_effort is
 *            accepted but slow, so the default request body is left untouched.
 *   Inferway https://api.inferway.ai/v1 — /models 200; only qwen/qwen4-35b-a3b-uncensored
 *            is on the free tier (every other model → 402 insufficient_quota, which would
 *            cool the key, so they are NOT tried). It is a reasoning-style model; the
 *            extraBody {"thinking":{"type":"disabled"}} is accepted and cut a word request
 *            from ~8.6 s (375 reasoning tokens) to ~2.9 s (0 reasoning tokens).
 * Ordering (2027-01-02): the fast keyed providers are tried first — Kitani →
 * Xevo → Inferway — and Bariska (live-verified, but the local proxy probe
 * measured 38.9 s for a chat reply and 26.0 s for words, with a separate run
 * failing over to keyless) follows them as a keyed fallback, then Groq /
 * Cerebras / OpenRouter / Gemini / OpenAI and the keyless providers. Every
 * keyed provider is hedge:false: the pool calls ONE provider at a time in
 * priority order and only moves on when it fails or times out.
 * The three fast providers have a 15 s cap: 15 s × 3 fits the 45 s request
 * deadline; observed latencies are 0.8–6 s (Inferway words up to ~13 s).
 *
 * The three keyed failover providers are hedge:false with a 15 s cap: the pool
 * calls ONE provider at a time in priority order (Kitani → Xevo → Inferway) and
 * only moves on when it fails or times out, so the taskModels choice is honoured
 * and a single request never spends tokens on three keys at once. 15 s × 3 fits
 * the 45 s request deadline; observed latencies are 0.9–5.9 s.
 * No key value is stored in this file. */

export const PROVIDERS = [
  {
    id: 'bariska',
    label: 'Bariska (keyed fallback)',
    baseUrl: 'https://api.bariska.cloud/v1',
    auth: 'bearer',
    capabilities: ['chat'],
    models: ['glm-5.3-flash', 'gpt-6-luna', 'deepseek-v4.1-flash'],
    taskModels: { chat: 'glm-5.3-flash', words: 'glm-5.3-flash', practice: 'glm-5.3-flash', troubleshoot: 'gpt-6-luna', reasoning: 'deepseek-v4.1-flash' },
    envKey: 'BARISKA_API_KEY',
    sanitise: true,
    bufferStream: true,
    maxRpm: 8,
    minIntervalMs: 5000,
    maxConcurrent: 1,
    hedge: false,
    timeoutMs: 45000,
    priority: 40
  },
  {
    id: 'inferway',
    envKey: 'INFERWAY_API_KEY',
    label: 'Inferway',
    baseUrl: 'https://api.inferway.ai/v1',
    auth: 'bearer',
    capabilities: ['chat', 'stream'],
    /* Only the free-tier model is listed: every other Inferway model returned 402
     * insufficient_quota, and a 402 puts the key on a 1 h cooldown. */
    models: ['qwen/qwen4-35b-a3b-uncensored'],
    taskModels: { chat: 'qwen/qwen4-35b-a3b-uncensored', words: 'qwen/qwen4-35b-a3b-uncensored', practice: 'qwen/qwen4-35b-a3b-uncensored', troubleshoot: 'qwen/qwen4-35b-a3b-uncensored', reasoning: 'qwen/qwen4-35b-a3b-uncensored' },
    extraBody: { thinking: { type: 'disabled' } },
    maxRpm: 30,
    hedge: false,
    timeoutMs: 15000,
    priority: 30
  },
  {
    id: 'kitani',
    envKey: 'KITANI_API_KEY',
    label: 'Kitani',
    baseUrl: 'https://api.kitani.ai/v1',
    auth: 'bearer',
    capabilities: ['chat', 'stream'],
    models: ['qwen/qwen4-35b-a3b', 'qwen/qwen3.8-27b-uncensored'],
    taskModels: { chat: 'qwen/qwen4-35b-a3b', words: 'qwen/qwen4-35b-a3b', practice: 'qwen/qwen4-35b-a3b', troubleshoot: 'qwen/qwen3.8-27b-uncensored', reasoning: 'qwen/qwen3.8-27b-uncensored' },
    maxRpm: 20,
    hedge: false,
    timeoutMs: 15000,
    priority: 10
  },
  {
    id: 'xevo',
    envKey: 'XEVO_API_KEY',
    label: 'Xevo',
    baseUrl: 'https://api.xevopay.ru/v1',
    auth: 'bearer',
    capabilities: ['chat', 'stream'],
    models: ['gpt-6.1-sol', 'gpt-6.2-sol', 'gpt-6.2-astra', 'gpt-6.3-astra'],
    taskModels: { chat: 'gpt-6.1-sol', words: 'gpt-6.2-sol', practice: 'gpt-6.1-sol', troubleshoot: 'gpt-6.2-astra', reasoning: 'gpt-6.3-astra' },
    maxRpm: 30,
    hedge: false,
    timeoutMs: 15000,
    priority: 20
  },
  {
    id: 'groq',
    envKey: 'GROQ_API_KEY',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    auth: 'bearer',
    capabilities: ['chat', 'stream', 'tts'],
    models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'],
    tts: { model: 'playai-tts', voice: 'Fritz-PlayAI', path: '/audio/speech' },
    maxRpm: 30,
    timeoutMs: 20000,
    priority: 50
  },
  {
    id: 'cerebras',
    envKey: 'CEREBRAS_API_KEY',
    label: 'Cerebras',
    baseUrl: 'https://api.cerebras.ai/v1',
    auth: 'bearer',
    capabilities: ['chat', 'stream'],
    models: ['gpt-oss-120b', 'llama-3.3-70b'],
    maxRpm: 30,
    timeoutMs: 20000,
    priority: 60
  },
  {
    id: 'openrouter',
    envKey: 'OPENROUTER_API_KEY',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    auth: 'bearer',
    capabilities: ['chat', 'stream'],
    models: ['openrouter/auto'],
    maxRpm: 20,
    timeoutMs: 25000,
    priority: 70
  },
  {
    id: 'google_gemini',
    envKey: 'GEMINI_API_KEY',
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    auth: 'bearer',
    capabilities: ['chat', 'stream'],
    models: ['gemini-2.5-flash', 'gemini-2.5-flash-lite'],
    maxRpm: 15,
    timeoutMs: 25000,
    priority: 80
  },
  {
    id: 'openai',
    envKey: 'OPENAI_API_KEY',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    auth: 'bearer',
    capabilities: ['chat', 'stream', 'tts'],
    models: ['gpt-4.1-mini', 'gpt-4o-mini'],
    tts: { model: 'tts-1', voice: 'alloy', path: '/audio/speech' },
    maxRpm: 20,
    timeoutMs: 25000,
    priority: 90
  },
  {
    id: 'elevenlabs',
    envKey: 'ELEVENLABS_API_KEY',
    label: 'ElevenLabs',
    baseUrl: 'https://api.elevenlabs.io/v1',
    auth: 'xi-api-key',
    capabilities: ['tts'],
    models: ['eleven_flash_v2_5', 'eleven_multilingual_v2'],
    tts: {
      model: 'eleven_flash_v2_5',
      voice: 'Xb7hH8MSUJpSbSDYk0k2',
      path: '/text-to-speech/{voice}',
      query: '?output_format=mp3_44100_128'
    },
    maxRpm: 10,
    timeoutMs: 45000,
    priority: 5
  },
  {
    id: 'apillmfree',
    label: 'API LLM Free (keyless)',
    baseUrl: 'https://api.apillmfree.com/v1',
    auth: 'none',
    capabilities: ['chat', 'stream'],
    models: ['free-ai'],
    maxRpm: 60,
    minIntervalMs: 1000,
    timeoutMs: 25000,
    priority: 900
  },
  {
    id: 'pollinations',
    label: 'Pollinations (keyless)',
    baseUrl: 'https://text.pollinations.ai',
    auth: 'none',
    capabilities: ['chat'],
    models: ['openai-fast'],
    maxRpm: 20,
    timeoutMs: 25000,
    priority: 910,
    chatPath: '/openai',
    streaming: false
  }
];

export const ROUTES = {
  /* Order = live latency (2027-01-02): fast keyed providers first, then the
   * slower verified Bariska fallback, then the rest of the verified pool. */
  chat: ['kitani', 'xevo', 'inferway', 'bariska', 'groq', 'cerebras', 'openrouter', 'google_gemini', 'openai', 'apillmfree', 'pollinations'],
  fast: ['kitani', 'xevo', 'inferway', 'bariska', 'groq', 'cerebras', 'apillmfree', 'pollinations'],
  tts: ['elevenlabs', 'openai', 'groq'],
  stt: ['groq', 'openai']
};

export const DEFAULT_TIMEOUTS = {
  connectMs: 1500,
  hedgeDelayMs: 600,
  maxParallel: 3,
  firstByteMs: 8000,
  totalMs: 45000,
  ttsTotalMs: 60000
};

export const DEFAULT_BREAKER = {
  failureThreshold: 2,
  openMs: 15000,
  maxOpenMs: 300000,
  backoffFactor: 2,
  cooldownOn400Ms: 0,
  cooldownOn401Ms: 900000,
  cooldownOn402Ms: 3600000,
  cooldownOn403Ms: 900000,
  cooldownOn404Ms: 600000,
  cooldownOn429Ms: 45000
};

export function providerById(id) {
  for (const p of PROVIDERS) if (p.id === id) return p;
  return null;
}

/* Environment-secret keys (BARISKA_API_KEY, ELEVENLABS_API_KEY, …) are read only
 * from the Worker secret store / local .dev.vars. They are never sent to a client. */
export function envKeys(providers, env) {
  const out = {};
  for (const p of providers) {
    if (!p.envKey) continue;
    const v = env && env[p.envKey];
    if (typeof v === 'string' && v.trim().length >= 8) out[p.id] = [v.trim()];
  }
  return out;
}

export const TASKS = ['chat', 'words', 'practice', 'troubleshoot', 'reasoning'];
