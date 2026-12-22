/* RNA and DNA evidence at a site, one model for every view: the level of each nucleic acid at the site (the best of the
   evidence recorded), and the rows behind it (what was measured, the result, its precision, where, how far in residues, the
   source and its paper). The card's summary line, the table on the page, the TSV and the figure all draw from K.nuc.rows, so
   they carry the same rows. The lanes, their kinds and their level are the site file's (website.protein.card.evidence.levels);
   this module knows no source or kind by name. Levels, best first: at this residue (a PDB side chain within 4 Å, or a
   crosslink placed on it alone), one of several residues, in a peptide, in or beside a bound fragment; else none
   recorded. A level is never ranked inside, and no answer of "no" or "not measured" is made up: the site's tables do not say
   what a source covered. RBDmap and pCLAP are a yes only, never an extent or a sequence. A module of the site kit: K.nuc.
     K.nuc.rows(c, span?)          { site, rows: [{id, lane, nucleic, group, name, measured, result, precision, position, distance, sources, level, marks}], levels }
     K.nuc.summary(c)              "RNA: one of several residues · DNA: none recorded"
     K.nuc.detail(cs, o?)          a closed fold: the summary on its line, the figure and the table, with a Download menu
     K.nuc.figure(cs, title?)      K.figureFrame's result;  K.nuc.tsv(cs)  the rows as a TSV */
