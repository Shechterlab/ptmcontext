/* The evidence grid of the selected-sites layout (K.few), as a download only: one row per listed site, one column per fact
   that a tab hands over as a count or a yes/no, drawn through the kit's figure frame (PDF, SVG, PNG) beside a TSV. A tab marks
   the facts it wants in the grid: {text, key, label, n?}; n is the count (a cell shaded by it, per column), no n is a yes/no (a dot),
   dash is what an en dash stands for in the cell. Facts without a key stay chips only. A module of the site kit: K.fewfig.
     K.fewfig.grid(sites)         { cols: [{key, label, count}], rows: [{label, acc, pos, cells: {key: n | true}}] }
     K.fewfig.bar(title, sites, note)   the Download menu's HTML ('' when no fact is in the grid); the sites are kept for the click */
(window.PTMC_MODULES ||= []).push((K) => {
  'use strict';
  const { D, esc, int } = K;
  const SZ = 10.5,
    RH = 22,
    CW0 = 74,
    PAD = 20,
    LABMAX = 200,
    SAVED = new Map();
  const plain = (h) => {
    const t = document.createElement('template');
    t.innerHTML = String(h || '');
    return t;
  };
  // the site's name as the page shows it (its link text), and where it is: the key is "<protein index>-<position>"
  function rowOf(s) {
    if (s.label) return { label: s.label, acc: s.acc || '', pos: s.pos ?? '' };
    const t = plain(s.head).content,
      a = t.querySelector('a'),
      k = /^(\d+)-(\d+)$/.exec(s.key || ''),
      pr = k ? D.proteins[+k[1]] || [] : [];
    return {
      label: (a || t).textContent.replace(/\s+/g, ' ').trim(),
      acc: pr[0] || '',
      pos: k ? +k[2] : '',
    };
  }
  function grid(sites) {
    const cols = [],
      rows = sites.map((s) => {
        const r = { ...rowOf(s), cells: {}, src: {} };
        (s.facts || []).forEach((f) => {
          if (!f.key || !f.label) return;
          let c = cols.find((x) => x.key === f.key);
          if (!c) {
            // a new column goes after the one whose fact comes before it in this site (so the order is the tab's, whichever site
            // shows a fact first), or before the one that comes after it
            const ks = (s.facts || []).filter((x) => x.key && x.label).map((x) => x.key),
              i = ks.indexOf(f.key),
              prev = cols.findIndex((x) => x.key === ks[i - 1]),
              next = cols.findIndex((x) => ks.slice(i + 1).includes(x.key));
            c = { key: f.key, label: f.label, count: false };
            cols.splice(prev >= 0 ? prev + 1 : next >= 0 ? next : cols.length, 0, c);
          }
          if (f.src) (r.src ||= {})[f.key] = f.src;
          if (f.dash) {
            r.cells[f.key] = { dash: f.dash };
            c.count = true;
            c.dash = f.dash;
          } else if (f.word) {
            r.cells[f.key] = { word: f.word, ring: !!f.ring };
            (c.words ||= new Map()).set(f.word, !!f.ring);
          } else if (f.n == null) r.cells[f.key] = true;
          else {
            c.count = true;
            r.cells[f.key] = +f.n;
          }
        });
        return r;
      });
    return { cols, rows };
  }
  // light to dark in the site's accent: t from 0 to 1
  const shade = (t) => {
    const h = K.accent().slice(1),
      x = (h.length === 3 ? [...h].map((c) => c + c) : h.match(/../g)).map((c) => parseInt(c, 16)),
      u = 0.18 + 0.82 * t,
      c = x.map((v) => Math.round(255 + (v - 255) * u));
    return { fill: `rgb(${c})`, dark: 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] < 140 };
  };
  // oneScale: one shading scale for all columns, as they count the same thing; dois: the references of the credit strip
  function figure(title, sites, note, { oneScale = false, dois } = {}) {
    const { cols, rows } = grid(sites),
      PAL = K.PAL,
      lab = rows.map((r) => r.label),
      labW = Math.min(LABMAX, Math.ceil(Math.max(60, ...lab.map((t) => K.tw(t, SZ, 600)))) * 1.15 + 10),
      CW = Math.max(
        CW0,
        ...cols.flatMap((c) => c.label.split(/\s+/).map((w) => Math.ceil(K.tw(w, SZ - 0.5) * 1.18) + 10))
      ),
      heads = cols.map((c) => K.wrap(c.label, (CW - 6) / 1.18, SZ - 0.5).slice(0, 3)),
      headH = Math.max(...heads.map((h) => h.length)) * 13 + 8,
      Wd = Math.max(520, 2 * PAD + labW + cols.length * CW),
      x0 = PAD + labW,
      max = Object.fromEntries(
        cols.map((c) => [
          c.key,
          Math.max(1, ...rows.map((r) => (typeof r.cells[c.key] === 'number' ? r.cells[c.key] : 0))),
        ])
      ),
      top = Math.max(...Object.values(max)),
      p = [];
    cols.forEach((c, i) =>
      heads[i].forEach((t, k) =>
        p.push(
          `<text x="${x0 + i * CW + CW / 2}" y="${12 + 13 * k + (headH - 8 - heads[i].length * 13)}" font-size="${SZ - 0.5}" text-anchor="middle" fill="${PAL.muted}">${esc(t)}</text>`
        )
      )
    );
    rows.forEach((r, j) => {
      const y = headH + j * RH;
      p.push(
        `<line x1="${PAD}" x2="${Wd - PAD}" y1="${y}" y2="${y}" stroke="${PAL.line}" stroke-width="0.75"/>`,
        `<text x="${PAD}" y="${y + RH / 2 + 3.5}" font-size="${SZ}" font-weight="600" fill="${PAL.ink}">${esc(K.fit(r.label, labW - 8, SZ, 600))}</text>`
      );
      cols.forEach((c, i) => {
        const v = r.cells[c.key],
          cx = x0 + i * CW + CW / 2;
        if (v?.dash)
          p.push(
            `<text x="${cx}" y="${y + RH / 2 + 3.5}" font-size="${SZ}" text-anchor="middle" fill="${PAL.muted}">–</text>`
          );
        else if (v === true || v?.word)
          p.push(
            v.ring
              ? `<circle cx="${cx}" cy="${y + RH / 2}" r="3.6" fill="none" stroke="${K.accent()}" stroke-width="1.4"/>`
              : `<circle cx="${cx}" cy="${y + RH / 2}" r="4" fill="${K.accent()}"/>`
          );
        else if (typeof v === 'number' && v > 0) {
          const s = shade(v / (oneScale ? top : max[c.key]));
          p.push(
            `<rect x="${cx - CW / 2 + 3}" y="${y + 2}" width="${CW - 6}" height="${RH - 4}" rx="2" fill="${s.fill}"/>`,
            `<text x="${cx}" y="${y + RH / 2 + 3.5}" font-size="${SZ}" text-anchor="middle" fill="${s.dark ? '#ffffff' : PAL.ink}">${esc(int(v))}</text>`
          );
        }
      });
    });
    const yEnd = headH + rows.length * RH;
    p.push(`<line x1="${PAD}" x2="${Wd - PAD}" y1="${yEnd}" y2="${yEnd}" stroke="${PAL.line}" stroke-width="0.75"/>`);
    // the key: the shading from few to many in a column
    let keySvg = '',
      kx = PAD;
    const ks = SZ - 0.5,
      keyText = (t) => {
        keySvg += `<text x="${kx}" y="11" font-size="${ks}" fill="${PAL.muted}">${esc(t)}</text>`;
        kx += Math.ceil(K.tw(t, ks) * 1.18) + 16;
      };
    if (cols.some((c) => c.count)) {
      keySvg = [0, 0.25, 0.5, 0.75, 1]
        .map((t, i) => `<rect x="${PAD + i * 16}" y="2" width="14" height="10" rx="2" fill="${shade(t).fill}"/>`)
        .join('');
      kx = PAD + 5 * 16 + 4;
      keyText(oneScale ? 'count' : 'count, per column');
    }
    // the dot and the ring of a column of words (the evidence class), each with its word
    cols.forEach((c) =>
      [...(c.words || [])]
        .sort((u, w) => u[1] - w[1])
        .forEach(([word, ring]) => {
          keySvg += ring
            ? `<circle cx="${kx + 5}" cy="7" r="3.6" fill="none" stroke="${K.accent()}" stroke-width="1.4"/>`
            : `<circle cx="${kx + 5}" cy="7" r="4" fill="${K.accent()}"/>`;
          kx += 14;
          keyText(word);
        })
    );
    [...new Set(cols.map((c) => c.dash).filter(Boolean))].forEach((t) => keyText(`– ${t}`));
    const keyH = keySvg ? 22 : 0;
    return K.figureFrame({
      title,
      body: p.join(''),
      bodyH: yEnd,
      W: Wd,
      keySvg,
      keyH,
      note: note || '',
      ...(dois ? { dois } : {}),
      extra: { figure_kind: 'evidence_grid', rows_drawn: rows.length },
    });
  }
  // sel: the sites are the selection's, so a row says so (the kit's tail says "whole dataset" for a selection too small to test)
  // part: the page lists only the first of them, said in the file as on the page
  function tsv(sites, sel, part) {
    const { cols, rows } = grid(sites);
    const cnt = cols.filter((c) => c.count && rows.some((r) => r.src[c.key]));
    return (
      K.preamble(
        'Evidence grid',
        `one row per site: the number of records of each kind at it, and their sources.${part ? ` ${part}` : ''}`
      ) +
      [
        [
          'site',
          'uniprot_accession',
          'uniprot_position',
          ...cols.map((c) => c.label),
          ...cnt.map((c) => `${c.label} source`),
          ...K.TAIL_HEAD,
        ].join('\t'),
        ...rows.map((r) =>
          [
            r.label,
            r.acc,
            r.pos,
            ...cols.map((c) => r.cells[c.key]?.word ?? (r.cells[c.key] === true ? 1 : (r.cells[c.key] ?? 0))),
            ...cnt.map((c) => r.src[c.key] || ''),
            ...((t) => (sel && K.sel?.active() && K.sel.data() ? [t[0], K.sel.describe() || 'selection'] : t))(
              K.tsvTail()
            ),
          ].join('\t')
        ),
      ].join('\n') +
      '\n'
    );
  }
  const slug = (t) =>
    String(t)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
  const idOf = (title) => slug(title) || 'sites';
  function bar(title, sites, note) {
    const g = grid(sites);
    if (!g.cols.length || !g.rows.length) return '';
    SAVED.set(idOf(title), { title, sites, note });
    return `<span class="few-dl" data-few-fig="${esc(idOf(title))}">${K.exp.menu(['pdf', 'svg', 'png', 'tsv'], 'fewdl', title)}</span>`;
  }
  K.clicks.push([
    '[data-fewdl]',
    (el) => {
      const s = SAVED.get(el.closest('[data-few-fig]')?.dataset.fewFig);
      if (!s) return;
      K.exportFigure(
        el.dataset.fewdl,
        () => figure(s.title, s.sites, s.note),
        `${D.site.id}_${K.S.view || 'page'}_${idOf(s.title)}_selection`,
        el,
        () => tsv(s.sites, true, s.note)
      );
    },
  ]);
  // the same grid for the sites of one protein, from its page's own download menu: the menu's extra items (data-<attr>="<format>")
  // and the click, which draws it from o.sites() (the same facts the card counts) under the page's own title
  const menuItems = (attr) =>
    `<div class="xm-items" role="menu"><span class="xm-h">Evidence grid</span>${['pdf', 'svg', 'png', 'tsv']
      .map(
        (k) =>
          `<button type="button" class="exp-btn xm-item" role="menuitem" data-${attr}="${k}">${esc(K.exp.label(k))}</button>`
      )
      .join('')}</div>`;
  function exportSites(kind, el, o) {
    const sites = o.sites(),
      shown = o.shown ? o.shown(sites) : sites; // the figure draws the sites the page shows (o.note says which); the TSV has them all
    if (!grid(sites).cols.length) return;
    K.exportFigure(
      kind,
      () => figure(o.title, shown, o.note || ''),
      o.name,
      el,
      () => tsv(sites)
    );
  }
  K.fewfig = { shade, grid, bar, figure, tsv, menuItems, exportSites };
});
