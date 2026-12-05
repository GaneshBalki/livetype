// /tools/{slug}: builds the tool named by #tool[data-tool]. Logic lives in
// toolcore.js; this file is only the UI. Nothing is sent to the server except
// "Share live", which starts a normal session.
import { $, toast, copy, save as saveFile } from './common.js';
import { codeView, paint, codeHtml } from './code.js';
import { jsonFormat, jsonParse, jsonText, jsonDiff, cronParse, cronNext, jsonToCsv, csvToJson, b64encode, b64decode, urlEncode, urlDecode, urlParts, jwtDecode, parseTime, relative, regexRun, CASES, convertCase, textStats, mdToHtml, HASHES, hashText, uuid7, uuidInfo, parseCurl, CURL_LANGS, sqlFormat, openTool, password, passwordStrength, colorParse, colorFormats, contrast, jsonToTs, baseParse, baseFormat, tzValid, tzFind, tzOption, tzCity, tzName, tzLocal, tzOffset, tzToUtc, tzOffsetText, tzDiffText, tzPlanner, tzRanges, tzAbbr, tzSearchNames, TZ_ALSO, tzNextChange, gcalUrl, outlookUrl, icsEvent } from './toolcore.js';

const root = $('tool');
const id = root.dataset.tool;
const SEED_MAX = 190_000;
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
  root.append(pop); // inside #tool, so it takes the tool's colours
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

// out: a read-only result area. JSON gets colours; errors are shown in red.
function out(lang) {
  const wrap = h('div', 'tl-out');
  let view = null, text = '';
  return {
    el: wrap,
    get text() { return text; },
    set(t) {
      text = t;
      if (lang) {
        if (!view) { view = codeView(lang, t); wrap.replaceChildren(view); } else paint(view, lang, t);
      } else wrap.replaceChildren(h('pre', 'tl-pre', t));
      wrap.classList.remove('err');
    },
    error(msg) { text = ''; view = null; wrap.replaceChildren(h('p', 'tl-err', msg)); wrap.classList.add('err'); },
    empty(msg) { text = ''; view = null; wrap.replaceChildren(emptyNote(msg)); wrap.classList.remove('err'); },
  };
}
// rows: label / value table with a copy button on each row.
function rows(list) {
  const t = h('div', 'tl-rows');
  for (const [label, value, note] of list) {
    const v = h('code', '', value);
    const r = h('div', 'tl-row', h('span', 'tl-row-label', label), h('span', 'tl-row-val', v, note ? h('span', 'muted small', ' ' + note) : null));
    if (value) r.append(button('Copy', () => copy(value), 'ghost sm tl-row-copy'));
    t.append(r);
  }
  return t;
}

// ---- saved state (per tab) ----
const saved = (() => { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch { return {}; } })();
const save = (s) => { try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch { /* full or blocked */ } };
const debounce = (fn, ms = 150) => { let t; return () => { clearTimeout(t); t = setTimeout(fn, ms); }; };

// ---- Share live: open a session with this text ----
// ponytail: same flow as startSession in diff.js; move both into common.js when a third page needs it.
async function shareLive(lang, text, btn) {
  if (!text.trim()) return toast('Nothing to share yet.');
  const html = codeHtml(lang, text);
  if (html.length > SEED_MAX) return toast('This is too large for a live session (about 190 KB at most).');
  btn.disabled = true;
  try {
    const res = await fetch('/api/rooms', { method: 'POST' });
    if (!res.ok) throw new Error((await res.text()) || 'Could not start a session.');
    const room = await res.json();
    sessionStorage.setItem('devshire-seed', JSON.stringify({ room: room.roomId, html }));
    location.href = room.hostUrl;
  } catch (err) {
    toast(err.message || 'Could not start a session.');
    btn.disabled = false;
  }
}
const shareBtn = (lang, get) => {
  const b = button('Share live', () => shareLive(lang, get(), b), 'primary sm');
  b.title = 'Start a live session with this and share the link';
  return b;
};

