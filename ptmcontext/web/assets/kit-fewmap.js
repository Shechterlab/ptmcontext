/* The protein map cut to a site, as a download, in the small-selection layout (kit-few.js): beside each site's header, for a
   selection of one or two sites, "Download" gives PDF, SVG or PNG of the protein page's map (kit-map.js) zoomed to the site and
   WIN residues each side (widened to a domain or region that holds the site, within MAXWIN residues). The rows are the map's own (the same drawing, rows and key); the AlphaFold and PDBe-KB rows are left out
   because this tab does not read them, and UniProt's rows are drawn from the entry the tab already read for the site's summary.
   Nothing is drawn on the page. A module of the site kit: K.few.tools is read by kit-few.js for each site's header. */
(window.PTMC_MODULES ||= []).push((K) => {
  'use strict';
  const { D, esc } = K;
  const WIN = 30,
    MAXWIN = 120,
    MAXSITES = 2,
    LIVE = ['plddt', 'pdb']; // rows read live per protein page, not on this tab
  const parse = (key) => String(key).match(/^(\d+)-(\d+)$/);
  const protOf = (pi) => {
    const P = D.proteins[pi];
    return P && { i: +pi, acc: P[0], gene: P[1], name: P[2], len: P[3], marks: P[4], cand: P[5] };
  };
  // the offer for one site: only for a selection of one or two sites
  K.few.tools = (s, n) => {
    const m = parse(s.key);
    if (!m || n > MAXSITES || !protOf(m[1]) || !K.map?.figure || !K.exp?.menu || !K.loadProtein) return '';
    return `<span class="few-dl" data-fewmap-site="${esc(s.key)}">${K.exp.menu(['pdf', 'svg', 'png'], 'fewmap', 'the protein map at this site')}</span>`;
  };
  // the window: the site and WIN residues each side, widened to the whole of each domain or region that holds the site (the
  // smallest first) while the window stays within MAXWIN residues
  function window_(p, rec, uni, pos, first) {
    let lo = Math.max(first, pos - WIN),
      hi = Math.min(p.len, pos + WIN);
    (K.map.extents?.(rec, uni, p.acc) || [])
      .filter(([a, b]) => a <= pos && b >= pos)
      .sort((x, y) => x[1] - x[0] - (y[1] - y[0]))
      .forEach(([a, b]) => {
        const l = Math.max(first, Math.min(lo, a)),
          h = Math.min(p.len, Math.max(hi, b));
        if (h - l + 1 <= MAXWIN) [lo, hi] = [l, h];
      });
    return [lo, hi];
  }
  // the map's figure for the window, built with the map's own state set for the call and put back after
  function build(p, rec, uni, pos, kind) {
    const M = K.map.state,
      keep = { zoom: M.zoom, ctx: M.ctx },
      hid = LIVE.filter((id) => !M.off.has(id));
    const first = K.prot?.first ? K.prot.first(p.acc) : 1;
    hid.forEach((id) => M.off.add(id));
    M.zoom = window_(p, rec, uni, pos, first);
    const ctx = {
      p,
      rec,
      uni,
      uniFailed: !uni,
      af: null,
      selected: K.sel?.active() ? K.sel.selectedPositions(p.acc) : null,
      site: null,
      span: null,
    };
    M.ctx = ctx;
    try {
      return kind ? K.map.fileName(kind) : K.map.figure(ctx);
    } finally {
      hid.forEach((id) => M.off.delete(id));
      M.zoom = keep.zoom;
      M.ctx = keep.ctx;
    }
  }
  K.clicks?.push([
    '[data-fewmap]',
    async (el) => {
      const key = el.closest('[data-fewmap-site]')?.dataset.fewmapSite,
        m = key && parse(key),
        p = m && protOf(m[1]);
      if (!p) return;
      const pos = +m[2],
        kind = el.dataset.fewmap;
      let rec, uni;
      try {
        rec = await K.loadProtein(p.acc);
        uni = K.prot?.uniLoaded?.(p.acc) ? await K.prot.loadUni(p.acc) : null;
      } catch (e) {
        alert('The protein’s file could not be read.');
        return;
      }
      K.exportFigure(kind, () => build(p, rec, uni, pos), build(p, rec, uni, pos, kind), el, null);
    },
  ]);
  const style = document.createElement('style');
  style.id = 'kit-fewmap-css';
  style.textContent = `
.few-site-top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 0.2rem 0.8rem; }
.few-site-top > .few-head { min-width: 0; }`;
  document.head.appendChild(style);
});
