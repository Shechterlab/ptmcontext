/* The site switcher: a menu (its word is `switcher_label` of sites.json: the landing config's `switcher.label`, else a site file's `website.switcher.label`) in the header that lists the sibling sites and opens one with the reader's search
   (q=), highlight (hl=) and filters (f=). The list is sites.json, which `ptmc pages` writes beside the sites' folders
   ({sites: [{id, label, listed, in_switcher}]}); a site served alone has none, and no menu is drawn. A site that is not
   listed on the landing page appears only in the menu of an unlisted site, or where its own file says in_switcher.
   A filter the target site does not have is dropped by it (decode), and the target says how many in a short notice.
   `brand` (the landing config's `title`) is the small line above the site's name, a link to the landing page.
   Nothing here names a site. A module of the site kit. */
(window.PTMC_MODULES ||= []).push((K) => {
  'use strict';
  const { D, esc, S } = K;
  const here = D?.site?.id;
  const arrived = location.hash; // the address as it came: the notice reads its f= and sw= before the page rewrites it
  const keys = (raw) =>
    String(raw || '')
      .split(';')
      .map((x) => x.split('~')[0])
      .filter(Boolean)
      .map((k) => {
        try {
          return decodeURIComponent(k);
        } catch (e) {
          return k;
        }
      });
  let noted = false;
  const notice = () => {
    if (noted) return;
    const p = new URLSearchParams(arrived.split('?')[1] || ''),
      from = p.get('sw');
    if (!from || !K.sel?.fRaw) return;
    const had = keys(K.sel.fRaw(arrived)),
      kept = new Set(Object.keys(S.f || {})),
      lost = had.filter((k) => !kept.has(k));
    if (!lost.length) return;
    noted = true;
    const n = lost.length,
      box = document.createElement('div');
    box.className = 'switch-note';
    box.setAttribute('role', 'status');
    box.innerHTML =
      `<span>${n} filter${n === 1 ? '' : 's'} from ${esc(from)} ${n === 1 ? 'is' : 'are'} not on this explorer and ` +
      `${n === 1 ? 'was' : 'were'} dropped. Your search and highlight are kept.</span>` +
      '<button type="button" aria-label="Dismiss this notice">×</button>';
    box.querySelector('button').addEventListener('click', () => box.remove());
    document.querySelector('.toolbar')?.before(box);
  };
  // the protein open now (its accession), and whether another site has it: its per-protein file is read once
  const acc = () => (S.view === 'protein' && S.arg ? String(S.arg).split('/')[0] : '');
  const has = {};
  const hasProtein = (site, a) =>
    (has[site + '/' + a] ||= (async () => {
      try {
        const n = 64, // the kit's shard count (kit-proteins.js: D.shards || 64)
          k = String([...a].reduce((t, c) => t + c.charCodeAt(0), 0) % n).padStart(2, '0'),
          r = await fetch(`../${encodeURIComponent(site)}/data/p/${k}.json`);
        return r.ok && a in (await r.json());
      } catch (e) {
        return false;
      }
    })());
  // the address on another site: the protein open now when that site has it, the tab open now when that site has it (else its Overview)
  const marksOn = {}; // site id -> the residues its marks sit on (sites.json residues), when the registry says
  // the search to carry: not a site on a residue the other explorer does not hold (it keeps the protein), nor one on another protein
  const qTo = (site, segs) =>
    S.q && K.sel?.qFor ? K.sel.qFor(S.q, { segs, residues: marksOn[site]?.length ? marksOn[site] : null }) : S.q;
  // the same genes: a search with a term (disease:als) names a filter the other explorer may not have, so the genes of the
  // selection are carried instead (up to GENES_MAX; a longer list carries the search as it is)
  const GENES_MAX = 600;
  const genesTo = (site) => {
    if (!S.q || !K.sel?.parse?.(S.q)?.terms?.length) return qTo(site, null);
    const g = [...(K.sel.proteinIds?.() || [])].map((i) => D.proteins[i]?.[1] || D.proteins[i]?.[0]).filter(Boolean);
    return g.length && g.length <= GENES_MAX ? g.join(' ') : qTo(site, null);
  };
  const target = (site, name, withProtein) => {
    const p = [],
      q = qTo(site, acc() && withProtein ? [acc()] : null);
    if (q) p.push('q=' + encodeURIComponent(q));
    if (S.hl) p.push('hl=' + encodeURIComponent(S.hl));
    const f = K.sel?.encode?.();
    if (f) p.push('f=' + f.replace(/[&#+\s]/g, (c) => encodeURIComponent(c)));
    if (f) p.push('sw=' + encodeURIComponent(name));
    const a = acc(),
      path =
        a && withProtein
          ? '/protein/' + encodeURIComponent(a)
          : S.view && !['protein', 'list', 'comparesaved'].includes(S.view)
            ? S.view // the open tab: a site without it opens its Overview (the kit's own fallback for an unknown view)
            : 'overview';
    return `../${encodeURIComponent(site)}/#${path}` + (p.length ? '?' + p.join('&') : '');
  };
  // each link of a menu is a real address (so it opens in a new tab); it is the Overview's until the other site is known to have the protein
  const refresh = (items) =>
    items.forEach((a) => {
      const site = a.dataset.site;
      if (!site || site === here) return; // a page link (Compare marks) has no site
      a.href = target(site, D.site.name, false);
      if (acc()) hasProtein(site, acc()).then((ok) => ok && (a.href = target(site, D.site.name, true)));
    });
  // one switcher in `parent`: the header's side (first) or the sticky bar's end (`bar`); each has its own ids
  const mount = (list, parent, bar, word, pages) => {
    const me = list.find((s) => s.id === here),
      uid = bar ? 'site-switch-list-bar' : 'site-switch-list';
    // the bar is short of room: it drops the words every site's name ends with ("Site Explorer"); the full name stays in the label and the menu
    const words = list.map((s) => (s.label || '').split(' '));
    let cut = 0;
    while (words.every((w) => w.length > cut + 1 && w[w.length - 1 - cut] === words[0][words[0].length - 1 - cut]))
      cut++;
    const shown = bar && cut && me?.label ? me.label.split(' ').slice(0, -cut).join(' ') : me?.label || '';
    const wrap = document.createElement('div');
    wrap.className = bar ? 'site-switch in-bar' : 'site-switch';
    wrap.innerHTML =
      `<button type="button" class="site-switch-btn" aria-haspopup="menu" aria-expanded="false" aria-controls="${uid}" aria-label="Switch ${esc(word)} explorer: ${esc(me?.label || '')}" ` +
      `title="Open another explorer"><span>${esc(word)}<span class="sw-colon">:</span></span> <b>${esc(shown)}</b> <span aria-hidden="true">▾</span></button>` +
      `<ul id="${uid}" class="site-switch-list" role="menu" aria-label="Explorers" hidden>` +
      list
        .map(
          (s) =>
            `<li role="none"><a role="menuitemradio" aria-checked="${s.id === here}" ${s.id === here ? 'aria-current="true" ' : ''}` +
            `href="../${encodeURIComponent(s.id)}/" data-site="${esc(s.id)}" tabindex="-1">${esc(s.label)}</a></li>`
        )
        .join('') +
      // the pages beside the explorers (sites.json `pages`), under a rule: each a plain link, not a site
      (pages || [])
        .map(
          (p, k) =>
            `<li role="none"${k ? '' : ' class="site-switch-page"'}><a role="menuitem" href="../${esc(p.href)}" data-page="${esc(p.id)}" tabindex="-1">${esc(p.label)}</a></li>`
        )
        .join('') +
      '</ul>';
    if (bar) parent.append(wrap);
    else parent.prepend(wrap);
    const btn = wrap.querySelector('button'),
      menu = wrap.querySelector('ul'),
      items = [...menu.querySelectorAll('a')];
    // the open menu is a child of <body>, placed against the window: no header overflow clips it and no sticky bar covers it
    const place = () => {
      const vw = document.documentElement.clientWidth,
        // the visible area: on a phone the window's innerHeight can be taller than what the browser's bars leave
        vh = Math.min(
          window.innerHeight,
          document.documentElement.clientHeight || Infinity,
          window.visualViewport?.height || Infinity
        ),
        b = btn.getBoundingClientRect();
      menu.style.maxWidth = `${vw - 16}px`;
      const w = menu.offsetWidth,
        left = Math.max(8, Math.min(b.right - w, vw - 8 - w)),
        top = Math.min(b.bottom + 6, vh - 48);
      menu.style.left = `${left}px`;
      menu.style.top = `${top}px`;
      menu.style.maxHeight = `${vh - top - 8}px`;
    };
    const open = (at) => {
      refresh(items);
      document.body.append(menu);
      menu.classList.add('floating');
      menu.hidden = false;
      place();
      btn.setAttribute('aria-expanded', 'true');
      (items[at] || items.find((a) => a.getAttribute('aria-current')) || items[0]).focus({ preventScroll: true });
    };
    const close = (back) => {
      menu.hidden = true;
      menu.classList.remove('floating');
      wrap.append(menu);
      btn.setAttribute('aria-expanded', 'false');
      if (back) btn.focus();
    };
    btn.addEventListener('click', () => (menu.hidden ? open() : close(true)));
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        open(e.key === 'ArrowUp' ? items.length - 1 : 0);
      }
    });
    menu.addEventListener('keydown', (e) => {
      const i = items.indexOf(document.activeElement);
      if (e.key === 'Escape') {
        e.preventDefault();
        close(true);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        items[(i + 1) % items.length].focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        items[(i - 1 + items.length) % items.length].focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        items[0].focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        items[items.length - 1].focus();
      } else if (e.key === 'Tab') close(false);
    });
    menu.addEventListener('click', (e) => {
      const a = e.target.closest('a[data-site]');
      if (!a) return;
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return; // the browser opens the real address
      e.preventDefault();
      if (a.dataset.site === here) return close(true);
      const site = a.dataset.site,
        go = (ok) => (location.href = target(site, D.site.name, ok));
      if (acc()) hasProtein(site, acc()).then(go);
      else go(false);
    });
    document.addEventListener('pointerdown', (e) => {
      if (!menu.hidden && !wrap.contains(e.target) && !menu.contains(e.target)) close(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !menu.hidden) close(true);
    });
    window.addEventListener('resize', () => menu.hidden || place());
    window.addEventListener('scroll', () => menu.hidden || place(), { passive: true });
  };
  // from a selection that has a search: "Same genes in <other explorer>", each the other explorer's address with this q=
  // (not its filters, which that explorer may not have). The list is sites.json, read once; the bar is drawn again when it is in.
  let others = [];
  (K.selTools ||= []).push(() =>
    S.q && others.length
      ? others
          .map(
            (s) =>
              `<a class="btn small" href="../${encodeURIComponent(s.id)}/#overview?q=${encodeURIComponent(genesTo(s.id))}" ` +
              `data-same-genes="${esc(s.id)}">Same genes in ${esc(s.label)}</a>`
          )
          .join('')
      : ''
  );
  const build = (list, word, brand, pages = []) => {
    const side = document.querySelector('.brand-side');
    // the way back to the landing page, which sits beside the sites' folders (where sites.json is): the brand line above the
    // site's name in the header (the landing config's title), and "All sites" in the sticky bar
    const h1 = document.querySelector('.hero .brand h1');
    if (brand && h1 && !document.querySelector('.brand-line')) {
      const a = document.createElement('a'),
        box = document.createElement('div');
      a.className = 'brand-line';
      a.href = '../';
      a.textContent = brand;
      a.title = `${brand}: all explorers`;
      box.className = 'brand-name';
      h1.before(box);
      box.append(a, h1);
    }
    const end = document.querySelector('#dock .dock-end');
    if (end && !end.querySelector('.landing-link')) {
      const a = document.createElement('a');
      a.className = 'landing-link in-bar';
      a.href = '../';
      a.textContent = 'All explorers';
      a.title = 'Back to the page that lists every explorer';
      end.prepend(a);
    }
    if (list.length >= 2) {
      if (side) mount(list, side, false, word, pages);
      if (end) mount(list, end, true, word, pages);
    }
    // in the header, the switcher sits on its own row, so the lab block and the links stay put
    const sw = side?.querySelector('.site-switch');
    if (sw) {
      const row = document.createElement('div');
      row.className = 'brand-top';
      side.prepend(row);
      // the pages beside the explorers (Compare marks): a link in the header, next to the switcher
      pages.forEach((p) => {
        const a = document.createElement('a');
        a.className = 'landing-link page-link';
        a.href = `../${p.href}`;
        a.textContent = p.label;
        row.append(a);
      });
      row.append(sw);
    }
  };
  const start = async () => {
    try {
      const r = await fetch('../sites.json', { cache: 'no-cache' });
      if (!r.ok) return;
      const reg = await r.json(),
        all = reg.sites || [],
        mine = all.find((s) => s.id === here),
        // unlisted sites are in the menu of an unlisted site, and where their own file says so
        list = all.filter((s) => s.listed || s.in_switcher || s.id === here || (mine && !mine.listed));
      all.forEach((s) => (marksOn[s.id] = (s.residues || []).map((x) => String(x).toUpperCase())));
      others = list.filter((s) => s.id !== here);
      if (others.length && S.q) K.render?.();
      build(list, reg.switcher_label || 'Explorer', reg.brand || '', reg.pages || []);
    } catch (e) {
      /* served alone: no list of sites, no menu */
    }
  };
  if (here) {
    start();
    // after the page has read the address (its filters are the ones this site has)
    // (the filters are read once the selection's data is in: poll for them, and say so after 6 s if none were kept)
    const later = () => {
      let tries = 0;
      const t = setInterval(() => {
        if (Object.keys(S.f || {}).length || ++tries > 20) {
          clearInterval(t);
          notice();
        }
      }, 300);
    };
    if (document.readyState === 'complete') later();
    else window.addEventListener('load', later, { once: true });
  }
});