// ---- the tools ----
const TOOLS = {
  json() {
    const s = { text: '', indent: '2', minify: false, sort: false, ...saved };
    const input = area('Paste JSON here', 14);
    input.value = s.text;
    const o = out('json');
    const stat = h('span', 'muted small tl-stat');
    const run = () => {
      s.text = input.value; save(s);
      if (!s.text.trim()) { stat.textContent = ''; return o.empty('Formatted JSON appears here.'); }
      const r = jsonFormat(s.text, { indent: s.indent, minify: s.minify, sort: s.sort });
      if (r.error) { stat.textContent = 'Invalid'; stat.className = 'small tl-stat bad'; return o.error(r.line ? `Line ${r.line}, column ${r.col}: ${r.error}` : r.error); }
      stat.textContent = `Valid · ${size(s.text)} → ${size(r.out)}`; stat.className = 'muted small tl-stat ok';
      o.set(r.out);
    };
    const ind = h('select');
    for (const [v, t] of [['2', '2 spaces'], ['4', '4 spaces'], ['tab', 'Tabs']]) ind.append(new Option(t, v));
    ind.value = s.indent;
    ind.addEventListener('change', () => { s.indent = ind.value; run(); });
    input.addEventListener('input', debounce(run));
    root.append(
      bar(seg([[false, 'Format'], [true, 'Minify']], s.minify, (v) => { s.minify = v; run(); }, 'Output style'),
        h('label', 'opt', 'Indent ', ind), check('Sort keys', s.sort, (v) => { s.sort = v; run(); }), grow(),
        example(() => { input.value = EXAMPLE_JSON; run(); }), button('Clear', () => { input.value = ''; run(); input.focus(); }),
        shareBtn('json', () => o.text || input.value)),
      h('div', 'tl-two', box('Input', input), box('Output', o.el, stat, copyBtn(() => o.text))),
    );
    run();
  },

  'json-compare'() {
    const s = { a: '', b: '', ...saved };
    const ia = area('Paste the original JSON', 12), ib = area('Paste the changed JSON', 12);
    ia.value = s.a; ib.value = s.b;
    const stat = h('span', 'muted small tl-stat');
    const res = h('div', 'tl-rows');
    let report = '';
    const short = (v) => { const t = jsonText(v); return t.length > 120 ? t.slice(0, 117) + '…' : t; };
    const val = (d) => (d.op === 'changed' ? `${short(d.from)} → ${short(d.to)}` : short(d.op === 'added' ? d.to : d.from));
    const say = (cls, msg, st = '', stCls = 'muted') => { report = ''; res.replaceChildren(cls ? h('p', cls, msg) : emptyNote(msg)); stat.textContent = st; stat.className = `small tl-stat ${stCls}`; };
    const run = () => {
      s.a = ia.value; s.b = ib.value; save(s);
      if (!s.a.trim() || !s.b.trim()) return say('', 'Paste JSON on both sides to see what changed.');
      const pa = jsonParse(s.a), pb = jsonParse(s.b);
      for (const [p, name] of [[pa, 'Original'], [pb, 'Changed']]) {
        if (p.error) return say('tl-err', `${name}: ${p.line ? `line ${p.line}, column ${p.col}: ` : ''}${p.error}`, 'Invalid', 'bad');
      }
      const d = jsonDiff(pa.value, pb.value);
      if (!d.length) return say('tl-same', 'No differences. Both documents hold the same data.', 'Same data', 'ok');
      const n = (op) => d.filter((x) => x.op === op).length;
      stat.textContent = `${n('added')} added · ${n('removed')} removed · ${n('changed')} changed${d.length >= 1000 ? ' (first 1,000)' : ''}`;
      stat.className = 'small tl-stat';
      report = d.map((x) => `${x.op.padEnd(8)} ${x.path}: ${val(x)}`).join('\n');
      res.replaceChildren(...d.map((x) => h('div', `tl-row jc-${x.op}`, h('span', 'tl-row-label', x.op[0].toUpperCase() + x.op.slice(1)),
        h('span', 'tl-row-val', h('code', '', x.path), h('span', 'jc-val', val(x))), button('Copy path', () => copy(x.path), 'ghost sm tl-row-copy'))));
    };
    for (const t of [ia, ib]) t.addEventListener('input', debounce(run, 250));
    const format = () => { for (const t of [ia, ib]) { const r = jsonFormat(t.value); if (r.out) t.value = r.out; } run(); };
    root.append(
      bar(button('Format both', format), button('⇄ Swap', () => { [ia.value, ib.value] = [ib.value, ia.value]; run(); }), grow(),
        example(() => { ia.value = EXAMPLE_JSON; ib.value = EXAMPLE_JSON_B; format(); }), button('Clear', () => { ia.value = ib.value = ''; run(); ia.focus(); })),
      h('div', 'tl-two', box('Original', ia), box('Changed', ib)),
      box('Differences', res, stat, copyBtn(() => report)),
    );
    run();
  },

  'json-csv'() {
    const s = { text: '', mode: 'json', delim: 'auto', types: true, ...saved };
    const input = area('', 14); input.value = s.text;
    const oc = out(), oj = out('json');
    const slot = h('div');
    const stat = h('span', 'muted small tl-stat');
    const inBox = box('', input), outBox = box('', slot, stat, copyBtn(() => cur().text),
      button('Download', () => { const t = cur().text; if (!t) return toast('Nothing to download yet.'); const csv = s.mode === 'json'; saveFile(new Blob([csv ? '﻿' + t : t], { type: csv ? 'text/csv' : 'application/json' }), csv ? 'data.csv' : 'data.json'); }));
    const cur = () => (s.mode === 'json' ? oc : oj);
    const names = { ',': 'comma', ';': 'semicolon', '\t': 'tab', '|': 'pipe' };
    const sep = h('select');
    for (const [v, t] of [['auto', 'Detect'], [',', 'Comma'], [';', 'Semicolon'], ['\t', 'Tab'], ['|', 'Pipe']]) sep.append(new Option(t, v));
    sep.value = s.delim;
    sep.addEventListener('change', () => { s.delim = sep.value; run(); });
    const typesChk = check('Numbers and true/false as JSON types', s.types, (v) => { s.types = v; run(); });
    const run = () => {
      s.text = input.value; save(s);
      const csv = s.mode === 'json';
      inBox.querySelector('.tl-box-title').textContent = csv ? 'JSON' : 'CSV';
      outBox.querySelector('.tl-box-title').textContent = csv ? 'CSV' : 'JSON';
      input.placeholder = csv ? 'Paste a JSON array of objects' : 'Paste CSV with a header row';
      input.setAttribute('aria-label', input.placeholder);
      sep.options[0].text = csv ? 'Comma' : 'Detect';
      typesChk.hidden = csv;
      slot.replaceChildren(cur().el);
      stat.textContent = ''; stat.className = 'muted small tl-stat';
      if (!s.text.trim()) return cur().empty(csv ? 'CSV appears here.' : 'JSON appears here.');
      const r = csv ? jsonToCsv(s.text, s.delim === 'auto' ? ',' : s.delim) : csvToJson(s.text, { delim: s.delim === 'auto' ? undefined : s.delim, types: s.types });
      if (r.error) { stat.textContent = 'Invalid'; stat.className = 'small tl-stat bad'; return cur().error(r.line ? `Line ${r.line}, column ${r.col}: ${r.error}` : r.error); }
      stat.textContent = `${r.rows.toLocaleString()} row${r.rows === 1 ? '' : 's'} · ${r.cols} column${r.cols === 1 ? '' : 's'}${r.from ? ` · from "${r.from}"` : ''}${r.delim ? ` · ${names[r.delim]}\u2011separated` : ''}`;
      cur().set(r.out);
    };
    const modeSeg = seg([['json', 'JSON → CSV'], ['csv', 'CSV → JSON']], s.mode, (v) => { s.mode = v; run(); }, 'Direction');
    input.addEventListener('input', debounce(run, 200));
    root.append(
      bar(modeSeg, h('label', 'opt', 'Separator ', sep), typesChk, grow(),
        example(() => { input.value = s.mode === 'json' ? jsonFormat(EXAMPLE_ROWS).out : EXAMPLE_CSV; run(); }),
        button('⇄ Swap', () => { if (!cur().text) return; input.value = cur().text; modeSeg.children[s.mode === 'json' ? 1 : 0].click(); }),
        button('Clear', () => { input.value = ''; run(); input.focus(); })),
      h('div', 'tl-two', inBox, outBox),
    );
    run();
  },

  cron() {
    const s = { text: '*/15 9-17 * * 1-5', utc: false, ...saved };
    const input = h('input', 'tl-field tl-mono');
    input.value = s.text; input.spellcheck = false; input.placeholder = 'e.g. 0 9 * * 1-5';
    input.setAttribute('autocapitalize', 'off'); input.setAttribute('autocomplete', 'off');
    const pick = h('select');
    pick.setAttribute('aria-label', 'Common schedules');
    for (const [v, t] of [['', 'Common schedules…'], ['*/5 * * * *', 'Every 5 minutes'], ['0 * * * *', 'Every hour'], ['0 0 * * *', 'Every day at midnight'],
      ['0 9 * * 1-5', 'Weekdays at 09:00'], ['0 0 * * 0', 'Every Sunday'], ['0 0 1 * *', 'First day of the month'], ['0 0 1 1 *', 'Once a year']]) pick.append(new Option(t, v));
    pick.addEventListener('change', () => { if (pick.value) { input.value = pick.value; pick.value = ''; run(); } });
    const res = h('div');
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const run = () => {
      s.text = input.value; save(s);
      if (!s.text.trim()) return res.replaceChildren(emptyNote('Type a cron schedule above, or pick a common one.'));
      let c;
      try { c = cronParse(s.text); } catch (e) { return res.replaceChildren(h('p', 'tl-err', e.message)); }
      const next = cronNext(c.fields, Date.now(), 5, s.utc);
      const fieldRows = rows(c.fields.map((f) => [f.name, f.raw, f.text]));
      const fmt = (d) => d.toLocaleString(undefined, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: s.utc ? 'UTC' : undefined });
      res.replaceChildren(
        h('p', 'tl-cron-text', c.text),
        c.command ? h('p', 'tl-note', 'Command: ', h('code', '', c.command)) : '',
        box(`Next runs (${s.utc ? 'UTC' : tz})`, next.length ? rows(next.map((d) => [relative(d), fmt(d)])) : h('p', 'tl-err tl-pad', 'This schedule never runs (for example, 30 February).')),
        box('Fields', fieldRows),
      );
      for (const b of fieldRows.querySelectorAll('.tl-row-copy')) b.remove(); // nothing worth copying here
    };
    input.addEventListener('input', debounce(run));
    root.append(
      bar(h('label', 'tl-field-wrap', h('span', 'tl-box-title', 'Cron schedule'), input), pick),
      bar(seg([[false, 'Local time'], [true, 'UTC']], s.utc, (v) => { s.utc = v; run(); }, 'Time zone'),
        h('span', 'muted small', 'Most servers run cron in UTC.')),
      res,
    );
    run();
  },

  curl() {
    const s = { text: '', lang: 'javascript', ...saved };
    const input = area('Paste a curl command, e.g. from Chrome DevTools: Network → right-click → Copy as cURL', 8);
    input.value = s.text;
    const slot = h('div');
    const notes = h('div');
    const outs = {};
    const view = () => (outs[s.lang] ??= out(s.lang));
    const codeBox = box('', slot, copyBtn(() => view().text));
    const run = () => {
      s.text = input.value; save(s);
      codeBox.querySelector('.tl-box-title').textContent = CURL_LANGS[s.lang][0];
      const o = view();
      slot.replaceChildren(o.el);
      notes.replaceChildren();
      if (!s.text.trim()) return o.empty('Code appears here.');
      let req;
      try { req = parseCurl(s.text); } catch (e) { return o.error(e.message); }
      o.set(CURL_LANGS[s.lang][1](req));
      for (const n of req.notes) notes.append(h('p', 'tl-note', n));
    };
    input.addEventListener('input', debounce(run));
    root.append(
      bar(seg(Object.entries(CURL_LANGS).map(([k, [name]]) => [k, name.split(' ')[0]]), s.lang, (v) => { s.lang = v; run(); }, 'Language'), grow(),
        example(() => { input.value = EXAMPLE_CURL; run(); }), button('Clear', () => { input.value = ''; run(); input.focus(); })),
      box('cURL command', input), notes, codeBox,
    );
    run();
  },

  sql() {
    const s = { text: '', kw: 'upper', indent: '2', minify: false, ...saved };
    const input = area('Paste SQL here', 12);
    input.value = s.text;
    const o = out('sql');
    const run = () => {
      s.text = input.value; save(s);
      if (!s.text.trim()) return o.empty('Formatted SQL appears here.');
      o.set(sqlFormat(s.text, { kw: s.kw, indent: s.indent === 'tab' ? 'tab' : +s.indent, minify: s.minify }));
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
        pick('Keywords', [['upper', 'UPPER'], ['lower', 'lower'], ['keep', 'As typed']], 'kw'),
        pick('Indent', [['2', '2 spaces'], ['4', '4 spaces'], ['tab', 'Tabs']], 'indent'), grow(),
        example(() => { input.value = EXAMPLE_SQL; run(); }), button('Clear', () => { input.value = ''; run(); input.focus(); }),
        shareBtn('sql', () => o.text || input.value)),
      h('div', 'tl-two', box('Input', input), box('Formatted', o.el, copyBtn(() => o.text))),
    );
    run();
  },

  base64() {
    const s = { text: '', mode: 'encode', urlSafe: false, ...saved };
    const input = area('Type or paste text', 10);
    input.value = s.text;
    const o = out();
    const inBox = box('', input);
    const asJson = toJson(() => o.text);
    const outBox = box('', o.el, asJson, copyBtn(() => o.text));
    const run = () => {
      s.text = input.value; save(s);
      asJson.hidden = true;
      inBox.querySelector('.tl-box-title').textContent = s.mode === 'encode' ? 'Text' : 'Base64';
      outBox.querySelector('.tl-box-title').textContent = s.mode === 'encode' ? 'Base64' : 'Text';
      input.placeholder = s.mode === 'encode' ? 'Type or paste text to encode' : 'Paste Base64 to decode';
      if (!s.text) return o.empty(s.mode === 'encode' ? 'Base64 appears here.' : 'Decoded text appears here.');
      try { o.set(s.mode === 'encode' ? b64encode(s.text, s.urlSafe) : b64decode(s.text)); } catch (e) { return o.error(e.message); }
      asJson.hidden = !(s.mode === 'decode' && /^\s*[{[]/.test(o.text) && !jsonParse(o.text).error);
    };
    const modeSeg = seg([['encode', 'Encode'], ['decode', 'Decode']], s.mode, (v) => { s.mode = v; run(); }, 'Mode');
    input.addEventListener('input', debounce(run));
    root.append(
      bar(modeSeg, check('URL-safe', s.urlSafe, (v) => { s.urlSafe = v; run(); }), grow(),
        button('⇄ Swap', () => { if (!o.text) return; input.value = o.text; s.mode = s.mode === 'encode' ? 'decode' : 'encode'; modeSeg.children[s.mode === 'encode' ? 0 : 1].click(); }),
        button('Clear', () => { input.value = ''; run(); input.focus(); })),
      h('div', 'tl-two', inBox, outBox),
    );
    run();
  },

  url() {
    const s = { text: '', mode: 'encode', component: true, plus: false, ...saved };
    const input = area('Type or paste text or a URL', 6);
    input.value = s.text;
    const o = out();
    const parts = h('div');
    const run = () => {
      s.text = input.value; save(s);
      parts.replaceChildren();
      if (!s.text) return o.empty(s.mode === 'encode' ? 'Encoded text appears here.' : 'Decoded text appears here.');
      try { o.set(s.mode === 'encode' ? urlEncode(s.text, s.component) : urlDecode(s.text, s.plus)); } catch (e) { return o.error(e.message); }
      const p = urlParts(s.mode === 'encode' ? s.text : o.text);
      if (p) {
        const list = [['Protocol', p.protocol], ['Host', p.host], ['Path', p.path]];
        if (p.hash) list.push(['Fragment', p.hash]);
        parts.append(box('URL parts', rows(list)));
        if (p.params.length) parts.append(box(`Query parameters (${p.params.length})`, rows(p.params)));
      }
    };
    const opts = h('span', 'tl-opts');
    const showOpts = () => opts.replaceChildren(s.mode === 'encode'
      ? check('Encode everything (one value)', s.component, (v) => { s.component = v; run(); })
      : check('+ means space', s.plus, (v) => { s.plus = v; run(); }));
    input.addEventListener('input', debounce(run));
    root.append(
      bar(seg([['encode', 'Encode'], ['decode', 'Decode']], s.mode, (v) => { s.mode = v; showOpts(); run(); }, 'Mode'), opts, grow(),
        button('Clear', () => { input.value = ''; run(); input.focus(); })),
      box('Input', input), box('Output', o.el, copyBtn(() => o.text)), parts,
    );
    showOpts();
    run();
  },

  jwt() {
    const s = { text: '', ...saved };
    const input = area('Paste a token (eyJ...)', 5);
    input.value = s.text;
    const head = out('json'), pay = out('json');
    const claims = h('div');
    const msg = h('p', 'tl-note');
    msg.textContent = 'Decoded, not verified. Checking the signature needs the secret key, which should never leave your server.';
    const run = () => {
      s.text = input.value; save(s);
      claims.replaceChildren();
      if (!s.text.trim()) { head.empty('The header appears here.'); return pay.empty('The payload appears here.'); }
      let t;
      try { t = jwtDecode(s.text); } catch (e) { head.error(e.message); return pay.empty(''); }
      head.set(JSON.stringify(t.header, null, 2));
      pay.set(JSON.stringify(t.payload, null, 2));
      const list = [];
      const now = Date.now();
      for (const [k, label] of [['exp', 'Expires'], ['iat', 'Issued'], ['nbf', 'Not before']]) {
        if (typeof t.payload[k] !== 'number') continue;
        const d = new Date(t.payload[k] * 1000);
        let note = relative(d, now);
        if (k === 'exp') note = d < now ? `expired ${note}` : `valid, expires ${note}`;
        list.push([label, d.toLocaleString(), note]);
      }
      for (const [k, label] of [['iss', 'Issuer'], ['sub', 'Subject'], ['aud', 'Audience']]) if (t.payload[k] != null) list.push([label, String(t.payload[k])]);
      if (t.header.alg) list.push(['Algorithm', String(t.header.alg)]);
      if (list.length) claims.append(box('Claims', rows(list)));
      const exp = t.payload.exp;
      input.classList.toggle('expired', typeof exp === 'number' && exp * 1000 < now);
    };
    input.addEventListener('input', debounce(run));
    root.append(
      bar(grow(), example(() => { input.value = EXAMPLE_JWT; run(); }), button('Clear', () => { input.value = ''; run(); input.focus(); }),
        shareBtn('json', () => (pay.text ? `// header\n${head.text}\n\n// payload\n${pay.text}` : ''))),
      box('Token', input), msg,
      h('div', 'tl-two', box('Header', head.el, copyBtn(() => head.text)), box('Payload', pay.el, toJson(() => pay.text), copyBtn(() => pay.text))), claims,
    );
    run();
  },

  timestamp() {
    const s = { text: '', ...saved };
    const nowSec = h('code', 'tl-now-val'), nowMs = h('code', 'tl-now-val');
    const tick = () => { const n = Date.now(); nowSec.textContent = Math.floor(n / 1000); nowMs.textContent = n; };
    tick();
    setInterval(tick, 1000);
    const nowBox = h('div', 'tl-now',
      h('span', 'tl-now-item', h('span', 'muted small', 'Now, seconds'), nowSec, button('Copy', () => copy(nowSec.textContent))),
      h('span', 'tl-now-item', h('span', 'muted small', 'Milliseconds'), nowMs, button('Copy', () => copy(nowMs.textContent))));
    const input = h('input', 'tl-field');
    input.placeholder = 'e.g. 1764253800, 1764253800000 or 2026-11-27 14:30';
    input.value = s.text;
    input.spellcheck = false;
    const res = h('div');
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const run = () => {
      s.text = input.value; save(s);
      if (!s.text.trim()) return res.replaceChildren(emptyNote('Type a timestamp or a date above.'));
      const r = parseTime(s.text);
      if (!r) return res.replaceChildren(h('p', 'tl-err', 'Not a timestamp or a date this tool understands.'));
      const d = r.date, ms = d.getTime();
      res.replaceChildren(box(r.unit === 'date' ? 'Read as a date' : `Read as ${r.unit}`, rows([
        ['Unix seconds', String(Math.floor(ms / 1000))],
        ['Milliseconds', String(ms)],
        ['ISO 8601 (UTC)', d.toISOString()],
        ['UTC', d.toUTCString()],
        [`Local (${tz})`, d.toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'long' })],
        ['Relative', relative(d)],
      ])));
    };
    input.addEventListener('input', debounce(run));
    root.append(nowBox,
      bar(h('label', 'tl-field-wrap', h('span', 'tl-box-title', 'Timestamp or date'), input), button('Use now', () => { input.value = String(Math.floor(Date.now() / 1000)); run(); })),
      res);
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
      ['h12', q.has('h') ? q.get('h') === '12' : null], ['date', /^\d{4}-\d\d-\d\d$/.test(q.get('d')) ? q.get('d') : null], ['time', /^\d\d:\d\d$/.test(q.get('t')) ? q.get('t') : null]]
      .filter(([, v]) => v != null));
    const s = { base: here, cities: ['UTC', 'America/New_York', 'Europe/London'], h12, ...nowIn(here), ...saved, ...fromUrl };
    s.base = tzFind(s.base) || here;
    s.cities = (Array.isArray(s.cities) ? s.cities : []).filter((z) => typeof z === 'string' && tzValid(z)).slice(0, 12);
    // Someone opened a shared moment: show it in their own time too.
    if (shared && s.base !== tzFind(here) && !s.cities.includes(tzFind(here))) s.cities = [tzFind(here), ...s.cities].slice(0, 12);
    const names = tzSearchNames();
    const field = (type, label) => { const i = h('input', 'tl-field'); i.type = type; i.setAttribute('aria-label', label); return i; };
    const date = field('date', 'Date'); date.value = s.date;
    const time = field('time', 'Time'); time.value = s.time;
    const zoneField = (label, placeholder) => {
      const i = field('text', label); i.placeholder = placeholder; i.spellcheck = false;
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
    };
    // pick: run fn(zone) when a list entry is chosen, or on Enter / leaving the field.
    const pick = (i, fn) => {
      i.addEventListener('input', () => { if (/\)\s*$/.test(i.value)) { const z = tzFind(i.value); if (z) fn(z); } });
      i.addEventListener('change', () => {
        if (!i.value.trim()) return fn(null);
        const z = tzFind(i.value);
        if (!z) { toast(`No time zone found for "${i.value.trim()}". Try a city, like London or Tokyo.`); return fn(null); }
        const also = TZ_ALSO[i.value.trim().toUpperCase()];  // a bare "IST": say which one, and what else it can mean
        if (also) toast(`${i.value.trim().toUpperCase()} is taken as ${also[0][0]}. It can also mean ${also.slice(1).map(([w]) => w).join(' or ')}: pick one from the list.`);
        fn(z);
      });
    };
    const base = zoneField('Time zone of this time', 'City or time zone'); base.value = tzOption(s.base);
    pick(base, (z) => { if (z) s.base = z; base.value = tzOption(s.base); run(); });
    const add = zoneField('Add a city', 'Add a city, country or zone, e.g. Tokyo');
    const addCity = (z) => {
      if (!z) return;
      add.value = '';
      if (z === s.base || s.cities.includes(z)) return toast(`${tzCity(z)} is already in the list.`);
      if (s.cities.length >= 12) return toast('That is the most cities this page shows (12). Remove one first.');
      s.cities.push(z); run();
    };
    pick(add, addCity);
    const note = h('div');
    const res = h('div');
    const plan = h('div');
    const changes = h('div');
    let lines = [], moment = 0;
    // The page address keeps the cities and clock, so a bookmark opens the same list; a copied link adds the moment.
    const link = (withTime) => {
      const u = new URLSearchParams({ z: tzName(s.base), c: s.cities.map(tzName).join(','), h: s.h12 ? '12' : '24', ...(withTime ? { d: s.date, t: s.time } : {}) });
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
      const { rows: cells, overlap } = tzPlanner(zones, start);
      const at = Math.floor((ms - start) / 36e5);
      const grid = h('div', 'tz-grid');
      grid.setAttribute('role', 'img');
      zones.forEach((z, r) => {
        grid.append(h('span', 'tz-name', tzCity(z)));
        cells[r].forEach((c, i) => {
          // a new day starts in this hour: show its weekday, as a calendar strip would
          const day = c.h === 0 ? tzLocal(z, start + i * 36e5).wd : '';
          const label = day || (s.h12 ? [String(c.h % 12 || 12), h('small', '', c.h < 12 ? 'am' : 'pm')] : [String(c.h)]);
          const cell = h('span', 'tz-cell' + (c.work ? ' work' : c.night ? ' night' : ' edge') + (day ? ' day' : '') + (day && i ? ' mid' : ''), ...[].concat(label));
          cell.dataset.i = i;
          cell.title = `${new Intl.DateTimeFormat(undefined, { timeZone: z, weekday: 'short', hour: 'numeric', minute: '2-digit', hour12: !!s.h12 }).format(start + i * 36e5)} in ${tzCity(z)}`;
          grid.append(cell);
        });
      });
      grid.append(h('span', 'tz-name tz-all', 'Everyone'));
      overlap.forEach((on, i) => { const c = h('span', 'tz-cell' + (on ? ' all' : ' none')); c.dataset.i = i; grid.append(c); });
      if (at >= 0 && at < 24) { // the chosen hour: one band down every row
        const band = h('span', 'tz-band');
        band.style.gridColumn = `${at + 2} / span 1`; band.style.gridRow = `1 / span ${zones.length + 1}`;
        grid.append(band);
      }
      const hr = (n) => (s.h12 ? `${n % 12 || 12} ${n % 24 < 12 ? 'am' : 'pm'}` : `${pad(n % 24)}:00`);
      const ranges = tzRanges(overlap).map(([a, b]) => `${hr(a)}–${hr(b)}`);
      const summary = zones.length < 2 ? 'Add a city to see when your working hours overlap.'
        : ranges.length ? `Everyone is at work ${ranges.join(' and ')}, ${tzCity(s.base)} time.`
        : 'There is no hour when everyone is at work. Try fewer cities, or an early or late hour.';
      grid.setAttribute('aria-label', summary);
      const key = (cls, text) => h('span', 'tz-key', h('i', 'tz-cell ' + cls), text);
      const legend = h('div', 'tz-legend muted small', key('work', `Working hours, ${hr(9)} to ${hr(18)}`), key('edge', 'Early or late'), key('night', `Night, ${hr(22)} to ${hr(7)}`), key('all', 'Everyone at work'));
      const wrap = h('div', 'tz-plan', grid);
      plan.replaceChildren(box('Meeting planner', h('div', '', wrap, h('div', 'tz-foot', h('p', 'tz-sum small', summary), legend)),
        seg([[false, '24h'], [true, '12h']], !!s.h12, (v) => { s.h12 = v; run(); }, 'Clock')));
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
    const s = { pattern: '\\b(\\w+)@(\\w+)\\.com\\b', flags: 'g', text: 'Write to asha@example.com or ravi@devshire.com', repl: '', ...saved };
    const pat = h('input', 'tl-field tl-mono'); pat.value = s.pattern; pat.spellcheck = false; pat.placeholder = 'Pattern, without slashes';
    const flagBox = h('span', 'tl-opts');
    for (const [f, label] of [['g', 'g: all'], ['i', 'i: ignore case'], ['m', 'm: multiline'], ['s', 's: dot all'], ['u', 'u: unicode']]) {
      flagBox.append(check(label, s.flags.includes(f), (on) => { s.flags = on ? s.flags + f : s.flags.replace(f, ''); run(); }));
    }
    const input = area('Text to test', 8); input.value = s.text;
    const hl = h('pre', 'tl-pre tl-hl');
    const list = h('div');
    const repl = h('input', 'tl-field tl-mono'); repl.value = s.repl; repl.placeholder = 'Replace with, e.g. $2: $1 (optional)';
    const replOut = out();
    const stat = h('span', 'muted small tl-stat');
    const run = () => {
      Object.assign(s, { pattern: pat.value, text: input.value, repl: repl.value }); save(s);
      list.replaceChildren(); hl.replaceChildren();
      if (!s.pattern) { stat.textContent = ''; hl.textContent = s.text; return replOut.empty('Type a pattern above.'); }
      const r = regexRun(s.pattern, s.flags, s.text, s.repl || null);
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
    };
    for (const e of [pat, input, repl]) e.addEventListener('input', debounce(run));
    root.append(
      bar(h('label', 'tl-field-wrap', h('span', 'tl-box-title', 'Pattern'), pat), stat),
      bar(flagBox),
      h('div', 'tl-two', box('Text', input), box('Highlighted', hl)),
      list,
      bar(h('label', 'tl-field-wrap', h('span', 'tl-box-title', 'Replace'), repl)),
      box('After replace', replOut.el, copyBtn(() => replOut.text)),
    );
    run();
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
      grid.replaceChildren(...[['Words', t.words], ['Characters', t.chars], ['Without spaces', t.noSpaces], ['Sentences', t.sentences],
        ['Paragraphs', t.paragraphs], ['Lines', t.lines], ['Reading time', mins(t.readMin)], ['Speaking time', mins(t.speakMin)]]
        .map(([k, v]) => h('div', 'tl-stat-box', h('b', '', typeof v === 'number' ? v.toLocaleString() : v), h('span', 'muted small', k))));
      top.replaceChildren();
      if (t.top.length) top.append(box('Most used words (4+ letters)', rows(t.top.map(([w, n]) => [w, `${n}×`]))));
    };
    input.addEventListener('input', debounce(run, 80));
    root.append(grid, box('Text', input, button('Clear', () => { input.value = ''; run(); input.focus(); })), top);
    run();
  },

  markdown() {
    const s = { text: EXAMPLE_MD, ...saved };
    const input = area('Write Markdown', 20); input.value = s.text;
    const view = h('div', 'tl-md');
    let html = '';
    const run = () => {
      s.text = input.value; save(s);
      html = mdToHtml(s.text);
      // Safe: mdToHtml escapes every character of the input before adding its own tags.
      view.innerHTML = html || '<p class="muted">The preview appears here.</p>';
    };
    input.addEventListener('input', debounce(run, 80));
    root.append(
      bar(grow(), button('Clear', () => { input.value = ''; run(); input.focus(); }), shareBtn('markdown', () => input.value)),
      h('div', 'tl-two', box('Markdown', input, copyBtn(() => input.value)), box('Preview', view, h('span', 'muted small', 'HTML'), copyBtn(() => html))),
    );
    run();
  },

  hash() {
    const s = { text: '', expect: '', ...saved };
    const input = area('Type or paste text to hash', 6); input.value = s.text;
    const exp = h('input', 'tl-field tl-mono'); exp.value = s.expect; exp.placeholder = 'Optional: paste a hash to compare'; exp.spellcheck = false;
    const res = h('div');
    let n = 0;
    const run = async () => {
      s.text = input.value; s.expect = exp.value.trim().toLowerCase(); save(s);
      const my = ++n;
      const list = await Promise.all(HASHES.map(async (a) => [a, await hashText(s.text, a)]));
      if (my !== n) return;
      const t = rows(list);
      if (s.expect) [...t.children].forEach((r, i) => r.classList.add(list[i][1] === s.expect ? 'match' : 'nomatch'));
      res.replaceChildren(box(s.text ? 'Hashes (UTF-8)' : 'Hashes of empty text', t));
      if (s.expect && !list.some(([, v]) => v === s.expect)) res.append(h('p', 'tl-err', 'No hash matches the one you pasted.'));
    };
    input.addEventListener('input', debounce(run));
    exp.addEventListener('input', debounce(run));
    root.append(box('Text', input, button('Clear', () => { input.value = ''; run(); input.focus(); })),
      bar(h('label', 'tl-field-wrap', h('span', 'tl-box-title', 'Compare with'), exp)), res);
    run();
  },

  uuid() {
    const s = { ver: '4', count: 5, upper: false, hyphens: true, check: '', ...saved };
    const o = out();
    const count = h('input', 'tl-field tl-num'); count.type = 'number'; count.min = 1; count.max = 1000; count.value = s.count;
    const gen = () => {
      s.count = Math.min(1000, Math.max(1, parseInt(count.value, 10) || 1)); count.value = s.count; save(s);
      const list = Array.from({ length: s.count }, () => {
        let u = s.ver === '7' ? uuid7() : crypto.randomUUID();
        if (!s.hyphens) u = u.replace(/-/g, '');
        return s.upper ? u.toUpperCase() : u;
      });
      o.set(list.join('\n'));
    };
    const chk = h('input', 'tl-field tl-mono'); chk.value = s.check; chk.placeholder = 'Paste a UUID to inspect'; chk.setAttribute('aria-label', chk.placeholder); chk.spellcheck = false;
    const info = h('div');
    const inspect = () => {
      s.check = chk.value; save(s);
      if (!s.check.trim()) return info.replaceChildren();
      const r = uuidInfo(s.check);
      if (!r) return info.replaceChildren(h('p', 'tl-err', 'This is not a UUID (32 hex digits, usually in 8-4-4-4-12 groups).'));
      const list = [['Version', r.nil ? 'Nil UUID (all zeros)' : r.max ? 'Max UUID (all ones)' : `v${r.version}`]];
      if (r.date) list.push(['Created', r.date.toISOString(), relative(r.date)]);
      info.replaceChildren(rows(list));
    };
    count.addEventListener('change', gen);
    chk.addEventListener('input', debounce(inspect));
    root.append(
      bar(seg([['4', 'v4 random'], ['7', 'v7 time-ordered']], s.ver, (v) => { s.ver = v; gen(); }, 'Version'),
        h('label', 'opt', 'How many ', count), check('Upper case', s.upper, (v) => { s.upper = v; gen(); }),
        check('Hyphens', s.hyphens, (v) => { s.hyphens = v; gen(); }), grow(), button('Generate again', gen, 'primary sm')),
      box('UUIDs', o.el, copyBtn(() => o.text)),
      box('Inspect a UUID', h('div', 'tl-pad', chk, info)),
    );
    gen(); inspect();
  },

  password() {
    const KINDS = [['lower', 'a–z'], ['upper', 'A–Z'], ['digits', '0–9'], ['symbols', '!#$%']];
    const s = { length: 16, lower: true, upper: true, digits: true, symbols: true, plain: false, count: 1, ...saved };
    const o = out();
    const len = h('input', 'tl-range'); len.type = 'range'; len.min = 4; len.max = 64; len.value = s.length; len.setAttribute('aria-label', 'Length');
    const lenOut = h('b', 'tl-len');
    const count = h('input', 'tl-field tl-num'); count.type = 'number'; count.min = 1; count.max = 50; count.value = s.count;
    const meter = h('span', 'small tl-stat');
    const opts = () => ({ length: s.length, sets: KINDS.map(([k]) => k).filter((k) => s[k]), plain: s.plain });
    const gen = () => {
      s.length = +len.value; lenOut.textContent = s.length;
      s.count = Math.min(50, Math.max(1, parseInt(count.value, 10) || 1)); count.value = s.count; save(s);
      if (!opts().sets.length) { meter.textContent = ''; return o.error('Choose at least one kind of character.'); }
      o.set(Array.from({ length: s.count }, () => password(opts())).join('\n'));
      const st = passwordStrength(opts());
      meter.textContent = `${st.label} · ${st.bits} bits`;
      meter.className = 'small tl-stat ' + (st.bits < 65 ? 'bad' : 'ok');
      root.querySelector('.tl-box-title').textContent = s.count > 1 ? 'Passwords' : 'Password';
    };
    len.addEventListener('input', gen);
    count.addEventListener('change', gen);
    root.append(
      bar(h('label', 'opt tl-len-wrap', 'Length ', len, lenOut), h('label', 'opt', 'How many ', count), grow(), button('Generate again', gen, 'primary sm')),
      bar(...KINDS.map(([k, label]) => check(label, s[k], (v) => { s[k] = v; gen(); })),
        check('Avoid look-alikes (I l 1 O 0)', s.plain, (v) => { s.plain = v; gen(); })),
      h('div', 'tl-pw', box('Password', o.el, meter, copyBtn(() => o.text))),
    );
    gen();
  },

  color() {
    const s = { text: '#16794a', ...saved };
    const input = h('input', 'tl-field tl-mono'); input.value = s.text; input.spellcheck = false;
    input.placeholder = '#16794a, rgb(22, 121, 74), hsl(152, 69%, 28%) or teal';
    input.setAttribute('aria-label', 'Color');
    const pick = h('input', 'tl-color'); pick.type = 'color'; pick.setAttribute('aria-label', 'Pick a color');
    const sw = h('div', 'tl-swatch', h('span', 'tl-sw-w', 'Aa white'), h('span', 'tl-sw-b', 'Aa black'));
    const res = h('div');
    // Color names (teal, tomato…): the browser's canvas knows them all. An invalid value is ignored,
    // so it is a name only if two different starting colors both change to the same result.
    const ctx = document.createElement('canvas').getContext('2d');
    const named = (t) => { ctx.fillStyle = '#000'; ctx.fillStyle = t; const a = ctx.fillStyle; ctx.fillStyle = '#fff'; ctx.fillStyle = t; return a === ctx.fillStyle ? a : null; };
    const grade = (r) => (r >= 7 ? 'AAA, any text' : r >= 4.5 ? 'AA, any text' : r >= 3 ? 'large text only' : 'too low for text');
    const run = () => {
      s.text = input.value; save(s);
      const t = s.text.trim();
      sw.hidden = true;
      if (!t) return res.replaceChildren(emptyNote('Type or pick a color to see it as HEX, RGB and HSL.'));
      const c = colorParse(t) || (named(t) && colorParse(named(t)));
      if (!c) return res.replaceChildren(h('p', 'tl-err', 'This is not a color. Try #16794a, rgb(22, 121, 74), hsl(152, 69%, 28%) or a name like teal.'));
      const f = colorFormats(c);
      sw.hidden = false;
      sw.style.setProperty('--sw', f.rgb);
      pick.value = f.hex.slice(0, 7);
      const w = contrast(c, { r: 255, g: 255, b: 255 }), k = contrast(c, { r: 0, g: 0, b: 0 });
      res.replaceChildren(
        box('Formats', rows([['HEX', f.hex], ['RGB', f.rgb], ['HSL', f.hsl]])),
        box('Contrast as a background', rows([['White text', `${w}:1`, grade(w)], ['Black text', `${k}:1`, grade(k)]])),
      );
      for (const b of res.querySelectorAll('.tl-box:last-child .tl-row-copy')) b.remove(); // a ratio isn't worth copying
    };
    input.addEventListener('input', debounce(run));
    pick.addEventListener('input', () => { input.value = pick.value; run(); });
    root.append(
      bar(pick, h('label', 'tl-field-wrap', input), example(() => { input.value = 'hsl(200, 80%, 45%)'; run(); }),
        button('Clear', () => { input.value = ''; run(); input.focus(); })),
      sw, res,
    );
    run();
  },

  'json-ts'() {
    const s = { text: '', root: 'Root', ...saved };
    const input = area('Paste JSON', 14); input.value = s.text;
    const o = out('typescript');
    const rootIn = h('input', 'tl-field tl-mono tl-name'); rootIn.value = s.root; rootIn.spellcheck = false; rootIn.setAttribute('aria-label', 'Root type name');
    const stat = h('span', 'muted small tl-stat');
    const run = () => {
      s.text = input.value; s.root = rootIn.value; save(s);
      stat.textContent = ''; stat.className = 'muted small tl-stat';
      if (!s.text.trim()) return o.empty('TypeScript types appear here.');
      const r = jsonToTs(s.text, s.root.trim() || 'Root');
      if (r.error) { stat.textContent = 'Invalid JSON'; stat.className = 'small tl-stat bad'; return o.error(r.line ? `Line ${r.line}, column ${r.col}: ${r.error}` : r.error); }
      const n = (r.out.match(/^export /gm) || []).length;
      stat.textContent = `${n} type${n === 1 ? '' : 's'}`;
      o.set(r.out);
    };
    input.addEventListener('input', debounce(run, 200));
    rootIn.addEventListener('input', debounce(run));
    root.append(
      bar(h('label', 'opt', 'Root name ', rootIn), grow(),
        example(() => { input.value = jsonFormat(EXAMPLE_JSON).out; run(); }),
        button('Clear', () => { input.value = ''; run(); input.focus(); })),
      h('div', 'tl-two', box('JSON', input), box('TypeScript', o.el, stat, copyBtn(() => o.text))),
    );
    run();
  },

  'number-base'() {
    const COMMON = { 2: 'Binary (2)', 8: 'Octal (8)', 10: 'Decimal (10)', 16: 'Hex (16)' };
    const s = { text: '', from: '10', group: false, prefix: false, upper: false, ...saved };
    const input = h('input', 'tl-field tl-mono'); input.value = s.text; input.spellcheck = false;
    input.placeholder = 'Type a number, like 255, 0xff or 0b1010'; input.setAttribute('aria-label', 'Number');
    const from = h('select');
    for (const b of [2, 8, 10, 16]) from.append(new Option(COMMON[b], b));
    for (let b = 2; b <= 36; b++) if (!COMMON[b]) from.append(new Option(`Base ${b}`, b));
    from.value = s.from;
    const res = h('div');
    const group = (t, b) => {
      const n = { 2: 4, 8: 3, 10: 3, 16: 4 }[b];
      if (!s.group || !n) return t;
      return t.replace(/[\da-z]+/i, (d) => d.replace(new RegExp(`\\B(?=(.{${n}})+$)`, 'g'), b === 10 ? ',' : ' '));
    };
    const run = () => {
      s.text = input.value; s.from = from.value; save(s);
      if (!s.text.trim()) return res.replaceChildren(emptyNote('Type a number to see it in binary, octal, decimal and hex.'));
      let n;
      try { n = baseParse(s.text, +s.from); } catch (e) { return res.replaceChildren(h('p', 'tl-err', e.message)); }
      const show = (b, pre = '') => {
        let t = group(baseFormat(n, b), b);
        if (s.upper) t = t.toUpperCase();
        return s.prefix && pre ? t.replace(/^-?/, (m) => m + pre) : t;
      };
      const bits = baseFormat(n < 0n ? -n : n, 2).length;
      const list = [['Binary', show(2, '0b'), `${bits} bit${bits === 1 ? '' : 's'}`], ['Octal', show(8, '0o')], ['Decimal', show(10)], ['Hex', show(16, '0x')]];
      if (!COMMON[s.from]) list.push([`Base ${s.from}`, show(+s.from)]);
      res.replaceChildren(box('Result', rows(list)));
    };
    input.addEventListener('input', debounce(run));
    from.addEventListener('change', run);
    root.append(
      bar(h('label', 'opt', 'From ', from), h('label', 'tl-field-wrap', input), example(() => { input.value = '0x1F4'; run(); }),
        button('Clear', () => { input.value = ''; run(); input.focus(); })),
      bar(check('Group digits', s.group, (v) => { s.group = v; run(); }), check('Prefixes (0b, 0o, 0x)', s.prefix, (v) => { s.prefix = v; run(); }),
        check('Upper case', s.upper, (v) => { s.upper = v; run(); })),
      res,
    );
    run();
  },
};

