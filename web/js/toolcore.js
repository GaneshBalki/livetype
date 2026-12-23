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
    const error = msg.replace(/^JSON\.parse: /, '').replace(/ (in JSON )?at (position \d+|line \d+ column \d+).*$/, '').replace(/, (\.\.\.)?".*$/s, '');
    const ff = /at line (\d+) column (\d+)/.exec(msg); // Firefox gives line and column, not a position
    if (ff) return { error, line: +ff[1], col: +ff[2] };
    const m = /position (\d+)/.exec(msg);
    let at = m ? +m[1] : -1;
    if (at < 0) at = errorAt(text.replace(/^\uFEFF/, '')); // Chrome's "Unexpected token" names no position
    const line = at < 0 ? 0 : text.slice(0, at).split('\n').length;
    const col = at < 0 ? 0 : at - text.lastIndexOf('\n', at - 1);
    // Breaking at the very end means the text was cut off; say that instead of "Expected ','".
    if (at >= text.trimEnd().length && /[[{]/.test(text)) return { error: 'The JSON ends too early: a { or [ is never closed.', line, col };
    return { error, line, col };
  }
}
// errorAt returns where strict JSON first breaks (-1 if it doesn't).
function errorAt(s) {
  let i = 0;
  const ws = () => { while (i < s.length && ' \t\n\r'.includes(s[i])) i++; };
  const fail = () => { throw i; };
  const str = () => {
    for (i++; i < s.length; i++) {
      if (s[i] === '"') { i++; return; }
      if (s[i] < ' ') fail();
      if (s[i] === '\\') { i++; if (!'"\\/bfnrt'.includes(s[i]) && !(s[i] === 'u' && /^[\da-fA-F]{4}$/.test(s.slice(i + 1, i + 5)))) fail(); }
    }
    fail();
  };
  const val = () => {
    ws();
    const c = s[i], end = c === '{' ? '}' : ']';
    if (c === '{' || c === '[') {
      i++; ws();
      if (s[i] === end) { i++; return; }
      for (;;) {
        if (c === '{') { ws(); if (s[i] !== '"') fail(); str(); ws(); if (s[i] !== ':') fail(); i++; }
        val(); ws();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === end) { i++; return; }
        fail();
      }
    }
    if (c === '"') return str();
    const lit = /-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?|true|false|null/y;
    lit.lastIndex = i;
    if (!lit.exec(s)) fail();
    i = lit.lastIndex;
  };
  try { val(); ws(); return i < s.length ? i : -1; } catch (at) { return at; }
}
function sortKeys(v) {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])]));
  return v;
}

// pathJoin adds one step to a jq-style path: .order.items[0].sku, or ["odd key"] where a dot can't be used.
export function pathJoin(path, k) {
  const piece = typeof k === 'number' ? `[${k}]` : /^[A-Za-z_$][\w$]*$/.test(k) ? '.' + k : `[${JSON.stringify(k)}]`;
  return (path || (piece[0] === '[' ? '.' : '')) + piece;
}
// jsonQuery picks values by the same paths: .a.b[0], ["odd key"], [-1] for the last item, [*] or .* for every item.
// Returns {value, count, many} or {error}. ponytail: no filters or slices; jq in WASM is the upgrade if people ask.
const QSTEP = /\.([A-Za-z_$][\w$]*)|\.?\[\s*(-?\d+)\s*\]|\.?\[\s*("(?:[^"\\]|\\.)*")\s*\]|\.?\[\s*\*\s*\]|\.\*/y;
export function jsonQuery(v, q) {
  const s = q.trim().replace(/^\$/, '');
  if (s === '' || s === '.') return { value: v, count: 1, many: false };
  let list = [v], many = false;
  for (let i = 0; i < s.length;) {
    QSTEP.lastIndex = i;
    const m = QSTEP.exec(s);
    if (!m) return { error: `Can't read the path at "${s.slice(i, i + 12)}". Use .key, [0], ["key"] or [*].` };
    i = QSTEP.lastIndex;
    if (m[2] != null) list = list.filter(Array.isArray).map((x) => x.at(+m[2])).filter((x) => x !== undefined);
    else if (m[1] != null || m[3] != null) {
      const k = m[1] ?? JSON.parse(m[3]);
      list = list.filter((x) => x && typeof x === 'object' && !Array.isArray(x) && Object.hasOwn(x, k)).map((x) => x[k]);
    } else { many = true; list = list.flatMap((x) => (x && typeof x === 'object' ? Object.values(x) : [])); }
  }
  if (many) return { value: list, count: list.length, many };
  return list.length ? { value: list[0], count: 1, many } : { error: `Nothing at ${s}.` };
}
// jsonStats counts every value (objects and arrays included) and the deepest nesting.
export function jsonStats(v) {
  let values = 0, depth = 0;
  const walk = (x, d) => {
    values++;
    if (x && typeof x === 'object') { if (d >= depth) depth = d + 1; for (const k in x) walk(x[k], d + 1); }
  };
  walk(v, 0);
  return { values, depth };
}
// jsonView is the JSON Formatter in one call: parse, sort, filter by path, print. style is format, minify or
// string (the minified JSON as one escaped string). nested is true when the input is JSON saved inside a string.
export function jsonView(text, { indent = 2, style = 'format', sort = false, query = '' } = {}) {
  const p = jsonParse(text);
  if (p.error) return p;
  let v = sort ? sortKeys(p.value) : p.value;
  const r = jsonStats(v);
  r.nested = typeof v === 'string' && /^\s*[[{]/.test(v) && !jsonParse(v).error;
  if (query.trim()) {
    const q = jsonQuery(v, query);
    if (q.error) return { ...r, queryError: q.error };
    v = q.value; r.count = q.count; r.many = q.many;
  }
  const t = jsonText(v, style === 'format' ? (indent === 'tab' ? '\t' : +indent) : undefined);
  return { ...r, value: v, out: style === 'string' ? JSON.stringify(t) : t };
}
// errorSnippet shows the bad line with a ^ under the column, cut to about width characters around it.
export function errorSnippet(text, line, col, width = 60) {
  const src = (text.split('\n')[line - 1] ?? '').replace(/\r$/, '').replace(/\t/g, ' ');
  const start = Math.max(0, Math.min(col - 1 - (width >> 1), src.length - width));
  const lead = start ? '…' : '';
  return `${lead}${src.slice(start, start + width)}${start + width < src.length ? '…' : ''}\n${' '.repeat(Math.max(0, col - 1 - start) + lead.length)}^`;
}

// jsonRepair fixes the usual near-JSON (JSONC and JSON5 settings, Python dicts, log lines, cut-off text, JSON Lines)
// and lists every fix, so nothing changes silently. Returns {text, fixes: ['removed 2 trailing commas', …]} or {error}.
const pl = (n) => (n === 1 ? '' : 's');
const REPAIRS = {
  fence: () => 'removed the ``` code fence',
  unescape: () => 'turned \\" back into " (JSON copied out of a string)',
  comment: (n) => `removed ${n} comment${pl(n)}`,
  quote: (n) => `changed ${n} single- or curly-quoted string${pl(n)} to double quotes`,
  key: (n) => `put quotes around ${n} key${pl(n)}`,
  colon: (n) => `added ${n} missing colon${pl(n)}`,
  comma: (n) => `added ${n} missing comma${pl(n)}`,
  extra: (n) => `removed ${n} extra comma${pl(n)}`,
  trailing: (n) => `removed ${n} trailing comma${pl(n)}`,
  py: (n) => `changed ${n} Python True, False or None to JSON`,
  nan: (n) => `replaced ${n} NaN, Infinity or undefined with null`,
  word: (n) => `quoted ${n} bare word${pl(n)} as text`,
  num: (n) => `fixed ${n} number${pl(n)} JSON can't read (+1, .5, 0x1F; 007 kept as text)`,
  ctrl: (n) => `escaped ${n} raw line break${pl(n)} or tab${pl(n)} inside strings`,
  esc: (n) => `fixed ${n} invalid escape${pl(n)} such as \\' or \\x41`,
  open: () => 'closed a string left open',
  missing: (n) => `filled ${n} missing value${pl(n)} with null`,
  stray: (n) => `removed ${n} stray closing bracket${pl(n)}`,
  close: (n) => `closed ${n} bracket${pl(n)} left open (the text looked cut off)`,
  lines: (n) => `wrapped ${n} values (JSON Lines) in an array`,
};
const QUOTES = { '"': '"', "'": "'", '“': '”', '‘': '’' };
const ESC = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
const RNUM = /[+-]?(?:0[xX][\da-fA-F]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/y;
const RWORD = /[+-]?[\p{L}_$][\p{L}\p{N}_$]*/uy;
const RRUN = /[^\s,:{}[\]"']+/y;
export function jsonRepair(text) {
  const n = {};
  const fix = (k, c = 1) => { n[k] = (n[k] || 0) + c; };
  let s = text.replace(/^\uFEFF/, '').trim();
  const fence = /^```[^\n]*\n([\s\S]*?)\n?```$/.exec(s);
  if (fence) { s = fence[1]; fix('fence'); }
  if (/\\"/.test(s) && !/(^|[^\\])"/.test(s)) { s = s.replace(/\\(["\\])/g, '$1'); fix('unescape'); }
  // 1. Read tokens, forgiving quotes, comments, numbers and bare words.
  const toks = [];
  for (let i = 0; i < s.length;) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if ((c === '/' && s[i + 1] === '/') || c === '#') { const e = s.indexOf('\n', i); i = e < 0 ? s.length : e; fix('comment'); continue; }
    if (c === '/' && s[i + 1] === '*') { const e = s.indexOf('*/', i + 2); i = e < 0 ? s.length : e + 2; fix('comment'); continue; }
    if ('{}[]:,'.includes(c)) { toks.push({ t: c }); i++; continue; }
    const close = QUOTES[c];
    if (close) {
      if (c !== '"') fix('quote');
      let v = '';
      for (i++; ; ) {
        if (i >= s.length) { fix('open'); break; }
        const d = s[i];
        if (d === close || (c === '“' && d === '"')) { i++; break; }
        if (d === '\\') {
          const e = s[i + 1], hex = s.slice(i + 2, i + 6);
          if (e === 'u' && /^[\da-fA-F]{4}$/.test(hex)) { v += String.fromCharCode(parseInt(hex, 16)); i += 6; continue; }
          if (ESC[e] !== undefined) { v += ESC[e]; i += 2; continue; }
          fix('esc');
          if (e === 'x' && /^[\da-fA-F]{2}/.test(hex)) { v += String.fromCharCode(parseInt(hex.slice(0, 2), 16)); i += 4; continue; }
          if (e === "'") { v += "'"; i += 2; continue; }
          v += '\\'; i++; continue; // a lone backslash stays as text
        }
        if (d < ' ') fix('ctrl'); // JSON.stringify escapes it below
        v += d; i++;
      }
      toks.push({ t: 'str', v });
      continue;
    }
    RNUM.lastIndex = i;
    const m = RNUM.exec(s);
    if (m && !/[\w.$-]/.test(s[RNUM.lastIndex] ?? '')) {
      const r = m[0], neg = r[0] === '-', body = r.replace(/^[+-]/, '');
      i = RNUM.lastIndex;
      if (/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/.test(r)) { toks.push({ t: 'num', v: r }); continue; }
      fix('num');
      if (/^0[xX]/.test(body)) toks.push({ t: 'num', v: (neg ? '-' : '') + BigInt(body) });
      else if (/^0\d+$/.test(body)) toks.push({ t: 'str', v: r }); // 007 or a zip code: a number would lose the zeros
      else toks.push({ t: 'num', v: (neg ? '-' : '') + body.replace(/^0+(?=\d)/, '').replace(/^\./, '0.').replace(/\.(?=$|[eE])/, '') });
      continue;
    }
    RWORD.lastIndex = i;
    const w = RWORD.exec(s);
    if (m || (w && /[\w.-]/.test(s[RWORD.lastIndex] ?? ''))) { RRUN.lastIndex = i; const r = RRUN.exec(s)[0]; toks.push({ t: 'word', v: r }); i += r.length; continue; } // 1.2.3, 2026-01-01, en-US
    if (w) { toks.push({ t: 'word', v: w[0] }); i = RWORD.lastIndex; continue; }
    const line = s.slice(0, i).split('\n').length;
    return { error: `Can't repair this: unexpected "${c}" on line ${line}.` };
  }
  // 2. Rebuild, adding or dropping commas, colons and brackets. Each frame expects key, colon, value, after or comma.
  const out = [], frames = [{ c: '', st: 'value', n: 0 }];
  const word = (v) => {
    if (/^(true|false|null)$/.test(v)) return v;
    if (/^(True|False|None)$/.test(v)) { fix('py'); return v === 'None' ? 'null' : v.toLowerCase(); }
    if (/^[+-]?(NaN|Infinity|undefined)$/.test(v)) { fix('nan'); return 'null'; }
    fix('word'); return JSON.stringify(v);
  };
  const close = () => { // ends the innermost container
    const f = frames.pop();
    if (f.st === 'comma') fix('trailing');
    if (f.st === 'colon') { fix('missing'); out.push(':null'); }
    if (f.st === 'value' && f.c === '{') { fix('missing'); out.push('null'); }
    out.push(f.c === '{' ? '}' : ']');
    done();
  };
  const done = () => { const f = frames.at(-1); f.st = 'after'; f.n++; };
  for (const tk of toks) {
    const f = frames.at(-1), obj = f.c === '{';
    if (tk.t === ',') {
      if (f.st === 'after') f.st = 'comma';
      else if (f.st === 'colon') { fix('missing'); out.push(':null'); f.st = 'comma'; }
      else fix('extra');
      continue;
    }
    if (tk.t === ':') {
      if (obj && f.st === 'colon') { out.push(':'); f.st = 'value'; continue; }
      return { error: "Can't repair this: a colon is in the wrong place." };
    }
    if (tk.t === '}' || tk.t === ']') {
      const want = tk.t === '}' ? '{' : '[';
      if (!frames.some((x) => x.c === want)) { fix('stray'); continue; }
      while (frames.at(-1).c !== want) { fix('close'); close(); }
      close();
      continue;
    }
    // A value or a key.
    if (f.st === 'after') { if (f.c) fix('comma'); f.st = 'comma'; }
    if (obj && f.st === 'colon') { fix('colon'); out.push(':'); f.st = 'value'; }
    if (f.st === 'comma') out.push(',');
    if (obj && f.st !== 'value') {
      if (tk.t === '{' || tk.t === '[') return { error: "Can't repair this: an object or array is where a key should be." };
      if (tk.t !== 'str') fix('key');
      out.push(JSON.stringify(tk.v)); f.st = 'colon';
      continue;
    }
    if (tk.t === '{' || tk.t === '[') { out.push(tk.t); frames.push({ c: tk.t, st: tk.t === '{' ? 'key' : 'value', n: 0 }); continue; }
    out.push(tk.t === 'str' ? JSON.stringify(tk.v) : tk.t === 'num' ? tk.v : word(tk.v));
    done();
  }
  while (frames.length > 1) { fix('close'); close(); }
  const top = frames[0].n;
  if (!top) return { error: 'There is no JSON here to repair.' };
  if (top > 1) fix('lines', top);
  const fixed = top > 1 ? `[${out.join('')}]` : out.join('');
  const p = jsonParse(fixed);
  if (p.error) return { error: `Can't repair this automatically: ${p.error}.` };
  return { text: fixed, fixes: Object.entries(n).map(([k, c]) => REPAIRS[k](c)) };
}

// ---- Base64 (UTF-8) ----
export const b64encode = (text, urlSafe = false) => bytesB64(new TextEncoder().encode(text), urlSafe);
export function bytesB64(bytes, urlSafe = false) {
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

// dataUri splits a Base64 data URI into its type and the Base64 after the comma, or returns null.
export function dataUri(s) {
  const m = /^\s*data:([\w.+-]+\/[\w.+-]+)?(?:;[^;,]*)*?;base64,/i.exec(s);
  return m && { mime: (m[1] || 'application/octet-stream').toLowerCase(), rest: s.slice(m[0].length) };
}
// b64notes lists what the lenient decoder fixed or noticed, in plain words.
export function b64notes(s) {
  const t = s.replace(/^\s*data:[^,]*,/, '').trim(), n = [];
  if (/[-_]/.test(t)) n.push('URL-safe alphabet (- and _)');
  if (/\s/.test(t)) n.push('spaces and line breaks skipped');
  if (t.replace(/\s+/g, '').length % 4 && !t.endsWith('=')) n.push('missing = padding added');
  return n;
}
// sniff names a file type from its first bytes. Unknown data is a .bin.
const MAGIC = [['89504e47', 'image/png', 'png', 'PNG image'], ['ffd8ff', 'image/jpeg', 'jpg', 'JPEG image'], ['47494638', 'image/gif', 'gif', 'GIF image'],
  ['424d', 'image/bmp', 'bmp', 'BMP image'], ['00000100', 'image/x-icon', 'ico', 'icon'], ['25504446', 'application/pdf', 'pdf', 'PDF document'],
  ['504b0304', 'application/zip', 'zip', 'ZIP archive (also .docx, .xlsx, .jar)'], ['1f8b', 'application/gzip', 'gz', 'gzip file'], ['0061736d', 'application/wasm', 'wasm', 'WebAssembly module']];
export function sniff(b) {
  const head = hex(b.subarray(0, 12));
  if (head.startsWith('52494646') && head.slice(16, 24) === '57454250') return { mime: 'image/webp', ext: 'webp', label: 'WebP image' };
  const m = MAGIC.find(([sig]) => head.startsWith(sig));
  return m ? { mime: m[1], ext: m[2], label: m[3] } : { mime: 'application/octet-stream', ext: 'bin', label: '' };
}
// hexDump shows bytes the way xxd does: offset, hex, and printable characters.
export function hexDump(b, max = 256, per = 16) {
  const out = [];
  for (let i = 0; i < Math.min(b.length, max); i += per) {
    const row = [...b.subarray(i, Math.min(i + per, max))];
    out.push(`${i.toString(16).padStart(8, '0')}  ${row.map((x) => x.toString(16).padStart(2, '0')).join(' ').padEnd(per * 3 - 1)}  |${row.map((x) => (x >= 32 && x < 127 ? String.fromCharCode(x) : '.')).join('')}|`);
  }
  if (b.length > max) out.push(`… and ${(b.length - max).toLocaleString('en')} more bytes`);
  return out.join('\n');
}
export const bytesText = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(2)} GB`);

// ---- URL ----
// urlEncode styles: 'component' escapes everything special (one value), 'url' keeps : / ? & = (a whole URL),
// 'form' is what HTML forms send (space → +), 'strict' is RFC 3986 (also escapes ! ' ( ) *).
// true / false are the old names for 'component' / 'url'.
export function urlEncode(s, style = 'component') {
  if (style === false || style === 'url') return encodeURI(s);
  if (style === 'form') return new URLSearchParams({ x: s }).toString().slice(2);
  const e = encodeURIComponent(s);
  return style === 'strict' ? e.replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase()) : e;
}
export const URL_STYLES = [['component', 'One value'], ['url', 'Whole URL'], ['form', 'Form (+ for spaces)'], ['strict', 'Strict RFC 3986']];
export function urlDecode(s, plus = false) {
  try {
    return decodeURIComponent(plus ? s.replace(/\+/g, ' ') : s);
  } catch {
    throw new Error('This has a broken % sequence (a % must be followed by two hex digits, like %20).');
  }
}
// urlLayers: how many more times s can be decoded before it stops changing (0 = no escapes left).
// Text that was encoded twice shows %2520 for a space; after one decode it still has %20.
export function urlLayers(s, plus = false) {
  let n = 0;
  for (let t = s; n < 9 && /%[0-9a-f]{2}/i.test(t); n++) { try { t = urlDecode(t, plus); } catch { break; } }
  return n;
}
// urlParts splits a full URL, or returns null if s isn't one.
export function urlParts(s) {
  const t = s.trim();
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) return null;
  let u;
  try { u = new URL(t); } catch { return null; }
  const uni = hostUnicode(u.hostname);
  return {
    protocol: u.protocol.replace(/:$/, ''),
    host: u.host,
    hostUnicode: uni === u.hostname ? '' : uni + (u.port ? ':' + u.port : ''),
    lookalike: hostLookalike(uni),
    path: decodeSafe(u.pathname),
    hash: decodeSafe(u.hash.slice(1)),
    params: [...u.searchParams],
  };
}
const decodeSafe = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
// urlWithParams: the URL with its query replaced by params ([[key, value]]); an empty value is written as just the key.
export function urlWithParams(url, params) {
  const u = new URL(url.trim());
  u.search = params.filter(([k, v]) => k || v).map(([k, v]) => encodeURIComponent(k) + (v === '' ? '' : '=' + encodeURIComponent(v))).join('&');
  return u.href;
}

// Punycode (RFC 3492) decoding, for showing xn-- hosts as people read them. Browsers have no built-in for this.
export function punyDecode(s) {
  const B = 36, TMIN = 1, TMAX = 26;
  const adapt = (d, num, first) => {
    d = first ? Math.floor(d / 700) : d >> 1; d += Math.floor(d / num);
    let k = 0;
    for (; d > ((B - TMIN) * TMAX) >> 1; k += B) d = Math.floor(d / (B - TMIN));
    return k + Math.floor(((B - TMIN + 1) * d) / (d + 38));
  };
  const cut = Math.max(s.lastIndexOf('-'), 0), out = [...s.slice(0, cut)].map((c) => c.codePointAt(0));
  let i = 0, n = 128, bias = 72;
  for (let p = cut ? cut + 1 : 0; p < s.length;) {
    const old = i;
    for (let w = 1, k = B; ; k += B) {
      if (p >= s.length) throw new Error('bad punycode');
      const c = s.charCodeAt(p++);
      const d = c >= 48 && c <= 57 ? c - 22 : c >= 65 && c <= 90 ? c - 65 : c >= 97 && c <= 122 ? c - 97 : B;
      if (d >= B) throw new Error('bad punycode');
      i += d * w;
      const t = k <= bias ? TMIN : k >= bias + TMAX ? TMAX : k - bias;
      if (d < t) break;
      w *= B - t;
    }
    bias = adapt(i - old, out.length + 1, old === 0);
    n += Math.floor(i / (out.length + 1)); i %= out.length + 1;
    if (n > 0x10ffff) throw new Error('bad punycode');
    out.splice(i++, 0, n);
  }
  return String.fromCodePoint(...out);
}
export const hostUnicode = (host) => host.split('.').map((l) => { if (!/^xn--/i.test(l)) return l; try { return punyDecode(l.slice(4)); } catch { return l; } }).join('.');
// hostLookalike: a warning when a host could pass for a Latin one, '' otherwise.
// ponytail: a hand-picked list of Cyrillic and Greek letters that look Latin, not the full Unicode confusables table.
const LOOKS = { а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', ј: 'j', ѕ: 's', ӏ: 'l', ԁ: 'd', ԛ: 'q', ԝ: 'w', һ: 'h', ο: 'o', α: 'a', ι: 'i', κ: 'k', ν: 'v', ρ: 'p', τ: 't', υ: 'u', χ: 'x' };
export function hostLookalike(host) {
  const skeleton = [...host].map((c) => LOOKS[c] || c).join('');
  for (const label of host.split('.')) {
    const letters = [...label].filter((c) => /\p{L}/u.test(c));
    const scripts = new Set(letters.map((c) => (/\p{Script=Latin}/u.test(c) ? 'Latin' : /\p{Script=Cyrillic}/u.test(c) ? 'Cyrillic' : /\p{Script=Greek}/u.test(c) ? 'Greek' : 'other')));
    const other = scripts.has('Cyrillic') ? 'Cyrillic' : 'Greek';
    if (scripts.has('Latin') && (scripts.has('Cyrillic') || scripts.has('Greek'))) {
      return `Look-alike address: this host mixes Latin and ${other} letters. It reads like ${skeleton}, but it is a different site. Mixed scripts are a common phishing trick.`;
    }
    if (letters.length > 1 && letters.every((c) => LOOKS[c])) {
      return `Look-alike address: this host is spelled with ${other} letters that look Latin. It reads like ${skeleton}, but it is a different site. Check it is the one you expect.`;
    }
  }
  return '';
}

// ---- JWT ----
// jwtDecode returns {header, payload, signature} or throws with a plain message.
export function jwtDecode(token) {
  const parts = token.trim().replace(/^Bearer\s+/i, '').split('.');
  const part = (p, name) => {
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(b64bytes(p)); } catch { throw new Error(`The ${name} is not valid Base64.`); }
    try { return JSON.parse(text); } catch { throw new Error(`The ${name} is not valid JSON.`); }
  };
  // Five parts is an encrypted token (JWE): only its header can be read.
  if (parts.length === 5 && parts[0]) return { header: part(parts[0], 'header'), payload: null, signature: '', jwe: true };
  if (parts.length < 2 || parts.length > 3 || !parts[0] || !parts[1]) throw new Error('A JWT has three parts separated by dots: header.payload.signature');
  return { header: part(parts[0], 'header'), payload: part(parts[1], 'payload'), signature: parts[2] || '' };
}

// What each common claim means (registered JWT, OpenID Connect, Microsoft Entra), in plain words.
export const JWT_CLAIMS = {
  iss: 'Issuer: who made the token', sub: 'Subject: who the token is about, usually a user ID',
  aud: 'Audience: who the token is for. A server should refuse a token meant for someone else',
  exp: 'Expires: the token is refused after this time', nbf: 'Not before: the token is refused before this time',
  iat: 'Issued at: when the token was made', jti: 'Token ID: unique per token, so a server can refuse a replayed one',
  azp: 'Authorized party: the app the token was given to', client_id: 'The app the token was given to',
  scope: 'What the token allows, as a space-separated list', scp: 'What the token allows (Microsoft)',
  roles: 'Roles given to the user or app', groups: 'Groups the user belongs to',
  tid: 'Tenant: the organization (Microsoft Entra)', oid: "The user's object ID (Microsoft Entra)",
  nonce: 'A random value from the sign-in request, so an ID token cannot be replayed',
  amr: 'How the user signed in, e.g. pwd, mfa, otp', acr: 'How strong the sign-in was (assurance level)',
  auth_time: 'When the user last actually signed in', sid: 'Session ID at the sign-in server',
  at_hash: 'Half of the hash of the access token issued with it, tying the two together',
  c_hash: 'Half of the hash of the authorization code issued with it',
  cnf: 'The key the token is bound to; the sender must prove they hold it', act: 'Who is acting on behalf of the subject',
  email: 'Email address', email_verified: 'Whether the email address was confirmed', name: 'Full name',
  given_name: 'First name', family_name: 'Last name', preferred_username: 'The name the user signs in with',
  upn: 'User principal name (Microsoft)', idp: 'The identity provider that signed the user in', ver: 'Token format version',
  // header
  alg: 'Header: the signing algorithm', kid: 'Header: which of the issuer\'s keys signed it', typ: 'Header: the token type',
  cty: 'Header: the type of the content', enc: 'Header: the encryption algorithm (JWE)', x5t: 'Header: thumbprint of the signing certificate',
};

// jwtWarnings lists what a careful server would refuse or question in a decoded token.
export function jwtWarnings(t, now = Date.now()) {
  const w = [], hd = t.header, p = t.payload || {};
  if (String(hd.alg).toLowerCase() === 'none') w.push('alg is "none": the token has no signature, so anyone could have written it. A server must never accept it.');
  if (hd.jku || hd.x5u) w.push(`The header points to a key at ${hd.jku || hd.x5u}. A server must only use keys it already trusts, never one the token names. This page never opens that address.`);
  if (hd.jwk) w.push('The header carries its own key. A server that checks the token with that key accepts tokens anyone can make.');
  if (t.jwe) return w;
  for (const k of ['exp', 'nbf', 'iat']) {
    if (p[k] == null) continue;
    if (typeof p[k] !== 'number') w.push(`${k} is ${typeof p[k] === 'string' ? 'text' : 'not a number'}. JWT times must be numbers of seconds, so many servers ignore it.`);
    else if (p[k] > 1e11) w.push(`${k} looks like milliseconds. JWT times are in seconds, so this reads as a date thousands of years away.`);
  }
  const num = (k) => typeof p[k] === 'number' && p[k] <= 1e11;
  if (p.exp == null) w.push('No expiry (exp): the token never runs out unless the server checks something else.');
  else if (num('exp') && num('iat') && p.exp - p.iat > 86400) {
    const hrs = (p.exp - p.iat) / 3600;
    w.push(`Long lifetime: valid for ${hrs < 48 ? Math.round(hrs) + ' hours' : Math.round(hrs / 24) + ' days'}. Access tokens usually last minutes to an hour.`);
  }
  if (num('nbf') && p.nbf * 1000 > now) w.push('Not valid yet: nbf is in the future.');
  if (num('iat') && p.iat * 1000 > now + 60000) w.push("Issued in the future (iat): the issuer's clock may be wrong.");
  return w;
}

// ---- JWT signatures (WebCrypto, no network) ----
const JWT_ALG = { HS: 'HMAC', RS: 'RSASSA-PKCS1-v1_5', PS: 'RSA-PSS', ES: 'ECDSA' };
const KTY = { HMAC: 'oct', 'RSASSA-PKCS1-v1_5': 'RSA', 'RSA-PSS': 'RSA', ECDSA: 'EC', Ed25519: 'OKP' };
function jwtAlg(alg) {
  if (alg === 'EdDSA' || alg === 'Ed25519') return { name: 'Ed25519' };
  const m = /^(HS|RS|PS|ES)(256|384|512)$/.exec(alg || '');
  if (!m) return null;
  const n = +m[2], name = JWT_ALG[m[1]];
  return { name, hash: `SHA-${n}`, saltLength: n / 8, namedCurve: name === 'ECDSA' ? `P-${n === 512 ? 521 : n}` : undefined, crv: `P-${n === 512 ? 521 : n}` };
}
// der reads the DER element at i: its tag and where its content starts and ends.
function der(b, i) {
  let len = b[i + 1], p = i + 2;
  if (len & 0x80) { const n = len & 0x7f; len = 0; for (let k = 0; k < n; k++) len = len * 256 + b[p++]; }
  return { tag: b[i], start: p, end: p + len };
}
// certSpki takes the public key out of an X.509 certificate (the 7th field of tbsCertificate).
function certSpki(b) {
  let i = der(b, der(b, 0).start).start;
  if (b[i] === 0xa0) i = der(b, i).end; // version
  for (let k = 0; k < 5; k++) i = der(b, i).end; // serial, algorithm, issuer, validity, subject
  return b.slice(i, der(b, i).end);
}
const derLen = (n) => (n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255]);
// spkiFromPkcs1 wraps an "RSA PUBLIC KEY" in the SPKI header WebCrypto reads.
function spkiFromPkcs1(k) {
  const algId = [0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00];
  const bits = [0x03, ...derLen(k.length + 1), 0, ...k];
  return new Uint8Array([0x30, ...derLen(algId.length + bits.length), ...algId, ...bits]);
}
const PRIVATE = 'This is a private key. Checking a signature needs only the public key. Never paste a real private key into any website.';
// jwtKeys turns what was pasted into CryptoKeys for alg. It throws a plain message when it can't.
async function jwtKeys(alg, a, header, pasted, enc) {
  const t = pasted.trim();
  const pem = /^-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/.exec(t);
  let jwk = null;
  if (t.startsWith('{')) { try { jwk = JSON.parse(t); } catch { throw new Error('The key looks like JSON but does not parse. Paste a JWK, or a key set like {"keys": [...]}.'); } }
  const set = jwk ? (Array.isArray(jwk.keys) ? jwk.keys : [jwk]) : [];
  if ((pem && /PRIVATE/.test(pem[1])) || set.some((k) => k.d)) throw new Error(PRIVATE);
  const imp = (fmt, k) => crypto.subtle.importKey(fmt, k, a, false, ['verify']);
  if (a.name === 'HMAC') {
    const oct = set.filter((k) => k.kty === 'oct');
    if (pem || (jwk && !oct.length)) throw new Error(`This token says ${alg}, which is checked with a shared secret, but you pasted a public key. A server must never check ${alg} with its public key: the key is public, so anyone could sign tokens with it (key confusion attack).`);
    const raws = jwk ? oct.map((k) => b64bytes(k.k)) : [enc === 'base64' ? b64bytes(t) : new TextEncoder().encode(pasted.replace(/\r?\n$/, ''))];
    return Promise.all(raws.map((r) => imp('raw', r)));
  }
  if (pem) {
    const body = b64bytes(pem[2]);
    const spki = pem[1] === 'PUBLIC KEY' ? body : pem[1] === 'CERTIFICATE' ? certSpki(body) : pem[1] === 'RSA PUBLIC KEY' ? spkiFromPkcs1(body) : null;
    if (!spki) throw new Error(`This page can't read a "${pem[1]}" block. Paste a PUBLIC KEY, RSA PUBLIC KEY or CERTIFICATE block, or a JWK.`);
    return [await imp('spki', spki)];
  }
  if (!jwk) throw new Error(`${alg} is checked with a public key. Paste it as PEM (-----BEGIN PUBLIC KEY-----), a certificate, a JWK, or the issuer's key set (JWKS).`);
  let keys = set;
  if (header.kid != null && keys.some((k) => k.kid != null)) {
    keys = keys.filter((k) => k.kid === header.kid);
    if (!keys.length) throw new Error(`No key has kid "${header.kid}", the key ID in the token header. The set has: ${set.map((k) => k.kid).filter(Boolean).join(', ')}.`);
  }
  keys = keys.filter((k) => k.kty === KTY[a.name] && (a.name !== 'ECDSA' || k.crv === a.crv) && (a.name !== 'Ed25519' || k.crv === 'Ed25519'));
  if (!keys.length) throw new Error(`No key fits ${alg}, which needs ${a.name === 'ECDSA' ? `an EC key on ${a.crv}` : a.name === 'Ed25519' ? 'an Ed25519 key' : 'an RSA key'}.`);
  const fit = keys.filter((k) => !k.alg || k.alg === alg);
  if (!fit.length) throw new Error(`The key is for ${keys[0].alg}, but the token says ${alg}. A server must refuse a token whose algorithm doesn't match its key.`);
  return Promise.all(fit.map(({ kty, crv, n, e, x, y }) => imp('jwk', { kty, crv, n, e, x, y })));
}
// jwtVerify checks the signature with a pasted secret or public key, on this device only.
// Returns {ok, msg}; a key that can't be used throws with a plain message.
export async function jwtVerify(token, pasted, enc = 'text') {
  const parts = token.trim().replace(/^Bearer\s+/i, '').split('.');
  const t = jwtDecode(token);
  if (t.jwe) return { ok: false, msg: 'This token is encrypted (JWE), so there is no signature to check here.' };
  const alg = t.header.alg;
  if (String(alg).toLowerCase() === 'none') return { ok: false, msg: 'Not verified: alg is "none", so there is no signature. A server must refuse this token.' };
  const a = jwtAlg(alg);
  if (!a) return { ok: false, msg: `This page can't check ${alg} signatures.` };
  if (!parts[2]) return { ok: false, msg: 'Not verified: the token has no signature part.' };
  let keys;
  try { keys = await jwtKeys(alg, a, t.header, pasted, enc); } catch (e) {
    if (e.name === 'NotSupportedError') throw new Error(`Your browser can't check ${alg} signatures yet.`);
    if (e.name === 'DataError' || e.name === 'TypeError') throw new Error(`The key doesn't fit ${alg}, or it is damaged.`);
    throw e;
  }
  const data = new TextEncoder().encode(parts[0] + '.' + parts[1]), sig = b64bytes(parts[2]);
  for (const k of keys) if (await crypto.subtle.verify(a, k, sig, data)) return { ok: true, msg: `Signature verified (${alg}${keys.length > 1 ? ', key ' + (t.header.kid ?? 'from the set') : ''}). The token was signed with this key and hasn't been changed.` };
  return { ok: false, msg: 'Invalid signature: the token was changed, or it was signed with a different key.' };
}

// ---- Time ----
// parseTime reads a Unix timestamp (unit guessed from its length unless given), a date, or an ID that
// carries a time (UUID v1/v7, MongoDB ObjectId, ULID). Returns {date, unit, assumed?, dst?} or null.
// assumed names the zone a date without one was read in: `zone` when given, else 'UTC' (ISO date
// only, the JavaScript rule) or 'local'. dst is 'gap' or 'repeat' when that clock time is skipped or
// happens twice in `zone`.
export const TIME_UNITS = { seconds: 1000, milliseconds: 1, microseconds: 1e-3, nanoseconds: 1e-6 };
// Named epochs, used only when picked: .NET ticks and Windows FILETIME (LDAP) count 100 ns steps from
// 0001-01-01 and 1601-01-01 UTC; an Excel serial counts days from 1899-12-30 on the wall clock.
const TICKS = { ticks: 621355968000000000n, filetime: 116444736000000000n };
const EXCEL_1970 = 25569;
const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
// wallIn: the instant when `zone`'s clock shows the wall time w (ms, read as if UTC).
function wallIn(zone, w) {
  const d = new Date(w);
  const r = tzToUtc(zone, d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes());
  return { ms: r.ms + d.getUTCSeconds() * 1000 + d.getUTCMilliseconds(), dst: r.note };
}
export function parseTime(s, unit = 'auto', zone) {
  const t = s.trim();
  if (!t) return null;
  if (unit === 'auto') {
    const u = uuidInfo(t);
    if (u?.date) return { date: u.date, unit: `UUID v${u.version}` };
    if (/^[0-9a-f]{24}$/i.test(t)) return { date: new Date(parseInt(t.slice(0, 8), 16) * 1000), unit: 'ObjectId' };
    if (/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/i.test(t)) return { date: new Date([...t.slice(0, 10).toUpperCase()].reduce((a, c) => a * 32 + CROCKFORD.indexOf(c), 0)), unit: 'ULID' };
  }
  if (/^-?\d+(\.\d+)?$/.test(t)) {
    if (TICKS[unit]) return /^\d+$/.test(t) ? { date: new Date(Number((BigInt(t) - TICKS[unit]) / 10000n)), unit } : null;
    if (unit === 'excel') {
      const w = Math.round((Number(t) - EXCEL_1970) * 864e5);
      if (!zone) { const d = new Date(w); return { date: new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds()), unit, assumed: 'local' }; }
      const r = wallIn(zone, w);
      return { date: new Date(r.ms), unit, assumed: zone, dst: r.dst };
    }
    const digits = t.replace(/^-/, '').split('.')[0].length;
    if (!TIME_UNITS[unit]) unit = digits <= 11 ? 'seconds' : digits <= 14 ? 'milliseconds' : digits <= 17 ? 'microseconds' : 'nanoseconds';
    const date = new Date(Number(t) * TIME_UNITS[unit]);
    return isNaN(date) ? null : { date, unit };
  }
  // "2026-11-27 14:30" isn't ISO everywhere; make the space a T.
  const date = new Date(/^\d{4}-\d{2}-\d{2} \d/.test(t) ? t.replace(' ', 'T') : t);
  if (isNaN(date)) return null;
  const zoned = /(?:\dZ|[+-]\d\d:?\d\d)$|\b(?:UTC|GMT|[ECMP][SD]T)\b/i.test(t);
  const dateOnly = /^\d{4}-\d{2}(-\d{2})?$/.test(t);
  if (zoned || !zone) return { date, unit: 'date', assumed: zoned ? null : dateOnly ? 'UTC' : 'local' };
  // Read the clock time in `zone`: take the fields the browser read and place them there.
  const r = wallIn(zone, dateOnly ? date.getTime() : Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds()));
  return { date: new Date(r.ms), unit: 'date', assumed: zone, dst: r.dst };
}
// timeFormats writes instant ms in the common formats, using `zone` for the ones with a local clock.
export function timeFormats(ms, zone) {
  const p = tzParts(zone, ms), off = tzOffset(zone, ms), frac = ((ms % 1000) + 1000) % 1000;
  const o = `${off < 0 ? '-' : '+'}${pad(Math.floor(Math.abs(off) / 60))}:${pad(Math.abs(off) % 60)}`;
  const clock = `${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}`;
  const day = Date.UTC(p.year, p.month - 1, p.day), wd = (new Date(day).getUTCDay() + 6) % 7;  // Monday = 0
  const thu = new Date(day + (3 - wd) * 864e5), wy = thu.getUTCFullYear();  // ISO weeks belong to the year of their Thursday
  const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) + frac;
  return {
    iso: `${p.year}-${pad(p.month)}-${pad(p.day)}T${clock}${frac ? '.' + String(frac).padStart(3, '0') : ''}${o}`,
    rfc2822: `${p.weekday}, ${pad(p.day)} ${MONTHS[p.month - 1].slice(0, 3)} ${p.year} ${clock} ${o.replace(':', '')}`,
    http: new Date(ms).toUTCString(),
    isoWeek: `${wy}-W${pad(1 + Math.floor((thu - Date.UTC(wy, 0, 1)) / 6048e5))}-${wd + 1}`,
    dayOfYear: String(1 + Math.round((day - Date.UTC(p.year, 0, 1)) / 864e5)),
    excel: String(+(wall / 864e5 + EXCEL_1970).toFixed(6)),
    ticks: String(BigInt(ms) * 10000n + TICKS.ticks),
    filetime: String(BigInt(ms) * 10000n + TICKS.filetime),
  };
}
// zoneStamp: "2026-11-27 20:00:00 IST" (milliseconds only when there are some).
export function zoneStamp(ms, zone) {
  const p = tzParts(zone, ms), frac = ((ms % 1000) + 1000) % 1000;
  return `${p.year}-${pad(p.month)}-${pad(p.day)} ${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}${frac ? '.' + String(frac).padStart(3, '0') : ''} ${tzAbbr(zone, ms) || tzOffsetText(tzOffset(zone, ms))}`;
}
// timeFinds lists the times in a log or JSON: Unix times of 10, 13, 16 or 19 digits that land between
// 2000 and 2100, and ISO 8601 times that carry Z or an offset. Times without a zone are left alone,
// since nobody can tell which zone they meant. Returns [{start, end, ms}].
// ponytail: an ID that happens to be a 10-digit number in range is read as a time too.
const STAMP = /(?<![\w.-])(\d{10}(?:\.\d{1,9})?|\d{13}|\d{16}|\d{19})(?![\w.])|(?<![\w-])(\d{4}-\d\d-\d\d[T ]\d\d:\d\d(?::\d\d(?:[.,]\d+)?)?(?:Z|[+-]\d\d:?\d\d))(?!\w)/g;
export function timeFinds(text, max = 20000) {
  const out = [];
  for (const m of text.matchAll(STAMP)) {
    if (out.length >= max) break;
    let ms;
    if (m[1]) {
      const digits = m[1].split('.')[0].length;
      ms = Number(m[1]) * { 10: 1000, 13: 1, 16: 1e-3, 19: 1e-6 }[digits];
      if (!(ms >= 946684800000 && ms < 4102444800000)) continue;
    } else ms = Date.parse(m[2].replace(' ', 'T').replace(',', '.'));
    if (!isNaN(ms)) out.push({ start: m.index, end: m.index + m[0].length, ms: Math.floor(ms) });
  }
  return out;
}
// timeAnnotate puts each found time's clock in `zone` after it: 1764253800 [2025-11-27 20:00:00 IST].
export function timeAnnotate(text, zone, finds = timeFinds(text)) {
  let out = '', at = 0;
  for (const f of finds) { out += text.slice(at, f.end) + ` [${zoneStamp(f.ms, zone)}]`; at = f.end; }
  return out + text.slice(at);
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
// tools.js runs this in regexworker.js and ends it after a second, so a catastrophic pattern can't freeze the tab.
// tests ({yes: [lines], no: [lines]}) are checked here too, inside the same time limit.
export function regexRun(pattern, flags, text, replacement, max = 1000, tests = null) {
  let re;
  try { re = new RegExp(pattern, flags.includes('g') ? flags : flags + 'g'); } catch (e) { return { error: String(e.message).replace(/^Invalid regular expression: \/.*\/[a-z]*: /s, '') }; }
  const one = new RegExp(pattern, flags.replace(/[gy]/g, ''));
  const checked = tests && { yes: tests.yes.map((l) => one.test(l)), no: tests.no.map((l) => one.test(l)) };
  const matches = [];
  let capped = false;
  for (const m of text.matchAll(re)) {
    if (matches.length >= max) { capped = true; break; }
    matches.push({ index: m.index, text: m[0], groups: m.slice(1), named: m.groups || null });
    if (!flags.includes('g')) break;
  }
  const out = { matches, capped, tests: checked };
  if (replacement != null) out.replaced = text.replace(new RegExp(pattern, flags), replacement);
  return out;
}

// regexExplain: the pattern as a list of {depth, src, text, kind?} lines in plain words. It assumes the
// pattern compiles (check with regexRun first) and never throws.
const RX_ESC = { d: 'a digit 0–9', D: 'any character except a digit', w: 'a word character (letter, digit or _)', W: 'any character except a word character', s: 'a whitespace character (space, tab, line break…)', S: 'any character except whitespace', t: 'a tab', n: 'a line break (\\n)', r: 'a carriage return (\\r)', f: 'a form feed', v: 'a vertical tab', 0: 'the NUL character' };
const RX_SHORT = { d: 'digits', D: 'non-digits', w: 'word characters', W: 'non-word characters', s: 'whitespace', S: 'non-whitespace', t: 'tab', n: 'line break', r: 'carriage return', b: 'backspace' };
const quote = (c) => (c === ' ' ? 'a space' : `"${c}"`);
export function regexExplain(p, flags = '') {
  const out = [], uni = /[uv]/.test(flags), stack = [];
  let i = 0, depth = 0, groups = 0, lit = '';
  const push = (src, text, kind, extra) => out.push({ depth, src, text, ...(kind ? { kind } : {}), ...extra });
  const flush = (keepLast = false) => {
    const run = keepLast ? lit.slice(0, -1) : lit;
    if (run) push(run, [...run].length === 1 ? 'the character ' + quote(run) : `the text "${run}"`);
    if (keepLast && lit) push(lit.slice(-1), 'the character ' + quote(lit.slice(-1)));
    lit = '';
  };
  // escape at p[at] === '\\': returns [src, text, kind, literalChar]
  const escape = (at, inClass) => {
    const rest = p.slice(at + 1), c = rest[0];
    let m;
    if (c === undefined) return ['\\', 'a backslash'];
    if (c === 'b') return inClass ? ['\\b', 'a backspace character', 'classBackspace'] : ['\\b', 'a word boundary: the edge between a word character and anything else'];
    if (c === 'B') return ['\\B', 'not a word boundary'];
    if (RX_ESC[c] && !(c === '0' && /\d/.test(rest[1] || ''))) return ['\\' + c, RX_ESC[c], /[dwDW]/.test(c) ? 'class' : ''];
    if ((m = /^x[0-9a-f]{2}/i.exec(rest))) { const ch = String.fromCodePoint(parseInt(m[0].slice(1), 16)); return ['\\' + m[0], 'the character ' + quote(ch), '', ch]; }
    if (uni && (m = /^u\{([0-9a-f]+)\}/i.exec(rest))) { const ch = String.fromCodePoint(parseInt(m[1], 16)); return ['\\' + m[0], 'the character ' + quote(ch), 'ubrace', ch]; }
    if ((m = /^u[0-9a-f]{4}/i.exec(rest))) { const ch = String.fromCharCode(parseInt(m[0].slice(1), 16)); return ['\\' + m[0], 'the character ' + quote(ch), 'u4', ch]; }
    if ((m = /^c[a-z]/i.exec(rest))) return ['\\' + m[0], `the control character Ctrl+${m[0][1].toUpperCase()}`, 'ctrl'];
    if (uni && (m = /^([pP])\{([^}]*)\}/.exec(rest))) return ['\\' + m[0], `${m[1] === 'p' ? 'a character with' : 'any character without'} the Unicode property ${m[2]}`, 'prop', { name: m[2] }];
    if (!inClass && (m = /^k<([^>]+)>/.exec(rest))) return ['\\' + m[0], `the same text that group "${m[1]}" matched`, 'namedRef'];
    if (!inClass && (m = /^[1-9]\d*/.exec(rest))) return ['\\' + m[0], `the same text that group ${m[0]} matched`, 'backref'];
    return ['\\' + c, 'the character ' + quote(c), '', c];
  };
  const klass = (at) => { // a [...] set: returns [src, text, kind]
    let j = at + 1, nest = 0;
    const neg = p[j] === '^';
    if (neg) j++;
    const parts = [];
    for (; j < p.length; j++) {
      const c = p[j];
      if (c === '\\') { const [src, , , ch] = escape(j, true); parts.push(ch ?? (RX_SHORT[src[1]] || src)); j += src.length - 1; continue; }
      if (c === '[' && flags.includes('v')) { nest++; parts.push(c); continue; }
      if (c === ']') { if (!nest--) break; parts.push(c); continue; }
      if (p[j + 1] === '-' && p[j + 2] && p[j + 2] !== ']' && p[j + 2] !== '\\') { parts.push(`${c}–${p[j + 2]}`); j += 2; continue; }
      parts.push(c);
    }
    const src = p.slice(at, j + 1);
    if (neg && !parts.length) return [src, 'any character at all, line breaks included', 'anyClass'];
    if (!parts.length) return [src, 'nothing: an empty set never matches'];
    const list = parts.map((x) => (x.length === 1 ? quote(x) : x)).join(', ');
    return [src, (neg ? 'one character that is not ' : 'one character from: ') + list];
  };
  const quant = (at) => {
    const m = /^(?:[*+?]|\{(\d+)(,(\d*))?\})/.exec(p.slice(at));
    if (!m) return null;
    const lazy = p[at + m[0].length] === '?';
    const [, a, comma, b] = m;
    const text = m[0] === '*' ? 'zero or more times' : m[0] === '+' ? 'one or more times' : m[0] === '?' ? 'optional' : !comma ? `exactly ${a} times` : b === '' ? `${a} or more times` : `${a} to ${b} times`;
    const fixed = m[0][0] === '{' && (!comma || a === b);
    const how = m[0] === '?' ? (lazy ? ', left out if possible' : '') : lazy ? ', as few as possible' : ', as many as possible';
    return [m[0] + (lazy ? '?' : ''), fixed ? text : text + how, fixed];
  };
  while (i < p.length) {
    const c = p[i];
    const q0 = i > 0 ? quant(i) : null;
    if (q0) { // a quantifier: attach it to what came before
      if (lit) flush(true);
      const last = out[out.length - 1];
      if (last) { last.src += q0[0]; last.text += ', ' + q0[1]; if (!q0[2]) last.varies = true; }
      i += q0[0].length; continue;
    }
    if (c === '\\') {
      const [src, text, kind, ch] = escape(i, false);
      if (typeof ch === 'string' && !kind) lit += ch; else { flush(); push(src, text, kind, typeof ch === 'object' ? ch : undefined); }
      i += src.length; continue;
    }
    if (c === '[') { flush(); const [src, text, kind] = klass(i); push(src, text, kind || 'set', { setSrc: src }); i += src.length; continue; }
    if (c === '(') {
      flush();
      let m, src, text, kind = '', name;
      if ((m = /^\(\?<([^=!>][^>]*)>/.exec(p.slice(i)))) { groups++; name = m[1]; src = m[0]; text = `group ${groups}, named "${name}": captures what is inside`; kind = 'named'; }
      else if (p.startsWith('(?:', i)) { src = '(?:'; text = 'a group that is not captured'; }
      else if (p.startsWith('(?=', i)) { src = '(?='; text = 'lookahead: what follows must match this (nothing is used up)'; kind = 'ahead'; }
      else if (p.startsWith('(?!', i)) { src = '(?!'; text = 'negative lookahead: what follows must not match this'; kind = 'ahead'; }
      else if (p.startsWith('(?<=', i)) { src = '(?<='; text = 'lookbehind: the text just before must match this'; kind = 'behind'; }
      else if (p.startsWith('(?<!', i)) { src = '(?<!'; text = 'negative lookbehind: the text just before must not match this'; kind = 'behind'; }
      else if ((m = /^\(\?([a-z]*)(?:-([a-z]*))?:/.exec(p.slice(i)))) { src = m[0]; text = `a group with flags${m[1] ? ' ' + m[1] + ' on' : ''}${m[2] ? ' ' + m[2] + ' off' : ''}`; kind = 'modifiers'; }
      else { groups++; src = '('; text = `group ${groups}: captures what is inside as $${groups}`; }
      push(src, text, kind, name ? { name } : undefined);
      stack.push(out.length - 1); depth++; i += src.length; continue;
    }
    if (c === ')') {
      flush();
      depth = Math.max(0, depth - 1);
      const open = out[stack.pop()];
      const q = quant(i + 1);
      if (q) { push(')' + q[0], `${open && /^group \d/.test(open.text) ? open.text.split(/[:,]/)[0] : 'the group'} above, ${q[1]}`); i += 1 + q[0].length; } else i++;
      if (open) open.end = out.length;
      continue;
    }
    if (c === '|') { flush(); push('|', 'or: the alternative after this instead of the one before', 'alt'); i++; continue; }
    if (c === '^') { flush(); push('^', flags.includes('m') ? 'the start of a line' : 'the start of the text'); i++; continue; }
    if (c === '$') { flush(); push('$', flags.includes('m') ? 'the end of a line' : 'the end of the text', flags.includes('m') ? '' : 'dollar'); i++; continue; }
    if (c === '.') { flush(); push('.', flags.includes('s') ? 'any character, line breaks included' : 'any character except a line break'); i++; continue; }
    lit += String.fromCodePoint(p.codePointAt(i)); i += p.codePointAt(i) > 0xffff ? 2 : 1;
  }
  flush();
  return out;
}

// regexPort: what to change before using this JavaScript pattern in other engines.
// ponytail: a lint of the differences that come up most, not a full emulation of each engine.
export const REGEX_ENGINES = ['Python', 'Go', 'Java', '.NET'];
export function regexPort(p, flags = '') {
  const items = regexExplain(p, flags), add = {};
  for (const e of REGEX_ENGINES) add[e] = new Set();
  const say = (engines, msg) => { for (const e of engines) add[e].add(msg); };
  items.forEach((it, n) => {
    if (it.kind === 'ahead') say(['Go'], 'Go (RE2) has no lookahead (?= or (?!.');
    if (it.kind === 'behind') {
      say(['Go'], 'Go (RE2) has no lookbehind (?<= or (?<!.');
      const inner = items.slice(n + 1, it.end ?? items.length);
      if (inner.some((x) => x.varies)) {
        say(['Python'], 'Python needs a fixed-width lookbehind: no *, +, ? or {n,m} inside it.');
        if (inner.some((x) => /[*+]|\{\d+,\}/.test(x.src.slice(-3)))) say(['Java'], 'Java needs a lookbehind with a maximum length: no * or + inside it.');
      } else if (inner.some((x) => x.kind === 'alt')) say(['Python'], 'Python needs every alternative inside a lookbehind to be the same length.');
    }
    if (it.kind === 'backref') say(['Go'], 'Go (RE2) has no backreferences such as \\1.');
    if (it.kind === 'namedRef') { say(['Go'], 'Go (RE2) has no backreferences such as \\k<name>.'); say(['Python'], 'Python writes \\k<name> as (?P=name).'); }
    if (it.kind === 'named') {
      say(['Python'], 'Python writes (?<name>…) as (?P<name>…).');
      say(['Go'], '(?<name>…) needs Go 1.22 or later; (?P<name>…) works in every version.');
      if (!/^[A-Za-z][A-Za-z0-9]*$/.test(it.name)) say(['Java'], `Java group names allow only ASCII letters and digits, so "${it.name}" fails.`);
    }
    if (it.kind === 'prop') {
      say(['Python'], "Python's built-in re has no \\p{…} classes (the third-party regex module does).");
      if (/=|^[A-Za-z]{3,}$/.test(it.name) && !/^(L|Lu|Ll|Lt|Lm|Lo|M|Mn|Mc|Me|N|Nd|Nl|No|P|S|Z|Zs|C|Cc)$/.test(it.name)) say(['Go', 'Java', '.NET'], `\\p{${it.name}} is spelled differently here (Go \\p{Greek}, Java \\p{IsGreek}; .NET has no script classes).`);
    }
    if (it.kind === 'ctrl') say(['Go'], 'Go (RE2) has no \\cX control escapes; use \\x01 to \\x1A.');
    if (it.kind === 'classBackspace' || /\\b/.test(it.setSrc || '')) say(['Go'], 'Go (RE2) has no [\\b] backspace; use \\x08.');
    if (it.kind === 'u4') say(['Go'], 'Go (RE2) has no \\uXXXX escapes; write \\x{XXXX}.');
    if (it.kind === 'ubrace') { say(['Go', 'Java'], 'Write \\u{…} as \\x{…} here.'); say(['Python', '.NET'], 'There is no \\u{…} escape here; use the character itself.'); }
    if (it.kind === 'anyClass') say(REGEX_ENGINES, '[^] means "any character" only in JavaScript; write [\\s\\S].');
    if (it.kind === 'dollar') say(['Python', 'Java', '.NET'], '$ also matches just before a line break at the very end; use \\Z (Python) or \\z (Java, .NET) for the very end.');
  });
  if (items.some((x) => x.kind === 'class' || /\\[dwDW]/.test(x.setSrc || ''))) {
    say(['Python'], '\\d and \\w also match non-English digits and letters; add re.ASCII to match JavaScript.');
    say(['.NET'], '\\d and \\w also match non-English digits and letters; add RegexOptions.ECMAScript to match JavaScript.');
  }
  if (flags.includes('y')) say(REGEX_ENGINES, 'There is no sticky (y) flag; anchor the match at a position instead.');
  if (flags.includes('v') && /--|&&|\\q\{/.test(p)) say(REGEX_ENGINES, 'The v flag set syntax (--, && and \\q{…}) is JavaScript only.');
  return Object.fromEntries(REGEX_ENGINES.map((e) => [e, [...add[e]]]));
}

// regexCode: the pattern as a ready-to-paste literal in each language, with the flags that carry over.
export function regexCode(p, flags = '') {
  const F = (map, sep) => [...flags].map((f) => map[f]).filter(Boolean).join(sep);
  const py = F({ i: 're.I', m: 're.M', s: 're.S' }, ' | ');
  const pyStr = !p.includes("'") ? `r'${p}'` : !p.includes('"') ? `r"${p}"` : `'${p.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  const goFlags = F({ i: 'i', m: 'm', s: 's' }, ''), goPat = (goFlags ? `(?${goFlags})` : '') + p;
  const java = F({ i: 'Pattern.CASE_INSENSITIVE', m: 'Pattern.MULTILINE', s: 'Pattern.DOTALL' }, ' | ');
  const net = F({ i: 'RegexOptions.IgnoreCase', m: 'RegexOptions.Multiline', s: 'RegexOptions.Singleline' }, ' | ');
  return {
    JavaScript: `/${new RegExp(p, flags).source}/${flags}`,
    Python: `re.compile(${pyStr}${py ? ', ' + py : ''})`,
    Go: `regexp.MustCompile(${goPat.includes('`') ? JSON.stringify(goPat) : '`' + goPat + '`'})`,
    Java: `Pattern.compile(${JSON.stringify(p)}${java ? ', ' + java : ''})`,
    '.NET': `new Regex(@"${p.replace(/"/g, '""')}"${net ? ', ' + net : ''})`,
  };
}

// regexPaste: a pasted /pattern/flags literal or "quoted \\d string" read as the pattern it stands for, or null.
export function regexPaste(t) {
  let m = /^\/(.+)\/([dgimsuvy]*)$/s.exec(t);
  if (m) { try { new RegExp(m[1], m[2]); return { pattern: m[1], flags: m[2], from: 'a JavaScript regex literal' }; } catch { /* not one */ } }
  if ((m = /^"(.*)"$/s.exec(t)) && /\\\\/.test(m[1])) { try { return { pattern: JSON.parse(t), from: 'a quoted string: escaped backslashes undone' }; } catch { /* not one */ } }
  return null;
}

// packLink / unpackLink: state compressed into a #fragment, which browsers never send to the server.
// (diff.js has its own copy of this for the Diff Checker.)
const b64u = (u8) => btoa(Array.from(u8, (c) => String.fromCharCode(c)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export async function packLink(obj) {
  const stream = new Blob([JSON.stringify(obj)]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return b64u(new Uint8Array(await new Response(stream).arrayBuffer()));
}
export async function unpackLink(s) {
  const bytes = Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  return JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text());
}

// ---- Case ----
// splitWords breaks "helloWorld", "hello_world", "Hello-World", "HTTPServer" into words. "Don't" stays one word.
export function splitWords(s) {
  return s.replace(/(\p{L})['’](\p{L})/gu, '$1$2').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
export const CASES = {
  camel: ['camelCase', (w) => w.map((x, i) => (i ? cap(x) : x.toLowerCase())).join('')],
  pascal: ['PascalCase', (w) => w.map(cap).join('')],
  snake: ['snake_case', (w) => w.map((x) => x.toLowerCase()).join('_')],
  constant: ['CONSTANT_CASE', (w) => w.map((x) => x.toUpperCase()).join('_')],
  kebab: ['kebab-case', (w) => w.map((x) => x.toLowerCase()).join('-')],
  dot: ['dot.case', (w) => w.map((x) => x.toLowerCase()).join('.')],
  title: ['Title Case', (w) => w.map(cap).join(' '), true],
  sentence: ['Sentence case', (w) => cap(w.join(' ')), true],
  lower: ['lower case', (w) => w.join(' ').toLowerCase(), true],
  upper: ['UPPER CASE', (w) => w.join(' ').toUpperCase(), true],
};
// Prose cases change letters in place, so punctuation, spacing and words like iPhone or NASA survive.
// Title case follows the AP/APA rule: articles, short conjunctions and prepositions of up to 3 letters
// stay lower case unless they start or end the title or follow a colon or sentence end.
// ponytail: one style; add a Chicago/MLA switch (all prepositions lower case) if users ask.
const SMALL = new Set('a an the and but or nor for so yet as at by in of off on per to up via vs v'.split(' '));
const PROSE_WORD = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu;
// A code name on its own line (user_id, HTTPServerError, my-var) still splits into words.
const IDENT = /^\s*(?=\S*(?:[_.-]\p{L}|\p{L}{2}\p{Lu}))[\p{L}\p{N}_.-]+\s*$/u;
const keepAsIs = (w) => /\p{Ll}.*\p{Lu}/u.test(w) || (/^\p{Lu}{2,}$/u.test(w) && !/^[AI]$/.test(w)); // iPhone, JavaScript, NASA
function prose(text, kind) {
  return text.split('\n').map((line) => {
    if (IDENT.test(line)) return CASES[kind][1](splitWords(line));
    if (kind === 'lower' || kind === 'upper') return kind === 'lower' ? line.toLowerCase() : line.toUpperCase();
    if (!/\p{Ll}/u.test(line) && /\S\s+\S/.test(line)) line = line.toLowerCase(); // an ALL CAPS line has no acronyms to keep
    const ms = [...line.matchAll(PROSE_WORD)];
    let out = '', at = 0;
    ms.forEach((m, i) => {
      const gap = line.slice(at, m.index), w = m[0];
      const starts = i === 0 || /[.!?]/.test(gap) || (kind === 'title' && /[:—–]/.test(gap));
      let r;
      if (keepAsIs(w)) r = w;
      else if (kind === 'sentence') r = starts || w.toLowerCase() === 'i' || /^i['’]/i.test(w) ? cap(w) : w.toLowerCase();
      else r = !starts && i < ms.length - 1 && SMALL.has(w.toLowerCase()) && !/^\p{L}['’]/u.test(gap.slice(-1) + w) ? w.toLowerCase() : cap(w);
      out += gap + r; at = m.index + w.length;
    });
    return out + line.slice(at);
  }).join('\n');
}
// convertCase converts each line separately so lists of names keep working.
export const convertCase = (s, kind) => (!CASES[kind][2] ? s.split('\n').map((l) => CASES[kind][1](splitWords(l))).join('\n') : prose(s, kind));

// ---- Word counter ----
// Counts use Intl.Segmenter, so 👨‍👩‍👧 is one character, 我爱北京 is three words and "Dr. Smith" doesn't end a sentence.
const SEG = (g) => new Intl.Segmenter(undefined, { granularity: g });
const ABBR = /(?:^|\s)(?:mr|mrs|ms|dr|prof|sr|jr|st|vs|etc|no|inc|ltd|co|fig|approx|dept|e\.g|i\.e|[a-z])\.\s*$/i;
export function textStats(s) {
  const words = [];
  let joinNext = false;
  for (const seg of SEG('word').segment(s)) {
    if (seg.isWordLike) { if (joinNext && words.length) words[words.length - 1] += '-' + seg.segment; else words.push(seg.segment); }
    joinNext = /^[-‐]$/.test(seg.segment) && words.length > 0 && !/\s$/.test(s.slice(0, seg.index)); // well-known is one word
  }
  let sentences = 0, carry = false;
  for (const { segment } of SEG('sentence').segment(s)) {
    if (!/[\p{L}\p{N}]/u.test(segment)) continue;
    if (!carry) sentences++;
    carry = ABBR.test(segment);
  }
  const graphemes = [...SEG('grapheme').segment(s)];
  const freq = new Map();
  for (const w of words) { const k = w.toLowerCase(); if (k.length > 3) freq.set(k, (freq.get(k) || 0) + 1); }
  return {
    chars: graphemes.length,
    noSpaces: graphemes.filter((g) => !/^\s+$/.test(g.segment)).length,
    bytes: new TextEncoder().encode(s).length,
    words: words.length,
    unique: new Set(words.map((w) => w.toLowerCase())).size,
    sentences,
    paragraphs: s.split(/\n\s*\n/).filter((p) => p.trim()).length,
    lines: s ? s.split('\n').length : 0,
    readMin: words.length / 200,
    speakMin: words.length / 130,
    top: [...freq].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8),
  };
}

// ---- Markdown ----
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unesc = (s) => s.replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const ext = (u, txt) => `<a href="${u}" rel="noopener noreferrer nofollow" target="_blank">${txt}</a>`;
// inline works on already-escaped text. Links only allow http(s), mailto, # and relative paths.
// Code, bare links and footnote marks are held aside so emphasis never reaches inside them.
function inline(t) {
  const held = [];
  const hold = (s) => `\u0000${held.push(s) - 1}\u0000`;
  t = t.replace(/`([^`]+)`/g, (_, c) => hold(`<code>${c}</code>`));
  t = t.replace(/&lt;(https?:\/\/\S+?)&gt;/g, (_, u) => hold(ext(u, u)));
  t = t.replace(/(?<![[(="\w/])https?:\/\/[^\s<]*[^\s<.,;:!?)'*_~]/g, (u) => hold(ext(u, u)));
  t = t.replace(/\[\^([\w-]+)\]/g, (m, k) => {
    if (!md?.notes.has(k)) return m;
    if (!md.order.includes(k)) md.order.push(k);
    return hold(`<sup><a href="#fn-${k}" id="fnref-${k}">${md.order.indexOf(k) + 1}</a></sup>`);
  });
  t = t.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, u) => (safeUrl(u) ? `<img alt="${alt}" src="${u}">` : m));
  t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, txt, u) => (safeUrl(u) ? ext(u, txt) : m));
  t = t.replace(/\*\*(.+?)\*\*|__(.+?)__/g, (_, a, b) => `<strong>${a || b}</strong>`);
  t = t.replace(/(^|[^*\w])\*(?!\s)(.+?)\*(?!\w)|(^|\W)_(?!\s)(.+?)_(?!\w)/g, (_, p1, a, p2, b) => `${p1 ?? p2}<em>${a ?? b}</em>`);
  t = t.replace(/~~(.+?)~~/g, '<del>$1</del>');
  return t.replace(/\u0000(\d+)\u0000/g, (_, i) => held[i]);
}
const safeUrl = (u) => /^(https?:\/\/|mailto:|#|\/(?!\/)|\.{0,2}\/)/i.test(u.replace(/&amp;/g, '&')) || /^[\w.-]+(\/|$)/.test(u);
const LIST = /^(\s*)([-*+]|\d+[.)])\s+/;
const BLOCK = /^(#{1,6}\s|```|~~~|&gt;|\s*([-*+]|\d+[.)])\s)/;
const ALERTS = { NOTE: 'Note', TIP: 'Tip', IMPORTANT: 'Important', WARNING: 'Warning', CAUTION: 'Caution' };
const indent = (l) => /^\s*/.exec(l)[0].replace(/\t/g, '    ').length;
// GitHub's heading anchors: lower case, punctuation dropped, spaces to dashes, repeats numbered.
function slug(html) {
  const s = unesc(html.replace(/<[^>]*>/g, '')).toLowerCase().trim().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
  const n = md.slugs.get(s) || 0;
  md.slugs.set(s, n + 1);
  return n ? `${s}-${n}` : s;
}
let md = null; // footnotes and anchors of the document being rendered
// mdToHtml renders a safe subset of GitHub Markdown: every input character is escaped first.
export function mdToHtml(src) {
  md = { notes: new Map(), order: [], slugs: new Map() };
  try {
    src = src.replace(/\r\n?/g, '\n').replace(/^\[\^([\w-]+)\]:[ \t]*(.*)$/gm, (_, k, v) => { md.notes.set(k, v); return ''; });
    let html = blocks(src);
    if (md.order.length) html += `\n<section class="footnotes"><ol>${md.order.map((k) => `<li id="fn-${k}">${inline(esc(md.notes.get(k)))} <a href="#fnref-${k}" aria-label="Back to the text">↩</a></li>`).join('')}</ol></section>`;
    return html;
  } finally { md = null; }
}
function blocks(src) {
  const lines = esc(src).split('\n');
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    let m;
    if ((m = /^\s*(```|~~~)\s*([\w+-]*)/.exec(l))) {
      const body = [], pad = indent(l);
      for (i++; i < lines.length && !lines[i].trim().startsWith(m[1]); i++) body.push(lines[i].slice(Math.min(pad, indent(lines[i]))));
      i++;
      out.push(`<pre><code${m[2] ? ` class="lang-${m[2]}"` : ''}>${body.join('\n')}</code></pre>`);
    } else if ((m = /^(#{1,6})\s+(.*?)\s*#*$/.exec(l))) {
      const body = inline(m[2]);
      out.push(`<h${m[1].length} id="${slug(body)}">${body}</h${m[1].length}>`); i++;
    } else if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(l)) {
      out.push('<hr>'); i++;
    } else if (/^&gt;/.test(l)) {
      const body = [];
      for (; i < lines.length && /^&gt;/.test(lines[i]); i++) body.push(unesc(lines[i].replace(/^&gt;\s?/, '')));
      const a = /^\[!(\w+)\]\s*$/.exec(body[0]);
      if (a && ALERTS[a[1].toUpperCase()]) out.push(`<div class="md-alert md-${a[1].toLowerCase()}"><p class="md-alert-title">${ALERTS[a[1].toUpperCase()]}</p>${blocks(body.slice(1).join('\n'))}</div>`);
      else out.push(`<blockquote>${blocks(body.join('\n'))}</blockquote>`);
    } else if ((m = LIST.exec(l))) {
      // A list runs while items sit at this indent; deeper lines belong to the item above (nested lists, code).
      const base = indent(l), ordered = /\d/.test(m[2]), start = parseInt(m[2], 10);
      const items = [];
      while (i < lines.length) {
        const it = LIST.exec(lines[i]);
        if (!it || indent(lines[i]) < base || indent(lines[i]) > base + 1 || /\d/.test(it[2]) !== ordered) break;
        let text = lines[i].slice(it[0].length);
        const sub = [];
        for (i++; i < lines.length; i++) {
          const n = lines[i];
          if (!n.trim()) {
            let j = i; while (j < lines.length && !lines[j].trim()) j++;
            if (j < lines.length && indent(lines[j]) >= base + 2) { sub.push(''); continue; }
            if (j < lines.length && LIST.test(lines[j]) && indent(lines[j]) >= base && indent(lines[j]) <= base + 1) { i = j - 1; continue; }
            break;
          }
          if (indent(n) >= base + 2) sub.push(n.slice(Math.min(indent(n), it[0].length)));
          else if (!sub.length && !BLOCK.test(n)) text += '\n' + n.trim();
          else break;
        }
        const task = /^\[([ xX])\]\s+/.exec(text);
        let li = task ? `<input type="checkbox" disabled${task[1] === ' ' ? '' : ' checked'}> ` + para(text.slice(task[0].length)) : para(text);
        if (sub.length) li += blocks(unesc(sub.join('\n')));
        items.push(`<li>${li}</li>`);
      }
      out.push(ordered ? `<ol${start !== 1 ? ` start="${start}"` : ''}>${items.join('')}</ol>` : `<ul>${items.join('')}</ul>`);
    } else if (/^\|.*\|\s*$/.test(l) && /^\|[\s:|-]+\|\s*$/.test(lines[i + 1] || '')) {
      const split = (r) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const align = split(lines[i + 1]).map((c) => (/^:-+:$/.test(c) ? ' align="center"' : /^-+:$/.test(c) ? ' align="right"' : /^:-+$/.test(c) ? ' align="left"' : ''));
      const row = (r, tag) => `<tr>${split(r).map((c, k) => `<${tag}${align[k] || ''}>${inline(c)}</${tag}>`).join('')}</tr>`;
      const head = row(l, 'th');
      i += 2;
      const rows = [];
      for (; i < lines.length && /^\|.*\|\s*$/.test(lines[i]); i++) rows.push(row(lines[i], 'td'));
      out.push(`<table><thead>${head}</thead><tbody>${rows.join('')}</tbody></table>`);
    } else if (!l.trim()) {
      i++;
    } else {
      const p = [];
      for (; i < lines.length && lines[i].trim() && !BLOCK.test(lines[i]); i++) p.push(lines[i]);
      if (!p.length) p.push(lines[i++]);
      out.push(`<p>${para(p.join('\n'))}</p>`);
    }
  }
  return out.join('\n');
}
// para: like GitHub files, a single line break is a space; two trailing spaces or a backslash force a break.
const para = (t) => t.split('\n').map((l, k, all) => inline(l.replace(/( {2,}|\\)$/, '')) + (k < all.length - 1 ? (/( {2,}|\\)$/.test(l) ? '<br>\n' : '\n') : '')).join('');

// ---- Hash ----
export const HASHES = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'];
export const CHECKSUMS = ['MD5', 'CRC32'];
export const hashText = (text, algo) => hashBytes(new TextEncoder().encode(text), algo);
// ponytail: Web Crypto digests the whole file at once, so files are capped (1 GB in the UI); a streaming SHA-256 would lift it.
export async function hashBytes(bytes, algo) {
  if (algo === 'MD5') return md5(bytes);
  if (algo === 'CRC32') return crc32(bytes);
  return hex(new Uint8Array(await crypto.subtle.digest(algo, bytes)));
}
export async function hmacHex(bytes, key, algo) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: algo }, false, ['sign']);
  return hex(new Uint8Array(await crypto.subtle.sign('HMAC', k, bytes)));
}
// keyBytes reads an HMAC key typed as text (UTF-8), hex or Base64.
export function keyBytes(s, fmt) {
  if (fmt === 'hex') {
    const t = s.replace(/\s+/g, '');
    if (!/^([0-9a-f]{2})+$/i.test(t)) throw new Error('The key is not hex: use pairs of 0-9 and a-f.');
    return new Uint8Array(t.match(/../g).map((x) => parseInt(x, 16)));
  }
  return fmt === 'base64' ? b64bytes(s) : new TextEncoder().encode(s);
}
// md5 (RFC 1321). Broken for security; here only to match old checksums.
const MD5K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) | 0);
const MD5S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
export function md5(bytes) {
  let a0 = 0x67452301, b0 = 0xefcdab89 | 0, c0 = 0x98badcfe | 0, d0 = 0x10325476;
  const M = new Int32Array(16);
  const block = (buf, o) => {
    for (let i = 0; i < 16; i++) M[i] = buf[o + i * 4] | (buf[o + i * 4 + 1] << 8) | (buf[o + i * 4 + 2] << 16) | (buf[o + i * 4 + 3] << 24);
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g;
      if (i < 16) { F = (B & C) | (~B & D); g = i; } else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) & 15; } else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) & 15; } else { F = C ^ (B | ~D); g = (7 * i) & 15; }
      F = (F + A + MD5K[i] + M[g]) | 0;
      A = D; D = C; C = B;
      const r = MD5S[(i >> 4) * 4 + (i & 3)];
      B = (B + ((F << r) | (F >>> (32 - r)))) | 0;
    }
    a0 = (a0 + A) | 0; b0 = (b0 + B) | 0; c0 = (c0 + C) | 0; d0 = (d0 + D) | 0;
  };
  const n = bytes.length, full = n - (n % 64);
  for (let o = 0; o < full; o += 64) block(bytes, o);
  const tail = new Uint8Array(n - full < 56 ? 64 : 128);
  tail.set(bytes.subarray(full)); tail[n - full] = 0x80;
  const v = new DataView(tail.buffer);
  v.setUint32(tail.length - 8, (n * 8) % 2 ** 32, true); v.setUint32(tail.length - 4, Math.floor((n * 8) / 2 ** 32), true);
  for (let o = 0; o < tail.length; o += 64) block(tail, o);
  return [a0, b0, c0, d0].map((x) => [0, 8, 16, 24].map((k) => ((x >>> k) & 255).toString(16).padStart(2, '0')).join('')).join('');
}
let CRC;
export function crc32(bytes) {
  if (!CRC) { CRC = new Int32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[i] = c; } }
  let c = -1;
  for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return ((c ^ -1) >>> 0).toString(16).padStart(8, '0');
}
const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
export const hexToB64 = (h) => btoa(h.replace(/../g, (x) => String.fromCharCode(parseInt(x, 16))));
// hashHex reads a pasted hash as lower-case hex: hex in any case, Base64, an SRI value
// (sha256-…), a sha256sum line ("hash  file") or BSD style ("SHA256 (file) = hash").
export function hashHex(s) {
  const t = (s.match(/\)\s*=\s*(\S+)\s*$/)?.[1] ?? s.trim().split(/\s+/)[0]).replace(/^sha(?:1|256|384|512)-/i, '');
  if (/^[0-9a-f]+$/i.test(t)) return t.toLowerCase();
  try { return hex(b64bytes(t)); } catch { return t.toLowerCase(); }
}

// ---- UUID ----
// uuid7: time-ordered (RFC 9562): 48-bit ms timestamp, a 12-bit counter, then random bits.
// The counter (RFC 9562 method 1) keeps IDs made in the same millisecond in order;
// it starts at a random value below 0x800 and moves the time on a step if it runs out.
let v7ms = 0, v7seq = 0;
export function uuid7(now = Date.now()) {
  const b = crypto.getRandomValues(new Uint8Array(16));
  if (now > v7ms) { v7ms = now; v7seq = ((b[6] & 0x07) << 8) | b[7]; }
  else if (++v7seq > 0xfff) { v7ms++; v7seq = 0; }
  for (let i = 0; i < 6; i++) b[i] = Math.floor(v7ms / 2 ** (8 * (5 - i))) & 0xff;
  b[6] = 0x70 | (v7seq >> 8); b[7] = v7seq & 0xff;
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
  const v = parseInt(x[16], 16);
  const variant = v < 8 ? 'NCS (old Apollo)' : v < 12 ? 'RFC 9562' : v < 14 ? 'Microsoft GUID' : 'Reserved';
  const info = { version, variant, nil: /^0+$/.test(x), max: /^f+$/.test(x) };
  if (version === 7) info.date = new Date(parseInt(x.slice(0, 12), 16));
  // v1 and v6 count 100 ns steps from 1582-10-15 (v6 stores them high bits first, so it sorts),
  // then a clock sequence and a node: a MAC address unless its multicast bit marks it as random.
  const greg = (t) => new Date(Number((BigInt('0x' + t) - 122192928000000000n) / 10000n));
  if (version === 1) info.date = greg(x.slice(13, 16) + x.slice(8, 12) + x.slice(0, 8));
  if (version === 6) info.date = greg(x.slice(0, 12) + x.slice(13, 16));
  if (version === 1 || version === 6) Object.assign(info, { clockSeq: parseInt(x.slice(16, 20), 16) & 0x3fff, node: x.slice(20).match(/../g).join(':'), mac: !(parseInt(x.slice(20, 22), 16) & 1) });
  return info;
}
// uuid5 makes the name-based UUID of `name` in namespace `ns` (RFC 9562): SHA-1 of the namespace's
// 16 bytes and the name, with version 5 and the variant set. Same input, same UUID, on any machine.
export const UUID_NS = { DNS: '6ba7b810-9dad-11d1-80b4-00c04fd430c8', URL: '6ba7b811-9dad-11d1-80b4-00c04fd430c8',
  OID: '6ba7b812-9dad-11d1-80b4-00c04fd430c8', X500: '6ba7b814-9dad-11d1-80b4-00c04fd430c8' };
const uuidHex = (b) => { const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join(''); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; };
export async function uuid5(name, ns) {
  const x = ns.trim().replace(/^urn:uuid:|[{}-]/gi, '');
  if (!/^[0-9a-f]{32}$/i.test(x)) throw new Error('The namespace must be a UUID.');
  const nb = new TextEncoder().encode(name), data = new Uint8Array(16 + nb.length);
  for (let i = 0; i < 16; i++) data[i] = parseInt(x.slice(i * 2, i * 2 + 2), 16);
  data.set(nb, 16);
  const b = new Uint8Array(await crypto.subtle.digest('SHA-1', data)).slice(0, 16);
  b[6] = (b[6] & 0x0f) | 0x50; b[8] = (b[8] & 0x3f) | 0x80;
  return uuidHex(b);
}
// ULID: 48-bit ms time then 80 random bits, in Crockford base 32 (26 letters, sorts by time).
// ponytail: two ULIDs made in the same millisecond are not kept in order (the spec's optional monotonic mode).
export function ulid(now = Date.now()) {
  const b = crypto.getRandomValues(new Uint8Array(16));
  for (let i = 0; i < 6; i++) b[i] = Math.floor(now / 2 ** (8 * (5 - i))) & 0xff;
  return bytesUlid(b);
}
const bytesUlid = (b) => { let n = 0n; for (const x of b) n = (n << 8n) | BigInt(x); let s = ''; for (let i = 0; i < 26; i++) { s = CROCKFORD[Number(n & 31n)] + s; n >>= 5n; } return s; };
// uuidToUlid / ulidToUuid: the same 128 bits written the other way. null when the input isn't one.
export function uuidToUlid(u) {
  const x = u.trim().replace(/^urn:uuid:|[{}-]/gi, '');
  if (!/^[0-9a-f]{32}$/i.test(x)) return null;
  return bytesUlid(Uint8Array.from(x.match(/../g), (p) => parseInt(p, 16)));
}
export function ulidToUuid(s) {
  const t = s.trim().toUpperCase().replace(/[IL]/g, '1').replace(/O/g, '0');  // Crockford reads I, L as 1 and O as 0
  if (!/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(t)) return null;
  const n = [...t].reduce((a, c) => (a << 5n) | BigInt(CROCKFORD.indexOf(c)), 0n);
  return uuidHex(Uint8Array.from(n.toString(16).padStart(32, '0').match(/../g), (p) => parseInt(p, 16)));
}

// ---- JSON compare ----
// jsonDiff lists every difference between two parsed values as {op, path, at, from, to}: path is jq-style
// (.order.items[0].qty) and at is the same path as a list of keys. Key order never matters. Options:
//  ignore: keys (updatedAt, anywhere) or paths (.meta.requestId, .items[*].etag) to leave out;
//  byKey: pair up list items by a shared id field (id, _id, uuid, key, slug, sku, code, name), found by itself;
//  anyOrder: other lists are compared as bags, so only items that appear or disappear are listed.
// With byKey, a changed item's path is where it is in the changed JSON, and pa is where it was in the original.
// The result also carries .keys: [[list path, id field]] for every list matched by key.
// ponytail: an item that only moved is not reported, and anyOrder compares whole items (ignore doesn't reach inside them).
const kind = (v) => (Array.isArray(v) ? 'array' : v && typeof v === 'object' ? 'object' : 'value');
const ID_KEYS = ['id', '_id', 'uuid', 'key', 'slug', 'sku', 'code', 'name'];
const canon = (v) => (kind(v) === 'object' ? `{${Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',')}}`
  : kind(v) === 'array' ? `[${v.map(canon).join(',')}]` : typeof v === 'bigint' ? String(v) : JSON.stringify(v));
// idKey: the first id field that every item on both sides has, as a plain value that's unique on each side.
function idKey(x, y) {
  if (!x.length || !y.length || ![...x, ...y].every((o) => kind(o) === 'object')) return '';
  return ID_KEYS.find((k) => [x, y].every((list) => {
    const seen = new Set();
    return list.every((o) => { const v = o[k]; if (!Object.hasOwn(o, k) || kind(v) !== 'value' || v === null) return false; const id = typeof v + ':' + v; return !seen.has(id) && seen.add(id); });
  })) || '';
}
function ignoreTest(list) {
  const keys = new Set(), paths = [];
  for (let p of list.map((s) => s.trim()).filter(Boolean)) {
    if (p[0] === '$') p = p.slice(1) || '.';
    if (p[0] !== '.' && p[0] !== '[') { keys.add(p); continue; }
    if (p[0] === '[') p = '.' + p;
    paths.push(new RegExp('^' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll('\\[\\*\\]', '\\[\\d+\\]').replaceAll('\\.\\*', '(\\.[^.[]+|\\[[^\\]]+\\])') + '$'));
  }
  return (path, k) => (typeof k === 'string' && keys.has(k)) || paths.some((r) => r.test(path));
}
export function jsonDiff(a, b, { max = 1000, ignore = [], byKey = false, anyOrder = false } = {}) {
  const out = [], keys = new Map(), at = [];
  const skip = ignoreTest(ignore);
  const add = (d) => out.push({ ...d, at: [...at] });
  const walk = (x, y, path, pa) => {
    if (out.length >= max) return;
    const tx = kind(x), ty = kind(y);
    if (tx !== ty || tx === 'value') {
      if (tx !== ty || x !== y) add({ op: 'changed', path: path || '.', ...(pa !== path && { pa: pa || '.' }), from: x, to: y });
      return;
    }
    const step = (k, fn) => { at.push(k); fn(); at.pop(); };
    if (tx === 'array') {
      const id = byKey && idKey(x, y);
      if (id || anyOrder) {
        const tag = (o) => (id ? typeof o[id] + ':' + o[id] : canon(o));
        const left = new Map();
        x.forEach((o, i) => { const t = tag(o); left.has(t) ? left.get(t).push(i) : left.set(t, [i]); });
        if (id) keys.set(path.replace(/\[\d+\]/g, '[*]') || '.', id);
        const used = new Set(), fresh = [];
        y.forEach((o, j) => {
          const i = left.get(tag(o))?.shift();
          if (i === undefined) return fresh.push(j);
          used.add(i);
          if (id && !skip(pathJoin(path, j), j)) step(j, () => walk(x[i], o, pathJoin(path, j), pathJoin(pa, i)));
        });
        x.forEach((o, i) => used.has(i) || skip(pathJoin(pa, i), i) || step(i, () => add({ op: 'removed', path: pathJoin(pa, i), from: o })));
        for (const j of fresh) if (!skip(pathJoin(path, j), j)) step(j, () => add({ op: 'added', path: pathJoin(path, j), to: y[j] }));
        return;
      }
      for (let i = 0; i < Math.max(x.length, y.length); i++) {
        const p = pathJoin(path, i);
        if (skip(p, i)) continue;
        if (i >= y.length) step(i, () => add({ op: 'removed', path: pathJoin(pa, i), from: x[i] }));
        else if (i >= x.length) step(i, () => add({ op: 'added', path: p, to: y[i] }));
        else step(i, () => walk(x[i], y[i], p, pathJoin(pa, i)));
      }
      return;
    }
    for (const k of Object.keys(x)) {
      const p = pathJoin(path, k);
      if (skip(p, k)) continue;
      if (!Object.hasOwn(y, k)) step(k, () => add({ op: 'removed', path: pathJoin(pa, k), from: x[k] }));
      else step(k, () => walk(x[k], y[k], p, pathJoin(pa, k)));
    }
    for (const k of Object.keys(y)) if (!Object.hasOwn(x, k) && !skip(pathJoin(path, k), k)) step(k, () => add({ op: 'added', path: pathJoin(path, k), to: y[k] }));
  };
  walk(a, b, '', '');
  const res = out.slice(0, max);
  Object.defineProperty(res, 'keys', { value: [...keys] }); // not enumerable: the result still reads as a plain list
  return res;
}
// jsonPatch: RFC 6902 operations that turn a into b (items compared by position, so every path is exact).
// Removals at the end of one list run last-first, so each index is still right when it's applied.
export function jsonPatch(a, b, ignore = []) {
  const ptr = (at) => at.map((k) => '/' + String(k).replaceAll('~', '~0').replaceAll('/', '~1')).join('');
  const ops = jsonDiff(a, b, { max: Infinity, ignore }).map((d) => ({ op: { changed: 'replace', added: 'add', removed: 'remove' }[d.op], path: ptr(d.at), ...(d.op !== 'removed' && { value: d.to }) }));
  const item = (o) => o?.op === 'remove' && /\/\d+$/.test(o.path) && o.path.replace(/\/\d+$/, '/'); // '/' keeps a top-level list truthy
  for (let i = 0, j; i < ops.length; i = j) { // reverse each run of removals from one list
    for (j = i + 1; item(ops[i]) && item(ops[j]) === item(ops[i]); j++);
    ops.splice(i, j - i, ...ops.slice(i, j).reverse());
  }
  return ops;
}
// jsonLines prints a value like JSON.stringify(v, null, 2) and notes which lines each path covers: {lines, spans}.
export function jsonLines(value) {
  const lines = [], spans = new Map();
  const put = (v, path, pad, head, tail) => {
    const start = lines.length, t = kind(v);
    const keys = t === 'object' ? Object.keys(v) : null, n = t === 'array' ? v.length : keys ? keys.length : 0;
    if (!n) lines.push(pad + head + (t === 'array' ? '[]' : t === 'object' ? '{}' : jsonText(v)) + tail);
    else {
      lines.push(pad + head + (keys ? '{' : '['));
      for (let i = 0; i < n; i++) put(v[keys ? keys[i] : i], pathJoin(path, keys ? keys[i] : i), pad + '  ', keys ? JSON.stringify(keys[i]) + ': ' : '', i < n - 1 ? ',' : '');
      lines.push(pad + (keys ? '}' : ']') + tail);
    }
    spans.set(path || '.', [start, lines.length - 1]);
  };
  put(value, '', '', '', '');
  return { lines, spans };
}

// ---- Cron ----
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MACROS = { '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *', '@weekly': '0 0 * * 0', '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *' };
const cronLike = /^[\d*,/?LW#-]+$|^[A-Za-z]{3}([-,][A-Za-z]{3})*$|^[A-Za-z]{3}[L#]\d?$/;
// The formats differ in fields, weekday numbers and extras. Quartz and AWS count weekdays 1-7 from
// Sunday; Unix cron and Spring use 0-7 (0 and 7 are both Sunday). Quartz and AWS need ? in exactly
// one of the two day fields. GitHub Actions and Kubernetes use Unix cron.
export const CRON_DIALECTS = {
  unix: { name: 'Unix cron', fields: ['min', 'hour', 'dom', 'mon', 'dow'] },
  quartz: { name: 'Quartz', fields: ['sec', 'min', 'hour', 'dom', 'mon', 'dow', 'year'], dow1: true, extras: true, q: true, optYear: true },
  spring: { name: 'Spring', fields: ['sec', 'min', 'hour', 'dom', 'mon', 'dow'], extras: true },
  aws: { name: 'AWS EventBridge', fields: ['min', 'hour', 'dom', 'mon', 'dow', 'year'], dow1: true, extras: true, q: true },
};
const CRON_FIELD = { sec: ['Second', 0, 59, 'second'], min: ['Minute', 0, 59, 'minute'], hour: ['Hour', 0, 23, 'hour'], dom: ['Day of month', 1, 31, 'day'],
  mon: ['Month', 1, 12, 'month', MONTHS], dow: ['Day of week', 0, 7, 'day', DAYS], year: ['Year', 1970, 2199, 'year'] };
const ORDINAL = ['first', 'second', 'third', 'fourth', 'fifth'];
const wdOf = (y, mo, d) => new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
const monthDays = (y, mo) => new Date(Date.UTC(y, mo, 0)).getUTCDate();

function cronField(text, key, d) {
  let [name, lo, hi, unit, names] = CRON_FIELD[key];
  const dow = key === 'dow';
  if (dow && d.dow1) [lo, hi] = [1, 7];
  const norm = (v) => (dow ? (d.dow1 ? v - 1 : v % 7) : v);  // weekdays are kept as 0-6 from Sunday
  const num = (s) => {
    let v = /^\d+$/.test(s) ? +s : NaN;
    if (names && /^[a-z]{3}$/i.test(s)) {
      const i = names.findIndex((n) => n.slice(0, 3).toLowerCase() === s.toLowerCase());
      v = i < 0 ? NaN : i + (names === MONTHS || d.dow1 ? 1 : 0);
    }
    if (!(v >= lo && v <= hi)) throw new Error(`${name} must be ${lo}–${hi}${names ? ` or a name like ${names[1].slice(0, 3).toUpperCase()}` : ''}, not "${s}".`);
    return v;
  };
  const f = { key, name, raw: text, unit, names, norm, set: new Set(), items: [], q: false };
  if (text === '?') {
    if (!d.extras || (key !== 'dom' && key !== 'dow')) throw new Error(`${name}: ? only goes in day of month or day of week${d.extras ? '' : ', and only in Quartz, Spring and AWS. Pick one of those as the format'}.`);
    return Object.assign(f, { q: true, star: true, all: true });
  }
  for (const part of text.split(',')) {
    let m;
    // Extras: L (last), W (nearest weekday), # (nth weekday). Each item becomes a test on a date.
    if (d.extras && key === 'dom' && (m = /^L(?:-(\d+))?$/i.exec(part))) {
      const n = +(m[1] || 0);
      if (n > 30) throw new Error(`${name}: L-${n} is more days than a month has.`);
      f.items.push({ special: n ? `${n} day${n > 1 ? 's' : ''} before the last day` : 'the last day', test: (y, mo, dd) => dd === monthDays(y, mo) - n });
    } else if (d.extras && key === 'dom' && /^LW$/i.test(part)) {
      f.items.push({ special: 'the last weekday', test: (y, mo, dd) => { let t = monthDays(y, mo); const w = wdOf(y, mo, t); t -= w === 6 ? 1 : w === 0 ? 2 : 0; return dd === t; } });
    } else if (d.extras && key === 'dom' && (m = /^(\d+)W$/i.exec(part))) {
      const n = num(m[1]);
      // The weekday nearest day n, never crossing into another month (1W on a Saturday is Monday the 3rd).
      f.items.push({ special: `the weekday nearest day ${n}`, test: (y, mo, dd) => {
        const last = monthDays(y, mo);
        if (n > last) return false;
        const w = wdOf(y, mo, n);
        const t = w === 6 ? (n === 1 ? 3 : n - 1) : w === 0 ? (n === last ? n - 2 : n + 1) : n;
        return dd === t;
      } });
    } else if (d.extras && dow && (m = /^(\w+?)L$/i.exec(part))) {
      const w = norm(num(m[1]));
      f.items.push({ special: `the last ${DAYS[w]}`, test: (y, mo, dd, wd) => wd === w && dd + 7 > monthDays(y, mo) });
    } else if (d.extras && dow && (m = /^(\w+)#([1-5])$/.exec(part))) {
      const w = norm(num(m[1])), k = +m[2];
      f.items.push({ special: `the ${ORDINAL[k - 1]} ${DAYS[w]}`, test: (y, mo, dd, wd) => wd === w && Math.ceil(dd / 7) === k });
    } else {
      m = /^(\*|[^-/*]+)(?:-([^-/]+))?(?:\/(\d+))?$/.exec(part);
      if (!m) throw new Error(`${name}: can't read "${part}".${/[?LW#]/.test(part) && !d.extras ? ' ? L W and # are not standard cron: pick Quartz, Spring or AWS as the format.' : ''}`);
      const step = m[3] ? +m[3] : 1;
      if (step < 1) throw new Error(`${name}: a step of 0 never moves.`);
      const star = m[1] === '*';
      const a = star ? lo : num(m[1]);
      const b = star ? (dow && !d.dow1 ? 6 : hi) : m[2] ? num(m[2]) : m[3] ? hi : a;
      if (b < a) throw new Error(`${name}: the range ${part} runs backwards.`);
      for (let v = a; v <= b; v += step) f.set.add(norm(v));
      f.items.push({ star, a, b, step, single: !star && !m[2] && !m[3] });
    }
  }
  return Object.assign(f, { star: text.startsWith('*'), all: f.items.some((i) => i.star && i.step === 1) });
}
const dayHit = (f, y, mo, d, wd) => f.set.has(f.key === 'dom' ? d : wd) || f.items.some((i) => i.test?.(y, mo, d, wd));

// cronGuess picks a format from the field count: 6 fields with a year-like last field and ? in a
// day field is AWS; otherwise 6 is Quartz (if it has ?) or Spring; 7 is Quartz.
function cronGuess(p) {
  if (p.length < 6 || p.length > 7 || !p.every((x) => cronLike.test(x))) return 'unix';
  if (p.length === 7) return 'quartz';
  if (/^(\*|\d{4}([-,/]\d{1,4})*)$/.test(p[5]) && (p[2] === '?' || p[4] === '?')) return 'aws';
  return p[3] === '?' || p[5] === '?' ? 'quartz' : 'spring';
}

// cronParse reads a schedule in one of CRON_DIALECTS ('auto' guesses). A Unix crontab line may carry
// its command; AWS may be wrapped in cron(...). Returns {dialect, guessed, fields, list, command, text,
// notes} or throws an Error with a plain message, the same one the platform would give.
export function cronParse(expr, dialect = 'auto') {
  let t = expr.trim().replace(/\s+/g, ' ');
  const guessed = dialect === 'auto';
  const wrapped = /^cron\((.*)\)$/i.exec(t);
  if (wrapped) { t = wrapped[1].trim(); if (guessed) dialect = 'aws'; }
  if (/^@reboot\b/i.test(t)) throw new Error('@reboot runs once when the machine starts, so it has no schedule.');
  const first = t.split(' ')[0].toLowerCase();
  if (MACROS[first]) {
    if (guessed) dialect = 'unix';
    if (dialect === 'quartz' || dialect === 'aws') throw new Error(`${CRON_DIALECTS[dialect].name} has no shortcuts like ${first}. Write the fields out.`);
    t = (dialect === 'spring' ? '0 ' : '') + MACROS[first] + t.slice(first.length);
  }
  const parts = t ? t.split(' ') : [];
  if (guessed && !wrapped && !MACROS[first]) dialect = cronGuess(parts);
  const d = CRON_DIALECTS[dialect];
  if (!d) throw new Error(`Unknown cron format "${dialect}".`);
  const keys = d.fields, need = keys.length - (d.optYear ? 1 : 0);
  const list = keys.map((k) => CRON_FIELD[k][0].toLowerCase()).join(', ');
  if (dialect === 'unix') {
    if (parts.length < 5) throw new Error(`A cron schedule has 5 fields: ${list}. This has ${parts.length}.`);
    if (parts.length <= 7 && parts.length > 5 && parts.slice(5).every((p) => cronLike.test(p))) {
      throw new Error('This has 6 or 7 fields, so it is not Unix cron. Pick Quartz, Spring or AWS as the format, or remove the extra field.');
    }
  } else if (parts.length < need || parts.length > keys.length) {
    throw new Error(`${d.name} schedules have ${need === keys.length ? need : `${need} or ${keys.length}`} fields: ${list}. This has ${parts.length}.`);
  }
  const fields = {};
  keys.forEach((k, i) => { if (parts[i] != null) fields[k] = cronField(parts[i], k, d); });
  const { dom, dow } = fields;
  if (d.q && dom.q === dow.q) {
    const ex = dialect === 'aws' ? 'cron(0 9 ? * MON-FRI *)' : '0 0 9 ? * MON-FRI';
    throw new Error(`${d.name} needs ? in exactly one of day of month and day of week. For example, weekdays at 09:00 is ${ex}.`);
  }
  const notes = [];
  const dowNums = /(^|[,-])\d/.test(dow.raw);
  if (d.dow1 && dowNums) notes.push(`In ${d.name}, weekday 1 is Sunday and 7 is Saturday, so 2-6 is Monday to Friday. In Unix cron, 1-5 is Monday to Friday.`);
  if (dialect === 'spring' && dowNums) notes.push('In Spring, weekday 0 and 7 are Sunday, as in Unix cron. Quartz counts 1 as Sunday.');
  if (dialect === 'spring' && !dom.star && !dow.star) notes.push('Both day fields are set: Spring runs only on days that match both. Unix cron runs on days that match either.');
  const out = { dialect, guessed, fields, list: keys.filter((k) => fields[k]).map((k) => fields[k]), command: dialect === 'unix' ? parts.slice(5).join(' ') : '', notes };
  for (const f of out.list) f.text = fieldText(f);
  out.text = cronText(out);
  return out;
}

const pad = (n) => String(n).padStart(2, '0');
const andList = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const sorted = (s) => [...s].sort((a, b) => a - b);
function itemText(it, f) {
  if (it.special) return it.special;
  const label = (v) => (f.names ? f.names[f.names === MONTHS ? v - 1 : f.norm(v)] : String(v));
  if (it.star) return it.step === 1 ? `every ${f.unit}` : `every ${it.step} ${f.unit}s`;
  if (it.single) return label(it.a);
  const range = `${label(it.a)} through ${label(it.b)}`;
  if (it.step > 1) return `every ${it.step} ${f.unit}s from ${range}`;
  return f.unit === 'minute' || f.unit === 'hour' || f.unit === 'second' ? `every ${f.unit} from ${range}` : range;
}
const fieldText = (f) => (f.q ? 'any (set by the other day field)' : andList(f.items.map((it) => itemText(it, f))));
function cronText({ dialect, fields: { sec, min: mi, hour: ho, dom: dm, mon: mo, dow: dw, year } }) {
  const singles = (f) => f.items.every((i) => i.single);
  let s;
  if (singles(mi) && singles(ho) && mi.set.size * ho.set.size <= 6) {
    const secs = sec && singles(sec) && sec.set.size === 1 && !sec.set.has(0) ? ':' + pad([...sec.set][0]) : '';
    s = 'At ' + andList(sorted(ho.set).flatMap((h) => sorted(mi.set).map((m) => `${pad(h)}:${pad(m)}${secs}`)));
    if (secs) sec = null;  // already in the time
  } else {
    s = mi.all ? 'Every minute' : singles(mi) ? `At minute ${andList(sorted(mi.set))}` : fieldText(mi).replace(/^e/, 'E');
    if (!ho.all) s += singles(ho) ? ` past hour ${andList(sorted(ho.set))}` : ` past ${fieldText(ho)}`;
    else if (singles(mi)) s += ' past every hour';
  }
  if (sec && !(singles(sec) && sec.set.size === 1 && sec.set.has(0))) {
    const st = sec.all ? 'Every second' : singles(sec) ? `At second ${andList(sorted(sec.set))}` : fieldText(sec).replace(/^e/, 'E');
    s = `${st}, ${s[0].toLowerCase()}${s.slice(1)}`;
  }
  // Day fields: plain days read "on day 1 and 15 of the month"; L W # read "on the last Friday of the month".
  const dayText = (f, plain) => {
    const sp = f.items.filter((i) => i.special).map((i) => i.special);
    const pl = f.items.filter((i) => !i.special);
    if (!sp.length) return plain;
    const rest = pl.length ? [f.key === 'dom' && !pl.some((i) => i.star) ? `day ${andList(pl.map((i) => itemText(i, f)))}` : andList(pl.map((i) => itemText(i, f)))] : [];
    return `on ${andList([...rest, ...sp])} of the month`;
  };
  const dom = !dm.all && dayText(dm, `${dm.items.some((i) => i.star) ? '' : 'on day '}${fieldText(dm)} of the month`);
  const dow = !dw.all && dayText(dw, `on ${fieldText(dw)}`);
  if (dom && dow) s += ` ${dom} ${dialect === 'spring' || dm.star || dw.star ? 'and' : 'or'} ${dow}`;
  else if (dom || dow) s += ' ' + (dom || dow);
  if (!mo.all) s += ` in ${fieldText(mo)}`;
  if (year && !year.all) s += ` (${fieldText(year)} only)`;
  return s + '.';
}

// cronNext returns up to n runs after `from`, read on the clock of `zone` (an IANA name).
// Each run is {ms, date, wall: {y, mo, d, h, mi, s}, dst}. dst is 'gap' when that clock time is
// skipped as clocks go forward (ms is then the moment just after the jump), 'repeat' when it
// happens twice as clocks go back (ms is the first one), else null.
export function cronNext(c, from = Date.now(), n = 5, zone = 'UTC') {
  const { sec, min: mi, hour: ho, mon: mo, year: yr, dom, dow } = c.fields;
  const dayOk = (y, m, d, wd) => {
    const a = dayHit(dom, y, m, d, wd), b = dayHit(dow, y, m, d, wd);
    if (dom.q) return b;
    if (dow.q) return a;
    return c.dialect === 'spring' || dom.star || dow.star ? a && b : a || b;
  };
  const lastYear = yr ? Math.max(...yr.set) : Infinity;
  // Walk the wall clock in UTC arithmetic (no daylight saving inside the walk), then place each hit.
  const p = tzParts(zone, from);
  const w = new Date(Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, sec ? p.second + 1 : 0));
  if (!sec) w.setUTCMinutes(w.getUTCMinutes() + 1);
  const out = [];
  for (let guard = 0; out.length < n && guard < 300000; guard++) {
    const Y = w.getUTCFullYear(), M = w.getUTCMonth() + 1, D = w.getUTCDate();
    if (Y > lastYear) break;
    if (yr && !yr.set.has(Y)) w.setTime(Date.UTC(Y + 1, 0, 1));
    else if (!mo.set.has(M)) w.setTime(Date.UTC(Y, M, 1));
    else if (!dayOk(Y, M, D, w.getUTCDay())) w.setTime(Date.UTC(Y, M - 1, D + 1));
    else if (!ho.set.has(w.getUTCHours())) w.setTime(Date.UTC(Y, M - 1, D, w.getUTCHours() + 1));
    else if (!mi.set.has(w.getUTCMinutes())) w.setTime(Date.UTC(Y, M - 1, D, w.getUTCHours(), w.getUTCMinutes() + 1));
    else if (sec && !sec.set.has(w.getUTCSeconds())) w.setUTCSeconds(w.getUTCSeconds() + 1);
    else {
      const wall = { y: Y, mo: M, d: D, h: w.getUTCHours(), mi: w.getUTCMinutes(), s: w.getUTCSeconds() };
      const r = tzToUtc(zone, Y, M, D, wall.h, wall.mi);
      const ms = r.ms + wall.s * 1000;
      if (ms > from) out.push({ ms, date: new Date(ms), wall, dst: r.note });
      if (sec) w.setUTCSeconds(w.getUTCSeconds() + 1); else w.setUTCMinutes(w.getUTCMinutes() + 1);
    }
  }
  return out;
}

// cronAs writes the same schedule in another format: {text} or {error} saying why it can't be.
export function cronAs(c, to) {
  const src = CRON_DIALECTS[c.dialect], d = CRON_DIALECTS[to], F = c.fields;
  if (!d.extras && [F.dom, F.dow].some((f) => f.items.some((i) => i.special))) return { error: 'Unix cron has no L, W or #.' };
  const sec = F.sec ? F.sec.raw : '0';
  if (!d.fields.includes('sec') && !(F.sec ? F.sec.set.size === 1 && F.sec.set.has(0) && !F.sec.items[0].star : true)) return { error: `${d.name} can't run more than once a minute.` };
  const year = F.year ? F.year.raw : '*';
  if (!d.fields.includes('year') && year !== '*') return { error: `${d.name} has no year field.` };
  // Weekday numbers move by one between the 0-from-Sunday and 1-from-Sunday formats (not after / or #).
  const dowRaw = F.dow.q || src.dow1 === d.dow1 ? F.dow.raw : F.dow.raw.replace(/(^|[,-])(\d+)/g, (_, pre, n) => pre + (src.dow1 ? +n - 1 : (+n % 7) + 1));
  let dom = F.dom.q ? '*' : F.dom.raw, dow = F.dow.q ? '*' : dowRaw;
  const domSet = !F.dom.q && !F.dom.all, dowSet = !F.dow.q && !F.dow.all;
  if (domSet && dowSet) {
    if (d.q) return { error: `${d.name} can't set both day of month and day of week.` };
    const either = (k) => k !== 'spring' && !F.dom.star && !F.dow.star;
    if (either(c.dialect) !== either(to)) return { error: 'Both day fields are set, and Unix cron (either day) and Spring (both days) read that differently.' };
  }
  if (d.q) { if (dowSet) dom = '?'; else dow = '?'; }
  const parts = [...(d.fields.includes('sec') ? [sec] : []), F.min.raw, F.hour.raw, dom, F.mon.raw, dow, ...(to === 'aws' || (to === 'quartz' && year !== '*') ? [year] : [])];
  const text = to === 'aws' ? `cron(${parts.join(' ')})` : parts.join(' ');
  try { cronParse(text, to); } catch (e) { return { error: e.message }; }
  return { text };
}

// ---- JSON <-> CSV ----
// Nested objects become dotted columns (user.name). Lists follow arrays:
//  'json' keeps a list as JSON text in one cell; 'join' writes a list of plain values as "a; b";
//  'index' gives each item its own column (tags.0, tags.1); 'rows' gives each item its own row (see explode).
function flatten(o, pre, out, arrays = 'json') {
  for (const [k, x] of Object.entries(o)) {
    const t = kind(x);
    if (t === 'array' && !x.length && arrays === 'index') continue; // no items, no columns
    if ((t === 'object' || (t === 'array' && arrays === 'index')) && Object.keys(x).length) flatten(x, pre + k + '.', out, arrays);
    else if (t === 'array' && arrays === 'join' && x.every((y) => kind(y) === 'value')) out.set(pre + k, x.map((y) => (y == null ? '' : String(y))).join('; '));
    else out.set(pre + k, x);
  }
  return out;
}
// explode turns one flattened record into one row per list item. Several lists in one record are
// zipped (item 1 of each on row 1, and so on) instead of multiplied, so the row count stays predictable.
function explode(m) {
  const lists = [...m.values()].filter((x) => Array.isArray(x) && x.length);
  if (!lists.length) return [new Map([...m].filter(([, x]) => !Array.isArray(x) || x.length))];
  return Array.from({ length: Math.max(...lists.map((x) => x.length)) }, (_, i) => {
    const r = new Map();
    for (const [k, x] of m) {
      if (!Array.isArray(x)) r.set(k, x);
      else if (i < x.length) kind(x[i]) === 'object' ? flatten(x[i], k + '.', r) : r.set(k, x[i]);
    }
    return r;
  });
}
// jsonLinesParse reads JSON Lines (one JSON value per line, as in logs); null when it isn't that.
export function jsonLinesParse(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return null;
  const out = [];
  for (const l of lines) { const p = jsonParse(l); if (p.error) return null; out.push(p.value); }
  return out;
}
// safe puts ' before text cells that start with = + - @ tab or CR, so a spreadsheet
// shows them as text instead of running them as a formula (CSV injection, OWASP).
export function jsonToCsv(text, delim = ',', safe = false, arrays = 'json') {
  const p = jsonParse(text), lines = p.error && jsonLinesParse(text);
  if (p.error && !lines) return p;
  let v = lines || p.value, from = '';
  if (kind(v) === 'object') { // an API reply like {"data": [...]}: use its one list of rows
    const lists = Object.entries(v).filter(([, x]) => Array.isArray(x) && x.some((y) => kind(y) === 'object'));
    if (lists.length === 1) [from, v] = lists[0];
  }
  if (!Array.isArray(v)) v = [v];
  if (!v.length) return { error: 'The list is empty, so there are no rows.' };
  let rows = v.map((x) => (kind(x) === 'object' ? flatten(x, '', new Map(), arrays) : new Map([['value', x]])));
  if (arrays === 'rows') rows = rows.flatMap(explode);
  const cols = [...new Set(rows.flatMap((r) => [...r.keys()]))];
  let guarded = 0;
  const cell = (x) => {
    let s = x == null ? '' : typeof x === 'object' ? jsonText(x) : String(x);
    if (safe && typeof x === 'string' && /^[=+\-@\t\r]/.test(s) && !/^[+-]?\d+(\.\d+)?$/.test(s)) { s = "'" + s; guarded++; }
    return /["\r\n]|^\s|\s$/.test(s) || s.includes(delim) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  const out = [cols.map(cell).join(delim), ...rows.map((r) => cols.map((c) => cell(r.get(c))).join(delim))].join('\n');
  return { out, rows: rows.length, records: v.length, cols: cols.length, from, guarded, jsonl: !!lines };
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
// A cell holding a JSON list or object (as JSON → CSV writes them) becomes that list or object again.
function typed(s) {
  if (s === 'true' || s === 'false') return s === 'true';
  if (/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/.test(s)) {
    const n = Number(s);
    if (Number.isFinite(n) && (!/^-?\d+$/.test(s) || Number.isSafeInteger(n))) return n;
  }
  if (/^\s*[[{]/.test(s)) { const p = jsonParse(s); if (!p.error) return p.value; }
  return s;
}
// put sets a key as plain data, so a header such as __proto__ can't change the object's prototype.
const put = (o, k, v) => Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });
// nest rebuilds dotted headers into objects (user.name → {user: {name}}), and 0, 1, 2… keys into lists,
// so JSON → CSV → JSON gives back the same shape. When one header is the start of another (a and a.b),
// the longer one stays flat, so no value is lost.
function nest(flat) {
  const keys = Object.keys(flat), all = new Set(keys), out = {}, made = new Set();
  for (const k of keys) {
    const parts = k.split('.');
    const deep = parts.length > 1 && parts.every(Boolean) && !parts.slice(1).some((_, i) => all.has(parts.slice(0, i + 1).join('.')));
    if (!deep) { put(out, k, flat[k]); continue; }
    let o = out;
    for (const p of parts.slice(0, -1)) { if (!Object.hasOwn(o, p)) { put(o, p, {}); made.add(o[p]); } o = o[p]; }
    put(o, parts.at(-1), flat[k]);
  }
  const fix = (o) => {
    for (const [k, v] of Object.entries(o)) if (made.has(v)) put(o, k, fix(v));
    const ks = Object.keys(o);
    return o !== out && ks.every((k, i) => k === String(i)) ? ks.map((k) => o[k]) : o;
  };
  return fix(out);
}
export function csvToJson(text, { delim = guessDelim(text), types = true, nested = false } = {}) {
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
  const width = body.reduce((w, r) => Math.max(w, r.length), keys.length); // no spread: big files would overflow the stack
  for (let i = keys.length; i < width; i++) keys.push(`column ${i + 1}`);
  const list = body.map((r) => {
    const o = {};
    keys.forEach((k, i) => put(o, k, types ? typed(r[i] ?? '') : r[i] ?? ''));
    return nested ? nest(o) : o;
  });
  return { out: jsonText(list, 2), rows: list.length, cols: keys.length, delim };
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
  '-u': 'user', '--user': 'user', '-b': 'cookie', '--cookie': 'cookie', '-A': 'agent', '--user-agent': 'agent', '-e': 'referer', '--referer': 'referer', '--url': 'url', '-T': 'upload', '--upload-file': 'upload',
  '-m': 'timeout', '--max-time': 'timeout', '--connect-timeout': 'connect' };
// Options that take a value but don't change the request itself.
const CURL_SKIP = new Set(['-o', '--output', '-x', '--proxy', '--retry', '-w', '--write-out', '-c', '--cookie-jar', '-E', '--cert', '--key', '--cacert', '-r', '--range', '--resolve', '-y', '-Y', '--limit-rate', '-K', '--config', '--retry-delay', '--retry-max-time', '--max-redirs', '-D', '--dump-header', '--trace', '--trace-ascii', '--stderr', '-U', '--proxy-user', '--interface', '-C', '--continue-at']);
const SHORT_WITH_VALUE = 'XHdFubAeTomxwcErKyYDUC';

// fromCmd turns Chrome's Windows "Copy as cURL (cmd)" into bash quoting: ^ escapes each
// character, a line ends in " ^", and a newline inside a value is "^" plus two newlines.
// What is left ("..." with \" and \\ inside) is read by shellWords like bash.
const fromCmd = (s) => (/\^"|\s\^\r?\n/.test(s) ? s.replace(/\^\r?\n\r?\n/g, '\n').replace(/\^\r?\n/g, ' ').replace(/\^(.)/g, '$1') : s);

// A parsed request, whatever it was pasted as:
// {from, method, url, headers: [[k, v]], body, form: [{name, value, file}], user, insecure,
//  follow, compressed, timeout, connect (seconds), notes}.
const request = (r) => {
  const req = { from: 'curl', method: 'GET', url: '', headers: [], body: null, form: [], user: '', insecure: false, follow: false, compressed: false, timeout: 0, connect: 0, notes: [], ...r };
  // curl lets an explicit Authorization header win over -u; emitting both breaks PowerShell (duplicate key)
  if (req.user && req.headers.some(([k]) => /^authorization$/i.test(k))) { req.user = ''; req.notes = [...req.notes, 'The user name and password were left out: the Authorization header replaces them, as in curl.']; }
  return req;
};
const seconds = (v, flag) => {
  const n = Number(v);
  if (!(n > 0)) throw new Error(`${flag} needs a number of seconds, got "${v}".`);
  return n;
};

// parseCurl turns a curl command into a request. Throws on bad input.
export function parseCurl(text) {
  const w = shellWords(fromCmd(text.trim()));
  if (!w.length || !/(^|[/\\])curl(\.exe)?$/i.test(w[0])) throw new Error('Paste a command that starts with curl.');
  const r = { method: '', url: '', headers: [], data: [], form: [], user: '', get: false, head: false, insecure: false, json: false, follow: false, compressed: false, timeout: 0, connect: 0, notes: [] };
  const header = (k, v) => r.headers.push([k, v]);
  const set = (kind, v, a) => {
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
    else if (kind === 'timeout') r.timeout = seconds(v, a);
    else if (kind === 'connect') r.connect = seconds(v, a);
  };
  const flag = (f) => {
    if (f === '-G' || f === '--get') r.get = true;
    else if (f === '-I' || f === '--head') r.head = true;
    else if (f === '-k' || f === '--insecure') r.insecure = true;
    else if (f === '-L' || f === '--location') r.follow = true;
    else if (f === '--compressed') r.compressed = true;
  };
  for (let i = 1; i < w.length; i++) {
    const a = w[i];
    const take = () => { if (i + 1 >= w.length) throw new Error(`${a} needs a value after it.`); return w[++i]; };
    if (a.startsWith('--')) {
      if (CURL_ARG[a]) set(CURL_ARG[a], take(), a);
      else if (CURL_SKIP.has(a)) take();
      else flag(a);
    } else if (a.startsWith('-') && a.length > 1) {
      for (let k = 1; k < a.length; k++) {
        const f = '-' + a[k];
        if (!SHORT_WITH_VALUE.includes(a[k])) { flag(f); continue; }
        const v = a.slice(k + 1) || take();
        if (CURL_ARG[f]) set(CURL_ARG[f], v, f);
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
  const { insecure, follow, compressed, timeout, connect, user, notes, form, headers } = r;
  return request({ method, url, headers, body, form, user, insecure, follow, compressed, timeout, connect, notes });
}

// HTTP/2 pseudo-headers that Chrome's PowerShell and fetch copies list as plain headers.
const PSEUDO = /^:?(authority|method|path|scheme)$/i;

// parsePowerShell reads Chrome's "Copy as PowerShell": an optional WebRequestSession (user agent,
// cookies) and one Invoke-WebRequest / Invoke-RestMethod call. Nothing is run; strings are read
// with PowerShell's quoting rules.
// ponytail: literal strings and @{} tables only; a variable other than the session is left out with a note.
export function parsePowerShell(text) {
  const t = text.replace(/`\r?\n/g, ' ');
  let i = 0;
  const ws = () => { while (/[ \t\r]/.test(t[i] || '')) i++; };
  const str = () => {  // at a quote: read one string, move past it
    const q = t[i++];
    let v = '';
    for (;;) {
      if (i >= t.length) throw new Error('A quote is never closed.');
      const c = t[i++];
      if (q === "'") { if (c !== "'") v += c; else if (t[i] === "'") { v += "'"; i++; } else return v; continue; }
      if (c === '`') { const e = t[i++]; v += { n: '\n', r: '\r', t: '\t', 0: '\0' }[e] ?? e; } else if (c === '"') { if (t[i] === '"') { v += '"'; i++; } else return v; } else v += c;
    }
  };
  const word = () => { const m = /^[^\s;|)}]+/.exec(t.slice(i)); i += m ? m[0].length : 0; return m ? m[0] : ''; };
  const value = () => {
    ws();
    if (t[i] === '"' || t[i] === "'") return str();
    if (t.startsWith('@{', i)) {
      i += 2;
      const table = [];
      for (;;) {
        while (/[\s;]/.test(t[i] || '')) i++;
        if (i >= t.length) throw new Error('A @{ table is never closed.');
        if (t[i] === '}') { i++; return table; }
        let k;
        if (t[i] === '"' || t[i] === "'") k = str();
        else { const m = /^[^\s=;}]+/.exec(t.slice(i)); if (!m) throw new Error('Could not read the @{ table.'); k = m[0]; i += k.length; }
        ws();
        if (t[i] !== '=') throw new Error(`Expected = after "${k}" in the @{ table.`);
        i++;
        table.push([k, value()]);
      }
    }
    if (t[i] === '(') {  // ([System.Text.Encoding]::UTF8.GetBytes("...")): take the string inside
      let depth = 0, inner = null;
      for (; i < t.length; i++) {
        if (t[i] === '"' || t[i] === "'") { const s = str(); inner ??= s; i--; continue; }
        if (t[i] === '(') depth++;
        else if (t[i] === ')' && --depth === 0) { i++; break; }
      }
      return inner;
    }
    return word();
  };
  const r = request({ from: 'PowerShell', follow: true, compressed: true });
  const session = /\$(\w+)\s*=\s*New-Object\s+Microsoft\.PowerShell\.Commands\.WebRequestSession/i.exec(t);
  if (session) {
    const ua = new RegExp(`\\$${session[1]}\\.UserAgent\\s*=\\s*`, 'i').exec(t);
    if (ua) { i = ua.index + ua[0].length; const v = value(); if (typeof v === 'string') r.headers.push(['User-Agent', v]); }
    const cookies = [];
    for (const m of t.matchAll(/New-Object\s+System\.Net\.Cookie\(\s*/gi)) {
      i = m.index + m[0].length;
      const name = value(); ws(); if (t[i] === ',') i++;
      const v = value();
      if (typeof name === 'string' && typeof v === 'string') cookies.push(`${name}=${v}`);
    }
    if (cookies.length) r.headers.push(['Cookie', cookies.join('; ')]);
  }
  const call = /\b(Invoke-WebRequest|Invoke-RestMethod|iwr|irm)\b/i.exec(t);
  if (!call) throw new Error('No Invoke-WebRequest or Invoke-RestMethod call found.');
  i = call.index + call[0].length;
  let contentType = '';
  for (;;) {
    ws();
    if (i >= t.length || /[\n;|]/.test(t[i])) break;
    if (t[i] !== '-') { const v = value(); if (!r.url && typeof v === 'string') r.url = v; continue; }
    const name = word().slice(1).toLowerCase();
    if (['usebasicparsing', 'skipcertificatecheck', 'skiphttperrorcheck', 'disablekeepalive', 'skipheadervalidation'].includes(name)) { if (name === 'skipcertificatecheck') r.insecure = true; continue; }
    const v = value();
    if (name === 'uri') r.url = v;
    else if (name === 'method') r.method = String(v).toUpperCase();
    else if (name === 'headers') {
      if (Array.isArray(v)) for (const [k, x] of v) { if (!PSEUDO.test(k) && typeof x === 'string') r.headers.push([k, x]); }
      else r.notes.push(`The headers come from ${v}; add them by hand.`);
    } else if (name === 'contenttype') contentType = v;
    else if (name === 'body') { if (typeof v === 'string') r.body = v; else r.notes.push(`The body comes from ${v ?? 'an expression'}; paste it in by hand.`); }
    else if (name === 'useragent') r.headers.push(['User-Agent', v]);
    else if (name === 'timeoutsec') r.timeout = seconds(v, '-TimeoutSec');
    else if (name === 'maximumredirection') r.follow = Number(v) > 0;
    else if (name === 'credential') r.notes.push('-Credential was left out; add the user name and password with Basic auth.');
    else if (name === 'infile') r.notes.push(`The body is read from the file ${v}; paste its contents in.`);
  }
  if (!r.url) throw new Error('No -Uri found in the command.');
  if (contentType && !r.headers.some(([k]) => /^content-type$/i.test(k))) r.headers.push(['Content-Type', contentType]);
  if (!r.method || r.method === 'DEFAULT') r.method = r.body != null ? 'POST' : 'GET';
  return r;
}

// parseFetch reads Chrome's "Copy as fetch" (browser or Node.js): fetch("url", {...}) where the
// options are plain JSON. It is only parsed, never run; options written as code are refused.
export function parseFetch(text) {
  const m = /^\s*(?:await\s+)?fetch\s*\(\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')\s*(?:,\s*(\{[\s\S]*\}))?\s*\)\s*;?\s*$/.exec(text);
  if (!m) throw new Error('Paste fetch("url", { ... }) as Chrome copies it.');
  const url = m[1][0] === '"' ? JSON.parse(m[1]) : m[1].slice(1, -1).replace(/\\(.)/g, '$1');
  let o = {};
  if (m[2]) {
    try { o = JSON.parse(m[2]); } catch { throw new Error('The fetch options must be plain JSON, as Chrome copies them. Code inside them is never run.'); }
  }
  const r = request({ from: 'fetch', url, method: (o.method || 'GET').toUpperCase(), follow: o.redirect !== 'manual' && o.redirect !== 'error', compressed: true });
  for (const [k, v] of Object.entries(o.headers || {})) if (!PSEUDO.test(k)) r.headers.push([k, String(v)]);
  if (o.referrer && !/^about:/.test(o.referrer) && !r.headers.some(([k]) => /^referer$/i.test(k))) r.headers.push(['Referer', o.referrer]);
  if (typeof o.body === 'string') r.body = o.body;
  else if (o.body != null) r.notes.push('The body is not plain text; paste it in by hand.');
  if (o.credentials === 'include' && !r.headers.some(([k]) => /^cookie$/i.test(k))) r.notes.push('credentials: "include" sends the browser\'s cookies, which are not in the copy. Use "Copy as fetch (Node.js)" to get them.');
  return r;
}

// parseRequest takes curl (bash or Windows cmd), PowerShell or fetch.
export function parseRequest(text) {
  const t = text.trim();
  if (/^(?:await\s+)?fetch\s*\(/.test(t)) return parseFetch(t);
  if (!/^curl(\.exe)?\s/i.test(t) && /\b(Invoke-WebRequest|Invoke-RestMethod)\b|^\$\w+\s*=\s*New-Object|^(iwr|irm)\s/im.test(t)) return parsePowerShell(t);
  return parseCurl(t);
}

// redactReq hides credentials before code is copied or shared: Authorization (keeping the
// scheme), every cookie value, secret-named headers, query and form fields and JSON keys, the
// Basic auth password, and the token shapes redactSecrets knows. Returns {req, hidden: [names]}.
const SECRET_FIELD = /token|secret|passw|pwd|api[-_]?key|apikey|auth(?!or)|session|signature|^sig$|credential|^key$|private|csrf|xsrf/i;
export function redactReq(req) {
  const hidden = new Set();
  const hide = (name) => { hidden.add(name); return '[hidden]'; };
  const scan = (t) => { const r = redactSecrets(t); for (const f of r.found) hidden.add(f.replace(/^\d+ × /, '')); return r.text; };
  const fields = (q) => q.replace(/([^&=?#]+)=([^&#]*)/g, (m, k, v) => (v && v !== '[hidden]' && SECRET_FIELD.test(k) ? `${k}=${hide(k)}` : m));
  const at = req.url.indexOf('?');
  const url = scan(at < 0 ? req.url : req.url.slice(0, at + 1) + fields(req.url.slice(at + 1)));
  const headers = req.headers.map(([k, v]) => {
    if (/^(proxy-)?authorization$/i.test(k)) return [k, v.replace(/^(\w+\s+)?[\s\S]+$/, (m, s) => (s || '') + hide(k))];
    if (/^cookie$/i.test(k)) return [k, v.replace(/([^=;\s][^=;]*)=([^;]*)/g, (m, n) => `${n}=${hide('Cookie')}`)];
    return [k, SECRET_FIELD.test(k) ? hide(k) : scan(v)];
  });
  let body = req.body;
  if (body != null) {
    const form = req.headers.some(([k, v]) => /^content-type$/i.test(k) && /x-www-form-urlencoded/i.test(v));
    body = form ? fields(body) : body.replace(/"((?:[^"\\]|\\.)*)"(\s*:\s*)"((?:[^"\\]|\\.)*)"/g, (m, k, c, v) => (v && SECRET_FIELD.test(k) ? `"${k}"${c}"${hide(k)}"` : m));
    body = scan(body);
  }
  const form = req.form.map((f) => (f.file ? f : { ...f, value: SECRET_FIELD.test(f.name) ? hide(f.name) : scan(f.value) }));
  const user = req.user.includes(':') ? req.user.slice(0, req.user.indexOf(':') + 1) + hide('password') : req.user;
  return { req: { ...req, url, headers, body, form, user }, hidden: [...hidden] };
}

const jsonBody = (req) => {
  if (req.body == null || !req.headers.some(([k, v]) => k.toLowerCase() === 'content-type' && /json/i.test(v))) return undefined;
  const p = jsonParse(req.body);
  return p.error ? undefined : p.value;
};
const q = (s) => JSON.stringify(s);
const indentRest = (s, pad) => s.split('\n').join('\n' + pad);
const userPass = (req) => { const at = req.user.indexOf(':'); return at < 0 ? [req.user, ''] : [req.user.slice(0, at), req.user.slice(at + 1)]; };
const ms = (s) => Math.round(s * 1000);
const contentType = (req) => req.headers.find(([k]) => /^content-type$/i.test(k))?.[1];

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
  if (req.timeout) opts.push(`  signal: AbortSignal.timeout(${ms(req.timeout)})`);
  if (req.headers.some(([k]) => /^(cookie|user-agent|referer|host)$/i.test(k))) out.push('// Browsers drop Cookie, User-Agent, Referer and Host headers; they work in Node.js 18+.');
  if (req.insecure) out.push('// -k (skip TLS certificate checks) has no fetch equivalent.');
  if (req.connect) out.push('// fetch has no connect timeout; --connect-timeout was left out.');
  out.push(`const res = await fetch(${q(req.url)}${opts.length ? `, {\n${opts.join(',\n')}\n}` : ''});`);
  out.push('const text = await res.text();', 'console.log(res.status, text);');
  return out.join('\n');
}

function toAxios(req) {
  const imp = ["import axios from 'axios';"], pre = [], opts = [`  method: ${q(req.method.toLowerCase())}`, `  url: ${q(req.url)}`];
  if (req.headers.length) opts.push(`  headers: {\n${req.headers.map(([k, v]) => `    ${q(k)}: ${q(v)}`).join(',\n')}\n  }`);
  if (req.form.length) {
    if (req.form.some((f) => f.file)) imp.push("import { openAsBlob } from 'node:fs';");
    pre.push('const form = new FormData();', ...req.form.map((f) => (f.file ? `form.append(${q(f.name)}, await openAsBlob(${q(f.value)}), ${q(f.value.split(/[/\\]/).pop())});` : `form.append(${q(f.name)}, ${q(f.value)});`)), '');
    opts.push('  data: form');
  } else if (req.body != null) {
    let lit;
    try { lit = JSON.stringify(jsonBody(req), null, 2); } catch { /* BigInt: keep the text */ }
    opts.push(`  data: ${lit ? indentRest(lit, '  ') : q(req.body)}`);
  }
  if (req.user) { const [u, p] = userPass(req); opts.push(`  auth: { username: ${q(u)}, password: ${q(p)} }`); }
  if (req.timeout) opts.push(`  timeout: ${ms(req.timeout)}`);
  if (req.insecure) { imp.push("import https from 'node:https';"); opts.push('  // -k: testing only\n  httpsAgent: new https.Agent({ rejectUnauthorized: false })'); }
  if (req.connect) pre.push('// axios has no connect timeout; --connect-timeout was left out.');
  return [...imp, '', ...pre, `const response = await axios({\n${opts.join(',\n')}\n});`, 'console.log(response.status, response.data);'].join('\n');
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
// toPython writes requests or httpx: the same dicts, different defaults (httpx doesn't follow
// redirects unless asked; requests always does, except for HEAD).
function toPython(req, lib = 'requests') {
  const out = [`import ${lib}`, '', `url = ${q(req.url)}`];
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
  else if (req.body != null) { out.push('', `data = ${q(req.body)}`); args.push(lib === 'httpx' ? 'content=data' : 'data=data'); }
  if (req.user) { const [u, p] = userPass(req); args.push(`auth=(${q(u)}, ${q(p)})`); }
  if (req.timeout || req.connect) {
    const t = (s) => (s ? String(s) : 'None');
    args.push(lib === 'httpx' ? `timeout=httpx.Timeout(${t(req.timeout)}${req.connect ? `, connect=${req.connect}` : ''})` : `timeout=${req.connect ? `(${t(req.connect)}, ${t(req.timeout)})` : t(req.timeout)}`);
  }
  if (req.insecure) args.push('verify=False');
  if (req.follow && lib === 'httpx') args.push('follow_redirects=True');
  if (req.follow && lib === 'requests' && req.method === 'HEAD') args.push('allow_redirects=True');
  const m = req.method.toLowerCase();
  const call = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options'].includes(m) ? `${lib}.${m}(${args.join(', ')})` : `${lib}.request(${q(req.method)}, ${args.join(', ')})`;
  out.push('', `response = ${call}`, 'print(response.status_code)', 'print(response.text)');
  return out.join('\n');
}

const goDur = (s) => (Number.isInteger(s) ? `${s} * time.Second` : `${ms(s)} * time.Millisecond`);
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
  if (req.user) { const [u, p] = userPass(req); body.push(`\treq.SetBasicAuth(${q(u)}, ${q(p)})`); }
  // Go follows redirects and un-gzips by default, as curl does with -L and --compressed.
  const client = [], transport = [];
  if (req.timeout) { imp.add('time'); client.push(`\t\tTimeout: ${goDur(req.timeout)},`); }
  if (req.connect) { imp.add('time'); imp.add('net'); transport.push(`\t\t\tDialContext: (&net.Dialer{Timeout: ${goDur(req.connect)}}).DialContext,`); }
  if (req.insecure) { imp.add('crypto/tls'); transport.push('\t\t\tTLSClientConfig: &tls.Config{InsecureSkipVerify: true}, // -k: testing only'); }
  if (transport.length) client.push('\t\tTransport: &http.Transport{', ...transport, '\t\t},');
  body.push('', ...(client.length ? ['\tclient := &http.Client{', ...client, '\t}'] : ['\tclient := &http.Client{}']), '\tresp, err := client.Do(req)', '\tif err != nil {', '\t\tpanic(err)', '\t}', '\tdefer resp.Body.Close()', '',
    '\tdata, err := io.ReadAll(resp.Body)', '\tif err != nil {', '\t\tpanic(err)', '\t}', '\tfmt.Println(resp.Status)', '\tfmt.Println(string(data))');
  return ['package main', '', 'import (', ...[...imp].sort().map((x) => `\t"${x}"`), ')', '', 'func main() {', ...body, '}'].join('\n');
}

// PHP's curl extension is libcurl itself, so every option maps one to one.
function toPhp(req) {
  const s = (v) => `'${v.replace(/[\\']/g, '\\$&')}'`;
  const o = ['    CURLOPT_RETURNTRANSFER => true,'];
  if (req.method === 'HEAD') o.push('    CURLOPT_NOBODY => true,');
  else if (req.method !== 'GET' || req.body != null || req.form.length) o.push(`    CURLOPT_CUSTOMREQUEST => ${s(req.method)},`);
  if (req.headers.length) o.push('    CURLOPT_HTTPHEADER => [', ...req.headers.map(([k, v]) => `        ${s(`${k}: ${v}`)},`), '    ],');
  if (req.form.length) o.push('    CURLOPT_POSTFIELDS => [', ...req.form.map((f) => `        ${s(f.name)} => ${f.file ? `new CURLFile(${s(f.value)})` : s(f.value)},`), '    ],');
  else if (req.body != null) o.push(`    CURLOPT_POSTFIELDS => ${s(req.body)},`);
  if (req.user) o.push(`    CURLOPT_USERPWD => ${s(req.user)},`);
  if (req.follow) o.push('    CURLOPT_FOLLOWLOCATION => true,');
  if (req.compressed) o.push("    CURLOPT_ENCODING => '', // --compressed");
  if (req.timeout) o.push(Number.isInteger(req.timeout) ? `    CURLOPT_TIMEOUT => ${req.timeout},` : `    CURLOPT_TIMEOUT_MS => ${ms(req.timeout)},`);
  if (req.connect) o.push(Number.isInteger(req.connect) ? `    CURLOPT_CONNECTTIMEOUT => ${req.connect},` : `    CURLOPT_CONNECTTIMEOUT_MS => ${ms(req.connect)},`);
  if (req.insecure) o.push('    CURLOPT_SSL_VERIFYPEER => false, // -k: testing only', '    CURLOPT_SSL_VERIFYHOST => 0,');
  return ['<?php', '', `$ch = curl_init(${s(req.url)});`, 'curl_setopt_array($ch, [', ...o, ']);', '', '$response = curl_exec($ch);', 'if ($response === false) {', '    die(curl_error($ch));', '}',
    'echo curl_getinfo($ch, CURLINFO_RESPONSE_CODE), "\\n", $response;', 'curl_close($ch);'].join('\n');
}

// Java 11+ java.net.http. It refuses to set some headers itself and does not un-gzip.
const JAVA_BANNED = /^(host|connection|content-length|expect|upgrade)$/i;
function toJava(req) {
  const imp = new Set(['java.net.URI', 'java.net.http.HttpClient', 'java.net.http.HttpRequest', 'java.net.http.HttpResponse']);
  const dur = (s) => { imp.add('java.time.Duration'); return Number.isInteger(s) ? `Duration.ofSeconds(${s})` : `Duration.ofMillis(${ms(s)})`; };
  const top = [], cb = [], rb = [`.uri(URI.create(${q(req.url)}))`];
  if (req.follow) cb.push('.followRedirects(HttpClient.Redirect.NORMAL)');
  if (req.connect) cb.push(`.connectTimeout(${dur(req.connect)})`);
  for (const [k, v] of req.headers) {
    if (JAVA_BANNED.test(k)) top.push(`// HttpClient sets ${k} itself; it was left out.`);
    else rb.push(`.header(${q(k)}, ${q(v)})`);
  }
  if (req.user) {
    ['java.util.Base64', 'java.nio.charset.StandardCharsets'].forEach((x) => imp.add(x));
    rb.push(`.header("Authorization", "Basic " + Base64.getEncoder().encodeToString(${q(req.user)}.getBytes(StandardCharsets.UTF_8)))`);
  }
  if (req.timeout) rb.push(`.timeout(${dur(req.timeout)})`);
  let pub = req.body != null ? `HttpRequest.BodyPublishers.ofString(${q(req.body)})` : 'HttpRequest.BodyPublishers.noBody()';
  if (req.form.length) {
    top.push('// HttpClient has no multipart builder. Build the body yourself or use a library; the fields were:', ...req.form.map((f) => `//   ${f.name} = ${f.file ? '@' : ''}${f.value}`));
    pub = 'HttpRequest.BodyPublishers.noBody()';
  }
  rb.push(req.method === 'GET' && req.body == null ? '.GET()' : req.method === 'DELETE' && req.body == null ? '.DELETE()' : req.method === 'POST' ? `.POST(${pub})` : req.method === 'PUT' ? `.PUT(${pub})` : `.method(${q(req.method)}, ${pub})`);
  if (req.compressed) top.push('// HttpClient does not un-gzip responses; --compressed was left out.');
  if (req.insecure) top.push('// -k: Java has no one-line switch to skip certificate checks. Trust the server\'s certificate in a trust store instead.');
  const i = '        ', chain = (a) => a.map((x) => `${i}    ${x}`).join('\n');
  return [...[...imp].sort().map((x) => `import ${x};`), '', 'public class Main {', '    public static void main(String[] args) throws Exception {',
    ...top.map((x) => i + x),
    `${i}HttpClient client = HttpClient.newBuilder()${cb.length ? '\n' + chain(cb) : ''}\n${i}    .build();`,
    `${i}HttpRequest request = HttpRequest.newBuilder()\n${chain(rb)}\n${i}    .build();`,
    `${i}HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());`,
    `${i}System.out.println(response.statusCode());`, `${i}System.out.println(response.body());`, '    }', '}'].join('\n');
}

// .NET 6+ HttpClient. Content-* headers belong to the body, the rest to the request.
function toCsharp(req) {
  const use = new Set(['System.Text']), out = [];
  const h = [];
  if (req.compressed) { use.add('System.Net'); h.push('    AutomaticDecompression = DecompressionMethods.All, // --compressed'); }
  if (req.connect) h.push(`    ConnectTimeout = TimeSpan.FromSeconds(${req.connect}),`);
  if (req.insecure) h.push('    SslOptions = { RemoteCertificateValidationCallback = (_, _, _, _) => true }, // -k: testing only');
  out.push(...(h.length ? [`using var handler = new SocketsHttpHandler\n{\n${h.join('\n')}\n};`, 'using var client = new HttpClient(handler);'] : ['using var client = new HttpClient();']));
  if (req.timeout) out.push(`client.Timeout = TimeSpan.FromSeconds(${req.timeout});`);
  out.push('', `using var request = new HttpRequestMessage(new HttpMethod(${q(req.method)}), ${q(req.url)});`);
  const isContent = (k) => /^content-/i.test(k);
  for (const [k, v] of req.headers) if (!isContent(k)) out.push(`request.Headers.TryAddWithoutValidation(${q(k)}, ${q(v)});`);
  if (req.user) out.push(`request.Headers.TryAddWithoutValidation("Authorization", "Basic " + Convert.ToBase64String(Encoding.UTF8.GetBytes(${q(req.user)})));`);
  if (req.form.length) {
    out.push('var form = new MultipartFormDataContent();', ...req.form.map((f) => (f.file ? `form.Add(new StreamContent(File.OpenRead(${q(f.value)})), ${q(f.name)}, ${q(f.value.split(/[/\\]/).pop())});` : `form.Add(new StringContent(${q(f.value)}), ${q(f.name)});`)), 'request.Content = form;');
  } else if (req.body != null) {
    out.push(`request.Content = new StringContent(${q(req.body)}, Encoding.UTF8);`);
    for (const [k, v] of req.headers) {
      if (!isContent(k) || /^content-length$/i.test(k)) continue;
      if (/^content-type$/i.test(k)) { use.add('System.Net.Http.Headers'); out.push(`request.Content.Headers.ContentType = MediaTypeHeaderValue.Parse(${q(v)});`); } else out.push(`request.Content.Headers.TryAddWithoutValidation(${q(k)}, ${q(v)});`);
    }
  }
  out.push('', 'using var response = await client.SendAsync(request);', 'Console.WriteLine((int)response.StatusCode);', 'Console.WriteLine(await response.Content.ReadAsStringAsync());');
  return [...[...use].sort().map((x) => `using ${x};`), '', ...out].join('\n');
}

// Rust reqwest, blocking client. Raw strings keep JSON readable.
function toRust(req) {
  const rs = (s) => (!/"#/.test(s) && /["\\]/.test(s) ? `r#"${s}"#` : `"${s.replace(/[\\"]/g, '\\$&').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t').replace(/[\0-\x1f\x7f]/g, (c) => `\\u{${c.charCodeAt(0).toString(16)}}`)}"`);
  const features = ['blocking'], top = [], cb = [];
  if (req.timeout) cb.push(`.timeout(Duration::from_millis(${ms(req.timeout)}))`);
  else cb.push('.timeout(None) // the blocking client stops after 30 s unless told otherwise; curl has no limit');
  if (req.connect) cb.push(`.connect_timeout(Duration::from_millis(${ms(req.connect)}))`);
  if (req.insecure) cb.push('.danger_accept_invalid_certs(true) // -k: testing only');
  if (req.compressed) features.push('gzip', 'brotli', 'deflate');
  const m = req.method.toLowerCase();
  const rb = [['get', 'post', 'put', 'patch', 'delete', 'head'].includes(m) ? `.${m}(${rs(req.url)})` : `.request(reqwest::Method::from_bytes(b${q(req.method)})?, ${rs(req.url)})`];
  for (const [k, v] of req.headers) rb.push(`.header(${rs(k)}, ${rs(v)})`);
  if (req.user) { const [u, p] = userPass(req); rb.push(`.basic_auth(${rs(u)}, Some(${rs(p)}))`); }
  if (req.form.length) {
    features.push('multipart');
    const parts = req.form.map((f) => `        .${f.file ? 'file' : 'text'}(${rs(f.name)}, ${rs(f.value)})${f.file ? '?' : ''}`);
    parts[parts.length - 1] += ';';
    top.push('    let form = reqwest::blocking::multipart::Form::new()', ...parts, '');
    rb.push('.multipart(form)');
  } else if (req.body != null) rb.push(`.body(${rs(req.body)})`);
  // a comment goes on its own line, so it can't swallow the next call in the chain
  const lines = (a) => a.flatMap((x) => { const c = x.indexOf(' // '); return c < 0 ? [`        ${x}`] : [`        // ${x.slice(c + 4)}`, `        ${x.slice(0, c)}`]; });
  return [`// Cargo.toml: reqwest = { version = "0.12", features = [${features.map((f) => `"${f}"`).join(', ')}] }`, 'use std::time::Duration;', '', 'fn main() -> Result<(), Box<dyn std::error::Error>> {',
    ...top, '    let client = reqwest::blocking::Client::builder()', ...lines(cb), '        .build()?;', '', '    let response = client', ...lines(rb), '        .send()?;', '',
    '    println!("{}", response.status());', '    println!("{}", response.text()?);', '    Ok(())', '}'].join('\n').replace(/^use std::time::Duration;\n/m, (x) => (req.timeout || req.connect ? x : ''));
}

// PowerShell 7+ Invoke-WebRequest. Content-Type and User-Agent get their own parameters, which
// Windows PowerShell 5.1 requires too.
function toPowerShell(req) {
  const s = (v) => `'${v.replace(/'/g, "''")}'`, out = [];
  const hs = req.headers.filter(([k]) => !/^(content-type|user-agent)$/i.test(k));
  const args = [`-Uri ${s(req.url)}`, `-Method ${s(req.method)}`];
  if (hs.length || req.user) {
    out.push('$headers = @{', ...hs.map(([k, v]) => `    ${s(k)} = ${s(v)}`));
    if (req.user) out.push(`    'Authorization' = 'Basic ' + [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes(${s(req.user)}))`);
    out.push('}');
    args.push('-Headers $headers');
  }
  const ua = req.headers.find(([k]) => /^user-agent$/i.test(k)), ct = contentType(req);
  if (ua) args.push(`-UserAgent ${s(ua[1])}`);
  if (req.form.length) {
    out.push('$form = @{', ...req.form.map((f) => `    ${s(f.name)} = ${f.file ? `Get-Item ${s(f.value)}` : s(f.value)}`), '}');
    args.push('-Form $form');
  } else if (req.body != null) {
    out.push(`$body = ${s(req.body)}`);
    if (ct) args.push(`-ContentType ${s(ct)}`);
    args.push('-Body $body');
  }
  if (req.timeout) args.push(`-TimeoutSec ${Math.ceil(req.timeout)}`);
  if (req.insecure) args.push('-SkipCertificateCheck');
  if (req.connect) out.unshift('# Invoke-WebRequest has no connect timeout; --connect-timeout was left out.');
  if (out.length) out.push('');
  out.push(`$response = Invoke-WebRequest ${args.join(' `\n    ')}`, '$response.StatusCode', '$response.Content');
  return out.join('\n');
}

// toCurl writes the request back as a bash curl command, so a PowerShell or fetch copy can be run
// anywhere, or a curl command tidied.
function toCurl(req) {
  const s = (v) => (/^[\w@%+=:,./-]+$/.test(v) ? v : `'${v.replace(/'/g, "'\\''")}'`);
  const a = ['curl'];
  const implied = req.method === (req.body != null || req.form.length ? 'POST' : 'GET');
  if (req.method === 'HEAD') a.push('-I');
  else if (!implied) a.push(`-X ${req.method}`);
  a.push(s(req.url));
  for (const [k, v] of req.headers) a.push(`-H ${s(`${k}: ${v}`)}`);
  if (req.user) a.push(`-u ${s(req.user)}`);
  for (const f of req.form) a.push(f.file ? `-F ${s(`${f.name}=@${f.value}`)}` : /^[@<]|;/.test(f.value) ? `--form-string ${s(`${f.name}=${f.value}`)}` : `-F ${s(`${f.name}=${f.value}`)}`);
  if (req.body != null && !req.form.length) a.push(`--data-raw ${s(req.body)}`);
  if (req.follow) a.push('-L');
  if (req.compressed) a.push('--compressed');
  if (req.timeout) a.push(`-m ${req.timeout}`);
  if (req.connect) a.push(`--connect-timeout ${req.connect}`);
  if (req.insecure) a.push('-k');
  return a.join(' \\\n  ');
}

// [label, generator, highlighter language]
export const CURL_LANGS = {
  javascript: ['JavaScript fetch', toFetch, 'javascript'],
  axios: ['Node.js axios', toAxios, 'javascript'],
  python: ['Python requests', toPython, 'python'],
  httpx: ['Python httpx', (r) => toPython(r, 'httpx'), 'python'],
  go: ['Go net/http', toGo, 'go'],
  php: ['PHP curl', toPhp, 'php'],
  java: ['Java HttpClient', toJava, 'java'],
  csharp: ['C# HttpClient', toCsharp, 'csharp'],
  rust: ['Rust reqwest', toRust, 'rust'],
  powershell: ['PowerShell', toPowerShell, 'powershell'],
  curl: ['curl (bash)', toCurl, 'shell'],
};

// ---- SQL formatter ----
// ponytail: a token-based formatter for everyday queries and DDL, not a parser. Stored procedures with
// BEGIN … END and MySQL DELIMITER blocks are passed through as typed; everything else only changes
// spaces, line breaks and keyword case, which the round-trip test checks.
const SQL_KW = new Set(('select from where and or not in is null like ilike between exists as on using join inner left right full outer cross natural group by order having limit offset ' +
  'union all intersect except distinct insert into values update set delete create table alter drop add column index view primary key foreign references default ' +
  'case when then else end asc desc with recursive returning conflict do nothing over partition window rows range unbounded preceding following current row ' +
  'true false if replace temporary temp unique check constraint cascade truncate fetch first next only top lateral filter within any some interval collate escape qualify apply merge matched function procedure returns trigger').split(' '));
const SQL_FN = new Set('count sum avg min max coalesce nullif cast extract substring trim upper lower length round now date concat abs floor ceil row_number rank dense_rank lag lead first_value last_value string_agg array_agg json_agg greatest least to_char date_trunc ifnull isnull convert'.split(' '));
const CLAUSES = ['SELECT DISTINCT', 'SELECT', 'FROM', 'WHERE', 'GROUP BY', 'ORDER BY', 'HAVING', 'QUALIFY', 'LIMIT', 'OFFSET', 'VALUES', 'SET', 'UPDATE', 'DELETE FROM', 'INSERT INTO', 'WITH RECURSIVE', 'WITH', 'RETURNING', 'WINDOW', 'ON CONFLICT', 'FETCH FIRST', 'FETCH NEXT'];
const BREAKERS = ['UNION ALL', 'UNION', 'INTERSECT', 'EXCEPT'];
const JOINS = /^((NATURAL )?((LEFT|RIGHT|FULL)( OUTER)?|INNER|CROSS) )?JOIN$|^(CROSS|OUTER) APPLY$/;

// Each dialect only changes how text is cut into tokens: which comments, quotes and blocks it has.
export const SQL_DIALECTS = {
  sql: ['Standard SQL', {}],
  postgres: ['PostgreSQL', { dollar: 1 }],
  mysql: ['MySQL / MariaDB', { hash: 1, backslash: 1, delimiter: 1 }],
  sqlite: ['SQLite', { bracket: 1 }],
  tsql: ['SQL Server (T-SQL)', { bracket: 1, go: 1 }],
  bigquery: ['BigQuery', { hash: 1, backslash: 1, triple: 1 }],
  snowflake: ['Snowflake', { dollar: 1, slash: 1, path: 1 }],
};
const sqlFlags = (d) => SQL_DIALECTS[d]?.[1] ?? {};
const quoted = (c, bs, close) => `${c}(?:[^${c}${bs ? '\\\\' : ''}]|${c}${c}${bs ? '|\\\\[\\s\\S]' : ''})*${c}${close ? '' : '?'}`;
const lexers = {};
const sqlLexer = (d) => lexers[d] ??= (() => {
  const f = sqlFlags(d);
  return new RegExp([
    '--[^\\n]*', f.hash && '#[^\\n]*', f.slash && '//[^\\n]*', '/\\*[\\s\\S]*?(?:\\*/|$)',
    f.dollar && '\\$(?<tag>[A-Za-z_]\\w*)?\\$[\\s\\S]*?(?:\\$\\k<tag>\\$|$)',
    f.triple && `'''[\\s\\S]*?(?:'''|$)|"""[\\s\\S]*?(?:"""|$)`,
    `(?:\\b(?:[NnEeXxBb]|[Rr][Bb]?|[Bb][Rr]))?${quoted("'", f.backslash)}`, quoted('"', f.backslash), '`[^`]*`?', f.bracket && '\\[[^\\]]*\\]?',
    '\\d+(?:\\.\\d+)?(?:[eE][+-]?\\d+)?', '::', ':=', '=>', '<>|<=|>=|!=|\\|\\||->>|->|#>>|#>|@>|<@|&&',
    f.path ? '[\\w$#@]+(?::(?:[\\w$]+|"(?:[^"]|"")*"))*' : ':\\w+|[\\w$#@]+', f.path && ':\\w+', '[^\\s\\w]',
  ].filter(Boolean).join('|'), 'g');
})();
// sqlTokens cuts SQL into tokens with their offsets: [{t, at}]. Whitespace is dropped.
export const sqlTokens = (text, dialect = 'sql') => [...text.matchAll(sqlLexer(dialect))].map((m) => ({ t: m[0], at: m.index }));
const sqlComment = (t, f) => t.startsWith('--') || t.startsWith('/*') || (f.hash && t[0] === '#') || (f.slash && t.startsWith('//'));
const lineComment = (t, f) => t.startsWith('--') || (f.hash && t[0] === '#') || (f.slash && t.startsWith('//'));

// sqlFormat lays SQL out one clause per line.
// opts: {indent: 2|4|'tab', kw: 'upper'|'lower'|'keep', minify, dialect, strip (drop comments)}
export function sqlFormat(text, opts = {}) {
  if (!sqlFlags(opts.dialect).delimiter) return formatPart(text, opts);
  // MySQL DELIMITER blocks (stored routines) are kept exactly as typed.
  const parts = [];
  let last = 0;
  const re = /^[ \t]*DELIMITER[ \t]+(\S+)[ \t]*$/gim;
  for (let m; (m = re.exec(text));) {
    if (m[1] === ';') continue;
    const end = /^[ \t]*DELIMITER[ \t]+;[ \t]*$/gim;
    end.lastIndex = re.lastIndex;
    const e = end.exec(text);
    const stop = e ? e.index + e[0].length : text.length;
    parts.push(formatPart(text.slice(last, m.index), opts), text.slice(m.index, stop).trim());
    last = re.lastIndex = stop;
  }
  parts.push(formatPart(text.slice(last), opts));
  return parts.filter(Boolean).join(opts.minify ? '\n' : '\n\n');
}

function formatPart(text, { indent = 2, kw = 'upper', minify = false, dialect = 'sql', strip = false } = {}) {
  const f = sqlFlags(dialect);
  const all = sqlTokens(text, dialect).filter((x) => !(strip && sqlComment(x.t, f) && !/^\/\*[!+]/.test(x.t)));
  const toks = all.map((x) => x.t);
  const isWord = (t) => /^[a-z_][\w$#@]*$/i.test(t);
  const isCmt = (t) => sqlComment(t, f);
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
    // never glue two tokens into a comment: "- -1" must not become "--1", nor "/ *" become "/*"
    const glue = (line.text.endsWith('-') && t[0] === '-') || (line.text.endsWith('/') && t[0] === '*') || (line.text.endsWith('*') && t[0] === '/');
    line.text += (tight && !glue ? '' : ' ') + t;
    prev2 = prev; prev = t.split(' ').pop();
  };
  const raw = (t) => { nl(0); put(t); prev = prev2 = ''; };  // verbatim text on its own line
  const endStmt = () => { stack = [frame(0)]; words = []; ddl = false; if (!minify) { nl(0); lines.push({ level: 0, text: '' }); } };
  const frame = (base, more) => ({ base, depth: 0, cases: [], ...more });
  let stack = [frame(0)], between = false, words = [], ddl = false;
  const top = () => stack[stack.length - 1];
  const peekWords = (i, n) => { const out = []; for (let j = i; j < toks.length && out.length < n; j++) { if (isCmt(toks[j])) continue; if (!isWord(toks[j])) break; out.push(toks[j].toUpperCase()); } return out; };
  const nextSig = (i) => { for (let j = i; j < toks.length; j++) if (!isCmt(toks[j])) return toks[j].toUpperCase(); return ''; };
  const aloneOnLine = (i) => { const { at, t } = all[i]; const s = text.lastIndexOf('\n', at - 1) + 1, e = text.indexOf('\n', at); return text.slice(s, e < 0 ? undefined : e).trim().toUpperCase() === t.toUpperCase(); };
  // routineEnd: for CREATE PROCEDURE/FUNCTION/TRIGGER with a BEGIN … END body, the index of its last token
  const routineEnd = (i) => {
    let j = i, named = false, begin = -1;
    for (; j < toks.length && toks[j] !== ';'; j++) {
      const u = toks[j].toUpperCase();
      if (/^(PROCEDURE|PROC|FUNCTION|TRIGGER)$/.test(u) && j - i < 10) named = true;
      if (u === 'BEGIN') { begin = j; break; }
    }
    if (!named || begin < 0) return -1;
    let depth = 0;
    for (j = begin; j < toks.length; j++) {
      const u = toks[j].toUpperCase(), next = (toks[j + 1] || '').toUpperCase();
      if (u === 'BEGIN' && !/^(TRAN|TRANSACTION)$/.test(next)) depth++;
      else if (u === 'CASE') depth++;
      else if (u === 'END') { depth--; if (/^(IF|LOOP|WHILE|REPEAT|CASE|TRY|CATCH)$/.test(next)) j++; }
      if (depth === 0) return toks[j + 1] === ';' ? j + 1 : j;
    }
    return toks.length - 1;
  };
  for (let i = 0; i < toks.length; i++) {
    let t = toks[i];
    const f0 = top();
    if (lineComment(t, f)) { if (minify) put(`/* ${t.replace(/^(--|#|\/\/)/, '').trim().replaceAll('*/', '* /')} */`); else { const at = line?.text.length ?? 0; put(t); line.cmt = at; nl(f0.base + 1); } continue; }
    if (isCmt(t)) { put(t); continue; }
    if (f.go && /^go$/i.test(t) && aloneOnLine(i)) {
      t = kw === 'upper' ? 'GO' : kw === 'lower' ? 'go' : t;
      if (minify) { line ??= { level: 0, text: '' }; line.text += `\n${t}\n`; prev = prev2 = ''; } else { raw(t); }
      endStmt(); continue;
    }
    if (!words.length && /^(CREATE|ALTER)$/i.test(t)) {
      const end = routineEnd(i);
      if (end >= 0) { raw(text.slice(all[i].at, all[end].at + all[end].t.length)); i = end; endStmt(); continue; }
    }
    if (isWord(t)) { words.push(t.toUpperCase()); if (/^TABLE$/i.test(t) && words[0] === 'CREATE') ddl = true; }
    if (isWord(t) && f0.depth === 0 && !f0.ddl && !f0.cases.length) {
      const ws = peekWords(i, 4);
      let hit = '';
      for (let n = Math.min(4, ws.length); n > 0 && !hit; n--) { const p = ws.slice(0, n).join(' '); if (CLAUSES.includes(p) || BREAKERS.includes(p) || JOINS.test(p)) hit = p; }
      if (hit) {
        const n = hit.split(' ').length;
        const kws = toks.slice(i, i + 50).filter((x) => isWord(x)).slice(0, n).map(caseOf).join(' ');
        let k = i, seen = 0;
        while (seen < n) { if (isWord(toks[k])) seen++; k++; }
        i = k - 1;
        if (JOINS.test(hit)) { nl(f0.base + 1); put(kws); }
        else if (BREAKERS.includes(hit)) { nl(f0.base); put(kws); nl(f0.base); }
        else { nl(f0.base); put(kws); nl(f0.base + 1); }
        between = false;
        continue;
      }
    }
    if (isWord(t)) {
      const u = t.toUpperCase();
      // CASE: each WHEN and ELSE on its own line, END back under CASE
      if (u === 'CASE') { put(caseOf(t)); f0.cases.push(line ? line.level : 0); continue; }
      if (f0.cases.length && (u === 'WHEN' || u === 'ELSE')) { nl(f0.cases[f0.cases.length - 1] + 1); put(caseOf(t)); continue; }
      if (f0.cases.length && u === 'END') { nl(f0.cases.pop()); put(caseOf(t)); continue; }
      if (f0.depth === 0 && !f0.ddl && !f0.cases.length) {
        if ((u === 'AND' || u === 'OR') && !between) { nl(f0.base + 1); put(caseOf(t)); continue; }
        if (u === 'AND') between = false;
        if (u === 'BETWEEN') between = true;
      }
    }
    if (t === '(') {
      if (/^(SELECT|WITH)$/.test(nextSig(i + 1))) { put('('); stack.push(frame(f0.base + 2)); continue; }
      // CREATE TABLE t ( … ): one column or constraint per line
      if (ddl && f0.depth === 0 && !f0.ddl) { ddl = false; const lv = line ? line.level : 0; put('('); stack.push(frame(lv, { ddl: true })); nl(lv + 1); continue; }
      f0.depth++; put('('); continue;
    }
    if (t === ')') {
      if (f0.depth > 0) { f0.depth--; put(')'); continue; }
      if (stack.length > 1) { const done = stack.pop(); nl(done.ddl ? done.base : top().base + 1); put(')'); continue; }
      put(')'); continue;
    }
    if (t === ',' && f0.depth === 0 && !f0.cases.length) {
      // "a -- note" then ", b": the comma moves in front of the comment instead of sitting alone
      const last = lines[lines.length - 1];
      if (!line?.text && last?.cmt != null) { last.text = last.text.slice(0, last.cmt) + ',' + last.text.slice(last.cmt); last.cmt = null; } else put(',');
      nl(f0.base + 1); continue;
    }
    if (t === ';') { put(';'); endStmt(); continue; }
    put(caseOf(t));
  }
  if (line && line.text) lines.push(line);
  if (minify) return lines.map((l) => l.text).join(' ').replace(/ *\n */g, '\n').trim();
  while (lines.length && !lines[lines.length - 1].text) lines.pop();
  return lines.map((l) => (l.text ? pad.repeat(l.level) + l.text : '')).join('\n');
}

// sqlCheck finds what usually breaks a pasted query: unclosed strings, names, comments and
// brackets, stray ) and CASE without END. Returns [{line, col, msg}], at most `max`.
export function sqlCheck(text, dialect = 'sql', max = 3) {
  const f = sqlFlags(dialect);
  const out = [];
  const pos = (at) => { const before = text.slice(0, at); return { line: before.split('\n').length, col: at - before.lastIndexOf('\n') }; };
  const add = (at, msg) => out.push({ ...pos(at), msg });
  const closed = {
    "'": new RegExp(`^(?:[NnEeXxBb]|[Rr][Bb]?|[Bb][Rr])?${quoted("'", f.backslash, true)}$`), '"': new RegExp(`^${quoted('"', f.backslash, true)}$`),
    '`': /^`[^`]*`$/, '[': /^\[[^\]]*\]$/,
  };
  const parens = [], cases = [];
  const toks = sqlTokens(text, dialect);
  const routine = toks.some((x) => /^begin$/i.test(x.t));
  for (let i = 0; i < toks.length; i++) {
    const { t, at } = toks[i];
    if (t.startsWith('/*')) { if (t.length < 4 || !t.endsWith('*/')) add(at, 'this /* comment is never closed with */.'); continue; }
    if (sqlComment(t, f)) continue;
    if (f.triple && /^('''|""")/.test(t)) { if (t.length < 6 || !t.endsWith(t.slice(0, 3))) add(at, `this ${t.slice(0, 3)} string is never closed.`); continue; }
    const dollar = f.dollar && t.match(/^\$(\w*)\$/);
    if (dollar) { if (t.length < dollar[0].length * 2 || !t.endsWith(dollar[0])) add(at, `this ${dollar[0]} block is never closed with ${dollar[0]}.`); continue; }
    const q = /^(?:[NnEeXxBb]|[Rr][Bb]?|[Bb][Rr])?'/.test(t) ? "'" : t[0] === '"' || t[0] === '`' || (f.bracket && t[0] === '[') ? t[0] : '';
    if (q) { if (!closed[q].test(t)) add(at, q === '[' ? 'this [name is never closed with ].' : q === "'" ? 'this string is never closed.' : `this ${q}name${q} is never closed.`); continue; }
    if (t === '(') parens.push(at);
    else if (t === ')') { if (parens.length) parens.pop(); else add(at, 'this ) has no matching (.'); }
    if (!routine && /^case$/i.test(t)) cases.push(at);
    if (!routine && /^end$/i.test(t)) cases.pop();
  }
  for (const at of parens) add(at, 'this ( is never closed.');
  for (const at of cases) add(at, 'this CASE has no END.');
  return out.sort((a, b) => a.line - b.line || a.col - b.col).slice(0, max);
}

// ---- paste detection (home page) ----
// detectPaste guesses which tool fits a pasted text. Returns {slug, name, what, state} or null.
export function detectPaste(text) {
  const s = text.trim();
  if (!s || s.length > 2_000_000) return null;
  const hit = (slug, name, what, state) => ({ slug, name, what, state });
  if (/^curl\s/i.test(s)) return hit('curl', 'cURL to Code', 'a cURL command', { text: s });
  if (/^(await\s+)?fetch\s*\(\s*["'`]https?:/.test(s)) return hit('curl', 'cURL to Code', 'a fetch call', { text: s });
  if (/^(\$\w+\s*=\s*)?(Invoke-WebRequest|Invoke-RestMethod|iwr|irm)\s/i.test(s) || /^\$session\s*=\s*New-Object/i.test(s)) return hit('curl', 'cURL to Code', 'a PowerShell request', { text: s });
  if (/^(Bearer\s+)?eyJ[\w-]*\.eyJ[\w-]*\.[\w-]*$/.test(s)) return hit('jwt', 'JWT Decoder', 'a JWT', { text: s });
  if (/^[{[]/.test(s) && !jsonParse(s).error) return hit('json', 'JSON Formatter', 'JSON', { text: s });
  if (/^(select\s[\s\S]*\sfrom\s|insert\s+into\s|update\s+\S+\s+set\s|delete\s+from\s|with\s+(recursive\s+)?\w+\s+as\s*\(|(create|alter|drop)\s+(table|view|index|unique\s+index|schema|database)\s)/i.test(s)) return hit('sql', 'SQL Formatter', 'SQL', { text: s });
  if (/^\d{10}(\d{3}|\d{6}|\d{9})?$/.test(s)) return hit('timestamp', 'Timestamp Converter', 'a Unix timestamp', { text: s, unit: 'auto', mode: 'one' });
  // An ObjectId or ULID whose time lands in 2009–2100 (24 hex digits alone could be anything).
  if (/^[0-9a-f]{24}$|^[0-7][0-9A-HJKMNP-TV-Z]{25}$/i.test(s)) { const y = parseTime(s)?.date.getUTCFullYear(); if (y >= 2009 && y < 2100) return hit('timestamp', 'Timestamp Converter', /^[0-9a-f]{24}$/i.test(s) ? 'a MongoDB ObjectId' : 'a ULID', { text: s, unit: 'auto', mode: 'one' }); }
  if (uuidInfo(s)) return hit('uuid', 'UUID Generator', 'a UUID', { check: s });
  if (/^https?:\/\/\S+$/.test(s) && /%[0-9a-f]{2}/i.test(s)) return hit('url', 'URL Encoder', 'an encoded URL', { text: s, mode: 'decode' });
  if (/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$|^(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i.test(s) && colorRead(s)) return hit('color', 'Color Converter', 'a colour', { text: s });
  if (/^(@(yearly|annually|monthly|weekly|daily|midnight|hourly)|cron\([^)]+\)|[\d*,/?-]+( [\d*,/?#A-Za-z-]+){4,6})$/.test(s)) {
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
// pools: the characters each chosen set may use. sym replaces the symbol set (for sites that allow only some);
// exclude takes characters out of every set.
const pools = (sets, plain, sym, exclude = '') => sets.map((k) => {
  let p = k === 'symbols' && sym != null ? [...new Set(sym.replace(/[\sA-Za-z0-9]/g, ''))].join('') : PW_SETS[k];
  if (plain) p = p.replace(LOOKALIKE, '');
  return [...p].filter((c) => !exclude.includes(c)).join('');
}).filter(Boolean);
// randInt: uniform 0..n-1 from the browser's secure generator (rejection sampling, so no bias).
function randInt(n) {
  const a = new Uint32Array(1), lim = 2 ** 32 - (2 ** 32 % n);
  do crypto.getRandomValues(a); while (a[0] >= lim);
  return a[0] % n;
}
// password makes one password with at least one character from each chosen set.
export function password({ length = 16, sets = ['lower', 'upper', 'digits', 'symbols'], plain = false, sym, exclude } = {}) {
  const ps = pools(sets, plain, sym, exclude);
  if (!ps.length) throw new Error('Choose at least one kind of character.');
  const all = ps.join('');
  const out = ps.map((p) => p[randInt(p.length)]).slice(0, length);
  while (out.length < length) out.push(all[randInt(all.length)]);
  for (let i = out.length - 1; i > 0; i--) { const j = randInt(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out.join('');
}
// passwordStrength: bits of randomness for these settings, and a plain label.
export function passwordStrength({ length = 16, sets = [], plain = false, sym, exclude } = {}) {
  const n = pools(sets, plain, sym, exclude).join('').length;
  return strength(n ? length * Math.log2(n) : 0);
}
const strength = (b) => { const bits = Math.round(b); return { bits, label: bits < 45 ? 'Weak' : bits < 65 ? 'Fair' : bits < 100 ? 'Strong' : 'Very strong' }; };
// passphrase: words picked evenly from list (the EFF list in the UI), joined by sep. cap capitalises every word;
// digit adds one digit to the end of one word, both picked at random.
export function passphrase(list, { words = 6, sep = '-', cap = false, digit = false } = {}) {
  const w = Array.from({ length: words }, () => list[randInt(list.length)]).map((x) => (cap ? x[0].toUpperCase() + x.slice(1) : x));
  if (digit) w[randInt(words)] += randInt(10);
  return w.join(sep);
}
// Capitalising every word adds nothing (it is always done); the digit adds its value and its place.
export const passphraseStrength = (listSize, { words = 6, digit = false } = {}) => strength(words * Math.log2(listSize) + (digit ? Math.log2(10 * words) : 0));
export const pin = (length = 6) => Array.from({ length }, () => randInt(10)).join('');
export const pinStrength = (length = 6) => strength(length * Math.log2(10));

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

// ---- Colour, CSS Color 4: every colour goes to CIE XYZ (D65) and back out. Matrices, Lab white points and the
// gamut mapping follow the CSS Color 4 spec (sections 10 and 13.2), so the numbers match what browsers draw.
const mul = (m, v) => m.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const CM = {
  srgb: [[0.41239079926595934, 0.357584339383878, 0.1804807884018343], [0.21263900587151027, 0.715168678767756, 0.07219231536073371], [0.01933081871559182, 0.11919477979462598, 0.9505321522496607]],
  srgbI: [[3.2409699419045226, -1.537383177570094, -0.4986107602930034], [-0.9692436362808796, 1.8759675015077202, 0.04155505740717559], [0.05563007969699366, -0.20397695888897652, 1.0569715142428786]],
  p3: [[0.4865709486482162, 0.26566769316909306, 0.1982172852343625], [0.2289745640697488, 0.6917385218365064, 0.079286914093745], [0, 0.04511338185890264, 1.043944368900976]],
  p3I: [[2.493496911941425, -0.9313836179191239, -0.40271078445071684], [-0.8294889695615747, 1.7626640603183463, 0.023624685841943577], [0.03584583024378447, -0.07617238926804182, 0.9568845240076872]],
  r2020: [[0.6369580483012914, 0.14461690358620832, 0.1688809751641721], [0.2627002120112671, 0.6779980715188708, 0.05930171646986196], [0, 0.028072693049087428, 1.060985057710791]],
  r2020I: [[1.7166511879712674, -0.35567078377639233, -0.25336628137365974], [-0.6666843518324892, 1.6164812366349395, 0.01576854581391113], [0.017639857445310783, -0.042770613257808524, 0.9421031212354738]],
  d65to50: [[1.0479298208405488, 0.022946793341019088, -0.05019222954313557], [0.029627815688159344, 0.990434484573249, -0.01707382502938514], [-0.009243058152591178, 0.015055144896577895, 0.7518742899580008]],
  d50to65: [[0.9554734527042182, -0.023098536874261423, 0.0632593086610217], [-0.028369706963208136, 1.0099954580106629, 0.021041398966943008], [0.012314001688319899, -0.020507696433477912, 1.3303659366080753]],
  lms: [[0.819022437996703, 0.3619062600528904, -0.1288737815209879], [0.0329836539323885, 0.9292868615863434, 0.0361446663506424], [0.0481771893596242, 0.2642395317527308, 0.6335478284694309]],
  lmsI: [[1.2268798758459243, -0.5578149944602171, 0.2813910456659647], [-0.0405757452148008, 1.112286803280317, -0.0717110580655164], [-0.0763729366746601, -0.4214933324022432, 1.5869240198367816]],
  ok: [[0.210454268309314, 0.7936177747023054, -0.0040720430116193], [1.9779985324311684, -2.42859224204858, 0.450593709617411], [0.0259040424655478, 0.7827717124575296, -0.8086757549230774]],
  okI: [[1, 0.3963377773761749, 0.2158037573099136], [1, -0.1055613458156586, -0.0638541728258133], [1, -0.0894841775298119, -1.2914855480194092]],
};
const odd = (f) => (v) => Math.sign(v) * f(Math.abs(v)); // transfer curves extend to negative values by symmetry
const srgbLin = odd((a) => (a <= 0.04045 ? a / 12.92 : ((a + 0.055) / 1.055) ** 2.4));
const srgbGam = odd((a) => (a > 0.0031308 ? 1.055 * a ** (1 / 2.4) - 0.055 : 12.92 * a));
// ponytail: rec2020 uses the classic BT.2020 curve; it only matters for color(rec2020 …) input, never for the gamut badge.
const R20A = 1.09929682680944, R20B = 0.018053968510807;
const r20Lin = odd((a) => (a < R20B * 4.5 ? a / 4.5 : ((a + R20A - 1) / R20A) ** (1 / 0.45)));
const r20Gam = odd((a) => (a > R20B ? R20A * a ** 0.45 - (R20A - 1) : 4.5 * a));
const same = (v) => v;
const RGB_SPACES = { srgb: [CM.srgb, CM.srgbI, srgbLin, srgbGam], 'srgb-linear': [CM.srgb, CM.srgbI, same, same], 'display-p3': [CM.p3, CM.p3I, srgbLin, srgbGam], rec2020: [CM.r2020, CM.r2020I, r20Lin, r20Gam] };
const fromRgb = (sp, v) => mul(RGB_SPACES[sp][0], v.map(RGB_SPACES[sp][2]));
const toRgb = (sp, xyz) => mul(RGB_SPACES[sp][1], xyz).map(RGB_SPACES[sp][3]);
// Within half an 8-bit step counts as inside, so a colour copied out in any format reads back as sRGB.
const inGamut = (v) => v.every((x) => x >= -0.5 / 255 && x <= 1 + 0.5 / 255);
const D50 = [0.3457 / 0.3585, 1, (1 - 0.3457 - 0.3585) / 0.3585], LE = 216 / 24389, LK = 24389 / 27;
function xyzToLab(xyz) {
  const f = mul(CM.d65to50, xyz).map((v, i) => v / D50[i]).map((v) => (v > LE ? Math.cbrt(v) : (LK * v + 16) / 116));
  return [116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])];
}
function labToXyz([L, a, b]) {
  const f1 = (L + 16) / 116, f0 = a / 500 + f1, f2 = f1 - b / 200;
  const x = [f0 ** 3 > LE ? f0 ** 3 : (116 * f0 - 16) / LK, L > LK * LE ? f1 ** 3 : L / LK, f2 ** 3 > LE ? f2 ** 3 : (116 * f2 - 16) / LK];
  return mul(CM.d50to65, x.map((v, i) => v * D50[i]));
}
const xyzToOklab = (xyz) => mul(CM.ok, mul(CM.lms, xyz).map(Math.cbrt));
const oklabToXyz = (lab) => mul(CM.lmsI, mul(CM.okI, lab).map((v) => v ** 3));
const polar = ([L, a, b]) => [L, Math.hypot(a, b), ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360];
const cartesian = ([L, C, H]) => [L, C * Math.cos((H * Math.PI) / 180), C * Math.sin((H * Math.PI) / 180)];
function hwbToRgb(h, w, b) {
  if (w + b >= 1) return Array(3).fill(w / (w + b));
  return hslToRgb(h, 1, 0.5).map((v) => (v / 255) * (1 - w - b) + w);
}

// colorRead reads every CSS colour syntax except names (the UI asks the browser for those): hex, rgb(), hsl(),
// hwb(), lab(), lch(), oklab(), oklch() and color(srgb | srgb-linear | display-p3 | rec2020 | xyz | xyz-d50 | xyz-d65 …).
// Returns {xyz, a}: CIE XYZ (D65) and alpha 0-1, or null.
export function colorRead(input) {
  const s = input.trim().toLowerCase().replace(/;$/, '');
  const old = colorParse(s);
  if (old) return { xyz: fromRgb('srgb', [old.r, old.g, old.b].map((v) => v / 255)), a: old.a };
  const m = /^(hwb|lab|lch|oklab|oklch|color)\(\s*(.*?)\s*\)$/.exec(s);
  if (!m) return null;
  const [main, alpha, extra] = m[2].split('/').map((p) => p.trim());
  let p = main.split(/\s+/);
  const space = m[1] === 'color' ? p.shift() : m[1];
  const tok = /^([+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?(%|deg|rad|grad|turn)?|none)$/;
  if (extra !== undefined || p.length !== 3 || !p.every((t) => tok.test(t)) || (alpha !== undefined && !/^([+-]?(\d+\.?\d*|\.\d+)%?|none)$/.test(alpha))) return null;
  if (p.some((t) => /[a-z]$/.test(t) && t !== 'none' && !t.endsWith('%')) && !/^(hwb|lch|oklch)$/.test(space)) return null; // angle units only on hues
  const n = (t, full) => (t === 'none' ? 0 : t.endsWith('%') ? (parseFloat(t) / 100) * full : parseFloat(t));
  const hue = (t) => { const v = parseFloat(t) || 0; return t.endsWith('rad') ? (v * 180) / Math.PI : t.endsWith('grad') ? v * 0.9 : t.endsWith('turn') ? v * 360 : v; };
  const a = alpha === undefined ? 1 : +clamp(n(alpha, 1), 0, 1).toFixed(3);
  let xyz;
  if (space === 'hwb') xyz = fromRgb('srgb', hwbToRgb(hue(p[0]), clamp(n(p[1], 100) / 100, 0, 1), clamp(n(p[2], 100) / 100, 0, 1)));
  else if (space === 'lab') xyz = labToXyz([clamp(n(p[0], 100), 0, 100), n(p[1], 125), n(p[2], 125)]);
  else if (space === 'lch') xyz = labToXyz(cartesian([clamp(n(p[0], 100), 0, 100), Math.max(0, n(p[1], 150)), hue(p[2])]));
  else if (space === 'oklab') xyz = oklabToXyz([clamp(n(p[0], 1), 0, 1), n(p[1], 0.4), n(p[2], 0.4)]);
  else if (space === 'oklch') xyz = oklabToXyz(cartesian([clamp(n(p[0], 1), 0, 1), Math.max(0, n(p[1], 0.4)), hue(p[2])]));
  else if (RGB_SPACES[space]) xyz = fromRgb(space, p.map((t) => n(t, 1)));
  else if (/^xyz(-d65)?$/.test(space)) xyz = p.map((t) => n(t, 1));
  else if (space === 'xyz-d50') xyz = mul(CM.d50to65, p.map((t) => n(t, 1)));
  else return null;
  return { xyz, a };
}

// srgbFit returns the sRGB (0-1) values for an OKLab colour, bringing an out-of-range colour inside by lowering
// its chroma until clipping is no longer visible: the CSS Color 4 gamut mapping (JND 0.02).
function srgbFit(lab) {
  if (lab[0] >= 1) return [1, 1, 1];
  if (lab[0] <= 0) return [0, 0, 0];
  const rgbOf = (l) => toRgb('srgb', oklabToXyz(l)), clip = (v) => v.map((x) => clamp(x, 0, 1));
  const dE = (rgb, l) => Math.hypot(...xyzToOklab(fromRgb('srgb', rgb)).map((v, i) => v - l[i]));
  let cur = rgbOf(lab);
  if (inGamut(cur)) return clip(cur);
  let clipped = clip(cur);
  if (dE(clipped, lab) < 0.02) return clipped;
  const [L, C, H] = polar(lab);
  let lo = 0, hi = C, loIn = true;
  while (hi - lo > 1e-4) {
    const ch = (lo + hi) / 2, l = cartesian([L, ch, H]);
    cur = rgbOf(l);
    if (loIn && inGamut(cur)) { lo = ch; continue; }
    clipped = clip(cur);
    const E = dE(clipped, l);
    if (E < 0.02) { if (0.02 - E < 1e-4) return clipped; loIn = false; lo = ch; } else hi = ch;
  }
  return clipped;
}
const fx = (v, d) => String(+v.toFixed(d) || 0);
const alphaTail = (a) => (a < 1 ? ` / ${a}` : '');
const to8 = (rgb, a) => { const [r, g, b] = rgb.map((v) => Math.round(clamp(v, 0, 1) * 255)); return { r, g, b, a }; };

// colorInfo prints a read colour in every format. HEX, RGB, HSL and HWB can only hold sRGB, so a wider colour
// is gamut-mapped for those (fit: true); OKLCH, OKLab, LAB, LCH and Display P3 keep the exact colour.
// gamut: 'srgb', 'p3', 'rec2020' or 'wide' (outside all three).
export function colorInfo({ xyz, a }) {
  const ok = xyzToOklab(xyz), [L, C, H] = polar(ok), lab = xyzToLab(xyz), [, lc, lh] = polar(lab), p3 = toRgb('display-p3', xyz);
  const srgb = toRgb('srgb', xyz);
  const gamut = inGamut(srgb) ? 'srgb' : inGamut(p3) ? 'p3' : inGamut(toRgb('rec2020', xyz)) ? 'rec2020' : 'wide';
  const fit = gamut === 'srgb' ? srgb : srgbFit(ok);
  const c8 = to8(fit, a), legacy = colorFormats(c8);
  const max = Math.max(...fit), min = Math.min(...fit), [h] = rgbToHsl(c8);
  const okC = fx(C, 5), lC = fx(lc, 2);
  return {
    gamut, fit: gamut !== 'srgb', rgb8: c8, ...legacy,
    hwb: `hwb(${h} ${Math.round(min * 100)}% ${Math.round((1 - max) * 100)}%${alphaTail(a)})`,
    oklch: `oklch(${fx(L * 100, 2)}% ${okC} ${okC === '0' ? 0 : fx(H, 2)}${alphaTail(a)})`,
    oklab: `oklab(${fx(L * 100, 2)}% ${fx(ok[1], 5)} ${fx(ok[2], 5)}${alphaTail(a)})`,
    lab: `lab(${fx(lab[0], 2)} ${fx(lab[1], 2)} ${fx(lab[2], 2)}${alphaTail(a)})`,
    lch: `lch(${fx(lab[0], 2)} ${lC} ${lC === '0' ? 0 : fx(lh, 2)}${alphaTail(a)})`,
    p3: `color(display-p3 ${p3.map((v) => fx(v, 4)).join(' ')}${alphaTail(a)})`,
  };
}

// colorShades builds an 11-step scale (50 lightest … 950 darkest) on a fixed OKLCH lightness ladder with the
// colour's hue. The colour itself takes the step nearest its lightness, unchanged; the other steps scale chroma
// with a curve that peaks at mid lightness, then gamut-map to sRGB.
// ponytail: one fixed ladder; a per-hue ladder (yellows are naturally lighter) would need tuning data.
export const SHADE_STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const SHADE_L = [0.975, 0.935, 0.88, 0.81, 0.72, 0.635, 0.555, 0.475, 0.4, 0.33, 0.265];
const SHADE_C = [0.14, 0.28, 0.5, 0.74, 0.92, 1, 1, 0.94, 0.84, 0.72, 0.6];
export function colorShades({ xyz }) {
  const [L, C, H] = polar(xyzToOklab(xyz));
  const near = SHADE_L.reduce((best, v, i) => (Math.abs(v - L) < Math.abs(SHADE_L[best] - L) ? i : best), 0);
  return SHADE_STEPS.map((step, i) => {
    const l = i === near ? L : SHADE_L[i], c = i === near ? C : (C * SHADE_C[i]) / SHADE_C[near];
    const lab = cartesian([l, c, H]), rgb = srgbFit(lab), [ol, oc, oh] = polar(xyzToOklab(fromRgb('srgb', rgb)));
    return { step, self: i === near, hex: colorFormats(to8(rgb, 1)).hex, oklch: `oklch(${fx(ol * 100, 2)}% ${fx(oc, 5)} ${fx(oc, 5) === '0' ? 0 : fx(oh, 2)})` };
  });
}

// blend: the colour you see when fg (with its alpha) is drawn over bg; bg itself sits on white if it is see-through.
export function blend(fg, bg) {
  const over = (t, u) => ({ r: Math.round(t.r * t.a + u.r * (1 - t.a)), g: Math.round(t.g * t.a + u.g * (1 - t.a)), b: Math.round(t.b * t.a + u.b * (1 - t.a)), a: 1 });
  const base = bg.a < 1 ? over(bg, { r: 255, g: 255, b: 255, a: 1 }) : bg;
  return [fg.a < 1 ? over(fg, base) : fg, base];
}

// ---- JSON to TypeScript ----
const pascal = (s) => String(s).replace(/[^A-Za-z0-9]+(.)?/g, (_, c) => (c ? c.toUpperCase() : '')).replace(/^./, (c) => c.toUpperCase()).replace(/^(\d)/, '_$1');
const singular = (s) => s.replace(/ies$/i, 'y').replace(/([^s])s$/i, '$1');
// jsonToTs turns sample JSON into TypeScript types or a Zod schema. Objects in the same list are merged, and so
// are several samples given as JSON Lines; keys missing from some of them become optional.
// Options: decl 'interface' | 'type', exp (export), readonly, undef (optional keys also say | undefined), zod.
// Returns {out, count} or {error, line, col}.
export function jsonToTs(text, rootName = 'Root', { decl = 'interface', exp = true, readonly = false, undef = false, zod = false } = {}) {
  const p = jsonParse(text), many = p.error && jsonLinesParse(text);
  if (p.error && !many) return p;
  const decls = [], used = new Set();
  const name = (want) => {
    const base = pascal(want) || 'Item';
    let n = base, i = 2;
    while (used.has(n)) n = base + i++;
    used.add(n);
    return n;
  };
  // A type is a list of union members: 'string' | 'number' | 'boolean' | 'null' | 'unknown' | 'record' | {ref} | {list}.
  const typeOf = (vals, hint) => {
    const kinds = new Set(), arrays = [], objects = [];
    for (const v of vals) {
      if (v === null) kinds.add('null');
      else if (Array.isArray(v)) arrays.push(v);
      else if (typeof v === 'object') objects.push(v);
      else kinds.add(typeof v === 'bigint' ? 'number' : typeof v);
    }
    const out = [...kinds].filter((k) => k !== 'null');
    if (objects.length) out.unshift(shape(objects, hint));
    if (arrays.length) {
      const items = arrays.flat();
      out.push({ list: items.length ? typeOf(items, singular(hint) === hint ? hint + 'Item' : singular(hint)) : ['unknown'] });
    }
    if (kinds.has('null')) out.push('null');
    return out.length ? out : ['unknown'];
  };
  const shape = (objects, hint) => {
    const keys = [...new Set(objects.flatMap(Object.keys))];
    if (!keys.length) return 'record';
    const d = { name: name(hint) };
    decls.push(d); // parents are pushed before their children
    d.fields = keys.map((k) => {
      const have = objects.filter((o) => Object.hasOwn(o, k));
      return { key: /^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k), opt: have.length < objects.length, type: typeOf(have.map((o) => o[k]), k) };
    });
    return { ref: d.name };
  };
  const root = pascal(rootName) || 'Root', v = many || p.value;
  let alias = null; // the root, when it isn't one object
  if (!many && v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length) typeOf([v], root);
  else if (many && many.every((x) => kind(x) === 'object')) typeOf(many, root);
  else { used.add(root); alias = typeOf(many || [v], root); }
  const ex = exp ? 'export ' : '';
  if (zod) {
    const z = (t) => {
      const one = (m) => (m.ref ? m.ref + 'Schema' : m.list ? `z.array(${z(m.list)})` : m === 'record' ? 'z.record(z.string(), z.unknown())' : `z.${m}()`);
      const rest = t.filter((m) => m !== 'null');
      if (!rest.length) return 'z.null()';
      const base = rest.length > 1 ? `z.union([${rest.map(one).join(', ')}])` : one(rest[0]);
      return rest.length < t.length ? base + '.nullable()' : base;
    };
    const parts = decls.slice().reverse().map((d) => `${ex}const ${d.name}Schema = z.object({\n${d.fields.map((f) => `  ${f.key}: ${z(f.type)}${f.opt ? '.optional()' : ''},`).join('\n')}\n});\n${ex}type ${d.name} = z.infer<typeof ${d.name}Schema>;`);
    if (alias) parts.push(`${ex}const ${root}Schema = ${z(alias)};\n${ex}type ${root} = z.infer<typeof ${root}Schema>;`);
    return { out: `import { z } from 'zod';\n\n${parts.join('\n\n')}\n`, count: decls.length + !!alias, samples: many ? many.length : 1 };
  }
  const ts = (t) => t.map((m) => {
    if (m.ref) return m.ref;
    if (m === 'record') return 'Record<string, unknown>';
    if (!m.list) return m;
    const inner = ts(m.list);
    return m.list.length > 1 ? `(${inner})[]` : inner + '[]';
  }).join(' | ');
  const body = (d) => `{\n${d.fields.map((f) => `  ${readonly ? 'readonly ' : ''}${f.key}${f.opt ? '?' : ''}: ${ts(f.type)}${f.opt && undef ? ' | undefined' : ''};`).join('\n')}\n}`;
  const parts = decls.map((d) => (decl === 'type' ? `${ex}type ${d.name} = ${body(d)};` : `${ex}interface ${d.name} ${body(d)}`));
  if (alias) parts.unshift(`${ex}type ${root} = ${ts(alias)};`);
  return { out: parts.join('\n\n') + '\n', count: parts.length, samples: many ? many.length : 1 };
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
// intBits reads whole number n at a fixed width as hardware stores it (two's complement).
// Returns {width, bits (width 0/1 chars, high bit first), signed, unsigned, fitsSigned, fitsUnsigned}.
export function intBits(n, width) {
  const w = BigInt(width), lo = -(1n << (w - 1n)), top = (1n << w) - 1n;
  const u = BigInt.asUintN(width, n);
  return { width, bits: u.toString(2).padStart(width, '0'), unsigned: u, signed: BigInt.asIntN(width, n),
    fitsSigned: n >= lo && n <= top >> 1n, fitsUnsigned: n >= 0n && n <= top };
}
// IEEE 754 binary16 / 32 / 64: [exponent bits, fraction bits].
export const FLOATS = { 16: [5, 10], 32: [8, 23], 64: [11, 52] };
// exactDecimal writes m × 2^e (BigInts / number) as an exact decimal string.
function exactDecimal(m, e) {
  if (e >= 0) return String(m << BigInt(e));
  const k = -e, s = String(m * 5n ** BigInt(k)).padStart(k + 1, '0');
  return `${s.slice(0, -k)}.${s.slice(-k)}`.replace(/\.?0+$/, '');
}
// floatFromBits reads a width-bit pattern (BigInt) as an IEEE 754 float. Returns
// {bits, sign, exp, frac (bit strings), kind, value (Number), exact (decimal string), power}.
export function floatFromBits(b, width) {
  const [eb, fb] = FLOATS[width], bias = 2 ** (eb - 1) - 1;
  const bits = BigInt.asUintN(width, b).toString(2).padStart(width, '0');
  const sign = bits[0] === '1', E = parseInt(bits.slice(1, 1 + eb), 2), F = BigInt('0b' + (bits.slice(1 + eb) || '0'));
  const out = { bits, sign, exp: bits.slice(1, 1 + eb), frac: bits.slice(1 + eb) };
  if (E === 2 ** eb - 1) return { ...out, kind: F ? 'NaN' : 'infinity', value: F ? NaN : sign ? -Infinity : Infinity, exact: F ? 'NaN' : (sign ? '-' : '') + 'Infinity' };
  const sub = E === 0, m = sub ? F : F | (1n << BigInt(fb)), e = (sub ? 1 : E) - bias - fb;
  const exact = (sign ? '-' : '') + exactDecimal(m, e);
  return { ...out, kind: !F && sub ? 'zero' : sub ? 'subnormal' : 'normal', value: Number(exact), exact, power: sub ? 1 - bias : E - bias };
}
// floatBits stores Number x in a float of the given width, rounding to nearest, ties to even
// (float16 by hand: not every browser has Math.f16round yet). Returns a BigInt bit pattern.
export function floatBits(x, width) {
  const dv = new DataView(new ArrayBuffer(8));
  if (width === 64) { dv.setFloat64(0, x); return dv.getBigUint64(0); }
  if (width === 32) { dv.setFloat32(0, x); return BigInt(dv.getUint32(0)); }
  dv.setFloat64(0, x);
  const d = dv.getBigUint64(0), sign = (d >> 63n) << 15n, E = Number((d >> 52n) & 0x7ffn), F = d & ((1n << 52n) - 1n);
  if (E === 0x7ff) return sign | 0x7c00n | (F ? 0x200n : 0n);
  const e = E - 1023;  // x = 1.F × 2^e (or 0 / a float64 subnormal, far below float16's range)
  if (E === 0 || e < -25) return sign;
  // Keep the bits float16 has room for: 10 for a normal, fewer for a subnormal (e < -14).
  const m = F | (1n << 52n), shift = BigInt(52 - 10 + Math.max(0, -14 - e));
  let q = m >> shift;
  const rest = m & ((1n << shift) - 1n), half = 1n << (shift - 1n);
  if (rest > half || (rest === half && q & 1n)) q++;  // round half to even
  if (e < -14) return sign | q;  // subnormal (q may round up into the smallest normal: same bits)
  let ex = BigInt(e + 15);
  if (q >> 11n) { q >>= 1n; ex++; }
  return ex >= 31n ? sign | 0x7c00n : sign | (ex << 10n) | (q & 0x3ffn);
}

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
// Weekend days (0 = Sunday) for zones whose weekend is not Saturday and Sunday. ponytail: keyed by zone, so
// a country with several zones is only right for those listed; upgrade path is a zone-to-country table.
const FRI_SAT = 'Riyadh Qatar Kuwait Bahrain Muscat Aden Baghdad Amman Damascus Dhaka Dacca Jerusalem Tel_Aviv'.split(' ').map((c) => `Asia/${c}`)
  .concat('Cairo Algiers Tripoli Khartoum'.split(' ').map((c) => `Africa/${c}`), 'Indian/Maldives');
export const TZ_WEEKEND = { ...Object.fromEntries(FRI_SAT.map((z) => [z, [5, 6]])), 'Asia/Tehran': [5], 'Asia/Kabul': [5], 'Asia/Kathmandu': [6], 'Asia/Katmandu': [6] };
export const tzWeekend = (zone) => TZ_WEEKEND[zone] ?? [0, 6];
// tzPlanner: 24 one-hour cells starting at `startMs` (midnight in the first zone). For each zone, each
// cell's local start time, whether it is a weekend day there (off), and whether the whole hour falls in
// that zone's working hours: hours[zone] = [from, to] in minutes, 9:00 to 18:00 when not set.
export function tzPlanner(zones, startMs, hours = {}) {
  const rows = zones.map((zone) => Array.from({ length: 24 }, (_, i) => {
    const l = tzLocal(zone, startMs + i * 36e5), m = l.h * 60 + l.mi, [from, to] = hours[zone] ?? [9 * 60, 18 * 60];
    const off = tzWeekend(zone).includes(new Date(Date.UTC(l.y, l.mo - 1, l.d)).getUTCDay());
    return { h: l.h, mi: l.mi, off, work: !off && m >= from && m + 60 <= to, night: l.h < 7 || l.h >= 22 };
  }));
  const overlap = Array.from({ length: 24 }, (_, i) => rows.length > 0 && rows.every((r) => r[i].work));
  return { rows, overlap };
}
// tzBest: when no hour suits everyone, the hour that suits most: most people at work, then fewest at night.
// Returns { i, work } (cell index, how many zones are at work then), or null with fewer than two zones.
export function tzBest(rows) {
  if (rows.length < 2) return null;
  const score = (i) => rows.reduce((n, r) => n + (r[i].work ? 100 : r[i].night ? 0 : 1), 0);
  let i = 0;
  for (let k = 1; k < 24; k++) if (score(k) > score(i)) i = k;
  return { i, work: rows.filter((r) => r[i].work).length };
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

// ---- Secret scan (before Share live) ----
// redactSecrets hides likely secrets in text or escaped HTML before it goes to a live
// session: [name, pattern, group to hide or 0 for the whole match]. Runs on the device only.
// ponytail: a fixed list of well-known shapes, not entropy scoring; add patterns as they come up.
const SECRETS = [
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, 0],
  ['AWS key', /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g, 0],
  ['GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{50,})/g, 0],
  ['Slack token', /\bxox[abprs]-[A-Za-z0-9-]{10,}/g, 0],
  ['Stripe key', /\b[rs]k_(?:live|test)_[A-Za-z0-9]{16,}/g, 0],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}/g, 0],
  ['API key', /\bsk-(?:[a-z]+-)?[A-Za-z0-9_-]{20,}/g, 0],
  ['JWT', /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, 0],
  ['password in a URL', /\b([a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:)([^\s@/]+)(?=@)/gi, 2],
  ['password or secret', /\b((?:pass(?:word|wd)?|pwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret|private[_-]?key)["']?\s*[:=]\s*["']?)([^\s"'&<,;]{4,})/gi, 2],
];
export function redactSecrets(text) {
  const found = new Map();
  for (const [name, re, g] of SECRETS) {
    text = text.replace(re, (m, ...a) => {
      if (g && a[g - 1] === '[hidden]') return m;
      found.set(name, (found.get(name) || 0) + 1);
      return g ? m.slice(0, m.length - a[g - 1].length) + '[hidden]' : '[hidden]';
    });
  }
  return { text, found: [...found].map(([name, n]) => (n > 1 ? `${n} × ${name}` : name)) };
}

// ---- Byte sizes ----
const BYTE_SI = ['B', 'kB', 'MB', 'GB', 'TB', 'PB', 'EB'], BYTE_IEC = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB', 'EiB'];
const BYTE_PRE = 'kmgtpe';
// parseBytes reads "1.5 GB", "512 MiB", "100 Mbit" or a plain number of bytes into {bytes, read}.
// kB/MB/GB count in 1000s unless binary is set (the way Windows shows sizes); KiB/MiB always count in 1024s.
// A lowercase b after a capital prefix (Mb, Gb) or the words bit/bps mean bits, so they are divided by 8.
export function parseBytes(s, binary = false) {
  const m = /^([0-9]*\.?[0-9]+(?:e[+-]?\d+)?)\s*(?:([kKmMgGtTpPeE])(i?))?\s*(bytes?|bits?|bps|b)?$/i.exec(s.trim().replace(/(\d)[,_ ](?=\d{3}\b)/g, '$1'));
  if (!m) return null;
  const [, num, pre = '', i, unit = ''] = m;
  const bits = /^bit|^bps/i.test(unit) || (unit === 'b' && pre && pre === pre.toUpperCase());
  const p = pre ? BYTE_PRE.indexOf(pre.toLowerCase()) + 1 : 0, base = i || binary ? 1024 : 1000;
  const bytes = (+num * base ** p) / (bits ? 8 : 1);
  if (!Number.isFinite(bytes)) return null;
  const name = (p ? (base === 1024 ? ['kibi', 'mebi', 'gibi', 'tebi', 'pebi', 'exbi'] : ['kilo', 'mega', 'giga', 'tera', 'peta', 'exa'])[p - 1] : '') + (bits ? 'bits' : 'bytes');
  return { bytes, read: p ? `${name} (${base}${p > 1 ? '^' + p : ''} ${bits ? 'bits' : 'bytes'} each)` : name };
}
const sig = (x) => (x && Math.abs(x) < 1e-3 ? x.toExponential(3).replace(/\.?0+e/, 'e') : String(+x.toPrecision(12)));
// byteSizes lists one size in every unit: decimal (1000s), binary (1024s) and bits.
export function byteSizes(bytes) {
  return {
    si: BYTE_SI.map((u, i) => [u, sig(bytes / 1000 ** i)]),
    iec: BYTE_IEC.map((u, i) => [u, sig(bytes / 1024 ** i)]),
    bits: ['bit', 'kbit', 'Mbit', 'Gbit', 'Tbit'].map((u, i) => [u, sig((bytes * 8) / 1000 ** i)]),
  };
}
// humanBytes picks the biggest unit that keeps the number at 1 or more: 1536 → "1.5 KiB" (binary) or "1.54 kB".
export function humanBytes(bytes, binary) {
  const base = binary ? 1024 : 1000, units = binary ? BYTE_IEC : BYTE_SI;
  let p = 0;
  while (p < units.length - 1 && Math.abs(bytes) >= base ** (p + 1)) p++;
  return `${+(bytes / base ** p).toFixed(2)} ${units[p]}`;
}

// ---- SSH keys (Ed25519, made by WebCrypto on this device) ----
const u32 = (n) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const sshStr = (v) => { const u = typeof v === 'string' ? new TextEncoder().encode(v) : v; return [...u32(u.length), ...u]; };
const b64s = (u8) => btoa(Array.from(u8, (c) => String.fromCharCode(c)).join(''));
// sshEd25519 writes an Ed25519 key pair the way `ssh-keygen -t ed25519 -N ""` does: the public key line,
// the unencrypted OpenSSH private key file and the SHA256 fingerprint. check is the file's random check number.
export async function sshEd25519(seed, pub, comment = '', check = crypto.getRandomValues(new Uint8Array(4))) {
  const blob = new Uint8Array(sshStr('ssh-ed25519').concat(sshStr(pub)));
  const priv = [...check, ...check, ...sshStr('ssh-ed25519'), ...sshStr(pub), ...sshStr(new Uint8Array([...seed, ...pub])), ...sshStr(comment)];
  for (let i = 1; priv.length % 8; i++) priv.push(i);
  const file = new Uint8Array([...new TextEncoder().encode('openssh-key-v1\0'), ...sshStr('none'), ...sshStr('none'), ...sshStr(''),
    ...u32(1), ...sshStr(blob), ...sshStr(new Uint8Array(priv))]);
  const fp = b64s(new Uint8Array(await crypto.subtle.digest('SHA-256', blob))).replace(/=+$/, '');
  return {
    publicKey: 'ssh-ed25519 ' + b64s(blob) + (comment ? ' ' + comment : ''),
    privateKey: `-----BEGIN OPENSSH PRIVATE KEY-----\n${b64s(file).replace(/.{1,70}/g, '$&\n')}-----END OPENSSH PRIVATE KEY-----\n`,
    fingerprint: 'SHA256:' + fp,
  };
}
// sshKeygen makes a new Ed25519 key pair. ponytail: Ed25519 only; RSA (still asked for by old servers) can be added with RSASSA-PKCS1 keys.
export async function sshKeygen(comment = '') {
  const kp = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
  const seed = new Uint8Array(await crypto.subtle.exportKey('pkcs8', kp.privateKey)).slice(-32);
  return sshEd25519(seed, pub, comment.replace(/[\r\n]+/g, ' ').trim());
}

// ---- X.509 certificates ----
const OID = {
  '2.5.4.3': 'CN', '2.5.4.6': 'C', '2.5.4.7': 'L', '2.5.4.8': 'ST', '2.5.4.10': 'O', '2.5.4.11': 'OU', '2.5.4.5': 'serialNumber',
  '1.2.840.113549.1.9.1': 'emailAddress', '0.9.2342.19200300.100.1.25': 'DC', '2.5.4.97': 'organizationIdentifier',
  '1.2.840.113549.1.1.4': 'MD5 with RSA', '1.2.840.113549.1.1.5': 'SHA-1 with RSA', '1.2.840.113549.1.1.11': 'SHA-256 with RSA',
  '1.2.840.113549.1.1.12': 'SHA-384 with RSA', '1.2.840.113549.1.1.13': 'SHA-512 with RSA', '1.2.840.113549.1.1.10': 'RSA-PSS',
  '1.2.840.10045.4.1': 'ECDSA with SHA-1', '1.2.840.10045.4.3.2': 'ECDSA with SHA-256', '1.2.840.10045.4.3.3': 'ECDSA with SHA-384',
  '1.2.840.10045.4.3.4': 'ECDSA with SHA-512', '1.3.101.112': 'Ed25519', '1.3.101.113': 'Ed448',
  '1.2.840.113549.1.1.1': 'RSA', '1.2.840.10045.2.1': 'EC', '1.2.840.10045.3.1.7': 'P-256', '1.3.132.0.34': 'P-384', '1.3.132.0.35': 'P-521',
  '1.3.6.1.5.5.7.3.1': 'TLS server', '1.3.6.1.5.5.7.3.2': 'TLS client', '1.3.6.1.5.5.7.3.3': 'Code signing',
  '1.3.6.1.5.5.7.3.4': 'Email', '1.3.6.1.5.5.7.3.8': 'Time stamping', '1.3.6.1.5.5.7.3.9': 'OCSP signing',
};
const KEY_USAGE = ['Digital signature', 'Non-repudiation', 'Key encipherment', 'Data encipherment', 'Key agreement', 'Certificate signing', 'CRL signing', 'Encipher only', 'Decipher only'];
const BAD_CERT = 'This is not a readable X.509 certificate: it is damaged or cut short.';
// kids lists the DER elements inside el, and throws when one runs past its parent.
function kids(b, el) {
  const out = [];
  for (let i = el.start; i < el.end;) {
    const k = der(b, i);
    if (k.tag === undefined || k.end > el.end) throw new Error(BAD_CERT);
    out.push(k); i = k.end;
  }
  return out;
}
function oidOf(b, el) {
  const out = [];
  for (let i = el.start, v = 0; i < el.end; i++) { v = v * 128 + (b[i] & 127); if (!(b[i] & 128)) { out.push(v); v = 0; } }
  const f = out.shift();
  return [f < 80 ? Math.floor(f / 40) : 2, f < 80 ? f % 40 : f - 80, ...out].join('.');
}
function asnText(b, el) {
  const v = b.subarray(el.start, el.end);
  if (el.tag === 0x1e) return new TextDecoder('utf-16be').decode(v);
  return el.tag === 0x14 ? String.fromCharCode(...v) : new TextDecoder().decode(v);
}
function asnTime(b, el) {
  let t = asnText(b, el);
  if (el.tag === 0x17) t = (+t.slice(0, 2) >= 50 ? '19' : '20') + t;
  const m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?Z$/.exec(t);
  if (!m) throw new Error(BAD_CERT);
  return new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)));
}
const hexColons = (u8) => Array.from(u8, (x) => x.toString(16).padStart(2, '0').toUpperCase()).join(':');
function certName(b, el) {
  const parts = [];
  for (const set of kids(b, el)) for (const atv of kids(b, set)) {
    const [o, v] = kids(b, atv);
    const id = oidOf(b, o);
    parts.push([OID[id] || id, asnText(b, v)]);
  }
  return { parts, text: parts.map(([k, v]) => `${k}=${v}`).join(', ') };
}
function certKey(b, spki) {
  const [alg, bits] = kids(b, spki);
  const [a, param] = kids(b, alg);
  const type = OID[oidOf(b, a)] || oidOf(b, a);
  if (type === 'RSA') {
    const [n] = kids(b, der(b, bits.start + 1));
    let i = n.start;
    while (i < n.end && b[i] === 0) i++;
    return { type, size: (n.end - i) * 8 - Math.clz32(b[i]) + 24 };
  }
  if (type === 'EC' && param?.tag === 6) { const c = OID[oidOf(b, param)] || oidOf(b, param); return { type: 'EC ' + c, size: { 'P-256': 256, 'P-384': 384, 'P-521': 521 }[c] }; }
  return { type, size: { Ed25519: 256, Ed448: 456 }[type] };
}
function certExts(b, el, c) {
  for (const ext of kids(b, kids(b, el)[0])) {
    const k = kids(b, ext), id = oidOf(b, k[0]), val = der(b, k[k.length - 1].start);
    if (id === '2.5.29.17') {
      for (const g of kids(b, val)) {
        const v = b.subarray(g.start, g.end);
        if (g.tag === 0x82 || g.tag === 0x81 || g.tag === 0x86) c.san.push(new TextDecoder().decode(v));
        else if (g.tag === 0x87) c.san.push(v.length === 4 ? v.join('.') : new URL('http://[' + Array.from({ length: 8 }, (_, j) => ((v[2 * j] << 8) | v[2 * j + 1]).toString(16)).join(':') + ']').hostname.slice(1, -1));
      }
    } else if (id === '2.5.29.15') {
      const v = b.subarray(val.start + 1, val.end);
      c.keyUsage = KEY_USAGE.filter((_, j) => v[j >> 3] & (0x80 >> (j & 7)));
    } else if (id === '2.5.29.37') c.extKeyUsage = kids(b, val).map((o) => OID[oidOf(b, o)] || oidOf(b, o));
    else if (id === '2.5.29.19') {
      const v = kids(b, val);
      c.ca = !!(v[0]?.tag === 1 && b[v[0].start]);
      const pl = v.find((x) => x.tag === 2);
      if (pl) c.pathLen = b[pl.start];
    }
  }
}
// certParse reads one DER certificate into plain fields, with SHA-256 and SHA-1 fingerprints.
export async function certParse(b) {
  const cert = der(b, 0);
  if (cert.tag !== 0x30 || cert.end > b.length) throw new Error(BAD_CERT);
  const [tbs, sigAlg] = kids(b, cert);
  const t = kids(b, tbs);
  let i = 0, version = 1;
  if (t[0].tag === 0xa0) { version = b[kids(b, t[0])[0].start] + 1; i++; }
  const serial = t[i++], issuer = certName(b, t[i + 1]), validity = kids(b, t[i + 2]), subject = certName(b, t[i + 3]), spki = t[i + 4];
  const c = {
    version, serial: hexColons(b.subarray(serial.start + (b[serial.start] === 0 && serial.end - serial.start > 1 ? 1 : 0), serial.end)), issuer, subject,
    notBefore: asnTime(b, validity[0]), notAfter: asnTime(b, validity[1]),
    sigAlg: OID[oidOf(b, kids(b, sigAlg)[0])] || oidOf(b, kids(b, sigAlg)[0]),
    key: certKey(b, spki), san: [], keyUsage: [], extKeyUsage: [], ca: false,
  };
  const ext = t.slice(i + 5).find((x) => x.tag === 0xa3);
  if (ext) certExts(b, ext, c);
  c.selfSigned = c.issuer.text === c.subject.text;
  const der8 = b.slice(0, cert.end);
  c.sha256 = hexColons(new Uint8Array(await crypto.subtle.digest('SHA-256', der8)));
  c.sha1 = hexColons(new Uint8Array(await crypto.subtle.digest('SHA-1', der8)));
  return c;
}
// certsFromText finds every certificate in pasted PEM (a whole chain is fine) or bare Base64.
// Private keys are refused with a warning so they are not read at all.
export async function certsFromText(s) {
  const blocks = [...s.matchAll(/-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/g)];
  if (blocks.some((m) => /PRIVATE/.test(m[1]))) throw new Error('This is a private key. A certificate never needs it: paste only the CERTIFICATE block, and never paste a real private key into any website.');
  const certs = blocks.filter((m) => /^(X509 |TRUSTED )?CERTIFICATE$/.test(m[1]));
  if (blocks.length && !certs.length) throw new Error(`This is a "${blocks[0][1]}" block. Paste a CERTIFICATE block.`);
  const bodies = certs.length ? certs.map((m) => m[2]) : [s];
  return Promise.all(bodies.map((x) => { let b; try { b = b64bytes(x); } catch { throw new Error(BAD_CERT); } return certParse(b); }));
}
// certWarnings lists problems worth knowing at a glance. They are never hidden.
export function certWarnings(c, now = Date.now()) {
  const w = [];
  if (c.notAfter < now) w.push('Expired: browsers and clients will refuse it.');
  else if (c.notBefore > now) w.push('Not valid yet: its start date is in the future.');
  if (/SHA-1|MD5/.test(c.sigAlg)) w.push(`Signed with ${c.sigAlg}, which is broken. Browsers no longer trust it.`);
  if (c.key.type === 'RSA' && c.key.size < 2048) w.push(`The RSA key is only ${c.key.size} bits. Use 2048 or more.`);
  return w;
}

// ---- JWT signing (HMAC only; the secret stays on this device) ----
// jwtSign makes an HS256/384/512 token from header and payload JSON text. alg and typ are set for you.
// Returns {token, weak} where weak warns when the secret is shorter than the hash (RFC 7518 §3.2).
export async function jwtSign(alg, headerText, payloadText, secret, enc = 'text') {
  const m = /^HS(256|384|512)$/.exec(alg);
  if (!m) throw new Error('Signing here supports HS256, HS384 and HS512.');
  const obj = (txt, what) => {
    let v;
    try { v = JSON.parse(txt); } catch (e) { throw new Error(`The ${what} is not valid JSON: ${e.message}`); }
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error(`The ${what} must be a JSON object, like {"sub": "123"}.`);
    return v;
  };
  const header = { alg, typ: 'JWT', ...obj(headerText.trim() || '{}', 'header'), alg };
  const payload = obj(payloadText, 'payload');
  const key = enc === 'text' ? new TextEncoder().encode(secret.replace(/\r?\n$/, '')) : keyBytes(secret, enc);
  if (!key.length) throw new Error('Type a secret to sign with.');
  const part = (o) => b64u(new TextEncoder().encode(JSON.stringify(o)));
  const data = part(header) + '.' + part(payload);
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-' + m[1] }, false, ['sign']);
  const token = data + '.' + b64u(new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(data))));
  return { token, weak: key.length < m[1] / 8 ? `This secret is ${key.length} bytes. ${alg} needs at least ${m[1] / 8} random bytes to be safe; fine for tests only.` : '' };
}

// ---- YAML ----
// yamlParse reads the YAML people write by hand (configs, Compose, Kubernetes, CI files): block maps and lists,
// flow [..] {..}, quoted and block (| >) strings, comments, anchors, aliases, << merges and several documents.
// It follows YAML 1.2 types and notes values that older YAML 1.1 tools read differently.
// ponytail: no complex "? " keys and no custom tags; add them if someone asks.
const setKey = (o, k, v) => Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true }); // "__proto__" stays a plain key
export function yamlScalar(s) {
  if (s === '' || s === '~' || /^(null|Null|NULL)$/.test(s)) return null;
  if (/^(true|True|TRUE)$/.test(s)) return true;
  if (/^(false|False|FALSE)$/.test(s)) return false;
  if (/^[-+]?[0-9]+$/.test(s)) { const n = Number(s); return Number.isSafeInteger(n) ? n : BigInt(s.replace(/^\+/, '')); }
  if (/^0x[0-9a-fA-F]+$/.test(s)) { const n = BigInt(s); return n <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(n) : n; }
  if (/^0o[0-7]+$/.test(s)) return parseInt(s.slice(2), 8);
  if (/^[-+]?(\.[0-9]+|[0-9]+(\.[0-9]*)?)([eE][-+]?[0-9]+)?$/.test(s)) return Number(s);
  return s;
}
// What YAML 1.1 tools (PyYAML, older Ruby and Go libraries) would do with a plain value that 1.2 reads as text or a number.
function yaml11(s) {
  if (/^(y|Y|yes|Yes|YES|n|N|no|No|NO|on|On|ON|off|Off|OFF)$/.test(s)) return `"${s}" is text here, but YAML 1.1 tools read it as ${/^(y|yes|on)$/i.test(s) ? 'true' : 'false'}. Quote it to be safe.`;
  if (/^[-+]?0[0-7]+$/.test(s)) return `${s} is the number ${Number(s)} here, but YAML 1.1 tools read it as octal (${parseInt(s, 8)}). Quote it if it is a file mode or an ID.`;
  if (/^[-+]?[0-9]+(:[0-5]?[0-9])+$/.test(s)) return `${s} is text here, but YAML 1.1 tools read it as a base-60 number. Quote it.`;
  if (/^[0-9]+\.[0-9]*0$/.test(s)) return `${s} becomes the number ${Number(s)}. If it is a version, quote it: "${s}".`;
  return '';
}
const dqEsc = { 0: '\0', a: '\x07', b: '\b', t: '\t', '\t': '\t', n: '\n', v: '\v', f: '\f', r: '\r', e: '\x1b', ' ': ' ', '"': '"', '/': '/', '\\': '\\', N: '\x85', _: '\xa0', L: '\u2028', P: '\u2029' };
function yamlDq(body, fail) {
  return body.replace(/\\(x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8}|.)/gs, (_, c) => {
    if (c.length > 1) return String.fromCodePoint(parseInt(c.slice(1), 16));
    if (c in dqEsc) return dqEsc[c];
    return fail(`"\\${c}" is not an escape YAML knows in a "double-quoted" string.`);
  });
}
// fold joins the lines of a quoted or plain multi-line value: one break is a space, each empty line a newline.
const foldLines = (ls) => ls.reduce((a, l, k) => (k === 0 ? l : l === '' ? a + '\n' : ls[k - 1] === '' ? a + l : a + ' ' + l), '');
export function yamlParse(src) {
  const L = String(src).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const anchors = {}, sizes = new WeakMap(), warnings = [];
  let i = 0, expanded = 0;
  const fail = (msg, at = i) => { const e = new Error(msg); e.yamlLine = Math.min(at, L.length - 1) + 1; throw e; };
  const ind = (s) => s.length - s.trimStart().length;
  const blank = (s) => /^\s*(#.*)?$/.test(s);
  const marker = (s) => /^(---|\.\.\.)(\s|$)/.test(s);
  const skip = () => { while (i < L.length && blank(L[i])) i++; };
  // clean drops a trailing # comment; a quote only opens a string at the start of a value.
  const clean = (s) => {
    let q = '';
    for (let k = 0; k < s.length; k++) {
      const c = s[k];
      if (q) { if (c === '\\' && q === '"') k++; else if (c === q) q = ''; continue; }
      if ((c === '"' || c === "'") && (k === 0 || /[\s[{,:-]/.test(s[k - 1]))) q = c;
      else if (c === '#' && (k === 0 || /\s/.test(s[k - 1]))) return s.slice(0, k).trimEnd();
    }
    return s.trimEnd();
  };
  const KEY = /^(?:"((?:[^"\\]|\\.)*)"|'((?:[^']|'')*)'|((?:[^\s#'"[\]{},&*!|>%@`?:-]|[?:-][^\s])[^#]*?))[ \t]*:(?=\s|$)/;
  const keyAt = (t) => {
    const m = KEY.exec(t);
    if (!m) return null;
    const key = m[1] != null ? yamlDq(m[1], fail) : m[2] != null ? m[2].replace(/''/g, "'") : m[3].trim();
    return { key, len: m[0].length };
  };
  const props = (t) => {
    const p = { rest: t };
    for (let m; (m = /^(&[^\s,[\]{}]+|![^\s,[\]{}]*)\s*/.exec(p.rest));) {
      if (m[1][0] === '&') p.anchor = m[1].slice(1); else p.tag = m[1];
      p.rest = p.rest.slice(m[0].length);
    }
    return p;
  };
  const size = (v) => {
    if (v === null || typeof v !== 'object') return 1;
    if (!sizes.has(v)) sizes.set(v, 1 + Object.values(v).reduce((a, x) => a + size(x), 0));
    return sizes.get(v);
  };
  const alias = (t, at) => {
    const name = t.slice(1).trim();
    if (!Object.hasOwn(anchors, name)) fail(`*${name} points to an anchor (&${name}) that isn't defined above it.`, at);
    if ((expanded += size(anchors[name])) > 1e6) fail('The aliases here expand to more than a million values (a "billion laughs" file?).', at);
    return anchors[name];
  };
  const typed = (t, tag, at) => {
    if (tag === '!!str') return t;
    const v = yamlScalar(t);
    if (tag === '!!int' || tag === '!!float') { const n = Number(t); if (Number.isNaN(n)) fail(`"${t}" is not a number, but it is tagged ${tag}.`, at); return n; }
    const w = yaml11(t);
    if (w) warnings.push({ line: at + 1, msg: w });
    return v;
  };
  const withProps = (p, v) => { if (p.tag === '!!str' && v !== null && typeof v !== 'object') v = String(v); if (p.anchor) anchors[p.anchor] = v; return v; };
  // flow reads [a, b] and {k: v}, which may span lines.
  const flow = (s, at) => {
    let p = 0;
    const ws = () => { while (p < s.length && /\s/.test(s[p])) p++; };
    const quoted = () => {
      const q = s[p]; let k = p + 1;
      for (; k < s.length; k++) { if (q === '"' && s[k] === '\\') k++; else if (s[k] === q) { if (q === "'" && s[k + 1] === "'") k++; else break; } }
      if (k >= s.length) fail('A quoted string here is never closed.', at);
      const body = s.slice(p + 1, k); p = k + 1;
      return q === '"' ? yamlDq(body, (m) => fail(m, at)) : body.replace(/''/g, "'");
    };
    const val = () => {
      ws();
      const c = s[p];
      if (c === '[' || c === '{') {
        const close = c === '[' ? ']' : '}', out = c === '[' ? [] : {};
        p++;
        for (;;) {
          ws();
          if (s[p] === close) { p++; return out; }
          if (c === '[') out.push(val());
          else {
            const k = val(); ws();
            let v = null;
            if (s[p] === ':') { p++; v = val(); }
            setKey(out, String(k), v);
          }
          ws();
          if (s[p] === ',') { p++; continue; }
          if (s[p] === close) { p++; return out; }
          fail(`Expected a comma or ${close} here.`, at);
        }
      }
      if (c === '"' || c === "'") return quoted();
      let q = p;
      while (q < s.length && !/[,\]}]/.test(s[q]) && !(s[q] === ':' && /[\s,\]}]/.test(s[q + 1] ?? ' '))) q++;
      const t = s.slice(p, q).trim(); p = q;
      if (t[0] === '*') return alias(t, at);
      return typed(t, '', at);
    };
    const v = val(); ws();
    if (p < s.length) fail('There is text after the closing bracket.', at);
    return v;
  };
  const depth = (s) => {
    let d = 0, q = '';
    for (let k = 0; k < s.length; k++) {
      const c = s[k];
      if (q) { if (c === '\\' && q === '"') k++; else if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '[' || c === '{') d++; else if (c === ']' || c === '}') d--;
    }
    return d;
  };
  // inline reads a value that starts on line i after "key:" or "- " (raw: the text, comment included). min: continuation lines must be indented more than this.
  const inline = (raw, min, tag) => {
    const at = i, t = raw.trim();
    if (t[0] === '"' || t[0] === "'") {
      const q = t[0], parts = [t.slice(1)];
      const closeAt = (s) => { for (let k = 0; k < s.length; k++) { if (q === '"' && s[k] === '\\') k++; else if (s[k] === q) { if (q === "'" && s[k + 1] === "'") k++; else return k; } } return -1; };
      let end = closeAt(parts[0]);
      while (end < 0) {
        if (++i >= L.length) fail('This quoted string is never closed.', at);
        parts.push(L[i].trim()); end = closeAt(parts.at(-1));
      }
      const last = parts.pop(); parts.push(last.slice(0, end));
      if (clean(last.slice(end + 1)).trim()) fail('There is text after the closing quote.', i);
      i++;
      let body = parts.length > 1 ? foldLines(parts) : parts[0];
      body = q === '"' ? yamlDq(body, (m) => fail(m, at)) : body.replace(/''/g, "'");
      return body;
    }
    let s = clean(raw).trim();
    if (s[0] === '[' || s[0] === '{') {
      while (depth(s) > 0) { if (++i >= L.length) fail(`This ${s[0]} is never closed.`, at); s += ' ' + clean(L[i]).trim(); }
      i++;
      return flow(s, at);
    }
    if (s[0] === '*') { i++; return alias(s, at); }
    if (s[0] === '|' || s[0] === '>') return block(s, min);
    if (/^[@`]/.test(s)) fail(`A value can't start with ${s[0]}. Put it in quotes.`, at);
    const lines = [s];
    let end = i + 1; // the next unread line
    for (let k = i + 1; k < L.length; k++) {
      const l = L[k];
      if (!l.trim()) continue; // blank lines count only if more text follows
      if (ind(l) <= min || /^\s*#/.test(l) || marker(l)) break;
      if (keyAt(l.trim())) fail('This key is indented under a value that is already set on the line above. Move the value to its own lines, or outdent this key.', k);
      for (let b = end; b < k; b++) lines.push('');
      lines.push(clean(l).trim()); end = k + 1;
    }
    i = end;
    return lines.length > 1 ? foldLines(lines) : typed(s, tag, at);
  };
  // block reads | and > strings: the header is on line i, the text on the lines below, indented more than n.
  const block = (head, n) => {
    const at = i, m = /^([|>])([+-]?)([1-9]?)([+-]?)$/.exec(head);
    if (!m) fail(`"${head}" is not a block string header. Use |, |-, >, or >-.`, at);
    const chomp = m[2] || m[4], lines = [];
    let ci = m[3] ? n + Number(m[3]) : 0, end = at + 1;
    for (let k = at + 1; k < L.length; k++) {
      const l = L[k];
      if (!l.trim()) { lines.push(''); continue; }
      if (!ci) { ci = ind(l); if (ci <= n) break; }
      if (ind(l) < ci) break;
      lines.push(l.slice(ci)); end = k + 1;
    }
    let tail = 0;
    while (lines.length && lines.at(-1) === '') { lines.pop(); tail++; }
    i = end; // trailing blank lines are left for skip()
    const text = m[1] === '|' ? lines.join('\n') : lines.reduce((a, l, k) => {
      if (k === 0) return l;
      if (l === '') return a + '\n';
      const prev = lines[k - 1];
      if (prev === '') return a + (/^\s/.test(l) ? '\n' : '') + l;
      return a + (/^\s/.test(l) || /^\s/.test(prev) ? '\n' : ' ') + l;
    }, '');
    if (!lines.length) return '';
    return chomp === '-' ? text : chomp === '+' ? text + '\n'.repeat(1 + tail) : text + '\n';
  };
  const seq = (n) => {
    const arr = [];
    for (;;) {
      skip();
      if (i >= L.length || marker(L[i])) break;
      const k = ind(L[i]);
      if (k < n) break;
      if (k > n) fail('This line is indented more than the list item above it.');
      const t = L[i].slice(n);
      if (!/^-(\s|$)/.test(t)) break;
      const rest = t.slice(1);
      if (blank(rest)) { i++; arr.push(node(n)); continue; }
      const col = n + 1 + ind(rest);
      L[i] = ' '.repeat(col) + rest.trimStart();
      arr.push(nodeAt(col, n));
    }
    return arr;
  };
  const map = (n) => {
    const obj = {}, merges = [];
    for (;;) {
      skip();
      if (i >= L.length || marker(L[i])) break;
      const k = ind(L[i]);
      if (k < n) break;
      if (k > n) fail('This line is indented more than the key above it.');
      const t = L[i].slice(n);
      const m = keyAt(t);
      if (!m) {
        if (/^-(\s|$)/.test(t)) fail('A list item sits at the same level as the keys around it. Indent it under its key.');
        if (/^\t/.test(L[i].slice(k)) || /^ *\t/.test(L[i])) fail('YAML does not allow tabs for indentation. Use spaces.');
        fail(`Expected "key: value" here${/:\S/.test(t) ? '. A colon needs a space after it.' : '.'}`);
      }
      const p = props(clean(t.slice(m.len)).trim()), kl = i + 1;
      let v;
      if (!p.rest) {
        i++; skip();
        v = i < L.length && !marker(L[i]) && ind(L[i]) === n && /^-(\s|$)/.test(L[i].slice(n)) ? seq(n) : node(n);
      } else v = inline(t.slice(m.len).replace(/^\s*((&|!)\S*\s+)*/, ''), n, p.tag);
      v = withProps(p, v);
      if (m.key === '<<' && v && typeof v === 'object') merges.push(...(Array.isArray(v) ? v : [v]));
      else {
        if (Object.hasOwn(obj, m.key)) warnings.push({ line: kl, msg: `The key "${m.key}" appears twice in the same map; the last value wins.` });
        setKey(obj, m.key, v);
      }
    }
    for (const src of merges) for (const [k, v] of Object.entries(src)) if (!Object.hasOwn(obj, k)) setKey(obj, k, v);
    return obj;
  };
  // at: the node that starts at column col of line i (inside a list item or at the top). parent: the indent of its parent.
  const nodeAt = (col, parent) => {
    const t = L[i].slice(col);
    if (/^-(\s|$)/.test(t)) return seq(col);
    if (/^[&!]/.test(t)) {
      const p = props(clean(t).trim());
      if (!p.rest) { i++; return withProps(p, node(parent)); }
      if (keyAt(p.rest)) { L[i] = ' '.repeat(col) + p.rest; return withProps(p, map(col)); }
      return withProps(p, inline(t.replace(/^((&|!)\S*\s+)*/, ''), parent, p.tag));
    }
    if (keyAt(t)) return map(col);
    return inline(t, parent, '');
  };
  const node = (parent) => {
    skip();
    if (i >= L.length || marker(L[i])) return null;
    const n = ind(L[i]);
    if (n <= parent) return null;
    if (/^ *\t/.test(L[i])) fail('YAML does not allow tabs for indentation. Use spaces.');
    return nodeAt(n, parent);
  };
  try {
    const docs = [];
    for (;;) {
      skip();
      while (i < L.length && /^%/.test(L[i])) { i++; skip(); }
      if (i >= L.length) break;
      if (/^---(\s|$)/.test(L[i])) {
        const rest = L[i].slice(3).trim();
        if (rest && rest[0] !== '#') L[i] = rest; else i++;
      } else if (docs.length) fail('Expected --- before the next document.');
      const top = i, doc = node(-1);
      if (typeof doc === 'string' && /^[\w.-]+:\S/.test(doc)) warnings.push({ line: top + 1, msg: 'This whole document is read as one piece of text. If you meant a key, put a space after the colon.' });
      docs.push(doc);
      skip();
      if (i < L.length && /^\.\.\.(\s|$)/.test(L[i])) i++;
      else if (i < L.length && !/^---(\s|$)/.test(L[i])) fail(ind(L[i]) ? 'This line is indented, but nothing above it opens a block here.' : 'Expected "key: value" here, at the same level as the lines above.');
    }
    return { value: docs.length > 1 ? docs : docs[0] ?? null, docs: docs.length, warnings };
  } catch (e) {
    if (!e.yamlLine) throw e;
    return { error: e.message, line: e.yamlLine };
  }
}
// yamlDump writes JSON data as block YAML. Text that YAML (1.2 or 1.1) would read as something else is quoted.
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const yRisky = (s) => s === '' || /^[\s?:,[\]{}#&*!|>'"%@`]|^-(\s|$)|\s$|:\s|:$|\s#|^(---|\.\.\.)|[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u2028\u2029\ufeff]/.test(s);
const yTyped = (s) => yamlScalar(s) !== s || !!yaml11(s) || /^[-+]?\.(inf|Inf|INF)$|^\.(nan|NaN|NAN)$|^\d{4}-\d\d-\d\d/.test(s) || /^[-+]?0[0-7]+$/.test(s);
export function yamlDump(v, indent = 2) {
  const out = [], sp = (n) => ' '.repeat(n);
  const empty = (x) => (Array.isArray(x) ? !x.length : isObj(x) && !Object.keys(x).length);
  const leaf = (x) => (!Array.isArray(x) && !isObj(x)) || empty(x);
  const str = (s, col) => {
    if (s.includes('\n') && !/^[ \t]/.test(s) && !/[\r\u0000-\u0008\u000b-\u001f\u007f\ufeff]/.test(s) && /\S/.test(s)) {
      const trail = /\n+$/.exec(s)?.[0].length ?? 0;
      const body = s.replace(/\n+$/, '').split('\n').map((l) => (l ? sp(col) + l : ''));
      return '|' + (trail === 0 ? '-' : trail > 1 ? '+' : '') + '\n' + body.join('\n') + (trail > 1 ? '\n'.repeat(trail - 1) : '');
    }
    return yRisky(s) || yTyped(s) || s.includes('\n') ? JSON.stringify(s) : s;
  };
  const leafText = (x, col) => (Array.isArray(x) ? '[]' : isObj(x) ? '{}' : x === null || x === undefined ? 'null' : typeof x === 'string' ? str(x, col) : String(x));
  const keyText = (k) => (yRisky(k) || k.includes('\n') || /^(null|~|true|false)$/i.test(k) ? JSON.stringify(k) : k);
  const write = (x, col, first) => {
    let lead = first ?? sp(col);
    const list = Array.isArray(x);
    for (const [k, y] of list ? x.map((y) => ['-', y]) : Object.entries(x).map(([k, y]) => [keyText(k) + ':', y])) {
      if (leaf(y)) out.push(`${lead}${k} ${leafText(y, col + indent)}`);
      else if (list) write(y, col + indent, lead + '-' + sp(indent - 1));
      else { out.push(lead + k); write(y, col + indent); }
      lead = sp(col);
    }
  };
  if (leaf(v)) return leafText(v, indent) + '\n';
  write(v, 0);
  return out.join('\n') + '\n';
}

// ---- Subnets ----
const V4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
export const ip4Int = (s) => (V4.test(s) ? s.split('.').reduce((a, o) => a * 256 + Number(o), 0) : null);
export const ip4Text = (n) => [24, 16, 8, 0].map((b) => Math.floor(n / 2 ** b) % 256).join('.');
export function ip6Big(s) {
  s = s.trim().replace(/%.*$/, ''); // a zone such as %eth0 is not part of the address
  let tail = [];
  const v4 = /:((\d+\.){3}\d+)$/.exec(s);
  if (v4) { const n = ip4Int(v4[1]); if (n === null) return null; tail = [(n >>> 16).toString(16), (n & 0xffff).toString(16)]; s = s.slice(0, -v4[1].length) + '0:0'; }
  if (!/^[0-9a-fA-F:]+$/.test(s) || (s.match(/::/g) || []).length > 1 || /:::/.test(s)) return null;
  let parts;
  if (s.includes('::')) {
    const [a, b] = s.split('::');
    const left = a ? a.split(':') : [], right = b ? b.split(':') : [];
    const fill = 8 - left.length - right.length;
    if (fill < 1) return null;
    parts = [...left, ...Array(fill).fill('0'), ...right];
  } else parts = s.split(':');
  if (parts.length !== 8 || parts.some((p) => !/^[0-9a-fA-F]{1,4}$/.test(p))) return null;
  if (tail.length) parts.splice(6, 2, ...tail);
  return parts.reduce((a, p) => (a << 16n) | BigInt(parseInt(p, 16)), 0n);
}
export function ip6Text(n, full = false) {
  const g = Array.from({ length: 8 }, (_, k) => Number((n >> BigInt(112 - 16 * k)) & 0xffffn));
  if (full) return g.map((x) => x.toString(16).padStart(4, '0')).join(':');
  let best = -1, len = 1; // RFC 5952: the longest run of two or more zero groups becomes ::
  for (let k = 0; k < 8;) { if (g[k]) { k++; continue; } let e = k; while (e < 8 && !g[e]) e++; if (e - k > len) { best = k; len = e - k; } k = e; }
  const hex = g.map((x) => x.toString(16));
  if (best < 0) return hex.join(':');
  return hex.slice(0, best).join(':') + '::' + hex.slice(best + len).join(':');
}
const v4Kind = (n) => {
  const inR = (base, bits) => Math.floor(n / 2 ** (32 - bits)) === Math.floor(ip4Int(base) / 2 ** (32 - bits));
  return [['0.0.0.0', 8, 'This network (not routable)'], ['10.0.0.0', 8, 'Private (RFC 1918)'], ['100.64.0.0', 10, 'Carrier-grade NAT (RFC 6598)'], ['127.0.0.0', 8, 'Loopback'],
    ['169.254.0.0', 16, 'Link-local (no DHCP answer)'], ['172.16.0.0', 12, 'Private (RFC 1918)'], ['192.0.2.0', 24, 'Documentation (TEST-NET-1)'], ['192.168.0.0', 16, 'Private (RFC 1918)'],
    ['198.18.0.0', 15, 'Benchmark testing'], ['198.51.100.0', 24, 'Documentation (TEST-NET-2)'], ['203.0.113.0', 24, 'Documentation (TEST-NET-3)'], ['224.0.0.0', 4, 'Multicast'],
    ['255.255.255.255', 32, 'Broadcast'], ['240.0.0.0', 4, 'Reserved']].find(([b, bits]) => inR(b, bits))?.[2] ?? 'Public';
};
const v6Kind = (n) => {
  const top = (bits) => n >> BigInt(128 - bits);
  if (n === 0n) return 'Unspecified';
  if (n === 1n) return 'Loopback';
  if (top(96) === 0xffffn) return 'IPv4-mapped';
  if (top(32) === 0x20010db8n) return 'Documentation';
  if (top(10) === 0x3fan) return 'Link-local';
  if (top(7) === 0x7en) return 'Unique local (private)';
  if (top(8) === 0xffn) return 'Multicast';
  if (top(3) === 1n) return 'Global unicast (public)';
  return 'Reserved';
};
const plural = (n, w) => `${n.toLocaleString('en-US')} ${w}${n === 1 || n === 1n ? '' : 's'}`;
// subnetParse reads "10.0.0.7/24", "10.0.0.7 255.255.255.0", "2001:db8::1/48" or a bare address.
export function subnetParse(text) {
  const t = text.trim();
  let m = /^([\d.]+)\s*(?:\/\s*(\d{1,2})|\s+([\d.]+))?$/.exec(t);
  if (m) {
    const ip = ip4Int(m[1]);
    if (ip === null) return { error: `${m[1]} is not an IPv4 address. Each of the four parts is 0 to 255.` };
    let p = 32;
    if (m[2] != null) { p = Number(m[2]); if (p > 32) return { error: 'An IPv4 prefix is /0 to /32.' }; }
    if (m[3] != null) {
      const mask = ip4Int(m[3]);
      if (mask === null) return { error: `${m[3]} is not a netmask.` };
      const b = mask.toString(2).padStart(32, '0');
      if (/01/.test(b)) {
        const inv = (2 ** 32 - 1 - mask).toString(2).padStart(32, '0'); // a wildcard mask such as 0.0.0.255
        if (/01/.test(inv)) return { error: `${m[3]} is not a valid netmask: its 1s must all come first, like 255.255.255.0.` };
        p = inv.indexOf('0') < 0 ? 0 : inv.lastIndexOf('1') + 1;
      } else p = b.indexOf('0') < 0 ? 32 : b.indexOf('0');
    }
    return { v: 4, ip, p };
  }
  m = /^([0-9a-fA-F:.]+(?:%\S+)?)\s*(?:\/\s*(\d{1,3}))?$/.exec(t);
  if (m && m[1].includes(':')) {
    const ip = ip6Big(m[1]);
    if (ip === null) return { error: `${m[1]} is not an IPv6 address.` };
    const p = m[2] == null ? 128 : Number(m[2]);
    if (p > 128) return { error: 'An IPv6 prefix is /0 to /128.' };
    return { v: 6, ip, p };
  }
  return { error: 'Type an address with a prefix, such as 192.168.1.10/24 or 2001:db8::/48.' };
}
export function subnetInfo(text) {
  const r = subnetParse(text);
  if (r.error) return r;
  if (r.v === 4) {
    const size = 2 ** (32 - r.p), net = Math.floor(r.ip / size) * size, last = net + size - 1;
    const mask = 2 ** 32 - size, hosts = r.p >= 31 ? size : size - 2;
    const first = r.p >= 31 ? net : net + 1, lastHost = r.p >= 31 ? last : last - 1;
    const bin = (n) => n.toString(2).padStart(32, '0').replace(/(.{8})(?!$)/g, '$1.');
    return {
      ...r, net, last, size, kind: v4Kind(r.ip), bits: r.ip.toString(2).padStart(32, '0'),
      rows: [
        ['Network', `${ip4Text(net)}/${r.p}`], ['Netmask', ip4Text(mask)], ['Wildcard mask', ip4Text(size - 1), 'for ACLs and OSPF'],
        ['First host', ip4Text(first)], ['Last host', ip4Text(lastHost)], ['Broadcast', r.p >= 31 ? 'none' : ip4Text(last)],
        ['Usable hosts', hosts.toLocaleString('en-US'), r.p === 31 ? 'point-to-point link (RFC 3021)' : r.p === 32 ? 'a single address' : ''],
        ['Total addresses', size.toLocaleString('en-US')], ['Type', v4Kind(r.ip)],
        ['Binary', bin(r.ip)], ['Mask in binary', bin(mask)], ['Hex', '0x' + r.ip.toString(16).padStart(8, '0')], ['As a number', String(r.ip)],
        ['Reverse DNS', ip4Text(r.ip).split('.').reverse().join('.') + '.in-addr.arpa'],
      ],
    };
  }
  const host = 128n - BigInt(r.p), size = 1n << host, net = (r.ip >> host) << host, last = net + size - 1n;
  const nib = ip6Text(r.ip, true).replace(/:/g, '').split('').reverse().join('.');
  return {
    ...r, net, last, size, kind: v6Kind(r.ip), bits: r.ip.toString(2).padStart(128, '0'),
    rows: [
      ['Network', `${ip6Text(net)}/${r.p}`], ['Address, short', ip6Text(r.ip)], ['Address, full', ip6Text(r.ip, true)],
      ['First address', ip6Text(net)], ['Last address', ip6Text(last)],
      ['Total addresses', host > 64n ? `2^${host}` : size.toLocaleString('en-US'), host > 64n ? `${plural(1n << (host - 64n), '/64 network')}` : host === 64n ? 'one /64, the usual size for a LAN' : ''],
      ['Type', v6Kind(r.ip)], ['Reverse DNS', nib + '.ip6.arpa'],
    ],
  };
}
// subnetSplit lists the networks of size /to inside the network (at most `max`).
export function subnetSplit(info, to, max = 256) {
  const bits = info.v === 4 ? 32 : 128;
  if (to <= info.p || to > bits) return { list: [], count: 0 };
  if (info.v === 4) {
    const step = 2 ** (32 - to), count = 2 ** (to - info.p);
    const list = Array.from({ length: Math.min(count, max) }, (_, k) => info.net + k * step).map((n) => [`${ip4Text(n)}/${to}`, `${ip4Text(n)} – ${ip4Text(n + step - 1)}`]);
    return { list, count };
  }
  const step = 1n << BigInt(128 - to), count = 1n << BigInt(to - info.p);
  const n = count < BigInt(max) ? Number(count) : max;
  const list = Array.from({ length: n }, (_, k) => info.net + BigInt(k) * step).map((x) => [`${ip6Text(x)}/${to}`, `${ip6Text(x)} – ${ip6Text(x + step - 1n)}`]);
  return { list, count };
}

// ---- chmod ----
export function chmodParse(text) {
  const t = text.trim().replace(/^chmod\s+/, '').split(/\s+/)[0] ?? '';
  if (/^0?[0-7]{3,4}$/.test(t)) return parseInt(t, 8) & 0o7777;
  const m = /^[-dlcbps]?([r-][w-][xsS-])([r-][w-][xsS-])([r-][w-][xtT-])[.+@]?$/.exec(t);
  if (!m) return null;
  let mode = 0;
  m.slice(1).forEach((p, k) => {
    const sh = 6 - 3 * k;
    if (p[0] === 'r') mode |= 4 << sh;
    if (p[1] === 'w') mode |= 2 << sh;
    if (/[xst]/.test(p[2])) mode |= 1 << sh;
    if (/[sStT]/.test(p[2])) mode |= [0o4000, 0o2000, 0o1000][k];
  });
  return mode;
}
const RWX = ['read', 'write', 'run'];
export function chmodInfo(mode) {
  const part = (k) => (mode >> (6 - 3 * k)) & 7;
  const sym = [0, 1, 2].map((k) => {
    const p = part(k), sp = mode & [0o4000, 0o2000, 0o1000][k], x = p & 1;
    return (p & 4 ? 'r' : '-') + (p & 2 ? 'w' : '-') + (sp ? (k === 2 ? (x ? 't' : 'T') : (x ? 's' : 'S')) : x ? 'x' : '-');
  }).join('');
  const can = (p) => { const w = RWX.filter((_, b) => p & (4 >> b)); return w.length ? 'can ' + w.join(w.length > 2 ? ', ' : ' and ').replace(/, (\w+)$/, ' and $1') : 'has no access'; };
  const who = ['Owner', 'Group', 'Others'];
  const u = (p) => ['', 'x', 'w', 'wx', 'r', 'rx', 'rw', 'rwx'][p];
  const special = (mode >> 9) & 7, oct = (special ? String(special) : '') + [0, 1, 2].map(part).join('');
  const warnings = [];
  if (part(2) & 2) warnings.push('Anyone on the machine can change this file. Use 755 or 644 unless you really need that.');
  if (mode & 0o4000) warnings.push('setuid: the file runs with its owner\'s rights. Only use this on trusted programs.');
  if (mode & 0o2000) warnings.push('setgid: the file runs with its group\'s rights (on a folder, new files take the folder\'s group).');
  if (mode & 0o1000) warnings.push('Sticky bit: in a shared folder like /tmp, only a file\'s owner can delete it.');
  if ((mode & 0o4000 || mode & 0o2000) && !(mode & 0o111)) warnings.push('setuid or setgid without x does nothing (ls shows a capital S).');
  return {
    octal: oct, symbolic: sym,
    words: [0, 1, 2].map((k) => `${who[k]} ${k === 2 ? can(part(k)).replace('has no', 'have no') : can(part(k))}.`).join(' '),
    ugo: [0, 1, 2].map((k) => `${'ugo'[k]}=${u(part(k))}`).join(',') + (mode & 0o4000 ? ',u+s' : '') + (mode & 0o2000 ? ',g+s' : '') + (mode & 0o1000 ? ',+t' : ''),
    warnings,
  };
}

// ---- HTML entities ----
const HTML_NAMED = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
// htmlEncode escapes the five characters that matter in HTML; nonAscii also writes every other character as &#x…;.
export const htmlEncode = (s, nonAscii = false) => {
  const out = s.replace(/[&<>"']/g, (c) => HTML_NAMED[c]);
  return nonAscii ? out.replace(/[^\x00-\x7f]/gu, (c) => `&#x${c.codePointAt(0).toString(16).toUpperCase()};`) : out;
};
export const htmlEntityCount = (s) => (s.match(/&(#\d+|#x[0-9a-f]+|[a-z][a-z0-9]*);/gi) || []).length;
export const HTML_COMMON = [['&amp;', '&', 'ampersand'], ['&lt;', '<', 'less than'], ['&gt;', '>', 'greater than'], ['&quot;', '"', 'double quote'], ['&#39;', "'", 'apostrophe (&apos; in HTML5)'],
  ['&nbsp;', '\u00a0', 'no-break space'], ['&copy;', '©', 'copyright'], ['&reg;', '®', 'registered'], ['&trade;', '™', 'trademark'], ['&euro;', '€', 'euro'], ['&pound;', '£', 'pound'],
  ['&yen;', '¥', 'yen'], ['&mdash;', '—', 'em dash'], ['&ndash;', '–', 'en dash'], ['&hellip;', '…', 'ellipsis'], ['&laquo;', '«', 'left angle quote'], ['&raquo;', '»', 'right angle quote'],
  ['&deg;', '°', 'degree'], ['&times;', '×', 'multiply'], ['&divide;', '÷', 'divide'], ['&rarr;', '→', 'right arrow'], ['&larr;', '←', 'left arrow'], ['&check;', '✓', 'check mark'], ['&zwnj;', '\u200c', 'zero-width non-joiner']];

// ---- String escape ----
// One escaped form per row. JSON's escapes also work in JavaScript, Java, C#, Go and Python strings.
export const ESCAPES = {
  json: ['JSON, JS, Java, Go, C#', (s) => JSON.stringify(s)],
  template: ['JS template literal', (s) => '`' + s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${') + '`'],
  sql: ['SQL, PowerShell', (s) => `'${s.replace(/'/g, "''")}'`],
  shell: ['Shell (bash, zsh)', (s) => (/^[\w@%+=:,./-]+$/.test(s) ? s : `'${s.replace(/'/g, "'\\''")}'`)],
  regex: ['Regex, as plain text', (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')],
  csv: ['CSV field', (s) => `"${s.replace(/"/g, '""')}"`],
};
export function unescapeString(s, kind) {
  const t = s.trim();
  const strip = (q) => (t.length > 1 && t[0] === t.at(-1) && q.includes(t[0]) ? t.slice(1, -1) : t);
  if (kind === 'sql') return { out: strip("'").replace(/''/g, "'") };
  if (kind === 'csv') return { out: strip('"').replace(/""/g, '"') };
  if (kind === 'shell') {
    let out = '', k = 0;
    for (; k < t.length; k++) {
      const c = t[k];
      if (c === "'") { const e = t.indexOf("'", k + 1); if (e < 0) return { error: 'A single quote is never closed.' }; out += t.slice(k + 1, e); k = e; } else if (c === '"') {
        let e = k + 1;
        for (; e < t.length && t[e] !== '"'; e++) if (t[e] === '\\' && /["\\$`\n]/.test(t[e + 1])) { out += t[++e]; } else out += t[e];
        if (e >= t.length) return { error: 'A double quote is never closed.' };
        k = e;
      } else if (c === '\\') out += t[++k] ?? ''; else out += c;
    }
    return { out };
  }
  if (kind === 'regex') return { out: t.replace(/\\(.)/g, '$1') };
  // json / JavaScript: quotes are optional.
  const body = strip('"\'`');
  let out = '';
  for (let k = 0; k < body.length; k++) {
    if (body[k] !== '\\') { out += body[k]; continue; }
    const c = body[++k];
    const map = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0' };
    if (c in map && !(c === '0' && /\d/.test(body[k + 1] ?? ''))) out += map[c];
    else if (c === 'x' && /^[0-9a-fA-F]{2}$/.test(body.slice(k + 1, k + 3))) { out += String.fromCharCode(parseInt(body.slice(k + 1, k + 3), 16)); k += 2; } else if (c === 'u' && body[k + 1] === '{') {
      const e = body.indexOf('}', k);
      const cp = parseInt(body.slice(k + 2, e), 16);
      if (e < 0 || !(cp <= 0x10ffff)) return { error: `"\\u${body.slice(k + 1, k + 9)}" is not a valid escape.` };
      out += String.fromCodePoint(cp); k = e;
    } else if (c === 'u') {
      const hex = body.slice(k + 1, k + 5);
      if (!/^[0-9a-fA-F]{4}$/.test(hex)) return { error: `"\\u${hex}" needs four hex digits.` };
      out += String.fromCharCode(parseInt(hex, 16)); k += 4;
    } else if (c === '\n') { /* a line continuation */ } else if (c === undefined) return { error: 'The text ends with a lone backslash.' };
    else out += c;
  }
  return { out };
}

// ---- HTTP status codes ----
// Codes from the IANA registry (RFC 9110 and others), described in our own words. c: cacheable by default (RFC 9110 15.1).
export const HTTP_STATUS = [
  [100, 'Continue', 'The server got the request headers. The client can send the body now.'],
  [101, 'Switching Protocols', 'The server is changing protocol as asked, for example to WebSocket.'],
  [102, 'Processing', 'WebDAV: the request is still being worked on. Nothing has gone wrong yet.'],
  [103, 'Early Hints', 'Sent before the final answer so the browser can start loading the linked files early.'],
  [200, 'OK', 'It worked. The body holds the result.', 'c'],
  [201, 'Created', 'A new resource was made. The Location header usually points to it.'],
  [202, 'Accepted', 'The request was queued and will be handled later. It may still fail.'],
  [203, 'Non-Authoritative Information', 'It worked, but a proxy changed the response on the way.', 'c'],
  [204, 'No Content', 'It worked and there is nothing to send back. Common for DELETE and PUT.', 'c'],
  [205, 'Reset Content', 'It worked. The client should clear the form or view it sent from.'],
  [206, 'Partial Content', 'Here is the part of the file you asked for with a Range header. Used to resume downloads and stream video.', 'c'],
  [207, 'Multi-Status', 'WebDAV: the body lists a separate status for each of several items.'],
  [208, 'Already Reported', 'WebDAV: this item was listed earlier in the same reply.'],
  [226, 'IM Used', 'The response is a delta applied to the current version (rarely used).'],
  [300, 'Multiple Choices', 'There is more than one version to pick from.', 'c'],
  [301, 'Moved Permanently', 'The resource has a new URL for good. Browsers and search engines update links. Clients may switch POST to GET.', 'c'],
  [302, 'Found', 'The resource is at another URL for now. Clients may switch POST to GET; use 307 to stop that.'],
  [303, 'See Other', 'Go to another URL with GET. Sent after a form POST so a refresh does not post again.'],
  [304, 'Not Modified', 'Your cached copy is still current (after If-None-Match or If-Modified-Since). No body is sent.'],
  [307, 'Temporary Redirect', 'Like 302, but the client must repeat the same method and body at the new URL.'],
  [308, 'Permanent Redirect', 'Like 301, but the client must repeat the same method and body at the new URL.', 'c'],
  [400, 'Bad Request', 'The server can\'t read the request: bad syntax, a broken JSON body, or a missing field.'],
  [401, 'Unauthorized', 'You need to log in, or your token is missing or expired. The WWW-Authenticate header says how.'],
  [402, 'Payment Required', 'Reserved. Some APIs use it when a plan has run out or a payment failed.'],
  [403, 'Forbidden', 'The server knows who you are, but you are not allowed to do this. Logging in again will not help.'],
  [404, 'Not Found', 'Nothing lives at this URL. Also used to hide something you may not see.', 'c'],
  [405, 'Method Not Allowed', 'The URL exists but does not accept this method, such as POST on a read-only page. The Allow header lists what works.', 'c'],
  [406, 'Not Acceptable', 'The server can\'t send any of the formats your Accept headers ask for.'],
  [407, 'Proxy Authentication Required', 'Like 401, but you must log in to a proxy between you and the server.'],
  [408, 'Request Timeout', 'The client took too long to send the request. It may try again.'],
  [409, 'Conflict', 'The request clashes with the current state, such as an edit on an old version or a name already taken.'],
  [410, 'Gone', 'It was here and was removed on purpose, for good. Search engines drop it faster than a 404.', 'c'],
  [411, 'Length Required', 'Send a Content-Length header.'],
  [412, 'Precondition Failed', 'An If-Match or If-Unmodified-Since header did not hold, so nothing was changed.'],
  [413, 'Content Too Large', 'The request body is bigger than the server accepts. Was "Payload Too Large".'],
  [414, 'URI Too Long', 'The URL is longer than the server accepts. Put the data in a POST body.', 'c'],
  [415, 'Unsupported Media Type', 'The server does not take the body\'s format. Check the Content-Type header.'],
  [416, 'Range Not Satisfiable', 'The Range asked for lies outside the file.'],
  [417, 'Expectation Failed', 'The server can\'t meet the Expect header (usually Expect: 100-continue).'],
  [418, "I'm a teapot", 'An April Fools\' joke from RFC 2324, kept as a reserved code. Some sites send it to bots.'],
  [421, 'Misdirected Request', 'The request reached a server that can\'t answer for this host, often after HTTP/2 connection reuse.'],
  [422, 'Unprocessable Content', 'The request is well formed but the data fails validation, such as an email field that is not an email.'],
  [423, 'Locked', 'WebDAV: the resource is locked.'],
  [424, 'Failed Dependency', 'WebDAV: this failed because an earlier step it depends on failed.'],
  [425, 'Too Early', 'The server won\'t risk handling a request that might be replayed (TLS early data).'],
  [426, 'Upgrade Required', 'Switch to another protocol, named in the Upgrade header, and try again.'],
  [428, 'Precondition Required', 'The server wants a conditional request (If-Match) to avoid lost updates.'],
  [429, 'Too Many Requests', 'Rate limited. Wait, then try again; the Retry-After header says how long.'],
  [431, 'Request Header Fields Too Large', 'The headers are too big, often because of too many or too large cookies.'],
  [451, 'Unavailable For Legal Reasons', 'Blocked for a legal reason, such as a court order. The number is a nod to Fahrenheit 451.'],
  [500, 'Internal Server Error', 'Something broke on the server. It is not your fault; the server logs say more.'],
  [501, 'Not Implemented', 'The server does not support this method at all.', 'c'],
  [502, 'Bad Gateway', 'A proxy or load balancer got a bad answer from the server behind it. Often the app crashed or is restarting.'],
  [503, 'Service Unavailable', 'The server is overloaded or down for maintenance. Retry-After may say when to try again.'],
  [504, 'Gateway Timeout', 'A proxy waited too long for the server behind it. The app is slow or stuck.'],
  [505, 'HTTP Version Not Supported', 'The server does not support this HTTP version.'],
  [506, 'Variant Also Negotiates', 'The server is set up wrong: content negotiation loops on itself.'],
  [507, 'Insufficient Storage', 'WebDAV: the server is out of space for this request.'],
  [508, 'Loop Detected', 'WebDAV: the server found an endless loop while handling the request.'],
  [510, 'Not Extended', 'More extensions are needed to handle the request (obsolete).'],
  [511, 'Network Authentication Required', 'Log in to the network first, as on hotel or airport Wi-Fi.'],
];
export const HTTP_CLASS = { 1: 'Informational', 2: 'Success', 3: 'Redirect', 4: 'Client error', 5: 'Server error' };
export function httpFind(q) {
  const t = q.trim().toLowerCase();
  if (!t) return HTTP_STATUS;
  if (/^[1-5](\d{0,2}|xx)$/.test(t)) return HTTP_STATUS.filter(([c]) => String(c).startsWith(t.replace('xx', '')));
  const words = t.split(/\s+/);
  return HTTP_STATUS.filter(([c, n, d]) => words.every((w) => `${c} ${n} ${d}`.toLowerCase().includes(w)));
}

// ---- v5.2 tools: JSONPath, JSON Schema, Docker Compose, .env, TOML, XML, logs ----
// own: sets a key as an own property, so a key named __proto__ stays plain data.
const own = (o, k, v) => Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });
const jKind = (x) => (x === null ? 'null' : Array.isArray(x) ? 'array' : typeof x === 'bigint' ? 'integer' : typeof x === 'number' ? (Number.isInteger(x) ? 'integer' : 'number') : typeof x);
// pathText: ['a', 0, 'b c'] -> $.a[0]['b c']
export const pathText = (p) => '$' + p.map((k) => (typeof k === 'number' ? `[${k}]` : /^[A-Za-z_$][\w$]*$/.test(k) ? '.' + k : `['${k.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}']`)).join('');

// jsonPath: run a JSONPath query (RFC 9535, plus the older ?() filter form) on a value.
// Filters are parsed into small functions, never eval'd. Returns {matches: [{path, value}]} or {error}.
const NONE = Symbol('none');
export function jsonPath(root, query) {
  let q = String(query).trim();
  if (!q) return { matches: [] };
  if (q[0] !== '$') q = (q[0] === '.' || q[0] === '[' ? '$' : '$.') + q;
  let i = 1;
  const fail = (m) => { throw Object.assign(new Error(m), { jp: true }); };
  const ws = () => { while (q[i] === ' ') i++; };
  const eat = (t) => { ws(); if (q.startsWith(t, i)) { i += t.length; return true; } return false; };
  const NAME = /[A-Za-z_$\u0080-\uffff][\w$\u0080-\uffff-]*/y;
  const name = () => { NAME.lastIndex = i; const m = NAME.exec(q); if (!m) fail(`Expected a key name after "${q.slice(0, i)}".`); i = NAME.lastIndex; return m[0]; };
  const str = () => {
    const c = q[i]; let s = '', j = i + 1;
    for (; j < q.length && q[j] !== c; j++) { if (q[j] === '\\') { j++; s += { n: '\n', t: '\t' }[q[j]] ?? q[j]; } else s += q[j]; }
    if (j >= q.length) fail('A quoted name is not closed.');
    i = j + 1; return s;
  };
  const int = () => { const re = /-?\d+/y; re.lastIndex = i; const m = re.exec(q); if (!m) return null; i = re.lastIndex; return Number(m[0]); };
  const child = () => (q[i] === '*' ? (i++, { w: 1 }) : { n: name() });
  const segments = () => {
    const segs = [];
    for (;;) {
      if (q.startsWith('..', i)) { i += 2; segs.push({ d: true, s: q[i] === '[' ? (i++, sels()) : [child()] }); }
      else if (q[i] === '.') { i++; segs.push({ s: [child()] }); }
      else if (q[i] === '[') { i++; segs.push({ s: sels() }); }
      else return segs;
    }
  };
  const sels = () => {
    const list = [];
    do {
      ws();
      const c = q[i];
      if (c === "'" || c === '"') list.push({ n: str() });
      else if (c === '*') { i++; list.push({ w: 1 }); }
      else if (c === '?') { i++; list.push({ f: or() }); }
      else {
        const a = int(); ws();
        if (q[i] === ':') {
          i++; ws(); const b = int(); ws(); let st = 1;
          if (q[i] === ':') { i++; ws(); st = int() ?? 1; }
          list.push({ sl: [a, b, st] });
        } else if (a === null) fail(`Unexpected "${c ?? 'end'}" inside [ ].`);
        else list.push({ x: a });
      }
      ws();
    } while (q[i] === ',' && ++i);
    if (q[i] !== ']') fail('Expected ] to close the brackets.');
    i++;
    return list;
  };
  const regex = () => {
    ws(); let src, fl = '';
    if (q[i] === '/') {
      let j = i + 1;
      for (; j < q.length && q[j] !== '/'; j++) if (q[j] === '\\') j++;
      if (j >= q.length) fail('A /regex/ is not closed.');
      src = q.slice(i + 1, j); i = j + 1;
      const f = /[a-z]*/y; f.lastIndex = i; fl = f.exec(q)[0]; i = f.lastIndex;
    } else if (q[i] === "'" || q[i] === '"') src = str();
    else fail('Expected a /regex/ after =~.');
    try { return new RegExp(src, fl.replace(/[gy]/g, '')); } catch (e) { return fail('That regex is not valid: ' + e.message); }
  };
  const operand = () => {
    ws();
    const c = q[i];
    if (c === '@' || c === '$') { i++; const segs = segments(); return { path: true, get: (n) => run(c === '@' ? [n] : [{ v: root, p: [] }], segs) }; }
    if (c === "'" || c === '"') { const v = str(); return { get: () => [{ v }] }; }
    const re = /-?\d+(\.\d+)?([eE][+-]?\d+)?|true|false|null/y; re.lastIndex = i;
    const m = re.exec(q);
    if (!m) fail(`Unexpected "${c ?? 'end'}" in the filter.`);
    i = re.lastIndex;
    const v = JSON.parse(m[0]);
    return { get: () => [{ v }] };
  };
  const one = (l) => (l.length === 1 ? l[0].v : NONE);
  const not = () => {
    ws();
    if (q[i] === '!' && q[i + 1] !== '=') { i++; const f = not(); return (n) => !f(n); }
    if (q[i] === '(') { i++; const f = or(); if (!eat(')')) fail('Expected ) to close the brackets.'); return f; }
    const left = operand(); ws();
    const ops = /==|!=|<=|>=|<|>|=~/y; ops.lastIndex = i;
    const op = ops.exec(q)?.[0];
    if (!op) { if (!left.path) fail('Expected a test, like @.price < 10.'); return (n) => left.get(n).length > 0; }
    i += op.length;
    if (op === '=~') { const re = regex(); return (n) => { const v = one(left.get(n)); return typeof v === 'string' && re.test(v); }; }
    const right = operand();
    return (n) => jpCompare(one(left.get(n)), op, one(right.get(n)));
  };
  const and = () => { let f = not(); while (eat('&&')) { const l = f, r = not(); f = (n) => l(n) && r(n); } return f; };
  const or = () => { let f = and(); while (eat('||')) { const l = f, r = and(); f = (n) => l(n) || r(n); } return f; };
  const kids = (v) => (Array.isArray(v) ? v.map((x, k) => [k, x]) : isObj(v) ? Object.entries(v) : []);
  const pick = (n, sel, out) => {
    const v = n.v;
    if ('n' in sel) {
      if (isObj(v) && Object.hasOwn(v, sel.n)) out.push({ v: v[sel.n], p: [...n.p, sel.n] });
      else if (sel.n === 'length' && (Array.isArray(v) || typeof v === 'string')) out.push({ v: v.length, p: [...n.p, 'length'] });
    } else if (sel.w) for (const [k, x] of kids(v)) out.push({ v: x, p: [...n.p, k] });
    else if ('x' in sel) { if (Array.isArray(v)) { const k = sel.x < 0 ? v.length + sel.x : sel.x; if (k >= 0 && k < v.length) out.push({ v: v[k], p: [...n.p, k] }); } }
    else if (sel.sl) { if (Array.isArray(v)) for (const k of sliceIdx(v.length, ...sel.sl)) out.push({ v: v[k], p: [...n.p, k] }); }
    else for (const [k, x] of kids(v)) { const c = { v: x, p: [...n.p, k] }; if (sel.f(c)) out.push(c); }
  };
  const run = (nodes, segs) => {
    for (const seg of segs) {
      const out = [];
      const visit = (n) => { for (const sel of seg.s) pick(n, sel, out); if (seg.d) for (const [k, x] of kids(n.v)) visit({ v: x, p: [...n.p, k] }); };
      for (const n of nodes) visit(n);
      nodes = out;
    }
    return nodes;
  };
  try {
    const segs = segments(); ws();
    if (i < q.length) fail(`Unexpected "${q[i]}" after "${q.slice(0, i)}".`);
    return { matches: run([{ v: root, p: [] }], segs).map((n) => ({ path: pathText(n.p), value: n.v })) };
  } catch (e) {
    if (!e.jp) throw e;
    return { error: e.message };
  }
}
function sliceIdx(len, a, b, st) {
  const out = [];
  if (!st) return out;
  const norm = (x) => (x < 0 ? x + len : x);
  const clamp = (x, lo, hi) => Math.min(Math.max(x, lo), hi);
  if (st > 0) for (let k = clamp(norm(a ?? 0), 0, len), hi = clamp(norm(b ?? len), 0, len); k < hi; k += st) out.push(k);
  else for (let k = clamp(norm(a ?? len - 1), -1, len - 1), lo = clamp(b === null ? -1 : norm(b), -1, len - 1); k > lo; k += st) out.push(k);
  return out;
}
const jpSame = (a, b) => a === b || (typeof a === 'object' && typeof b === 'object' && a !== null && b !== null && jsonText(a) === jsonText(b));
function jpCompare(a, op, b) {
  if (op === '==') return jpSame(a, b);
  if (op === '!=') return !jpSame(a, b);
  const num = (x) => typeof x === 'number' || typeof x === 'bigint';
  if (!(num(a) && num(b)) && !(typeof a === 'string' && typeof b === 'string')) return (op === '<=' || op === '>=') && jpSame(a, b);
  return op === '<' ? a < b : op === '<=' ? a <= b : op === '>' ? a > b : a >= b;
}

// jsonSchemaCheck: validate a value against a JSON Schema (draft 4 to 2020-12, the keywords people use).
// Only local "#/..." refs are followed: a schema never makes the page fetch anything.
// Returns {errors: [{path, msg}], skipped: [refs not followed], unknown: [keywords it doesn't know]}.
const SCHEMA_CHECKED = new Set('$ref type enum const properties required additionalProperties patternProperties propertyNames minProperties maxProperties dependentRequired dependentSchemas dependencies items prefixItems additionalItems contains minContains maxContains minItems maxItems uniqueItems minLength maxLength pattern format minimum maximum exclusiveMinimum exclusiveMaximum multipleOf allOf anyOf oneOf not if then else'.split(' '));
const SCHEMA_NOTES = new Set('$schema $id id $defs definitions $comment $anchor $dynamicAnchor $dynamicRef $vocabulary title description default examples deprecated readOnly writeOnly nullable discriminator xml externalDocs example contentMediaType contentEncoding contentSchema unevaluatedProperties unevaluatedItems'.split(' '));
const FORMATS = {
  email: (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s),
  'date-time': (s) => /^\d{4}-\d\d-\d\d[Tt ]\d\d:\d\d:\d\d(\.\d+)?([Zz]|[+-]\d\d:\d\d)$/.test(s) && !Number.isNaN(Date.parse(s.replace(' ', 'T'))),
  date: (s) => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s),
  time: (s) => /^([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d+)?([Zz]|[+-]\d\d:\d\d)?$/.test(s),
  uri: (s) => /^[a-zA-Z][a-zA-Z\d+.-]*:\S*$/.test(s),
  'uri-reference': (s) => !/\s/.test(s),
  uuid: (s) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s),
  ipv4: (s) => ip4Int(s) !== null && /^\d+(\.\d+){3}$/.test(s),
  ipv6: (s) => s.includes(':') && ip6Big(s) !== null,
  hostname: (s) => s.length <= 253 && /^(?!-)[a-z\d-]{1,63}(?<!-)(\.(?!-)[a-z\d-]{1,63}(?<!-))*\.?$/i.test(s),
  regex: (s) => { try { new RegExp(s, 'u'); return true; } catch { return false; } },
};
export function jsonSchemaCheck(schema, value) {
  const skipped = new Set(), unknown = new Set(), regexes = new Map();
  const rx = (p) => { if (!regexes.has(p)) { try { regexes.set(p, new RegExp(p, 'u')); } catch { regexes.set(p, null); } } return regexes.get(p); };
  const resolve = (r) => {
    if (r === '#') return schema;
    if (typeof r !== 'string' || !r.startsWith('#/')) return undefined;
    let s = schema;
    for (const part of r.slice(2).split('/')) { const k = decodeURIComponent(part).replace(/~1/g, '/').replace(/~0/g, '~'); s = isObj(s) || Array.isArray(s) ? (Object.hasOwn(s, k) ? s[k] : undefined) : undefined; }
    return s;
  };
  const short = (x) => { const t = jsonText(x); return t.length > 40 ? t.slice(0, 37) + '…' : t; };
  const check = (s, v, path, depth) => {
    const errs = [];
    const add = (msg, p = path) => errs.push({ path: p, msg });
    if (s === false) { add('Nothing is allowed here (the schema is false).'); return errs; }
    if (!isObj(s)) return errs;
    if (depth > 100) { add('The schema refers to itself without end (a $ref loop).'); return errs; }
    const sub = (ss, vv, pp) => check(ss, vv, pp, depth + 1);
    const ok = (ss, vv) => !sub(ss, vv, path).length;
    for (const k of Object.keys(s)) if (!SCHEMA_CHECKED.has(k) && !SCHEMA_NOTES.has(k) && !k.startsWith('x-')) unknown.add(k);
    if (s.$ref !== undefined) { const r = resolve(s.$ref); if (r === undefined) skipped.add(String(s.$ref)); else errs.push(...sub(r, v, path)); }
    const t = jKind(v);
    if (s.type !== undefined) {
      const ts = [].concat(s.type);
      if (!ts.some((x) => x === t || (x === 'number' && t === 'integer'))) add(`Should be ${ts.join(' or ')}, but it is ${t === 'integer' ? 'a number' : t === 'array' || t === 'object' ? 'an ' + t : t === 'null' ? 'null' : 'a ' + t}.`);
    }
    if (Array.isArray(s.enum) && !s.enum.some((x) => jpSame(x, v))) add(`Should be one of ${s.enum.slice(0, 8).map(short).join(', ')}${s.enum.length > 8 ? ', …' : ''}.`);
    if (Object.hasOwn(s, 'const') && !jpSame(s.const, v)) add(`Should be ${short(s.const)}.`);
    if (t === 'string') {
      const n = [...v].length;
      if (n < s.minLength) add(`Too short: ${n} characters, at least ${s.minLength}.`);
      if (n > s.maxLength) add(`Too long: ${n} characters, at most ${s.maxLength}.`);
      if (typeof s.pattern === 'string' && rx(s.pattern) && !rx(s.pattern).test(v)) add(`Doesn't match the pattern ${s.pattern}.`);
      if (typeof s.format === 'string' && FORMATS[s.format] && !FORMATS[s.format](v)) add(`Not a valid ${s.format}.`);
    }
    if (t === 'number' || t === 'integer') {
      const n = Number(v);
      const exMin = s.exclusiveMinimum === true ? s.minimum : typeof s.exclusiveMinimum === 'number' ? s.exclusiveMinimum : undefined;
      const exMax = s.exclusiveMaximum === true ? s.maximum : typeof s.exclusiveMaximum === 'number' ? s.exclusiveMaximum : undefined;
      if (typeof s.minimum === 'number' && s.exclusiveMinimum !== true && n < s.minimum) add(`Should be ${s.minimum} or more.`);
      if (typeof s.maximum === 'number' && s.exclusiveMaximum !== true && n > s.maximum) add(`Should be ${s.maximum} or less.`);
      if (exMin !== undefined && n <= exMin) add(`Should be more than ${exMin}.`);
      if (exMax !== undefined && n >= exMax) add(`Should be less than ${exMax}.`);
      if (typeof s.multipleOf === 'number' && s.multipleOf > 0) { const r = n / s.multipleOf; if (Math.abs(r - Math.round(r)) > 1e-9) add(`Should be a multiple of ${s.multipleOf}.`); }
    }
    if (t === 'array') {
      if (v.length < s.minItems) add(`Too few items: ${v.length}, at least ${s.minItems}.`);
      if (v.length > s.maxItems) add(`Too many items: ${v.length}, at most ${s.maxItems}.`);
      if (s.uniqueItems === true) { const seen = new Map(); v.forEach((x, k) => { const key = jsonText(x); if (seen.has(key)) add(`Items ${seen.get(key)} and ${k} are the same; items must be unique.`); else seen.set(key, k); }); }
      const tuple = Array.isArray(s.prefixItems) ? s.prefixItems : Array.isArray(s.items) ? s.items : [];
      tuple.forEach((ps, k) => { if (k < v.length) errs.push(...sub(ps, v[k], [...path, k])); });
      const rest = Array.isArray(s.items) ? s.additionalItems : Array.isArray(s.prefixItems) || !Array.isArray(s.items) ? s.items : undefined;
      if (rest !== undefined) for (let k = tuple.length; k < v.length; k++) { if (rest === false) { add(`Item ${k} is not allowed; the list allows ${tuple.length} item${tuple.length === 1 ? '' : 's'}.`); break; } errs.push(...sub(rest, v[k], [...path, k])); }
      if (s.contains !== undefined) {
        const n = v.filter((x) => ok(s.contains, x)).length, min = s.minContains ?? 1;
        if (n < min) add(min === 1 ? 'No item matches "contains".' : `Only ${n} items match "contains", at least ${min}.`);
        if (n > s.maxContains) add(`${n} items match "contains", at most ${s.maxContains}.`);
      }
    }
    if (t === 'object') {
      const keys = Object.keys(v);
      if (Array.isArray(s.required)) for (const k of s.required) if (!Object.hasOwn(v, k)) add(`Missing required property "${k}".`);
      if (keys.length < s.minProperties) add(`Too few properties: ${keys.length}, at least ${s.minProperties}.`);
      if (keys.length > s.maxProperties) add(`Too many properties: ${keys.length}, at most ${s.maxProperties}.`);
      const props = isObj(s.properties) ? s.properties : {}, pats = isObj(s.patternProperties) ? Object.entries(s.patternProperties) : [];
      for (const k of keys) {
        let seen = false;
        if (Object.hasOwn(props, k)) { seen = true; errs.push(...sub(props[k], v[k], [...path, k])); }
        for (const [p, ps] of pats) if (rx(p)?.test(k)) { seen = true; errs.push(...sub(ps, v[k], [...path, k])); }
        if (!seen && s.additionalProperties !== undefined) {
          if (s.additionalProperties === false) add(`Property "${k}" is not allowed here.`);
          else errs.push(...sub(s.additionalProperties, v[k], [...path, k]));
        }
        if (s.propertyNames !== undefined) for (const e of sub(s.propertyNames, k, path)) add(`Property name "${k}": ${e.msg}`);
      }
      const deps = { ...(isObj(s.dependencies) ? s.dependencies : {}), ...(isObj(s.dependentRequired) ? s.dependentRequired : {}), ...(isObj(s.dependentSchemas) ? s.dependentSchemas : {}) };
      for (const [k, d] of Object.entries(deps)) {
        if (!Object.hasOwn(v, k)) continue;
        if (Array.isArray(d)) { for (const r of d) if (!Object.hasOwn(v, r)) add(`"${r}" is required when "${k}" is set.`); }
        else errs.push(...sub(d, v, path));
      }
    }
    if (Array.isArray(s.allOf)) for (const ss of s.allOf) errs.push(...sub(ss, v, path));
    const best = (list) => list.map((ss) => sub(ss, v, path)).sort((a, b) => a.length - b.length)[0] || [];
    if (Array.isArray(s.anyOf) && !s.anyOf.some((ss) => ok(ss, v))) { add(`Matches none of the ${s.anyOf.length} options in anyOf. The closest one says:`); errs.push(...best(s.anyOf)); }
    if (Array.isArray(s.oneOf)) {
      const n = s.oneOf.filter((ss) => ok(ss, v)).length;
      if (n === 0) { add(`Matches none of the ${s.oneOf.length} options in oneOf. The closest one says:`); errs.push(...best(s.oneOf)); }
      if (n > 1) add(`Matches ${n} of the options in oneOf; it should match exactly one.`);
    }
    if (s.not !== undefined && ok(s.not, v)) add('Matches the schema in "not", so it is not allowed.');
    if (s.if !== undefined) { const then = ok(s.if, v) ? s.then : s.else; if (then !== undefined) errs.push(...sub(then, v, path)); }
    return errs;
  };
  const errors = check(schema, value, [], 0).map((e) => ({ path: pathText(e.path), msg: e.msg }));
  return { errors, skipped: [...skipped], unknown: [...unknown] };
}
// jsonSchemaInfer: a starting schema from a sample: types, properties, and the keys every sample has as required.
export function jsonSchemaInfer(value) {
  const infer = (xs) => {
    let types = [...new Set(xs.map(jKind))];
    if (types.includes('number')) types = types.filter((t) => t !== 'integer');
    const s = { type: types.length === 1 ? types[0] : types };
    const objs = xs.filter(isObj);
    if (objs.length) {
      const props = new Map();
      for (const o of objs) for (const [k, x] of Object.entries(o)) { if (!props.has(k)) props.set(k, []); props.get(k).push(x); }
      s.properties = Object.fromEntries([...props].map(([k, v]) => [k, infer(v)]));
      const req = [...props].filter(([, v]) => v.length === objs.length).map(([k]) => k);
      if (req.length) s.required = req;
    }
    const all = xs.filter(Array.isArray).flat();
    if (all.length) s.items = infer(all);
    return s;
  };
  return { $schema: 'https://json-schema.org/draft/2020-12/schema', ...infer([value]) };
}

// closest: the word in list nearest to w (at most 2 edits away), for "did you mean" hints.
function closest(w, list) {
  const d = (a, b) => {
    const row = Array.from({ length: b.length + 1 }, (_, k) => k);
    for (let x = 1; x <= a.length; x++) {
      let prev = row[0]; row[0] = x;
      for (let y = 1; y <= b.length; y++) { const tmp = row[y]; row[y] = Math.min(row[y] + 1, row[y - 1] + 1, prev + (a[x - 1] === b[y - 1] ? 0 : 1)); prev = tmp; }
    }
    return row[b.length];
  };
  let best = '', bd = 3;
  for (const c of list) { const n = d(w.toLowerCase(), c); if (n < bd) { bd = n; best = c; } }
  return best;
}
const COMPOSE_TOP = 'version name services networks volumes configs secrets include models'.split(' ');
const COMPOSE_SERVICE = 'annotations attach blkio_config build cap_add cap_drop cgroup cgroup_parent command configs container_name cpu_count cpu_percent cpu_period cpu_quota cpu_rt_period cpu_rt_runtime cpu_shares cpus cpuset credential_spec depends_on deploy develop device_cgroup_rules devices dns dns_opt dns_search domainname driver_opts entrypoint env_file environment expose extends external_links extra_hosts gpus group_add healthcheck hostname image init ipc isolation labels label_file links logging mac_address mem_limit mem_reservation mem_swappiness memswap_limit models network_mode networks oom_kill_disable oom_score_adj pid pids_limit platform ports post_start pre_stop privileged profiles provider pull_policy read_only restart runtime scale secrets security_opt shm_size stdin_open stop_grace_period stop_signal storage_opt sysctls tmpfs tty ulimits use_api_socket user userns_mode uts volumes volumes_from working_dir'.split(' ');
// composeCheck: read a docker-compose file and list mistakes Compose would reject or that bite later.
// Returns {error, line} when the YAML itself is broken, else {problems: [{level, msg, line}], services: [{name, image, ports, deps}]}.
export function composeCheck(text) {
  const y = yamlParse(text);
  if (y.error) return y;
  const L = String(text).replace(/\r\n?/g, '\n').split('\n');
  const problems = y.warnings.map((w) => ({ level: 'warn', msg: w.msg, line: w.line }));
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // lineOf: the first line at or after `from` that sets `key:` (a ponytail: good enough for normal files, not for flow style).
  const lineOf = (key, from = 0) => { const re = new RegExp(`^\\s*(-\\s+)?["']?${esc(String(key))}["']?\\s*:`); for (let k = from; k < L.length; k++) if (re.test(L[k])) return k + 1; return 0; };
  const err = (msg, line = 0) => problems.push({ level: 'error', msg, line });
  const warn = (msg, line = 0) => problems.push({ level: 'warn', msg, line });
  const hint = (w, list) => { const c = closest(w, list); return c ? ` Did you mean ${c}?` : ''; };
  const doc = Array.isArray(y.value) && y.docs > 1 ? y.value[0] : y.value;
  if (!isObj(doc)) { err('The file should start with keys such as services:.', 1); return { problems, services: [] }; }
  for (const k of Object.keys(doc)) if (!COMPOSE_TOP.includes(k) && !k.startsWith('x-')) err(`Unknown top-level key "${k}".${hint(k, COMPOSE_TOP)}`, lineOf(k));
  if ('version' in doc) warn('"version" is obsolete: Compose ignores it and prints a warning. You can delete the line.', lineOf('version'));
  const S = doc.services;
  if (!isObj(S) || !Object.keys(S).length) { if (!doc.include) err('There is no services: section, so Compose has nothing to run.', lineOf('services')); return { problems, services: [] }; }
  const sLine = lineOf('services');
  const named = (x) => (isObj(x) ? Object.keys(x) : []);
  const nets = named(doc.networks), vols = named(doc.volumes), secrets = named(doc.secrets), configs = named(doc.configs);
  const hostPorts = new Map(), containerNames = new Map(), services = [];
  const deps = {};
  for (const [name, svc] of Object.entries(S)) {
    const at = lineOf(name, sLine) || sLine;
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(name)) err(`Service name "${name}" may only use letters, digits, _ . and -.`, at);
    if (!isObj(svc)) { err(`Service "${name}" is empty; give it an image: or a build:.`, at); continue; }
    const kl = (k) => lineOf(k, at - 1) || at;
    for (const k of Object.keys(svc)) if (!COMPOSE_SERVICE.includes(k) && !k.startsWith('x-')) err(`Service "${name}" has an unknown key "${k}".${hint(k, COMPOSE_SERVICE)}`, kl(k));
    if (!svc.image && !svc.build && !svc.extends && !svc.provider) err(`Service "${name}" needs an image: or a build:.`, at);
    if (typeof svc.image === 'string' && !svc.image.includes('$') && !/[:@]/.test(svc.image.split('/').pop())) warn(`Service "${name}" uses ${svc.image} without a tag, so it gets "latest". Pin a version, like ${svc.image}:1.2, so every start gets the same image.`, kl('image'));
    if (svc.restart !== undefined && !/^(no|always|unless-stopped|on-failure(:\d+)?)$/.test(String(svc.restart))) err(`Service "${name}": restart must be no, always, on-failure or unless-stopped, not "${svc.restart}".`, kl('restart'));
    if (svc.container_name) { const o = containerNames.get(svc.container_name); if (o) err(`Services "${o}" and "${name}" both use container_name "${svc.container_name}"; names must be unique.`, kl('container_name')); else containerNames.set(svc.container_name, name); }
    const ports = [];
    for (const p of [].concat(svc.ports ?? [])) {
      let host = '', cont = '', proto = 'tcp', ip = '';
      if (isObj(p)) { host = String(p.published ?? ''); cont = String(p.target ?? ''); proto = p.protocol || 'tcp'; ip = p.host_ip || ''; }
      else {
        if (String(p).includes('$')) { ports.push(String(p)); continue; }
        const m = /^(?:(\[[^\]]+\]|\d+\.\d+\.\d+\.\d+):)?(?:([\d-]*):)?([\d-]+)(?:\/(tcp|udp|sctp))?$/.exec(String(p));
        if (!m) { err(`Service "${name}": port "${p}" is not valid. Use "HOST:CONTAINER", like "8080:80".`, kl('ports')); continue; }
        [, ip = '', host = '', cont, proto = 'tcp'] = m;
      }
      const bad = [host, cont].filter(Boolean).flatMap((x) => x.split('-')).some((x) => !/^\d+$/.test(x) || +x < 1 || +x > 65535);
      if (bad || !cont) { err(`Service "${name}": port "${isObj(p) ? jsonText(p) : p}" is out of range; ports run from 1 to 65535.`, kl('ports')); continue; }
      ports.push(host ? `${host}→${cont}` : cont);
      if (host) { const key = `${ip}|${host}/${proto}`, o = hostPorts.get(key); if (o && o !== name) err(`Host port ${host} is used by both "${o}" and "${name}"; only one can have it.`, kl('ports')); else hostPorts.set(key, name); }
    }
    const dl = isObj(svc.depends_on) ? Object.keys(svc.depends_on) : Array.isArray(svc.depends_on) ? svc.depends_on.map(String) : [];
    deps[name] = dl;
    for (const d of dl) {
      if (d === name) err(`Service "${name}" depends on itself.`, kl('depends_on'));
      else if (!Object.hasOwn(S, d)) err(`Service "${name}" depends on "${d}", which is not a service.${hint(d, Object.keys(S))}`, kl('depends_on'));
      const c = isObj(svc.depends_on) && isObj(svc.depends_on[d]) ? svc.depends_on[d].condition : undefined;
      if (c !== undefined && !['service_started', 'service_healthy', 'service_completed_successfully'].includes(c)) err(`Service "${name}": condition "${c}" is not valid. Use service_started, service_healthy or service_completed_successfully.`, kl('condition'));
    }
    const sn = isObj(svc.networks) ? Object.keys(svc.networks) : Array.isArray(svc.networks) ? svc.networks.map(String) : [];
    for (const n of sn) if (n !== 'default' && !nets.includes(n)) err(`Service "${name}" uses network "${n}", which is not listed under the top-level networks key.`, kl('networks'));
    for (const v of [].concat(svc.volumes ?? [])) {
      let src = '';
      if (isObj(v)) { if (!v.type || v.type === 'volume') src = v.source || ''; } else if (String(v).includes(':') && !/^[A-Za-z]:[\\/]/.test(String(v))) src = String(v).split(':')[0];
      if (src && !/^[./~$]/.test(src) && !vols.includes(src)) err(`Service "${name}" uses volume "${src}", which is not listed under the top-level volumes key. For a folder on your computer, start the path with ./ instead.`, kl('volumes'));
    }
    for (const [k, list] of [['secrets', secrets], ['configs', configs]]) for (const x of [].concat(svc[k] ?? [])) { const n = isObj(x) ? x.source : String(x); if (n && !list.includes(n)) err(`Service "${name}" uses ${k.slice(0, -1)} "${n}", which is not listed under the top-level ${k} key.`, kl(k)); }
    if (Array.isArray(svc.environment)) for (const e of svc.environment) if (!/^[^=\s]+(=|$)/.test(String(e))) err(`Service "${name}": environment item "${e}" should be KEY=value.`, kl('environment'));
    services.push({ name, image: svc.image ? String(svc.image) : svc.build ? 'built from ' + (typeof svc.build === 'string' ? svc.build : svc.build.context || '.') : '', ports, deps: dl });
  }
  // depends_on loops
  const state = {}, loopAt = [];
  const walk = (n, trail) => { if (state[n] === 2 || !deps[n]) return; if (state[n] === 1) { loopAt.push([...trail.slice(trail.indexOf(n)), n]); return; } state[n] = 1; for (const d of deps[n]) walk(d, [...trail, n]); state[n] = 2; };
  for (const n of Object.keys(deps)) walk(n, []);
  if (loopAt.length) err(`depends_on goes in a circle: ${loopAt[0].join(' → ')}. Compose can't start any of them.`, lineOf('depends_on'));
  // YAML reads 22:22 as a base-60 number in older parsers; Docker warns about unquoted ports under 60.
  L.forEach((l, k) => { const m = /^\s*-\s+(\d+):(\d+)\s*(#.*)?$/.exec(l); if (m && +m[2] < 60) warn(`Port ${m[1]}:${m[2]} is not in quotes. Some YAML readers turn it into the number ${+m[1] * 60 + +m[2]}; write "${m[1]}:${m[2]}".`, k + 1); });
  problems.sort((a, b) => (a.level === b.level ? (a.line || 1e9) - (b.line || 1e9) : a.level === 'error' ? -1 : 1));
  return { problems, services };
}

// envParse: read a .env file the way Docker Compose and dotenv do.
// Returns {vars: [{key, value, line}], problems: [{level, msg, line}]}.
export function envParse(text) {
  const L = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const vars = [], problems = [], seen = new Map();
  const err = (msg, line) => problems.push({ level: 'error', msg, line });
  const warn = (msg, line) => problems.push({ level: 'warn', msg, line });
  for (let k = 0; k < L.length; k++) {
    const raw = L[k], line = k + 1;
    if (/^\s*(#.*)?$/.test(raw)) continue;
    const m = /^(\s*)(export\s+)?([^=]*?)(\s*)=(\s*)(.*)$/.exec(raw);
    if (!m) { err(`No = sign. Each line should be KEY=value.`, line); continue; }
    const [, , , key, sp1, sp2] = m;
    let rest = m[6], value;
    if (!key) { err('The name before = is empty.', line); continue; }
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      if (/^[A-Za-z_][\w.-]*$/.test(key)) warn(`"${key}" has a . or -, which shells don't allow in names. Docker accepts it; "source .env" in bash doesn't.`, line);
      else { err(`"${key}" is not a valid name. Use letters, digits and _, not starting with a digit.`, line); continue; }
    }
    if (sp1 || sp2) warn(`Spaces around = . Docker and dotenv ignore them, but a shell does not: "source .env" fails on this line.`, line);
    const q = rest[0];
    if (q === '"' || q === "'" || q === '`') {
      let body = rest.slice(1), end = -1, startLine = line;
      for (;;) {
        for (let j = 0; j < body.length; j++) { if (q === '"' && body[j] === '\\') { j++; continue; } if (body[j] === q) { end = j; break; } }
        if (end >= 0 || k + 1 >= L.length) break;
        body += '\n' + L[++k];
      }
      if (end < 0) { err(`The ${q === '"' ? 'double' : q === "'" ? 'single' : 'back'} quote opened here is never closed.`, startLine); break; }
      const after = body.slice(end + 1);
      if (!/^\s*(#.*)?$/.test(after)) warn(`Text after the closing quote is ignored: "${after.trim()}".`, k + 1);
      value = body.slice(0, end);
      if (q === '"') value = value.replace(/\\([nrt"\\$])/g, (_, c) => ({ n: '\n', r: '\r', t: '\t' })[c] ?? c);
    } else {
      value = rest.replace(/\s+#.*$/, '').trim();
      if (/\s/.test(value)) warn(`The value has spaces but no quotes. Docker and dotenv read it fine; a shell does not. Wrap it in "double quotes".`, line);
    }
    if (seen.has(key)) warn(`${key} is already set on line ${seen.get(key)}. Most tools keep the last one, so line ${seen.get(key)} is ignored.`, line);
    seen.set(key, line);
    vars.push({ key, value, line, lit: q === "'" });
  }
  const set = new Set(vars.map((v) => v.key));
  for (const v of vars) if (!v.lit) for (const [, ref] of v.value.matchAll(/\$\{?([A-Za-z_]\w*)\}?/g)) if (!set.has(ref)) warn(`${v.key} uses \${${ref}}, which is not set in this file; it comes from the shell or is empty.`, v.line);
  for (const v of vars) if (v.value === '') problems.push({ level: 'note', msg: `${v.key} is empty.`, line: v.line });
  problems.sort((a, b) => a.line - b.line);
  return { vars, problems };
}
const shq = (s) => (/^[\w@%+=:,./-]*$/.test(s) && s ? s : `'${s.replace(/'/g, `'\\''`)}'`);
// envAs: the variables in another format. Last value wins, as in Docker.
export function envAs(vars, fmt) {
  const last = new Map(vars.map((v) => [v.key, v.value]));
  const obj = Object.fromEntries(last);
  if (fmt === 'json') return JSON.stringify(obj, null, 2);
  if (fmt === 'yaml') return yamlDump(obj, 2);
  if (fmt === 'compose') return 'environment:\n' + [...last].map(([k, v]) => `  ${k}: ${JSON.stringify(v)}`).join('\n');
  if (fmt === 'docker') return [...last].map(([k, v]) => `-e ${shq(`${k}=${v}`)}`).join(' \\\n');
  if (fmt === 'shell') return [...last].map(([k, v]) => `export ${k}=${shq(v)}`).join('\n');
  return '';
}

// tomlParse: TOML 1.0 into a value. Dates stay text; big integers become BigInt.
export function tomlParse(src) {
  const s = String(src).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  let i = 0;
  const root = {}, fixed = new WeakSet(), headed = new WeakSet(), warnings = [];
  let cur = root;
  const lineAt = (at = i) => s.slice(0, at).split('\n').length;
  const fail = (m) => { throw Object.assign(new Error(m), { tomlLine: lineAt() }); };
  const ws = () => { while (s[i] === ' ' || s[i] === '\t') i++; };
  const comment = () => { ws(); if (s[i] === '#') while (i < s.length && s[i] !== '\n') i++; };
  const skipAll = () => { for (;;) { comment(); if (s[i] === '\n') i++; else return; } };
  const eol = () => { comment(); if (i < s.length && s[i] !== '\n') fail(`Unexpected "${s[i]}" after the value. Each key = value goes on its own line.`); i++; };
  const esc = () => {
    const c = s[i + 1], map = { b: '\b', t: '\t', n: '\n', f: '\f', r: '\r', e: '\x1b', '"': '"', '\\': '\\' };
    if (c in map) { i += 2; return map[c]; }
    const n = { u: 4, U: 8, x: 2 }[c];
    if (n) { const hx = s.slice(i + 2, i + 2 + n); if (!/^[0-9a-fA-F]+$/.test(hx) || hx.length !== n) fail(`Bad \\${c} escape.`); i += 2 + n; return String.fromCodePoint(parseInt(hx, 16)); }
    return fail(`"\\${c ?? ''}" is not an escape TOML knows.`);
  };
  const basic = () => {
    let out = '';
    if (s.startsWith('"""', i)) {
      i += 3; if (s[i] === '\n') i++;
      for (;;) {
        if (i >= s.length) fail('A """ string is not closed.');
        if (s.startsWith('"""', i)) { let n = 3; while (s[i + n] === '"' && n < 5) n++; out += '"'.repeat(n - 3); i += n; return out; }
        if (s[i] === '\\') { const m = /\\[ \t]*\n[\s]*/y; m.lastIndex = i; if (m.exec(s)) i = m.lastIndex; else out += esc(); } else out += s[i++];
      }
    }
    i++;
    for (;;) { const c = s[i]; if (c === undefined || c === '\n') fail('A "string" is not closed on its line.'); if (c === '"') { i++; return out; } if (c === '\\') out += esc(); else { out += c; i++; } }
  };
  const literal = () => {
    if (s.startsWith("'''", i)) {
      i += 3; if (s[i] === '\n') i++;
      const j = s.indexOf("'''", i); if (j < 0) fail("A ''' string is not closed.");
      let e = j + 3; while (s[e] === "'" && e - j < 5) e++;
      const out = s.slice(i, e - 3); i = e; return out;
    }
    i++;
    const j = s.indexOf("'", i), nl = s.indexOf('\n', i);
    if (j < 0 || (nl >= 0 && nl < j)) fail("A 'string' is not closed on its line.");
    const out = s.slice(i, j); i = j + 1; return out;
  };
  const BARE = /[A-Za-z0-9_-]+/y;
  const keyPart = () => { ws(); if (s[i] === '"') return basic(); if (s[i] === "'") return literal(); BARE.lastIndex = i; const m = BARE.exec(s); if (!m) fail('Expected a key name.'); i = BARE.lastIndex; return m[0]; };
  const key = () => { const k = [keyPart()]; ws(); while (s[i] === '.') { i++; k.push(keyPart()); ws(); } return k; };
  const set = (t, k, v) => {
    for (const part of k.slice(0, -1)) {
      if (!Object.hasOwn(t, part)) own(t, part, {});
      t = t[part];
      if (!isObj(t) || fixed.has(t)) fail(`"${k.join('.')}" can't be set: "${part}" is already a value.`);
    }
    const last = k.at(-1);
    if (Object.hasOwn(t, last)) fail(`"${k.join('.')}" is set twice.`);
    own(t, last, v);
  };
  const NUM = /(\d{4}-\d\d-\d\d([Tt ]\d\d:\d\d(:\d\d(\.\d+)?)?([Zz]|[+-]\d\d:\d\d)?)?|\d\d:\d\d(:\d\d(\.\d+)?)?)|true|false|[+-]?(inf|nan)|[+-]?(0x[0-9a-fA-F_]+|0o[0-7_]+|0b[01_]+|\d[\d_]*(\.\d[\d_]*)?([eE][+-]?\d[\d_]*)?)/y;
  const value = () => {
    ws();
    const c = s[i];
    if (c === '"') return basic();
    if (c === "'") return literal();
    if (c === '[') {
      i++; const arr = [];
      for (;;) {
        skipAll(); if (s[i] === ']') { i++; break; }
        arr.push(value()); skipAll();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === ']') { i++; break; }
        fail('Expected , or ] in the list.');
      }
      fixed.add(arr); return arr;
    }
    if (c === '{') {
      i++; const t = {}; ws();
      if (s[i] === '}') { i++; fixed.add(t); return t; }
      for (;;) {
        const k = key(); ws();
        if (s[i] !== '=') fail('Expected = after the key.');
        i++; set(t, k, value()); ws();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === '}') { i++; break; }
        fail('Expected , or } in the inline table. An inline table must stay on one line.');
      }
      fixed.add(t); return t;
    }
    NUM.lastIndex = i;
    const m = NUM.exec(s);
    if (!m) fail(`Can't read a value here. Text needs quotes, "like this".`);
    i = NUM.lastIndex;
    const t = m[0];
    if (m[1]) return t;
    if (t === 'true' || t === 'false') return t === 'true';
    if (m[8]) { warnings.push({ line: lineAt(), msg: `${t} has no JSON form, so it is shown as text.` }); return t; }
    const n = t.replace(/_/g, '');
    if (/^[+-]?0\d/.test(n)) fail('A number can\'t start with 0.');
    if (/^[+-]0[xob]/.test(n)) fail('Hex, octal and binary numbers can\'t have a sign.');
    if (/^[+-]?(0[xob]|\d+$)/.test(n)) { const b = BigInt(n.replace(/^\+/, '')); return Number.isSafeInteger(Number(b)) ? Number(b) : b; }
    return Number(n);
  };
  try {
    for (;;) {
      skipAll();
      if (i >= s.length) break;
      if (s[i] === '[') {
        const arr = s[i + 1] === '[';
        i += arr ? 2 : 1;
        const k = key(); ws();
        if (arr ? !s.startsWith(']]', i) : s[i] !== ']') fail(arr ? 'Expected ]] after the table name.' : 'Expected ] after the table name.');
        i += arr ? 2 : 1;
        let t = root;
        k.forEach((part, n) => {
          if (arr && n === k.length - 1) {
            if (!Object.hasOwn(t, part)) own(t, part, []);
            if (!Array.isArray(t[part]) || fixed.has(t[part])) fail(`"${k.join('.')}" is already a value, not a list of tables.`);
            const nt = {}; t[part].push(nt); t = nt; return;
          }
          if (!Object.hasOwn(t, part)) own(t, part, {});
          let nx = t[part];
          if (Array.isArray(nx) && !fixed.has(nx)) nx = nx.at(-1);
          if (!isObj(nx) || fixed.has(nx)) fail(`"${k.slice(0, n + 1).join('.')}" is already a value.`);
          t = nx;
        });
        if (!arr) { if (headed.has(t)) fail(`[${k.join('.')}] appears twice.`); headed.add(t); }
        cur = t; eol(); continue;
      }
      const k = key(); ws();
      if (s[i] !== '=') fail('Expected = after the key. Each line is key = value.');
      i++;
      set(cur, k, value()); eol();
    }
    return { value: root, warnings };
  } catch (e) {
    if (!e.tomlLine) throw e;
    return { error: e.message, line: e.tomlLine };
  }
}
// tomlDump: a value as TOML. Plain keys first, then [tables] and [[lists of tables]].
export function tomlDump(v) {
  if (!isObj(v)) throw new Error('TOML needs an object at the top, like {"name": "app"}.');
  const out = [];
  const keyText = (k) => (/^[A-Za-z0-9_-]+$/.test(k) ? k : JSON.stringify(k));
  const val = (x, k) => {
    if (x === null || x === undefined) throw new Error(`"${k}" is null, and TOML has no null. Remove it or use "".`);
    if (typeof x === 'string') return JSON.stringify(x);
    if (typeof x === 'number') return Number.isFinite(x) ? String(x) : x > 0 ? 'inf' : x < 0 ? '-inf' : 'nan';
    if (typeof x === 'bigint' || typeof x === 'boolean') return String(x);
    if (Array.isArray(x)) return '[' + x.map((y) => val(y, k)).join(', ') + ']';
    return '{ ' + Object.entries(x).map(([kk, y]) => `${keyText(kk)} = ${val(y, kk)}`).join(', ') + ' }';
  };
  const tblList = (x) => Array.isArray(x) && x.length > 0 && x.every(isObj);
  const plain = (x) => !isObj(x) && !tblList(x);
  const table = (obj, path) => {
    for (const [k, x] of Object.entries(obj)) if (plain(x)) out.push(`${keyText(k)} = ${val(x, k)}`);
    for (const [k, x] of Object.entries(obj)) {
      if (plain(x)) continue;
      const p = [...path, keyText(k)];
      if (tblList(x)) for (const item of x) { out.push('', `[[${p.join('.')}]]`); table(item, p); }
      else { if (!Object.keys(x).length || Object.values(x).some(plain)) out.push('', `[${p.join('.')}]`); table(x, p); }
    }
  };
  table(v, []);
  return out.join('\n').replace(/^\n+/, '') + '\n';
}

// xmlParse: a small checking XML reader: matched tags, quoted attributes, one root.
// Returns {nodes} or {error, line}. DTDs are kept as text, never expanded.
const XML_ENT = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const xmlDecode = (v) => v.replace(/&(#x[\da-fA-F]+|#\d+|\w+);/g, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : XML_ENT[e] ?? m));
export function xmlParse(src) {
  const s = String(src).replace(/^\uFEFF/, '');
  let i = 0, ln = 1, lnAt = 0;
  const lineOf = (at) => { if (at < lnAt) return s.slice(0, at).split('\n').length; for (; lnAt < at; lnAt++) if (s[lnAt] === '\n') ln++; return ln; };
  const top = { kids: [] }, stack = [top];
  const fail = (m, at = i) => { throw Object.assign(new Error(m), { xmlLine: s.slice(0, at).split('\n').length }); };
  const NAME = /[A-Za-z_:\u00C0-\uFFFF][\w.:\u00B7\u00C0-\uFFFF-]*/y;
  const name = () => { NAME.lastIndex = i; const m = NAME.exec(s); if (!m) fail('Expected a tag name after <.'); i = NAME.lastIndex; return m[0]; };
  const ws = () => { while (/\s/.test(s[i] || '')) i++; };
  const until = (end, what) => { const j = s.indexOf(end, i); if (j < 0) fail(`${what} is never closed.`); const v = s.slice(i, j); i = j + end.length; return v; };
  const amp = (v, at) => { const m = /&(?!(#\d+|#x[\da-fA-F]+|[A-Za-z_][\w.-]*);)/.exec(v); if (m) fail('A bare & must be written as &amp;.', at + m.index); };
  try {
    while (i < s.length) {
      const here = stack.at(-1);
      if (s[i] !== '<') {
        const j = s.indexOf('<', i), end = j < 0 ? s.length : j, raw = s.slice(i, end);
        if (raw.includes('>') && /]]>/.test(raw)) fail(']]> is only allowed to end a CDATA section.', i + raw.indexOf(']]>'));
        amp(raw, i);
        here.kids.push({ t: 'text', raw, v: xmlDecode(raw) }); i = end; continue;
      }
      if (s.startsWith('<!--', i)) { i += 4; here.kids.push({ t: 'comment', v: until('-->', 'A <!-- comment') }); continue; }
      if (s.startsWith('<![CDATA[', i)) { i += 9; here.kids.push({ t: 'cdata', v: until(']]>', 'A CDATA section') }); continue; }
      if (s.startsWith('<?', i)) { i += 2; here.kids.push({ t: 'pi', v: until('?>', 'A <? ?> instruction') }); continue; }
      if (s.startsWith('<!', i)) {
        let depth = 0, j = i + 2;
        for (; j < s.length; j++) { if (s[j] === '[') depth++; else if (s[j] === ']') depth--; else if (s[j] === '>' && depth <= 0) break; }
        if (j >= s.length) fail('A <!DOCTYPE is never closed.');
        here.kids.push({ t: 'doctype', v: s.slice(i + 2, j) }); i = j + 1; continue;
      }
      const at = i;
      if (s[i + 1] === '/') {
        i += 2; const n = name(); ws();
        if (s[i] !== '>') fail(`Expected > to end </${n}.`);
        i++;
        if (stack.length === 1) fail(`</${n}> closes a tag that was never opened.`, at);
        if (here.name !== n) fail(`</${n}> doesn't match <${here.name}> from line ${here.line}.`, at);
        stack.pop(); continue;
      }
      i++;
      const el = { t: 'el', name: name(), attrs: [], kids: [], line: lineOf(at) };
      for (;;) {
        const before = i; ws();
        if (s.startsWith('/>', i)) { i += 2; here.kids.push(el); break; }
        if (s[i] === '>') { i++; here.kids.push(el); stack.push(el); break; }
        if (i >= s.length) fail(`<${el.name}> is never closed with >.`, at);
        if (i === before) fail(`Put a space before each attribute in <${el.name}>.`);
        const an = name(); ws();
        if (s[i] !== '=') fail(`Attribute ${an} needs ="value".`);
        i++; ws();
        const q = s[i];
        if (q !== '"' && q !== "'") fail(`The value of ${an} needs quotes.`);
        i++;
        const vAt = i, raw = until(q, `The value of ${an}`);
        if (raw.includes('<')) fail(`The value of ${an} can't contain <; write &lt;.`, vAt + raw.indexOf('<'));
        amp(raw, vAt);
        if (el.attrs.some(([k]) => k === an)) fail(`Attribute ${an} appears twice in <${el.name}>.`, vAt);
        el.attrs.push([an, xmlDecode(raw), raw]);
      }
    }
    if (stack.length > 1) { const el = stack.at(-1); throw Object.assign(new Error(`<${el.name}> on line ${el.line} is never closed.`), { xmlLine: el.line }); }
    const roots = top.kids.filter((k) => k.t === 'el');
    if (!roots.length) fail('No element found. XML needs a root tag, like <root>…</root>.', s.length);
    if (roots.length > 1) throw Object.assign(new Error(`XML allows one root element, and <${roots[1].name}> is a second one.`), { xmlLine: roots[1].line });
    const stray = top.kids.find((k) => k.t === 'text' && k.raw.trim());
    if (stray) fail('Text outside the root element is not allowed.', s.indexOf(stray.raw.trim()));
    return { nodes: top.kids };
  } catch (e) {
    if (!e.xmlLine) throw e;
    return { error: e.message, line: e.xmlLine };
  }
}
// xmlFormat: nodes as tidy XML (indent = spaces or a tab), or on one line when min is true.
export function xmlFormat(nodes, indent = '  ', min = false) {
  const out = [];
  const open = (n) => `<${n.name}${n.attrs.map(([k, , raw]) => ` ${k}="${raw.replace(/"/g, '&quot;')}"`).join('')}`;
  const walk = (n, d) => {
    const pad = min ? '' : indent.repeat(d);
    if (n.t === 'text') { const t = min ? n.raw.replace(/\s+/g, ' ') : n.raw.trim(); if (t.trim()) out.push(pad + t); return; }
    if (n.t === 'comment') { if (!min) out.push(`${pad}<!--${n.v}-->`); return; }
    if (n.t === 'cdata') return void out.push(`${pad}<![CDATA[${n.v}]]>`);
    if (n.t === 'pi') return void out.push(`${pad}<?${n.v}?>`);
    if (n.t === 'doctype') return void out.push(`${pad}<!${n.v}>`);
    const kids = n.kids.filter((k) => k.t !== 'text' || k.raw.trim());
    if (!kids.length) return void out.push(`${pad}${open(n)}/>`);
    if (kids.length === 1 && kids[0].t === 'text') return void out.push(`${pad}${open(n)}>${min ? kids[0].raw.replace(/\s+/g, ' ').trim() : kids[0].raw.trim()}</${n.name}>`);
    out.push(pad + open(n) + '>');
    for (const k of kids) walk(k, d + 1);
    out.push(`${pad}</${n.name}>`);
  };
  for (const n of nodes) walk(n, 0);
  return out.join(min ? '' : '\n');
}
// xmlToJson: attributes become "@name", text next to attributes or tags "#text", repeated tags a list.
export function xmlToJson(nodes) {
  const conv = (n) => {
    const o = {}, many = new Set();
    let text = '';
    for (const [k, v] of n.attrs) own(o, '@' + k, v);
    for (const k of n.kids) {
      if (k.t === 'text' || k.t === 'cdata') text += k.v;
      else if (k.t === 'el') {
        const v = conv(k);
        if (!Object.hasOwn(o, k.name)) own(o, k.name, v);
        else { if (!many.has(k.name)) { o[k.name] = [o[k.name]]; many.add(k.name); } o[k.name].push(v); }
      }
    }
    text = text.trim();
    if (!Object.keys(o).length) return text;
    if (text) o['#text'] = text;
    return o;
  };
  const root = nodes.find((n) => n.t === 'el');
  return own({}, root.name, conv(root));
}

// logAnalyze: levels, time span and repeated messages of a pasted log. Plain text and JSON lines.
// Lines that start with a space (stack traces) belong to the entry above them.
const LOG_LEVEL = [[/^(fatal|crit|critical|emerg|emergency|alert|panic|severe|error|err|e)$/i, 'error'], [/^(warn|warning|w)$/i, 'warn'], [/^(info|notice|information|i)$/i, 'info'], [/^(debug|trace|verbose|fine|finer|finest|d|t|v)$/i, 'debug']];
const logLevel = (w) => { if (typeof w === 'number') return w >= 50 ? 'error' : w >= 40 ? 'warn' : w >= 30 ? 'info' : 'debug'; for (const [re, l] of LOG_LEVEL) if (re.test(String(w))) return l; return ''; };
const LOG_TIME = /\d{4}-\d\d-\d\d[T ]\d\d:\d\d:\d\d(?:[.,]\d+)?(?:Z|[+-]\d\d:?\d\d)?/;
export const logShape = (s) => s.replace(new RegExp(LOG_TIME.source, 'g'), '')
  .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '<id>')
  .replace(/\b\d{1,3}(\.\d{1,3}){3}(:\d+)?\b/g, '<ip>')
  .replace(/\b0x[0-9a-f]+\b|\b(?=[0-9a-f]*\d)[0-9a-f]{12,}\b/gi, '<hex>')
  .replace(/\d+(\.\d+)?/g, '<n>')
  .replace(/\s+/g, ' ').trim();
export function logAnalyze(text) {
  const entries = [], counts = { error: 0, warn: 0, info: 0, debug: 0, other: 0 }, groups = new Map();
  let first = '', last = '';
  String(text).replace(/\r\n?/g, '\n').split('\n').forEach((line, k) => {
    if (!line.trim()) return;
    const prev = entries.at(-1);
    if (prev && (/^\s/.test(line) || /^(Caused by:|\.\.\. \d+ more|Traceback \(most recent call last\):)/.test(line) || /^([\w$]+\.)*[\w$]*(Exception|Error)(:|$)/.test(line))) { prev.text += '\n' + line; return; }
    let level = '', msg = line, time = '';
    if (line[0] === '{') {
      try {
        const o = JSON.parse(line);
        if (isObj(o)) {
          level = logLevel(o.level ?? o.severity ?? o.lvl ?? o.levelname ?? o['log.level'] ?? '');
          msg = String(o.msg ?? o.message ?? o.event ?? line);
          const tv = o.time ?? o.timestamp ?? o['@timestamp'] ?? o.ts;
          if (tv !== undefined) { const d = typeof tv === 'number' ? new Date(tv < 1e12 ? tv * 1000 : tv) : null; time = d && !Number.isNaN(+d) ? d.toISOString() : String(tv); }
        }
      } catch { /* not JSON: read it as text */ }
    }
    if (!level) {
      const m = /\b(?:level|lvl|severity)[=:]\s*"?(\w+)/i.exec(line) || /\b(FATAL|CRITICAL|CRIT|EMERG|ALERT|PANIC|SEVERE|ERROR|ERR|WARNING|WARN|NOTICE|INFO|DEBUG|TRACE|VERBOSE)\b/.exec(line)
        || /[[(<](fatal|critical|error|err|warning|warn|notice|info|debug|trace)[\])>:]/i.exec(line) || /^\s*(fatal|error|warning|warn|info|debug|trace)\b/i.exec(line);
      if (m) level = logLevel(m[1]);
    }
    if (!level && /\b(exception|traceback|uncaught|panic:)/i.test(line)) level = 'error';
    if (!time) time = LOG_TIME.exec(line)?.[0] || '';
    if (time) { if (!first) first = time; last = time; }
    const e = { line: k + 1, level: level || 'other', text: line };
    entries.push(e); counts[e.level]++;
    const key = logShape(msg);
    const g = groups.get(key);
    if (g) g.count++; else groups.set(key, { shape: key, count: 1, level: e.level, line: k + 1 });
  });
  const top = [...groups.values()].filter((g) => g.count > 1).sort((a, b) => b.count - a.count || a.line - b.line).slice(0, 10);
  return { entries, counts, top, first, last, distinct: groups.size };
}

// ---- QR code (ISO/IEC 18004), byte mode, versions 1–40, error correction L/M/Q/H ----
// ponytail: byte mode only (numeric/alphanumeric modes would fit ~40% more digits); add them if people need dense numbers.
const QR_ECC = { L: [1, 0], M: [0, 1], Q: [3, 2], H: [2, 3] }; // [format bits, table row]
const QR_EC = [
  [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
];
const QR_BLOCKS = [
  [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
];
const qrRaw = (v) => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; } return r; };
const qrData = (v, e) => Math.floor(qrRaw(v) / 8) - QR_EC[e][v] * QR_BLOCKS[e][v];
const gfMul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z; };
function rsDivisor(deg) {
  const r = new Array(deg).fill(0); r[deg - 1] = 1;
  for (let i = 0, root = 1; i < deg; i++, root = gfMul(root, 2)) for (let j = 0; j < deg; j++) { r[j] = gfMul(r[j], root); if (j + 1 < deg) r[j] ^= r[j + 1]; }
  return r;
}
function rsRemainder(data, div) {
  const r = div.map(() => 0);
  for (const b of data) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= gfMul(c, f); }); }
  return r;
}
const QR_MASKS = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0];
// qrEncode returns { size, version, ecc, rows } (rows[y][x] true = dark), or { error }.
export function qrEncode(text, ecc = 'M') {
  const data = [...new TextEncoder().encode(text)], e = QR_ECC[ecc][1];
  let ver = 1;
  while (ver <= 40 && 4 + (ver < 10 ? 8 : 16) + data.length * 8 > qrData(ver, e) * 8) ver++;
  if (ver > 40) return { error: `Too long for one QR code at this error correction: ${data.length} bytes, the most is ${qrData(40, e) - 3}.` };
  const bits = [], put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); };
  put(4, 4); put(data.length, ver < 10 ? 8 : 16); for (const b of data) put(b, 8);
  const cap = qrData(ver, e) * 8;
  put(0, Math.min(4, cap - bits.length)); put(0, (8 - (bits.length % 8)) % 8);
  for (let p = 0xec; bits.length < cap; p ^= 0xec ^ 0x11) put(p, 8);
  const words = []; for (let i = 0; i < bits.length; i += 8) words.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  // split into blocks, add error correction, interleave
  const nb = QR_BLOCKS[e][ver], ecLen = QR_EC[e][ver], raw = Math.floor(qrRaw(ver) / 8), nShort = nb - (raw % nb), shortLen = Math.floor(raw / nb);
  const div = rsDivisor(ecLen), blocks = [];
  for (let i = 0, k = 0; i < nb; i++) {
    const dat = words.slice(k, k + shortLen - ecLen + (i < nShort ? 0 : 1)); k += dat.length;
    const ec = rsRemainder(dat, div);
    if (i < nShort) dat.push(0);
    blocks.push(dat.concat(ec));
  }
  const all = [];
  for (let i = 0; i < blocks[0].length; i++) blocks.forEach((b, j) => { if (i !== shortLen - ecLen || j >= nShort) all.push(b[i]); });
  // function patterns
  const size = ver * 4 + 17, m = Array.from({ length: size }, () => new Array(size).fill(false)), fn = m.map((r) => r.slice());
  const set = (x, y, d) => { m[y][x] = d; fn[y][x] = true; };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy;
    if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4);
  }
  const al = [];
  if (ver > 1) { const n = Math.floor(ver / 7) + 2, step = Math.floor((ver * 8 + n * 3 + 5) / (n * 4 - 4)) * 2; al.push(6); for (let p = size - 7; al.length < n; p -= step) al.splice(1, 0, p); }
  al.forEach((ax, i) => al.forEach((ay, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));
  const format = (mask) => {
    const d = (QR_ECC[ecc][0] << 3) | mask; let rem = d;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const b = ((d << 10) | rem) ^ 0x5412, g = (i) => ((b >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, g(i));
    set(8, 7, g(6)); set(8, 8, g(7)); set(7, 8, g(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, g(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, g(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, g(i));
    set(8, size - 8, true);
  };
  format(0);
  if (ver >= 7) {
    let rem = ver; for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const b = (ver << 12) | rem;
    for (let i = 0; i < 18; i++) { const d = ((b >>> i) & 1) === 1, a = size - 11 + (i % 3), c = Math.floor(i / 3); set(a, c, d); set(c, a, d); }
  }
  // data, in two-column zigzags from the bottom right
  let bit = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < size; v++) for (let j = 0; j < 2; j++) {
      const x = right - j, y = ((right + 1) & 2) === 0 ? size - 1 - v : v;
      if (!fn[y][x] && bit < all.length * 8) { m[y][x] = ((all[bit >>> 3] >>> (7 - (bit & 7))) & 1) === 1; bit++; }
    }
  }
  const flip = (k) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && QR_MASKS[k](x, y)) m[y][x] = !m[y][x]; };
  let best = 0, low = Infinity;
  for (let k = 0; k < 8; k++) { flip(k); format(k); const p = qrPenalty(m); if (p < low) { low = p; best = k; } flip(k); }
  flip(best); format(best);
  return { size, version: ver, ecc, mask: best, rows: m };
}
// The standard's mask penalty: long runs, 2×2 blocks, finder look-alikes, and dark/light balance.
function qrPenalty(m) {
  const n = m.length; let p = 0, dark = 0;
  const lines = [...m, ...m.map((_, x) => m.map((r) => r[x]))];
  for (const l of lines) {
    let run = 1;
    for (let i = 1; i <= n; i++) { if (i < n && l[i] === l[i - 1]) run++; else { if (run >= 5) p += run - 2; run = 1; } }
    const s = l.map((d) => (d ? 1 : 0)).join('');
    for (const pat of ['00001011101', '10111010000']) for (let i = s.indexOf(pat); i >= 0; i = s.indexOf(pat, i + 1)) p += 40;
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (m[y][x]) dark++;
    if (x < n - 1 && y < n - 1 && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) p += 3;
  }
  return p + Math.max(0, Math.ceil(Math.abs(dark * 20 - n * n * 10) / (n * n)) - 1) * 10;
}
// qrSvg: a QR code as an SVG file, one path, with a quiet zone of `margin` modules.
export function qrSvg(q, margin = 4, dark = '#000000', light = '#ffffff') {
  const w = q.size + margin * 2; let d = '';
  q.rows.forEach((r, y) => r.forEach((on, x) => { if (on) d += `M${x + margin} ${y + margin}h1v1h-1z`; }));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${w}" shape-rendering="crispEdges"><rect width="${w}" height="${w}" fill="${light}"/><path d="${d}" fill="${dark}"/></svg>\n`;
}
// wifiQr: the text phones read as "join this Wi-Fi network".
export function wifiQr({ ssid = '', pass = '', auth = 'WPA', hidden = false }) {
  const esc = (s) => s.replace(/([\\;,:"])/g, '\\$1');
  return `WIFI:T:${auth === 'none' ? 'nopass' : auth};S:${esc(ssid)};${auth === 'none' ? '' : `P:${esc(pass)};`}${hidden ? 'H:true;' : ''};`;
}

// ---- bcrypt ($2b$), from the original paper and OpenBSD's code. Blowfish's start tables are the hex digits of pi,
// worked out here once with Machin's formula instead of pasting 1,042 constants.
let PI_WORDS = null;
function piWords() {
  if (PI_WORDS) return PI_WORDS;
  const n = 1042, bits = BigInt(n * 32 + 64), one = 1n << bits;
  const atan = (x) => { const X = BigInt(x), x2 = X * X; let t = one / X, s = t; for (let k = 1n, sign = -1n; ; k++, sign = -sign) { t /= x2; const term = t / (2n * k + 1n); if (!term) break; s += sign * term; } return s; };
  const frac = ((16n * atan(5) - 4n * atan(239)) - 3n * one) >> 64n;
  PI_WORDS = new Uint32Array(n);
  for (let i = 0; i < n; i++) PI_WORDS[i] = Number((frac >> BigInt((n - 1 - i) * 32)) & 0xffffffffn);
  return PI_WORDS;
}
const BC64 = './ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
function bc64(d, len) {
  let o = '';
  for (let i = 0; i < len;) {
    let c1 = d[i++]; o += BC64[(c1 >> 2) & 63]; c1 = (c1 & 3) << 4;
    if (i >= len) { o += BC64[c1]; break; }
    let c2 = d[i++]; c1 |= (c2 >> 4) & 15; o += BC64[c1]; c1 = (c2 & 15) << 2;
    if (i >= len) { o += BC64[c1]; break; }
    c2 = d[i++]; c1 |= (c2 >> 6) & 3; o += BC64[c1] + BC64[c2 & 63];
  }
  return o;
}
function bc64dec(s, len) {
  const v = [...s].map((c) => BC64.indexOf(c)); if (v.includes(-1)) return null;
  const o = [];
  for (let i = 0; o.length < len; i += 4) {
    o.push(((v[i] << 2) | (v[i + 1] >> 4)) & 255); if (o.length >= len) break;
    o.push(((v[i + 1] << 4) | (v[i + 2] >> 2)) & 255); if (o.length >= len) break;
    o.push(((v[i + 2] << 6) | v[i + 3]) & 255);
  }
  return Uint8Array.from(o);
}
function bcryptRaw(key, salt, cost) {
  const pi = piWords(), P = pi.slice(0, 18), S = pi.slice(18);
  const F = (x) => ((((S[x >>> 24] + S[256 + ((x >>> 16) & 255)]) >>> 0) ^ S[512 + ((x >>> 8) & 255)]) + S[768 + (x & 255)]) >>> 0;
  const lr = new Uint32Array(2);
  const enc = () => {
    let l = lr[0], r = lr[1];
    for (let i = 0; i < 16; i += 2) { l = (l ^ P[i]) >>> 0; r = (r ^ F(l)) >>> 0; r = (r ^ P[i + 1]) >>> 0; l = (l ^ F(r)) >>> 0; }
    lr[0] = (r ^ P[17]) >>> 0; lr[1] = (l ^ P[16]) >>> 0;
  };
  const word = (d, st) => { let w = 0; for (let i = 0; i < 4; i++) { w = ((w << 8) | d[st.j]) >>> 0; st.j = (st.j + 1) % d.length; } return w; };
  const expand = (sl, k) => {
    const kj = { j: 0 }, sj = { j: 0 };
    for (let i = 0; i < 18; i++) P[i] = (P[i] ^ word(k, kj)) >>> 0;
    lr[0] = lr[1] = 0;
    for (let i = 0; i < 18 + 1024; i += 2) {
      if (sl) { lr[0] ^= word(sl, sj); lr[1] ^= word(sl, sj); }
      enc();
      if (i < 18) { P[i] = lr[0]; P[i + 1] = lr[1]; } else { S[i - 18] = lr[0]; S[i - 17] = lr[1]; }
    }
  };
  expand(salt, key);
  for (let i = 0, n = 2 ** cost; i < n; i++) { expand(null, key); expand(null, salt); }
  const c = Uint32Array.from([0x4f727068, 0x65616e42, 0x65686f6c, 0x64657253, 0x63727944, 0x6f756274]); // "OrpheanBeholderScryDoubt"
  for (let i = 0; i < 64; i++) for (let j = 0; j < 6; j += 2) { lr[0] = c[j]; lr[1] = c[j + 1]; enc(); c[j] = lr[0]; c[j + 1] = lr[1]; }
  const out = new Uint8Array(24);
  c.forEach((w, i) => { out[i * 4] = w >>> 24; out[i * 4 + 1] = (w >>> 16) & 255; out[i * 4 + 2] = (w >>> 8) & 255; out[i * 4 + 3] = w & 255; });
  return out;
}
// bcryptHash: $2b$ hash of a password. Only the first 72 bytes count (the algorithm's limit); `long` says if more was cut.
export function bcryptHash(password, cost = 10, salt = crypto.getRandomValues(new Uint8Array(16))) {
  const pw = new TextEncoder().encode(password), key = new Uint8Array(Math.min(pw.length + 1, 72));
  key.set(pw.subarray(0, 72));
  const sum = bcryptRaw(key, salt, cost);
  return { hash: `$2b$${String(cost).padStart(2, '0')}$${bc64(salt, 16)}${bc64(sum, 23)}`, long: pw.length > 72 };
}
// bcryptInfo reads a hash's parts, or says what is wrong with it.
export function bcryptInfo(hash) {
  const m = /^\$(2[abxy]?)\$(\d\d)\$([./A-Za-z0-9]{22})([./A-Za-z0-9]{31})$/.exec(hash.trim());
  if (!m) return { error: 'Not a bcrypt hash. It should look like $2b$10$ followed by 53 letters, digits, dots and slashes.' };
  const cost = Number(m[2]);
  if (cost < 4 || cost > 31) return { error: `Cost ${cost} is outside bcrypt's range, 4 to 31.` };
  return { version: m[1], cost, salt: m[3], sum: m[4] };
}
export function bcryptVerify(password, hash) {
  const i = bcryptInfo(hash);
  if (i.error) return i;
  const salt = bc64dec(i.salt, 16), again = bcryptHash(password, i.cost, salt).hash;
  return { ...i, match: again.slice(-31) === i.sum };
}

// ---- JSON to code: one type per object shape, merged across array items, for Go, Python, Rust, Java and C#. ----
function jShape(v) {
  if (v === null) return { k: 'null' };
  if (Array.isArray(v)) return { k: 'arr', of: v.reduce((a, x) => jMerge(a, jShape(x)), null) };
  if (typeof v === 'object') return { k: 'obj', n: 1, f: new Map(Object.entries(v).map(([k, x]) => [k, { t: jShape(x), n: 1 }])) };
  if (typeof v === 'number') return { k: Number.isInteger(v) ? 'int' : 'float' };
  return { k: typeof v === 'boolean' ? 'bool' : 'str' };
}
function jMerge(a, b) {
  if (!a || !b) return a || b;
  if (a.k === 'null' || b.k === 'null') { const o = a.k === 'null' ? b : a; return { ...o, nul: true }; }
  const nul = a.nul || b.nul;
  if (a.k === b.k) {
    if (a.k === 'arr') return { k: 'arr', of: jMerge(a.of, b.of), nul };
    if (a.k === 'obj') {
      const f = new Map(a.f);
      for (const [k, y] of b.f) { const x = f.get(k); f.set(k, x ? { t: jMerge(x.t, y.t), n: x.n + y.n } : y); }
      return { k: 'obj', n: a.n + b.n, f, nul };
    }
    return { ...a, nul };
  }
  if ([a.k, b.k].every((k) => k === 'int' || k === 'float')) return { k: 'float', nul };
  return { k: 'any', nul };
}
const cWords = (s) => String(s).replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w.toLowerCase());
const cPascal = (s) => { const p = cWords(s).map((w) => w[0].toUpperCase() + w.slice(1)).join(''); return !p ? 'Field' : /^\d/.test(p) ? 'N' + p : p; };
const cCamel = (s) => { const p = cPascal(s); return p[0].toLowerCase() + p.slice(1); };
const cSnake = (s) => { const p = cWords(s).join('_'); return !p ? 'field' : /^\d/.test(p) ? 'n' + p : p; };
const cSingular = (s) => (/ies$/.test(s) ? s.slice(0, -3) + 'y' : /(ss|us)$/.test(s) ? s : /s$/.test(s) ? s.slice(0, -1) : s + 'Item');
const GO_CAPS = new Set(['id', 'url', 'uri', 'api', 'http', 'https', 'json', 'html', 'ip', 'uuid', 'sql', 'xml', 'css', 'ui', 'ttl', 'tls', 'cpu', 'db']);
const KEYWORDS = {
  python: 'False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield',
  rust: 'as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while',
  java: 'abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while record var',
};
const kw = (lang, n) => (KEYWORDS[lang]?.split(' ').includes(n) ? n + '_' : n);
export const CODE_LANGS = [['go', 'Go'], ['python', 'Python'], ['rust', 'Rust'], ['java', 'Java'], ['csharp', 'C#']];
// jsonToCode: { code } or { error }. Optional fields are the ones missing from some items of an array.
export function jsonToCode(text, lang = 'go', rootName = 'Root') {
  let v; try { v = JSON.parse(text); } catch (e) { return { error: e.message }; }
  let top = jShape(v), list = false;
  while (top.k === 'arr') { top = top.of || { k: 'any' }; list = true; }
  if (top.k !== 'obj') return { error: 'Paste a JSON object, or a list of objects. A single value has no fields to turn into a type.' };
  const types = [], used = new Set();
  const name = (n) => { let x = n, i = 2; while (used.has(x)) x = n + i++; used.add(x); return x; };
  const T = {
    go: { int: 'int64', float: 'float64', str: 'string', bool: 'bool', any: 'any', arr: (t) => `[]${t}`, nul: (t) => (t.startsWith('[]') || t === 'any' ? t : `*${t}`) },
    python: { int: 'int', float: 'float', str: 'str', bool: 'bool', any: 'Any', arr: (t) => `list[${t}]`, nul: (t) => `${t} | None` },
    rust: { int: 'i64', float: 'f64', str: 'String', bool: 'bool', any: 'serde_json::Value', arr: (t) => `Vec<${t}>`, nul: (t) => `Option<${t}>` },
    java: { int: 'long', float: 'double', str: 'String', bool: 'boolean', any: 'Object', arr: (t) => `List<${{ long: 'Long', double: 'Double', boolean: 'Boolean' }[t] || t}>`, nul: (t) => ({ long: 'Long', double: 'Double', boolean: 'Boolean' }[t] || t) },
    csharp: { int: 'long', float: 'double', str: 'string', bool: 'bool', any: 'object', arr: (t) => `List<${t}>`, nul: (t) => `${t}?` },
  }[lang];
  const typeOf = (s, hint, opt) => {
    let t;
    if (!s || s.k === 'null' || s.k === 'any') t = T.any;
    else if (s.k === 'arr') t = T.arr(typeOf(s.of, cSingular(hint), false));
    else if (s.k === 'obj') t = walk(s, hint);
    else t = T[s.k];
    return (s?.nul || opt) && t !== T.any ? T.nul(t) : t;
  };
  const walk = (s, hint) => {
    const id = name(cPascal(hint)), fields = [];
    types.push({ id, fields });
    for (const [k, x] of s.f) fields.push({ key: k, opt: x.n < s.n, type: typeOf(x.t, k, x.n < s.n) });
    return id;
  };
  walk(top, rootName);
  types.reverse(); // nested types first, the root last
  const out = [];
  if (lang === 'go') {
    out.push(...types.map(({ id, fields }) => {
      const nm = (k) => { const p = cWords(k).map((w) => (GO_CAPS.has(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(''); return !p ? 'Field' : /^\d/.test(p) ? 'N' + p : p; };
      const w = Math.max(...fields.map((f) => nm(f.key).length), 0), tw = Math.max(...fields.map((f) => f.type.length), 0);
      return `type ${id} struct {\n${fields.map((f) => `\t${nm(f.key).padEnd(w)} ${f.type.padEnd(tw)} \`json:"${f.key}${f.opt ? ',omitempty' : ''}"\``).join('\n')}\n}`;
    }));
    if (list) out.push(`// The JSON is a list: decode it into []${types.at(-1).id}.`);
  } else if (lang === 'python') {
    out.push('from __future__ import annotations\n\nfrom dataclasses import dataclass\nfrom typing import Any');
    out.push(...types.map(({ id, fields }) => `@dataclass\nclass ${id}:\n${fields.length ? [...fields.filter((f) => !f.opt), ...fields.filter((f) => f.opt)].map((f) => {
      const n = kw('python', cSnake(f.key));
      return `    ${n}: ${f.type}${f.opt ? ' = None' : ''}${n !== f.key ? `  # "${f.key}"` : ''}`;
    }).join('\n') : '    pass'}`));
    if (list) out.push(`# The JSON is a list of ${types.at(-1).id}.`);
  } else if (lang === 'rust') {
    out.push('use serde::{Deserialize, Serialize};');
    out.push(...types.map(({ id, fields }) => `#[derive(Debug, Clone, Serialize, Deserialize)]\npub struct ${id} {\n${fields.map((f) => {
      const n = kw('rust', cSnake(f.key));
      return `${n !== f.key ? `    #[serde(rename = "${f.key}")]\n` : ''}${f.opt ? '    #[serde(skip_serializing_if = "Option::is_none", default)]\n' : ''}    pub ${n}: ${f.type},`;
    }).join('\n')}\n}`));
    if (list) out.push(`// The JSON is a list: Vec<${types.at(-1).id}>.`);
  } else if (lang === 'java') {
    out.push('import com.fasterxml.jackson.annotation.JsonProperty;\nimport java.util.List;');
    out.push(...types.map(({ id, fields }) => `public record ${id}(\n${fields.map((f) => {
      const n = kw('java', cCamel(f.key));
      return `    ${n !== f.key ? `@JsonProperty("${f.key}") ` : ''}${f.type} ${n}`;
    }).join(',\n')}\n) {}`));
    if (list) out.push(`// The JSON is a list: List<${types.at(-1).id}>.`);
  } else {
    out.push('using System.Collections.Generic;\nusing System.Text.Json.Serialization;');
    out.push(...types.map(({ id, fields }) => `public class ${id}\n{\n${fields.map((f) => {
      let n = cPascal(f.key); if (n === id) n += 'Value';
      return `    [JsonPropertyName("${f.key}")]\n    public ${f.type} ${n} { get; set; }${/^(string|List<)/.test(f.type) || types.some((t) => t.id === f.type) ? ' = default!;' : ''}`;
    }).join('\n\n')}\n}`));
    if (list) out.push(`// The JSON is a list: List<${types.at(-1).id}>.`);
  }
  return { code: out.join('\n\n') + '\n', types: types.length };
}

// ---- line tools ----
export const LINE_SORTS = [['none', 'Keep order'], ['az', 'A → Z'], ['za', 'Z → A'], ['num', 'Numbers'], ['len', 'Length']];
// linesRun: trim, drop empty lines, remove repeats, sort, reverse — in that order. Counts come back too.
export function linesRun(text, { sort = 'none', unique = false, icase = false, trim = false, empty = false, reverse = false } = {}) {
  let ls = text.replace(/\r\n?/g, '\n').split('\n');
  if (ls.length > 1 && ls.at(-1) === '') ls.pop();
  const before = ls.length;
  if (trim) ls = ls.map((l) => l.trim());
  if (empty) ls = ls.filter((l) => l.trim());
  const seen = new Map();
  for (const l of ls) { const k = icase ? l.toLowerCase() : l; seen.set(k, (seen.get(k) || 0) + 1); }
  const repeats = [...seen].filter(([, n]) => n > 1).length;
  if (unique) { const got = new Set(); ls = ls.filter((l) => { const k = icase ? l.toLowerCase() : l; if (got.has(k)) return false; got.add(k); return true; }); }
  const col = new Intl.Collator(undefined, { numeric: true, sensitivity: icase ? 'base' : 'variant' });
  const num = (l) => { const m = /-?\d+(\.\d+)?/.exec(l); return m ? Number(m[0]) : Infinity; };
  if (sort === 'az' || sort === 'za') ls.sort(col.compare);
  if (sort === 'za') ls.reverse();
  if (sort === 'num') ls.sort((a, b) => num(a) - num(b) || col.compare(a, b));
  if (sort === 'len') ls.sort((a, b) => a.length - b.length || col.compare(a, b));
  if (reverse) ls.reverse();
  return { text: ls.join('\n'), before, after: ls.length, repeats };
}

// ---- fake data. Stable for a seed, so the same seed gives the same rows. Emails, phones, IPs and links use the
// ranges set aside for examples (example.com, 555-01xx, 192.0.2.x), so nothing points at a real person or server.
const FIRST = 'Aarav Aisha Alex Amara Ana Ben Camila Chen Chloe Daniel Diego Elena Emma Ethan Fatima Grace Hana Hugo Ibrahim Isla Jamal Jin Julia Kai Lara Leo Lina Lucas Maya Mei Mia Noah Nora Omar Priya Rafael Rosa Sam Sara Sofia Tariq Theo Uma Wei Yara Yusuf Zoe'.split(' ');
const LAST = 'Adams Ahmed Alvarez Brown Chen Costa Das Dubois Evans Fischer Garcia Gupta Haddad Ito Jensen Khan Kim Kowalski Lee Lopez Martin Mensah Moreau Murphy Nakamura Nguyen Novak Okafor Patel Rossi Santos Schmidt Silva Singh Smith Suzuki Tanaka Torres Wang Weber Yilmaz Zhang'.split(' ');
const CITY = [['Lisbon', 'Portugal'], ['Toronto', 'Canada'], ['Pune', 'India'], ['Osaka', 'Japan'], ['Nairobi', 'Kenya'], ['Austin', 'United States'], ['Lyon', 'France'], ['Leeds', 'United Kingdom'], ['Bogotá', 'Colombia'], ['Seoul', 'South Korea'], ['Munich', 'Germany'], ['Melbourne', 'Australia'], ['Accra', 'Ghana'], ['Porto Alegre', 'Brazil'], ['Kraków', 'Poland'], ['Hanoi', 'Vietnam']];
const CO1 = 'Blue Bright Cedar Copper Delta Echo Field Granite Harbor Iron Lumen Maple North Oak Pixel River Silver Stone Summit True'.split(' ');
const CO2 = 'Labs Systems Works Data Cloud Logic Studio Analytics Networks Robotics'.split(' ');
const LOREM = 'alpha amber anchor arrow basic beacon cable canvas cipher cobalt comet copper delta ember engine falcon fiber forest galaxy harbor island jasper kernel lantern matrix meadow nebula orbit pepper pixel quartz radar ripple saffron signal socket summit timber vector willow zenith'.split(' ');
export const FAKE_TYPES = {
  id: 'counting from 1', uuid: 'random UUID v4', firstName: 'first name', lastName: 'last name', name: 'full name', email: 'at example.com',
  username: 'user name', phone: '555-01xx numbers', city: 'city', country: 'country', company: 'company name', int: 'whole number 1–1000',
  price: 'money 1.00–999.99', bool: 'true or false', date: 'date in the last 2 years', datetime: 'ISO time in the last 2 years',
  ip: 'documentation IPs', url: 'link at example.com', word: 'one word', sentence: 'short sentence', color: 'hex color',
};
export function fakeSpec(text) {
  const fields = [], problems = [];
  text.split('\n').forEach((raw, i) => {
    const l = raw.trim(); if (!l || l.startsWith('#')) return;
    const m = /^([^:]+?)\s*:\s*(.+)$/.exec(l), key = m ? m[1] : l, type = (m ? m[2] : l).trim();
    if (type.includes('|')) fields.push({ key, pick: type.split('|').map((s) => s.trim()).filter(Boolean) });
    else if (FAKE_TYPES[type]) fields.push({ key, type });
    else problems.push({ line: i + 1, level: 'error', msg: `Unknown type "${type}". Use one of the types below, or list choices like a|b|c.` });
  });
  return { fields, problems };
}
export function fakeRows(fields, count = 10, seed = 1) {
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = (l) => l[Math.floor(rnd() * l.length)], int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
  const base = Date.UTC(2026, 11, 1);
  return Array.from({ length: count }, (_, i) => {
    const f = pick(FIRST), l = pick(LAST), place = pick(CITY), row = {};
    for (const fd of fields) {
      const when = new Date(base - int(0, 730 * 86400) * 1000);
      row[fd.key] = fd.pick ? pick(fd.pick) : {
        id: () => i + 1, uuid: () => [8, 4, 4, 4, 12].map((n, j) => Array.from({ length: n }, (_, k) => (j === 2 && !k ? '4' : j === 3 && !k ? '89ab'[int(0, 3)] : int(0, 15).toString(16))).join('')).join('-'),
        firstName: () => f, lastName: () => l, name: () => `${f} ${l}`, email: () => `${f}.${l}${int(1, 99)}@example.com`.toLowerCase(),
        username: () => `${f.toLowerCase()}_${l.slice(0, 3).toLowerCase()}${int(1, 999)}`, phone: () => `+1 555 01${String(int(0, 99)).padStart(2, '0')}`,
        city: () => place[0], country: () => place[1], company: () => `${pick(CO1)} ${pick(CO2)}`, int: () => int(1, 1000),
        price: () => Math.round(int(100, 99999)) / 100, bool: () => rnd() < 0.5, date: () => when.toISOString().slice(0, 10), datetime: () => when.toISOString().replace('.000', ''),
        ip: () => `${pick(['192.0.2', '198.51.100', '203.0.113'])}.${int(1, 254)}`, url: () => `https://example.com/${pick(LOREM)}/${int(1, 9999)}`,
        word: () => pick(LOREM), sentence: () => { const s = Array.from({ length: int(4, 9) }, () => pick(LOREM)).join(' '); return s[0].toUpperCase() + s.slice(1) + '.'; },
        color: () => '#' + int(0, 0xffffff).toString(16).padStart(6, '0'),
      }[fd.type]();
    }
    return row;
  });
}
const SQL_WORDS = new Set('all and as by case check default desc end from group index key limit order primary select table to user values when where'.split(' '));
export function fakeAs(rows, fmt = 'json', table = 'items') {
  if (fmt === 'json') return JSON.stringify(rows, null, 2) + '\n';
  if (fmt === 'ndjson') return rows.map((r) => JSON.stringify(r)).join('\n') + '\n';
  const keys = Object.keys(rows[0] || {});
  if (fmt === 'csv') { const c = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v)); return [keys.map(c).join(','), ...rows.map((r) => keys.map((k) => c(r[k])).join(','))].join('\n') + '\n'; }
  const q = (v) => (typeof v === 'number' ? String(v) : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : `'${String(v).replace(/'/g, "''")}'`);
  const id = (k) => (/^[a-z_][a-z0-9_]*$/.test(k) && !SQL_WORDS.has(k) ? k : `"${k.replace(/"/g, '""')}"`);
  return rows.length ? `INSERT INTO ${id(table)} (${keys.map(id).join(', ')}) VALUES\n${rows.map((r) => `  (${keys.map((k) => q(r[k])).join(', ')})`).join(',\n')};\n` : '';
}

// ---- hidden and look-alike characters ----
const HC = new Map([
  [' ', ['No-break space', 'space', ' ']], [' ', ['Narrow no-break space', 'space', ' ']], [' ', ['Figure space', 'space', ' ']],
  [' ', ['Thin space', 'space', ' ']], [' ', ['Hair space', 'space', ' ']], ['　', ['Ideographic space', 'space', ' ']], [' ', ['Math space', 'space', ' ']],
  [' ', ['En quad', 'space', ' ']], [' ', ['Em quad', 'space', ' ']], [' ', ['En space', 'space', ' ']], [' ', ['Em space', 'space', ' ']],
  [' ', ['Three-per-em space', 'space', ' ']], [' ', ['Four-per-em space', 'space', ' ']], [' ', ['Six-per-em space', 'space', ' ']], [' ', ['Punctuation space', 'space', ' ']],
  ['​', ['Zero-width space', 'invisible', '']], ['‌', ['Zero-width non-joiner', 'invisible', '']], ['‍', ['Zero-width joiner', 'invisible', '']],
  ['⁠', ['Word joiner', 'invisible', '']], ['﻿', ['Byte order mark', 'invisible', '']], ['­', ['Soft hyphen', 'invisible', '']], ['᠎', ['Mongolian vowel separator', 'invisible', '']],
  ['‎', ['Left-to-right mark', 'bidi', '']], ['‏', ['Right-to-left mark', 'bidi', '']], ['؜', ['Arabic letter mark', 'bidi', '']],
  ['‪', ['Left-to-right embedding', 'bidi', '']], ['‫', ['Right-to-left embedding', 'bidi', '']], ['‬', ['Pop directional formatting', 'bidi', '']],
  ['‭', ['Left-to-right override', 'bidi', '']], ['‮', ['Right-to-left override', 'bidi', '']], ['⁦', ['Left-to-right isolate', 'bidi', '']],
  ['⁧', ['Right-to-left isolate', 'bidi', '']], ['⁨', ['First strong isolate', 'bidi', '']], ['⁩', ['Pop directional isolate', 'bidi', '']],
  ['‘', ['Left single quote', 'typo', "'"]], ['’', ['Right single quote', 'typo', "'"]], ['“', ['Left double quote', 'typo', '"']], ['”', ['Right double quote', 'typo', '"']],
  ['′', ['Prime', 'typo', "'"]], ['″', ['Double prime', 'typo', '"']], ['–', ['En dash', 'typo', '-']], ['—', ['Em dash', 'typo', '-']], ['−', ['Minus sign', 'typo', '-']],
  ['‐', ['Hyphen', 'typo', '-']], ['‑', ['Non-breaking hyphen', 'typo', '-']], ['…', ['Ellipsis', 'typo', '...']],
  [' ', ['Line separator', 'line', '\n']], [' ', ['Paragraph separator', 'line', '\n']], ['\r', ['Carriage return (Windows line end)', 'line', '']],
]);
const LOOK = { а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', ј: 'j', ѕ: 's', ԁ: 'd', ɡ: 'g', А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', Х: 'X', І: 'I', Ј: 'J', Ѕ: 'S', ο: 'o', ν: 'v', Α: 'A', Β: 'B', Ε: 'E', Ζ: 'Z', Η: 'H', Ι: 'I', Κ: 'K', Μ: 'M', Ν: 'N', Ο: 'O', Ρ: 'P', Τ: 'T', Υ: 'Y', Χ: 'X' };
export const HIDDEN_KINDS = [['invisible', 'Invisible'], ['bidi', 'Direction marks'], ['space', 'Odd spaces'], ['control', 'Control'], ['lookalike', 'Look-alike letters'], ['typo', 'Curly quotes, dashes'], ['line', 'Line ends']];
// hiddenAt: what a character is, or null if it's plain. Look-alikes count only inside words that also have Latin
// letters (so Russian or Greek text isn't flagged), and a joiner next to an emoji is part of that emoji.
function hiddenAt(t, i) {
  const ch = t[i], cp = ch.codePointAt(0);
  if (HC.has(ch)) {
    if (ch === '\r' && t[i + 1] === '\n') return { ch, name: 'Windows line end (CR LF)', kind: 'line', fix: '' };
    if (ch === '‍' && /\p{Extended_Pictographic}/u.test(t.slice(Math.max(0, i - 2), i) + t.slice(i + 1, i + 3))) return null;
    const [name, kind, fix] = HC.get(ch); return { ch, name, kind, fix };
  }
  if ((cp < 32 && ch !== '\n' && ch !== '\t') || cp === 127 || (cp >= 0x80 && cp < 0xa0)) return { ch, name: 'Control character', kind: 'control', fix: '' };
  if (ch in LOOK) {
    let a = i, b = i; while (a > 0 && /\p{L}/u.test(t[a - 1])) a--; while (b < t.length - 1 && /\p{L}/u.test(t[b + 1])) b++;
    if (/[A-Za-z]/.test(t.slice(a, b + 1))) return { ch, name: `Look-alike of "${LOOK[ch]}" (${/[Ͱ-Ͽ]/.test(ch) ? 'Greek' : 'Cyrillic'})`, kind: 'lookalike', fix: LOOK[ch] };
  }
  return null;
}
export function hiddenScan(text) {
  const by = new Map(); let line = 1;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\n') { line++; continue; }
    const h = hiddenAt(text, i); if (!h) continue;
    const k = h.name; const e = by.get(k) || { ...h, code: 'U+' + h.ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0'), count: 0, lines: [] };
    e.count++; if (e.lines.at(-1) !== line && e.lines.length < 20) e.lines.push(line);
    by.set(k, e);
  }
  const order = HIDDEN_KINDS.map(([k]) => k);
  return [...by.values()].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || b.count - a.count);
}
// hiddenParts: the text split into plain runs and flagged characters, for drawing. hiddenClean: the fixed text.
export function hiddenParts(text) {
  const parts = []; let plain = '';
  for (let i = 0; i < text.length; i++) { const h = hiddenAt(text, i); if (h) { if (plain) parts.push(plain); plain = ''; parts.push(h); } else plain += text[i]; }
  if (plain) parts.push(plain);
  return parts;
}
export function hiddenClean(text, kinds = new Set(['invisible', 'bidi', 'space', 'control', 'lookalike'])) {
  let o = '';
  for (let i = 0; i < text.length; i++) { const h = hiddenAt(text, i); o += h && kinds.has(h.kind) ? h.fix : text[i]; }
  return o;
}

// contrastFix: the nearest text colour (mixed toward black or white) that reaches `target` on bg, or null if neither can.
export function contrastFix(fg, bg, target) {
  const mix = (to, t) => ({ r: Math.round(fg.r + (to - fg.r) * t), g: Math.round(fg.g + (to - fg.g) * t), b: Math.round(fg.b + (to - fg.b) * t) });
  const tries = [0, 255].map((to) => {
    if (contrast(mix(to, 1), bg) < target) return null;
    let lo = 0, hi = 1;
    for (let k = 0; k < 20; k++) { const m = (lo + hi) / 2; if (contrast(mix(to, m), bg) >= target) hi = m; else lo = m; }
    return { t: hi, c: mix(to, hi) };
  }).filter(Boolean).sort((a, b) => a.t - b.t);
  return tries[0]?.c || null;
}
export const hex6 = ({ r, g, b }) => '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');

// ---- 5.4 tools: user agent, semver, Markdown table, CSS units, hex ----

// uaParse reads a User-Agent string. Order matters: Edge, Opera and Samsung also say "Chrome", and Chrome also says "Safari".
const UA_BROWSERS = [
  ['Edge', /Edg(?:e|A|iOS)?\/([\d.]+)/], ['Opera', /(?:OPR|Opera)\/([\d.]+)/], ['Samsung Internet', /SamsungBrowser\/([\d.]+)/],
  ['Vivaldi', /Vivaldi\/([\d.]+)/], ['Yandex', /YaBrowser\/([\d.]+)/], ['UC Browser', /UCBrowser\/([\d.]+)/],
  ['Firefox', /(?:Firefox|FxiOS)\/([\d.]+)/], ['Chrome', /(?:Chrome|CriOS)\/([\d.]+)/],
  ['Internet Explorer', /(?:MSIE |Trident\/.*rv:)([\d.]+)/], ['Safari', /Version\/([\d.]+).*Safari/],
];
const UA_BOT = /([\w.-]*(?:bot|crawler|spider|slurp)[\w.-]*|facebookexternalhit|curl|wget|python-requests|go-http-client|okhttp|axios|postmanruntime|headlesschrome|lighthouse)(?:\/([\d.]+))?/i;
const WIN_NT = { '10.0': '10 or 11', '6.3': '8.1', '6.2': '8', '6.1': '7', '6.0': 'Vista', '5.1': 'XP' };
export function uaParse(ua) {
  const s = String(ua || '').trim(), r = { browser: '', version: '', engine: '', os: '', osVersion: '', device: 'Desktop', model: '', cpu: '', bot: '', frozen: false };
  if (!s) return r;
  const bot = UA_BOT.exec(s);
  if (bot) { r.bot = bot[1] + (bot[2] ? ' ' + bot[2] : ''); r.device = 'Bot'; }
  for (const [name, re] of UA_BROWSERS) { const m = re.exec(s); if (m) { r.browser = name; r.version = m[1]; break; } }
  const ios = /\b(iPhone|iPad|iPod)\b.*? OS (\d+(?:_\d+)*)/.exec(s);
  let m;
  if (ios) { r.os = ios[1] === 'iPad' ? 'iPadOS' : 'iOS'; r.osVersion = ios[2].replace(/_/g, '.'); r.model = ios[1]; }
  else if ((m = /Windows NT ([\d.]+)/.exec(s))) { r.os = 'Windows'; r.osVersion = WIN_NT[m[1]] || m[1]; r.frozen = m[1] === '10.0'; }
  else if ((m = /Android ?([\d.]*)/.exec(s))) {
    r.os = 'Android'; r.osVersion = m[1];
    const model = /Android[^;)]*;(?: [a-z]{2}[-_][a-zA-Z]{2};)? ([^;)]+?)(?: Build\/|\))/.exec(s);
    if (model && model[1] !== 'K') r.model = model[1].trim();
    r.frozen = /Android 10; K\)/.test(s);
  } else if ((m = /Mac OS X (\d+(?:[_.]\d+)*)/.exec(s))) { r.os = 'macOS'; r.osVersion = m[1].replace(/_/g, '.'); r.frozen = r.osVersion === '10.15.7'; }
  else if (/CrOS/.test(s)) r.os = 'ChromeOS';
  else if ((m = /(Ubuntu|Fedora|Debian|Linux)/.exec(s))) r.os = m[1];
  if (ios || /CriOS|FxiOS|EdgiOS/.test(s)) r.engine = 'WebKit';
  else if (/Trident\//.test(s)) r.engine = 'Trident';
  else if (/Edge\/\d/.test(s)) r.engine = 'EdgeHTML';
  else if (/Chrome\/|Chromium\//.test(s)) r.engine = 'Blink';
  else if (/Gecko\/\d/.test(s)) r.engine = 'Gecko';
  else if (/AppleWebKit\//.test(s)) r.engine = 'WebKit';
  if (!r.bot) r.device = /iPad|Tablet/.test(s) || (/Android/.test(s) && !/Mobile/.test(s)) ? 'Tablet' : /Mobi|iPhone|iPod|Android/.test(s) ? 'Mobile' : /SmartTV|SMART-TV|Tizen|Web0S/.test(s) ? 'TV' : 'Desktop';
  r.cpu = /x86_64|Win64|x64|amd64|WOW64/i.test(s) ? 'x86, 64-bit' : /arm64|aarch64/i.test(s) ? 'ARM, 64-bit' : /armv\d|arm;/i.test(s) ? 'ARM' : /i[3-6]86/.test(s) ? 'x86, 32-bit' : '';
  return r;
}
export const uaLine = (r) => [r.bot || [r.browser, r.version.split('.')[0]].filter(Boolean).join(' '), [r.os, r.osVersion].filter(Boolean).join(' '), r.device].filter(Boolean).join(' · ') || 'Not recognised';

// Semantic versions and npm-style ranges (^ ~ x * hyphen ||), so you can check what a package.json range allows.
const SV = /^\s*[v=]?\s*(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?\s*$/;
export function svParse(s) {
  const m = SV.exec(s);
  return m ? { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] ? m[4].split('.') : [], build: m[5] || '' } : null;
}
export const svText = (v) => `${v.major}.${v.minor}.${v.patch}${v.pre.length ? '-' + v.pre.join('.') : ''}`;
export function svCompare(a, b) {
  for (const k of ['major', 'minor', 'patch']) if (a[k] !== b[k]) return a[k] < b[k] ? -1 : 1;
  if (!a.pre.length || !b.pre.length) return Math.sign(b.pre.length - a.pre.length); // a release is above its pre-releases
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
    const x = a.pre[i], y = b.pre[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (x === y) continue;
    const nx = /^\d+$/.test(x), ny = /^\d+$/.test(y);
    if (nx && ny) return +x < +y ? -1 : 1;
    if (nx !== ny) return nx ? -1 : 1;
    return x < y ? -1 : 1;
  }
  return 0;
}
const SV_PART = /^[v=]?(\d+|[xX*])?(?:\.(\d+|[xX*]))?(?:\.(\d+|[xX*]))?(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;
const svV = (ma, mi, pa, pre = []) => ({ major: ma, minor: mi, patch: pa, pre, build: '' });
// one token (op + partial version) → comparators, the way npm desugars it.
function svToken(op, ver) {
  const m = SV_PART.exec(ver);
  if (!m) throw new Error(`"${op}${ver}" is not a version or range.`);
  const x = (p) => p === undefined || /^[xX*]$/.test(p);
  const [ma, mi, pa] = [m[1], m[2], m[3]].map((p) => (x(p) ? null : +p)), pre = m[4] ? m[4].split('.') : [];
  if (ma === null) return op === '<' || op === '>' ? [{ op: '<', v: svV(0, 0, 0, ['0']) }] : [];
  const lo = svV(ma, mi ?? 0, pa ?? 0, pre), Z = ['0'];
  const up = mi === null ? svV(ma + 1, 0, 0, Z) : pa === null ? svV(ma, mi + 1, 0, Z) : null; // end of an x-range
  if (op === '^') {
    const hi = ma > 0 || mi === null ? svV(ma + 1, 0, 0, Z) : mi > 0 || pa === null ? svV(0, mi + 1, 0, Z) : svV(0, 0, pa + 1, Z);
    return [{ op: '>=', v: lo }, { op: '<', v: hi }];
  }
  if (op === '~' || op === '~>') return [{ op: '>=', v: lo }, { op: '<', v: mi === null ? svV(ma + 1, 0, 0, Z) : svV(ma, mi + 1, 0, Z) }];
  if (op === '' || op === '=') return up ? [{ op: '>=', v: lo }, { op: '<', v: up }] : [{ op: '=', v: lo }];
  if (op === '>') return up ? [{ op: '>=', v: up.pre.length ? { ...up, pre: [] } : up }] : [{ op: '>', v: lo }];
  if (op === '>=') return [{ op: '>=', v: lo }];
  if (op === '<') return [{ op: '<', v: up ? { ...lo, pre: Z } : lo }];
  if (op === '<=') return up ? [{ op: '<', v: up }] : [{ op: '<=', v: lo }];
  throw new Error(`Unknown operator "${op}".`);
}
// svRange: "^1.2 || >=3.0.0 <3.5" → a list of sets; a version matches when it meets every comparator of one set.
export function svRange(text) {
  const t = String(text).trim();
  return (t === '' ? ['*'] : t.split('||')).map((part) => {
    const hy = /^\s*(\S+)\s+-\s+(\S+)\s*$/.exec(part);
    if (hy) {
      const hi = svToken('<=', hy[2]);
      return [...svToken('>=', hy[1]), ...hi];
    }
    const toks = part.replace(/(\^|~>?|[<>]=?|=)\s+/g, '$1').trim().split(/\s+/).filter(Boolean);
    return toks.flatMap((tok) => { const m = /^(\^|~>?|[<>]=?|=)?(.*)$/.exec(tok); return svToken(m[1] || '', m[2]); });
  });
}
const svTest = (v, { op, v: w }) => { const c = svCompare(v, w); return op === '<' ? c < 0 : op === '<=' ? c <= 0 : op === '>' ? c > 0 : op === '>=' ? c >= 0 : c === 0; };
export function svSatisfies(v, sets) {
  return sets.some((set) => set.every((c) => svTest(v, c)) &&
    // npm rule: a pre-release only matches when the range names a pre-release of the same x.y.z
    (!v.pre.length || set.some((c) => c.v.pre.length && !(c.v.pre.length === 1 && c.v.pre[0] === '0') && c.v.major === v.major && c.v.minor === v.minor && c.v.patch === v.patch)));
}
// svExplain: the sets in plain comparators, with the "-0" lower bound trick hidden.
export const svExplain = (sets) => sets.map((set) => (set.length ? set.map((c) => c.op + svText(c.v).replace(/-0$/, '')).join(' ') : 'any version')).join('  or  ');

// mdTable: rows (the first is the header) → a GitHub Markdown table with lined-up columns.
// align: 'auto' (numbers right), 'left', 'center', 'right', or a list per column ('l' | 'c' | 'r' | '').
const mdNum = /^-?[\d,]*\.?\d+%?$/;
export function mdTable(rows, align = 'auto', pad = true) {
  const w = Math.max(...rows.map((r) => r.length));
  const cells = rows.map((r) => Array.from({ length: w }, (_, i) => String(r[i] ?? '').trim().replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>')));
  const al = Array.from({ length: w }, (_, i) => {
    if (Array.isArray(align)) return align[i] || '';
    if (align !== 'auto') return align[0];
    const body = cells.slice(1).map((r) => r[i]).filter(Boolean);
    return body.length && body.every((c) => mdNum.test(c)) ? 'r' : '';
  });
  const len = (c) => [...c].length;
  const wid = al.map((a, i) => Math.max(3, ...cells.map((r) => len(r[i]))));
  const fit = (c, i) => {
    if (!pad) return c;
    const room = wid[i] - len(c);
    return al[i] === 'r' ? ' '.repeat(room) + c : al[i] === 'c' ? ' '.repeat(room >> 1) + c + ' '.repeat(room - (room >> 1)) : c + ' '.repeat(room);
  };
  const dash = (a, i) => { const n = pad ? wid[i] : 3; return a === 'l' ? ':' + '-'.repeat(n - 1) : a === 'r' ? '-'.repeat(n - 1) + ':' : a === 'c' ? ':' + '-'.repeat(n - 2) + ':' : '-'.repeat(n); };
  const line = (r) => '| ' + r.map(fit).join(' | ') + ' |';
  return [line(cells[0]), '| ' + al.map(dash).join(' | ') + ' |', ...cells.slice(1).map(line)].join('\n');
}
const MD_SEP = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
// mdRows: what was pasted → rows. A Markdown table (to tidy it), a JSON list of objects, or CSV/TSV (a copy from Excel or Sheets is TSV).
export function mdRows(text) {
  const t = text.trim();
  if (!t) return { rows: [] };
  const lines = t.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length >= 2 && lines[0].includes('|') && MD_SEP.test(lines[1])) {
    const cells = (l) => l.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
    const align = cells(lines[1]).map((c) => (c.startsWith(':') && c.endsWith(':') ? 'c' : c.endsWith(':') ? 'r' : c.startsWith(':') ? 'l' : ''));
    return { from: 'Markdown', align, rows: [cells(lines[0]), ...lines.slice(2).map(cells)] };
  }
  if (/^[[{]/.test(t)) {
    let v;
    try { v = JSON.parse(t); } catch (e) { return { rows: [], error: `Not valid JSON: ${e.message}` }; }
    const list = Array.isArray(v) ? v : [v];
    if (!list.length || !list.every((o) => o && typeof o === 'object')) return { rows: [], error: 'Use a JSON list of objects, such as [{"name":"Ada"}].' };
    if (list.every(Array.isArray)) return { from: 'JSON', rows: list.map((r) => r.map((c) => (c !== null && typeof c === 'object' ? JSON.stringify(c) : String(c ?? '')))) };
    const keys = [...new Set(list.flatMap((o) => Object.keys(o)))];
    return { from: 'JSON', rows: [keys, ...list.map((o) => keys.map((k) => (o[k] !== null && typeof o[k] === 'object' ? JSON.stringify(o[k]) : String(o[k] ?? ''))))] };
  }
  try {
    const d = guessDelim(t);
    return { from: d === '\t' ? 'TSV' : 'CSV', rows: csvRows(t, d) };
  } catch (e) { return { rows: [], error: e.message }; }
}
export const csvFromRows = (rows) => rows.map((r) => r.map((c) => (/[",\n\r]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n');

// CSS lengths: one value in every common unit, and fluid clamp() sizes.
export const CSS_UNITS = ['px', 'rem', 'em', '%', 'pt', 'vw', 'vh', 'vmin', 'vmax', 'in', 'cm', 'mm'];
const CSS_ABS = { px: 1, pt: 96 / 72, pc: 16, in: 96, cm: 96 / 2.54, mm: 96 / 25.4, q: 96 / 101.6 };
export function cssLen(s) {
  const m = /^\s*(-?\d*\.?\d+)\s*(px|rem|em|pt|pc|in|cm|mm|q|vw|vh|vmin|vmax|%)?\s*;?\s*$/i.exec(s);
  return m ? { n: +m[1], unit: (m[2] || 'px').toLowerCase() } : null;
}
// c: { root, parent, vw, vh } in px.
const cssPer = (unit, c) => CSS_ABS[unit] ?? { rem: c.root, em: c.parent, '%': c.parent / 100, vw: c.vw / 100, vh: c.vh / 100, vmin: Math.min(c.vw, c.vh) / 100, vmax: Math.max(c.vw, c.vh) / 100 }[unit];
const css4 = (x) => String(+x.toFixed(4));
export const cssAll = (len, c) => { const px = len.n * cssPer(len.unit, c); return CSS_UNITS.map((u) => [u, css4(px / cssPer(u, c)) + u]); };
// cssClamp: a size that grows from minPx at a minVw-wide screen to maxPx at maxVw. rem + vw keeps browser zoom working.
export function cssClamp(minPx, maxPx, minVw, maxVw, root = 16) {
  if (!(maxVw > minVw)) return { error: 'The wide screen must be wider than the narrow one.' };
  const slope = (maxPx - minPx) / (maxVw - minVw), base = minPx - slope * minVw;
  const lo = Math.min(minPx, maxPx), hi = Math.max(minPx, maxPx), sign = base < 0 ? '-' : '+';
  return { css: `clamp(${css4(lo / root)}rem, ${css4(slope * 100)}vw ${sign} ${css4(Math.abs(base) / root)}rem, ${css4(hi / root)}rem)`, at: (w) => Math.min(hi, Math.max(lo, base + slope * w)) };
}

// Hex: the usual ways to write bytes in code (the dump itself is hexDump above).
export const HEX_FORMATS = [['plain', 'Hex'], ['spaced', 'Spaced'], ['escaped', '\\x'], ['c', 'C array'], ['base64', 'Base64']];
export function hexAs(bytes, fmt) {
  const hx = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'));
  if (fmt === 'spaced') return hx.join(' ');
  if (fmt === 'escaped') return hx.map((x) => '\\x' + x).join('');
  if (fmt === 'c') return `{\n${hx.map((x) => '0x' + x).reduce((a, x, i) => a + (i % 12 ? ', ' : i ? ',\n  ' : '  ') + x, '')}\n}`;
  if (fmt === 'base64') { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); }
  return hx.join('');
}
// hexParse: hex in any of the forms above (0x, \x, spaces, commas, braces) → bytes; null when it is not hex.
export function hexParse(s) {
  const t = String(s).replace(/0x|\\x/gi, '').replace(/[\s,{};:]/g, '');
  if (!t || t.length % 2 || /[^0-9a-f]/i.test(t)) return null;
  return Uint8Array.from(t.match(/../g), (x) => parseInt(x, 16));
}

// ---- 5.5: CSS and HTML formatting, HTML to JSX, SVG optimizing, gradients and shadows, .gitignore, TOTP, text encryption ----

// CSS: a small scanner that keeps strings, comments and url(...) intact.
function cssTopSplit(t, ch) {
  const parts = []; let depth = 0, q = '', start = 0;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '\\') i++; else if (c === q) q = ''; continue; }
    if (c === '"' || c === "'") q = c;
    else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (c === ch && !depth) { parts.push(t.slice(start, i)); start = i + 1; }
  }
  parts.push(t.slice(start));
  return parts;
}
function cssDecl(t) {
  if (t.startsWith('@') || t.startsWith('/*')) return t;
  const p = cssTopSplit(t, ':');
  if (p.length < 2) return t;
  return `${p[0].trim()}: ${p.slice(1).join(':').trim()}`;
}
function cssSel(t, pad) {
  if (t.startsWith('@')) return t;
  return cssTopSplit(t, ',').map((x) => x.trim()).filter(Boolean).join(',\n' + pad);
}
export function cssFormat(src, indent = '  ') {
  const out = []; let depth = 0, buf = '', paren = 0;
  const pad = () => indent.repeat(depth);
  const flush = (semi) => { const t = buf.trim(); buf = ''; if (t && t !== ';') out.push(pad() + cssDecl(t) + (semi && !t.endsWith(';') && !t.endsWith('*/') ? ';' : '')); };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < src.length && src[j] !== c && src[j] !== '\n') { if (src[j] === '\\') j++; j++; }
      buf += src.slice(i, j + 1); i = j; continue;
    }
    if (c === '/' && src[i + 1] === '*') {
      let j = src.indexOf('*/', i + 2); if (j < 0) j = src.length;
      const com = src.slice(i, j + 2);
      if (buf.trim()) buf += com; else out.push(pad() + com.trim());
      i = j + 1; continue;
    }
    if (/\s/.test(c)) { if (buf && !buf.endsWith(' ')) buf += ' '; continue; }
    if (c === '(') paren++; else if (c === ')') paren = Math.max(0, paren - 1);
    if (paren) { buf += c; continue; }
    if (c === '{') { const sel = buf.trim().replace(/\s+/g, ' '); buf = ''; out.push(pad() + cssSel(sel, pad()) + ' {'); depth++; continue; }
    if (c === ';') { buf += ';'; flush(false); continue; }
    if (c === '}') {
      flush(true);
      depth = Math.max(0, depth - 1);
      if (out.length && out[out.length - 1].endsWith('{')) out[out.length - 1] += '}'; else out.push(pad() + '}');
      if (!depth) out.push('');
      continue;
    }
    buf += c;
  }
  flush(false);
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}
export function cssMinify(src) {
  let out = '', ws = false;
  const NO_AFTER = '{};,>~:(!', NO_BEFORE = '{};,>~)!';
  const put = (s) => { if (ws && out && !NO_AFTER.includes(out[out.length - 1]) && !NO_BEFORE.includes(s[0])) out += ' '; ws = false; out += s; };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < src.length && src[j] !== c && src[j] !== '\n') { if (src[j] === '\\') j++; j++; }
      put(src.slice(i, j + 1)); i = j; continue;
    }
    if (c === '/' && src[i + 1] === '*') {
      let j = src.indexOf('*/', i + 2); if (j < 0) j = src.length;
      if (src[i + 2] === '!') put(src.slice(i, j + 2)); else ws = true; // /*! ... */ is a licence: keep it
      i = j + 1; continue;
    }
    if (/\s/.test(c)) { ws = true; continue; }
    if (c === '}' && out.endsWith(';')) out = out.slice(0, -1);
    put(c);
  }
  return out.trim();
}

// HTML: a forgiving tokenizer (text, tags, comments, doctype). It only reads the markup, never runs it.
const H_VOID = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
const H_INLINE = new Set('a abbr b bdi bdo br button cite code data del dfn em i img input ins kbd label mark meter output progress q s samp select small span strong sub sup svg textarea time u var wbr'.split(' '));
export function htmlTokens(src, raw = ['script', 'style', 'textarea', 'pre']) {
  const toks = []; let i = 0;
  const rawSet = new Set(raw);
  while (i < src.length) {
    if (src.startsWith('<!--', i)) {
      let j = src.indexOf('-->', i + 4); j = j < 0 ? src.length : j + 3;
      toks.push({ t: 'comment', v: src.slice(i + 4, Math.max(i + 4, j - 3)) }); i = j; continue;
    }
    if (src[i] === '<' && (src[i + 1] === '!' || src[i + 1] === '?')) {
      let j = src.indexOf('>', i); j = j < 0 ? src.length : j + 1;
      toks.push({ t: 'decl', v: src.slice(i, j) }); i = j; continue;
    }
    const close = /^<\/([A-Za-z][\w:.-]*)\s*>/.exec(src.slice(i, i + 200));
    if (close) { toks.push({ t: 'close', name: close[1] }); i += close[0].length; continue; }
    const open = /^<([A-Za-z][\w:.-]*)/.exec(src.slice(i, i + 200));
    if (open) {
      const name = open[1], attrs = []; let j = i + open[0].length, self = false;
      while (j < src.length) {
        while (/\s/.test(src[j] || '')) j++;
        if (src[j] === '>') { j++; break; }
        if (src.startsWith('/>', j)) { self = true; j += 2; break; }
        if (j >= src.length) break;
        const an = /^[^\s"'>/=]+/.exec(src.slice(j)) || [src[j]];
        let a = an[0]; j += a.length;
        while (/\s/.test(src[j] || '')) j++;
        let v = null;
        if (src[j] === '=') {
          j++; while (/\s/.test(src[j] || '')) j++;
          const q = src[j];
          if (q === '"' || q === "'") { const e = src.indexOf(q, j + 1); const end = e < 0 ? src.length : e; v = src.slice(j + 1, end); j = end + 1; }
          else { const m = /^[^\s>]*/.exec(src.slice(j))[0]; v = m.replace(/\/$/, ''); j += v.length; }
        }
        if (a !== '/') attrs.push([a, v]);
      }
      toks.push({ t: 'open', name, attrs, self });
      i = j;
      const low = name.toLowerCase();
      if (rawSet.has(low) && !self) {
        const re = new RegExp(`</${low}\\s*>`, 'i'); re.lastIndex = 0;
        const m = re.exec(src.slice(i));
        const end = m ? i + m.index : src.length;
        if (end > i) toks.push({ t: 'raw', v: src.slice(i, end) });
        if (m) { toks.push({ t: 'close', name }); i = end + m[0].length; } else i = end;
      }
      continue;
    }
    let j = i + 1;
    while (j < src.length && !(src[j] === '<' && /[A-Za-z/!?]/.test(src[j + 1] || ''))) j++;
    toks.push({ t: 'text', v: src.slice(i, j) }); i = j;
  }
  return toks;
}
const hAttr = ([a, v]) => (v === null ? a : `${a}=${v.includes('"') ? `'${v}'` : `"${v}"`}`);
const hOpen = (k) => `<${k.name}${k.attrs.map((x) => ' ' + hAttr(x)).join('')}${k.self ? ' />' : '>'}`;
const hIsBlock = (k) => !H_INLINE.has(k.name.toLowerCase());
function hDedent(v, pad) {
  const lines = v.replace(/^\s*\n/, '').replace(/\s+$/, '').split('\n');
  const min = Math.min(...lines.filter((l) => l.trim()).map((l) => /^\s*/.exec(l)[0].length));
  return lines.map((l) => (l.trim() ? pad + l.slice(min) : '')).join('\n');
}
export function htmlFormat(src, indent = '  ', width = 100) {
  const toks = htmlTokens(src), out = []; let depth = 0, line = '', openAt = -1;
  const pad = () => indent.repeat(depth);
  const flush = () => { const t = line.trim(); line = ''; if (t) { out.push(pad() + t); openAt = -1; } };
  for (let n = 0; n < toks.length; n++) {
    const k = toks[n];
    if (k.t === 'text') { line += k.v.replace(/\s+/g, ' '); continue; }
    if (k.t === 'comment' || k.t === 'decl') { flush(); out.push(pad() + (k.t === 'comment' ? `<!--${k.v}-->` : k.v)); openAt = -1; continue; }
    if (k.t === 'raw') {
      const low = (toks[n - 1]?.name || '').toLowerCase();
      if (low === 'textarea') { line += k.v; continue; }
      if (low === 'pre') { out[out.length - 1] += k.v; openAt = -2; continue; }
      if (k.v.trim()) { out.push(hDedent(k.v, pad())); openAt = -1; }
      continue;
    }
    const low = k.name.toLowerCase();
    if (k.t === 'open') {
      if (!hIsBlock(k)) { line += hOpen(k); continue; }
      flush(); out.push(pad() + hOpen(k));
      if (!k.self && !H_VOID.has(low)) { depth++; openAt = out.length - 1; } else openAt = -1;
      continue;
    }
    // close
    if (!hIsBlock(k)) { line += `</${k.name}>`; continue; }
    const t = line.trim();
    if (openAt === -2) { out[out.length - 1] += `</${k.name}>`; depth = Math.max(0, depth - 1); openAt = -1; continue; }
    if (openAt === out.length - 1 && (out[openAt] + t).length + k.name.length + 3 <= width) {
      out[openAt] += t + `</${k.name}>`; line = ''; depth = Math.max(0, depth - 1); openAt = -1; continue;
    }
    flush(); depth = Math.max(0, depth - 1); out.push(pad() + `</${k.name}>`); openAt = -1;
  }
  flush();
  return out.join('\n') + '\n';
}
export function htmlMinify(src) {
  const toks = htmlTokens(src); let out = '';
  const blockish = (k) => !k || k.t === 'comment' || k.t === 'decl' || ((k.t === 'open' || k.t === 'close') && hIsBlock(k));
  toks.forEach((k, n) => {
    if (k.t === 'comment') { if (/^\[if|^\s*\[endif/.test(k.v)) out += `<!--${k.v}-->`; return; }
    if (k.t === 'decl') { out += k.v; return; }
    if (k.t === 'raw') { const low = (toks[n - 1]?.name || '').toLowerCase(); out += low === 'pre' || low === 'textarea' ? k.v : k.v.trim(); return; }
    if (k.t === 'text') {
      if (!k.v.trim()) { if (!blockish(toks[n - 1]) && !blockish(toks[n + 1])) out += ' '; return; }
      let v = k.v.replace(/\s+/g, ' ');
      if (blockish(toks[n - 1])) v = v.replace(/^ /, '');
      if (blockish(toks[n + 1])) v = v.replace(/ $/, '');
      out += v; return;
    }
    out += k.t === 'open' ? hOpen(k).replace(' />', '/>') : `</${k.name}>`;
  });
  return out.trim();
}

// HTML to JSX: rename attributes, turn style into an object, close void tags, wrap many roots in a fragment.
const JSX_ATTRS = Object.fromEntries(('acceptCharset accessKey allowFullScreen autoCapitalize autoComplete autoFocus autoPlay cellPadding cellSpacing charSet ' +
  'className colSpan contentEditable crossOrigin dateTime encType formAction formMethod formNoValidate formTarget frameBorder ' +
  'hrefLang htmlFor httpEquiv inputMode itemProp maxLength minLength noValidate playsInline readOnly referrerPolicy rowSpan ' +
  'spellCheck srcDoc srcLang srcSet tabIndex useMap marginHeight marginWidth enterKeyHint fetchPriority viewBox preserveAspectRatio ' +
  'gradientUnits gradientTransform patternUnits patternContentUnits patternTransform clipPathUnits maskUnits maskContentUnits ' +
  'markerWidth markerHeight markerUnits refX refY stdDeviation baseFrequency numOctaves textLength lengthAdjust startOffset ' +
  'spreadMethod filterUnits primitiveUnits tableValues kernelMatrix diffuseConstant specularExponent specularConstant surfaceScale pathLength').split(' ')
  .map((a) => [a.toLowerCase(), a]));
Object.assign(JSX_ATTRS, { class: 'className', for: 'htmlFor', 'accept-charset': 'acceptCharset', 'http-equiv': 'httpEquiv' });
const camel = (s) => s.replace(/[-:]([a-z])/g, (_, c) => c.toUpperCase());
function jsxAttrName(a) {
  const low = a.toLowerCase();
  if (JSX_ATTRS[low]) return JSX_ATTRS[low];
  if (/^(data|aria)-/.test(low)) return low;
  if (/^on[a-z]+$/.test(low)) return 'on' + low[2].toUpperCase() + low.slice(3);
  return /[-:]/.test(a) ? camel(low) : a;
}
const jsStr = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;
export function cssToObject(style) {
  const parts = cssTopSplit(style, ';').map((x) => x.trim()).filter(Boolean);
  const items = parts.map((p) => {
    const kv = cssTopSplit(p, ':'); if (kv.length < 2) return null;
    const k = kv[0].trim(), v = kv.slice(1).join(':').trim();
    const key = k.startsWith('--') ? jsStr(k) : camel(k.toLowerCase().replace(/^-ms-/, 'ms-'));
    return `${key}: ${/^-?\d+(\.\d+)?$/.test(v) ? v : jsStr(v)}`;
  }).filter(Boolean);
  return `{{ ${items.join(', ')} }}`;
}
export function htmlToJsx(src, { component = '', props = false } = {}) {
  const toks = htmlTokens(src, ['script', 'style']).filter((k) => !(k.t === 'decl'));
  let roots = 0, depth = 0, out = '';
  const notes = new Set();
  toks.forEach((k, n) => {
    if (k.t === 'text') { if (!depth && k.v.trim()) roots++; out += k.v.replace(/[{}]/g, (c) => `{'${c}'}`); return; }
    if (k.t === 'comment') { if (!depth) roots++; out += `{/*${k.v.replace(/\*\//g, '* /')}*/}`; return; }
    if (k.t === 'raw') { out += '{`' + k.v.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${') + '`}'; return; }
    if (k.t === 'close') { depth = Math.max(0, depth - 1); if (!H_VOID.has(k.name.toLowerCase())) out += `</${k.name}>`; return; }
    const low = k.name.toLowerCase(), formy = ['input', 'textarea', 'select'].includes(low);
    if (!depth) roots++;
    const attrs = k.attrs.map(([a, v]) => {
      let name = jsxAttrName(a);
      if (formy && name === 'value') name = 'defaultValue';
      if (formy && name === 'checked') name = 'defaultChecked';
      if (v === null) return name;
      if (name === 'style') return `style=${cssToObject(v)}`;
      if (/^on[A-Z]/.test(name)) { notes.add('Inline event handlers became arrow functions: check what they use.'); return `${name}={() => { ${v.trim().replace(/;$/, '')}; }}`; }
      return `${name}=${v.includes('"') ? `{${jsStr(v)}}` : `"${v}"`}`;
    });
    if (!depth && props && low === 'svg') attrs.push('{...props}');
    const self = k.self || H_VOID.has(low);
    out += `<${k.name}${attrs.map((a) => ' ' + a).join('')}${self ? ' />' : '>'}`;
    if (!self) depth++;
    if (low === 'script') notes.add('React does not run <script> tags it renders: load scripts another way.');
  });
  let jsx = out.trim();
  if (roots > 1) { jsx = `<>\n  ${jsx.replace(/\n/g, '\n  ')}\n</>`; notes.add('There is more than one top element, so they are wrapped in <></>.'); }
  if (component) {
    const name = component.replace(/[-_\s]+(\w)/g, (_, c) => c.toUpperCase()).replace(/[^\w$]/g, '').replace(/^\d/, '_$&').replace(/^./, (c) => c.toUpperCase()) || 'Component';
    jsx = `export default function ${name}(${props ? 'props' : ''}) {\n  return (\n    ${jsx.replace(/\n/g, '\n    ')}\n  );\n}\n`;
  }
  return { jsx, notes: [...notes] };
}

// SVG: drop editor leftovers, comments, scripts and handlers, unused ids; round numbers; self-close empty tags.
const SVG_EDITOR = /^(inkscape|sodipodi|sketch|serif|figma|adobe|i|x|graph|a)$/;
const SVG_NUM_ATTRS = new Set('d points viewBox x y x1 y1 x2 y2 cx cy r rx ry width height transform stroke-width offset fx fy dx dy'.split(' '));
const svgRound = (s, p) => s.replace(/-?(\d+\.\d+|\.\d+)(?![\d.]*e)/gi, (m) => {
  let r = String(+(+m).toFixed(p));
  if (r.startsWith('0.')) r = r.slice(1); else if (r.startsWith('-0.')) r = '-' + r.slice(2);
  return r === '-0' ? '0' : r;
});
export function svgOptimize(src, precision = 2) {
  const toks = htmlTokens(src, ['script', 'style']);
  if (!toks.some((k) => k.t === 'open' && k.name.toLowerCase() === 'svg')) return { error: 'This has no <svg> tag. Paste the whole SVG file.' };
  const refs = new Set();
  for (const k of toks) {
    const vals = k.t === 'open' ? k.attrs.map((a) => a[1] || '') : k.t === 'raw' ? [k.v] : [];
    for (const v of vals) for (const m of v.matchAll(/#([\w.:-]+)/g)) refs.add(m[1]);
  }
  const usesXlink = toks.some((k) => k.t === 'open' && k.attrs.some(([a]) => a.startsWith('xlink:')));
  const removed = { comments: 0, editor: 0, scripts: 0, handlers: 0, ids: 0 };
  let out = '', skip = 0, skipName = '', lastOpen = -1, lastOpenName = '';
  for (let n = 0; n < toks.length; n++) {
    const k = toks[n];
    if (skip) {
      if (k.t === 'open' && k.name === skipName && !k.self) skip++;
      else if (k.t === 'close' && k.name === skipName) skip--;
      continue;
    }
    if (k.t === 'comment') { removed.comments++; continue; }
    if (k.t === 'decl') continue;
    if (k.t === 'text') { if (k.v.trim()) { out += k.v.replace(/\s+/g, ' '); lastOpen = -1; } continue; }
    if (k.t === 'raw') { if (k.v.trim()) { out += k.v.trim().replace(/\s+/g, ' '); lastOpen = -1; } continue; }
    const low = k.name.toLowerCase(), pre = low.includes(':') ? low.split(':')[0] : '';
    if (k.t === 'open') {
      const drop = low === 'script' ? 'scripts' : low === 'metadata' || (pre && SVG_EDITOR.test(pre)) ? 'editor' : '';
      if (drop) { removed[drop]++; if (!k.self) { skip = 1; skipName = k.name; } continue; }
      const attrs = [];
      for (const [a, v] of k.attrs) {
        const al = a.toLowerCase(), ap = al.includes(':') ? al.split(':')[0] : '';
        if (/^on/.test(al)) { removed.handlers++; continue; }
        if ((ap === 'xmlns' && SVG_EDITOR.test(al.split(':')[1])) || (ap && ap !== 'xmlns' && ap !== 'xlink' && ap !== 'xml' && SVG_EDITOR.test(ap))) { removed.editor++; continue; }
        if (al === 'xmlns:xlink' && !usesXlink) continue;
        if (al === 'version' || al === 'enable-background' || al === 'data-name') continue;
        if (al === 'id' && !refs.has(v)) { removed.ids++; continue; }
        if (/^(href|xlink:href)$/.test(al) && /^\s*javascript:/i.test(v || '')) { removed.handlers++; continue; }
        let val = v;
        if (val !== null && SVG_NUM_ATTRS.has(a)) {
          val = svgRound(val.trim().replace(/\s+/g, ' '), precision);
          if (a === 'd') val = val.replace(/\s*,\s*/g, ' ').replace(/\s*([a-zA-Z])\s*/g, '$1').replace(/ (-)/g, '$1');
        }
        attrs.push([a, val]);
      }
      const tag = hOpen({ name: k.name, attrs, self: k.self }).replace(' />', '/>');
      out += tag;
      if (k.self) lastOpen = -1; else { lastOpen = out.length; lastOpenName = k.name; }
      continue;
    }
    if (lastOpen === out.length && lastOpenName === k.name) out = out.slice(0, -1) + '/>';
    else out += `</${k.name}>`;
    lastOpen = -1;
  }
  let prev;
  do { prev = out; out = out.replace(/<(g|defs)\/>/g, '').replace(/<(g|defs)>\s*<\/\1>/g, ''); } while (out !== prev);
  return { svg: out.trim(), removed };
}
export function svgDataUri(svg) {
  const s = svg.replace(/\s+/g, ' ').trim().replace(/[%#<>{}|\\^`[\]]/g, encodeURIComponent);
  return 'data:image/svg+xml,' + (s.includes("'") ? s.replace(/"/g, '%22') : s.replace(/"/g, "'"));
}

// Gradients and shadows.
export function cssGradient({ type = 'linear', angle = 135, stops = [] }) {
  const list = [...stops].sort((a, b) => a.at - b.at).map((s) => `${s.color} ${Math.round(s.at)}%`).join(', ');
  if (type === 'radial') return `radial-gradient(circle, ${list})`;
  if (type === 'conic') return `conic-gradient(from ${angle}deg, ${list})`;
  return `linear-gradient(${angle}deg, ${list})`;
}
const px = (n) => (+n ? `${+n}px` : '0');
export function cssShadow(layers) {
  return layers.map((l) => `${l.inset ? 'inset ' : ''}${px(l.x)} ${px(l.y)} ${px(l.blur)}${+l.spread ? ' ' + px(l.spread) : ''} ${l.color}`).join(', ') || 'none';
}
export function hexAlpha(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return a >= 1 ? hex : `rgb(${n >> 16} ${(n >> 8) & 255} ${n & 255} / ${+(+a).toFixed(2)})`;
}

// .gitignore: our own short templates. Groups: lang, fw (frameworks and tools), os, editor.
export const GITIGNORE = {
  node: ['Node', 'lang', 'node_modules/\nnpm-debug.log*\nyarn-debug.log*\nyarn-error.log*\npnpm-debug.log*\n.npm/\n.pnpm-store/\n.yarn/cache/\n*.tsbuildinfo\ncoverage/\ndist/\nbuild/'],
  python: ['Python', 'lang', '__pycache__/\n*.py[cod]\n*.egg-info/\n.eggs/\nbuild/\ndist/\n.venv/\nvenv/\n.pytest_cache/\n.mypy_cache/\n.ruff_cache/\n.coverage\nhtmlcov/\n.ipynb_checkpoints/'],
  go: ['Go', 'lang', '*.exe\n*.test\n*.out\n/bin/\ncoverage.txt\ngo.work.sum'],
  rust: ['Rust', 'lang', '/target/\n**/*.rs.bk\n*.pdb'],
  java: ['Java', 'lang', '*.class\n*.jar\n*.war\n*.ear\nhs_err_pid*\ntarget/\n.gradle/\nbuild/\n!gradle/wrapper/gradle-wrapper.jar\nout/'],
  dotnet: ['.NET / C#', 'lang', 'bin/\nobj/\n*.user\n*.suo\n.vs/\nTestResults/\n*.nupkg\nartifacts/'],
  php: ['PHP', 'lang', '/vendor/\ncomposer.phar\n.phpunit.result.cache\n.php-cs-fixer.cache'],
  ruby: ['Ruby', 'lang', '*.gem\n/.bundle/\n/vendor/bundle/\n/log/*\n/tmp/*\n/coverage/\n.byebug_history'],
  swift: ['Swift / Xcode', 'lang', 'xcuserdata/\nDerivedData/\n*.xcuserstate\n.build/\n.swiftpm/\nPods/\n*.ipa\n*.dSYM.zip'],
  dart: ['Dart / Flutter', 'lang', '.dart_tool/\n.packages\nbuild/\n.flutter-plugins\n.flutter-plugins-dependencies\n*.iml'],
  next: ['Next.js', 'fw', '.next/\nout/\nnext-env.d.ts\n.vercel/'],
  vite: ['Vite', 'fw', 'dist/\ndist-ssr/\n*.local\n.vite/'],
  nuxt: ['Nuxt', 'fw', '.nuxt/\n.output/\n.nitro/\n.cache/'],
  django: ['Django', 'fw', '*.log\nlocal_settings.py\ndb.sqlite3\ndb.sqlite3-journal\nmedia/\nstaticfiles/'],
  rails: ['Rails', 'fw', '/log/*\n/tmp/*\n/storage/*\n/public/assets\n/public/packs\n/config/master.key\n/node_modules/'],
  laravel: ['Laravel', 'fw', '/vendor/\n/node_modules/\n/public/hot\n/public/storage\n/storage/*.key\n.phpunit.cache/'],
  android: ['Android', 'fw', '*.apk\n*.aab\n.gradle/\n/local.properties\n/build/\n/captures/\n.externalNativeBuild/\n.cxx/\n*.keystore\n*.jks'],
  terraform: ['Terraform', 'fw', '.terraform/\n*.tfstate\n*.tfstate.*\ncrash.log\n*.tfvars\n*.tfvars.json\noverride.tf\noverride.tf.json\n.terraform.tfstate.lock.info'],
  docker: ['Docker', 'fw', '.docker/\ndocker-compose.override.yml'],
  env: ['Env and secrets', 'fw', '.env\n.env.*\n!.env.example\n*.pem\n*.key\nsecrets.json'],
  logs: ['Logs and temp', 'fw', '*.log\nlogs/\n*.tmp\n*.temp\n*.swp\n*.bak\ntmp/'],
  macos: ['macOS', 'os', '.DS_Store\n.AppleDouble\n.LSOverride\n._*\n.Spotlight-V100\n.Trashes'],
  windows: ['Windows', 'os', 'Thumbs.db\nehthumbs.db\nDesktop.ini\n$RECYCLE.BIN/\n*.lnk'],
  linux: ['Linux', 'os', '*~\n.fuse_hidden*\n.directory\n.Trash-*\n.nfs*'],
  vscode: ['VS Code', 'editor', '.vscode/*\n!.vscode/settings.json\n!.vscode/tasks.json\n!.vscode/launch.json\n!.vscode/extensions.json\n*.code-workspace\n.history/'],
  jetbrains: ['JetBrains', 'editor', '.idea/\n*.iml\n*.ipr\n*.iws\nout/'],
  vim: ['Vim', 'editor', '[._]*.s[a-v][a-z]\n[._]*.sw[a-p]\nSession.vim\n.netrwhist\ntags'],
};
export function gitignoreBuild(keys) {
  const seen = new Set(), parts = [];
  for (const k of keys) {
    const g = GITIGNORE[k]; if (!g) continue;
    const lines = g[2].split('\n').filter((l) => !seen.has(l));
    lines.forEach((l) => seen.add(l));
    if (lines.length) parts.push(`# ${g[0]}\n${lines.join('\n')}`);
  }
  return parts.length ? parts.join('\n\n') + '\n' : '';
}

// TOTP / HOTP (RFC 4226, RFC 6238) with WebCrypto.
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32Decode(s) {
  const t = s.toUpperCase().replace(/[\s=-]/g, '');
  if (!t) throw new Error('The secret is empty.');
  if (/[^A-Z2-7]/.test(t)) throw new Error('A secret uses only the letters A–Z and the digits 2–7 (Base32).');
  const out = []; let bits = 0, val = 0;
  for (const c of t) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  return new Uint8Array(out);
}
export function base32Encode(bytes) {
  let out = '', bits = 0, val = 0;
  for (const b of bytes) { val = (val << 8) | b; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits) out += B32[(val << (5 - bits)) & 31];
  return out;
}
export async function hotp(key, counter, digits = 6, algo = 'SHA-1') {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: algo }, false, ['sign']);
  const msg = new DataView(new ArrayBuffer(8));
  msg.setUint32(0, Math.floor(counter / 2 ** 32)); msg.setUint32(4, counter >>> 0);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', k, msg.buffer));
  const o = mac[mac.length - 1] & 15;
  const bin = ((mac[o] & 127) << 24) | (mac[o + 1] << 16) | (mac[o + 2] << 8) | mac[o + 3];
  return String(bin % 10 ** digits).padStart(digits, '0');
}
export function otpauthParse(uri) {
  let u; try { u = new URL(uri.trim()); } catch { return { error: 'This is not a valid otpauth:// link.' }; }
  if (u.protocol !== 'otpauth:') return { error: 'The link should start with otpauth://' };
  if (u.host.toLowerCase() !== 'totp') return { error: 'Only time-based codes (otpauth://totp/...) are supported.' };
  const label = decodeURIComponent(u.pathname.replace(/^\//, '')), p = u.searchParams;
  const [li, la] = label.includes(':') ? label.split(/:(.*)/s) : ['', label];
  const algo = (p.get('algorithm') || 'SHA1').toUpperCase().replace(/^SHA(\d)/, 'SHA-$1');
  return { secret: p.get('secret') || '', issuer: p.get('issuer') || li.trim(), account: (la || '').trim(),
    digits: +(p.get('digits') || 6), period: +(p.get('period') || 30), algo: ['SHA-1', 'SHA-256', 'SHA-512'].includes(algo) ? algo : 'SHA-1' };
}
export function otpauthUri({ secret, issuer = '', account = '', digits = 6, period = 30, algo = 'SHA-1' }) {
  const label = encodeURIComponent(issuer ? `${issuer}:${account || 'user'}` : account || 'user').replace(/%3A/g, ':');
  const p = new URLSearchParams({ secret: secret.replace(/[\s=]/g, '').toUpperCase() });
  if (issuer) p.set('issuer', issuer);
  if (algo !== 'SHA-1') p.set('algorithm', algo.replace('-', ''));
  if (+digits !== 6) p.set('digits', digits);
  if (+period !== 30) p.set('period', period);
  return `otpauth://totp/${label}?${p}`;
}

// Text encryption: AES-256-GCM with a key from PBKDF2-SHA-256 (600,000 rounds).
// Output is Base64 of: version byte 1, 16-byte salt, 12-byte IV, ciphertext with its 16-byte tag.
export const ENC_ROUNDS = 600000;
async function encKey(pass, salt, rounds, use) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: rounds, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, [use]);
}
export async function aesEncrypt(text, pass, rounds = ENC_ROUNDS) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await encKey(pass, salt, rounds, 'encrypt'), new TextEncoder().encode(text)));
  const all = new Uint8Array(29 + ct.length);
  all[0] = 1; all.set(salt, 1); all.set(iv, 17); all.set(ct, 29);
  return bytesB64(all);
}
export async function aesDecrypt(b64, pass, rounds = ENC_ROUNDS) {
  let all; try { all = b64bytes(b64); } catch { throw new Error('This is not text encrypted here: it is not Base64.'); }
  if (all[0] !== 1 || all.length < 45) throw new Error('This is not text encrypted here, or it was cut short.');
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(17, 29) }, await encKey(pass, all.slice(1, 17), rounds, 'decrypt'), all.slice(29));
    return new TextDecoder().decode(pt);
  } catch { throw new Error('Wrong password, or the encrypted text was changed.'); }
}

// ---- JavaScript formatter and minifier (5.6) ----
// jsTokens splits JavaScript or TypeScript into tokens. Strings, template literals (with nested ${}), regex
// literals and comments are kept whole, so formatting never changes what is inside them.
// Each token: {t: 'w' word | 'n' number | 's' string | 'r' regex | 'c' comment | 'p' punctuation, v, nl (newlines before), sp (space before)}.
const JS_PUNCT = ['>>>=', '...', '===', '!==', '**=', '<<=', '>>=', '>>>', '&&=', '||=', '??=', '=>', '==', '!=', '<=', '>=', '&&', '||', '??', '?.', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '**', '<<', '>>'];
const JS_REGEX_AFTER = new Set('return typeof instanceof in of new delete void throw case do else yield await'.split(' '));
export function jsTokens(src) {
  const n = src.length;
  let i = 0;
  const err = (msg) => { const line = src.slice(0, i).split('\n').length, e = new Error(msg.replace(/\.$/, '') + ` (line ${line}).`); e.line = line; return e; };
  // lex reads tokens from i. Nested (inside a template's ${ }), it stops after the } that closes it.
  const lex = (nested) => {
    const out = [];
    let nl = 0, sp = false, depth = 0;
    const prev = () => { for (let k = out.length - 1; k >= 0; k--) if (out[k].t !== 'c') return out[k]; return null; };
    const regexOk = () => {
      const p = prev();
      if (!p) return true;
      if (p.t === 'w') return JS_REGEX_AFTER.has(p.v);
      if (p.t === 'n' || p.t === 's' || p.t === 'r') return false;
      return !/^[)\]]$/.test(p.v) && p.v !== '++' && p.v !== '--';
    };
    while (i < n) {
      const c = src[i];
      if (c === '\n') { nl++; i++; continue; }
      if (/\s/.test(c)) { sp = true; i++; continue; }
      if (nested && c === '}' && depth === 0) { i++; return out; }
      const start = i;
      let t, v;
      if (c === '/' && src[i + 1] === '/') { const j = src.indexOf('\n', i); i = j < 0 ? n : j; t = 'c'; }
      else if (c === '/' && src[i + 1] === '*') { const j = src.indexOf('*/', i + 2); if (j < 0) throw err('A /* comment is never closed.'); i = j + 2; t = 'c'; }
      else if (c === '"' || c === "'") {
        i++;
        while (i < n && src[i] !== c) { if (src[i] === '\n') throw err('A string is not closed before the end of its line.'); i += src[i] === '\\' ? 2 : 1; }
        if (i >= n) throw err('A string is never closed.');
        i++; t = 's';
      } else if (c === '`') {
        i++;
        for (;;) {
          if (i >= n) { i = start; throw err('A template literal (`) is never closed.'); }
          if (src[i] === '\\') { i += 2; continue; }
          if (src[i] === '`') { i++; break; }
          if (src[i] === '$' && src[i + 1] === '{') { i += 2; lex(true); continue; }
          i++;
        }
        t = 's';
      } else if (c === '/' && regexOk()) {
        i++;
        let cls = false;
        while (i < n && (cls || src[i] !== '/')) {
          if (src[i] === '\n') throw err('A regular expression is not closed before the end of its line.');
          if (src[i] === '\\') i++; else if (src[i] === '[') cls = true; else if (src[i] === ']') cls = false;
          i++;
        }
        i++;
        while (i < n && /[a-z]/i.test(src[i])) i++;
        t = 'r';
      } else if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1]))) {
        const m = /^(0[xob][0-9a-f_]+n?|(\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(e[+-]?\d+)?n?)/i.exec(src.slice(i, i + 64));
        i += m[0].length; t = 'n';
      } else if (/[\p{L}\p{Nl}$_#@\\]/u.test(c)) {
        i++;
        while (i < n && /[\p{L}\p{Nl}\p{Mn}\p{Mc}\p{Nd}\p{Pc}$_\u200c\u200d]/u.test(src[i])) i++;
        t = 'w';
      } else {
        v = JS_PUNCT.find((q) => src.startsWith(q, i)) || c;
        if (v === '?.' && /[0-9]/.test(src[i + 2])) v = '?';
        if (v === '{') depth++; else if (v === '}') depth--;
        i += v.length; t = 'p';
      }
      out.push({ t, v: v ?? src.slice(start, i), nl, sp: sp || nl > 0 });
      nl = 0; sp = false;
    }
    if (nested) throw err('A ${ in a template literal is never closed.');
    return out;
  };
  return lex(false);
}

const JS_BIN = new Set(['=', '==', '===', '!=', '!==', '+=', '-=', '*=', '/=', '%=', '**=', '<<=', '>>=', '>>>=', '&=', '|=', '^=', '&&=', '||=', '??=', '&&', '||', '??', '<=', '>=', '*', '/', '%', '**', '&', '|', '^', '<<', '>>', '>>>', '=>']);
const wordy = (k) => k && (k.t === 'w' || k.t === 'n');

// jsFormat lays code out with one statement per line, blocks indented and spaces around operators.
// Short object literals ({ a, b }) stay on one line; blank lines in the source are kept (one at most).
// Returns the text, or throws an Error for an unclosed string, comment or regex.
export function jsFormat(src, indent = '  ') {
  const tk = jsTokens(src);
  // Angle brackets that look like generics (Array<string>, Map<K, V[]>) stay tight; all others are comparisons.
  const gen = new Set();
  for (let k = 1; k < tk.length; k++) {
    if (tk[k].v !== '<' || tk[k].t !== 'p' || tk[k].sp || tk[k - 1].t !== 'w') continue;
    let d = 0;
    for (let j = k; j < Math.min(tk.length, k + 24); j++) {
      const y = tk[j];
      if (y.t === 'p' && (y.v === '<')) d++;
      else if (y.t === 'p' && (y.v === '>' || y.v === '>>')) { d -= y.v.length; if (d <= 0) { if (d === 0) for (let q = k; q <= j; q++) if (/^(<|>|>>)$/.test(tk[q].v)) gen.add(q); break; } }
      else if (!(y.t === 'w' || (y.t === 'p' && /^[,.[\]|&?]$/.test(y.v)) || y.t === 's')) break;
    }
  }
  let out = '', depth = 0, line = '', ternary = 0, glue = true;
  const stack = []; // '(' | '[' | '{' block | 'o' one-line object | 'O' multi-line object
  const cases = []; // per open bracket: is a case body indented inside it
  const flush = () => { if (line.trim()) out += indent.repeat(Math.max(depth, 0)) + line.trimEnd() + '\n'; line = ''; glue = true; };
  const top = () => stack[stack.length - 1];
  const put = (s, space) => { if (space && line && !glue && !line.endsWith(' ')) line += ' '; line += s; glue = false; };
  const tight = (s) => { line = line.replace(/ $/, '') + s; glue = false; };
  const short = (k) => {
    let d = 0, len = 0;
    for (let j = k; j < tk.length; j++) {
      const x = tk[j];
      if (x.t === 'c' || (x.t === 'p' && x.v === ';')) return false;
      if (x.t === 'w' && /^(function|return|if|for|while|const|let|var|class)$/.test(x.v)) return false;
      if (x.t === 'p' && x.v === '{' && ++d > 1) return false;
      if (x.t === 'p' && x.v === '}' && --d === 0) return len <= 60;
      len += x.v.length + 2;
    }
    return false;
  };
  for (let k = 0; k < tk.length; k++) {
    const x = tk[k], p = tk[k - 1], nx = tk[k + 1], v = x.v;
    if (x.nl > 1 && k && !line.trim() && (top() === '{' || !stack.length) && out && !out.endsWith('\n\n') && !out.endsWith('{\n')) out += '\n';
    if (x.t === 'c') {
      if (!x.nl && !line.trim() && out.endsWith('\n') && k) { out = out.slice(0, -1) + ' ' + v + '\n'; continue; } // trailing comment stays on its line
      if (x.nl && line.trim()) flush();
      put(v, true);
      if (v.startsWith('//') || x.nl || !nx || nx.nl) flush();
      continue;
    }
    if (x.t !== 'p') { // word, number, string, regex
      if (x.t === 'w' && (v === 'case' || v === 'default') && p?.v !== 'export' && p?.v !== '.' && cases[stack.length - 1]) { flush(); depth--; cases[stack.length - 1] = false; }
      put(v, true);
      continue;
    }
    if (v === '{') {
      const blockish = !p || (p.t === 'p' && /^[)\];{}]$/.test(p.v)) || p.v === '=>' || (p.t === 'w' && !/^(return|import|export|from|in|of|case|default|typeof|await|yield|throw)$/.test(p.v));
      const objCtx = !blockish || (p.t === 'p' && /^[(\[,=:?]$/.test(p.v)) || (p.t === 'w' && /^(import|export|from|return)$/.test(p.v));
      if (objCtx && short(k)) { stack.push('o'); put('{', !(p && p.t === 'p' && /^[([]$/.test(p.v))); if (nx.v !== '}') line += ' '; glue = true; continue; }
      stack.push(objCtx ? 'O' : '{'); cases[stack.length - 1] = false;
      put('{', !(p && p.t === 'p' && /^[([]$/.test(p.v)));
      if (nx && nx.t === 'p' && nx.v === '}') continue;
      flush(); depth++;
      continue;
    }
    if (v === '}') {
      if (cases[stack.length - 1]) { flush(); depth--; cases[stack.length - 1] = false; }
      const was = stack.pop();
      if (was === 'o') tight(p && p.v === '{' ? '}' : ' }');
      else if (p && p.t === 'p' && p.v === '{') tight('}');
      else { flush(); depth--; line = '}'; glue = false; }
      const joins = nx && ((nx.t === 'w' && /^(else|catch|finally)$/.test(nx.v)) || (nx.t === 'w' && nx.v === 'while' && was === '{' && tk.slice(0, k).reverse().find((t) => t.v === 'do')));
      if (joins) { line += ' '; glue = true; continue; }
      if (was === 'o' || (nx && nx.t === 'p' && /^[),;.\]?:]$|^\?\.$|^\?\?$|^(\|\||&&)$/.test(nx.v)) || (stack.length && /^[(\[]$/.test(top()))) continue;
      flush();
      continue;
    }
    if (v === '(' || v === '[') {
      const kw = p && p.t === 'w' && /^(if|for|while|switch|catch|return|typeof|await|yield|in|of|case|delete|void|throw|new|else|do|instanceof|async|extends)$/.test(p.v);
      const afterOp = p && p.t === 'p' && !/^[)\]]$/.test(p.v);
      put(v, kw || (afterOp && !glue && p.v !== '!' && p.v !== '~' && p.v !== '...')); stack.push(v); glue = true; continue;
    }
    if (v === ')' || v === ']') { stack.pop(); tight(v); continue; }
    if (v === ';') { tight(';'); if (top() === '(') { line += ' '; glue = true; } else flush(); continue; }
    if (v === ',') { tight(','); if (top() === '{' || top() === 'O') flush(); else { line += ' '; glue = true; } continue; }
    if (v === '.' || v === '?.') { tight(v); glue = true; continue; }
    if (v === '!' || v === '~' || v === '...' || v === '@' || v === '#') { put(v, true); glue = true; continue; }
    if (v === '++' || v === '--') { if (p && (p.t !== 'p' || /^[)\]]$/.test(p.v)) && !x.nl) tight(v); else { put(v, true); glue = true; } continue; }
    if ((v === '+' || v === '-') && !(p && (p.t !== 'p' || /^[)\]}]$/.test(p.v)))) { put(v, true); glue = true; continue; } // unary
    if (gen.has(k)) { tight(v); glue = v === '<'; continue; }
    if (v === '?') { ternary++; put('?', true); line += ' '; glue = true; continue; }
    if (v === ':') {
      if (ternary) { ternary--; put(':', true); line += ' '; glue = true; continue; }
      tight(':');
      const back = tk.slice(Math.max(0, k - 6), k).map((t) => t.v);
      if ((top() === '{' || !stack.length) && (back.includes('case') || back.includes('default'))) { flush(); depth++; cases[stack.length - 1] = true; continue; }
      line += ' '; glue = true; continue;
    }
    put(v, true); line += ' '; glue = true; // binary operators, =>, < and >
  }
  flush();
  return out.replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

// jsMinify drops comments (keeping /*! licence comments) and spaces. A line break stays wherever removing it could
// change the meaning through automatic semicolons, so the result always behaves like the source.
export function jsMinify(src) {
  const tk = jsTokens(src);
  let out = '';
  let last = null;
  const safeAfter = (p) => p.t === 'p' && /^[{;,(\[=:?&|!~^%*<>]$|^(=>|==|===|!=|!==|<=|>=|&&|\|\||\?\?|\+=|-=|\*=|\/=|\.\.\.|\?\.|\.)$/.test(p.v);
  const safeBefore = (x) => x.t === 'p' && /^[)\]},;.:?=]$|^(=>|==|===|!=|!==|\?\?|&&|\|\||\?\.)$/.test(x.v);
  for (const x of tk) {
    if (x.t === 'c') { if (x.v.startsWith('/*!')) { out += (out && !out.endsWith('\n') ? '\n' : '') + x.v + '\n'; last = null; } continue; }
    if (last) {
      if (x.nl && !safeAfter(last) && !safeBefore(x)) out += '\n';
      else if ((wordy(last) || last.t === 'r' || last.t === 's') && wordy(x)) out += ' ';
      else if (wordy(last) && last.t === 'n' && x.v === '.') out += ' ';
      else if (last.t === 'p' && x.t === 'p' && /[+-]$/.test(last.v) && /^[+-]/.test(x.v)) out += ' ';
      else if (last.t === 'p' && last.v === '/' && x.t === 'r') out += ' ';
    }
    out += x.v;
    last = x;
  }
  return out.trim();
}

// ---- Lorem ipsum ----
const LOREM_W = ('lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum ' +
  'curabitur pretium tincidunt lacus nunc pulvinar sapien ligula viverra vitae congue eu consequat ac felis donec et odio pellentesque diam volutpat commodo amet massa vitae tortor condimentum lacinia quis vel eros donec ac odio tempor orci dapibus ultrices iaculis nunc mattis enim ut tellus elementum sagittis vitae et leo duis ut diam quam nulla porttitor massa id neque aliquam vestibulum morbi blandit cursus risus at ultrices mi tempus imperdiet nulla malesuada pellentesque elit eget gravida cum sociis natoque penatibus magnis dis parturient montes nascetur ridiculus mus mauris vitae ultricies leo integer malesuada nunc vel risus commodo viverra maecenas accumsan lacus vel facilisis').split(' ');
const LOREM_START = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit';
// loremIpsum: {count, unit 'paragraphs' | 'sentences' | 'words' | 'list', classic (start with "Lorem ipsum…"), html, rand}.
// rand is a function returning [0, 1) so tests can pass a fixed one.
export function loremIpsum({ count = 3, unit = 'paragraphs', classic = true, html = false, rand = Math.random } = {}) {
  const pick = () => LOREM_W[Math.floor(rand() * LOREM_W.length)];
  const span = (a, b) => a + Math.floor(rand() * (b - a + 1));
  const sentence = (first) => {
    const n = span(7, 16), w = [];
    for (let i = 0; i < n; i++) w.push(pick());
    if (n > 9 && rand() < 0.5) w[span(3, n - 4)] += ',';
    let s = w.join(' ');
    if (first) s = LOREM_START + (rand() < 0.5 ? ', ' + w.slice(0, span(3, 6)).join(' ') : '');
    return s[0].toUpperCase() + s.slice(1).replace(/,$/, '') + '.';
  };
  const para = (first) => Array.from({ length: span(4, 7) }, (_, i) => sentence(first && i === 0)).join(' ');
  count = Math.max(1, Math.min(+count || 1, unit === 'words' ? 10000 : 500));
  if (unit === 'words') {
    const w = Array.from({ length: count }, pick);
    if (classic) LOREM_START.toLowerCase().replace(',', '').split(' ').slice(0, count).forEach((x, i) => { w[i] = x; });
    const s = w.join(' ');
    const t = s[0].toUpperCase() + s.slice(1) + '.';
    return html ? `<p>${t}</p>` : t;
  }
  if (unit === 'sentences') {
    const t = Array.from({ length: count }, (_, i) => sentence(classic && i === 0)).join(' ');
    return html ? `<p>${t}</p>` : t;
  }
  if (unit === 'list') {
    const items = Array.from({ length: count }, (_, i) => sentence(classic && i === 0).replace(/\.$/, ''));
    return html ? `<ul>\n${items.map((x) => `  <li>${x}</li>`).join('\n')}\n</ul>` : items.map((x) => '- ' + x).join('\n');
  }
  const ps = Array.from({ length: count }, (_, i) => para(classic && i === 0));
  return html ? ps.map((p) => `<p>${p}</p>`).join('\n\n') : ps.join('\n\n');
}

// ---- Slugs ----
const SLUG_MAP = { ß: 'ss', æ: 'ae', Æ: 'AE', œ: 'oe', Œ: 'OE', ø: 'o', Ø: 'O', đ: 'd', Đ: 'D', ð: 'd', Ð: 'D', þ: 'th', Þ: 'TH', ł: 'l', Ł: 'L', ı: 'i', ħ: 'h', ŧ: 't', ĸ: 'k', ŋ: 'ng' };
// slugify: "Héllo, Wörld & Co!" -> "hello-world-and-co". Options: sep, lower, max (cut at a word boundary), and ('and' for &, '' drops it).
export function slugify(s, { sep = '-', lower = true, max = 0, and = 'and' } = {}) {
  let t = String(s).replace(/[ßæÆœŒøØđĐðÐþÞłŁıħŧĸŋ]/g, (c) => SLUG_MAP[c]).normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  t = t.replace(/&/g, and ? ` ${and} ` : ' ').replace(/['’]/g, '');
  if (lower) t = t.toLowerCase();
  const words = t.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  let out = words.join(sep);
  if (max > 0 && out.length > max) {
    out = '';
    for (const w of words) { const next = out ? out + sep + w : w; if (next.length > max) break; out = next; }
    if (!out) out = words[0].slice(0, max);
  }
  return out;
}

// ---- Meta tags ----
const metaEsc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// metaTags builds the head tags for search and link previews. f: {title, desc, url, image, imageAlt, site, type, twitter, theme, locale}.
export function metaTags(f) {
  const L = [];
  const add = (cond, s) => { if (cond) L.push(s); };
  add(f.title, `<title>${metaEsc(f.title)}</title>`);
  add(f.desc, `<meta name="description" content="${metaEsc(f.desc)}">`);
  add(f.url, `<link rel="canonical" href="${metaEsc(f.url)}">`);
  add(f.theme, `<meta name="theme-color" content="${metaEsc(f.theme)}">`);
  L.push('', '<!-- Open Graph -->');
  L.push(`<meta property="og:type" content="${metaEsc(f.type || 'website')}">`);
  add(f.site, `<meta property="og:site_name" content="${metaEsc(f.site)}">`);
  add(f.title, `<meta property="og:title" content="${metaEsc(f.title)}">`);
  add(f.desc, `<meta property="og:description" content="${metaEsc(f.desc)}">`);
  add(f.url, `<meta property="og:url" content="${metaEsc(f.url)}">`);
  add(f.image, `<meta property="og:image" content="${metaEsc(f.image)}">`);
  add(f.image && f.imageAlt, `<meta property="og:image:alt" content="${metaEsc(f.imageAlt)}">`);
  add(f.locale, `<meta property="og:locale" content="${metaEsc(f.locale)}">`);
  L.push('', '<!-- Twitter / X -->');
  L.push(`<meta name="twitter:card" content="${f.image ? 'summary_large_image' : 'summary'}">`);
  add(f.twitter, `<meta name="twitter:site" content="${metaEsc('@' + String(f.twitter || '').replace(/^@/, ''))}">`);
  add(f.title, `<meta name="twitter:title" content="${metaEsc(f.title)}">`);
  add(f.desc, `<meta name="twitter:description" content="${metaEsc(f.desc)}">`);
  add(f.image, `<meta name="twitter:image" content="${metaEsc(f.image)}">`);
  return L.join('\n').replace(/\n\n<!-- [^>]+-->\n?$/g, '');
}
// metaCheck: advice on lengths and URLs, as [{level: 'warn' | 'info' | 'ok', msg}].
export function metaCheck(f) {
  const r = [], len = (s) => [...(s || '')].length;
  const abs = (u) => /^https?:\/\/[^/\s]+\.[^/\s]+/i.test(u);
  if (!f.title) r.push({ level: 'warn', msg: 'Add a title: it is the headline in search results and link previews.' });
  else if (len(f.title) > 60) r.push({ level: 'warn', msg: `The title is ${len(f.title)} characters; search results usually cut it near 60.` });
  else if (len(f.title) < 15) r.push({ level: 'info', msg: 'The title is short; 30 to 60 characters usually works best.' });
  if (!f.desc) r.push({ level: 'warn', msg: 'Add a description: without one, search engines pick text from the page.' });
  else if (len(f.desc) > 160) r.push({ level: 'warn', msg: `The description is ${len(f.desc)} characters; it is usually cut near 160.` });
  else if (len(f.desc) < 70) r.push({ level: 'info', msg: 'The description is short; 70 to 160 characters gives previews more to show.' });
  if (f.url && !abs(f.url)) r.push({ level: 'warn', msg: 'The page URL should be a full address starting with https://.' });
  if (!f.image) r.push({ level: 'info', msg: 'Add an image to get a large preview card when the link is shared.' });
  else if (!abs(f.image)) r.push({ level: 'warn', msg: 'The image must be a full https:// address; most apps ignore relative paths.' });
  else if (/^http:/i.test(f.image)) r.push({ level: 'warn', msg: 'Use https:// for the image; some apps refuse plain http.' });
  if (f.image && !f.imageAlt) r.push({ level: 'info', msg: 'Add image alt text for screen readers.' });
  if (!r.some((x) => x.level === 'warn')) r.unshift({ level: 'ok', msg: 'Ready to paste into your page’s <head>.' });
  return r;
}
// metaRead pulls the fields back out of pasted HTML (a whole page or just its head).
export function metaRead(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const m = (sel) => doc.querySelector(sel)?.getAttribute('content')?.trim() || '';
  return {
    title: m('meta[property="og:title"]') || doc.querySelector('title')?.textContent.trim() || m('meta[name="twitter:title"]'),
    desc: m('meta[name="description"]') || m('meta[property="og:description"]'),
    url: doc.querySelector('link[rel="canonical"]')?.getAttribute('href') || m('meta[property="og:url"]'),
    image: m('meta[property="og:image"]') || m('meta[name="twitter:image"]'),
    imageAlt: m('meta[property="og:image:alt"]'),
    site: m('meta[property="og:site_name"]'),
    type: m('meta[property="og:type"]') || 'website',
    twitter: m('meta[name="twitter:site"]'),
    theme: m('meta[name="theme-color"]'),
    locale: m('meta[property="og:locale"]'),
  };
}

// ---- Content Security Policy ----
const CSP_FETCH = 'default-src script-src script-src-elem script-src-attr style-src style-src-elem style-src-attr img-src font-src connect-src media-src object-src frame-src child-src worker-src manifest-src prefetch-src fenced-frame-src'.split(' ');
const CSP_OTHER = 'base-uri form-action frame-ancestors sandbox upgrade-insecure-requests block-all-mixed-content report-uri report-to require-trusted-types-for trusted-types plugin-types navigate-to webrtc'.split(' ');
export const CSP_DIRECTIVES = [...CSP_FETCH, ...CSP_OTHER];
const lev = (a, b) => { const d = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] !== b[j - 1])); p = t; } } return d[b.length]; };
// cspParse reads a policy from a header value, a "Content-Security-Policy: ..." line or a <meta> tag.
// Returns {directives: [{name, values, dup}], reportOnly}.
export function cspParse(text) {
  let s = text.trim(), reportOnly = false;
  const meta = /<meta[^>]+content\s*=\s*(["'])([\s\S]*?)\1/i.exec(s);
  if (meta) s = meta[2].replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const head = /^\s*(?:add_header\s+|Header\s+(?:always\s+)?set\s+)?["']?(content-security-policy(-report-only)?)["']?\s*:?\s*/i.exec(s);
  if (head) { reportOnly = !!head[2]; s = s.slice(head[0].length); }
  const q = /^(["'])([\s\S]*)\1\s*(always)?\s*;?\s*$/.exec(s);
  if (q) s = q[2];
  const seen = new Set(), directives = [];
  for (const part of s.split(';')) {
    const w = part.trim().split(/\s+/).filter(Boolean);
    if (!w.length) continue;
    const name = w[0].toLowerCase();
    directives.push({ name, values: w.slice(1), dup: seen.has(name) });
    seen.add(name);
  }
  return { directives, reportOnly };
}
// cspCheck: findings as [{level: 'bad' | 'warn' | 'info', directive, msg}], worst first.
export function cspCheck(text) {
  const { directives, reportOnly } = cspParse(text), r = [];
  if (!directives.length) return { directives, findings: [], reportOnly };
  const live = new Map(directives.filter((d) => !d.dup).map((d) => [d.name, d.values]));
  const add = (level, directive, msg) => r.push({ level, directive, msg });
  for (const d of directives) {
    if (d.dup) add('warn', d.name, `${d.name} appears twice; browsers ignore the second one.`);
    else if (!CSP_DIRECTIVES.includes(d.name)) {
      const near = CSP_DIRECTIVES.find((k) => lev(k, d.name) <= 2);
      add('bad', d.name, near ? `Unknown directive "${d.name}". Did you mean ${near}? Browsers skip it as written.` : `Unknown directive "${d.name}"; browsers skip it.`);
    }
    for (const v of d.values) if (/^(self|none|unsafe-inline|unsafe-eval|strict-dynamic|unsafe-hashes|wasm-unsafe-eval|report-sample)$/i.test(v)) add('bad', d.name, `${v} must be in single quotes: '${v}'. Without them it means a host named "${v}".`);
  }
  const script = live.get('script-src') ?? live.get('default-src');
  const scriptFrom = live.has('script-src') ? 'script-src' : 'default-src';
  if (!live.has('default-src')) add('warn', 'default-src', 'No default-src: anything without its own directive (fonts, frames, connections…) is allowed from anywhere.');
  if (!script) add('bad', 'script-src', 'Scripts are not limited at all: add script-src (or default-src).');
  else {
    const nonce = script.some((v) => /^'(nonce-|sha(256|384|512)-)/i.test(v)), dyn = script.includes("'strict-dynamic'");
    if (script.includes("'unsafe-inline'") && !nonce) add('bad', scriptFrom, "'unsafe-inline' lets injected <script> tags and onclick= handlers run, which undoes most of the protection. Use nonces or hashes.");
    else if (script.includes("'unsafe-inline'")) add('info', scriptFrom, "'unsafe-inline' is ignored here because a nonce or hash is present; it only helps very old browsers.");
    if (script.includes("'unsafe-eval'")) add('warn', scriptFrom, "'unsafe-eval' allows eval() and new Function(), a common path from injected text to running code.");
    if (script.some((v) => v === '*' || /^(https?|data|blob):$/i.test(v))) add('bad', scriptFrom, `Scripts may load from ${script.filter((v) => v === '*' || /:$/.test(v)).join(' ')}, which lets an attacker load code from almost anywhere.`);
    if (script.some((v) => /^\*\./.test(v) || /(googleapis|gstatic|cloudflare|jsdelivr|unpkg|cdnjs)\./i.test(v)) && !dyn && !nonce) add('warn', scriptFrom, 'Shared CDN or wildcard hosts often serve old libraries that can be abused to bypass the policy. Prefer nonces with \'strict-dynamic\'.');
    if (dyn && !nonce) add('warn', scriptFrom, "'strict-dynamic' needs a nonce or hash to have anything to trust.");
  }
  const obj = live.get('object-src') ?? live.get('default-src');
  if (!obj || !(obj.length === 1 && obj[0] === "'none'")) add('warn', 'object-src', "Set object-src 'none' so old plugin content (<object>, <embed>) cannot run code.");
  if (!live.has('base-uri')) add('warn', 'base-uri', "Add base-uri 'none' (or 'self'): an injected <base> tag can redirect every relative script URL.");
  if (!live.has('frame-ancestors') && !reportOnly) add('info', 'frame-ancestors', "No frame-ancestors: other sites may put this page in a frame (clickjacking). Add frame-ancestors 'none' or 'self'. It does not work in a <meta> tag.");
  if (!live.has('form-action')) add('info', 'form-action', 'No form-action: an injected form could post to any site. Add form-action \'self\'.');
  for (const [k, v] of live) if (k !== 'script-src' && k !== 'default-src' && CSP_FETCH.includes(k) && v.includes('*')) add('info', k, `${k} allows any host (*).`);
  if (live.has('style-src') && live.get('style-src').includes("'unsafe-inline'")) add('info', 'style-src', "style-src 'unsafe-inline' is common and much less risky than for scripts, but it allows CSS injection.");
  if (live.has('report-uri') && !live.has('report-to')) add('info', 'report-uri', 'report-uri still works but is deprecated; newer browsers prefer report-to.');
  if (live.has('block-all-mixed-content')) add('info', 'block-all-mixed-content', 'block-all-mixed-content is deprecated; browsers now upgrade or block mixed content by themselves.');
  if (reportOnly) add('info', '', 'This is Report-Only: browsers log problems but block nothing.');
  const order = { bad: 0, warn: 1, info: 2 };
  r.sort((a, b) => order[a.level] - order[b.level]);
  return { directives, findings: r, reportOnly };
}
// cspAs writes the policy for a server or a page. how: 'header' | 'meta' | 'nginx' | 'apache' | 'lines'.
export function cspAs(text, how) {
  const { directives, reportOnly } = cspParse(text);
  const v = directives.filter((d) => !d.dup).map((d) => [d.name, ...d.values].join(' ')).join('; ');
  const name = 'Content-Security-Policy' + (reportOnly ? '-Report-Only' : '');
  if (!v) return '';
  if (how === 'meta') return `<meta http-equiv="Content-Security-Policy" content="${v.replace(/"/g, '&quot;')}">`;
  if (how === 'nginx') return `add_header ${name} "${v}" always;`;
  if (how === 'apache') return `Header always set ${name} "${v}"`;
  if (how === 'lines') return directives.filter((d) => !d.dup).map((d) => [d.name, ...d.values].join(' ') + ';').join('\n');
  return `${name}: ${v}`;
}
export const CSP_PRESETS = {
  strict: "default-src 'self'; script-src 'nonce-{RANDOM}' 'strict-dynamic'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  static: "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'; upgrade-insecure-requests",
  api: "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
};

// ---- docker run to Compose ----
const yq = (s) => (/^[A-Za-z0-9_./~][\w./@:=+~-]*$/.test(s) && !/^(true|false|yes|no|on|off|null|y|n)$/i.test(s) && !/^[\d.:+-]+$/.test(s) && !/:$/.test(s) ? s : JSON.stringify(s));
// dockerRunParse turns one docker run (or podman run) command into a service. Returns {name, svc, volumes, networks, notes}.
const DR_BOOL = new Set(['-d', '--detach', '-i', '--interactive', '-t', '--tty', '--rm', '--privileged', '--init', '--read-only', '-P', '--publish-all', '--sig-proxy']);
function dockerRunOne(words) {
  let k = words.findIndex((w) => w === 'run');
  if (k < 0) throw new Error('This is not a docker run command.');
  const svc = {}, notes = [], volumes = new Set(), networks = new Set();
  const list = (key, v) => { (svc[key] ||= []).push(v); };
  let name = '', image = '', i = k + 1;
  const flags = [];
  while (i < words.length) {
    let w = words[i];
    if (!w.startsWith('-') || w === '-') break;
    if (w === '--') { i++; break; }
    let val;
    if (w.startsWith('--') && w.includes('=')) { val = w.slice(w.indexOf('=') + 1); w = w.slice(0, w.indexOf('=')); }
    else if (/^-[a-zA-Z]{2,}$/.test(w)) { // -dit, or -p8080:80 style
      const chars = [...w.slice(1)];
      if (chars.every((c) => DR_BOOL.has('-' + c))) { chars.forEach((c) => flags.push(['-' + c])); i++; continue; }
      val = w.slice(2); w = w.slice(0, 2);
    }
    if (DR_BOOL.has(w)) { flags.push([w]); i++; continue; }
    if (val === undefined) { val = words[i + 1]; i += 2; } else i++;
    if (val === undefined) throw new Error(`${w} needs a value.`);
    flags.push([w, val]);
  }
  image = words[i] || '';
  if (!image) throw new Error('No image name was found after the options.');
  const cmd = words.slice(i + 1);
  for (const [f, v] of flags) {
    switch (f) {
      case '--name': name = v; svc.container_name = v; break;
      case '-p': case '--publish': list('ports', v); break;
      case '--expose': list('expose', v); break;
      case '-v': case '--volume': {
        const src = v.split(':')[0];
        if (v.includes(':') && !/^[./~$]/.test(src) && !/^[a-zA-Z]:\\/.test(src)) volumes.add(src);
        list('volumes', v); break;
      }
      case '--mount': {
        const o = Object.fromEntries(v.split(',').map((p) => { const [a, ...b] = p.split('='); return [a, b.join('=') || 'true']; }));
        const m = { type: o.type || 'volume' };
        if (o.source || o.src) m.source = o.source || o.src;
        m.target = o.target || o.destination || o.dst;
        if (o.readonly || o.ro) m.read_only = true;
        if (m.type === 'volume' && m.source) volumes.add(m.source);
        list('volumes', m); break;
      }
      case '--tmpfs': list('tmpfs', v); break;
      case '-e': case '--env': list('environment', v); break;
      case '--env-file': list('env_file', v); break;
      case '-l': case '--label': list('labels', v); break;
      case '--restart': svc.restart = v; break;
      case '--network': case '--net':
        if (/^(bridge|host|none)$/.test(v) || v.startsWith('container:')) svc.network_mode = v; else { list('networks', v); networks.add(v); }
        break;
      case '--network-alias': notes.push(`--network-alias ${v}: add it under networks.<name>.aliases.`); break;
      case '-w': case '--workdir': svc.working_dir = v; break;
      case '-u': case '--user': svc.user = v; break;
      case '-h': case '--hostname': svc.hostname = v; break;
      case '--entrypoint': svc.entrypoint = v; break;
      case '--cap-add': list('cap_add', v); break;
      case '--cap-drop': list('cap_drop', v); break;
      case '--device': list('devices', v); break;
      case '--dns': list('dns', v); break;
      case '--add-host': list('extra_hosts', v); break;
      case '--security-opt': list('security_opt', v); break;
      case '--sysctl': list('sysctls', v); break;
      case '--ulimit': { const [a, b] = v.split('='); (svc.ulimits ||= {})[a] = b && b.includes(':') ? { soft: +b.split(':')[0], hard: +b.split(':')[1] } : +b; break; }
      case '-m': case '--memory': svc.mem_limit = v; break;
      case '--memory-reservation': svc.mem_reservation = v; break;
      case '--cpus': svc.cpus = v; break;
      case '--shm-size': svc.shm_size = v; break;
      case '--pid': svc.pid = v; break;
      case '--ipc': svc.ipc = v; break;
      case '--platform': svc.platform = v; break;
      case '--pull': svc.pull_policy = v; break;
      case '--stop-signal': svc.stop_signal = v; break;
      case '--stop-timeout': svc.stop_grace_period = v + 's'; break;
      case '--log-driver': (svc.logging ||= {}).driver = v; break;
      case '--log-opt': { const [a, ...b] = v.split('='); ((svc.logging ||= {}).options ||= {})[a] = b.join('='); break; }
      case '--health-cmd': (svc.healthcheck ||= {}).test = ['CMD-SHELL', v]; break;
      case '--health-interval': (svc.healthcheck ||= {}).interval = v; break;
      case '--health-timeout': (svc.healthcheck ||= {}).timeout = v; break;
      case '--health-retries': (svc.healthcheck ||= {}).retries = +v; break;
      case '--health-start-period': (svc.healthcheck ||= {}).start_period = v; break;
      case '--gpus': svc.deploy = { resources: { reservations: { devices: [{ driver: 'nvidia', count: v === 'all' ? 'all' : +v || 1, capabilities: ['gpu'] }] } } }; break;
      case '--link': list('links', v); notes.push('--link is a legacy feature; services on the same Compose network already reach each other by name.'); break;
      case '-i': case '--interactive': svc.stdin_open = true; break;
      case '-t': case '--tty': svc.tty = true; break;
      case '--privileged': svc.privileged = true; notes.push('privileged: true gives the container nearly full access to the host. Keep it only if you need it.'); break;
      case '--init': svc.init = true; break;
      case '--read-only': svc.read_only = true; break;
      case '-d': case '--detach': case '--rm': case '--sig-proxy': break;
      case '-P': case '--publish-all': notes.push('-P (publish all) has no Compose twin; list the ports you need under ports.'); break;
      default: notes.push(`${f}${v !== undefined ? ' ' + v : ''} was not converted; add it by hand if you need it.`);
    }
  }
  if (flags.some(([f]) => f === '--rm')) notes.push('--rm is dropped: Compose removes containers with docker compose down.');
  svc.image = image;
  if (cmd.length) svc.command = cmd;
  const base = image.split('/').pop().split(/[:@]/)[0];
  return { name: slugify(name || base, { sep: '-' }) || 'app', svc, volumes, networks, notes };
}
// yamlOut: a small YAML writer for the shapes above (strings, numbers, booleans, lists, objects).
function yamlOut(v, ind) {
  const pad = '  '.repeat(ind);
  if (Array.isArray(v)) return v.map((x) => (x && typeof x === 'object' ? `${pad}- ${yamlOut(x, ind + 1).trimStart()}` : `${pad}- ${typeof x === 'string' ? yq(x) : x}`)).join('\n');
  return Object.entries(v).map(([k, x]) => {
    if (x && typeof x === 'object') return Object.keys(x).length || x.length ? `${pad}${k}:\n${yamlOut(x, ind + 1)}` : `${pad}${k}: {}`;
    return `${pad}${k}: ${typeof x === 'string' ? yq(x) : x}`;
  }).join('\n');
}
const DR_ORDER = ['image', 'container_name', 'hostname', 'platform', 'pull_policy', 'restart', 'entrypoint', 'command', 'working_dir', 'user', 'ports', 'expose', 'environment', 'env_file', 'volumes', 'tmpfs', 'networks', 'network_mode', 'links', 'extra_hosts', 'dns', 'labels', 'healthcheck', 'logging', 'cap_add', 'cap_drop', 'devices', 'security_opt', 'sysctls', 'ulimits', 'privileged', 'init', 'read_only', 'stdin_open', 'tty', 'pid', 'ipc', 'shm_size', 'mem_limit', 'mem_reservation', 'cpus', 'stop_signal', 'stop_grace_period', 'deploy'];
// dockerRunToCompose: one or more docker run commands (one per line, or joined with && or ;) to a compose.yaml.
// Returns {yaml, notes, count} or {error}.
export function dockerRunToCompose(text) {
  const cmds = text.replace(/\\\r?\n/g, ' ').split(/\n|&&|;(?=\s*(?:sudo\s+)?(?:docker|podman))/).map((s) => s.trim()).filter((s) => s && !s.startsWith('#'));
  if (!cmds.length) return { error: 'Paste a docker run command.' };
  const services = {}, vols = new Set(), nets = new Set(), notes = [];
  try {
    for (const c of cmds) {
      const w = shellWords(c);
      while (w[0] === 'sudo' || w[0] === '$') w.shift();
      if (!/^(docker|podman)$/.test(w[0])) throw new Error(`"${c.slice(0, 40)}" does not start with docker or podman.`);
      if (w[1] === 'container') w.splice(1, 1);
      if (w[1] !== 'run') throw new Error(`Only docker run commands can be converted (found "${w[0]} ${w[1] || ''}").`);
      const r = dockerRunOne(w);
      let name = r.name, n = 2;
      while (services[name]) name = `${r.name}-${n++}`;
      services[name] = Object.fromEntries(DR_ORDER.filter((k) => k in r.svc).map((k) => [k, r.svc[k]]));
      r.volumes.forEach((v) => vols.add(v)); r.networks.forEach((v) => nets.add(v));
      notes.push(...r.notes.map((x) => (cmds.length > 1 ? `${name}: ${x}` : x)));
    }
  } catch (e) { return { error: e.message }; }
  let y = 'services:\n' + yamlOut(services, 1);
  if (vols.size) y += '\n\nvolumes:\n' + [...vols].map((v) => `  ${yq(v)}:`).join('\n');
  if (nets.size) y += '\n\nnetworks:\n' + [...nets].map((v) => `  ${yq(v)}:\n    external: true`).join('\n');
  if (nets.size) notes.push('Networks are marked external because docker run expects them to exist already. Remove "external: true" to let Compose create them.');
  return { yaml: y + '\n', notes, count: cmds.length };
}

// ---- Easing ----
// bezierParse reads "cubic-bezier(.17,.67,.83,.67)", four bare numbers, or a keyword. x values must be 0 to 1.
export const EASE_KEYWORDS = { linear: [0, 0, 1, 1], ease: [0.25, 0.1, 0.25, 1], 'ease-in': [0.42, 0, 1, 1], 'ease-out': [0, 0, 0.58, 1], 'ease-in-out': [0.42, 0, 0.58, 1] };
export function bezierParse(s) {
  const t = s.trim().toLowerCase().replace(/;$/, '');
  if (EASE_KEYWORDS[t]) return EASE_KEYWORDS[t];
  const m = /^(?:cubic-bezier\()?\s*([-\d.e]+)\s*[,\s]\s*([-\d.e]+)\s*[,\s]\s*([-\d.e]+)\s*[,\s]\s*([-\d.e]+)\s*\)?$/.exec(t);
  if (!m) return null;
  const p = m.slice(1).map(Number);
  if (p.some((v) => !Number.isFinite(v)) || p[0] < 0 || p[0] > 1 || p[2] < 0 || p[2] > 1) return null;
  return p;
}
// bezierAt: the eased progress (y) at time x for curve p, by solving x(t) with Newton steps and a bisection fallback.
export function bezierAt(p, x) {
  const [x1, y1, x2, y2] = p;
  const f = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  const df = (a, b, t) => 3 * a * (1 - t) ** 2 + 6 * (b - a) * t * (1 - t) + 3 * (1 - b) * t * t;
  let t = x;
  for (let i = 0; i < 8; i++) { const e = f(x1, x2, t) - x, d = df(x1, x2, t); if (Math.abs(e) < 1e-7) return f(y1, y2, t); if (Math.abs(d) < 1e-6) break; t -= e / d; }
  let lo = 0, hi = 1; t = x;
  for (let i = 0; i < 40; i++) { const v = f(x1, x2, t); if (Math.abs(v - x) < 1e-7) break; if (v < x) lo = t; else hi = t; t = (lo + hi) / 2; }
  return f(y1, y2, t);
}
export const bezierCss = (p) => `cubic-bezier(${p.map((v) => +v.toFixed(2)).join(', ')})`;

// ---- Favicons ----
// icoPack wraps PNG images ([{size, bytes}]) in one .ico file (PNG-in-ICO, read by every current browser).
export function icoPack(pngs) {
  const head = 6 + 16 * pngs.length, total = head + pngs.reduce((s, p) => s + p.bytes.length, 0);
  const b = new Uint8Array(total), v = new DataView(b.buffer);
  v.setUint16(2, 1, true); v.setUint16(4, pngs.length, true);
  let off = head;
  pngs.forEach((p, i) => {
    const e = 6 + 16 * i;
    b[e] = p.size >= 256 ? 0 : p.size; b[e + 1] = p.size >= 256 ? 0 : p.size;
    v.setUint16(e + 4, 1, true); v.setUint16(e + 6, 32, true);
    v.setUint32(e + 8, p.bytes.length, true); v.setUint32(e + 12, off, true);
    b.set(p.bytes, off); off += p.bytes.length;
  });
  return b;
}
// zipStore builds a .zip with no compression from [{name, bytes}]. PNGs are already compressed, so nothing is lost.
export function zipStore(files) {
  const enc = new TextEncoder(), parts = [], dir = [];
  let off = 0;
  for (const f of files) {
    const name = enc.encode(f.name), crc = parseInt(crc32(f.bytes), 16) >>> 0;
    const loc = new Uint8Array(30 + name.length), lv = new DataView(loc.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(8, 0, true);
    lv.setUint16(12, 0x21, true); // 1980-01-01 00:00
    lv.setUint32(14, crc, true); lv.setUint32(18, f.bytes.length, true); lv.setUint32(22, f.bytes.length, true);
    lv.setUint16(26, name.length, true); loc.set(name, 30);
    const cen = new Uint8Array(46 + name.length), cv = new DataView(cen.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(14, 0x21, true);
    cv.setUint32(16, crc, true); cv.setUint32(20, f.bytes.length, true); cv.setUint32(24, f.bytes.length, true);
    cv.setUint16(28, name.length, true); cv.setUint32(42, off, true); cen.set(name, 46);
    parts.push(loc, f.bytes); dir.push(cen);
    off += loc.length + f.bytes.length;
  }
  const dirLen = dir.reduce((s, d) => s + d.length, 0), end = new Uint8Array(22), ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
  ev.setUint32(12, dirLen, true); ev.setUint32(16, off, true);
  return new Blob([...parts, ...dir, end], { type: 'application/zip' });
}
export const FAVICON_SIZES = [16, 32, 48, 180, 192, 512];
export function faviconHtml({ color = '#ffffff' } = {}) {
  return [
    '<link rel="icon" href="/favicon.ico" sizes="48x48">',
    '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">',
    '<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">',
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
    '<link rel="manifest" href="/site.webmanifest">',
    `<meta name="theme-color" content="${metaEsc(color)}">`,
  ].join('\n');
}
export function webManifest({ name = 'My site', color = '#ffffff', bg = '#ffffff' } = {}) {
  return JSON.stringify({ name, short_name: name.slice(0, 12), icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }], theme_color: color, background_color: bg, display: 'standalone' }, null, 2);
}

// ---- Text encoder ----
const NATO = 'Alfa Bravo Charlie Delta Echo Foxtrot Golf Hotel India Juliett Kilo Lima Mike November Oscar Papa Quebec Romeo Sierra Tango Uniform Victor Whiskey X-ray Yankee Zulu'.split(' ');
const NATO_DIG = 'Zero One Two Three Four Five Six Seven Eight Nine'.split(' ');
const MORSE = { a: '.-', b: '-...', c: '-.-.', d: '-..', e: '.', f: '..-.', g: '--.', h: '....', i: '..', j: '.---', k: '-.-', l: '.-..', m: '--', n: '-.', o: '---', p: '.--.', q: '--.-', r: '.-.', s: '...', t: '-', u: '..-', v: '...-', w: '.--', x: '-..-', y: '-.--', z: '--..', 0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.', '.': '.-.-.-', ',': '--..--', '?': '..--..', "'": '.----.', '!': '-.-.--', '/': '-..-.', '(': '-.--.', ')': '-.--.-', '&': '.-...', ':': '---...', ';': '-.-.-.', '=': '-...-', '+': '.-.-.', '-': '-....-', _: '..--.-', '"': '.-..-.', $: '...-..-', '@': '.--.-.' };
const MORSE_BACK = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));
const ROMAN = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
export function toRoman(n) {
  if (!Number.isInteger(n) || n < 1 || n > 3999) return null;
  let s = '';
  for (const [v, r] of ROMAN) while (n >= v) { s += r; n -= v; }
  return s;
}
export function fromRoman(s) {
  const t = s.trim().toUpperCase();
  if (!/^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/.test(t) || !t) return null;
  let n = 0, i = 0;
  for (const [v, r] of ROMAN) while (t.startsWith(r, i)) { n += v; i += r.length; }
  return n;
}
const utf8 = (s) => [...new TextEncoder().encode(s)];
const utf8Back = (bytes) => { const t = new TextDecoder('utf-8', { fatal: true }); return t.decode(new Uint8Array(bytes)); };
const rot = (s, n) => s.replace(/[a-z]/gi, (c) => { const b = c <= 'Z' ? 65 : 97; return String.fromCharCode(((c.charCodeAt(0) - b + n) % 26) + b); });
// TEXT_CODES: [key, label, encode(text) -> string | null]. Encodings run on UTF-8 bytes or code points as noted.
export const TEXT_CODES = [
  ['bin', 'Binary', (s) => utf8(s).map((b) => b.toString(2).padStart(8, '0')).join(' ')],
  ['hex', 'Hex', (s) => utf8(s).map((b) => b.toString(16).padStart(2, '0')).join(' ')],
  ['oct', 'Octal', (s) => utf8(s).map((b) => b.toString(8).padStart(3, '0')).join(' ')],
  ['dec', 'Decimal bytes', (s) => utf8(s).join(' ')],
  ['uni', 'Unicode code points', (s) => [...s].map((c) => 'U+' + c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')).join(' ')],
  ['js', 'JavaScript escapes', (s) => [...s].map((c) => { const p = c.codePointAt(0); return p < 0x80 && p > 0x1f ? c : p > 0xffff ? `\\u{${p.toString(16)}}` : '\\u' + p.toString(16).padStart(4, '0'); }).join('')],
  ['nato', 'NATO alphabet', (s) => [...s].map((c) => (/[a-z]/i.test(c) ? NATO[c.toLowerCase().charCodeAt(0) - 97] : /\d/.test(c) ? NATO_DIG[+c] : c === ' ' ? '·' : c)).join(' ')],
  ['morse', 'Morse code', (s) => s.toLowerCase().split(/\s+/).filter(Boolean).map((w) => [...w].map((c) => MORSE[c] || '').filter(Boolean).join(' ')).join(' / ')],
  ['rot13', 'ROT13', (s) => rot(s, 13)],
  ['roman', 'Roman numerals', (s) => (/^\s*\d+\s*$/.test(s) ? toRoman(+s) : null)],
];
// textDecode guesses what the input is and turns it back into text. Returns {kind, label, text} or null.
export function textDecode(input) {
  const s = input.trim();
  if (!s) return null;
  const bytes = (parts, base) => { try { return utf8Back(parts.map((p) => parseInt(p, base))); } catch { return null; } };
  const tryIt = (kind, label, text) => (text == null ? null : { kind, label, text });
  if (/^[01]{8}(\s+[01]{8})*$/.test(s) || (/^[01]+$/.test(s) && s.length % 8 === 0)) return tryIt('bin', 'Binary', bytes(s.includes(' ') ? s.split(/\s+/) : s.match(/.{8}/g), 2));
  if (/^\s*([.\-]+|\/)(\s+([.\-]+|\/))*\s*$/.test(s)) return tryIt('morse', 'Morse code', s.split(/\s*\/\s*/).map((w) => w.split(/\s+/).map((c) => MORSE_BACK[c] ?? '?').join('')).join(' '));
  if (/^(U\+[0-9a-f]{4,6}\s*)+$/i.test(s)) return tryIt('uni', 'Unicode code points', s.split(/\s+/).map((p) => String.fromCodePoint(parseInt(p.slice(2), 16))).join(''));
  if (/\\u\{?[0-9a-f]{2,6}\}?|\\x[0-9a-f]{2}/i.test(s)) return tryIt('js', 'JavaScript escapes', s.replace(/\\u\{([0-9a-f]+)\}|\\u([0-9a-f]{4})|\\x([0-9a-f]{2})/gi, (_, a, b, c) => String.fromCodePoint(parseInt(a || b || c, 16))));
  const words = s.split(/[\s,]+/), natoIdx = (w) => NATO.findIndex((n) => n.toLowerCase() === w.toLowerCase().replace(/^alpha$/, 'alfa').replace(/^juliet$/, 'juliett').replace(/^xray$/, 'x-ray'));
  if (words.length > 1 && words.every((w) => w === '·' || natoIdx(w) >= 0 || NATO_DIG.some((d) => d.toLowerCase() === w.toLowerCase()))) return tryIt('nato', 'NATO alphabet', words.map((w) => (w === '·' ? ' ' : natoIdx(w) >= 0 ? String.fromCharCode(97 + natoIdx(w)) : String(NATO_DIG.findIndex((d) => d.toLowerCase() === w.toLowerCase())))).join(''));
  if (/^([0-9a-f]{2}[\s:]*)+$/i.test(s) && /[a-f]|\s/i.test(s) && s.replace(/[\s:]/g, '').length % 2 === 0) return tryIt('hex', 'Hex', bytes(s.replace(/[\s:]/g, '').match(/../g), 16));
  if (/^[0-7]{3}(\s+[0-7]{3})+$/.test(s)) return tryIt('oct', 'Octal', bytes(s.split(/\s+/), 8));
  if (/^\d{1,3}(\s+\d{1,3})+$/.test(s) && s.split(/\s+/).every((n) => +n < 256)) return tryIt('dec', 'Decimal bytes', bytes(s.split(/\s+/), 10));
  if (fromRoman(s) && /^[MDCLXVI]+$/i.test(s)) return { kind: 'roman', label: 'Roman numerals', text: String(fromRoman(s)) };
  return null;
}

// ---- HAR (HTTP Archive) ----
const HAR_TYPES = [['doc', 'Docs', /html/], ['js', 'JS', /javascript|ecmascript/], ['css', 'CSS', /css/], ['img', 'Images', /image\//], ['font', 'Fonts', /font|woff|ttf|otf/], ['xhr', 'Fetch/XHR', /json|xml|text\/plain|grpc|graphql|x-www-form/], ['media', 'Media', /video\/|audio\//]];
export const HAR_KINDS = [['all', 'All'], ...HAR_TYPES.map(([k, l]) => [k, l]), ['other', 'Other']];
const SECRET_H = /^(authorization|proxy-authorization|cookie|set-cookie|x-api-key|api-key|x-auth-token|x-csrf-token|x-xsrf-token|x-amz-security-token|x-goog-api-key)$/i;
const SECRET_Q = /^(token|access_token|id_token|refresh_token|api_key|apikey|key|secret|password|pass|pwd|auth|code|sig|signature|session|sessionid|jwt|client_secret)$/i;
// harParse reads a .har file into rows. Returns {entries, start, end, pages} or {error}.
export function harParse(text) {
  let j;
  try { j = JSON.parse(text); } catch (e) { return { error: 'This is not valid JSON, so it is not a HAR file: ' + e.message }; }
  const list = j?.log?.entries;
  if (!Array.isArray(list)) return { error: 'No log.entries found. Save the file from the browser’s Network panel with “Save all as HAR”.' };
  let start = Infinity, end = 0;
  const entries = list.map((e, i) => {
    const t0 = Date.parse(e.startedDateTime), mime = (e.response?.content?.mimeType || '').toLowerCase().split(';')[0];
    const dur = Math.max(0, +e.time || 0), status = +e.response?.status || 0;
    const kind = HAR_TYPES.find(([, , re]) => re.test(mime))?.[0] || (e._resourceType === 'fetch' || e._resourceType === 'xhr' ? 'xhr' : 'other');
    const size = Math.max(0, e.response?._transferSize ?? (e.response?.bodySize > 0 ? e.response.bodySize + Math.max(0, e.response.headersSize || 0) : e.response?.content?.size || 0));
    if (Number.isFinite(t0)) { start = Math.min(start, t0); end = Math.max(end, t0 + dur); }
    let host = '', path = e.request?.url || '';
    try { const u = new URL(e.request.url); host = u.host; path = u.pathname + u.search; } catch { /* keep the raw text */ }
    return { i, method: e.request?.method || '', url: e.request?.url || '', host, path, status, statusText: e.response?.statusText || '', mime, kind, size, time: dur, t0, timings: e.timings || {}, req: e.request || {}, res: e.response || {} };
  });
  if (!Number.isFinite(start)) start = 0;
  return { entries, start, end, total: list.length };
}
// harSecrets lists headers, cookies and query values in the file that look like credentials.
export function harSecrets(entries) {
  const found = [];
  for (const e of entries) {
    for (const [where, hs] of [['request', e.req.headers], ['response', e.res.headers]]) for (const x of hs || []) if (SECRET_H.test(x.name)) found.push({ i: e.i, where: `${where} header`, name: x.name, url: e.url });
    for (const q of e.req.queryString || []) if (SECRET_Q.test(q.name)) found.push({ i: e.i, where: 'query', name: q.name, url: e.url });
    for (const p of e.req.postData?.params || []) if (SECRET_Q.test(p.name)) found.push({ i: e.i, where: 'form field', name: p.name, url: e.url });
    if (/"(password|access_token|refresh_token|client_secret|id_token)"\s*:/i.test(e.req.postData?.text || '')) found.push({ i: e.i, where: 'request body', name: 'JSON field', url: e.url });
    if (/"(access_token|refresh_token|id_token)"\s*:/i.test(e.res.content?.text || '')) found.push({ i: e.i, where: 'response body', name: 'token', url: e.url });
  }
  return found;
}
// harRedact returns a copy of the HAR text with credentials replaced by "[removed]": secret headers, cookies,
// secret query and form values (also inside the URL), password and token fields in JSON bodies.
export function harRedact(text) {
  const j = JSON.parse(text), R = '[removed]';
  const scrubUrl = (u) => { try { const x = new URL(u); let hit = false; for (const k of [...x.searchParams.keys()]) if (SECRET_Q.test(k)) { x.searchParams.set(k, R); hit = true; } return hit ? x.toString() : u; } catch { return u; } };
  const scrubJson = (t) => (typeof t === 'string' ? t.replace(/("(?:password|passwd|access_token|refresh_token|id_token|client_secret|token|secret|api_key)"\s*:\s*)"(?:[^"\\]|\\.)*"/gi, `$1"${R}"`) : t);
  for (const e of j.log?.entries || []) {
    const rq = e.request || {}, rs = e.response || {};
    rq.url = scrubUrl(rq.url || '');
    for (const hs of [rq.headers, rs.headers]) for (const x of hs || []) if (SECRET_H.test(x.name)) x.value = R;
    for (const c of [...(rq.cookies || []), ...(rs.cookies || [])]) c.value = R;
    for (const q of rq.queryString || []) if (SECRET_Q.test(q.name)) q.value = R;
    if (rq.postData) { for (const p of rq.postData.params || []) if (SECRET_Q.test(p.name)) p.value = R; rq.postData.text = scrubJson(rq.postData.text); }
    if (rs.content) rs.content.text = scrubJson(rs.content.text);
    if (rs.redirectURL) rs.redirectURL = scrubUrl(rs.redirectURL);
  }
  return JSON.stringify(j, null, 2);
}

// ---- HTTP headers and Basic auth ----
export function basicAuth(user, pass) { return 'Basic ' + b64encode(`${user}:${pass}`); }
export function basicAuthRead(s) {
  const m = /^(?:authorization\s*:\s*)?basic\s+([A-Za-z0-9+/=_-]+)\s*$/i.exec(s.trim());
  if (!m) return null;
  try {
    const t = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
    const k = t.indexOf(':');
    return k < 0 ? null : { user: t.slice(0, k), pass: t.slice(k + 1) };
  } catch { return null; }
}
export const HEADER_INFO = {
  'accept': 'Content types the client can handle.', 'accept-encoding': 'Compression the client understands (gzip, br, zstd).', 'accept-language': 'Preferred languages.',
  'authorization': 'Credentials for this request. Treat as a secret.', 'cache-control': 'How long and where the response may be cached.', 'connection': 'Keep the connection open or close it (HTTP/1.1 only).',
  'content-encoding': 'Compression applied to the body.', 'content-length': 'Body size in bytes.', 'content-type': 'Media type of the body.', 'cookie': 'Cookies sent by the client. Treat as secret.',
  'set-cookie': 'Stores a cookie in the browser.', 'host': 'The site the request is for.', 'origin': 'The site that started a cross-site request.', 'referer': 'The page the request came from.',
  'user-agent': 'The client software.', 'etag': 'A version tag for the resource, for conditional requests.', 'last-modified': 'When the resource last changed.', 'if-none-match': 'Only send the body if the ETag changed.',
  'if-modified-since': 'Only send the body if it changed since this date.', 'location': 'Where to go next (redirects, created resources).', 'vary': 'Request headers that change the response; caches key on them.',
  'access-control-allow-origin': 'CORS: which sites may read this response.', 'access-control-allow-credentials': 'CORS: whether cookies may be sent along.', 'access-control-allow-methods': 'CORS: methods allowed for the real request.',
  'access-control-allow-headers': 'CORS: request headers allowed.', 'access-control-max-age': 'CORS: how long a preflight answer is cached.', 'access-control-expose-headers': 'CORS: response headers scripts may read.',
  'strict-transport-security': 'HSTS: browsers use HTTPS only for this site.', 'content-security-policy': 'Limits where scripts, styles and other resources may come from.', 'x-content-type-options': 'nosniff stops browsers guessing content types.',
  'x-frame-options': 'Older clickjacking guard; CSP frame-ancestors replaces it.', 'referrer-policy': 'How much of the URL is sent as Referer.', 'permissions-policy': 'Turns browser features (camera, geolocation…) on or off.',
  'cross-origin-opener-policy': 'Isolates the window from cross-site popups.', 'cross-origin-embedder-policy': 'Only load cross-site resources that opt in.', 'cross-origin-resource-policy': 'Who may embed this resource.',
  'server': 'Server software. Often trimmed so versions are not revealed.', 'x-powered-by': 'Framework name; best removed so versions are not revealed.', 'date': 'When the response was made.', 'expires': 'Old-style cache expiry date.',
  'age': 'Seconds the response has spent in a cache.', 'retry-after': 'How long to wait before trying again.', 'www-authenticate': 'How to log in (sent with 401).', 'x-forwarded-for': 'Client IP as seen by proxies.',
  'x-request-id': 'An id for tracing the request.', 'transfer-encoding': 'chunked means the body arrives in pieces.', 'upgrade': 'Switch protocols (WebSocket).', 'alt-svc': 'The same site over another protocol, such as HTTP/3.',
  'content-disposition': 'Show inline or download, and the file name.', 'pragma': 'Old HTTP/1.0 cache control.', 'link': 'Related resources (preload, next page).', 'x-xss-protection': 'Obsolete; modern browsers ignore it. Use CSP.',
};
// headersParse reads raw HTTP headers (optionally with the request or status line). Returns {start, kind, list: [{name, value}], findings}.
export function headersParse(text) {
  const lines = text.replace(/\r/g, '').split('\n');
  let start = '', kind = '';
  const list = [], findings = [];
  for (const raw of lines) {
    const l = raw.trimEnd();
    if (!l.trim()) continue;
    if (!list.length && !start && /^(HTTP\/[\d.]+\s+\d{3}|[A-Z]+\s+\S+\s+HTTP\/[\d.]+)/.test(l)) { start = l.trim(); kind = l.startsWith('HTTP/') ? 'response' : 'request'; continue; }
    if (/^\s/.test(raw) && list.length) { list[list.length - 1].value += ' ' + l.trim(); continue; }
    const m = /^-H\s+['"]?([^:'"]+):\s*(.*?)['"]?\s*\\?$/.exec(l.trim()) || /^([!#$%&'*+.^_`|~0-9A-Za-z-]+)\s*:\s*(.*)$/.exec(l.trim());
    if (m) list.push({ name: m[1].trim(), value: m[2] }); else findings.push({ level: 'warn', msg: `Not a header line: "${l.trim().slice(0, 60)}"` });
  }
  if (!kind) kind = list.some((x) => /^(set-cookie|server|strict-transport-security|content-security-policy|access-control-allow-origin|etag|last-modified|location)$/i.test(x.name)) ? 'response' : list.some((x) => /^(host|user-agent|accept|cookie|authorization|origin|referer)$/i.test(x.name)) ? 'request' : '';
  const has = (n) => list.some((x) => x.name.toLowerCase() === n);
  const counts = {};
  for (const x of list) counts[x.name.toLowerCase()] = (counts[x.name.toLowerCase()] || 0) + 1;
  for (const [n, c] of Object.entries(counts)) if (c > 1 && n !== 'set-cookie' && n !== 'link' && n !== 'vary') findings.push({ level: 'info', msg: `${n} appears ${c} times; most servers join the values with commas.` });
  if (kind === 'response') {
    for (const [n, why] of [['strict-transport-security', 'browsers may still try plain HTTP first'], ['content-security-policy', 'nothing limits where scripts can come from'], ['x-content-type-options', 'browsers may guess content types (add nosniff)'], ['referrer-policy', 'full URLs may leak to other sites']]) if (!has(n)) findings.push({ level: 'warn', msg: `No ${n}: ${why}.` });
    if (!has('content-security-policy') && !has('x-frame-options')) findings.push({ level: 'warn', msg: 'No frame protection (CSP frame-ancestors or X-Frame-Options): the page can be framed by other sites.' });
    for (const x of list) {
      const n = x.name.toLowerCase(), v = x.value;
      if (n === 'set-cookie') {
        const nm = v.split('=')[0];
        const miss = [!/;\s*secure/i.test(v) && 'Secure', !/;\s*httponly/i.test(v) && 'HttpOnly', !/;\s*samesite/i.test(v) && 'SameSite'].filter(Boolean);
        if (miss.length) findings.push({ level: 'warn', msg: `Cookie ${nm} has no ${miss.join(', ')}.` });
        if (/samesite\s*=\s*none/i.test(v) && !/;\s*secure/i.test(v)) findings.push({ level: 'bad', msg: `Cookie ${nm}: SameSite=None without Secure is rejected by browsers.` });
      }
      if (n === 'access-control-allow-origin' && v.trim() === '*' && has('access-control-allow-credentials')) findings.push({ level: 'bad', msg: 'Access-Control-Allow-Origin * with Allow-Credentials is refused by browsers.' });
      if ((n === 'server' && /\d/.test(v)) || n === 'x-powered-by') findings.push({ level: 'info', msg: `${x.name}: ${v} reveals software versions; consider removing it.` });
      if (n === 'x-xss-protection') findings.push({ level: 'info', msg: 'X-XSS-Protection is obsolete; browsers ignore it.' });
    }
  }
  return { start, kind, list, findings };
}
// headersAs writes the headers as JSON, cURL flags, a fetch() headers object or plain lines.
export function headersAs(list, how) {
  if (how === 'json') return JSON.stringify(Object.fromEntries(list.map((x) => [x.name, x.value])), null, 2);
  if (how === 'curl') return list.map((x) => `-H '${(x.name + ': ' + x.value).replace(/'/g, "'\\''")}'`).join(' \\\n');
  if (how === 'fetch') return `headers: {\n${list.map((x) => `  ${JSON.stringify(x.name)}: ${JSON.stringify(x.value)},`).join('\n')}\n}`;
  return list.map((x) => `${x.name}: ${x.value}`).join('\n');
}

// ---- Palette ----
// paletteBuild: shades for each named colour, from colorShades. colors: [{name, value}]. Returns [{name, shades}] (bad colours skipped).
export function paletteBuild(colors) {
  return colors.map((c) => { const k = colorRead(c.value || ''); return k ? { name: slugify(c.name || 'color') || 'color', shades: colorShades(k) } : null; }).filter(Boolean);
}
// paletteAs: 'css' variables, Tailwind 'tw4' (@theme) or 'tw3' (config), 'scss' or 'json'.
export function paletteAs(pal, how) {
  if (how === 'json') return JSON.stringify(Object.fromEntries(pal.map((p) => [p.name, Object.fromEntries(p.shades.map((s) => [s.step, s.hex]))])), null, 2);
  if (how === 'tw3') return `// tailwind.config.js\nmodule.exports = {\n  theme: {\n    extend: {\n      colors: {\n${pal.map((p) => `        ${/^[a-z_$][\w$]*$/i.test(p.name) ? p.name : `'${p.name}'`}: {\n${p.shades.map((s) => `          ${s.step}: '${s.hex}',`).join('\n')}\n        },`).join('\n')}\n      },\n    },\n  },\n};`;
  if (how === 'tw4') return `@theme {\n${pal.map((p) => p.shades.map((s) => `  --color-${p.name}-${s.step}: ${s.oklch};`).join('\n')).join('\n\n')}\n}`;
  if (how === 'scss') return pal.map((p) => p.shades.map((s) => `$${p.name}-${s.step}: ${s.hex};`).join('\n')).join('\n\n');
  return `:root {\n${pal.map((p) => p.shades.map((s) => `  --${p.name}-${s.step}: ${s.hex};`).join('\n')).join('\n\n')}\n}`;
}
// paletteHarmony: colours that go with hex (complement, two analogous, two triadic), same lightness and chroma in OKLCH.
export function paletteHarmony(hex) {
  const k = colorRead(hex);
  if (!k) return [];
  const [L, C, H] = polar(xyzToOklab(k.xyz));
  return [['Complement', 180], ['Analogous', -30], ['Analogous', 30], ['Triadic', 120], ['Triadic', 240]].map(([label, d]) => ({ label, hex: colorFormats(to8(srgbFit(cartesian([L, C, (H + d + 360) % 360])), 1)).hex }));
}
