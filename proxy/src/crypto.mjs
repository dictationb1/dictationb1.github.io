/* Small WebCrypto helpers shared by the Worker and the Node dev server. */

const enc = new TextEncoder();
const dec = new TextDecoder();

export function b64encode(bytes) {
  let s = '';
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
  return btoa(s);
}

export function b64decode(str) {
  const bin = atob(String(str || ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function sha256hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(String(text)));
  return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function deriveKey(secret) {
  const material = await crypto.subtle.digest('SHA-256', enc.encode('sdp-ai-vault-v1:' + String(secret)));
  return crypto.subtle.importKey('raw', material, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function encryptJson(secret, obj) {
  if (!secret) throw new Error('vault_secret_missing');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(secret);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj)));
  return { v: 1, iv: b64encode(iv), ct: b64encode(new Uint8Array(ct)) };
}

export async function decryptJson(secret, blob) {
  if (!secret) throw new Error('vault_secret_missing');
  const key = await deriveKey(secret);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64decode(blob.iv) }, key, b64decode(blob.ct));
  return JSON.parse(dec.decode(pt));
}

export function timingSafeEqual(a, b) {
  const x = enc.encode(String(a == null ? '' : a));
  const y = enc.encode(String(b == null ? '' : b));
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

export function maskKey(key) {
  const s = String(key || '');
  if (!s) return '';
  if (s.length <= 10) return '••••' + s.slice(-2);
  return s.slice(0, 4) + '…' + s.slice(-4);
}
