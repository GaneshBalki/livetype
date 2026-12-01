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
