// Shared by the host and viewer pages: DOM helpers, a reconnecting websocket
// and the editor sync used by whoever holds the pen.

import { render } from './sanitize.js';
import { LANGS, parseCode, codeHtml, codeView, codeInput, paint } from './code.js';
export { render };

export const $ = (id) => document.getElementById(id);
export const roomId = decodeURIComponent(location.pathname.split('/')[2] || '');

const MAX_MESSAGE_BYTES = 256 * 1024;
const SEND_EVERY_MS = 50;

// connect sends hello() on every (re)connect and retries with backoff
// 1s, 2s, 4s ... 15s. Close codes 4000-4999 mean the session is over.
export function connect({ hello, onMessage, onStatus }) {
  const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/${encodeURIComponent(roomId)}`;
  let ws;
  let delay = 1000;
  let over = false; // proxies may drop close frames, so the server also says "closed"

  function open() {
    ws = new WebSocket(url);
    ws.onopen = () => ws.send(JSON.stringify(hello()));
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.type === 'closed') {
        over = true;
        onStatus('ended', m.reason || 'This session has ended.');
        ws.close();
        return;
      }
      if (m.type === 'welcome') {
        delay = 1000;
        onStatus('live');
      }
      onMessage(m);
    };
    ws.onclose = (e) => {
      if (over) return;
      if (e.code >= 4000 && e.code < 5000) {
        onStatus('ended', e.reason || 'This session has ended.');
        return;
      }
      onStatus('reconnecting');
      setTimeout(open, delay);
      delay = Math.min(delay * 2, 15000);
    };
  }
  open();

  return {
    send(msg) {
      if (ws.readyState !== WebSocket.OPEN) return false;
      ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg));
      return true;
    },
  };
}

// makeEditor syncs a contenteditable element with the server. Typing sends the
// whole HTML at most every 50 ms, and always sends the final state. Snapshots
// never touch the element while we hold the pen, so the cursor does not jump.
export function makeEditor(el, conn, onTooLarge) {
  let writable = false;
  let known = ''; // the text the server has, as far as we know
  let timer = null;
  let lang = ''; // set while the document is code
  const input = codeInput();

  const read = () => (lang ? codeHtml(lang, input.value) : el.innerHTML);

  // show displays html; while writable, code gets the editable textarea.
  function show(html) {
    const code = parseCode(html);
    lang = code ? code.lang : '';
    el.contentEditable = writable && !lang;
    el.classList.toggle('has-code', !!lang);
    if (lang && writable) {
      input.value = code.code;
      el.replaceChildren(codeView(lang, code.code, input));
    } else {
      render(el, html);
    }
    api.onMode?.(lang);
  }

  function flush() {
    clearTimeout(timer);
    timer = null;
    const text = read();
    if (!writable || text === known) return;
    const msg = JSON.stringify({ type: 'update', text });
    if (new Blob([msg]).size > MAX_MESSAGE_BYTES) {
      onTooLarge();
      return;
    }
    if (conn.send(msg)) known = text;
  }
  const schedule = () => {
    if (writable && !timer) timer = setTimeout(flush, SEND_EVERY_MS);
  };

  // Pasted content arrives as plain text so foreign markup never enters the doc.
  el.addEventListener('paste', (e) => {
    if (e.target === input) return; // a textarea pastes plain text already
    e.preventDefault();
    document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
  });

  el.addEventListener('input', schedule);
  input.addEventListener('input', () => paint(el.querySelector('.code'), lang, input.value)); // bubbles to el, which sends it

  const api = {
    flush,
    get writable() { return writable; },
    get text() { return writable ? read() : known; },
    get lang() { return lang; },

    // After a reconnect, keep local edits if we held the pen before and still
    // do: nobody else can have written in between, so ours are the newest.
    welcome(text, canWrite) {
      const keep = writable && canWrite;
      writable = canWrite;
      known = text;
      if (keep) flush();
      else show(text);
    },

    // load replaces the document with html (used to open a diff in a new session).
    load(html) {
      if (!writable) return;
      show(html);
      flush();
    },

    snapshot(text) {
      known = text;
      if (!writable) show(text);
    },

    // A change of writer replaces the editor with the server's text.
    setWritable(canWrite) {
      if (canWrite === writable) return;
      clearTimeout(timer);
      timer = null;
      writable = canWrite;
      show(known);
    },

    // setMode switches the writer's document between rich text ('') and a
    // code language. The text is kept; formatting is dropped going to code.
    setMode(next) {
      if (!writable || next === lang) return;
      const plain = lang ? input.value : el.innerText.replace(/\n$/, '');
      if (next) {
        show(codeHtml(next, plain));
      } else {
        show('');
        el.textContent = plain;
      }
      flush();
      (lang ? input : el).focus();
    },
  };
  return api;
}

// Starts a live session that opens with this HTML (from the tool pages and /diff).
// Asks first: the text goes through our server to everyone who has the viewer link.
// Likely secrets (keys, tokens, passwords) are found on this device and replaced with [hidden] first.
const SEED_MAX = 190_000; // what fits in one session update
export async function startLive(html, btn) {
  if (html.length > SEED_MAX) return toast('This is too large for a live session (about 190 KB at most).');
  const { redactSecrets } = await import('./toolcore.js');
  const { text, found } = redactSecrets(html);
  html = text;
  const hidden = found.length ? `\n\nFound and hidden: ${found.join(', ')}. They are replaced with [hidden] in the session; your own copy is not changed. Check for anything else that is private.` : '';
  if (!confirm(`Start a live session with this text?\n\nIt goes through the DevShire server to everyone who has the viewer link.${hidden || ' Take out any passwords, keys or tokens first.'}`)) return;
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

let toastTimer;
export function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 4000);
}

export function copy(text) {
  navigator.clipboard.writeText(text).then(
    () => toast('Copied to clipboard.'),
    () => toast('Copy failed. Select the text and copy it manually.'),
  );
}

export function setStatus(state, label) {
  const el = $('status');
  el.dataset.state = state;
  el.textContent = label;
}

export function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

// ---------- formatting toolbar ----------

const FONTS = ['System UI', 'Monospace', 'Arial', 'Georgia', 'Times New Roman', 'Courier New', 'Verdana', 'Trebuchet MS'];
const FONT_STACKS = { Monospace: 'ui-monospace, Menlo, Consolas, monospace', 'System UI': 'system-ui, sans-serif' };
// execCommand('fontSize') only takes levels 1-7; these are their pixel sizes.
const SIZES = [10, 13, 16, 18, 24, 32, 48];
const TOGGLES = [
  ['bold', '<b>B</b>', 'Bold (Ctrl+B)'],
  ['italic', '<i>I</i>', 'Italic (Ctrl+I)'],
  ['underline', '<u>U</u>', 'Underline (Ctrl+U)'],
  ['strikeThrough', '<s>ab</s>', 'Strikethrough'],
  ['subscript', '<span>x<sub>2</sub></span>', 'Subscript'],
  ['superscript', '<span>x<sup>2</sup></span>', 'Superscript'],
];

// makeToolbar returns a Word-style font toolbar that formats the selection in el.
let ddCount = 0;
// A flat dropdown: a button plus a listbox with a check on the current item.
// It acts like a <select> to the rest of the code (.value, 'change' event).
// The list lives in <body> (or `into`) with fixed position, so the toolbar's
// horizontal scroll on phones never clips it.
export function dropdown(label, options, onChange, into = document.body) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'tool dd';
  b.title = label;
  b.setAttribute('aria-label', label);
  b.setAttribute('aria-haspopup', 'listbox');
  b.setAttribute('aria-expanded', 'false');
  b.innerHTML = '<span class="dd-val"></span><svg class="icon dd-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  const list = document.createElement('div');
  list.className = 'dd-menu';
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', label);
  list.tabIndex = -1;
  list.hidden = true;
  const id = `dd${++ddCount}`;
  const items = options.map(([value, text], i) => {
    const o = document.createElement('div');
    o.id = `${id}-${i}`;
    o.className = 'dd-opt';
    o.setAttribute('role', 'option');
    o.dataset.value = value;
    o.innerHTML = '<span></span><svg class="icon dd-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 10 17 19 7"/></svg>';
    o.firstChild.textContent = text;
    o.addEventListener('mousedown', (e) => e.preventDefault());
    o.addEventListener('click', () => pick(value));
    return o;
  });
  list.append(...items);
  into.append(list); // a modal <dialog> passes itself: the page behind it is inert
  let cur = '', active = 0;
  const idx = (v) => Math.max(0, items.findIndex((o) => o.dataset.value === String(v)));
  Object.defineProperty(b, 'value', {
    get: () => cur,
    set(v) {
      cur = String(v);
      const i = idx(cur);
      b.firstChild.textContent = items[i].firstChild.textContent;
      items.forEach((o, j) => o.setAttribute('aria-selected', j === i));
    },
  });
  b.value = options[0][0];
  const move = (i) => {
    items[active].classList.remove('active');
    active = (i + items.length) % items.length;
    items[active].classList.add('active');
    list.setAttribute('aria-activedescendant', items[active].id);
    items[active].scrollIntoView({ block: 'nearest' });
  };
  const place = () => {
    const r = b.getBoundingClientRect(), w = Math.max(r.width, 168);
    const below = innerHeight - r.bottom - 12, above = r.top - 12;
    const up = below < 200 && above > below;
    list.style.maxHeight = `${Math.min(480, up ? above : below)}px`;
    list.style.minWidth = `${w}px`;
    list.style.left = `${Math.max(8, Math.min(r.left, innerWidth - w - 8))}px`;
    list.style.top = up ? 'auto' : `${r.bottom + 4}px`;
    list.style.bottom = up ? `${innerHeight - r.top + 4}px` : 'auto';
  };
  const open = () => {
    for (const m of document.querySelectorAll('.dd-menu:not([hidden])')) m.dispatchEvent(new Event('dd-close'));
    list.hidden = false;
    b.setAttribute('aria-expanded', 'true');
    place();
    move(idx(cur));
    list.focus({ preventScroll: true });
  };
  const close = (refocus) => {
    if (list.hidden) return;
    list.hidden = true;
    b.setAttribute('aria-expanded', 'false');
    if (refocus) b.focus({ preventScroll: true });
  };
  function pick(v) {
    close(false);
    if (String(v) === cur) return;
    b.value = v;
    onChange(cur);
  }
  list.addEventListener('dd-close', () => close(false));
  b.addEventListener('mousedown', (e) => e.preventDefault()); // keep the editor's selection
  b.addEventListener('click', () => (list.hidden ? open() : close(true)));
  b.addEventListener('keydown', (e) => {
    if (['ArrowDown', 'ArrowUp'].includes(e.key)) e.preventDefault(), open();
  });
  b.addEventListener('change', () => onChange(b.value)); // code may set .value and fire 'change', as with a <select>
  list.addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === 'ArrowDown') move(active + 1);
    else if (k === 'ArrowUp') move(active - 1);
    else if (k === 'Home') move(0);
    else if (k === 'End') move(items.length - 1);
    else if (k === 'Enter' || k === ' ') pick(items[active].dataset.value);
    else if (k === 'Escape') close(true);
    else if (k === 'Tab') return close(false);
    else if (k.length === 1) { // type-ahead: the next item starting with that letter
      const t = (o) => o.textContent.toLowerCase().startsWith(k.toLowerCase());
      const n = items.findIndex((o, j) => j > active && t(o));
      const f = n >= 0 ? n : items.findIndex(t);
      if (f >= 0) move(f);
    } else return;
    e.preventDefault();
  });
  list.addEventListener('focusout', (e) => { if (!list.contains(e.relatedTarget) && e.relatedTarget !== b) close(false); });
  document.addEventListener('pointerdown', (e) => { if (!list.contains(e.target) && !b.contains(e.target)) close(false); });
  addEventListener('resize', () => close(false));
  document.addEventListener('scroll', (e) => { if (e.target !== list) close(false); }, true);
  return b;
}

export function makeToolbar(el, editor) {
  const bar = document.createElement('div');
  bar.className = 'toolbar';
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'Formatting');

  // Clicking a <select> or color input moves focus out of the editor, so keep
  // the last selection made inside it and put it back before each command.
  let saved = null;
  document.addEventListener('selectionchange', () => {
    const sel = getSelection();
    if (!sel.rangeCount || !el.contains(sel.anchorNode)) return; // text clicked elsewhere (side panel) must not change the toolbar
    saved = sel.getRangeAt(0).cloneRange(); // a copy: the live range follows focus into the dropdown
    sync();
  });
  // Highlight is written as a style attribute (by the command, or by typing
  // after highlighted text), which the CSP (no inline styles) ignores; re-set
  // it through the CSSOM, which the CSP allows.
  function restyle() {
    for (const n of el.querySelectorAll('[style]')) {
      for (const d of n.getAttribute('style').split(';')) {
        const i = d.indexOf(':');
        if (i > 0) n.style.setProperty(d.slice(0, i).trim(), d.slice(i + 1).trim());
      }
    }
  }
  el.addEventListener('input', restyle, true);
  function exec(cmd, value) {
    if (el.contentEditable !== 'true') return;
    el.focus();
    if (saved) getSelection().removeAllRanges(), getSelection().addRange(saved);
    document.execCommand('styleWithCSS', false, false); // tags, not CSS spans: Chrome's CSS mode overwrites one span style with the next
    const before = el.innerHTML;
    document.execCommand(cmd, false, value);
    restyle();
    // Chrome skips 'input' when a command only restyles an existing element
    // (e.g. hiliteColor on a <font>), so the change would never be sent.
    if (el.innerHTML !== before) el.dispatchEvent(new Event('input'));
    sync();
  }

  const font = dropdown('Font', FONTS.map((f) => [f, f]), (v) => exec('fontName', FONT_STACKS[v] || v));
  const size = dropdown('Font size', SIZES.map((px, i) => [i + 1, px]), (v) => exec('fontSize', v));
  size.value = 3;
  const level = () => Number(document.queryCommandValue('fontSize')) || 3;
  const grow = tool('<span>A<sup>+</sup></span>', 'Increase font size', () => exec('fontSize', Math.min(7, level() + 1)));
  const shrink = tool('<span>A<sup>−</sup></span>', 'Decrease font size', () => exec('fontSize', Math.max(1, level() - 1)));
  const toggles = TOGGLES.map(([cmd, html, label]) => {
    const b = tool(html, label, () => exec(cmd));
    b.dataset.cmd = cmd;
    return b;
  });
  // The highlight button toggles: on highlighted text it removes the highlight.
  const lit = (n) => !!n.style?.backgroundColor && n.style.backgroundColor !== 'transparent';
  const highlighted = () => {
    if (!saved) return false;
    for (let n = saved.startContainer; n && n !== el; n = n.parentNode) if (lit(n)) return true;
    return [...el.querySelectorAll('[style]')].some((n) => lit(n) && saved.intersectsNode(n));
  };
  // With only a caret inside a highlight, "off" means: what I type next is
  // plain. Split the highlight at the caret and park the caret between the
  // halves, after a zero-width space so Chrome doesn't pull it back inside.
  // ponytail: leaves an invisible U+200B in the document.
  const leaveHighlight = () => {
    let lit0 = null;
    let at = saved.startContainer; // a caret between elements: use the text just before it
    if (at.nodeType === 1 && saved.startOffset > 0) for (at = at.childNodes[saved.startOffset - 1]; at.lastChild;) at = at.lastChild;
    for (let n = at; n && n !== el; n = n.parentNode) if (lit(n)) lit0 = n;
    if (!lit0) return false;
    el.focus();
    const tail = document.createRange();
    if (at === saved.startContainer) tail.setStart(at, saved.startOffset);
    else tail.setStartAfter(at);
    tail.setEndAfter(lit0);
    const rest = tail.extractContents();
    const gap = document.createTextNode('\u200b');
    lit0.after(gap, rest);
    for (const n of [lit0, ...el.querySelectorAll('[style]')]) if (n.isConnected && !n.textContent) n.remove();
    const r = document.createRange();
    r.setStart(gap, 1);
    getSelection().removeAllRanges();
    getSelection().addRange(r);
    el.dispatchEvent(new Event('input'));
    return true;
  };
  // The button toggles; picking a colour from the ▾ palette always applies it.
  const highlight = color('<span class="mark-hl">ab</span>', 'Highlight color', '#fde047', (v, picked) => {
    if (!picked && saved?.collapsed && leaveHighlight()) return;
    exec('hiliteColor', !picked && highlighted() ? 'transparent' : v);
  });
  highlight[0].title = 'Highlight color (click again to remove)';
  const fg = color('<span class="mark-fg">A</span>', 'Font color', '#dc2626', (v) => exec('foreColor', v));

  const group = (...kids) => {
    const g = document.createElement('span');
    g.className = 'tool-group';
    g.append(...kids);
    return g;
  };
  const mode = dropdown('Text or code', [['', 'Text'], ...Object.entries(LANGS).map(([id, l]) => [id, l.name])], (v) => editor.setMode(v));
  mode.classList.add('mode');
  const formats = [group(font, size, grow, shrink), group(...toggles), group(...highlight, ...fg)];
  bar.append(group(mode), ...formats);
  // Code has no fonts or colours: hide those tools while the document is code.
  editor.onMode = (lang) => {
    mode.value = lang;
    for (const g of formats) g.hidden = !!lang;
  };
  editor.onMode(editor.lang);

  function sync() {
    if (el.contentEditable !== 'true') return;
    for (const b of toggles) b.setAttribute('aria-pressed', document.queryCommandState(b.dataset.cmd));
    size.value = level();
  }

  function tool(html, label, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tool';
    b.innerHTML = html;
    b.title = label;
    b.setAttribute('aria-label', label);
    b.addEventListener('mousedown', (e) => e.preventDefault()); // keep the editor's selection
    b.addEventListener('click', onClick);
    return b;
  }

  // A button that applies the current color, plus a picker that changes it.
  function color(html, label, initialColor, apply) {
    const picker = document.createElement('input');
    picker.type = 'color';
    picker.value = initialColor;
    picker.className = 'tool-color';
    picker.title = `${label}: choose`;
    picker.setAttribute('aria-label', `${label}: choose`);
    const b = tool(html, label, () => apply(picker.value));
    b.style.setProperty('--swatch', initialColor);
    picker.addEventListener('input', () => b.style.setProperty('--swatch', picker.value));
    picker.addEventListener('change', () => apply(picker.value, true));
    // The native swatch is hidden inside a small ▾ that opens the palette.
    const caret = document.createElement('label');
    caret.className = 'tool tool-caret';
    caret.title = `${label}: choose`;
    caret.append('▾', picker);
    return [b, caret];
  }

  return {
    el: bar,
    setEnabled(on) {
      for (const c of bar.querySelectorAll('.tool-group :is(button, select, input)')) c.disabled = !on;
    },
  };
}

// ---------- side rail ----------

// makeRail wires the icon rail next to the document: each icon slides its
// panel open in the drawer; clicking it again (or Esc) slides it shut.
// Icons with data-badge show a count summed from those elements (a list
// counts its items; anything else its number) and pulse when it grows
// while the panel is shut. The open panel is remembered per page type.
export function makeRail(page) {
  const rail = document.querySelector('.rail');
  const main = rail.parentElement;
  const btns = [...rail.querySelectorAll('.rail-btn')];
  const pane = (b) => document.getElementById(b.getAttribute('aria-controls'));
  const key = `livetype:pane:${page}`;
  const phone = matchMedia('(max-width: 640px)');
  let open = '';
  const show = (id, remember = true) => {
    open = id;
    for (const b of btns) {
      const on = b.getAttribute('aria-controls') === id;
      b.setAttribute('aria-expanded', on);
      if (id) pane(b).hidden = !on; // shutting keeps the panel in place while it slides away
      if (on) b.classList.remove('ping');
    }
    main.classList.toggle('drawer-open', !!id);
    if (remember) try { localStorage.setItem(key, id || '-'); } catch {}
  };
  let saved = null;
  try { saved = localStorage.getItem(key); } catch {}
  const first = btns[0].getAttribute('aria-controls');
  show(phone.matches ? '' : saved === '-' ? '' : btns.some((b) => b.getAttribute('aria-controls') === saved) ? saved : first, false);
  // Opening without the slide on first paint, then animate from here on.
  requestAnimationFrame(() => requestAnimationFrame(() => main.classList.add('rail-ready')));

  for (const b of btns) {
    b.addEventListener('click', () => show(open === b.getAttribute('aria-controls') ? '' : b.getAttribute('aria-controls')));
    if (b.dataset.on) { // a dot while something in the panel is going on (waiting, writing)
      const on = () => b.classList.toggle('on', !!document.querySelector(b.dataset.on));
      new MutationObserver(on).observe(pane(b), { attributes: true, subtree: true, attributeFilter: ['hidden'] });
      on();
    }
    if (!b.dataset.badge) continue;
    const sources = b.dataset.badge.split(',').map((s) => document.querySelector(s)).filter(Boolean);
    const badge = b.querySelector('.rail-badge');
    let last = 0;
    const count = () => {
      const n = sources.reduce((t, el) => t + (el.tagName === 'UL' ? el.children.length : parseInt(el.textContent, 10) || 0), 0);
      badge.textContent = n || '';
      b.setAttribute('aria-label', `${b.dataset.tip}${n ? ` (${n})` : ''}`);
      if (n > last && open !== b.getAttribute('aria-controls') && !b.hasAttribute('data-quiet')) {
        b.classList.remove('ping');
        void b.offsetWidth; // restart the animation
        b.classList.add('ping');
      }
      last = n;
    };
    const mo = new MutationObserver(count);
    for (const el of sources) mo.observe(el, { childList: true, subtree: true, characterData: true });
    count();
  }
  // Esc inside the drawer or rail shuts it and returns focus to its icon.
  main.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !open || !e.target.closest('.drawer, .rail') || e.target.closest('.dd-menu, details[open]')) return;
    const b = btns.find((x) => x.getAttribute('aria-controls') === open);
    show('');
    b.focus();
  });
  // On phones the drawer is a sheet over the page: a tap outside shuts it.
  document.addEventListener('pointerdown', (e) => {
    if (phone.matches && open && !e.target.closest('.drawer, .rail, .dd-menu, .toast')) show('');
  });
  return { show };
}

// ---------- downloads ----------

// Word opens an HTML file served as application/msword, keeping the formatting.
// ponytail: .doc, not .docx; a real .docx needs a zip library.
// PDF goes through the browser's print dialog ("Save as PDF"); print CSS hides everything but the text.
// A code document is exported as one <pre> rebuilt from its text, not the on-screen view.
export function save(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function bindDownloads(getHtml, editor) {
  const docHtml = () => {
    const c = parseCode(editor.text);
    return c ? codeHtml(c.lang, c.code) : getHtml();
  };
  $('dl-doc').addEventListener('click', () => {
    const html = `<html><head><meta charset="utf-8"></head><body style="white-space:pre-wrap">${docHtml()}</body></html>`;
    save(new Blob(['﻿', html], { type: 'application/msword' }), 'devshire.doc');
    $('dl-doc').closest('details').open = false;
  });
  // In code mode the menu also offers the code as a source file (.py, .go, ...).
  const menu = $('dl-src').closest('details');
  menu.addEventListener('toggle', () => {
    const c = menu.open && parseCode(editor.text);
    $('dl-src').hidden = !c;
    if (c) $('dl-src').textContent = `${LANGS[c.lang].name} (.${LANGS[c.lang].ext})`;
  });
  $('dl-src').addEventListener('click', () => {
    const c = parseCode(editor.text);
    if (c) save(new Blob([c.code], { type: 'text/plain' }), `devshire.${LANGS[c.lang].ext}`);
    menu.open = false;
  });
  $('dl-pdf').addEventListener('click', () => {
    $('dl-pdf').closest('details').open = false;
    print();
  });
}

// ---------- reactions and questions ----------

// floatReaction shows an emoji rising from the bottom right corner.
export function floatReaction(emoji) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const el = document.createElement('span');
  el.className = 'float-emoji';
  el.textContent = emoji;
  el.setAttribute('aria-hidden', 'true');
  el.style.setProperty('--x', `${Math.round(Math.random() * 80)}px`);
  el.addEventListener('animationend', () => el.remove());
  document.body.append(el);
}

// renderQuestions draws the question list into ul. Questions are plain text
// from viewers, so they only ever go through textContent. For the host,
// actions(q) returns extra controls; drafts typed into them survive a redraw.
export function renderQuestions(ul, list, actions) {
  const drafts = new Map([...ul.querySelectorAll('input[data-q]')].map((i) => [i.dataset.q, i.value]));
  const focused = document.activeElement?.dataset?.q;
  ul.replaceChildren(...list.map((q) => {
    const li = document.createElement('li');
    li.className = q.answer ? 'answered' : '';
    const who = document.createElement('span');
    who.className = 'q-name';
    who.textContent = q.mine ? `${q.name} (you)` : q.name;
    const text = document.createElement('p');
    text.className = 'q-text';
    text.textContent = q.text;
    li.append(who, text);
    if (q.answer) {
      const a = document.createElement('p');
      a.className = 'q-answer';
      a.textContent = q.answer;
      li.append(a);
    } else if (q.mine) {
      const w = document.createElement('p');
      w.className = 'q-wait';
      w.textContent = 'Waiting for the host to answer';
      li.append(w);
    }
    if (actions) li.append(actions(q));
    return li;
  }));
  for (const i of ul.querySelectorAll('input[data-q]')) {
    if (drafts.has(i.dataset.q)) i.value = drafts.get(i.dataset.q);
    if (i.dataset.q === focused) i.focus();
  }
}
