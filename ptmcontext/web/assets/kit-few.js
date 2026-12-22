/* The "about these sites" layout for a small selection (a few sites), the same on every tab that offers it: per site a
   one-line header, a row of key facts (chips that open the section they come from), then compact sections that start
   folded with a one-line summary each. A tab hands over its own sites and sections; this module knows no mark, source or
   page by name. A module of the site kit: K.few.
     K.few.active(n)        true when the selection is small: some selection of at most K.few.MAX sites, or one too small to test
     K.few.html({ title, note, sites, more, lead, legend })
        sites: [{ key, head (html), facts: [{ text (html), to? (a section id of this site), key?, label?, n?, src? (the evidence grid, kit-fewfig.js) }],
                  sections: [{ id, title, sum (a plain-text line), body (html; a section without one is left out), open? }] }]
        more: how many selected sites are not listed; lead: html above the sites (a control); legend: html of one line
        that holds for every site, shown once; expand: the list can show every site ("Show all N", then "Show the first 25")
     K.few.isAll()          true when the reader chose "Show all" for the selection now made
   More than 2 sites that have sections are one row each (a fold: the name, then the facts; the site's card opens from the
   row), grouped under their protein when there is more than one. 1 or 2 sites are drawn as cards. */
(window.PTMC_MODULES ||= []).push((K) => {
  'use strict';
  const { D, esc, int, W } = K;
  const MAX = 25;
  const slug = (s) => String(s).replace(/[^\w]+/g, '-');
  const fid = (site, sid) => `few-${slug(site.key)}-${slug(sid)}`;
  // "Show all": the lists that offer it show every selected site until the selection changes
  const ALL = { on: false, q: null };
  const isAll = () => ALL.on && ALL.q === K.S?.q;
  const active = (n) => !!K.sel?.active() && n > 0 && (!K.sel.testable() || n <= MAX);
  const plain = (h) =>
    String(h)
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  // a section whose `once` key was shown on an earlier site is not shown again (a protein's own line, per protein)
  function siteHtml(s, seen, n, row) {
    const secs = (s.sections || []).filter((x) => {
        if (!x.body) return false;
        if (x.once == null) return true;
        if (seen.has(x.once)) return false;
        seen.add(x.once);
        return true;
      }),
      have = new Set(secs.map((x) => x.id)),
      chips = (s.facts || [])
        .filter((f) => !f.to || have.has(f.to) || !(s.sections || []).some((x) => x.id === f.to && x.once != null))
        .map((f) =>
          f.to && have.has(f.to)
            ? `<button type="button" class="chip-btn few-chip" data-open-fold="${esc(fid(s, f.to))}">${f.text}</button>`
            : `<span class="few-chip">${f.text}</span>`
        )
        .join('');
    const body = secs.length
      ? `<div class="few-secs">${secs.map((x) => K.fold(fid(s, x.id), esc(x.title), x.sum && x.sum !== plain(x.body) ? esc(x.sum) : '', x.body, !!x.open)).join('')}</div>`
      : '';
    if (row && secs.length) {
      const rid = fid(s, 'row'),
        facts = (s.facts || [])
          .filter((f) => !f.to || have.has(f.to) || !(s.sections || []).some((x) => x.id === f.to && x.once != null))
          .map((f) =>
            f.to && have.has(f.to)
              ? `<button type="button" class="chip-btn few-chip" data-few-open="${esc(fid(s, f.to))}" data-few-row="${esc(rid)}">${f.text}</button>`
              : `<span class="few-chip">${f.text}</span>`
          )
          .join('');
      return K.fold(rid, s.head, facts, `${K.few.tools?.(s, n) || ''}${body}`, false).replace(
        'class="pfold"',
        'class="pfold few-row"'
      );
    }
    return (
      `<div class="few-site"><div class="few-site-top"><p class="few-head">${s.head}</p>${K.few.tools?.(s, n) || ''}</div>${chips ? `<div class="few-facts">${chips}</div>` : ''}` +
      body +
      '</div>'
    );
  }
  // more than 2 sites: a row each, under the protein's name when the sites are of several proteins
  function siteList(sites, once, total) {
    const rows = total > 2 && sites.some((s) => (s.sections || []).some((x) => x.body)),
      pi = (s) => (/^\d+-/.test(String(s.key)) ? +String(s.key).split('-')[0] : null);
    if (!rows) return sites.map((s) => siteHtml(s, once, total, false)).join('');
    const prots = new Set(sites.map(pi)),
      own = new Map();
    if (prots.size > 1) (picked(true)?.list || []).forEach((m) => own.set(m[0], (own.get(m[0]) || 0) + 1));
    let last = null;
    return sites
      .map((s) => {
        const i = pi(s);
        let g = '';
        if (prots.size > 1 && i != null && i !== last) {
          const shown = sites.filter((x) => pi(x) === i).length,
            all = own.get(i) || shown;
          g = `<h4 class="few-grp">${protLink(i)} <span class="muted">${esc(prot(i)[2] || '')} · ${
            shown < all ? `${int(shown)} of ${count(all, W.mark)}` : count(all, W.mark)
          }</span></h4>`;
        }
        last = i;
        return g + siteHtml(s, once, total, true);
      })
      .join('');
  }
  function html(o) {
    const sites = o.sites || [],
      once = new Set(),
      total = sites.length + (o.more || 0);
    const toggle =
      o.expand && total > MAX
        ? ` <button type="button" class="linkish" data-few-all aria-expanded="${isAll()}">${
            isAll() ? `Show the first ${MAX}` : `Show all ${int(total)}`
          }</button>`
        : '';
    return (
      `<section class="pcard few"><div class="few-top"><h3>${esc(o.title || `About your selected ${W.marks}`)}</h3>${
        K.fewfig?.bar(
          o.title || `About your selected ${W.marks}`,
          sites,
          o.more ? `Showing the first ${int(sites.length)} of ${int(total)}.` : ''
        ) || ''
      }</div>` +
      (o.more
        ? `<p class="small muted"${o.note ? ` title="${esc(o.note)}"` : ''}>Showing the first ${int(sites.length)} of ${int(total)}.${toggle}</p>`
        : toggle
          ? `<p class="small">${toggle.trim()}</p>`
          : '') +
      (o.lead || '') +
      (o.legend ? `<p class="muted small">${o.legend}</p>` : '') +
      siteList(sites, once, total) +
      '</section>'
    );
  }
  // ---- what the tabs share: the selected sites, and a site's or a protein's name as a link -----------------------------
  const prot = (i) => D.proteins[i] || [];
  const shownAt = (pi, pos) => (K.prot?.shownPos ? K.prot.shownPos(prot(pi)[0], pos) : pos);
  // the site's name comes from the protein module (the row's own residue), the same everywhere
  const siteLink = (pi, pos) => {
    const name = K.prot?.siteLabel ? K.prot.siteLabel(prot(pi)[0], pos) : `${shownAt(pi, pos)}`;
    return (
      `<a href="${esc(K.link('protein', `${prot(pi)[0]}/${name}`))}"><b>${esc(prot(pi)[1] || prot(pi)[0] || '')}</b> ` +
      `${esc(name)}</a>`
    );
  };
  const protLink = (pi) =>
    `<a href="${esc(K.link('protein', prot(pi)[0]))}"><b>${esc(prot(pi)[1] || prot(pi)[0] || '')}</b></a>`;
  // the selected sites in protein and position order: { all: how many, list: the first MAX as mark rows [protein, position, ...] };
  // from a selection of several proteins, each protein has its share of the first MAX, so every protein is listed
  function picked(full) {
    const sd = K.sel?.peek?.();
    if (!sd || !K.sel.active()) return null;
    const all = [...(K.sel.compute().marks || [])]
      .map((i) => sd.marks[i])
      .filter(Boolean)
      .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (full || all.length <= MAX) return { all: all.length, list: all };
    const per = new Map();
    all.forEach((m) => per.set(m[0], [...(per.get(m[0]) || []), m]));
    const take = new Set();
    per.forEach((l) => l.slice(0, Math.max(1, Math.floor(MAX / per.size))).forEach((m) => take.add(m)));
    for (const m of all) if (take.size < MAX) take.add(m);
    return { all: all.length, list: all.filter((m) => take.has(m)) };
  }
  // the same chip for a count: "3 variants", "1 variant"
  const count = (n, w) => `${int(n)} ${w}${n === 1 ? '' : 's'}`;
  K.few = { MAX, active, html, siteLink, protLink, picked, count, isAll };
  K.clicks?.push([
    '[data-few-all]',
    () => {
      ALL.on = !isAll();
      ALL.q = K.S?.q;
      K.render();
    },
  ]);
  // a fact chip of a row: opens the row and the section it comes from
  K.clicks?.push([
    '[data-few-open]',
    (el, e) => {
      e.preventDefault(); // the chip sits in the row's summary: it does not fold the row
      const row = document.getElementById(el.dataset.fewRow),
        d = document.getElementById(el.dataset.fewOpen);
      if (row) row.open = true;
      if (d) {
        d.open = true;
        d.scrollIntoView({ block: 'start' });
      }
    },
  ]);
  const style = document.createElement('style');
  style.id = 'kit-few-css';
  style.textContent = `
.few-site { border: 1px solid var(--line); border-radius: 0.6rem; padding: 0.5rem 0.8rem; margin-top: 0.5rem; min-width: 0; }
.few-top { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0.3rem 0.8rem; } .few-top h3 { margin: 0; }
.few-head { margin: 0 0 0.3rem; font-size: 1rem; }
.few-facts { display: flex; flex-wrap: wrap; gap: 0.3rem 0.4rem; margin-bottom: 0.3rem; }
.few-chip { display: inline-flex; align-items: center; gap: 0.3rem; border: 1px solid var(--line-strong); border-radius: 999px; padding: 0.05rem 0.6rem; font-size: 0.8rem; color: var(--ink-2); background: var(--surface); font-family: inherit; }
@media (max-width: 40rem) { .few-chip { max-width: 100%; min-width: 0; flex-wrap: wrap; border-radius: 0.9rem; overflow-wrap: anywhere; text-align: left; } .few-chip > * { min-width: 0; } }
button.few-chip { cursor: pointer; } button.few-chip:hover { background: var(--wash); }
.few-row > summary { flex-wrap: wrap; row-gap: 0.2rem; padding: 0.5rem 0.8rem; }
.few-row { margin: 0.4rem 0; box-shadow: none; }
.few-row > summary h3 { font-size: 1rem; }
.few-row > summary h3 .muted { font-weight: 400; font-size: 0.88rem; }
.few-row > summary .fsum { display: flex; flex-wrap: wrap; gap: 0.3rem 0.4rem; min-width: 0; }
.few-grp { margin: 1rem 0 0.2rem; font-size: 1rem; }
@media (max-width: 40rem) { .pfold.few-row:not([open]) > summary { flex-wrap: wrap; align-items: baseline; } .pfold.few-row:not([open]) > summary .fsum { display: flex; flex-basis: 100%; padding-left: 1.9rem; } .pfold.few-row:not([open]) > summary h3 { white-space: normal; } }
.few-secs .pfold { margin: 0.2rem 0; } .few-secs .pfold > summary h3 { font-size: 0.9rem; }
.few-secs .sc-ix { margin: 0; }
`;
  document.head.appendChild(style);
});
