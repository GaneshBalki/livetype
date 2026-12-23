// /tools/{slug}: builds the tool named by #tool[data-tool]. Logic lives in
// toolcore.js; this file is only the UI. Nothing is sent to the server except
// "Share live", which starts a normal session.
import { $, toast, copy, save as saveFile, startLive } from './common.js';
import { codeView, paint, codeHtml, highlight, langOf, LANGS } from './code.js';
import { parseBytes, byteSizes, humanBytes, sshKeygen, certsFromText, certWarnings, jwtSign, jsonFormat, jsonParse, jsonText, jsonDiff, jsonPatch, jsonLines, jsonView, jsonRepair, errorSnippet, pathJoin, cronParse, cronNext, cronAs, CRON_DIALECTS, jsonToCsv, csvToJson, csvRows, b64encode, b64bytes, bytesB64, dataUri, b64notes, sniff, hexDump, bytesText, urlEncode, urlDecode, urlParts, urlLayers, urlWithParams, URL_STYLES, jwtDecode, jwtVerify, jwtWarnings, JWT_CLAIMS, parseTime, relative, timeFormats, timeFinds, timeAnnotate, zoneStamp, regexRun, regexExplain, regexPort, regexCode, regexPaste, packLink, unpackLink, CASES, convertCase, textStats, mdToHtml, HASHES, CHECKSUMS, hashBytes, hmacHex, keyBytes, hashHex, hexToB64, uuid7, uuidInfo, uuid5, UUID_NS, ulid, uuidToUlid, ulidToUuid, parseRequest, redactReq, CURL_LANGS, sqlFormat, sqlCheck, SQL_DIALECTS, openTool, password, passwordStrength, passphrase, passphraseStrength, pin, pinStrength, PW_SETS, contrast, colorRead, colorInfo, colorShades, blend, jsonToTs, baseParse, baseFormat, intBits, floatBits, floatFromBits, FLOATS, tzValid, tzFind, tzOption, tzCity, tzName, tzLocal, tzOffset, tzToUtc, tzOffsetText, tzDiffText, tzPlanner, tzRanges, tzAbbr, tzSearchNames, TZ_ALSO, tzNextChange, tzBest, gcalUrl, outlookUrl, icsEvent, yamlParse, yamlDump, subnetInfo, subnetSplit, chmodParse, chmodInfo, htmlEncode, htmlEntityCount, HTML_COMMON, ESCAPES, unescapeString, HTTP_CLASS, httpFind, jsonPath, jsonSchemaCheck, jsonSchemaInfer, composeCheck, envParse, envAs, tomlParse, tomlDump, xmlParse, xmlFormat, xmlToJson, logAnalyze, qrEncode, qrSvg, wifiQr, bcryptHash, bcryptInfo, bcryptVerify, CODE_LANGS, jsonToCode, LINE_SORTS, linesRun, FAKE_TYPES, fakeSpec, fakeRows, fakeAs, HIDDEN_KINDS, hiddenScan, hiddenParts, hiddenClean, contrastFix, hex6, uaParse, uaLine, svParse, svText, svCompare, svRange, svSatisfies, svExplain, mdTable, mdRows, csvFromRows, cssLen, cssAll, cssClamp, HEX_FORMATS, hexAs, hexParse, cssFormat, cssMinify, htmlFormat, htmlMinify, htmlToJsx, svgOptimize, svgDataUri, cssGradient, cssShadow, hexAlpha, GITIGNORE, gitignoreBuild, base32Decode, base32Encode, hotp, otpauthParse, otpauthUri, aesEncrypt, aesDecrypt, jsFormat, jsMinify, loremIpsum, slugify, metaTags, metaCheck, metaRead, cspCheck, cspAs, CSP_PRESETS, dockerRunToCompose, EASE_KEYWORDS, bezierParse, bezierCss, icoPack, zipStore, FAVICON_SIZES, faviconHtml, webManifest, TEXT_CODES, textDecode, HAR_KINDS, harParse, harSecrets, harRedact, basicAuth, basicAuthRead, HEADER_INFO, headersParse, headersAs, paletteBuild, paletteAs, paletteHarmony } from './toolcore.js';

const root = $('tool');
const id = root.dataset.tool;
const KEY = 'devshire-tool-' + id;

// ---- small DOM helpers ----
function h(tag, cls, ...kids) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const k of kids) if (k != null) e.append(k);
  return e;
}
function button(label, fn, cls = 'ghost sm') {
  const b = h('button', cls, label);
  b.type = 'button';
  b.addEventListener('click', fn);
  return b;
}
// popup: a themed panel under `anchor`, in place of the browser's own date, time and
// suggestion lists, which cannot be styled. Focus stays on `owner`, which steers it
// with the keyboard. fill(pop) draws the content and returns a key handler (or null: nothing to show).
let popN = 0;
function popup(owner, anchor, fill, role = 'listbox') {
  const pop = h('div', 'dd-menu tl-pop');
  pop.id = `tlpop${++popN}`;
  pop.setAttribute('role', role);
  pop.hidden = true;
  pop.addEventListener('mousedown', (e) => e.preventDefault()); // keep focus on the owner
  // Inside #tool, so it takes the tool's colours; added after the tool is built, so the toolbar stays first.
  queueMicrotask(() => root.append(pop));
  owner.setAttribute('aria-controls', pop.id);
  owner.setAttribute('aria-expanded', 'false');
  let keys = null;
  // place keeps it under (or over) the field as the page scrolls or a phone keyboard opens.
  const place = () => {
    const r = anchor.getBoundingClientRect(), below = innerHeight - r.bottom - 12, up = below < 240 && r.top > below;
    if (r.bottom < 0 || r.top > innerHeight) return api.hide();
    pop.style.minWidth = `${r.width}px`; pop.style.maxWidth = `${innerWidth - 16}px`;
    pop.style.top = up ? 'auto' : `${r.bottom + 4}px`;
    pop.style.bottom = up ? `${innerHeight - r.top + 4}px` : 'auto';
    pop.style.maxHeight = `${Math.max(120, Math.min(320, (up ? r.top : below) - 8))}px`;
    // After the height, so the width read below includes any scrollbar.
    pop.style.left = `${Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8))}px`;
  };
  const api = {
    get open() { return !pop.hidden; },
    show() {
      keys = fill(pop);
      if (!keys) return api.hide();
      pop.hidden = false;
      owner.setAttribute('aria-expanded', 'true');
      place();
      pop.dispatchEvent(new Event('placed'));
      place();  // the bold current entry can widen it
    },
    hide() {
      if (pop.hidden) return;
      pop.hidden = true;
      owner.setAttribute('aria-expanded', 'false');
      owner.removeAttribute('aria-activedescendant');
    },
  };
  owner.addEventListener('keydown', (e) => {
    if (!api.open) { if (e.key === 'ArrowDown' && owner.tagName === 'INPUT') e.preventDefault(), api.show(); return; }
    if (e.key === 'Escape' || e.key === 'Tab') { if (e.key === 'Escape') e.preventDefault(); api.hide(); } else if (keys(e)) e.preventDefault();
  });
  owner.addEventListener('blur', api.hide);
  addEventListener('scroll', (e) => { if (api.open && !pop.contains(e.target)) place(); }, true);
  addEventListener('resize', () => api.open && place());
  return api;
}
// zoneField: a city / time zone search field with a list (Time Zone, Timestamp and Cron use it).
let tzNames;
function zoneField(label, placeholder) {
  const names = (tzNames ??= tzSearchNames());
  const i = h('input', 'tl-field'); i.type = 'text'; i.setAttribute('aria-label', label); i.placeholder = placeholder; i.spellcheck = false;
  i.setAttribute('autocomplete', 'off'); i.setAttribute('role', 'combobox'); i.setAttribute('aria-autocomplete', 'list');
  // Suggestions: every name at first, then up to 100 matching what is typed (starts-with first).
  let typed = false;
  const m = menu(i, i, () => {
    const q = typed ? i.value.trim().toLowerCase() : '';
    // Not typed yet: the whole list, starting on the zone already in the field.
    if (!q) return [names.map((n) => [n, n]), Math.max(0, names.indexOf(i.value))];
    const hits = [...names.filter((n) => n.toLowerCase().startsWith(q)), ...names.filter((n) => !n.toLowerCase().startsWith(q) && n.toLowerCase().includes(q))];
    return [hits.slice(0, 100).map((n) => [n, n]), 0];
  }, (n) => { i.value = n; i.dispatchEvent(new Event('input')); });
  i.addEventListener('focus', () => { typed = false; i.select(); });
  i.addEventListener('click', () => m.show());
  i.addEventListener('input', (e) => { if (e.isTrusted) { typed = true; m.show(); } });
  return i;
}
// zonePick: run fn(zone) when a list entry is chosen, or on Enter / leaving the field.
function zonePick(i, fn) {
  i.addEventListener('input', () => { if (/\)\s*$/.test(i.value)) { const z = tzFind(i.value); if (z) fn(z); } });
  i.addEventListener('change', () => {
    if (!i.value.trim()) return fn(null);
    const z = tzFind(i.value);
    if (!z) { toast(`No time zone found for "${i.value.trim()}". Try a city, like London or Tokyo.`); return fn(null); }
    const also = TZ_ALSO[i.value.trim().toUpperCase()];  // a bare "IST": say which one, and what else it can mean
    if (also) toast(`${i.value.trim().toUpperCase()} is taken as ${also[0][0]}. It can also mean ${also.slice(1).map(([w]) => w).join(' or ')}: pick one from the list.`);
    fn(z);
  });
}
// menu: a popup list. entries() gives [[value, text], ...] and the index to start on.
function menu(owner, anchor, entries, pick) {
  let opts = [], vals = [], active = 0;
  const move = (i, block = 'nearest') => {
    opts[active]?.classList.remove('active');
    active = Math.max(0, Math.min(opts.length - 1, i));
    opts[active].classList.add('active');
    owner.setAttribute('aria-activedescendant', opts[active].id);
    opts[active].scrollIntoView({ block });
  };
  const choose = (i) => { p.hide(); pick(vals[i]); };
  const p = popup(owner, anchor, (pop) => {
    const [list, at] = entries();
    if (!list.length) return null;
    vals = list.map(([v]) => v);
    opts = list.map(([, t], i) => {
      const o = h('div', 'dd-opt', ...[].concat(t));
      o.id = `${pop.id}-${i}`;
      o.setAttribute('role', 'option');
      o.setAttribute('aria-selected', i === at);
      o.addEventListener('click', () => choose(i));
      return o;
    });
    pop.replaceChildren(...opts);
    active = 0;
    pop.addEventListener('placed', () => move(at, 'center'), { once: true });
    return (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') move(active + (e.key === 'ArrowDown' ? 1 : -1));
      else if (e.key === 'Enter') choose(active);
      else return false;
      return true;
    };
  });
  return p;
}
// pickBtn wraps a date or time field with a button that opens its popup (the browser's own icon is hidden).
function pickBtn(field, label, path) {
  const b = h('button', 'tl-pick-btn');
  b.type = 'button';
  b.setAttribute('aria-label', label);
  b.setAttribute('aria-haspopup', 'dialog');
  b.innerHTML = `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
  return [h('span', 'tl-pick', field, b), b];
}

// box: a panel with a small capital title, an optional right-hand slot, and a body.
function box(title, body, ...right) {
  const head = h('div', 'tl-box-head', h('span', 'tl-box-title', title), h('span', 'tl-box-right', ...right));
  return h('section', 'tl-box', head, body);
}
// fold: an extra box that starts closed, so every tool first shows just its main input and output.
// Opening one is remembered (per tool and box) for later visits. Only box names are stored, never content.
const OPENED = 'devshire-open';
const opened = () => { try { return new Set(JSON.parse(localStorage.getItem(OPENED)) || []); } catch { return new Set(); } };
function fold(title, body, ...right) {
  const k = id + ':' + title;
  const d = h('details', 'tl-box tl-fold', h('summary', 'tl-box-head', h('span', 'tl-box-title', title), h('span', 'tl-box-right', ...right)), body);
  d.open = opened().has(k);
  d.addEventListener('toggle', () => {
    const o = opened();
    if (d.open) o.add(k); else o.delete(k);
    try { localStorage.setItem(OPENED, JSON.stringify([...o])); } catch { /* private mode: just not remembered */ }
  });
  return d;
}
function area(placeholder, rows = 10) {
  const t = h('textarea', 'tl-input');
  t.placeholder = placeholder;
  t.setAttribute('aria-label', placeholder);
  t.rows = rows;
  t.spellcheck = false;
  t.setAttribute('autocapitalize', 'off');
  t.setAttribute('autocomplete', 'off');
  return t;
}
function seg(options, value, onChange, label) {
  const g = h('div', 'seg');
  g.setAttribute('role', 'group');
  g.setAttribute('aria-label', label);
  for (const [v, text] of options) {
    const b = button(text, () => { for (const x of g.children) x.setAttribute('aria-pressed', String(x === b)); onChange(v); }, '');
    b.setAttribute('aria-pressed', String(v === value));
    g.append(b);
  }
  return g;
}
function check(label, on, onChange) {
  const i = h('input');
  i.type = 'checkbox';
  i.checked = on;
  i.addEventListener('change', () => onChange(i.checked));
  return h('label', 'check', i, ' ' + label);
}
const copyBtn = (get) => button('Copy', () => { const t = get(); if (t) copy(t); else toast('Nothing to copy yet.'); }, 'ghost sm');
const bar = (...kids) => h('div', 'diff-bar tl-bar', ...kids);
const grow = () => h('span', 'tl-grow');
const example = (fn) => button('Example', fn, 'ghost sm tl-ex');
// emptyNote: what an empty result shows. "Try an example" clicks the tool's Example
// button; CSS hides it on tools that have none.
function emptyNote(msg) {
  if (!msg) return h('p', 'tl-empty');
  const ico = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  ico.setAttribute('viewBox', '0 0 24 24');
  ico.setAttribute('class', 'icon');
  ico.setAttribute('aria-hidden', 'true');
  ico.innerHTML = '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>';
  return h('div', 'tl-empty', ico, h('p', 'muted', msg), button('Try an example', () => root.querySelector('.tl-ex')?.click(), 'ghost sm tl-try'));
}
// toJson: a button that opens get()'s text in the JSON Formatter (a hand-off through sessionStorage).
const toJson = (get) => button('Open in JSON Formatter', () => { const t = get(); if (t) openTool('json', { text: t }); else toast('Nothing to open yet.'); });

// goLine: put the cursor on a line of a text box and scroll it into view.
function goLine(t, n) {
  const lines = t.value.split('\n'); const at = lines.slice(0, n - 1).reduce((a, l) => a + l.length + 1, 0);
  t.focus(); t.setSelectionRange(at, at + (lines[n - 1]?.length || 0));
  const lh = parseFloat(getComputedStyle(t).lineHeight) || 20; t.scrollTop = Math.max(0, (n - 3) * lh);
}
// issues: problems as notes; "Line n" jumps there in the text box.
function issues(list, input) {
  return list.map((p) => h('p', `tl-note tl-after tl-${p.level === 'error' ? 'bad' : p.level === 'warn' ? 'warn' : 'info'}`, p.line ? button(`Line ${p.line}`, () => goLine(input, p.line), 'ghost sm tl-lineno') : null, ' ' + p.msg));
}

// out: a read-only result area. JSON gets colours; errors are shown in red.
function out(lang) {
  const wrap = h('div', 'tl-out');
  let view = null, text = '';
  return {
    el: wrap,
    get text() { return text; },
    set(t, plain = false) { // plain: no colours (big files)
      text = t;
      if (plain) { view = null; wrap.replaceChildren(h('pre', 'tl-pre', t)); } else if (lang) {
        if (!view) { view = codeView(lang, t); wrap.replaceChildren(view); } else paint(view, lang, t);
      } else wrap.replaceChildren(h('pre', 'tl-pre', t));
      wrap.classList.remove('err');
    },
    error(msg, ...more) { text = ''; view = null; wrap.replaceChildren(h('p', 'tl-err', msg), ...more); wrap.classList.add('err'); },
    empty(msg) { text = ''; view = null; wrap.replaceChildren(emptyNote(msg)); wrap.classList.remove('err'); },
  };
}
// rows: label / value table with a copy button on each row.
function rows(list) {
  const t = h('div', 'tl-rows');
  for (const [label, value, note, help] of list) {
    const v = h('code', '', value);
    const r = h('div', 'tl-row', h('span', 'tl-row-label', label), h('span', 'tl-row-val', v, note ? h('span', 'muted small', ' ' + note) : null, help ? h('span', 'tl-row-help', help) : null));
    if (value) r.append(button('Copy', () => copy(value), 'ghost sm tl-row-copy'));
    t.append(r);
  }
  return t;
}

// fileBtn: an "Open file" button; a file dropped on target works too. onFile gets the File.
function fileBtn(target, onFile) {
  const pick = h('input');
  pick.type = 'file'; pick.hidden = true;
  pick.addEventListener('change', () => { if (pick.files[0]) onFile(pick.files[0]); pick.value = ''; });
  target.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); target.classList.add('drop'); } });
  target.addEventListener('dragleave', () => target.classList.remove('drop'));
  target.addEventListener('drop', (e) => { target.classList.remove('drop'); if (e.dataTransfer.files.length) { e.preventDefault(); onFile(e.dataTransfer.files[0]); } });
  return h('span', '', button('Open file', () => pick.click(), 'ghost sm'), pick);
}
// fileChip: stands in for a text box while a file is the input.
function fileChip(onRemove) {
  const name = h('span', 'tl-file-name');
  const el = h('div', 'tl-file', name, button('Remove file', onRemove, 'ghost sm'));
  el.hidden = true;
  return { el, show(f) { name.textContent = `${f.name} · ${bytesText(f.size)}`; el.hidden = false; }, hide() { el.hidden = true; } };
}
// drawImage shows an image Blob on a canvas. createImageBitmap needs no URL, so the page's
// security policy (images only from this site) stays as it is. Returns "W × H", or '' if it isn't an image.
async function drawImage(cv, blob) {
  try {
    const bm = await createImageBitmap(blob);
    const sc = Math.min(1, 960 / bm.width);
    cv.width = Math.round(bm.width * sc); cv.height = Math.round(bm.height * sc);
    cv.getContext('2d').drawImage(bm, 0, 0, cv.width, cv.height);
    cv.hidden = false;
    return `${bm.width} × ${bm.height}`;
  } catch { cv.hidden = true; return ''; }
}

// ---- work off the page ----
// offPage runs fn in a module worker (file), one job at a time: a newer call ends the one still going.
// With limit (ms), a job that runs longer is ended and resolves to slow. No module workers: fn runs here.
function offPage(file, fn, limit = 0, slow = null) {
  let w = null, pending = null;
  return (args) => {
    if (pending) { w.terminate(); w = null; pending(null); }
    return new Promise((resolve) => {
      try { w ||= new Worker(new URL(file, import.meta.url), { type: 'module' }); } catch { return resolve(fn(...args)); }
      const timer = limit && setTimeout(() => { w.terminate(); w = null; done(slow); }, limit);
      const done = (r) => { clearTimeout(timer); pending = null; resolve(r); };
      pending = done;
      w.onmessage = (e) => done(e.data);
      w.onerror = (e) => { e.preventDefault(); w = null; done(fn(...args)); };
      w.postMessage(args);
    });
  };
}
// A pattern like (a+)+$ can run for minutes, so the regex worker gets 1 second.
const regexAsync = offPage('./regexworker.js', regexRun, 1000, { error: 'Stopped after 1 second. This pattern takes too long on this text, usually because of nested repeats such as (a+)+ or (.*)*. Make the repeats more specific.' });
const jsonAsync = offPage('./jsonworker.js', jsonView);
// bcrypt: two workers, so hashing and checking don't end each other's job.
const bcryptRun = (op, pass, x) => (op === 'hash' ? bcryptHash(pass, x) : bcryptVerify(pass, x));
const bcryptMake = offPage('./bcryptworker.js', bcryptRun);
const bcryptCheck = offPage('./bcryptworker.js', bcryptRun);

// ---- JSON tree ----
// jsonTree: a collapsible ARIA tree of a parsed value. Children are built when opened, 500 at a time, so big
// files stay quick. Arrow keys move, Right and Left open and close, Enter copies the path. onPick(path, value).
function jsonTree(value, onPick, openAll = false) {
  const tree = h('ul', 'jt');
  tree.setAttribute('role', 'tree');
  tree.setAttribute('aria-label', 'JSON tree');
  let sel = null;
  const isBox = (v) => v !== null && typeof v === 'object';
  const leaf = (v) => (typeof v === 'string' ? h('span', 'tok-s', JSON.stringify(v)) : h('span', typeof v === 'boolean' || v === null ? 'tok-k' : 'tok-n', String(v)));
  const fill = (li, from = 0) => {
    const v = li._v, keys = Array.isArray(v) ? null : Object.keys(v), n = keys ? keys.length : v.length;
    const group = li._group;
    group.lastElementChild?.classList.contains('jt-more') && group.lastElementChild.remove();
    for (let i = from; i < Math.min(n, from + 500); i++) {
      const k = keys ? keys[i] : i;
      group.append(item(k, v[k], pathJoin(li._path === '.' ? '' : li._path, k), li._level + 1));
    }
    if (n > from + 500) {
      const more = h('li', 'jt-more', button(`Show ${Math.min(500, n - from - 500).toLocaleString()} more of ${(n - from - 500).toLocaleString()}`, () => fill(li, from + 500), 'ghost sm'));
      more.setAttribute('role', 'none');
      group.append(more);
    }
  };
  const toggle = (li, open = li.getAttribute('aria-expanded') !== 'true') => {
    if (!li._group) return;
    if (open && !li._group.childElementCount) fill(li);
    li.setAttribute('aria-expanded', open);
    li._group.hidden = !open;
  };
  const item = (k, v, path, level) => {
    const li = h('li', 'jt-item');
    li.setAttribute('role', 'treeitem');
    li.setAttribute('aria-level', level);
    li.setAttribute('aria-selected', 'false');
    li.tabIndex = -1;
    Object.assign(li, { _v: v, _path: path, _level: level });
    const row = h('div', 'jt-row', h('span', 'jt-caret', isBox(v) ? '▸' : ''), k === null ? null : h('span', typeof k === 'number' ? 'jt-key jt-idx' : 'jt-key', String(k)));
    if (isBox(v)) {
      const n = Array.isArray(v) ? v.length : Object.keys(v).length;
      row.append(h('span', 'jt-sum', Array.isArray(v) ? `[ ${n} ]` : `{ ${n} }`));
      li._group = h('ul', 'jt-group');
      li._group.setAttribute('role', 'group');
      li._group.hidden = true;
      li.setAttribute('aria-expanded', 'false');
      li.append(row, li._group);
    } else li.append(row);
    if (!isBox(v)) row.append(leaf(v));
    return li;
  };
  const pick = (li, focus = true) => {
    if (sel) { sel.setAttribute('aria-selected', 'false'); sel.tabIndex = -1; }
    sel = li;
    li.setAttribute('aria-selected', 'true');
    li.tabIndex = 0;
    if (focus) li.focus();
    onPick(li._path, li._v);
  };
  const shown = () => [...tree.querySelectorAll('li.jt-item')].filter((li) => !li.parentElement.closest('[hidden]'));
  tree.addEventListener('click', (e) => {
    const li = e.target.closest('li.jt-item');
    if (!li || e.target.closest('button')) return;
    pick(li);
    if (li._group) toggle(li);
  });
  tree.addEventListener('keydown', (e) => {
    const li = e.target.closest('li.jt-item');
    if (!li) return;
    const list = shown(), i = list.indexOf(li), open = li.getAttribute('aria-expanded') === 'true';
    const go = { ArrowDown: list[i + 1], ArrowUp: list[i - 1], Home: list[0], End: list.at(-1) }[e.key];
    if (go) pick(go);
    else if (e.key === 'ArrowRight' && li._group) { if (!open) toggle(li, true); else if (li._group.firstElementChild?._v !== undefined) pick(li._group.firstElementChild); }
    else if (e.key === 'ArrowLeft') { if (open) toggle(li, false); else { const up = li.parentElement.closest('li.jt-item'); if (up) pick(up); } }
    else if (e.key === 'Enter' || e.key === ' ') { if (li._group && e.key === ' ') toggle(li); else copy(li._path); }
    else return;
    e.preventDefault();
  });
  const top = item(null, value, '.', 1);
  tree.append(top);
  toggle(top, true);
  if (openAll) for (const li of top._group?.children || []) if (li._group) toggle(li, true);
  pick(top, false);
  return tree;
}

// ---- saved state (per tab) ----
// Tokens, hash input and Base64 text often hold secrets (and a certificate box may get a private key
// pasted by mistake): keep only their settings, never the text.
const keep = (s) => { if (!['jwt', 'hash', 'base64', 'certificate', 'env', 'bcrypt', 'encrypt', 'totp', 'http-headers', 'har'].includes(id)) return s; const { text, ...rest } = s; return rest; };
const saved = (() => { try { return keep(JSON.parse(sessionStorage.getItem(KEY)) || {}); } catch { return {}; } })();
const save = (s) => { try { sessionStorage.setItem(KEY, JSON.stringify(keep(s))); } catch { /* full or blocked */ } };
const debounce = (fn, ms = 150) => { let t; return () => { clearTimeout(t); t = setTimeout(fn, ms); }; };

const shareBtn = (lang, get) => {
  const b = button('Share live', () => { const t = get(); if (t.trim()) startLive(codeHtml(lang, t), b); else toast('Nothing to share yet.'); }, 'primary sm');
  b.title = 'Start a live session with this and share the link';
  return b;
};

// fieldIn: a one-line labelled text field for a bar. Returns [input, label].
function fieldIn(label, value, cls = '') {
  const i = h('input', `tl-field tl-mono ${cls}`);
  Object.assign(i, { type: 'text', value, spellcheck: false });
  i.setAttribute('aria-label', label); i.setAttribute('autocomplete', 'off');
  return [i, h('label', 'tl-field-wrap', h('span', 'tl-box-title', label), i)];
}

// sizeStat: "1.2 KB → 840 B (30% smaller)".
const sizeStat = (a, b) => {
  const x = new TextEncoder().encode(a).length, y = new TextEncoder().encode(b).length;
  const d = x ? Math.round((1 - y / x) * 100) : 0;
  return `${humanBytes(x)} → ${humanBytes(y)}${d > 0 ? ` (${d}% smaller)` : d < 0 ? ` (${-d}% larger)` : ''}`;
};
const randHex = () => '#' + [...crypto.getRandomValues(new Uint8Array(3))].map((b) => b.toString(16).padStart(2, '0')).join('');
// svgPreview: rebuilds a pasted SVG from an allowlist of drawing elements and attributes, so no script,
// handler, outside link or foreign HTML gets in. Inline styles become presentation attributes (CSP).
const SVG_OK = new Set('svg g path rect circle ellipse line polyline polygon text tspan defs lineargradient radialgradient stop clippath mask pattern use symbol title marker'.split(' '));
const SVG_PRES = new Set('fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset stroke-miterlimit opacity stop-color stop-opacity font-size font-family font-weight text-anchor dominant-baseline display visibility transform clip-rule'.split(' '));
function svgPreview(text) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  if (doc.querySelector('parsererror') || doc.documentElement.localName !== 'svg') return null;
  const NS = 'http://www.w3.org/2000/svg';
  const safe = (v) => !/url\(\s*['"]?\s*(?!#)/i.test(v) && !/javascript:/i.test(v);
  const copy = (el) => {
    if (el.namespaceURI !== NS || !SVG_OK.has(el.localName.toLowerCase())) return null;
    const n = document.createElementNS(NS, el.localName);
    for (const a of el.attributes) {
      const an = a.name.toLowerCase();
      if (an.startsWith('on') || an.includes(':') && an !== 'xlink:href') continue;
      if (an === 'href' || an === 'xlink:href') { if (/^#[\w.-]+$/.test(a.value)) n.setAttribute('href', a.value); continue; }
      if (an === 'style') { for (const d of a.value.split(';')) { const [k, ...v] = d.split(':'); const kk = (k || '').trim().toLowerCase(), vv = v.join(':').trim(); if (SVG_PRES.has(kk) && safe(vv)) n.setAttribute(kk, vv); } continue; }
      if (!safe(a.value)) continue;
      try { n.setAttribute(a.name, a.value); } catch { /* odd name */ }
    }
    for (const c of el.childNodes) { if (c.nodeType === 3) n.append(c.data); else if (c.nodeType === 1) { const k = copy(c); if (k) n.append(k); } }
    return n;
  };
  return copy(doc.documentElement);
}
const SHADOW_PRESETS = {
  Soft: [{ x: 0, y: 12, blur: 32, spread: -8, color: '#000000', a: 0.35, inset: false }],
  Layered: [{ x: 0, y: 1, blur: 2, spread: 0, color: '#000000', a: 0.12, inset: false }, { x: 0, y: 4, blur: 8, spread: 0, color: '#000000', a: 0.12, inset: false }, { x: 0, y: 16, blur: 32, spread: 0, color: '#000000', a: 0.16, inset: false }],
  Hard: [{ x: 6, y: 6, blur: 0, spread: 0, color: '#000000', a: 1, inset: false }],
  Glow: [{ x: 0, y: 0, blur: 40, spread: 4, color: '#34c77b', a: 0.6, inset: false }],
};

// ---- the tools ----
const TOOLS = {
  json() {
    const s = { text: '', indent: '2', style: 'format', sort: false, view: 'text', query: '', ...saved };
    const input = area('Paste JSON here, or open or drop a file', 14);
    input.value = s.text;
    const o = out('json');
    const stat = h('span', 'muted small tl-stat');
    const note = h('p', 'tl-note tl-after');
    note.hidden = true;
    const tell = (...kids) => { note.replaceChildren(...kids); note.hidden = !kids.length; };
    // Filter by path, and the tree (with the picked path under it).
    const query = h('input', 'tl-query');
    Object.assign(query, { type: 'text', value: s.query, spellcheck: false, placeholder: 'Filter by path, like .order.items[*].sku' });
    query.setAttribute('aria-label', 'Filter by path');
    const treeWrap = h('div', 'tl-out tl-treebox');
    const picked = h('code', 'jt-path', '.');
    let pickedValue;
    const pathBar = h('div', 'jt-bar', picked, grow(),
      button('Copy path', () => copy(picked.textContent), 'ghost sm'),
      button('Copy value', () => copy(jsonText(pickedValue, 2)), 'ghost sm'),
      button('Filter', () => { query.value = picked.textContent; s.query = query.value; run(); }, 'ghost sm'));
    pathBar.lastElementChild.title = 'Show only this part in the output';
    const BIG = 1 << 20; // above 1 MB: no colours, and the work runs in a worker
    let last = null, job = 0;
    const showTree = () => {
      const tree = s.view === 'tree' && last && !last.error && !last.queryError;
      o.el.hidden = !!tree; treeWrap.hidden = pathBar.hidden = !tree;
      if (!tree) return;
      if (!('value' in last)) last = { ...last, ...jsonView(s.text, { sort: s.sort, query: s.query }) }; // a worker result has no value: read it here
      treeWrap.replaceChildren(jsonTree(last.value, (path, v) => { picked.textContent = path; pickedValue = v; }, last.values < 2000));
    };
    const goTo = (line, col) => {
      const rows = input.value.split('\n');
      let at = Math.max(0, col - 1);
      for (let k = 0; k < line - 1 && k < rows.length; k++) at += rows[k].length + 1;
      input.blur();
      input.setSelectionRange(at, Math.min(at + 1, input.value.length));
      input.focus();
      input.scrollTop = Math.max(0, (line - 4) * (parseFloat(getComputedStyle(input).lineHeight) || 20));
    };
    let undo = null;
    const repair = () => {
      const r = jsonRepair(input.value);
      if (r.error) return toast(r.error);
      undo = input.value;
      input.value = jsonView(r.text, { indent: s.indent }).out;
      run();
      tell(r.fixes.length ? `Repaired: ${r.fixes.join('; ')}. ` : 'Nothing needed repair. ',
        button('Undo repair', () => { input.value = undo; tell(); run(); }, 'ghost sm'));
    };
    const run = async () => {
      s.text = input.value; s.query = query.value; save(s);
      const my = ++job, big = s.text.length > BIG;
      if (!s.text.trim()) { stat.textContent = ''; last = null; showTree(); return o.empty('Formatted JSON appears here.'); }
      const opts = { indent: s.indent, style: s.style, sort: s.sort, query: s.query };
      if (big) { stat.textContent = 'Formatting…'; stat.className = 'muted small tl-stat'; }
      const r = big ? await jsonAsync([s.text, opts]) : jsonView(s.text, opts);
      if (my !== job || !r) return; // a newer run took over
      last = r;
      if (r.error) {
        stat.textContent = 'Invalid'; stat.className = 'small tl-stat bad';
        const fixable = big ? null : jsonRepair(s.text);
        const acts = h('div', 'tl-err-acts');
        if (r.line) acts.append(button('Go to error', () => goTo(r.line, r.col), 'ghost sm'));
        if (big || fixable.text) acts.append(button('Repair', repair, 'primary sm'));
        o.error(r.line ? `Line ${r.line}, column ${r.col}: ${r.error}` : r.error,
          r.line ? h('pre', 'tl-pre tl-snip', errorSnippet(s.text, r.line, r.col)) : '',
          fixable?.text ? h('p', 'tl-err-fix', `Repair can fix this: it ${fixable.fixes.join('; ')}.`) : '', acts);
        return showTree();
      }
      stat.textContent = [`Valid · ${size(s.text)} → ${size(r.out ?? '')}`, `${r.values.toLocaleString()} value${pl(r.values)}`, r.many ? `${r.count} match${r.count === 1 ? '' : 'es'}` : ''].filter(Boolean).join(' · ');
      stat.title = `Nested ${r.depth} level${pl(r.depth)} deep`;
      stat.className = 'muted small tl-stat ok';
      if (r.nested && note.hidden) tell('This is JSON saved inside a string. ', button('Unescape it', () => { input.value = jsonView(jsonParse(input.value).value, { indent: s.indent }).out; tell(); run(); }, 'ghost sm'));
      if (r.queryError) o.error(r.queryError);
      else o.set(r.out, big);
      showTree();
    };
    const ind = h('select');
    for (const [v, t] of [['2', '2 spaces'], ['4', '4 spaces'], ['tab', 'Tabs']]) ind.append(new Option(t, v));
    ind.value = s.indent;
    ind.addEventListener('change', () => { s.indent = ind.value; run(); });
    const later = debounce(run, 200);
    input.addEventListener('input', () => { if (!note.querySelector('button')?.textContent.startsWith('Unescape')) tell(); later(); });
    query.addEventListener('input', later);
    const inBox = box('Input', input);
    const open = fileBtn(inBox, async (f) => {
      if (f.size > 50 * 2 ** 20) return toast('That file is over 50 MB. Open a smaller file.');
      input.value = await f.text(); tell(`Opened ${f.name} · ${bytesText(f.size)}. It stays on this device.`); run();
    });
    const outBox = box('Output', h('div', 'tl-stack', query, o.el, treeWrap, pathBar), stat, copyBtn(() => o.text));
    outBox.querySelector('.tl-box-title').replaceWith(seg([['text', 'Text'], ['tree', 'Tree']], s.view, (v) => { s.view = v; save(s); showTree(); }, 'Output view'));
    root.append(
      bar(seg([['format', 'Format'], ['minify', 'Minify'], ['string', 'String']], s.style, (v) => { s.style = v; run(); }, 'Output style'),
        h('label', 'opt', 'Indent ', ind), check('Sort keys', s.sort, (v) => { s.sort = v; run(); }), grow(),
        example(() => { input.value = EXAMPLE_JSON; tell(); run(); }), open, button('Clear', () => { input.value = ''; query.value = ''; tell(); run(); input.focus(); }),
        shareBtn('json', () => o.text || input.value)),
      h('div', 'tl-two', inBox, outBox), note,
    );
    run();
  },

  'json-compare'() {
    const s = { a: '', b: '', view: 'side', byKey: true, anyOrder: false, ignore: '', ...saved };
    const ia = area('Paste the original JSON, or open or drop a file', 12), ib = area('Paste the changed JSON, or open or drop a file', 12);
    ia.value = s.a; ib.value = s.b;
    const ign = h('input', 'tl-field tl-mono jc-ignore');
    Object.assign(ign, { type: 'text', value: s.ignore, spellcheck: false, placeholder: 'updatedAt, .meta.requestId, .items[*].etag' });
    ign.setAttribute('aria-label', 'Keys or paths to ignore, separated by commas');
    const stat = h('span', 'muted small tl-stat');
    const res = h('div', 'tl-rows');
    const colL = h('div', 'jc-col'), colR = h('div', 'jc-col');
    colL.setAttribute('aria-label', 'Original'); colR.setAttribute('aria-label', 'Changed');
    const side = h('div', 'jc-side', colL, colR);
    const note = h('p', 'tl-note tl-after');
    let report = '', docs = null, lines = null;
    const SIDE_MAX = 5000; // lines drawn per side
    const short = (v) => { const t = jsonText(v); return t.length > 120 ? t.slice(0, 117) + '…' : t; };
    const val = (d) => (d.op === 'changed' ? `${short(d.from)} → ${short(d.to)}` : short(d.op === 'added' ? d.to : d.from));
    const ignored = () => s.ignore.split(',').map((x) => x.trim()).filter(Boolean);
    const say = (cls, msg, st = '', stCls = 'muted') => {
      report = ''; docs = null;
      const p = () => (cls ? h('p', cls, msg) : emptyNote(msg));
      res.replaceChildren(p()); colL.replaceChildren(p()); colR.replaceChildren();
      side.classList.add('jc-one');
      stat.textContent = st; stat.className = `small tl-stat ${stCls}`; note.hidden = true;
    };
    const draw = (col, L, marks) => {
      const n = Math.min(L.lines.length, SIDE_MAX);
      const rowsEl = Array.from({ length: n }, (_, i) => h('div', 'jc-ln' + (marks[i] ? ' jc-' + marks[i] : ''), h('span', 'jc-no', String(i + 1)), h('span', 'jc-tx', L.lines[i])));
      col.replaceChildren(...rowsEl, L.lines.length > n ? h('p', 'muted small tl-pad', `Showing the first ${n.toLocaleString()} of ${L.lines.length.toLocaleString()} lines. The list view has every difference.`) : '');
    };
    // show: switch to side by side and bring one difference into view on both sides.
    const show = (d) => {
      if (s.view !== 'side') viewSeg.children[0].click();
      for (const [col, L, path] of [[colL, lines[0], d.op === 'added' ? null : d.pa || d.path], [colR, lines[1], d.op === 'removed' ? null : d.path]]) {
        const sp = path && L.spans.get(path);
        const el = sp && col.children[sp[0]];
        if (!el || !el.classList.contains('jc-ln')) continue;
        col.scrollTop = el.offsetTop - col.clientHeight / 3;
        el.classList.remove('jc-flash'); void el.offsetWidth; el.classList.add('jc-flash');
      }
    };
    const setView = () => { res.hidden = s.view !== 'list'; side.hidden = s.view !== 'side'; };
    const run = () => {
      s.a = ia.value; s.b = ib.value; s.ignore = ign.value; save(s);
      side.classList.remove('jc-one');
      if (!s.a.trim() || !s.b.trim()) return say('', 'Paste JSON on both sides to see what changed.');
      const pa = jsonParse(s.a), pb = jsonParse(s.b);
      for (const [p, name] of [[pa, 'Original'], [pb, 'Changed']]) {
        if (p.error) return say('tl-err', `${name}: ${p.line ? `line ${p.line}, column ${p.col}: ` : ''}${p.error}`, 'Invalid', 'bad');
      }
      docs = [pa.value, pb.value];
      const d = jsonDiff(pa.value, pb.value, { byKey: s.byKey, anyOrder: s.anyOrder, ignore: ignored() });
      note.hidden = !d.keys.length;
      note.textContent = d.keys.length ? `List items matched by key: ${d.keys.map(([p, k]) => `${p} by ${k}`).join(', ')}. An item that moved is not a change.` : '';
      lines = [jsonLines(pa.value), jsonLines(pb.value)];
      const marks = [[], []];
      const mark = (side, path, cls) => { const sp = path && lines[side].spans.get(path); if (sp) for (let i = sp[0]; i <= sp[1]; i++) marks[side][i] = cls; };
      for (const x of d) {
        if (x.op === 'removed') mark(0, x.path, 'del');
        else if (x.op === 'added') mark(1, x.path, 'add');
        else { mark(0, x.pa || x.path, 'chg'); mark(1, x.path, 'chg'); }
      }
      draw(colL, lines[0], marks[0]); draw(colR, lines[1], marks[1]);
      if (!d.length) {
        report = '';
        res.replaceChildren(h('p', 'tl-same', 'No differences. Both documents hold the same data.'));
        stat.textContent = 'Same data'; stat.className = 'small tl-stat ok';
        return;
      }
      const n = (op) => d.filter((x) => x.op === op).length;
      stat.textContent = `${n('added')} added · ${n('removed')} removed · ${n('changed')} changed${d.length >= 1000 ? ' (first 1,000)' : ''}`;
      stat.className = 'small tl-stat';
      report = d.map((x) => `${x.op.padEnd(8)} ${x.path}: ${val(x)}`).join('\n');
      res.replaceChildren(...d.map((x) => {
        const go = button(x.path, () => show(x), 'jc-go');
        go.title = 'Show it side by side';
        return h('div', `tl-row jc-${x.op}`, h('span', 'tl-row-label', x.op[0].toUpperCase() + x.op.slice(1)),
          h('span', 'tl-row-val', go, x.pa ? h('span', 'muted small', ` was ${x.pa}`) : '', h('span', 'jc-val', val(x))), button('Copy path', () => copy(x.path), 'ghost sm tl-row-copy'));
      }));
    };
    const later = debounce(run, 250);
    for (const t of [ia, ib, ign]) t.addEventListener('input', later);
    // Formats each valid side; for a side that isn't valid JSON, says why and puts the cursor on the spot.
    const format = () => {
      let bad = null;
      for (const [t, name] of [[ia, 'Original'], [ib, 'Changed']]) {
        if (!t.value.trim()) continue;
        const r = jsonFormat(t.value);
        if (r.out) t.value = r.out;
        else if (!bad) bad = { t, name, r };
      }
      run();
      if (!bad) return;
      const { t, name, r } = bad;
      toast(`${name} isn’t valid JSON${r.line ? ` (line ${r.line}, column ${r.col})` : ''}: ${r.error}`);
      if (r.line) {
        const lines = t.value.split('\n'), at = lines.slice(0, r.line - 1).reduce((n, l) => n + l.length + 1, 0) + Math.max(0, r.col - 1);
        t.focus(); t.setSelectionRange(at, at);
      }
    };
    const patch = button('Copy as JSON Patch', () => {
      if (!docs) return toast('Paste valid JSON on both sides first.');
      copy(jsonText(jsonPatch(docs[0], docs[1], ignored()), 2));
    });
    patch.title = 'Copies RFC 6902 steps that turn the original into the changed JSON';
    const byKey = check('Match list items by id', s.byKey, (v) => { s.byKey = v; run(); });
    byKey.title = 'Pairs list items that share an id, key, sku or name field, so one new item shows as one change';
    const anyOrder = check('Ignore list order', s.anyOrder, (v) => { s.anyOrder = v; run(); });
    const boxA = box('Original', ia), boxB = box('Changed', ib);
    for (const [bx, t] of [[boxA, ia], [boxB, ib]]) {
      bx.querySelector('.tl-box-right').append(fileBtn(bx, async (f) => {
        if (f.size > 50 * 2 ** 20) return toast('That file is over 50 MB. Open a smaller file.');
        t.value = await f.text(); run();
      }));
    }
    const viewSeg = seg([['side', 'Side by side'], ['list', 'List']], s.view, (v) => { s.view = v; save(s); setView(); }, 'Differences view');
    const outBox = box('Differences', h('div', 'tl-stack', side, res), stat, copyBtn(() => report));
    outBox.querySelector('.tl-box-title').replaceWith(viewSeg);
    root.append(
      bar(button('Format both', format), button('⇄ Swap', () => { [ia.value, ib.value] = [ib.value, ia.value]; run(); }), patch, grow(),
        example(() => { ia.value = EXAMPLE_JSON; ib.value = EXAMPLE_JSON_B; format(); }), button('Clear', () => { ia.value = ib.value = ''; run(); ia.focus(); })),
      h('div', 'tl-two', boxA, boxB),
      bar(byKey, anyOrder, h('label', 'tl-field-wrap jc-ign', h('span', 'tl-box-title', 'Ignore'), ign)),
      outBox, note,
    );
    setView();
    run();
  },

  'json-csv'() {
    const s = { text: '', mode: 'json', delim: 'auto', types: true, safe: true, arrays: 'json', nested: true, view: 'text', ...saved };
    const input = area('', 14); input.value = s.text;
    const oc = out(), oj = out('json');
    const table = h('div', 'tl-out tl-table');
    const slot = h('div', 'tl-stack');
    const stat = h('span', 'muted small tl-stat');
    const viewSeg = seg([['text', 'Text'], ['table', 'Table']], s.view, (v) => { s.view = v; save(s); run(); }, 'CSV view');
    const inBox = box('', input), outBox = box('', slot, viewSeg, stat, copyBtn(() => cur().text),
      button('Download', () => { const t = cur().text; if (!t) return toast('Nothing to download yet.'); const csv = s.mode === 'json'; saveFile(new Blob([csv ? '﻿' + t : t], { type: csv ? 'text/csv' : 'application/json' }), csv ? 'data.csv' : 'data.json'); }));
    const cur = () => (s.mode === 'json' ? oc : oj);
    const names = { ',': 'comma', ';': 'semicolon', '\t': 'tab', '|': 'pipe' };
    const sel = (list, key) => {
      const el = h('select');
      for (const [v, t] of list) el.append(new Option(t, v));
      el.value = s[key];
      el.addEventListener('change', () => { s[key] = el.value; run(); });
      return el;
    };
    const sep = sel([['auto', 'Detect'], [',', 'Comma'], [';', 'Semicolon'], ['\t', 'Tab'], ['|', 'Pipe']], 'delim');
    const lists = h('label', 'opt', 'Lists ', sel([['json', 'Keep as JSON'], ['join', 'Join with ;'], ['index', 'A column each'], ['rows', 'A row each']], 'arrays'));
    lists.title = 'What to do with a list such as "tags": ["a", "b"]';
    const typesChk = check('Detect types', s.types, (v) => { s.types = v; run(); });
    typesChk.title = 'Numbers, true/false and JSON lists become JSON values. 007 and very long IDs stay text.';
    const nestChk = check('Nest dotted columns', s.nested, (v) => { s.nested = v; run(); });
    nestChk.title = 'Columns such as user.name become {"user": {"name": …}}, and tags.0, tags.1 become a list';
    const safeChk = check('Safe for Excel', s.safe, (v) => { s.safe = v; run(); });
    safeChk.title = 'Puts \' before text that starts with = + - or @, so Excel shows it instead of running it as a formula.';
    // A table of the CSV, so columns can be checked by eye before downloading.
    const drawTable = (csv, delim) => {
      const all = csvRows(csv, delim), n = Math.min(all.length, 201);
      const t = h('table', 'tl-grid');
      t.append(h('thead', '', h('tr', '', ...all[0].map((c) => h('th', '', c)))), h('tbody', '', ...all.slice(1, n).map((r) => h('tr', '', ...r.map((c) => h('td', '', c))))));
      table.replaceChildren(t, all.length > n ? h('p', 'muted small tl-pad', `Showing the first 200 of ${(all.length - 1).toLocaleString()} rows. Copy and Download have them all.`) : '');
    };
    const run = () => {
      s.text = input.value; save(s);
      const csv = s.mode === 'json';
      inBox.querySelector('.tl-box-title').textContent = csv ? 'JSON' : 'CSV';
      outBox.querySelector('.tl-box-title').textContent = csv ? 'CSV' : 'JSON';
      input.placeholder = csv ? 'Paste a JSON list of objects, or JSON Lines; or open or drop a file' : 'Paste CSV with a header row, or open or drop a file';
      input.setAttribute('aria-label', input.placeholder);
      sep.options[0].text = csv ? 'Comma' : 'Detect';
      typesChk.hidden = nestChk.hidden = csv; safeChk.hidden = lists.hidden = viewSeg.hidden = !csv;
      const tab = csv && s.view === 'table';
      slot.replaceChildren(cur().el, table);
      table.hidden = !tab; cur().el.hidden = tab;
      stat.textContent = ''; stat.className = 'muted small tl-stat';
      if (!s.text.trim()) { table.replaceChildren(emptyNote(csv ? 'CSV appears here.' : 'JSON appears here.')); return cur().empty(csv ? 'CSV appears here.' : 'JSON appears here.'); }
      const delim = s.delim === 'auto' ? ',' : s.delim;
      const r = csv ? jsonToCsv(s.text, delim, s.safe, s.arrays) : csvToJson(s.text, { delim: s.delim === 'auto' ? undefined : s.delim, types: s.types, nested: s.nested });
      if (r.error) {
        stat.textContent = 'Invalid'; stat.className = 'small tl-stat bad';
        const msg = r.line ? `Line ${r.line}, column ${r.col}: ${r.error}` : r.error;
        table.replaceChildren(h('p', 'tl-err', msg));
        return cur().error(msg);
      }
      stat.textContent = [`${r.rows.toLocaleString()} row${pl(r.rows)}${r.records && r.records !== r.rows ? ` from ${r.records.toLocaleString()} record${pl(r.records)}` : ''}`,
        `${r.cols} column${pl(r.cols)}`, r.from ? `from "${r.from}"` : '', r.jsonl ? 'read as JSON Lines' : '', r.delim ? `${names[r.delim]}‑separated` : '',
        r.guarded ? `${r.guarded} formula-like cell${pl(r.guarded)} made safe` : ''].filter(Boolean).join(' · ');
      cur().set(r.out, r.out.length > 1 << 20);
      if (tab) drawTable(r.out, delim);
    };
    const modeSeg = seg([['json', 'JSON → CSV'], ['csv', 'CSV → JSON']], s.mode, (v) => { s.mode = v; run(); }, 'Direction');
    input.addEventListener('input', debounce(run, 200));
    const open = fileBtn(inBox, async (f) => {
      if (f.size > 50 * 2 ** 20) return toast('That file is over 50 MB. Open a smaller file.');
      input.value = await f.text(); run();
    });
    root.append(
      bar(modeSeg, h('label', 'opt', 'Separator ', sep), lists, typesChk, nestChk, safeChk, grow(),
        example(() => { input.value = s.mode === 'json' ? jsonFormat(EXAMPLE_ROWS).out : EXAMPLE_CSV; run(); }), open,
        button('⇄ Swap', () => { if (!cur().text) return; input.value = cur().text; modeSeg.children[s.mode === 'json' ? 1 : 0].click(); }),
        button('Clear', () => { input.value = ''; run(); input.focus(); })),
      h('div', 'tl-two', inBox, outBox),
    );
    run();
  },

  cron() {
    const here = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const s = { text: '*/15 9-17 * * 1-5', dialect: 'auto', zone: 'UTC', n: 5, ...saved };
    if (!CRON_DIALECTS[s.dialect]) s.dialect = 'auto';
    s.zone = tzValid(s.zone) ? s.zone : 'UTC';
    if (![5, 10, 25].includes(s.n)) s.n = 5;
    const input = h('input', 'tl-field tl-mono');
    input.value = s.text; input.spellcheck = false; input.placeholder = 'e.g. 0 9 * * 1-5';
    input.setAttribute('autocapitalize', 'off'); input.setAttribute('autocomplete', 'off');
    input.setAttribute('aria-label', 'Cron schedule');
    const pick = h('select');
    pick.setAttribute('aria-label', 'Common schedules');
    for (const [v, t] of [['', 'Common schedules…'], ['*/5 * * * *', 'Every 5 minutes'], ['0 * * * *', 'Every hour'], ['0 0 * * *', 'Every day at midnight'],
      ['0 9 * * 1-5', 'Weekdays at 09:00'], ['0 0 * * 0', 'Every Sunday'], ['0 0 1 * *', 'First day of the month'], ['0 0 1 1 *', 'Once a year'],
      ['0 0 18 ? * 6L', 'Last Friday of the month, 18:00 (Quartz)'], ['cron(0 12 ? * MON-FRI *)', 'Weekdays at noon (AWS)']]) pick.append(new Option(t, v));
    pick.addEventListener('change', () => { if (pick.value) { input.value = pick.value; pick.value = ''; run(); } });
    const fmt = h('select');
    fmt.setAttribute('aria-label', 'Cron format');
    for (const [v, t] of [['auto', 'Detect'], ['unix', 'Unix cron (crontab, GitHub Actions, Kubernetes)'], ['quartz', 'Quartz (Java)'], ['spring', 'Spring @Scheduled'], ['aws', 'AWS EventBridge']]) fmt.append(new Option(t, v));
    fmt.value = s.dialect;
    fmt.addEventListener('change', () => { s.dialect = fmt.value; run(); });
    const zone = zoneField('Time zone the schedule runs in', 'City or time zone');
    const setZone = (z) => { if (z) s.zone = z; zone.value = tzOption(s.zone); run(); };
    zonePick(zone, setZone);
    const many = h('select');
    many.setAttribute('aria-label', 'How many next runs');
    for (const n of [5, 10, 25]) many.append(new Option(`${n} runs`, n));
    many.value = s.n;
    many.addEventListener('change', () => { s.n = +many.value; run(); });
    const res = h('div');
    const pad = (n) => String(n).padStart(2, '0');
    const DST = { gap: 'Skipped: clocks go forward past this time.', repeat: 'Happens twice: clocks go back over this time.' };
    const DST_RULE = {
      unix: 'Linux cron (cronie, Vixie cron) runs a job at a skipped time right after clocks jump, and runs a repeated time once.',
      aws: 'EventBridge Scheduler skips a run at a skipped time and runs a repeated time once. (EventBridge rules always use UTC.)',
      quartz: 'What Quartz does at a skipped or repeated time depends on its version and misfire setting. Test it, or run the job in UTC.',
      spring: 'What Spring does at a skipped or repeated time depends on its version. Test it, or run the job in UTC.',
    };
    const run = () => {
      s.text = input.value; save(s);
      if (!s.text.trim()) return res.replaceChildren(emptyNote('Type a cron schedule above, or pick a common one.'));
      let c;
      try { c = cronParse(s.text, s.dialect); } catch (e) { return res.replaceChildren(h('p', 'tl-err', e.message)); }
      const name = CRON_DIALECTS[c.dialect].name, sec = !!c.fields.sec;
      const next = cronNext(c, Date.now(), s.n, s.zone);
      const when = (r) => {
        const w = r.wall, day = new Date(Date.UTC(w.y, w.mo - 1, w.d)).toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' });
        return `${day} ${w.y}-${pad(w.mo)}-${pad(w.d)} ${pad(w.h)}:${pad(w.mi)}${sec ? ':' + pad(w.s) : ''} ${tzAbbr(s.zone, r.ms) || tzOffsetText(tzOffset(s.zone, r.ms))}`;
      };
      const mine = (ms) => (tzOffset(here, ms) === tzOffset(s.zone, ms) ? '' : new Intl.DateTimeFormat(undefined, { timeZone: here, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(ms) + ' your time');
      const runRows = rows(next.map((r) => [relative(r.date), when(r), mine(r.ms), DST[r.dst]]));
      for (const [i, r] of next.entries()) if (r.dst) runRows.children[i].classList.add('cr-dst');
      const others = Object.keys(CRON_DIALECTS).filter((k) => k !== c.dialect).map((k) => { const o = cronAs(c, k); return [CRON_DIALECTS[k].name, o.text || '', '', o.error]; });
      const fieldRows = rows(c.list.map((f) => [f.name, f.raw, f.text === f.raw ? '' : f.text]));
      for (const b of fieldRows.querySelectorAll('.tl-row-copy')) b.remove(); // nothing worth copying here
      const often = c.dialect === 'unix' && next.length > 1 && next[1].ms - next[0].ms < 3e5;
      res.replaceChildren(
        h('p', 'tl-cron-text', c.text),
        h('p', 'muted small', s.dialect === 'auto' ? `Read as ${name}. Pick the format above if your tool uses another.` : `Read as ${name}.`),
        c.command ? h('p', 'tl-note', 'Command: ', h('code', '', c.command)) : '',
        ...c.notes.map((n) => h('p', 'tl-note', n)),
        often ? h('p', 'tl-note', 'GitHub Actions runs schedules at most every 5 minutes, and a run can start late when GitHub is busy.') : '',
        box(`Next runs (${tzCity(s.zone)}${s.zone === here ? ', your time' : ''})`, next.length ? runRows : h('p', 'tl-err tl-pad', 'This schedule never runs (for example, 30 February).')),
        next.some((r) => r.dst) ? h('p', 'tl-note', DST_RULE[c.dialect]) : '',
        fold('Same schedule in other formats', rows(others)),
        box('Fields', fieldRows),
      );
    };
    input.addEventListener('input', debounce(run));
    zone.value = tzOption(s.zone);
    root.append(
      bar(h('label', 'tl-field-wrap', h('span', 'tl-box-title', 'Cron schedule'), input), pick),
      bar(h('label', 'opt', 'Format ', fmt), h('label', 'tl-field-wrap cr-zone', h('span', 'tl-box-title', 'Runs in'), zone),
        button('UTC', () => setZone('UTC')), button('My zone', () => setZone(tzFind(here) || here)), many),
      res,
    );
    run();
  },

  curl() {
    const s = { text: '', lang: 'javascript', hide: false, ...saved };
    if (!CURL_LANGS[s.lang]) s.lang = 'javascript';
    const input = area('Paste a curl command, a fetch(…) call or a PowerShell Invoke-WebRequest. In Chrome DevTools: Network → right-click a request → Copy → Copy as cURL, fetch or PowerShell', 8);
    input.value = s.text;
    const slot = h('div');
    const notes = h('div');
    const outs = {};
    const view = () => (outs[s.lang] ??= out(CURL_LANGS[s.lang][2]));
    const codeBox = box('', slot, copyBtn(() => view().text));
    const lang = h('select'); lang.setAttribute('aria-label', 'Language');
    for (const [k, [name]] of Object.entries(CURL_LANGS)) lang.append(new Option(name, k));
    lang.value = s.lang;
    lang.addEventListener('change', () => { s.lang = lang.value; run(); });
    const note = (t) => notes.append(h('p', 'tl-note tl-after', t));
    const run = () => {
      s.text = input.value; save(s);
      codeBox.querySelector('.tl-box-title').textContent = CURL_LANGS[s.lang][0];
      const o = view();
      slot.replaceChildren(o.el);
      notes.replaceChildren();
      if (!s.text.trim()) return o.empty('Code appears here.');
      let req;
      try { req = parseRequest(s.text); } catch (e) { return o.error(e.message); }
      const red = redactReq(req);
      o.set(CURL_LANGS[s.lang][1](s.hide ? red.req : req));
      if (req.from !== 'curl') note(`Read as ${req.from === 'fetch' ? 'a JavaScript fetch call' : 'a PowerShell command'}.`);
      if (red.hidden.length) note(s.hide ? `Hidden: ${red.hidden.join(', ')}. The code shows [hidden] in their place; put the real values back before you run it.`
        : `This request carries credentials (${red.hidden.join(', ')}). Turn on Hide secrets before you paste the code into a chat, ticket or repo.`);
      for (const n of req.notes) note(n);
    };
    input.addEventListener('input', debounce(run));
    root.append(
      bar(h('label', 'opt', 'Language ', lang), check('Hide secrets', s.hide, (v) => { s.hide = v; run(); }), grow(),
        example(() => { input.value = EXAMPLE_CURL; run(); }), button('Clear', () => { input.value = ''; run(); input.focus(); })),
      box('Request', input), notes, codeBox,
    );
    run();
  },

  sql() {
    const s = { text: '', kw: 'upper', indent: '2', minify: false, dialect: 'sql', strip: false, ...saved };
    if (!SQL_DIALECTS[s.dialect]) s.dialect = 'sql';
    const input = area('Paste SQL here', 12);
    input.value = s.text;
    const o = out('sql');
    const hints = h('div');
    const run = () => {
      s.text = input.value; save(s);
      hints.replaceChildren();
      if (!s.text.trim()) return o.empty('Formatted SQL appears here.');
      o.set(sqlFormat(s.text, { kw: s.kw, indent: s.indent === 'tab' ? 'tab' : +s.indent, minify: s.minify, dialect: s.dialect, strip: s.strip }));
      for (const x of sqlCheck(s.text, s.dialect)) hints.append(h('p', 'tl-note tl-after tl-warn', `Check line ${x.line}, column ${x.col}: ${x.msg}`));
    };
    const pick = (label, list, key) => {
      const el = h('select');
      for (const [v, t] of list) el.append(new Option(t, v));
      el.value = s[key];
      el.addEventListener('change', () => { s[key] = el.value; run(); });
      return h('label', 'opt', label + ' ', el);
    };
    input.addEventListener('input', debounce(run));
    root.append(
      bar(seg([[false, 'Format'], [true, 'Minify']], s.minify, (v) => { s.minify = v; run(); }, 'Output style'),
        pick('Dialect', Object.entries(SQL_DIALECTS).map(([k, [name]]) => [k, name]), 'dialect'),
        pick('Keywords', [['upper', 'UPPER'], ['lower', 'lower'], ['keep', 'As typed']], 'kw'),
        pick('Indent', [['2', '2 spaces'], ['4', '4 spaces'], ['tab', 'Tabs']], 'indent'),
        check('Strip comments', s.strip, (v) => { s.strip = v; run(); }), grow(),
        example(() => { input.value = EXAMPLE_SQL; run(); }), button('Clear', () => { input.value = ''; run(); input.focus(); }),
        shareBtn('sql', () => o.text || input.value)),
      h('div', 'tl-two', box('Input', input), box('Formatted', o.el, copyBtn(() => o.text))), hints,
    );
    run();
  },

  base64() {
    const s = { text: '', mode: 'encode', urlSafe: false, dataUri: false, ...saved };
    const input = area('Type or paste text', 10);
    input.value = s.text;
    const o = out();
    let file = null, bin = null, seq = 0; // file: what Encode reads instead of text; bin: decoded bytes that aren't text
    const chip = fileChip(() => { file = null; run(); });
    const inBox = box('', input);
    inBox.append(chip.el);
    const asJson = toJson(() => o.text);
    const dl = button('Download', () => bin && saveFile(new Blob([bin.bytes], { type: bin.mime }), 'decoded.' + bin.ext));
    const cv = h('canvas', 'tl-preview');
    const info = h('p', 'tl-note tl-after');
    const outBox = box('', o.el, asJson, dl, copyBtn(() => o.text));
    outBox.insertBefore(cv, o.el);
    const run = async () => {
      const my = ++seq;
      s.text = input.value; save(s);
      if (s.mode === 'decode') file = null;
      bin = null; o.el.classList.remove('tl-hex'); asJson.hidden = true; dl.hidden = true; cv.hidden = true; info.textContent = '';
      input.hidden = !!file;
      if (file) chip.show(file); else chip.hide();
      inBox.querySelector('.tl-box-title').textContent = s.mode === 'encode' ? (file ? 'File' : 'Text') : 'Base64';
      outBox.querySelector('.tl-box-title').textContent = s.mode === 'encode' ? 'Base64' : 'Decoded';
      input.placeholder = s.mode === 'encode' ? 'Type or paste text to encode, or open or drop a file' : 'Paste Base64 or a data URI (data:…;base64,…) to decode';
      if (s.mode === 'encode') {
        if (file) {
          const b = bytesB64(file.bytes, s.urlSafe && !s.dataUri);
          o.set(s.dataUri ? `data:${file.type || 'application/octet-stream'};base64,${b}` : b);
          const dim = file.type.startsWith('image/') ? await drawImage(cv, new Blob([file.bytes], { type: file.type })) : '';
          if (my === seq) info.textContent = `${file.name}${dim ? ' (' + dim + ')' : ''}: ${bytesText(file.size)} became ${o.text.length.toLocaleString('en')} characters, about a third larger.`;
          return;
        }
        if (!s.text) return o.empty('Base64 appears here.');
        return o.set(s.dataUri ? 'data:text/plain;charset=utf-8;base64,' + b64encode(s.text) : b64encode(s.text, s.urlSafe));
      }
      if (!s.text.trim()) return o.empty('Decoded text appears here.');
      const du = dataUri(s.text);
      let bytes;
      try { bytes = b64bytes(du ? du.rest : s.text); } catch (e) { return o.error(e.message); }
      const notes = b64notes(s.text), read = notes.length ? ` Read as ${notes.join(', ')}.` : '';
      let text = null;
      try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { /* binary */ }
      if (text !== null && !/[\0-\x08\x0e-\x1f]/.test(text)) {
        o.set(text);
        asJson.hidden = !(/^\s*[{[]/.test(text) && !jsonParse(text).error);
        info.textContent = read.trim();
        return;
      }
      const kind = sniff(bytes);
      bin = { bytes, mime: kind.label ? kind.mime : du?.mime || kind.mime, ext: kind.ext };
      o.set(hexDump(bytes, 128, 8));
      o.el.classList.add('tl-hex');
      dl.hidden = false;
      const dim = bin.mime.startsWith('image/') ? await drawImage(cv, new Blob([bytes], { type: bin.mime })) : '';
      if (my === seq) info.textContent = `This is binary data, not text: ${bytesText(bytes.length)}${kind.label ? ', a ' + kind.label : ''}${dim ? ' (' + dim + ')' : ''}. The first bytes are shown as hex; Download saves the whole file.${read}`;
    };
    const modeSeg = seg([['encode', 'Encode'], ['decode', 'Decode']], s.mode, (v) => { s.mode = v; run(); }, 'Mode');
    const open = fileBtn(inBox, async (f) => {
      if (s.mode === 'decode') { input.value = await f.text(); return run(); }
      if (f.size > 25 * 2 ** 20) return toast('That file is over 25 MB, too big to show as Base64 here.');
      file = { name: f.name, type: f.type, size: f.size, bytes: new Uint8Array(await f.arrayBuffer()) };
      run();
    });
    input.addEventListener('input', debounce(run));
    root.append(
      bar(modeSeg, check('URL-safe', s.urlSafe, (v) => { s.urlSafe = v; run(); }), check('Data URI', s.dataUri, (v) => { s.dataUri = v; run(); }), grow(), open,
        button('⇄ Swap', () => {
          if (!o.text) return;
          if (bin) { file = { name: 'decoded.' + bin.ext, type: bin.mime, size: bin.bytes.length, bytes: bin.bytes }; input.value = ''; s.mode = 'encode'; return modeSeg.children[0].click(); }
          input.value = o.text; file = null; s.mode = s.mode === 'encode' ? 'decode' : 'encode'; modeSeg.children[s.mode === 'encode' ? 0 : 1].click();
        }),
        button('Clear', () => { input.value = ''; file = null; run(); input.focus(); })),
      h('div', 'tl-two', inBox, outBox), info,
    );
    run();
  },

  url() {
    const s = { text: '', mode: 'encode', style: 'component', plus: false, ...saved };
    if ('component' in s && !saved.style) s.style = s.component === false ? 'url' : 'component'; // settings saved before 4.13
    delete s.component;
    if (!URL_STYLES.some(([k]) => k === s.style)) s.style = 'component';
    const input = area('Type or paste text or a URL', 6);
    input.value = s.text;
    const o = out();
    const note = h('div', 'tl-url-note');
    const parts = h('div');
    // Query parameters you can edit: the URL below the table is rebuilt from them (it never changes the input).
    const params = (url, list) => {
      const grid = h('div', 'tl-qp');
      const built = h('code', 'tl-qp-url');
      const rebuild = () => {
        const rowsNow = [...grid.querySelectorAll('.tl-qp-row')].map((r) => [...r.querySelectorAll('input')].map((i) => i.value));
        built.textContent = urlWithParams(url, rowsNow);
        title.textContent = `Query parameters (${rowsNow.filter(([k, v]) => k || v).length})`;
      };
      const add = (k = '', v = '') => {
        const key = h('input', 'tl-field tl-mono'), val = h('input', 'tl-field tl-mono');
        key.value = k; val.value = v; key.spellcheck = val.spellcheck = false;
        key.placeholder = 'name'; val.placeholder = 'value';
        key.setAttribute('aria-label', 'Parameter name'); val.setAttribute('aria-label', 'Parameter value');
        const del = button('×', () => { row.remove(); rebuild(); }, 'ghost sm tl-qp-del');
        del.setAttribute('aria-label', 'Remove this parameter'); del.title = 'Remove';
        const row = h('div', 'tl-qp-row', key, val, del);
        grid.append(row);
        return key;
      };
      for (const [k, v] of list) add(k, v);
      grid.addEventListener('input', rebuild);
      const b = box('', h('div', 'tl-pad', grid, h('p', 'muted small tl-qp-hint', 'Values are shown decoded. Edit, add or remove parameters; the URL below is rebuilt and encoded for you.'), built),
        button('Add parameter', () => { add().focus(); rebuild(); }, 'ghost sm'), copyBtn(() => built.textContent));
      const title = b.querySelector('.tl-box-title');
      rebuild();
      return b;
    };
    const run = () => {
      s.text = input.value; save(s);
      parts.replaceChildren(); note.replaceChildren();
      if (!s.text) return o.empty(s.mode === 'encode' ? 'Encoded text appears here.' : 'Decoded text appears here.');
      try { o.set(s.mode === 'encode' ? urlEncode(s.text, s.style) : urlDecode(s.text, s.plus)); } catch (e) { return o.error(e.message); }
      const esc = s.text.match(/%[0-9a-f]{2}/i)?.[0];
      if (s.mode === 'encode' && esc) {
        note.append(h('p', 'tl-note tl-warn', `This already has percent-escapes such as ${esc}. Encoding it again turns each % into %25 (double encoding). Switch to Decode if you meant to read it.`));
      } else if (s.mode === 'decode' && urlLayers(o.text, s.plus)) {
        const n = urlLayers(o.text, s.plus);
        note.append(h('p', 'tl-note tl-warn', `The result still has percent-escapes: this was encoded ${n + 1} times. A URL inside a parameter is often encoded on purpose, but %25 in the input usually means a bug. `,
          button('Decode again', () => { input.value = o.text; run(); }, 'ghost sm')));
      }
      const p = urlParts(s.mode === 'encode' ? s.text : o.text);
      if (p) {
        const list = [['Protocol', p.protocol]];
        if (p.hostUnicode) list.push(['Host', p.hostUnicode, 'as people read it'], ['Punycode', p.host, 'what the browser sends']);
        else list.push(['Host', p.host]);
        list.push(['Path', p.path]);
        if (p.hash) list.push(['Fragment', p.hash]);
        parts.append(box('URL parts', h('div', '', p.lookalike ? h('p', 'tl-note tl-warn tl-pad', p.lookalike) : null, rows(list))));
        parts.append(params(s.mode === 'encode' ? s.text : o.text, p.params));
      }
    };
    const style = h('select');
    for (const [v, t] of URL_STYLES) style.append(new Option(t, v));
    style.value = s.style;
    style.addEventListener('change', () => { s.style = style.value; run(); });
    style.title = 'One value escapes everything special; Whole URL keeps : / ? & =; Form writes spaces as +; Strict RFC 3986 also escapes ! \' ( ) *';
    const opts = h('span', 'tl-opts');
    const showOpts = () => opts.replaceChildren(s.mode === 'encode'
      ? h('label', 'opt', 'Style ', style)
      : check('+ means space', s.plus, (v) => { s.plus = v; run(); }));
    input.addEventListener('input', debounce(run));
    root.append(
      bar(seg([['encode', 'Encode'], ['decode', 'Decode']], s.mode, (v) => { s.mode = v; showOpts(); run(); }, 'Mode'), opts, grow(),
        example(() => { input.value = s.mode === 'encode' ? 'https://shop.example.com/search?q=red shoes&size=42&sort=price_asc#results' : 'https%3A%2F%2Fshop.example.com%2Fsearch%3Fq%3Dred%2520shoes%26size%3D42'; run(); }),
        button('Clear', () => { input.value = ''; run(); input.focus(); })),
      box('Input', input), note, box('Output', o.el, copyBtn(() => o.text)), parts,
    );
    showOpts();
    run();
  },

  jwt() {
    const s = { text: '', enc: 'text', ...saved };
    const input = area('Paste a token (eyJ...)', 5);
    input.value = s.text;
    const head = out('json'), pay = out('json');
    const claims = h('div'), warns = h('div');
    const msg = h('p', 'tl-note');
    msg.textContent = 'Decoding needs no key. To check the signature, paste the secret or public key below. It is checked on this device and never saved.';
    // The key is never put in s, so it is never saved, and this page can't make network requests.
    const key = area('Shared secret', 3);
    const result = h('p', 'tl-verify');
    const encSeg = seg([['text', 'Text'], ['base64', 'Base64URL']], s.enc, (v) => { s.enc = v; save(s); verify(); }, 'Secret format');
    let alg = '', seq = 0;
    const verify = async () => {
      const n = ++seq, set = (cls, text) => { if (n === seq) { result.className = 'tl-verify ' + cls; result.textContent = text; } };
      const hs = /^HS/.test(alg);
      encSeg.hidden = !hs;
      key.placeholder = hs ? 'Paste the shared secret (a test secret is safest). It is never saved.' : "Paste the public key: PEM, certificate, JWK, or the issuer's key set (JWKS). This page never fetches keys.";
      key.setAttribute('aria-label', hs ? 'Shared secret' : 'Public key');
      if (!input.value.trim() || !key.value.trim()) return set('', 'Not checked yet. Paste the key to check the signature.');
      try {
        const r = await jwtVerify(input.value, key.value, s.enc);
        set(r.ok ? 'ok' : 'bad', (r.ok ? '✓ ' : '✗ ') + r.msg);
      } catch (e) { set('bad', '✗ ' + e.message); }
    };
    const run = () => {
      s.text = input.value; save(s);
      claims.replaceChildren(); warns.replaceChildren();
      alg = '';
      input.classList.remove('expired');
      if (!s.text.trim()) { head.empty('The header appears here.'); pay.empty('The payload appears here.'); return verify(); }
      let t;
      try { t = jwtDecode(s.text); } catch (e) { head.error(e.message); pay.empty(''); return verify(); }
      alg = String(t.header.alg || '');
      head.set(JSON.stringify(t.header, null, 2));
      if (t.jwe) pay.empty(`This token is encrypted (JWE${t.header.enc ? ', ' + t.header.enc : ''}). Only the holder of its private key can read the payload, so there is nothing to decode or verify here.`);
      else pay.set(JSON.stringify(t.payload, null, 2));
      for (const w of jwtWarnings(t)) warns.append(h('p', 'd-info', w));
      const now = Date.now(), list = [];
      for (const [k, v] of Object.entries(t.payload || {})) {
        let value = typeof v === 'string' ? v : JSON.stringify(v), note = '';
        if (['exp', 'iat', 'nbf', 'auth_time'].includes(k) && typeof v === 'number' && v < 1e11) {
          const d = new Date(v * 1000);
          note = relative(d, now);
          if (k === 'exp') note = d < now ? `expired ${note}` : `valid, expires ${note}`;
          value = d.toLocaleString();
        }
        list.push([k, value, note, JWT_CLAIMS[k]]);
      }
      for (const k of ['alg', 'kid', 'enc']) if (t.header[k] != null) list.push([k, String(t.header[k]), '', JWT_CLAIMS[k]]);
      if (list.length) claims.append(box('Claims', rows(list)));
      const exp = t.payload?.exp;
      input.classList.toggle('expired', typeof exp === 'number' && exp * 1000 < now);
      verify();
    };
    input.addEventListener('input', debounce(run));
    key.addEventListener('input', debounce(verify));
    root.append(
      bar(grow(), example(() => { input.value = EXAMPLE_JWT; key.value = 'devshire-example-secret'; s.enc = 'text'; encSeg.children[0].click(); run(); }), button('Clear', () => { input.value = ''; key.value = ''; run(); input.focus(); })),
      box('Token', input), msg, warns,
      h('div', 'tl-two', box('Header', head.el, copyBtn(() => head.text)), box('Payload', pay.el, toJson(() => pay.text), copyBtn(() => pay.text))),
      fold('Verify signature', h('div', 'tl-pad', key, result), encSeg), claims,
    );
    // Create: sign a new HS256/384/512 token here. The secret and the new token are never saved or shared.
    const dec = [...root.children], top = dec.shift();
    const now = Math.floor(Date.now() / 1000);
    const payload = area('Payload (JSON)', 7);
    payload.value = JSON.stringify({ sub: 'user_42', name: 'Asha', role: 'editor', iat: now, exp: now + 3600 }, null, 2);
    const secret = h('input', 'tl-field tl-mono');
    secret.placeholder = 'Secret to sign with (a test secret is safest). It is never saved.';
    secret.setAttribute('aria-label', 'Secret'); secret.autocomplete = 'off'; secret.spellcheck = false;
    const tok = out(), weak = h('p', 'd-info');
    let senc = 'text', sseq = 0;
    const sign = async () => {
      const n = ++sseq;
      weak.hidden = true;
      if (!secret.value) return tok.empty('Type a secret above to sign the token.');
      try {
        const r = await jwtSign(s.calg, '', payload.value, secret.value, senc);
        if (n !== sseq) return;
        tok.set(r.token); weak.textContent = r.weak; weak.hidden = !r.weak;
      } catch (e) { if (n === sseq) tok.error(e.message); }
    };
    if (!['HS256', 'HS384', 'HS512'].includes(s.calg)) s.calg = 'HS256';
    const mk = [
      box('Payload', payload, seg([['HS256', 'HS256'], ['HS384', 'HS384'], ['HS512', 'HS512']], s.calg, (v) => { s.calg = v; save(s); sign(); }, 'Algorithm')),
      box('Secret', h('div', 'tl-pad', secret), seg([['text', 'Text'], ['base64', 'Base64URL']], 'text', (v) => { senc = v; sign(); }, 'Secret format')),
      weak,
      box('Signed token', tok.el, button('Decode it', () => { if (!tok.text) return toast('Nothing to decode yet.'); input.value = tok.text; mode.children[0].click(); run(); }), copyBtn(() => tok.text)),
    ];
    payload.addEventListener('input', debounce(sign)); secret.addEventListener('input', debounce(sign));
    const show = (m) => {
      s.mode = m; save(s);
      for (const e of dec) e.hidden = m !== 'decode';
      for (const e of mk) e.hidden = m === 'decode';
      for (const b of top.querySelectorAll('button:not(.seg button)')) b.hidden = m !== 'decode';
      if (m === 'create') sign();
    };
    const mode = seg([['decode', 'Decode'], ['create', 'Create']], s.mode === 'create' ? 'create' : 'decode', show, 'Mode');
    top.prepend(mode);
    root.append(...mk);
    show(s.mode === 'create' ? 'create' : 'decode');
    run();
  },

  timestamp() {
    const here = tzFind(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC') || 'UTC';
    const s = { text: '', unit: 'auto', zone: here, also: ['UTC'], mode: 'one', log: '', ...saved };
    s.zone = tzValid(s.zone) ? s.zone : here;
    s.also = (Array.isArray(s.also) ? s.also : []).filter((z) => typeof z === 'string' && tzValid(z)).slice(0, 8);
    const unitSel = h('select');
    unitSel.setAttribute('aria-label', 'Unit');
    for (const [v, t] of [['auto', 'Detect'], ['seconds', 'Seconds'], ['milliseconds', 'Milliseconds'], ['microseconds', 'Microseconds'], ['nanoseconds', 'Nanoseconds'],
      ['ticks', '.NET ticks'], ['filetime', 'Windows FILETIME / LDAP'], ['excel', 'Excel serial date']]) unitSel.append(new Option(t, v));
    const TIME_UNIT_NAMES = { ticks: '.NET ticks', filetime: 'Windows FILETIME', excel: 'an Excel serial date' };
    unitSel.value = s.unit;
    unitSel.addEventListener('change', () => { s.unit = unitSel.value; run(); });
    const nowSec = h('code', 'tl-now-val'), nowMs = h('code', 'tl-now-val');
    const tick = () => { const n = Date.now(); nowSec.textContent = Math.floor(n / 1000); nowMs.textContent = n; };
    tick();
    setInterval(tick, 1000);
    const nowBox = h('div', 'tl-now',
      h('span', 'tl-now-item', h('span', 'muted small', 'Now, seconds'), nowSec, button('Copy', () => copy(nowSec.textContent))),
      h('span', 'tl-now-item', h('span', 'muted small', 'Milliseconds'), nowMs, button('Copy', () => copy(nowMs.textContent))));
    const input = h('input', 'tl-field');
    input.placeholder = 'e.g. 1764253800, 2026-11-27 14:30, a MongoDB ObjectId or a ULID';
    input.setAttribute('aria-label', 'Timestamp or date');
    input.value = s.text;
    input.spellcheck = false;
    // One time zone for both modes: dates without a zone are read in it, and the log notes use it.
    const zone = zoneField('Time zone', 'City or time zone');
    zonePick(zone, (z) => { if (z) s.zone = z; zone.value = tzOption(s.zone); run(); });
    const add = zoneField('Also show in', 'Add a city');
    zonePick(add, (z) => { add.value = ''; if (z && !s.also.includes(z)) { s.also = [...s.also, z].slice(-8); run(); } });
    const res = h('div');
    const log = area('Paste a log, JSON or CSV. Each Unix time, and each ISO time with Z or an offset, gets its readable time added after it.', 10);
    log.value = s.log;
    const logOut = out();
    const logBox = box('With times added', logOut.el, copyBtn(() => logOut.text));
    const one = bar(h('label', 'tl-field-wrap', h('span', 'tl-box-title', 'Timestamp or date'), input), h('label', 'opt', 'Unit ', unitSel),
      button('Use now', () => { input.value = String(Math.floor(Date.now() / 1000)); run(); }));
    const many = h('div', 'ts-many', h('div', 'tl-two', box('Log or text', log), logBox));
    const zoneBar = bar(h('label', 'tl-field-wrap cr-zone', h('span', 'tl-box-title', 'Time zone'), zone), button('UTC', () => { s.zone = 'UTC'; zone.value = tzOption('UTC'); run(); }),
      button('My zone', () => { s.zone = here; zone.value = tzOption(here); run(); }));
    const city = (z) => tzCity(z) + (z === here ? ' (you)' : '');
    const showOne = () => {
      s.text = input.value;
      if (!s.text.trim()) return res.replaceChildren(emptyNote('Type a timestamp or a date above.'));
      const r = parseTime(s.text, s.unit, s.zone);
      if (!r) return res.replaceChildren(h('p', 'tl-err', s.unit === 'auto' ? 'Not a timestamp, date or time-carrying ID this tool understands.' : 'Not a number in this unit.'));
      const d = r.date, ms = d.getTime(), f = timeFormats(ms, s.zone);
      res.replaceChildren(box(r.unit === 'date' ? 'Read as a date' : `Read as ${TIME_UNIT_NAMES[r.unit] || r.unit}`, rows([
        ['Unix seconds', String(Math.floor(ms / 1000))],
        ['Milliseconds', String(ms)],
        ['ISO 8601 (UTC)', d.toISOString()],
        [`ISO 8601 (${tzCity(s.zone)})`, f.iso],
        ['RFC 2822 (email)', f.rfc2822],
        ['HTTP date', f.http],
        ['Relative', relative(d)],
        ['ISO week', f.isoWeek, '', 'Year, week number, weekday (Monday is 1)'],
        ['Day of year', f.dayOfYear],
        ['Excel serial date', f.excel, '', `On the ${tzCity(s.zone)} clock`],
        ['.NET ticks', f.ticks],
        ['Windows FILETIME / LDAP', f.filetime],
      ])));
      const zones = [s.zone, ...s.also.filter((z) => z !== s.zone)];
      const t = h('div', 'tl-rows');
      for (const z of zones) {
        const v = zoneStamp(ms, z), btns = h('span', 'tz-btns', button('Copy', () => copy(v), 'ghost sm tl-row-copy'));
        if (z !== s.zone) {
          const x = button('Remove', () => { s.also = s.also.filter((a) => a !== z); run(); }, 'ghost sm');
          x.setAttribute('aria-label', `Remove ${tzCity(z)}`);
          btns.append(x);
        }
        t.append(h('div', 'tl-row', h('span', 'tl-row-label', city(z)), h('span', 'tl-row-val', h('code', '', v), h('span', 'muted small', ' ' + tzOffsetText(tzOffset(z, ms)))), btns));
      }
      res.append(fold('Same moment in', t, h('span', 'ts-add', add)));
      const where = r.assumed && r.assumed !== 'UTC' && r.assumed !== 'local' ? `${tzCity(r.assumed)} time (${r.assumed})` : '';
      if (r.assumed === 'UTC') res.append(h('p', 'tl-note', 'A date on its own is read as midnight UTC (the ISO 8601 rule). Add a time, such as T09:00, to read it in your own time zone.'));
      else if (where) res.append(h('p', 'tl-note', r.unit === 'excel' ? `Excel dates carry no time zone, so this is read as ${where}. Change the time zone above if the sheet came from elsewhere.`
        : `No time zone in "${s.text.trim()}", so it is read as ${where}. Add Z for UTC or an offset such as +05:30, or change the time zone above.`));
      if (r.dst === 'gap') res.append(h('p', 'tl-note', `That clock time never happens in ${tzCity(r.assumed)}: clocks jump forward over it. It is read with the offset from before the jump.`));
      if (r.dst === 'repeat') res.append(h('p', 'tl-note', `That clock time happens twice in ${tzCity(r.assumed)}: clocks go back over it. The first one is used.`));
    };
    const showMany = () => {
      s.log = log.value;
      if (!s.log.trim()) return logOut.empty('Paste text on the left.');
      const finds = timeFinds(s.log);
      logBox.querySelector('.tl-box-title').textContent = `With times added (${finds.length} found)`;
      logOut.set(timeAnnotate(s.log, s.zone, finds));
    };
    const run = () => {
      one.hidden = res.hidden = s.mode !== 'one'; many.hidden = s.mode === 'one';
      if (s.mode === 'one') showOne(); else showMany();
      save(s);
    };
    input.addEventListener('input', debounce(run));
    log.addEventListener('input', debounce(run));
    zone.value = tzOption(s.zone);
    const sample = () => {
      if (s.mode === 'one') input.value = '1764253800';
      else log.value = '2026-11-27T09:12:44Z INFO job started id=8812\n{"user":"ada","created":1795770764,"expires_ms":1795857164000}\n2026-11-27T09:13:02+00:00 WARN retry v2.4.1 build=20261127';
      run();
    };
    root.append(nowBox, bar(seg([['one', 'One value'], ['many', 'Annotate a log']], s.mode, (v) => { s.mode = v; run(); }, 'Mode'), grow(), example(sample)), one, zoneBar, res, many);
    run();
  },

  timezone() {
    const here = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const pad = (n) => String(n).padStart(2, '0');
    const nowIn = (z) => { const l = tzLocal(z, Date.now()); return { date: `${l.y}-${pad(l.mo)}-${pad(l.d)}`, time: `${pad(l.h)}:${pad(l.mi)}` }; };
    const h12 = /h1[12]/.test(new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hourCycle || '');
    // A link (?z=base&c=cities&h=12, plus d and t when it names a moment) wins over this tab's saved state.
    const q = new URLSearchParams(location.search), shared = q.has('d') && q.has('t');
    const fromUrl = Object.fromEntries([['base', q.get('z')], ['cities', q.has('c') ? q.get('c').split(',').map((z) => tzFind(z)).filter(Boolean) : null],
      ['h12', q.has('h') ? q.get('h') === '12' : null], ['date', /^\d{4}-\d\d-\d\d$/.test(q.get('d')) ? q.get('d') : null], ['time', /^\d\d:\d\d$/.test(q.get('t')) ? q.get('t') : null],
      ['hours', q.has('w') ? Object.fromEntries(q.get('w').split(',').map((x) => /^(.+):(\d+)-(\d+)$/.exec(x)).filter((m) => m && tzValid(m[1]) && +m[2] < +m[3] && +m[3] <= 24)
        .map((m) => [tzFind(m[1]), [m[2] * 60, m[3] * 60]])) : null]]
      .filter(([, v]) => v != null));
    const s = { base: here, cities: ['UTC', 'America/New_York', 'Europe/London'], h12, ...nowIn(here), ...saved, ...fromUrl };
    s.base = tzFind(s.base) || here;
    s.hours = s.hours && typeof s.hours === 'object' ? s.hours : {};  // working hours per city, when not 9 to 18
    s.cities = (Array.isArray(s.cities) ? s.cities : []).filter((z) => typeof z === 'string' && tzValid(z)).slice(0, 12);
    // Someone opened a shared moment: show it in their own time too.
    if (shared && s.base !== tzFind(here) && !s.cities.includes(tzFind(here))) s.cities = [tzFind(here), ...s.cities].slice(0, 12);
    const field = (type, label) => { const i = h('input', 'tl-field'); i.type = type; i.setAttribute('aria-label', label); return i; };
    const date = field('date', 'Date'); date.value = s.date;
    const time = field('time', 'Time'); time.value = s.time;
    const base = zoneField('Time zone of this time', 'City or time zone'); base.value = tzOption(s.base);
    zonePick(base, (z) => { if (z) s.base = z; base.value = tzOption(s.base); run(); });
    const add = zoneField('Add a city', 'Add a city, country or zone, e.g. Tokyo');
    const addCity = (z) => {
      if (!z) return;
      add.value = '';
      if (z === s.base || s.cities.includes(z)) return toast(`${tzCity(z)} is already in the list.`);
      if (s.cities.length >= 12) return toast('That is the most cities this page shows (12). Remove one first.');
      s.cities.push(z); run();
    };
    zonePick(add, addCity);
    const note = h('div');
    const res = h('div');
    const plan = h('div');
    const changes = h('div');
    let lines = [], moment = 0, hoursOpen = false;
    // The page address keeps the cities and clock, so a bookmark opens the same list; a copied link adds the moment.
    const link = (withTime) => {
      const w = [s.base, ...s.cities].filter((z) => s.hours[z]).map((z) => `${tzName(z)}:${s.hours[z][0] / 60}-${s.hours[z][1] / 60}`).join(',');
      const u = new URLSearchParams({ z: tzName(s.base), c: s.cities.map(tzName).join(','), h: s.h12 ? '12' : '24', ...(w ? { w } : {}), ...(withTime ? { d: s.date, t: s.time } : {}) });
      return `${location.origin}${location.pathname}?${String(u).replace(/%2F/g, '/').replace(/%2C/g, ',').replace(/%3A/g, ':')}`;
    };
    const event = () => {
      if (!moment) { toast('Pick a date and a time first.'); return null; }
      return ['Meeting', moment, moment + 36e5, `${lines.join('\n')}\n\nSee it in your own time: ${link(true)}`];  // ponytail: always one hour, titled "Meeting"
    };
    const share = h('div', 'tz-share',
      h('span', 'muted small', 'Add to calendar'),
      button('Google', () => { const e = event(); if (e) window.open(gcalUrl(...e), '_blank', 'noopener'); }),
      button('Outlook', () => { const e = event(); if (e) window.open(outlookUrl(...e), '_blank', 'noopener'); }),
      button('.ics file', () => { const e = event(); if (e) saveFile(new Blob([icsEvent(...e)], { type: 'text/calendar' }), 'meeting.ics'); }));
    const run = () => {
      Object.assign(s, { date: date.value, time: time.value }); save(s);
      history.replaceState(history.state, '', link(false).slice(location.origin.length) + location.hash);
      const [y, mo, d] = s.date.split('-').map(Number), [hh, mi] = s.time.split(':').map(Number);
      if (!y || Number.isNaN(hh) || Number.isNaN(mi)) { moment = 0; note.replaceChildren(); changes.replaceChildren(); plan.replaceChildren(); return res.replaceChildren(emptyNote('Pick a date and a time above.')); }
      const { ms, note: dst } = tzToUtc(s.base, y, mo, d, hh, mi);
      moment = ms;
      const shown = tzLocal(s.base, ms);
      note.replaceChildren(!dst ? '' : h('p', 'tz-note muted small', dst === 'gap'
        ? `${s.time} does not exist in ${tzCity(s.base)} on that day: the clocks go forward. Showing ${pad(shown.h)}:${pad(shown.mi)} instead.`
        : `${s.time} happens twice in ${tzCity(s.base)} on that day, as the clocks go back. Showing the first one.`));
      const zones = [s.base, ...s.cities.filter((z) => z !== s.base)];
      const baseOff = tzOffset(s.base, ms), baseDay = Date.UTC(shown.y, shown.mo - 1, shown.d);
      const long = { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: !!s.h12 };
      const t = h('div', 'tl-rows tz-rows');
      lines = [];
      for (const z of zones) {
        const off = tzOffset(z, ms), l = tzLocal(z, ms);
        const value = new Intl.DateTimeFormat(undefined, { timeZone: z, ...long }).format(ms);
        const shift = (Date.UTC(l.y, l.mo - 1, l.d) - baseDay) / 864e5;
        const abbr = tzAbbr(z, ms), bits = [abbr ? `${abbr} (${tzOffsetText(off)})` : tzOffsetText(off)];
        if (z !== s.base) bits.push(tzDiffText(off - baseOff));
        if (shift) bits.push(shift > 0 ? 'next day' : 'previous day');
        const name = tzCity(z) + (z === here ? ' (you)' : '');
        lines.push(`${name}: ${new Intl.DateTimeFormat(undefined, { timeZone: z, ...long, year: 'numeric' }).format(ms)} (${tzOffsetText(off)})`);
        const btns = h('span', 'tz-btns', button('Copy', () => copy(value), 'ghost sm tl-row-copy'));
        if (z !== s.base) {
          const x = button('Remove', () => { s.cities = s.cities.filter((c) => c !== z); run(); }, 'ghost sm');
          x.setAttribute('aria-label', `Remove ${tzCity(z)}`);
          btns.append(x);
        }
        t.append(h('div', 'tl-row' + (z === s.base ? ' tz-base' : ''), h('span', 'tl-row-label', name),
          h('span', 'tl-row-val', h('code', '', value), h('span', 'muted small', ' ' + bits.join(' · '))), btns));
      }
      res.replaceChildren(box('Same moment in each city', h('div', '', t, share), copyBtn(() => lines.join('\n')),
        button('Copy link', () => copy(link(true)), 'ghost sm')));
      // Clocks that change in the next 8 weeks, and what that does to the gap from the base city.
      const ahead = zones.map((z) => [z, tzNextChange(z, ms)]).filter(([, c]) => c).sort((a, b) => a[1].at - b[1].at);
      const gap = (m) => (m ? `${tzDiffText(Math.abs(m)).slice(1)} ${m > 0 ? 'ahead' : 'behind'}` : 'the same time');
      changes.replaceChildren(...ahead.map(([z, c]) => h('p', 'tz-note tz-change small',
        `${tzCity(z)} ${c.to > c.from ? 'moves its clocks forward' : 'moves its clocks back'} ${tzDiffText(Math.abs(c.to - c.from)).slice(1)} on ${new Intl.DateTimeFormat(undefined, { timeZone: z, weekday: 'short', day: 'numeric', month: 'short' }).format(c.at)}. `
        + (z === s.base ? 'The gaps to the other cities change from then.' : `After that it is ${gap(c.to - tzOffset(s.base, c.at))}${c.to === tzOffset(s.base, c.at) ? ' as' : c.to > tzOffset(s.base, c.at) ? ' of' : ''} ${tzCity(s.base)} (until then ${gap(c.from - tzOffset(s.base, c.at - 6e4))}).`))));
      // Meeting planner: the base zone's day, one cell per hour.
      const start = tzToUtc(s.base, y, mo, d, 0, 0).ms;
      const { rows: cells, overlap } = tzPlanner(zones, start, s.hours);
      const best = overlap.some(Boolean) ? null : tzBest(cells);
      const at = Math.floor((ms - start) / 36e5);
      const grid = h('div', 'tz-grid');
      grid.setAttribute('role', 'img');
      zones.forEach((z, r) => {
        grid.append(h('span', 'tz-name', tzCity(z)));
        cells[r].forEach((c, i) => {
          // a new day starts in this hour: show its weekday, as a calendar strip would
          const day = c.h === 0 ? tzLocal(z, start + i * 36e5).wd : '';
          const label = day || (s.h12 ? [String(c.h % 12 || 12), h('small', '', c.h < 12 ? 'am' : 'pm')] : [String(c.h)]);
          const cell = h('span', 'tz-cell' + (c.work ? ' work' : c.off ? ' off' : c.night ? ' night' : ' edge') + (day ? ' day' : '') + (day && i ? ' mid' : ''), ...[].concat(label));
          cell.dataset.i = i;
          cell.title = `${new Intl.DateTimeFormat(undefined, { timeZone: z, weekday: 'short', hour: 'numeric', minute: '2-digit', hour12: !!s.h12 }).format(start + i * 36e5)} in ${tzCity(z)}${c.off ? ', weekend' : c.work ? ', working hours' : ''}`;
          grid.append(cell);
        });
      });
      grid.append(h('span', 'tz-name tz-all', 'Everyone'));
      overlap.forEach((on, i) => { const c = h('span', 'tz-cell' + (on ? ' all' : best?.i === i ? ' best' : ' none')); c.dataset.i = i; grid.append(c); });
      if (at >= 0 && at < 24) { // the chosen hour: one band down every row
        const band = h('span', 'tz-band');
        band.style.gridColumn = `${at + 2} / span 1`; band.style.gridRow = `1 / span ${zones.length + 1}`;
        grid.append(band);
      }
      const hr = (n) => (s.h12 ? `${n % 12 || 12} ${n % 24 < 12 ? 'am' : 'pm'}` : `${pad(n % 24)}:00`);
      const ranges = tzRanges(overlap).map(([a, b]) => `${hr(a)}–${hr(b)}`);
      const summary = zones.length < 2 ? 'Add a city to see when your working hours overlap.'
        : ranges.length ? `Everyone is at work ${ranges.join(' and ')}, ${tzCity(s.base)} time.`
        : best?.work ? `No hour has everyone at work. Closest: ${hr(best.i)}–${hr(best.i + 1)}, ${tzCity(s.base)} time, when ${best.work} of ${zones.length} cities are at work.`
        : 'There is no hour when anyone is at work on this day. Try another date.';
      grid.setAttribute('aria-label', summary);
      const key = (cls, text) => h('span', 'tz-key', h('i', 'tz-cell ' + cls), text);
      const custom = zones.some((z) => s.hours[z]);
      const legend = h('div', 'tz-legend muted small', key('work', custom ? 'Working hours' : `Working hours, ${hr(9)} to ${hr(18)}`), key('edge', 'Early or late'), key('night', `Night, ${hr(22)} to ${hr(7)}`),
        key('off', 'Weekend'), key('all', 'Everyone at work'), ...(best?.work ? [key('best', 'Closest')] : []));
      const wrap = h('div', 'tz-plan', grid);
      // Working hours per city: an hour earlier or later at either end.
      const hoursList = h('div', 'tz-hours');
      hoursList.hidden = !hoursOpen;
      for (const z of zones) {
        const [from, to] = s.hours[z] ?? [540, 1080], city = tzCity(z);
        const set = (f, t) => { if (f < 0 || t > 1440 || f >= t) return; s.hours = { ...s.hours }; if (f === 540 && t === 1080) delete s.hours[z]; else s.hours[z] = [f, t]; run(); };
        const step = (label, aria, fn) => { const b = button(label, fn, 'ghost sm tz-step'); b.setAttribute('aria-label', aria); return b; };
        hoursList.append(h('div', 'tz-hours-row', h('span', 'tz-hours-city', city),
          h('span', 'tz-hours-end', step('−', `${city} starts an hour earlier`, () => set(from - 60, to)), h('code', '', hr(from / 60)), step('+', `${city} starts an hour later`, () => set(from + 60, to))),
          h('span', 'muted', 'to'),
          h('span', 'tz-hours-end', step('−', `${city} ends an hour earlier`, () => set(from, to - 60)), h('code', '', hr(to / 60)), step('+', `${city} ends an hour later`, () => set(from, to + 60))),
          s.hours[z] ? button('Reset', () => set(540, 1080)) : ''));
      }
      const hoursBtn = button('Working hours', () => { hoursOpen = !hoursOpen; hoursList.hidden = !hoursOpen; hoursBtn.setAttribute('aria-expanded', hoursOpen); });
      hoursBtn.setAttribute('aria-expanded', hoursOpen);
      plan.replaceChildren(fold('Meeting planner', h('div', '', wrap, hoursList, h('div', 'tz-foot', h('p', 'tz-sum small', summary), legend)),
        hoursBtn, seg([[false, '24h'], [true, '12h']], !!s.h12, (v) => { s.h12 = v; run(); }, 'Clock')));
      const on = grid.querySelector('.tz-band'); // on a phone, scroll the strip to the chosen hour
      if (on && wrap.scrollWidth > wrap.clientWidth) wrap.scrollLeft += on.getBoundingClientRect().left - wrap.getBoundingClientRect().left - wrap.clientWidth / 2;
    };
    plan.addEventListener('click', (e) => {
      const i = e.target.closest?.('.tz-cell')?.dataset.i;
      if (i == null) return;
      time.value = `${pad(+i)}:00`; run();
    });
    // Date: a month calendar. Arrows move by day and week, Page Up and Down by month, Enter picks.
    const [dateBox, dateBtn] = pickBtn(date, 'Choose a date', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4');
    const first = (() => { try { const l = new Intl.Locale(navigator.language); return (l.getWeekInfo?.() ?? l.weekInfo)?.firstDay % 7 || 0; } catch { return 0; } })();
    const ymd = (t) => new Date(t).toISOString().slice(0, 10);
    const utc = (v) => { const [y, mo, d] = v.split('-').map(Number); return y ? Date.UTC(y, mo - 1, d) : Date.UTC(...nowIn(s.base).date.split('-').map((n, k) => +n - (k === 1))); };
    let at = 0;
    const cal = popup(dateBtn, dateBox, (pop) => {
      const d0 = new Date(at), y = d0.getUTCFullYear(), mo = d0.getUTCMonth();
      const start = Date.UTC(y, mo, 1) - ((new Date(Date.UTC(y, mo, 1)).getUTCDay() - first + 7) % 7) * 864e5;
      const fmt = (o) => new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', ...o });
      const nav = (n, label, path) => { const b = h('button', 'tl-pick-btn tl-cal-nav'); b.type = 'button'; b.setAttribute('aria-label', label); b.tabIndex = -1;
        b.innerHTML = `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`; b.addEventListener('click', () => { at = Date.UTC(y, mo + n, 1); cal.show(); }); return b; };
      const grid = h('div', 'tl-cal-grid');
      grid.setAttribute('role', 'grid');
      for (let k = 0; k < 7; k++) { const w = h('span', '', fmt({ weekday: 'narrow' }).format(Date.UTC(2023, 0, 1 + first + k))); w.title = fmt({ weekday: 'long' }).format(Date.UTC(2023, 0, 1 + first + k)); grid.append(w); }
      const today = nowIn(s.base).date;
      for (let k = 0; k < 42; k++) {
        const t = start + k * 864e5, v = ymd(t);
        const b = h('button', 'tl-cal-day' + (new Date(t).getUTCMonth() !== mo ? ' out' : '') + (v === today ? ' today' : '') + (t === at ? ' active' : ''), String(new Date(t).getUTCDate()));
        b.type = 'button'; b.tabIndex = -1; b.id = `${pop.id}-d${k}`;
        b.setAttribute('aria-label', fmt({ dateStyle: 'full' }).format(t));
        b.setAttribute('aria-selected', v === date.value);
        b.addEventListener('click', () => pickDate(v));
        if (t === at) dateBtn.setAttribute('aria-activedescendant', b.id);
        grid.append(b);
      }
      pop.classList.add('tl-cal');
      pop.replaceChildren(h('div', 'tl-cal-head', nav(-1, 'Previous month', 'm15 6-6 6 6 6'), h('span', '', fmt({ month: 'long', year: 'numeric' }).format(Date.UTC(y, mo, 1))), nav(1, 'Next month', 'm9 6 6 6-6 6')),
        grid, h('div', 'tl-cal-foot', button('Today', () => pickDate(today))));
      return (e) => {
        const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
        if (step) at += step * 864e5;
        else if (e.key === 'PageUp' || e.key === 'PageDown') { const d = new Date(at); at = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + (e.key === 'PageUp' ? -1 : 1), Math.min(d.getUTCDate(), 28)); }
        else if (e.key === 'Enter' || e.key === ' ') { pickDate(ymd(at)); return true; }
        else return false;
        cal.show();
        return true;
      };
    }, 'dialog');
    const pickDate = (v) => { cal.hide(); date.value = v; run(); };
    dateBtn.addEventListener('click', () => { if (cal.open) return cal.hide(); at = utc(date.value); dateBtn.focus(); cal.show(); });
    // Time: every half hour, shown in both clocks (the field follows the browser's own).
    const [timeBox, timeBtn] = pickBtn(time, 'Choose a time', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2');
    timeBtn.setAttribute('aria-haspopup', 'listbox');
    const clock = menu(timeBtn, timeBox, () => {
      const [hh, mi] = time.value.split(':').map(Number);
      const list = Array.from({ length: 48 }, (_, k) => { const hr = k >> 1, mm = k % 2 ? '30' : '00';
        return [`${pad(hr)}:${mm}`, [`${pad(hr)}:${mm}`, h('span', 'muted', `${hr % 12 || 12}:${mm} ${hr < 12 ? 'am' : 'pm'}`)]]; });
      return [list, Number.isNaN(hh) ? 18 : hh * 2 + (mi >= 30)];
    }, (v) => { time.value = v; run(); });
    timeBtn.addEventListener('click', () => { if (clock.open) return clock.hide(); timeBtn.focus(); clock.show(); });
    // Alt+Down would open the browser's own picker: open ours instead.
    for (const [f, b] of [[date, dateBtn], [time, timeBtn]]) f.addEventListener('keydown', (e) => { if (e.altKey && e.key === 'ArrowDown') { e.preventDefault(); b.click(); } });
    date.addEventListener('change', run);
    time.addEventListener('change', run);
    time.addEventListener('input', debounce(run));
    const now = button('Now', () => { Object.assign(s, nowIn(s.base)); date.value = s.date; time.value = s.time; run(); });
    const lab = (text, el) => h('label', 'tl-field-wrap', h('span', 'tl-box-title', text), el);
    root.append(
      bar(lab('Date', dateBox), lab('Time', timeBox), lab('In', base), now),
      note, res, changes,
      bar(lab('Add a city', add), button('Add', () => add.dispatchEvent(new Event('change')))),
      plan);
    run();
  },

  regex() {
    const s = { pattern: '\\b(\\w+)@(\\w+)\\.com\\b', flags: 'g', text: 'Write to asha@example.com or ravi@devshire.com', repl: '', yes: '', no: '', ...saved };
    const pat = h('input', 'tl-field tl-mono'); pat.value = s.pattern; pat.spellcheck = false; pat.placeholder = 'Pattern, without slashes';
    pat.setAttribute('aria-label', 'Pattern');
    const flagBox = h('span', 'tl-opts'), flagIn = {};
    const FLAGS = [['g', 'g: all'], ['i', 'i: ignore case'], ['m', 'm: multiline'], ['s', 's: dot all'], ['u', 'u: unicode'], ['v', 'v: unicode sets'], ['y', 'y: sticky']];
    // g, i, m and s cover most patterns; u, v and y wait behind "More" until asked for or set.
    const rare = h('span', 'tl-opts'), more = button('More', () => { rare.hidden = false; more.hidden = true; }, 'linkish small');
    rare.hidden = true; more.setAttribute('aria-label', 'More flags: u, v, y');
    const setFlags = (f) => { s.flags = [...new Set(f)].filter((x) => flagIn[x]).join(''); for (const [k] of FLAGS) flagIn[k].checked = s.flags.includes(k); if (/[uvy]/.test(s.flags)) { rare.hidden = false; more.hidden = true; } };
    for (const [f, label] of FLAGS) {
      const l = check(label, false, (on) => { let f2 = on ? s.flags + f : s.flags.replace(f, ''); if (on && 'uv'.includes(f)) f2 = f2.replace(f === 'u' ? 'v' : 'u', ''); setFlags(f2); run(); });
      flagIn[f] = l.querySelector('input'); ('uvy'.includes(f) ? rare : flagBox).append(l);
    }
    flagBox.append(more, rare);
    setFlags(s.flags);
    const input = area('Text to test', 8); input.value = s.text;
    const hl = h('pre', 'tl-pre tl-hl');
    const list = h('div');
    const repl = h('input', 'tl-field tl-mono'); repl.value = s.repl; repl.placeholder = 'Replace with, e.g. $2: $1 (optional)';
    const replOut = out();
    const stat = h('span', 'muted small tl-stat');
    const pasted = h('p', 'tl-note tl-rx-pasted');
    // Explanation, tests and other languages: built from the pattern alone, after it compiles.
    const ex = h('div', 'tl-rx-ex');
    const exBox = fold('Explanation', ex);
    const yes = area('One line per text that should match', 4), no = area('One line per text that should not match', 4);
    yes.value = s.yes; no.value = s.no;
    const testOut = h('ul', 'tl-rx-tests'), testSum = h('span', 'small tl-stat');
    const testBox = fold('Tests', h('div', 'tl-pad', h('div', 'tl-two', h('label', 'tl-rx-tl', h('span', 'muted small', 'Should match'), yes), h('label', 'tl-rx-tl', h('span', 'muted small', 'Should not match'), no)), testOut), testSum);
    const port = h('div', 'tl-rows');
    const portBox = fold('Use it in other languages', port);
    const lines = (t) => t.split('\n').filter((l) => l !== '');
    const run = async () => {
      Object.assign(s, { pattern: pat.value, text: input.value, repl: repl.value, yes: yes.value, no: no.value }); save(s);
      exBox.hidden = portBox.hidden = true; testOut.replaceChildren(); testSum.textContent = '';
      if (!s.pattern) { list.replaceChildren(); stat.textContent = ''; hl.textContent = s.text; return replOut.empty('Type a pattern above.'); }
      const tests = { yes: lines(s.yes), no: lines(s.no) };
      const r = await regexAsync([s.pattern, s.flags, s.text, s.repl || null, 1000, tests]);
      if (!r) return; // a newer run took over
      list.replaceChildren(); hl.replaceChildren();
      if (r.error) { stat.textContent = r.error; stat.className = 'small tl-stat bad'; hl.textContent = s.text; return replOut.empty(''); }
      stat.textContent = r.matches.length ? `${r.matches.length}${r.capped ? '+' : ''} match${r.matches.length === 1 ? '' : 'es'}` : 'No match';
      stat.className = 'small tl-stat ' + (r.matches.length ? 'ok' : 'muted');
      let at = 0;
      for (const m of r.matches) { hl.append(s.text.slice(at, m.index), h('mark', '', m.text)); at = m.index + m.text.length; }
      hl.append(s.text.slice(at));
      const found = r.matches.slice(0, 200).map((m, i) => [`Match ${i + 1} at ${m.index}`, m.text,
        [...m.groups.map((g, j) => `$${j + 1}=${g ?? '–'}`), ...Object.entries(m.named || {}).map(([k, v]) => `${k}=${v ?? '–'}`)].join('  ')]);
      if (found.length) list.append(box('Matches', rows(found)));
      if (s.repl) replOut.set(r.replaced); else replOut.empty('Type a replacement above to preview it.');

      ex.replaceChildren(...regexExplain(s.pattern, s.flags).map((x) => {
        const line = h('div', 'tl-rx-line', h('code', '', x.src), h('span', '', x.text));
        line.style.setProperty('--d', x.depth);
        return line;
      }));
      exBox.hidden = false;
      if (r.tests) {
        const all = [...r.tests.yes.map((ok, i) => [ok, tests.yes[i], 'matches', 'should match but does not']), ...r.tests.no.map((hit, i) => [!hit, tests.no[i], 'does not match', 'should not match but does'])];
        testOut.replaceChildren(...all.map(([ok, line, good, bad]) => h('li', ok ? 'ok' : 'bad', h('b', '', ok ? '✓ ' : '✗ '), h('code', '', line), h('span', 'muted small', ' ' + (ok ? good : bad)))));
        const pass = all.filter(([ok]) => ok).length;
        testSum.textContent = all.length ? `${pass} of ${all.length} pass` : '';
        testSum.className = 'small tl-stat ' + (pass === all.length ? 'ok' : 'bad');
      }
      const code = regexCode(s.pattern, s.flags), issues = regexPort(s.pattern, s.flags);
      port.replaceChildren(...Object.entries(code).map(([lang, c]) => {
        const notes = lang === 'JavaScript' ? [h('p', 'muted small', 'The engine this page runs.')] : issues[lang].length
          ? [h('ul', 'tl-rx-issues', ...issues[lang].map((t) => h('li', '', t)))] : [h('p', 'muted small', 'No known differences for this pattern.')];
        return h('div', 'tl-row', h('span', 'tl-row-label', lang), h('span', 'tl-row-val', h('code', '', c), ...notes), button('Copy', () => copy(c), 'ghost sm tl-row-copy'));
      }));
      portBox.hidden = false;
    };
    // A pasted /pattern/flags literal or a quoted "\\d+" string from code becomes the plain pattern.
    // Only on paste: typing /usr/bin/ by hand must stay as typed.
    pat.addEventListener('input', (e) => {
      pasted.textContent = '';
      const p = e.inputType === 'insertFromPaste' && regexPaste(pat.value.trim());
      if (!p) return;
      pat.value = p.pattern;
      if (p.flags != null) setFlags(p.flags);
      pasted.textContent = `Read as ${p.from}.`;
    });
    for (const e of [pat, input, repl, yes, no]) e.addEventListener('input', debounce(run));
    // The link carries everything in the #fragment, compressed: browsers never send it to our server.
    const share = button('Copy link', async () => {
      const z = await packLink({ p: s.pattern, f: s.flags, t: s.text, r: s.repl, y: s.yes, n: s.no });
      navigator.clipboard.writeText(`${location.origin}${location.pathname}#r=${z}`).then(
        () => toast('Link copied. It holds your pattern, text and tests, so share it only with people who may see them.'),
        () => toast('Copy failed. Try again.'));
    }, 'ghost sm');
    share.title = 'Copy a link that opens this pattern, text and tests. They travel inside the link; our server never sees them.';
    const replBox = fold('Replace', h('div', '', h('div', 'tl-pad', h('label', 'tl-field-wrap', h('span', 'tl-box-title', 'Replace with'), repl)),
      box('After replace', replOut.el, copyBtn(() => replOut.text))));
    if (s.repl) replBox.open = true;
    root.append(
      bar(h('label', 'tl-field-wrap', h('span', 'tl-box-title', 'Pattern'), pat), stat, share),
      pasted,
      bar(flagBox),
      h('div', 'tl-two', box('Text', input), box('Highlighted', hl)),
      list,
      replBox,
      exBox,
      testBox,
      portBox,
    );
    run();
    if (location.hash.startsWith('#r=')) {
      unpackLink(location.hash.slice(3)).then((v) => {
        pat.value = v.p ?? ''; input.value = v.t ?? ''; repl.value = v.r ?? ''; yes.value = v.y ?? ''; no.value = v.n ?? '';
        setFlags(String(v.f ?? '')); if (v.r) replBox.open = true; run();
      }, () => toast('That link is broken or incomplete.'));
      history.replaceState(history.state, '', location.pathname + location.search); // the text lives only in the link
    }
  },


  case() {
    const s = { text: 'user account id\nHTTPServerError', ...saved };
    const input = area('Type or paste text (one item per line)', 6); input.value = s.text;
    const res = h('div');
    const run = () => {
      s.text = input.value; save(s);
      res.replaceChildren(s.text.trim() ? rows(Object.keys(CASES).map((k) => [CASES[k][0], convertCase(s.text, k)])) : emptyNote('Every case appears here.'));
    };
    input.addEventListener('input', debounce(run));
    root.append(box('Input', input, button('Clear', () => { input.value = ''; run(); input.focus(); })), box('Converted', res));
    run();
  },

  words() {
    const s = { text: '', ...saved };
    const input = area('Type or paste your text', 12); input.value = s.text;
    const grid = h('div', 'tl-stats');
    const top = h('div');
    const mins = (m) => (m < 1 ? `${Math.round(m * 60)} sec` : `${Math.floor(m)} min ${Math.round((m % 1) * 60)} sec`);
    const run = () => {
      s.text = input.value; save(s);
      const t = textStats(s.text);
      grid.replaceChildren(...[['Words', t.words], ['Unique words', t.unique], ['Characters', t.chars], ['Without spaces', t.noSpaces], ['UTF-8 bytes', t.bytes],
        ['Sentences', t.sentences], ['Paragraphs', t.paragraphs], ['Lines', t.lines], ['Reading time', mins(t.readMin)], ['Speaking time', mins(t.speakMin)]]
        .map(([k, v]) => h('div', 'tl-stat-box', h('b', '', typeof v === 'number' ? v.toLocaleString() : v), h('span', 'muted small', k))));
      top.replaceChildren();
      if (t.top.length) top.append(fold('Most used words (4+ letters)', rows(t.top.map(([w, n]) => [w, `${n}×`]))));
    };
    input.addEventListener('input', debounce(run, 80));
    root.append(grid, box('Text', input, button('Clear', () => { input.value = ''; run(); input.focus(); })), top);
    run();
  },

  markdown() {
    // The draft is kept in this browser until Clear draft (the privacy page says so). Only Markdown does this.
    const DRAFT = 'devshire-md-draft';
    const draft = (() => { try { return localStorage.getItem(DRAFT); } catch { return null; } })();
    const s = { text: EXAMPLE_MD, view: 'split', ...saved };
    if (draft !== null) s.text = draft;
    const keepDraft = () => { try { if (input.value) localStorage.setItem(DRAFT, input.value); else localStorage.removeItem(DRAFT); } catch { /* full or blocked */ } };
    const input = area('Write Markdown', 20); input.value = s.text;
    const view = h('div', 'tl-md');
    const toc = h('nav', 'md-toc');
    toc.setAttribute('aria-label', 'Contents');
    let html = '';
    const run = () => {
      s.text = input.value; save(s);
      html = mdToHtml(s.text);
      // Safe: mdToHtml escapes every character of the input before adding its own tags.
      view.innerHTML = html || '<p class="muted">The preview appears here.</p>';
      // Anchors get a prefix on the page so a heading called "Tool" can't clash with the page's own ids.
      for (const el of view.querySelectorAll('[id]')) el.id = 'md-' + el.id;
      for (const c of view.querySelectorAll('pre > code[class^="lang-"]')) {
        const n = c.className.slice(5).toLowerCase(), lang = LANGS[n] ? n : langOf('x.' + n);
        if (lang && !LANGS[lang].plain) c.replaceChildren(highlight(c.textContent, lang));
      }
      const heads = [...view.querySelectorAll('h1, h2, h3')];
      toc.replaceChildren(...(heads.length > 2 ? [h('p', 'md-toc-title', 'Contents'), ...heads.map((x) => { const a = h('a', 'md-toc-' + x.tagName.toLowerCase(), x.textContent); a.href = '#' + x.id.slice(3); return a; })] : []));
      toc.hidden = heads.length < 3;
      const remote = [...view.querySelectorAll('img')].filter((i) => new URL(i.src, location.href).origin !== location.origin).length;
      imgNote.hidden = !remote;
      imgNote.textContent = `${remote} image${remote === 1 ? ' is' : 's are'} from another site, so ${remote === 1 ? 'it is' : 'they are'} not loaded. This page never contacts other sites, so nobody can track that this was opened. The HTML keeps the links.`;
    };
    // Links to #heading or #footnote scroll within the preview instead of changing the page address.
    const jump = (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (!a) return;
      e.preventDefault();
      view.querySelector('#md-' + CSS.escape(decodeURIComponent(a.getAttribute('href').slice(1))))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    view.addEventListener('click', jump); toc.addEventListener('click', jump);
    // ponytail: proportional scroll sync; matching by heading would be tighter on docs with big images or tables.
    input.addEventListener('scroll', () => {
      if (s.view !== 'split') return;
      const r = input.scrollTop / Math.max(1, input.scrollHeight - input.clientHeight);
      view.scrollTop = r * (view.scrollHeight - view.clientHeight);
    }, { passive: true });
    const imgNote = h('p', 'tl-note');
    input.addEventListener('input', debounce(() => { run(); keepDraft(); }, 80));
    const copyRich = button('Copy formatted', async () => {
      if (!html) return toast('Nothing to copy yet.');
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([input.value], { type: 'text/plain' }) })]);
        toast('Copied. Paste into a doc, email or chat to keep the formatting.');
      } catch { copy(html); }
    }, 'ghost sm');
    copyRich.title = 'For Google Docs, Word, email or Slack';
    const openSlot = h('span');
    const edBox = box('Markdown', input, openSlot, copyBtn(() => input.value));
    openSlot.append(fileBtn(edBox, async (f) => {
      if (f.size > 5e6) return toast('That file is over 5 MB, too big to preview here.');
      input.value = await f.text(); run(); keepDraft();
    }));
    const preBox = box('Preview', h('div', 'md-read', toc, view), copyRich, button('Copy HTML', () => (html ? copy(html) : toast('Nothing to copy yet.')), 'ghost sm'));
    const two = h('div', 'tl-two', edBox, preBox);
    const clearBtn = button('Clear draft', () => { input.value = ''; try { localStorage.removeItem(DRAFT); } catch { /* blocked */ } run(); input.focus(); toast('Draft cleared from this browser.'); });
    clearBtn.title = 'Your draft stays in this browser until you clear it';
    // Write, Split or Preview: Preview gives the formatted doc the whole width, with contents on the side. The choice is remembered.
    const setView = () => { edBox.hidden = s.view === 'read'; preBox.hidden = s.view === 'write'; two.classList.toggle('tl-one', s.view !== 'split'); };
    root.append(
      bar(seg([['write', 'Write'], ['split', 'Split'], ['read', 'Preview']], s.view, (v) => { s.view = v; save(s); setView(); if (v === 'write') input.focus(); }, 'View'),
        grow(), clearBtn, shareBtn('markdown', () => input.value)),
      two,
      imgNote,
    );
    setView(); run();
  },

  hash() {
    const s = { text: '', expect: '', fmt: 'hex', keyFmt: 'text', ...saved };
    const input = area('Type or paste text to hash, or open or drop a file', 6); input.value = s.text;
    const exp = h('input', 'tl-field tl-mono'); exp.value = s.expect; exp.placeholder = 'Optional: a hash to compare, as hex, Base64 or a sha256sum line'; exp.spellcheck = false;
    // The HMAC key is never put in s, so it is never saved.
    const key = h('input', 'tl-field tl-mono'); key.placeholder = 'Optional: a key, to get HMACs instead (never saved)'; key.spellcheck = false; key.autocomplete = 'off';
    const res = h('div');
    let n = 0, file = null;
    const chip = fileChip(() => { file = null; run(); });
    const openSlot = h('span');
    const inBox = box('Text', input, openSlot, button('Clear', () => { input.value = ''; file = null; run(); input.focus(); }));
    inBox.append(chip.el);
    openSlot.append(fileBtn(inBox, async (f) => {
      if (f.size > 2 ** 30) return toast('That file is over 1 GB, too big to hash in the browser.');
      chip.show(f); input.hidden = true; res.replaceChildren(h('p', 'tl-note', `Reading ${f.name}…`));
      file = { name: f.name, size: f.size, bytes: new Uint8Array(await f.arrayBuffer()) };
      run();
    }));
    const run = async () => {
      s.text = input.value; s.expect = exp.value.trim(); save(s);
      input.hidden = !!file; if (!file) chip.hide();
      inBox.querySelector('.tl-box-title').textContent = file ? 'File' : 'Text';
      const want = s.expect && hashHex(s.expect);
      const my = ++n;
      const data = file ? file.bytes : new TextEncoder().encode(s.text);
      let k = null;
      if (key.value) { try { k = keyBytes(key.value, s.keyFmt); } catch (e) { return res.replaceChildren(h('p', 'tl-err', e.message)); } }
      if (file && file.size > 2 ** 24) res.replaceChildren(h('p', 'tl-note', `Hashing ${file.name}…`));
      await new Promise((r) => setTimeout(r)); // let "Hashing…" paint before MD5 and CRC32 run
      const algos = k ? HASHES : [...HASHES, ...CHECKSUMS];
      const list = await Promise.all(algos.map(async (a) => [a, k ? await hmacHex(data, k, a) : await hashBytes(data, a)]));
      if (my !== n) return;
      const t = rows(list.map(([a, v]) => [k ? 'HMAC-' + a : a, s.fmt === 'b64' ? hexToB64(v) : v, CHECKSUMS.includes(a) ? 'checksums only' : '']));
      if (want) [...t.children].forEach((r, i) => r.classList.add(list[i][1] === want ? 'match' : 'nomatch'));
      if (!k) t.append(...rows([['SRI', 'sha384-' + hexToB64(list[2][1]), 'for integrity="…"']]).children);
      const what = file ? file.name : s.text ? 'UTF-8 text' : 'empty text';
      res.replaceChildren(box(k ? `HMAC of ${what}` : `Hashes of ${what}`, t, fmtSeg));
      if (want && !list.some(([, v]) => v === want)) res.append(h('p', 'tl-err', 'No hash matches the one you pasted.'));
    };
    input.addEventListener('input', debounce(run));
    exp.addEventListener('input', debounce(run));
    key.addEventListener('input', debounce(run));
    const fmtSeg = seg([['hex', 'Hex'], ['b64', 'Base64']], s.fmt, (v) => { s.fmt = v; run(); }, 'Output format');
    // Input, then the hashes; comparing and HMAC are extras, folded below (opened when a compare hash comes back).
    const more = fold('Compare a hash, or use a key (HMAC)', h('div', 'tl-pad',
      bar(h('label', 'tl-field-wrap', h('span', 'tl-box-title', 'Compare with'), exp)),
      bar(h('label', 'tl-field-wrap', h('span', 'tl-box-title', 'HMAC key'), key),
        seg([['text', 'Text'], ['hex', 'Hex'], ['base64', 'Base64']], s.keyFmt, (v) => { s.keyFmt = v; run(); }, 'Key format'))));
    if (s.expect) more.open = true;
    root.append(inBox, res, more);
    run();
  },

  uuid() {
    const s = { ver: '4', count: 5, upper: false, hyphens: true, wrap: '', join: 'lines', ns: 'DNS', nsText: '', names: 'example.com', check: '', ...saved };
    if (!['4', '7', '5', 'ulid'].includes(s.ver)) s.ver = '4';
    const o = out();
    const count = h('input', 'tl-field tl-num'); count.type = 'number'; count.min = 1; count.max = 1000; count.value = s.count;
    const sel = (label, opts, key) => {
      const x = h('select'); x.setAttribute('aria-label', label);
      for (const [v, t] of opts) x.append(new Option(t, v));
      x.value = s[key]; x.addEventListener('change', () => { s[key] = x.value; gen(); });
      return h('label', 'opt', label + ' ', x);
    };
    const nsPick = sel('Namespace', [['DNS', 'DNS (domain names)'], ['URL', 'URL'], ['OID', 'OID'], ['X500', 'X.500 name'], ['custom', 'Your own UUID']], 'ns');
    const nsText = h('input', 'tl-field tl-mono'); nsText.value = s.nsText; nsText.placeholder = 'Namespace UUID'; nsText.setAttribute('aria-label', 'Namespace UUID'); nsText.spellcheck = false;
    const names = area('One name per line, e.g. example.com', 3); names.value = s.names;
    const v5 = h('div', 'tl-bar diff-bar uu-v5', nsPick, nsText, h('label', 'tl-field-wrap', h('span', 'tl-box-title', 'Names'), names));
    const note = h('p', 'muted small uu-note');
    const shape = (u) => {
      if (s.ver !== 'ulid') { if (!s.hyphens) u = u.replace(/-/g, ''); if (s.upper) u = u.toUpperCase(); }
      return s.wrap === 'braces' ? `{${u}}` : s.wrap === 'urn' ? `urn:uuid:${u}` : s.wrap === 'quotes' ? `"${u}"` : u;
    };
    let job = 0;
    const gen = async () => {
      const mine = ++job;
      s.count = Math.min(1000, Math.max(1, parseInt(count.value, 10) || 1)); count.value = s.count; s.nsText = nsText.value; s.names = names.value; save(s);
      v5.hidden = s.ver !== '5'; nsText.hidden = s.ns !== 'custom'; count.closest('label').hidden = s.ver === '5';
      note.textContent = { 4: 'Made on your device from crypto.getRandomValues. Nothing is sent anywhere.',
        7: 'A v7 UUID starts with the time it was made, so anyone can read that time back. Use v4 when that must stay private.',
        5: 'The same namespace and name always give the same UUID, on any machine. Made on your device with SHA-1.',
        ulid: 'A ULID is 26 letters: the time in milliseconds, then 80 random bits. It sorts by time, like UUID v7.' }[s.ver];
      let list;
      if (s.ver === '5') {
        const ns = s.ns === 'custom' ? s.nsText : UUID_NS[s.ns];
        const lines = s.names.split('\n').filter((l) => l !== '').slice(0, 1000);
        if (!lines.length) return o.empty('Type a name, like example.com, to get its UUID.');
        try { list = await Promise.all(lines.map((l) => uuid5(l, ns))); } catch (e) { return o.error(e.message); }
        if (mine !== job) return;
      } else list = Array.from({ length: s.count }, () => (s.ver === '7' ? uuid7() : s.ver === 'ulid' ? ulid() : crypto.randomUUID()));
      list = list.map(shape);
      o.set(s.join === 'json' ? JSON.stringify(list.map((u) => u.replace(/^"|"$/g, '')), null, 2) : list.join(s.join === 'commas' ? ',\n' : '\n'));
    };
    const chk = h('input', 'tl-field tl-mono'); chk.value = s.check; chk.placeholder = 'Paste a UUID or a ULID to inspect'; chk.setAttribute('aria-label', chk.placeholder); chk.spellcheck = false;
    const info = h('div');
    // layout: which part of the 32 hex digits holds what, as [role, length] runs.
    const LAYOUT = {
      1: [['time', 8], ['time', 4], ['ver', 1], ['time', 3], ['var', 1], ['seq', 3], ['node', 12]],
      6: [['time', 12], ['ver', 1], ['time', 3], ['var', 1], ['seq', 3], ['node', 12]],
      7: [['time', 12], ['ver', 1], ['rand', 3], ['var', 1], ['rand', 15]],
    };
    const ROLE = { time: 'time', ver: 'version', var: 'variant', seq: 'clock sequence', node: 'node', rand: 'random', hash: 'hash' };
    const layout = (x, version) => {
      const runs = LAYOUT[version] || [['', 12], ['ver', 1], [version === 4 ? 'rand' : 'hash', 3], ['var', 1], [version === 4 ? 'rand' : 'hash', 15]].map(([r, n]) => [r || (version === 4 ? 'rand' : 'hash'), n]);
      const line = h('code', 'uu-bits'), used = new Set();
      let at = 0;
      for (const [r, n] of runs) { for (const c of x.slice(at, at + n)) { if ([8, 12, 16, 20].includes(at)) line.append('-'); line.append(h('span', 'uu-' + r, c)); at++; } used.add(r); }
      return h('div', 'tl-pad uu-layout', line, h('div', 'uu-key', ...[...used].map((r) => h('span', 'uu-' + r, ROLE[r]))));
    };
    const inspect = () => {
      s.check = chk.value; save(s);
      const t = s.check.trim();
      if (!t) return info.replaceChildren();
      const asUuid = uuidInfo(t) ? t : ulidToUuid(t), fromUlid = asUuid && asUuid !== t;
      const r = asUuid && uuidInfo(asUuid);
      if (!r) return info.replaceChildren(h('p', 'tl-err', 'This is not a UUID (32 hex digits, usually in 8-4-4-4-12 groups) or a ULID (26 letters).'));
      const x = asUuid.replace(/^urn:uuid:|[{}-]/gi, '').toLowerCase();
      const odd = !r.nil && !r.max && r.variant !== 'RFC 9562';
      const list = [];
      if (fromUlid) list.push(['Kind', 'ULID'], ['Created', new Date(parseInt(x.slice(0, 12), 16)).toISOString(), relative(new Date(parseInt(x.slice(0, 12), 16)))], ['As a UUID', asUuid]);
      else {
        list.push(['Version', r.nil ? 'Nil UUID (all zeros)' : r.max ? 'Max UUID (all ones)' : odd ? 'None (not an RFC 9562 UUID)' : `v${r.version}`]);
        if (!r.nil && !r.max) list.push(['Variant', r.variant]);
        if (r.date && !odd) list.push(['Created', r.date.toISOString(), relative(r.date)]);
        if (r.node && !odd) list.push(['Clock sequence', String(r.clockSeq)], ['Node', r.node, r.mac ? 'a network card (MAC) address' : 'random']);
        list.push(['As a ULID', uuidToUlid(asUuid)]);
      }
      info.replaceChildren(rows(list));
      if (!odd && !r.nil && !r.max && !fromUlid) info.append(layout(x, r.version));
      if (odd) info.append(h('p', 'tl-note', 'The variant bits (the first digit of the fourth group) are not 8, 9, a or b, so this is not a standard UUID and its version digit means nothing. It may be made by hand or by an old system.'));
      if (r.mac && !odd && !fromUlid) info.append(h('p', 'tl-note', 'This UUID carries the network card (MAC) address of the machine that made it, and the time. Do not use v1 or v6 UUIDs where that should stay private.'));
    };
    count.addEventListener('change', gen);
    nsText.addEventListener('input', debounce(gen));
    names.addEventListener('input', debounce(gen));
    chk.addEventListener('input', debounce(inspect));
    root.append(
      bar(seg([['4', 'v4 random'], ['7', 'v7 time-ordered'], ['5', 'v5 from a name'], ['ulid', 'ULID']], s.ver, (v) => { s.ver = v; gen(); }, 'Version'),
        h('label', 'opt', 'How many ', count), grow(), button('Generate again', gen, 'primary sm')),
      v5,
      bar(check('Upper case', s.upper, (v) => { s.upper = v; gen(); }), check('Hyphens', s.hyphens, (v) => { s.hyphens = v; gen(); }),
        sel('Wrap', [['', 'None'], ['braces', '{braces}'], ['urn', 'urn:uuid:'], ['quotes', '"quotes"']], 'wrap'),
        sel('List as', [['lines', 'One per line'], ['commas', 'Commas'], ['json', 'JSON array']], 'join')),
      note,
      box('UUIDs', o.el, copyBtn(() => o.text), button('Download', () => (o.text ? saveFile(new Blob([o.text + '\n'], { type: 'text/plain' }), s.join === 'json' ? 'uuids.json' : 'uuids.txt') : toast('Nothing to download yet.')))),
      fold('Inspect a UUID or ULID', h('div', 'tl-pad', chk, info)),
    );
    gen(); inspect();
  },
  password() {
    // Nothing here is ever saved, shared or put in the address bar: only the settings are kept, never a password.
    const KINDS = [['lower', 'a–z'], ['upper', 'A–Z'], ['digits', '0–9'], ['symbols', 'Symbols']];
    const MODES = ['random', 'phrase', 'pin'];
    const s = { mode: 'random', length: 20, lower: true, upper: true, digits: true, symbols: true, sym: PW_SETS.symbols, exclude: '', plain: false, count: 1, words: 6, sep: '-', cap: false, digit: false, pinLen: 6, ...saved };
    if (!MODES.includes(s.mode)) s.mode = 'random';
    const o = out();
    const meter = h('span', 'small tl-stat');
    const why = h('p', 'tl-note tl-after');
    const slider = (min, max, v, label) => {
      const r = h('input', 'tl-range'); r.type = 'range'; r.min = min; r.max = max; r.value = v; r.setAttribute('aria-label', label);
      const b = h('b', 'tl-len');
      return [r, b, h('label', 'opt tl-len-wrap', label + ' ', r, b)];
    };
    const [len, lenOut, lenWrap] = slider(4, 128, s.length, 'Length');
    const [wordsIn, wordsOut, wordsWrap] = slider(3, 12, s.words, 'Words');
    const [pinIn, pinOut, pinWrap] = slider(4, 12, s.pinLen, 'Digits');
    const count = h('input', 'tl-field tl-num'); count.type = 'number'; count.min = 1; count.max = 50; count.value = s.count;
    const field = (v, label, ph) => { const i = h('input', 'tl-field tl-mono tl-pw-chars'); i.value = v; i.spellcheck = false; i.placeholder = ph; i.setAttribute('aria-label', label); return i; };
    const symIn = field(s.sym, 'Symbols to use', 'the symbols the site allows');
    const exIn = field(s.exclude, 'Characters to leave out', 'e.g. "\'`\\');
    const symWrap = h('label', 'opt tl-pw-field', 'Symbols ', symIn);
    const sep = h('select');
    for (const [v, t] of [['-', 'hyphen -'], [' ', 'space'], ['.', 'dot .'], ['_', 'underscore _'], ['', 'none']]) sep.append(new Option(t, v));
    sep.value = s.sep;

    let WORDS = null; // the EFF list, fetched from this site the first time Passphrase is picked
    const opts = () => ({ length: s.length, sets: KINDS.map(([k]) => k).filter((k) => s[k]), plain: s.plain, sym: s.sym, exclude: s.exclude });
    const NOUN = { random: ['Password', 'Passwords'], phrase: ['Passphrase', 'Passphrases'], pin: ['PIN', 'PINs'] };
    const gen = async () => {
      s.length = +len.value; s.words = +wordsIn.value; s.pinLen = +pinIn.value; s.sym = symIn.value; s.exclude = exIn.value; s.sep = sep.value;
      lenOut.textContent = s.length; wordsOut.textContent = s.words; pinOut.textContent = s.pinLen;
      s.count = Math.min(50, Math.max(1, parseInt(count.value, 10) || 1)); count.value = s.count; save(s);
      for (const el of root.querySelectorAll('[data-mode]')) el.hidden = el.dataset.mode !== s.mode;
      symWrap.hidden = s.mode !== 'random' || !s.symbols;
      root.querySelector('.tl-pw .tl-box-title').textContent = NOUN[s.mode][s.count > 1 ? 1 : 0];
      root.querySelector('.tl-pw').classList.toggle('tl-pw-words', s.mode === 'phrase');
      meter.textContent = ''; why.textContent = '';
      let make, st;
      if (s.mode === 'random') {
        if (!passwordStrength(opts()).bits) return o.error('Choose at least one kind of character, with some characters left after Leave out.');
        make = () => password(opts()); st = passwordStrength(opts());
      } else if (s.mode === 'phrase') {
        try { WORDS ??= (await import('./words.js')).default.split(' '); } catch { return o.error('The word list could not load. Check your connection and try again.'); }
        make = () => passphrase(WORDS, s); st = passphraseStrength(WORDS.length, s);
      } else { make = () => pin(s.pinLen); st = pinStrength(s.pinLen); }
      o.set(Array.from({ length: s.count }, make).join('\n'));
      meter.textContent = `${st.label} · ${st.bits} bits`;
      meter.className = 'small tl-stat ' + (st.bits < 65 ? 'bad' : 'ok');
      why.textContent = `${st.bits} bits of randomness: with these settings the generator picks one of about 2^${st.bits} results, all equally likely, so someone who knows the settings still needs about 2^${st.bits - 1} guesses on average. It measures how the ${NOUN[s.mode][0].toLowerCase()} was made, not a crack time; reusing it or editing it by hand throws that away.`
        + (s.mode === 'pin' ? ' A PIN is only safe where the device locks after a few wrong tries.' : '')
        + (s.mode === 'phrase' ? ' Words from the EFF large word list (eff.org/dice, CC BY).' : '');
    };
    for (const r of [len, wordsIn, pinIn]) r.addEventListener('input', gen);
    for (const i of [symIn, exIn]) i.addEventListener('input', debounce(gen));
    count.addEventListener('change', gen);
    sep.addEventListener('change', gen);
    const mode = (m, ...kids) => { const b = bar(...kids); b.dataset.mode = m; return b; };
    root.append(
      bar(seg([['random', 'Random'], ['phrase', 'Passphrase'], ['pin', 'PIN']], s.mode, (v) => { s.mode = v; gen(); }, 'Kind'),
        h('label', 'opt', 'How many ', count), grow(), button('Generate again', gen, 'primary sm')),
      mode('random', lenWrap),
      mode('random', ...KINDS.map(([k, label]) => check(label, s[k], (v) => { s[k] = v; gen(); })),
        check('Avoid look-alikes (I l 1 O 0)', s.plain, (v) => { s.plain = v; gen(); })),
      mode('random', symWrap, h('label', 'opt tl-pw-field', 'Leave out ', exIn)),
      mode('phrase', wordsWrap, h('label', 'opt', 'Between words ', sep),
        check('Capitalise', s.cap, (v) => { s.cap = v; gen(); }), check('Add a number', s.digit, (v) => { s.digit = v; gen(); })),
      mode('pin', pinWrap),
      h('div', 'tl-pw', box('Password', o.el, meter, copyBtn(() => o.text))), why,
    );
    gen();
  },

  color() {
    const s = { text: '#16794a', other: '#ffffff', role: 'bg', ...saved };
    if (s.role !== 'text') s.role = 'bg';
    const input = h('input', 'tl-field tl-mono'); input.value = s.text; input.spellcheck = false;
    input.placeholder = '#16794a, rgb(22 121 74), oklch(51% 0.115 157), color(display-p3 1 0 0) or teal';
    input.setAttribute('aria-label', 'Color');
    const pick = h('input', 'tl-color'); pick.type = 'color'; pick.setAttribute('aria-label', 'Pick a color');
    const sw = h('div', 'tl-swatch', h('span', 'tl-sw-w', 'Aa white'), h('span', 'tl-sw-b', 'Aa black'));
    // Color names (teal, tomato…): the browser's canvas knows them all. An invalid value is ignored,
    // so it is a name only if two different starting colors both change to the same result.
    const ctx = document.createElement('canvas').getContext('2d');
    const named = (t) => { ctx.fillStyle = '#000'; ctx.fillStyle = t; const a = ctx.fillStyle; ctx.fillStyle = '#fff'; ctx.fillStyle = t; return a === ctx.fillStyle ? a : null; };
    const read = (t) => colorRead(t) || (/^[a-z]+$/i.test(t) && named(t) && colorRead(named(t))) || null;
    const GAMUT = {
      srgb: 'Inside sRGB: every screen shows this color the same way.',
      p3: 'Outside sRGB, inside Display P3: recent phones, Macs and wide-gamut monitors show it. Other screens show the nearest sRGB color, which is what HEX, RGB, HSL and HWB give below.',
      rec2020: 'Outside Display P3, inside Rec. 2020: few screens can show it yet. HEX, RGB, HSL and HWB give the nearest sRGB color.',
      wide: 'Outside every screen gamut, even Rec. 2020. HEX, RGB, HSL and HWB give the nearest sRGB color.',
    };
    const gamutNote = h('p', 'tl-note tl-gamut');
    const fmtBox = box('Formats', h('div'));
    const moreFmt = fold('More formats', h('div'));

    // Contrast: this color against any other one, either way round.
    const other = h('input', 'tl-field tl-mono tl-cc-other'); other.value = s.other; other.spellcheck = false;
    const otherLabel = h('span');
    const ccRows = h('div'), sample = h('div', 'tl-cc-sample', h('strong', '', 'Large heading'), h('span', '', 'Body text at 16px, the size most of a page is set in.'));
    const swap = button('Swap', () => { s.role = s.role === 'bg' ? 'text' : 'bg'; run(); }, 'ghost sm');
    swap.title = 'Swap which color is the text and which is the background';
    const ccBox = fold('Contrast', h('div', '', h('div', 'tl-pad', h('div', 'tl-cc-bar', h('label', 'opt', otherLabel, other), swap), sample), ccRows));
    const verdict = (r, aa, aaa) => (aaa && r >= aaa ? 'passes AAA' : r >= aa ? `passes AA${aaa ? `; AAA needs ${aaa}:1` : ''}` : `fails: AA needs ${aa}:1`);

    // Shades 50…950, each a button that copies its HEX.
    const grid = h('div', 'tl-shades');
    let shades = [];
    const css = (k) => `:root {\n${shades.map((x) => `  --color-${x.step}: ${x[k]};`).join('\n')}\n}`;
    const shBox = fold('Shades', h('div', 'tl-pad', grid, h('p', 'muted small', 'Click a shade to copy it. Your color keeps its own step, marked with a dot; the rest share its hue on an OKLCH lightness scale.')),
      button('Copy CSS', () => copy(css('hex')), 'ghost sm'), button('Copy as OKLCH', () => copy(css('oklch')), 'ghost sm'));

    const res = h('div');
    const show = (on) => { sw.hidden = gamutNote.hidden = fmtBox.hidden = moreFmt.hidden = ccBox.hidden = shBox.hidden = !on; };
    const run = () => {
      s.text = input.value; s.other = other.value; save(s);
      const t = s.text.trim();
      show(false);
      if (!t) return res.replaceChildren(emptyNote('Type or pick a color to see it in every CSS format.'));
      const c = read(t);
      if (!c) return res.replaceChildren(h('p', 'tl-err', 'This is not a color. Try #16794a, rgb(22 121 74), oklch(51% 0.115 157), color(display-p3 1 0 0) or a name like teal.'));
      res.replaceChildren();
      show(true);
      const f = colorInfo(c);
      // The swatch draws the exact color where the browser can (wide-gamut screens), else the sRGB one.
      sw.style.setProperty('--sw', CSS.supports('color', f.oklch) ? f.oklch : f.rgb);
      pick.value = f.hex.slice(0, 7);
      gamutNote.textContent = GAMUT[f.gamut];
      gamutNote.classList.toggle('tl-warn', f.fit);
      const near = f.fit ? 'nearest in sRGB' : '';
      fmtBox.lastElementChild.replaceWith(rows([['HEX', f.hex, near], ['RGB', f.rgb, near], ['HSL', f.hsl, near], ['OKLCH', f.oklch]]));
      moreFmt.lastElementChild.replaceWith(rows([['HWB', f.hwb, near], ['OKLab', f.oklab], ['LAB', f.lab], ['LCH', f.lch], ['Display P3', f.p3]]));

      otherLabel.textContent = s.role === 'bg' ? 'Text color ' : 'Background ';
      other.setAttribute('aria-label', s.role === 'bg' ? 'Text color to check against' : 'Background to check against');
      const o = read(other.value.trim());
      if (!o) { sample.hidden = true; ccRows.replaceChildren(h('p', 'tl-err tl-pad', 'Type a second color to check the contrast against.')); }
      else {
        const me = f.rgb8, them = colorInfo(o).rgb8;
        const [fg, bg] = s.role === 'bg' ? blend(them, me) : blend(me, them);
        const r = contrast(fg, bg);
        sample.hidden = false;
        sample.style.color = `rgb(${fg.r} ${fg.g} ${fg.b})`; sample.style.background = `rgb(${bg.r} ${bg.g} ${bg.b})`;
        ccRows.replaceChildren(rows([
          ['Ratio', `${r}:1`, `${s.role === 'bg' ? 'text on this color' : 'this color as text'}${me.a < 1 || them.a < 1 ? ', with see-through colors blended first' : ''}`],
          ['Body text', '', verdict(r, 4.5, 7)],
          ['Large text', '', `${verdict(r, 3, 4.5)} (24px, or 19px bold)`],
          ['Icons, borders', '', `${verdict(r, 3)} (WCAG 1.4.11)`],
        ]));
        for (const b of ccRows.querySelectorAll('.tl-row-copy')) b.remove(); // a ratio isn't worth copying
      }

      shades = colorShades(c);
      grid.replaceChildren(...shades.map((x) => {
        const k = colorRead(x.hex), rgb = colorInfo(k).rgb8, ink = contrast(rgb, { r: 255, g: 255, b: 255 }) >= contrast(rgb, { r: 0, g: 0, b: 0 }) ? '#fff' : '#000';
        const b = button('', () => copy(x.hex), 'tl-shade' + (x.self ? ' self' : ''));
        b.style.background = x.hex; b.style.color = ink;
        b.title = `Copy ${x.hex} (${x.oklch})`;
        b.append(h('span', '', String(x.step)), h('code', '', x.hex));
        return b;
      }));
    };
    input.addEventListener('input', debounce(run));
    other.addEventListener('input', debounce(run));
    pick.addEventListener('input', () => { input.value = pick.value; run(); });
    // EyeDropper (Chrome, Edge): pick any pixel on the screen. The browser asks the user first; nothing leaves the page.
    const drop = window.EyeDropper ? button('Pick from screen', async () => {
      try { input.value = (await new window.EyeDropper().open()).sRGBHex; run(); } catch { /* the user pressed Escape */ }
    }, 'ghost') : null;
    root.append(
      bar(pick, h('label', 'tl-field-wrap', input), drop, example(() => { input.value = 'oklch(70% 0.25 145)'; run(); }),
        button('Clear', () => { input.value = ''; run(); input.focus(); })),
      sw, gamutNote, res, fmtBox, moreFmt, ccBox, shBox,
    );
    run();
  },

  'json-ts'() {
    const s = { text: '', root: 'Root', zod: false, decl: 'interface', exp: true, readonly: false, undef: false, ...saved };
    const input = area('Paste JSON, or several samples as JSON Lines to merge them; or open or drop a file', 14); input.value = s.text;
    const o = out('typescript');
    const rootIn = h('input', 'tl-field tl-mono tl-name'); rootIn.value = s.root; rootIn.spellcheck = false; rootIn.setAttribute('aria-label', 'Root type name');
    const stat = h('span', 'muted small tl-stat');
    const decl = h('select');
    for (const [v, t] of [['interface', 'interface'], ['type', 'type']]) decl.append(new Option(t, v));
    decl.value = s.decl;
    decl.addEventListener('change', () => { s.decl = decl.value; run(); });
    const declWrap = h('label', 'opt', 'Declare as ', decl);
    const ro = check('readonly', s.readonly, (v) => { s.readonly = v; run(); });
    const und = check('| undefined', s.undef, (v) => { s.undef = v; run(); });
    und.title = 'Optional keys also say | undefined, for exactOptionalPropertyTypes';
    const outBox = box('', o.el, stat, copyBtn(() => o.text));
    const run = () => {
      s.text = input.value; s.root = rootIn.value; save(s);
      declWrap.hidden = ro.hidden = und.hidden = s.zod;
      outBox.querySelector('.tl-box-title').textContent = s.zod ? 'Zod schema' : 'TypeScript';
      stat.textContent = ''; stat.className = 'muted small tl-stat';
      if (!s.text.trim()) return o.empty(s.zod ? 'A Zod schema appears here.' : 'TypeScript types appear here.');
      const r = jsonToTs(s.text, s.root.trim() || 'Root', s);
      if (r.error) { stat.textContent = 'Invalid JSON'; stat.className = 'small tl-stat bad'; return o.error(r.line ? `Line ${r.line}, column ${r.col}: ${r.error}` : r.error); }
      stat.textContent = `${r.count} type${pl(r.count)}${r.samples > 1 ? ` from ${r.samples} samples` : ''}`;
      o.set(r.out);
    };
    input.addEventListener('input', debounce(run, 200));
    rootIn.addEventListener('input', debounce(run));
    const inBox = box('JSON', input);
    const open = fileBtn(inBox, async (f) => {
      if (f.size > 20 * 2 ** 20) return toast('That file is over 20 MB. A smaller sample gives the same types.');
      input.value = await f.text(); run();
    });
    root.append(
      bar(seg([[false, 'TypeScript'], [true, 'Zod']], s.zod, (v) => { s.zod = v; run(); }, 'Output'), h('label', 'opt', 'Root name ', rootIn), declWrap,
        check('export', s.exp, (v) => { s.exp = v; run(); }), ro, und, grow(),
        example(() => { input.value = jsonFormat(EXAMPLE_JSON).out; run(); }), open,
        button('Clear', () => { input.value = ''; run(); input.focus(); })),
      h('div', 'tl-two', inBox, outBox),
    );
    run();
  },

  'number-base'() {
    const COMMON = { 2: 'Binary (2)', 8: 'Octal (8)', 10: 'Decimal (10)', 16: 'Hex (16)' };
    const s = { text: '', from: '10', group: false, prefix: false, upper: false, mode: 'int', width: '0', fwidth: '32', ...saved };
    if (!['0', '8', '16', '32', '64', '128'].includes(s.width)) s.width = '0';
    if (!FLOATS[s.fwidth]) s.fwidth = '32';
    const input = h('input', 'tl-field tl-mono'); input.value = s.text; input.spellcheck = false;
    input.setAttribute('aria-label', 'Number');
    const from = h('select');
    for (const b of [2, 8, 10, 16]) from.append(new Option(COMMON[b], b));
    for (let b = 2; b <= 36; b++) if (!COMMON[b]) from.append(new Option(`Base ${b}`, b));
    from.value = s.from;
    const width = h('select'); width.setAttribute('aria-label', 'Width');
    for (const [v, t] of [['0', 'Any size'], ['8', '8 bits'], ['16', '16 bits'], ['32', '32 bits'], ['64', '64 bits'], ['128', '128 bits']]) width.append(new Option(t, v));
    width.value = s.width;
    width.addEventListener('change', () => { s.width = width.value; run(); });
    const fw = h('select'); fw.setAttribute('aria-label', 'Float size');
    for (const [v, t] of [['16', 'Half (16 bits)'], ['32', 'Single (32 bits, float)'], ['64', 'Double (64 bits)']]) fw.append(new Option(t, v));
    fw.value = s.fwidth;
    fw.addEventListener('change', () => { s.fwidth = fw.value; run(); });
    const res = h('div');
    const group = (t, b) => {
      const n = { 2: 4, 8: 3, 10: 3, 16: 4 }[b];
      if (!s.group || !n) return t;
      return t.replace(/[\da-z]+/i, (d) => d.replace(new RegExp(`\\B(?=(.{${n}})+$)`, 'g'), b === 10 ? ',' : ' '));
    };
    // grid: one button per bit, high bit first, grouped in nibbles; roles colours float fields.
    const grid = (bits, onFlip, roles = () => '') => {
      const g = h('div', 'nb-grid');
      g.setAttribute('role', 'group'); g.setAttribute('aria-label', 'Bits: click one to flip it');
      let byte;  // a row only breaks between whole bytes
      for (let i = 0; i < bits.length; i++) {
        const idx = bits.length - 1 - i;
        if (i % 8 === 0) g.append(byte = h('div', 'nb-byte'));
        const b = h('button', `nb-bit ${roles(i)}${idx % 8 === 4 ? ' nb-nib' : ''}`, h('span', 'nb-v', bits[i]), idx % 4 === 0 ? h('span', 'nb-i', String(idx)) : '');
        b.type = 'button'; b.title = `Bit ${idx}`; b.setAttribute('aria-label', `Bit ${idx} is ${bits[i]}`);
        b.addEventListener('click', () => onFlip(idx));
        byte.append(b);
      }
      return g;
    };
    const bytes = (u, w) => u.toString(16).padStart(w / 4, '0').match(/../g);
    const ints = (n) => {
      const show = (b, pre = '') => {
        let t = group(baseFormat(n, b), b);
        if (s.upper) t = t.toUpperCase();
        return s.prefix && pre ? t.replace(/^-?/, (m) => m + pre) : t;
      };
      const bits = baseFormat(n < 0n ? -n : n, 2).length;
      const list = [['Binary', show(2, '0b'), `${bits} bit${bits === 1 ? '' : 's'}`], ['Octal', show(8, '0o')], ['Decimal', show(10)], ['Hex', show(16, '0x')]];
      if (!COMMON[s.from]) list.push([`Base ${s.from}`, show(+s.from)]);
      res.replaceChildren(box('Result', rows(list)));
      if (s.width === '0') return;
      const w = +s.width, r = intBits(n, w), up = (t) => (s.upper ? t.toUpperCase() : t);
      const flip = (i) => { const v = BigInt.asUintN(w, r.unsigned ^ (1n << BigInt(i))); input.value = baseFormat(n < 0n ? BigInt.asIntN(w, v) : v, +s.from); run(); };
      const be = bytes(r.unsigned, w).map(up);
      res.append(box(`As a ${w}-bit integer`, h('div', '',
        rows([
          ['Signed (two\'s complement)', String(r.signed), r.fitsSigned ? '' : 'does not fit, so it wraps'],
          ['Unsigned', String(r.unsigned), r.fitsUnsigned ? '' : n < 0n ? 'a negative number, stored as two\'s complement' : 'does not fit, so it wraps'],
          ['Hex', '0x' + up(r.unsigned.toString(16).padStart(w / 4, '0'))],
          ['Bytes, big-endian', be.join(' '), '', 'Network order, and how you read it'],
          ['Bytes, little-endian', [...be].reverse().join(' '), '', 'How x86 and ARM keep it in memory'],
        ]),
        h('div', 'tl-pad', grid(r.bits, flip)))));
      if (!r.fitsSigned && !r.fitsUnsigned) res.append(h('p', 'tl-note', `${n} needs more than ${w} bits. Only the low ${w} bits are kept, so the values above have wrapped around.`));
    };
    const DEC = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;
    // decSub: exact a - b for decimal strings (no exponent in a; b may have one).
    const dec = (t) => { const m = /^([+-]?)(\d*)\.?(\d*)(?:e([+-]?\d+))?$/i.exec(t); const k = m[3].length - (+m[4] || 0); return { n: BigInt(m[1] + (m[2] + m[3] || '0')), k }; };
    const decSub = (a, b) => {
      const x = dec(a), y = dec(b), k = Math.max(x.k, y.k, 0);
      const sc = (v) => v.n * 10n ** BigInt(k - v.k);
      const d = sc(x) - sc(y), neg = d < 0n, t = String(neg ? -d : d).padStart(k + 1, '0');
      return (neg ? '-' : '') + (k ? `${t.slice(0, -k)}.${t.slice(-k)}`.replace(/\.?0+$/, '') : t);
    };
    const floats = () => {
      const w = +s.fwidth, t = s.text.trim().replace(/[\s_]/g, '');
      let b;
      if (/^0x[0-9a-f]+$/i.test(t) || /^0b[01]+$/i.test(t)) {
        b = BigInt(t);
        if (b >> BigInt(w)) return res.replaceChildren(h('p', 'tl-err', `That bit pattern is longer than ${w} bits.`));
      } else if (DEC.test(t) || /^[+-]?(inf(inity)?|nan)$/i.test(t)) b = floatBits(/^[+-]?inf/i.test(t) ? (t[0] === '-' ? -Infinity : Infinity) : /nan/i.test(t) ? NaN : Number(t), w);
      else return res.replaceChildren(h('p', 'tl-err', 'Type a decimal number like 0.1, 1e-5 or -2.5, or a bit pattern like 0x3dcccccd.'));
      const f = floatFromBits(b, w), [eb] = FLOATS[w];
      const roles = (i) => (i === 0 ? 'nb-sign' : i <= eb ? 'nb-exp' : 'nb-frac');
      const flip = (i) => { input.value = '0x' + BigInt.asUintN(w, b ^ (1n << BigInt(i))).toString(16).padStart(w / 4, '0'); run(); };
      const list = [['Stored value', f.exact], ['Hex', '0x' + b.toString(16).padStart(w / 4, '0')],
        ['Sign', f.bits[0], f.sign ? 'negative' : 'positive'], ['Exponent', f.exp, f.power != null ? `2^${f.power}${f.kind === 'subnormal' ? ', subnormal' : ''}` : f.kind],
        ['Fraction', f.frac]];
      if (DEC.test(t) && f.kind !== 'infinity') {
        const err = decSub(f.exact, t);
        list.splice(1, 0, ['Rounding error', err, err === '0' ? 'stored exactly' : `≈ ${Number(err).toExponential(2)}`]);
      }
      if (f.kind === 'infinity' && DEC.test(t)) list.splice(1, 0, ['Rounding error', '', `too big for ${w} bits, so it became infinity`]);
      res.replaceChildren(box(`IEEE 754, ${w} bits`, h('div', '', rows(list),
        h('div', 'tl-pad', grid(f.bits, flip, roles), h('div', 'uu-key nb-key', h('span', 'nb-sign', 'sign'), h('span', 'nb-exp', 'exponent'), h('span', 'nb-frac', 'fraction'))))));
      if (f.kind === 'zero' && f.sign) res.append(h('p', 'tl-note', 'This is minus zero. It equals 0 in comparisons, but 1 / -0 is -Infinity.'));
      if (f.kind === 'subnormal') res.append(h('p', 'tl-note', 'A subnormal number: smaller than the smallest normal one, so it keeps fewer significant bits.'));
    };
    const run = () => {
      s.text = input.value; s.from = from.value; save(s);
      const flt = s.mode === 'float';
      fromL.hidden = widthL.hidden = intOpts.hidden = flt; fwL.hidden = !flt;
      input.placeholder = flt ? 'Type a number like 0.1, or bits like 0x3dcccccd' : 'Type a number, like 255, 0xff or 0b1010';
      if (!s.text.trim()) return res.replaceChildren(emptyNote(flt ? 'Type a number to see how a float stores it, bit by bit.' : 'Type a number to see it in binary, octal, decimal and hex.'));
      if (flt) return floats();
      let n;
      try { n = baseParse(s.text, +s.from); } catch (e) { return res.replaceChildren(h('p', 'tl-err', e.message)); }
      ints(n);
    };
    const fromL = h('label', 'opt', 'From ', from), widthL = h('label', 'opt', 'Width ', width), fwL = h('label', 'opt', 'Size ', fw);
    const intOpts = bar(check('Group digits', s.group, (v) => { s.group = v; run(); }), check('Prefixes (0b, 0o, 0x)', s.prefix, (v) => { s.prefix = v; run(); }),
      check('Upper case', s.upper, (v) => { s.upper = v; run(); }));
    input.addEventListener('input', debounce(run));
    from.addEventListener('change', run);
    root.append(
      bar(seg([['int', 'Whole numbers'], ['float', 'Floating point (IEEE 754)']], s.mode, (v) => { s.mode = v; run(); }, 'Kind of number')),
      bar(fromL, fwL, h('label', 'tl-field-wrap', input), widthL,
        example(() => { if (s.mode === 'float') input.value = '0.1'; else { input.value = '-200'; from.value = '10'; width.value = s.width = '16'; } run(); }),
        button('Clear', () => { input.value = ''; run(); input.focus(); })),
      intOpts,
      res,
    );
    run();
  },
  'byte-size'() {
    const s = { text: '', binary: false, ...saved };
    const input = h('input', 'tl-field tl-mono'); input.value = s.text; input.spellcheck = false;
    input.placeholder = 'e.g. 1.5 GB, 512 MiB, 100 Mbit or 1048576';
    input.setAttribute('aria-label', 'Size');
    const read = h('p', 'tl-note'), res = h('div');
    const run = () => {
      s.text = input.value; save(s);
      const t = s.text.trim(), r = t && parseBytes(t, s.binary);
      read.hidden = !r;
      if (!r) return res.replaceChildren(emptyNote(t ? "That isn't a size this page can read. Try 1.5 GB, 512 MiB or 100 Mbit." : 'Type a size, with or without a unit. It appears here in every unit.'));
      read.textContent = `Read as ${r.read}. That is ${humanBytes(r.bytes, false)}, or ${humanBytes(r.bytes, true)} in binary units.`;
      const z = byteSizes(r.bytes);
      res.replaceChildren(h('div', 'tl-two', box('Decimal, 1000s (disks, networks, macOS)', rows(z.si)), box('Binary, 1024s (memory, Windows)', rows(z.iec))), fold('Bits (network speeds)', rows(z.bits)));
    };
    input.addEventListener('input', debounce(run));
    root.append(
      bar(grow(), example(() => { input.value = '1 TB'; run(); }), button('Clear', () => { input.value = ''; run(); input.focus(); })),
      box('Size', h('div', 'tl-pad', input), check('Read KB, MB, GB as 1024s', s.binary, (v) => { s.binary = v; run(); })), read, res,
    );
    run();
  },

  yaml() {
    const s = { text: '', mode: 'yaml', indent: '2', ...saved };
    const input = area('', 14); input.value = s.text;
    const oj = out('json'), oy = out('yaml');
    const cur = () => (s.mode === 'yaml' ? oj : oy);
    const slot = h('div', 'tl-stack'), notes = h('div');
    const stat = h('span', 'muted small tl-stat');
    const inBox = box('', input), outBox = box('', slot, stat, copyBtn(() => cur().text),
      button('Download', () => { const t = cur().text; if (!t) return toast('Nothing to download yet.'); const j = s.mode === 'yaml'; saveFile(new Blob([t], { type: j ? 'application/json' : 'application/yaml' }), j ? 'data.json' : 'data.yaml'); }));
    const bad = (msg) => { stat.textContent = 'Invalid'; stat.className = 'small tl-stat bad'; return cur().error(msg); };
    const run = () => {
      s.text = input.value; save(s);
      const toJ = s.mode === 'yaml';
      inBox.querySelector('.tl-box-title').textContent = toJ ? 'YAML' : 'JSON';
      outBox.querySelector('.tl-box-title').textContent = toJ ? 'JSON' : 'YAML';
      input.placeholder = toJ ? 'Paste YAML, such as docker-compose.yml or a Kubernetes file; or open or drop a file' : 'Paste JSON; or open or drop a file';
      input.setAttribute('aria-label', input.placeholder);
      slot.replaceChildren(cur().el); notes.replaceChildren();
      stat.textContent = ''; stat.className = 'muted small tl-stat';
      if (!s.text.trim()) return cur().empty(toJ ? 'JSON appears here.' : 'YAML appears here.');
      const n = Number(s.indent);
      if (!toJ) {
        const r = jsonParse(s.text);
        if (r.error) return bad(r.line ? `Line ${r.line}, column ${r.col}: ${r.error}` : r.error);
        stat.textContent = 'Valid JSON';
        return cur().set(yamlDump(r.value, n));
      }
      const r = yamlParse(s.text);
      if (r.error) return bad(`Line ${r.line}: ${r.error}`);
      stat.textContent = r.docs > 1 ? `${r.docs} documents, shown as a list` : 'Valid YAML';
      cur().set(jsonText(r.value, n));
      for (const w of r.warnings) notes.append(h('p', 'tl-note tl-after tl-warn', `Line ${w.line}: ${w.msg}`));
    };
    const modeSeg = seg([['yaml', 'YAML → JSON'], ['json', 'JSON → YAML']], s.mode, (v) => { s.mode = v; run(); }, 'Direction');
    input.addEventListener('input', debounce(run, 200));
    const open = fileBtn(inBox, async (f) => {
      if (f.size > 20 * 2 ** 20) return toast('That file is over 20 MB. Open a smaller file.');
      input.value = await f.text(); run();
    });
    root.append(
      bar(modeSeg, seg([['2', '2 spaces'], ['4', '4 spaces']], s.indent, (v) => { s.indent = v; run(); }, 'Indent'), grow(),
        example(() => { input.value = s.mode === 'yaml' ? EXAMPLE_YAML : jsonFormat(EXAMPLE_ROWS).out; run(); }), open,
        button('⇄ Swap', () => { if (!cur().text) return; input.value = cur().text; modeSeg.children[s.mode === 'yaml' ? 1 : 0].click(); }),
        button('Clear', () => { input.value = ''; run(); input.focus(); })),
      h('div', 'tl-two', inBox, outBox), notes,
    );
    run();
  },

  subnet() {
    const s = { text: '', to: 0, ...saved };
    const input = h('input', 'tl-field tl-mono'); input.value = s.text; input.spellcheck = false;
    input.placeholder = 'e.g. 192.168.1.10/24, 10.0.0.0 255.255.255.0 or 2001:db8::/48';
    input.setAttribute('aria-label', 'IP address and prefix');
    const res = h('div');
    const run = () => {
      s.text = input.value; save(s);
      const t = s.text.trim();
      if (!t) return res.replaceChildren(emptyNote('Type an address with a prefix, such as 192.168.1.10/24. The network, mask and host range appear here.'));
      const r = subnetInfo(t);
      if (r.error) return res.replaceChildren(h('p', 'tl-note tl-warn', r.error));
      // The address in bits, network part bold, so the prefix can be seen.
      const bits = h('code', 'sn-bits', h('b', '', r.bits.slice(0, r.p)), r.bits.slice(r.p));
      const max = Math.min(r.p + 16, r.v === 4 ? 32 : 128), to = s.to > r.p && s.to <= max ? s.to : Math.min(r.p + 1, max);
      const list = out();
      const sel = h('select');
      for (let p = r.p + 1; p <= max; p++) sel.append(new Option('/' + p, p));
      sel.value = to;
      const split = () => {
        s.to = +sel.value; save(s);
        const x = subnetSplit(r, s.to);
        const more = BigInt(x.count) > BigInt(x.list.length) ? `\n… ${x.list.length} of ${x.count.toLocaleString('en-US')} shown` : '';
        list.set(x.list.map(([c, range]) => c.padEnd(r.v === 4 ? 19 : 44) + range).join('\n') + more);
      };
      sel.addEventListener('change', split);
      res.replaceChildren(
        box(r.v === 4 ? 'IPv4 network' : 'IPv6 network', rows(r.rows)),
        box(`Bits: ${r.p} network, ${(r.v === 4 ? 32 : 128) - r.p} host`, h('div', 'tl-pad', bits)),
        r.p < (r.v === 4 ? 32 : 128) ? fold('Split into smaller networks', list.el, h('label', 'opt', 'Size ', sel), copyBtn(() => list.text)) : '',
      );
      if (r.p < (r.v === 4 ? 32 : 128)) split();
    };
    input.addEventListener('input', debounce(run));
    root.append(
      bar(grow(), example(() => { input.value = '192.168.1.10/26'; run(); }), button('Clear', () => { input.value = ''; run(); input.focus(); })),
      box('Address', h('div', 'tl-pad', input)), res,
    );
    run();
  },

  chmod() {
    const s = { text: '', ...saved };
    const input = h('input', 'tl-field tl-mono'); input.value = s.text; input.spellcheck = false;
    input.placeholder = 'e.g. 755, 0644 or -rwxr-xr-x';
    input.setAttribute('aria-label', 'Permissions');
    const who = ['Owner', 'Group', 'Others'], bitsOf = [4, 2, 1];
    const boxes = who.map((_, k) => bitsOf.map((b) => {
      const i = h('input'); i.type = 'checkbox'; i.setAttribute('aria-label', `${who[k]} ${['read', 'write', 'run'][bitsOf.indexOf(b)]}`);
      i.addEventListener('change', fromBoxes); return i;
    }));
    const special = [['setuid', 0o4000], ['setgid', 0o2000], ['sticky', 0o1000]].map(([t, v]) => {
      const i = h('input'); i.type = 'checkbox'; i.value = v; i.addEventListener('change', fromBoxes);
      return [h('label', 'check', i, ' ' + t), i];
    });
    const grid = h('table', 'tl-grid cm-grid',
      h('thead', '', h('tr', '', h('th', ''), ...['Read', 'Write', 'Run'].map((t) => h('th', '', t)))),
      h('tbody', '', ...who.map((w, k) => h('tr', '', h('th', '', w), ...boxes[k].map((i) => h('td', '', i))))));
    const res = h('div'), resBox = box('Result', res);
    function fromBoxes() {
      let m = 0;
      boxes.forEach((row, k) => row.forEach((i, b) => { if (i.checked) m |= bitsOf[b] << (6 - 3 * k); }));
      for (const [, i] of special) if (i.checked) m |= +i.value;
      input.value = chmodInfo(m).octal; show(m);
    }
    const show = (m) => {
      s.text = input.value; save(s);
      boxes.forEach((row, k) => row.forEach((i, b) => { i.checked = !!(m & (bitsOf[b] << (6 - 3 * k))); }));
      for (const [, i] of special) i.checked = !!(m & +i.value);
      const c = chmodInfo(m);
      res.replaceChildren(h('p', 'tl-note tl-pad', c.words), ...c.warnings.map((w) => h('p', 'tl-note tl-pad tl-warn', w)),
        rows([['Octal', c.octal], ['ls shows', '-' + c.symbolic], ['Command', `chmod ${c.octal} file`], ['Symbolic', `chmod ${c.ugo} file`]]));
    };
    const run = () => {
      const t = input.value.trim();
      if (!t) { s.text = ''; save(s); show(0); return res.replaceChildren(emptyNote('Type a mode such as 755 or rwxr-xr-x, or tick the boxes.')); }
      const m = chmodParse(t);
      if (m === null) { s.text = input.value; save(s); return res.replaceChildren(h('p', 'tl-note tl-warn', 'Type three or four octal digits, such as 644 or 2755, or nine letters such as rw-r--r--.')); }
      show(m);
    };
    input.addEventListener('input', debounce(run));
    const preset = (m, tip) => { const b = button(m, () => { input.value = m; run(); }); b.title = tip; return b; };
    root.append(
      bar(preset('644', 'Files: owner writes, everyone reads'), preset('755', 'Programs and folders'), preset('600', 'Private files, such as keys'), preset('700', 'Private folders and scripts'),
        preset('400', 'Read only, such as an SSH key'), preset('775', 'Shared team folder'), grow(),
        example(() => { input.value = '-rwsr-xr-x'; run(); }), button('Clear', () => { input.value = ''; run(); input.focus(); })),
      h('div', 'tl-two', box('Permissions', h('div', '', h('div', 'tl-pad', input), grid, h('div', 'tl-pad cm-special', ...special.map(([l]) => l)))), resBox),
    );
    run();
  },

  'html-entities'() {
    const s = { text: '', mode: 'encode', all: false, ...saved };
    const input = area('', 12); input.value = s.text;
    const o = out(), stat = h('span', 'muted small tl-stat');
    const ta = document.createElement('textarea'); // its innerHTML decodes entities but never builds tags or runs code
    const decode = (t) => { ta.innerHTML = t; return ta.value; };
    const allChk = check('Also encode non-ASCII', s.all, (v) => { s.all = v; run(); });
    allChk.title = 'Writes é, ✓ and emoji as &#x…; too, for old systems that only take ASCII';
    const inBox = box('', input), outBox = box('', o.el, stat, copyBtn(() => o.text));
    const run = () => {
      s.text = input.value; save(s);
      const enc = s.mode === 'encode';
      inBox.querySelector('.tl-box-title').textContent = enc ? 'Text' : 'HTML with entities';
      outBox.querySelector('.tl-box-title').textContent = enc ? 'Encoded' : 'Decoded';
      input.placeholder = enc ? 'Paste text or HTML to make safe to show on a page' : 'Paste text with entities such as &lt;b&gt; or &#169;';
      input.setAttribute('aria-label', input.placeholder);
      allChk.hidden = !enc; stat.textContent = '';
      if (!s.text) return o.empty(enc ? 'Encoded text appears here.' : 'Decoded text appears here.');
      const r = enc ? htmlEncode(s.text, s.all) : decode(s.text);
      const n = htmlEntityCount(enc ? r : s.text);
      stat.textContent = `${n.toLocaleString()} entit${n === 1 ? 'y' : 'ies'}`;
      o.set(r);
    };
    const modeSeg = seg([['encode', 'Encode'], ['decode', 'Decode']], s.mode, (v) => { s.mode = v; run(); }, 'Direction');
    input.addEventListener('input', debounce(run));
    root.append(
      bar(modeSeg, allChk, grow(),
        example(() => { input.value = s.mode === 'encode' ? '<a href="/?q=fish & chips">Café "menu" — 5 €</a>' : '&lt;p&gt;Fish &amp; chips &mdash; &euro;5 &#169; 2026&lt;/p&gt;'; run(); }),
        button('⇄ Swap', () => { if (!o.text) return; input.value = o.text; modeSeg.children[s.mode === 'encode' ? 1 : 0].click(); }),
        button('Clear', () => { input.value = ''; run(); input.focus(); })),
      h('div', 'tl-two', inBox, outBox),
      fold('Common entities', rows(HTML_COMMON.map(([e, c, name]) => [`${c.trim() ? c + '  ' : ''}${name}`, e]))),
    );
    run();
  },

  escape() {
    const s = { text: '', mode: 'escape', kind: 'json', ...saved };
    const input = area('', 10); input.value = s.text;
    const o = out(), res = h('div', 'tl-stack'), cp = copyBtn(() => o.text);
    const inBox = box('Input', input), outBox = box('', res, cp);
    const kinds = seg(Object.keys(ESCAPES).map((k) => [k, { json: 'JSON', template: 'JS template', sql: 'SQL', shell: 'Shell', regex: 'Regex', csv: 'CSV' }[k]]), s.kind, (v) => { s.kind = v; run(); }, 'Format');
    const run = () => {
      s.text = input.value; save(s);
      const esc = s.mode === 'escape';
      kinds.hidden = esc; cp.hidden = esc;
      outBox.querySelector('.tl-box-title').textContent = esc ? 'Escaped' : 'Unescaped';
      input.placeholder = esc ? 'Type or paste text to put inside a string' : 'Paste an escaped string, such as "line\\nnext"';
      input.setAttribute('aria-label', input.placeholder);
      if (esc) return res.replaceChildren(s.text ? rows(Object.values(ESCAPES).map(([label, fn]) => [label, fn(s.text)])) : emptyNote('Every escaped form appears here: JSON, SQL, shell, regex and more.'));
      res.replaceChildren(o.el);
      if (!s.text) return o.empty('The plain text appears here.');
      const r = unescapeString(s.text, s.kind);
      if (r.error) o.error(r.error); else o.set(r.out);
    };
    input.addEventListener('input', debounce(run));
    root.append(
      bar(seg([['escape', 'Escape'], ['unescape', 'Unescape']], s.mode, (v) => { s.mode = v; run(); }, 'Direction'), kinds, grow(),
        example(() => { input.value = s.mode === 'escape' ? 'It\'s "done"\tC:\\temp\\new ${name}' : '"It\'s \\"done\\"\\tC:\\\\temp\\\\new \\u00e9"'; run(); }),
        button('Clear', () => { input.value = ''; run(); input.focus(); })),
      h('div', 'tl-two', inBox, outBox),
    );
    run();
  },

  'http-status'() {
    const s = { text: '', ...saved };
    const input = h('input', 'tl-field'); input.value = s.text; input.type = 'search';
    input.placeholder = 'Search a code or words, such as 429, 4xx or redirect';
    input.setAttribute('aria-label', 'Search status codes');
    const res = h('div');
    const run = () => {
      s.text = input.value; save(s);
      const found = httpFind(s.text);
      if (!found.length) return res.replaceChildren(h('p', 'tl-note', 'No status code matches. Try a number such as 404, or a word such as cache.'));
      res.replaceChildren(...Object.entries(HTTP_CLASS).map(([k, name]) => {
        const list = found.filter(([c]) => String(c)[0] === k);
        return list.length ? box(`${k}xx ${name}`, rows(list.map(([c, n, d, cache]) => [String(c), `${c} ${n}`, d + (cache ? ' Cacheable by default.' : '')]))) : '';
      }));
    };
    input.addEventListener('input', debounce(run, 100));
    root.append(
      bar(grow(), example(() => { input.value = '429'; run(); }), button('Clear', () => { input.value = ''; run(); input.focus(); })),
      box('Search', h('div', 'tl-pad', input)), res,
    );
    run();
  },

  jsonpath() {
    const s = { text: '', query: '', show: 'values', ...saved };
    const input = area('Paste JSON here, or open or drop a file', 14); input.value = s.text;
    const query = h('input', 'tl-query');
    Object.assign(query, { type: 'text', value: s.query, spellcheck: false, placeholder: 'A path, like $.store.books[?(@.price < 40)].title' });
    query.setAttribute('aria-label', 'JSONPath');
    const o = out('json'), stat = h('span', 'muted small tl-stat');
    const inBox = box('JSON', input), outBox = box('Matches', o.el, stat, copyBtn(() => o.text));
    const tell = (t, cls = 'muted') => { stat.textContent = t; stat.className = `small tl-stat ${cls}`; };
    const run = () => {
      s.text = input.value; s.query = query.value; save(s); tell('');
      if (!s.text.trim()) return o.empty('Matches appear here.');
      const r = jsonParse(s.text);
      if (r.error) { tell('Invalid JSON', 'bad'); return o.error(r.line ? `JSON line ${r.line}, column ${r.col}: ${r.error}` : r.error); }
      if (!s.query.trim()) return o.empty('Type a path above, like $..title');
      const q = jsonPath(r.value, s.query);
      if (q.error) { tell('Check the path', 'bad'); return o.error(q.error); }
      tell(`${q.matches.length} match${q.matches.length === 1 ? '' : 'es'}`, q.matches.length ? 'good' : 'muted');
      if (s.show === 'paths') o.set(q.matches.map((m) => m.path).join('\n'), true); else o.set(jsonText(q.matches.map((m) => m.value), 2));
    };
    const syntax = [['The whole document', '$'], ['A key', '$.store.name'], ['A key with spaces', "$['opening hours']"], ['An item; -1 is the last', '$.store.books[0]'],
      ['Every item or key', '$.store.books[*]'], ['A key at any depth', '$..price'], ['A range of items', '$.store.books[0:2]'], ['Several items', '$.store.books[0,2]'],
      ['Items that pass a test', '$.store.books[?(@.price < 40)]'], ['Items that have a key', '$.store.books[?(@.isbn)]'], ['Two tests', '$.store.books[?(@.price < 40 && @.ebook)]'],
      ['Match a regex', '$.store.books[?(@.author =~ /^m/i)]'], ['How many items', '$.store.books.length']];
    const tryRow = ([label, q]) => { const b = button(q, () => { query.value = q; run(); query.focus(); }, 'ghost sm tl-code'); return h('div', 'tl-row', h('span', 'tl-row-label', label), h('span', 'tl-row-val', b)); };
    input.addEventListener('input', debounce(run, 200));
    query.addEventListener('input', debounce(run, 150));
    const open = fileBtn(inBox, async (f) => { if (f.size > 20 * 2 ** 20) return toast('That file is over 20 MB. Open a smaller file.'); input.value = await f.text(); run(); });
    root.append(
      bar(seg([['values', 'Values'], ['paths', 'Paths']], s.show, (v) => { s.show = v; run(); }, 'Show'), grow(),
        example(() => { input.value = jsonText(EXAMPLE_STORE, 2); query.value = '$.store.books[?(@.price < 40)].title'; run(); }), open,
        button('Clear', () => { input.value = ''; query.value = ''; run(); input.focus(); })),
      query, h('div', 'tl-two', inBox, outBox), fold('Syntax', h('div', 'tl-rows', ...syntax.map(tryRow))),
    );
    run();
  },

  'json-schema'() {
    const s = { schema: '', text: '', ...saved };
    const sIn = area('Paste a JSON Schema', 14), dIn = area('Paste the JSON to check', 14);
    sIn.value = s.schema; dIn.value = s.text;
    const res = h('div'), stat = h('span', 'muted small tl-stat');
    const tell = (t, cls = 'muted') => { stat.textContent = t; stat.className = `small tl-stat ${cls}`; };
    const run = () => {
      s.schema = sIn.value; s.text = dIn.value; save(s); tell('');
      if (!s.schema.trim() || !s.text.trim()) return res.replaceChildren(emptyNote(s.text.trim() ? 'Paste a schema, or press Schema from data.' : 'Paste a schema and the JSON to check.'));
      const a = jsonParse(s.schema), b = jsonParse(s.text);
      const bad = (msg) => { tell('Invalid', 'bad'); res.replaceChildren(h('p', 'tl-err', msg)); };
      if (a.error) return bad(`Schema line ${a.line}, column ${a.col}: ${a.error}`);
      if (b.error) return bad(`JSON line ${b.line}, column ${b.col}: ${b.error}`);
      const r = jsonSchemaCheck(a.value, b.value), notes = [];
      if (r.skipped.length) notes.push(h('p', 'tl-note tl-after tl-warn', `Not checked: ${r.skipped.join(', ')}. Only refs inside this schema (#/…) are followed; the page never downloads other schemas.`));
      if (r.unknown.length) notes.push(h('p', 'tl-note tl-after tl-warn', `Ignored, not a keyword: ${r.unknown.join(', ')}. Check the spelling.`));
      if (!r.errors.length) { tell('Valid', 'good'); return res.replaceChildren(h('p', 'tl-note tl-after tl-ok', '✓ The JSON matches the schema.'), ...notes); }
      tell(`${r.errors.length} problem${pl(r.errors.length)}`, 'bad');
      res.replaceChildren(h('div', 'tl-rows', ...r.errors.slice(0, 300).map((e) => h('div', 'tl-row', h('code', 'tl-row-label', e.path), h('span', 'tl-row-val', e.msg)))), ...notes);
    };
    for (const t of [sIn, dIn]) t.addEventListener('input', debounce(run, 250));
    root.append(
      bar(button('Schema from data', () => {
        const b = jsonParse(dIn.value);
        if (!dIn.value.trim() || b.error) return toast('Paste valid JSON on the right first.');
        sIn.value = jsonText(jsonSchemaInfer(b.value), 2); run();
      }), grow(),
      example(() => { sIn.value = jsonText(EXAMPLE_SCHEMA, 2); dIn.value = jsonText(EXAMPLE_USER, 2); run(); }),
      button('Clear', () => { sIn.value = ''; dIn.value = ''; run(); sIn.focus(); })),
      h('div', 'tl-two', box('Schema', sIn), box('JSON', dIn)), box('Result', res, stat),
    );
    run();
  },

  'docker-compose'() {
    const s = { text: '', ...saved };
    const input = area('Paste docker-compose.yml or compose.yaml; or open or drop a file', 18); input.value = s.text;
    const res = h('div'), stat = h('span', 'muted small tl-stat');
    const inBox = box('compose.yaml', input);
    const tell = (t, cls = 'muted') => { stat.textContent = t; stat.className = `small tl-stat ${cls}`; };
    const run = () => {
      s.text = input.value; save(s); tell('');
      if (!s.text.trim()) return res.replaceChildren(emptyNote('Mistakes, and a summary of each service, appear here.'));
      const r = composeCheck(s.text);
      if (r.error) { tell('Invalid YAML', 'bad'); return res.replaceChildren(...issues([{ level: 'error', line: r.line, msg: r.error }], input)); }
      const errs = r.problems.filter((p) => p.level === 'error').length, warns = r.problems.length - errs;
      tell(errs ? `${errs} error${pl(errs)}${warns ? `, ${warns} warning${pl(warns)}` : ''}` : warns ? `Valid, ${warns} warning${pl(warns)}` : 'Valid', errs ? 'bad' : 'good');
      res.replaceChildren(...(r.problems.length ? issues(r.problems, input) : [h('p', 'tl-note tl-after tl-ok', '✓ No mistakes found.')]),
        r.services.length ? rows(r.services.map((x) => [x.name, x.image, [x.ports.length ? 'ports ' + x.ports.join(', ') : '', x.deps.length ? 'starts after ' + x.deps.join(', ') : ''].filter(Boolean).join(' · ')])) : null);
    };
    input.addEventListener('input', debounce(run, 250));
    const open = fileBtn(inBox, async (f) => { if (f.size > 2 ** 20) return toast('That file is over 1 MB. Open a compose file.'); input.value = await f.text(); run(); });
    root.append(
      bar(grow(), example(() => { input.value = EXAMPLE_COMPOSE; run(); }), open, button('Clear', () => { input.value = ''; run(); input.focus(); })),
      h('div', 'tl-two', inBox, box('Check', res, stat)),
    );
    run();
  },

  env() {
    // .env files hold secrets: the text is never saved (see keep), and nothing leaves the page.
    const s = { view: 'check', show: false, ...saved };
    const input = area('Paste a .env file; or open or drop one', 16); input.value = s.text || '';
    const cmp = area('Paste .env.example to see which keys are missing', 6);
    const o = out(), slot = h('div', 'tl-stack'), cmpRes = h('div'), stat = h('span', 'muted small tl-stat');
    const inBox = box('.env', input, h('span', 'muted small', 'Never saved or sent'));
    const run = () => {
      save(s);
      stat.textContent = '';
      cmpRes.replaceChildren();
      if (!input.value.trim()) return slot.replaceChildren(emptyNote('Mistakes and every variable appear here.'));
      const r = envParse(input.value);
      const last = new Map(r.vars.map((v) => [v.key, v.value]));
      const errs = r.problems.filter((p) => p.level === 'error').length;
      stat.textContent = `${last.size} variable${pl(last.size)}${errs ? ` · ${errs} error${pl(errs)}` : ''}`;
      if (s.view === 'check') {
        const mask = (v) => (s.show ? v : '•'.repeat(Math.min(v.length, 12)));
        slot.replaceChildren(...issues(r.problems, input), h('div', 'tl-rows', ...[...last].map(([k, v]) => h('div', 'tl-row', h('span', 'tl-row-label', k),
          h('span', 'tl-row-val', h('code', '', mask(v)), h('span', 'muted small', ` ${v.length} character${pl(v.length)}`)), button('Copy', () => copy(v), 'ghost sm tl-row-copy')))));
      } else { slot.replaceChildren(o.el); o.set(envAs(r.vars, s.view)); }
      if (cmp.value.trim()) {
        const want = new Set(envParse(cmp.value).vars.map((v) => v.key));
        const missing = [...want].filter((k) => !last.has(k)), extra = [...last.keys()].filter((k) => !want.has(k));
        cmpRes.replaceChildren(
          missing.length ? h('p', 'tl-note tl-after tl-bad', `Missing here: ${missing.join(', ')}`) : h('p', 'tl-note tl-after tl-ok', '✓ Every key in the example is set.'),
          extra.length ? h('p', 'tl-note tl-after tl-warn', `Not in the example: ${extra.join(', ')}`) : null);
      }
    };
    for (const t of [input, cmp]) t.addEventListener('input', debounce(run, 200));
    const open = fileBtn(inBox, async (f) => { if (f.size > 2 ** 20) return toast('That file is over 1 MB. Open a .env file.'); input.value = await f.text(); run(); });
    root.append(
      bar(seg([['check', 'Check'], ['json', 'JSON'], ['yaml', 'YAML'], ['compose', 'Compose'], ['docker', 'docker run'], ['shell', 'Shell']], s.view, (v) => { s.view = v; run(); }, 'View'), grow(),
        example(() => { input.value = EXAMPLE_ENV; run(); }), open, button('Clear', () => { input.value = ''; cmp.value = ''; run(); input.focus(); })),
      h('div', 'tl-two', inBox, box('Result', slot, stat, check('Show values', s.show, (v) => { s.show = v; run(); }), copyBtn(() => (s.view === 'check' ? '' : o.text)))),
      fold('Compare with .env.example', h('div', '', cmp, cmpRes)),
    );
    run();
  },

  toml() {
    const s = { text: '', mode: 'toml', indent: '2', ...saved };
    const input = area('', 14); input.value = s.text;
    const oj = out('json'), ot = out('toml');
    const cur = () => (s.mode === 'toml' ? oj : ot);
    const slot = h('div', 'tl-stack'), notes = h('div'), stat = h('span', 'muted small tl-stat');
    const inBox = box('', input), outBox = box('', slot, stat, copyBtn(() => cur().text),
      button('Download', () => { const t = cur().text; if (!t) return toast('Nothing to download yet.'); const j = s.mode === 'toml'; saveFile(new Blob([t], { type: j ? 'application/json' : 'application/toml' }), j ? 'data.json' : 'config.toml'); }));
    const bad = (msg, line) => { stat.textContent = 'Invalid'; stat.className = 'small tl-stat bad'; return cur().error(msg, line ? button(`Go to line ${line}`, () => goLine(input, line), 'ghost sm') : ''); };
    const run = () => {
      s.text = input.value; save(s);
      const toJ = s.mode === 'toml';
      inBox.querySelector('.tl-box-title').textContent = toJ ? 'TOML' : 'JSON';
      outBox.querySelector('.tl-box-title').textContent = toJ ? 'JSON' : 'TOML';
      input.placeholder = toJ ? 'Paste TOML, such as Cargo.toml or pyproject.toml; or open or drop a file' : 'Paste a JSON object; or open or drop a file';
      input.setAttribute('aria-label', input.placeholder);
      slot.replaceChildren(cur().el); notes.replaceChildren();
      stat.textContent = ''; stat.className = 'muted small tl-stat';
      if (!s.text.trim()) return cur().empty(toJ ? 'JSON appears here.' : 'TOML appears here.');
      if (!toJ) {
        const r = jsonParse(s.text);
        if (r.error) return bad(r.line ? `Line ${r.line}, column ${r.col}: ${r.error}` : r.error, r.line);
        try { cur().set(tomlDump(r.value)); stat.textContent = 'Valid JSON'; } catch (e) { bad(e.message); }
        return;
      }
      const r = tomlParse(s.text);
      if (r.error) return bad(`Line ${r.line}: ${r.error}`, r.line);
      stat.textContent = 'Valid TOML';
      cur().set(jsonText(r.value, Number(s.indent)));
      for (const w of r.warnings) notes.append(h('p', 'tl-note tl-after tl-warn', `Line ${w.line}: ${w.msg}`));
    };
    const modeSeg = seg([['toml', 'TOML → JSON'], ['json', 'JSON → TOML']], s.mode, (v) => { s.mode = v; run(); }, 'Direction');
    input.addEventListener('input', debounce(run, 200));
    const open = fileBtn(inBox, async (f) => { if (f.size > 20 * 2 ** 20) return toast('That file is over 20 MB. Open a smaller file.'); input.value = await f.text(); run(); });
    root.append(
      bar(modeSeg, seg([['2', '2 spaces'], ['4', '4 spaces']], s.indent, (v) => { s.indent = v; run(); }, 'Indent'), grow(),
        example(() => { input.value = s.mode === 'toml' ? EXAMPLE_TOML : jsonText(tomlParse(EXAMPLE_TOML).value, 2); run(); }), open,
        button('⇄ Swap', () => { if (!cur().text) return; input.value = cur().text; modeSeg.children[s.mode === 'toml' ? 1 : 0].click(); }),
        button('Clear', () => { input.value = ''; run(); input.focus(); })),
      h('div', 'tl-two', inBox, outBox), notes,
    );
    run();
  },

  xml() {
    const s = { text: '', mode: 'format', indent: '2', ...saved };
    const input = area('Paste XML; or open or drop a file', 14); input.value = s.text;
    const ox = out(), oj = out('json');
    const cur = () => (s.mode === 'json' ? oj : ox);
    const slot = h('div', 'tl-stack'), stat = h('span', 'muted small tl-stat');
    const inBox = box('XML', input), outBox = box('', slot, stat, copyBtn(() => cur().text),
      button('Download', () => { const t = cur().text; if (!t) return toast('Nothing to download yet.'); const j = s.mode === 'json'; saveFile(new Blob([t], { type: j ? 'application/json' : 'application/xml' }), j ? 'data.json' : 'data.xml'); }));
    const run = () => {
      s.text = input.value; save(s);
      outBox.querySelector('.tl-box-title').textContent = { format: 'Formatted', min: 'Minified', json: 'JSON' }[s.mode];
      slot.replaceChildren(cur().el);
      stat.textContent = ''; stat.className = 'muted small tl-stat';
      if (!s.text.trim()) return cur().empty('The result appears here.');
      const r = xmlParse(s.text);
      if (r.error) { stat.textContent = 'Invalid XML'; stat.className = 'small tl-stat bad'; return cur().error(`Line ${r.line}: ${r.error}`, button(`Go to line ${r.line}`, () => goLine(input, r.line), 'ghost sm')); }
      stat.textContent = 'Valid XML'; stat.className = 'small tl-stat good';
      if (s.mode === 'json') return oj.set(jsonText(xmlToJson(r.nodes), 2));
      const t = s.mode === 'min' ? xmlFormat(r.nodes, '', true) : xmlFormat(r.nodes, s.indent === 'tab' ? '\t' : ' '.repeat(Number(s.indent)));
      ox.set(t);
      if (s.mode === 'min') stat.textContent = `Valid XML · ${size(s.text)} → ${size(t)}`;
    };
    input.addEventListener('input', debounce(run, 200));
    const open = fileBtn(inBox, async (f) => { if (f.size > 20 * 2 ** 20) return toast('That file is over 20 MB. Open a smaller file.'); input.value = await f.text(); run(); });
    root.append(
      bar(seg([['format', 'Format'], ['min', 'Minify'], ['json', 'To JSON']], s.mode, (v) => { s.mode = v; run(); }, 'Output'),
        seg([['2', '2 spaces'], ['4', '4 spaces'], ['tab', 'Tab']], s.indent, (v) => { s.indent = v; run(); }, 'Indent'), grow(),
        example(() => { input.value = EXAMPLE_XML; run(); }), open, button('Clear', () => { input.value = ''; run(); input.focus(); })),
      h('div', 'tl-two', inBox, outBox),
    );
    run();
  },

  log() {
    const s = { text: '', level: 'all', find: '', ...saved };
    const input = area('Paste log lines; or open or drop a log file', 14); input.value = s.text;
    const find = h('input', 'tl-query lg-find');
    Object.assign(find, { type: 'search', value: s.find, spellcheck: false, placeholder: 'Find in lines' });
    find.setAttribute('aria-label', 'Find in lines');
    const sum = h('div'), list = h('div', 'lg-list'), stat = h('span', 'muted small tl-stat'), shown = h('span', 'muted small tl-stat');
    const inBox = box('Log', input);
    const LV = [['all', 'All'], ['error', 'Errors'], ['warn', 'Warnings'], ['info', 'Info'], ['debug', 'Debug'], ['other', 'Other']];
    const run = () => {
      s.text = input.value; s.find = find.value; save(s);
      if (!s.text.trim()) { sum.replaceChildren(emptyNote('Counts by level, the time span and repeated messages appear here.')); list.replaceChildren(); stat.textContent = ''; shown.textContent = ''; return; }
      const r = logAnalyze(s.text);
      stat.textContent = `${r.distinct} distinct message${pl(r.distinct)}`;
      const tile = ([k, t]) => {
        const b = h('button', `lg-count lg-${k}`, h('b', '', String(k === 'all' ? r.entries.length : r.counts[k])), h('span', '', t));
        b.type = 'button'; b.setAttribute('aria-pressed', String(s.level === k));
        b.addEventListener('click', () => { s.level = k; run(); });
        return b;
      };
      sum.replaceChildren(h('div', 'lg-counts', ...LV.map(tile)),
        rows([...(r.first ? [['From', r.first], ['To', r.last]] : []), ...r.top.map((g) => [`${g.count}×`, g.shape])]));
      const f = s.find.trim().toLowerCase();
      const hits = r.entries.filter((e) => (s.level === 'all' || e.level === s.level) && (!f || e.text.toLowerCase().includes(f)));
      shown.textContent = hits.length > 500 ? `first 500 of ${hits.length}` : `${hits.length} shown`;
      list.replaceChildren(...hits.slice(0, 500).map((e) => h('div', `lg-line lg-${e.level}`, h('span', 'lg-n', String(e.line)), h('span', 'lg-t', e.text))));
      if (!hits.length) list.append(h('p', 'tl-note tl-after', 'No lines match.'));
    };
    input.addEventListener('input', debounce(run, 250));
    find.addEventListener('input', debounce(run, 150));
    const open = fileBtn(inBox, async (f) => { if (f.size > 20 * 2 ** 20) return toast('That file is over 20 MB. Paste the part you need.'); input.value = await f.text(); run(); });
    root.append(
      bar(grow(), example(() => { input.value = EXAMPLE_LOG; s.level = 'all'; run(); }), open, button('Clear', () => { input.value = ''; find.value = ''; run(); input.focus(); })),
      h('div', 'tl-two', inBox, box('Summary', sum, stat)), box('Lines', h('div', '', find, list), shown),
    );
    run();
  },

  'qr-code'() {
    // The Wi-Fi password is never saved; everything else is ordinary settings.
    const s = { mode: 'text', text: '', ssid: '', auth: 'WPA', hidden: false, ecc: 'M', dark: '#000000', light: '#ffffff', px: '1024', ...saved };
    const input = area('Type a link or any text', 5); input.value = s.text;
    const ssid = h('input', 'tl-field'), pass = h('input', 'tl-field tl-mono');
    Object.assign(ssid, { type: 'text', value: s.ssid, placeholder: 'Network name', spellcheck: false });
    Object.assign(pass, { type: 'password', placeholder: 'Password', autocomplete: 'off', spellcheck: false });
    ssid.setAttribute('aria-label', 'Network name'); pass.setAttribute('aria-label', 'Wi-Fi password');
    const wifi = h('div', 'qr-wifi',
      h('label', 'tl-field-wrap', h('span', 'tl-box-title', 'Network'), ssid),
      h('label', 'tl-field-wrap qr-pass', h('span', 'tl-box-title', 'Password'), pass),
      h('div', 'tl-bar', seg([['WPA', 'WPA/WPA2/WPA3'], ['WEP', 'WEP'], ['none', 'No password']], s.auth, (v) => { s.auth = v; run(); }, 'Security'),
        check('Hidden network', s.hidden, (v) => { s.hidden = v; run(); }), check('Show password', false, (v) => { pass.type = v ? 'text' : 'password'; })),
      h('p', 'tl-note tl-after tl-info', 'The password is never saved and never leaves this page.'));
    const color = (key, label) => { const i = h('input', 'qr-color'); i.type = 'color'; i.value = s[key]; i.setAttribute('aria-label', label); i.addEventListener('input', () => { s[key] = i.value; run(); }); return h('label', 'opt', label + ' ', i); };
    const cv = h('canvas', 'qr-canvas'), stat = h('p', 'muted small im-info'), notes = h('div'), view = h('div', 'qr-view', cv, stat);
    let q = null;
    const text = () => (s.mode === 'wifi' ? (s.ssid ? wifiQr({ ssid: s.ssid, pass: pass.value, auth: s.auth, hidden: s.hidden }) : '') : s.text);
    const draw = (c, mod) => {
      const n = q.size + 8; c.width = c.height = n * mod;
      const g = c.getContext('2d'); g.fillStyle = s.light; g.fillRect(0, 0, c.width, c.height); g.fillStyle = s.dark;
      q.rows.forEach((r, y) => r.forEach((on, x) => { if (on) g.fillRect((x + 4) * mod, (y + 4) * mod, mod, mod); }));
    };
    const run = () => {
      s.text = input.value; s.ssid = ssid.value; save(s);
      input.hidden = s.mode !== 'text'; wifi.hidden = s.mode !== 'wifi'; wifi.querySelector('.qr-pass').hidden = s.auth === 'none';
      notes.replaceChildren(); stat.textContent = '';
      const t = text();
      if (!t) { q = null; cv.hidden = true; view.querySelector('.tl-empty')?.remove(); stat.hidden = true; view.append(emptyNote(s.mode === 'wifi' ? 'Type the network name to make a code.' : 'The QR code appears here as you type.')); return; }
      view.querySelector('.tl-empty')?.remove();
      q = qrEncode(t, s.ecc);
      if (q.error) { stat.hidden = true; notes.append(h('p', 'tl-note tl-after tl-bad', q.error)); q = null; cv.hidden = true; return; }
      cv.hidden = false; stat.hidden = false; draw(cv, Math.max(2, Math.floor(296 / (q.size + 8))));
      const bytes = new TextEncoder().encode(t).length;
      stat.textContent = `Version ${q.version} · ${q.size}×${q.size} · ${bytes} byte${pl(bytes)}`;
      const d = colorInfo(colorRead(s.dark)).rgb8, l = colorInfo(colorRead(s.light)).rgb8, lum = (c) => c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
      if (contrast(d, l) < 4) notes.append(h('p', 'tl-note tl-after tl-warn', 'The two colors are close. Some phones will not read this code; use more contrast.'));
      else if (lum(d) > lum(l)) notes.append(h('p', 'tl-note tl-after tl-warn', 'Light on dark: many phone cameras only read dark modules on a light background.'));
      if (q.version > 15) notes.append(h('p', 'tl-note tl-after tl-info', 'A big code with small modules. Print it larger, or shorten the text, so phones read it from a distance.'));
    };
    input.addEventListener('input', debounce(run, 120));
    for (const i of [ssid, pass]) i.addEventListener('input', debounce(run, 120));
    const name = () => (s.mode === 'wifi' ? `wifi-${s.ssid}` : 'qr-code').replace(/[^\w-]+/g, '-').slice(0, 40);
    root.append(
      bar(seg([['text', 'Text or link'], ['wifi', 'Wi-Fi']], s.mode, (v) => { s.mode = v; run(); }, 'Kind'),
        seg([['L', 'L 7%'], ['M', 'M 15%'], ['Q', 'Q 25%'], ['H', 'H 30%']], s.ecc, (v) => { s.ecc = v; run(); }, 'Error correction'), color('dark', 'Code'), color('light', 'Background'), grow(),
        example(() => { if (s.mode === 'wifi') { ssid.value = 'Cafe Guest'; pass.value = 'espresso-2026'; } else input.value = 'https://devshire.in/tools/qr-code'; run(); }),
        button('Clear', () => { input.value = ''; ssid.value = ''; pass.value = ''; run(); })),
      h('div', 'tl-two', box('Content', h('div', 'tl-stack', input, wifi)), box('QR code', h('div', '', view, notes),
        seg([['512', '512'], ['1024', '1024'], ['2048', '2048 px']], s.px, (v) => { s.px = v; save(s); }, 'PNG size'),
        button('PNG', () => { if (!q) return toast('Nothing to download yet.'); const c = h('canvas'); draw(c, Math.max(1, Math.round(Number(s.px) / (q.size + 8)))); c.toBlob((b) => saveFile(b, name() + '.png'), 'image/png'); }),
        button('SVG', () => { if (!q) return toast('Nothing to download yet.'); saveFile(new Blob([qrSvg(q, 4, s.dark, s.light)], { type: 'image/svg+xml' }), name() + '.svg'); }))),
    );
    run();
  },

  image() {
    // The picture is read and re-drawn in this tab only. A canvas never copies EXIF, so camera and GPS data drop out.
    const s = { fmt: 'image/webp', q: 80, w: '', ...saved };
    let src = null, name = 'image', size = 0, outBlob = null, job = 0;
    const cvIn = h('canvas', 'im-canvas'), cvOut = h('canvas', 'im-canvas'), inInfo = h('p', 'muted small im-info'), stat = h('p', 'muted small im-info'), notes = h('div');
    const inView = h('div', 'im-view', cvIn, inInfo), outView = h('div', 'im-view', cvOut, stat);
    const width = h('input', 'tl-field tl-mono im-w'); Object.assign(width, { type: 'number', min: 1, max: 16384, placeholder: 'Original', value: s.w }); width.setAttribute('aria-label', 'Width in pixels');
    const qual = h('input', 'tl-range'); Object.assign(qual, { type: 'range', min: 10, max: 100, value: s.q }); qual.setAttribute('aria-label', 'Quality');
    const qOut = h('b', 'tl-len', String(s.q)), qWrap = h('label', 'opt tl-len-wrap', 'Quality ', qual, qOut);
    const inBox = box('Original', inView);
    const run = async () => {
      s.w = width.value; s.q = Number(qual.value); qOut.textContent = s.q; save(s);
      qWrap.hidden = s.fmt === 'image/png';
      notes.replaceChildren(); stat.textContent = '';
      if (!src) { cvIn.hidden = cvOut.hidden = true; inInfo.textContent = ''; outBlob = null; if (!outView.querySelector('.tl-empty')) outView.append(emptyNote('Open or drop an image: PNG, JPEG, WebP, GIF, AVIF or SVG.')); return; }
      outView.querySelector('.tl-empty')?.remove();
      const w = Math.min(Number(s.w) || src.width, src.width), hgt = Math.max(1, Math.round(src.height * (w / src.width)));
      if (Number(s.w) > src.width) notes.append(h('p', 'tl-note tl-after tl-info', `Kept at ${src.width} px wide: making a picture bigger only blurs it.`));
      cvOut.width = w; cvOut.height = hgt;
      const g = cvOut.getContext('2d');
      g.imageSmoothingQuality = 'high';
      if (s.fmt === 'image/jpeg') { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, hgt); } else g.clearRect(0, 0, w, hgt);
      g.drawImage(src, 0, 0, w, hgt); cvOut.hidden = false;
      const me = ++job;
      const blob = await new Promise((r) => cvOut.toBlob(r, s.fmt, s.q / 100));
      if (me !== job) return;
      outBlob = blob;
      if (!blob) return notes.append(h('p', 'tl-note tl-after tl-bad', 'This browser could not save that format. Pick another.'));
      if (blob.type !== s.fmt) notes.append(h('p', 'tl-note tl-after tl-warn', `This browser cannot save ${s.fmt.slice(6).toUpperCase()}, so this is ${blob.type.slice(6).toUpperCase()}.`));
      const pct = Math.round((1 - blob.size / size) * 100);
      stat.textContent = `${w} × ${hgt} · ${bytesText(blob.size)} · ${pct >= 0 ? `${pct}% smaller` : `${-pct}% bigger`}`;
      stat.className = `small im-info ${pct > 0 ? 'tl-stat good' : 'muted'}`;
      if (s.fmt === 'image/jpeg' && /png|webp|gif|svg/.test(name)) notes.append(h('p', 'tl-note tl-after tl-info', 'JPEG has no see-through parts; they are filled with white.'));
    };
    const load = async (f) => {
      if (!/^image\//.test(f.type)) return toast('That is not an image.');
      if (f.size > 60 * 2 ** 20) return toast('That image is over 60 MB. Open a smaller one.');
      try { src = await createImageBitmap(f); } catch { return toast('This browser cannot read that image.'); }
      name = f.name.replace(/\.[^.]+$/, '') || 'image'; size = f.size;
      const sc = Math.min(1, 960 / src.width); cvIn.width = Math.round(src.width * sc); cvIn.height = Math.round(src.height * sc);
      cvIn.getContext('2d').drawImage(src, 0, 0, cvIn.width, cvIn.height); cvIn.hidden = false;
      inInfo.textContent = `${f.name} · ${src.width} × ${src.height} · ${bytesText(f.size)}`;
      run();
    };
    const open = fileBtn(inBox, load);
    width.addEventListener('input', debounce(run, 250));
    qual.addEventListener('input', () => { qOut.textContent = qual.value; });
    qual.addEventListener('change', run);
    const ext = () => ({ 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' }[outBlob?.type] || 'png');
    root.append(
      bar(seg([['image/webp', 'WebP'], ['image/jpeg', 'JPEG'], ['image/png', 'PNG']], s.fmt, (v) => { s.fmt = v; run(); }, 'Save as'), qWrap,
        h('label', 'tl-field-wrap', h('span', 'tl-box-title', 'Width'), width), grow(),
        example(async () => {
          const c = new OffscreenCanvas(1600, 1000), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 1600, 1000);
          gr.addColorStop(0, '#0d3b2a'); gr.addColorStop(0.5, '#16794a'); gr.addColorStop(1, '#a3e635'); g.fillStyle = gr; g.fillRect(0, 0, 1600, 1000);
          for (let i = 0; i < 40; i++) { g.fillStyle = `rgb(255 255 255 / ${0.04 + (i % 5) * 0.02})`; g.beginPath(); g.arc((i * 397) % 1600, (i * 211) % 1000, 30 + (i % 7) * 25, 0, 7); g.fill(); }
          g.fillStyle = '#fff'; g.font = '600 120px system-ui, sans-serif'; g.fillText('DevShire', 120, 560);
          const b = await c.convertToBlob({ type: 'image/png' }); load(new File([b], 'example.png', { type: 'image/png' }));
        }), open,
        button('Clear', () => { src = null; size = 0; run(); })),
      h('div', 'tl-two', inBox, box('Result', h('div', '', outView, notes),
        button('Copy as data URI', () => { if (!outBlob) return toast('Nothing to copy yet.'); if (outBlob.size > 2 * 2 ** 20) return toast('Over 2 MB: too big for a data URI. Download it instead.'); const r = new FileReader(); r.onload = () => copy(r.result); r.readAsDataURL(outBlob); }),
        button('Download', () => { if (!outBlob) return toast('Nothing to download yet.'); saveFile(outBlob, `${name}.${ext()}`); }))),
      h('p', 'tl-note tl-after tl-info', 'Saved copies carry no EXIF data, so camera details and GPS location are left out.'),
    );
    run();
  },

  'json-code'() {
    const s = { text: '', lang: 'go', root: 'Root', ...saved };
    const input = area('Paste JSON, such as an API response; or open or drop a file', 16); input.value = s.text;
    const rootIn = h('input', 'tl-field tl-mono jc-root'); Object.assign(rootIn, { type: 'text', value: s.root, spellcheck: false }); rootIn.setAttribute('aria-label', 'Name of the top type');
    const outs = {}, cur = () => (outs[s.lang] ||= out(s.lang));
    const slot = h('div', 'tl-stack'), stat = h('span', 'muted small tl-stat');
    const inBox = box('JSON', input), outBox = box('', slot, stat, copyBtn(() => cur().text),
      button('Download', () => { const t = cur().text; if (!t) return toast('Nothing to download yet.'); saveFile(new Blob([t], { type: 'text/plain' }), `${rootIn.value || 'Root'}.${LANGS[s.lang].ext}`); }));
    const run = () => {
      s.text = input.value; s.root = rootIn.value; save(s);
      outBox.querySelector('.tl-box-title').textContent = LANGS[s.lang].name;
      slot.replaceChildren(cur().el); stat.textContent = '';
      if (!s.text.trim()) return cur().empty('Types appear here.');
      const r = jsonToCode(s.text, s.lang, s.root.trim() || 'Root');
      if (r.error) { const p = jsonParse(s.text); return cur().error(p.error ? (p.line ? `Line ${p.line}, column ${p.col}: ${p.error}` : p.error) : r.error, p.line ? button(`Go to line ${p.line}`, () => goLine(input, p.line), 'ghost sm') : ''); }
      cur().set(r.code); stat.textContent = `${r.types} type${pl(r.types)}`;
    };
    input.addEventListener('input', debounce(run, 200)); rootIn.addEventListener('input', debounce(run, 200));
    const open = fileBtn(inBox, async (f) => { if (f.size > 20 * 2 ** 20) return toast('That file is over 20 MB. Open a smaller file.'); input.value = await f.text(); run(); });
    root.append(
      bar(seg(CODE_LANGS, s.lang, (v) => { s.lang = v; run(); }, 'Language'), h('label', 'tl-field-wrap', h('span', 'tl-box-title', 'Name'), rootIn), grow(),
        example(() => { input.value = JSON.stringify(EXAMPLE_ORDER, null, 2); run(); }), open, button('Clear', () => { input.value = ''; run(); input.focus(); })),
      h('div', 'tl-two', inBox, outBox),
    );
    run();
  },

  lines() {
    const s = { text: '', sort: 'none', unique: true, icase: false, trim: true, empty: true, reverse: false, ...saved };
    const input = area('Paste lines: a list, a log, column values', 16); input.value = s.text;
    const o = out(), stat = h('span', 'muted small tl-stat');
    const run = () => {
      s.text = input.value; save(s);
      if (!s.text) { stat.textContent = ''; return o.empty('The result appears here.'); }
      const r = linesRun(s.text, s);
      o.set(r.text);
      stat.textContent = `${r.before} line${pl(r.before)} → ${r.after}${r.repeats ? ` · ${r.repeats} repeated` : ''}`;
    };
    input.addEventListener('input', debounce(run, 150));
    const opt = (k, label) => check(label, s[k], (v) => { s[k] = v; run(); });
    root.append(
      bar(seg(LINE_SORTS, s.sort, (v) => { s.sort = v; run(); }, 'Sort'), opt('unique', 'Remove repeats'), opt('icase', 'Ignore case'), opt('trim', 'Trim spaces'), opt('empty', 'Drop empty lines'), opt('reverse', 'Reverse'), grow(),
        example(() => { input.value = EXAMPLE_LINES; run(); }), button('⇄ Use result', () => { if (!o.text) return; input.value = o.text; run(); }), button('Clear', () => { input.value = ''; run(); input.focus(); })),
      h('div', 'tl-two', box('Lines', input), box('Result', o.el, stat, copyBtn(() => o.text))),
    );
    run();
  },

  'fake-data'() {
    const s = { spec: FAKE_DEFAULT, fmt: 'json', count: 10, seed: 1, table: 'users', ...saved };
    const input = area('One field per line, like  email  or  status: active|paused', 10); input.value = s.spec;
    const count = h('input', 'tl-field tl-mono fk-n'); Object.assign(count, { type: 'number', min: 1, max: 1000, value: s.count }); count.setAttribute('aria-label', 'Rows');
    const table = h('input', 'tl-field tl-mono fk-t'); Object.assign(table, { type: 'text', value: s.table, spellcheck: false }); table.setAttribute('aria-label', 'Table name');
    const tableWrap = h('label', 'tl-field-wrap', h('span', 'tl-box-title', 'Table'), table);
    const outs = {}, cur = () => (outs[s.fmt] ||= out({ json: 'json', ndjson: 'json', sql: 'sql' }[s.fmt]));
    const slot = h('div', 'tl-stack'), notes = h('div'), stat = h('span', 'muted small tl-stat');
    const types = h('div', 'fk-types', h('span', 'muted small', 'Add:'), ...Object.entries(FAKE_TYPES).map(([k, d]) => { const b = button(k, () => { input.value = input.value.replace(/\n?$/, '\n') + k; run(); }, 'ghost sm fk-type'); b.title = d; return b; }));
    const run = () => {
      s.spec = input.value; s.count = Math.min(1000, Math.max(1, Number(count.value) || 10)); s.table = table.value.trim() || 'items'; save(s);
      tableWrap.hidden = s.fmt !== 'sql'; slot.replaceChildren(cur().el);
      const sp = fakeSpec(s.spec);
      notes.replaceChildren(...issues(sp.problems, input));
      if (!sp.fields.length) { stat.textContent = ''; return cur().empty('Add a field on the left, such as name or email.'); }
      cur().set(fakeAs(fakeRows(sp.fields, s.count, s.seed), s.fmt, s.table));
      stat.textContent = `${s.count} row${pl(s.count)} · ${sp.fields.length} field${pl(sp.fields.length)}`;
    };
    for (const i of [input, count, table]) i.addEventListener('input', debounce(run, 200));
    root.append(
      bar(seg([['json', 'JSON'], ['csv', 'CSV'], ['sql', 'SQL'], ['ndjson', 'JSON lines']], s.fmt, (v) => { s.fmt = v; run(); }, 'Format'),
        h('label', 'tl-field-wrap', h('span', 'tl-box-title', 'Rows'), count), tableWrap, grow(),
        button('↻ New data', () => { s.seed = (s.seed * 7919 + 13) % 2147483647; run(); }, 'ghost sm tl-ex'), button('Reset fields', () => { input.value = FAKE_DEFAULT; run(); })),
      h('div', 'tl-two', box('Fields', h('div', 'tl-stack', input, notes, types)), box('Data', slot, stat, copyBtn(() => cur().text),
        button('Download', () => { const t = cur().text; if (!t) return toast('Nothing to download yet.'); const e = { json: 'json', ndjson: 'ndjson', csv: 'csv', sql: 'sql' }[s.fmt]; saveFile(new Blob([t], { type: 'text/plain' }), `${s.table}.${e}`); }))),
    );
    run();
  },

  'hidden-chars'() {
    const s = { text: '', fix: ['invisible', 'bidi', 'space', 'control', 'lookalike'], ...saved };
    const input = area('Paste text or code to look for hidden characters', 12); input.value = s.text;
    const list = h('div'), marked = h('pre', 'tl-pre hc-marked'), o = out(), stat = h('span', 'muted small tl-stat');
    const SIGN = { space: '␣', invisible: '¦', bidi: '⇄', control: '␀', line: '↵' };
    const run = () => {
      s.text = input.value; save(s);
      if (!s.text) { stat.textContent = ''; list.replaceChildren(emptyNote('Every hidden or look-alike character is listed here.')); marked.replaceChildren(); o.empty('The cleaned text appears here.'); return; }
      const found = hiddenScan(s.text), n = found.reduce((a, f) => a + f.count, 0);
      stat.textContent = n ? `${n} found` : 'None found'; stat.className = `small tl-stat ${n ? 'bad' : 'good'}`;
      list.replaceChildren(...(n ? [] : [h('p', 'tl-note tl-after tl-ok', '✓ No hidden or look-alike characters.')]),
        ...found.map((f, i) => h('div', 'tl-row hc-row', h('span', 'tl-row-label', h('code', '', f.code)),
          h('span', 'tl-row-val', `${f.name} `, h('span', 'muted small', `× ${f.count}`), f.kind === 'bidi' && found.findIndex((x) => x.kind === 'bidi') === i ? h('span', 'tl-row-help tl-bad', 'Can make code read differently from how it runs (Trojan Source).') : null),
          button(`Line ${f.lines[0]}`, () => goLine(input, f.lines[0]), 'ghost sm tl-row-copy'))));
      const big = s.text.length > 200000;
      marked.replaceChildren(...(big ? [s.text.slice(0, 2000) + '\n…'] : hiddenParts(s.text).map((p) => {
        if (typeof p === 'string') return p;
        const m = h('mark', `hc-mark hc-${p.kind}`, SIGN[p.kind] || p.ch); m.title = `${p.name}${p.fix !== '' ? ` → "${p.fix.replace('\n', '↵')}"` : ''}`;
        return p.kind === 'line' && p.ch !== '\r' ? [m, '\n'] : m;
      }).flat()));
      o.set(hiddenClean(s.text, new Set(s.fix)));
    };
    input.addEventListener('input', debounce(run, 200));
    const fixes = HIDDEN_KINDS.filter(([k]) => k !== 'line').map(([k, label]) => check(label, s.fix.includes(k), (v) => { s.fix = v ? [...s.fix, k] : s.fix.filter((x) => x !== k); run(); }));
    root.append(
      h('div', 'tl-two', box('Text', input, example(() => { input.value = EXAMPLE_HIDDEN; run(); }), button('Clear', () => { input.value = ''; run(); input.focus(); })), box('Found', list, stat)),
      box('Marked', marked, h('span', 'muted small', '␣ odd space · ¦ invisible · ⇄ direction · ␀ control')),
      box('Cleaned', h('div', '', h('div', 'tl-bar hc-fix', h('span', 'muted small', 'Fix: '), ...fixes), o.el), copyBtn(() => o.text)),
    );
    run();
  },

  'contrast'() {
    const s = { fg: '#7a8580', bg: '#ffffff', ...saved };
    const field = (key, label) => {
      const t = h('input', 'tl-field tl-mono cc-in'), p = h('input', 'qr-color');
      Object.assign(t, { type: 'text', value: s[key], spellcheck: false }); t.setAttribute('aria-label', label);
      p.type = 'color'; p.setAttribute('aria-label', label + ' picker');
      t.addEventListener('input', debounce(() => { s[key] = t.value; run(); }, 150));
      p.addEventListener('input', () => { t.value = s[key] = p.value; run(); });
      return { t, p, el: h('label', 'tl-field-wrap cc-field', h('span', 'tl-box-title', label), p, t) };
    };
    const F = field('fg', 'Text'), B = field('bg', 'Background');
    const big = h('div', 'cc-ratio'), verdicts = h('div'), fixes = h('div'), err = h('div');
    const prev = h('div', 'cc-prev', h('p', 'cc-big', 'Large heading, 24px'), h('p', 'cc-body', 'Body text at 16px. The quick brown fox jumps over the lazy dog.'), h('p', 'cc-small', 'Small print at 13px · 1,234.56'), h('span', 'cc-ui', '● Button outline'));
    const rgb = (v) => { const k = colorRead(v); return k ? colorInfo(k).rgb8 : null; };
    const grade = (r, aa, aaa) => (r >= aaa ? ['AAA', 'good'] : r >= aa ? ['AA', 'good'] : ['Fails', 'bad']);
    const run = () => {
      save(s);
      const f = rgb(s.fg), b = rgb(s.bg);
      for (const [x, c] of [[F, f], [B, b]]) { x.t.classList.toggle('bad', !c); if (c) x.p.value = hex6(c); }
      err.replaceChildren(); big.hidden = verdicts.hidden = fixes.hidden = !f || !b; if (!f || !b) { err.append(h('p', 'tl-note tl-after tl-bad', `Can't read the ${!f ? 'text' : 'background'} color. Try #1a2b3c, rgb(26 43 60) or a name like navy.`)); return; }
      const [fg, bg] = blend(f, b), r = contrast(fg, bg);
      prev.style.color = `rgb(${fg.r} ${fg.g} ${fg.b})`; prev.style.background = `rgb(${bg.r} ${bg.g} ${bg.b})`;
      const [g] = grade(r, 4.5, 7);
      big.replaceChildren(h('b', '', `${r.toFixed(2)}:1`), h('span', `cc-grade ${g === 'Fails' ? 'bad' : 'good'}`, g === 'Fails' ? (r >= 3 ? 'Large text only' : 'Fails') : `Passes ${g}`));
      const row = (label, aa, aaa, note) => { const [t, c] = aaa ? grade(r, aa, aaa) : r >= aa ? ['AA', 'good'] : ['Fails', 'bad']; return h('div', 'tl-row', h('span', 'tl-row-label', label), h('span', 'tl-row-val', h('b', `cc-v ${c}`, t === 'Fails' ? 'Fails' : `Passes ${t}`), h('span', 'muted small', ` ${note}`))); };
      verdicts.replaceChildren(h('div', 'tl-rows',
        row('Body text', 4.5, 7, 'AA needs 4.5:1, AAA 7:1'), row('Large text', 3, 4.5, '24px, or 19px bold: AA 3:1, AAA 4.5:1'), row('Icons, borders', 3, 0, 'WCAG 1.4.11 needs 3:1')));
      fixes.replaceChildren(...[[4.5, 'AA'], [7, 'AAA']].filter(([t]) => r < t).map(([t, l]) => {
        const c = contrastFix(fg, bg, t); if (!c) return h('p', 'tl-note tl-after tl-warn', `No text color reaches ${l} on this background.`);
        const hx = hex6(c);
        return h('p', 'tl-note tl-after cc-fix', h('span', 'cc-chip'), ` Closest text color for ${l}: `, h('code', '', hx), ` (${contrast(c, bg).toFixed(2)}:1) `, button('Use', () => { F.t.value = s.fg = hx; run(); }, 'ghost sm'), button('Copy', () => copy(hx), 'ghost sm'));
      }));
      fixes.querySelectorAll('.cc-chip').forEach((ch, i) => { const c = contrastFix(fg, bg, [4.5, 7].filter((t) => r < t)[i]); if (c) ch.style.background = hex6(c); });
    };
    root.append(
      bar(F.el, button('⇄ Swap', () => { [s.fg, s.bg] = [s.bg, s.fg]; F.t.value = s.fg; B.t.value = s.bg; run(); }), B.el, grow(),
        example(() => { F.t.value = s.fg = '#8a94a6'; B.t.value = s.bg = '#f7f6f2'; run(); })),
      h('div', 'tl-two', box('Preview', prev), box('Result', h('div', '', err, big, verdicts, fixes))),
    );
    run();
  },

  bcrypt() {
    // Passwords are never saved or sent: no Share, nothing in storage (see keep), the work runs in a worker on this page.
    const s = { cost: '10', ...saved };
    const pwField = (label, ac) => { const i = h('input', 'tl-field tl-mono'); Object.assign(i, { type: 'password', autocomplete: ac, spellcheck: false, placeholder: label }); i.setAttribute('aria-label', label); return i; };
    const pw = pwField('Password to hash', 'new-password'), pw2 = pwField('Password to check', 'off');
    const hashIn = h('input', 'tl-field tl-mono'); Object.assign(hashIn, { type: 'text', spellcheck: false, placeholder: '$2b$10$…' }); hashIn.setAttribute('aria-label', 'bcrypt hash');
    const made = h('div'), checked = h('div'), stat = h('span', 'muted small tl-stat'), vstat = h('span', 'small tl-stat');
    const make = async () => {
      if (!pw.value) { made.replaceChildren(emptyNote('Type a password and press Hash.')); stat.textContent = ''; return; }
      stat.textContent = 'Working…'; const t0 = performance.now();
      const r = await bcryptMake(['hash', pw.value, Number(s.cost)]); if (!r) return;
      stat.textContent = `${Math.round(performance.now() - t0)} ms`;
      made.replaceChildren(rows([['Hash', r.hash]]), r.long ? h('p', 'tl-note tl-after tl-warn', 'Only the first 72 bytes count. bcrypt ignores the rest, so a longer password is no stronger.') : '');
    };
    const verify = async () => {
      vstat.textContent = ''; vstat.className = 'small tl-stat';
      const hv = hashIn.value.trim();
      if (!hv) return checked.replaceChildren(emptyNote('Paste a hash to see if a password matches it.'));
      const info = bcryptInfo(hv);
      if (info.error) return checked.replaceChildren(h('p', 'tl-note tl-after tl-bad', info.error));
      const parts = rows([['Version', `$${info.version}$`, info.version === '2b' || info.version === '2y' ? 'current' : info.version === '2a' ? 'older, works the same for most passwords' : 'old'], ['Cost', String(info.cost), `2^${info.cost} rounds`], ['Salt', info.salt]]);
      if (info.cost < 10) parts.append(h('p', 'tl-note tl-after tl-warn', 'Cost below 10 is quick to crack on today\'s hardware. Use 10 to 12.'));
      if (!pw2.value) return checked.replaceChildren(parts);
      if (info.cost > 16) return checked.replaceChildren(parts, h('p', 'tl-note tl-after tl-warn', 'Cost over 16 would take minutes here. Not checked.'));
      checked.replaceChildren(parts); vstat.textContent = 'Checking…';
      const r = await bcryptCheck(['check', pw2.value, hv]); if (!r) return;
      vstat.textContent = r.match ? '✓ Matches' : '✗ Does not match'; vstat.className = `small tl-stat ${r.match ? 'good' : 'bad'}`;
    };
    pw.addEventListener('keydown', (e) => { if (e.key === 'Enter') make(); });
    for (const i of [pw2, hashIn]) i.addEventListener('input', debounce(verify, 300));
    const show = (...ins) => check('Show', false, (v) => { for (const i of ins) i.type = v ? 'text' : 'password'; });
    root.append(
      bar(seg([['8', '8'], ['10', '10'], ['12', '12'], ['14', '14']], s.cost, (v) => { s.cost = v; save(s); }, 'Cost'), h('span', 'muted small', 'Each step doubles the time.'), grow(),
        example(() => { pw.value = 'correct horse battery staple'; make().then(() => { const v = made.querySelector('.tl-row-val code')?.textContent; if (v) { hashIn.value = v; pw2.value = pw.value; verify(); } }); }),
        button('Clear', () => { pw.value = pw2.value = hashIn.value = ''; make(); verify(); })),
      h('div', 'tl-two',
        box('Make a hash', h('div', '', h('div', 'bc-form', h('div', 'bc-row', pw, button('Hash', make, 'primary sm')), show(pw)), made), stat),
        box('Check a password', h('div', '', h('div', 'bc-form', hashIn, pw2, show(pw2)), checked), vstat)),
      h('p', 'tl-note tl-after tl-info', 'Passwords are never saved and never leave this page. The hashing runs in the background, so the page stays responsive.'),
    );
    make(); verify();
  },

  'user-agent'() {
    const s = { text: '', ...saved };
    const mine = navigator.userAgent;
    const input = area('Paste a User-Agent, or many from a log (one per line)', 8); input.value = s.text || mine;
    const res = h('div'), hints = h('div'), stat = h('span', 'muted small tl-stat');
    const run = () => {
      s.text = input.value === mine ? '' : input.value; save(s);
      const lines = input.value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      stat.textContent = ''; hints.replaceChildren();
      if (!lines.length) return res.replaceChildren(emptyNote('Browser, system and device appear here.'));
      if (lines.length > 1) { // a log: count each kind
        const n = new Map();
        for (const l of lines) { const k = uaLine(uaParse(l)); n.set(k, (n.get(k) || 0) + 1); }
        stat.textContent = `${lines.length} lines · ${n.size} kind${pl(n.size)}`;
        return res.replaceChildren(h('div', 'tl-rows', ...[...n].sort((a, b) => b[1] - a[1]).slice(0, 300).map(([k, c]) =>
          h('div', 'tl-row', h('span', 'tl-row-label', `× ${c}`), h('span', 'tl-row-val', k, h('span', 'muted small', ` ${Math.round((c / lines.length) * 100)}%`))))));
      }
      const r = uaParse(lines[0]);
      res.replaceChildren(rows([
        ['Browser', [r.browser, r.version].filter(Boolean).join(' ')], ['Engine', r.engine], ['System', [r.os, r.osVersion].filter(Boolean).join(' ')],
        ['Device', [r.device, r.model].filter(Boolean).join(' · ')], ['CPU', r.cpu], ['Bot', r.bot],
      ].filter(([, v]) => v)), ...(r.frozen ? [h('p', 'tl-note tl-after tl-info', 'Browsers now freeze parts of this text for privacy, so the real system version may be newer.')] : []));
      if (lines[0] === mine && navigator.userAgentData?.getHighEntropyValues) { // your own browser can tell more (client hints)
        navigator.userAgentData.getHighEntropyValues(['platformVersion', 'model', 'architecture', 'bitness', 'fullVersionList']).then((d) => {
          if (input.value.trim() !== mine) return;
          const win = d.platform === 'Windows' && d.platformVersion ? (parseInt(d.platformVersion, 10) >= 13 ? ' 11' : ' 10') : '';
          const brands = (d.fullVersionList || []).filter((b) => !/Not.?A.?Brand/i.test(b.brand)).map((b) => `${b.brand} ${b.version}`).join(', ');
          hints.replaceChildren(box('Your browser also says', rows([
            ['Browsers', brands], ['System', `${d.platform}${win || (d.platformVersion ? ' ' + d.platformVersion : '')}`],
            ['CPU', [d.architecture, d.bitness && d.bitness + '-bit'].filter(Boolean).join(', ')], ['Model', d.model], ['Mobile', d.mobile ? 'yes' : 'no'],
          ].filter(([, v]) => v))));
        }).catch(() => {});
      }
    };
    input.addEventListener('input', debounce(run, 150));
    root.append(
      h('div', 'tl-two', box('User-Agent', input, button('Mine', () => { input.value = mine; run(); }), example(() => { input.value = EXAMPLE_UAS; run(); }), button('Clear', () => { input.value = ''; run(); input.focus(); })),
        box('Result', h('div', 'tl-stack tl-padb', res, hints), stat)),
    );
    run();
  },

  keycode() {
    const pad = h('div', 'kc-pad'); pad.tabIndex = 0;
    pad.setAttribute('aria-label', 'Press any key here');
    const big = h('div', 'kc-key', 'Press any key'), sub = h('div', 'muted small', 'Click here first if nothing happens. Tab moves on.'), hist = h('div', 'kc-hist');
    pad.append(big, sub, hist);
    const info = h('div', 'tl-padb', emptyNote('Every detail of the key you press appears here.'));
    const MOD = { Control: 'ctrlKey', Alt: 'altKey', Shift: 'shiftKey', Meta: 'metaKey' };
    const mac = /Mac|iPhone|iPad/.test(navigator.platform);
    const NAME = { ctrlKey: 'Ctrl', altKey: mac ? 'Option' : 'Alt', shiftKey: 'Shift', metaKey: mac ? 'Cmd' : 'Meta' };
    const seen = []; // only on this page; never saved
    pad.addEventListener('keydown', (e) => {
      e.stopPropagation(); // the site's own shortcuts stay quiet here
      if (e.key !== 'Tab') e.preventDefault();
      const mods = Object.values(MOD).filter((m) => e[m] && MOD[e.key] !== m);
      const name = e.key === ' ' ? 'Space' : e.key;
      const combo = [...mods.map((m) => NAME[m]), name.length === 1 ? name.toUpperCase() : name].join(' + ');
      big.textContent = name; big.classList.toggle('kc-long', name.length > 3);
      const js = `if (${[...mods.map((m) => `e.${m}`), `e.key === ${JSON.stringify(e.key)}`].join(' && ')}) {`;
      info.replaceChildren(rows([
        ['event.key', e.key, e.key === ' ' ? '(a space)' : ''], ['event.code', e.code, 'the physical key'], ['Combo', combo],
        ['Modifiers', mods.map((m) => NAME[m]).join(' + ') || 'none'], ['Location', ['Standard', 'Left', 'Right', 'Numpad'][e.location] || String(e.location)],
        ['event.keyCode', String(e.keyCode), 'old: use key or code'], ['Held down', e.repeat ? 'yes' : 'no'], ['JavaScript', js],
      ]));
      if (!e.repeat) { seen.unshift(combo); seen.length = Math.min(seen.length, 12); hist.replaceChildren(...seen.map((k) => h('kbd', '', k))); }
    });
    root.append(h('div', 'tl-two', box('Keyboard', pad), box('Details', info)));
    pad.focus({ preventScroll: true });
  },

  semver() {
    const s = { range: '^1.4.0', text: '', ...saved };
    const [rangeIn, rangeWrap] = fieldIn('Range', s.range, 'sv-range');
    const input = area('Versions: one per line, or separated by spaces or commas (npm view <package> versions works)', 14); input.value = s.text;
    const means = h('p', 'tl-note'), list = h('div'), stat = h('span', 'muted small tl-stat');
    const run = () => {
      s.range = rangeIn.value; s.text = input.value; save(s);
      let sets = null;
      try { sets = svRange(s.range); means.className = 'tl-note tl-info sv-means'; means.textContent = `Means: ${svExplain(sets)}`; } catch (e) { means.className = 'tl-note tl-bad sv-means'; means.textContent = e.message; }
      const words = s.text.split(/[\s,'"[\]]+/).filter(Boolean);
      if (!words.length) { stat.textContent = ''; return list.replaceChildren(emptyNote('Each version is checked against the range here.')); }
      const vs = new Map(), bad = [];
      for (const w of words) { const v = svParse(w); if (v) vs.set(svText(v), v); else bad.push(w); }
      const all = [...vs.values()].sort((a, b) => svCompare(b, a)), hit = new Set(sets ? all.filter((v) => svSatisfies(v, sets)) : []);
      const best = all.find((v) => hit.has(v));
      stat.textContent = `${hit.size} of ${all.length} match`;
      list.replaceChildren(
        ...(sets && all.length ? [h('p', `tl-note tl-after ${best ? 'tl-ok' : 'tl-warn'}`, best ? `Highest match: ${svText(best)}` : 'No version matches this range.')] : []),
        ...(bad.length ? [h('p', 'tl-note tl-after tl-warn', `Not a version: ${bad.slice(0, 8).join(', ')}${bad.length > 8 ? ' …' : ''}`)] : []),
        h('div', 'tl-rows', ...all.slice(0, 500).map((v) => h('div', `tl-row sv-row ${hit.has(v) ? 'sv-yes' : 'sv-no'}`,
          h('span', 'tl-row-label', hit.has(v) ? '✓' : '✗'), h('span', 'tl-row-val', h('code', '', svText(v)), v.pre.length ? h('span', 'muted small', ' pre-release') : null)))));
    };
    rangeIn.addEventListener('input', debounce(run, 150)); input.addEventListener('input', debounce(run, 150));
    root.append(
      bar(rangeWrap, grow(), example(() => { rangeIn.value = EXAMPLE_SEMVER[0]; input.value = EXAMPLE_SEMVER[1]; run(); }), button('Clear', () => { input.value = ''; run(); input.focus(); })),
      h('div', 'tl-two', box('Versions', input), box('Result', h('div', 'tl-stack tl-padb sv-res', means, list), stat)),
    );
    run();
  },

  'markdown-table'() {
    const s = { text: '', align: 'auto', pad: true, ...saved };
    const input = area('Paste CSV, cells copied from Excel or Google Sheets, a JSON list, or a Markdown table to tidy', 14); input.value = s.text;
    const o = out(), prev = h('div', 'mt-prev'), stat = h('span', 'muted small tl-stat');
    let data = [];
    const run = () => {
      s.text = input.value; save(s);
      const r = mdRows(s.text); data = r.rows;
      prev.replaceChildren(); stat.textContent = '';
      if (r.error) return o.error(r.error);
      if (!data.length) return o.empty('The Markdown table appears here.');
      const al = s.align === 'auto' && r.align ? r.align : s.align;
      o.set(mdTable(data, al, s.pad));
      const cols = Math.max(...data.map((x) => x.length)), alc = Array.isArray(al) ? al : [];
      stat.textContent = `${data.length - 1} row${pl(data.length - 1)} × ${cols} column${pl(cols)} · from ${r.from}`;
      const cell = (tag, c, i) => h(tag, { l: 'mt-l', c: 'mt-c', r: 'mt-r' }[alc[i] || (s.align === 'auto' ? '' : s.align[0])] || '', c ?? '');
      prev.append(h('table', '', h('thead', '', h('tr', '', ...Array.from({ length: cols }, (_, i) => cell('th', data[0][i], i)))),
        h('tbody', '', ...data.slice(1, 201).map((row) => h('tr', '', ...Array.from({ length: cols }, (_, i) => cell('td', row[i], i)))))));
    };
    input.addEventListener('input', debounce(run, 150));
    root.append(
      bar(seg([['auto', 'Auto'], ['left', 'Left'], ['center', 'Center'], ['right', 'Right']], s.align, (v) => { s.align = v; run(); }, 'Align'),
        check('Line up columns', s.pad, (v) => { s.pad = v; run(); }), grow(),
        example(() => { input.value = EXAMPLE_TABLE; run(); }), button('Clear', () => { input.value = ''; run(); input.focus(); })),
      h('div', 'tl-two', box('Data', input), box('Markdown', o.el, stat, button('Copy as CSV', () => (data.length ? copy(csvFromRows(data)) : toast('Nothing to copy yet.'))), copyBtn(() => o.text))),
      fold('Preview', prev),
    );
    run();
  },

  'css-units'() {
    const s = { value: '24px', root: '16', parent: '16', vw: '1440', vh: '900', minS: '16', maxS: '24', minW: '360', maxW: '1280', ...saved };
    const conv = h('div'), fl = out(), flAt = h('p', 'muted small cu-at');
    const f = {}, wrap = {};
    const num = (k) => parseFloat(f[k].value);
    const run = () => {
      for (const k in f) s[k] = f[k].value;
      save(s);
      const c = { root: num('root') || 16, parent: num('parent') || 16, vw: num('vw') || 1440, vh: num('vh') || 900 };
      const len = cssLen(s.value);
      conv.replaceChildren(len ? rows(cssAll(len, c)) : h('p', 'tl-err', 'Type a length such as 24px, 1.5rem or 50vw.'));
      const n = ['minS', 'maxS', 'minW', 'maxW'].map(num);
      const cl = n.some(isNaN) ? { error: 'Fill in all four numbers.' } : cssClamp(...n, c.root);
      if (cl.error) { flAt.textContent = ''; return fl.error(cl.error); }
      fl.set(cl.css);
      flAt.textContent = [360, 768, 1280, 1920].map((w) => `${w} wide: ${+cl.at(w).toFixed(1)}px`).join(' · ');
    };
    for (const [k, label] of [['value', 'Value'], ['root', 'Root font'], ['parent', 'Parent font'], ['vw', 'Screen width'], ['vh', 'Screen height'],
      ['minS', 'Smallest'], ['maxS', 'Largest'], ['minW', 'From width'], ['maxW', 'To width']]) {
      [f[k], wrap[k]] = fieldIn(label, s[k], `cu-n${k === 'value' ? ' cu-value' : ''}`);
      f[k].addEventListener('input', debounce(run, 120));
    }
    root.append(
      bar(wrap.value, wrap.root, wrap.parent, wrap.vw, wrap.vh),
      h('div', 'tl-two', box('In every unit', conv),
        box('Fluid size', h('div', 'cu-fluid', h('div', 'diff-bar tl-bar cu-fl', wrap.minS, wrap.maxS, wrap.minW, wrap.maxW), fl.el, flAt,
          h('p', 'tl-note tl-after tl-info', 'Grows with the screen between the two widths. rem + vw keeps browser zoom working.')), copyBtn(() => fl.text))),
    );
    run();
  },

  hex() {
    const s = { mode: 'text', text: '', fmt: 'spaced', ...saved };
    const input = area('', 8); input.value = s.text;
    const chip = fileChip(() => { file = null; chip.hide(); input.hidden = false; run(); });
    const o = out(), as = out(), stat = h('span', 'muted small tl-stat'), asStat = h('span', 'muted small tl-stat');
    const fmtSeg = seg(HEX_FORMATS, s.fmt, (v) => { s.fmt = v; run(); }, 'Write as');
    const inBox = box('', h('div', 'tl-stack', chip.el, input)), fmtBar = bar(fmtSeg), asBox = box('', h('div', 'tl-stack', fmtBar, as.el), asStat, copyBtn(() => as.text));
    let file = null;
    const run = () => {
      const toHex = s.mode === 'text';
      s.text = input.value; save(s);
      inBox.querySelector('.tl-box-title').textContent = toHex ? 'Text or file' : 'Hex';
      asBox.querySelector('.tl-box-title').textContent = toHex ? 'As code' : 'As text';
      input.placeholder = toHex ? 'Type or paste text, or open or drop any file' : 'Paste hex: 48 65 6c 6c 6f, 0x48, \\x48 and C arrays all work';
      fmtBar.hidden = !toHex; asStat.textContent = '';
      let b = toHex ? file || new TextEncoder().encode(input.value) : input.value.trim() ? hexParse(input.value) : new Uint8Array();
      if (!b) { stat.textContent = ''; as.empty(''); return o.error('This is not hex. Use pairs of 0–9 and a–f; spaces, commas, 0x and \\x are fine.'); }
      if (!b.length) { stat.textContent = ''; as.empty(''); return o.empty('The hex dump appears here.'); }
      o.set(hexDump(b, 65536), true); o.el.classList.add('hx-dump', 'tl-padb');
      stat.textContent = bytesText(b.length) + (b.length > 65536 ? ' · first 64 KB shown' : '');
      if (!toHex) return as.set(new TextDecoder().decode(b), true);
      if (b.length > 2 ** 20) { b = b.subarray(0, 2 ** 20); asStat.textContent = 'first 1 MB'; }
      as.set(hexAs(b, s.fmt), true);
    };
    input.addEventListener('input', debounce(run, 150));
    const open = fileBtn(inBox, async (fl) => {
      if (fl.size > 50 * 2 ** 20) return toast('That file is over 50 MB. Open a smaller file.');
      if (s.mode === 'hex') { input.value = await fl.text(); return run(); }
      file = new Uint8Array(await fl.arrayBuffer()); input.value = ''; input.hidden = true; chip.show(fl); run();
    });
    root.append(
      bar(seg([['text', 'Text → hex'], ['hex', 'Hex → text']], s.mode, (v) => { s.mode = v; if (v === 'hex' && file) { file = null; chip.hide(); input.hidden = false; } run(); }, 'Direction'), grow(),
        example(() => { input.value = s.mode === 'text' ? 'Hello, DevShire! ✓\n' : '48 65 6c 6c 6f 2c 20 44 65 76 53 68 69 72 65 21 20 e2 9c 93'; run(); }), open,
        button('Clear', () => { file = null; chip.hide(); input.hidden = false; input.value = ''; run(); input.focus(); })),
      h('div', 'tl-two', inBox, asBox),
      box('Hex dump', o.el, stat),
    );
    run();
  },

  css() {
    const s = { text: '', mode: 'format', ind: '2', ...saved };
    const input = area('Paste CSS to tidy or shrink', 16); input.value = s.text;
    const o = out(), stat = h('span', 'muted small tl-stat');
    const indSeg = seg([['2', '2 spaces'], ['4', '4 spaces'], ['tab', 'Tab']], s.ind, (v) => { s.ind = v; run(); }, 'Indent');
    const run = () => {
      s.text = input.value; save(s); indSeg.hidden = s.mode !== 'format'; stat.textContent = '';
      if (!s.text.trim()) return o.empty('The tidy CSS appears here as you type.');
      const r = s.mode === 'min' ? cssMinify(s.text) : cssFormat(s.text, s.ind === 'tab' ? '\t' : ' '.repeat(+s.ind));
      o.set(r); stat.textContent = s.mode === 'min' ? sizeStat(s.text, r) : `${r.trimEnd().split('\n').length} lines`;
    };
    input.addEventListener('input', debounce(run));
    root.append(
      bar(seg([['format', 'Format'], ['min', 'Minify']], s.mode, (v) => { s.mode = v; run(); }, 'Mode'), indSeg, grow(),
        example(() => { input.value = EXAMPLE_CSS; run(); }), button('Clear', () => { input.value = ''; run(); input.focus(); })),
      h('div', 'tl-two', box('CSS', input), box('Result', o.el, stat, copyBtn(() => o.text))),
    );
    run();
  },

  html() {
    const s = { text: '', mode: 'format', ind: '2', ...saved };
    const input = area('Paste HTML to tidy or shrink. It is only read, never run.', 16); input.value = s.text;
    const o = out(), stat = h('span', 'muted small tl-stat');
    const indSeg = seg([['2', '2 spaces'], ['4', '4 spaces'], ['tab', 'Tab']], s.ind, (v) => { s.ind = v; run(); }, 'Indent');
    const run = () => {
      s.text = input.value; save(s); indSeg.hidden = s.mode !== 'format'; stat.textContent = '';
      if (!s.text.trim()) return o.empty('The tidy HTML appears here as you type.');
      const r = s.mode === 'min' ? htmlMinify(s.text) : htmlFormat(s.text, s.ind === 'tab' ? '\t' : ' '.repeat(+s.ind));
      o.set(r); stat.textContent = s.mode === 'min' ? sizeStat(s.text, r) : `${r.trimEnd().split('\n').length} lines`;
    };
    input.addEventListener('input', debounce(run));
    root.append(
      bar(seg([['format', 'Format'], ['min', 'Minify']], s.mode, (v) => { s.mode = v; run(); }, 'Mode'), indSeg, grow(),
        example(() => { input.value = EXAMPLE_HTML; run(); }), button('Clear', () => { input.value = ''; run(); input.focus(); })),
      h('div', 'tl-two', box('HTML', input), box('Result', o.el, stat, copyBtn(() => o.text))),
    );
    run();
  },

  'html-jsx'() {
    const s = { text: '', comp: false, name: 'MyComponent', ...saved };
    const input = area('Paste HTML or SVG', 16); input.value = s.text;
    const o = out(), notes = h('div', 'tl-notes');
    const [name, nameWrap] = fieldIn('Name', s.name, 'hj-name');
    const run = () => {
      s.text = input.value; s.name = name.value; save(s); notes.replaceChildren(); nameWrap.hidden = !s.comp;
      if (!s.text.trim()) return o.empty('The JSX appears here as you type.');
      const r = htmlToJsx(s.text, { component: s.comp ? s.name || 'MyComponent' : '', props: s.comp });
      o.set(r.jsx);
      notes.append(...r.notes.map((n) => h('p', 'tl-note tl-after tl-info', n)));
    };
    input.addEventListener('input', debounce(run)); name.addEventListener('input', debounce(run));
    root.append(
      bar(check('As a component', s.comp, (v) => { s.comp = v; run(); }), nameWrap, grow(),
        example(() => { input.value = EXAMPLE_HTML_JSX; run(); }), button('Clear', () => { input.value = ''; run(); input.focus(); })),
      h('div', 'tl-two', box('HTML', input), box('JSX', h('div', 'tl-stack', o.el, notes), copyBtn(() => o.text))),
    );
    run();
  },

  svg() {
    const s = { text: '', prec: '2', as: 'svg', ...saved };
    const input = area('Paste an SVG, or open or drop a file', 14); input.value = s.text;
    const o = out(), stat = h('span', 'muted small tl-stat'), prev = h('div', 'sv-prev'), info = h('p', 'muted small sv-info');
    let best = '';
    const run = () => {
      s.text = input.value; save(s); stat.textContent = ''; info.textContent = ''; best = '';
      if (!s.text.trim()) { prev.replaceChildren(emptyNote('The picture appears here.')); return o.empty('The smaller SVG appears here as you type.'); }
      const r = svgOptimize(s.text, +s.prec);
      if (r.error) { prev.replaceChildren(); return o.error(r.error); }
      best = r.svg;
      const uri = svgDataUri(r.svg);
      o.set({ svg: r.svg, uri, css: `background-image: url("${uri}");`, jsx: htmlToJsx(r.svg, { component: 'Icon', props: true }).jsx }[s.as]);
      stat.textContent = sizeStat(s.text, r.svg);
      const m = r.removed, gone = [[m.comments, 'comment'], [m.editor, 'editor leftover'], [m.ids, 'unused id'], [m.scripts, 'script'], [m.handlers, 'event handler']]
        .filter(([n]) => n).map(([n, w]) => `${n} ${w}${pl(n)}`);
      info.textContent = gone.length ? 'Removed: ' + gone.join(', ') + '.' : 'Nothing to remove; numbers were rounded.';
      const pic = svgPreview(r.svg);
      prev.replaceChildren(pic || emptyNote('This SVG cannot be shown.'));
    };
    input.addEventListener('input', debounce(run, 200));
    const file = fileBtn(input, (f) => { if (f.size > 5e6) return toast('That file is over 5 MB.'); f.text().then((t) => { input.value = t; run(); }); });
    root.append(
      bar(seg([['1', '1 decimal'], ['2', '2 decimals'], ['3', '3 decimals']], s.prec, (v) => { s.prec = v; run(); }, 'Precision'), grow(),
        file, example(() => { input.value = EXAMPLE_SVG; run(); }), button('Clear', () => { input.value = ''; run(); input.focus(); })),
      h('div', 'tl-two', box('SVG', input),
        box('Picture', h('div', 'sv-view', prev, info), button('Download', () => (best ? saveFile(new Blob([best], { type: 'image/svg+xml' }), 'optimized.svg') : toast('Nothing to download yet.')), 'ghost sm'))),
      box('Result', h('div', 'tl-stack tl-padb', bar(seg([['svg', 'SVG'], ['uri', 'Data URI'], ['css', 'CSS'], ['jsx', 'React']], s.as, (v) => { s.as = v; run(); }, 'Copy as')), o.el), stat, copyBtn(() => o.text)),
    );
    run();
  },

  gradient() {
    const s = { mode: 'gradient', type: 'linear', angle: 135, stops: [{ color: '#34c77b', at: 0 }, { color: '#2563eb', at: 100 }],
      layers: [{ x: 0, y: 12, blur: 32, spread: -8, color: '#000000', a: 0.35, inset: false }], ...saved };
    const stage = h('div', 'gs-stage'), card = h('div', 'gs-card'), o = out(), ctl = h('div', 'gs-ctl');
    stage.append(card);
    const rng = (label, v, min, max, on) => {
      const i = h('input', 'gs-range'); Object.assign(i, { type: 'range', min, max, value: v });
      const val = h('span', 'gs-val', String(v));
      i.setAttribute('aria-label', label);
      i.addEventListener('input', () => { val.textContent = i.value; on(+i.value); });
      return h('label', 'gs-rng', h('span', 'gs-lbl', label), i, val);
    };
    const col = (v, on) => { const c = h('input', 'gs-color'); c.type = 'color'; c.value = v; c.setAttribute('aria-label', 'Colour'); c.addEventListener('input', () => on(c.value)); return c; };
    const css = () => (s.mode === 'gradient' ? `background: ${cssGradient(s)};` : `box-shadow: ${cssShadow(s.layers.map((l) => ({ ...l, color: hexAlpha(l.color, l.a) })))};`);
    const paint = () => {
      save(s);
      stage.classList.toggle('gs-shadow', s.mode === 'shadow');
      if (s.mode === 'gradient') { stage.style.background = cssGradient(s); card.style.boxShadow = ''; } else { stage.style.background = ''; card.style.boxShadow = cssShadow(s.layers.map((l) => ({ ...l, color: hexAlpha(l.color, l.a) }))); }
      o.set(css());
    };
    const build = () => {
      ctl.replaceChildren();
      if (s.mode === 'gradient') {
        ctl.append(h('div', 'diff-bar tl-bar gs-row', seg([['linear', 'Linear'], ['radial', 'Radial'], ['conic', 'Conic']], s.type, (v) => { s.type = v; build(); }, 'Type'),
          s.type === 'radial' ? null : rng('Angle', s.angle, 0, 360, (v) => { s.angle = v; paint(); })));
        s.stops.forEach((st, n) => ctl.append(h('div', 'diff-bar tl-bar gs-row', col(st.color, (v) => { st.color = v; paint(); }), rng('At %', st.at, 0, 100, (v) => { st.at = v; paint(); }),
          s.stops.length > 2 ? button('Remove', () => { s.stops.splice(n, 1); build(); }, 'ghost sm') : null)));
        ctl.append(h('div', 'diff-bar tl-bar gs-row', s.stops.length < 6 ? button('Add colour', () => { s.stops.push({ color: randHex(), at: 50 }); build(); }, 'ghost sm') : null,
          button('Surprise me', () => { s.angle = Math.floor(Math.random() * 360); s.stops = [{ color: randHex(), at: 0 }, { color: randHex(), at: 100 }]; build(); }, 'ghost sm')));
      } else {
        s.layers.forEach((l, n) => ctl.append(h('div', 'diff-bar tl-bar gs-row gs-layer',
          rng('X', l.x, -60, 60, (v) => { l.x = v; paint(); }), rng('Y', l.y, -60, 60, (v) => { l.y = v; paint(); }),
          rng('Blur', l.blur, 0, 120, (v) => { l.blur = v; paint(); }), rng('Spread', l.spread, -40, 40, (v) => { l.spread = v; paint(); }),
          col(l.color, (v) => { l.color = v; paint(); }), rng('Opacity %', Math.round(l.a * 100), 0, 100, (v) => { l.a = v / 100; paint(); }),
          check('Inset', l.inset, (v) => { l.inset = v; paint(); }), s.layers.length > 1 ? button('Remove', () => { s.layers.splice(n, 1); build(); }, 'ghost sm') : null)));
        ctl.append(h('div', 'diff-bar tl-bar gs-row', s.layers.length < 4 ? button('Add layer', () => { s.layers.push({ x: 0, y: 2, blur: 6, spread: 0, color: '#000000', a: 0.2, inset: false }); build(); }, 'ghost sm') : null,
          ...Object.entries(SHADOW_PRESETS).map(([k, v]) => button(k, () => { s.layers = v.map((x) => ({ ...x })); build(); }, 'ghost sm'))));
      }
      paint();
    };
    root.append(
      bar(seg([['gradient', 'Gradient'], ['shadow', 'Shadow']], s.mode, (v) => { s.mode = v; build(); }, 'Make')),
      h('div', 'tl-two', box('Preview', stage), box('Controls', ctl)),
      box('CSS', h('div', 'tl-padb', o.el), copyBtn(() => o.text)),
    );
    build();
  },

  gitignore() {
    const s = { keys: ['node', 'env', 'macos', 'vscode'], ...saved };
    const o = out(), stat = h('span', 'muted small tl-stat'), pick = h('div', 'gi-pick tl-padb');
    const run = () => {
      save(s);
      const t = gitignoreBuild(Object.keys(GITIGNORE).filter((k) => s.keys.includes(k)));
      if (!t) { stat.textContent = ''; return o.empty('Pick what your project uses.'); }
      o.set(t); stat.textContent = `${t.split('\n').filter((l) => l && !l.startsWith('#')).length} rules`;
    };
    for (const [g, label] of [['lang', 'Languages'], ['fw', 'Frameworks and tools'], ['os', 'Systems'], ['editor', 'Editors']]) {
      pick.append(h('p', 'gi-h', label), h('div', 'gi-chips', ...Object.entries(GITIGNORE).filter(([, v]) => v[1] === g).map(([k, v]) => {
        const b = button(v[0], () => { s.keys = s.keys.includes(k) ? s.keys.filter((x) => x !== k) : [...s.keys, k]; b.classList.toggle('on'); b.setAttribute('aria-pressed', s.keys.includes(k)); run(); }, 'ghost sm gi-chip');
        b.classList.toggle('on', s.keys.includes(k)); b.setAttribute('aria-pressed', s.keys.includes(k));
        return b;
      })));
    }
    root.append(
      h('div', 'tl-two', box('Your project', pick, button('Clear', () => { s.keys = []; pick.querySelectorAll('.gi-chip').forEach((b) => { b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); }); run(); }, 'ghost sm')),
        box('.gitignore', o.el, stat, button('Download', () => (o.text ? saveFile(new Blob([o.text], { type: 'text/plain' }), '.gitignore') : toast('Nothing to download yet.')), 'ghost sm'), copyBtn(() => o.text))),
    );
    run();
  },

  totp() {
    // The secret is never saved, shared or put in the address: only the settings are kept.
    const s = { digits: '6', period: '30', algo: 'SHA-1', issuer: '', account: '', ...saved };
    const sec = h('input', 'tl-field tl-mono'); Object.assign(sec, { type: 'password', placeholder: 'Base32 secret or otpauth:// link', spellcheck: false, autocomplete: 'off' });
    sec.setAttribute('aria-label', 'Secret');
    const [iss, issWrap] = fieldIn('Issuer', s.issuer, 'tp-f'), [acc, accWrap] = fieldIn('Account', s.account, 'tp-f');
    const code = h('div', 'tp-code', '––– –––'), ring = h('div', 'tp-bar', h('i')), near = h('p', 'muted small tp-near'), err = h('p', 'tl-err');
    const [chk, chkWrap] = fieldIn('Check a code', '', 'tp-chk'), verdict = h('span', 'small tp-ok');
    const cv = h('canvas', 'qr-canvas tp-qr'), uri = h('code', 'tp-uri');
    let key = null, last = -1;
    const fmt = (c) => (c.length === 6 ? c.slice(0, 3) + ' ' + c.slice(3) : c.slice(0, 4) + ' ' + c.slice(4));
    const setKey = () => {
      err.textContent = ''; key = null; last = -1;
      let v = sec.value.trim();
      if (v.startsWith('otpauth:')) {
        const p = otpauthParse(v);
        if (p.error) { err.textContent = p.error; return tick(); }
        Object.assign(s, { digits: String(p.digits), period: String(p.period), algo: p.algo }); iss.value = p.issuer; acc.value = p.account;
        segs.forEach((g) => g.remove()); segs = mkSegs(); setBar.prepend(...segs);
        v = p.secret;
      }
      s.issuer = iss.value; s.account = acc.value; save(s);
      if (!v) return tick();
      try { key = base32Decode(v); } catch (e) { err.textContent = e.message; return tick(); }
      const u = otpauthUri({ secret: v, issuer: s.issuer, account: s.account, digits: +s.digits, period: +s.period, algo: s.algo });
      uri.textContent = u;
      const q = qrEncode(u, 'M'); const mod = 4, n = q.size + 8; cv.width = cv.height = n * mod;
      const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#000';
      q.rows.forEach((r, y) => r.forEach((on, x) => { if (on) g.fillRect((x + 4) * mod, (y + 4) * mod, mod, mod); }));
      tick();
    };
    const tick = async () => {
      qrWrap.hidden = !key;
      if (!key) { code.textContent = '––– –––'; near.textContent = ''; ring.firstChild.style.width = '0'; verdict.textContent = ''; return; }
      const per = +s.period, now = Date.now() / 1000, c = Math.floor(now / per), left = per - (now % per);
      ring.firstChild.style.width = `${(left / per) * 100}%`;
      ring.classList.toggle('tp-low', left < 6);
      if (c === last) return;
      last = c;
      const [p, cur, nx] = await Promise.all([c - 1, c, c + 1].map((x) => hotp(key, x, +s.digits, s.algo)));
      code.textContent = fmt(cur); near.textContent = `Previous ${fmt(p)} · Next ${fmt(nx)}`;
      check1([p, cur, nx]);
    };
    let window3 = [];
    const check1 = (w) => {
      if (w) window3 = w;
      const v = chk.value.replace(/\s/g, '');
      verdict.className = 'small tp-ok';
      if (!v) { verdict.textContent = ''; return; }
      const i = window3.indexOf(v);
      verdict.textContent = i === 1 ? '✓ Matches now' : i === 0 ? '✓ Matches the previous step' : i === 2 ? '✓ Matches the next step' : '✗ No match';
      verdict.classList.add(i < 0 ? 'tp-bad' : 'tp-good');
    };
    const mkSegs = () => [seg([['6', '6 digits'], ['8', '8 digits']], s.digits, (v) => { s.digits = v; setKey(); }, 'Digits'),
      seg([['30', '30 s'], ['60', '60 s']], s.period, (v) => { s.period = v; setKey(); }, 'Period'),
      seg([['SHA-1', 'SHA-1'], ['SHA-256', 'SHA-256'], ['SHA-512', 'SHA-512']], s.algo, (v) => { s.algo = v; setKey(); }, 'Algorithm')];
    let segs = mkSegs();
    const setBar = bar(...segs);
    const show = check('Show', false, (v) => { sec.type = v ? 'text' : 'password'; });
    const qrWrap = h('div', 'tp-qrwrap tl-padb', cv, h('div', 'tp-qrtext', h('p', 'muted small', 'Scan with an authenticator app to test your setup.'), uri, copyBtn(() => uri.textContent)));
    sec.addEventListener('input', debounce(setKey, 200)); iss.addEventListener('input', debounce(setKey, 300)); acc.addEventListener('input', debounce(setKey, 300));
    chk.addEventListener('input', () => check1());
    root.append(
      setBar,
      h('div', 'tl-two',
        box('Secret', h('div', 'tl-stack tp-in', sec, err, h('div', 'diff-bar tl-bar tp-row', issWrap, accWrap),
          h('p', 'tl-note tl-after tl-info', 'The secret stays on this page: it is never saved or sent. Use test secrets, not your real 2FA keys.')),
          show, button('New secret', () => { sec.value = base32Encode(crypto.getRandomValues(new Uint8Array(20))); setKey(); }, 'ghost sm'),
          button('Clear', () => { sec.value = ''; chk.value = ''; setKey(); sec.focus(); }, 'ghost sm')),
        box('Code', h('div', 'tp-out', code, ring, near, h('div', 'diff-bar tl-bar tp-row', chkWrap, verdict)), copyBtn(() => code.textContent.replace(/\s/g, '').replace(/–/g, '')))),
      box('QR code', qrWrap),
    );
    setKey();
    setInterval(tick, 250);
  },

  encrypt() {
    // No text, password or result is ever saved, shared or put in the address: only the mode is kept.
    const s = { mode: 'enc', ...saved };
    delete s.text;
    const input = area('', 12), pw = h('input', 'tl-field tl-mono'), o = out(), stat = h('span', 'muted small tl-stat'), warn = h('p', 'tl-note tl-after');
    Object.assign(pw, { type: 'password', placeholder: 'Password', autocomplete: 'new-password', spellcheck: false });
    pw.setAttribute('aria-label', 'Password');
    let job = 0;
    const run = async () => {
      save({ mode: s.mode });
      input.placeholder = s.mode === 'enc' ? 'Type or paste the text to lock' : 'Paste text that was encrypted here';
      warn.textContent = pw.value && pw.value.length < 12 && s.mode === 'enc' ? 'Short passwords can be guessed. Use 12 or more characters, or a passphrase.' : '';
      warn.className = 'tl-note tl-after tl-warn'; warn.hidden = !warn.textContent;
      const t = input.value, p = pw.value, my = ++job; stat.textContent = '';
      if (!t.trim()) return o.empty(s.mode === 'enc' ? 'The encrypted text appears here.' : 'The original text appears here.');
      if (!p) return o.empty('Type the password.');
      stat.textContent = 'Working…';
      try {
        const r = s.mode === 'enc' ? await aesEncrypt(t, p) : await aesDecrypt(t, p);
        if (my !== job) return;
        o.set(r); stat.textContent = s.mode === 'enc' ? 'AES-256-GCM · new each time' : 'Unlocked';
      } catch (e) { if (my === job) { stat.textContent = ''; o.error(e.message); } }
    };
    const show = check('Show', false, (v) => { pw.type = v ? 'text' : 'password'; });
    input.addEventListener('input', debounce(run, 400)); pw.addEventListener('input', debounce(run, 400));
    root.append(
      bar(seg([['enc', 'Encrypt'], ['dec', 'Decrypt']], s.mode, (v) => { s.mode = v; if (o.text) input.value = o.text; run(); }, 'Mode'), grow(),
        button('Clear', () => { input.value = ''; pw.value = ''; run(); input.focus(); })),
      h('div', 'tl-two',
        box('Text', h('div', 'tl-stack', input, h('div', 'diff-bar tl-bar en-pw', pw, show), warn)),
        box('Result', h('div', 'tl-stack tl-padb', o.el, h('p', 'tl-note tl-after tl-info', 'Encrypted on this device. Nothing is saved or sent. Without the password the text cannot be recovered.')), stat, copyBtn(() => o.text))),
    );
    run();
  },

  js() {
    const s = { text: '', mode: 'format', ind: '2', ...saved };
    const input = area('Paste JavaScript or TypeScript to tidy or shrink. It is only read, never run.', 16); input.value = s.text;
    const o = out('javascript'), stat = h('span', 'muted small tl-stat');
    const indSeg = seg([['2', '2 spaces'], ['4', '4 spaces'], ['tab', 'Tab']], s.ind, (v) => { s.ind = v; run(); }, 'Indent');
    const run = () => {
      s.text = input.value; save(s); indSeg.hidden = s.mode !== 'format'; stat.textContent = '';
      if (!s.text.trim()) return o.empty('The tidy code appears here as you type.');
      try {
        const r = s.mode === 'min' ? jsMinify(s.text) : jsFormat(s.text, s.ind === 'tab' ? '\t' : ' '.repeat(+s.ind));
        o.set(r, r.length > 2e5);
        stat.textContent = s.mode === 'min' ? sizeStat(s.text, r) : `${r.split('\n').length} lines`;
      } catch (e) { o.error(e.message, e.line ? button(`Go to line ${e.line}`, () => goLine(input, e.line), 'ghost sm tl-lineno') : ''); }
    };
    input.addEventListener('input', debounce(run, 200));
    root.append(
      bar(seg([['format', 'Format'], ['min', 'Minify']], s.mode, (v) => { s.mode = v; run(); }, 'Mode'), indSeg, grow(),
        example(() => { input.value = EXAMPLE_JS; run(); }), button('Clear', () => { input.value = ''; run(); input.focus(); })),
      h('div', 'tl-two', box('Code', input), box('Result', o.el, stat, copyBtn(() => o.text))),
    );
    run();
  },

  lorem() {
    const s = { count: 3, unit: 'paragraphs', classic: true, html: false, ...saved };
    const count = h('input', 'tl-field tl-num'); Object.assign(count, { type: 'number', min: 1, max: 500, value: s.count });
    count.setAttribute('aria-label', 'How many');
    const o = out(), stat = h('span', 'muted small tl-stat');
    const run = () => {
      s.count = Math.min(500, Math.max(1, Math.round(+count.value) || 1)); save(s);
      const t = loremIpsum({ count: s.count, unit: s.unit, classic: s.classic, html: s.html });
      o.set(t);
      const plain = t.replace(/<[^>]+>/g, '');
      stat.textContent = `${plain.split(/\s+/).filter(Boolean).length} words · ${plain.length} characters`;
    };
    count.addEventListener('input', debounce(run, 250));
    root.append(
      bar(h('label', 'tl-field-wrap', h('span', 'tl-box-title', 'How many'), count),
        seg([['paragraphs', 'Paragraphs'], ['sentences', 'Sentences'], ['words', 'Words'], ['list', 'List items']], s.unit, (v) => { s.unit = v; run(); }, 'Unit'),
        check('Start with “Lorem ipsum”', s.classic, (v) => { s.classic = v; run(); }), check('HTML tags', s.html, (v) => { s.html = v; run(); }), grow(),
        button('New text', run, 'primary sm')),
      box('Placeholder text', o.el, stat, copyBtn(() => o.text)),
    );
    run();
  },

  slug() {
    const s = { text: '', sep: '-', lower: true, max: '', and: true, ...saved };
    const input = area('Type a title, or several: one per line', 10); input.value = s.text;
    const [mx, mxWrap] = fieldIn('Max length', s.max, 'sl-max'); mx.inputMode = 'numeric';
    const o = out(), stat = h('span', 'muted small tl-stat');
    const run = () => {
      s.text = input.value; s.max = mx.value.replace(/\D/g, ''); save(s); stat.textContent = '';
      if (!s.text.trim()) return o.empty('The URL-safe slug appears here as you type.');
      const opt = { sep: s.sep, lower: s.lower, max: +s.max || 0, and: s.and ? 'and' : '' };
      const list = s.text.split('\n').map((l) => (l.trim() ? slugify(l, opt) : ''));
      o.set(list.join('\n'));
      const n = list.filter(Boolean).length;
      stat.textContent = n > 1 ? `${n} slugs` : `${list.join('').length} characters`;
    };
    input.addEventListener('input', debounce(run)); mx.addEventListener('input', debounce(run));
    root.append(
      bar(seg([['-', 'a-b'], ['_', 'a_b'], ['.', 'a.b']], s.sep, (v) => { s.sep = v; run(); }, 'Separator'),
        check('Lowercase', s.lower, (v) => { s.lower = v; run(); }), check('& → and', s.and, (v) => { s.and = v; run(); }), mxWrap, grow(),
        example(() => { input.value = 'Héllo Wörld: 10 Tips & Tricks for 2026!\nCafé Crème — Straße'; run(); }), button('Clear', () => { input.value = ''; run(); input.focus(); })),
      h('div', 'tl-two', box('Titles', input), box('Slugs', o.el, stat, copyBtn(() => o.text))),
    );
    run();
  },

  meta() {
    const KEYS = ['title', 'desc', 'url', 'image', 'imageAlt', 'site', 'twitter', 'theme', 'locale', 'type'];
    const s = { title: '', desc: '', url: '', image: '', imageAlt: '', site: '', twitter: '', theme: '', locale: '', type: 'website', ...saved };
    const f = {}, form = h('div', 'mt-form');
    const count = (k, max) => { const c = h('span', 'mt-count'); f[k].addEventListener('input', () => upd()); const upd = () => { const n = [...f[k].value].length; c.textContent = `${n}/${max}`; c.classList.toggle('mt-over', n > max); }; upd(); return c; };
    const field = (k, label, ph, wide) => {
      const i = k === 'desc' ? area(ph, 3) : h('input', 'tl-field'); if (k !== 'desc') Object.assign(i, { type: 'text', placeholder: ph, spellcheck: false });
      i.value = s[k]; i.setAttribute('aria-label', label); f[k] = i;
      const w = h('label', 'mt-f' + (wide ? ' mt-wide' : ''), h('span', 'tl-box-title', label), i);
      form.append(w); return w;
    };
    field('title', 'Title', 'Page title', true); field('desc', 'Description', 'One or two sentences about the page', true);
    field('url', 'Page URL', 'https://example.com/page'); field('image', 'Image URL', 'https://example.com/card.png');
    field('imageAlt', 'Image alt text', 'What the image shows'); field('site', 'Site name', 'Example');
    field('twitter', 'X / Twitter handle', '@example'); field('theme', 'Theme colour', '#34c77b');
    field('locale', 'Locale', 'en_US'); field('type', 'Type', 'website or article');
    form.querySelector('.mt-f').append(count('title', 60)); form.querySelectorAll('.mt-f')[1].append(count('desc', 160));
    const o = out(), notes = h('div', 'tl-notes'), prev = h('div', 'mt-prev');
    const host = (u) => { try { return new URL(u).host; } catch { return 'example.com'; } };
    const cut = (t, n) => ([...t].length > n ? [...t].slice(0, n - 1).join('') + '…' : t);
    const run = () => {
      for (const k of KEYS) s[k] = f[k].value.trim();
      save(s);
      o.set(metaTags(s));
      notes.replaceChildren(...metaCheck(s).map((x) => h('p', `tl-note tl-after tl-${x.level}`, x.msg)));
      const d = host(s.url);
      prev.replaceChildren(
        h('p', 'tl-box-title', 'Search result'),
        h('div', 'mt-serp', h('span', 'mt-serp-site', s.site || d), h('span', 'mt-serp-url', s.url || 'https://' + d), h('b', 'mt-serp-title', cut(s.title || 'Your page title', 60)), h('span', 'mt-serp-desc', cut(s.desc || 'Your description appears here.', 160))),
        h('p', 'tl-box-title', 'Shared link'),
        h('div', 'mt-card', h('div', 'mt-card-img' + (s.image ? ' on' : ''), s.image ? `Image from ${host(s.image)}` : 'No image: small card'), h('div', 'mt-card-body', h('span', 'mt-card-site', d.toUpperCase()), h('b', '', cut(s.title || 'Your page title', 70)), h('span', '', cut(s.desc, 110)))),
      );
    };
    form.addEventListener('input', debounce(run, 200));
    const src = area('Paste a page’s HTML, or just its <head>', 5);
    const read = () => { const r = metaRead(src.value); for (const k of KEYS) f[k].value = r[k] || ''; f.title.dispatchEvent(new Event('input')); f.desc.dispatchEvent(new Event('input')); run(); };
    root.append(
      bar(grow(), example(() => { src.value = EXAMPLE_META; read(); }), button('Clear', () => { for (const k of KEYS) f[k].value = k === 'type' ? 'website' : ''; f.title.dispatchEvent(new Event('input')); f.desc.dispatchEvent(new Event('input')); run(); f.title.focus(); })),
      h('div', 'tl-two', box('Page', form), box('Preview', h('div', 'tl-stack', prev, notes))),
      box('Tags for <head>', o.el, copyBtn(() => o.text)),
      fold('Read from HTML', h('div', 'tl-stack tl-padb', src), button('Read tags', () => { read(); toast('Tags read from the HTML.'); }, 'ghost sm')),
    );
    run();
  },

  csp() {
    const s = { text: '', as: 'header', ...saved };
    const input = area('Paste a Content-Security-Policy header, a <meta> tag or just the policy', 9); input.value = s.text;
    const found = h('div', 'tl-notes'), stat = h('span', 'muted small tl-stat'), dirs = h('div'), o = out();
    const run = () => {
      s.text = input.value; save(s); stat.textContent = '';
      if (!s.text.trim()) { found.replaceChildren(emptyNote('Findings appear here as you type.')); dirs.replaceChildren(); return o.empty('The policy, ready for your server.'); }
      const r = cspCheck(s.text);
      if (!r.directives.length) { found.replaceChildren(h('p', 'tl-err', 'No directives found. A policy looks like: default-src \'self\'; img-src *')); dirs.replaceChildren(); return o.empty(''); }
      const n = (l) => r.findings.filter((x) => x.level === l).length, bad = n('bad'), warn = n('warn');
      stat.textContent = [bad && `${bad} problem${pl(bad)}`, warn && `${warn} warning${pl(warn)}`, n('info') && `${n('info')} tip${pl(n('info'))}`].filter(Boolean).join(' · ') || 'Looks solid';
      found.replaceChildren(...(r.findings.length ? r.findings.map((x) => h('p', `tl-note tl-after tl-${x.level}`, x.directive ? h('code', 'cs-dir', x.directive) : '', ' ' + x.msg))
        : [h('p', 'tl-note tl-after tl-ok', 'No problems found. Test it with Content-Security-Policy-Report-Only before you enforce it.')]));
      dirs.replaceChildren(rows(r.directives.filter((d) => !d.dup).map((d) => [d.name, d.values.join(' ') || '(no values)'])));
      o.set(cspAs(s.text, s.as));
    };
    input.addEventListener('input', debounce(run, 200));
    const preset = (k, label) => button(label, () => { input.value = CSP_PRESETS[k]; run(); }, 'ghost sm');
    root.append(
      bar(h('span', 'tl-box-title', 'Start from'), preset('strict', 'Strict'), preset('static', 'Static site'), preset('api', 'API'), grow(),
        example(() => { input.value = EXAMPLE_CSP; run(); }), button('Clear', () => { input.value = ''; run(); input.focus(); })),
      h('div', 'tl-two', box('Policy', input), box('Findings', found, stat)),
      h('div', 'tl-two', box('Directives', dirs),
        box('Write as', o.el, seg([['header', 'Header'], ['meta', '<meta>'], ['nginx', 'nginx'], ['apache', 'Apache'], ['lines', 'Lines']], s.as, (v) => { s.as = v; run(); }, 'Write as'), copyBtn(() => o.text))),
    );
    run();
  },

  'docker-run'() {
    const s = { text: '', ...saved };
    const input = area('Paste one or more docker run commands', 14); input.value = s.text;
    const o = out('yaml'), notes = h('div', 'tl-notes'), stat = h('span', 'muted small tl-stat');
    const run = () => {
      s.text = input.value; save(s); notes.replaceChildren(); stat.textContent = '';
      if (!s.text.trim()) return o.empty('The compose.yaml appears here as you type.');
      const r = dockerRunToCompose(s.text);
      if (r.error) return o.error(r.error);
      o.set(r.yaml); stat.textContent = `${r.count} service${pl(r.count)}`;
      notes.append(...r.notes.map((n) => h('p', 'tl-note tl-after tl-info', n)));
    };
    input.addEventListener('input', debounce(run, 200));
    root.append(
      bar(grow(), example(() => { input.value = EXAMPLE_DOCKER_RUN; run(); }), button('Clear', () => { input.value = ''; run(); input.focus(); })),
      h('div', 'tl-two', box('docker run', input),
        box('compose.yaml', h('div', 'tl-stack', o.el, notes), stat,
          button('Check in Compose Validator', () => (o.text ? openTool('docker-compose', { text: o.text }) : toast('Nothing to check yet.')), 'ghost sm'),
          button('Download', () => (o.text ? saveFile(new Blob([o.text], { type: 'text/yaml' }), 'compose.yaml') : toast('Nothing to download yet.')), 'ghost sm'), copyBtn(() => o.text))),
    );
    run();
  },

  easing() {
    const s = { p: [0.25, 0.1, 0.25, 1], dur: 700, ...saved };
    const NS = 'http://www.w3.org/2000/svg';
    const el = (tag, attrs, cls) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (cls) e.setAttribute('class', cls); return e; };
    // Plot: x 0..1 -> 30..230, y -0.4..1.4 -> 360..0 (room for overshoot).
    const X = (x) => 30 + x * 200, Y = (y) => 280 - y * 200;
    const svg = el('svg', { viewBox: '0 0 260 360', role: 'img', 'aria-label': 'Easing curve' }, 'ez-svg');
    const lin = el('line', { x1: X(0), y1: Y(0), x2: X(1), y2: Y(1) }, 'ez-lin'), curve = el('path', {}, 'ez-curve');
    const arms = [el('line', {}, 'ez-arm'), el('line', {}, 'ez-arm')];
    const knobs = [0, 1].map((n) => { const c = el('circle', { r: 9, tabindex: 0, role: 'slider', 'aria-label': `Handle ${n + 1}` }, 'ez-h ez-h' + n); return c; });
    svg.append(el('rect', { x: X(0), y: Y(1), width: 200, height: 200 }, 'ez-box'), lin, ...arms, curve,
      el('circle', { cx: X(0), cy: Y(0), r: 4 }, 'ez-end'), el('circle', { cx: X(1), cy: Y(1), r: 4 }, 'ez-end'), ...knobs);
    const value = h('code', 'ez-val'), outRows = h('div');
    const [paste, pasteWrap] = fieldIn('Paste', '', 'ez-paste'); paste.placeholder = 'cubic-bezier(…) or ease-in-out';
    const dot = h('i', 'ez-dot'), ldot = h('i', 'ez-dot ez-ldot'), track = h('div', 'ez-track', dot), card = h('div', 'ez-card', h('b', '', 'Hello'), h('span', 'muted small', 'enters with your curve'));
    const lane = (label, tr) => h('div', 'ez-lane', h('span', 'muted small', label), tr);
    const durVal = h('span', 'gs-val', `${s.dur} ms`), dur = h('input', 'gs-range'); Object.assign(dur, { type: 'range', min: 100, max: 3000, step: 50, value: s.dur });
    dur.setAttribute('aria-label', 'Duration');
    const play = () => {
      const w = Math.max(0, track.clientWidth - 22), kf = [{ transform: 'translateX(0)' }, { transform: `translateX(${w}px)` }];
      dot.animate(kf, { duration: s.dur, easing: bezierCss(s.p), fill: 'forwards' });
      ldot.animate(kf, { duration: s.dur, easing: 'linear', fill: 'forwards' });
      card.animate([{ transform: 'translateY(56px) scale(.9)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: s.dur, easing: bezierCss(s.p), fill: 'both' });
    };
    const replay = debounce(play, 350);
    const draw = (again = true) => {
      const [a, b, c, d] = s.p; save(s);
      curve.setAttribute('d', `M${X(0)},${Y(0)} C${X(a)},${Y(b)} ${X(c)},${Y(d)} ${X(1)},${Y(1)}`);
      [[a, b, 0, 0], [c, d, 1, 1]].forEach(([x, y, x0, y0], n) => {
        Object.entries({ x1: X(x0), y1: Y(y0), x2: X(x), y2: Y(y) }).forEach(([k, v]) => arms[n].setAttribute(k, v));
        knobs[n].setAttribute('cx', X(x)); knobs[n].setAttribute('cy', Y(y)); knobs[n].setAttribute('aria-valuetext', `${x}, ${y}`);
      });
      const css = bezierCss(s.p);
      value.textContent = css;
      outRows.replaceChildren(rows([['CSS value', css], ['Transition', `transition: transform ${s.dur}ms ${css};`], ['Animation', `animation-timing-function: ${css};`], ['Tailwind', `ease-[${css.replace(/\s/g, '')}]`]]));
      for (const b of presetBar.children) b.setAttribute('aria-pressed', String(b.dataset.p === s.p.join()));
      if (again) replay();
    };
    const r2 = (v) => Math.round(v * 100) / 100;
    const setKnob = (n, x, y) => { s.p[n * 2] = r2(Math.min(1, Math.max(0, x))); s.p[n * 2 + 1] = r2(Math.min(1.4, Math.max(-0.4, y))); draw(); };
    knobs.forEach((k, n) => {
      k.addEventListener('pointerdown', (e) => { e.preventDefault(); k.setPointerCapture(e.pointerId); k.classList.add('on'); });
      k.addEventListener('pointermove', (e) => {
        if (!k.hasPointerCapture(e.pointerId)) return;
        const r = svg.getBoundingClientRect(), sx = 260 / r.width, sy = 360 / r.height;
        setKnob(n, ((e.clientX - r.left) * sx - 30) / 200, (280 - (e.clientY - r.top) * sy) / 200);
      });
      k.addEventListener('pointerup', () => k.classList.remove('on'));
      k.addEventListener('keydown', (e) => {
        const st = e.shiftKey ? 0.1 : 0.01, mv = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, st], ArrowDown: [0, -st] }[e.key];
        if (!mv) return;
        e.preventDefault(); setKnob(n, s.p[n * 2] + mv[0], s.p[n * 2 + 1] + mv[1]);
      });
    });
    const mini = (p) => {
      const m = el('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, 'ez-mini');
      m.append(el('path', { d: `M3,21 C${3 + p[0] * 18},${21 - p[1] * 18} ${3 + p[2] * 18},${21 - p[3] * 18} 21,3` }));
      return m;
    };
    const PRESETS = [...Object.entries(EASE_KEYWORDS), ['snappy', [0.2, 0.9, 0.1, 1]], ['gentle', [0.45, 0, 0.2, 1]], ['overshoot', [0.34, 1.56, 0.64, 1]], ['anticipate', [0.6, -0.28, 0.74, 0.05]]];
    const presetBar = h('div', 'ez-presets');
    for (const [name, p] of PRESETS) {
      const b = button('', () => { s.p = [...p]; draw(); }, 'ghost sm ez-pre'); b.dataset.p = p.join(); b.append(mini(p), name); presetBar.append(b);
    }
    paste.addEventListener('input', debounce(() => { const p = bezierParse(paste.value); paste.classList.toggle('bad', !!paste.value.trim() && !p); if (p) { s.p = [...p]; draw(); } }, 250));
    dur.addEventListener('input', () => { s.dur = +dur.value; durVal.textContent = `${s.dur} ms`; draw(); });
    root.append(
      bar(presetBar),
      h('div', 'tl-two',
        box('Curve', h('div', 'ez-plot', svg, h('p', 'muted small ez-hint', 'Drag the handles, or focus one and use the arrow keys (Shift for bigger steps).')), value),
        box('Preview', h('div', 'tl-stack ez-side', h('div', 'ez-stage', card), lane('Your curve', track), lane('Linear', h('div', 'ez-track', ldot)),
          h('label', 'gs-rng ez-dur', h('span', 'gs-lbl', 'Duration'), dur, durVal), pasteWrap), button('Play', play, 'primary sm'))),
      box('CSS', outRows),
    );
    draw(false);
    requestAnimationFrame(play);
  },

  favicon() {
    // The picture you open stays on this page; only the letter settings are kept.
    const s = { mode: 'letter', text: 'D', fg: '#ffffff', bg: '#34c77b', shape: 'round', font: 'sans', name: 'My site', ...saved };
    let bmp = null;
    const cvs = Object.fromEntries(FAVICON_SIZES.map((n) => { const c = h('canvas', 'fv-c'); c.width = c.height = n; return [n, c]; }));
    const grid = h('div', 'fv-grid', ...FAVICON_SIZES.map((n) => h('figure', 'fv-fig', cvs[n], h('figcaption', 'muted small', `${n}×${n}`))));
    const tabIcon = h('canvas', 'fv-tabicon'); tabIcon.width = tabIcon.height = 32;
    const tabName = h('span', 'fv-tabname');
    const tab = h('div', 'fv-tab', tabIcon, tabName, h('span', 'fv-x', '×'));
    const col = (v, label, on) => { const c = h('input', 'gs-color'); Object.assign(c, { type: 'color', value: v }); c.setAttribute('aria-label', label); c.addEventListener('input', () => on(c.value)); return h('label', 'fv-col', c, h('span', 'small', label)); };
    const [txt, txtWrap] = fieldIn('Letter or emoji', s.text, 'fv-txt'); txt.maxLength = 4;
    const [nm, nmWrap] = fieldIn('Site name', s.name, 'fv-nm');
    const fname = h('p', 'fv-file'), drop = h('div', 'fv-drop', fname, h('p', 'muted', 'Open or drop a square picture (PNG, SVG, JPG). 512×512 or larger looks best.'));
    const file = fileBtn(drop, async (f) => {
      if (f.size > 20e6) return toast('That file is over 20 MB.');
      try { bmp = await createImageBitmap(f); fname.textContent = f.name; paint(); } catch { toast('This picture cannot be read. Try PNG or JPG.'); }
    });
    const letterCtl = h('div', 'tl-stack fv-ctl', h('div', 'diff-bar tl-bar', txtWrap, col(s.fg, 'Text', (v) => { s.fg = v; paint(); }), col(s.bg, 'Background', (v) => { s.bg = v; paint(); })),
      h('div', 'diff-bar tl-bar', seg([['square', 'Square'], ['round', 'Rounded'], ['circle', 'Circle']], s.shape, (v) => { s.shape = v; paint(); }, 'Shape'),
        seg([['sans', 'Sans'], ['serif', 'Serif'], ['mono', 'Mono']], s.font, (v) => { s.font = v; paint(); }, 'Font')));
    const imgCtl = h('div', 'tl-stack fv-ctl', drop, h('div', 'diff-bar tl-bar', file));
    const FONTS = { sans: 'system-ui, sans-serif', serif: 'Georgia, serif', mono: 'ui-monospace, Menlo, monospace' };
    const drawOne = (c) => {
      const n = c.width, g = c.getContext('2d');
      g.clearRect(0, 0, n, n);
      if (s.mode === 'image') {
        if (!bmp) return;
        const k = Math.min(n / bmp.width, n / bmp.height), w = bmp.width * k, ht = bmp.height * k;
        g.imageSmoothingQuality = 'high'; g.drawImage(bmp, (n - w) / 2, (n - ht) / 2, w, ht);
        return;
      }
      g.fillStyle = s.bg; g.beginPath();
      if (s.shape === 'circle') g.arc(n / 2, n / 2, n / 2, 0, Math.PI * 2);
      else if (s.shape === 'round' && g.roundRect) g.roundRect(0, 0, n, n, n * 0.22);
      else g.rect(0, 0, n, n);
      g.fill();
      const t = [...s.text.trim()].slice(0, 2).join('') || ' ';
      g.fillStyle = s.fg; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.font = `700 ${Math.round(n * ([...t].length > 1 ? 0.46 : 0.62))}px ${FONTS[s.font]}`;
      const m = g.measureText(t);
      g.fillText(t, n / 2, n / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    };
    const o = out();
    const paint = () => {
      s.text = txt.value; s.name = nm.value; save(s);
      letterCtl.hidden = s.mode !== 'letter'; imgCtl.hidden = s.mode !== 'image';
      FAVICON_SIZES.forEach((n) => drawOne(cvs[n])); drawOne(tabIcon);
      tabName.textContent = s.name || 'My site';
      o.set(faviconHtml({ color: s.mode === 'letter' ? s.bg : '#ffffff' }));
    };
    txt.addEventListener('input', debounce(paint, 100)); nm.addEventListener('input', debounce(paint, 200));
    const png = (n) => new Promise((ok) => cvs[n].toBlob(async (b) => ok(new Uint8Array(await b.arrayBuffer())), 'image/png'));
    const zip = async () => {
      if (s.mode === 'image' && !bmp) return toast('Open a picture first.');
      const p = Object.fromEntries(await Promise.all(FAVICON_SIZES.map(async (n) => [n, await png(n)])));
      const color = s.mode === 'letter' ? s.bg : '#ffffff', enc = new TextEncoder();
      saveFile(zipStore([
        { name: 'favicon.ico', bytes: icoPack([16, 32, 48].map((n) => ({ size: n, bytes: p[n] }))) },
        { name: 'favicon-16x16.png', bytes: p[16] }, { name: 'favicon-32x32.png', bytes: p[32] },
        { name: 'apple-touch-icon.png', bytes: p[180] }, { name: 'icon-192.png', bytes: p[192] }, { name: 'icon-512.png', bytes: p[512] },
        { name: 'site.webmanifest', bytes: enc.encode(webManifest({ name: s.name || 'My site', color, bg: color })) },
        { name: 'head.html', bytes: enc.encode(o.text + '\n') },
      ]), 'favicons.zip');
    };
    root.append(
      bar(seg([['letter', 'Letter'], ['image', 'Picture']], s.mode, (v) => { s.mode = v; paint(); }, 'Make from'), nmWrap, grow(), button('Download all (.zip)', zip, 'primary sm')),
      h('div', 'tl-two', box('Design', h('div', 'tl-stack', letterCtl, imgCtl, tab)), box('Sizes', grid)),
      box('Paste into <head>', h('div', 'tl-stack', o.el, h('div', 'tl-notes', h('p', 'tl-note tl-after tl-info', 'Put the files from the .zip in your site’s root folder. The .ico holds 16, 32 and 48 px.'))), copyBtn(() => o.text)),
    );
    paint();
  },

  'text-encode'() {
    const s = { text: '', mode: 'enc', ...saved };
    const input = area('', 8); input.value = s.text;
    const res = h('div'), o = out(), stat = h('span', 'muted small tl-stat'), cb = copyBtn(() => o.text);
    const run = () => {
      s.text = input.value; save(s); stat.textContent = ''; cb.hidden = s.mode !== 'dec';
      input.placeholder = s.mode === 'enc' ? 'Type text to see it in every code at once' : 'Paste binary, hex, Morse, NATO, U+ code points, \\u escapes or Roman numerals';
      const t = s.text.length > 20000 ? s.text.slice(0, 20000) : s.text;
      if (s.text.length > 20000) stat.textContent = 'Showing the first 20,000 characters.';
      if (s.mode === 'enc') {
        if (!t) return res.replaceChildren(emptyNote('Every encoding appears here as you type.'));
        res.replaceChildren(rows(TEXT_CODES.map(([k, label, fn]) => { const v = fn(t); return [label, v || '', v ? '' : k === 'roman' ? 'Type a whole number from 1 to 3999.' : '']; })));
        return;
      }
      if (!t.trim()) { res.replaceChildren(o.el); return o.empty('The decoded text appears here.'); }
      const r = textDecode(t);
      res.replaceChildren(o.el);
      if (!r) return o.error('Not recognised. Try binary (01001000), hex (48 69), octal, decimal bytes, U+0048, \\u0048, Morse (.... ..), NATO words or Roman numerals. ROT13 decodes by encoding again.');
      o.set(r.text); stat.textContent = `Read as ${r.label}`;
    };
    input.addEventListener('input', debounce(run));
    root.append(
      bar(seg([['enc', 'Encode'], ['dec', 'Decode']], s.mode, (v) => { s.mode = v; run(); }, 'Mode'), grow(),
        example(() => { input.value = s.mode === 'enc' ? 'Hello, DevShire 👋' : '01001000 01101001 00100001'; run(); }), button('Clear', () => { input.value = ''; run(); input.focus(); })),
      h('div', 'tl-two', box('Text', input), box('Result', res, stat, cb)),
    );
    run();
  },

  har() {
    // The HAR often holds cookies and tokens: it is read here only, never saved, sent or put in the address.
    const s = { kind: 'all', q: '', err: false, ...saved };
    delete s.text;
    let raw = '', data = null, pickI = -1, showSecrets = false;
    const input = area('Open or drop a .har file, or paste its JSON', 7);
    const sum = h('div', 'tl-notes hr-sum'), list = h('div', 'hr-list'), stat = h('span', 'muted small tl-stat'), det = h('div', 'tl-padb');
    const [q, qWrap] = fieldIn('Filter', s.q, 'hr-q'); q.placeholder = 'URL contains…';
    const safe = h('p', 'tl-note tl-after tl-info', 'Read on this device only. Nothing is uploaded or saved.');
    const ms = (v) => (v >= 1000 ? (v / 1000).toFixed(2) + ' s' : Math.round(v) + ' ms');
    const SECRET = /^(authorization|proxy-authorization|cookie|set-cookie|x-api-key|api-key|x-auth-token|x-csrf-token|x-xsrf-token|x-amz-security-token|x-goog-api-key)$/i;
    const hdrs = (hs) => rows((hs || []).map((x) => [x.name, SECRET.test(x.name) && !showSecrets ? `•••• hidden (${x.value.length} characters)` : x.value]));
    const detail = () => {
      const e = data?.entries[pickI];
      if (!e) return det.replaceChildren(emptyNote('Click a request to see its headers and timings.'));
      const tm = Object.entries(e.timings).filter(([k, v]) => v > 0 && !k.startsWith('_') && k !== 'comment');
      det.replaceChildren(
        rows([['URL', e.url], ['Method', e.method], ['Status', `${e.status} ${e.statusText}`.trim()], ['Type', e.mime || '—'], ['Size', humanBytes(e.size)], ['Time', ms(e.time)]]),
        tm.length ? h('p', 'tl-box-title hr-h', 'Timings') : '', tm.length ? rows(tm.map(([k, v]) => [k, ms(v)])) : '',
        h('p', 'tl-box-title hr-h', 'Request headers'), hdrs(e.req.headers),
        h('p', 'tl-box-title hr-h', 'Response headers'), hdrs(e.res.headers),
      );
    };
    const table = () => {
      s.q = q.value; save({ kind: s.kind, q: s.q, err: s.err });
      if (!data) return;
      const needle = s.q.trim().toLowerCase();
      const rowsF = data.entries.filter((e) => (s.kind === 'all' || e.kind === s.kind) && (!s.err || e.status >= 400 || e.status === 0) && (!needle || e.url.toLowerCase().includes(needle)));
      const span = Math.max(1, data.end - data.start), shown = rowsF.slice(0, 2000);
      list.replaceChildren(h('div', 'hr-row hr-head', h('span', '', 'Status'), h('span', '', 'Method'), h('span', '', 'Name'), h('span', '', 'Type'), h('span', 'hr-num', 'Size'), h('span', 'hr-num', 'Time'), h('span', '', 'Waterfall')),
        ...shown.map((e) => {
          const w = h('i', 'hr-w-bar'); w.style.left = `${((e.t0 - data.start) / span) * 100}%`; w.style.width = `${Math.max(0.6, (e.time / span) * 100)}%`;
          const b = h('button', 'hr-row' + (e.i === pickI ? ' on' : '') + (e.status >= 400 || e.status === 0 ? ' hr-bad' : ''),
            h('span', 'hr-st', String(e.status || '—')), h('span', 'hr-m', e.method), h('span', 'hr-name', h('b', '', e.path.split('?')[0].split('/').pop() || e.path || '/'), h('span', 'muted', ' ' + e.host + e.path)),
            h('span', 'muted', e.kind), h('span', 'hr-num', humanBytes(e.size)), h('span', 'hr-num', ms(e.time)), h('span', 'hr-w', w));
          b.type = 'button'; b.title = e.url;
          b.addEventListener('click', () => { pickI = e.i; for (const x of list.querySelectorAll('.hr-row.on')) x.classList.remove('on'); b.classList.add('on'); detail(); });
          return b;
        }));
      stat.textContent = rowsF.length > shown.length ? `Showing 2,000 of ${rowsF.length}` : `${rowsF.length} of ${data.entries.length} requests`;
    };
    const load = () => {
      data = null; pickI = -1; list.replaceChildren(); stat.textContent = '';
      if (!raw.trim()) { sum.replaceChildren(emptyNote('Requests, sizes and leaked secrets appear here.'), safe); detail(); return; }
      const r = harParse(raw);
      if (r.error) { sum.replaceChildren(h('p', 'tl-err', r.error), safe); detail(); return; }
      data = r;
      const size = r.entries.reduce((a, e) => a + e.size, 0), bad = r.entries.filter((e) => e.status >= 400 || e.status === 0).length, sec = harSecrets(r.entries);
      const names = [...new Set(sec.map((x) => x.name.toLowerCase()))];
      sum.replaceChildren(
        h('div', 'hr-stats', ...[[r.entries.length, 'requests'], [humanBytes(size), 'transferred'], [ms(r.end - r.start), 'total time'], [bad, bad === 1 ? 'error' : 'errors']].map(([v, l]) => h('div', 'hr-stat', h('b', '', String(v)), h('span', 'muted small', l)))),
        sec.length ? h('p', 'tl-note tl-after tl-warn', `This file holds ${sec.length} credential${pl(sec.length)} (${names.slice(0, 5).join(', ')}${names.length > 5 ? '…' : ''}). Share the cleaned copy, not the original.`)
          : h('p', 'tl-note tl-after tl-ok', 'No cookies, tokens or passwords found in headers, query strings or bodies.'),
        safe,
      );
      table(); detail();
    };
    const file = fileBtn(input, (f) => {
      if (f.size > 50e6) return toast('That file is over 50 MB.');
      f.text().then((t) => { raw = t; input.value = ''; input.placeholder = `${f.name} (${humanBytes(f.size)}) is open. Paste here to replace it.`; load(); });
    });
    input.addEventListener('input', debounce(() => { raw = input.value; load(); }, 300));
    q.addEventListener('input', debounce(table, 200));
    const clean = () => { if (!data) return toast('Open a HAR file first.'); saveFile(new Blob([harRedact(raw)], { type: 'application/json' }), 'cleaned.har'); };
    root.append(
      bar(seg(HAR_KINDS, s.kind, (v) => { s.kind = v; table(); }, 'Type'), qWrap, check('Errors only', s.err, (v) => { s.err = v; table(); })),
      h('div', 'tl-two', box('HAR file', input, file, example(() => { raw = EXAMPLE_HAR; input.value = raw; load(); }), button('Clear', () => { raw = ''; input.value = ''; input.placeholder = 'Open or drop a .har file, or paste its JSON'; load(); input.focus(); })),
        box('Summary', sum, button('Download cleaned HAR', clean, 'ghost sm'))),
      box('Requests', list, stat),
      box('Details', det, check('Show secret values', false, (v) => { showSecrets = v; detail(); })),
    );
    load();
  },

  'http-headers'() {
    // Passwords and pasted headers are never saved or sent: only the mode and export format are kept.
    const s = { mode: 'auth', as: 'json', ...saved };
    delete s.text;
    const body = h('div', 'tl-stack hh-body');
    const sh = (v) => `'${v.replace(/'/g, "'\\''")}'`;
    const auth = () => {
      const [user, userWrap] = fieldIn('Username', ''), pass = h('input', 'tl-field tl-mono');
      Object.assign(pass, { type: 'password', placeholder: 'Password', autocomplete: 'off', spellcheck: false }); pass.setAttribute('aria-label', 'Password');
      const res = h('div'), [dec, decWrap] = fieldIn('Decode', '', 'hh-dec'), decRes = h('div');
      dec.placeholder = 'Authorization: Basic dXNlcjpwYXNz';
      let shown = false;
      const run = () => {
        if (!user.value && !pass.value) return res.replaceChildren(emptyNote('Type a username and password.'));
        const v = basicAuth(user.value, pass.value);
        res.replaceChildren(rows([['Header', `Authorization: ${v}`], ['Value', v], ['cURL', `curl -u ${sh(user.value + ':' + pass.value)} https://example.com`]]));
      };
      const runDec = () => {
        if (!dec.value.trim()) return decRes.replaceChildren();
        const r = basicAuthRead(dec.value);
        decRes.replaceChildren(r ? rows([['Username', r.user], ['Password', shown ? r.pass : '•'.repeat(Math.min(r.pass.length, 24)) || '(empty)']]) : h('p', 'tl-err', 'Not a Basic auth header. It looks like: Basic dXNlcjpwYXNz'));
      };
      user.addEventListener('input', debounce(run)); pass.addEventListener('input', debounce(run)); dec.addEventListener('input', debounce(runDec));
      body.replaceChildren(
        h('div', 'tl-two',
          box('Credentials', h('div', 'tl-stack hh-form', userWrap, h('label', 'tl-field-wrap', h('span', 'tl-box-title', 'Password'), pass),
            h('p', 'tl-note tl-after tl-warn', 'Basic auth is only Base64, not encryption: anyone who sees the header can read the password. Send it over HTTPS only.')),
          check('Show', false, (v) => { pass.type = v ? 'text' : 'password'; shown = v; runDec(); })),
          box('Header', res)),
        box('Read a Basic header', h('div', 'tl-stack hh-form', decWrap, decRes)),
      );
      run();
    };
    const headers = () => {
      const input = area('Paste request or response headers, one per line. Curl -H lines work too.', 14), info = h('div'), found = h('div', 'tl-notes'), o = out(), stat = h('span', 'muted small tl-stat');
      const run = () => {
        found.replaceChildren(); stat.textContent = '';
        if (!input.value.trim()) { info.replaceChildren(emptyNote('Each header and what it does appears here.')); return o.empty('The headers in other formats.'); }
        const r = headersParse(input.value);
        stat.textContent = `${r.list.length} ${r.kind || ''} header${pl(r.list.length)}`.replace('  ', ' ');
        info.replaceChildren(r.start ? h('p', 'hh-start', h('code', '', r.start)) : '',
          h('div', 'tl-rows', ...r.list.map((x) => h('div', 'tl-row', h('span', 'tl-row-label', x.name), h('span', 'tl-row-val', h('code', '', x.value), h('span', 'tl-row-help', HEADER_INFO[x.name.toLowerCase()] || ''))))));
        found.append(...r.findings.map((x) => h('p', `tl-note tl-after tl-${x.level}`, x.msg)));
        o.set(r.list.length ? headersAs(r.list, s.as) : '');
      };
      input.addEventListener('input', debounce(run, 200));
      body.replaceChildren(
        bar(grow(), example(() => { input.value = EXAMPLE_HEADERS; run(); }), button('Clear', () => { input.value = ''; run(); input.focus(); })),
        h('div', 'tl-two', box('Headers', input), box('What they mean', h('div', 'tl-stack', info, found), stat)),
        box('Copy as', o.el, seg([['json', 'JSON'], ['curl', 'cURL -H'], ['fetch', 'fetch()'], ['lines', 'Lines']], s.as, (v) => { s.as = v; save({ mode: s.mode, as: s.as }); run(); }, 'Copy as'), copyBtn(() => o.text)),
      );
      run();
    };
    const show = () => { save({ mode: s.mode, as: s.as }); (s.mode === 'auth' ? auth : headers)(); };
    root.append(bar(seg([['auth', 'Basic auth'], ['headers', 'Read headers']], s.mode, (v) => { s.mode = v; show(); }, 'Mode')), body);
    show();
  },

  palette() {
    const s = { colors: [{ name: 'brand', value: '#34c77b' }, { name: 'gray', value: '#64748b' }], as: 'css', ...saved };
    const ctl = h('div', 'tl-stack pa-ctl'), matrix = h('div', 'pa-matrix'), harm = h('div', 'pa-harm'), o = out();
    const hex6 = (v) => colorInfo(colorRead(v)).hex.slice(0, 7);
    const ink = (hex) => { const rgb = colorInfo(colorRead(hex)).rgb8; return contrast(rgb, { r: 255, g: 255, b: 255 }) >= contrast(rgb, { r: 0, g: 0, b: 0 }) ? '#fff' : '#000'; };
    const paint = () => {
      save(s);
      const pal = paletteBuild(s.colors);
      matrix.replaceChildren(...pal.map((p) => h('div', 'pa-line', h('span', 'pa-name', p.name), h('div', 'tl-shades', ...p.shades.map((x) => {
        const b = button('', () => copy(x.hex), 'tl-shade' + (x.self ? ' self' : ''));
        b.style.background = x.hex; b.style.color = ink(x.hex); b.title = `Copy ${x.hex} (${x.oklch})`;
        b.append(h('span', '', String(x.step)), h('code', '', x.hex));
        return b;
      })))));
      o.set(pal.length ? paletteAs(pal, s.as) : '');
      const first = s.colors.find((c) => colorRead(c.value));
      harm.replaceChildren(...(first ? [h('span', 'tl-box-title', `Goes with ${first.name || 'colour 1'}`), ...paletteHarmony(first.value).map((x) => {
        const b = button('', () => { if (s.colors.length >= 6) return toast('Up to 6 colours.'); s.colors.push({ name: x.label.toLowerCase() + (s.colors.length + 1), value: x.hex }); build(); }, 'ghost sm pa-chip');
        const sw = h('i', 'pa-sw'); sw.style.background = x.hex;
        b.append(sw, x.hex); b.title = `${x.label}: add ${x.hex}`; b.setAttribute('aria-label', b.title);
        return b;
      })] : []));
    };
    const build = () => {
      ctl.replaceChildren(...s.colors.map((c, n) => {
        const pick = h('input', 'gs-color'); Object.assign(pick, { type: 'color', value: colorRead(c.value) ? hex6(c.value) : '#000000' }); pick.setAttribute('aria-label', 'Colour');
        const [name] = fieldIn('Name', c.name, 'pa-n'), [val] = fieldIn('Value', c.value, 'pa-v');
        name.placeholder = 'name'; val.placeholder = '#hex, rgb(), oklch()';
        pick.addEventListener('input', () => { c.value = pick.value; val.value = pick.value; paint(); });
        name.addEventListener('input', debounce(() => { c.name = name.value; paint(); }));
        val.addEventListener('input', debounce(() => { c.value = val.value; val.classList.toggle('bad', !colorRead(val.value)); if (colorRead(val.value)) pick.value = hex6(val.value); paint(); }, 200));
        return h('div', 'diff-bar tl-bar pa-row', pick, name, val, s.colors.length > 1 ? button('Remove', () => { s.colors.splice(n, 1); build(); }, 'ghost sm') : null);
      }), h('div', 'diff-bar tl-bar pa-row', s.colors.length < 6 ? button('Add colour', () => { s.colors.push({ name: 'color' + (s.colors.length + 1), value: randHex() }); build(); }, 'ghost sm') : null,
        button('Surprise me', () => { s.colors[0].value = randHex(); build(); }, 'ghost sm')), harm);
      paint();
    };
    root.append(
      h('div', 'tl-two', box('Colours', ctl), box('Export', o.el, seg([['css', 'CSS'], ['tw4', 'Tailwind 4'], ['tw3', 'Tailwind 3'], ['scss', 'SCSS'], ['json', 'JSON']], s.as, (v) => { s.as = v; paint(); }, 'Export as'), copyBtn(() => o.text))),
      box('Shades', matrix, h('span', 'muted small tl-stat', 'Click a shade to copy it')),
    );
    build();
  },

  'ssh-key'() {
    // Keys are made on this device by WebCrypto. They are never saved, sent, or put in the address bar.
    const comment = h('input', 'tl-field');
    comment.placeholder = 'Comment, e.g. you@laptop (optional)';
    comment.setAttribute('aria-label', 'Comment');
    const pub = out(), priv = out(), fp = h('div');
    const dl = (o, name) => button('Download', () => { if (o.text) saveFile(new Blob([o.text], { type: 'text/plain' }), name); else toast('Nothing to download yet.'); });
    let seq = 0;
    const make = async () => {
      const n = ++seq;
      try {
        const k = await sshKeygen(comment.value);
        if (n !== seq) return;
        pub.set(k.publicKey); priv.set(k.privateKey);
        fp.replaceChildren(rows([['Fingerprint', k.fingerprint, 'what ssh and GitHub show for this key']]));
      } catch (e) {
        pub.error(e.name === 'NotSupportedError' ? "This browser can't make Ed25519 keys yet. Update it, or run ssh-keygen -t ed25519 in a terminal." : e.message);
        priv.empty(''); fp.replaceChildren();
      }
    };
    comment.addEventListener('input', debounce(make, 400));
    const how = h('pre', 'tl-pre', 'Save the private key as ~/.ssh/id_ed25519, then:\n  chmod 600 ~/.ssh/id_ed25519\n  ssh-add ~/.ssh/id_ed25519\n\nAdd a passphrase (recommended):\n  ssh-keygen -p -f ~/.ssh/id_ed25519\n\nPut the public key on a server:\n  ssh-copy-id -i ~/.ssh/id_ed25519.pub user@host\nor paste it into GitHub: Settings → SSH and GPG keys.');
    root.append(
      bar(comment, button('New key', make, 'primary sm')),
      h('p', 'tl-note', 'Ed25519 keys are made on this device. They are never saved or uploaded, and they are gone when you close the tab, so download the private key first.'),
      box('Public key (safe to share)', pub.el, dl(pub, 'id_ed25519.pub'), copyBtn(() => pub.text)),
      box('Private key (keep it secret)', priv.el, dl(priv, 'id_ed25519'), copyBtn(() => priv.text)),
      fp, fold('How to use it', how),
    );
    make();
  },

  certificate() {
    const s = { text: '', ...saved };
    const input = area('Paste a certificate (-----BEGIN CERTIFICATE-----). A whole chain works too.', 8);
    input.value = s.text;
    const res = h('div');
    let seq = 0;
    const card = (c, i, n) => {
      const now = Date.now(), days = Math.ceil((c.notAfter - now) / 864e5);
      const role = c.selfSigned ? 'self-signed' : c.ca ? 'issuer (CA)' : '';
      return h('div', '',
        ...certWarnings(c, now).map((w) => h('p', 'd-info', w)),
        box((n > 1 ? `Certificate ${i + 1} of ${n}` : 'Certificate') + (role ? ` · ${role}` : ''), rows([
          ['Subject', c.subject.text],
          ['Issued by', c.issuer.text],
          ['Valid until', c.notAfter.toLocaleString(), c.notAfter < now ? 'expired ' + relative(c.notAfter, now) : `${days} day${pl(days)} left`],
          ['Valid from', c.notBefore.toLocaleString()],
          ['Names (SAN)', c.san.join(', '), c.san.length ? '' : 'none'],
          ['Key', c.key.type + (c.key.size ? ` · ${c.key.size} bits` : '')],
        ])),
        fold('Fingerprints and usage', rows([
          ['SHA-256 fingerprint', c.sha256], ['SHA-1 fingerprint', c.sha1], ['Serial number', c.serial],
          ['Signature', c.sigAlg], ['Key usage', [...c.keyUsage, ...c.extKeyUsage].join(', '), c.keyUsage.length + c.extKeyUsage.length ? '' : 'not limited'],
          ['Can issue certificates', c.ca ? 'Yes' : 'No', c.ca && c.pathLen != null ? `up to ${c.pathLen} more level${pl(c.pathLen)} below it` : ''],
          ['Version', 'X.509 v' + c.version],
        ])));
    };
    const run = async () => {
      s.text = input.value; save(s);
      const n = ++seq;
      if (!s.text.trim()) return res.replaceChildren(emptyNote('The certificate details appear here: who it is for, who issued it, and when it expires.'));
      try {
        const certs = await certsFromText(s.text);
        if (n === seq) res.replaceChildren(...certs.map((c, i) => card(c, i, certs.length)));
      } catch (e) { if (n === seq) res.replaceChildren(h('p', 'd-info', e.message)); }
    };
    input.addEventListener('input', debounce(run));
    // A binary (DER) .cer/.crt file is turned into PEM text so it shows in the box like a pasted one.
    const open = fileBtn(input, async (f) => {
      const b = new Uint8Array(await f.arrayBuffer());
      input.value = b[0] === 0x30 ? `-----BEGIN CERTIFICATE-----\n${btoa(Array.from(b, (x) => String.fromCharCode(x)).join('')).replace(/.{1,64}/g, '$&\n')}-----END CERTIFICATE-----\n` : new TextDecoder().decode(b);
      run();
    });
    root.append(
      bar(grow(), open, example(() => { input.value = EXAMPLE_CERT; run(); }), button('Clear', () => { input.value = ''; run(); input.focus(); })),
      h('p', 'tl-note', 'Read on this device; nothing is uploaded. A certificate is public, but never paste its private key anywhere.'),
      box('Certificate', input), res,
    );
    run();
  },
};

const size = (t) => bytesText(new TextEncoder().encode(t).length);
const pl = (n) => (n === 1 ? '' : 's');

const EXAMPLE_JSON = '{"order":{"id":"A-1042","placed":"2026-11-27T10:15:00Z","items":[{"sku":"TEA-01","qty":2,"price":249},{"sku":"MUG-07","qty":1,"price":399}],"paid":true,"coupon":null}}';
const EXAMPLE_JSON_B = '{"order":{"placed":"2026-11-27T10:15:00Z","id":"A-1042","items":[{"sku":"TEA-01","qty":3,"price":249},{"sku":"MUG-07","qty":1,"price":399}],"paid":true,"coupon":"WINTER10","gift":true}}';
const EXAMPLE_STORE = {
  store: {
    name: 'Corner Books',
    'opening hours': '9-6',
    books: [
      { title: 'Practical Parsing', author: 'Asha Rao', price: 12.5, tags: ['code', 'text'], isbn: '978-1-00-000001-1' },
      { title: 'Rain and Shine', author: 'Ravi Menon', price: 8.99, tags: ['story'] },
      { title: 'Small Servers', author: 'Meera Iyer', price: 24, tags: ['code', 'ops'], ebook: true },
      { title: 'Tea at Four', author: 'Kabir Shah', price: 6.75, tags: ['story', 'food'], isbn: '978-1-00-000004-2' },
    ],
    bike: { color: 'green', price: 199 },
  },
};
const EXAMPLE_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  type: 'object',
  required: ['id', 'name', 'email', 'role'],
  additionalProperties: false,
  properties: {
    id: { type: 'integer' },
    name: { type: 'string', minLength: 1 },
    email: { type: 'string', format: 'email' },
    age: { type: 'integer', minimum: 13 },
    role: { $ref: '#/$defs/role' },
  },
  $defs: { role: { enum: ['admin', 'editor', 'viewer'] } },
};
const EXAMPLE_ORDER = {
  id: 'A-1042', placed_at: '2026-11-27T10:15:00Z', paid: true, total: 897.5,
  customer: { id: 42, name: 'Asha Rao', email: 'asha@example.com', phone: null },
  items: [
    { sku: 'TEA-01', qty: 2, price: 249, tags: ['tea', 'gift'] },
    { sku: 'MUG-07', qty: 1, price: 399.5, gift_note: 'Happy birthday!' },
  ],
  'shipping-address': { line1: '12 MG Road', city: 'Pune', pin: '411001' },
};
const EXAMPLE_LINES = `banana
apple
  cherry
Apple
banana

date
cherry
10
9
apple`;
const FAKE_DEFAULT = `id
name
email
city
plan: free|pro|team
signed_up: date
active: bool`;
// Built from escapes, so the hidden characters survive editors and copy-paste of this file.
const EXAMPLE_UAS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0',
  'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  'curl/8.7.1',
].join('\n');
const EXAMPLE_SEMVER = ['^1.4.0 || >=2.1 <2.3', '1.3.9 1.4.0 1.4.12 1.9.0 2.0.0-rc.1 2.0.0 2.1.0 2.2.5 2.3.0 3.0.0-beta.1 latest'];
const EXAMPLE_TABLE = 'Tool,Runs in,Users,Share\nJSON Formatter,Browser,1200,Yes\nRegex Tester,Browser,860,No\n"Diff, side by side",Browser,430,Yes';
const EXAMPLE_CSS = `.card{display:flex;gap:12px;padding:16px 20px;border:1px solid #e5e7eb;border-radius:8px}.card:hover,.card:focus-within{border-color:#34c77b}/* dark theme */@media (prefers-color-scheme:dark){.card{background:#111;color:#eee}}`;
const EXAMPLE_HTML = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Team</title></head><body><header class="top"><h1>Our team</h1><nav><a href="/">Home</a> <a href="/about">About</a></nav></header><main><ul class="people"><li><img src="asha.png" alt="Asha"> <b>Asha</b> builds the API</li><li><img src="ravi.png" alt="Ravi"> <b>Ravi</b> designs the app</li></ul></main></body></html>`;
const EXAMPLE_HTML_JSX = `<div class="card" style="padding: 16px; border-radius: 8px">
  <label for="email">Email</label>
  <input id="email" type="email" value="asha@example.com" autofocus>
  <button class="primary" onclick="save()" tabindex="0">Save</button>
  <!-- the price uses {braces} -->
  <p>Total: {price}</p>
</div>`;
const EXAMPLE_SVG = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Created with an editor -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" width="96" height="96" viewBox="0 0 96.000000 96.000000" id="svg8">
  <metadata id="metadata5"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"/></metadata>
  <defs id="defs2"><linearGradient id="leaf" x1="0.000000" y1="0.000000" x2="1.000000" y2="1.000000"><stop offset="0.000000" stop-color="#34c77b"/><stop offset="1.000000" stop-color="#16794a"/></linearGradient></defs>
  <g id="layer1" inkscape:label="Layer 1" inkscape:groupmode="layer">
    <circle id="circle10" cx="48.000000" cy="48.000000" r="44.123456" fill="url(#leaf)"/>
    <path id="path12" d="M 30.123456,50.987654 L 43.333333,63.666667 L 67.250000,36.125000" fill="none" stroke="#ffffff" stroke-width="7.000000" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`;
const EXAMPLE_JS = 'import {readFile} from "node:fs/promises";\nconst cache=new Map();\nexport async function load(path,{force=false}={}){if(!force&&cache.has(path))return cache.get(path);\nconst text=await readFile(path,"utf8"); // read once\nconst data=JSON.parse(text);cache.set(path,data);return data}\nconst total=(items)=>items.reduce((sum,{price,qty})=>sum+price*qty,0);\nswitch(mode){case "dev":console.log("debug");break;default:run()}\n';
const EXAMPLE_META = '<head>\n  <title>Ship faster with tiny tools</title>\n  <meta name="description" content="A field guide to the small command-line and browser tools that save developers an hour a day.">\n  <link rel="canonical" href="https://example.com/blog/tiny-tools">\n  <meta property="og:site_name" content="Example Blog">\n  <meta property="og:type" content="article">\n  <meta property="og:image" content="https://example.com/cards/tiny-tools.png">\n  <meta name="twitter:site" content="@example">\n</head>';
const EXAMPLE_CSP = "Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.example.com; style-src 'self' 'unsafe-inline'; img-src * data:; frame-ancestor 'none'; object-src self";
const EXAMPLE_DOCKER_RUN = 'docker run -d --name db --restart unless-stopped \\\n  -e POSTGRES_PASSWORD=example -e TZ=Asia/Kolkata \\\n  -v pgdata:/var/lib/postgresql/data -p 5432:5432 postgres:17\n\ndocker run -d --name web -p 8080:80 --network appnet \\\n  -v ./site:/usr/share/nginx/html:ro --health-cmd "curl -f http://localhost" nginx:1.27';
const EXAMPLE_HEADERS = 'HTTP/2 200\ncontent-type: text/html; charset=utf-8\ncache-control: max-age=600\nset-cookie: session=abc123; Path=/\nserver: nginx/1.25.3\nx-powered-by: Express\naccess-control-allow-origin: *\nstrict-transport-security: max-age=31536000; includeSubDomains';
const EXAMPLE_HAR = (() => {
  const t = Date.parse('2026-01-15T10:00:00.000Z'), H = (o) => Object.entries(o).map(([name, value]) => ({ name, value }));
  const e = (ms, method, url, status, mime, size, time, req = {}, res = {}, extra = {}) => ({
    startedDateTime: new Date(t + ms).toISOString(), time,
    request: { method, url, httpVersion: 'HTTP/2', headers: H({ accept: '*/*', 'user-agent': 'Mozilla/5.0', ...req }), queryString: [...new URL(url).searchParams].map(([name, value]) => ({ name, value })), cookies: [], headersSize: -1, bodySize: 0, ...extra },
    response: { status, statusText: { 200: 'OK', 201: 'Created', 304: 'Not Modified', 404: 'Not Found', 500: 'Internal Server Error' }[status] || '', httpVersion: 'HTTP/2', headers: H({ 'content-type': mime, ...res }), cookies: [], content: { size, mimeType: mime }, redirectURL: '', headersSize: -1, bodySize: size, _transferSize: size + 300 },
    cache: {}, timings: { blocked: 2, dns: ms ? -1 : 12, connect: ms ? -1 : 20, ssl: ms ? -1 : 14, send: 1, wait: Math.round(time * 0.6), receive: Math.round(time * 0.4) - 3 },
  });
  return JSON.stringify({ log: { version: '1.2', creator: { name: 'Example', version: '1' }, entries: [
    e(0, 'GET', 'https://app.example.com/', 200, 'text/html', 14200, 180, {}, { 'set-cookie': 'sid=f3a9c1; Path=/; HttpOnly' }),
    e(190, 'GET', 'https://app.example.com/assets/app.js', 200, 'application/javascript', 182000, 240),
    e(195, 'GET', 'https://app.example.com/assets/app.css', 200, 'text/css', 24100, 90),
    e(210, 'GET', 'https://fonts.example.net/inter.woff2', 200, 'font/woff2', 48000, 120),
    e(450, 'GET', 'https://api.example.com/v1/me?access_token=eyJhbGciOiJIUzI1NiJ9.demo.sig', 200, 'application/json', 820, 95, { authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.demo.sig', cookie: 'sid=f3a9c1' }),
    e(460, 'GET', 'https://app.example.com/img/hero.webp', 200, 'image/webp', 96000, 150),
    e(560, 'POST', 'https://api.example.com/v1/login', 201, 'application/json', 410, 210, { 'content-type': 'application/json' }, {}, { postData: { mimeType: 'application/json', text: '{"email":"dev@example.com","password":"hunter2"}' } }),
    e(800, 'GET', 'https://api.example.com/v1/projects?page=2', 500, 'application/json', 120, 340, { authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.demo.sig' }),
    e(820, 'GET', 'https://app.example.com/favicon.ico', 404, 'text/html', 0, 30),
  ] } }, null, 2);
})();
const EXAMPLE_HIDDEN = 'const role = "user";\nif (isAdmin‮ ⁦// check later⁩ ⁦) {\n  grant(role);\n}\nlogin("pаypal.com")​;\nprice: 499 — “final”\r\nend\u0007';
const EXAMPLE_USER = { id: 42, name: 'Asha', email: 'asha-at-example.com', age: 9, role: 'owner', team: 'web' };
const EXAMPLE_COMPOSE = `version: "3.9"
services:
  web:
    image: nginx
    ports:
      - "8080:80"
    depends_on:
      - apii
  api:
    build: ./api
    ports:
      - "8080:3000"
    environment:
      NODE_ENV: production
    restart: on-failure
    depends_on:
      - db
  db:
    image: postgres:16
    restat: always
    volumes:
      - pgdata:/var/lib/postgresql/data
`;
const EXAMPLE_ENV = `# App settings
APP_NAME=DevShire Demo
PORT=8080
DATABASE_URL="postgres://app:\${DB_PASS}@db:5432/app"
API_KEY=replace-me
DEBUG = true
PORT=3000
REDIS_URL=
`;
const EXAMPLE_TOML = `title = "Shop service"
version = 3

[server]
host = "0.0.0.0"
port = 8080
timeout = "30s"

[database]
url = "postgres://db:5432/shop"
pool = { min = 2, max = 10 }
replicas = ["db-a", "db-b"]

[[workers]]
name = "mailer"
every = "5m"
started = 2026-12-01T09:30:00Z

[[workers]]
name = "cleanup"
every = "1h"
started = 2026-12-02T00:00:00Z
`;
const EXAMPLE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<!-- A tiny book list -->
<catalog shop="Corner Books" updated="2026-12-18">
  <book id="b1" lang="en">
    <title>Practical Parsing</title>
    <author>Asha Rao</author>
    <price currency="INR">499</price>
  </book>
  <book id="b2" lang="en">
    <title>Rain &amp; Shine</title>
    <author>Ravi Menon</author>
    <price currency="INR">299</price>
    <note><![CDATA[Signed copies <limited>]]></note>
  </book>
</catalog>
`;
const EXAMPLE_LOG = `2026-12-18T09:00:01Z INFO  server started on :8080
2026-12-18T09:00:02Z INFO  connected to db
2026-12-18T09:01:15Z WARN  slow request GET /api/orders took 1840 ms
2026-12-18T09:02:03Z ERROR db timeout after 5000 ms
2026-12-18T09:02:09Z ERROR db timeout after 5012 ms
2026-12-18T09:02:20Z INFO  retrying db connection
2026-12-18T09:03:41Z ERROR db timeout after 4998 ms
2026-12-18T09:04:00Z ERROR request failed
java.lang.IllegalStateException: order 1042 has no items
    at shop.Orders.total(Orders.java:88)
    at shop.Api.handle(Api.java:41)
{"time":"2026-12-18T09:04:30Z","level":"warn","msg":"cache miss rate 41%"}
[debug] cache size 812 entries
2026-12-18T09:05:12Z INFO  user 17 signed in
2026-12-18T09:05:13Z WARN  slow request GET /api/cart took 2210 ms
2026-12-18T09:06:00Z INFO  health check ok
`;
const EXAMPLE_YAML = `# A small service config
name: shop-api
version: 1.10
replicas: 3
debug: no
ports:
  - 8080
  - 9090
base: &base
  LOG_LEVEL: info
  REGION: eu-west-1
staging:
  <<: *base
  REGION: eu-central-1
notes: |
  Deployed every Friday.
  Ask the platform team first.
`;
const EXAMPLE_ROWS = '[{"id":1,"name":"Asha","city":"Pune","team":{"name":"Web","lead":true}},{"id":2,"name":"Ravi, K","city":"Delhi","team":{"name":"Data","lead":false}},{"id":3,"name":"Meera","city":"Chennai","tags":["new","remote"]}]';
const EXAMPLE_CSV = 'id,name,city,joined\n1,Asha,Pune,2024-03-01\n2,"Ravi, K",Delhi,2025-07-15\n3,Meera,Chennai,2026-01-10\n';
const EXAMPLE_MD = '# Release notes\n\nVersion **4.5** adds six tools. See [all tools](https://devshire.in/tools).\n\n## What changed\n\n- [x] Regex tester\n- [x] Markdown preview\n  - Footnotes, alerts and nested lists[^1]\n- [ ] Something next\n\n| Tool | Runs in |\n|---|:--|\n| Hash | your browser |\n\n> [!TIP]\n> Nothing is uploaded.\n\n## Example\n\n```js\nconst id = crypto.randomUUID();\n```\n\n[^1]: Written the way GitHub shows them.\n';
const EXAMPLE_CURL = "curl 'https://api.example.com/v1/orders?limit=10' \\\n  -H 'Authorization: Bearer YOUR_TOKEN' \\\n  -H 'Content-Type: application/json' \\\n  --data-raw '{\"sku\":\"TEA-01\",\"qty\":2,\"gift\":false}'";
const EXAMPLE_SQL = "select o.id, c.name, sum(i.qty * i.price) as total, case when sum(i.qty) >= 10 then 'bulk' when o.gift then 'gift' else 'standard' end as kind from orders o join customers c on c.id = o.customer_id left join items i on i.order_id = o.id where o.placed_at >= '2026-01-01' and (o.status = 'paid' or o.status = 'shipped') group by o.id, c.name having sum(i.qty * i.price) > 500 order by total desc limit 20;";
const EXAMPLE_CERT = "-----BEGIN CERTIFICATE-----\nMIIBuzCCAWCgAwIBAgIJAJlSkLbHvWRyMAoGCCqGSM49BAMCMEMxCzAJBgNVBAYT\nAklOMRUwEwYDVQQKDAxFeGFtcGxlIExhYnMxHTAbBgNVBAMMFEV4YW1wbGUgTGFi\ncyBSb290IENBMB4XDTI2MTIwNzA5NTM1OFoXDTMxMTIwNjA5NTM1OFowGzEZMBcG\nA1UEAwwQc2hvcC5leGFtcGxlLmNvbTBZMBMGByqGSM49AgEGCCqGSM49AwEHA0IA\nBLozkJsN5uPPEmaSYYSwcUVcOTrJAU0lw8xhacuuHtNJ9A+DAxTV2xhH+wtprjrr\nr3h934XQ99rSFIlbbU5tmx2jZTBjMDEGA1UdEQQqMCiCEHNob3AuZXhhbXBsZS5j\nb22CFHd3dy5zaG9wLmV4YW1wbGUuY29tMBMGA1UdJQQMMAoGCCsGAQUFBwMBMA4G\nA1UdDwEB/wQEAwIHgDAJBgNVHRMEAjAAMAoGCCqGSM49BAMCA0kAMEYCIQDTBWc4\n2IVgjFG4fpgrIV8ZGStaPfurQWhZT/ks8YKcUAIhAMQ4HCbKywSiF7JSEX8O/7ON\nVtLCTCrfGNNEPf/q5O0h\n-----END CERTIFICATE-----\n-----BEGIN CERTIFICATE-----\nMIIBoDCCAUagAwIBAgIJAPHFr9+FlcT1MAoGCCqGSM49BAMCMEMxCzAJBgNVBAYT\nAklOMRUwEwYDVQQKDAxFeGFtcGxlIExhYnMxHTAbBgNVBAMMFEV4YW1wbGUgTGFi\ncyBSb290IENBMB4XDTI2MTIwNzA5NTM1OFoXDTM2MTIwNDA5NTM1OFowQzELMAkG\nA1UEBhMCSU4xFTATBgNVBAoMDEV4YW1wbGUgTGFiczEdMBsGA1UEAwwURXhhbXBs\nZSBMYWJzIFJvb3QgQ0EwWTATBgcqhkjOPQIBBggqhkjOPQMBBwNCAAQ5wjeO1ULJ\n93rteIz4WqW9vY6+lclOGxrnNtiRaxpcBgPbVPuK35DbRJsf82I5ZCk19TAMRHoS\njpE/jFhOkUsnoyMwITAPBgNVHRMBAf8EBTADAQH/MA4GA1UdDwEB/wQEAwIBBjAK\nBggqhkjOPQQDAgNIADBFAiBv5REl1bzh+JVarqC/21hCG0aR8qySJBt5+Knm/UpO\nAAIhAPxEQj4Acl2YthJHT3IhHmTgk42bX/A/HONyJrj9xYMz\n-----END CERTIFICATE-----\n";
const EXAMPLE_JWT = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyXzQyIiwibmFtZSI6IkFzaGEiLCJyb2xlIjoiZWRpdG9yIiwiaWF0IjoxNzY0MjI0MDAwLCJleHAiOjE3NjQyMjc2MDB9.NbF_lzA74KchU0OI6i2M2iqhnX1iHen40YU-fKa9V-k'; // HS256, secret devshire-example-secret

// ready shows the guide (hidden by CSS until now), even if a tool fails to draw.
try {
  if (TOOLS[id]) {
    root.replaceChildren();
    TOOLS[id]();
  }
} finally {
  root.dataset.ready = '';
}

// Phones show the tool list as a sideways strip; scroll only if the current tool is out of view (theme.js keeps the spot).
const side = document.querySelector('.tl-side'), here = side?.querySelector('a.on');
if (here && side.scrollWidth > side.clientWidth) {
  const a = here.getBoundingClientRect(), r = side.getBoundingClientRect();
  if (a.left < r.left || a.right > r.right) side.scrollLeft += a.left - r.left - 16;
}
// Desktop: the list scrolls on its own; start with the current tool in view.
// The list fills the window but stops above the footer, so the footer never pushes it and it never jumps.
const fitSide = () => {
  if (!side || !matchMedia('(min-width: 821px)').matches) { if (side) side.style.maxHeight = ''; return; }
  const box = side.parentElement, r = box.getBoundingClientRect(), cs = getComputedStyle(box);
  const top = Math.max(16, r.top + parseFloat(cs.paddingTop)), end = Math.min(innerHeight - 16, r.bottom - parseFloat(cs.paddingBottom));
  side.style.maxHeight = Math.max(160, end - top) + 'px';
};
addEventListener('scroll', fitSide, { passive: true }); addEventListener('resize', fitSide); new ResizeObserver(fitSide).observe(document.body); fitSide();
if (here && side.scrollHeight > side.clientHeight) {
  const y = here.getBoundingClientRect().top - side.getBoundingClientRect().top; // offsetTop is from the page, not the list
  if (y + here.offsetHeight > side.clientHeight) side.scrollTop = y - side.clientHeight / 3;
}
