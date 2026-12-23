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
    festive();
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

  // Winter, 15 Dec – 15 Jan by the visitor's clock: light snow behind the home page.
  // The snowflake button (on every page) turns it off and the choice is kept.
  // Outside those dates nothing runs, so it never needs removing.
  function festive() {
    const now = new Date(), m = now.getMonth(), d = now.getDate();
    if (!((m === 11 && d >= 15) || (m === 0 && d <= 15))) return;
    const end = document.querySelector('header.top .end');
    if (!end) return;
    const fkey = 'livetype:festive', NS = 'http://www.w3.org/2000/svg';
    let on = true;
    try { on = localStorage.getItem(fkey) !== 'off'; } catch { /* storage blocked: stays on */ }
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'ghost sm theme-toggle fest-toggle';
    btn.title = 'Snow'; btn.setAttribute('aria-label', 'Snow');
    const svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
    svg.setAttribute('class', 'icon'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
    path.setAttribute('d', 'M12 12L12 2.5M9.4 4L12 6.4L14.6 4M12 12L20.2 7.2M17.6 5.7L16.8 9.2L20.2 10.3M12 12L20.2 16.8M20.2 13.7L16.8 14.8L17.6 18.3M12 12L12 21.5M14.6 20L12 17.6L9.4 20M12 12L3.8 16.8M6.4 18.3L7.2 14.8L3.8 13.7M12 12L3.8 7.2M3.8 10.3L7.2 9.2L6.4 5.7');
    svg.append(path); btn.append(svg);
    end.insertBefore(btn, end.querySelector('#theme-toggle'));

    // Snow settles on the top edge of the home panels (a height per 3px column, up to 9px, smoothed so
    // drifts look soft). Clicking empty background throws a snowball that bursts where you clicked.
    let stop = null;
    const snow = () => {
      if (stop || !document.querySelector('main.hm') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const c = document.createElement('canvas'), x = c.getContext('2d'), flakes = [], bits = [], balls = [];
      c.className = 'fest-snow'; c.setAttribute('aria-hidden', 'true');
      document.body.append(c);
      const LEDGES = '.hm-paste, .cr-board, .dir-cols, .hm-facts', COL = 3, MAX = 9;
      let w, h, raf, last = 0, ledges = [];
      const measure = () => {
        ledges = [...document.querySelectorAll(LEDGES)].map((el, n) => {
          const r = el.getBoundingClientRect(), old = ledges[n], cols = Math.max(1, Math.round(r.width / COL));
          return { left: r.left, top: r.top + scrollY, width: r.width, hs: old && old.hs.length === cols ? old.hs : new Float32Array(cols).map(() => 1.5 + Math.random()) };
        });
      };
      const size = () => {
        const dpr = Math.min(devicePixelRatio || 1, 2);
        w = innerWidth; h = innerHeight; c.width = w * dpr; c.height = h * dpr;
        x.setTransform(dpr, 0, 0, dpr, 0, 0); measure();
      };
      size(); addEventListener('resize', size);
      const remeasure = setInterval(measure, 2000); // fonts and late content can move the panels
      for (let i = Math.round(Math.min(70, w / 20)); i > 0; i--) flakes.push({ x: Math.random() * w, y: Math.random() * h, r: 1.2 + Math.random() * 2.3, v: 0.25 + Math.random() * 0.6, p: Math.random() * 6.3 });
      const settle = (L, at, amount) => {
        const hs = L.hs, k = Math.floor((at - L.left) / COL);
        for (let d = -3; d <= 3; d++) { const q = k + d; if (q >= 0 && q < hs.length) hs[q] = Math.min(MAX, hs[q] + amount * (1 - Math.abs(d) / 4)); }
      };
      const landed = (f) => {
        for (const L of ledges) {
          if (f.x < L.left + 2 || f.x > L.left + L.width - 2) continue;
          const k = Math.floor((f.x - L.left) / COL), y = L.top - scrollY - (L.hs[k] || 0);
          if (f.y >= y - 1 && f.y <= y + f.v * 3 + 2) { settle(L, f.x, f.r * 0.6); return true; }
        }
        return false;
      };
      const throwAt = (e) => {
        if (e.button || e.target.closest(`a, button, input, textarea, select, summary, label, [tabindex], ${LEDGES}`)) return;
        if (String(getSelection()).length) return;
        const fromX = e.clientX + (Math.random() - 0.5) * 300, fromY = h + 20;
        balls.push({ x0: fromX, y0: fromY, x1: e.clientX, y1: e.clientY, t: 0 });
      };
      document.addEventListener('click', throwAt);
      const burst = (bx, by) => {
        for (let i = 0; i < 18; i++) { const a = Math.random() * 6.3, s = 0.6 + Math.random() * 2.6; bits.push({ x: bx, y: by, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1.2, r: 0.8 + Math.random() * 1.8, life: 1 }); }
      };
      const tick = (t) => {
        const k = last ? Math.min((t - last) / 16.7, 3) : 1; last = t; // same speed on 60 Hz and 120 Hz screens
        const light = root.dataset.theme === 'light';
        x.clearRect(0, 0, w, h);
        x.fillStyle = light ? 'rgba(90, 120, 150, .6)' : 'rgba(255, 255, 255, .82)';
        x.beginPath();
        for (const f of flakes) {
          f.y += f.v * k; f.p += 0.01 * k; f.x += Math.sin(f.p) * 0.3 * k;
          if (f.y > h + 4 || landed(f)) { f.y = -4 - Math.random() * 20; f.x = Math.random() * w; }
          x.moveTo(f.x + f.r, f.y); x.arc(f.x, f.y, f.r, 0, 6.283);
        }
        x.fill();
        // drifts: one soft shape per panel, drawn only when on screen
        x.fillStyle = light ? 'rgba(200, 215, 228, .95)' : 'rgba(236, 242, 246, .85)';
        for (const L of ledges) {
          const y0 = L.top - scrollY, hs = L.hs;
          if (y0 < -MAX || y0 > h + MAX) continue;
          for (let q = 1; q < hs.length - 1; q++) hs[q] = hs[q] * 0.9 + (hs[q - 1] + hs[q + 1]) * 0.05;
          x.beginPath(); x.moveTo(L.left, y0);
          for (let q = 0; q < hs.length; q++) x.lineTo(L.left + q * COL + COL / 2, y0 - hs[q]);
          x.lineTo(L.left + L.width, y0); x.closePath(); x.fill();
        }
        // snowballs fly in on an arc, then burst
        x.fillStyle = light ? 'rgba(170, 190, 210, 1)' : 'rgba(245, 248, 250, .95)';
        for (let i = balls.length - 1; i >= 0; i--) {
          const b = balls[i]; b.t = Math.min(1, b.t + 0.045 * k);
          const bx = b.x0 + (b.x1 - b.x0) * b.t, by = b.y0 + (b.y1 - b.y0) * b.t - Math.sin(b.t * Math.PI) * 120, r = 9 - b.t * 3;
          x.beginPath(); x.arc(bx, by, r, 0, 6.283); x.fill();
          if (b.t >= 1) { burst(b.x1, b.y1); balls.splice(i, 1); }
        }
        for (let i = bits.length - 1; i >= 0; i--) {
          const p = bits[i]; p.vy += 0.12 * k; p.x += p.vx * k; p.y += p.vy * k; p.life -= 0.02 * k;
          if (p.life <= 0) { bits.splice(i, 1); continue; }
          x.globalAlpha = p.life; x.beginPath(); x.arc(p.x, p.y, p.r, 0, 6.283); x.fill();
        }
        x.globalAlpha = 1;
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      stop = () => { cancelAnimationFrame(raf); clearInterval(remeasure); removeEventListener('resize', size); document.removeEventListener('click', throwAt); c.remove(); stop = null; };
    };
    const set = (v) => {
      on = v;
      btn.setAttribute('aria-pressed', v);
      if (v) snow(); else if (stop) stop();
    };
    set(on);
    btn.addEventListener('click', () => {
      set(!on);
      try { localStorage.setItem(fkey, on ? 'on' : 'off'); } catch { /* lasts for this page only */ }
    });
  }
})();
