/* One figure for one site: its name and modification, its place on the protein bar with the domains, the sequence window, and
   the fact rows of the site card with their values (K.card.siteFacts: the rows the card's summary and the site table also take).
   The figure's credit names what it draws: UniProt for the sequence, InterPro for the domains, and the references of the rows
   that have a value (website.figure_cites). A module of the site kit: K.sitefig.
     K.sitefig.figure(c, facts, head?)   K.figureFrame's result;  head: { mod, note } the modification and the numbering note */
(window.PTMC_MODULES ||= []).push((K) => {
  'use strict';
  const { esc } = K;
  // a variant source, as the variants row names it, and the figure_cites key of its references
  const VAR_CITE = { ClinVar: 'clinvar', gnomAD: 'gnomad', TCGA: 'tcga_changes', DepMap: 'depmap_changes' };
  const cites = (key) => (K.D.figure_cites || {})[key] || [];
  function dois(facts, domains) {
    const out = new Set([...cites('site_card'), ...(domains ? cites('site_card_domains') : [])]);
    for (const r of facts.rows) {
      if (r.none) continue;
      if (r.key === 'readers') cites('experimental_structures_pdb').forEach((d) => out.add(d));
      if (r.key === 'rna' || r.key === 'dna') [...cites('rna_dna_contact'), ...r.dois].forEach((d) => out.add(d));
      if (r.key === 'variants')
        r.source.split('; ').forEach((s) => VAR_CITE[s] && cites(VAR_CITE[s]).forEach((d) => out.add(d)));
    }
    return new Set([...out].filter(Boolean).map((d) => String(d).toLowerCase()));
  }
  function figure(c, facts, head = {}) {
    const PAL = K.PAL,
      Wd = 760,
      P0 = 20,
      X0 = 168,
      X1 = Wd - 24,
      WSL = 1.18,
      body = [];
    const T = (x, y, t, o = {}) =>
      body.push(
        `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${o.size || 11}"${o.weight ? ` font-weight="${o.weight}"` : ''}${
          o.anchor ? ` text-anchor="${o.anchor}"` : ''
        }${o.mono ? ' font-family="IBM Plex Mono, monospace"' : ''} fill="${o.fill || PAL.ink}">${esc(t)}</text>`
      );
    let y = 0;
    // the modification and the numbering note
    [head.mod, head.note].filter(Boolean).forEach((t, i) =>
      K.wrap(t, (X1 - P0) / WSL, i ? 10.5 : 12).forEach((line) => {
        y += i ? 14 : 16;
        T(P0, y, line, { size: i ? 10.5 : 12, fill: i ? PAL.muted : PAL.ink });
      })
    );
    y += 36;
    // the protein: its length, the domains, the site
    const len = (c.seq || '').length || +c.rec?.length || 0,
      R = len > 1 && c.rec?.units && K.map?.regions ? K.map.regions(c.rec, true) : null,
      pq = (q) => X0 + ((q - 1) / Math.max(1, len - 1)) * (X1 - X0);
    T(P0, y + 3.5, 'Protein', { size: 10.5, weight: 700 });
    if (len > 1) {
      T(P0 + 70, y + 3.5, `${len} aa`, { size: 10.5, fill: PAL.muted });
      let from = X0;
      [...(R?.dom || [])]
        .sort((u, v) => u[1] - v[1])
        .forEach((u) => {
          if (pq(u[1]) > from)
            body.push(
              `<rect x="${from.toFixed(1)}" y="${y - 2}" width="${(pq(u[1]) - from).toFixed(1)}" height="4" fill="${PAL.line}"/>`
            );
          from = Math.max(from, pq(u[2]));
        });
      if (from < X1)
        body.push(
          `<rect x="${from.toFixed(1)}" y="${y - 2}" width="${(X1 - from).toFixed(1)}" height="4" fill="${PAL.line}"/>`
        );
      (R?.dom || []).forEach((u) => {
        const x0 = pq(u[1]),
          x1 = pq(u[2]),
          nm = String(u[3] || ''),
          tx = (x0 + x1) / 2,
          half = K.tw(nm, 9.5) / 2 + 4;
        body.push(
          `<rect x="${x0.toFixed(1)}" y="${y - 8}" width="${Math.max(1.5, x1 - x0 - 1).toFixed(1)}" height="16" rx="3" fill="${R.colours.dom}" stroke="${R.colours.domEdge}" stroke-width="0.8"/>`
        );
        if (nm && half * 2 + 4 < x1 - x0 && Math.abs(pq(c.pos) - tx) >= half + 3)
          T(tx, y + 3.3, nm, { size: 9.5, anchor: 'middle', fill: R.colours.domInk });
      });
      body.push(
        `<rect x="${(pq(c.pos) - 1.2).toFixed(1)}" y="${y - 12}" width="2.4" height="24" fill="${K.accent()}"/>`
      );
      T(Math.min(X1 - 10, Math.max(X0 + 10, pq(c.pos))), y - 16, c.label, {
        size: 10.5,
        weight: 700,
        anchor: 'middle',
        fill: K.accent(),
      });
    }
    y += 34;
    // the sequence window
    const w = String(c.window || ''),
      mid = Math.floor(w.length / 2),
      step = Math.min(20, (X1 - X0) / Math.max(1, w.length));
    T(P0, y + 4, 'Sequence', { size: 10.5, weight: 700 });
    body.push(
      `<rect x="${(X0 + mid * step).toFixed(1)}" y="${y - 10}" width="${step.toFixed(1)}" height="20" fill="${K.accent()}" opacity="0.13"/>`
    );
    [...w].forEach((ch, i) =>
      T(X0 + (i + 0.5) * step, y + 4, ch === '_' ? '' : ch, {
        size: 12,
        anchor: 'middle',
        mono: true,
        weight: i === mid ? 700 : 400,
        fill: i === mid ? K.accent() : PAL.ink,
      })
    );
    y += 24;
    // the fact rows: label and value, wrapped, the row as tall as its text
    facts.rows.forEach((r) => {
      const lab = K.wrap(r.label, (X0 - P0 - 10) / WSL, 10.5, 700),
        val = K.wrap(r.value, (X1 - X0) / WSL, 11),
        n = Math.max(lab.length, val.length),
        top = y;
      body.push(`<line x1="${P0}" x2="${X1}" y1="${top}" y2="${top}" stroke="${PAL.line}" stroke-width="0.75"/>`);
      body.push(`<g data-fact="${esc(r.key)}" data-label="${esc(r.label)}" data-value="${esc(r.value)}">`);
      lab.forEach((t, i) => T(P0, top + 15 + i * 14, t, { size: 10.5, weight: 700 }));
      val.forEach((t, i) => T(X0, top + 15 + i * 14, t, { size: 11, fill: r.none ? PAL.muted : PAL.ink }));
      body.push('</g>');
      y += n * 14 + 10;
    });
    const domains = !!R?.dom?.length;
    return K.figureFrame({
      title: `${c.gene} ${c.label}`,
      body: body.join(''),
      bodyH: y,
      W: Wd,
      dois: dois(facts, domains),
      extra: { figure_kind: 'site_card', rows_drawn: facts.rows.length },
    });
  }
  K.sitefig = { figure };
});
