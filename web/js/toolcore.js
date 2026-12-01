// Pure logic for /tools (tested in web/test/tools.test.mjs). No DOM here.

// ---- JSON ----
// jsonFormat parses text and prints it back. Returns {out} or {error, line, col}.
export function jsonFormat(text, { indent = 2, minify = false, sort = false } = {}) {
  const p = jsonParse(text);
  if (p.error) return p;
  let v = p.value;
  if (sort) v = sortKeys(v);
  return { out: minify ? JSON.stringify(v) : JSON.stringify(v, null, indent === 'tab' ? '\t' : +indent) };
}
// jsonParse returns {value} or {error, line, col}.
export function jsonParse(text) {
  try {
    return { value: JSON.parse(text) };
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
    const s = x == null ? '' : typeof x === 'object' ? JSON.stringify(x) : String(x);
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
