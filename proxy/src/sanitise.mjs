/* Output sanitiser + provider guard-banner detector (pure, no I/O).
 *
 * Why this exists (verified live on 2027-01-01 against Bariska):
 *  - Bariska appends invisible Unicode "watermark" characters (variation
 *    selectors U+FE00–U+FE0F / U+E0100–U+E01EF, tag chars U+E0000–U+E007F)
 *    to every completion, which corrupt JSON/text for learners.
 *  - Some Bariska models (auto, model-nakal, subq-savant-1.5) answer with
 *    injected guard / admin banners ("PATTERN WATCHER …") instead of a reply.
 *  - Some models inject placeholder announcements (deepseek-v4-1-flash-uncensored).
 * Such replies are treated as provider FAILURES so the failover pool can move to
 * the next model/provider rather than showing the banner to a learner.
 */

var INVISIBLE_RE = /[\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFE00-\uFE0F\uFEFF\u{E0000}-\u{E007F}\u{E0100}-\u{E01EF}]/gu;

export function stripInvisibles(text) {
  return String(text == null ? '' : text).replace(INVISIBLE_RE, '');
}

var GUARD_PATTERNS = [
  /PATTERN\s+WATCHER/i,
  /BARISKA[\s_-]*GUARD/i,
  /PENGUMUMAN\s+DARI\s+ADMIN/i,
  /ANNOUNCEMENT\s+FROM\s+(THE\s+)?ADMIN/i,
  /respons\s+dari\s+upstream\s+kosong/i,
  /gateway[_\s-]?error\s*:/i,
  /upstream\s+(returned\s+)?empty/i,
  /^\s*\[?(pattern\s+watch|guard\s+escalat)/i
];

export function detectGuard(text) {
  var t = String(text == null ? '' : text);
  for (var i = 0; i < GUARD_PATTERNS.length; i++) if (GUARD_PATTERNS[i].test(t)) return true;
  return false;
}

/* Count of invisible marks that were removed — used for audit/telemetry only. */
export function countInvisibles(text) {
  var m = String(text == null ? '' : text).match(INVISIBLE_RE);
  return m ? m.length : 0;
}

/* Pull assistant text out of an OpenAI-style JSON completion body. */
export function extractCompletionText(rawText) {
  var raw = String(rawText == null ? '' : rawText);
  var obj;
  try { obj = JSON.parse(raw); } catch (e) { return { error: 'bad_json' }; }
  if (!obj || typeof obj !== 'object') return { error: 'bad_json' };
  if (obj.error) return { error: 'provider_error', message: stripInvisibles(String(obj.error.message || obj.error)).slice(0, 200) };
  var choices = obj.choices;
  if (!Array.isArray(choices) || !choices.length) return { error: 'no_choices' };
  var c = choices[0] || {};
  var msg = c.message || c.delta || {};
  var content = typeof msg.content === 'string' ? msg.content : '';
  if (!content && Array.isArray(msg.content)) {
    content = msg.content.map(function (p) { return p && typeof p.text === 'string' ? p.text : ''; }).join('');
  }
  if (!content && typeof c.text === 'string') content = c.text;
  return {
    text: content,
    finish: c.finish_reason || '',
    model: obj.model || '',
    usage: obj.usage || null
  };
}

/* Parse an SSE text/event-stream body into the full assistant text.
 * Returns { error } when the stream is malformed or cut off mid-event. */
export function extractSseText(rawText) {
  var raw = String(rawText == null ? '' : rawText);
  var lines = raw.split(/\r?\n/);
  var out = '';
  var done = false;
  var events = 0;
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i];
    if (!line || line.charAt(0) === ':') continue;
    if (line.indexOf('data:') !== 0) continue;
    var payload = line.slice(5).trim();
    if (!payload) continue;
    if (payload === '[DONE]') { done = true; continue; }
    var obj;
    try { obj = JSON.parse(payload); } catch (e) { return { error: 'bad_sse' }; }
    events++;
    if (obj && obj.error) return { error: 'provider_error', message: stripInvisibles(String(obj.error.message || obj.error)).slice(0, 200) };
    var choices = obj && obj.choices;
    if (Array.isArray(choices) && choices.length) {
      var d = choices[0].delta || choices[0].message || {};
      if (typeof d.content === 'string') out += d.content;
    }
  }
  if (!events && !done) return { error: 'empty_stream' };
  /* A stream that stops without a [DONE] marker and without any content is a cut-off. */
  if (!out && !done) return { error: 'cut_off_stream' };
  return { text: out, done: done, events: events };
}

/* Normalise any upstream OK body into a clean JSON completion response. */
export function normaliseChatBody(rawText, contentType, model) {
  var ct = String(contentType || '');
  var extracted;
  if (ct.indexOf('text/event-stream') >= 0 || /^\s*data:/.test(String(rawText || ''))) extracted = extractSseText(rawText);
  else extracted = extractCompletionText(rawText);
  if (extracted.error) return { error: extracted.error, message: extracted.message || '' };
  var clean = stripInvisibles(extracted.text);
  if (detectGuard(clean)) return { error: 'guard_banner' };
  if (!clean.trim()) return { error: 'empty_reply' };
  var body = {
    id: 'sdp-' + Date.now().toString(36),
    object: 'chat.completion',
    model: model || extracted.model || '',
    choices: [{ index: 0, message: { role: 'assistant', content: clean }, finish_reason: extracted.finish || 'stop' }],
    usage: extracted.usage || undefined,
    _sdp: { sanitised: true, removedInvisible: countInvisibles(extracted.text) }
  };
  return { text: JSON.stringify(body), clean: clean };
}
