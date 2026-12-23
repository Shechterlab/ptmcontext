/* A selection of several proteins, by protein: one row per protein with the number of its selected sites that have each kind of
   evidence, the same on every page that names its columns (website.by_protein.<page>) and in every explorer. Its Download is the
   evidence grid's figure with a row per protein (kit-fewfig.js) and a TSV of every protein. A module of the site kit: K.byprot.
     K.byprot.html(page)          the section's HTML, '' when the selection has one protein or the page has no columns
     K.byprot.on(page)            true when the page shows it for the selection now made
     K.byprot.countLine()         "50 of 11,632 <marks> on 13 proteins", the line under every tab's title
   A column is { label, table, column, values } (rows of a page table at a selected site, read through K.pageTable),
   { label, attribute, values } (values of a list attribute of the site) or { label, analysis, classes } (the classes of a
   question the site is in). */
(window.PTMC_MODULES ||= []).push((K) => {
  'use strict';
  const { D, W, S, esc, int } = K;
  const CFG = D.by_protein || {},
    SHOW = 15, // all of them up to here; of more, the first FIRST until "Show all"
    FIRST = 10;
  const ALL = { q: null };
  const SAVED = new Map();
  const prot = (i) => D.proteins[i] || [];
  const on = (page) => !!(CFG[page]?.columns?.length && K.sel?.active() && K.sel.peek?.() && K.sel.nProteins() > 1);
  const isAll = () => ALL.q === K.sel.compute().key;

  // per protein, the positions of its selected sites that a column counts; { n: Map(protein -> count), none: Set(not covered) }
  function columnOf(c, marks, sd) {
    const n = new Map(),
      none = new Set();
    if (c.table) {
      const t = K.pageTable?.read(c.table);
      if (!t) return null;
      const j = t.columns.findIndex((x) => x.name === c.column) + 2,
        want = new Set(c.values),
        at = new Set();
      t.rows.forEach((r) => want.has(r[j]) && at.add(`${r[0]}:${r[1]}`));
      marks.forEach((i) => {
        const m = sd.marks[i];
        if (at.has(`${m[0]}:${m[1]}`)) n.set(m[0], (n.get(m[0]) || 0) + 1);
      });
      return { n, none };
    }
    if (c.attribute) {
      const ti = (sd.attribute_names || D.mark_attributes || []).indexOf(c.attribute);
      if (ti < 0) return { n, none, missing: true };
      const codes = new Set(c.values.map((v) => sd.attributes[c.attribute].indexOf(v)).filter((x) => x >= 0));
      marks.forEach((i) => {
        const m = sd.marks[i];
        if ((m[3][ti] || []).some((x) => codes.has(x))) n.set(m[0], (n.get(m[0]) || 0) + 1);
      });
      return { n, none };
    }
    const ai = sd.analyses.indexOf(c.analysis);
    if (ai < 0) return { n, none, missing: true };
    const codes = new Set(c.classes.map((x) => sd.classes[c.analysis].indexOf(x)).filter((x) => x >= 0)),
      skip = new Set(sd.counted?.[c.analysis]?.skip || []), // the sites the question's data do not cover
      seen = new Set();
    marks.forEach((i) => {
      const m = sd.marks[i];
      if (!skip.has(i)) seen.add(m[0]);
      if (m[2][ai].some((x) => codes.has(x))) n.set(m[0], (n.get(m[0]) || 0) + 1);
    });
    marks.forEach((i) => !seen.has(sd.marks[i][0]) && !n.has(sd.marks[i][0]) && none.add(sd.marks[i][0]));
    return { n, none };
  }
  function rowsOf(page) {
    const sd = K.sel.peek(),
      marks = [...(K.sel.compute().marks || [])],
      own = K.sel.selectedCountByProtein(),
      cols = CFG[page].columns.map((c) => ({ ...c, got: columnOf(c, marks, sd) }));
    if (cols.some((c) => !c.got)) return null;
    const used = cols.filter((c) => !c.got.missing),
      rows = Object.entries(own)
        .map(([pi, sites]) => ({
          pi: +pi,
          sites,
          cells: used.map((c) => (c.got.none.has(+pi) ? null : c.got.n.get(+pi) || 0)),
        }))
        .sort((a, b) => b.sites - a.sites || (String(prot(a.pi)[1]) < String(prot(b.pi)[1]) ? -1 : 1));
    return { cols: used, rows };
  }
  const title = (page) => CFG[page].title;
  // a table that is not here: still loading, or why it could not be read
  const waiting = (page) => {
    const err = CFG[page].columns.map((c) => c.table && K.pageTable?.error(c.table)).find(Boolean);
    return err ? `<p class="muted">${esc(err)}</p>` : K.loading('Loading…');
  };
  function html(page) {
    if (!on(page)) return '';
    const T = rowsOf(page);
    if (!T) return `<section class="pcard byp"><h3>${esc(title(page))}</h3>${waiting(page)}</section>`;
    const max = Math.max(1, ...T.rows.map((r) => r.sites)), // one scale for all columns: every cell counts sites
      total = T.rows.length,
      shown = total <= SHOW || isAll() ? T.rows : T.rows.slice(0, FIRST),
      cap1 = (s) => s.replace(/^./, (c) => c.toUpperCase());
    SAVED.set(page, T);
    const cell = (v) => {
      if (v == null) return '<td class="num muted" title="Not measured">–</td>';
      if (!v) return '<td class="num muted">0</td>';
      const s = K.fewfig.shade(v / max);
      return `<td class="num"><span class="byp-n" style="background:${s.fill};color:${s.dark ? K.PAL.bg : K.PAL.ink}">${int(v)}</span></td>`;
    };
    return (
      `<section class="pcard byp"><div class="few-top"><h3>${esc(title(page))}</h3>` +
      `<span class="few-dl" data-byp="${esc(page)}">${K.exp.menu(['pdf', 'svg', 'png', 'tsv'], 'bypdl', title(page))}</span></div>` +
      `<p class="muted small">Number of selected ${esc(W.marks)}</p>` +
      `<div class="tbl-wrap"><table class="tbl byp-tbl"><thead><tr><th scope="col">Protein</th><th scope="col" class="num">${esc(cap1(W.marks))}</th>` +
      T.cols
        .map((c) => `<th scope="col" class="num"${c.help ? ` title="${esc(c.help)}"` : ''}>${esc(c.label)}</th>`)
        .join('') +
      '</tr></thead><tbody>' +
      shown
        .map(
          (r) =>
            `<tr><th scope="row"><a href="${esc(K.link('protein', prot(r.pi)[0]))}"><b>${esc(prot(r.pi)[1] || prot(r.pi)[0])}</b></a> <span class="muted byp-nm" title="${esc(prot(r.pi)[2] || '')}">${esc(prot(r.pi)[2] || '')}</span></th>` +
            `<td class="num">${int(r.sites)}</td>${r.cells.map((v) => cell(v)).join('')}</tr>`
        )
        .join('') +
      '</tbody></table></div>' +
      (total > SHOW
        ? `<p class="small muted">Showing ${int(shown.length)} of ${int(total)} proteins. <button type="button" class="linkish" data-byp-all aria-expanded="${isAll()}">${
            isAll() ? `Show the first ${FIRST}` : `Show all ${int(total)}`
          }</button></p>`
        : '') +
      '</section>'
    );
  }
  const FIGMAX = 40; // rows of the figure: a page of a paper; the TSV has every protein
  function figure(page) {
    const T = SAVED.get(page),
      rows = T.rows.slice(0, FIGMAX);
    return K.fewfig.figure(
      title(page),
      rows.map((r) => ({
        label: prot(r.pi)[1] || prot(r.pi)[0],
        acc: prot(r.pi)[0],
        facts: [
          { key: 'sites', label: W.marks, n: r.sites },
          ...T.cols.map((c, j) => ({
            key: `c${j}`,
            label: c.label,
            ...(r.cells[j] == null ? { dash: 'not measured' } : { n: r.cells[j] }),
          })),
        ],
      })),
      `Number of selected ${W.marks}.${rows.length < T.rows.length ? ` The ${FIGMAX} proteins with most selected ${W.marks}, of ${int(T.rows.length)}.` : ''}`,
      { oneScale: true, dois: K.figDois?.(`${page}_by_protein`) }
    );
  }
  function tsv(page) {
    const T = SAVED.get(page),
      tail = K.tsvTail();
    return (
      K.preamble(
        title(page),
        `one row per protein: the number of its selected ${W.marks} with each kind of evidence; empty: not measured.`
      ) +
      [
        ['gene', 'uniprot_accession', 'protein_name', `selected_${W.marks}`.replace(/\W+/g, '_')]
          .concat(
            T.cols.map((c) => c.label),
            K.TAIL_HEAD
          )
          .join('\t'),
        ...T.rows.map((r) =>
          [prot(r.pi)[1] || '', prot(r.pi)[0], prot(r.pi)[2] || '', r.sites]
            .concat(
              r.cells.map((v) => v ?? ''),
              [tail[0], K.sel.describe() || 'selection']
            )
            .map(K.tsvCell)
            .join('\t')
        ),
      ].join('\n') +
      '\n'
    );
  }
  function countLine() {
    const sd = K.sel?.peek?.();
    if (!K.sel?.active() || !sd || K.sel.loading?.()) return '';
    const n = K.sel.nProteins();
    return `${int(K.sel.nMarks())} of ${int(sd.marks.length)} ${esc(W.marks)} on ${int(n)} protein${n === 1 ? '' : 's'}`;
  }
  K.byprot = { html, on, countLine };
  K.clicks?.push([
    '[data-byp-all]',
    () => {
      ALL.q = isAll() ? null : K.sel.compute().key;
      K.render();
    },
  ]);
  K.clicks?.push([
    '[data-bypdl]',
    (el) => {
      const page = el.closest('[data-byp]').dataset.byp;
      if (!SAVED.has(page)) return;
      K.exportFigure(
        el.dataset.bypdl,
        () => figure(page),
        `${D.site.id}_${S.view || page}_by_protein_selection`,
        el,
        () => tsv(page)
      );
    },
  ]);
});
