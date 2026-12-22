/* RNA and DNA evidence at a site, one model for every view: the level of each nucleic acid at the site (the best of the
   evidence recorded), and the rows behind it (what was measured, the result, its precision, where, how far in residues, the
   source and its paper). The card's summary line, the table on the page, the TSV and the figure all draw from K.nuc.rows, so
   they carry the same rows. The lanes, their kinds and their level are the site file's (website.protein.card.evidence.levels);
   this module knows no source or kind by name. Levels, best first: at this residue (a PDB side chain within 4 Å, or a
   crosslink placed on it alone), one of several candidate residues, in a peptide, in or beside a bound fragment; else none
   recorded. A level is never ranked inside, and no answer of "no" or "not measured" is made up: the site's tables do not say
   what a source covered. RBDmap and pCLAP are a yes only, never an extent or a sequence. A module of the site kit: K.nuc.
     K.nuc.rows(c, span?)          { site, rows: [{id, lane, nucleic, group, name, measured, result, precision, position, distance, sources, level, marks}], levels }
     K.nuc.summary(c)              "RNA: one of several candidate residues · DNA: none recorded"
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
    return { label, url: s.doi ? `https://doi.org/${s.doi}` : s.url || '' };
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
                position: `PDB ${best.id.toUpperCase()}, ${best.d.toFixed(1)} Å`,
                distance: 0,
                sources: [{ code: best.id, label: `PDB ${best.id.toUpperCase()}`, url: entryUrl(best.id) }],
                marks: [{ a: c.pos, b: c.pos, mark: 'placed' }],
              }
            : { result: 'none recorded' }
        );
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
          .sort((a, b) => Math.abs(a.start - c.pos) - Math.abs(b.start - c.pos) || a.start - b.start);
        const seq = c.seq || '';
        put(lane, {
          id: lane.id + '_near',
          measured: String(lane.near || '').replace('{span}', span),
          result: near.length ? 'yes' : 'none recorded',
          position: near
            .map(
              (r) =>
                `${(seq[r.start - 1] || '') + c.shown(r.start)}${r.place === 'candidate_residue' ? ' (candidate)' : ''}`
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

  // ---- the table and the TSV: the same rows -------------------------------------------------------------------------
  const refLinks = (r) =>
    r.sources
      .map((s) => (s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a>` : esc(s.label)))
      .join(', ');
  const resultWord = (r) => (r.result === 'candidate' ? 'one of several' : r.result);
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
    return [
      [
        'site',
        'measured',
        'result',
        'precision',
        'position',
        'distance_aa',
        'source',
        'reference',
        ...K.TAIL_HEAD,
      ].join('\t'),
      ...set.flatMap((s) =>
        s.rows.map((r) =>
          [
            s.site,
            r.measured,
            resultWord(r),
            r.precision,
            plainNum(r.position).replace(/ \(candidate\)/g, ' (candidate)'),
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
    ].join('\n');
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
      top = 46,
      body = [],
      used = new Set(),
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
      T(xc(c.pos), top - 22, c.label, { size: 11, weight: 700, anchor: 'middle', fill: K.accent() });
    });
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
          `<line x1="8" x2="${X1}" y1="${(y - LH / 2).toFixed(1)}" y2="${(y - LH / 2).toFixed(1)}" stroke="${PAL.line}" stroke-width="0.75"/>`
        );
      T(8, y + 3.5, lane.group, { size: 10.5, weight: 700 });
      T(78, y + 3.5, lane.name, { size: 10.5, fill: PAL.muted });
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
              else if (m.mark === 'yes') g.push(`<circle cx="${xc(m.a).toFixed(1)}" cy="${y}" r="6" fill="${col}"/>`);
              else {
                g.push(
                  `<rect x="${x0.toFixed(1)}" y="${y - 7}" width="${Math.max(2, x1 - x0).toFixed(1)}" height="14" fill="${col}" opacity="${m.mark === 'peptide' ? 0.75 : 0.32}" rx="2"/>`
                );
                if (x1 - x0 > 70 && r.position)
                  g.push(
                    `<text x="${((x0 + x1) / 2).toFixed(1)}" y="${y + 3.5}" font-size="10" text-anchor="middle" fill="${PAL.ink}">${esc(r.position)}</text>`
                  );
              }
            });
            if (r.marks.length) cited.push(...r.sources.map((s) => s.label));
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
    T(8, bot + 20, `Residue (${cs[0].acc})`, { size: 10, fill: PAL.muted });
    // the key: only the marks drawn
    const items = [
      [
        'placed',
        (x, y) => `<rect x="${x + 5}" y="${y - 7}" width="6" height="14" fill="${RNA}"/>`,
        'on this residue alone',
      ],
      [
        'candidate',
        (x, y) =>
          `<rect x="${x + 5}" y="${y - 7}" width="6" height="14" fill="${PAL.bg}" stroke="${RNA}" stroke-width="1.5"/>`,
        'one of several residues',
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
      bodyH: bot + 28 - 0,
      W: Wd,
      keySvg: key,
      keyH: key ? ky + 16 : 0,
      note: uniq(cited).length ? `Sources: ${uniq(cited).join('; ')}.` : '',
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
