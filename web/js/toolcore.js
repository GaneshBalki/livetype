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
