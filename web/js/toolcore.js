// Pure logic for /tools (tested in web/test/tools.test.mjs). No DOM here.

// ---- JSON ----
// jsonFormat parses text and prints it back. Returns {out} or {error, line, col}.
export function jsonFormat(text, { indent = 2, minify = false, sort = false } = {}) {
  const p = jsonParse(text);
  if (p.error) return p;
  let v = p.value;
  if (sort) v = sortKeys(v);
  return { out: jsonText(v, minify ? undefined : indent === 'tab' ? '\t' : +indent) };
}
// JSON.parse rounds whole numbers past 2^53 (IDs like 12345678901234567890 become ...567000).
// Where the browser gives the source text, keep them exact as BigInt; jsonText prints them back.
const exact = (k, v, ctx) => (typeof v === 'number' && !Number.isSafeInteger(v) && /^-?\d+$/.test(ctx?.source ?? '') ? BigInt(ctx.source) : v);
const BIG = 'big' + Math.random().toString(36).slice(2) + ':'; // random, so no real string can match it
const BIG_RE = new RegExp(`"${BIG}(-?\\d+)"`, 'g');
export const jsonText = (v, indent) => JSON.stringify(v, (k, x) => (typeof x === 'bigint' ? BIG + x : x), indent).replace(BIG_RE, '$1');
// jsonParse returns {value} or {error, line, col}.
export function jsonParse(text) {
  try {
    return { value: JSON.parse(text.replace(/^\uFEFF/, ''), exact) }; // a BOM from a saved file is not an error
  } catch (e) {
    const msg = String(e.message || e);
    const m = /position (\d+)/.exec(msg);
    let at = m ? +m[1] : -1;
    if (at < 0 && /end of (JSON|data) input/i.test(msg)) at = text.length;
    const line = at < 0 ? 0 : text.slice(0, at).split('\n').length;
    const col = at < 0 ? 0 : at - text.lastIndexOf('\n', at - 1);
    return { error: msg.replace(/^JSON\.parse: /, '').replace(/ in JSON at position \d+.*$/, '').replace(/^Unexpected/, 'Unexpected'), line, col };
  }
}
function sortKeys(v) {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])]));
  return v;
}

// ---- Base64 (UTF-8) ----
export function b64encode(text, urlSafe = false) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const s = btoa(bin);
  return urlSafe ? s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : s;
}
// b64bytes turns Base64 (standard or URL-safe, any padding/whitespace) into bytes, or throws.
export function b64bytes(s) {
  let t = s.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (/[^A-Za-z0-9+/=]/.test(t)) throw new Error('This has characters that are not Base64.');
  t = t.replace(/=+$/, '');
  if (t.length % 4 === 1) throw new Error('This Base64 is cut short (wrong length).');
  t += '='.repeat((4 - (t.length % 4)) % 4);
  const bin = atob(t);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
export function b64decode(s) {
  const bytes = b64bytes(s);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error(`Decoded ${bytes.length} bytes, but they are not text (binary data, such as an image or a file).`);
  }
}

// ---- URL ----
export const urlEncode = (s, component = true) => (component ? encodeURIComponent(s) : encodeURI(s));
export function urlDecode(s, plus = false) {
  try {
    return decodeURIComponent(plus ? s.replace(/\+/g, ' ') : s);
  } catch {
    throw new Error('This has a broken % sequence (a % must be followed by two hex digits, like %20).');
  }
}
// urlParts splits a full URL, or returns null if s isn't one.
export function urlParts(s) {
  const t = s.trim();
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) return null;
  let u;
  try { u = new URL(t); } catch { return null; }
  return {
    protocol: u.protocol.replace(/:$/, ''),
    host: u.host,
    path: decodeSafe(u.pathname),
    hash: decodeSafe(u.hash.slice(1)),
    params: [...u.searchParams],
  };
}
const decodeSafe = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

// ---- JWT ----
// jwtDecode returns {header, payload, signature} or throws with a plain message.
export function jwtDecode(token) {
  const parts = token.trim().replace(/^Bearer\s+/i, '').split('.');
  if (parts.length < 2 || parts.length > 3 || !parts[0] || !parts[1]) throw new Error('A JWT has three parts separated by dots: header.payload.signature');
  const part = (p, name) => {
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(b64bytes(p)); } catch { throw new Error(`The ${name} is not valid Base64.`); }
    try { return JSON.parse(text); } catch { throw new Error(`The ${name} is not valid JSON.`); }
  };
  return { header: part(parts[0], 'header'), payload: part(parts[1], 'payload'), signature: parts[2] || '' };
}

// ---- Time ----
// parseTime reads a Unix timestamp (unit from digit count) or a date string.
// Returns {date, unit} or null.
export function parseTime(s) {
  const t = s.trim();
  if (!t) return null;
  if (/^-?\d+(\.\d+)?$/.test(t)) {
    const n = Number(t);
    const digits = t.replace(/^-/, '').split('.')[0].length;
    const [unit, ms] = digits <= 11 ? ['seconds', n * 1000] : digits <= 14 ? ['milliseconds', n] : digits <= 17 ? ['microseconds', n / 1e3] : ['nanoseconds', n / 1e6];
    const date = new Date(ms);
    return isNaN(date) ? null : { date, unit };
  }
  // "2026-11-27 14:30" isn't ISO everywhere; make the space a T.
  const date = new Date(/^\d{4}-\d{2}-\d{2} \d/.test(t) ? t.replace(' ', 'T') : t);
  return isNaN(date) ? null : { date, unit: 'date' };
}
// relative says how far date is from now: "3 days ago", "in 2 hours".
export function relative(date, now = Date.now()) {
  const sec = Math.round((date - now) / 1000);
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  for (const [unit, size] of [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]]) {
    if (Math.abs(sec) >= size) return rtf.format(Math.trunc(sec / size), unit);
  }
  return rtf.format(sec, 'second');
}

// ---- Regex ----
// regexRun returns {matches:[{index,text,groups}], replaced?, capped} or {error}.
// ponytail: runs on the main thread, so a catastrophic pattern can freeze the tab; move to a Worker with a timeout if users hit it.
export function regexRun(pattern, flags, text, replacement, max = 1000) {
  let re;
  try { re = new RegExp(pattern, flags.includes('g') ? flags : flags + 'g'); } catch (e) { return { error: String(e.message).replace(/^Invalid regular expression: \/.*\/[a-z]*: /s, '') }; }
  const matches = [];
  let capped = false;
  for (const m of text.matchAll(re)) {
    if (matches.length >= max) { capped = true; break; }
    matches.push({ index: m.index, text: m[0], groups: m.slice(1), named: m.groups || null });
    if (!flags.includes('g')) break;
  }
  const out = { matches, capped };
  if (replacement != null) out.replaced = text.replace(new RegExp(pattern, flags), replacement);
  return out;
}

// ---- Case ----
// splitWords breaks "helloWorld", "hello_world", "Hello-World", "HTTPServer" into words.
export function splitWords(s) {
  return s.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
export const CASES = {
  camel: ['camelCase', (w) => w.map((x, i) => (i ? cap(x) : x.toLowerCase())).join('')],
  pascal: ['PascalCase', (w) => w.map(cap).join('')],
  snake: ['snake_case', (w) => w.map((x) => x.toLowerCase()).join('_')],
  constant: ['CONSTANT_CASE', (w) => w.map((x) => x.toUpperCase()).join('_')],
  kebab: ['kebab-case', (w) => w.map((x) => x.toLowerCase()).join('-')],
  dot: ['dot.case', (w) => w.map((x) => x.toLowerCase()).join('.')],
  title: ['Title Case', (w) => w.map(cap).join(' ')],
  sentence: ['Sentence case', (w) => cap(w.join(' '))],
  lower: ['lower case', (w) => w.join(' ').toLowerCase()],
  upper: ['UPPER CASE', (w) => w.join(' ').toUpperCase()],
};
// convertCase converts each line separately so lists of names keep working.
export const convertCase = (s, kind) => s.split('\n').map((l) => CASES[kind][1](splitWords(l))).join('\n');

// ---- Word counter ----
export function textStats(s) {
  const words = s.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || [];
  const freq = new Map();
  for (const w of words) { const k = w.toLowerCase(); if (k.length > 3) freq.set(k, (freq.get(k) || 0) + 1); }
  return {
    chars: [...s].length,
    noSpaces: [...s.replace(/\s/g, '')].length,
    words: words.length,
    sentences: (s.match(/[^.!?\s][^.!?]*(?:[.!?]+|$)/g) || []).length,
    paragraphs: s.split(/\n\s*\n/).filter((p) => p.trim()).length,
    lines: s ? s.split('\n').length : 0,
    readMin: words.length / 200,
    speakMin: words.length / 130,
    top: [...freq].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8),
  };
}

