const error = document.getElementById('error');

// Both "Start a live session" buttons (hero and the closing band) start the same way.
document.querySelectorAll('[data-start]').forEach((start) => start.addEventListener('click', async () => {
  start.disabled = true;
  error.hidden = true;
  try {
    const res = await fetch('/api/rooms', { method: 'POST' });
    if (!res.ok) throw new Error(await res.text());
    location.href = (await res.json()).hostUrl;
  } catch (e) {
    error.textContent = e.message || 'Could not start a session.';
    error.hidden = false;
    start.disabled = false;
  }
}));

// Paste anywhere on the home page (outside a text field) to get offered the matching tool.
// toolcore.js is loaded only on the first paste, so the home page stays light.
let hint = null;
addEventListener('paste', async (e) => {
  if (e.target.closest?.('input, textarea, [contenteditable]')) return;
  const text = e.clipboardData?.getData('text/plain') || '';
  if (!text.trim()) return;
  const { detectPaste, openTool } = await import('./toolcore.js');
  const hit = detectPaste(text);
  hint?.remove(); hint = null;
  if (!hit) return;
  hint = document.createElement('div');
  hint.className = 'paste-hint';
  hint.setAttribute('role', 'status');
  const msg = document.createElement('span');
  msg.textContent = `Looks like ${hit.what}.`;
  const go = document.createElement('button');
  go.type = 'button'; go.className = 'primary sm';
  go.textContent = `Open in ${hit.name}`;
  go.addEventListener('click', () => openTool(hit.slug, hit.state));
  const no = document.createElement('button');
  no.type = 'button'; no.className = 'ghost sm'; no.textContent = '✕';
  no.setAttribute('aria-label', 'Dismiss');
  no.addEventListener('click', () => { hint.remove(); hint = null; });
  hint.addEventListener('keydown', (k) => { if (k.key === 'Escape') no.click(); });
  hint.append(msg, go, no);
  document.body.append(hint);
  go.focus();
});

