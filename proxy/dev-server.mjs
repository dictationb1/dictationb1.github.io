#!/usr/bin/env node
/* Local Node adapter for the same proxy app used by the Cloudflare Worker.
 * Used for development and for the executed evidence tests.
 *
 *   ADMIN_TOKEN=dev-admin SESSION_ENC_KEY=dev-secret node proxy/dev-server.mjs
 *
 * A file-backed KV (proxy/.data/kv.json, git-ignored) stands in for Workers KV.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './src/app.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/* Load local dev secrets from proxy/.dev.vars (git-ignored, KEY=VALUE lines).
 * Never commit that file; real deployments use `wrangler secret put`. */
export function loadDevVars(file) {
  const out = {};
  try {
    if (!fs.existsSync(file)) return out;
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const t = line.trim();
      if (!t || t.charAt(0) === '#') continue;
      const i = t.indexOf('=');
      if (i < 1) continue;
      const k = t.slice(0, i).trim();
      let v = t.slice(i + 1).trim();
      if ((v.charAt(0) === '"' && v.charAt(v.length - 1) === '"') || (v.charAt(0) === "'" && v.charAt(v.length - 1) === "'")) v = v.slice(1, -1);
      if (/^[A-Z0-9_]+$/.test(k)) out[k] = v;
    }
  } catch (e) {}
  return out;
}

export function fileKV(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  return {
    async get(k) {
      if (!fs.existsSync(file)) return null;
      try { const obj = JSON.parse(fs.readFileSync(file, 'utf8')); return Object.prototype.hasOwnProperty.call(obj, k) ? obj[k] : null; } catch (e) { return null; }
    },
    async put(k, v) {
      let obj = {};
      if (fs.existsSync(file)) { try { obj = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) {} }
      obj[k] = String(v);
      fs.writeFileSync(file, JSON.stringify(obj));
    },
    async delete(k) {
      if (!fs.existsSync(file)) return;
      let obj = {};
      try { obj = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) {}
      delete obj[k];
      fs.writeFileSync(file, JSON.stringify(obj));
    }
  };
}

export function startDevServer(opts = {}) {
  const env = Object.assign({}, process.env, loadDevVars(path.join(__dirname, '.dev.vars')), {
    ALLOWED_ORIGINS: 'https://dictationb1.github.io,https://dictationb1.web.app',
    ALLOW_LOCAL_DEV: '1'
  }, opts.env || {});
  const kv = opts.kv || fileKV(opts.kvFile || path.join(__dirname, '.data', 'kv.json'));
  const app = createApp({ env, kv, fetchImpl: opts.fetchImpl });
  const server = http.createServer(async (req, res) => {
    try {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(',') : v);
      const request = new Request('http://' + (req.headers.host || '127.0.0.1') + req.url, {
        method: req.method, headers, body: (req.method === 'GET' || req.method === 'HEAD') ? undefined : body
      });
      const response = await app.handle(request);
      res.statusCode = response.status;
      response.headers.forEach((v, k) => res.setHeader(k, v));
      const buf = Buffer.from(await response.arrayBuffer());
      res.end(buf);
    } catch (e) {
      res.statusCode = 500;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ error: 'dev_server_error' }));
    }
  });
  return new Promise(resolve => {
    server.listen(opts.port || 0, '127.0.0.1', () => {
      const port = server.address().port;
      resolve({ server, port, origin: 'http://127.0.0.1:' + port, app, close: () => new Promise(r => server.close(r)) });
    });
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 8787);
  startDevServer({ port, kvFile: process.env.KV_FILE }).then(({ origin }) => {
    console.log('SDP AI dev proxy listening on ' + origin);
    console.log('vault=' + (process.env.SESSION_ENC_KEY ? 'configured' : 'NOT configured') + ' admin=' + (process.env.ADMIN_TOKEN ? 'configured' : 'NOT configured') + ' bariska=' + (process.env.BARISKA_API_KEY ? 'configured' : 'not set'));
  });
}
