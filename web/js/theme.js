// Loaded as a classic script in <head> so the theme is set before first paint.
// A saved choice wins; otherwise follow the system and track its changes.
(() => {
  const key = 'livetype:theme';
  const root = document.documentElement;
  root.classList.add('js'); // lets CSS hide the tool guide until tools.js has drawn the tool
  const system = matchMedia('(prefers-color-scheme: dark)');
  let saved = null;
  try { saved = localStorage.getItem(key); } catch { /* storage blocked: follow the system */ }

  const apply = (theme) => {
    root.dataset.theme = theme;
    const btn = document.getElementById('theme-toggle');
    if (btn) btn.setAttribute('aria-pressed', theme === 'dark');
  };
  apply(saved || (system.matches ? 'dark' : 'light'));
  // Printing reports a light system theme; ignore it so Download as PDF doesn't flip the page.
  const printing = matchMedia('print');
  const follow = () => { if (!saved && !printing.matches) apply(system.matches ? 'dark' : 'light'); };
  system.addEventListener('change', follow);
  addEventListener('afterprint', follow);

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
    const btn = document.getElementById('theme-toggle');
    if (!btn) return;
    apply(root.dataset.theme);
    btn.addEventListener('click', () => {
      saved = root.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(key, saved); } catch { /* choice lasts for this page only */ }
      apply(saved);
    });
  });

  // ⌘K / Ctrl+K jumps to any tool. The list comes from the footer links, so it
  // only appears on pages that have the tools footer (home, diff, tool pages).
  function quickSwitcher() {
    const links = [...document.querySelectorAll('.tl-foot a[href^="/"]')];
    const toggle = document.getElementById('theme-toggle');
    if (!links.length || !toggle) return;
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
    const items = links.map((a, i) => {
      const o = el('a', 'qs-item', a.textContent);
      o.href = a.getAttribute('href'); o.id = `qs-${i}`; o.setAttribute('role', 'option'); o.tabIndex = -1;
      o.append(el('span', 'muted small', a.closest('div')?.querySelector('b')?.textContent || ''));
      return o;
    });
    const mac = /Mac|iPhone|iPad/.test(navigator.platform);
    const input = el('input', 'qs-input');
    input.type = 'search'; input.placeholder = 'Jump to a tool…'; input.setAttribute('aria-label', 'Jump to a tool');
    input.setAttribute('role', 'combobox'); input.setAttribute('aria-controls', 'qs-list'); input.setAttribute('aria-expanded', 'true');
    input.autocomplete = 'off'; input.spellcheck = false;
    const list = el('div', 'qs-list'); list.id = 'qs-list'; list.setAttribute('role', 'listbox');
    const none = el('p', 'muted small qs-none', 'No tool matches.');
    const dlg = el('dialog', 'qs');
    dlg.setAttribute('aria-label', 'Jump to a tool');
    dlg.append(input, list, none);
    document.body.append(dlg);

    let shown = items, at = 0;
    const mark = (i) => {
      at = i;
      shown.forEach((o, j) => o.setAttribute('aria-selected', j === i));
      if (shown[i]) { input.setAttribute('aria-activedescendant', shown[i].id); shown[i].scrollIntoView({ block: 'nearest' }); }
      else input.removeAttribute('aria-activedescendant');
    };
    const filter = () => {
      const q = input.value.trim().toLowerCase();
      shown = items.filter((o) => o.textContent.toLowerCase().includes(q));
      list.replaceChildren(...shown);
      none.hidden = shown.length > 0;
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

    const btn = el('button', 'ghost sm qs-btn');
    btn.type = 'button'; btn.title = `Jump to a tool (${mac ? '⌘K' : 'Ctrl+K'})`; btn.setAttribute('aria-label', 'Jump to a tool');
    btn.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16zM21 21l-4.3-4.3"/></svg>';
    btn.append(el('kbd', '', mac ? '⌘K' : 'Ctrl K'));
    btn.addEventListener('click', open);
    toggle.before(btn);
  }
})();