// Hero stage: an example session acts itself out once, then offers Replay. The HTML already holds
// the end state (no JS, reduced motion); the script empties it and plays it back.
const stage = document.querySelector('.stage');
if (stage) {
  const $ = (id) => document.getElementById(id);
  const [code, feed, paste, who, clock, replay, pen, fix, doc] = ['stage-code', 'stage-feed', 'stage-paste', 'stage-who', 'stage-clock', 'stage-replay', 'stage-pen', 'stage-fix', 'stage-doc'].map($);
  const lines = [...code.children].map((li) => li.cloneNode(true));
  const fixed = fix.cloneNode(true);
  const events = [...feed.children].map((li) => li.cloneNode(true));
  const names = { you: 'You', asha: 'Asha' };
  let run = 0; // bumps on every replay; an older run stops at its next wait
  const wait = (ms, id) => new Promise((ok, stop) => setTimeout(() => (id === run ? ok() : stop()), ms));
  const mkCaret = (name) => { const c = document.createElement('span'); c.className = `caret c-${name}`; c.dataset.who = names[name]; return c; };
  // Types src's text into dest, rebuilding src's tags (syntax colours) around the caret as it goes.
  const typeNode = async (src, dest, c, id, ms) => {
    for (const n of src.childNodes) {
      if (n.nodeType === 3) { dest.append(c); for (const ch of n.data) { c.before(ch); await wait(ms + Math.random() * ms, id); } }
      else { const el = n.cloneNode(false); dest.append(el); await typeNode(n, el, c, id, ms); dest.append(c); }
    }
  };
  let t0 = 0, tick = 0;
  const elapsed = () => { const n = Math.floor((Date.now() - t0) / 1000); return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`; };
  const log = (i, at) => { const li = events[i].cloneNode(true); li.querySelector('time').textContent = at || elapsed(); li.classList.add('new'); feed.append(li); };
  const watching = (n) => {
    who.querySelectorAll('i').forEach((el, k) => el.classList.toggle('off', k >= n));
    who.querySelector('span').textContent = n ? `${n} watching` : 'waiting for viewers';
    stage.classList.toggle('quiet', n < 2); // hides Ravi's and Mei's pointers until they join
  };
  const holder = (name) => { pen.className = `stage-pen c-${name}`; pen.textContent = name === 'you' ? 'You have the pen' : `${names[name]} has the pen`; };
  const react = (emoji, from) => {
    const r = Object.assign(document.createElement('span'), { className: 'stage-react', textContent: emoji });
    const p = $(from).getBoundingClientRect(), d = doc.getBoundingClientRect();
    r.style.left = `${p.left - d.left}px`; r.style.top = `${p.top - d.top}px`;
    doc.append(r); setTimeout(() => r.remove(), 2500);
  };

  async function play(id) {
    [...code.children].forEach((li) => li.replaceChildren());
    feed.replaceChildren(); replay.hidden = true; paste.className = 'stage-paste wait';
    watching(0); holder('you');
    // It opens mid-session (code written, three watching), so the window is never empty.
    t0 = Date.now() - 5000; clearInterval(tick); tick = setInterval(() => { clock.textContent = elapsed(); }, 250);
    const you = mkCaret('you');
    const first = lines[2].cloneNode(true);
    first.querySelector('#stage-fix').replaceChildren(Object.assign(document.createElement('i'), { className: 'ts', textContent: '"Hello, "' }), ' + name');
    [lines[0], lines[1], first, lines[3]].forEach((l, k) => code.children[k].replaceChildren(...[...l.cloneNode(true).childNodes]));
    code.children[2].append(you); // end of line 3: its name tag then sits clear of the code above
    watching(3); log(0, '00:00'); log(1, '00:02'); log(2, '00:04');
    await wait(1200, id); log(3);
    await wait(900, id); you.remove(); holder('asha'); log(4);
    // Asha has the pen: she selects the string concatenation and rewrites it as a template string
    const live = code.querySelector('#stage-fix'), asha = mkCaret('asha');
    live.after(asha); await wait(500, id);
    live.classList.add('sel'); await wait(700, id);
    live.classList.remove('sel'); live.replaceChildren(); live.classList.add('by');
    await typeNode(fixed, live, asha, id, 45);
    await wait(500, id); asha.remove(); log(5);
    await wait(300, id); react('👏', 'ptr-ravi'); log(6);
    await wait(900, id); live.classList.remove('by'); holder('you');
    await typeNode(lines[5], code.children[5], you, id, 18);
    await wait(350, id); paste.className = 'stage-paste'; log(7);
    await wait(1800, id); react('❤️', 'ptr-mei'); await wait(500, id); log(8);
    clearInterval(tick); replay.hidden = false;
  }
  const go = () => { const id = ++run; play(id).catch(() => {}); };
  replay.addEventListener('click', go);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) go();
}

// The "Your turn" box: same detector as page-wide paste, shown inline.
const box = document.getElementById('paste-box');
// Its placeholder types a few example inputs, one after another, until the box is used.
if (box && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const samples = ['eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9…', '{"id": 42, "name": "Asha"}', '1767225600', '*/15 9-17 * * 1-5', 'curl -X POST https://api.example.com/users', '#16794a'];
  const base = box.placeholder;
  let i = 0, n = 0, back = false, stop = false;
  const step = () => {
    if (stop) return;
    const s = samples[i];
    n += back ? -1 : 1;
    box.placeholder = s.slice(0, n) || base;
    let ms = back ? 18 : 55;
    if (!back && n >= s.length) { back = true; ms = 1800; }
    else if (back && n <= 0) { back = false; i = (i + 1) % samples.length; ms = 500; }
    setTimeout(step, ms);
  };
  const end = () => { stop = true; box.placeholder = base; };
  box.addEventListener('focus', end, { once: true });
  setTimeout(step, 1500);
}
if (box) {
  const hit = document.getElementById('paste-hit');
  let found = null;
  box.addEventListener('input', async () => {
    const core = await import('./toolcore.js');
    found = box.value.trim() && core.detectPaste(box.value);
    hit.hidden = !box.value.trim();
    hit.replaceChildren();
    hit.classList.toggle('has-pv', !!found);
    if (!found) { hit.textContent = 'Not sure what that is yet. Try a JWT, JSON, a timestamp, a curl command or a colour.'; return; }
    const go = document.createElement('button');
    go.type = 'button'; go.className = 'primary sm';
    go.textContent = `Open in ${found.name} →`;
    go.addEventListener('click', () => core.openTool(found.slug, found.state));
    const head = document.createElement('span');
    head.className = 'pv-head';
    const tag = document.createElement('b');
    tag.textContent = found.what.replace(/^an? /, '');
    let fields = [];
    try { fields = decode(core, found, box.value.trim()); } catch { fields = []; }
    head.append(tag, fields.length ? 'decoded in your browser' : 'recognised in your browser');
    const grid = document.createElement('dl');
    grid.className = 'pv';
    for (const [k, v, swatch] of fields) {
      const d = document.createElement('div');
      const dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = k; dd.textContent = v;
      if (swatch) { const sw = document.createElement('i'); sw.className = 'pv-sw'; sw.style.setProperty('background', swatch); dd.prepend(sw); }
      d.append(dt, dd); grid.append(d);
    }
    hit.append(head, ...(fields.length ? [grid] : []), go);
  });
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter') hit.querySelector('button')?.click(); });
  // Example chips: fill the box with a sample and decode it, as if pasted.
  document.querySelectorAll('.hm-try [data-ex]').forEach((b) => b.addEventListener('click', () => { box.value = b.dataset.ex; box.dispatchEvent(new Event('input')); }));
}

// decode: a few [label, value] pairs that show what the pasted text holds, using the tools' own readers.
// Everything stays on this page; nothing is sent anywhere.
function decode(core, found, text) {
  const when = (d) => d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  const rel = (ms) => {
    const s = Math.round((ms - Date.now()) / 1000), a = Math.abs(s);
    const [n, u] = a < 60 ? [s, 'second'] : a < 3600 ? [s / 60, 'minute'] : a < 86400 ? [s / 3600, 'hour'] : a < 2592000 ? [s / 86400, 'day'] : a < 31536000 ? [s / 2592000, 'month'] : [s / 31536000, 'year'];
    return new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }).format(Math.round(n), u);
  };
  const short = (v) => { const t = typeof v === 'string' ? v : JSON.stringify(v); return t.length > 32 ? t.slice(0, 31) + '…' : t; };
  switch (found.slug) {
    case 'jwt': {
      const { header, payload } = core.jwtDecode(text);
      const out = [['alg', header.alg || '?']];
      if (!payload) return [...out, ['type', 'encrypted (JWE)']];
      for (const k of ['sub', 'name', 'email', 'iss']) if (payload[k] != null && out.length < 4) out.push([k, short(payload[k])]);
      if (typeof payload.exp === 'number') out.push([payload.exp * 1000 < Date.now() ? 'expired' : 'expires', rel(payload.exp * 1000)]);
      return out;
    }
    case 'json': {
      const v = core.jsonParse(text).value;
      if (Array.isArray(v)) return [['type', 'array'], ['items', String(v.length)], ['first', short(v[0] ?? '')]];
      const keys = Object.keys(v);
      return [['type', 'object'], ['keys', String(keys.length)], ['fields', short(keys.slice(0, 4).join(', '))]];
    }
    case 'timestamp': {
      const t = core.parseTime(text);
      return t ? [['your time', when(t.date)], ['UTC', t.date.toISOString().replace('T', ' ').slice(0, 19)], ['when', rel(t.date.getTime())], ['read as', t.unit]] : [];
    }
    case 'uuid': {
      const u = core.uuidInfo(text);
      return [['version', 'v' + u.version], ['variant', u.variant], ...(u.date ? [['made', when(u.date)]] : [])];
    }
    case 'url': {
      const u = core.urlParts(text);
      return u ? [['host', u.host], ['path', short(u.path)], ...u.params.slice(0, 3).map(([k, v]) => [k, short(v)])] : [];
    }
    case 'color': {
      const f = core.colorInfo(core.colorRead(text));
      return [['hex', f.hex, f.hex], ['rgb', f.rgb], ['hsl', f.hsl]];
    }
    case 'cron': {
      const c = core.cronParse(text);
      const next = core.cronNext(c, Date.now(), 2, Intl.DateTimeFormat().resolvedOptions().timeZone);
      return [['means', c.text.replace(/\.$/, '')], ...next.map((r, i) => [i ? 'then' : 'next run', when(r.date)])];
    }
    default: return [];
  }
}

// Control-room tiles: small live readings, all computed on this page. Each tile links to its tool.
if (document.getElementById('b-now')) {
  const $ = (id) => document.getElementById(id);
  const dark = () => document.documentElement.dataset.theme === 'dark';
  const cols = { light: ['#16794a', '#1f6fd1', '#7c4ddb', '#b26a00', '#c2367f'], dark: ['#34c77b', '#5aa9ff', '#b197fc', '#f5b545', '#f37ab8'] };
  const words = ['Decode the rest', 'Share code live', 'Hello, Asha!', 'DevShire'];
  const p2 = (n) => String(n).padStart(2, '0');
  let t = 0;
  const tick = () => {
    const now = new Date(), s = Math.floor(now / 1000);
    $('b-now').textContent = s;
    $('b-utc').textContent = `${now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}, ${now.toISOString().slice(11, 19)} UTC`;
    const left = 900 - (s % 900);
    $('b-cron').textContent = `${p2(Math.floor(left / 60))}:${p2(left % 60)}`;
    if (t++ % 3) return;
    const k = (t / 3) | 0;
    $('b-uuid').textContent = crypto.randomUUID?.() ?? $('b-uuid').textContent;
    const w = words[k % words.length];
    $('b-txt').textContent = w; $('b-b64').textContent = btoa(w);
    const c = cols[dark() ? 'dark' : 'light'][k % 5];
    $('b-sw').style.setProperty('background', c); $('b-hex').textContent = c;
    $('b-rgb').textContent = `rgb(${[1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)).join(' ')})`;
  };
  tick(); setInterval(tick, 1000);
}
