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

export const CATALOGUE_VERSION = '2.0.0';

export const PROVIDERS = [
  {
    id: 'inferway',
    label: 'Inferway',
    baseUrl: 'https://api.inferway.ai/v1',
    auth: 'bearer',
    capabilities: ['chat', 'stream'],
    models: ['deepseek/deepseek-v4.1-flash-1214', 'anthropic/claude-haiku-5.5'],
    maxRpm: 30,
    timeoutMs: 25000,
    priority: 10
  },
  {
    id: 'kitani',
    label: 'Kitani',
    baseUrl: 'https://api.kitani.ai/v1',
    auth: 'bearer',
    capabilities: ['chat', 'stream'],
    models: ['qwen/qwen4-35b-a3b', 'openai/gpt-oss-20b'],
    maxRpm: 20,
    timeoutMs: 25000,
    priority: 20
  },
  {
    id: 'groq',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    auth: 'bearer',
    capabilities: ['chat', 'stream', 'tts'],
    models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'],
    tts: { model: 'playai-tts', voice: 'Fritz-PlayAI', path: '/audio/speech' },
    maxRpm: 30,
    timeoutMs: 20000,
    priority: 30
  },
  {
    id: 'cerebras',
    label: 'Cerebras',
    baseUrl: 'https://api.cerebras.ai/v1',
    auth: 'bearer',
    capabilities: ['chat', 'stream'],
    models: ['gpt-oss-120b', 'llama-3.3-70b'],
    maxRpm: 30,
    timeoutMs: 20000,
    priority: 40
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    auth: 'bearer',
    capabilities: ['chat', 'stream'],
    models: ['openrouter/auto'],
    maxRpm: 20,
    timeoutMs: 25000,
    priority: 50
  },
  {
    id: 'google_gemini',
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    auth: 'bearer',
    capabilities: ['chat', 'stream'],
    models: ['gemini-2.5-flash', 'gemini-2.5-flash-lite'],
    maxRpm: 15,
    timeoutMs: 25000,
    priority: 60
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    auth: 'bearer',
    capabilities: ['chat', 'stream', 'tts'],
    models: ['gpt-4.1-mini', 'gpt-4o-mini'],
    tts: { model: 'tts-1', voice: 'alloy', path: '/audio/speech' },
    maxRpm: 20,
    timeoutMs: 25000,
    priority: 70
  },
  {
    id: 'elevenlabs',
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
  chat: ['inferway', 'kitani', 'groq', 'cerebras', 'openrouter', 'google_gemini', 'openai', 'apillmfree', 'pollinations'],
  fast: ['groq', 'cerebras', 'kitani', 'inferway', 'apillmfree', 'pollinations'],
  tts: ['elevenlabs', 'openai', 'groq'],
  stt: ['groq', 'openai']
};

export const DEFAULT_TIMEOUTS = {
  connectMs: 1500,
  hedgeDelayMs: 600,
  maxParallel: 3,
  firstByteMs: 6000,
  totalMs: 30000,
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