(window.PTMC_MODULES ||= []).push((K) => {
  'use strict';
  const { D, esc } = K;
  const EV = D.protein_view?.card?.evidence || {},
    LV = EV.levels || null,
    SPECS = D.attribute_specs || {},
    SRC = D.protein_view?.map?.sources || {},
    TH = D.tables || {};
  const SAVED = new Map(),
    OPEN = new Map(); // a fold's state, kept when the card is drawn again
  const SPAN_MAX = 60, // the figure's widest window, in residues
    PAD = 12; // residues shown either side of the sites
  const minus = (n) => String(n).replace('-', '−');
  const signed = (n) => (n > 0 ? '+' : '') + minus(n);
  const on = () => !!LV && !!K.card?.rows;
  const words = () => LV?.words || [];
  const levelWord = (n) => words()[n - 1] || '';
  const rows0 = (c, name) => (name && TH[name] ? K.card.rows(c.tb, name) : []);

  // a source code as the paper it names: "Panhale 2019", with its DOI (or page) as the link
  function paper(code) {
    const s = SRC[code];
    if (!s) return { label: code, url: '' };
    const m = /^([^,(]+?)(?: et al\.|\s*&[^,]*)?,[^(]*\((\d{4})\)/.exec(s.cite || ''),
      label = m ? `${m[1].trim()} ${m[2]}` : s.label || code;
    return { label, url: s.doi ? `https://doi.org/${s.doi}` : s.url || '', doi: s.doi || '' };
  }
  const entryUrl = (id) => (EV.entries?.url || '').replace('{id}', encodeURIComponent(id));
  const uniq = (xs) => [...new Set(xs.filter(Boolean))];
  const attrList = (c, name) => {
    const s = SPECS[name],
      v = c.attr(name);
    return !s || v === '' || v == null ? [] : s.kind === 'list' ? String(v).split(s.separator || '; ') : [v];
  };

  // ---- the rows of a site --------------------------------------------------------------------------------------------
  function rows(c, span = LV?.span ?? 10) {
    if (!on()) return { site: c.label, rows: [], levels: {} };
    const res = rows0(c, LV.table),
      flags = LV.flags ? attrList(c, LV.flags) : [],
      wins = (EV.sequences?.tables || []).flatMap((n) => (TH[n] ? K.card.at(c.tb, n, c.pos) : [])),
      out = [];
    const hit = (r) => r.start <= c.pos && c.pos <= r.end;
    const srcOf = (codes) =>
      uniq(codes.flatMap((x) => String(x || '').split(/;\s*/)))
        .map((x) => ({ code: x, ...paper(x) }))
        .filter((x, i, all) => x.label && all.findIndex((y) => y.label === x.label) === i);
    const put = (lane, o) =>
      out.push({
        id: o.id || lane.id,
        lane: lane.id,
        nucleic: lane.nucleic,
        group: lane.group,
        name: lane.name,
        measured: o.measured || lane.label,
        result: o.result,
        precision: lane.precision || '',
        position: o.position ?? '',
        distance: o.distance ?? '',
        sources: o.sources || srcOf(lane.sources || []),
        level: o.level || 0,
        marks: o.marks || [],
      });
    for (const lane of LV.lanes || []) {
      if (lane.how === 'contact') {
        // a side chain within 4 Å of the nucleic acid in a PDB entry: the closest, with its entry
        let best = null;
        for (const r of wins) {
          const d = r.distance === '' || r.distance == null ? NaN : +r.distance;
          if (r.kind !== lane.kind || +(r.offset || 0) !== 0 || !Number.isFinite(d) || !r.entry) continue;
          if (!best || d < best.d) best = { d, id: String(r.entry).split(/;\s*/)[0] };
        }
        put(
          lane,
          best
            ? {
                result: 'yes',
                level: lane.level,
                position: `PDB ${best.id.toUpperCase()}, distance ${best.d.toFixed(1)} Å`,
                distance: 0,
                sources: [{ code: best.id, label: `PDB ${best.id.toUpperCase()}`, url: entryUrl(best.id) }],
                marks: [{ a: c.pos, b: c.pos, mark: 'contact' }],
              }
            : { result: 'none recorded' }
        );
        // the contacts of the residues beside this one, each with an entry: a row of its own that gives this site no level
        if (lane.near) {
          const by = new Map();
          for (const r of wins) {
            const off = +(r.offset || 0);
            if (r.kind !== lane.kind || !off || !r.entry) continue;
            if (!by.has(off)) by.set(off, String(r.entry).split(/;\s*/)[0]);
          }
          const near = [...by].sort((a, b) => a[0] - b[0]).map(([off, id]) => ({ off, at: c.pos + off, id }));
          put(lane, {
            id: lane.id + '_near',
            measured: lane.near,
            result: near.length ? 'yes' : 'none recorded',
            position: near
              .map((r) => `${(c.seq || '')[r.at - 1] || ''}${c.shown(r.at)} (PDB ${r.id.toUpperCase()})`)
              .join('; '),
            distance: near.map((r) => signed(r.off)).join('; '),
            sources: uniq(near.map((r) => r.id)).map((id) => ({
              code: id,
              label: `PDB ${id.toUpperCase()}`,
              url: entryUrl(id),
            })),
            marks: near.map((r) => ({ a: r.at, b: r.at, mark: 'contact' })),
          });
        }
      } else if (lane.how === 'residue') {
        const mine = res.filter((r) => lane.kinds.includes(r.kind) && r.start === r.end),
          at = mine.find((r) => r.start === c.pos && r.place !== 'candidate_residue'),
          cand = mine.find((r) => r.start === c.pos && r.place === 'candidate_residue'),
          h = at || cand;
        put(
          lane,
          h
            ? {
                result: at ? 'yes' : 'candidate',
                level: at ? 1 : 2,
                position: c.label,
                distance: 0,
                sources: srcOf([h.source]),
                marks: [{ a: c.pos, b: c.pos, mark: at ? 'placed' : 'candidate' }],
              }
            : { result: 'none recorded' }
        );
        // the other residues of the kind within span, each with how far it is and whether it is one of several
        const near = mine
          .filter((r) => r.start !== c.pos && Math.abs(r.start - c.pos) <= span)
          .sort((a, b) => a.start - b.start);
        const seq = c.seq || '';
        put(lane, {
          id: lane.id + '_near',
          measured: String(lane.near || '').replace('{span}', span),
          result: near.length ? 'yes' : 'none recorded',
          position: near
            .map(
              (r) => `${(seq[r.start - 1] || '') + c.shown(r.start)}${r.place === 'candidate_residue' ? SEV_TAG : ''}`
            )
            .join('; '),
          distance: near.map((r) => signed(r.start - c.pos)).join('; '),
          sources: srcOf(near.map((r) => r.source)).length
            ? srcOf(near.map((r) => r.source))
            : srcOf(lane.sources || []),
          marks: near.map((r) => ({
            a: r.start,
            b: r.start,
            mark: r.place === 'candidate_residue' ? 'candidate' : 'placed',
          })),
        });
      } else if (lane.how === 'span') {
        const h = res.find(
          (r) =>
            lane.kinds.includes(r.kind) &&
            r.start !== r.end &&
            hit(r) &&
            (!lane.places || lane.places.includes(r.place))
        );
        put(
          lane,
          h
            ? {
                result: 'yes',
                level: lane.level,
                position: `${c.shown(h.start)}–${c.shown(h.end)}`,
                distance: 0,
                sources: srcOf([h.source]).length ? srcOf([h.source]) : srcOf(lane.sources || []),
                marks: [{ a: h.start, b: h.end, mark: lane.level === 3 ? 'peptide' : 'region' }],
              }
            : { result: 'none recorded' }
        );
      } else if (lane.how === 'flag') {
        const yes = (lane.values || []).some((v) => flags.includes(v));
        put(
          lane,
          yes
            ? {
                result: 'yes',
                level: lane.level,
                position: 'extent not shown',
                distance: 0,
                marks: [{ a: c.pos, b: c.pos, mark: 'yes' }],
              }
            : { result: 'none recorded' }
        );
      }
    }
    const levels = {};
    for (const r of out)
      if (r.level && (!levels[r.nucleic] || r.level < levels[r.nucleic])) levels[r.nucleic] = r.level;
    return { site: `${c.gene} ${c.label}`, c, rows: out, levels };
  }
  // a crosslink kind of the lanes (a residue lane's) that the site's evidence names although no row of the kind is on this residue
  function crosslinkNearOnly(c, kind) {
    if (!on() || !(LV.lanes || []).some((l) => l.how === 'residue' && l.kinds.includes(kind))) return false;
    const res = rows0(c, LV.table);
    return !res.some((r) => r.kind === kind && r.start <= c.pos && c.pos <= r.end);
  }
  const nucleicWord = (k) => (EV.sequences?.kinds || D.protein_view?.nucleic?.kinds || {})[k] || k.toUpperCase();
  const KINDS = () => uniq((LV?.lanes || []).map((l) => l.nucleic));
  function summary(c) {
    if (!on()) return '';
    const { levels } = rows(c);
    return KINDS()
      .map((k) => `${nucleicWord(k)}: ${levels[k] ? levelWord(levels[k]) : 'none recorded'}`)
      .join(' · ');
  }

  // one fact a nucleic acid at the site: its level in words, the rows behind it, their studies and PDB entries (the card's
  // summary rows, the site figure and the site table take these)
  function facts(c) {
    if (!on()) return [];
    const { rows: rs, levels } = rows(c);
    return KINDS().map((k) => {
      const hit = rs.filter((r) => r.nucleic === k && r.level > 0),
        src = hit.flatMap((r) => r.sources),
        ids = uniq(src.filter((s) => /^PDB /.test(s.label)).map((s) => s.label.slice(4)));
      return {
        key: k,
        label: nucleicWord(k),
        value: levels[k] ? levelWord(levels[k]) : '',
        sources: [
          ...uniq(src.filter((s) => !/^PDB /.test(s.label)).map((s) => s.label)),
          ...(ids.length ? ['PDB'] : []),
        ],
        ids,
        link: (src.find((s) => s.url) || {}).url || '',
        dois: uniq(src.map((s) => s.doi)),
      };
    });
  }

  // ---- the table and the TSV: the same rows -------------------------------------------------------------------------
  const SEVERAL = 'one of several residues',
    SEV_TAG = ' (one of several)';
  const refLinks = (r) =>
    r.sources
      .map((s) => (s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a>` : esc(s.label)))
      .join(', ');
  const resultWord = (r) => (r.result === 'candidate' ? SEVERAL : r.result);
  function tableHtml(set) {
    const head =
      '<tr><th>Measured</th><th>Result</th><th>Precision</th><th>Position</th><th>Distance (aa)</th><th>Source</th></tr>';
    return set
      .map(
        (s) =>
          (set.length > 1 ? `<h5 class="nuc-site">${esc(s.site)}</h5>` : '') +
          `<div class="tbl-wrap"><table class="nuc-table"><thead>${head}</thead><tbody>${s.rows
            .map(
              (r) =>
                `<tr data-nuc-row="${esc(r.id)}"><td>${esc(r.measured)}</td><td class="nuc-${r.result === 'yes' ? 'y' : r.result === 'candidate' ? 'c' : 'n'}">${esc(resultWord(r))}</td>` +
                `<td>${esc(r.precision)}</td><td>${esc(r.position) || '–'}</td><td>${esc(r.distance) === '' ? '–' : esc(r.distance)}</td><td>${refLinks(r) || '–'}</td></tr>`
            )
            .join('')}</tbody></table></div>`
      )
      .join('');
  }
  const plainNum = (v) => String(v).replace(/−/g, '-');
  function tsv(cs) {
    const set = cs.map((c) => rows(c));
    return (
      K.preamble(
        nameOf(cs),
        'one row per site and measurement: RNA and DNA contacts in PDB structures and crosslinks in cells at the site and near it; distance_aa: residues from the site.'
      ) +
      [
        [
          'uniprot_accession',
          'site',
          'uniprot_position',
          'measured',
          'result',
          'precision',
          'measured_position',
          'distance_aa',
          'source',
          'reference',
          ...K.TAIL_HEAD,
        ].join('\t'),
        ...set.flatMap((s, i) =>
          s.rows.map((r) =>
            [
              cs[i].acc,
              s.site,
              cs[i].pos,
              r.measured,
              resultWord(r),
              r.precision,
              plainNum(r.position),
              plainNum(r.distance),
              r.sources.map((x) => x.label).join('; '),
              r.sources
                .map((x) => x.url)
                .filter(Boolean)
                .join('; '),
              ...K.tsvTail(),
            ].join('\t')
          )
        ),
      ].join('\n') +
      '\n'
    );
  }

  // ---- the figure ----------------------------------------------------------------------------------------------------
  const RNA = '#7B4FBF',
    DNA = '#B7791F';
  function window_(cs) {
    const ps = cs.map((c) => c.pos).sort((x, y) => x - y),
      len = cs[0].seq?.length || cs[0].p?.len || Infinity;
    let a = Math.max(1, ps[0] - PAD),
      b = Math.min(len, ps[ps.length - 1] + PAD);
    if (b - a + 1 > SPAN_MAX) b = a + SPAN_MAX - 1;
    if (b - a < 30) {
      const m = 30 - (b - a);
      a = Math.max(1, a - Math.ceil(m / 2));
      b = Math.min(len, a + 30);
    }
    return { a, b };
  }
  // the sites a figure draws: those within the window of the first (a protein's far-apart sites are in the table, not the figure)
  function figureSites(cs) {
    const s = [...cs].sort((x, y) => x.pos - y.pos),
      first = s[0];
    return s.filter((c) => c.pos - first.pos <= SPAN_MAX - 2 * PAD);
  }
  function figure(cs, title) {
    cs = figureSites(cs);
    const set = cs.map((c) => rows(c)),
      { a, b } = window_(cs),
      PAL = K.PAL,
      Wd = 760,
      P0 = 20, // the frame's margin: labels start where the title does
      X0 = 168,
      X1 = Wd - 24,
      n = b - a + 1,
      st = (X1 - X0) / n,
      xl = (p) => X0 + (p - a) * st,
      xc = (p) => xl(p) + st / 2,
      lanes = LV.lanes,
      LH = 28,
      seq = cs[0].seq || '',
      letters = !!seq && st >= 9,
      OV = 82, // the whole protein above the window
      // neighboring sites whose names would touch take a higher line each
      ends = [],
      lev = Object.fromEntries(
        cs.map((c) => {
          const half = K.tw(c.label, 11, 700) / 2 + 3,
            k = ends.findIndex((x) => xc(c.pos) - half >= x),
            l = k < 0 ? ends.length : k;
          ends[l] = xc(c.pos) + half;
          return [c.pos, l];
        })
      ),
      top = 46 + OV + 15 * Math.max(0, ends.length - 1),
      body = [],
      used = new Set(),
      once = new Set(), // an extent shared by two sites is drawn once
      cited = [];
    const colour = (k) => (k === 'dna' ? DNA : RNA),
      T = (x, y, t, o = {}) =>
        body.push(
          `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${o.size || 10.5}"${o.weight ? ` font-weight="${o.weight}"` : ''}${
            o.anchor ? ` text-anchor="${o.anchor}"` : ''
          }${o.mono ? ` font-family="IBM Plex Mono, monospace"` : ''} fill="${o.fill || PAL.ink}">${esc(t)}</text>`
        );
    const yOf = (i) => top + i * LH + LH / 2,
      bot = top + lanes.length * LH;
    // the sites' columns and names; the sequence
    cs.forEach((c) => {
      body.push(
        `<rect x="${xl(c.pos).toFixed(1)}" y="${top - 16}" width="${st.toFixed(1)}" height="${bot - top + 16}" fill="${K.accent()}" opacity="0.13"/>`
      );
      T(xc(c.pos), top - 22 - 15 * lev[c.pos], c.label, { size: 11, weight: 700, anchor: 'middle', fill: K.accent() });
    });
    // the whole protein: its length, the domains, the sites, and the window they are enlarged in
    const len = (cs[0].seq || '').length || +cs[0].rec?.length || 0;
    if (len > 1) {
      const R = cs[0].rec?.units && K.map?.regions ? K.map.regions(cs[0].rec, true) : null,
        pq = (q) => X0 + ((q - 1) / (len - 1)) * (X1 - X0),
        oy = 20;
      T(P0, oy + 3.5, 'Protein', { size: 10.5, weight: 700 });
      T(P0 + 70, oy + 3.5, `${len} aa`, { size: 10.5, fill: PAL.muted });
      // the backbone shows only between the domains (a name set in a box is not crossed by it)
      let from = X0;
      [...(R?.dom || [])]
        .sort((u, v) => u[1] - v[1])
        .forEach((u) => {
          if (pq(u[1]) > from)
            body.push(
              `<rect x="${from.toFixed(1)}" y="${oy - 2}" width="${(pq(u[1]) - from).toFixed(1)}" height="4" fill="${PAL.line}"/>`
            );
          from = Math.max(from, pq(u[2]));
        });
      if (from < X1)
        body.push(
          `<rect x="${from.toFixed(1)}" y="${oy - 2}" width="${(X1 - from).toFixed(1)}" height="4" fill="${PAL.line}"/>`
        );
      (R?.dom || []).forEach((u) => {
        const x0 = pq(u[1]),
          x1 = pq(u[2]);
        body.push(
          `<rect x="${x0.toFixed(1)}" y="${oy - 8}" width="${Math.max(1.5, x1 - x0 - 1).toFixed(1)}" height="16" rx="3" fill="${R.colours.dom}" stroke="${R.colours.domEdge}" stroke-width="0.8"/>`
        );
        const nm = String(u[3] || '');
        const tx = (x0 + x1) / 2,
          half = K.tw(nm, 9.5) / 2 + 4; // a name is left out where a site's mark would cross it
        if (nm && half * 2 + 4 < x1 - x0 && !cs.some((c) => Math.abs(pq(c.pos) - tx) < half + 3))
          T(tx, oy + 3.3, nm, { size: 9.5, anchor: 'middle', fill: R.colours.domInk });
      });
      cs.forEach((c) =>
        body.push(
          `<rect x="${(pq(c.pos) - 1.2).toFixed(1)}" y="${oy - 12}" width="2.4" height="24" fill="${K.accent()}"/>`
        )
      );
      body.push(
        `<path d="M${pq(a).toFixed(1)} ${oy + 13}L${X0} ${OV - 6}M${pq(b + 1).toFixed(1)} ${oy + 13}L${X1} ${OV - 6}" stroke="${PAL.muted}" stroke-width="0.75" fill="none"/>`
      );
    }
    if (letters)
      for (let p = a; p <= b; p++)
        T(xc(p), top - 4, seq[p - 1] || '', {
          size: 10,
          anchor: 'middle',
          mono: true,
          weight: cs.some((c) => c.pos === p) ? 700 : 400,
          fill: cs.some((c) => c.pos === p) ? K.accent() : PAL.ink,
        });
    lanes.forEach((lane, i) => {
      const y = yOf(i),
        col = colour(lane.nucleic);
      if (i)
        body.push(
          `<line x1="${P0}" x2="${X1}" y1="${(y - LH / 2).toFixed(1)}" y2="${(y - LH / 2).toFixed(1)}" stroke="${PAL.line}" stroke-width="0.75"/>`
        );
      T(P0, y + 3.5, lane.group, { size: 10.5, weight: 700 });
      T(P0 + 70, y + 3.5, lane.name, { size: 10.5, fill: PAL.muted });
      let drawn = false;
      cs.forEach((c, k) => {
        set[k].rows
          .filter((r) => r.lane === lane.id)
          .forEach((r) => {
            const g = [];
            r.marks.forEach((m) => {
              if (m.b < a || m.a > b) return;
              drawn = true;
              used.add(m.mark + ':' + lane.nucleic);
              const key = `${lane.id}|${m.mark}|${m.a}|${m.b}`;
              if (once.has(key)) return;
              once.add(key);
              const x0 = xl(Math.max(m.a, a)),
                x1 = xl(Math.min(m.b, b) + 1);
              if (m.mark === 'placed')
                g.push(
                  `<rect x="${(xc(m.a) - Math.min(3.5, st * 0.35)).toFixed(1)}" y="${(y - 10).toFixed(1)}" width="${Math.min(7, st * 0.7).toFixed(1)}" height="20" fill="${col}"/>`
                );
              else if (m.mark === 'candidate')
                g.push(
                  `<rect x="${(xc(m.a) - Math.min(3.2, st * 0.32)).toFixed(1)}" y="${(y - 9.2).toFixed(1)}" width="${Math.min(6.4, st * 0.64).toFixed(1)}" height="18.4" fill="${PAL.bg}" stroke="${col}" stroke-width="1.6"/>`
                );
              else if (m.mark === 'contact')
                g.push(
                  `<path d="M${xc(m.a).toFixed(1)} ${y - 9}L${(xc(m.a) + 7).toFixed(1)} ${y}L${xc(m.a).toFixed(1)} ${y + 9}L${(xc(m.a) - 7).toFixed(1)} ${y}Z" fill="${col}"/>`
                );
              else if (m.mark === 'yes') g.push(`<circle cx="${xc(m.a).toFixed(1)}" cy="${y}" r="6" fill="${col}"/>`);
              else {
                const op = m.mark === 'peptide' ? 0.75 : 0.32;
                g.push(
                  `<rect x="${x0.toFixed(1)}" y="${y - 7}" width="${Math.max(2, x1 - x0).toFixed(1)}" height="14" fill="${col}" opacity="${op}" rx="2"/>`
                );
                // an extent that goes on past the window ends in an arrow
                if (m.a < a)
                  g.push(
                    `<path d="M${x0.toFixed(1)} ${y - 7}L${(x0 - 8).toFixed(1)} ${y}L${x0.toFixed(1)} ${y + 7}Z" fill="${col}" opacity="${op}"/>`
                  );
                if (m.b > b)
                  g.push(
                    `<path d="M${x1.toFixed(1)} ${y - 7}L${(x1 + 8).toFixed(1)} ${y}L${x1.toFixed(1)} ${y + 7}Z" fill="${col}" opacity="${op}"/>`
                  );
                // its text goes in the longest stretch of the bar that no site's column covers
                if (r.position) {
                  const cuts = cs
                      .map((q) => [xl(q.pos), xl(q.pos) + st])
                      .filter(([u, v]) => v > x0 && u < x1)
                      .sort((p1, p2) => p1[0] - p2[0]),
                    segs = [];
                  let from = x0;
                  cuts.forEach(([u, v]) => {
                    if (u > from) segs.push([from, u]);
                    from = Math.max(from, v);
                  });
                  if (from < x1) segs.push([from, x1]);
                  const best = segs.sort((p1, p2) => p2[1] - p2[0] - (p1[1] - p1[0]))[0],
                    txt = r.position;
                  if (best && best[1] - best[0] > K.tw(txt, 10) + 8)
                    g.push(
                      `<text x="${((best[0] + best[1]) / 2).toFixed(1)}" y="${y + 3.5}" font-size="10" text-anchor="middle" fill="${PAL.ink}">${esc(txt)}</text>`
                    );
                }
              }
            });
            if (r.marks.length) cited.push(...r.sources.map((x) => ({ label: x.label, doi: x.doi })));
            body.push(`<g data-row="${esc(r.id)}" data-site="${esc(set[k].site)}">${g.join('')}</g>`);
          });
      });
      if (!drawn) T(X0 + 6, y + 3.5, 'none recorded', { size: 10.5, anchor: 'start', fill: PAL.muted });
    });
    // the axis
    body.push(`<line x1="${X0}" x2="${X1}" y1="${bot + 3}" y2="${bot + 3}" stroke="${PAL.ink}" stroke-width="0.75"/>`);
    const step = n > 40 ? 10 : 5;
    for (let p = Math.ceil(a / step) * step; p <= b; p += step) {
      body.push(
        `<line x1="${xc(p).toFixed(1)}" x2="${xc(p).toFixed(1)}" y1="${bot + 3}" y2="${bot + 8}" stroke="${PAL.ink}" stroke-width="0.75"/>`
      );
      T(xc(p), bot + 20, String(cs[0].shown(p)), { size: 10, anchor: 'middle' });
    }
    T(P0, bot + 20, `Residue (${cs[0].acc})`, { size: 10, fill: PAL.muted });
    // the key: only the marks drawn
    const items = [
      [
        'placed',
        (x, y) => `<rect x="${x + 5}" y="${y - 7}" width="6" height="14" fill="${RNA}"/>`,
        'on this residue alone',
      ],
      [
        'contact',
        (x, y) => `<path d="M${x + 8} ${y - 7}L${x + 15} ${y}L${x + 8} ${y + 7}L${x + 1} ${y}Z" fill="${RNA}"/>`,
        'side chain within 4 Å in a structure',
      ],
      [
        'candidate',
        (x, y) =>
          `<rect x="${x + 5}" y="${y - 7}" width="6" height="14" fill="${PAL.bg}" stroke="${RNA}" stroke-width="1.5"/>`,
        SEVERAL,
      ],
      [
        'peptide',
        (x, y) => `<rect x="${x}" y="${y - 6}" width="16" height="12" fill="${RNA}" opacity="0.75" rx="2"/>`,
        'peptide',
      ],
      [
        'region',
        (x, y) => `<rect x="${x}" y="${y - 6}" width="16" height="12" fill="${RNA}" opacity="0.32" rx="2"/>`,
        'region',
      ],
      ['yes', (x, y) => `<circle cx="${x + 8}" cy="${y}" r="5" fill="${RNA}"/>`, 'yes, extent not shown'],
    ].filter((it) => [...used].some((u) => u.startsWith(it[0] + ':')));
    let key = '',
      kx = 20,
      ky = 9;
    const kw = X1;
    items.forEach(([, draw, text]) => {
      const w = 24 + Math.ceil(K.tw(text, 10.5)) + 14;
      if (kx + w > kw) {
        kx = 20;
        ky += 18;
      }
      key +=
        draw(kx, ky) + `<text x="${kx + 22}" y="${ky + 3.5}" font-size="10.5" fill="${PAL.muted}">${esc(text)}</text>`;
      kx += w;
    });
    if (used.size && [...used].some((u) => u.endsWith(':dna')) && [...used].some((u) => u.endsWith(':rna')))
      key += `<text x="${kx}" y="${ky + 3.5}" font-size="10.5" fill="${RNA}">RNA</text><text x="${kx + 34}" y="${ky + 3.5}" font-size="10.5" fill="${DNA}">DNA</text>`;
    const names = cs.map((c) => c.label).join(', ');
    return K.figureFrame({
      title: title || `RNA and DNA contact evidence: ${cs[0].gene} ${names}`,
      sub: `${cs[0].gene}, ${cs[0].seq ? cs[0].seq.length + ' aa' : cs[0].acc}`,
      body: body.join(''),
      bodyH: bot + 28,
      W: Wd,
      keySvg: key,
      keyH: key ? ky + 16 : 0,
      dois: new Set(
        [...(K.figDois?.('rna_dna_contact') || []), ...uniq(cited).map((x) => x.doi)]
          .filter(Boolean)
          .map((d) => d.toLowerCase())
      ),
      extra: {
        figure_kind: 'rna_dna_contact',
        sites: cs.length,
        rows_drawn: set.reduce((s, x) => s + x.rows.length, 0),
      },
    });
  }

  // ---- the fold: the summary on its line, the figure and the table behind it -------------------------------------------
  const slug = (t) =>
    String(t)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
  function menu(id, label) {
    return `<span class="nuc-dl" data-nuc-id="${esc(id)}">${K.exp.menu(['pdf', 'svg', 'png', 'tsv'], 'nucdl', label)}</span>`;
  }
  const nameOf = (cs) => `${cs[0].gene} ${cs.map((c) => c.label).join(' ')}`;
  function body(cs) {
    const id = 'nuc-' + slug(nameOf(cs));
    SAVED.set(id, { cs });
    const f = figureSites(cs).length ? figure(cs) : null;
    // on the page the figure ends before the credit (the download keeps it)
    const shownSvg = f
      ? f.svg.replace(/height="\d+" viewBox="0 0 (\d+) \d+"/, `height="${f.bodyEnd}" viewBox="0 0 $1 ${f.bodyEnd}"`)
      : '';
    return (
      `<div class="nuc-head">${menu(id, 'RNA and DNA contact of ' + nameOf(cs))}</div>` +
      (f ? `<div class="nuc-fig" role="img" aria-label="${esc(f.title)}">${shownSvg}</div>` : '') +
      tableHtml(cs.map((c) => rows(c)))
    );
  }
  function detail(cs, o = {}) {
    cs = [].concat(cs);
    if (!on() || !cs.length) return '';
    const line = cs.length === 1 ? summary(cs[0]) : '',
      fid = o.id || 'sc-nucleic',
      open = OPEN.has(fid) ? OPEN.get(fid) : !!o.open;
    return (
      `<details class="sc-vars sc-nuc" id="${esc(fid)}"${open ? ' open' : ''}>` +
      `<summary><h4>${esc(o.title || 'RNA and DNA contact')}</h4>${line ? ` <span class="muted nuc-sum">${esc(line)}</span>` : ''}</summary>` +
      `<div class="nuc-body" data-nuc-late="${esc('nuc-' + slug(nameOf(cs)))}"${open ? ' data-drawn="1"' : ''}>${open ? body(cs) : ''}</div></details>`
    );
  }
  // the body is drawn when the fold opens (a figure per site would slow a long list)
  const fill = (el) => {
    const d = el.closest('details');
    if (!d || !d.open || el.dataset.drawn) return;
    const s = SAVED.get(el.dataset.nucLate);
    if (!s) return;
    el.innerHTML = body(s.cs);
    el.dataset.drawn = '1';
  };
  document.addEventListener(
    'toggle',
    (e) => {
      const el = e.target?.querySelector?.(':scope > [data-nuc-late]');
      if (!el) return;
      OPEN.set(e.target.id, e.target.open);
      fill(el);
    },
    true
  );
  K.clicks.push([
    '[data-nucdl]',
    (el) => {
      const s = SAVED.get(el.closest('[data-nuc-id]')?.dataset.nucId);
      if (!s) return;
      K.exportFigure(
        el.dataset.nucdl,
        () => figure(s.cs),
        `${D.site.id}_${s.cs[0].gene}_${s.cs.map((c) => c.label).join('_')}`.replace(/[^A-Za-z0-9_.-]+/g, '_'),
        el,
        () => tsv(s.cs)
      );
    },
  ]);
  K.nuc = {
    on,
    rows,
    crosslinkNearOnly,
    summary,
    facts,
    detail: (cs, o) => (SAVED.set('nuc-' + slug(nameOf([].concat(cs))), { cs: [].concat(cs) }), detail(cs, o)),
    figure,
    tsv,
    body,
    tableHtml,
    levelWord,
    window: window_,
    figureSites,
  };
});
