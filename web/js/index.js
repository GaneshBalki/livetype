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
  const log = (i) => { const li = events[i].cloneNode(true); li.querySelector('time').textContent = elapsed(); li.classList.add('new'); feed.append(li); };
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
    t0 = Date.now(); clearInterval(tick); tick = setInterval(() => { clock.textContent = elapsed(); }, 250);
    const you = mkCaret('you');
    await wait(400, id); log(0);
    const first = lines[2].cloneNode(true);
    first.querySelector('#stage-fix').replaceChildren(Object.assign(document.createElement('i'), { className: 'ts', textContent: '"Hello, "' }), ' + name');
    for (const k of [0, 1, 2, 3]) {
      await typeNode(k === 2 ? first : lines[k], code.children[k], you, id, 22);
      if (k === 0) { watching(1); log(1); }
      if (k === 1) { watching(3); log(2); }
      await wait(160, id);
    }
    await wait(500, id); log(3);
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
if (box) {
  const hit = document.getElementById('paste-hit');
  let found = null;
  box.addEventListener('input', async () => {
    const { detectPaste, openTool } = await import('./toolcore.js');
    found = box.value.trim() && detectPaste(box.value);
    hit.hidden = !box.value.trim();
    hit.replaceChildren();
    if (!found) { hit.textContent = 'Not sure what that is yet. Try a JWT, JSON, a timestamp, a curl command or a colour.'; return; }
    const go = document.createElement('button');
    go.type = 'button'; go.className = 'primary sm';
    go.textContent = `Open in ${found.name}`;
    go.addEventListener('click', () => openTool(found.slug, found.state));
    hit.append(`Looks like ${found.what}.`, go);
  });
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter') hit.querySelector('button')?.click(); });
}

// Two light rays on the home grid, on a new route each round (lights.js). None for reduced motion.
const heroTop = document.querySelector('.hero-top');
if (heroTop && !matchMedia('(prefers-reduced-motion: reduce)').matches) import('./lights.js').then((m) => m.start(heroTop));