// ---- Markdown ----
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// inline works on already-escaped text. Links only allow http(s), mailto, # and relative paths.
function inline(t) {
  const codes = [];
  t = t.replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`);
  t = t.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, u) => (safeUrl(u) ? `<img alt="${alt}" src="${u}">` : m));
  t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, txt, u) => (safeUrl(u) ? `<a href="${u}" rel="noopener noreferrer nofollow" target="_blank">${txt}</a>` : m));
  t = t.replace(/\*\*(.+?)\*\*|__(.+?)__/g, (_, a, b) => `<strong>${a || b}</strong>`);
  t = t.replace(/(^|[^*\w])\*(?!\s)(.+?)\*(?!\w)|(^|\W)_(?!\s)(.+?)_(?!\w)/g, (_, p1, a, p2, b) => `${p1 ?? p2}<em>${a ?? b}</em>`);
  t = t.replace(/~~(.+?)~~/g, '<del>$1</del>');
  return t.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[i]}</code>`);
}
const safeUrl = (u) => /^(https?:\/\/|mailto:|#|\/(?!\/)|\.{0,2}\/)/i.test(u.replace(/&amp;/g, '&')) || /^[\w.-]+(\/|$)/.test(u);
// mdToHtml renders a safe subset of Markdown: every input character is escaped first.
export function mdToHtml(src) {
  const lines = esc(src.replace(/\r\n?/g, '\n')).split('\n');
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    let m;
    if ((m = /^(```|~~~)\s*([\w+-]*)/.exec(l))) {
      const body = [];
      for (i++; i < lines.length && !lines[i].startsWith(m[1]); i++) body.push(lines[i]);
      i++;
      out.push(`<pre><code${m[2] ? ` class="lang-${m[2]}"` : ''}>${body.join('\n')}</code></pre>`);
    } else if ((m = /^(#{1,6})\s+(.*?)\s*#*$/.exec(l))) {
      out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`); i++;
    } else if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(l)) {
      out.push('<hr>'); i++;
    } else if (/^&gt;/.test(l)) {
      const body = [];
      for (; i < lines.length && /^&gt;/.test(lines[i]); i++) body.push(lines[i].replace(/^&gt;\s?/, ''));
      out.push(`<blockquote>${mdToHtml(body.join('\n').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&quot;/g, '"').replace(/&amp;/g, '&'))}</blockquote>`);
    } else if (/^\s*([-*+]|\d+[.)])\s+/.test(l)) {
      const ordered = /^\s*\d/.test(l);
      const items = [];
      for (; i < lines.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[i]); i++) {
        let t = lines[i].replace(/^\s*([-*+]|\d+[.)])\s+/, '');
        const task = /^\[([ xX])\]\s+/.exec(t);
        if (task) t = `<input type="checkbox" disabled${task[1] === ' ' ? '' : ' checked'}> ` + inline(t.slice(task[0].length));
        else t = inline(t);
        items.push(`<li>${t}</li>`);
      }
      out.push(ordered ? `<ol>${items.join('')}</ol>` : `<ul>${items.join('')}</ul>`);
    } else if (/^\|.*\|\s*$/.test(l) && /^\|[\s:|-]+\|\s*$/.test(lines[i + 1] || '')) {
      const cells = (r) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => inline(c.trim()));
      const head = cells(l);
      i += 2;
      const rows = [];
      for (; i < lines.length && /^\|.*\|\s*$/.test(lines[i]); i++) rows.push(`<tr>${cells(lines[i]).map((c) => `<td>${c}</td>`).join('')}</tr>`);
      out.push(`<table><thead><tr>${head.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`);
    } else if (!l.trim()) {
      i++;
    } else {
      const para = [];
      for (; i < lines.length && lines[i].trim() && !/^(#{1,6}\s|```|~~~|&gt;|\s*([-*+]|\d+[.)])\s)/.test(lines[i]); i++) para.push(lines[i]);
      if (!para.length) para.push(lines[i++]);
      out.push(`<p>${para.map(inline).join('<br>')}</p>`);
    }
  }
  return out.join('\n');
}