const size = (t) => { const b = new TextEncoder().encode(t).length; return b < 1024 ? `${b} B` : `${(b / 1024).toFixed(1)} KB`; };

const EXAMPLE_JSON = '{"order":{"id":"A-1042","placed":"2026-11-27T10:15:00Z","items":[{"sku":"TEA-01","qty":2,"price":249},{"sku":"MUG-07","qty":1,"price":399}],"paid":true,"coupon":null}}';
const EXAMPLE_JSON_B = '{"order":{"placed":"2026-11-27T10:15:00Z","id":"A-1042","items":[{"sku":"TEA-01","qty":3,"price":249},{"sku":"MUG-07","qty":1,"price":399}],"paid":true,"coupon":"WINTER10","gift":true}}';
const EXAMPLE_ROWS = '[{"id":1,"name":"Asha","city":"Pune","team":{"name":"Web","lead":true}},{"id":2,"name":"Ravi, K","city":"Delhi","team":{"name":"Data","lead":false}},{"id":3,"name":"Meera","city":"Chennai","tags":["new","remote"]}]';
const EXAMPLE_CSV = 'id,name,city,joined\n1,Asha,Pune,2024-03-01\n2,"Ravi, K",Delhi,2025-07-15\n3,Meera,Chennai,2026-01-10\n';
const EXAMPLE_MD = '# Release notes\n\nVersion **4.5** adds six tools. See [all tools](https://devshire.in/tools).\n\n- [x] Regex tester\n- [x] Markdown preview\n- [ ] Something next\n\n| Tool | Runs in |\n|---|---|\n| Hash | your browser |\n\n> Nothing is uploaded.\n\n```js\nconst id = crypto.randomUUID();\n```\n';
const EXAMPLE_CURL = "curl 'https://api.example.com/v1/orders?limit=10' \\\n  -H 'Authorization: Bearer YOUR_TOKEN' \\\n  -H 'Content-Type: application/json' \\\n  --data-raw '{\"sku\":\"TEA-01\",\"qty\":2,\"gift\":false}'";
const EXAMPLE_SQL = "select o.id, c.name, sum(i.qty * i.price) as total from orders o join customers c on c.id = o.customer_id left join items i on i.order_id = o.id where o.placed_at >= '2026-01-01' and (o.status = 'paid' or o.status = 'shipped') group by o.id, c.name having sum(i.qty * i.price) > 500 order by total desc limit 20;";
const EXAMPLE_JWT = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyXzQyIiwibmFtZSI6IkFzaGEiLCJyb2xlIjoiZWRpdG9yIiwiaWF0IjoxNzY0MjI0MDAwLCJleHAiOjE3NjQyMjc2MDB9.2kBmmLd6Gx8h8cB7cxJ2yr6t3rM1XYk8q1Yx2n8Jt0Q';

// ready shows the guide (hidden by CSS until now), even if a tool fails to draw.
try {
  if (TOOLS[id]) {
    root.replaceChildren();
    TOOLS[id]();
  }
} finally {
  root.dataset.ready = '';
}

// Phones show the tool list as a sideways strip; scroll it so the current tool is in view.
const side = document.querySelector('.tl-side'), here = side?.querySelector('a.on');
if (here && side.scrollWidth > side.clientWidth) side.scrollLeft += here.getBoundingClientRect().left - side.getBoundingClientRect().left - 16;
