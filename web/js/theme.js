// Loaded as a classic script in <head> so the theme is set before first paint.
// A saved choice wins; otherwise dark (5.2: dark is the default look, whatever the system says).
(() => {
  const key = 'livetype:theme';
  const root = document.documentElement;
  root.classList.add('js'); // lets CSS hide the tool guide until tools.js has drawn the tool
  let saved = null;
  try { saved = localStorage.getItem(key); } catch { /* storage blocked: dark for this page */ }

  const apply = (theme) => {
    root.dataset.theme = theme;
    // keep the phone's browser bar the same colour as the page
    for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.content = theme === 'dark' ? '#090c0a' : '#f7f6f2';
    const btn = document.getElementById('theme-toggle');
    if (btn) btn.setAttribute('aria-pressed', theme === 'dark');
  };
  apply(saved || 'dark');

  addEventListener('DOMContentLoaded', () => {
    // (i) help popovers open on hover with a mouse; click/tap still toggles them.
    if (matchMedia('(hover: hover)').matches) {
      for (const d of document.querySelectorAll('details.info')) {
        let t;
        d.addEventListener('mouseenter', () => { clearTimeout(t); d.open = true; });
        d.addEventListener('mouseleave', () => { t = setTimeout(() => { d.open = false; }, 200); });
        // A mouse click would close what hover just opened; keyboard (detail 0) still toggles.
        d.querySelector('summary').addEventListener('click', (e) => { if (e.detail) e.preventDefault(); });
      }
    }
    quickSwitcher();
    recent();
    keepRail();
    const btn = document.getElementById('theme-toggle');
    if (!btn) return;
    apply(root.dataset.theme);
    btn.addEventListener('click', () => {
      saved = root.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(key, saved); } catch { /* choice lasts for this page only */ }
      apply(saved);
    });
  });

  // ⌘K / Ctrl+K jumps to any tool. The list comes from the page's own tool links,
  // so it appears on pages that list the tools (home, /tools, tool pages).
  // keepRail: the tool rail keeps its scroll spot from page to page, so it never jumps
  // under the pointer; the open tool is only scrolled into view if that spot hides it.
  function keepRail() {
    const rail = document.querySelector('.tl-side');
    if (!rail) return;
    try {
      const [top, left] = JSON.parse(sessionStorage.getItem('rail') || '[0,0]');
      rail.scrollTop = top; rail.scrollLeft = left;
    } catch { /* no saved spot */ }
    const on = rail.querySelector('a.on');
    if (on) {
      const r = rail.getBoundingClientRect(), a = on.getBoundingClientRect();
      if (a.top < r.top || a.bottom > r.bottom || a.left < r.left || a.right > r.right) {
        rail.scrollTop += a.top < r.top ? a.top - r.top : Math.max(0, a.bottom - r.bottom);
        rail.scrollLeft += a.left < r.left ? a.left - r.left : Math.max(0, a.right - r.right);
      }
    }
    const save = () => { try { sessionStorage.setItem('rail', JSON.stringify([rail.scrollTop, rail.scrollLeft])); } catch { /* spot not kept */ } };
    addEventListener('pagehide', save);
    rail.addEventListener('click', save);
  }

  function quickSwitcher() {
    // Tool lists on the page: the home and /tools directory, or the tool sidebar; then the footer's site links.
    const seen = new Set(), src = [];
    const add = (href, name, group, svg) => { if (!seen.has(href)) { seen.add(href); src.push([href, name, group, svg]); } };
    document.querySelectorAll('.dir-col a[href]').forEach((a) => add(a.getAttribute('href'), a.querySelector('b').textContent, a.closest('.dir-col').querySelector('h2, h3').textContent, a.querySelector('svg')));
    let group = '';
    document.querySelectorAll('.tl-side > *').forEach((e) => { if (e.matches('.tl-group')) group = e.textContent; else if (e.matches('a[href]')) add(e.getAttribute('href'), e.textContent.trim(), group, e.querySelector('svg')); });
    if (src.length) document.querySelectorAll('.sfoot nav a[href^="/"]').forEach((a) => add(a.getAttribute('href'), a.textContent, 'DevShire'));
    const toggle = document.getElementById('theme-toggle');
    if (!src.length || !toggle) return;
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
    const glass = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16zM21 21l-4.3-4.3"/></svg>';
    // Each result: group-coloured icon, name (matches highlighted), group on the right.
    const items = src.map(([href, name, grp, svg], i) => {
      const o = el('a', 'qs-item');
      o.href = href; o.id = `qs-${i}`; o.setAttribute('role', 'option'); o.tabIndex = -1;
      o.dataset.g = grp; o.dataset.n = name; o.dataset.q = `${name} ${grp}`.toLowerCase();
      const ico = el('span', 'qs-ico');
      if (svg) ico.append(svg.cloneNode(true)); else ico.textContent = name[0];
      o.append(ico, el('span', 'qs-name', name), el('span', 'qs-grp', grp));
      return o;
    });
    const mac = /Mac|iPhone|iPad/.test(navigator.platform);
    const input = el('input', 'qs-input');
    input.type = 'search'; input.placeholder = 'Jump to a tool…'; input.setAttribute('aria-label', 'Jump to a tool');
    input.setAttribute('role', 'combobox'); input.setAttribute('aria-controls', 'qs-list'); input.setAttribute('aria-expanded', 'true');
    input.autocomplete = 'off'; input.spellcheck = false;
    const top = el('div', 'qs-top'); top.innerHTML = glass;
    const esc = el('kbd', '', 'esc'); esc.addEventListener('click', () => dlg.close());
    top.append(input, esc);
    const list = el('div', 'qs-list'); list.id = 'qs-list'; list.setAttribute('role', 'listbox');
    const none = el('p', 'muted small qs-none', 'No tool matches.');
    const foot = el('div', 'qs-foot'); foot.setAttribute('aria-hidden', 'true');
    const hint = (keys, label) => { const h = el('span'); keys.forEach((k) => h.append(el('kbd', '', k))); h.append(` ${label}`); return h; };
    const count = el('span', 'qs-count');
    foot.append(hint(['↑', '↓'], 'move'), hint(['↵'], 'open'), hint(['esc'], 'close'), count);
    const dlg = el('dialog', 'qs');
    dlg.setAttribute('aria-label', 'Jump to a tool');
    dlg.append(top, list, none, foot);
    document.body.append(dlg);

    let shown = items, at = 0;
    const mark = (i) => {
      at = i;
      shown.forEach((o, j) => o.setAttribute('aria-selected', j === i));
      if (shown[i]) { input.setAttribute('aria-activedescendant', shown[i].id); shown[i].scrollIntoView({ block: 'nearest' }); }
      else input.removeAttribute('aria-activedescendant');
    };
    // No query: all tools under their group headings. With a query: best matches first
    // (name starts with it, then a word starts with it, then anywhere), matched letters highlighted.
    const filter = () => {
      const q = input.value.trim().toLowerCase();
      const rank = (o) => { const n = o.dataset.n.toLowerCase(); return n.startsWith(q) ? 0 : (` ${n}`).includes(` ${q}`) ? 1 : 2; };
      shown = items.filter((o) => o.dataset.q.includes(q));
      if (q) shown.sort((a, b) => rank(a) - rank(b));
      const rows = [];
      let last = null;
      for (const o of shown) {
        const name = o.querySelector('.qs-name'), n = o.dataset.n, k = q ? n.toLowerCase().indexOf(q) : -1;
        if (k < 0) name.textContent = n; else name.replaceChildren(n.slice(0, k), el('mark', '', n.slice(k, k + q.length)), n.slice(k + q.length));
        if (!q && o.dataset.g !== last) { const h = el('p', 'qs-head', o.dataset.g); h.dataset.g = o.dataset.g; h.setAttribute('role', 'presentation'); rows.push(h); last = o.dataset.g; }
        rows.push(o);
      }
      list.replaceChildren(...rows);
      list.classList.toggle("grouped", !q);
      none.hidden = shown.length > 0;
      count.textContent = q ? `${shown.length} of ${items.length}` : "";
      mark(0);
    };
    const open = () => { if (dlg.open) return; input.value = ''; filter(); dlg.showModal(); input.focus(); };
    input.addEventListener('input', filter);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (shown.length) mark((at + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length); }
      else if (e.key === 'Enter' && shown[at]) { e.preventDefault(); location.href = shown[at].href; }
    });
    list.addEventListener('mousemove', (e) => { const i = shown.indexOf(e.target.closest('.qs-item')); if (i >= 0 && i !== at) mark(i); });
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }); // click outside the box
    addEventListener('keydown', (e) => {
      if ((mac ? e.metaKey : e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') { e.preventDefault(); open(); }
    });

    // The top bar's search field: looks like an input, opens the palette.
    const tools = src.filter(([href]) => /^\/tools\/|^\/diff$/.test(href)).length;
    const btn = el('button', 'qs-btn qs-field');
    btn.type = 'button'; btn.title = `Jump to a tool (${mac ? '⌘K' : 'Ctrl+K'})`; btn.setAttribute('aria-label', 'Jump to a tool');
    btn.innerHTML = glass;
    btn.append(el('span', '', `Search ${tools} tools`), el('kbd', '', mac ? '⌘K' : 'Ctrl K'));
    btn.addEventListener('click', open);
    root.classList.toggle('mac', mac);
    // Big search fields on a page (the /tools header) open the same box.
    document.querySelectorAll('[data-qs]').forEach((b) => { b.querySelector('kbd').textContent = mac ? '⌘K' : 'Ctrl K'; b.addEventListener('click', open); });
    const brand = document.querySelector('header.top > .brand');
    if (brand) brand.after(btn); else toggle.before(btn);
  }

  // Recently used tools: tool pages remember themselves (in this browser only);
  // the home and /tools pages list the last four as links.
  function recent() {
    const key = 'devshire:recent', here = location.pathname, ok = /^\/tools\/[\w-]+$|^\/diff$/;
    let list = [];
    try { list = JSON.parse(localStorage.getItem(key)) || []; } catch { /* blocked or damaged: start empty */ }
    list = Array.isArray(list) ? list.filter((p) => typeof p === 'string' && ok.test(p)) : [];
    // Every tool ever opened (paths only, in this browser): the home page counts them.
    const tkey = 'devshire:tried';
    let tried = [];
    try { tried = JSON.parse(localStorage.getItem(tkey)) || []; } catch { /* start empty */ }
    tried = Array.isArray(tried) ? tried.filter((p) => typeof p === 'string' && ok.test(p)) : [];
    tried = [...new Set([...tried, ...list])]; // tools used before the count existed
    // Top bar ring: how many of the tools on this page's list were opened in this browser.
    const done = new Set(ok.test(here) ? [...tried, here] : tried);
    const all = new Set([...document.querySelectorAll('.tl-side a[href], .dir-col a[href]')].map((a) => a.getAttribute('href')).filter((p) => ok.test(p)));
    const end = document.querySelector('header.top .end');
    if (all.size && end) {
      const n = [...all].filter((p) => done.has(p)).length;
      const b = document.createElement('a');
      b.className = 'xp'; b.href = '/tools'; b.title = `${n} of ${all.size} tools explored (counted in this browser only)`;
      b.style.setProperty('--p', `${(360 * n) / all.size}deg`);
      b.append(document.createElement('i'), Object.assign(document.createElement('span'), { textContent: `${n}/${all.size}` }));
      end.prepend(b);
    }
    if (ok.test(here)) {
      try {
        localStorage.setItem(key, JSON.stringify([here, ...list.filter((p) => p !== here)].slice(0, 4)));
        if (!tried.includes(here)) localStorage.setItem(tkey, JSON.stringify([...tried, here]));
      } catch { /* not remembered */ }
      return;
    }
    const at = document.querySelector('.dir-cols');
    if (!at) return;
    if (document.querySelector('.hm')) quest(at, tried);
    // Home and /tools: one line of links above the tool list.
    if (!list.length) return;
    const links = [...at.querySelectorAll('a[href]')];
    const picks = list.map((p) => links.find((a) => a.getAttribute('href') === p)).filter(Boolean);
    if (!picks.length) return;
    const row = document.createElement('p');
    row.className = 'dir-recent';
    const label = document.createElement('span');
    label.textContent = 'Recently used';
    const clear = document.createElement('button');
    clear.type = 'button'; clear.className = 'linkish small'; clear.textContent = 'Clear';
    clear.addEventListener('click', () => { try { localStorage.removeItem(key); } catch { /* nothing saved */ } row.remove(); });
    row.append(label, ...picks.map((a) => { const c = document.createElement('a'); c.href = a.getAttribute('href'); c.textContent = a.querySelector('b').textContent; return c; }), clear);
    at.before(row);
  }

  // Home: a tick on each tool already opened, a progress bar, and a light that follows the pointer.
  function quest(at, tried) {
    const links = [...at.querySelectorAll('a[href]')];
    let n = 0;
    links.forEach((a) => { if (tried.includes(a.getAttribute('href'))) { a.classList.add('tried'); n++; } });
    const q = document.createElement('div');
    q.className = 'dir-quest';
    const txt = document.createElement('span');
    txt.textContent = n === links.length ? `All ${n} tools explored. Nice.` : n ? `${n} of ${links.length} tools explored` : `0 of ${links.length} tools explored. Open one to start.`;
    const bar = document.createElement('i'), fill = document.createElement('i');
    fill.style.setProperty('width', `${(100 * n) / links.length}%`);
    bar.append(fill);
    q.append(bar, txt);
    at.before(q);
    // Each row's label shows that group's progress.
    at.querySelectorAll('.dir-col').forEach((col) => {
      const all = col.querySelectorAll('a[href]').length, done = col.querySelectorAll('a.tried').length;
      const sm = document.createElement('small');
      if (done) { const b = document.createElement('b'); b.textContent = done; sm.append(b, ` of ${all} explored`); } else sm.textContent = `${all} tools`;
      col.querySelector('h3')?.append(sm);
    });
    at.addEventListener('pointermove', (e) => {
      const a = e.target.closest('a');
      if (!a) return;
      const r = a.getBoundingClientRect();
      a.style.setProperty('--mx', `${e.clientX - r.left}px`);
      a.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
  }
})();
