const start = document.getElementById('start');
const error = document.getElementById('error');

start.addEventListener('click', async () => {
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
});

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

// Hero workbench: tabs play one short demo each. The active tab's progress bar is a CSS animation;
// when it ends we move on, so hover/focus (which pause it) also pause the tour, and reduced motion
// (no animation) means no autoplay. Clicking a tab stops the tour.
const bench = document.querySelector('.bench');
if (bench) {
  const tabs = [...bench.querySelectorAll('.bench-tabs [role="tab"]')];
  function pick(tab, focus) {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute('aria-selected', on);
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).classList.toggle('on', on);
    }
    if (focus) tab.focus();
  }
  for (const t of tabs) {
    t.addEventListener('click', () => { bench.classList.add('manual'); pick(t); });
    t.addEventListener('animationend', () => pick(tabs[(tabs.indexOf(t) + 1) % tabs.length]));
    t.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      bench.classList.add('manual');
      pick(tabs[(tabs.indexOf(t) + step + tabs.length) % tabs.length], true);
    });
  }
  document.querySelector('[data-start]').addEventListener('click', (e) => { e.preventDefault(); start.click(); });

  // Real values in the visitor's own time zone.
  const clock = (d, tz) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: tz ? undefined : '2-digit', timeZone: tz });
  document.getElementById('jwt-exp').textContent = new Date(1893456000e3).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) + ' your time';
  const zones = [['Your time', undefined], ['London', 'Europe/London'], ['New York', 'America/New_York'], ['Tokyo', 'Asia/Tokyo']];
  function tick() {
    const d = new Date();
    document.getElementById('t-now').textContent = Math.floor(d / 1000);
    document.getElementById('t-date').textContent = d.toLocaleDateString([], { dateStyle: 'full' });
    document.getElementById('t-zones').replaceChildren(...zones.map(([name, tz]) => {
      const li = document.createElement('li');
      const n = document.createElement('span'); n.textContent = name;
      const b = document.createElement('b'); b.textContent = clock(d, tz);
      li.append(n, b);
      return li;
    }));
  }
  tick(); setInterval(tick, 1000);

  // The "Try it" box: same detector as page-wide paste, shown inline.
  const box = document.getElementById('paste-box');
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