// ---- Hash ----
export const HASHES = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'];
export async function hashText(text, algo) {
  const buf = await crypto.subtle.digest(algo, new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ---- UUID ----
// uuid7: time-ordered (RFC 9562): 48-bit ms timestamp, then random bits.
export function uuid7(now = Date.now()) {
  const b = crypto.getRandomValues(new Uint8Array(16));
  for (let i = 0; i < 6; i++) b[i] = Math.floor(now / 2 ** (8 * (5 - i))) & 0xff;
  b[6] = (b[6] & 0x0f) | 0x70;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
// uuidInfo reads a UUID's version, and the time for v1/v7. Returns null if s isn't a UUID.
export function uuidInfo(s) {
  const h = s.trim().replace(/^urn:uuid:|[{}]/gi, '').toLowerCase();
  if (!/^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/.test(h)) return null;
  const x = h.replace(/-/g, '');
  const version = parseInt(x[12], 16);
  const info = { version, nil: /^0+$/.test(x), max: /^f+$/.test(x) };
  if (version === 7) info.date = new Date(parseInt(x.slice(0, 12), 16));
  if (version === 1) info.date = new Date(Number((BigInt('0x' + x.slice(13, 16) + x.slice(8, 12) + x.slice(0, 8)) - 122192928000000000n) / 10000n));
  return info;
}

// ---- JSON compare ----
// jsonDiff lists every difference between two parsed values as {op, path, from, to}
// with jq-style paths (.order.items[0].qty). Key order never matters.
// ponytail: arrays are compared by position, so an inserted item shows as changes after it; matching items by id is the upgrade.
const kind = (v) => (Array.isArray(v) ? 'array' : v && typeof v === 'object' ? 'object' : 'value');
export function jsonDiff(a, b, max = 1000) {
  const out = [];
  const join = (path, piece) => (path || (piece[0] === '[' ? '.' : '')) + piece;
  const key = (k) => (/^[A-Za-z_$][\w$]*$/.test(k) ? '.' + k : `[${JSON.stringify(k)}]`);
  const walk = (x, y, path) => {
    if (out.length >= max) return;
    const tx = kind(x), ty = kind(y);
    if (tx !== ty || tx === 'value') {
      if (tx !== ty || x !== y) out.push({ op: 'changed', path: path || '.', from: x, to: y });
      return;
    }
    if (tx === 'array') {
      for (let i = 0; i < Math.max(x.length, y.length); i++) {
        const p = join(path, `[${i}]`);
        if (i >= y.length) out.push({ op: 'removed', path: p, from: x[i] });
        else if (i >= x.length) out.push({ op: 'added', path: p, to: y[i] });
        else walk(x[i], y[i], p);
      }
      return;
    }
    for (const k of Object.keys(x)) {
      const p = join(path, key(k));
      if (!Object.hasOwn(y, k)) out.push({ op: 'removed', path: p, from: x[k] });
      else walk(x[k], y[k], p);
    }
    for (const k of Object.keys(y)) if (!Object.hasOwn(x, k)) out.push({ op: 'added', path: join(path, key(k)), to: y[k] });
  };
  walk(a, b, '');
  return out.slice(0, max);
}

// ---- Cron ----
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const CRON = [['Minute', 0, 59, 'minute'], ['Hour', 0, 23, 'hour'], ['Day of month', 1, 31, 'day'], ['Month', 1, 12, 'month', MONTHS], ['Day of week', 0, 7, 'day', DAYS]];
const MACROS = { '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *', '@weekly': '0 0 * * 0', '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *' };
const cronLike = /^[\d*,/?LW#-]+$|^[A-Za-z]{3}([-,][A-Za-z]{3})*$/;

function cronField(text, [name, lo, hi, unit, names]) {
  const num = (s) => {
    let v = /^\d+$/.test(s) ? +s : NaN;
    if (names && /^[a-z]{3}$/i.test(s)) {
      v = names.findIndex((n) => n.slice(0, 3).toLowerCase() === s.toLowerCase());
      if (v >= 0 && names === MONTHS) v++;
    }
    if (!(v >= lo && v <= hi)) throw new Error(`${name} must be ${lo}–${hi}${names ? ` or a name like ${names[1].slice(0, 3).toUpperCase()}` : ''}, not "${s}".`);
    return v;
  };
  const set = new Set(), items = [];
  for (const part of text.split(',')) {
    const m = /^(\*|[^-/*]+)(?:-([^-/]+))?(?:\/(\d+))?$/.exec(part);
    if (!m) throw new Error(`${name}: can't read "${part}".${/[?LW#]/.test(part) ? ' ? L W and # are Quartz extras, not standard cron.' : ''}`);
    const step = m[3] ? +m[3] : 1;
    if (step < 1) throw new Error(`${name}: a step of 0 never moves.`);
    const star = m[1] === '*';
    const a = star ? lo : num(m[1]);
    const b = star ? (hi === 7 ? 6 : hi) : m[2] ? num(m[2]) : m[3] ? hi : a;
    if (b < a) throw new Error(`${name}: the range ${part} runs backwards.`);
    for (let v = a; v <= b; v += step) set.add(hi === 7 && v === 7 ? 0 : v);
    items.push({ star, a, b, step, single: !star && !m[2] && !m[3] });
  }
  return { set, items, star: text.startsWith('*'), all: items.some((i) => i.star && i.step === 1), unit, names };
}

// cronParse reads a 5-field cron line (a crontab line with a command is fine).
// Returns {fields, command, text} or throws an Error with a plain message.
export function cronParse(expr) {
  let t = expr.trim().replace(/\s+/g, ' ');
  if (/^@reboot\b/i.test(t)) throw new Error('@reboot runs once when the machine starts, so it has no schedule.');
  const macro = MACROS[t.split(' ')[0].toLowerCase()];
  if (macro) t = macro + t.slice(t.split(' ')[0].length);
  const parts = t ? t.split(' ') : [];
  if (parts.length < 5) throw new Error(`A cron schedule has 5 fields: minute, hour, day of month, month, day of week. This has ${parts.length}.`);
  if (parts.length <= 7 && parts.length > 5 && parts.slice(5).every((p) => cronLike.test(p))) {
    throw new Error('This has 6 or 7 fields, the Quartz or Spring format with seconds first. Remove the seconds field to read it as standard cron.');
  }
  const fields = CRON.map((f, i) => Object.assign(cronField(parts[i], f), { name: f[0], raw: parts[i] }));
  for (const f of fields) f.text = fieldText(f);
  return { fields, command: parts.slice(5).join(' '), text: cronText(fields) };
}

const pad = (n) => String(n).padStart(2, '0');
const andList = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const sorted = (s) => [...s].sort((a, b) => a - b);
function itemText(it, f) {
  const label = (v) => (f.names ? f.names[f.names === MONTHS ? v - 1 : v % 7] : String(v));
  if (it.star) return it.step === 1 ? `every ${f.unit}` : `every ${it.step} ${f.unit}s`;
  if (it.single) return label(it.a);
  const range = `${label(it.a)} through ${label(it.b)}`;
  if (it.step > 1) return `every ${it.step} ${f.unit}s from ${range}`;
  return f.unit === 'minute' || f.unit === 'hour' ? `every ${f.unit} from ${range}` : range;
}
const fieldText = (f) => andList(f.items.map((it) => itemText(it, f)));
function cronText([mi, ho, dm, mo, dw]) {
  const singles = (f) => f.items.every((i) => i.single);
  let s;
  if (singles(mi) && singles(ho) && mi.set.size * ho.set.size <= 6) {
    s = 'At ' + andList(sorted(ho.set).flatMap((h) => sorted(mi.set).map((m) => `${pad(h)}:${pad(m)}`)));
  } else {
    s = mi.all ? 'Every minute' : singles(mi) ? `At minute ${andList(sorted(mi.set))}` : fieldText(mi).replace(/^e/, 'E');
    if (!ho.all) s += singles(ho) ? ` past hour ${andList(sorted(ho.set))}` : ` past ${fieldText(ho)}`;
    else if (singles(mi)) s += ' past every hour';
  }
  const dom = !dm.all && `${dm.items.some((i) => i.star) ? '' : 'on day '}${fieldText(dm)} of the month`;
  const dow = !dw.all && `on ${fieldText(dw)}`;
  if (dom && dow) s += ` ${dom} ${dm.star || dw.star ? 'and' : 'or'} ${dow}`;
  else if (dom || dow) s += ' ' + (dom || dow);
  if (!mo.all) s += ` in ${fieldText(mo)}`;
  return s + '.';
}

// cronNext returns up to n run times after `from` (local time, or UTC).
// Day of month and day of week: if both are restricted, either one matching is enough (as in cron).
export function cronNext([mi, ho, dm, mo, dw], from = Date.now(), n = 5, utc = false) {
  const d = new Date(from);
  const u = utc ? 'UTC' : '';
  const get = (k) => d[`get${u}${k}`]();
  const set = (k, ...a) => d[`set${u}${k}`](...a);
  set('Seconds', 0, 0);
  set('Minutes', get('Minutes') + 1);
  const dayOk = () => {
    const a = dm.set.has(get('Date')), b = dw.set.has(get('Day'));
    return dm.star || dw.star ? a && b : a || b;
  };
  const out = [];
  for (let guard = 0; out.length < n && guard < 200000; guard++) {
    if (!mo.set.has(get('Month') + 1)) { set('Month', get('Month') + 1, 1); set('Hours', 0, 0, 0, 0); }
    else if (!dayOk()) { set('Date', get('Date') + 1); set('Hours', 0, 0, 0, 0); }
    else if (!ho.set.has(get('Hours'))) set('Hours', get('Hours') + 1, 0, 0, 0);
    else if (!mi.set.has(get('Minutes'))) set('Minutes', get('Minutes') + 1, 0, 0);
    else { out.push(new Date(d)); set('Minutes', get('Minutes') + 1); }
  }
  return out;
}

// ---- JSON <-> CSV ----
// Nested objects become dotted columns (user.name); arrays are kept as JSON text in one cell.
function flatten(o, pre, out) {
  for (const [k, x] of Object.entries(o)) {
    if (kind(x) === 'object' && Object.keys(x).length) flatten(x, pre + k + '.', out);
    else out.set(pre + k, x);
  }
  return out;
}
export function jsonToCsv(text, delim = ',') {
  const p = jsonParse(text);
  if (p.error) return p;
  let v = p.value, from = '';
  if (kind(v) === 'object') { // an API reply like {"data": [...]}: use its one list of rows
    const lists = Object.entries(v).filter(([, x]) => Array.isArray(x) && x.some((y) => kind(y) === 'object'));
    if (lists.length === 1) [from, v] = lists[0];
  }
  if (!Array.isArray(v)) v = [v];
  if (!v.length) return { error: 'The list is empty, so there are no rows.' };
  const rows = v.map((x) => (kind(x) === 'object' ? flatten(x, '', new Map()) : new Map([['value', x]])));
  const cols = [...new Set(rows.flatMap((r) => [...r.keys()]))];
  const cell = (x) => {
    const s = x == null ? '' : typeof x === 'object' ? jsonText(x) : String(x);
    return /["\r\n]|^\s|\s$/.test(s) || s.includes(delim) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  const out = [cols.map(cell).join(delim), ...rows.map((r) => cols.map((c) => cell(r.get(c))).join(delim))].join('\n');
  return { out, rows: rows.length, cols: cols.length, from };
}

// csvRows parses RFC 4180 CSV: quoted fields may hold the delimiter, "" and line breaks.
export function csvRows(text, delim) {
  const rows = [];
  let row = [], f = '', q = false, line = 1, qLine = 0, quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; }
      else { if (c === '\n') line++; f += c; }
    } else if (c === '"' && f === '' && !quoted) { q = quoted = true; qLine = line; }
    else if (c === delim) { row.push(f); f = ''; quoted = false; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(f); rows.push(row); row = []; f = ''; quoted = false; line++;
    } else f += c;
  }
  if (q) throw new Error(`A quote opened on line ${qLine} is never closed.`);
  if (f !== '' || quoted || row.length) { row.push(f); rows.push(row); }
  return rows.filter((r) => r.length > 1 || r[0] !== ''); // skip blank lines
}
export function guessDelim(text) {
  const first = text.split('\n', 1)[0];
  let best = ',', n = 0;
  for (const d of [',', ';', '\t', '|']) { const c = first.split(d).length - 1; if (c > n) { best = d; n = c; } }
  return best;
}
// Numbers and true/false become JSON types; 007, 1e999 and IDs past 2^53 stay text so nothing changes.
function typed(s) {
  if (s === 'true' || s === 'false') return s === 'true';
  if (/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/.test(s)) {
    const n = Number(s);
    if (Number.isFinite(n) && (!/^-?\d+$/.test(s) || Number.isSafeInteger(n))) return n;
  }
  return s;
}
export function csvToJson(text, { delim = guessDelim(text), types = true } = {}) {
  // JSON pasted into the CSV side would come out as junk rows; say what happened instead.
  if (/^\s*[[{]/.test(text)) { try { JSON.parse(text); return { error: 'This is JSON, not CSV. Choose JSON → CSV above to convert it.' }; } catch { /* not JSON: read it as CSV */ } }
  let rows;
  try { rows = csvRows(text, delim); } catch (e) { return { error: e.message }; }
  if (!rows.length) return { error: 'No rows found.' };
  const seen = new Map();
  const keys = rows[0].map((h, i) => {
    const k = h.trim() || `column ${i + 1}`;
    const n = (seen.get(k) || 0) + 1;
    seen.set(k, n);
    return n > 1 ? `${k} ${n}` : k;
  });
  const body = rows.slice(1);
  const width = Math.max(keys.length, ...body.map((r) => r.length));
  for (let i = keys.length; i < width; i++) keys.push(`column ${i + 1}`);
  const list = body.map((r) => Object.fromEntries(keys.map((k, i) => [k, types ? typed(r[i] ?? '') : r[i] ?? ''])));
  return { out: JSON.stringify(list, null, 2), rows: list.length, cols: keys.length, delim };
}

// ---- cURL to code ----
// shellWords splits a shell command line the way bash would: '...', "...", $'...', \ escapes and \-newline.
export function shellWords(s) {
  const out = [];
  let cur = null, i = 0;
  const C = { n: '\n', t: '\t', r: '\r', '\\': '\\', "'": "'", '"': '"', 0: '\0', e: '\x1b', a: '\x07', b: '\b', f: '\f', v: '\v' };
  while (i < s.length) {
    const c = s[i];
    if (c === '\\' && (s[i + 1] === '\n' || s[i + 1] === '\r')) { i += s[i + 1] === '\r' && s[i + 2] === '\n' ? 3 : 2; continue; }
    if (/\s/.test(c)) { if (cur !== null) out.push(cur); cur = null; i++; continue; }
    cur ??= '';
    if (c === "'") {
      const j = s.indexOf("'", i + 1);
      if (j < 0) throw new Error('A single quote is never closed.');
      cur += s.slice(i + 1, j); i = j + 1;
    } else if (c === '$' && s[i + 1] === "'") {
      i += 2;
      while (i < s.length && s[i] !== "'") {
        if (s[i] !== '\\') { cur += s[i++]; continue; }
        const e = s[i + 1], hex = /^x([0-9a-fA-F]{1,2})|^u([0-9a-fA-F]{4})/.exec(s.slice(i + 1));
        if (hex) { cur += String.fromCharCode(parseInt(hex[1] || hex[2], 16)); i += 1 + hex[0].length; }
        else { cur += C[e] ?? '\\' + e; i += 2; }
      }
      if (i >= s.length) throw new Error('A $\'...\' quote is never closed.');
      i++;
    } else if (c === '"') {
      i++;
      while (i < s.length && s[i] !== '"') {
        if (s[i] === '\\' && '"\\$`\n'.includes(s[i + 1])) { if (s[i + 1] !== '\n') cur += s[i + 1]; i += 2; } else cur += s[i++];
      }
      if (i >= s.length) throw new Error('A double quote is never closed.');
      i++;
    } else if (c === '\\') { cur += s[i + 1] ?? ''; i += 2; }
    else { cur += c; i++; }
  }
  if (cur !== null) out.push(cur);
  return out;
}

const CURL_ARG = { '-X': 'method', '--request': 'method', '-H': 'header', '--header': 'header', '-d': 'data', '--data': 'data', '--data-raw': 'raw',
  '--data-binary': 'data', '--data-ascii': 'data', '--data-urlencode': 'urlencode', '--json': 'json', '-F': 'form', '--form': 'form', '--form-string': 'formstr',
  '-u': 'user', '--user': 'user', '-b': 'cookie', '--cookie': 'cookie', '-A': 'agent', '--user-agent': 'agent', '-e': 'referer', '--referer': 'referer', '--url': 'url', '-T': 'upload', '--upload-file': 'upload' };
// Options that take a value but don't change the request itself.
const CURL_SKIP = new Set(['-o', '--output', '-m', '--max-time', '--connect-timeout', '-x', '--proxy', '--retry', '-w', '--write-out', '-c', '--cookie-jar', '-E', '--cert', '--key', '--cacert', '-r', '--range', '--resolve', '-y', '-Y', '--limit-rate', '-K', '--config', '--retry-delay', '--retry-max-time', '--max-redirs', '-D', '--dump-header', '--trace', '--trace-ascii', '--stderr', '-U', '--proxy-user', '--interface', '-C', '--continue-at']);
const SHORT_WITH_VALUE = 'XHdFubAeTomxwcErKyYDUC';

// fromCmd turns Chrome's Windows "Copy as cURL (cmd)" into bash quoting: ^ escapes each
// character, a line ends in " ^", and a newline inside a value is "^" plus two newlines.
// What is left ("..." with \" and \\ inside) is read by shellWords like bash.
const fromCmd = (s) => (/\^"|\s\^\r?\n/.test(s) ? s.replace(/\^\r?\n\r?\n/g, '\n').replace(/\^\r?\n/g, ' ').replace(/\^(.)/g, '$1') : s);

// parseCurl turns a curl command into {method, url, headers, body, form, user, insecure, notes}. Throws on bad input.
export function parseCurl(text) {
  const w = shellWords(fromCmd(text.trim()));
  if (!w.length || !/(^|[/\\])curl(\.exe)?$/i.test(w[0])) throw new Error('Paste a command that starts with curl.');
  const r = { method: '', url: '', headers: [], data: [], form: [], user: '', get: false, head: false, insecure: false, json: false, notes: [] };
  const header = (k, v) => r.headers.push([k, v]);
  const set = (kind, v) => {
    if (kind === 'method') r.method = v.toUpperCase();
    else if (kind === 'header') {
      const at = v.indexOf(':');
      if (at > 0 && v.slice(at + 1).trim()) header(v.slice(0, at).trim(), v.slice(at + 1).trim());
    } else if (kind === 'data' || kind === 'raw' || kind === 'json') {
      if (kind !== 'raw' && v.startsWith('@')) r.notes.push(`The body is read from the file ${v.slice(1)}; paste its contents in place of ${v}.`);
      r.data.push(kind === 'data' ? v.replace(/[\r\n]/g, '') : v);
      if (kind === 'json') r.json = true;
    } else if (kind === 'urlencode') {
      const eq = v.indexOf('=');
      r.data.push(eq < 0 ? encodeURIComponent(v) : v.slice(0, eq + 1) + encodeURIComponent(v.slice(eq + 1)));
    } else if (kind === 'form' || kind === 'formstr') {
      const eq = v.indexOf('=');
      if (eq < 0) throw new Error(`-F needs name=value, got "${v}".`);
      const val = v.slice(eq + 1);
      const file = kind === 'form' && val.startsWith('@');
      r.form.push({ name: v.slice(0, eq), value: file ? val.slice(1).split(';')[0] : val, file });
    } else if (kind === 'user') r.user = v;
    else if (kind === 'cookie') { if (v.includes('=')) header('Cookie', v); else r.notes.push(`-b ${v} reads cookies from a file, which was left out.`); }
    else if (kind === 'agent') header('User-Agent', v);
    else if (kind === 'referer') header('Referer', v);
    else if (kind === 'url') r.url = v;
    else if (kind === 'upload') { r.method ||= 'PUT'; r.notes.push(`-T uploads the file ${v}; put its contents in the body.`); }
  };
  const flag = (f) => {
    if (f === '-G' || f === '--get') r.get = true;
    else if (f === '-I' || f === '--head') r.head = true;
    else if (f === '-k' || f === '--insecure') r.insecure = true;
  };
  for (let i = 1; i < w.length; i++) {
    const a = w[i];
    const take = () => { if (i + 1 >= w.length) throw new Error(`${a} needs a value after it.`); return w[++i]; };
    if (a.startsWith('--')) {
      if (CURL_ARG[a]) set(CURL_ARG[a], take());
      else if (CURL_SKIP.has(a)) take();
      else flag(a);
    } else if (a.startsWith('-') && a.length > 1) {
      for (let k = 1; k < a.length; k++) {
        const f = '-' + a[k];
        if (!SHORT_WITH_VALUE.includes(a[k])) { flag(f); continue; }
        const v = a.slice(k + 1) || take();
        if (CURL_ARG[f]) set(CURL_ARG[f], v);
        break;
      }
    } else if (!r.url) r.url = a;
  }
  if (!r.url) throw new Error('No URL found in the command.');
  let url = /^[a-z][a-z0-9+.-]*:\/\//i.test(r.url) ? r.url : 'http://' + r.url;
  let body = r.data.length ? r.data.join(r.json ? '' : '&') : null;
  if (r.get && body != null) { url += (url.includes('?') ? '&' : '?') + body; body = null; }
  const has = (k) => r.headers.some(([h]) => h.toLowerCase() === k);
  if (r.json) {
    if (!has('content-type')) header('Content-Type', 'application/json');
    if (!has('accept')) header('Accept', 'application/json');
  } else if (body != null && !has('content-type')) header('Content-Type', 'application/x-www-form-urlencoded'); // curl -d sends this
  const method = r.method || (r.head ? 'HEAD' : body != null || r.form.length ? 'POST' : 'GET');
  return { method, url, headers: r.headers, body, form: r.form, user: r.user, insecure: r.insecure, notes: r.notes };
}

const jsonBody = (req) => {
  if (req.body == null || !req.headers.some(([k, v]) => k.toLowerCase() === 'content-type' && /json/i.test(v))) return undefined;
  const p = jsonParse(req.body);
  return p.error ? undefined : p.value;
};
const q = (s) => JSON.stringify(s);
const indentRest = (s, pad) => s.split('\n').join('\n' + pad);

function toFetch(req) {
  const out = [];
  const opts = [];
  const hs = req.headers.map(([k, v]) => `    ${q(k)}: ${q(v)}`);
  if (req.user) hs.push(`    "Authorization": "Basic " + btoa(${q(req.user.includes(':') ? req.user : req.user + ':')})`);
  if (req.method !== 'GET') opts.push(`  method: ${q(req.method)}`);
  if (hs.length) opts.push(`  headers: {\n${hs.join(',\n')}\n  }`);
  if (req.form.length) {
    out.push('const form = new FormData();');
    for (const f of req.form) out.push(f.file ? `form.append(${q(f.name)}, fileInput.files[0]); // the file ${f.value}, from an <input type="file">` : `form.append(${q(f.name)}, ${q(f.value)});`);
    out.push('');
    opts.push('  body: form');
  } else if (req.body != null) {
    let lit;
    try { lit = JSON.stringify(jsonBody(req), null, 2); } catch { /* a BigInt: JavaScript would round it, so send the text as is */ }
    opts.push(lit ? `  body: JSON.stringify(${indentRest(lit, '  ')})` : `  body: ${q(req.body)}`);
  }
  if (req.headers.some(([k]) => /^(cookie|user-agent|referer|host)$/i.test(k))) out.push('// Browsers drop Cookie, User-Agent, Referer and Host headers; they work in Node.js 18+.');
  if (req.insecure) out.push('// -k (skip TLS certificate checks) has no fetch equivalent.');
  out.push(`const res = await fetch(${q(req.url)}${opts.length ? `, {\n${opts.join(',\n')}\n}` : ''});`);
  out.push('const text = await res.text();', 'console.log(res.status, text);');
  return out.join('\n');
}

function py(v, pad = '') {
  if (v === null) return 'None';
  if (v === true) return 'True';
  if (v === false) return 'False';
  if (typeof v !== 'object') return jsonText(v);
  const inner = pad + '    ';
  if (Array.isArray(v)) return v.length ? `[\n${v.map((x) => inner + py(x, inner)).join(',\n')},\n${pad}]` : '[]';
  const e = Object.entries(v);
  return e.length ? `{\n${e.map(([k, x]) => `${inner}${q(k)}: ${py(x, inner)}`).join(',\n')},\n${pad}}` : '{}';
}
function toPython(req) {
  const out = ['import requests', '', `url = ${q(req.url)}`];
  const args = ['url'];
  if (req.headers.length) {
    out.push('', 'headers = {', ...req.headers.map(([k, v]) => `    ${q(k)}: ${q(v)},`), '}');
    args.push('headers=headers');
  }
  const j = jsonBody(req);
  if (req.form.length) {
    const files = req.form.filter((f) => f.file), fields = req.form.filter((f) => !f.file);
    if (fields.length) { out.push('', 'data = {', ...fields.map((f) => `    ${q(f.name)}: ${q(f.value)},`), '}'); args.push('data=data'); }
    if (files.length) { out.push('', 'files = {', ...files.map((f) => `    ${q(f.name)}: open(${q(f.value)}, "rb"),`), '}'); args.push('files=files'); }
  } else if (j !== undefined) { out.push('', `json_data = ${py(j)}`); args.push('json=json_data'); }
  else if (req.body != null) { out.push('', `data = ${q(req.body)}`); args.push('data=data'); }
  if (req.user) { const [u, ...p] = req.user.split(':'); args.push(`auth=(${q(u)}, ${q(p.join(':'))})`); }
  if (req.insecure) args.push('verify=False');
  const m = req.method.toLowerCase();
  const call = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options'].includes(m) ? `requests.${m}(${args.join(', ')})` : `requests.request(${q(req.method)}, ${args.join(', ')})`;
  out.push('', `response = ${call}`, 'print(response.status_code)', 'print(response.text)');
  return out.join('\n');
}

function toGo(req) {
  const imp = new Set(['fmt', 'io', 'net/http']);
  const goStr = (s) => (!s.includes('`') && !s.includes('\r') ? '`' + s + '`' : q(s));
  const body = [];
  let reader = 'nil';
  if (req.form.length) {
    ['bytes', 'mime/multipart'].forEach((x) => imp.add(x));
    body.push('\tvar buf bytes.Buffer', '\tmw := multipart.NewWriter(&buf)');
    for (const f of req.form) {
      if (!f.file) { body.push(`\tmw.WriteField(${q(f.name)}, ${q(f.value)})`); continue; }
      ['os', 'path/filepath'].forEach((x) => imp.add(x));
      body.push(`\tf, err := os.Open(${q(f.value)})`, '\tif err != nil {', '\t\tpanic(err)', '\t}',
        `\tpart, _ := mw.CreateFormFile(${q(f.name)}, filepath.Base(${q(f.value)}))`, '\tio.Copy(part, f)', '\tf.Close()');
    }
    body.push('\tmw.Close()', '');
    reader = '&buf';
  } else if (req.body != null) {
    imp.add('strings');
    body.push(`\tbody := strings.NewReader(${goStr(req.body)})`, '');
    reader = 'body';
  }
  body.push(`\treq, err := http.NewRequest(${q(req.method)}, ${q(req.url)}, ${reader})`, '\tif err != nil {', '\t\tpanic(err)', '\t}');
  for (const [k, v] of req.headers) body.push(`\treq.Header.Set(${q(k)}, ${q(v)})`);
  if (req.form.length) body.push('\treq.Header.Set("Content-Type", mw.FormDataContentType())');
  if (req.user) { const [u, ...p] = req.user.split(':'); body.push(`\treq.SetBasicAuth(${q(u)}, ${q(p.join(':'))})`); }
  let client = 'http.DefaultClient';
  if (req.insecure) {
    imp.add('crypto/tls');
    body.push('', '\t// -k: skip TLS certificate checks. Only for testing.', '\tclient := &http.Client{Transport: &http.Transport{TLSClientConfig: &tls.Config{InsecureSkipVerify: true}}}');
    client = 'client';
  }
  body.push('', `\tresp, err := ${client}.Do(req)`, '\tif err != nil {', '\t\tpanic(err)', '\t}', '\tdefer resp.Body.Close()', '',
    '\tdata, err := io.ReadAll(resp.Body)', '\tif err != nil {', '\t\tpanic(err)', '\t}', '\tfmt.Println(resp.Status)', '\tfmt.Println(string(data))');
  return ['package main', '', 'import (', ...[...imp].sort().map((x) => `\t"${x}"`), ')', '', 'func main() {', ...body, '}'].join('\n');
}
export const CURL_LANGS = { javascript: ['JavaScript fetch', toFetch], python: ['Python requests', toPython], go: ['Go net/http', toGo] };

// ---- SQL formatter ----
// ponytail: a token-based formatter for everyday queries; CREATE TABLE columns and CASE stay on one line.
const SQL_KW = new Set(('select from where and or not in is null like ilike between exists as on using join inner left right full outer cross natural group by order having limit offset ' +
  'union all intersect except distinct insert into values update set delete create table alter drop add column index view primary key foreign references default ' +
  'case when then else end asc desc with recursive returning conflict do nothing over partition window rows range unbounded preceding following current row ' +
  'true false if replace temporary temp unique check constraint cascade truncate fetch first next only top lateral filter within any some interval collate escape').split(' '));
const SQL_FN = new Set('count sum avg min max coalesce nullif cast extract substring trim upper lower length round now date concat abs floor ceil row_number rank dense_rank lag lead first_value last_value string_agg array_agg json_agg greatest least to_char date_trunc ifnull isnull convert'.split(' '));
const CLAUSES = ['SELECT DISTINCT', 'SELECT', 'FROM', 'WHERE', 'GROUP BY', 'ORDER BY', 'HAVING', 'LIMIT', 'OFFSET', 'VALUES', 'SET', 'UPDATE', 'DELETE FROM', 'INSERT INTO', 'WITH RECURSIVE', 'WITH', 'RETURNING', 'WINDOW', 'ON CONFLICT', 'FETCH FIRST', 'FETCH NEXT'];
const BREAKERS = ['UNION ALL', 'UNION', 'INTERSECT', 'EXCEPT'];
const JOINS = /^((NATURAL )?((LEFT|RIGHT|FULL)( OUTER)?|INNER|CROSS) )?JOIN$/;
const SQL_TOKEN = /--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|'(?:[^']|'')*'?|"(?:[^"]|"")*"?|`[^`]*`?|\d+(?:\.\d+)?(?:e[+-]?\d+)?|::|:\w+|[\w$#@]+|<>|<=|>=|!=|\|\||->>|->|[^\s\w]/gi;

// sqlFormat lays SQL out one clause per line. opts: {indent: 2|4|'tab', kw: 'upper'|'lower'|'keep', minify}
export function sqlFormat(text, { indent = 2, kw = 'upper', minify = false } = {}) {
  const toks = text.match(SQL_TOKEN) || [];
  const isWord = (t) => /^[a-z_][\w$#@]*$/i.test(t);
  const isKw = (t) => isWord(t) && SQL_KW.has(t.toLowerCase());
  const caseOf = (t) => (!isWord(t) || !(SQL_KW.has(t.toLowerCase()) || SQL_FN.has(t.toLowerCase())) ? t : kw === 'upper' ? t.toUpperCase() : kw === 'lower' ? t.toLowerCase() : t);
  const pad = indent === 'tab' ? '\t' : ' '.repeat(+indent);
  const lines = [];
  let line = null, prev = '', prev2 = '';
  const nl = (level) => { if (minify) return; if (line && line.text) lines.push(line); line = { level, text: '' }; };
  const put = (t) => {
    line ??= { level: 0, text: '' };
    const tight = !line.text || /^[,;).\]]$|^::$/.test(t) || /^[(.[]$|^::$/.test(prev) ||
      (t === '(' && isWord(prev) && (!SQL_KW.has(prev.toLowerCase()) || SQL_FN.has(prev.toLowerCase())) && !/^(INTO|TABLE|JOIN|EXISTS|USING|AS)$/i.test(prev2)) ||
      (/^[-+]$/.test(prev) && /^([=<>!(,]|<>|<=|>=|!=)$|^(SELECT|WHERE|AND|OR|THEN|ELSE|WHEN|RETURN)$/i.test(prev2));
    line.text += (tight ? '' : ' ') + t;
    prev2 = prev; prev = t.split(' ').pop();
  };
  let stack = [{ base: 0, depth: 0 }], between = false;
  const top = () => stack[stack.length - 1];
  const peekWords = (i, n) => { const out = []; for (let j = i; j < toks.length && out.length < n; j++) { if (/^(--|\/\*)/.test(toks[j])) continue; if (!isWord(toks[j])) break; out.push(toks[j].toUpperCase()); } return out; };
  const nextSig = (i) => { for (let j = i; j < toks.length; j++) if (!/^(--|\/\*)/.test(toks[j])) return toks[j].toUpperCase(); return ''; };
  for (let i = 0; i < toks.length; i++) {
    let t = toks[i];
    const f = top();
    if (t.startsWith('--')) { if (minify) put(`/* ${t.slice(2).trim()} */`); else { put(t); nl(f.base + 1); } continue; }
    if (t.startsWith('/*')) { put(t); continue; }
    if (isWord(t) && f.depth === 0) {
      const ws = peekWords(i, 4);
      let hit = '';
      for (let n = Math.min(4, ws.length); n > 0 && !hit; n--) { const p = ws.slice(0, n).join(' '); if (CLAUSES.includes(p) || BREAKERS.includes(p) || JOINS.test(p)) hit = p; }
      if (hit) {
        const n = hit.split(' ').length;
        const words = toks.slice(i, i + 50).filter((x) => isWord(x)).slice(0, n).map(caseOf).join(' ');
        let k = i, seen = 0;
        while (seen < n) { if (isWord(toks[k])) seen++; k++; }
        i = k - 1;
        if (JOINS.test(hit)) { nl(f.base + 1); put(words); }
        else if (BREAKERS.includes(hit)) { nl(f.base); put(words); nl(f.base); }
        else { nl(f.base); put(words); nl(f.base + 1); }
        between = false;
        continue;
      }
      const u = t.toUpperCase();
      if ((u === 'AND' || u === 'OR') && !between) { nl(f.base + 1); put(caseOf(t)); continue; }
      if (u === 'AND') between = false;
      if (u === 'BETWEEN') between = true;
    }
    if (t === '(') {
      if (/^(SELECT|WITH)$/.test(nextSig(i + 1))) { put('('); stack.push({ base: f.base + 2, depth: 0 }); continue; }
      f.depth++; put('('); continue;
    }
    if (t === ')') {
      if (f.depth > 0) { f.depth--; put(')'); continue; }
      if (stack.length > 1) { stack.pop(); nl(top().base + 1); put(')'); continue; }
      put(')'); continue;
    }
    if (t === ',' && f.depth === 0) { put(','); nl(f.base + 1); continue; }
    if (t === ';') { put(';'); stack = [{ base: 0, depth: 0 }]; if (!minify) { nl(0); lines.push({ level: 0, text: '' }); } continue; }
    put(caseOf(t));
  }
  if (line && line.text) lines.push(line);
  if (minify) return lines.map((l) => l.text).join(' ').trim();
  while (lines.length && !lines[lines.length - 1].text) lines.pop();
  return lines.map((l) => (l.text ? pad.repeat(l.level) + l.text : '')).join('\n');
}

// ---- paste detection (home page) ----
// detectPaste guesses which tool fits a pasted text. Returns {slug, name, what, state} or null.
export function detectPaste(text) {
  const s = text.trim();
  if (!s || s.length > 2_000_000) return null;
  const hit = (slug, name, what, state) => ({ slug, name, what, state });
  if (/^curl\s/i.test(s)) return hit('curl', 'cURL to Code', 'a cURL command', { text: s });
  if (/^(Bearer\s+)?eyJ[\w-]*\.eyJ[\w-]*\.[\w-]*$/.test(s)) return hit('jwt', 'JWT Decoder', 'a JWT', { text: s });
  if (/^[{[]/.test(s) && !jsonParse(s).error) return hit('json', 'JSON Formatter', 'JSON', { text: s });
  if (/^(select\s[\s\S]*\sfrom\s|insert\s+into\s|update\s+\S+\s+set\s|delete\s+from\s|with\s+(recursive\s+)?\w+\s+as\s*\(|(create|alter|drop)\s+(table|view|index|unique\s+index|schema|database)\s)/i.test(s)) return hit('sql', 'SQL Formatter', 'SQL', { text: s });
  if (/^\d{10}(\d{3})?$/.test(s)) return hit('timestamp', 'Timestamp Converter', 'a Unix timestamp', { text: s });
  if (uuidInfo(s)) return hit('uuid', 'UUID Generator', 'a UUID', { check: s });
  if (/^https?:\/\/\S+$/.test(s) && /%[0-9a-f]{2}/i.test(s)) return hit('url', 'URL Encoder', 'an encoded URL', { text: s, mode: 'decode' });
  if (/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$|^(rgb|hsl)a?\(/i.test(s) && colorParse(s)) return hit('color', 'Color Converter', 'a colour', { text: s });
  if (/^(@(yearly|annually|monthly|weekly|daily|midnight|hourly)|[\d*,/-]+( [\d*,/A-Za-z-]+){4})$/.test(s)) {
    try { cronParse(s); return hit('cron', 'Cron Explainer', 'a cron schedule', { text: s }); } catch { /* not cron */ }
  }
  return null;
}
// openTool saves text into a tool's per-tab state and opens it (each tool reads 'devshire-tool-<slug>').
export function openTool(slug, state) {
  const key = 'devshire-tool-' + slug;
  try {
    let old = {};
    try { old = JSON.parse(sessionStorage.getItem(key)) || {}; } catch { /* bad or missing state */ }
    sessionStorage.setItem(key, JSON.stringify({ ...old, ...state }));
  } catch { /* storage blocked: the tool opens empty */ }
  location.href = '/tools/' + slug;
}

// ---- Password ----
export const PW_SETS = { lower: 'abcdefghijklmnopqrstuvwxyz', upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', digits: '0123456789', symbols: '!#$%&*+-=?@^_~()[]{}<>.,:;/' };
const LOOKALIKE = /[Il1O0o|]/g;
const pools = (sets, plain) => sets.map((k) => (plain ? PW_SETS[k].replace(LOOKALIKE, '') : PW_SETS[k])).filter(Boolean);
// randInt: uniform 0..n-1 from the browser's secure generator (rejection sampling, so no bias).
function randInt(n) {
  const a = new Uint32Array(1), lim = 2 ** 32 - (2 ** 32 % n);
  do crypto.getRandomValues(a); while (a[0] >= lim);
  return a[0] % n;
}
// password makes one password with at least one character from each chosen set.
export function password({ length = 16, sets = ['lower', 'upper', 'digits', 'symbols'], plain = false } = {}) {
  const ps = pools(sets, plain);
  if (!ps.length) throw new Error('Choose at least one kind of character.');
  const all = ps.join('');
  const out = ps.map((p) => p[randInt(p.length)]).slice(0, length);
  while (out.length < length) out.push(all[randInt(all.length)]);
  for (let i = out.length - 1; i > 0; i--) { const j = randInt(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out.join('');
}
// passwordStrength: bits of randomness for these settings, and a plain label.
export function passwordStrength({ length = 16, sets = [], plain = false } = {}) {
  const n = pools(sets, plain).join('').length;
  const bits = n ? Math.round(length * Math.log2(n)) : 0;
  return { bits, label: bits < 45 ? 'Weak' : bits < 65 ? 'Fair' : bits < 100 ? 'Strong' : 'Very strong' };
}

// ---- Colour ----
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
// colorParse reads #rgb, #rgba, #rrggbb, #rrggbbaa, rgb()/rgba() and hsl()/hsla(), old (commas) or new
// (spaces and /) syntax. Returns {r, g, b, a} with r/g/b 0-255 and a 0-1, or null.
export function colorParse(input) {
  const s = input.trim().toLowerCase().replace(/;$/, '');
  let m = /^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(s);
  if (m) {
    const x = m[1].length < 5 ? [...m[1]].map((c) => c + c).join('') : m[1];
    const n = (i) => parseInt(x.slice(i, i + 2), 16);
    return { r: n(0), g: n(2), b: n(4), a: x.length === 8 ? +(n(6) / 255).toFixed(3) : 1 };
  }
  m = /^(rgb|hsl)a?\((.*)\)$/.exec(s);
  if (!m) return null;
  const parts = m[2].split(/\s*[,/]\s*|\s+/).filter(Boolean);
  if ((parts.length !== 3 && parts.length !== 4) || !parts.every((p) => /^[+-]?(\d+\.?\d*|\.\d+)(%|deg)?$/.test(p))) return null;
  const val = (p, full) => (p.endsWith('%') ? (parseFloat(p) / 100) * full : parseFloat(p));
  const a = parts[3] === undefined ? 1 : +clamp(val(parts[3], 1), 0, 1).toFixed(3);
  if (m[1] === 'rgb') {
    const [r, g, b] = parts.slice(0, 3).map((p) => Math.round(clamp(val(p, 255), 0, 255)));
    return { r, g, b, a };
  }
  const [r, g, b] = hslToRgb(parseFloat(parts[0]), clamp(parseFloat(parts[1]) / 100, 0, 1), clamp(parseFloat(parts[2]) / 100, 0, 1));
  return { r, g, b, a };
}
function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360;
  const k = (n) => (n + h / 30) % 12, A = s * Math.min(l, 1 - l);
  return [0, 8, 4].map((n) => Math.round(255 * (l - A * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))));
}
export function rgbToHsl({ r, g, b }) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = d === 0 ? 0 : max === r ? 60 * (((g - b) / d) % 6) : max === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
  if (h < 0) h += 360;
  return [Math.round(h) % 360, Math.round(s * 100), Math.round(l * 100)];
}
// colorFormats prints a parsed colour as HEX, RGB and HSL (with alpha when it isn't 1).
export function colorFormats(c) {
  const hx = (v) => v.toString(16).padStart(2, '0');
  const [h, s, l] = rgbToHsl(c);
  const op = c.a < 1;
  return {
    hex: '#' + hx(c.r) + hx(c.g) + hx(c.b) + (op ? hx(Math.round(c.a * 255)) : ''),
    rgb: op ? `rgba(${c.r}, ${c.g}, ${c.b}, ${c.a})` : `rgb(${c.r}, ${c.g}, ${c.b})`,
    hsl: op ? `hsla(${h}, ${s}%, ${l}%, ${c.a})` : `hsl(${h}, ${s}%, ${l}%)`,
  };
}
// contrast: WCAG contrast ratio between two colours (alpha ignored), 1 to 21.
export function contrast(a, b) {
  const lum = ({ r, g, b: bl }) => [r, g, bl].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return Math.round(((x + 0.05) / (y + 0.05)) * 100) / 100;
}

// ---- JSON to TypeScript ----
const pascal = (s) => String(s).replace(/[^A-Za-z0-9]+(.)?/g, (_, c) => (c ? c.toUpperCase() : '')).replace(/^./, (c) => c.toUpperCase()).replace(/^(\d)/, '_$1');
const singular = (s) => s.replace(/ies$/i, 'y').replace(/([^s])s$/i, '$1');
// jsonToTs turns sample JSON into TypeScript interfaces. Objects in the same array are merged;
// keys missing from some of them become optional (?). Returns {out} or {error, line, col}.
export function jsonToTs(text, rootName = 'Root') {
  const p = jsonParse(text);
  if (p.error) return p;
  const decls = [], used = new Set();
  const name = (want) => {
    const base = pascal(want) || 'Item';
    let n = base, i = 2;
    while (used.has(n)) n = base + i++;
    used.add(n);
    return n;
  };
  const typeOf = (vals, hint) => {
    const kinds = new Set(), arrays = [], objects = [];
    for (const v of vals) {
      if (v === null) kinds.add('null');
      else if (Array.isArray(v)) arrays.push(v);
      else if (typeof v === 'object') objects.push(v);
      else kinds.add(typeof v === 'bigint' ? 'number' : typeof v);
    }
    const out = [...kinds].filter((k) => k !== 'null');
    if (objects.length) out.unshift(iface(objects, hint));
    if (arrays.length) {
      const items = arrays.flat();
      const t = items.length ? typeOf(items, singular(hint) === hint ? hint + 'Item' : singular(hint)) : 'unknown';
      out.push(/[ |]/.test(t) ? `(${t})[]` : t + '[]');
    }
    if (kinds.has('null')) out.push('null');
    return out.join(' | ') || 'unknown';
  };
  const iface = (objects, hint) => {
    const keys = [...new Set(objects.flatMap(Object.keys))];
    if (!keys.length) return 'Record<string, unknown>';
    const n = name(hint), at = decls.push('') - 1; // reserve the slot so parents print before children
    const lines = keys.map((k) => {
      const have = objects.filter((o) => Object.hasOwn(o, k));
      const key = /^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k);
      return `  ${key}${have.length < objects.length ? '?' : ''}: ${typeOf(have.map((o) => o[k]), k)};`;
    });
    decls[at] = `export interface ${n} {\n${lines.join('\n')}\n}`;
    return n;
  };
  const root = pascal(rootName) || 'Root';
  const v = p.value;
  if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length) {
    typeOf([v], root); // the root interface takes the first slot
  } else {
    used.add(root);
    decls.unshift(`export type ${root} = ${typeOf([v], root)};`);
  }
  return { out: decls.join('\n\n') + '\n' };
}

// ---- Number bases ----
const PREFIX = { '0x': 16, '0b': 2, '0o': 8 };
const digitsOk = (s, base) => s.length > 0 && [...s].every((c) => { const d = parseInt(c, 36); return !Number.isNaN(d) && d < base; });
// baseParse reads a whole number of any size in base 2-36. Spaces, _ and , are ignored, and a
// 0x / 0b / 0o prefix is used when the digits don't fit the chosen base. Returns a BigInt or throws.
export function baseParse(input, base = 10) {
  let s = input.trim().toLowerCase().replace(/[\s_,]/g, '');
  const neg = s[0] === '-';
  if (neg || s[0] === '+') s = s.slice(1);
  if (!s) throw new Error('Type a number.');
  if (s.length > 4000) throw new Error('That number is too long (4,000 digits at most).');
  if (!digitsOk(s, base) && PREFIX[s.slice(0, 2)]) { base = PREFIX[s.slice(0, 2)]; s = s.slice(2); }
  const bad = [...s].find((c) => { const d = parseInt(c, 36); return Number.isNaN(d) || d >= base; });
  if (bad !== undefined || !s) throw new Error(bad === undefined ? 'Type a number after the prefix.' : `"${bad}" is not a base-${base} digit.`);
  const B = BigInt(base);
  let n = 0n;
  for (const c of s) n = n * B + BigInt(parseInt(c, 36));
  return neg ? -n : n;
}
export const baseFormat = (n, base) => (n < 0n ? '-' + (-n).toString(base) : n.toString(base));

// ---- time zones: Intl does the daylight-saving maths; nothing is bundled ----
const TZ_FMT = new Map();
function tzParts(zone, ms) {
  let f = TZ_FMT.get(zone);
  if (!f) TZ_FMT.set(zone, (f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', weekday: 'short' })));
  const p = {};
  for (const { type, value } of f.formatToParts(ms)) p[type] = type === 'weekday' ? value : +value;
  return p;
}
export const tzValid = (zone) => { try { tzParts(zone, 0); return true; } catch { return false; } };
// tzOffset: minutes ahead of UTC in `zone` at instant `ms` (Kolkata = 330).
export function tzOffset(zone, ms) {
  const p = tzParts(zone, ms);
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000) / 60000);
}
// tzLocal: wall-clock fields of instant `ms` in `zone`.
export function tzLocal(zone, ms) {
  const p = tzParts(zone, ms);
  return { y: p.year, mo: p.month, d: p.day, h: p.hour, mi: p.minute, wd: p.weekday };
}
// tzToUtc: the instant when a zone's clock shows y-mo-d h:mi. In the spring-forward gap the
// time does not exist and moves forward (2:30 → 3:30); in the autumn repeat the first one is used.
export function tzToUtc(zone, y, mo, d, h, mi) {
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  const before = tzOffset(zone, wall - 864e5), after = tzOffset(zone, wall + 864e5);
  const ok = [before, after].map((o) => wall - o * 6e4).filter((t, i) => tzOffset(zone, t) === [before, after][i]);
  if (ok.length === 2 && ok[0] !== ok[1]) return { ms: Math.min(...ok), note: 'repeat' };
  if (ok.length) return { ms: ok[0], note: null };
  return { ms: wall - before * 6e4, note: 'gap' };
}
// tzAbbr: a short name like IST, EST, BST or AEDT when one exists, else ''. Each English locale
// knows a few (en-IN has IST, en-AU has AEDT), so ask each in turn.
const ABBR_FMT = new Map();
export function tzAbbr(zone, ms) {
  for (const loc of ['en-US', 'en-GB', 'en-IN', 'en-AU']) {
    const k = loc + zone;
    if (!ABBR_FMT.has(k)) ABBR_FMT.set(k, new Intl.DateTimeFormat(loc, { timeZone: zone, timeZoneName: 'short' }));
    const v = ABBR_FMT.get(k).formatToParts(ms).find((p) => p.type === 'timeZoneName')?.value || '';
    if (/^[A-Z]{2,5}$/.test(v) && v !== 'UTC') return v;
  }
  return '';
}
const sign = (n) => (n < 0 ? '−' : '+');
const hm = (m) => { m = Math.abs(m); return `${Math.floor(m / 60)}${m % 60 ? ':' + String(m % 60).padStart(2, '0') : ''}`; };
export const tzOffsetText = (m) => (m ? `UTC${sign(m)}${hm(m)}` : 'UTC');
export function tzDiffText(m) {
  if (!m) return 'same time';
  const a = Math.abs(m);
  return `${sign(m)}${Math.floor(a / 60) ? Math.floor(a / 60) + 'h' : ''}${a % 60 ? (a >= 60 ? ' ' : '') + (a % 60) + 'm' : ''}`;
}
// Browsers still list some zones by their old names (Asia/Calcutta); show the current ones.
const TZ_RENAMED = { Calcutta: 'Kolkata', Katmandu: 'Kathmandu', Saigon: 'Ho_Chi_Minh', Rangoon: 'Yangon', Kiev: 'Kyiv', Godthab: 'Nuuk', Faeroe: 'Faroe', Truk: 'Chuuk', Ponape: 'Pohnpei', Enderbury: 'Kanton' };
export const tzName = (zone) => zone.replace(/[^/]+$/, (c) => TZ_RENAMED[c] || c);
export const tzCity = (zone) => tzName(zone).split('/').pop().replace(/_/g, ' ');
// tzCanon: the browser's own ID for a zone, so Asia/Kolkata and Asia/Calcutta count as one.
const tzCanon = (zone) => new Intl.DateTimeFormat('en-US', { timeZone: zone }).resolvedOptions().timeZone;
// Common names people search for that are not in the zone IDs.
export const TZ_ALIASES = {
  India: 'Asia/Kolkata', Bengaluru: 'Asia/Kolkata', Bangalore: 'Asia/Kolkata', Mumbai: 'Asia/Kolkata', Delhi: 'Asia/Kolkata', 'New Delhi': 'Asia/Kolkata',
  Chennai: 'Asia/Kolkata', Hyderabad: 'Asia/Kolkata', Pune: 'Asia/Kolkata', Calcutta: 'Asia/Kolkata', IST: 'Asia/Kolkata',
  'San Francisco': 'America/Los_Angeles', Seattle: 'America/Los_Angeles', 'Silicon Valley': 'America/Los_Angeles', PST: 'America/Los_Angeles', PDT: 'America/Los_Angeles',
  Boston: 'America/New_York', Washington: 'America/New_York', Miami: 'America/New_York', Atlanta: 'America/New_York', EST: 'America/New_York', EDT: 'America/New_York',
  Dallas: 'America/Chicago', Austin: 'America/Chicago', Houston: 'America/Chicago', CST: 'America/Chicago', MST: 'America/Denver',
  USA: 'America/New_York', Canada: 'America/Toronto', Brazil: 'America/Sao_Paulo', Mexico: 'America/Mexico_City',
  UK: 'Europe/London', England: 'Europe/London', Manchester: 'Europe/London', Ireland: 'Europe/Dublin', GMT: 'UTC', UTC: 'UTC',
  Germany: 'Europe/Berlin', Munich: 'Europe/Berlin', France: 'Europe/Paris', Spain: 'Europe/Madrid', Italy: 'Europe/Rome', Netherlands: 'Europe/Amsterdam',
  Switzerland: 'Europe/Zurich', Poland: 'Europe/Warsaw', CET: 'Europe/Paris', Russia: 'Europe/Moscow', Turkey: 'Europe/Istanbul',
  UAE: 'Asia/Dubai', 'Abu Dhabi': 'Asia/Dubai', 'Saudi Arabia': 'Asia/Riyadh', Israel: 'Asia/Jerusalem', 'Tel Aviv': 'Asia/Jerusalem', Egypt: 'Africa/Cairo',
  Nigeria: 'Africa/Lagos', Kenya: 'Africa/Nairobi', 'South Africa': 'Africa/Johannesburg', 'Cape Town': 'Africa/Johannesburg',
  Pakistan: 'Asia/Karachi', Bangladesh: 'Asia/Dhaka', Nepal: 'Asia/Kathmandu', 'Sri Lanka': 'Asia/Colombo', China: 'Asia/Shanghai', Beijing: 'Asia/Shanghai',
  Japan: 'Asia/Tokyo', JST: 'Asia/Tokyo', Korea: 'Asia/Seoul', Philippines: 'Asia/Manila', Vietnam: 'Asia/Ho_Chi_Minh', Thailand: 'Asia/Bangkok',
  Indonesia: 'Asia/Jakarta', Malaysia: 'Asia/Kuala_Lumpur', SGT: 'Asia/Singapore', Australia: 'Australia/Sydney', AEST: 'Australia/Sydney', Canberra: 'Australia/Sydney',
  'New Zealand': 'Pacific/Auckland', Wellington: 'Pacific/Auckland',
  BST: 'Europe/London', ET: 'America/New_York', CT: 'America/Chicago', MT: 'America/Denver', PT: 'America/Los_Angeles', CDT: 'America/Chicago', MDT: 'America/Denver',
  AKST: 'America/Anchorage', HST: 'Pacific/Honolulu', AST: 'America/Halifax', ADT: 'America/Halifax', NST: 'America/St_Johns', BRT: 'America/Sao_Paulo', ART: 'America/Argentina/Buenos_Aires',
  WET: 'Europe/Lisbon', CEST: 'Europe/Paris', EET: 'Europe/Athens', EEST: 'Europe/Athens', MSK: 'Europe/Moscow', GST: 'Asia/Dubai', PKT: 'Asia/Karachi', NPT: 'Asia/Kathmandu',
  HKT: 'Asia/Hong_Kong', KST: 'Asia/Seoul', WIB: 'Asia/Jakarta', PHT: 'Asia/Manila', AWST: 'Australia/Perth', ACST: 'Australia/Adelaide', AEDT: 'Australia/Sydney',
  NZST: 'Pacific/Auckland', NZDT: 'Pacific/Auckland', SAST: 'Africa/Johannesburg', WAT: 'Africa/Lagos', EAT: 'Africa/Nairobi', CAT: 'Africa/Maputo',
};
// Short names with more than one meaning. The first is what a bare "IST" means here; the search
// list shows them all, so nobody is silently sent to the wrong country.
export const TZ_ALSO = {
  IST: [['India', 'Asia/Kolkata'], ['Ireland', 'Europe/Dublin'], ['Israel', 'Asia/Jerusalem']],
  CST: [['US Central', 'America/Chicago'], ['China', 'Asia/Shanghai'], ['Cuba', 'America/Havana']],
  BST: [['UK', 'Europe/London'], ['Bangladesh', 'Asia/Dhaka']],
  AST: [['Atlantic', 'America/Halifax'], ['Arabia', 'Asia/Riyadh']],
  EST: [['US Eastern', 'America/New_York'], ['Australia', 'Australia/Sydney']],
  MST: [['US Mountain', 'America/Denver'], ['Malaysia', 'Asia/Kuala_Lumpur']],
  GST: [['Gulf', 'Asia/Dubai'], ['South Georgia', 'Atlantic/South_Georgia']],
};
// tzSearchNames: every list entry for the city search, ambiguous short names once per meaning.
export const tzSearchNames = (zones = tzZones()) => [...zones.map((z) => tzOption(z)),
  ...Object.entries(TZ_ALIASES).flatMap(([name, z]) => (TZ_ALSO[name] ? TZ_ALSO[name].map(([where, zz]) => tzOption(zz, `${name}, ${where}`)) : [tzOption(z, name)]))];
// tzZones: every zone this browser knows (400+), always including UTC.
export function tzZones() {
  let list = [];
  try { list = Intl.supportedValuesOf('timeZone'); } catch { list = [...new Set(Object.values(TZ_ALIASES))]; }
  return list.includes('UTC') ? list : ['UTC', ...list];
}
// tzOption: the text shown in the city search list, which tzFind reads back.
export const tzOption = (zone, name = tzCity(zone)) => `${name} (${tzName(zone)})`;
const squash = (s) => s.toLowerCase().replace(/[\s_.,'-]+/g, '');
// tzFind: a zone from what someone typed: "Asia/Kolkata", "kolkata", "new york", "India", "PST" or a list entry.
export function tzFind(text, zones = tzZones()) {
  const t = String(text).trim();
  if (!t) return null;
  const id = /\(([^()]+)\)\s*$/.exec(t)?.[1] ?? t;
  const listed = zones.find((z) => z === id || tzName(z) === id);
  // Bare ICU legacy ids (BST is Dhaka there, EST has no DST) must lose to TZ_ALIASES below.
  if (listed || (id.includes('/') && tzValid(id))) return tzCanon(listed || id);
  const q = squash(t);
  const exact = zones.find((z) => [z, tzName(z), tzCity(z), z.split('/').pop()].some((n) => squash(n) === q));
  if (exact) return tzCanon(exact);
  const alias = Object.keys(TZ_ALIASES).find((k) => squash(k) === q);
  if (alias) return tzCanon(TZ_ALIASES[alias]);
  const near = q.length >= 3 && zones.find((z) => squash(tzCity(z)).startsWith(q));
  return near ? tzCanon(near) : null;
}
// tzPlanner: 24 one-hour cells starting at `startMs` (midnight in the first zone). For each zone,
// each cell's local start time and whether the whole hour falls in working hours (9:00 to 18:00).
export function tzPlanner(zones, startMs, work = [9 * 60, 18 * 60]) {
  const rows = zones.map((zone) => Array.from({ length: 24 }, (_, i) => {
    const l = tzLocal(zone, startMs + i * 36e5), m = l.h * 60 + l.mi;
    return { h: l.h, mi: l.mi, work: m >= work[0] && m + 60 <= work[1], night: l.h < 7 || l.h >= 22 };
  }));
  const overlap = Array.from({ length: 24 }, (_, i) => rows.length > 0 && rows.every((r) => r[i].work));
  return { rows, overlap };
}
// tzNextChange: the first clock change in `zone` after `ms` and within `days`, as
// { at, from, to } (offsets in minutes), or null. A day at a time, then halving to the minute.
export function tzNextChange(zone, ms, days = 56) {
  ms = Math.floor(ms / 6e4) * 6e4;
  const o = tzOffset(zone, ms);
  for (let d = 1; d <= days; d++) {
    let hi = ms + d * 864e5;
    if (tzOffset(zone, hi) === o) continue;
    let lo = hi - 864e5;
    while (hi - lo > 6e4) { const mid = lo + Math.floor((hi - lo) / 12e4) * 6e4; if (tzOffset(zone, mid) === o) lo = mid; else hi = mid; }
    return { at: hi, from: o, to: tzOffset(zone, hi) };
  }
  return null;
}
// Add-to-calendar: links and an .ics file, all in UTC so no calendar has to guess a zone.
const icsTime = (ms) => new Date(ms).toISOString().replace(/[-:]|\.\d+/g, '');
export const gcalUrl = (title, start, end, details) => 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${icsTime(start)}/${icsTime(end)}`, details });
export const outlookUrl = (title, start, end, body) => 'https://outlook.live.com/calendar/0/action/compose?' + new URLSearchParams({ rru: 'addevent', subject: title, startdt: new Date(start).toISOString(), enddt: new Date(end).toISOString(), body });
export function icsEvent(title, start, end, details, now = Date.now()) {
  const esc = (t) => t.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
  const fold = (l) => l.match(/.{1,73}/gu).join('\r\n ');  // lines stay under 75 characters
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//DevShire//Time Zone Converter//EN', 'BEGIN:VEVENT', `UID:${start}-${now}@devshire.in`,
    `DTSTAMP:${icsTime(now)}`, `DTSTART:${icsTime(start)}`, `DTEND:${icsTime(end)}`, `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(details)}`, 'END:VEVENT', 'END:VCALENDAR']
    .map(fold).join('\r\n') + '\r\n';
}
// tzRanges: runs of true cells as [first, lastPlusOne] pairs, e.g. [false, true, true] → [[1, 3]].
export function tzRanges(cells) {
  const out = [];
  cells.forEach((on, i) => { if (on && !cells[i - 1]) out.push([i, i + 1]); else if (on) out[out.length - 1][1] = i + 1; });
  return out;
}
