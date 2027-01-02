/* Cloudflare Worker entry point — a thin adapter around the shared app core.
 *
 * Bindings (wrangler.toml / dashboard):
 *   AI_VAULT          KV namespace (encrypted key vault + pool state + audit)
 *   ADMIN_TOKEN       secret — owner admin token (never committed)
 *   SESSION_ENC_KEY   secret — AES-GCM vault passphrase (never committed)
 *   BARISKA_API_KEY   secret — default/testing provider key (server-side only)
 *   <PROVIDER>_API_KEY optional owner-entered keys (INFERWAY_API_KEY, KITANI_API_KEY, …)
 * Optional vars: ALLOWED_ORIGINS, RATE_CHAT_RPM, RATE_CHAT_DAY, RATE_TTS_RPM,
 *                RATE_TTS_DAY, DEBUG
 */
import { createApp } from '../../src/app.mjs';

export default {
  async fetch(request, env) {
    const app = createApp({ env, kv: env.AI_VAULT });
    try {
      return await app.handle(request);
    } catch (e) {
      return new Response(JSON.stringify({ error: 'proxy_error', message: 'Unexpected proxy error.' }), {
        status: 500,
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
      });
    }
  }
};
