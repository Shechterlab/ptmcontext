/* The site kit's behavior: the same for every site. A site differs only in its data (written by ptmc web from the
   site's run) and its look (variables set from the site file). Views: Overview (a scorecard: each row a question, its
   figure at a glance and its answer; a row opens its full figure, every class and the downloads), Statistics (every
   test, sortable, downloadable), Method (how the tests work, the data and their checksums, the parity check, how to
   cite). The view, the search, the open rows and the choices live in the URL hash, so Back and links work.

   Names used throughout the kit (the modules use the same ones):
     D    the page's data (site-data JSON): analyses, statistics rows, proteins, tables, the site's words
     W    D.words: the profile's words (mark, marks, residue, residues, marked, writer ...)
     A    the analyses (questions) by id, plus the attribute questions '@<name>'
     S    the page state: view, arg, q (search), f (filters), m (test), vs (baseline), sort ...; written to the URL hash
     K    window.PTMC, the kit's API: modules add to it (K.sel, K.map, K.tilekit, K.hl ...) and read each other through it
     P    the proteins as objects (i, acc, gene, name, len, marks, cand); PI maps an accession to its index
     RUN  D.run, the run record: the inputs with their checksums, the parity check, the marks counted
     CIT  D.citation; OV D.overview; FR D.front; PAL the figure colors; FF the figure font
     PV   the protein page's state (kit-proteins.js): accession, record, open folds, the focused site
     R    the sidebar's state (kit-rail.js); M the selection model there (K.sel)
     SD   a module's data: the selection data (kit-select.js), the structure block (kit-3d.js)
     ST   window.PTMC_STATS, the statistics in the browser (kit-stats.js: the same tests as ptmstats)
     T, UI, TB  a module's own state (the 3D viewer, a card's controls, a table's sort and page)
     SPECS the site file's attribute specs; AT the order of a mark's attribute values; PRO website.protein; CC the protein card
   Each module is a function of K, added to window.PTMC_MODULES; kit.js, the last, runs them in the order listed in
   ptmcontext/web/__init__.py (MODULES). */
(async () => {
  'use strict';
  const D = JSON.parse(document.getElementById('site-data').textContent);
  // the folder's page keeps the statistics table and the classes' labels in files (data/statistics.tsv, data/labels.json),
  // preloaded by the page; the one-file copy has them inline
  if (D.statistics_file) {
    const get = (u) => fetch(u).then((r) => (r.ok ? r : Promise.reject(new Error(`${r.status} ${u}`))));
    const [tsv, labels] = await Promise.all([
      get(D.statistics_file).then((r) => r.text()),
      D.labels_file ? get(D.labels_file).then((r) => r.json()) : {},
    ]);
    D.statistics_tsv = tsv;
    D.analyses.forEach((a) => {
      if (labels[a.id]) a.labels = labels[a.id];
    });
  }
  // American spelling for the names a source writes in British English (a class, a disease, a domain), applied to what
  // is displayed: the labels and texts below, and a protein's regions. Matching, links and downloads keep the source's
  // own names; a code or column name (snake_case) is never a whole word here, so it is left alone.
  const US_WORDS = {
    defence: 'defense',
    behaviour: 'behavior',
    behavioural: 'behavioral',
    tumour: 'tumor',
    tumours: 'tumors',
    signalling: 'signaling',
    signalled: 'signaled',
    modelled: 'modeled',
    modelling: 'modeling',
    labelled: 'labeled',
    labelling: 'labeling',
    haematological: 'hematological',
    haematopoietic: 'hematopoietic',
    haemoglobin: 'hemoglobin',
    haemorrhage: 'hemorrhage',
    anaemia: 'anemia',
    leukaemia: 'leukemia',
    ischaemia: 'ischemia',
    oedema: 'edema',
    oesophageal: 'esophageal',
    oesophagus: 'esophagus',
    paediatric: 'pediatric',
    foetal: 'fetal',
    centre: 'center',
    colour: 'color',
    sulphur: 'sulfur',
    ageing: 'aging',
    catalysed: 'catalyzed',
    localised: 'localized',
    localises: 'localizes',
    localising: 'localizing',
    stabilised: 'stabilized',
    characterised: 'characterized',
    recognised: 'recognized',
    organised: 'organized',
    summarised: 'summarized',
  };
  const US_RE = new RegExp(`\\b(?:${Object.keys(US_WORDS).join('|')}|\\w+isations?)\\b`, 'gi');
  const us = (t) =>
    typeof t !== 'string'
      ? t
      : t.replace(US_RE, (w) => {
          const low = w.toLowerCase(),
            to = US_WORDS[low] ?? low.replace(/isation/, 'ization');
          return w === w.toUpperCase() && w.length > 1
            ? to.toUpperCase()
            : w[0] === w[0].toLowerCase()
              ? to
              : to[0].toUpperCase() + to.slice(1);
        });
  const usText = (o, keys) =>
    keys.forEach((k) => {
      const v = o[k];
      if (typeof v === 'string') o[k] = us(v);
      else if (v && typeof v === 'object') usText(v, Object.keys(v));
    });
  D.analyses.forEach((a) => usText(a, ['title', 'question', 'sub', 'describe', 'note', 'labels', 'help']));
  if (D.front) usText(D.front, ['short', 'row_labels']);
  const W = D.words;
  const $ = (s) => document.querySelector(s);
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
  const int = (n) => (n == null ? '–' : Number(n).toLocaleString('en-US'));
  // a count with its noun, by the count: "1 protein", "2 proteins", "0 proteins"
  const plural = (n, one, many) => `${int(n)} ${n === 1 ? one : many || one + 's'}`;
  // effect sizes as the Methylarginine Site Explorer prints them: 19, 2.1, 1.19, 0.48
  const fxn = (v) =>
    v == null
      ? '–'
      : v >= 1000
        ? '> 1,000'
        : v >= 10
          ? v.toFixed(0)
          : v >= 1.2
            ? v.toFixed(1)
            : v >= 0.01
              ? v.toFixed(2)
              : '< 0.01';
  const fx = (v) => (v == null ? '–' : fxn(v) + '×');
  const pct = (k, n) => (n ? ((100 * k) / n).toFixed(1) + '%' : '–');
  const cap = (t) => String(t).charAt(0).toUpperCase() + String(t).slice(1);
  const hdate = (iso) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? `${m[1]}-${m[2]}-${m[3]}` : String(iso || '');
  };
  const htime = (iso) => {
    const m = /T(\d{2}):(\d{2})/.exec(String(iso || ''));
    return hdate(iso) + (m ? ` at ${m[1]}:${m[2]} UTC` : '');
  };
  // SPDX to the usual form: CC-BY-NC-SA-4.0 -> CC BY-NC-SA 4.0
  const hlicence = (l) =>
    /^CC-/.test(l || '')
      ? String(l)
          .replace(/^CC-/, 'CC ')
          .replace(/-(\d[\d.]*)$/, ' $1')
      : l || '';
  const fq = (q) =>
    q == null
      ? '–'
      : q === 0
        ? '< 1e−300'
        : q < 1e-3
          ? q.toExponential(1).replace('e-', 'e−')
          : q < PADJ && q.toFixed(3) === PADJ.toFixed(3)
            ? `< ${PADJ}`
            : q.toFixed(3);
  const PADJ = 0.05,
    MIN_EFFECT = 1.1;
  // what a row shows: the odds ratio of a test within each protein (its pooled fold goes beside it, r.pooled); the fold
  // (share among the marks over share among the comparison) of a pooled test or a protein set; else its test's effect.
  // The 1.1× rule judges the number shown; the test's own effect must point the same way
  const valOf = (r) => r.shown ?? r.eff;
  const foldOf = (r) => r.shown ?? r.pooled ?? null;
  const dir = (r) => {
    const v = valOf(r),
      t = r.eff,
      q = r.q;
    if (v == null || q == null || q > PADJ) return 'ns';
    // the fold shown and the test point different ways: no reading either way
    if (t != null && v >= 1 !== t >= 1) return 'ns';
    return v >= MIN_EFFECT ? 'more' : v <= 1 / MIN_EFFECT ? 'less' : 'same';
  };
  const split = (r) => {
    const v = valOf(r),
      t = r.eff;
    return v != null && t != null && v >= 1 !== t >= 1;
  };
  const DIR_WORDS = {
    more: 'more often',
    less: 'less often',
    same: 'about the same (within 1.1×)',
    ns: `not significant (q > ${PADJ})`,
  };
  // a row's reading in words: one with no estimate was not tested (too few on a side), one shown but not tested says so
  const dirWord = (r) =>
    r.descriptive
      ? 'shown, not tested'
      : r.eff == null || r.p == null
        ? 'not tested (too few)'
        : split(r) && r.q <= PADJ
          ? 'the fold and the test point different ways'
          : DIR_WORDS[r.dir];
  // the color key of a figure in the page's own words (DIR_WORDS), as the legend entries K.figureFrame draws: one wording and one
  // set of colors for the key under a chart and for the key in every export of it
  const REF_WORDS = 'the whole dataset (bars: your selection)';
  const dirLegend = (keys = ['more', 'less', 'same', 'ns'], ref = false) => [
    ...keys.map((k) => [PAL[k], k === 'ns' ? PAL.muted : PAL[k], DIR_WORDS[k]]),
    ...(ref ? [[PAL.ink, PAL.ink, REF_WORDS, 'tick']] : []),
  ];
  const METHOD = {
    mantel_haenszel: 'within each protein',
    fisher: 'across all proteins',
    study: 'within studies',
    mann_whitney: 'by size (Mann–Whitney)',
    conditional_logit: 'all factors together',
  };
  const METHOD_PHRASE = {
    mantel_haenszel: 'compared within each protein (Mantel–Haenszel)',
    fisher: 'across all proteins (Fisher’s exact test)',
    study: 'compared among sites reported by the same studies or databases (Mantel–Haenszel)',
  };
  const A = Object.fromEntries(D.analyses.map((a) => [a.id, a]));
  // a protein set's result is not adjusted for protein abundance (abundant proteins have more detected sites): said once,
  // by the axis or the line under a tile's rows; the test within abundance deciles is an estimate, for the hover
  const SET_NOTE = 'Not adjusted for protein abundance.';
  const EST_TEST = 'within abundance deciles (estimate)';
  // the Overview's switch: its words, and what each compares
  const BTN = {
    mantel_haenszel: [
      'within each protein',
      `Compares each ${W.mark} only with the other ${W.residues} of its own protein, so a protein with many sites cannot ` +
        `decide the result. Applies to residue questions only.`,
    ],
    fisher: [
      'across all proteins',
      `Puts all the ${W.residues} of all the proteins in one group. Simpler, but a protein with many sites counts for more. ` +
        `Applies to residue questions only.`,
    ],
    study: [
      'within studies',
      `Compares ${W.marks} only with those reported by the same studies or databases. Applies to residue questions only.`,
    ],
  };
  // plain words for the terms of the tests, shown on hover (an abbr) and in one line on the Help page
  const GLOSS = {
    fold: 'The share in the class divided by the share in the comparison group. 1× means no difference.',
    'odds ratio': 'How many times higher the odds are inside the class than outside it. 2× means twice the odds.',
    q: 'The p value adjusted for the tests run (Benjamini–Hochberg false discovery rate). A difference counts at q ≤ 0.05 and odds ratio or fold ≥ 1.1×.',
    'within each protein': `Each ${W.mark} is compared only with the other ${W.residues} of the same protein.`,
    pooled: `All the ${W.residues} are compared as one group.`,
    strata:
      'The groups inside which a test compares like with like, such as single proteins, before the groups are combined.',
  };
  const gloss = (term, text) =>
    `<abbr class="gloss" tabindex="0" title="${esc(
      GLOSS[String(term).toLowerCase()] || ''
    )}">${esc(text || term)}</abbr>`;
  // the variant sources named once where they first appear: a plain label for a heading, an abbr title for a tile or card
  // (the gnomAD version is read from the release's source list, never typed here)
  const SRCNAME = {
    gnomAD: 'gnomAD (population variants)',
    TCGA: 'TCGA tumors',
    DepMap: 'DepMap cell lines',
    ClinVar: 'ClinVar (clinical variants)',
  };
  const srcVersion = () =>
    /v\d+(\.\d+)?/.exec(
      (D.propensity?.sources || []).find((s) => /^gnomad/i.test(s.set_source || s.id || ''))?.long || ''
    )?.[0];
  const SRCTIP = () => ({
    gnomAD: `gnomAD: variants observed in the general population${srcVersion() ? ` (${srcVersion()})` : ''}`,
    TCGA: 'TCGA: tumor samples of The Cancer Genome Atlas',
    DepMap: 'DepMap: cancer cell lines of the Cancer Dependency Map',
    ClinVar: 'ClinVar: variants with clinical interpretations',
  });
  const srcName = (k) => SRCNAME[k] || k;
  // html text with its first gnomAD, TCGA, DepMap and ClinVar spelled out on hover (the text is escaped here)
  const srcAbbr = (text) => {
    const tip = SRCTIP(),
      seen = new Set();
    return esc(text).replace(/\b(gnomAD|TCGA|DepMap|ClinVar)\b/g, (w) => {
      if (seen.has(w)) return w;
      seen.add(w);
      return `<abbr class="gloss" tabindex="0" title="${esc(tip[w])}">${w}</abbr>`;
    });
  };
  // a variant highlight's short label (P/LP) as an abbreviation that spells itself out on hover; the one home of that markup
  const hlFull = (h) => (h?.title || '').replace(/\s*\([^)]*\)\s*$/, '');
  const hlLabel = (h) =>
    h?.label ? (hlFull(h) ? `<abbr title="${esc(hlFull(h))}">${esc(h.label)}</abbr>` : esc(h.label)) : '';
  // what a tile's number is relative to, in a few words
  const baseline = (a, m) =>
    a.kind === 'protein_sets'
      ? `against ${a.describe || 'other proteins'}`
      : m === 'fisher'
        ? `against all other ${W.residues} of the ${W.marked} proteins`
        : m === 'study'
          ? `against other ${W.residues} in the same study`
          : `against other ${W.residues} in the same ` + `proteins`;
  // the marks' attributes as questions, for comparing marks with marks (id '@<name>'); never tested against other
  // residues, so not among the site's analyses. Those the site file marks provenance say how the marks were found.
  const ATTRQ = Object.entries(D.attribute_specs || {})
    .filter(([, s]) => ['category', 'list', 'number'].includes(s.kind) && s.compare !== false)
    .map(([n, s]) => ({
      id: '@' + n,
      kind: 'attribute',
      attribute: n,
      provenance: !!s.provenance,
      title: s.label || n,
      roles: [],
      describe: s.help || '',
      labels: s.kind === 'number' ? { 2: '2 or more', 3: '3 or more', 5: '5 or more' } : { ...(s.values || {}) },
      help: {},
      sub: s.help || '',
      question: '',
      section: s.provenance ? 'How they were found' : 'About the sites',
    }));
  ATTRQ.forEach((a) => {
    A[a.id] = a;
  });
  const label = (r) =>
    us((A[r.analysis]?.labels || {})[r.category] || r.category.replace(/_/g, ' ')) + // the category is a source's own name: shown in American spelling
    (r.method === 'conditional_logit' && r.stratum === 'alone' ? ' (on its own)' : '');
  const SETS = (a) => A[a]?.kind === 'protein_sets';
  // what a protein-set question counts: proteins, or another identifier of theirs (genes), as the site file says
  const setUnit = (a) => A[a]?.unit || 'proteins';
  const markedUnits = (a) => (A[a]?.unit ? `${A[a].unit} of ${W.marked} proteins` : `${W.marked} proteins`);
  // a row of a test, ready to draw: its effect, labels and reading (the site's own rows, and a selection's)
  const FOLD_METHODS = new Set(['fisher', 'mantel_haenszel', 'study']);
  const decorate = (rows) => {
    rows.forEach((r) => {
      r.eff = r.or ?? r.fold;
      // a residue row's fold: the share of the marks in the class over the share of the comparison residues in it
      // (pooled counts). A test within each protein shows its own odds ratio, since pooled counts mix the proteins: the
      // fold is kept beside it
      if (!SETS(r.analysis) && FOLD_METHODS.has(r.method) && r.a != null && r.a + r.b > 0 && r.c + r.d > 0 && r.c > 0)
        r[r.method === 'mantel_haenszel' ? 'pooled' : 'shown'] = r.a / (r.a + r.b) / (r.c / (r.c + r.d));
      else if (SETS(r.analysis) && r.fold != null) r.shown = r.fold;
      r.label = label(r);
      r.help = (A[r.analysis]?.help || {})[r.category] || '';
      // the site file's short label (website.front.row_labels) names the class everywhere, as on the tile; the full name goes into its subtitle
      const short = D.front?.row_labels?.[r.analysis]?.[r.category];
      if (short && short !== r.label) {
        r.help = r.help ? `${r.label}. ${r.help}` : r.label;
        r.label = short;
      }
      r.dir = dir(r);
      // a control of another question (control_of) is named as one, so it is not read as the main result
      const an = A[r.analysis];
      r.title = an?.control_of
        ? `${A[an.control_of]?.title || an.control_of}, control: ${an.control_label || an.id}`
        : an?.title || r.analysis;
    });
    return rows;
  };
  // the rows, read from the statistics table the page carries once (its text serves the downloads): numbers as the
  // run wrote them, an infinite odds ratio (every set member marked) as 1e300, which prints as '> 1,000'
  if (!D.rows) {
    const [head, ...lines] = D.statistics_tsv.replace(/\n$/, '').split('\n'),
      col = Object.fromEntries(head.split('\t').map((c, k) => [c, k]));
    const num = (v) => (v === '' || v === 'nan' ? null : v === 'inf' ? 1e300 : v === '-inf' ? 0 : Number(v));
    D.rows = lines.map((l) => {
      const x = l.split('\t'),
        g = (c) => x[col[c]];
      // a question of several tests codes a test of another stratum <category>_<stratum> (as the build does), so each row is a class
      const coded = A[g('analysis')]?.counting && !['all', ''].includes(g('stratum'));
      return {
        analysis: g('analysis'),
        category: coded ? `${g('category')}_${g('stratum')}` : g('category'),
        method: g('method'),
        a: +g('a'),
        b: +g('b'),
        c: +g('c'),
        d: +g('d'),
        or: num(g('odds_ratio')),
        fold: num(g('fold_enrichment')),
        lo: num(g('odds_ratio_ci_low')),
        hi: num(g('odds_ratio_ci_high')),
        p: num(g('p')),
        q: num(g('q')),
        strata: g('n_strata') ? +g('n_strata') : null,
        ...(g('method') === 'conditional_logit' ? { stratum: g('stratum') } : {}),
      };
    });
  }
  D.rows.forEach((r, i) => {
    r.i = i;
  });
  decorate(D.rows);
  // a protein-set test's repeat within abundance deciles, beside its own row
  const STRAT = {};
  D.rows.forEach((r) => {
    if (SETS(r.analysis) && r.method === 'mantel_haenszel') STRAT[r.analysis + '\u0000' + r.category] = r;
  });
  // a protein set is read by its own hypergeometric row (fold, q and direction from one test, not adjusted for protein
  // abundance). Where it was also tested within abundance deciles, that test sits beside the row as an estimate
  // (r.est): for the hover, never for the number, the q, the dot or the order
  D.rows.forEach((r) => {
    const st = SETS(r.analysis) && r.method === 'enricher' && STRAT[r.analysis + '\u0000' + r.category];
    if (st && st.eff != null) r.est = st;
  });
  // does a protein set's enrichment (or depletion) hold within abundance deciles? 'holds' (the same reading there),
  // 'weaker' (the same direction by 1.1× or more, but not at q ≤ 0.05: underpowered, not contradicted), 'lost' (under
  // 1.1× or the other way), or null when there is nothing to say
  const holdStatus = (r) => {
    if (!SETS(r.analysis) || r.selection || (r.dir !== 'more' && r.dir !== 'less')) return null;
    const st = STRAT[r.analysis + '\u0000' + r.category];
    if (!st) return null;
    if (st.dir === r.dir) return 'holds';
    const same = st.eff != null && (r.dir === 'more' ? st.eff >= MIN_EFFECT : st.eff <= 1 / MIN_EFFECT);
    return same ? 'weaker' : 'lost';
  };
  const holds = (r) => {
    const h = holdStatus(r);
    return h == null ? null : h === 'holds';
  };
  const testName = (aid, m) =>
    SETS(aid) ? (m === 'enricher' ? 'proteins, hypergeometric' : EST_TEST) : METHOD[m] || m;
  const methodName = (r) =>
    r.method === 'conditional_logit' && r.stratum === 'alone'
      ? 'one factor, within each protein'
      : testName(r.analysis, r.method);
  // the name of a row's effect, by the test that made it: a protein set's Mantel-Haenszel test is within abundance
  // deciles, a residue question's within each protein
  const effName = (r) =>
    SETS(r.analysis)
      ? r.method === 'mantel_haenszel'
        ? 'OR within abundance deciles'
        : 'OR'
      : {
          mantel_haenszel: 'within-protein OR',
          fisher: 'pooled OR',
          study: 'within-study OR',
          conditional_logit: 'OR, all factors together',
        }[r.method] || 'OR';
  const effText = (r) =>
    r.eff == null ? '–' : r.method === 'enricher' ? fxn(r.eff) + '×' : `${effName(r)} ${fxn(r.eff)}`;
  const rowsFor = (a, m) =>
    D.rows.filter(
      (r) =>
        r.analysis === a.id && (a.kind === 'protein_sets' ? r.method === 'enricher' : r.method === m) && r.eff != null
    );

  // ---- state in the hash ---------------------------------------------------------------------------------------------
  const S = {
    view: 'overview',
    arg: '',
    q: '',
    sq: '',
    m: 'mantel_haenszel',
    a: '',
    vs: 'residues',
    cmp: '',
    sort: 'q',
    desc: false,
    nStat: 200,
    open: new Set(),
    all: new Set(),
    how: false,
  };
  // modules (kit-*.js) register views, tabs, click handlers, tooltips and search hints here; the core starts them last
  // one name for each action, wherever it is offered (labels only; each control keeps its behavior)
  const ACT = {
    details: 'Details', // opens a tile's question page
    filters: 'Filters', // opens the filters
    clearAll: 'Clear all',
    resetView: 'Reset view', // back to the whole drawing
    download: 'Download',
    showMore: 'Show more', // expands a text or list in place
    showLess: 'Show less',
  };
  const K = (window.PTMC = {
    ACT,
    D,
    W,
    A,
    S,
    esc,
    int,
    plural,
    fx,
    fxn,
    fq,
    pct,
    cap,
    decorate,
    views: {},
    tabs: [],
    clicks: [],
    tips: [],
    scopeHints: [],
    sections: {},
    routes: {},
    moved: {}, // a page that is a section: page id -> the question that holds it (kit-idrs.js)
    // a module's own question (kit-cell.js) or its own drawing of one (kit-values.js): id -> { tile(card), page(card,
    // body) }, either returning null for the kit's own; and Method sections of its own ({ id, title, html })
    questions: {},
    methods: [],
  });
  const BUILT_IN_VIEWS = ['overview', 'method'];
  // the top tabs' words (website.tabs): a page's name, and one line on what it holds, for the tab's hover and under the
  // page's heading. The kit's defaults serve a site that says nothing; the address of a page never changes.
  const TABS = D.tabs || {};
  const tabName = (v, dflt) => TABS[v]?.label || dflt;
  const tabHint = (v) =>
    TABS[v]?.hint ||
    {
      overview: `Click a class row to select its ${W.marks}.`,
      proteins: `The proteins with ${W.marks}, and the ${W.marks} on each.`,
      sites: `One row per ${W.mark}, with its evidence.`,
      idrs: `Intrinsically disordered regions of the proteins, and the ${W.marks} in them.`,
      method: 'How each question was asked and tested, all tests, the controls, the sources and how to cite.',
      overlap: `Overlap of two to four protein sets, and whether the proteins in each region carry ${W.marks} more often.`,
      help: 'Searching, filters, reading a figure, and what the badges and terms mean.',
    }[v] ||
    '';
  // a caption's first sentence: the comparison and its test; the rest of the site file's wording is on the Method page
  K.shortSub = (s) =>
    String(s || '')
      .split(/\.\s+(?=[A-Z])/)[0]
      .replace(/\.$/, '');
  K.tabName = tabName;
  K.tabHint = tabHint;
  K.paramsIn = [];
  K.hashOut = [];
  K.paramsOut = [];
  // parameters that belong to one page: name -> the views whose addresses keep it (the protein map's row order is the
  // protein page's; a link to or an address of another page drops it)
  K.paramScope = { rows: ['protein'], term: ['overview'] };
  const scopeTo = (p, view) =>
    Object.entries(K.paramScope).forEach(([k, views]) => views.includes(view) || p.delete(k));
  // a question's title in running text, as the site file writes it (lower-casing would break PRMT, DNA, Reactome)
  const inText = (t) => String(t || '');
  // the address's path and query: '#/protein/P68431' (a leading slash, as many sites write their routes) reads as
  // '#protein/P68431', and is written back in this site's own form
  const hashPath = (h) => String(h || '').replace(/^#\/*/, '');
  function readHash() {
    const [path, qs] = hashPath(location.hash).split('?');
    const slashed = /^#\/+/.test(location.hash);
    const p = new URLSearchParams(qs || '');
    let [view, ...rest] = (path || '').split('/');
    // the old addresses: #statistics is the Every test section of Methods, and #compare (with no saved selection after it) is the
    // Overlap of protein sets page, whose own address stays #overlap
    // and #sec-<section> (the Overview's section element ids) is that section of the Overview
    const aliased = view === 'statistics' || (view === 'compare' && !rest[0]) || (/^sec-./.test(view) && !rest.length);
    if (/^sec-./.test(view) && !rest.length) {
      const nm = view.slice(4);
      [view, rest] = BUILT_IN_VIEWS.includes(nm) || K.views[nm] ? [nm, []] : ['overview', [nm]];
    }
    if (view === 'statistics') [view, rest] = ['method', ['every']];
    else if (view === 'compare' && !rest[0]) [view, rest] = ['overlap', []];
    S.view = BUILT_IN_VIEWS.includes(view) || K.views[view] ? view : 'overview';
    try {
      S.arg = S.view === view ? decodeURIComponent(rest.join('/')) : '';
    } catch (e) {
      S.arg = '';
    }
    // a view with a readable path (a protein's gene before its accession) reads it, and an older form is rewritten
    let routed = false;
    if (K.routes[S.view] && S.arg) {
      const a = K.routes[S.view].arg(S.arg);
      routed = siteless(K.routes[S.view].path(a)) !== siteless(S.arg);
      S.arg = a;
    }
    // the original explorer's links: #ACC and #ACC/<site> open the protein; ?q= before the hash is the search
    // (and #GENE, #GENE/<site>, #ACC/p-na: any old hash that names a protein, read by the protein page's route,
    // with its site as the page numbers it; an upper-case name no protein with marks has, a protein without marks)
    const named =
      S.view === 'overview' &&
      view &&
      !BUILT_IN_VIEWS.includes(view) &&
      !K.views[view] &&
      K.views.protein &&
      K.routes.protein &&
      (K.routes.protein.claims?.(path) || /^[A-Z][A-Z0-9.-]{1,19}$/.test(view));
    if (named) {
      S.view = 'protein';
      S.arg = K.routes.protein.arg(path);
    }
    // its pages: #about and #docs are Method here; #overview/ov-<question> is the question
    else if (S.view === 'overview' && /^(about|docs)$/.test(view)) {
      S.view = 'method';
      S.arg = '';
    }
    // an older site's anchors (website.legacy_links): a question, or the Overview with parameters (?vs=marks)
    const old = S.view === 'overview' && ((D.legacy_links || {})[S.arg] || (!S.arg && (D.legacy_links || {})[view]));
    if (old && old[0] === '?') {
      S.arg = '';
      new URLSearchParams(old.slice(1)).forEach((v, k) => p.set(k, v));
    } else if (old && old[0] === '#') {
      const [v, ...a] = old.slice(1).split('/');
      if (BUILT_IN_VIEWS.includes(v) || K.views[v]) {
        S.view = v;
        S.arg = a.join('/');
      }
    } // a page of this site
    else if (old) S.arg = old;
    // a page the site file made a section (website.tabs.<page>.as: section): its old address opens the question
    if (Object.prototype.hasOwnProperty.call(K.moved, view)) {
      S.view = 'overview';
      S.arg = K.moved[view];
    }
    const ov = !!old || (S.view === 'overview' && /^ov-/.test(S.arg));
    if (ov && !old) S.arg = S.arg.slice(3);
    S.legacy = ov || routed || slashed || aliased || (S.view !== view && !!view); // written back as this site's own link (replaceState)
    // #overview/<section> is a place on the Overview (a shared sidebar entry): the page opens there
    S.jumpArg = S.view === 'overview' && S.arg && !A[S.arg] ? S.arg : '';
    // older links carry the Overview's former section names: the same places under the shorter names
    const OLD_SECTIONS = {
      'where-in-the-cell': 'localization',
      'which-proteins': 'classes-and-pathways',
      'where-in-the-protein': 'position-in-the-protein',
      'rna-and-dna-binding': 'enzymes-and-readers', // its tile is a link under Enzymes and readers
      'interactions-and-enzymes': 'enzymes-and-readers',
      'disease-and-cancer': 'disease-associations',
      disease: 'disease-associations',
      evidence: 'studies-and-databases',
      'evidence-and-studies': 'studies-and-databases',
      'which-kinases-': 'kinase-motifs',
    };
    if (S.jumpArg && OLD_SECTIONS[S.jumpArg]) S.jumpArg = OLD_SECTIONS[S.jumpArg];
    if (S.view === 'overview' && S.arg && !A[S.arg]) S.arg = '';
    S.q = K.sel?.canonQ ? K.sel.canonQ(p.get('q') || '') : p.get('q') || '';
    S.m = p.get('m') || 'mantel_haenszel';
    S.a = p.get('a') || '';
    S.sq = p.get('sq') || '';
    S.nf = p.get('nf') || '';
    // what a selection is compared with: other residues (the site's own tests), other marks, or another selection
    S.vs = ['marks', 'cmp'].includes(p.get('vs')) ? p.get('vs') : 'residues';
    S.cmp = p.get('cmp') || '';
    if (view === 'apart') {
      S.view = 'overview';
      S.arg = '';
      S.vs = 'marks';
      S.legacy = true;
    }
    if (view === 'compare' && rest.length && rest[0]) {
      S.view = 'overview';
      S.arg = '';
      S.vs = 'cmp';
      S.cmp = decodeURIComponent(rest.join('/'));
      S.legacy = true;
    }
    if (S.vs === 'cmp' && !S.cmp) S.vs = 'marks';
    if (S.m === 'study' && S.vs === 'residues') S.m = 'mantel_haenszel';
    K.sel?.decode(K.sel.fRaw(qs) ?? p.get('f'));
    if (/(^|&)f=[^&]*%7E/i.test(qs || '')) S.legacy = true; // a link an earlier version wrote (its value escaped twice): written back once-escaped
    (K.paramsIn || []).forEach((f) => f(p)); // a module's own parameters (the abundance check, the data version)
    if (Object.keys(K.paramScope).some((k) => p.has(k) && !K.paramScope[k].includes(S.view))) S.legacy = true; // another page's parameter: written back without it
    S.sort = p.get('sort') || 'q';
    S.desc = p.get('dir') ? p.get('dir') === 'desc' : S.sort !== 'q';
    S.open = new Set((p.get('open') || '').split(',').filter((k) => A[k]));
  }
  // a view's argument as it appears in the address: the module's readable path (K.routes), each part encoded
  const pathOf = (view, arg) =>
    (K.routes[view] ? K.routes[view].path(arg) : arg).split('/').map(encodeURIComponent).join('/');
  // a path without the residue letter of a site (R216 and 216 are the same site)
  const siteless = (x) =>
    String(x)
      .split('/')
      .map((t) => t.replace(/^[A-Za-z](\d+)$/, '$1'))
      .join('/');
  // a query whose f= is written as the selection model has it (its values escaped once, its separators plain), where
  // URLSearchParams would escape the value a second time (%20 as %2520); read from a string, f= is unwrapped first
  class Query extends URLSearchParams {
    constructor(init) {
      super(init);
      if (typeof init === 'string' && K.sel) {
        const f = K.sel.fRaw(init);
        if (f != null) this.set('f', f);
      }
    }
    toString() {
      return [...this.entries()]
        .map(([k, v]) =>
          k === 'f'
            ? 'f=' + v.replace(/[&#+\s]/g, (c) => encodeURIComponent(c))
            : k === 'open'
              ? 'open=' + v.split(',').map(encodeURIComponent).join(',') // open sections: ids joined by plain commas
              : new URLSearchParams([[k, v]]).toString()
        )
        .join('&');
    }
  }
  // the selection's part of a link: search, filters, the test shown and the baseline
  function selParams(q = S.q, view = S.view) {
    const p = new Query();
    if (q) p.set('q', q);
    const f = K.sel?.encode();
    if (f) p.set('f', f);
    if (S.m !== 'mantel_haenszel') p.set('m', S.m);
    if (S.vs !== 'residues') {
      p.set('vs', S.vs);
      if (S.vs === 'cmp') p.set('cmp', S.cmp);
    }
    (K.paramsOut || []).forEach((f) => f(p));
    scopeTo(p, view);
    return p;
  }
  // every link inside the site carries the selection, so it follows the reader from page to page; a link that names
  // a selection of its own (a saved one) keeps it, and a link's own parameters win
  function carry(href) {
    const [path, qs] = String(href).replace(/^#/, '').split('?'),
      own = new URLSearchParams(qs || '');
    if (own.has('q') || own.has('f')) return '#' + path + (qs ? '?' + qs : '');
    // a search naming a site is dropped by a link to another protein (K.sel.qFor)
    const [view, ...segs] = path.split('/'),
      p = selParams(
        view === 'protein' && segs.length && K.sel?.qFor
          ? K.sel.qFor(S.q, { segs: segs.map((x) => decodeURIComponent(x)) })
          : S.q,
        view
      );
    own.forEach((v, k) => p.set(k, v));
    return '#' + path + (p.toString() ? '?' + p : '');
  }
  // a question whose home is another page (website.legacy_links, K.questionHome): the address of that page, so that no link goes
  // through the redirect an old #overview/<id> address takes
  const movedHome = (id) => {
    const old = (D.legacy_links || {})[id];
    if (old?.[0] !== '#') return '';
    const [v, ...a] = old.slice(1).split('/');
    return BUILT_IN_VIEWS.includes(v) || K.views[v] ? link(v, a.join('/')) : '';
  };
  const link = (view, arg, extra) =>
    (view === 'overview' && arg && !extra && (K.questionHome?.(arg) || movedHome(arg))) ||
    carry('#' + view + (arg ? '/' + pathOf(view, arg) : '') + (extra ? '?' + new URLSearchParams(extra) : ''));
  // a set or class of a question, by name: the question's page opens with that row in view (term=<category>); a question whose
  // home is another page has no such row to show
  K.termLink = (id, cat) => {
    const home = link('overview', id);
    return cat && /^#overview\//.test(home) ? link('overview', id, { term: cat }) : home;
  };
  let shown = null, // the address the page is drawn for (onNav skips a change to it)
    shownFrom = null; // the address its entry was reached from
  // the address the state in S writes
  function hashNow() {
    const p = selParams();
    if (S.view === 'method') {
      if (S.a) p.set('a', S.a);
      if (S.sq) p.set('sq', S.sq);
      if (S.sort !== 'q') p.set('sort', S.sort);
      if (S.desc !== (S.sort !== 'q')) p.set('dir', S.desc ? 'desc' : 'asc');
    }

    if (S.view === 'network' && S.nf) p.set('nf', S.nf);
    (K.hashOut || []).forEach((f) => f(p)); // a module's own parameters for this page's address only (the open sections)
    return '#' + S.view + (S.arg ? '/' + pathOf(S.view, S.arg) : '') + (p.toString() ? '?' + p : '');
  }
  K.hashNow = hashNow;
  let pushes = 0,
    draft = false; // the entry shown is a search still being typed: what it opens takes its place, so Back is one step
  function writeHash(push) {
    const h = hashNow();
    if (push && draft) push = draft = false;
    // a new entry remembers the address it came from: Undo to that address goes back one entry (K.undoable)
    if (h !== location.hash)
      (push ? history.pushState : history.replaceState).call(
        history,
        // rewritten in place, an entry keeps where it came from
        push ? { ptmcFrom: location.hash, ptmcSeq: ++pushes } : history.state?.ptmcFrom != null ? history.state : null,
        '',
        h
      );
    shown = location.hash; // the page shows this address: Back to an earlier one draws that one again
    shownFrom = history.state?.ptmcFrom ?? null;
  }
  const go = (view, extra = {}) => {
    Object.assign(S, { view, arg: '' }, extra);
    writeHash(true);
    render();
    scrollTo(0, 0);
  };
  // a protein's own facts (the site file's proteins.attributes): by accession, a number for a number attribute
  const PI = Object.fromEntries((D.proteins || []).map((p, i) => [p[0], i]));
  const proteinAttr = (acc, name) => {
    const v = D.protein_attributes?.values?.[name];
    return v && PI[acc] != null ? v[PI[acc]] : null;
  };
  // smooth scrolling only for readers whose system does not ask for reduced motion
  K.smooth = () => (matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
  // a view that waits for data: a small spinner with a short text in the area being filled. Hidden for the first 300 ms
  // (CSS delay, so a quick load shows nothing), a live status for screen readers, still under reduced motion
  K.loading = (text, cls) =>
    `<p class="ld${cls ? ' ' + esc(cls) : ''}" role="status" aria-live="polite"><i class="ld-spin" aria-hidden="true"></i>` +
    `<span>${esc(text || 'Loading…')}</span></p>`;
  // a section or card whose source has nothing for this protein: one muted line, never an empty table or chart. The
  // text is a sentence ("No CD-CODE condensates for this protein."); every caller draws it through here
  K.noData = (text) => `<p class="muted nodata">${esc(text)}</p>`;
  Object.assign(K, {
    GLOSS,
    BTN,
    gloss,
    srcName,
    srcAbbr,
    hlFull,
    hlLabel,
    baseline,
    proteinAttr,
    go,
    writeHash,
    link,
    carry,
    render: () => render(),
    renderSoon: () => renderSoon(),
    holds,
    holdStatus,
    effText,
    SETS,
    rowsFor,
    strat: (aid, cat) => STRAT[aid + '\u0000' + cat],
  });
  // a link written without the selection (the header's, the footer's, a module's) gets it when followed or copied
  const carryLink = (e) => {
    const a = e.target.closest?.('a[href^="#"]');
    if (!a || 'jump' in a.dataset) return;
    const base = a.dataset.base ?? a.getAttribute('href');
    a.dataset.base = base;
    a.setAttribute('href', carry(base));
  };
  ['click', 'auxclick', 'pointerdown', 'contextmenu'].forEach((t) => document.addEventListener(t, carryLink, true));

  // ---- the statistics page's own filter (the search box above every page makes the selection) -----------------------
  const tokens = () =>
    S.sq
      .toLowerCase()
      .split(/[\s,]+/)
      .filter(Boolean);
  const hay = (r) => `${r.analysis} ${r.title} ${r.category} ${r.label}`.toLowerCase();
  const rowHit = (r) => !tokens().length || tokens().every((t) => hay(r).includes(t));

  // ---- header and toolbar --------------------------------------------------------------------------------------------
  function hero() {
    const ALL = {
      marks: [int(D.counts.marks), W.marks, K.views.sites ? 'sites' : 'method/every'],
      proteins: [int(D.counts.proteins), 'proteins', K.views.proteins ? 'proteins' : 'method/every'],
      questions: [int(D.analyses.length), D.analyses.length === 1 ? 'question' : 'questions', 'overview'],
      tests: [int(D.rows.length), 'tests', 'method/every'],
    };
    const tiles = (D.stats || ['marks', 'proteins', 'questions', 'tests'])
      .map((t) =>
        typeof t === 'string'
          ? ALL[t]
          : [
              int((D.attribute_counts || {})[t.attribute] ?? 0),
              t.label,
              t.opens && A[t.opens] ? 'overview/' + t.opens : 'method/sources',
            ]
      )
      .filter(Boolean);
    $('#hero-stats').innerHTML = tiles
      .map(
        ([b, s, v]) =>
          `<a class="stat" href="${esc(
            link(v.split('/')[0], v.split('/').slice(1).join('/'))
          )}" data-go="${v}"><b>${b}</b><span>${esc(s)}</span></a>`
      )
      .join('');
  }
  function scope() {
    const ex = (D.site.examples || [])
      .slice(0, 3)
      .map(
        (e) =>
          `<a class="try-chip" href="${esc(
            carry('#overview?' + new URLSearchParams({ q: e }))
          )}" data-try="${esc(e)}">${esc(e)}</a>`
      )
      .join('');
    const site = (D.site.examples || []).find((e) => /\s[A-Z]?\d+$/.test(e)),
      term = (D.site.examples || []).find((e) => e.includes(':'));
    $('#q').placeholder = `Gene, accession, ${site ? `site (${site}), ` : ''}gene list${
      D.term_index ? ', pathway, GO term or disease' : ''
    }${term ? `, or a filter such ` + `as ${term}` : ''}`;
    const bar = K.sel?.bar();
    $('#scope').classList.toggle('selected', !!bar);
    $('#scope').setAttribute('aria-live', 'polite');
    document.body.classList.toggle('has-selection', !!bar);
    // the toolbar's own way into the filters, named, with how many are in use (the chips and Clear all follow it)
    const nf = K.sel ? K.sel.nFilters() : 0,
      fbtn = K.sel
        ? `<button type="button" class="btn small filter-btn${nf ? ' on' : ''}" data-rail-open="filters" ` +
          `title="Open the filters: narrow every page to the ${esc(W.marks)} that match">${K.ACT.filters}${nf ? ` <span class="badge">${nf}</span>` : ''}</button>`
        : '';
    const saved = K.sel?.savedMenu?.() || ''; // after Clear all, the saved selections stay one click away
    const hs = K.hl?.summary?.() || ''; // "Highlighted: FUS, TAF15 +1 ×", only while something is highlighted
    $('#scope').innerHTML =
      fbtn +
      hs +
      (bar ||
        `<span>All <b>${int(D.counts.marks)}</b> ${esc(W.marks)} on <b>${int(D.counts.proteins)}</b> proteins</span>` +
          (saved ? `<span class="sel-tools">${saved}</span>` : '') +
          (ex && !hs ? `<span class="scope-hint">` + `Try</span>${ex}` : ''));
  }
  // the pages that follow the selection: the Overview, the tables, the disordered regions and the interaction pages
  const follows = (v) => ['overview', 'proteins', 'sites', 'idrs'].includes(v) || !!K.views[v]?.follows;
  K.followsSelection = follows;
  function selLine() {
    if (!K.sel?.active() || K.sel.loading()) return ''; // the selection's proteins are not known until its data loads
    const v = S.view;
    if (v === 'protein' && K.sel.protSelected(String(S.arg).split('/')[0])) return ''; // a protein of the selection: its page fades the sites outside it, and says so
    if (follows(v)) return ''; // the bar above says what is selected and how many; its Clear all removes it
    const n = K.views[v]?.offNote;
    // a page may say nothing (offNote '' or a function returning ''): its sets already include the selection, or it is the selection
    const note = typeof n === 'function' ? n() : n === undefined ? 'Not filtered by your selection.' : n;
    return note ? `<p class="sel-line off" role="status">${esc(note)}</p>` : '';
  }
  // the tabs, the same on every explorer and in this order. A tab whose data a site lacks is greyed out with its reason on
  // hover (website.tabs.<page>.empty words it), never hidden; a page of the site's own (website.pages) follows Network
  const TAB_ORDER = ['overview', 'proteins', 'sites', 'interactions', 'network', 'method', 'help'];
  const TAB_NAME = {
    overview: 'Overview',
    proteins: 'Proteins',
    sites: 'Sites',
    interactions: 'Interactions',
    network: 'Network',
    method: 'Methods',
    help: 'Help',
  };
  const TAB_EMPTY = {
    proteins: 'No protein table for this modification yet',
    sites: 'No site table for this modification yet',
    interactions: 'No interaction data for this modification yet',
    network: 'No network for this modification yet',
  };
  K.tabOrder = TAB_ORDER;
  K.tabEmpty = (v) => TABS[v]?.empty || TAB_EMPTY[v] || 'No data for this page yet';
  function tabs() {
    const sel = K.sel?.active();
    // the open protein is a tab of its own after the pages (classic), so the bar says where you are; the Proteins tab is then not the current one
    const here = S.view === 'protein' && S.arg ? K.views.protein?.title?.(S.arg) : '';
    const have = new Map();
    [
      ['overview', 'Overview', sel ? 'selection' : null],
      ...K.tabs.map((f) => f()).filter(Boolean),
      ['method', 'Methods', null],
      ...(K.tabsEnd || []).map((f) => f()).filter(Boolean),
    ].forEach((e) => have.has(e[0]) || have.set(e[0], e));
    const inOrder = (v) => TAB_ORDER.includes(v);
    const upTo = TAB_ORDER.indexOf('method');
    const t = [
      ...TAB_ORDER.slice(0, upTo).map((v) => have.get(v) || [v, TAB_NAME[v], null, true]),
      ...[...have.values()].filter((e) => !inOrder(e[0])),
      ...(here ? [['protein', here, null]] : []),
      ...TAB_ORDER.slice(upTo).map((v) => have.get(v) || [v, TAB_NAME[v], null, true]),
    ].map(([v, name, n, off]) => [v, v === 'protein' ? name : tabName(v, name), n, off]);
    // from a protein or site page with nothing selected, a tab opens with that protein (or site) selected, as the card's own links do
    const at = S.view === 'protein' && S.arg && !sel ? String(S.arg).split('/') : null;
    const tabQ = at?.[0]
      ? /^[A-Za-z]?\d+$/.test(at[1] || '')
        ? `${at[0]}:${/^\d+$/.test(at[1]) ? K.prot?.siteLabel?.(at[0], +at[1]) || at[1] : at[1]}`
        : at[0]
      : '';
    // a tab that carries the protein or site opens a page that counts that selection, so it shows no whole-dataset count
    const carries = (v) => !!tabQ && v !== 'method' && v !== 'help' && v !== 'overview' && v !== 'protein';
    const tabHref = (v) => (carries(v) ? link(v, '', { q: tabQ }) : link(v));
    const on = (v) =>
      (here ? v === 'protein' : S.view === v || K.views[S.view]?.tab === v) ||
      (v === 'protein' && S.view === 'protein');
    $('#tabs').innerHTML =
      `<button class="tab rail-btn" type="button" data-rail-open="sections" title="Sections ` +
      `of this page" aria-label="Sections">☰</button>` +
      t
        .map(([v, name, n, off]) =>
          off
            ? `<span class="tab off" role="link" aria-disabled="true" tabindex="0" title="${esc(K.tabEmpty(v))}">${esc(name)}</span>`
            : `<a class="tab" href="${esc(v === 'protein' ? location.hash : tabHref(v))}"${
                tabHint(v) ? ` title="${esc(tabHint(v))}"` : ''
              }${on(v) ? ' aria-current="page"' : ''}>${K.tabIcons?.[v] || ''}${esc(name)}` +
              (n != null && n !== 'selection' && !carries(v)
                ? ` <span class="count"${
                    K.tabCountHint?.[v]?.() ? ` title="${esc(K.tabCountHint[v]())}"` : ''
                  }>${typeof n === 'number' ? int(n) : esc(n)}</span>`
                : '') +
              (sel && follows(v)
                ? ' <span class="selmark" title="Follows your selection" aria-label="follows your selection">●</span>'
                : '') +
              '</a>'
        )
        .join('') +
      variantSwitch();
    // on a phone the current tab is brought into view in the scrolling bar
    const box = $('#tabs'),
      cur = box.querySelector('[aria-current="page"]');
    if (cur && box.scrollWidth > box.clientWidth)
      box.scrollLeft = cur.offsetLeft - (box.clientWidth - cur.offsetWidth) / 2;
  }
  // the site's variants (the same questions on other marks, such as with lower-confidence sites): a switch to each,
  // and in a variant the switch back; the page, its selection and its place are kept
  function variantSwitch() {
    const sw = (on, href, label, help) =>
      `<label class="vswitch" title="${esc(help || '')}"><input ` +
      `type="checkbox" data-variant-href="${esc(href)}"${on ? ' checked' : ''}> ${esc(label)}</label>`;
    return D.variant
      ? sw(true, D.variant.base, D.variant.label, D.variant.description)
      : (D.variants || []).map((v) => sw(false, v.href, v.label, v.description)).join('');
  }

  // ---- Overview: tiles. Each tile is a question with its most telling classes, and opens the question's figure ------
  // a mark that is a glyph says its meaning in hidden text as well
  // the line for a question none of whose rows differs: under 1.1× when some row passes the test, else not significant
  const noneDiffers = (rows) =>
    rows.some((r) => r.q != null && r.q <= PADJ) ? 'None ≥ 1.1×' : 'No row reaches q ≤ 0.05';
  const am = (d) =>
    `<span class="am ${d}"><span aria-hidden="true">${d === 'more' ? '▲' : d === 'less' ? '▼' : '○'}</span>` +
    `<span class="vh">${d === 'more' ? 'more often: ' : d === 'less' ? 'less often: ' : 'no difference: '}</span></span>`;
  const SHOWN = 8;
  // the rows behind every dot on the page, for their hover (the site's own rows and a selection's alike)
  let REG = [];
  const reg = (r) => REG.push(r) - 1;

  // ---- a question's chart: one model, drawn on the page (rows of HTML, each with its SVG bar) and, the same, in its
  // exports (one SVG for PDF, SVG and PNG): every class in its order, under its group's heading; the counts behind
  // it; a bar from 1× on an axis fitted to the values, its 95% CI, and with a selection the whole dataset's value
  // as a tick; the value, and for a protein set the same test within abundance deciles; a legend and the axis's title
  // counts as the explorer prints them in a column: 3,069; 11.6K; 195K
  const kfmt = (n) =>
    n == null
      ? '–'
      : n < 1e4
        ? int(n)
        : n < 1e6
          ? +(n / 1e3).toFixed(n < 1e5 ? 1 : 0) + 'K'
          : +(n / 1e6).toFixed(1) + 'M';
  // ticks of a log axis: ratios and their reciprocals (2× and 0.5× as far from 1×), from the finest ladder that gives at
  // most `max` ticks; the axis runs from the tick at or below the smallest value to the one at or above the largest
  // (values are clamped to 2^±10, so every ladder reaches 2^12: a ratio of 1000 or more still has a tick above it)
  const LADDERS = [
    [1, [1, 1.25, 1.5]],
    [1, [1, 1.5]],
    [1, [1]],
    [2, [1]],
    [3, [1]],
    [4, [1]],
    [5, [1]],
  ];
  const tickLab = (v) => (v >= 1 ? +v.toPrecision(3) : v >= 0.095 ? +v.toFixed(2) : +v.toPrecision(1)) + '×';
  function logAxis(vals, max = 7) {
    const l2 = vals
      .filter((v) => v != null && v > 0 && Number.isFinite(v))
      .map((v) => Math.min(10, Math.max(-10, Math.log2(v))));
    const lo = Math.min(0, ...l2),
      hi = Math.max(0, ...l2);
    let best = null;
    for (const [s, ms] of LADDERS) {
      const up = [];
      for (let k = 0; k * s <= 12; k++) ms.forEach((m) => up.push(k * s + Math.log2(m)));
      const all = [...new Set([...up, ...up.map((p) => -p)].map((p) => +p.toFixed(6)))].sort((x, y) => x - y);
      const a = Math.max(...all.filter((p) => p <= lo + 1e-9)),
        b = Math.min(...all.filter((p) => p >= hi - 1e-9));
      best = { a, b, t: all.filter((p) => p >= a - 1e-9 && p <= b + 1e-9) };
      if (best.t.length <= max) break;
    }
    if (best.b - best.a < 1e-9) best = { a: -1, b: 1, t: [-1, 0, 1] };
    const { a, b } = best,
      z = best.t.indexOf(0);
    const X = (v) => (Math.min(Math.max(Math.log2(Math.max(v, 1e-300)), a), b) - a) / (b - a);
    return {
      X,
      log: true,
      ticks: best.t.map((p, i) => ({
        x: (p - a) / (b - a),
        lab: tickLab(2 ** p),
        minor: best.t.length > 5 && (i - z) % 2 !== 0,
      })),
    };
  }
  // a share axis, from 0 to the round share above the largest
  function shareAxis(rows) {
    const top = Math.max(0.05, ...rows.flatMap((r) => [share1(r), share2(r)]));
    const s = [0.1, 0.25, 0.5, 1].find((v) => v >= top) || 1;
    return {
      X: (v) => Math.min(v / s, 1),
      log: false,
      ticks: [0, 0.25, 0.5, 0.75, 1].map((f, i) => ({ x: f, lab: pcS(f * s), minor: i % 2 === 1 })),
    };
  }
  // with a selection tested again, each row keeps the whole dataset's row of its class: a tick, and a line in the hover
  function withRef(a, rows, m) {
    if (!selOn() || vsOn() || !rows) return rows;
    const whole = {};
    D.rows.forEach((r) => {
      if (r.analysis === a.id && r.method === (a.kind === 'protein_sets' ? 'enricher' : m) && r.eff != null)
        whole[r.category] = r;
    });
    rows.forEach((r) => {
      r.ref = whole[r.category] || null;
    });
    return rows;
  }
  // a question's rows as its chart draws them: a question with ordered classes keeps their order (a layer's labels, or
  // the site file's), in its groups; any other puts the sets that differ first and sorts by effect, or by evidence
  // (order: q); catch-all classes ("No …") and classes without a test go last
  const TAIL = /^(no |not |unknown|unassigned)/i;
  // sets with (nearly) the same marked proteins (a.similar, from website's analysis.collapse_similar) are one row: the first of
  // them in the rows' order, "X (+n similar)", the others named in its hover; the statistics keep every row
  const collapseSimilar = (a, rows) => {
    if (!a.similar?.length) return rows;
    const by = new Map(rows.map((r) => [r.category, r])),
      drop = new Set(),
      out = new Map();
    for (const g of a.similar) {
      const have = g.map((c) => by.get(c)).filter((r) => r && !r.mine);
      if (have.length < 2) continue;
      have.sort((x, y) => rows.indexOf(x) - rows.indexOf(y));
      const [rep, ...rest] = have;
      rest.forEach((r) => drop.add(r));
      out.set(rep, {
        ...rep,
        label: `${rep.label} (+${rest.length} similar)`,
        similar: rest.map((r) => r.label),
        help: `${rep.help ? rep.help + ' ' : ''}Also, with the same ${W.marks}' proteins (listed once): ${rest.map((r) => r.label).join('; ')}`,
      });
    }
    return rows.filter((r) => !drop.has(r)).map((r) => out.get(r) || r);
  };
  K.collapseSimilar = collapseSimilar;
  // whole: the site's own rows, whatever the selection (for a selection too small to test)
  function chartRows(a, m, card = cardOf(a.id), whole = false) {
    const site = () =>
      D.rows.filter((r) => r.analysis === a.id && r.method === (a.kind === 'protein_sets' ? 'enricher' : m));
    const rows = whole ? site().slice() : withRef(a, (vsOn() || selOn() ? rowsOf(a, m) || [] : site()).slice(), m);
    const ORDER = { more: 0, same: 1, ns: 2, less: 3 },
      sets = a.kind === 'protein_sets',
      groups = a.groups || [];
    const tail = (r) => (r.eff == null || TAIL.test(r.label) ? 1 : 0);
    const eff = (x, y) =>
      (card.order === 'q' ? (x.q ?? 1) - (y.q ?? 1) : 0) ||
      (y.eff ?? 0) - (x.eff ?? 0) ||
      x.label.localeCompare(y.label);
    const order = Object.keys(a.labels || {}),
      at = (r) => {
        const i = order.indexOf(r.category);
        return i < 0 ? order.length : i;
      };
    const gi = (r) => {
      const i = groups.findIndex((g) => g.classes.includes(r.category));
      return i < 0 ? groups.length : i;
    };
    return collapseSimilar(
      a,
      rows.sort(
        (x, y) =>
          gi(x) - gi(y) ||
          (a.ordered
            ? at(x) - at(y) || eff(x, y)
            : tail(x) - tail(y) || (sets && !x.vs ? ORDER[x.dir] - ORDER[y.dir] : 0) || eff(x, y))
      )
    );
  }
  // the rows a question shows: every class, and of a protein-set question of more than 12 sets the first 8 until
  // "Show all"
  const shownOf = (a, rows) =>
    a.kind === 'protein_sets' && rows.length > 12 && !S.all.has(a.id) ? rows.slice(0, SHOWN) : rows;
  function chartModel(a, rows, m) {
    const sets = a.kind === 'protein_sets',
      vs = rows.some((r) => r.vs),
      sel = rows.some((r) => r.selection),
      groups = a.groups || [];
    // a group's heading before its first row; a row in no group after a grouped one gets a rule
    const headOf = (r) => (groups.find((g) => g.classes.includes(r.category)) || {}).name || '';
    const items = [];
    let prev = null;
    rows.forEach((r) => {
      const h = groups.length ? headOf(r) : null;
      if (h != null && h !== prev && (h || prev != null)) items.push({ head: h });
      prev = h;
      items.push({ r });
    });
    // the axis covers every value, whole-dataset value and CI, a CI at most 4× beyond the values
    let axis;
    if (vs) axis = shareAxis(rows);
    else {
      // the number each row shows (valOf), as on the tile; the interval only where the value is the test's own effect
      const e = rows.map((r) => (r.eff == null ? null : valOf(r))).filter((v) => v != null && v > 0),
        eLo = Math.min(1, ...e) / 4,
        eHi = Math.max(1, ...e) * 4;
      axis = logAxis([
        ...e,
        ...rows.map((r) => (r.ref?.eff == null ? null : valOf(r.ref))),
        ...rows
          .flatMap((r) => ciOf(r) || [])
          .filter((v) => v != null && v > 0)
          .map((v) => Math.min(Math.max(v, eLo), eHi)),
      ]);
    }
    const unit = sets ? setUnit(a.id) : W.residues,
      cls = sets ? 'set' : 'class';
    const cols = vs
      ? ['your selection', S.vs === 'cmp' ? 'the other selection' : `other ${sets ? markedUnits(a.id) : W.marks}`]
      : [
          sel ? `your selection’s ${sets ? setUnit(a.id) : W.marks}` : sets ? markedUnits(a.id) : W.marks,
          `other ${unit}`,
        ];
    const descr = rows.some((r) => r.descriptive),
      has = (d) => rows.some((r) => (r.eff != null && r.dir === d) || (r.ref && r.ref.eff != null && r.ref.dir === d));
    const legend = vs
      ? [
          ['sel', 'your selection'],
          ['other', vsName()],
        ]
      : [
          ...(descr
            ? []
            : [
                ['more', 'more often'],
                ...(!sets || has('less') ? [['less', 'less often']] : []),
                ...(has('same') ? [['same', 'about the same (within 1.1×)']] : []),
              ]),
          ['ns', descr ? 'shown, not tested' : DIR_WORDS.ns],
          ...(rows.some((r) => ciOf(r)) ? [['ci', '95% confidence interval']] : []),
          ...(rows.some((r) => r.ref) ? [['ref', REF_WORDS]] : []),
          ...(rows.some((r) => r.eff == null) ? [['none', '— no test within proteins']] : []),
        ];
    const axisTitle = vs
      ? `share of ${sets ? 'the proteins' : `the ${W.marks}`} in each ${cls}`
      : sets
        ? `fold enrichment, log scale. ${SET_NOTE}`
        : rows.some((r) => r.shown != null)
          ? 'fold, log scale; the odds ratio of the test is under each row'
          : `odds ratio, log scale (${
              m === 'fisher' ? 'Fisher, across all proteins' : 'Mantel–Haenszel, within each protein'
            })${rows.some((r) => r.pooled != null) ? '; the fold is under each row' : ''}`;
    return {
      a,
      m,
      sets,
      vs,
      items,
      rows,
      axis,
      cols,
      cls,
      legend,
      axisTitle,
      valHead: vs ? 'shares' : sets || rows.some((r) => r.shown != null) ? 'fold' : 'OR',
    };
  }
  // a class's meaning beside its name only when it is short ("RGG · Gly at +1 and +2"); a longer one is its hover
  const shortHelp = (r) => !!r.help && r.help.length <= 34;
  const valText = (r) => (r.vs ? `${pcS(share1(r))} · ${pcS(share2(r))}` : r.eff == null ? '—' : fx(valOf(r)));
  // on the page: a row of the chart (it keeps .drow: its hover read-out, and a click selects its marks)
  function chartRow(r, M, fkey, mark, own) {
    if (own) return ownRow(r, fkey, mark);
    const X = M.axis.X,
      pc = (v) => (100 * X(v)).toFixed(2) + '%';
    let marks = M.axis.ticks
      .map(
        (t) =>
          `<line class="${t.lab === '1×' ? 'one' : 'grid'}" x1="${(100 * t.x).toFixed(2)}%" x2="${(100 * t.x).toFixed(2)}%" y1="0" ` +
          `y2="100%"/>`
      )
      .join('');
    if (r.vs) {
      marks +=
        `<line class="whisker ${r.dir}" x1="${pc(share2(r))}" x2="${pc(share1(r))}" y1="50%" y2="50%"/>` +
        `<circle class="dot other" cx="${pc(share2(r))}" cy="50%" r="4"/><circle class="dot sel ${r.dir}" cx="${pc(share1(r))}" cy="50%" ` +
        `r="4.6"/>`;
    } else if (r.eff != null) {
      const x1 = X(1),
        x2 = X(valOf(r)),
        ci = ciOf(r);
      marks +=
        `<rect class="bar ${r.dir}" x="${(100 * Math.min(x1, x2)).toFixed(2)}%" width="${Math.max(
          0.4,
          100 * Math.abs(x2 - x1)
        ).toFixed(2)}%" y="5" ` + `height="10" rx="1.5"/>`;
      if (ci)
        marks +=
          `<line class="ci" x1="${pc(ci[0])}" x2="${pc(ci[1])}" y1="10" y2="10"/>` +
          ci.map((v) => `<line class="ci" ` + `x1="${pc(v)}" x2="${pc(v)}" y1="7" y2="13"/>`).join('');
    }
    if (r.ref && r.ref.eff != null)
      marks += `<line class="ref" x1="${pc(valOf(r.ref))}" x2="${pc(valOf(r.ref))}" y1="1" y2="19"/>`;
    return (
      `<div class="drow qrow${fkey ? ' pick' : ''}${mark ? ' more-mark' : ''}" data-r="${reg(r)}" data-cat="${esc(r.category)}"${
        fkey
          ? ` data-f="${esc(fkey)}" data-v="${esc(r.category)}" role="button" ` +
            `tabindex="0" title="Select the ${esc(W.marks)} ${
              SETS(r.analysis) ? 'on proteins in' : 'in'
            } ${esc(r.label)}"`
          : ''
      }>` +
      `<span class="lab" title="${esc(r.help ? `${r.label}: ${r.help}` : r.label)}"><span class="ln">${esc(r.label)}</span>${
        shortHelp(r) ? `<span class="lh">` + `<span class="sep">&nbsp;·&nbsp;</span>${esc(r.help)}</span>` : ''
      }</span>` +
      (M.sets && !M.vs
        ? `<span class="cnt">${termCount(r)}</span>`
        : `<span class="cnt">${kfmt(r.a)} / ${kfmt(r.a + r.b)}</span><span class="cnt o">${kfmt(r.c)} / ${kfmt(r.c + r.d)}</span>`) +
      `<svg aria-hidden="true">${marks}</svg><span class="val ${r.dir}"${
        !r.vs && sameWhy(r) ? ` title="${esc(sameWhy(r))}"` : ''
      }>${r.vs ? `${pcS(share1(r))} <span class="muted">` + `· ${pcS(share2(r))}</span>` : valText(r) + foldSpan(r) + shareSpan(r)}</span>` +
      `<span class="vh">${
        r.vs
          ? `${pcS(share1(r))} of your selection vs ${pcS(share2(r))} of ${esc(vsName())}`
          : `${foldOf(r) != null && foldOf(r) !== r.eff && r.eff != null ? `fold ${esc(fx(foldOf(r)))}; ` : ''}${esc(effText(r))}, q ${fq(r.q)}`
      }${r.vs || !estLine(r) ? '' : `; ${esc(estLine(r))}`}${r.vs ? '' : sameWhy(r) ? `. ${esc(sameWhy(r))}` : ''}${
        r.ref ? `; whole dataset ${esc(effText(r.ref))}` : ''
      }</span></div>`
    );
  }
  // the selection's own class on a question's page: its name, a pill, and no counts, bar or fold
  const ownRow = (r, fkey, mark) =>
    `<div class="drow qrow pick mine${mark ? ' more-mark' : ''}" data-cat="${esc(r.category)}" data-f="${esc(fkey)}" data-v="${esc(r.category)}" role="button" ` +
    `tabindex="0" title="Click to take ${esc(r.label)} out of the selection">` +
    (`<span class="lab"><span class="ln">${esc(r.label)}</span></span><span class="own"><span class="sel-pill">Your ` +
      `selection</span></span><span class="vh">Your selection: the ${esc(W.marks)} you chose, so this row is not ` +
      `compared</span></div>`);
  const SWATCH = {
    more: '<i class="sw bar more"></i>',
    less: '<i class="sw bar less"></i>',
    same: '<i class="sw bar same"></i>',
    ns: '<i class="sw bar ns"></i>',
    ci: '<i class="sw ci"></i>',
    ref: '<i class="sw ref"></i>',
    sel: '<i class="kd more"></i>',
    other: '<i class="kd ns"></i>',
    dec: '',
    none: '',
  };
  function chartHtml(M, fkey, mark, own) {
    // a protein set's one column: its marked proteins in the term, the overall rate in the head
    const one = M.sets && !M.vs;
    const head = `<div class="qhead" aria-hidden="true"><span></span>${M.cols
      .map((c, k) =>
        one
          ? k
            ? `<span class="cnt o"></span>`
            : `<span class="cnt">${esc(c)} in term<small>overall ${overallRate(M.rows)}</small></span>`
          : `<span class="cnt${k ? ' o' : ''}">${esc(c)}<small>in ${M.cls} / all</small>` + `</span>`
      )
      .join('')}<span></span><span class="val">${M.valHead}</span></div>`;
    const body = M.items
      .map((it) =>
        it.r
          ? chartRow(it.r, M, fkey, mark && mark.has(it.r.category), own && own.has(it.r.category))
          : `<div class="qgroup"${it.head ? '' : ' aria-hidden="true"'}>${esc(it.head)}</div>`
      )
      .join('');
    const axis =
      `<div class="qaxis" aria-hidden="true"><span></span><span class="cnt"></span><span class="cnt o">` +
      `</span><span class="ticks">${M.axis.ticks
        .map((t) => `<span class="${t.minor ? 'minor' : ''}" style="left:${(100 * t.x).toFixed(2)}%">${t.lab}</span>`)
        .join('')}</span><span>` +
      `</span>` +
      `<span class="qaxis-title">${esc(M.axisTitle)}</span></div>`;
    return `<div class="qchart${one ? ' q1' : ''}">${head}${body}${axis}<p class="qkey">${M.legend
      .map(([k, t]) => `<span>${SWATCH[k]}${esc(t)}</span>`)
      .join('')}</p></div>`;
  }
  function answer(rows) {
    const up = rows.filter((r) => r.dir === 'more').sort((x, y) => y.eff - x.eff),
      down = rows.filter((r) => r.dir === 'less').sort((x, y) => x.eff - y.eff);
    const list = (rs, k) =>
      rs
        .slice(0, k)
        .map((r) => `${esc(r.label)} <span class="an">${effText(r)}</span>`)
        .join(', ') + (rs.length > k ? ` <span class="muted">+${rs.length - k}</span>` : '');
    if (up.length) return am('more') + list(up, 2) + (down.length ? '; ' + am('less') + list(down, 1) : '');
    if (down.length) return am('less') + list(down, 2);
    return am('ns') + noneDiffers(rows);
  }
  // why a selection's rows are shown and not tested: the reason the retest gave its rows (r.why), the most specific first
  const WHY_ORDER = ['defined', 'between', 'named', 'made', 'own', 'small'];
  const whyOf = (rows) => WHY_ORDER.find((w) => (rows || []).some((r) => r.descriptive && r.why === w)) || null;
  const whyShown = (a, rows) => {
    const w = whyOf(rows),
      sets = a.kind === 'protein_sets';
    if (w === 'defined') {
      const r = rows.find((x) => x.why === 'defined'),
        cls = label({ analysis: a.id, category: r.definedBy ?? r.category });
      return (
        `Not testable for this selection: every selected ${sets ? 'protein' : W.mark} this question counts is in ` +
        `“${cls}”, so the selection is defined by what the question tests. Shown, not tested.`
      );
    }
    if (w === 'between')
      return (
        `Your selection takes whole proteins, so no protein has ${W.marks} on both sides. Pooled, each ${W.mark} of a ` +
        `protein would count as an independent observation, so the shares are shown, not tested. For a test, compare ` +
        `with other ${W.residues}.`
      );
    if (w === 'named' || (!w && sets && K.sel?.namesProteins() && !K.sel.madeWith(a.id)))
      return (
        'Your selection names its proteins, so it is shown against the sets, not tested: ' +
        'the test would be of the choice of proteins.'
      );
    if (w === 'own') return 'Your selection holds classes of this question, so it is shown, not tested.';
    if (w === 'small') return 'Your selection is too small to test, so it is shown, not tested.';
    return 'Your selection was made with this question (or one reading the same data), so it is shown, not tested.';
  };
  K.whyShown = whyShown;
  K.whyOf = whyOf;
  // a class label after "in": the label's own leading "In" would double it ("in In an IDR")
  const afterIn = (t) =>
    String(t ?? '')
      .replace(/^in\s+(?=\S)/i, '')
      .replace(/^(\d+) or more\b/, '≥$1');
  // a row's effect for the one-line summary: the number it shows, or the counts when that is huge or nil (almost no comparison
  // residues in the class), read from the row's own counts
  const foldOrCounts = (r) => {
    const v = valOf(r);
    if (r.a == null || r.c == null || (v != null && v < 1000 && v >= 0.01)) return fx(v);
    return `${int(r.a)} of ${int(r.a + r.b)} ${esc(W.marks)}, ${int(r.c)} of ${int(r.c + r.d)} other ${esc(W.residues)}`;
  };
  function summaryLine(rows, tmpl, card = {}) {
    rows = rows.filter((r) => !EXCL.test(r.label));
    if (rows.some((r) => r.vs)) {
      const ok = rows.filter(enough),
        up = ok.filter((r) => r.dir === 'more').sort((x, y) => strength(y) - strength(x))[0],
        dn = ok.filter((r) => r.dir === 'less').sort((x, y) => strength(y) - strength(x))[0];
      const one = (r) => `<b>${esc(afterIn(r.label))}</b> (${pcS(share1(r))} vs ${pcS(share2(r))})`;
      return up || dn
        ? [up ? 'More often in ' + one(up) : '', dn ? 'Less often in ' + one(dn) : ''].filter(Boolean).join('. ')
        : `None differs from ${esc(vsName())} (q ≤ 0.05 ` + `and at least 1.1×)`;
    }
    // a tile of the strongest terms names its first row (the page's order), as the others name theirs; the ranking's own
    // exclusions (a small set) are already in the rows it chose
    if (!card.tops) rows = rows.filter(rankable);
    const top = card.tops
        ? rows.find((r) => r.dir === 'more')
        : rows.filter((r) => r.dir === 'more').sort(byOrder(card))[0],
      low = rows
        .filter((r) => r.dir === 'less')
        .sort(card.order === 'q' ? byOrder(card) : (x, y) => valOf(x) - valOf(y))[0];
    if (tmpl && top)
      return esc(tmpl)
        .replace('{top}', `<b>${esc(afterIn(top.label))}</b>`)
        .replace('{fold}', foldOrCounts(top));
    if (top)
      return (
        `<b>${esc(afterIn(top.label))}</b>: ${foldOrCounts(top)}` +
        (low ? `. <b>${esc(afterIn(low.label))}</b>: ${foldOrCounts(low)}` : '')
      );
    if (low) return `<b>${esc(afterIn(low.label))}</b>: ${foldOrCounts(low)}`;
    return 'None differs (q ≤ 0.05 and at least 1.1×)';
  }
  const EXCL = /^(no |not |unknown|unassigned|other\b)/i;
  // One residue question's answer for the active selection, tested within each protein (the methylated residues of the
  // selection's proteins against their other candidates), as the Overview's tile reads it: the same rows (K.sel.rows) and
  // the same one-line summary. Null when the question is not a residue question here or nothing is selected.
  K.selAnswer = (aid) => {
    const a = A[aid];
    if (
      !a ||
      !K.sel?.active() ||
      ['protein_sets', 'module', 'attribute'].includes(a.kind) ||
      a.tile ||
      K.questions[aid]?.tile
    )
      return null;
    const rows = K.sel.rows(aid, 'mantel_haenszel');
    if (!rows?.length) return null;
    const card = allCards().find((c) => c.analysis === aid) || { analysis: aid };
    // the tile's own answer (K.tilekit.answerOf over the rows it shows, or its none-line), not a second generator
    const st = tileState(card),
      line = rows.some((r) => r.descriptive)
        ? whyShown(a, rows)
        : st.shown.length && K.tilekit
          ? K.tilekit.answerOf(
              st.shown.map((r) => frModel(a, r)),
              SETS(a.id),
              tileTitle(card)
            )
          : noneDiffers(st.rows);
    return { id: aid, title: tileTitle(card), line };
  };
  const OV = D.overview || {},
    FR = D.front || {};
  function ovSections() {
    let out;
    if (OV.sections)
      out = OV.sections.map((x) => ({
        name: x.name,
        about: x.about,
        show: x.show,
        more: x.more,
        links: x.links,
        cards: x.cards
          .map((c) => (typeof c === 'string' ? { analysis: c } : c.rows_from ? { ...c, analysis: c.rows_from[0] } : c))
          .filter((c) => A[c.analysis]),
      }));
    else {
      out = [];
      D.analyses.forEach((a) => {
        const name = a.section || 'Other questions';
        let x = out.find((y) => y.name === name);
        if (!x) out.push((x = { name, cards: [] }));
        x.cards.push({ analysis: a.id });
      });
    }
    // one vocabulary and order for every explorer: the shared groups, then the site's own, then the closing ones
    const G = D.overview_groups || { shared: [], last: [] },
      star = G.shared.indexOf('*'), // where the site's own sections (the mark-specific ones) go
      rank = (x) => {
        const i = G.shared.indexOf(x.name),
          j = G.last.indexOf(x.name);
        return i >= 0 ? i : j >= 0 ? 2e6 + j : star >= 0 ? star : 1e6;
      };
    out = out
      .map((x, i) => [x, i])
      .sort((u, v) => rank(u[0]) - rank(v[0]) || u[1] - v[1])
      .map((u) => u[0]);
    // the cell and the nucleus, drawn (a card with drawing: true), open the Overview
    const first = out.filter((x) => x.cards.some((c) => c.drawing === true && c.analysis === D.cell?.id));
    if (D.overview?.cell_first !== true) return out; // website.overview.cell_first: true opens the Overview with the cell; otherwise the section stays in the shared order, under its heading
    return first.length ? [...first.map((x) => ({ ...x, cell: true })), ...out.filter((x) => !first.includes(x))] : out;
  }
  // the questions in the Overview's order (its sections, then the cards in them), the controls of a question last: the order
  // Methods lists them in. withCounts: the count questions (a tile with no test) stand in the order of their Overview tile
  const methodOrder = (withCounts) => {
    const rank = new Map(),
      grp = new Map(); // a question's Overview group (its tile's section)
    let at = '';
    const add = (id) => {
      if (id && !rank.has(id)) {
        rank.set(id, rank.size);
        grp.set(id, at);
      }
    };
    // a question no card of the first sections holds goes after the first one of its Filters group that has one
    let placed = false;
    const place = () => {
      if (placed) return;
      placed = true;
      const cards = new Map(rank);
      D.analyses.forEach((a) => {
        if (cards.has(a.id)) return;
        const g = (D.filters || []).find((f) => (f.analyses || []).includes(a.id)),
          at = (g?.analyses || []).filter((x) => cards.has(x)).map((x) => cards.get(x));
        if (at.length) return rank.set(a.id, Math.min(...at) + 0.5);
        // else next to its theme: after the last question of the same section that a card holds
        const kin = a.section ? D.analyses.filter((x) => x.section === a.section && cards.has(x.id)) : [];
        if (kin.length) rank.set(a.id, Math.max(...kin.map((x) => cards.get(x.id))) + 0.5);
      });
    };
    // the sections that close every Overview ("More questions") hold what the others do not: they rank last
    const closing = new Set(D.overview_groups?.last || []),
      secs = ovSections();
    [...secs.filter((x) => !closing.has(x.name)), ...secs.filter((x) => closing.has(x.name))].forEach((x) => {
      if (closing.has(x.name)) place();
      at = x.name;
      x.cards.forEach((c) => {
        add(c.analysis);
        (c.views || []).forEach((v) => add(v.analysis)); // the other vocabularies of one tile
        (c.rows_from || []).forEach(add);
        // a question a tile reads inside its own (the terms behind its families, the additional rows): the tile's group
        const sub = (o) => {
          if (!o || typeof o !== 'object') return;
          if (typeof o.analysis === 'string' && A[o.analysis]) add(o.analysis);
          Object.values(o).forEach(sub);
        };
        (c.views || []).forEach(sub);
        // the drawing of the cell stands for its maps' questions, map by map
        if (c.drawing === true && c.analysis === D.cell?.id)
          (D.cell.maps || []).forEach((m) => [m.analysis, m.regions].forEach(add));
      });
    });
    place();
    // a question made from another (a control, or the same question on a subset of the marks) follows it
    const base = (a) =>
      A[a.control_of] ||
      (a.family_label &&
        D.analyses.find((x) => !x.family_label && !x.control_of && (x.family || x.title) === a.family)) ||
      a;
    const key = (a) =>
      (a.control_of ? 2e6 : 0) +
      (rank.has(a.id) ? rank.get(a.id) : rank.has(base(a).id) ? rank.get(base(a).id) + 0.5 : 1e6);
    const list = [...D.analyses, ...(withCounts ? Object.keys(D.count_questions || {}).map((id) => A[id]) : [])]
      .map((a, i) => [a, i])
      .sort((u, v) => key(u[0]) - key(v[0]) || u[1] - v[1])
      .map((u) => u[0]);
    // a question not on a tile is in the group of the one it follows; the controls and the questions of other pages, last, have none
    let g = '';
    methodGroups = new Map(
      list.map((a) => [a.id, key(a) >= 1e6 ? '' : (g = grp.get(a.id) || grp.get(base(a).id) || g)])
    );
    // a question with no tile (itself or the one it is made from) whose home is a tab of the bar: that tab's
    const tabIds = new Set(barTabs().map((e) => e[0])),
      home = (a) => {
        const m = /^#([^/?]+)/.exec(K.questionHome?.(a.id) || (D.legacy_links || {})[a.id] || '');
        return m ? m[1] : pageHolds(a.id);
      };
    methodTabs = new Map(
      list.flatMap((a) => {
        if (grp.has(a.id) || grp.has(base(a).id)) return [];
        const v = home(a) || home(base(a));
        return tabIds.has(v) ? [[a.id, v]] : [];
      })
    );
    return list;
  };
  let methodGroups = new Map(); // question id -> its Overview group, from the last methodOrder()
  let methodTabs = new Map(); // question id -> the tab it belongs to (no Overview tile), from the last methodOrder()
  // the tab of a page's own question: the page (website.pages) that holds it in a block
  const pageHolds = (() => {
    let m = null;
    return (id) => {
      if (!m) {
        m = new Map();
        const walk = (o, pg) => {
          if (typeof o === 'string') {
            if (A[o] && !m.has(o)) m.set(o, pg);
          } else if (o && typeof o === 'object') Object.values(o).forEach((x) => walk(x, pg));
        };
        (D.pages || []).forEach((pg) => walk(pg.groups, pg.id));
      }
      return m.get(id) || '';
    };
  })();
  // the tabs after the Overview in the bar's order, with the names it shows (the heading of a tab's Methods sections)
  const barTabs = () => {
    const have = new Map(
        K.tabs
          .map((f) => f())
          .filter(Boolean)
          .map((e) => [e[0], e])
      ),
      upTo = TAB_ORDER.indexOf('method');
    return [...TAB_ORDER.slice(1, upTo), ...[...have.keys()].filter((v) => !TAB_ORDER.includes(v))]
      .filter((v) => have.has(v) || TAB_NAME[v])
      .map((v) => [v, tabName(v, have.get(v)?.[1] || TAB_NAME[v])]);
  };
  // Methods' sections in the order they are printed: the Overview's groups (then the questions and sections that belong to no
  // tab), then one group for each tab of the bar with the questions and sections that belong to it
  const methodPlan = () => {
    const all = methodOrder(true),
      tabs = barTabs(),
      ids = new Set(tabs.map((e) => e[0])),
      mine = (x) => {
        const v = x.tab ?? String(x.id).replace(/^page-/, '');
        return ids.has(v) ? v : '';
      };
    return {
      main: all.filter((a) => !methodTabs.has(a.id)),
      parts: (K.methodParts || []).filter((f) => !mine(f)),
      methods: (K.methods || []).filter((x) => !mine(x)),
      tabs: tabs
        .map(([v, name]) => ({
          name,
          qs: all.filter((a) => methodTabs.get(a.id) === v),
          parts: (K.methodParts || []).filter((f) => mine(f) === v),
          methods: (K.methods || []).filter((x) => mine(x) === v),
        }))
        .filter((t) => t.qs.length || t.parts.length || t.methods.length),
    };
  };
  const methodHead = (name) =>
    `<h3 class="sec-label" id="m-sec-${esc(name.replace(/\W+/g, '-').toLowerCase())}">${esc(name)}</h3>`;
  K.questionOrder = () => methodOrder();
  // the Overview's groups in their order, each with the questions its tiles show: the Filters panel's groups follow it
  K.overviewGroups = () =>
    ovSections().map((x) => ({
      name: x.name,
      ids: new Set(
        x.cards.flatMap((c) => [c.analysis, ...(c.views || []).map((v) => v.analysis), ...(c.rows_from || [])])
      ),
    }));
  // a cell map's grouped-regions question is the same question as the map's own: lists name it once, by the regions' title
  // (K.regionsOf: the map's analysis id -> its regions question's id)
  K.regionsOf = Object.fromEntries(
    (D.cell?.maps || []).filter((m) => m.regions && A[m.regions]).map((m) => [m.analysis, m.regions])
  );
  K.listTitle = (a) => A[K.regionsOf[a.id]]?.title || a.title;
  K.listHides = (a) => Object.values(K.regionsOf).includes(a.id);
  // against other marks the attributes are questions too: about the sites, and (last, as a caveat) how they were found
  const wholeTile = (c) => A[c.analysis]?.anySize || !(A[c.analysis]?.tile || K.questions[c.analysis]?.tile); // a tile that reads the whole dataset: for a selection too small to test
  // A tile with no result to show (none differs: tileState has no row; a count that has no value) is a one-line note at the end
  // of its section on the Overview (and of the part behind "More"); the sidebar and Previous/Next list it there too
  const tileNone = (c) => {
    if (selOn() || c.rows_from || !A[c.analysis]) return false;
    if (A[c.analysis].tile) return /<p class="muted tnone">/.test(A[c.analysis].tile(c));
    return !K.questions[c.analysis]?.tile && !tileState(c).shown.length && !tileState(c).made;
  };
  const emptyLast = (x) => {
    const k = x.show > 0 && x.cards.length > x.show ? x.show : x.cards.length,
      seq = (l) => {
        const e = l.filter(tileNone);
        return e.length ? [...l.filter((c) => !e.includes(c)), ...e] : l;
      };
    return { ...x, cards: [...seq(x.cards.slice(0, k)), ...seq(x.cards.slice(k))] };
  };
  const secList = () =>
    smallSel()
      ? ovSections()
          .map((x) => ({ ...x, cards: x.cards.filter(wholeTile) }))
          .filter((x) => x.cards.length)
      : vsOn()
        ? [
            ...ovSections(),
            ...['About the sites', 'How they were found']
              .map((name) => ({
                name,
                caveat: name === 'How they were found',
                cards: ATTRQ.filter((a) => a.section === name).map((a) => ({ analysis: a.id })),
              }))
              .filter((x) => x.cards.length),
          ]
        : ovSections().map(emptyLast);
  const allCards = () => secList().flatMap((x) => x.cards.map((c) => ({ ...c, section: x.name })));
  const selOn = () => !!K.sel?.active();
  // the rows of a question: the selection's, tested again, or the site's own
  const vsOn = () => selOn() && S.vs !== 'residues';
  // within each protein needs proteins with marks on both sides; with too few (a selection of whole proteins has none),
  // the comparison is pooled, and the page says so
  const noWithin = () => vsOn() && (K.sel.contrastGroups()?.mixed ?? 0) < K.sel.MIN.proteins;
  const vsMethod = (m) => (m === 'mantel_haenszel' && noWithin() ? 'fisher' : m);
  K.vsMethod = vsMethod;
  const rowsOf = (a, m) =>
    vsOn()
      ? K.sel.contrast(a.id, a.kind === 'protein_sets' ? 'enricher' : vsMethod(m)) || []
      : selOn()
        ? K.sel.rows(a.id, a.kind === 'protein_sets' ? 'enricher' : m) || []
        : rowsFor(a, m);
  const fkeyOf = (a) =>
    a.kind === 'protein_sets'
      ? 'p:' + a.id
      : a.kind === 'attribute'
        ? ((D.attribute_specs[a.attribute] || {}).kind === 'number' ? 'n:' : 't:') + a.attribute
        : 'a:' + a.id;
  // The classes of a question that the active selection itself holds (its own filter, or a search term of its key): such a
  // row is the selection, 100% by construction, so the tile and the question's page mark it "Your selection" and give it no ratio
  // or bar. Display only: the rows and their statistics are the same. Null when the selection does not filter this question.
  const ownClasses = (a) => {
    if (!a || !selOn()) return null;
    const key = fkeyOf(a),
      vals = (K.sel.compute().cons || []).filter(([k]) => k === key).flatMap(([, v]) => v);
    // a set chosen on a module's own control (a part of the cell drawing) is the selection's too
    if (a.kind === 'protein_sets') K.sel.ownSets(a.id).sets.forEach((v) => vals.push(v));
    return vals.length ? new Set(vals) : null;
  };
  const lcFirst = (t) => (/^[A-Z][a-z]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);
  // what the other rows are when the selection filters the question's own attribute: its other classes, of the same proteins
  const otherRows = (a, whole) =>
    `Other ${esc(lcFirst(a.title))} ${
      whole ? 'in the whole dataset' : `of the selected ${esc(a.kind === 'protein_sets' ? setUnit(a.id) : W.marks)}`
    }`;
  // against other marks: each row's two shares, and how strongly it differs (the CI bound nearer 1, on a log scale)
  const share1 = (r) => (r.a + r.b ? r.a / (r.a + r.b) : 0),
    share2 = (r) => (r.c + r.d ? r.c / (r.c + r.d) : 0);
  const pcS = (v) => (v < 0.1 ? (100 * v).toFixed(1) : (100 * v).toFixed(0)) + '%';
  // the share in each group beside an odds ratio ("22.8% vs 14.6%"): the two proportions the odds ratio compares
  const pcD = (v) => (100 * v).toFixed(v > 0 && v < 0.01 ? 2 : 1) + '%';
  // a protein set's fold is the share of the marked proteins in the set over the share of all proteins in it (the
  // hypergeometric test), so its pair is those two shares, not the share of the unmarked proteins
  const isSetRow = (r) => SETS(r.analysis) && r.method === 'enricher';
  const share2Of = (r) => (isSetRow(r) ? (r.a + r.c) / (r.a + r.b + r.c + r.d) : share2(r));
  // (a set row's shares are its column "in term" and the rate in its head: no pair beside the fold)
  const sharePair = (r) =>
    r && r.a != null && r.a + r.b > 0 && r.c + r.d > 0 && !isSetRow(r)
      ? `${pcD(share1(r))} vs ${pcD(share2Of(r))}`
      : '';
  // the pooled fold under the odds ratio of a test within each protein
  const foldSpan = (r) =>
    r.pooled != null && r.eff != null && !r.vs ? `<span class="sh">fold ${fx(r.pooled)}</span>` : '';
  const shareSpan = (r) =>
    sharePair(r) && !r.vs
      ? `<span class="sh" title="${
          isSetRow(r)
            ? `Share of the ${esc(W.marked)} proteins in the set vs share of all proteins in it; the fold is their ratio`
            : `Share in the selection vs the others, crude (not adjusted for the protein); the odds ratio is ${
                r.method === 'mantel_haenszel' ? 'within-protein' : 'the one tested'
              }`
        }">${sharePair(r)}</span>`
      : '';
  // a protein set's marked proteins in the term over the term's size ("13 of 15 (87%)"), and the rate over all of them
  // (the head's "overall 28%"); k / M of the term, n / N of the background, so the fold is their ratio
  const termCount = (r) => `${int(r.a)} of ${int(r.a + r.c)} (${pcS(r.a + r.c ? r.a / (r.a + r.c) : 0)})`;
  const overallRate = (rows) => {
    const ok = (x) => x.a != null && x.a + x.b + x.c + x.d > 0,
      r = rows.find((x) => ok(x) && x.a > 0) || rows.find(ok);
    return r ? pcS((r.a + r.b) / (r.a + r.b + r.c + r.d)) : '';
  };
  K.termCount = termCount;
  K.overallRate = overallRate;
  K.sharePair = sharePair;
  // the interval drawn around a row's value: its test's, only where the value shown is that test's effect
  const ciOf = (r) => (r.lo != null && r.hi != null && valOf(r) === r.eff ? [r.lo, r.hi] : null);
  // beneath a row's number: beside a fold, the test it rests on (the odds ratio, its interval and q); beside the odds
  // ratio of a test within each protein, its interval, the pooled fold and q
  const testLine = (r) => {
    const t = r;
    if (r.descriptive) return 'shown, not tested';
    if (t.eff == null || t.p === null) return 'not tested (too few)';
    const ci = t.lo != null && t.hi != null ? ` (${fxn(t.lo)}–${fxn(t.hi)})` : '';
    if (r.pooled != null)
      return `${ci ? `95% CI ${ci.trim().slice(1, -1)} · ` : ''}fold ${fx(r.pooled)} · q ${fq(t.q)}`;
    const or = valOf(r) !== t.eff ? `OR ${fxn(t.eff)}${ci} · ` : '';
    return `${or}q ${fq(t.q)}`;
  };
  // the estimate within abundance deciles of a protein set's row, in words, for a hover; '' where there is none
  const estLine = (r) => {
    const e = r.est;
    if (!e || r.selection) return '';
    const ci = e.lo != null && e.hi != null ? ` (${fxn(e.lo)}–${fxn(e.hi)})` : '';
    return `${cap(EST_TEST)}: odds ratio ${fxn(e.eff)}${ci}, q ${fq(e.q)}`;
  };
  // a protein set's reading, the one place every view takes it from (a row of the site, a selection's retest, a cell of
  // the Compare page's file): the effect is the hypergeometric fold, with that row's q and direction. Not adjusted for
  // protein abundance (adjusted: false); `est` is the test within abundance deciles where the site ran it, an estimate
  // for the hover. Nothing is adjusted in the browser: a selection's retest has no est
  const readingOf = (r) =>
    r && {
      effect: r.eff == null ? null : valOf(r),
      measure: 'fold enrichment',
      q: r.q,
      dir: r.dir,
      lo: null,
      hi: null,
      fold: r.fold ?? null,
      adjusted: false,
      test: testName(r.analysis, 'enricher'),
      est: r.est && !r.selection ? { or: r.est.eff, lo: r.est.lo, hi: r.est.hi, q: r.est.q, test: EST_TEST } : null,
    };
  K.readingOf = readingOf;
  K.setReading = (aid, category, rows) =>
    readingOf((rows || D.rows).find((x) => x.analysis === aid && x.category === category && x.method === 'enricher'));
  K.estLine = estLine;
  K.ceilingLine = (a, rows) => ceilingLine(a, rows); // the one sentence a set question with a ceiling shows (kit-interactions.js)
  K.SET_NOTE = SET_NOTE;
  // a vertical line of an export from y0 to y1 with the stretches under a text left out (gaps: [x0, x1, y0, y1] boxes), so
  // no text is crossed by a line whatever draws its halo
  const vLine = (x, y0, y1, gaps, attrs) => {
    const cuts = gaps.filter((g) => x >= g[0] && x <= g[1] && g[3] > y0 && g[2] < y1).sort((a, b) => a[2] - b[2]);
    let out = '',
      from = y0;
    for (const g of cuts) {
      if (g[2] > from) out += `<line x1="${x}" x2="${x}" y1="${from}" y2="${g[2]}" ${attrs}/>`;
      from = Math.max(from, g[3]);
    }
    if (from < y1) out += `<line x1="${x}" x2="${x}" y1="${from}" y2="${y1}" ${attrs}/>`;
    return out;
  };
  // the counts behind a row's fold, for its hover
  const countLine = (r) => {
    if (r.a == null || !(r.a + r.b > 0)) return '';
    if (SETS(r.analysis) && r.method === 'enricher')
      return `${W.marked} ${setUnit(r.analysis)} in term: ${termCount(r)}; overall ${pcS((r.a + r.b) / (r.a + r.b + r.c + r.d))}`;
    return (
      `${int(r.a)} of ${int(r.a + r.b)} ${W.marks} (${pcD(share1(r))}) vs ${int(r.c)} of ${int(r.c + r.d)} ` +
      `${r.vs ? vsName() : 'other ' + W.residues} (${pcD(share2(r))})`
    );
  };
  K.testLine = testLine;
  K.countLine = countLine;
  K.valOf = valOf;
  K.foldOf = foldOf;
  const strength = (r) =>
    r.dir === 'more' ? Math.log(r.lo ?? r.eff) : r.dir === 'less' ? -Math.log(r.hi ?? r.eff) : 0;
  const enough = (r) => r.a + r.c >= 10;
  const vsName = () => (S.vs === 'cmp' ? `the sites of ${cmpName()}` : `the other ${W.marks}`);
  const cmpName = () => {
    const x = (K.sel.savedList() || []).find((y) => (y.hash.split('?')[1] || '') === S.cmp);
    if (x) return `“${x.name}”`;
    const st = K.sel.stateOfHash('?' + S.cmp);
    return `“${
      [st.q, ...Object.entries(st.f).map(([k, v]) => k.split(':')[1] + ': ' + v.join(', '))]
        .filter(Boolean)
        .join(' · ') || 'everything'
    }”`;
  };
  // what the selection does, in one clause (the bar, a figure's subtitle, Copy link): follows the Test and Compared with settings
  // short: for the bar, which has the whole of it on hover
  K.selEffect = (short) =>
    vsOn()
      ? `Compared with ${S.vs === 'cmp' ? 'the sites of ' + cmpName() : 'the other ' + W.marks}.`
      : selOn() && K.sel.data() && !selTestable()
        ? 'Not tested.'
        : S.m === 'fisher'
          ? `Tested against all other ${W.residues}.`
          : S.m === 'study'
            ? `Tested against ${W.marks} from the same studies or databases.`
            : `Tested ${short ? 'vs' : 'against'} other ${W.residues}${short ? '' : ' of these proteins'}.`;
  const selTestable = () => !selOn() || (K.sel.data() && K.sel.testable() && K.sel.nMarks() > 0);
  // which rows a tile shows: up to 7, the classes that differ most first (a few of those less often, if any), then
  // significant ones within 1.1×; none, unknown and other classes are left to the full figure

  // a card's order: by effect (the default) or by evidence (order: q), for sets where a small set reaches the largest
  // fold when every member is marked
  // a card holds a question as its own, as one row of its rows_from, or as one of its views
  const cardHas = (c, aid) =>
    c.analysis === aid || (c.rows_from || []).includes(aid) || (c.views || []).some((v) => v.analysis === aid);
  const cardOf = (aid) => allCards().find((c) => c.analysis === aid) || {};
  // the classes an Overview card lists for a question (card.classes): the protein page lists a protein's own among them
  const branchClasses = (aid) => allCards().find((c) => c.analysis === aid && c.classes)?.classes || null;
  // a row's evidence: its reading's q (a set's test within abundance deciles where it has one)
  const qOf = (r) => r.q ?? 1;
  const byOrder = (card) =>
    card.order === 'q'
      ? (x, y) => qOf(x) - qOf(y) || valOf(y) - valOf(x)
      : (x, y) => valOf(y) - valOf(x) || qOf(x) - qOf(y); // equal folds: the stronger evidence first
  // website.reading: what is ranked. A protein set under min_set proteins, or one whose every member is marked (its fold
  // is then at the ceiling, N over the marked, and ties every other such set), is shown on its question's page but not
  // ranked on a tile
  const READ = { min_maps: 2, min_group: 20, min_set: 30, ...(D.reading || {}) };
  K.READ = READ;
  const rankable = (r) =>
    !SETS(r.analysis) || r.method !== 'enricher' || r.vs || (r.a + r.c >= READ.min_set && r.c > 0);
  K.rankable = rankable;
  function pick(rows, max, card = {}) {
    const vs = rows.some((r) => r.vs);
    // against other marks: the classes with most evidence first (the CI bound nearer 1), with at least 10 marks
    const c = rows.filter((r) => r.eff != null && !EXCL.test(r.label) && (!vs || enough(r)) && rankable(r));
    const up = c.filter((r) => r.dir === 'more').sort(vs ? (x, y) => strength(y) - strength(x) : byOrder(card)),
      dn = c
        .filter((r) => r.dir === 'less')
        .sort(
          vs
            ? (x, y) => strength(y) - strength(x)
            : card.order === 'q'
              ? byOrder(card)
              : (x, y) => valOf(x) - valOf(y) || qOf(x) - qOf(y)
        );
    const same = c
      .filter((r) => r.dir === 'same')
      .sort((x, y) => Math.abs(Math.log(valOf(y))) - Math.abs(Math.log(valOf(x))));
    // a selection of whole proteins against the other marks is shown, not tested: the classes whose shares differ most
    if (vs && c.length && c.every((r) => r.why === 'between')) {
      const gap = (r) => Math.abs(Math.log((share1(r) + 1e-3) / (share2(r) + 1e-3)));
      const shown = c.slice().sort((x, y) => gap(y) - gap(x));
      return {
        shown: shown.slice(0, max),
        more: Math.max(0, shown.length - max),
        left: shown.slice(max).map((r) => r.category),
      };
    }
    const nUp = Math.min(up.length, dn.length ? max - 2 : max),
      nDn = Math.min(dn.length, max - nUp, up.length ? 2 : max);
    const shown = [...up.slice(0, nUp), ...dn.slice(0, nDn)];
    if (card.order === 'q') shown.sort((x, y) => valOf(y) - valOf(x)); // chosen by evidence, drawn like the other tiles: the largest value first
    shown.push(...same.slice(0, Math.max(0, max - shown.length)));
    // the classes that differ but are not shown (and those not ranked): "+N more", which the question outlines when opened from it
    const unranked = rows.filter(
      (r) => r.eff != null && !rankable(r) && (r.dir === 'more' || r.dir === 'less') && !EXCL.test(r.label)
    );
    const left = [...up, ...dn, ...same, ...unranked].filter((r) => !shown.includes(r)).map((r) => r.category);
    return { shown, more: left.length, left };
  }
  // a class row selects its marks (or the marks on its proteins), the same as the search term of its class: the
  // click is the filter chip's, on the Overview as on a question's page; Enter selects (the role="button" keys)
  const pickAttrs = (r) => {
    const a = A[r.analysis];
    return a
      ? ` data-f="${esc(fkeyOf(a))}" data-v="${esc(r.category)}" role="button" ` +
          `tabindex="0" title="Click to select the ${esc(W.marks)} ${
            SETS(r.analysis) ? 'on proteins in' : 'in'
          } ${esc(r.label)}${r.similar ? '. Also, with the same proteins: ' + esc(r.similar.join('; ')) : ''}"`
      : '';
  };
  // against other marks: each class as two shares on one axis, the selection's (filled) and the others' (hollow)
  function shareRows(rows, cls = 'trow') {
    const top = Math.max(0.05, ...rows.flatMap((r) => [share1(r), share2(r)]));
    const scale = [0.1, 0.25, 0.5, 1].find((v) => v >= top) || 1,
      X = (v) => (Math.min(v / scale, 1) * 100).toFixed(2) + '%';
    return (
      rows
        .map(
          (r) =>
            `<div class="${cls} share pick" data-r="${reg(r)}"${pickAttrs(r)}><span class="lab">${esc(r.label)}</span>` +
            (`<svg aria-hidden="true"><line class="track" x1="0" x2="100%" y1="50%" y2="50%"/><line class="whisker ${r.dir}" x1="${X(share2(r))}" x2="${X(share1(r))}" y1="50%" ` +
              `y2="50%"/>`) +
            (`<circle class="dot other" cx="${X(share2(r))}" cy="50%" r="4"/><circle class="dot sel ${r.dir}" cx="${X(share1(r))}" cy="50%" ` +
              `r="4.6"/></svg>`) +
            (`<span class="val ${r.dir}">${pcS(share1(r))} <span class="muted">· ${pcS(share2(r))}</span><span class="vh">` +
              ` of your selection vs ${pcS(share2(r))} of ${esc(vsName())}</span></span></div>`)
        )
        .join('') +
      (`<div class="taxis share-axis"><span></span><span class="one-lab" style="--x:100%">${pcS(scale)}</span><span>` +
        `</span></div>`)
    );
  }
  // a tile's rows on one log2 axis: dashed lines at each doubling, a solid line at 1×; with a selection, a tick at the
  // whole dataset's value (the tile's SVG export draws the same, tileSvg)
  function tileScale(rows) {
    const l2 = (v) => Math.log2(Math.max(v, 1e-3));
    const vals = rows.flatMap((r) =>
      [valOf(r), ...(ciOf(r) || []), r.ref ? valOf(r.ref) : null].filter((v) => v != null && v > 0)
    );
    const lo = Math.min(-1, Math.max(-4, Math.floor(Math.min(...vals.map(l2))))),
      hi = Math.max(1, Math.min(6, Math.ceil(Math.max(...vals.map(l2)))));
    const grid = [];
    for (let k = lo; k <= hi; k++) grid.push(k);
    return { X: (v) => (Math.min(Math.max(l2(v), lo), hi) - lo) / (hi - lo), grid };
  }
  // the end labels of every forest mini-chart: which way is less and which more (the axis is logarithmic)
  const LESS_MORE =
    '<div class="taxis taxis-cap" title="Logarithmic scale; the line is the 95% interval"><span></span><span class="lm"><span>‹ less</span><span>more ›</span></span><span></span></div>';
  K.LESS_MORE = LESS_MORE;
  function tileRows(rows) {
    if (!rows.length) return '';
    if (rows.some((r) => r.vs)) return shareRows(rows);
    const sc = tileScale(rows),
      X = (v) => (100 * sc.X(v)).toFixed(2) + '%';
    const grid = sc.grid.map(
      (k) => `<line class="${k === 0 ? 'one' : 'grid'}" x1="${X(2 ** k)}" x2="${X(2 ** k)}" y1="0" ` + `y2="100%"/>`
    );
    return (
      rows
        .map(
          (r) =>
            `<div class="trow pick" data-r="${reg(r)}"${pickAttrs(r)}><span class="lab" title="${esc(r.label)}">${esc(r.label)}</span><svg ` +
            `aria-hidden="true">${grid.join('')}` +
            (ciOf(r) ? `<line class="whisker ${r.dir}" x1="${X(r.lo)}" x2="${X(r.hi)}" y1="50%" ` + `y2="50%"/>` : '') +
            `<circle class="dot ${r.dir}" cx="${X(valOf(r))}" cy="50%" r="4.6"/>${
              r.ref ? `<line class="ref" x1="${X(valOf(r.ref))}" x2="${X(valOf(r.ref))}" y1="15%" ` + `y2="85%"/>` : ''
            }</svg><span class="val ${r.dir}">${fx(valOf(r))}${shareSpan(r)}</span></div>`
        )
        .join('') +
      `<div class="taxis"><span></span><span class="one-lab" style="--x:${X(1)}">1×</span><span></span></div>` +
      LESS_MORE
    );
  }
  // what a tile shows, for the tile and its exports
  // a selection loaded but too small to test: the tiles read the whole dataset
  const smallSel = () => selOn() && !vsOn() && !!K.sel.data() && !(K.sel.testable() && K.sel.nMarks() > 0);
  K.smallSel = smallSel;
  // the line a figure or table of a selection too small to test carries: the page's own words (the banner above the Overview)
  const smallText = () =>
    `Too few to test (minimum ${K.sel.MIN.proteins} proteins, ${K.sel.MIN.marks} ${W.marks}); whole dataset shown.`;
  K.smallText = smallText;
  // a card of rows_from: the first row of each of its questions, one row per question, named by the question
  function groupState(card) {
    const parts = card.rows_from.filter((id) => A[id]).map((id) => ({ id, st: tileState({ analysis: id, rows: 1 }) }));
    const shown = parts
      .filter((p) => p.st.shown.length)
      .map((p) => ({ ...p.st.shown[0], glabel: card.labels?.[p.id] || FR.short?.[p.id] || A[p.id].title }));
    return {
      a: A[card.analysis],
      rows: parts.flatMap((p) => p.st.rows),
      shown,
      more: 0,
      left: [],
      whole: null,
      made: false,
      foot: '',
    };
  }
  // a card with classes: the rows of exactly those classes (of the question's own rows), in the usual order; a class
  // without a row is not drawn
  function pickListed(rows, card) {
    const want = new Set(card.classes);
    return {
      shown: rows.filter((r) => r.eff != null && want.has(r.category)).sort(byOrder(card)),
      more: 0,
      left: [],
    };
  }
  // topTerms begin
  // a card with `top`: its strongest specific terms. Rows that pass the card's thresholds (q, fold, term size a + c),
  // the larger fold first (rank: fold; otherwise the smaller q first), ties by q then p, each skipped when it is an
  // ancestor or a descendant of one already picked, up to `n`; each with the first of `classes` that is the term or one
  // of its ancestors
  const topTerms = (rows, parents, classes, cfg, val) => {
    const up = {},
      above = (t) => {
        if (up[t]) return up[t];
        const out = (up[t] = new Set());
        (parents[t] || []).forEach((p) => {
          out.add(p);
          above(p).forEach((x) => out.add(x));
        });
        return out;
      },
      big = (r) => r.a + r.c,
      ok = rows.filter(
        (r) => r.q != null && r.q <= cfg.q && val(r) >= cfg.fold && big(r) >= cfg.min_genes && big(r) <= cfg.max_genes
      ),
      picked = [];
    ok.sort(
      cfg.rank === 'fold'
        ? (x, y) => val(y) - val(x) || x.q - y.q || (x.p ?? 1) - (y.p ?? 1)
        : (x, y) => x.q - y.q || (x.p ?? 1) - (y.p ?? 1) || val(y) - val(x)
    );
    for (const r of ok) {
      if (picked.length >= (cfg.n ?? Infinity)) break;
      if (
        cfg.distinct_lineage !== false &&
        picked.some((x) => above(r.category).has(x.category) || above(x.category).has(r.category))
      )
        continue;
      picked.push(r);
    }
    return picked.map((r) => ({
      row: r,
      cls: classes.find((c) => c === r.category || above(r.category).has(c)) || '',
    }));
  };
  // topTerms end
  K.topTerms = topTerms;
  // the view a card with `top` and `classes` draws: its strongest terms (the default) or its classes; a comparison with
  // other marks has no term sizes, so it draws the classes
  const TV = {};
  const tileView = (card) =>
    card.top && card.classes && !vsOn() && TV[card.analysis] !== 'classes' ? 'top' : 'classes';
  const pickTop = (rows, card) => {
    const a = A[card.analysis],
      labels = a.labels || {};
    return {
      shown: topTerms(rows, a.parents || {}, card.classes, card.top, valOf).map(({ row, cls }) => {
        // the class word is left out when the term's own name has it ("liver cancer", cancer)
        const name = cls ? labels[cls] || cls : '';
        return {
          ...row,
          tag: [
            name && !String(row.label).toLowerCase().includes(name.toLowerCase()) ? name : '',
            row.q != null ? `q ${fq(row.q)}` : '',
            row.a != null ? `n ${int(row.a)}` : '',
          ]
            .filter(Boolean)
            .join(' · '),
        };
      }),
      more: 0,
      left: [],
    };
  };
  K.clicks.push([
    '[data-tview]',
    (el) => {
      TV[el.closest('[data-tile]').dataset.tile] = el.dataset.tview;
      K.render();
    },
  ]);
  const tviewHtml = (card) =>
    card.top && card.classes
      ? `<div class="tview seg" role="group" aria-label="${esc(tileTitle(card))}: view">${[
          ['top', 'Strongest terms'],
          ['classes', 'Classes'],
        ]
          .map(
            ([v, t]) => `<button type="button" data-tview="${v}" aria-pressed="${tileView(card) === v}">${t}</button>`
          )
          .join('')}</div>`
      : '';
  function tileState(card) {
    if (card.rows_from) return groupState(card);
    const a = A[card.analysis],
      max = card.rows || OV.rows || 5,
      top = tileView(card) === 'top' && card.top;
    const choose = (rs) => (top ? pickTop(rs, card) : card.classes ? pickListed(rs, card) : pick(rs, max, card));
    const rows = collapseSimilar(a, smallSel() ? rowsFor(a, S.m) : withRef(a, rowsOf(a, S.m), S.m));
    let { shown, more, left } = choose(rows);
    const whole = selOn() && !vsOn() && !smallSel() ? rowsFor(a, S.m) : null;
    // the strongest terms of a selection are those of its own retested rows (a ring marks the whole dataset's value); a
    // selection shown, not tested, has no q, so the whole dataset's rows stand in
    // (a row of a selection that is its own class, or that holds every selected protein, is only shown: it has no q)
    const tested = rows.some((r) => !r.descriptive);
    if (top && whole) {
      const by = Object.fromEntries(whole.map((r) => [r.category, r]));
      shown = tested ? shown.map((r) => ({ ...r, ref: by[r.category] })) : choose(whole).shown;
    }
    // shown, not tested: the whole dataset's rows stand in, except for a selection of whole proteins against the other
    // marks, whose shares are drawn (the retest ran; it is only not tested)
    const made = selOn() && rows.some((r) => r.descriptive && r.why !== 'between') && !(top && tested);
    // a selection keeps the rows the tile has without one: the same classes, each tested again (the whole dataset's value
    // a ring); a class the selection does not hold is a faint row without a value; a selection made with this question is
    // not tested again, so its tile shows the whole dataset's rows
    if (whole && !top) {
      const base = choose(whole),
        by = Object.fromEntries(rows.filter((r) => !r.descriptive).map((r) => [r.category, r]));
      shown = base.shown.map((w) =>
        made
          ? w
          : by[w.category] || {
              analysis: w.analysis,
              category: w.category,
              label: w.label,
              eff: null,
              dir: 'ns',
              absent: true,
              ref: w,
            }
      );
      more = base.more;
      left = base.left;
    }
    const foot =
      made || rows.some((r) => r.why === 'between')
        ? whyShown(a, rows)
        : shown.length || !vsOn()
          ? top
            ? summaryLine(shown, card.summary, { ...card, tops: true })
            : summaryLine(rows, card.summary, card)
          : '';
    return { a, rows, shown, more, left, whole, made, foot };
  }
  // a question's title on its tile, and in the sidebar: one name from the site file
  // the questions the Test switch changes: where the marks lie, not the protein-class questions (one test each)
  const tileTitle = (c) => c.title || FR.short?.[c.analysis] || A[c.analysis]?.title || '';
  K.tileTitle = tileTitle;
  // where a question's tile leads: its question page, or, for a question about one protein's own facts asked of a selection
  // that is that one protein, the section of that protein's page that holds them
  const tileHref = (id) => {
    const ids = K.sel?.proteinIds?.(),
      fold = ids?.size === 1 ? K.proteinHome?.(id) : '';
    return fold
      ? link('protein', D.proteins[[...ids][0]][0], { open: fold })
      : K.questionHome?.(id) || link('overview', id);
  };
  const detailsLink = (id) =>
    `<a class="tdetails" href="${esc(tileHref(id))}" title="Open the question: ` +
    `every class, the tests and the downloads">${K.ACT.details} ›</a>`;
  K.detailsLink = detailsLink;
  function tile(card) {
    if (A[card.analysis].tile) return A[card.analysis].tile(card); // a question a module draws (kit-counts.js)
    const own = K.questions[card.analysis]?.tile?.(card); // or draws the tile of (kit-cell.js, kit-values.js)
    if (own != null) return own;
    const { a, rows, shown, more, left, made, foot } = tileState(card);
    const top = card.top && tileView(card) === 'top';
    // its downloads, in a menu that opens on a tap: the tile as a figure (PDF, SVG, PNG), the question's rows (TSV), its Method
    const title = tileTitle(card);
    // kit-tile.js (K.tilekit) draws the tile's rows and downloads; without it the tile has its title and rows' text only
    const exp = !K.tilekit
      ? ''
      : K.tilekit
          .dlMenu(title, ['pdf', 'svg', 'png', 'tsv'], 'texp', a.id)
          .replace(/data-texp="(\w+)"/g, `data-texp="$1" ` + `data-aid="${esc(a.id)}"`);
    const fr = K.tilekit && !shown.some((r) => r.vs) && shown.length;
    const ownSel = ownClasses(a),
      // a single-row tile with controls draws them as rows of one small table on the row's axis; its sentence and row
      // label would only repeat the title
      side = fr && !made && shown.length === 1 && !shown[0].absent ? besideOf(card, shown) : [],
      ms0 = fr
        ? shown.map((r) => {
            const grp = card.rows_from ? A[r.analysis] : null,
              mine = !grp && !!ownSel?.has(r.category),
              fails = mine || r.absent ? [] : controlFails(grp || a, r.category);
            // a row of a rows_from card opens its own question
            return {
              ...frModel(grp || a, r),
              mine,
              fails,
              badge: fails.map(failText).join('; '),
              ...(grp ? { go: grp.id } : {}),
            };
          })
        : [],
      ms = side.length
        ? [
            { ...ms0[0], label: selOn() ? 'Selection' : 'All data', lead: true },
            ...side.map(({ b, other, r }) => ({
              ...frModel(other, r),
              label: b.label,
              n: null,
              go: other.id,
              fails: [],
              badge: '',
            })),
          ]
        : ms0,
      ax = fr ? K.tilekit.axisOf(K.tilekit.valsOf(ms)) : null;
    const ans =
      fr && !made && !card.rows_from && !top && shown.length > 1 ? K.tilekit.answerOf(ms, SETS(a.id), title, true) : '';
    return (
      `<article class="tile" id="tile-${esc(a.id)}" data-tile="${esc(a.id)}"${card.rows_from ? ' data-group' : ' tabindex="0"'}><header><h3>${srcAbbr(title)}</h3>${card.rows_from ? '' : detailsLink(a.id)}</header>` +
      tviewHtml(card) +
      (ans ? `<p class="tans">${ans}</p>` : '') +
      (shown.length
        ? `<div class="trows${fr ? ' fr-rows' : ''}">${
            fr
              ? ms
                  .map(
                    (x, i) =>
                      K.tilekit.rowHtml(
                        x,
                        ax,
                        x.go
                          ? ' role="button" tabindex="0" aria-haspopup="dialog"'
                          : x.absent
                            ? ` title="${esc(x.label)}: none in ` + `this selection"`
                            : x.mine
                              ? ` data-r="${reg(shown[i])}"${pickAttrs(shown[i]).replace(
                                  / title="[^"]*"/,
                                  ` title="Click ` + `to take ${esc(x.label)} out of the selection"`
                                )}`
                              : ` data-r="${reg(shown[i])}"${pickAttrs(shown[i]).replace(/ title="[^"]*"/, '')} aria-haspopup="dialog"`
                      ) + (x.fails.length ? `<div class="ctl-fail">${failBadges(a.id, x.fails)}</div>` : '')
                  )
                  .join('') + K.tilekit.axisHtml(ax)
              : tileRows(shown)
          }</div>`
        : made
          ? ''
          : `<p class="muted ` + `tnone">${noneDiffers(rows)}</p>`) +
      (OV.statistic_label !== false && !vsOn() && shown.length && rows.some((r) => r.eff != null)
        ? ownSel && fr
          ? `<p class="tstat">${otherRows(a, made)}</p>`
          : `<p class="tstat"${SETS(a.id) ? ' data-setnote' : ''}>${
              shown.every((r) => r.absent || r.shown != null)
                ? gloss('fold', 'Fold')
                : gloss('odds ratio', 'Odds ratio')
            } ${esc(baseline(a, vsMethod(S.m)))}</p>`
        : '') +
      (fr && ms.some((x) => x.wv != null) ? '<p class="tkey">Dashed ring: the whole dataset.</p>' : '') +
      (side.length ? '' : besideLine(card, shown)) +
      (made
        ? `<p class="tfoot"><b>Whole dataset.</b> ${foot}</p>`
        : fr || (!shown.length && !vsOn())
          ? '' // a tile with no row says so once ("None differs"), not again as its summary
          : foot
            ? `<p class="tfoot">${foot}</p>`
            : '') +
      `<div class="tact">${exp}${
        more
          ? `<a class="tmore" href="${esc(link('overview', a.id))}" data-more="${esc(JSON.stringify(left))}" title="Open ` +
            `the question at the ${more} not shown here">+${more} more ›</a>`
          : ''
      }</div></article>`
    );
  }
  // the Overview tile's rows (K.tilekit, the same row model and axis) for a given list of one question's rows: a protein's
  // own sets on the protein page; each row's class marks it as one the protein is in
  function rowsTile(a, rows, cls = '') {
    if (!K.tilekit || !rows.length) return '';
    const ms = rows.map((r) => frModel(a, r)),
      ax = K.tilekit.axisOf(K.tilekit.valsOf(ms));
    return `<div class="trows fr-rows">${ms
      .map((x, i) =>
        K.tilekit.rowHtml(
          x,
          ax,
          ` data-r="${reg(rows[i])}"${pickAttrs(rows[i]).replace(/ title="[^"]*"/, '')} aria-haspopup="dialog"`,
          cls
        )
      )
      .join('')}${K.tilekit.axisHtml(ax)}</div>`;
  }
  K.rowsTile = rowsTile;
  // an Overview card's beside: {analysis, label}, or a list of them: another question's result for the tile's first class
  // (not a 'Not ...' one), a line each (a control asked another way, or the same pair from one source), in the
  // statistic and method the tile shows, retested on a selection as every question is
  // the controls of a tile's first class: [{ b, other, r }], the other question's row for the same class
  function besideOf(card, shown) {
    const bs = !card.beside ? [] : Array.isArray(card.beside) ? card.beside : [card.beside];
    const first = shown.find((x) => !EXCL.test(x.label || '')) || shown[0];
    if (!first || first.absent) return [];
    return bs
      .map((b) => {
        const other = A[b.analysis];
        const r = other && (rowsOf(other, S.m) || []).find((x) => x.category === first.category);
        return r && r.eff != null ? { b, other, r } : null;
      })
      .filter(Boolean);
  }
  // a line each, for a tile with several rows (a single-row tile draws them as rows: see tile()); the value only, its
  // q in the hover
  function besideLine(card, shown) {
    return besideOf(card, shown)
      .map(
        ({ b, other, r }) =>
          `<p class="tbeside"><a href="${esc(link('overview', other.id))}">${esc(b.label)}</a>: ` +
          `<span class="nw" title="${esc(testLine(r))}">${esc(fx(valOf(r)))}</span></p>`
      )
      .join('');
  }
  // a tile row as the cards' rows read it: the short row label (website.front.row_labels), the interval, q, n and the whole dataset's ring
  // a row significant by its test but under 1.1x in the fold the page reads ('same'): why the two disagree, for its hover
  const sameWhy = (r) => {
    const t = r,
      q = t.q;
    if (r.dir !== 'same' || q == null || q > PADJ || t.eff == null) return '';
    const big = t.eff >= MIN_EFFECT || t.eff <= 1 / MIN_EFFECT;
    if (!big) return '';
    const head = `${effName(t)} ${fxn(t.eff)} at q ${fq(q)}, but the fold is ${fx(valOf(r))}, under the 1.1× needed for a difference`;
    if (SETS(r.analysis) && r.a != null && r.a + r.b + r.c + r.d > 0) {
      const n = r.a + r.b,
        N = n + r.c + r.d;
      return (
        `${head}: the fold is against the whole background, and ${int(n)} of its ${int(N)} proteins ` +
        `(${pcD(n / N)}) are ${W.marked}, so it stays near 1×. The odds ratio compares with the other proteins only`
      );
    }
    return sharePair(r)
      ? `${head}: the shares (${sharePair(r)}) are close, and the odds ratio overstates the difference when a class is common in both groups`
      : head;
  };
  K.sameWhy = sameWhy;
  // what a row's popover says: the name, the number shown, each test in full, the counts, and what its actions open
  const popOf = (a, r) => ({
    name: r.glabel || FR.row_labels?.[a.id]?.[r.category] || r.label,
    value: fx(valOf(r)),
    measure: !SETS(a.id) && valOf(r) === r.eff ? 'odds ratio' : 'fold',
    tests: [
      ...(SETS(a.id) ? [`Test: ${testName(a.id, 'enricher')}`, testLine(r), estLine(r)] : [testLine(r)]),
      sameWhy(r),
    ].filter(Boolean),
    counts: countLine(r),
    n: r.a != null ? int(r.a) : '',
    aid: a.id,
    cat: r.category,
    f: A[r.analysis || a.id] ? fkeyOf(a) : '',
    noun: SETS(a.id) ? 'proteins' : W.marks,
    ov: SETS(a.id) && K.overlapHas?.(a.id, r.category) ? `s:${a.id}:${r.category}` : '',
    and: K.sel?.andOk?.(a.id, r.category) || false, // a protein-set class that would narrow the selection (AND)
  });
  const frModel = (a, r) => ({
    label: r.glabel || FR.row_labels?.[a.id]?.[r.category] || r.label,
    tag: r.tag || '',
    v: r.absent ? null : valOf(r),
    lo: ciOf(r),
    sub: r.absent ? '' : testLine(r).replace(/^(OR|95% CI) [^·]*· /, ''), // the interval is in the hover
    tip: r.absent ? '' : [countLine(r), testLine(r), sameWhy(r)].filter(Boolean).join('. '),
    pop: r.absent ? null : popOf(a, r),
    q: r.q,
    dir: r.absent ? 'ns' : r.dir,
    n: r.absent ? null : r.a,
    wv: r.ref ? valOf(r.ref) : null,
    desc: !!r.descriptive,
    absent: !!r.absent,
  });
  // "+N more ›": the question opens with the classes the tile left out outlined for a few seconds, the first in view
  let MORE = null;
  // term=<category> in the address does the same for one row, once per arrival; the chart it sits in stays open
  let termSeen = false;
  const CH = new Set(); // the questions whose chart (behind "Show the chart") is open
  K.paramsIn.push((p) => {
    S.term = p.get('term') || '';
    termSeen = false;
  });
  K.paramsOut.push((p) => {
    if (S.term && S.view === 'overview' && S.arg) p.set('term', S.term);
  });
  document.addEventListener(
    'toggle',
    (e) => {
      const id = e.target?.dataset?.chart;
      if (id) e.target.open ? CH.add(id) : CH.delete(id);
    },
    true
  );
  K.clicks.push([
    'a.tmore[data-more]',
    (el) => {
      try {
        MORE = {
          aid: el.closest('[data-tile]').dataset.tile,
          cats: new Set(JSON.parse(el.dataset.more)),
          until: Date.now() + 6000,
          scroll: true,
        };
      } catch (err) {
        MORE = null;
      }
    },
  ]);
  function moreMarks(a, rows) {
    if (S.term && !termSeen && S.arg === a.id && rows.some((r) => r.category === S.term)) {
      termSeen = true;
      MORE = { aid: a.id, cats: new Set([S.term]), until: Date.now() + 6000, scroll: true };
    }
    if (S.term && S.arg === a.id && rows.some((r) => r.category === S.term)) CH.add(a.id);
    if (!MORE || MORE.aid !== a.id || Date.now() > MORE.until) return null;
    CH.add(a.id);
    if (
      shownOf(a, rows).filter((r) => MORE.cats.has(r.category)).length <
      rows.filter((r) => MORE.cats.has(r.category)).length
    )
      S.all.add(a.id);
    if (MORE.scroll) {
      MORE.scroll = false;
      setTimeout(() => {
        const el = document.querySelector('.qrow.more-mark'),
          bar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--toolbar-h')) || 0;
        if (el)
          scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + scrollY - bar - 90), behavior: K.smooth() });
        setTimeout(
          () => document.querySelectorAll('.more-mark').forEach((x) => x.classList.remove('more-mark')),
          Math.max(0, MORE.until - Date.now())
        );
      }, 0);
    }
    return MORE.cats;
  }
  // ---- a tile row's popover: a click (Enter, a tap) on a row says what it is in full and offers its actions; Escape closes it ----
  let POP = null;
  const closePop = (focus) => {
    if (!POP) return;
    const { el, row } = POP;
    POP = null;
    el.remove();
    row.setAttribute('aria-expanded', 'false');
    if (focus) row.focus({ preventScroll: true });
  };
  function openPop(row) {
    let d;
    try {
      d = JSON.parse(row.dataset.pop);
    } catch (err) {
      return;
    }
    closePop();
    const el = document.createElement('div');
    el.className = 'rowpop';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', d.name);
    el.tabIndex = -1;
    const btn = (k, t) => `<button type="button" class="btn small" data-rp="${k}">${t}</button>`;
    el.innerHTML =
      `<button type="button" class="rp-x" data-rp="close" aria-label="Close">×</button><h4>${esc(d.name)}</h4>` +
      `<div><span class="rp-fold">${esc(d.value)}</span><span class="rp-n">${esc(d.measure)}</span>${
        d.n ? `<span class="rp-n">n = ${esc(d.n)} ${esc(d.noun)}</span>` : ''
      }</div>` +
      (d.counts ? `<p>${esc(d.counts)}</p>` : '') +
      d.tests.map((t) => `<p>${esc(t)}</p>`).join('') +
      (controlsOf(A[d.aid] || {}).length
        ? `<p class="rp-ctl"><a href="${esc(link('method', 'controls'))}">How this result is checked</a></p>`
        : '') +
      `<div class="rp-acts">${d.f ? btn('sel', d.and ? 'Add to selection (AND)' : `Show these ${esc(d.noun)}`) : ''}${
        d.ov ? btn('ov', 'Overlap with another set ›') : ''
      }${btn('open', K.ACT.details)}</div>`;
    document.body.append(el);
    const r = row.getBoundingClientRect(),
      h = el.offsetHeight,
      w = el.offsetWidth;
    el.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
    el.style.top = (r.bottom + h + 12 < innerHeight ? r.bottom + 6 : Math.max(8, r.top - h - 6)) + 'px';
    row.setAttribute('aria-expanded', 'true');
    POP = { el, row, d };
    el.querySelector('[data-rp]:not([data-rp="close"])')?.focus({ preventScroll: true });
  }
  document.addEventListener(
    'click',
    (e) => {
      const act = e.target.closest?.('[data-rp]');
      if (act && POP) {
        e.preventDefault();
        e.stopPropagation();
        const { d } = POP,
          k = act.dataset.rp;
        closePop(k === 'close');
        if (k === 'sel') {
          const b = document.createElement('button');
          b.hidden = true;
          b.dataset.f = d.f;
          b.dataset.v = d.cat;
          document.body.append(b);
          K.rememberScroll?.();
          b.click();
          b.remove();
          scrollTo(0, 0);
        } else if (k === 'ov') K.overlapOpen([d.ov]);
        else if (k === 'open') {
          MORE = { aid: d.aid, cats: new Set([d.cat]), until: Date.now() + 6000, scroll: true };
          go('overview', { arg: d.aid });
        }
        return;
      }
      const row = e.target.closest?.('.tile-row[data-pop]');
      if (row && !e.target.closest('a, button, .rowpop')) {
        e.preventDefault();
        e.stopPropagation();
        if (POP && POP.row === row) closePop(true);
        else openPop(row);
      } else if (POP && !e.target.closest('.rowpop')) closePop();
    },
    true
  );
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && POP) {
      e.stopPropagation();
      closePop(true);
    }
  });
  addEventListener('scroll', () => closePop(false), { passive: true });
  (K.afterRender ||= []).push(() => closePop(false));
  // a tile's downloads: the tile drawn as a figure (PDF, SVG, PNG), and its question's rows (TSV)
  K.clicks.push([
    '[data-texp]',
    (btn) => {
      const aid = btn.dataset.aid,
        card = allCards().find((c) => c.analysis === aid) || { analysis: aid },
        name = `${D.site.id}_${aid}_tile${
          SETS(aid) ? '' : '_' + (S.m === 'fisher' ? 'pooled' : 'within_protein')
        }${selOn() ? '_selection' : ''}`;
      exportFigure(
        btn.dataset.texp,
        () => tileFigure(card),
        name,
        btn,
        () => cardTsv(aid, S.m)
      );
    },
  ]);
  // the choice of baseline (other residues of the proteins, or the site's other marks, or a saved selection)
  const againstHtml = () =>
    `<p class="against"><span class="flabel">Compared with</span><span class="seg" ` +
    `role="group" aria-label="Compared with">` +
    (`<button type="button" data-vs="residues" aria-pressed="${S.vs === 'residues'}" title="This explorer’s own tests: ` +
      `the selected ${esc(W.marks)} against the other ${esc(W.residues)} of their proteins">other ${esc(W.residues)}</button>`) +
    (`<button type="button" data-vs="marks" aria-pressed="${S.vs === 'marks'}" title="What sets the selection ` +
      `apart: its ${esc(W.marks)} against the other ${esc(W.marks)} of this explorer">other ${esc(W.marks)}</button>`) +
    (S.vs === 'cmp' ? `<button type="button" data-vs="cmp" aria-pressed="true">${esc(cmpName())}</button>` : '') +
    (K.views.compare
      ? `<button type="button" class="linkish" data-go-compare title="Compare with a saved ` +
        `selection">a saved selection…</button>`
      : '') +
    `</span></p>` +
    (S.vs === 'cmp' ? `<p class="muted small">Exploratory: not adjusted for other selections tried.</p>` : '');
  function lead() {
    const keyP =
      `<p class="key"><span><i class="kd more"></i>more often</span><span><i class="kd less"></i>less ` +
      `often</span><span><i class="kd same"></i>about the same (within 1.1×)</span><span><i class="kd ns"></i>` +
      `<span>not significant (${gloss('q')} > ${PADJ})</span></span>${
        vsOn()
          ? `<span><i class="kd more"></i> your ` +
            `selection’s share, <i class="kd ns"></i> that of ${esc(vsName())}</span>`
          : ''
      }` +
      `<button class="chip-btn" type="button" id="how" aria-expanded="${S.how}">${S.how ? 'Hide details' : 'Show details'}</button></p>`;
    const howP = S.how
      ? `<p class="how-text">Each row is a class, drawn on a log scale (the solid line is 1×, no difference): the odds ratio within each protein, or the fold across all proteins. The line under it has the other number, the 95% interval and q. A row differs when q ≤ ${PADJ} and the fold or odds ratio is at least 1.1× the same way. ` +
        `Within each protein compares each ${esc(W.mark)} only with the other ${esc(W.residues)} of its own protein (Mantel–Haenszel odds ratio). ` +
        `Across all proteins pools the ${esc(W.residues)} of the ${esc(W.marked)} proteins (Fisher’s exact test). ${
          D.analyses.some((a) => a.kind === 'protein_sets')
            ? `Protein-set questions show the fold enrichment of ${esc(W.marked)} proteins in a set (one-sided hypergeometric test, not adjusted for protein abundance). `
            : ''
        }Hover or tap a row for its counts. <a href="${esc(link('help', 'h-read'))}">More in Help</a>.</p>`
      : '';
    const key = keyP + howP;
    const methods = vsOn() && K.sel.STUDY ? ['mantel_haenszel', 'fisher', 'study'] : ['mantel_haenszel', 'fisher'];
    const tools = `<span class="tools"><span class="flabel">Test:</span> <span class="seg" role="group" aria-label="Test">${methods
      .map(
        (m) =>
          `<button type="button" ` +
          `data-m="${m}" aria-pressed="${vsMethod(S.m) === m}"${
            m === 'mantel_haenszel' && noWithin()
              ? ' disabled title="No protein has marks on both sides: your selection takes whole proteins"'
              : ` title="${esc(BTN[m][1])}"`
          }>${esc(BTN[m][0])}</button>`
      )
      .join('')}</span></span>`;
    // one note beside the switch: which tiles it changes (the protein-set tiles do not follow it)
    const tnote = `<span class="tnote muted small">Applies to residue questions only.</span>`;
    // the marks the site shows and counts nowhere (kit-shown.js): the note says how many, beside how many are counted
    if (!selOn())
      return (
        `<div class="page-head"><h2>Key findings</h2>${tools}${tnote}</div>` +
        (K.shown?.note ? K.shown.note() : '') +
        key
      );
    const c = K.sel.compute(),
      n = (c.marks || []).length,
      np = c.proteins ? c.proteins.size : 0;
    // the marks are still coming: no count (it would read 0) and no verdict until they are in
    if (K.sel.loading?.())
      return `<div class="page-head"><h2>Your selection</h2></div><p class="sel-lead">${esc(K.sel.describe())} · ${esc(K.sel.loadingText())}</p>`;
    if (K.sel.data() && n === 0)
      return (
        `<div class="page-head"><h2>Your selection</h2></div>${K.tables.emptyState()}` +
        // an empty result says what the search takes, with the site's examples to try, and where the help is
        `<p class="note empty-help">The search takes a gene, an accession, a list of genes${
          (D.site.examples || []).some((e) => e.includes(':')) ? ' or a term such as key:value' : ''
        }.${
          (D.site.examples || []).length
            ? ` Try ${D.site.examples
                .slice(0, 4)
                .map((e) => `<button class="linkish ` + `mono" type="button" data-try="${esc(e)}">${esc(e)}</button>`)
                .join(', ')}.`
            : ''
        }${K.views.help ? ` <a href="#help/h-search">` + `How searching works</a>.` : ''}</p>`
      );
    const byP = K.sel.selectedCountByProtein ? K.sel.selectedCountByProtein() : {};
    const pills = Object.entries(byP)
      .sort((x, y) => y[1] - x[1])
      .slice(0, 30)
      .map(([pi, k]) => {
        const p = D.proteins[pi];
        return (
          `<a class="ppill" ` +
          `href="${esc(link('protein', p[0]))}" title="${esc(p[2])}: ${int(k)} of its ${int(p[4])} ${esc(W.marks)} selected">${esc(K.protName(pi))} <span>${int(k)}</span></a>`
        );
      })
      .join('');
    const against = againstHtml();
    const head =
      `<div class="page-head"><h2>Your selection</h2>${K.sel.testable() || vsOn() ? tools : ''}</div><p ` +
      `class="sel-lead">${esc(K.sel.describe())} · <b>${int(n)}</b> ${esc(n === 1 ? W.mark : W.marks)} on <b>${int(np)}</b> protein${np === 1 ? '' : 's'}</p>` +
      `<div class="ppills">${pills}${
        np > 30
          ? `<a href="${esc(link('proteins'))}" class="muted">+${int(np - 30)} more on ` + `the Proteins page</a>`
          : ''
      }</div>` +
      '';
    // the comparison choice and the legend share one row
    const row = `<div class="ctl-row">${against}${keyP}</div>${howP}`;
    if (vsOn()) return head + row + vsLead();
    // chosen by a feature of the residue: the other residues were not, so the baseline restates the choice for that
    // feature and any that goes with it
    const feats = K.sel.residueFeatures ? K.sel.residueFeatures() : [];
    const circ = feats.length
      ? `<p class="note sel-circ">Chosen by a feature of the residue (${esc(feats.join('; '))}). The other ` +
        `${esc(W.residues)} it is compared with were not chosen that way, so questions about the same or a related ` +
        `feature partly restate the choice. <button class="linkish" type="button" data-go-apart>Compare with the other ` +
        `${esc(W.marks)}</button> to ask what else sets these apart.</p>`
      : '';
    return (
      head +
      circ +
      (K.sel.loading?.()
        ? K.loading(K.sel.loadingText())
        : K.sel.testable()
          ? row
          : against + (smallSel() && S.view === 'overview' && !S.arg ? '' : tooFew()))
    );
  }
  const tooFew = () =>
    `<p class="note">Too few to test (minimum ${K.sel.MIN.proteins} proteins, ${K.sel.MIN.marks} ${esc(W.marks)}).</p>`;
  // log2 of the odds ratio or fold: the displayed value stays "2.0×" with an arrow for its direction; the table beside it
  // sorts by log2 (signed) or by strength (|log2|, either direction). Charts of ORs and folds use a log2 axis centered on 1×.
  K.l2 = (r) => {
    const v = r.eff ?? r.or;
    return v > 0 && Number.isFinite(v) ? Math.log2(v) : null;
  };
  K.l2fmt = (r) => {
    const v = K.l2(r);
    // an infinite odds ratio (every member marked) is read as 1e300 and printed '> 1,000': its log2 as '> +9.97'
    if ((r.eff ?? r.or) >= 1e299) return '> +' + Math.log2(1000).toFixed(2);
    return v == null ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(2);
  };
  K.dirArrow = (r) =>
    r.dir === 'more'
      ? '<span class="dirarrow more"><span aria-hidden="true">▲</span><span class="vh">more often </span></span> '
      : r.dir === 'less'
        ? '<span class="dirarrow less"><span aria-hidden="true">▼</span><span class="vh">less often </span></span> '
        : '';
  K.l2State = {};
  K.l2Table = (id, rows, o = {}) => {
    const st = (K.l2State[id] ||= { k: 'strength', desc: true }),
      L = (r) => K.l2(r);
    const val = {
      label: (r) => String(r.label || ''),
      l2: (r) => L(r) ?? -99,
      strength: (r) => Math.abs(L(r) ?? 0),
      q: (r) => r.q ?? 2,
    };
    const rs = rows
      .filter((r) => L(r) != null)
      .sort((a, b) => {
        const x = val[st.k](a),
          y = val[st.k](b),
          c = typeof x === 'number' ? x - y : x.localeCompare(y);
        return st.desc ? -c : c;
      });
    if (!rs.length) return '';
    const btn = (k, t, help) =>
      `<button type="button" class="btn small" data-l2sort="${esc(id)}|${k}" aria-pressed="${st.k === k}" title="${esc(help)}">${esc(t)}${
        st.k === k ? (st.desc ? ' ▾' : ' ▴') : ''
      }</button>`;
    const body = rs
      .slice(0, 100)
      .map(
        (r) =>
          `<tr><td class="wrapok">${esc(r.label)}${
            r.analysis && A[r.analysis] ? ` <span class="muted">` + `· ${esc(A[r.analysis].title)}</span>` : ''
          }</td><td class="num">${K.dirArrow(r)}${esc(o.fmt ? o.fmt(r) : fxn(r.eff ?? r.or) + '×')}</td><td ` +
          `class="num">${esc(K.l2fmt(r))}</td><td class="num">${fq(r.q)}</td></tr>`
      )
      .join('');
    return (
      `<details class="l2-fold" id="l2-${esc(id)}"${K.foldOpen('l2-' + id, false) ? ' open' : ''}><summary>As ` +
      `a table, sortable by log2(OR) or by strength (${int(rs.length)})</summary>` +
      `<div class="l2-sort" role="group" aria-label="Sort by"><span class="muted">Sort by</span>${btn(
        'strength',
        'Strength |log2 OR|',
        'The largest differences first, up or down; click again to reverse'
      )}${btn(
        'l2',
        'log2(OR)',
        'Most more-often first; click again for most less-often first'
      )}${btn('q', 'q', 'Most certain first')}${btn('label', 'Class', 'By name')}</div>` +
      (`<div class="tbl-card"><table class="tbl"><thead><tr><th>Class</th><th class="num">Effect</th><th ` +
        `class="num" title="log2 of the odds ratio: 0 is no difference, +1 twice as often, −1 half as often">` +
        `log2(OR)</th><th class="num">q</th></tr></thead><tbody>${body}</tbody></table></div>${
          rs.length > 100 ? `<p class="muted ` + `small">The first 100 of ${int(rs.length)}.</p>` : ''
        }</details>`)
    );
  };
  K.clicks.push([
    '[data-l2sort]',
    (el) => {
      const [id, k] = el.dataset.l2sort.split('|'),
        st = (K.l2State[id] ||= { k: 'strength', desc: true });
      if (st.k === k) st.desc = !st.desc;
      else {
        st.k = k;
        st.desc = k !== 'label' && k !== 'q';
      }
      K.folds['l2-' + id] = true;
      K.render();
    },
  ]);
  // against other marks: who is compared with whom, the strongest differences in a sentence (each with whether it holds
  // under the other two tests), and how the marks were found, as a caveat rather than a finding
  function vsLead() {
    const G = K.sel.contrastGroups(),
      MIN = K.sel.MIN_SIDE;
    if (!G || G.g1.length < MIN || G.g2.length < MIN)
      return `<p class="note">A comparison needs at least ${MIN} ${esc(W.marks)} on each side${
        G ? `: ${int(G.g1.length)} against ${int(G.g2.length)}` : ''
      }${G?.shared ? ` (the ${int(G.shared)} both selections ` + `hold are left out of both)` : ''}.</p>`;
    const who =
      `<p class="vs-who">Your <b>${int(G.g1.length)}</b> ${esc(W.marks)} against ${
        S.vs === 'cmp'
          ? `the <b>${int(G.g2.length)}</b> of ${esc(cmpName())}${
              G.shared ? `, leaving out the ${int(G.shared)} in both` : ''
            }`
          : `the other <b>${int(G.g2.length)}</b>`
      }, ${esc(METHOD_PHRASE[vsMethod(S.m)] || '')}.` +
      (noWithin()
        ? ` <span class="muted">Not within each protein: ${
            G.mixed ? `only ${int(G.mixed)} protein${G.mixed === 1 ? ' has' : 's have'}` : 'no protein has'
          } ${esc(W.marks)} on both ` +
          `sides (your selection takes whole proteins). Pooled, each ${esc(W.mark)} of a protein would count as an ` +
          `independent observation, so the shares are shown without a test; the protein-level questions are tested.</span>`
        : '') +
      `</p>`;
    if (K.sel.loading?.()) return who + K.loading(K.sel.loadingText());
    if (!K.sel.testable()) {
      const c = K.sel.compute();
      return (
        `<p class="vs-say"><b>Too few to test.</b> A ` +
        `comparison with the other ${esc(W.marks)} needs a selection of at least ${K.sel.MIN.proteins} proteins and ${K.sel.MIN.marks} ${esc(W.marks)}; this one has ${int(c.marks.length)} ${esc(
          c.marks.length === 1 ? W.mark : W.marks
        )} on ${int(c.proteins ? c.proteins.size : 0)} protein${c.proteins?.size === 1 ? '' : 's'}.</p>`
      );
    }
    const meths = [...(noWithin() ? [] : ['mantel_haenszel']), 'fisher', ...(K.sel.STUDY ? ['study'] : [])].filter(
      (m) => m !== vsMethod(S.m)
    );
    const holdsIn = (r) =>
      meths
        .filter((m) => (K.sel.contrast(r.analysis, m) || []).find((x) => x.category === r.category)?.dir === r.dir)
        .map((m) => METHOD[m]);
    const qs = [...D.analyses.filter((a) => a.kind !== 'protein_sets'), ...ATTRQ.filter((a) => !a.provenance)];
    const all = qs.flatMap((a) =>
      (rowsOf(a, S.m) || []).filter((r) => !r.descriptive && enough(r) && !EXCL.test(r.label))
    );
    const top = (rs, d, k) =>
      rs
        .filter((r) => r.dir === d)
        .sort((x, y) => strength(y) - strength(x))
        .slice(0, k);
    const one = (r) => {
      const h = holdsIn(r);
      return `<b>${esc(r.label)}</b> <span class="muted">(${esc(inText(A[r.analysis]?.title))}: ${pcS(share1(r))} vs ${pcS(share2(r))}${
        h.length ? `; also ${h.join(' and ')}` : meths.length ? `; not ${meths.map((m) => METHOD[m]).join(' or ')}` : ''
      })</span>`;
    };
    const up = top(all, 'more', 3),
      dn = top(all, 'less', 2);
    const sets = D.analyses
      .filter((a) => a.kind === 'protein_sets')
      .flatMap((a) => (rowsOf(a, 'enricher') || []).filter((r) => !r.descriptive && enough(r)));
    const sUp = top(sets, 'more', 2);
    const say =
      (up.length ? `More often than in ${esc(vsName())}: ${up.map(one).join('; ')}.` : '') +
      (dn.length ? ` Less often: ${dn.map(one).join('; ')}.` : '') +
      (up.length || dn.length
        ? ''
        : `No class ` + `differs from ${esc(vsName())} at q ≤ ${PADJ} and 1.1×, with at least 10 ${esc(W.marks)}.`) +
      (sUp.length
        ? ` Their proteins are more often in ${sUp
            .map(
              (r) =>
                `<b>${esc(r.label)}</b> <span class="muted">(${esc(inText(A[r.analysis].title))}: ${pcS(share1(r))} of the proteins ` +
                `vs ${pcS(share2(r))})</span>`
            )
            .join('; ')}.`
        : '');
    // how they were found: the provenance attributes whose shares differ most, as a caveat
    const prov = ATTRQ.filter((a) => a.provenance).flatMap((a) =>
      (K.sel.contrast(a.id, 'fisher') || []).filter((r) => enough(r) && r.q != null && r.q <= PADJ)
    );
    const pv = prov.sort((x, y) => Math.abs(share1(y) - share2(y)) - Math.abs(share1(x) - share2(x))).slice(0, 3);
    const caveat = pv.length
      ? `<p class="vs-caveat"><b>How they were found.</b> ${pv
          .map(
            (r) =>
              `<b>${esc(r.label)}</b> <span ` +
              `class="muted">(${esc(inText(A[r.analysis].title))})</span>: ${pcS(share1(r))} of these vs ${pcS(share2(r))} of the others`
          )
          .join('; ')}. Differences ` +
        `above may reflect which studies or databases report these ${esc(W.marks)}${
          K.sel.STUDY && S.m !== 'study'
            ? `: <button ` +
              `type="button" class="linkish" data-m="study">compare within studies</button>, where each ${esc(W.mark)} is compared ` +
              `only with ${esc(W.marks)} reported by the same studies or databases.`
            : S.m === 'study'
              ? '; the comparison above is within studies, so they do not explain it.'
              : '.'
        }</p>`
      : '';
    const vsRows = all.filter((r) => r.q != null && r.q <= PADJ && (r.dir === 'more' || r.dir === 'less'));
    return (
      who +
      `<p class="vs-say">${say}</p>` +
      K.l2Table(
        'vs',
        vsRows.map((r) => ({ ...r, label: r.label }))
      ) +
      caveat +
      (`<p class="muted ` +
        `small">Exploratory: ${esc(W.marks)} of one protein are not independent, and nothing is adjusted for the ` +
        `other selections tried. Each ${esc(W.mark)} row shows the selection’s share (filled) and the share of ${esc(vsName())} (hollow).</p>`)
    );
  }
  K.ovOpen = new Set(); // the later Overview sections the reader opened on this visit
  // the section whose tile has this element id (the sidebar jumps to tiles of sections not drawn yet)
  // and draws it with every section above it, so that nothing drawn later moves the tile while the page scrolls to it
  K.ovDrawThrough = (id) => {
    const all = secList(),
      i = all.findIndex(
        (x) =>
          `sec-${x.name.replace(/\W+/g, '-').toLowerCase()}` === id || x.cards.some((c) => `tile-${c.analysis}` === id)
      );
    if (i < 0) return false;
    all.slice(0, i + 1).forEach((x) => K.ovOpen.add(x.name));
    return true;
  };
  K.clicks.push([
    '[data-ov-open]',
    (el) => {
      K.ovOpen.add(el.dataset.ovOpen);
      K.render();
    },
  ]);
  (K.afterRender ||= []).push(() => {
    // a later section draws when it comes within a screen of the view
    const els = [...document.querySelectorAll('[data-ov-lazy]')];
    if (!els.length || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(
      (es) => {
        const e = es.find((x) => x.isIntersecting && x.boundingClientRect.top > 0);
        if (!e) return;
        io.disconnect();
        K.ovOpen.add(e.target.dataset.ovLazy);
        K.render();
      },
      { rootMargin: '0px 0px 300px 0px' }
    );
    els.forEach((el) => io.observe(el));
  });
  // ---- Key findings: the strongest results that hold their controls, in one plain line each, at the top of the Overview.
  // Chosen from the tiles' rows: among those with q ≤ 0.05 at or above 1.25× that fail no control, the largest effect, at most one per section
  // (website.overview.key_findings: off unless {enabled: true}; count, min_fold, pin and exclude, each a question id or "id/class")
  function keyFindings() {
    const KF = OV.key_findings;
    if (KF?.enabled !== true || selOn() || vsOn() || S.arg) return '';
    const n = KF?.count ?? 4,
      minFold = KF?.min_fold ?? 1.25; // a tiny effect with a huge n (a tiny q) is not a finding
    const named = (list, a, c) =>
      (list || []).findIndex((x) =>
        typeof x === 'string'
          ? x === a || x === `${a}/${c}`
          : x.analysis === a && (x.category == null || x.category === c)
      );
    const cands = [],
      pins = [];
    secList().forEach((x) => {
      if (x.caveat) return;
      x.cards.forEach((card) => {
        const a = A[card.analysis];
        if (
          !a ||
          card.rows_from ||
          a.tile ||
          K.questions[a.id]?.tile ||
          a.control_of ||
          a.kind === 'attribute' ||
          a.kind === 'module' ||
          a.key_findings === false
        )
          return;
        (rowsOf(a, S.m) || []).forEach((r) => {
          if (r.descriptive || r.absent || r.eff == null || r.dir !== 'more') return;
          const e = { a, r, q: r.q, v: valOf(r), sec: x.name, card },
            at = named(KF?.pin, a.id, r.category);
          if (at >= 0) return pins.push({ ...e, at });
          if (a.key_findings_off?.includes(r.category)) return;
          if (named(KF?.exclude, a.id, r.category) >= 0 || EXCL.test(r.label || '')) return;
          if (e.q == null || e.q > PADJ || e.v < minFold || controlFails(a, r.category).length) return;
          cands.push(e);
        });
      });
    });
    pins.sort((x, y) => x.at - y.at);
    cands.sort((x, y) => y.v - x.v || x.q - y.q); // among q ≤ 0.05, by the size of the effect
    const pick = pins.slice(0, n),
      used = new Set(pick.map((e) => e.sec));
    for (const e of cands) {
      if (pick.length >= n) break;
      if (used.has(e.sec)) continue;
      used.add(e.sec);
      pick.push(e);
    }
    if (!pick.length) return '';
    const sentence = ({ a, r, v }) => {
      const label = r.glabel || FR.row_labels?.[a.id]?.[r.category] || r.label,
        f = `${fxn(v)}×`;
      return SETS(a.id)
        ? `<b>${esc(label)}</b>: ${f} vs all proteins tested`
        : `<b>${esc(cap(label))}</b>: ${r.shown == null ? 'odds ratio ' : ''}${f} vs other ${esc(W.residues)}`;
    };
    return `<section class="keyfind" aria-labelledby="kf-h"><h3 id="kf-h">Strongest results${
      D.variant
        ? ` <span class="muted small">(${esc(D.variant.label.charAt(0).toLowerCase() + D.variant.label.slice(1))})</span>`
        : ''
    }</h3><ol>${pick
      .map(
        (e) =>
          `<li><span class="muted">${esc(e.card.title || FR.short?.[e.a.id] || e.a.title)}:</span> ` +
          `<a href="${esc(link('overview', e.a.id))}" data-jump="tile-${esc(e.a.id)}" title="Go to the tile">${sentence(e)}</a> ` +
          `<span class="muted">q ${esc(fq(e.q))}</span></li>`
      )
      .join('')}</ol></section>`;
  }
  K.keyFindings = keyFindings;
  // the tiles of some questions as the Overview draws them (a page that shows the same tests, Mutations): the same
  // tile(), so the effect and q are the Overview's; without the Test switch's note, which only the Overview carries
  K.tilesOf = (ids, rows = 2) => {
    REG = [];
    return ids
      .filter((id) => A[id])
      .map((id) => tile({ analysis: id, rows, noTest: true }))
      .join('');
  };
  // a question's rows as the active selection or the whole dataset gives them (a page that tabulates the same tests)
  K.foldRows = (id) => (A[id] ? rowsOf(A[id], S.m) || [] : []);
  function overview() {
    REG = [];
    const home = S.arg && K.questionHome?.(S.arg);
    if (home) {
      location.replace(home); // a question whose home is another page (an old #overview/<id> address)
      return '';
    }
    if (S.arg && A[S.arg]?.page) return focus(S.arg);
    if (selOn() && !K.sel.data()) return lead() + K.loading('Loading the selection…');
    // a selection too small to test: its proteins drawn and the counts that hold for any selection; one that can be
    // tested: what sets it apart, in brief (the modules' blocks: kit-selview.js)
    const selBlocks = (list) => (list || []).map((f) => f()).join('');
    // a selection too small to test keeps the Overview, on the whole dataset, with a line that says so; one with no mark leaves it out
    if (selOn() && !vsOn() && !selTestable() && K.sel.data() && !K.sel.nMarks()) return lead() + selBlocks(K.selSmall);
    // a comparison with the other marks of a selection too small to test is the one line of lead(), not a card per question
    if (selOn() && vsOn() && K.sel.data() && !K.sel.testable()) return lead();
    const small = smallSel();
    const banner = small
      ? `<p class="note small-sel" role="status"><b>Too few to test</b> (minimum ${K.sel.MIN.proteins} proteins, ${K.sel.MIN.marks} ${esc(W.marks)}); whole dataset shown.</p>`
      : '';
    if (S.arg && A[S.arg] && (A[S.arg].kind !== 'attribute' || vsOn())) return focus(S.arg);
    if (
      vsOn() &&
      !(K.sel.contrastGroups()?.g1.length >= K.sel.MIN_SIDE && K.sel.contrastGroups()?.g2.length >= K.sel.MIN_SIDE)
    )
      return lead();
    // with a selection, a section of protein-set questions is about its proteins: "Kinds of protein in your selection"
    const head = (x) =>
      selOn() && !small && x.cards.length && x.cards.every((c) => A[c.analysis]?.kind === 'protein_sets')
        ? `${x.name} in your selection`
        : x.name;
    // a module's tile (a page's, website.pages[].overview) joins the section it names
    const more = (name) =>
      vsOn()
        ? ''
        : (K.ovTiles || [])
            .filter((t) => t.section === name)
            .map((t) => t.html())
            .join('');
    // K.overviewTop: a module's block above the Overview's questions (kit-help.js: the start panel for a first visit)
    // a section's tiles: all of them, or (website.overview.sections[].show) the first few, the rest behind "More on ... (n)"
    // (a selection shows them all: its tests are what was asked for)
    const made = new Map(); // a card's tile, drawn once (the unchanged ones are told apart by their markup)
    const tileH = (c) => {
      if (!made.has(c)) made.set(c, tile(c));
      return made.get(c);
    };
    // a tile of a selection too small to test that fell back to the whole dataset: the question's own tile (tileState), not
    // a module's tile (the cell's drawing of the selection, the counts) which has something of the selection to show
    const unchanged = (c) => small && tileH(c).startsWith('<article class="tile" id="tile-');
    const emptyLine = (list) => {
      const why = [...new Set(list.map((e) => e[1]))];
      return why
        .map(
          (w) =>
            `<p class="ov-empty muted">${list
              .filter((e) => e[1] === w)
              .map(
                ([c]) =>
                  `<a id="tile-${esc(c.analysis)}" href="${esc(link('overview', c.analysis))}">${esc(tileTitle(c))}</a>`
              )
              .join(', ')}: ${w.replace(/^./, (ch) => ch.toLowerCase())}</p>`
        )
        .join('');
    };
    const secBody = (x, bare) => {
      const cs = x.cards,
        k = x.show > 0 && !selOn() && cs.length > x.show ? x.show : cs.length;
      // a tile with no row to show (none differs, none reaches q ≤ 0.05) is a name in one line under the section, not a tile;
      // the same for the tiles behind "More": their lines are in the fold
      const split = (list) => {
        const empty = [],
          drawn = list.filter((c) => {
            const h = tileH(c),
              m =
                !selOn() &&
                !c.rows_from &&
                h.startsWith('<article class="tile" id="tile-') &&
                !h.includes('class="trows')
                  ? h.match(/<p class="muted tnone">([^<]*)<\/p>/)
                  : null;
            if (m) empty.push([c, m[1]]);
            return !m;
          });
        return { empty, drawn };
      };
      const front = split(cs.slice(0, k)),
        back = split(cs.slice(k));
      return {
        empty: emptyLine(front.empty),
        main: front.drawn.map(tileH).join('') + (bare ? '' : more(x.name)),
        rest: back.drawn.map(tileH).join(''),
        restEmpty: emptyLine(back.empty), // outside the tiles' grid: a line, not a cell
        n: cs.length - k,
      };
    };
    // the first sections are drawn in full; later ones are a heading with a line on what is in them, drawn when the reader
    // opens them or scrolls to them (a selection draws them all; website.overview.draw_first sets how many)
    const FIRST = (D.overview?.draw_first ?? 2) + secList().filter((x) => x.cell).length,
      lazyOn = !selOn() && !vsOn() && !S.arg && FIRST >= 0;
    const lazyHtml = (x) => {
      const n = x.cards.length + (K.ovTiles || []).filter((t) => t.section === x.name).length,
        id = esc(x.name.replace(/\W+/g, '-').toLowerCase());
      return (
        `<section class="ov-sec ov-lazy" data-ov-lazy="${esc(x.name)}" aria-labelledby="sec-${id}"><header ` +
        `class="ov-sec-head"><h3 class="sec-label" id="sec-${id}">${esc(x.name)}</h3>` +
        (`<p class="sec-about"><button type="button" class="linkish" data-ov-open="${esc(x.name)}">Show ${
          n === 1 ? 'the question' : 'the ' + n + ' questions'
        }</button>` +
          `</p></header></section>`)
      );
    };
    // website.overview.sections[].links: the pages that hold more of a section, as one line of links (no copy of their content)
    const pointer = (x) => {
      const ls = selOn() ? [] : (x.links || []).filter((v) => K.views[v]);
      return ls.length
        ? `<p class="ov-pointer">More on ${ls
            .map((v) => `<a href="${esc(link(v))}">${esc(K.tabName(v, v).toLowerCase())}</a>`)
            .join(' and ')}.</p>`
        : '';
    };
    // a section of one tile that bears the section's name shows the name once, in the tile (the section's own heading is read, not seen)
    const namedByTile = (x) =>
      x.cards.length === 1 && !(K.ovTiles || []).some((t) => t.section === x.name) && tileTitle(x.cards[0]) === head(x);
    const sectionHtml = (x, i, bare) => {
      if (lazyOn && i >= FIRST && !K.ovOpen.has(x.name)) return lazyHtml(x);
      const b = secBody(x, bare);
      if (!b.main && !b.rest && !b.empty && !b.restEmpty) return '';
      const id = esc(x.name.replace(/\W+/g, '-').toLowerCase());
      // a heading the tile's own title repeats is not a heading: it still names the section and is the anchor (#sec-<id>)
      const bare1 = x.cell || namedByTile(x),
        tag = bare1 ? 'p' : 'h3';
      return (
        `<section class="ov-sec${x.caveat ? ' caveat' : ''}" aria-labelledby="sec-${id}"><header ` +
        `class="ov-sec-head${bare1 ? ' vh' : ''}"><${tag} class="sec-label${x.caveat ? ' caveat' : ''}" id="sec-${id}">${esc(head(x))}</${tag}></header>` +
        `<div class="tiles">${b.main}</div>${b.empty}` +
        (b.n
          ? `<details class="sec-more"><summary>${esc(x.more || 'More in ' + x.name)} (${b.n})</summary>` +
            `${b.rest ? `<div class="tiles">${b.rest}</div>` : ''}${b.restEmpty}</details>`
          : '') +
        pointer(x) +
        '</section>'
      );
    };
    // the question's heading, its color key and the test switch first, as the head of every section below; then the
    // sections in the order the site lists them (the sidebar's), the cell's among them, each under its own heading
    const list = secList(),
      secs = list
        .map((x, i) => sectionHtml(small ? { ...x, cards: x.cards.filter((c) => !unchanged(c)) } : x, i))
        .join('');
    // a selection too small to test: the tiles that show the whole dataset again are one line, "N questions unchanged
    // by this selection · show", with their sections under it
    const same = small
        ? list.map((x) => ({ ...x, cards: x.cards.filter(unchanged) })).filter((x) => x.cards.length)
        : [],
      nSame = same.reduce((n, x) => n + x.cards.length, 0),
      folded = nSame
        ? `<details class="ov-unch"><summary>${int(nSame)} question${nSame === 1 ? '' : 's'} unchanged by this selection · ` +
          `<span class="u-show">show</span><span class="u-hide">hide</span></summary>${same
            .map((x, i) => sectionHtml(x, i, true))
            .join('')}</details>`
        : '';
    return (
      (S.arg ? '' : (K.overviewTop || []).map((f) => f()).join('')) +
      lead() +
      banner +
      keyFindings() +
      (selOn() && !vsOn() && !small ? selBlocks(K.selLead) : '') +
      secs +
      folded +
      // the abundance note of the protein-set tiles, once under the sections (the question page keeps its own)
      ((secs + folded).includes('data-setnote') ? `<p class="muted small ov-foot">${esc(SET_NOTE)}</p>` : '') +
      (selOn() ? '' : (K.overviewBlocks || []).map((f) => f()).join(''))
    ); // the modules' own blocks (Starting points)
  }
  // the tiles of questions that hold for any selection (a module's counts), for a selection too small to test
  // the other questions of a question's family (analyses[].family: the same question for each type, from one source, ...),
  // as links on its page, so that the variants the Overview leaves out stay one click away
  function familyLine(a) {
    if (!a.family || vsOn()) return '';
    const vs = D.analyses.filter((x) => A[x.id]?.family === a.family);
    if (vs.length < 2) return '';
    const name = (x) => {
      const f = A[x.id].family,
        t = A[x.id].title || x.id;
      return (
        A[x.id].family_label ||
        (t.startsWith(f)
          ? t
              .slice(f.length)
              .replace(/^[\s,:;\u2013\u2014-]+/, '')
              .trim()
          : t) ||
        'All'
      );
    };
    return `<p class="page-note fam-line"><span class="muted">The same question:</span> ${vs
      .map((x) =>
        x.id === a.id ? `<b>${esc(name(x))}</b>` : `<a href="${esc(link('overview', x.id))}">` + `${esc(name(x))}</a>`
      )
      .join(' · ')}</p>`;
  }
  // the controls of a question (analyses[].control_of: the same test on high-confidence marks, without some proteins, inside
  // IDRs, ...): each class's reading in the question and in each control, and whether it holds there. 'holds': the same
  // reading; 'weaker': the same direction by 1.1x or more, not at q <= 0.05; 'reversed': the other way at q <= 0.05;
  // 'lost': otherwise; 'new': a reading only the control has
  const controlsOf = (a) => D.analyses.filter((x) => A[x.id]?.control_of === a.id);
  // a control on a part of the marks that counted too few of them (analyses[].control_too_few: how many) shows no result,
  // no verdict and no badge; its page and the Controls table say so in one plain sentence
  const tooFewText = (x) =>
    `Too few ${x.control_label || 'sites'} to test (n = ${x.control_too_few.toLocaleString('en-US')}).`;
  const ctlMethod = (a) => (a.kind === 'protein_sets' ? 'enricher' : vsMethod(S.m));
  // a control is read on the number its tiles show (valOf), with the test's q. Verdicts, as the Controls table's key says them:
  //   holds     the same reading as the question (at least 1.1x the same way, q <= 0.05)
  //   weaker    at least 1.1x the same way, without q <= 0.05
  //   reversed  on the other side of 1x, at q <= 0.05 (the number shown and the test pointing the same way)
  //   lost      otherwise: under 1.1x the same way, or the other side without q <= 0.05
  //   new       a reading the question itself does not have
  const ctlTest = (r) => r;
  function ctlVerdict(r, c) {
    const up = (x) => x.dir === 'more',
      reads = (x) => x.dir === 'more' || x.dir === 'less';
    if (!reads(r)) return c && reads(c) ? 'new' : '';
    if (!c) return 'not tested';
    if (c.dir === r.dir) return 'holds';
    const v = valOf(c),
      t = ctlTest(c);
    if (v == null) return 'lost';
    const sig = t.q != null && t.q <= PADJ && (t.eff == null || v >= 1 === t.eff >= 1);
    if (sig && v !== 1 && v > 1 !== up(r)) return 'reversed';
    return (up(r) ? v >= MIN_EFFECT : v <= 1 / MIN_EFFECT) ? 'weaker' : 'lost';
  }
  const CTL_KEY =
    'Holds: the same reading as the question (at least 1.1× the same way, q ≤ 0.05); weaker: at least 1.1× the same ' +
    'way, without q ≤ 0.05; reversed: the other side of 1×, at q ≤ 0.05; lost: under 1.1× the same way, or the other ' +
    'side without q ≤ 0.05; new: a reading the question itself does not have.';
  // the controls a class of a question fails (website.overview.control_badges: which verdicts count, by default lost and
  // reversed), for the badge on its tile row and its page: [{ id, label, verdict, main, ctl }]; none for a selection
  const BADGE = new Set(OV.control_badges?.verdicts || ['lost', 'reversed']);
  const FAILS = {};
  function controlFails(a, category) {
    if (OV.control_badges === false || selOn()) return [];
    const m = ctlMethod(a),
      key = a.id + '\u0000' + m;
    if (!FAILS[key]) {
      const main = new Map(rowsFor(a, m).map((r) => [r.category, r])),
        out = {};
      controlsOf(a).forEach((x) => {
        if (A[x.id].control_too_few != null) return;
        const cr = new Map(rowsFor(A[x.id], m).map((r) => [r.category, r]));
        main.forEach((r, cat) => {
          const c = cr.get(cat),
            v = ctlVerdict(r, c);
          if (BADGE.has(v))
            (out[cat] ||= []).push({
              id: x.id,
              label: A[x.id].control_label,
              when: A[x.id].control_when,
              verdict: v,
              main: r,
              ctl: c,
            });
        });
      });
      FAILS[key] = out;
    }
    return FAILS[key][category] || [];
  }
  // the test behind a number, in words: "OR 0.78 (0.74–0.82), q 8.2e-7", with the pooled fold beside a test within each
  // protein (a fold of a protein-set test is its own measure)
  const ctlDetail = (r) => {
    if (!r) return 'not tested';
    const t = ctlTest(r),
      ci = t.lo != null && t.hi != null ? ` (${fxn(t.lo)}–${fxn(t.hi)})` : '',
      or = r.method !== 'enricher' && t.eff != null ? `OR ${fxn(t.eff)}${ci}, ` : '';
    return `${or}${r.pooled != null ? `fold ${fx(r.pooled)}, ` : ''}q ${fq(t.q)}`;
  };
  // "Not robust with high-confidence sites (n = 83)", "Not robust in detectable peptides": the control, and how many
  // marks it counted
  const failText = (f) => {
    const n = D.run?.analyses?.[f.id]?.marks_where?.marks,
      lab = String(f.label || f.id);
    return (
      `Not robust ${/^(in|inside|with|within|among|at|near|without)\b/i.test(lab) ? '' : 'with '}${lab}` +
      (n != null ? ` (n = ${int(n)})` : '')
    );
  };
  // one plain sentence: what happens to the result under the control, number to number; the numbers are in the Controls table
  const failTip = (f) =>
    `This result ${f.verdict === 'reversed' ? 'reverses' : 'disappears'} when ` +
    `${f.when || 'the test is repeated with ' + f.label} (${fx(valOf(f.main))} → ${f.ctl ? fx(valOf(f.ctl)) : 'not tested'}).`;
  // a badge per failed control: a link to Methods > Controls, where each control is described
  const failBadges = (aid, fails) =>
    fails
      .map(
        (f) =>
          `<a class="ctl-badge" href="${esc(link('method', 'controls'))}" title="${esc(failTip(f))}">` +
          `${esc(failText(f))}</a>`
      )
      .join('');
  K.controlFails = controlFails;
  K.ctlVerdict = ctlVerdict;
  // the page is drawn again (and may load its data first): the Controls table is brought into view, and focused, once it is there
  function toControls(tries = 120, still = 0) {
    // (the page may draw itself again as its data comes, as the IDRs section does: the table is in view three checks
    // running before it is focused, and brought back each time the page moves it)
    const t = document.getElementById('q-controls'),
      seen = t && t.getBoundingClientRect().top < innerHeight * 0.6 && t.getBoundingClientRect().bottom > 0;
    if (seen && still >= 2) return t.focus({ preventScroll: true });
    if (t?.tagName === 'DETAILS') t.open = true; // closed by default: a badge or link to it opens it
    if (t && !seen) t.scrollIntoView({ block: 'start' });
    if (tries) setTimeout(() => toControls(tries - 1, seen ? still + 1 : 0), 100);
  }
  K.toControls = toControls;
  // a badge opens its question at the Controls table and does nothing else: the click goes no further (not to the tile,
  // whose own click opens the question, nor to the row beside it, whose click would select its class)
  document.addEventListener(
    'click',
    (e) => {
      const el = e.target.closest?.('[data-ctl-go]');
      if (!el) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      if (!(S.view === 'overview' && S.arg === el.dataset.ctlGo)) go('overview', { arg: el.dataset.ctlGo });
      setTimeout(() => toControls(), 0);
    },
    true
  );
  // a question's page names, under its heading, the controls its classes fail (one badge per control, its classes in the tooltip)
  function pageFails(a) {
    if (a.kind === 'module' || vsOn()) return '';
    const by = {};
    rowsFor(a, ctlMethod(a)).forEach((r) =>
      controlFails(a, r.category).forEach((f) => {
        const g = (by[f.id] ||= { ...f, tips: [], cats: [] });
        g.tips.push(`${r.label}: ${failTip(f)}`);
        g.cats.push(r.label);
      })
    );
    const fs = Object.values(by);
    return fs.length
      ? `<span class="ctl-fail head">${fs
          .map(
            (f) =>
              `<a class="ctl-badge" href="${esc(link('method', 'controls'))}" title="${esc(f.tips.join('\n'))}">` +
              `${esc(f.cats.length <= 2 ? f.cats.join(', ') + ' ' : '')}${esc(failText(f))}</a>`
          )
          .join('')}</span>`
      : '';
  }
  // the Controls table: each class's fold in the question and in each control, its test (odds ratio, interval, q) in the
  // cell's tooltip and accessible name. The controls describe the whole site: with a selection on they are shown so labelled
  function controlsBlock(a, m) {
    const all = controlsOf(a),
      ctl = all.filter((x) => A[x.id].control_too_few == null),
      few = all.filter((x) => A[x.id].control_too_few != null);
    if (!all.length) return '';
    const fewNotes = few.map((x) => `<p class="page-note note">${esc(tooFewText(A[x.id]))}</p>`).join('');
    if (!ctl.length)
      return `<section class="pcard controls" id="q-controls" tabindex="-1"><h3>Controls</h3>${fewNotes}</section>`;
    const main = rowsFor(a, m),
      of = (x) => new Map(rowsFor(A[x.id], m).map((r) => [r.category, r])),
      by = ctl.map(of);
    const cats = main.filter(
      (r) => r.dir === 'more' || r.dir === 'less' || by.some((b) => ctlTest(b.get(r.category) || {}).q <= PADJ)
    );
    if (!cats.length)
      return few.length
        ? `<section class="pcard controls" id="q-controls" tabindex="-1"><h3>Controls</h3>${fewNotes}</section>`
        : '';
    const cell = (r, v) => {
      if (!r) return v ? `– <b class="ctl-${v.replace(' ', '-')}">${esc(v)}</b>` : '–';
      const d = ctlDetail(r);
      return (
        `<span title="${esc(d)}" aria-label="${esc(`${fx(valOf(r))}, ${d}${v ? ', ' + v : ''}`)}">` +
        `${esc(fx(valOf(r)))} <span class="muted" aria-hidden="true">q ${esc(fq(ctlTest(r).q))}</span>` +
        (v ? ` <b class="ctl-${v.replace(' ', '-')}" aria-hidden="true">${esc(v)}</b>` : '') +
        `</span>`
      );
    };
    const whole = selOn() || vsOn();
    return (
      `<details class="pcard controls" id="q-controls" tabindex="-1"><summary><h3>Controls${
        whole ? ' <span class="muted">(whole dataset)</span>' : ''
      }</h3>${pageFails(a)}</summary><details class="page-note"><summary>How to read this</summary>${
        whole ? 'These describe the whole dataset; your selection is not tested again here. ' : ''
      }The same test again with one change each (${esc(METHOD[m] || 'proteins, hypergeometric')}), read on the number the ` +
      `tiles show; each cell's odds ratio, interval, fold and q are in its tooltip. ${CTL_KEY}</details>` +
      `<div class="tbl-card"><table class="tbl">` +
      `<thead><tr><th>Class</th><th>This question</th>${ctl
        .map((x) => `<th><a href="${esc(link('overview', x.id))}">${esc(A[x.id].control_label)}</a></th>`)
        .join('')}</tr></thead><tbody>` +
      cats
        .slice(0, 16)
        .map(
          (r) =>
            `<tr><td>${esc(r.label)}</td><td>${cell(r)}</td>${by
              .map((b) => {
                const c = b.get(r.category);
                return `<td>${cell(c, ctlVerdict(r, c))}</td>`;
              })
              .join('')}</tr>`
        )
        .join('') +
      `</tbody></table></div>${fewNotes}</details>`
    );
  }
  // a selection too small to test: where each selected site (or, for a set question, its protein) falls in the question's
  // classes or sets. Facts about the selection, not results; a long list is cut after a few.
  const FEW_CLASSES = 8;
  function fewHtml(a) {
    const P = K.few?.picked(),
      sd = K.sel.peek();
    if (!P || !sd) return '';
    const own = K.questions[a.id]?.few?.(); // a question's module may draw its own
    if (own) return own;
    const sets = a.kind === 'protein_sets',
      ai = sets ? -1 : K.sel.AN().indexOf(a.id),
      names = (list) => {
        const ch = list.slice(0, FEW_CLASSES).map((n) => ({ text: esc(n) }));
        if (list.length > FEW_CLASSES)
          ch.push({ text: `<span class="muted">+${int(list.length - FEW_CLASSES)} more</span>` });
        return ch.length ? ch : [{ text: `<span class="muted">none for this question</span>` }];
      },
      setIds = sets ? (sd.protein_sets?.[a.id]?.sets || []).map((x) => x[0]) : [],
      seen = new Set(),
      sites = [];
    P.list.forEach((m) => {
      if (sets) {
        if (seen.has(m[0])) return;
        seen.add(m[0]);
        const own = P.list.filter((x) => x[0] === m[0]).length,
          hit = setIds
            .filter((id) => K.sel.setHas(a.id, id, m[0]))
            .map((id) => label({ analysis: a.id, category: id }));
        sites.push({
          key: 'p' + m[0],
          head: `${K.few.protLink(m[0])} <span class="muted">${esc(D.proteins[m[0]]?.[2] || '')} · ${K.few.count(own, W.mark)} selected</span>`,
          facts: names(hit),
        });
        return;
      }
      const codes = sd.classes?.[a.id] || [],
        hit = (m[2]?.[ai] || []).map((ci) => label({ analysis: a.id, category: codes[ci] }));
      sites.push({
        key: `${m[0]}-${m[1]}`,
        head: `${K.few.siteLink(m[0], m[1])} <span class="muted">${esc(D.proteins[m[0]]?.[2] || '')}</span>`,
        facts: names(hit),
      });
    });
    return K.few.html({
      title: sets
        ? 'Where your selected proteins fall'
        : `Where your selected ${P.all === 1 ? `${W.mark} falls` : `${W.marks} fall`}`,
      note: sets
        ? `Each selected protein's own sets for this question.`
        : `Each selected ${W.mark}'s own classes for this question.`,
      sites,
      more: P.all - P.list.length,
    });
  }
  // one question, opened from its tile: every class, the summary and the downloads, with Previous and Next
  // the question's strongest rows as 2-3 tiles above its table: up to two more often and one less often (effect, q, n)
  function qTiles(a, rows, card) {
    const ok = rows.filter((r) => r.eff != null && !r.vs && !EXCL.test(r.label || '') && rankable(r)),
      // a card with `top` leads with the tile's own terms, in the tile's order
      up = (
        card.top && a.parents
          ? topTerms(
              rows.filter((r) => r.eff != null && !r.vs),
              a.parents,
              [],
              card.top,
              valOf
            ).map((x) => x.row)
          : ok.filter((r) => r.dir === 'more').sort(byOrder(card))
      ).slice(0, 2),
      dn = ok
        .filter((r) => r.dir === 'less')
        .sort((x, y) => valOf(x) - valOf(y))
        .slice(0, 1);
    if (!up.length && !dn.length) return '';
    const one = (r, d) =>
      `<article class="tile qtile ${d}"><h4>${d === 'more' ? 'More often' : 'Less often'}: <b>${esc(afterIn(r.label))}</b></h4>` +
      `<p class="qt-line"><span class="qt-fold">${esc(fx(valOf(r)))}</span> <span class="muted small">${r.pooled != null ? `odds ratio · fold ${esc(fx(r.pooled))} · ` : ''}q ${esc(fq(r.q))} · n = ${int(r.a)}</span></p></article>`;
    return `<div class="tiles q-tiles">${up.map((r) => one(r, 'more')).join('')}${dn.map((r) => one(r, 'less')).join('')}</div>`;
  }
  function focus(aid) {
    inFocus = false;
    // a question that is one of a card's views (website.overview cards: views) opens that card
    const cards = allCards(),
      own = cards.findIndex((c) => c.analysis === aid),
      i = own >= 0 ? own : cards.findIndex((c) => cardHas(c, aid)),
      a = A[aid];
    const prev = cards[i - 1],
      next = cards[i + 1],
      card = cards[i] || { section: a.section };
    const Q = K.questions[aid],
      mod = a.kind === 'module';
    const bar =
      `<div class="focus-bar"><a href="${esc(link('overview'))}">‹ All sections</a><span class="crumb">` +
      `Overview › ${esc(card.section || '')} › <b>${esc(card.title || a.title)}</b></span>` +
      (i >= 0 ? `<span class="muted">${i + 1} of ${cards.length}</span>` : '') +
      (K.compareLink ? K.compareLink(aid) : '') +
      `<span class="pn">${
        prev
          ? `<a href="${esc(link('overview', prev.analysis))}">‹ Previous · ${esc(
              prev.title || A[prev.analysis].title
            )}</a>`
          : ''
      }${
        next
          ? `<a href="${esc(link('overview', next.analysis))}">${esc(
              next.title || A[next.analysis].title
            )} · Next ›</a>`
          : ''
      }</span></div>`;
    if (a.page) return a.page(card) + bar; // a question a module draws (kit-counts.js)
    // a selection too small to test: its own sites first, then every site, labeled as such (nothing here is tested)
    const small = smallSel() && !mod,
      rows = mod ? [] : chartRows(a, S.m, card, small),
      ctl = mod
        ? ''
        : controlsBlock(a, a.kind === 'protein_sets' ? 'enricher' : S.m === 'fisher' ? 'fisher' : 'mantel_haenszel');
    inFocus = true; // the card under the heading does not repeat the title
    const page =
      `<div class="page-head"><h2>${esc(card.title || a.title)}</h2>${ctl ? '' : pageFails(a)}<span class="tools">${
        a.kind === 'protein_sets' || mod
          ? ''
          : `<span class="flabel">Test:</span> <span class="seg" ` +
            `role="group" aria-label="Test">${(vsOn() && K.sel.STUDY
              ? ['mantel_haenszel', 'fisher', 'study']
              : ['mantel_haenszel', 'fisher']
            )
              .map(
                (m) =>
                  `<button type="button" ` +
                  `data-m="${m}" aria-pressed="${vsMethod(S.m) === m}"${
                    m === 'mantel_haenszel' && noWithin()
                      ? ' disabled title="No protein has marks on both sides: your selection takes whole proteins"'
                      : ` title="${esc(BTN[m][1])}"`
                  }>${esc(BTN[m][0])}</button>`
              )
              .join('')}</span>`
      }</span></div>` +
      (selOn() && !mod && K.sel.testable() ? `<div class="ctl-row">${againstHtml()}</div>` : '') +
      `<p class="page-sub">${
        vsOn()
          ? `${esc(a.title)}: <b>your selection</b> against ${esc(vsName())}${
              K.sel.testable() ? ', tested in this browser (exploratory).' : ', shown, not tested: it is too small.'
            }`
          : esc(a.kind === 'protein_sets' && a.sub ? '' : a.question || a.describe || '') // a set's own sub line under the card title leads
      }${
        selOn() && !vsOn() && !mod // a module's page says itself what it tests
          ? small
            ? ` <b>Your selection</b> is too small to test.`
            : ` <b>Your ` +
              `selection</b>${
                rows.some((r) => r.descriptive)
                  ? ': ' + whyShown(a, rows).replace(/^Your selection /, '')
                  : vsOn()
                    ? ''
                    : ', tested in this browser (exploratory).'
              }`
          : ''
      }</p>` +
      // the site file's note on this question (analysis.note), and one-click filters (analysis.note_filters: label, query)
      (a.note && !vsOn()
        ? (() => {
            const long = String(a.note).trim().split(/\s+/).length > 25,
              tag = long ? 'details' : 'p';
            return `<${tag} class="page-note note">${long ? '<summary>How to read this</summary>' : ''}${esc(a.note)}${(
              a.note_filters || []
            )
              .map(
                (f) =>
                  ` <button type="button" class="chip" data-try="${esc(f.query)}" title="Select the ${esc(W.marks)} that match ${esc(f.query)}">${esc(f.label)}</button>`
              )
              .join('')}</${tag}>`;
          })()
        : '') +
      (small || mod || selOn() ? '' : qTiles(a, rows, card)) +
      (a.control_too_few != null
        ? `<section class="pcard"><p class="note too-few">${esc(tooFewText(a))}</p></section>`
        : (small ? fewHtml(a) : '') +
          `<section class="pcard">${small ? `<h3 class="whole-h">All ${esc(W.marks)}</h3>` : ''}${
            (Q?.page && Q.page(card, () => cardBody(a, rows))) ??
            (K.questionBody && K.questionBody(a, rows, card)) ??
            cardBody(a, rows)
          }${
            selOn() && !vsOn() && !mod && !small
              ? `<p class="twhole">` + `<span>Whole dataset</span> ${answer(rowsFor(a, S.m))}</p>`
              : ''
          }</section>`) +
      ctl +
      familyLine(a) +
      bar;
    inFocus = false;
    return page;
  }
  // what the site keeps, what it asks other services for, and under which licenses everything is
  // the data a reader can download (website.downloads), under its terms, and the site's own tables
  function downloadSection() {
    const dl = D.downloads || [],
      ds = D.dataset;
    if (!dl.length) return '';
    return (
      `<section id="m-download"><h3>Download the data</h3>` +
      (ds
        ? `<p>Data: ${esc(ds.label || 'dataset')} ${
            ds.url ? `<a href="${esc(ds.url)}">${esc(ds.version)}</a>` : esc(ds.version)
          }${ds.date ? ` (${esc(hdate(ds.date))})` : ''}${
            ds.doi ? `, archived ` + `as <a href="https://doi.org/${esc(ds.doi)}">doi:${esc(ds.doi)}</a>` : ''
          }.</p>`
        : '') +
      (D.run?.marks?.rows > D.run?.marks?.counted
        ? `<p>This explorer analyzes ${int(D.run.marks.counted)} ${esc(W.marks)}; the release table holds ` +
          `${int(D.run.marks.rows)} rows. Sites known only by similarity, or not on the UniProt snapshot, are left out.</p>`
        : '') +
      (D.license ? `<p class="dl-license"><b>License.</b> ${esc(D.license)}</p>` : '') +
      (D.download_terms ? `<p>${esc(D.download_terms)}</p>` : '') +
      (`<div class="tbl-card"><table class="tbl"><thead><tr><th>File</th><th>Format</th><th>What it holds</th></tr>` +
        `</thead><tbody>`) +
      dl
        .map(
          (x) =>
            `<tr><td><a href="${esc(x.url)}">${esc(x.label)}</a></td><td>${esc(x.format || '')}</td><td ` +
            `class="wrapok">${esc(x.note || '')}</td></tr>`
        )
        .join('') +
      (`</tbody></table></div><p class="note">Each table also downloads as TSV from its own page, for your ` +
        `selection, with citation lines at the top.</p></section>`)
    );
  }
  // the search's terms: each question and attribute a search can name (key:value), its values, and the older keys read
  function searchSection() {
    const al = Object.entries(D.search_aliases || {}),
      aliasOf = (id) => al.filter(([, v]) => v === id).map(([k]) => k);
    const q = D.analyses.map((a) => [
      a.id,
      a.title,
      Object.entries(a.labels || {})
        .filter(([c]) => c)
        .slice(0, 4)
        .map(([c, l]) => l || c),
      aliasOf(a.id),
    ]);
    const t = Object.entries(D.attribute_specs || {})
      .filter(([, x]) => x.filter)
      .map(([k, x]) => [k, x.label, Object.values(x.values || {}).slice(0, 4), aliasOf(k)]);
    const ex = (D.site.examples || []).filter((e) => e.includes(':'));
    const siteEx =
      (D.site.examples || []).find((e) => /^\S+ [A-Z]\d+$/.test(e)) || `a gene symbol and a ${W.residue} position`;
    return (
      `<section id="m-search"><h3>Search terms</h3><p>The search takes genes, accessions and entry names (a ` +
      `list is a union), a site as "${siteEx}", and terms <span class="mono">key:value</span>, all of which must ` +
      `hold. A value is a class, set or value by code or name, or the start of a word in its name. Separate ` +
      `several values with <span class="mono">|</span> or commas to match any.${
        ex.length
          ? ` Examples: ${ex
              .map((e) => `<button class="linkish ` + `mono" type="button" data-try="${esc(e)}">${esc(e)}</button>`)
              .join(', ')}.`
          : ''
      }</p>` +
      (`<div class="tbl-card"><table class="tbl"><thead><tr><th>Key</th><th>What it names</th><th>Values, for ` +
        `example</th></tr></thead><tbody>`) +
      [...q, ...t]
        .map(
          ([k, lab, vals, aka]) =>
            `<tr><td class="mono">${esc(k)}${
              aka.length ? `<br><span ` + `class="muted">or ${aka.map(esc).join(', ')}</span>` : ''
            }</td><td>${esc(lab)}</td><td class="wrapok">${vals.map(esc).join('; ')}</td></tr>`
        )
        .join('') +
      `</tbody></table></div></section>`
    );
  }
  function privacySection() {
    const live = [
      'UniProt (rest.uniprot.org)',
      'AlphaFold DB (alphafold.ebi.ac.uk)',
      'PDBe (www.ebi.ac.uk/pdbe)',
      ...(D.partners ? ['STRING (string-db.org)'] : []),
      ...(D.protein_view?.conservation?.ensembl?.rest
        ? [
            `Ensembl (${String(D.protein_view.conservation.ensembl.rest)
              .replace(/^https?:\/\//, '')
              .replace(/\/$/, '')})`,
          ]
        : []),
      ...(D.protein_view?.sets || []).flatMap((c) =>
        c.live?.open_targets?.graphql ? [`Open Targets (${new URL(c.live.open_targets.graphql).host})`] : []
      ),
      ...(D.protein_view?.cards?.location?.condensates?.pubmed
        ? [`PubMed (${new URL(D.protein_view.cards.location.condensates.pubmed).host})`]
        : []),
    ];
    return (
      `<section id="m-privacy"><h3>Licenses and privacy</h3>` +
      (`<p>Licenses: the code (PTMcontext) is under the ${esc(hlicence(D.kit.licence || 'MIT'))} license${
        D.kit.url ? ` (<a href="${esc(D.kit.url)}">source</a>)` : ''
      }. This site’s ` +
        `data and figures are under ${esc(hlicence(CIT.licence || 'their sources’ terms'))}, and each source ` +
        `keeps its own terms (see the Data table).</p>`) +
      (`<p>Privacy: the site sets no cookies and uses no tracking. Searches, filters and selections stay in your browser and the page address, and tests on a selection run there. ` +
        `The browser’s local storage keeps only your preferences ` +
        `(theme, sidebar, protein map rows) and saved selections; clear them with the site data. A protein page ` +
        `asks these services for that protein’s public data, by accession only: ${esc(live.join(', '))}. Downloads ` +
        `are made in the browser.</p></section>`)
    );
  }
  // Methods has five parts, each with an address of its own (#method/tests, /controls, /sources, /cite, /download); a section
  // belongs to one of them, and an old address that names a section opens the part that holds it
  const M_PARTS = [
    ['tests', 'Tests'],
    ['controls', 'Controls'],
    ['sources', 'Sources'],
    ['cite', 'Cite'],
    ['download', 'Download'],
  ];
  const M_OF = {
    'm-controls': 'controls',
    'm-data': 'sources',
    'm-sources': 'sources',
    'm-search': 'sources',
    'm-search-words': 'sources',
    'm-cite': 'cite',
    'm-made': 'cite',
    'm-about': 'cite',
    'm-share': 'cite',
    'm-access': 'cite',
    'm-privacy': 'cite',
    'm-download': 'download',
  };
  const partOf = (id) => M_OF[id] || 'tests';
  // the part an address names: a part, or a section (by its id, with or without the q- of a question's); Tests when it names none
  const partOfArg = (a) => {
    a = String(a || '');
    return M_PARTS.some(([k]) => k === a) ? a : partOf('m-' + a);
  };
  K.methodPart = () => partOfArg(S.arg);
  const methodMenu = () =>
    `<nav class="msub" aria-label="Methods">` +
    M_PARTS.map(
      ([k, t]) =>
        `<a href="${esc(link('method', k))}"${partOfArg(S.arg) === k ? ' aria-current="page"' : ''}>${esc(t)}</a>`
    ).join('') +
    `</nav>`;
  // the sidebar on Methods: the five parts, and under the open one its sections (a question's own are left out: 40 of them)
  K.methodNav = (all) => [
    ...M_PARTS.map(([k, t]) => [`mp-${k}`, t, 1, link('method', k)]),
    ...all.filter(
      ([id, lab, lev]) =>
        lev !== 0 &&
        !/^m-(q|map)-/.test(id) &&
        partOf(id) === partOfArg(S.arg) &&
        lab !== M_PARTS.find(([k]) => k === partOfArg(S.arg))[1]
    ),
  ];
  K.sections.method = () =>
    [
      ['m-g1', 'The tests', 0],
      ['m-tests', 'How the tests work', 1],
      ['m-every', 'All tests', 1],
      ['m-questions', 'How each question was made', 1],
      ['m-parity', 'Checked against the release', 1],
      ['m-gq', 'Each question', 0],
      ...(() => {
        const P = methodPlan(),
          qs = (as) => as.filter((a) => !K.listHides(a)).map((a) => [`m-q-${a.id}`, K.listTitle(a), 1]),
          ms = (xs) => xs.map((x) => [`m-q-${x.id}`, x.title, 1]);
        return [...qs(P.main), ...ms(P.methods), ...P.tabs.flatMap((t) => [...qs(t.qs), ...ms(t.methods)])];
      })(),
      ['m-g2', 'The data', 0],
      ['m-controls', 'Controls', 1],
      ['m-data', 'Data', 1],
      ['m-sources', 'Sources', 1],
      ['m-g3', 'The site', 0],
      ['m-about', 'About', 1],
      ['m-made', 'Software and build', 1],
      ['m-cite', 'How to cite', 1],
      ['m-download', 'Download the data', 1],
      ['m-search', 'Search terms', 1],
      ['m-share', 'Sharing a link and keys', 1],
      ['m-access', 'Accessibility', 1],
      ['m-selection', 'Selections and Compared with', 1],
      ['m-privacy', 'Licenses and privacy', 1],
    ].filter(
      ([id]) =>
        (id !== 'm-parity' || D.run.parity) &&
        (id !== 'm-download' || (D.downloads || []).length) &&
        (id !== 'm-sources' || Object.values(D.attribute_specs || {}).some((x) => x.kind === 'list' && x.link))
    );
  // the Overview's sections and their questions: jumps on the tiles, links from an opened question (keeping the
  // selection and the baseline)
  K.sections.overview = () => [
    ...(selOn() ? [['view', vsOn() ? 'Your selection, against ' + vsName() : 'Your selection', 1]] : []),
    ...secList().flatMap((x) => {
      const sid = `sec-${x.name.replace(/\W+/g, '-').toLowerCase()}`,
        tileOf = (c) =>
          S.arg
            ? [
                `tile-${c.analysis}`,
                tileTitle(c),
                1,
                link('overview', c.analysis),
                A[c.analysis].family,
                A[c.analysis].family_label,
              ]
            : [
                `tile-${c.analysis}`,
                tileTitle(c),
                1,
                undefined,
                A[c.analysis].family,
                A[c.analysis].family_label,
                // a real address, so the entry can be copied and shared: it opens the question (the jump on a click stays on the page)
                link('overview', c.analysis),
              ];
      // an opened question: its own section lists the questions, the others are one line that opens their first (the list stays short)
      if (S.arg) {
        const mine = x.cards.some((c) => cardHas(c, S.arg));
        return mine
          ? [[sid, x.name, 0], ...x.cards.map(tileOf)]
          : [[sid, x.name, 1, link('overview', x.cards[0]?.analysis || '')]];
      }
      // every section lists the tiles that show (not those behind its "More on ..." fold), drawn yet or not: the list
      // comes from the site's questions, so the sidebar is the same on first paint as after scrolling
      return [
        [sid, x.name, 0, undefined, undefined, undefined, link('overview', sid.slice(4))],
        ...(x.show > 0 && !selOn() && x.cards.length > x.show ? x.cards.slice(0, x.show) : x.cards).map(tileOf),
      ];
    }),
    ...(selOn() || S.arg ? [] : (K.overviewSections || []).flatMap((f) => f())),
  ];
  // A set question whose folds stop at a ceiling: when most proteins of the universe carry the mark, no set can show a
  // fold above all proteins over the marked ones, and sets of near-identical members all sit at it. The card then says
  // so in one sentence (from its own rows: no new test) and keeps the chart behind a toggle.
  function ceilingLine(a, rows) {
    if (a.kind !== 'protein_sets' || vsOn() || selOn()) return '';
    const rs = rows.filter((r) => r.a != null && r.b != null && r.c != null && r.d != null && r.eff != null);
    if (rs.length < 3) return '';
    const marked = rs[0].a + rs[0].b,
      total = marked + rs[0].c + rs[0].d,
      best = (xs) => xs.reduce((x, y) => (y.eff > x.eff ? y : x)),
      cap = marked ? total / marked : 0;
    if (!cap || best(rs).eff < 0.9 * cap) return '';
    // the highest of the sets the tile ranks (not a set under min_set proteins), so the tile and the page name the same one
    const ranked = rs.filter((r) => rankable(r) && !EXCL.test(r.label)),
      top = best(ranked.length ? ranked : rs);
    const nSig = rs.filter((r) => r.q != null && r.q <= PADJ && r.eff > 1).length,
      what = String(a.describe || 'proteins of the universe').replace(/^(other|all) /, '');
    return (
      `<p class="note ix-ceiling">Maximum possible fold <b>${fxn(cap)}×</b> (${pcS(marked / total)} of ${esc(what)} are ${esc(W.marked)}). ` +
      `Highest: ${esc(top.label)}, ${fxn(top.eff)}×; ${int(nSig)} of ${int(rs.length)} sets > 1× (q ≤ ${PADJ}).</p>`
    );
  }
  let inFocus = false; // a question's own page: the heading above holds its title
  function cardBody(a, rows) {
    // a residue question shows every class, and so does a set question with 12 sets or fewer (a partition)
    const mark = moreMarks(a, rows),
      all = S.all.has(a.id),
      shown = shownOf(a, rows),
      own = ownClasses(a),
      ceil = ceilingLine(a, rows);
    const noun = a.kind === 'protein_sets' ? 'sets' : 'classes';
    const toggle =
      a.kind === 'protein_sets' && rows.length > 12
        ? `<button class="linkish" type="button" ` +
          `data-all="${esc(a.id)}">${
            all ? 'Show the top ' + SHOWN : 'Show all ' + int(rows.length) + ' ' + noun
          }</button>`
        : '';
    return (
      `<div class="card-body"><div class="card-head"><div>${inFocus ? '' : `<h3>${srcAbbr(a.title)}</h3>`}` +
      (`<p class="sub">${
        vsOn()
          ? `Your selection (filled) against ${esc(vsName())} (hollow)${
              a.kind === 'protein_sets' ? '' : ', ' + METHOD_PHRASE[S.m]
            }`
          : a.kind === 'protein_sets'
            ? esc(K.shortSub(a.sub))
            : esc(METHOD_PHRASE[S.m].charAt(0).toUpperCase() + METHOD_PHRASE[S.m].slice(1))
      }. <a href="#method">` +
        `How it was tested</a> · <a href="${esc(link('method', 'every', { a: a.id }))}">all tests</a></p>${
          own
            ? `<p class="sub ` +
              `own-note">${otherRows(a)}. The row marked <span class="sel-pill">Your selection</span> is the one you ` +
              `chose, so it is not compared.</p>`
            : ''
        }</div>`) +
      `${expBar(['pdf', 'svg', 'png', 'tsv'], 'exp', a.title, a.id).replace(
        /data-exp="(\w+)"/g,
        `data-exp="$1" data-aid="${esc(a.id)}"`
      )}</div>` +
      (ceil
        ? ceil +
          `<details class="ix-more" data-chart="${esc(a.id)}"${CH.has(a.id) ? ' open' : ''}><summary>Show the chart</summary>${chartHtml(chartModel(a, shown, S.m), fkeyOf(a), mark, own)}${toggle}</details>`
        : chartHtml(chartModel(a, shown, S.m), fkeyOf(a), mark, own) + toggle) +
      `</div>`
    );
  }

  // ---- Statistics: every test ----------------------------------------------------------------------------------------
  const COLS = [
    ['analysis', 'Question', (r) => r.title, false],
    ['label', 'Class or set', (r) => r.label, false],
    ['method', 'Test', (r) => methodName(r), false],
    ['a', `${cap(W.marked)} in class / all`, (r) => r.a, true],
    ['c', 'Others in class / all', (r) => r.c, true],
    ['or', 'Effect (95% CI)', (r) => r.eff ?? -1, true],
    ['log2', 'log2(OR)', (r) => K.l2(r) ?? -99, true],
    ['q', 'q', (r) => r.q ?? 2, true],
    ['dir', 'What it means', (r) => r.dir, false],
    ['strata', 'Subgroups', (r) => r.strata ?? -1, true],
  ];
  function shownStatistics() {
    // a protein-set question with no abundance repeat has its hypergeometric rows under either test
    const rows = D.rows.filter(
      (r) =>
        (!S.a || r.analysis === S.a || r.analysis === K.regionsOf[S.a]) &&
        (S.m === 'both' ||
          r.method === S.m ||
          (r.method === 'enricher' && (S.m === 'fisher' || !A[r.analysis]?.stratified))) &&
        rowHit(r)
    );
    const col =
      S.sort === 'strength'
        ? ['strength', '', (r) => Math.abs(K.l2(r) ?? 0), true]
        : COLS.find((c) => c[0] === S.sort) || COLS.find((c) => c[0] === 'q');
    rows.sort((x, y) => {
      const a = col[2](x),
        b = col[2](y);
      const c = typeof a === 'number' ? a - b : String(a).localeCompare(String(b));
      return S.desc ? -c : c;
    });
    return rows;
  }
  // Methods > Every test: the whole table of tests, with its filters and its download
  function everyTest() {
    const rows = shownStatistics();
    // the Overview's order; a map's two questions are one entry, named by its regions question
    const opts = [
      ['', 'All questions'],
      ...methodOrder()
        .filter((a) => !K.listHides(a))
        .map((a) => [a.id, K.listTitle(a)]),
    ];
    return (
      `<section id="m-every"><h3>All tests</h3>` +
      `<p class="page-sub">One row per class and test. ${gloss('q')}: Benjamini–Hochberg within each question. ` +
      `<button class="btn small" type="button" id="dl">Download TSV</button></p>` +
      `<div class="filters"><label>Question <select id="f-a">${opts
        .map(([v, t]) => `<option value="${esc(v)}"${v === S.a ? ' selected' : ''}>${esc(t)}</option>`)
        .join('')}</select></label>` +
      `<label>Test <select id="f-m">${[
        ['mantel_haenszel', 'within each protein (or abundance decile)'],
        ['fisher', 'across all proteins'],
        ...(D.models ? [['conditional_logit', 'All factors together']] : []),
        ['both', 'Both'],
      ]
        .map(
          ([v, t]) =>
            `<option value="${v}"${v === S.m ? ' selected' : ''}${BTN[v] ? ` title="${esc(BTN[v][1])}"` : ''}>${t}</option>`
        )
        .join('')}</select></label>` +
      `<label>Class <input id="f-sq" type="search" value="${esc(S.sq)}" placeholder="a class or set"></label>` +
      (`<button type="button" class="btn small" data-sort-strength aria-pressed="${S.sort === 'strength'}" title="The ` +
        `largest differences first, up or down (|log2 OR|); click again to reverse">Sort by strength${
          S.sort === 'strength' ? (S.desc ? ' ▾' : ' ▴') : ''
        }</button>`) +
      `<span class="muted">${
        rows.length === D.rows.length
          ? `${int(rows.length)} ${rows.length === 1 ? 'test' : 'tests'}`
          : `${int(rows.length)} of ${int(D.rows.length)} tests (${
              {
                mantel_haenszel: 'within-protein',
                fisher: 'across all proteins',
                conditional_logit: 'all factors together',
                both: 'both tests',
              }[S.m] || S.m
            })`
      }${selOn() ? ' (the whole dataset: the Overview tests your selection)' : ''}</span></div>` +
      (`<div class="tbl-card"><table class="tbl stat-tbl"><thead><tr>${COLS.map(
        ([k, t, , n]) =>
          `<th class="${n ? 'num' : ''}" data-sort="${k}"${
            S.sort === k ? ` aria-sort="${S.desc ? 'descending' : 'ascending'}"` : ''
          }${
            GLOSS[t.toLowerCase()]
              ? ` title="${esc(GLOSS[t.toLowerCase()])}"`
              : k === 'or'
                ? ` title="${esc(GLOSS['odds ratio'])}"`
                : ''
          }>${esc(t)}${S.sort === k ? (S.desc ? ' ▾' : ' ▴') : ''}</th>`
      ).join('')}</tr></thead>` +
        `<tbody>`) +
      rows
        .slice(0, (S.nStat ||= 200))
        .map(
          (r) =>
            `<tr data-i="${r.i}"><td>${esc(r.title)}</td><td class="wrapok" ` +
            `title="${esc(r.help)}">${esc(r.label)}</td><td>${esc(methodName(r))}</td>` +
            `<td class="num">${int(r.a)} / ${int(r.a + r.b)}</td><td class="num">${int(r.c)} / ${int(r.c + r.d)}</td>` +
            (`<td class="num">${K.dirArrow(r)}${esc(effText(r))}${
              r.lo != null ? ` <span class="muted">(${fxn(r.lo)} to ${fxn(r.hi)})</span>` : ''
            }</td><td ` +
              `class="num">${esc(K.l2fmt(r))}</td><td class="num">${fq(r.q)}</td>`) +
            `<td><span class="dir ${r.dir}">${esc(dirWord(r))}</span></td><td class="num">${r.strata != null ? int(r.strata) : ''}</td></tr>`
        )
        .join('') +
      `</tbody></table></div>` +
      (rows.length > S.nStat
        ? `<p><button class="linkish" type="button" data-stat-more>Show ${int(
            Math.min(200, rows.length - S.nStat)
          )} more of ${int(rows.length)}</button>` + ` <span class="muted">(the download has every row)</span></p>`
        : '') +
      `</section>`
    );
  }

  // ---- Method: how the tests work, the data, the parity check, how to cite --------------------------------------------
  function method() {
    const RUN = D.run,
      m = RUN.marks || {},
      sn = RUN.snapshot || {};
    const IN = D.inputs || {};
    // in the site file's order (a role's sources in the order it combines them), the reference last
    const inputs = [
      ...Object.keys(IN)
        .filter((k) => (RUN.inputs || {})[k])
        .map((k) => [k, RUN.inputs[k]]),
      ...Object.entries(RUN.inputs || {}).filter(([k]) => !IN[k]),
    ]
      .sort(([a], [b]) => (IN[a]?.use === 'the parity check') - (IN[b]?.use === 'the parity check'))
      .map(
        ([k, v]) =>
          `<tr><td class="wrapok">${esc(IN[k]?.version || k)}</td><td>${esc(IN[k]?.use || '')}</td><td ` +
          `class="wrapok">${esc(hlicence(IN[k]?.licence))}</td><td class="mono">${esc(String(v.file).split('/').pop())}</td><td ` +
          `class="mono">${esc(v.md5)}</td></tr>`
      )
      .join('');
    const dropped = [
      m.not_on_snapshot ? `${int(m.not_on_snapshot)} on other sequences (isoforms, unreviewed ` + `entries)` : '',
      m.residue_mismatch ? `${int(m.residue_mismatch)} not on a candidate residue` : '',
    ].filter(Boolean);
    const nPar = RUN.parity ? RUN.parity.checked.reduce((n, c) => n + c.rows, 0) : 0;
    const refName = (IN[RUN.parity?.reference]?.version || RUN.parity?.reference || '').replace(/\s*\(.*\)$/, '');
    const par = RUN.parity
      ? `<section id="m-parity"><h3>Checked against the published release</h3><p>The rebuild ` +
        `recomputes the published tests and compares them character by character with the statistics table of the ${esc(refName)}: ` +
        `<span class="${RUN.parity.equal ? 'ok' : ''}">${
          RUN.parity.equal ? `all ${int(nPar)} rows are identical` : 'some rows differ'
        }</span>.</p>` +
        (`<div class="tbl-card"><table class="tbl"><thead><tr><th>Question</th><th>Test</th><th class="num">Rows</th>` +
          `<th>Identical</th></tr></thead><tbody>`) +
        RUN.parity.checked
          .map(
            (c) =>
              `<tr><td>${esc(A[c.analysis]?.title || c.analysis)}${
                c.reference
                  ? ` <span class="muted">` + `(against ${esc(IN[c.reference]?.version || c.reference)})</span>`
                  : ''
              }</td><td>${esc(testName(c.analysis, c.method))}</td><td ` +
              `class="num">${int(c.rows)}</td><td>${c.equal ? '<span class="ok"><span aria-hidden="true">✓</span><span class="vh">identical</span></span>' : '<span aria-hidden="true">✗</span><span class="vh">differs</span>'}</td></tr>`
          )
          .join('') +
        '</tbody></table></div>' +
        ((RUN.parity.new || []).length
          ? `<p>New in the rebuild, so not checked: ${RUN.parity.new
              .map((id) => esc(A[id]?.title || id))
              .join(', ')}.</p>`
          : '') +
        '</section>'
      : '';
    return (
      `<div class="page-head"><h2>${esc(tabName('method', 'Methods'))}</h2></div>${methodMenu()}<div class="doc">` +
      (`<span id="m-g1"></span><section id="m-tests"><h3>How the tests work</h3><p>Each question asks whether a ${esc(W.mark)} is more ` +
        `or less likely than another ${esc(W.residue)} of the same protein to lie in a class (disordered region, domain, motif). ` +
        `Each class is tested two ways.</p><ul>`) +
      (`<li>Within each protein, its ${esc(W.marks)} are compared only with its own ${esc(W.residues)}: Mantel–Haenszel ` +
        `odds ratio, 95% confidence interval (Robins–Breslow–Greenland), continuity-corrected ` +
        `Cochran–Mantel–Haenszel test. This separates where in a protein ${esc(W.marks)} occur from which proteins were found ${esc(W.marked)}.</li>`) +
      (`<li>Across all proteins, all ${esc(W.residues)} of the ${esc(W.marked)} proteins together: ` +
        `Fisher’s exact test, Haldane–Anscombe odds ratio.</li></ul>`) +
      (`<p>Both count ${esc(W.marks)} on a protein with at least one other ${esc(W.residue)}. q: Benjamini–Hochberg ` +
        `across the classes of a question, for each test. A class counts as more or less often at q ≤ 0.05 and ` +
        `≥ 1.1×. The number shown is the odds ratio for the test within each protein and the fold for the test across all proteins.</p>`) +
      (D.analyses.some((a) => a.kind === 'protein_sets')
        ? `<p>Questions about protein classes count proteins, not ` +
          `residues. The ${esc(W.marked)} proteins in each set are compared with the other proteins of the ` +
          `question’s universe: one-sided hypergeometric test as in clusterProfiler’s enricher, ` +
          `fold enrichment, Benjamini–Hochberg q across the sets with at least one ${esc(W.marked)} protein.${
            D.analyses.some((a) => a.stratified)
              ? ` ${
                  D.analyses.every((a) => a.kind !== 'protein_sets' || a.stratified)
                    ? 'Each is'
                    : 'Those with an abundance input are'
                } repeated ` +
                `within protein-abundance deciles (Mantel–Haenszel odds ratio), because mass spectrometry ` +
                `finds abundant proteins most often. Their results are not adjusted for it; the decile estimate ` +
                `is in each row's hover.`
              : ''
          } With a selection, a set with fewer than ${K.sel.MIN_SHARED} of its proteins shows its counts and is not tested.</p>`
        : '') +
      `</section>` +
      everyTest() +
      (`<span id="m-g2"></span><section id="m-data"><h3>Data</h3><p>Sequences: ${esc(sn.release)}, ${int(sn.entries)} entries ` +
        `(FASTA MD5 <span class="mono">${esc(sn.fasta_md5)}</span>). ${D.methods_note ? esc(D.methods_note) + ' ' : ''}`) +
      (`${cap(W.marks)}: ${int(m.counted)} on ${int(m.proteins)} proteins, from ${int(m.selected)} records${
        dropped.length ? ' (' + dropped.join('; ') + ', left out)' : ''
      }. Each file ` +
        `was checked against its MD5 before it was read.</p>`) +
      (`<div class="tbl-card"><table class="tbl"><thead><tr><th>Source</th><th>Used for</th><th>License</th><th>` +
        `File</th><th>MD5</th></tr></thead><tbody>${inputs}</tbody></table></div></section>`) +
      `<span id="m-gq"></span><section id="m-questions"><h3>How each question was made</h3>` +
      `<div class="tbl-card"><table class="tbl"><thead><tr><th>Question</th><th>Made by</th></tr></thead><tbody>` +
      methodOrder()
        .map((a) => `<tr><td>${esc(a.title)}</td><td ` + `class="wrapok">${esc(madeByText(a.id))}</td></tr>`)
        .join('') +
      `</tbody></table></div></section>` +
      controlsMethod() +
      (() => {
        let g = null;
        const P = methodPlan(),
          one = (a) => (a.kind === 'count' ? K.countMethod(a.id) : questionMethod(a));
        return (
          P.main
            .map((a) => {
              const name = methodGroups.get(a.id),
                head = name && name !== g ? methodHead(name) : '';
              g = name || g;
              return head + one(a);
            })
            .join('') +
          P.parts.map((f) => f()).join('') +
          P.methods.map((x) => x.html()).join('') +
          P.tabs
            .map(
              (t) =>
                methodHead(t.name) +
                t.qs.map(one).join('') +
                t.parts.map((f) => f()).join('') +
                t.methods.map((x) => x.html()).join('')
            )
            .join('')
        );
      })() +
      par +
      '<span id="m-g3"></span>' +
      citeSection() +
      downloadSection() +
      searchSection() +
      privacySection() +
      sourcesSection() +
      (`<section id="m-made"><h3>Software and build</h3><p>The site file <span class="mono">${esc(D.site.config)}</span> ` +
        `sets the modification, sequences, regions, questions, colors and pictures. The app is PTMcontext ${esc(D.kit.version)}, built from commit ` +
        `<span class="mono">${esc(shortCommit(D.kit.commit))}</span> on ${esc(hdate(RUN.written))}. Citation, ` +
        `version and date are in <span class="mono">${esc(CIT.file || '')}</span>.</p>`) +
      (`<p>Every download includes its citation, data sources, versions, inputs and export date, printed under each ` +
        `figure and kept in the file (SVG metadata, PNG text fields, PDF properties, TSV # lines).</p></section>` +
        `</div>`)
    );
  }

  // the site's controls (D.controls): what each changes, the questions it repeats, and, for a count of independent
  // groups (distinct_at_least), which items count once together and which not at all
  function controlsMethod() {
    const cs = D.controls || [];
    if (!cs.length)
      return `<section id="m-controls"><h3>Controls</h3><p>No question on this site is repeated with a control.</p></section>`;
    const one = (c) => {
      const n = c.count,
        groups = Object.entries(n?.groups || {}),
        spec = Object.values(D.attribute_specs || {}).find((x) => n && x.column === n.column),
        nm = (v) => esc(spec?.values?.[v] || v);
      return (
        `<h4>${esc(cap(c.label))}</h4>${c.note ? `<p>${esc(c.note)}.</p>` : ''}` +
        (n
          ? `<p>A ${esc(W.mark)} counts when at least ${int(n.distinct_at_least)} independent ${n.distinct_at_least === 1 ? 'source reports' : 'sources report'} it.` +
            (groups.length
              ? ` Sources counted once together: ${groups
                  .map(([g, xs]) => `${esc(g)} (${xs.map(nm).join(', ')})`)
                  .join('; ')}.`
              : '') +
            ((n.not_counted || []).length ? ` Not counted: ${n.not_counted.map(nm).join(', ')}.` : '') +
            `</p>`
          : '') +
        `<p class="muted">Repeats: ${c.questions
          .map((q) => `<a href="${esc(link('overview', q))}">${esc(A[q]?.title || q)}</a>`)
          .join(', ')}.</p>`
      );
    };
    return (
      `<section id="m-controls"><h3>Controls</h3><p>Some questions are repeated with one change each, and each ` +
      `question's page shows its controls beside its result.</p>${cs.map(one).join('')}</section>`
    );
  }
  // a question's own Method section (#method/q-<id>): what it asks, what it is compared with and its classes
  function questionMethod(a) {
    const set = a.kind === 'protein_sets';
    const labels = Object.entries(a.labels || {}).filter(([c]) => c);
    const classes =
      labels.length && labels.length <= 40
        ? `<details><summary>Its ${set ? 'sets' : 'classes'} (${int(labels.length)})</summary>` +
          `<dl class="qm-classes">${labels
            .map(([c, l]) => `<dt>${esc(l || c)}</dt><dd>${esc((a.help || {})[c] || '')}</dd>`)
            .join('')}</dl></details>`
        : '';
    return (
      `<section id="m-q-${esc(a.id)}" class="qm"><h3>${esc(a.title)}</h3>` +
      (a.question ? `<p class="qm-q">${esc(a.question)}</p>` : '') +
      (a.sub ? `<p>${esc(a.sub)}.</p>` : '') +
      (a.describe && a.describe !== D.site.default_background
        ? `<p>${set ? 'Background: ' : ''}${esc(a.describe)}.</p>`
        : '') +
      classes +
      (`<p class="qm-links"><a href="${esc(link('overview', a.id))}">Its figure</a> · <a href="${esc(link('method', 'every', { a: a.id }))}">Its tests</a>` +
        `</p></section>`)
    );
  }

  // ---- citing, and provenance: every export carries the same block -----------------------------------------------------
  const CIT = D.citation || {};
  const EXP_HELP = {
    pdf: 'PDF: vector, fonts embedded, with its citation and sources',
    svg: 'SVG: vector, editable, with its citation and sources in the file',
    png: 'PNG at 300 dpi, with its citation and sources in the image and its text fields',
    tsv: 'TSV: the rows, with # header lines on their source and how to cite them',
  };
  const shortCommit = (c) =>
    c ? c.replace(/-dirty$/, '').slice(0, 7) + (c.endsWith('-dirty') ? '+changes' : '') : 'not recorded';
  const stamp = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const pageUrl = () => location.href;
  const doiTxt = (d) => (d ? ` doi:${d}` : '');
  function citeText() {
    const parts = [];
    if (CIT.preferred) parts.push(CIT.preferred.text + doiTxt(CIT.preferred.doi));
    (CIT.references || []).forEach((r) => parts.push(r.text + doiTxt(r.doi)));
    return parts.join('\n');
  }
  function testWords(m) {
    return (
      (m === 'fisher'
        ? `Across all proteins: the ${W.marks} in each class against all the other ${W.residues} of the ${W.marked} proteins ` +
          `(two-sided Fisher’s exact test, Haldane–Anscombe odds ratio).`
        : `Within each protein: its ${W.marks} are compared only with its own ${W.residues} (Mantel–Haenszel ` +
          `odds ratio with 95% confidence interval, continuity-corrected Cochran–Mantel–Haenszel test).`) +
      (` Only ${W.marks} on proteins with another ${W.residue} are counted. q is Benjamini–Hochberg across the ` +
        `classes. Red: more often (q ≤ 0.05 and at least 1.1×). Slate: less often. Gray: about the same (q ≤ 0.05 but within 1.1×). Hollow: ${DIR_WORDS.ns}.`)
    );
  }
  function setWords(a) {
    return (
      `One-sided hypergeometric test, as clusterProfiler’s enricher, of the ${markedUnits(a.id)} in each set ` +
      `against ${/^all\b/.test(a.describe || '') ? '' : 'the '}${
        a.describe || 'other proteins of the universe'
      }. Fold enrichment is the share of ${markedUnits(a.id)} in the set ` +
      `over the share of all ${setUnit(a.id)} in it; fold and q are not adjusted for protein abundance. q is ` +
      `Benjamini–Hochberg across the sets with at least one of them. Within abundance deciles (an estimate, where shown): a Mantel–Haenszel odds ` +
      `ratio across deciles (proteins with no PaxDb value are one more group), asking whether an enrichment holds among proteins of similar abundance.`
    );
  }
  function provenance(extra = {}) {
    const RUN = D.run;
    return {
      site: D.site.name,
      site_config: D.site.config,
      version: CIT.version || '',
      date: CIT.date || '',
      doi: CIT.doi || '',
      data_release: releaseText(),
      licence: CIT.licence || '',
      cite: CIT.preferred ? CIT.preferred.text + doiTxt(CIT.preferred.doi) : '',
      data_sources: (CIT.references || []).map((r) => r.text + doiTxt(r.doi)),
      software: `PTMcontext ${D.kit.version}`,
      commit: D.kit.commit || '',
      run: RUN.written,
      sequences: RUN.snapshot,
      marks: RUN.marks,
      inputs: Object.fromEntries(
        Object.entries(RUN.inputs || {}).map(([k, v]) => [k, { file: String(v.file).split('/').pop(), md5: v.md5 }])
      ),
      roles: RUN.roles,
      parity: RUN.parity ? { reference: RUN.parity.reference, equal: RUN.parity.equal } : null,
      questions: madeBy(),
      trusted_plugins: RUN.trusted_plugins || [],
      selection:
        selOn() && K.sel.data() ? { text: K.sel.describe(), marks: K.sel.nMarks(), proteins: K.sel.nProteins() } : null,
      exported: stamp(),
      from: pageUrl(),
      ...extra,
    };
  }
  // which code made each question: a built-in layer, one made from the site file's parameters, a trusted plugin (with
  // its package and version), or a protein-set test
  function madeBy() {
    return Object.fromEntries(
      Object.entries(D.run.analyses || {}).map(([aid, x]) => [
        aid,
        x.test === 'protein_sets'
          ? { test: 'protein_sets', sets: x.sets }
          : { layer: x.layer, origin: x.origin, ...(x.with ? { with: x.with } : {}) },
      ])
    );
  }
  const madeByText = (aid) => {
    const x = (D.run.analyses || {})[aid];
    if (!x) return '';
    return x.test === 'protein_sets'
      ? `protein-set ` + `test of the ${x.sets} input`
      : `layer ${x.layer} (${x.origin})${x.with ? ', made with the parameters of its definition' : ''}`;
  };
  // a label read inside a sentence: lower case, except one that names something ('PubMed IDs')
  const lcLabel = (t) => (/[A-Z]/.test(String(t).slice(1)) ? t : String(t).toLowerCase());
  const PAGE_LABEL = 'Page:';
  // `dois`: a set of lower-case DOIs, to list only the data sources a figure rests on (and the site's own datasets); else all
  // the references a figure rests on, declared in website.figure_cites by the figure's file-name key (a key also names the figures
  // whose key starts with it and an underscore: changes_at for changes_at_more); null: not declared
  function figDois(key) {
    const c = D.figure_cites;
    if (!c || !key) return null;
    const k = c[key]
      ? key
      : Object.keys(c)
          .filter((x) => key.startsWith(x + '_'))
          .sort((a, b) => b.length - a.length)[0];
    return k ? c[k] : null;
  }
  function creditLines(dois) {
    if (Array.isArray(dois)) dois = new Set(dois.map((d) => String(d).toLowerCase()));
    const sn = D.run.snapshot || {};
    const lines = [];
    const refs =
      dois == null ? CIT.references || [] : (CIT.references || []).filter((r) => dois.has(String(r.doi).toLowerCase())); // the release is on the Data line
    if (CIT.preferred) lines.push(`Cite: ${CIT.preferred.text}${doiTxt(CIT.preferred.doi)}`);
    if (refs.length) lines.push('Data sources: ' + refs.map((r) => r.short + doiTxt(r.doi)).join('; '));
    if (releaseText()) lines.push(`Data: ${releaseText()}`);
    lines.push(
      `${appText()}${CIT.version && CIT.date ? ' (' + hdate(CIT.date) + ')' : ''} · ${D.site.name}${
        sn.release ? ' · ' + sn.release : ''
      }`
    );
    if (selOn() && K.sel.data())
      lines.push(`Selection: ${K.sel.describe()} (${K.sel.nMarks()} ${K.sel.nMarks() === 1 ? W.mark : W.marks})`);
    // the commit and the FASTA MD5 are not in the strip: they are in the file's metadata (provenance()); the page's full
    // address (view, filters, protein, section) is, so the figure can be traced back to it
    // (the folds the reader had open are not part of what the figure shows: `open=` is left out of the address)
    if (typeof location !== 'undefined' && /^https?:/.test(location.href))
      lines.push(
        `${PAGE_LABEL} ${location.href.replace(/([?&])open=[^&#]*(&|$)/, (m, a, b) => (b ? a : '')).replace(/[?&]$/, '')}`
      );
    lines.push(`Exported ${hdate(stamp())}${CIT.licence ? ' · license ' + hlicence(CIT.licence) : ''}`);
    return lines;
  }
  // the data release the explorer reads (website.dataset): "v1.7.0 (2026-11-21), doi:10.5281/zenodo.24429699"
  // the two versions every page and file names, each with a label: "App: PTMcontext 0.6.0" and
  // "Data: PTM_Pipeline v1.7.0 (doi:10.5281/zenodo.24429699)"
  const appText = () => `App: PTMcontext ${D.kit.version}`;
  const releaseText = () => {
    const ds = D.dataset;
    return ds && ds.version
      ? `${ds.label ? ds.label + ' ' : ''}${ds.version}${ds.doi ? ' (doi:' + ds.doi + ')' : ''}`
      : '';
  };
  // the release's data dictionary, from the site's Download list: "data_dictionary.tsv in PTM_Pipeline release v1.7.0"
  const dictionaryText = () => {
    const ds = D.dataset,
      d = (D.downloads || []).find((x) => /dictionary/i.test(x.label || '')),
      repo = /github(?:usercontent)?\.com\/[^/]+\/([^/]+)/.exec((ds && ds.url) || (d && d.url) || '');
    return ds && ds.version && d
      ? `${String(d.url).split('/').pop()}, release ${ds.version}${repo ? ' of ' + repo[1] : ''}`
      : '';
  };
  function preamble(title, what) {
    const RUN = D.run,
      sn = RUN.snapshot || {};
    const inputs = Object.entries(RUN.inputs || {})
      .map(([k, v]) => `${k} ${v.md5}`)
      .join(', ');
    return (
      [
        `# ${D.site.name}${D.variant ? ' (' + D.variant.label + ')' : ''}: ${title}`,
        `# What: ${what}`,
        D.variant
          ? `# Variant: ${D.variant.label}${D.variant.description ? ': ' + D.variant.description : ''}. Not the ` +
            `main release's set of sites; do not mix the two.`
          : null,
        CIT.preferred ? `# Cite: ${CIT.preferred.text}${doiTxt(CIT.preferred.doi)}` : null,
        ...(CIT.references || []).map((r) => `# Data source: ${r.text}${doiTxt(r.doi)}`),
        releaseText() ? `# Data: ${releaseText()}` : null,
        dictionaryText() ? `# Column definitions: the release's columns are defined in ${dictionaryText()}` : null,
        `# ${appText()} (commit ${D.kit.commit || 'not recorded'}${CIT.version && CIT.date ? '; released ' + hdate(CIT.date) : ''}); run ${RUN.written}`,
        `# Site: ${D.site.name}${CIT.licence ? '; license ' + hlicence(CIT.licence) : ''}`,
        `# Sequences: ${sn.release} (${int(sn.entries)} entries, FASTA MD5 ${sn.fasta_md5})`,
        `# Inputs (MD5): ${inputs}`,
        `# Questions: how each was made is in Methods, under How each question was made${
          (RUN.trusted_plugins || []).length ? `; trusted plugins: ${RUN.trusted_plugins.join(', ')}` : ''
        }`,
        selOn() && K.sel.data()
          ? `# Selection: ${K.sel.describe()} (${int(K.sel.nMarks())} ${K.sel.nMarks() === 1 ? W.mark : W.marks} on ${int(K.sel.nProteins())} ${
              K.sel.nProteins() === 1 ? 'protein' : 'proteins'
            }); ${K.sel.testable() ? 'tested in this browser (exploratory)' : 'too small to test'}`
          : null,
        `# Exported: ${stamp()} from ${pageUrl()}`,
      ]
        .filter(Boolean)
        .join('\n') + '\n'
    );
  }
  const g6 = (v) => (v == null ? '' : String(+Number(v).toPrecision(6)));
  // a selection, in words, for the figures and tables made from it
  // rows: the question's rows, when the figure counts with them; the tests count only the marks on a protein with another candidate
  // residue, so a smaller count than the selection's is said, not left to the column heads
  const selWords = (rows) =>
    selOn() && K.sel.data()
      ? smallSel()
        ? `. ${smallText().replace(/\.$/, '')}`
        : `. Your selection: ${K.sel.describe()} (${int(K.sel.nMarks())} ${K.sel.nMarks() === 1 ? W.mark : W.marks} on ${int(K.sel.nProteins())} protein${K.sel.nProteins() === 1 ? '' : 's'}${((
            n
          ) =>
            n && n < K.sel.nMarks() && !vsOn()
              ? `; ${int(n)} of them,` + ` on proteins with another ${W.residue}, are the ones counted`
              : '')(Math.max(0, ...(rows || []).filter((r) => r.a != null && r.b != null).map((r) => r.a + r.b)))}), ${
            vsOn() ? `against ${vsName()} (${METHOD[S.m] || 'across all proteins'}) in the browser; ` : ''
          }exploratory, not adjusted for the other selections tried`
      : '';
  // every TSV row says which test made it, the data version and the selection, so a row read alone is still cited
  const SET_TEST = 'one-sided hypergeometric test (fold enrichment), q Benjamini-Hochberg';
  const selText = () => (selOn() && K.sel.data() && !smallSel() ? K.sel.describe() || 'selection' : 'whole dataset');
  const TAIL_HEAD = ['data_version', 'selection'];
  // the version of the data (the release the explorer reads), not of the app
  // tsvCell: a value as one cell of a TSV (a tab or line break in it becomes a space; none is empty)
  const tsvCell = (v) => String(v ?? '').replace(/[\t\r\n]+/g, ' ');
  const tail = () => [(D.dataset && D.dataset.version) || CIT.version || '', selText()];
  function cardTsv(aid, m) {
    const a = A[aid];
    // the rows the figure shows: the selection's, or, for one too small to test, the whole dataset's (the preamble says so)
    const tsvRows = (m1) => (smallSel() ? rowsFor(a, m1) : rowsOf(a, m1));
    if (a.kind === 'protein_sets') {
      const rows = tsvRows('enricher')
        .slice()
        .sort((x, y) => x.p - y.p);
      const head = [
        'set',
        'set_id',
        'fold_enrichment',
        'p',
        'q',
        `${W.marked}_proteins_in_set`,
        `${W.marked}_proteins`,
        'other_proteins_in_set',
        'other_proteins',
        'share_in_set',
        'share_in_others',
        'odds_ratio_within_abundance_deciles',
        'ci_low',
        'ci_high',
        'q_within_abundance_deciles',
        'reading',
        'test',
        ...TAIL_HEAD,
      ];
      return (
        preamble(a.title, `${a.question} One row per set tested: ${a.sub}${selWords()}. ${setWords(a)}`) +
        head.join('\t') +
        '\n' +
        rows
          .map((r) => {
            const st = (!r.selection && STRAT[aid + '\u0000' + r.category]) || {};
            return [
              r.label,
              r.category,
              g6(r.eff),
              g6(r.p),
              g6(r.q),
              r.a,
              r.a + r.b,
              r.c,
              r.c + r.d,
              g6(share1(r)),
              g6(share2(r)),
              g6(st.eff),
              g6(st.lo),
              g6(st.hi),
              g6(st.q),
              dirWord(r),
              SET_TEST,
              ...tail(),
            ].join('\t');
          })
          .join('\n') +
        '\n'
      );
    }
    const rows = tsvRows(m)
      .slice()
      .sort((x, y) => (y.or ?? -1) - (x.or ?? -1));
    const head = [
      'class',
      'class_code',
      'definition',
      'test',
      'fold',
      'odds_ratio',
      'ci_low',
      'ci_high',
      'p',
      'q',
      `${W.marks.replace(/\W+/g, '_')}_in_class`,
      `${W.marks.replace(/\W+/g, '_')}_total`,
      `other_${W.residues.replace(/\W+/g, '_')}_in_class`,
      `other_${W.residues.replace(/\W+/g, '_')}_total`,
      'share_in_class',
      'share_in_others',
      'proteins',
      'reading',
      ...TAIL_HEAD,
    ];
    return (
      preamble(
        `${a.title}, ${METHOD[m]}`,
        `${a.question} One row per class: ${a.sub}, ${METHOD_PHRASE[m]}${selWords()}. ${testWords(m)} ${FOLD_WORDS}`
      ) +
      head.join('\t') +
      '\n' +
      rows
        .map((r) =>
          [
            r.label,
            r.category,
            r.help,
            METHOD[r.method] || r.method,
            g6(foldOf(r)),
            g6(r.or),
            g6(r.lo),
            g6(r.hi),
            g6(r.p),
            g6(r.q),
            r.a,
            r.a + r.b,
            r.c,
            r.c + r.d,
            g6(share1(r)),
            g6(share2(r)),
            r.strata ?? '',
            dirWord(r),
            ...tail(),
          ].join('\t')
        )
        .join('\n') +
      '\n'
    );
  }
  // the fold, in every download: for a residue row, the class's share among the marks
  // over its share among the comparison residues (pooled counts); for a protein set, its fold enrichment
  const FOLD_WORDS =
    `fold: the share of the class among the ${W.marks} over its share among the comparison (pooled counts); the odds ` +
    `ratio is the test's effect, and the number the page shows for a test within each protein.`;
  // a protein set's fold, also on its row tested within abundance deciles (the tile shows the fold with that test)
  const foldOfRow = (r) => {
    if (foldOf(r) != null) return foldOf(r);
    if (SETS(r.analysis) && r.method === 'mantel_haenszel') {
      const e = D.rows.find((x) => x.analysis === r.analysis && x.category === r.category && x.method === 'enricher');
      return e?.fold ?? null;
    }
    return null;
  };
  // what a, b, c and d count, for each kind of test among the rows of a table
  function countWords(rows) {
    const kinds = new Set(rows.map((r) => (SETS(r.analysis) ? 'set:' : '') + r.method)),
      out = [];
    if ([...kinds].some((k) => !k.startsWith('set:')))
      out.push(
        `Residue questions (within each protein, across all proteins, within studies): a and b count the ${W.marks} ` +
          `in and outside the class; c and d the other ${W.residues} in and outside it (of the same protein, within ` +
          `each protein; of all ${W.marked} proteins, across all proteins).`
      );
    if (kinds.has('set:enricher') || kinds.has('set:mantel_haenszel'))
      out.push(
        `Protein sets: a and b count the ${W.marked} proteins in and outside the set; c and d the other proteins of ` +
          `the background (its column) in and outside it. The fold enrichment row is a one-sided hypergeometric test; ` +
          `the row "each abundance decile a stratum" is the same counts tested within abundance deciles ` +
          `(Mantel–Haenszel odds ratio).`
      );
    return out.join(' ');
  }
  function statisticsTsv(rows) {
    const lines = D.statistics_tsv.replace(/\n$/, '').split('\n');
    return (
      preamble(
        S.a ? `all tests, ${A[S.a]?.title || S.a}` : 'all tests',
        `the ${rows.length} tests shown${S.sq ? ' for "' + S.sq + '"' : ''}${
          S.m !== 'both' ? ' (' + METHOD[S.m] + ')' : ''
        }, in the ` +
          `columns of the release’s statistics table, and the fold. ${countWords(rows)} ` +
          `${rows.some((r) => !SETS(r.analysis)) ? testWords('mantel_haenszel') + ' ' + testWords('fisher').split(' Only ')[0] : ''} ` +
          FOLD_WORDS
      ) +
      lines[0] +
      '\tfold\n' +
      rows.map((r) => lines[r.i + 1] + '\t' + g6(foldOfRow(r))).join('\n') +
      '\n'
    );
  }

  // ---- a figure: one SVG for every format, with its credit -----------------------------------------------------------
  // every output (figure SVG, PNG and PDF, card and page exports, print) is set in the site's body face (Inter), with an Arial-like
  // fallback where a viewer lacks it; PNG and PDF carry Inter itself, so the text measured here is the text drawn
  const FF = "Inter, Arial, 'Helvetica Neue', Helvetica, 'Liberation Sans', sans-serif",
    FFH = FF;
  const PAL = {
    ink: '#111827',
    muted: '#5f6f78',
    line: '#e3e8ea',
    one: '#8a979e',
    more: '#b42318',
    less: '#334155',
    same: '#8a96a0',
    ns: '#ffffff',
    bg: '#ffffff',
  };
  // a protein's gene, with its accession where another protein here has the same gene (H3)
  let GENES = null;
  const protName = (i) => {
    if (!GENES) {
      GENES = new Map();
      D.proteins.forEach((p) => GENES.set(p[1], (GENES.get(p[1]) || 0) + 1));
    }
    const [acc, gene] = D.proteins[i] || [];
    return gene ? (GENES.get(gene) > 1 ? `${gene} (${acc})` : gene) : acc || '';
  };
  const NUC = { rna: '#7B4FBF', dna: '#B7791F' }; // RNA and DNA in every figure and viewer
  // the site's accent for exports (which sit on white: the light theme's) and a pale tint of it, from the site file's
  // website.accent; a neutral grey where the page has none
  const accent = () => {
    const v = (getComputedStyle(document.documentElement).getPropertyValue('--accent-l') || '').trim();
    return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v) ? v : '#4b5563';
  };
  const accentSoft = (t = 0.86) => {
    const h = accent().slice(1),
      x = h.length === 3 ? [...h].map((c) => c + c) : h.match(/../g);
    return (
      '#' +
      x
        .map((c) =>
          Math.round(parseInt(c, 16) * (1 - t) + 255 * t)
            .toString(16)
            .padStart(2, '0')
        )
        .join('')
    );
  };
  const mctx = document.createElement('canvas').getContext('2d');
  const tw = (t, size, weight = 400, fam = FF) => {
    mctx.font = `${weight} ${size}px ${fam}`;
    return mctx.measureText(t).width;
  };
  // axis labels that would overlap: the 1× (or, on a linear axis, the label nearest the middle) stays, then the labels nearest
  // to it that still clear those kept by `gap` px. items: [{x: 0..1, lab, minor?, w?}] (w: the label's width in px, else measured
  // at `size`); width: the axis's px. Returns the items kept, in their order.
  function thinTicks(items, width, size = 10, gap = 5) {
    const one = items.find((t) => t.lab === '1×'),
      mid = one ? one.x : 0.5,
      wOf = (t) => (t.w != null ? t.w : tw(t.lab, size));
    const order = [...items].sort(
      (p, q) =>
        (q === one) - (p === one) || !!p.minor - !!q.minor || Math.abs(p.x - mid) - Math.abs(q.x - mid) || p.x - q.x
    );
    const kept = [];
    for (const t of order) {
      const c = t.x * width,
        h = wOf(t) / 2;
      if (t === one || kept.every((u) => Math.abs(c - u.x * width) >= h + wOf(u) / 2 + gap)) kept.push(t);
    }
    return items.filter((t) => kept.includes(t));
  }
  // on the page: the axis labels of a chart or a tile that overlap at the width they are drawn at are hidden (the 1× stays),
  // again when the window changes
  function thinAxesDom(root = document) {
    root.querySelectorAll('.qaxis .ticks, .fr-ax .tk').forEach((box) => {
      const els = [...box.children];
      els.forEach((e) => e.classList.remove('th'));
      const width = box.getBoundingClientRect().width;
      if (!width) return;
      const shown = els
        .filter((e) => getComputedStyle(e).visibility !== 'hidden')
        .map((e) => ({
          e,
          lab: e.textContent.trim(),
          x: parseFloat(e.style.left) / 100,
          minor: e.classList.contains('minor'),
          w: e.getBoundingClientRect().width,
        }));
      const kept = new Set(thinTicks(shown, width, 10, 4));
      shown.forEach((t) => t.e.classList.toggle('th', !kept.has(t)));
    });
  }
  (K.afterRender ||= []).push(() => thinAxesDom());
  let thinPending = 0;
  addEventListener('resize', () => {
    cancelAnimationFrame(thinPending);
    thinPending = requestAnimationFrame(() => thinAxesDom());
  });
  function wrap(text, width, size, weight, fam) {
    const out = [];
    let cur = '';
    // a word wider than the line (a long address) is cut into pieces that fit
    const words = String(text)
      .split(/\s+/)
      .flatMap((word) => {
        if (tw(word, size, weight, fam) <= width) return [word];
        const pieces = [];
        let piece = '';
        for (const ch of word) {
          if (piece && tw(piece + ch, size, weight, fam) > width) {
            pieces.push(piece);
            piece = '';
          }
          piece += ch;
        }
        return piece ? [...pieces, piece] : pieces;
      });
    for (const word of words) {
      const t = cur ? cur + ' ' + word : word;
      if (!cur || tw(t, size, weight, fam) <= width) cur = t;
      else {
        out.push(cur);
        cur = word;
      }
    }
    if (cur) out.push(cur);
    return out;
  }
  // the text cut to a width with an ellipsis; slack widens its measure for a wider face than the export's (a reader's fallback)
  function fit(t, w, size, weight = 400, slack = 1.12) {
    t = String(t);
    if (tw(t, size, weight) * slack <= w) return t;
    let lo = 0,
      hi = t.length;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (tw(t.slice(0, m) + '…', size, weight) * slack <= w) lo = m;
      else hi = m - 1;
    }
    return t.slice(0, lo).trimEnd() + '…';
  }
  // shared small helpers (K.foldLab, K.clip, K.plain, K.isDark), for every module
  // foldLab: the axis label of a fold change 2 ** k, "4×" or "1/4×"
  const foldLab = (k) => `${k >= 0 ? 2 ** k : '1/' + 2 ** -k}×`;
  // clip: a string cut to at most n characters, the last an ellipsis (a fixed count; K.fit cuts to a measured width)
  const clip = (s, n) => (String(s).length > n ? String(s).slice(0, n - 1) + '…' : String(s));
  // plain: the text of some markup, the tags dropped (each as a space) and the white space collapsed
  const plain = (h) =>
    String(h ?? '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  // isDark: whether the page shows the dark theme (the reader's choice, else the system's)
  const isDark = () => {
    const t = document.documentElement.dataset.theme;
    return t === 'dark' || (t !== 'light' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  };
  // a figure's lines are wrapped to this much less than the width: its text is measured in the export's Arial-like face, and a
  // wider one a reader's system falls back to (Verdana, DejaVu Sans) must still end inside the figure
  const WSL = 1.18;
  // the credit as a strip of its own at the foot of an exported figure: a gap, a thin rule, then the lines in <g id="credit">,
  // so it can be cropped off (the PNG also keeps the citation in its metadata). Returns the SVG and the y below the strip.
  function creditStrip(P, y, Wd, size = 10.2, lh = 14.5, dois, floor = 0) {
    // the credit is set small, so it does not take the figure (the whole list of the site's sources, when the figure's own are not
    // known, most of all)
    size = Math.max(Math.min(size, dois == null ? 8.2 : 8.8), floor);
    lh = size * 1.28;
    const ry = y + 14,
      out = [`<line x1="${P}" x2="${Wd - P}" y1="${ry}" y2="${ry}" stroke="${PAL.line}" stroke-width="0.75"/>`];
    let ty = ry + 7 + size;
    creditLines(dois).forEach((line) =>
      wrap(line, (Wd - 2 * P) / (dois == null ? 1.06 : WSL), size).forEach((t) => {
        out.push(`<text x="${P}" y="${ty.toFixed(1)}" font-size="${size}" fill="${PAL.muted}">${esc(t)}</text>`);
        ty += lh;
      })
    );
    return { svg: `<g id="credit">${out.join('')}</g>`, y: ty - lh + 4 };
  }
  // a question's figure for its exports: the chart the page shows (chartModel), drawn as one SVG, with the test and the
  // credit under it
  function figure(aid, m) {
    const a = A[aid],
      sets = a.kind === 'protein_sets',
      all = chartRows(a, m, cardOf(a.id), smallSel()),
      rows = shownOf(a, all),
      M = chartModel(a, rows, m);
    const Wd = 860,
      P = 20,
      LW = 236,
      C1 = 350,
      C2 = 442,
      X0 = 462,
      X1 = 728,
      VX = 814,
      ink2 = '#374151';
    const X = (v) => X0 + M.axis.X(v) * (X1 - X0),
      r1 = (v) => v.toFixed(1);
    const title = a.title,
      sub =
        (M.vs ? `${a.title}: your selection against ${vsName()}` : sets ? a.sub : `${a.sub}, ${METHOD_PHRASE[m]}`) +
        selWords(rows);
    const parts = [],
      gp = [],
      rp = [],
      gaps = [];
    const T = (x, y, t, o = {}, to = parts) =>
      to.push(
        `<text x="${r1(x)}" y="${r1(y)}" font-size="${o.size || 11.5}"${
          o.weight ? ` font-weight="${o.weight}"` : ''
        }${o.fam ? ` font-family="${o.fam}"` : ''}${
          o.anchor ? ` text-anchor="${o.anchor}"` : ''
        }${o.ls ? ` letter-spacing="${o.ls}"` : ''} fill="${o.fill || PAL.ink}"${o.halo ? ' stroke="#ffffff" stroke-width="3" stroke-linejoin="round" paint-order="stroke"' : ''}>${o.raw || esc(t)}</text>`
      );
    // text cut to a width, with an ellipsis
    const fit = (t, w, size) => {
      if (tw(t, size) <= w) return t;
      let u = t;
      while (u.length > 1 && tw(u + '…', size) > w) u = u.slice(0, -1);
      return u.trimEnd() + '…';
    };
    T(P, 30, title, { size: 17, weight: 'bold', fam: FFH });
    const subLines = wrap(sub, Wd - 2 * P, 11.5).slice(0, 5);
    subLines.forEach((t, k) => T(P, 49 + k * 15, t, { size: 11.5, fill: PAL.muted }));
    let y = 49 + subLines.length * 15 + 8;
    // the column heads, as on the page
    const one = M.sets && !M.vs,
      heads = (one ? M.cols.slice(0, 1) : M.cols).map((c) => [
        ...wrap(one ? `${c} in term` : c, 86, 10.2, 700).slice(0, 2),
        one ? `overall ${overallRate(M.rows)}` : `in ${M.cls} / all`,
      ]),
      hh = Math.max(...heads.map((l) => l.length)) * 13.5;
    heads.forEach((ls, k) =>
      ls.forEach((t, j) =>
        T(k || one ? C2 : C1, y + hh - (ls.length - 1 - j) * 13.5, t, {
          size: 10.2,
          weight: j === ls.length - 1 ? null : 'bold',
          anchor: 'end',
          fill: PAL.muted,
        })
      )
    );
    T(VX, y + hh, M.valHead, { size: 10.2, weight: 'bold', anchor: 'end', fill: PAL.muted });
    y += hh + 5;
    parts.push(`<line x1="${P}" x2="${Wd - P}" y1="${y}" y2="${y}" stroke="${PAL.line}"/>`);
    y += 3;
    const top = y;
    M.items.forEach((it) => {
      if (!it.r) {
        y += 5;
        if (y - 5 > top) rp.push(`<line x1="${P}" x2="${Wd - P}" y1="${y}" y2="${y}" stroke="${PAL.line}"/>`);
        if (it.head) {
          T(P, y + 14, it.head.toUpperCase(), { size: 10.2, weight: 'bold', fill: PAL.muted, ls: 0.4 }, rp);
          y += 20;
        } else y += 3;
        return;
      }
      const r = it.r;
      // its name (two lines at most), then its meaning where there is room
      let name = wrap(r.label, LW, 11.5);
      if (name.length > 2) name = [name[0], fit(name.slice(1).join(' '), LW, 11.5)];
      const h = Math.max(sharePair(r) && !r.vs ? 35 : 22, name.length * 15 + 8),
        yc = y + h / 2;
      name.forEach((t, k) => {
        const last = k === name.length - 1,
          room = LW - tw(t, 11.5) - tw(' · ', 10.5);
        const help =
          last && shortHelp(r) && room > 30
            ? `<tspan fill="${PAL.muted}" font-size="10.5"> · ${esc(fit(r.help, room, 10.5))}</tspan>`
            : '';
        T(P, yc + 4 - (name.length - 1) * 7.5 + k * 15, '', { raw: esc(t) + help }, rp);
      });
      if (one) T(C2, yc + 4, termCount(r), { size: 10.5, anchor: 'end', fill: PAL.muted }, rp);
      else {
        T(C1, yc + 4, `${kfmt(r.a)} / ${kfmt(r.a + r.b)}`, { size: 10.5, anchor: 'end', fill: PAL.muted }, rp);
        T(C2, yc + 4, `${kfmt(r.c)} / ${kfmt(r.c + r.d)}`, { size: 10.5, anchor: 'end', fill: PAL.muted }, rp);
      }
      const col = r.dir === 'more' || r.dir === 'less' || r.dir === 'same' ? PAL[r.dir] : PAL.muted;
      if (r.vs) {
        rp.push(
          `<line x1="${r1(X(share2(r)))}" x2="${r1(X(share1(r)))}" y1="${yc}" y2="${yc}" stroke="${col}" stroke-width="1.6" ` +
            `stroke-linecap="round"/>` +
            (`<circle cx="${r1(X(share2(r)))}" cy="${yc}" r="4" fill="${PAL.bg}" stroke="${PAL.muted}" stroke-width="1.5"/>` +
              `<circle cx="${r1(X(share1(r)))}" cy="${yc}" r="4.6" fill="${col}" stroke="${PAL.bg}" stroke-width="1.5"/>`)
        );
      } else if (r.eff != null) {
        const a1 = X(1),
          a2 = X(valOf(r)),
          ns = r.dir === 'ns',
          ci = ciOf(r);
        rp.push(
          `<rect x="${r1(Math.min(a1, a2))}" y="${yc - 5}" width="${r1(Math.max(1, Math.abs(a2 - a1)))}" height="10" ` +
            `rx="1.5" fill="${ns ? PAL.bg : col}" stroke="${col}" stroke-width="${ns ? 1.2 : 0}"/>`
        );
        if (ci)
          rp.push(
            `<line x1="${r1(X(ci[0]))}" x2="${r1(X(ci[1]))}" y1="${yc}" y2="${yc}" stroke="${ink2}" stroke-width="1.2"/>` +
              ci
                .map(
                  (v) =>
                    `<line x1="${r1(X(v))}" x2="${r1(X(v))}" y1="${yc - 3}" y2="${yc + 3}" stroke="${ink2}" stroke-width="1.2"/>`
                )
                .join('')
          );
      }
      if (r.ref && r.ref.eff != null)
        rp.push(
          `<line x1="${r1(X(valOf(r.ref)))}" x2="${r1(X(valOf(r.ref)))}" y1="${yc - 7.5}" y2="${yc + 7.5}" stroke="${PAL.ink}" stroke-width="2"/>`
        );
      const strong = !r.vs && (r.dir === 'more' || r.dir === 'less');
      T(
        VX,
        yc + (sharePair(r) && !r.vs ? -2 : 4),
        valText(r),
        { size: 11, anchor: 'end', weight: strong ? 'bold' : null, fill: strong ? PAL[r.dir] : PAL.muted },
        rp
      );
      if (sharePair(r) && !r.vs) {
        // beneath the bar, its interval and the reference mark, which end at yc + 7.5
        T(VX, yc + 17.5, sharePair(r), { size: 10.2, anchor: 'end', fill: PAL.muted, halo: true }, rp);
        gaps.push([VX - tw(sharePair(r), 10.2) - 2, VX + 2, yc + 7.5, yc + 20.5]);
      }
      y += h;
    });
    M.axis.ticks.forEach((t) =>
      gp.push(
        vLine(
          r1(X0 + t.x * (X1 - X0)),
          top,
          y + 2,
          gaps,
          `stroke="${M.axis.log && t.lab === '1×' ? PAL.one : PAL.line}" stroke-width="${M.axis.log && t.lab === '1×' ? 1.2 : 1}"`
        )
      )
    );
    parts.push(...gp, ...rp);
    thinTicks(M.axis.ticks, X1 - X0, 10).forEach((t) =>
      T(X0 + t.x * (X1 - X0), y + 15, t.lab, { size: 10, anchor: 'middle', fill: PAL.muted })
    );
    y += 15;
    wrap(M.axisTitle, X1 - X0 + 150, 10.5).forEach((t) => {
      y += 14;
      T((X0 + X1) / 2, y, t, { size: 10.5, anchor: 'middle', fill: PAL.muted });
    });
    // the legend, as under the page's chart
    y += 20;
    let lx = P;
    const sw = {
      more: (x) => `<rect x="${x}" y="${y - 8}" width="16" height="8" rx="1.5" fill="${PAL.more}"/>`,
      less: (x) => `<rect x="${x}" y="${y - 8}" width="16" ` + `height="8" rx="1.5" fill="${PAL.less}"/>`,
      same: (x) => `<rect x="${x}" y="${y - 8}" width="16" height="8" rx="1.5" fill="${PAL.same}"/>`,
      ns: (x) =>
        `<rect x="${x}" y="${y - 8}" width="16" ` +
        `height="8" rx="1.5" fill="${PAL.bg}" stroke="${PAL.muted}" stroke-width="1.2"/>`,
      ci: (x) =>
        `<line x1="${x}" x2="${x + 16}" y1="${y - 4}" y2="${y - 4}" stroke="${ink2}" stroke-width="1.2"/>` +
        `<line x1="${x}" x2="${x}" y1="${y - 7}" y2="${y - 1}" stroke="${ink2}" stroke-width="1.2"/><line x1="${x + 16}" x2="${x + 16}" y1="${y - 7}" y2="${y - 1}" stroke="${ink2}" stroke-width="1.2"/>`,
      ref: (x) =>
        `<line x1="${x + 8}" x2="${x + 8}" y1="${y - 11}" y2="${y + 2}" stroke="${PAL.ink}" stroke-width="2"/>`,
      sel: (x) => `<circle cx="${x + 8}" cy="${y - 4}" r="4.5" fill="${PAL.more}"/>`,
      other: (x) =>
        `<circle cx="${x + 8}" cy="${y - 4}" r="4.5" fill="${PAL.bg}" stroke="${PAL.muted}" stroke-width="1.4"/>`,
    };
    M.legend.forEach(([k, text]) => {
      const w = (sw[k] ? 22 : 0) + tw(text, 10) + 16;
      if (lx > P && lx + w > Wd - P) {
        lx = P;
        y += 16;
      }
      if (sw[k]) parts.push(sw[k](lx));
      T(lx + (sw[k] ? 22 : 0), y, text, { size: 10, fill: PAL.muted });
      lx += w;
    });
    y += 24;
    const note = M.vs
      ? `Your selection against ${vsName()}: ${
          sets
            ? 'the share of its proteins in each set against that of the other proteins, one-sided hypergeometric test'
            : `the share of its ${W.marks} in each ` +
              `class against that of the others, ${METHOD_PHRASE[vsMethod(m)] || 'across all proteins'}`
        }; q Benjamini–Hochberg ` + `across the ${sets ? 'sets' : 'classes'}. Exploratory.`
      : sets
        ? setWords(a) +
          (rows.length < all.length
            ? ` Shown: the first ${rows.length} of the ${int(all.length)} sets tested,` +
              ` in the page’s order; the TSV has every set.`
            : '')
        : testWords(m);
    wrap(note, Wd - 2 * P, 10.5).forEach((t) => {
      T(P, y, t, { size: 10.5 });
      y += 14;
    });
    y += 6;
    {
      const cs = creditStrip(P, y, Wd);
      parts.push(cs.svg);
      y = cs.y + 6;
    }
    const H = Math.ceil(y + P - 6);
    const desc = `${title}: ${a.question} ${sub}. ${note} ${creditLines().join(' ')}`;
    const meta = JSON.stringify(provenance({ figure: title, analysis: aid, test: m }));
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${Wd}" height="${H}" viewBox="0 0 ${Wd} ${H}" font-family="${FF}">` +
      `<title>${esc(title)}</title><desc>${esc(desc)}</desc><metadata id="ptmcontext-provenance">${esc(meta)}</metadata>` +
      `<rect width="${Wd}" height="${H}" fill="${PAL.bg}"/>${parts.join('')}</svg>`;
    return { svg, W: Wd, H, title, desc, meta };
  }
  // a tile's figure for its exports: the tile as it shows (its rows, the line under them, the whole dataset's)
  function tileFigure(card) {
    const { a, shown, foot, whole, made } = tileState(card),
      title = card.title || a.title;
    const Wd = 560,
      P = 20,
      LW = 230,
      X0 = 262,
      VX = Wd - P,
      parts = [];
    let X1 = 470;
    const T = (x, y, t, o = {}) =>
      parts.push(
        `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${o.size || 11}"${
          o.weight ? ` font-weight="${o.weight}"` : ''
        }${o.anchor ? ` text-anchor="${o.anchor}"` : ''} fill="${o.fill || PAL.ink}"${o.halo ? ' stroke="#ffffff" stroke-width="3" stroke-linejoin="round" paint-order="stroke"' : ''}>${esc(t)}</text>`
      );
    const vs = shown.some((r) => r.vs),
      sc = vs ? shareAxis(shown) : tileScale(shown);
    // the points and lines end left of the widest value and test text, so the text never prints over them
    if (!vs) {
      const wmax = Math.max(
        0,
        ...shown.filter((r) => !r.absent).map((r) => Math.max(tw(testLine(r), 9.5), tw(fx(valOf(r)), 11, 700)))
      );
      X1 = Math.max(X0 + 80, Math.min(470, VX - wmax - 16));
    }
    const X = (v) => X0 + sc.X(v) * (X1 - X0);
    let y = 0;
    shown.forEach((r) => {
      const lab = wrap(r.glabel || FR.row_labels?.[a.id]?.[r.category] || r.label, LW, 11).slice(0, 2), // as the page names the row (a group tile: the question's name)
        h = Math.max(!vs ? 32 : 22, lab.length * 15 + 8),
        yc = y + h / 2;
      lab.forEach((t, k) => T(P, yc + 4 - (lab.length - 1) * 7.5 + k * 15, t));
      if (r.absent) {
        T(VX, yc + 4, '–', { anchor: 'end', fill: PAL.muted });
        y += h;
        return;
      } // a class the selection does not hold
      const col = r.dir === 'more' || r.dir === 'less' || r.dir === 'same' ? PAL[r.dir] : PAL.muted;
      if (vs) {
        parts.push(
          `<line x1="${X0}" x2="${X1}" y1="${yc}" y2="${yc}" stroke="${PAL.line}"/><line x1="${X(share2(r)).toFixed(1)}" x2="${X(share1(r)).toFixed(1)}" y1="${yc}" y2="${yc}" stroke="${col}" stroke-width="1.6"/>` +
            (`<circle cx="${X(share2(r)).toFixed(1)}" cy="${yc}" r="4" fill="${PAL.bg}" stroke="${PAL.muted}" stroke-width="1.5"/>` +
              `<circle cx="${X(share1(r)).toFixed(1)}" cy="${yc}" r="4.6" fill="${col}" stroke="${PAL.bg}" stroke-width="1.5"/>`)
        );
      } else {
        const gap = [[VX - tw(testLine(r), 9.5) - 2, VX + 2, yc + 1, yc + 15]];
        sc.grid.forEach((k) =>
          parts.push(
            vLine(
              X(2 ** k).toFixed(1),
              y,
              y + h,
              gap,
              `stroke="${k === 0 ? PAL.ink : PAL.one}" stroke-width="1"${k === 0 ? '' : ' stroke-dasharray="2 3"'}`
            )
          )
        );
        if (ciOf(r))
          parts.push(
            `<line x1="${X(r.lo).toFixed(1)}" x2="${X(r.hi).toFixed(1)}" y1="${yc}" y2="${yc}" stroke="${col}" stroke-width="1.6" ` +
              `stroke-linecap="round"/>`
          );
        parts.push(
          `<circle cx="${X(valOf(r)).toFixed(1)}" cy="${yc}" r="4.6" fill="${r.dir === 'ns' ? PAL.bg : col}" stroke="${r.dir === 'ns' ? PAL.muted : PAL.bg}" stroke-width="1.5"/>`
        );
        if (r.ref)
          parts.push(
            `<circle cx="${X(valOf(r.ref)).toFixed(1)}" cy="${yc}" r="7" fill="none" stroke="${PAL.ink}" stroke-width="1.2" stroke-dasharray="2 2"/>`
          );
      }
      const strong = !vs && (r.dir === 'more' || r.dir === 'less');
      T(VX, yc + (!vs ? -2 : 4), vs ? `${pcS(share1(r))} · ${pcS(share2(r))}` : fx(valOf(r)), {
        anchor: 'end',
        weight: strong ? 'bold' : null,
        fill: strong ? PAL[r.dir] : PAL.muted,
      });
      if (!vs) T(VX, yc + 11, testLine(r), { size: 9.5, anchor: 'end', fill: PAL.muted, halo: true });
      y += h;
    });
    if (shown.length) {
      parts.push(`<line x1="${X0}" x2="${X1}" y1="${y + 1}" y2="${y + 1}" stroke="${PAL.line}"/>`);
      const ticks = vs
        ? [[X1, sc.ticks[sc.ticks.length - 1].lab]]
        : thinTicks(
            sc.grid.map((k) => ({
              x: (X(2 ** k) - X0) / (X1 - X0),
              lab: k === 0 ? '1×' : `${+(2 ** k).toPrecision(2)}×`,
            })),
            X1 - X0
          ).map((t) => [X0 + t.x * (X1 - X0), t.lab]);
      ticks.forEach(([x, lab]) => T(x, y + 14, lab, { size: 10, anchor: 'middle', fill: PAL.muted }));
      y += 18;
    }
    const plain = (t) =>
      String(t || '')
        .replace(/<[^>]+>/g, '')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&#39;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/\s+/g, ' ')
        .trim();
    const note = [
      made ? '' : plain(foot),
      whole ? 'Whole dataset: ' + plain(answer(whole)) : '',
      made ? plain(foot) : '',
      shown.some((r) => r.ref) ? 'Dashed ring: the whole dataset.' : '',
      vs ? '' : SETS(a.id) ? setWords(a) : testWords(S.m),
    ]
      .filter(Boolean)
      .join(' ');
    return figureFrame({
      title,
      sub: a.question || a.describe || '',
      small: smallSel(),
      W: Wd,
      body: parts.join(''),
      bodyH: y,
      note,
      legend: vs
        ? [
            [PAL.more, PAL.more, 'your selection'],
            [PAL.bg, PAL.muted, vsName()],
          ]
        : dirLegend(),
      extra: { analysis: a.id, test: S.m, tile: true },
    });
  }

  // ---- PNG at 300 dpi, fonts embedded, with text fields; PDF with fonts and properties --------------------------------
  // Inter and IBM Plex Mono (the site's body and monospace faces, SIL Open Font License, subset TTFs in assets/fonts/pdf/) for a
  // PNG and every PDF, fetched only when one is made; the same cuts from a CDN where the page has no assets (the one-file copy)
  const FONT_DIR = 'assets/fonts/pdf/',
    CDN = 'https://cdn.jsdelivr.net/npm/@expo-google-fonts/';
  const FONT_FILES = {
    'Inter|400': [FONT_DIR + 'Inter-Regular.ttf', CDN + 'inter@0.4.1/400Regular/Inter_400Regular.ttf'],
    'Inter|700': [FONT_DIR + 'Inter-Bold.ttf', CDN + 'inter@0.4.1/700Bold/Inter_700Bold.ttf'],
    'IBMPlexMono|400': [
      FONT_DIR + 'IBMPlexMono-Regular.ttf',
      CDN + 'ibm-plex-mono@0.4.1/400Regular/IBMPlexMono_400Regular.ttf',
    ],
    'IBMPlexMono|700': [FONT_DIR + 'IBMPlexMono-Bold.ttf', CDN + 'ibm-plex-mono@0.4.1/700Bold/IBMPlexMono_700Bold.ttf'],
  };
  // marks Inter lacks, drawn with the nearest ones it has
  const SWAP = { '\u25B8': '\u25B6', '\u25C2': '\u25C0' };
  // the triangles Inter's PDF cut lacks (the up and down marks of a key): each is drawn as a polygon where the browser laid the
  // character out, and the text around it is split into texts that start where the browser put them
  const TRI = { '\u25B2': -1, '\u25B4': -1, '\u25BC': 1, '\u25BE': 1 };
  function drawTriangles(svgEl) {
    const NS = 'http://www.w3.org/2000/svg';
    [...svgEl.querySelectorAll('text')].forEach((t) => {
      const s = t.textContent || '';
      if (t.children.length || ![...s].some((c) => c in TRI)) return;
      const cs = getComputedStyle(t),
        fs = parseFloat(cs.fontSize) || 11,
        fill = t.getAttribute('fill') || cs.fill || '#000',
        g = document.createElementNS(NS, 'g');
      if (t.getAttribute('transform')) g.setAttribute('transform', t.getAttribute('transform'));
      let from = 0;
      const seg = (a, b) => {
        const piece = s.slice(a, b);
        if (!piece.trim()) return;
        const at = t.getStartPositionOfChar(a),
          c = t.cloneNode(false);
        c.textContent = piece;
        c.setAttribute('x', at.x.toFixed(2));
        c.setAttribute('y', at.y.toFixed(2));
        c.removeAttribute('text-anchor');
        c.removeAttribute('transform');
        c.removeAttribute('dx');
        c.removeAttribute('dy');
        g.appendChild(c);
      };
      for (let i = 0; i < s.length; i++) {
        if (!(s[i] in TRI)) continue;
        seg(from, i);
        const e = t.getExtentOfChar(i),
          w = fs * 0.6,
          h = w * 0.87,
          cx = e.x + e.width / 2,
          cy = t.getStartPositionOfChar(i).y - fs * 0.36,
          up = TRI[s[i]] < 0,
          p = document.createElementNS(NS, 'polygon');
        p.setAttribute(
          'points',
          up
            ? `${cx},${cy - h / 2} ${cx - w / 2},${cy + h / 2} ${cx + w / 2},${cy + h / 2}`
            : `${cx - w / 2},${cy - h / 2} ${cx + w / 2},${cy - h / 2} ${cx},${cy + h / 2}`
        );
        p.setAttribute('fill', fill);
        g.appendChild(p);
        from = i + 1;
      }
      seg(from, s.length);
      t.parentNode.insertBefore(g, t);
      t.remove();
    });
  }
  const JSPDF = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
  const SVG2PDF = 'https://cdn.jsdelivr.net/npm/svg2pdf.js@2.2.4/dist/svg2pdf.umd.min.js';
  const fontCache = {};
  const b64 = (buf) => {
    const u = new Uint8Array(buf);
    let t = '';
    for (let i = 0; i < u.length; i += 0x8000) t += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(t);
  };
  const fetchFirst = async (urls) => {
    for (const u of urls) {
      try {
        const r = await fetch(u);
        if (r.ok) return r.arrayBuffer();
      } catch (e) {
        /* the next source */
      }
    }
    throw new Error('font ' + urls[0]);
  };
  const fontB64 = (key) =>
    (fontCache[key] ||= fetchFirst(FONT_FILES[key])
      .then(b64)
      .catch((e) => {
        delete fontCache[key];
        throw e;
      }));
  async function embedFonts(svg) {
    try {
      const faces = await Promise.all(
        Object.keys(FONT_FILES).map(async (k) => {
          const [fam, w] = k.split('|');
          return (
            `@font-face{font-family:'${fam === 'IBMPlexMono' ? 'IBM Plex Mono' : fam}';font-weight:${w === '700' ? 'bold' : w};src:url(data:font/ttf;` +
            `base64,${await fontB64(k)}) format('truetype');}`
          );
        })
      );
      return svg.replace(/(<svg[^>]*>)/, `$1<defs><style>${faces.join('')}</style></defs>`);
    } catch (err) {
      return svg;
    } // offline: the figure falls back to Arial
  }
  const CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  const crc32 = (u) => {
    let c = 0xffffffff;
    for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const cat = (arrs) => {
    const n = arrs.reduce((s, a) => s + a.length, 0),
      o = new Uint8Array(n);
    let k = 0;
    arrs.forEach((a) => {
      o.set(a, k);
      k += a.length;
    });
    return o;
  };
  function pngChunk(type, data) {
    const td = cat([new TextEncoder().encode(type), data]),
      o = new Uint8Array(12 + data.length),
      dv = new DataView(o.buffer);
    dv.setUint32(0, data.length);
    o.set(td, 4);
    dv.setUint32(8 + data.length, crc32(td));
    return o;
  }
  const itxt = (key, text) =>
    pngChunk(
      'iTXt',
      cat([new TextEncoder().encode(key), new Uint8Array([0, 0, 0, 0, 0]), new TextEncoder().encode(text)])
    );
  function phys(dpi) {
    const d = new Uint8Array(9),
      dv = new DataView(d.buffer),
      ppm = Math.round(dpi / 0.0254);
    dv.setUint32(0, ppm);
    dv.setUint32(4, ppm);
    d[8] = 1;
    return pngChunk('pHYs', d);
  }
  async function pngWithText(blob, dpi, fields) {
    const u = new Uint8Array(await blob.arrayBuffer()),
      ihdrEnd = 8 + 25;
    const extra = [phys(dpi), ...Object.entries(fields).map(([k, v]) => itxt(k, v))];
    return new Blob([u.slice(0, ihdrEnd), ...extra, u.slice(ihdrEnd)], { type: 'image/png' });
  }
  async function pngExport(f, name) {
    // a figure may set its print width (f.mm) and resolution (f.dpi): the PNG is then that many dots across that width
    const dpi = f.dpi || 300,
      scale = f.mm ? ((f.mm / 25.4) * dpi) / f.W : dpi / 96,
      svg = await embedFonts(f.svg);
    const img = new Image(),
      url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    await new Promise((ok, fail) => {
      img.onload = ok;
      img.onerror = () => fail(new Error('The figure could not be drawn as a PNG; save it as SVG.'));
      img.src = url;
    });
    const c = document.createElement('canvas');
    c.width = Math.round(f.W * scale);
    c.height = Math.round(f.H * scale);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
    const P = JSON.parse(f.meta);
    download(
      name + '.png',
      await pngWithText(blob, dpi, {
        Title: f.title,
        Description: f.desc,
        Author: D.site.lab || D.site.name,
        Copyright: CIT.licence || '',
        Source: P.from,
        Software: `${P.software} (${P.commit || 'commit not recorded'})`,
        'Creation Time': P.exported,
        Comment: citeText(),
        provenance: f.meta,
      })
    );
  }
  const walkText = (el) => [...el.childNodes].filter((c) => c.nodeType === 3);
  const loadScript = (src) =>
    new Promise((ok, fail) => {
      if ([...document.scripts].some((s) => s.src === src)) return ok();
      const s = Object.assign(document.createElement('script'), {
        src,
        onload: ok,
        onerror: () => fail(new Error('could not load ' + src)),
      });
      document.head.appendChild(s);
    });
  // every text of the drawn figure kept inside the page, a margin M all round: one wider than the page is shrunk to fit, one
  // that runs over an edge is moved in (measured as the browser draws it, in the faces the PDF embeds)
  function fitToPage(svgEl, W, M = 10) {
    const box = svgEl.getBoundingClientRect();
    if (!box.width) return 0;
    const k = W / box.width,
      num = /^-?\d+(\.\d+)?$/;
    let moved = 0;
    svgEl.querySelectorAll('text').forEach((t) => {
      const x = t.getAttribute('x');
      if (!num.test(x || '') || t.closest('[transform*="rotate"], [transform*="matrix"]')) return;
      const r = t.getBoundingClientRect();
      if (!r.width) return;
      let l = (r.left - box.left) * k,
        rt = (r.right - box.left) * k;
      const w = rt - l,
        anc = t.getAttribute('text-anchor') || t.style.textAnchor || 'start',
        ax = anc === 'end' ? rt : anc === 'middle' ? (l + rt) / 2 : l;
      if (l >= M - 0.5 && rt <= W - M + 0.5) return;
      if (w > W - 2 * M) {
        const f = (W - 2 * M) / w;
        [t, ...t.querySelectorAll('[font-size]')].forEach((n) => {
          const fs = parseFloat(n.getAttribute('font-size') || getComputedStyle(n).fontSize);
          if (fs) n.setAttribute('font-size', (fs * f).toFixed(2));
        });
        l = ax - (ax - l) * f;
        rt = ax + (rt - ax) * f;
      }
      const dx = l < M ? M - l : rt > W - M ? W - M - rt : 0;
      t.setAttribute('x', (parseFloat(x) + dx).toFixed(2));
      moved++;
    });
    return moved;
  }
  // the credit's "Page:" line (its address may be wrapped over several texts) as boxes in PDF points, to be made clickable
  function pageLinkBoxes(svgEl, pw) {
    const href = typeof location !== 'undefined' ? location.href : '',
      box = svgEl.getBoundingClientRect(),
      k = box.width ? pw / box.width : 0,
      out = [];
    let at = -1;
    svgEl.querySelectorAll('#credit text, text').forEach((t) => {
      const s = (t.textContent || '').trim();
      let piece = '';
      if (s.startsWith(PAGE_LABEL)) {
        piece = s.slice(PAGE_LABEL.length).trim();
        at = 0;
      } else if (at >= 0 && at < href.length && s && href.startsWith(s, at)) piece = s;
      else {
        if (at >= 0) at = -1;
        return;
      }
      if (!piece || !href.startsWith(piece, at < 0 ? 0 : at)) return;
      at += piece.length;
      const r = t.getBoundingClientRect(),
        w = piece === s ? r.width : r.width * (piece.length / s.length);
      out.push({
        x: (r.right - w - box.left) * k,
        y: (r.top - box.top) * k,
        w: w * k,
        h: r.height * k,
        url: href,
      });
    });
    return out;
  }
  // a vector PDF of the figure's SVG, its text in Inter (monospace in IBM Plex Mono, so residues still line up; weights as
  // regular or bold, the two cuts embedded); where the vector drawing fails, the figure as a 3x PNG on a page of its size
  async function pdfExport(f, name) {
    await loadScript(JSPDF);
    // the page is the figure's size: its units at 0.75 pt, or, at a print size (f.mm), that many mm wide with the height following
    const pw = f.mm ? (f.mm / 25.4) * 72 : f.W * 0.75,
      ph = (pw * f.H) / f.W;
    const pdf = new window.jspdf.jsPDF({
      unit: 'pt',
      format: [pw, ph],
      orientation: pw >= ph ? 'l' : 'p',
      compress: true,
      putOnlyUsedFonts: true, // not jsPDF's fourteen standard fonts, unembedded, in every file
    });
    // the visible strip holds the citation; the rest of the provenance is in the document's properties
    const P = JSON.parse(f.meta);
    pdf.setProperties({
      title: f.title,
      subject: `${citeText()} ${D.site.name}, ${CIT.version ? 'version ' + CIT.version : 'version not recorded'}.`
        .replace(/\s+/g, ' ')
        .trim(),
      author: D.site.lab || D.site.name,
      keywords: [
        D.mark,
        CIT.version ? `version ${CIT.version}` : 'version not recorded',
        `PTMcontext ${D.kit.version}`,
        `commit ${D.kit.commit || 'not recorded'}`,
        P.from,
      ]
        .filter(Boolean)
        .join('; '),
      creator: `PTMcontext ${D.kit.version} (${D.kit.commit || 'commit not recorded'})`,
    });
    const holder = document.createElement('div');
    holder.style.cssText = `position:fixed;left:-100000px;top:0;` + `width:${f.W}px;height:${f.H}px;overflow:hidden`;
    holder.innerHTML = K.exp.px(f).replace(/<metadata[\s\S]*?<\/metadata>/, '');
    document.body.appendChild(holder);
    try {
      await loadScript(SVG2PDF);
      const svgEl = holder.firstElementChild;
      try {
        await document.fonts?.ready;
      } catch (e) {
        /* measured in whatever face the page has */
      }
      svgEl.querySelectorAll('text, tspan').forEach((t) => {
        for (const w of walkText(t)) w.nodeValue = w.nodeValue.replace(/[\u25B8\u25C2]/g, (c) => SWAP[c]);
      });
      fitToPage(svgEl, f.W);
      drawTriangles(svgEl);
      try {
        const keys = Object.keys(FONT_FILES),
          data = await Promise.all(keys.map(fontB64));
        keys.forEach((k, i) => {
          const [fam, w] = k.split('|'),
            file = `${fam}-${w}.ttf`;
          pdf.addFileToVFS(file, data[i]);
          pdf.addFont(file, fam, w === '700' ? 'bold' : 'normal');
        });
        const mono = (v) => /mono|courier|consolas|menlo/i.test(v || '');
        [svgEl, ...svgEl.querySelectorAll('[font-family], [style], text, tspan')].forEach((n) => {
          const fam = n.getAttribute('font-family') || n.style?.fontFamily,
            to = mono(fam) ? 'IBMPlexMono' : 'Inter';
          if (mono(fam) || n === svgEl || n.hasAttribute('font-family')) n.setAttribute('font-family', to);
          if (n.style?.fontFamily) n.style.fontFamily = to;
        });
        svgEl.querySelectorAll('style').forEach((st) => {
          st.textContent = st.textContent.replace(
            /font-family\s*:([^;}]+)/g,
            (m0, fam) => 'font-family: ' + (mono(fam) ? 'IBMPlexMono' : 'Inter')
          );
        });
        const wt = (w) => (/bold|[6-9]00/.test(String(w)) ? 'bold' : 'normal');
        svgEl.querySelectorAll('[font-weight], [style]').forEach((n) => {
          if (n.hasAttribute('font-weight')) n.setAttribute('font-weight', wt(n.getAttribute('font-weight')));
          if (n.style?.fontWeight) n.style.fontWeight = wt(n.style.fontWeight);
        });
      } catch (err) {
        /* offline: the standard Helvetica */
      }
      // svg2pdf paints a stroke over the fill whatever paint-order says, so a text halo (stroke first, then the fill) would cover its
      // own text: the halo becomes a copy of its own, stroke only, under the text
      svgEl.querySelectorAll('[paint-order], [style*="paint-order"]').forEach((n) => {
        if (!/stroke/.test(n.getAttribute('paint-order') || n.style.paintOrder || '')) return;
        const halo = n.cloneNode(true);
        halo.setAttribute('fill', 'none');
        [halo, n].forEach((x) => {
          x.removeAttribute('paint-order');
          x.style?.removeProperty('paint-order');
        });
        n.setAttribute('stroke', 'none');
        n.parentNode.insertBefore(halo, n);
      });
      const links = pageLinkBoxes(svgEl, pw);
      await window.svg2pdf.svg2pdf(svgEl, pdf, { x: 0, y: 0, width: pw, height: ph });
      links.forEach((l) => pdf.link(l.x, l.y, l.w, l.h, { url: l.url }));
    } catch (err) {
      const svg = await embedFonts(f.svg),
        img = new Image(),
        url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
      await new Promise((ok, fail) => {
        img.onload = ok;
        img.onerror = () => fail(new Error('The figure could not be drawn; save it as SVG.'));
        img.src = url;
      });
      const c = document.createElement('canvas');
      c.width = f.W * 3;
      c.height = f.H * 3;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      pdf.addImage(c.toDataURL('image/png'), 'PNG', 0, 0, pw, ph);
    } finally {
      holder.remove();
    }
    download(name + '.pdf', pdf.output('blob'));
  }
  // a variant's downloads (lower-confidence sites, say) carry its name, so they are never mistaken for the main release's
  const vSlug = () =>
    D.variant
      ? String(D.variant.name || D.variant.label || 'variant')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
      : '';
  function download(name, data, type) {
    if (K.stem) name = K.stem(name); // one scheme for every file's name (kit-tabfig.js)
    if (/\.tsv$/.test(name) && K.namedTsv) data = K.namedTsv(data); // the protein and position columns of every file (kit-tsv.js)
    if (vSlug() && !name.includes(vSlug())) name = name.replace(/(\.[A-Za-z0-9]+)?$/, (m) => '_' + vSlug() + m);
    const blob = data instanceof Blob ? data : new Blob([data], { type: type || 'application/octet-stream' });
    const url = URL.createObjectURL(blob),
      a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  function exportCard(kind, aid, btn) {
    const name = `${D.site.id}_${aid}${
      SETS(aid) ? '' : '_' + (S.m === 'fisher' ? 'pooled' : 'within_protein')
    }${selOn() ? '_selection' : ''}`;
    return exportFigure(
      kind,
      () => figure(aid, S.m),
      name,
      btn,
      () => cardTsv(aid, S.m)
    );
  }
  function copyText(text, btn) {
    const done = (ok) => {
      const old = btn.textContent;
      btn.textContent = ok ? 'Copied' : 'Copy failed';
      setTimeout(() => {
        btn.textContent = old;
      }, 1500);
    };
    if (navigator.clipboard?.writeText)
      navigator.clipboard.writeText(text).then(
        () => done(true),
        () => done(false)
      );
    else done(false);
  }
  const SOURCES_SHOWN = 200;
  function sourcesSection() {
    const SP = D.attribute_specs || {},
      SD = K.sel?.data();
    return Object.entries(SP)
      .filter(([, s]) => s.kind === 'list' && s.link)
      .map(([name, s]) => {
        if (!SD) return `<section id="m-sources"><h3>${esc(s.label)}</h3>${K.loading('Loading…')}</section>`;
        const ti = (SD.attribute_names || []).indexOf(name),
          vals = SD.attributes[name],
          n = vals.map(() => 0);
        SD.marks.forEach((m) =>
          m[3][ti].forEach((c) => {
            n[c]++;
          })
        );
        const links = SD.attribute_links?.[name] || {};
        const rows = vals
          .map((v, k) => [v, n[k]])
          .filter(([v]) => v)
          .sort((x, y) => y[1] - x[1]);
        return (
          `<section id="m-sources"><h3>${esc(s.label)}</h3><p>${int(rows.length)} ${esc(lcLabel(s.label))} report the ${esc(W.marks)}, with the ` +
          `number each reports. ${esc(s.help ? String(s.help).replace(/[.!?]?\s*$/, '.') + ' ' : '')}Cite those whose ${esc(W.marks)} you use.</p>` +
          (`<div class="tbl-card"><table class="tbl"><thead><tr><th>${esc(s.label)}</th><th class="num">${esc(cap(W.marks))}</th><th>` +
            `Reference</th></tr></thead><tbody>`) +
          rows
            .slice(0, SOURCES_SHOWN)
            .map(
              ([v, k]) =>
                `<tr><td>${esc((s.values || {})[v] || v)}</td><td class="num">${int(k)}</td><td>${
                  links[v] ? K.papers.links(K.papers.ids(links[v]), { url: s.link.url }) : ''
                }</td></tr>`
            )
            .join('') +
          '</tbody></table></div>' +
          // a list of tens of thousands (every paper a site's records cite) would draw a page of hundreds of thousands
          // of elements: the most frequent are listed, every one is in the Sites download
          (rows.length > SOURCES_SHOWN
            ? `<p class="muted small">The ${int(SOURCES_SHOWN)} that report the most ${esc(W.marks)} are listed; all ${int(
                rows.length
              )} are in the Sites download (column ${esc(name)}).</p>`
            : '') +
          '</section>'
        );
      })
      .join('');
  }
  function citeSection() {
    if (!CIT.version) return '';
    return (
      `<section id="m-cite"><h3>How to cite</h3>` +
      (CIT.preferred
        ? `<p>Please cite ${esc(CIT.preferred.text)}${
            CIT.preferred.doi
              ? ` <a href="https://doi.org/${esc(CIT.preferred.doi)}">doi:${esc(CIT.preferred.doi)}</a>`
              : ''
          }</p>`
        : '') +
      ((CIT.references || []).length
        ? `<p>${CIT.preferred ? 'Please also cite' : 'Please cite'} the original data sources${
            Object.values(D.attribute_specs || {}).some((x) => x.kind === 'list' && x.link)
              ? `, and the ${esc(
                  lcLabel(Object.values(D.attribute_specs).find((x) => x.kind === 'list' && x.link).label)
                )} <a href="#method/sources">` + `listed under Sources</a> whose records you use`
              : ''
          }:</p><ul>${CIT.references
            .map(
              (r) =>
                `<li>${esc(r.text)}${
                  r.doi ? ` <a href="https://doi.org/${esc(r.doi)}">doi:${esc(r.doi)}</a>` : ''
                }</li>`
            )
            .join('')}</ul>`
        : '') +
      `<p class="muted">This explorer: ${esc(CIT.title)}. App: PTMcontext ${esc(D.kit.version)}${
        CIT.date ? ' (' + esc(hdate(CIT.date)) + ')' : ''
      }${CIT.doi ? `, <a href="https://doi.org/${esc(CIT.doi)}">doi:${esc(CIT.doi)}</a>` : ''}${
        CIT.licence ? '; license ' + esc(hlicence(CIT.licence)) : ''
      }.</p>` +
      (`<p><button class="btn" type="button" id="copy-cite">Copy citations</button> <button class="btn" ` +
        `type="button" id="dl-cff">Download CITATION.cff</button></p></section>`)
    );
  }

  // ---- a figure frame for modules: title, subtitle, legend, the module's drawing, a note and the credit, as figure() ---
  // dois: a set of lower-case DOIs, to credit only the sources the figure draws (and the site's own datasets)
  // type: sizes of the frame's own text in units (title, sub, key, note, credit) and the margin P, where a figure lays itself out
  // at a preset's width (the network); keySvg and keyH: a key drawn by the figure (marks, not circles) in place of `legend`.
  // At a print size (K.exp.preset().mm) no frame text is below 6 pt, whatever the figure's width in units.
  function figureFrame({
    title,
    sub = '',
    small = false,
    lead = '',
    legend = [],
    keySvg = '',
    keyH = 0,
    body = '',
    bodyH = 0,
    note = '',
    W: Wd = 760,
    type = {},
    extra = {},
    dois = null,
    credit = true,
  }) {
    const P = type.P ?? 20,
      parts = [];
    const pr = K.exp?.preset() || {},
      floor = pr.mm ? 6 / ((pr.mm * 72) / 25.4 / Wd) : 0,
      sz = (v) => Math.max(v, floor);
    const zT = type.title ?? 17,
      zS = sz(type.sub ?? 11.5),
      zK = sz(type.key ?? 10.5),
      zN = sz(type.note ?? 10.5),
      zC = sz(type.credit ?? 9.5);
    const T = (x, y, t, o = {}) =>
      parts.push(
        `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${o.size || zS}"${
          o.weight ? ` font-weight="${o.weight}"` : ''
        }${o.fam ? ` font-family="${o.fam}"` : ''}${
          o.anchor ? ` text-anchor="${o.anchor}"` : ''
        } fill="${o.fill || PAL.ink}">${esc(t)}</text>`
      );
    // a title wider than the figure goes on two lines, never off its edge
    const tl = wrap(title, (Wd - 2 * P) / WSL, zT, 'bold', FFH).slice(0, 2),
      stT = (zT * 20) / 17;
    tl.forEach((t, i) =>
      T(P, ('title' in type ? P + zT * 1.15 : 30) + i * stT, t, { size: zT, weight: 'bold', fam: FFH })
    );
    let y = ('title' in type ? P + zT * 1.15 : 30) + (stT - 1) + (tl.length - 1) * stT;
    // a selection is stated the same way as in the bar: category · value, the counts, and what it is tested against
    // (a figure of the whole dataset, for a selection too small to test, says so in the page's words, not as the selection's)
    if (selOn() && K.sel.summary)
      sub = [sub, `Selection: ${K.sel.summary()}.`, small ? smallText() : ''].filter(Boolean).join(' ');
    const stS = zS * 1.42;
    wrap(sub, (Wd - 2 * P) / WSL, zS)
      .slice(0, 5)
      .forEach((t) => {
        T(P, y, t, { size: zS, fill: PAL.muted });
        y += stS;
      });
    // what the card says above its figure on the page (its summary sentence), then its color key: both go with the figure
    if (lead) {
      y += 4;
      wrap(lead, (Wd - 2 * P) / WSL, zS)
        .slice(0, 5)
        .forEach((t) => {
          T(P, y, t, { size: zS });
          y += stS;
        });
    }
    if (keySvg) {
      parts.push(`<g transform="translate(0,${y})">${keySvg}</g>`);
      y += keyH;
    } else if (legend.length) {
      let lx = P;
      const stK = zK * 1.42;
      y += 4;
      legend.forEach(([fill, stroke, text, shape]) => {
        if (lx > P && lx + 14 + tw(text, zK) * WSL > Wd - P) {
          lx = P;
          y += stK; // the key goes on to a second row rather than off the edge
        }
        parts.push(
          shape === 'tick' // a tick (the whole dataset's mark in a chart) or a circle
            ? `<line x1="${lx + 5}" x2="${lx + 5}" y1="${y - 10}" y2="${y + 2}" stroke="${stroke || fill}" stroke-width="2"/>`
            : `<circle cx="${lx + 5}" cy="${y - 4}" r="4.5" fill="${fill}" stroke="${stroke || fill}" stroke-width="1.4"/>`
        );
        T(lx + 14, y, text, { size: zK, fill: PAL.muted });
        lx += 22 + tw(text, zK) * WSL;
      });
      y += 10;
    }
    parts.push(`<g transform="translate(0,${y})">${body}</g>`);
    y += bodyH + 14;
    if (note) {
      wrap(note, (Wd - 2 * P) / WSL, zN).forEach((t) => {
        T(P, y, t, { size: zN });
        y += zN * 1.42;
      });
      y += 6;
    }
    const bodyEnd = Math.ceil(y);
    // dois: the references the figure rests on, where they are declared or its rows name them (else the site's whole list)
    if (credit) {
      const cs = creditStrip(P, y, Wd, zC, zC * 1.42, dois, floor);
      parts.push(cs.svg);
      y = cs.y + 6;
    }
    const H = Math.ceil(y + P - 6),
      desc = `${title}. ${sub}. ${note} ${credit ? creditLines(dois).join(' ') : ''}`;
    const meta = JSON.stringify(provenance({ figure: title, ...(pr.id ? { size: pr.id } : {}), ...extra }));
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${Wd}" height="${H}" viewBox="0 0 ${Wd} ${H}" font-family="${FF}">` +
      `<title>${esc(title)}</title><desc>${esc(desc)}</desc><metadata id="ptmcontext-provenance">${esc(meta)}</metadata>` +
      `<rect width="${Wd}" height="${H}" fill="${PAL.bg}"/>${parts.join('')}</svg>`;
    return { svg, W: Wd, H, title, desc, meta, bodyEnd };
  }
  // one path for every download: the figure made now (at the size K.exp has), then written as SVG, PNG or PDF; or the rows
  // as TSV or CSV. The busy mark goes on the menu's toggle, which is what the reader sees while the menu is closed.
  async function exportFigure(kind, make, name, btn, tsv) {
    const host = btn ? btn.closest('[data-xm]')?.querySelector('[data-xm-toggle]') || btn : null,
      old = host ? host.textContent : '';
    if (host) {
      host.disabled = true;
      host.setAttribute('aria-busy', 'true');
      host.textContent = 'Preparing download…';
      await new Promise((r) => setTimeout(r, 40)); // let the cue paint before a long synchronous build
    }
    try {
      if (kind === 'tsv') download(name + '.tsv', await tsv(), 'text/tab-separated-values');
      else if (kind === 'csv') download(name + '.csv', K.exp.csv(await tsv()), 'text/csv');
      else {
        const f = K.exp.finish(K.exp.apply(make()));
        if (kind === 'svg') download(name + '.svg', f.svg, 'image/svg+xml');
        else if (kind === 'png') await pngExport(f, name);
        else await pdfExport(f, name);
      }
    } catch (err) {
      alert((err && err.message) || 'The download failed.');
    } finally {
      if (host) {
        host.disabled = false;
        host.removeAttribute('aria-busy');
        host.textContent = old;
      }
    }
  }
  // the export buttons of a card, and its Method link (the question's own section, or a section of the Method page)
  const methodLink = (aid, sec) =>
    `<a class="exp-btn" href="${esc(
      link('method', aid ? 'q-' + aid : sec || '')
    )}" title="How ${aid ? 'this question was' : 'these questions were'} made and ` +
    `tested, and the data ${aid ? 'it uses' : 'they use'}">Methods</a>`;
  // a figure's download menu (kit-export.js): the formats it makes, a button each with data-<attrs>="<format>"
  const expBar = (kinds, attrs, label, method, o) =>
    K.exp.menu(kinds, attrs, label, method ? methodLink(A[method] ? method : '', A[method] ? '' : method) : '', o);
  Object.assign(K, {
    SET_TEST,
    selText,
    TAIL_HEAD,
    tsvTail: tail,
    tsvCell,
    variantSwitch,
    CIT,
    PAL,
    NUC,
    protName,
    accent,
    accentSoft,
    FF,
    FFH,
    tw,
    thinTicks,
    thinAxesDom,
    wrap,
    fit,
    foldLab,
    clip,
    plain,
    isDark,
    DIR_WORDS,
    dirLegend,
    figureFrame,
    exportFigure,
    expBar,
    preamble,
    creditLines,
    creditStrip,
    figDois,
    provenance,
    download,
    hdate,
    us,
    htime,
    hlicence,
    shortCommit,
    testWords,
    PADJ,
    MIN_EFFECT,
    dir,
    selOn,
    vsOn,
  });
  // for modules that draw a question's card their own way (kit-questions.js)
  Object.assign(K, {
    cardBody,
    chartRows,
    chartModel,
    chartHtml,
    rowsOf,
    rowsFor,
    fkeyOf,
    allCards,
    cardOf,
    branchClasses,
    byOrder,
    methodLink,
    setWords,
    selWords,
    EXP_HELP,
    g6,
  });

  // ---- render, events ------------------------------------------------------------------------------------------------
  let qPending = false; // the search box holds letters not yet read
  // the Method page's sections are folds, shut but the first (and the one an address names): the titles are the page's contents
  function foldMethod() {
    const doc = document.querySelector('#view .doc');
    if (!doc) return;
    doc.querySelectorAll(':scope > section[id^="m-"]').forEach((sec) => {
      const h = sec.querySelector(':scope > h3');
      if (!h) return;
      const d = document.createElement('details'),
        sm = document.createElement('summary'),
        body = document.createElement('div');
      d.className = 'pfold mfold';
      d.id = sec.id;
      const mine = partOf(sec.id) === partOfArg(S.arg);
      d.hidden = !mine; // one of the five parts at a time
      d.open =
        mine &&
        (sec.id === 'm-' + S.arg ||
          (S.arg && sec.id === 'm-q-' + S.arg.replace(/^q-/, '')) ||
          (!S.arg || partOfArg(S.arg) === S.arg
            ? sec.id ===
              { tests: 'm-tests', controls: 'm-controls', sources: 'm-data', cite: 'm-cite', download: 'm-download' }[
                partOf(sec.id)
              ]
            : false) ||
          (sec.id === 'm-every' && !!(S.a || S.sq || S.sort !== 'q')));
      sm.innerHTML = '<span class="pfm" aria-hidden="true"></span>';
      sm.appendChild(h);
      body.className = 'pfold-body';
      while (sec.firstChild) body.appendChild(sec.firstChild);
      d.append(sm, body);
      sec.replaceWith(d);
    });
  }
  addEventListener('beforeprint', () =>
    document.querySelectorAll('details.mfold').forEach((d) => {
      d.open = true;
    })
  );
  // A change of the selection is drawn after a busy note is on screen: the note first, then the retests in slices
  // (K.sel.prewarm, which gives the browser back between questions), then the page. A draw asked meanwhile waits for it.
  let drawnSel = null,
    holding = false;
  function busy(on) {
    let el = document.getElementById('sel-busy');
    if (!on) {
      if (el) el.hidden = true;
      document.body.removeAttribute('aria-busy');
      return;
    }
    if (!el) {
      el = document.createElement('div');
      el.id = 'sel-busy';
      el.className = 'sel-busy';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.innerHTML = `<span class="spin" aria-hidden="true"></span>Updating…`;
    el.hidden = false;
    document.body.setAttribute('aria-busy', 'true');
  }
  // Data that arrives asks for a draw: the asks of one frame are one draw (a draw that happens first answers them all).
  // The timer is the frame's stand-in where the page is hidden and frames do not come.
  let soon = 0,
    soonT = 0;
  function renderSoon() {
    if (soon) return;
    const go = () => {
      if (!soon) return;
      soon = 0;
      clearTimeout(soonT);
      render();
    };
    soon = requestAnimationFrame(go);
    soonT = setTimeout(go, 100);
  }
  function render() {
    if (soon) {
      cancelAnimationFrame(soon);
      clearTimeout(soonT);
      soon = 0;
    }
    const sk = K.sel?.key?.() || null;
    if (holding) return; // the update under way draws the page when it is done
    if (sk && sk !== drawnSel && K.sel.active() && K.sel.prewarm) {
      holding = true;
      busy(true);
      // two frames: the note is painted before any work starts
      requestAnimationFrame(() =>
        setTimeout(async () => {
          try {
            // the Overview reads every question's retest; another page only what it draws
            if (S.view === 'overview') await K.sel.prewarm((d, t) => busy(true, d, t), { family: !!K.apartOpen?.() });
          } catch (e) {
            console.error(e);
          }
          holding = false;
          drawnSel = sk;
          busy(false);
          render();
        }, 0)
      );
      return;
    }
    drawnSel = sk;
    tabs();
    if (!qPending) $('#q').value = S.q; // not over letters typed while the page was drawn (data arriving)
    $('#q-clear').hidden = !S.q;
    scope();
    const mod = K.views[S.view];
    // a selection of no site: the pages of its sites say so once ("No sites match"), not their charts and the dataset's numbers
    const none =
      selOn() &&
      K.sel.data() &&
      !K.sel.loading?.() &&
      !K.sel.nMarks() &&
      ['proteins', 'sites', 'interactions', 'network', 'mutations'].includes(S.view) &&
      K.tables?.emptyState;
    const page = none
      ? `<div class="page-head"><h2>${esc(tabName(S.view, cap(S.view)))}</h2></div>${K.tables.emptyState()}`
      : mod
        ? mod.render(S.arg)
        : S.view === 'method'
          ? method()
          : overview();
    $('#view').innerHTML = selLine() + page;
    document.title =
      S.view === 'overview'
        ? D.site.name
        : `${mod?.title ? mod.title(S.arg) : tabName(S.view, cap(S.view))} · ${D.site.name}`; // the page first: "FUS R216 · <site>"
    document.body.classList.toggle('slim', (S.view !== 'overview' || !!S.arg) && D.header?.compact === true); // the full header band on every page unless website.header.compact: true
    // CSS: under 700 px the header is one row on these pages, and on a phone's Overview too (the cell drawing starts on the first screen)
    const phone = matchMedia('(max-width: 700px)');
    const compactPhone = () =>
      document.body.classList.toggle('compact-phone', S.view !== 'overview' || !!S.arg || phone.matches);
    compactPhone();
    if (!K.phoneWatch) (K.phoneWatch = phone).addEventListener?.('change', compactPhone);
    document.body.classList.remove('bar-hidden');
    document.querySelector('.toolbar')?.removeAttribute('inert');
    K.barReset?.();
    if (mod?.after) mod.after(S.arg);
    if (S.view === 'method') foldMethod();
    if (S.view === 'method') {
      // a section's address scrolls to it; a part's (#method/cite) stays at the top, under the menu; a change to the table of tests stays at the table
      const at = S.stay || (S.arg && !M_PARTS.some(([k]) => k === S.arg) ? 'm-' + S.arg : '');
      S.stay = '';
      if (at) {
        const find = () => document.getElementById(at) || document.getElementById(at.replace(/^m-/, 'm-q-'));
        if (K.landOn) K.landOn(find);
        else find()?.scrollIntoView({ block: 'start' });
      }
    }
    K.rail?.();
    (K.afterRender || []).forEach((f) => f()); // the modules' own touches after a page is drawn (kit-search.js)
    linkPass();
  }
  // ---- folds: open or closed for this visit only (nothing is remembered, and the address does not carry them), unless the
  // reader saves a selection: its open folds are saved with it and come back when it is opened (kit-select.js) ----------
  K.folds = {}; // fold id -> open, for the folds of this page
  let foldKey = '',
    foldPending = null;
  K.foldOpen = (id, dflt) => (id in K.folds ? K.folds[id] : !!dflt);
  K.fold = (id, title, sum, body, open) =>
    `<details class="pfold" id="${id}"${K.foldOpen(id, open) ? ' open' : ''}><summary>` +
    `<span class="pfm" aria-hidden="true"></span><h3>${title}</h3><span class="fsum">${sum || ''}</span></summary>` +
    `<div class="pfold-body">${body}</div></details>`;
  K.foldsForSave = () => ({ ...K.folds });
  K.restoreFolds = (f) => {
    foldPending =
      f && Object.keys(f).length
        ? Object.fromEntries(Object.entries(f).map(([id, on]) => [K.foldId?.(id) || id, on]))
        : null;
  };
  document.addEventListener('click', (e) => {
    const d = e.target.closest?.('summary')?.parentElement;
    if (d && d.tagName === 'DETAILS' && d.id)
      setTimeout(() => {
        K.folds[d.id] = d.open;
      }, 0);
  });
  (K.afterRender ||= []).push(() => {
    if (!S.jumpArg) return;
    const id = `sec-${S.jumpArg}`;
    S.jumpArg = '';
    setTimeout(() => {
      let t = document.getElementById(id);
      if (!t && K.ovDrawThrough?.(id)) {
        render();
        t = document.getElementById(id);
      }
      t?.scrollIntoView({ block: 'start' });
      // the sections above fill in after the jump and move the target: land on it again until the reader scrolls
      if (!t) return;
      let moved = false;
      const stop = () => (moved = true),
        evs = ['wheel', 'touchstart', 'keydown', 'mousedown'];
      evs.forEach((ev) => addEventListener(ev, stop, { once: true, passive: true }));
      let n = 0;
      const want = parseFloat(getComputedStyle(t).scrollMarginTop) || 0, // where it lands (below the sticky bar)
        tick = setInterval(() => {
          const el = document.getElementById(id);
          if (!moved && el && Math.abs(el.getBoundingClientRect().top - want) > 12)
            el.scrollIntoView({ block: 'start' });
          if (moved || ++n >= 16) {
            clearInterval(tick);
            evs.forEach((ev) => removeEventListener(ev, stop));
          }
        }, 400);
    }, 0);
  });
  (K.afterRender ||= []).push(() => {
    const key = S.view + '/' + (S.arg || '');
    if (foldPending) {
      K.folds = foldPending;
      foldPending = null;
      foldKey = key;
    } else if (key !== foldKey) {
      K.folds = {};
      foldKey = key;
    }
    Object.entries(K.folds).forEach(([id, on]) => {
      const d = document.getElementById(id);
      if (d && d.tagName === 'DETAILS' && d.open !== on) d.open = on;
    });
  });
  // ---- links and new tabs: one pass after each render, and after content that arrives later --------------------------
  // Tiles and table rows carry their page (data-href) so Ctrl/Cmd-click and middle-click open it in a new tab; a tile's
  // title is a real link. Every external link opens in a new tab with an icon (CSS) and hidden text. Idempotent, so it may run on any change.
  const newTab = (href) => {
    window.open(href, '_blank', 'noopener');
  };
  function linkPass() {
    const root = document.body;
    root.querySelectorAll('.tile[data-tile]:not([data-group])').forEach((t) => {
      const h = tileHref(t.dataset.tile);
      if (t.dataset.href === h) return;
      t.dataset.href = h;
      const h3 = t.querySelector('header h3');
      if (h3 && !h3.querySelector('a')) {
        const a = document.createElement('a');
        a.className = 'tile-link';
        a.href = h;
        // one inline child: a touch screen lays the link out as a flex box, which would split the title's abbr from its words
        const words = document.createElement('span');
        words.append(...h3.childNodes);
        a.append(words);
        h3.append(a);
      } else h3?.querySelector('a.tile-link')?.setAttribute('href', h);
    });
    root.querySelectorAll('tr[data-acc]:not([data-href])').forEach((r) => {
      r.dataset.href = link('protein', r.dataset.acc);
    });
    root.querySelectorAll('tr[data-goto]:not([data-href])').forEach((r) => {
      r.dataset.href = link('protein', r.dataset.goto);
    });
    root.querySelectorAll('a[href^="http"]:not([data-ext])').forEach((a) => {
      a.dataset.ext = '';
      a.target = '_blank';
      a.rel = [...new Set((a.rel + ' noopener').trim().split(/\s+/))].join(' ');
      if (a instanceof SVGElement) return;
      const txt = a.textContent.trim();
      if (/↗$/.test(txt)) a.dataset.ext = 'arrow';
      if (txt && !a.hasAttribute('aria-label')) a.setAttribute('aria-label', `${txt} (opens in a new tab)`); // an attribute, not hidden text, so the page's words are its own
    });
  }
  K.linkPass = linkPass;
  {
    let raf = 0;
    new MutationObserver(() => {
      if (!raf)
        raf = requestAnimationFrame(() => {
          raf = 0;
          linkPass();
        });
    }).observe(document.body, { childList: true, subtree: true });
  }
  document.addEventListener(
    'click',
    (e) => {
      // Ctrl/Cmd-click on a tile or row opens its page in a new tab
      const el = e.target.closest('[data-href]');
      if (el && (e.metaKey || e.ctrlKey) && !e.target.closest('a, button, input, select, summary')) {
        e.preventDefault();
        e.stopPropagation();
        newTab(el.dataset.href);
      }
    },
    true
  );
  document.addEventListener('mousedown', (e) => {
    if (e.button === 1 && e.target.closest('[data-href]') && !e.target.closest('a, button')) e.preventDefault();
  }); // no autoscroll
  document.addEventListener('auxclick', (e) => {
    const el = e.button === 1 && e.target.closest('[data-href]');
    if (el && !e.target.closest('a, button, input, select, summary')) {
      e.preventDefault();
      newTab(el.dataset.href);
    }
  });
  const tip = $('#tip');
  function showTip(e, r) {
    const selNote =
      (r.selection
        ? `<br><span class="muted">${
            r.descriptive ? 'Your selection: shown, not tested' : 'Your selection, tested in this browser (exploratory)'
          }</span>`
        : '') +
      (r.ref && !r.vs
        ? `<br><span class="muted">Whole dataset: ${esc(effText(r.ref))}${
            r.ref.lo != null ? ` (95% CI ${fxn(r.ref.lo)}–${fxn(r.ref.hi)})` : ''
          }, q ${fq(r.ref.q)} (tick)</span>`
        : '');
    if (r.vs) {
      const set = SETS(r.analysis),
        unit = set ? setUnit(r.analysis) : W.marks;
      tip.innerHTML =
        `<b>${esc(r.label)}</b>${
          r.help ? `<br><span class="muted">${esc(r.help)}</span>` : ''
        }<br>${int(r.a)} of ${int(r.a + r.b)} ${esc(unit)} of your ` +
        `selection (${pct(r.a, r.a + r.b)}) against ${int(r.c)} of ${int(r.c + r.d)} ${
          set
            ? S.vs === 'cmp'
              ? esc(setUnit(r.analysis)) + ' of ' + esc(cmpName())
              : 'other ' + esc(markedUnits(r.analysis))
            : esc(vsName())
        } (${pct(r.c, r.c + r.d)})` +
        `<br>${
          set && S.vs !== 'cmp'
            ? `${fxn(r.fold)}× (one-sided hypergeometric over the ${esc(W.marked)} proteins)`
            : `OR ${fxn(r.or)}${r.lo != null ? ` (95% CI ${fxn(r.lo)} to ${fxn(r.hi)})` : ''} · ${
                set ? 'across all proteins' : METHOD[r.method] || esc(r.method)
              }${
                r.strata
                  ? `, ${int(r.strata)} informative ${r.method === 'study' ? 'groups of studies or databases' : 'proteins'}`
                  : ''
              }`
        }, q ${fq(r.q)}` +
        selNote;
    } else if (SETS(r.analysis)) {
      const st = STRAT[r.analysis + '\u0000' + r.category];
      tip.innerHTML =
        `<b>${esc(r.label)}</b><br>${int(r.a)} of ${int(r.a + r.b)} ${
          r.selection ? esc(setUnit(r.analysis)) + ' of your selection' : esc(markedUnits(r.analysis))
        } (${pct(r.a, r.a + r.b)}) vs ${int(r.c)} of ${int(r.c + r.d)} other ${esc(setUnit(r.analysis))} (${pct(r.c, r.c + r.d)})` +
        `<br>${fxn(r.eff)}×, q ${fq(r.q)} (one-sided hypergeometric, not adjusted for abundance)` +
        (st && !r.selection
          ? `<br>${esc(cap(EST_TEST))}: odds ratio ${fxn(st.eff)}${
              st.lo != null ? ` (95% CI ${fxn(st.lo)}–${fxn(st.hi)})` : ''
            }, q ${fq(st.q)}`
          : '') +
        selNote;
    } else
      tip.innerHTML =
        `<b>${esc(r.label)}</b>${r.help ? `<br><span class="muted">${esc(r.help)}</span>` : ''}` +
        `<br>${int(r.a)} of ${int(r.a + r.b)} ${esc(W.marks)} (${pct(r.a, r.a + r.b)}) vs ${int(r.c)} of ${int(r.c + r.d)} other ${esc(W.residues)} (${pct(r.c, r.c + r.d)})` +
        (r.or == null
          ? `<br>No test ${METHOD[r.method] || esc(r.method)}: no protein has ${esc(W.residues)} both in ` +
            `this class and outside it`
          : `<br>OR ${fxn(r.or)}${
              r.lo != null ? ` (95% CI ${fxn(r.lo)}–${fxn(r.hi)})` : ''
            }, q ${fq(r.q)} · ${METHOD[r.method] || esc(r.method)}${
              r.strata != null && r.method === 'mantel_haenszel' ? `, ${int(r.strata)} informative ` + `proteins` : ''
            }`) +
        (r.dir === 'same' ? '<br>q ≤ 0.05, but within 1.1× either way: about the same' : '') +
        selNote;
    tip.hidden = false;
    tip.style.left = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8) + 'px';
    tip.style.top = Math.min(e.clientY + 14, innerHeight - tip.offsetHeight - 8) + 'px';
  }
  function placeTip(e) {
    tip.hidden = false;
    tip.style.left = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8) + 'px';
    tip.style.top = Math.min(e.clientY + 14, innerHeight - tip.offsetHeight - 8) + 'px';
  }
  document.addEventListener('mousemove', (e) => {
    const el = e.target.closest('.drow,.trow');
    if (el && REG[+el.dataset.r]) {
      showTip(e, REG[+el.dataset.r]);
      return;
    }
    const sr = e.target.closest('tr[data-i]');
    if (sr && S.view === 'method') {
      showTip(e, D.rows[+sr.dataset.i]);
      return;
    }
    for (const [sel, fn] of K.tips) {
      const t = e.target.closest(sel);
      if (t) {
        const h = fn(t);
        if (h) {
          tip.innerHTML = h;
          placeTip(e);
          return;
        }
      }
    }
    tip.hidden = true;
  });
  document.addEventListener('click', (e) => {
    for (const [sel, fn] of K.clicks) {
      const el = e.target.closest(sel);
      if (el) {
        fn(el, e);
        return;
      }
    }
    const tl = e.target.closest('.tile[data-tile]:not([data-group])');
    if (tl && !e.target.closest('a,button')) {
      go('overview', { arg: tl.dataset.tile });
      return;
    }
    const t = e.target.closest(
      '[data-go],[data-try],[data-m],[data-vs],th[data-sort],[data-sort-strength],#dl,#dl-cff,#copy-cite,#how,[data-all],[data-exp],[data-theme-choice],[data-stat-more],[data-skip]'
    );
    if (!t) return;
    if (t.tagName === 'A') {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
      e.preventDefault();
    } // a modified click is the browser's: a new tab
    if (t.dataset.go) {
      const [v, ...rest] = t.dataset.go.split('/');
      go(v, { arg: rest.join('/') });
    } else if (t.dataset.try) {
      S.q = K.sel?.canonQ ? K.sel.canonQ(t.dataset.try) : t.dataset.try;
      if (!openIfOne()) {
        writeHash(true);
        render();
      }
    } else if (t.dataset.m) {
      S.m = t.dataset.m;
      writeHash(false);
      render();
    } else if (t.dataset.vs) {
      S.vs = t.dataset.vs;
      if (S.vs === 'residues' && S.m === 'study') S.m = 'mantel_haenszel';
      if (S.vs === 'residues' && A[S.arg]?.kind === 'attribute') S.arg = '';
      writeHash(true);
      render();
    } else if ('statMore' in t.dataset) {
      S.nStat += 200;
      S.stay = 'm-every';
      render();
    } else if ('skip' in t.dataset) {
      const v = $('#view');
      v.setAttribute('tabindex', '-1');
      v.focus();
      v.scrollIntoView({ block: 'start' });
    } else if ('sortStrength' in t.dataset) {
      S.desc = S.sort === 'strength' ? !S.desc : true;
      S.sort = 'strength';
      S.nStat = 200;
      S.stay = 'm-every';
      writeHash(false);
      render();
    } else if (t.dataset.sort) {
      S.desc = S.sort === t.dataset.sort ? !S.desc : t.dataset.sort !== 'q';
      S.sort = t.dataset.sort;
      S.nStat = 200;
      S.stay = 'm-every';
      writeHash(false);
      render();
    } else if (t.id === 'dl')
      download(
        `${D.site.id}_statistics${S.a ? '_' + S.a : ''}.tsv`,
        statisticsTsv(shownStatistics()),
        'text/tab-separated-values'
      );
    else if (t.dataset.exp) exportCard(t.dataset.exp, t.dataset.aid, t);
    else if (t.id === 'how') {
      S.how = !S.how;
      render();
    } else if (t.dataset.all) {
      const k = t.dataset.all;
      if (S.all.has(k)) S.all.delete(k);
      else S.all.add(k);
      render();
    } else if (t.id === 'dl-cff') download('CITATION.cff', CIT.cff || '', 'text/yaml');
    else if (t.id === 'copy-cite') copyText(citeText(), t);
    else if (t.dataset.themeChoice) setTheme(t.dataset.themeChoice);
  });
  document.addEventListener(
    'toggle',
    (e) => {
      const d = e.target;
      if (!(d instanceof HTMLDetailsElement) || !d.classList.contains('score')) return;
      if (d.open) S.open.add(d.dataset.key);
      else S.open.delete(d.dataset.key);
      writeHash(false);
    },
    true
  );
  document.addEventListener('keydown', (e) => {
    const tl = e.target.closest?.('.tile[data-tile]:not([data-group])');
    if (tl && e.target === tl && e.key === 'Enter') go('overview', { arg: tl.dataset.tile });
  });
  // a sortable header sorts from the keyboard too
  document.addEventListener('keydown', (e) => {
    const th = e.target.closest?.('th[data-psort], th[data-ssort]');
    if (th && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      th.click();
    }
  });
  document.addEventListener('input', (e) => {
    if (e.target.id === 'f-sq') {
      clearTimeout(timer);
      timer = setTimeout(() => {
        S.sq = e.target.value.trim();
        S.nStat = 200;
        S.stay = 'm-every';
        writeHash(false);
        render();
        const f = $('#f-sq');
        if (f) {
          f.focus();
          f.setSelectionRange(f.value.length, f.value.length);
        }
      }, 200);
    }
  });
  document.addEventListener('change', (e) => {
    if (e.target.dataset?.variantHref != null) {
      location.href = e.target.dataset.variantHref + location.hash;
      return;
    }
    if (e.target.id === 'f-a') {
      S.a = e.target.value;
      S.nStat = 200;
      S.stay = 'm-every';
      writeHash(false);
      render();
    }
    if (e.target.id === 'f-m') {
      S.m = e.target.value;
      S.nStat = 200;
      S.stay = 'm-every';
      writeHash(false);
      render();
    }
  });
  let timer;
  let typing = false,
    nWords = 0;
  $('#q').addEventListener('input', (e) => {
    clearTimeout(timer);
    qPending = true;
    // two or more words arriving at once are a paste: a list of names opens the list page, as Enter on it does
    const n = (e.target.value.match(/\S+/g) || []).length,
      pasted = n - nWords >= 2;
    nWords = n;
    timer = setTimeout(() => {
      qPending = false;
      S.q = e.target.value.trim();
      if (pasted && K.openList?.()) {
        committed = S.q;
        typing = false;
        return;
      }
      if (pasted && openFew()) {
        committed = S.q;
        typing = false;
        return;
      }
      const was = location.hash,
        first = !typing;
      writeHash(first);
      if (first) draft = location.hash !== was;
      typing = true;
      render();
      $('#q').focus();
    }, 150);
  });
  $('#q').addEventListener('blur', () => {
    typing = draft = false;
  });
  // the search as last committed (on focus, Enter, a chosen suggestion or the ×): Escape returns the box to it, so a
  // half-typed edit is cancelled, and never clears the selection (the × and Clear all do, with an Undo)
  let committed = S.q;
  K.commitQ = () => {
    committed = S.q;
  };
  $('#q').addEventListener('focus', (e) => {
    nWords = (e.target.value.match(/\S+/g) || []).length;
    if (!qPending) committed = S.q;
  });
  $('#q').addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.preventDefault(); // a search box's own Escape empties it: here it never does
    clearTimeout(timer);
    qPending = false;
    typing = false;
    if (e.target.value.trim() === committed && S.q === committed) return;
    e.target.value = committed;
    if (S.q !== committed) {
      S.q = committed;
      writeHash(false);
      render();
      $('#q').focus();
    }
  });
  // a short note at the foot of the window with one action ("Undo"); it goes after a few seconds or on Escape
  let toastTimer;
  function toast(text, action, label = 'Undo') {
    let el = document.getElementById('ptmc-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ptmc-toast';
      el.className = 'toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.innerHTML =
      `<span>${esc(text)}</span>` +
      (action ? `<button type="button" class="btn small" data-toast-act>${esc(label)}</button>` : '');
    el.hidden = false;
    el.onclick = (e) => {
      if (!e.target.closest('[data-toast-act]')) return;
      el.hidden = true;
      action();
    };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 8000);
  }
  // the selection as it is now (the whole address), and a toast that puts it back. When the entry before the current one is
  // that address, Undo goes back to it; otherwise it writes the address as a new entry.
  K.undoable = (text) => {
    const was = hashNow();
    return () => {
      const now = location.hash,
        mine = history.state;
      toast(text, () => {
        if (location.hash === now && mine?.ptmcFrom === was && history.state?.ptmcSeq === mine.ptmcSeq) {
          addEventListener(
            'popstate',
            () => {
              committed = S.q;
            },
            { once: true }
          );
          history.back();
          return;
        }
        if (location.hash !== was) history.pushState(null, '', was);
        onNav();
        committed = S.q;
      });
    };
  };
  K.toast = toast;
  // two or more sites named (AKT1 S473 T308, AKT1 S473, AKT1 T308) and nothing else: the Sites view, the selected-sites
  // layout with exactly those sites; the ones the data has no mark for are said once the marks are in
  let fewNote = S.view === 'sites' ? S.q : ''; // also a link that arrives at the Sites view with the search
  (K.afterRender ||= []).push(() => {
    if (!fewNote || !K.sel?.peek?.()) return;
    const q = K.sel.parse(fewNote),
      miss = q.missing;
    fewNote = '';
    if (miss.length && new Set(q.sites.map((x) => `${x[0]}:${x[1]}`)).size > 1)
      toast(`Not available, left out: ${miss.join(', ')}`);
  });
  function openFew() {
    const q = K.sel?.parse(S.q);
    if (!q || !K.views.sites || q.terms.length || q.words.length || q.unmatched.length) return false;
    // a protein named again beside its own sites (AKT1 S473 vs AKT1 T308) adds nothing; another one is a list
    if (q.absent.length || q.ignored.length || new Set(q.sites.map((x) => `${x[0]}:${x[1]}`)).size < 2) return false;
    if (q.genes.some((g) => !q.sites.some((x) => x[0] === g))) return false;
    fewNote = S.q;
    go('sites');
    return true;
  }
  // a search that names one protein (and nothing else) opens it; "GENE <site>" opens the site's card
  function openIfOne() {
    const q = K.sel?.parse(S.q);
    if (!q || q.terms.length || q.words.length || q.unmatched.length || q.absent.length || q.ignored.length)
      return false;
    if (openFew()) return true;
    const prots = [...new Set([...q.genes, ...q.sites.map((x) => x[0])])];
    if (prots.length !== 1 || !K.views.protein) return false;
    const acc = D.proteins[prots[0]][0],
      site = q.sites.length === 1 ? '/' + q.sites[0][1] : '';
    // a variant word with a site (TP53 R213 mutation): the card opens at its variants, as the Variants line does
    if (site && window.PTMNames.asksVariants(S.q.split(/[\s,;]+/))) {
      location.hash = link('protein', acc + site, { open: 'sc-variants' });
      return true;
    }
    go('protein', { arg: acc + site });
    return true;
  }
  K.openIfOne = openIfOne;
  $('#q').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      clearTimeout(timer);
      qPending = false;
      S.q = e.target.value.trim();
      committed = S.q;
      typing = false;
      if (!openIfOne() && !K.openLight?.(S.q) && !K.openList?.()) {
        writeHash(true);
        render();
      }
      draft = false;
    }
  });
  $('#q-clear').addEventListener('click', () => {
    const undo = S.q ? K.undoable('Search cleared.') : null;
    S.q = '';
    committed = '';
    writeHash(true);
    render();
    $('#q').focus();
    undo?.();
  });
  let byLink = false;
  // where each page was scrolled to, for Back and Forward; a link opens its page at the top
  const scrolled = {};
  const pageOf = () => S.view + '/' + S.arg;
  K.rememberScroll = () => {
    if (shown != null) scrolled[shown] = scrollY;
  }; // before a click changes the address in place: Back returns to this scroll
  const onNav = () => {
    if (location.hash === shown) return;
    // a step back or forward over an opened section, not a link that lands on one
    const stepped = shownFrom === location.hash || (history.state?.ptmcFrom ?? null) === shown;
    shownFrom = history.state?.ptmcFrom ?? null;
    if (stepped && K.onlySections?.(shown, location.hash)) {
      shown = location.hash;
      return;
    }
    if (shown != null) scrolled[shown] = scrollY;
    const was = pageOf(),
      wasProt = S.view === 'protein' ? S.arg.split('/')[0] : null;
    readHash();
    if (S.legacy) writeHash(false);
    shown = location.hash;
    render();
    const samePage = pageOf() === was || (wasProt && S.view === 'protein' && S.arg.split('/')[0] === wasProt);
    if (!byLink && scrolled[shown] != null) scrollTo(0, scrolled[shown]);
    else if (!samePage && !(S.view === 'method' && S.arg && !M_PARTS.some(([k]) => k === S.arg))) scrollTo(0, 0);
    byLink = false;
  };
  document.addEventListener(
    'click',
    (e) => {
      if (e.target.closest?.('a[href^="#"]:not([data-jump]):not([data-go]):not([data-try])')) byLink = true;
    },
    true
  );
  addEventListener('hashchange', onNav);
  addEventListener('popstate', onNav);
  function setTheme(choice) {
    if (choice === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = choice;
    try {
      if (choice === 'auto') localStorage.removeItem('ptmc-theme');
      else localStorage.setItem('ptmc-theme', choice);
    } catch (err) {
      /* storage may be blocked */
    }
    document
      .querySelectorAll('[data-theme-choice]')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.themeChoice === choice)));
    if (themed) render();
  }
  // the pinned sidebar sits just under the sticky toolbar, whatever the toolbar's height
  // when the toolbar grows or shrinks (the selection bar wraps), the pinned sidebar's content keeps its place
  let barH = null;
  // a large screen (CSS: min 1200 x 800): the site's name, counts and citation line stay in view above the toolbar, in a fixed strip that
  // shows once the toolbar sticks. It is fixed and the toolbar sticks 44 px lower, so nothing in the page moves when it appears.
  const dockH = () => parseFloat(getComputedStyle(document.body).getPropertyValue('--dock-h')) || 0;
  function dock() {
    const d = document.getElementById('dock'),
      a = document.querySelector('.hero h1 a');
    if (!d || !a) return;
    // one bar, one line: the site's name, the PTM switcher, the pages (those that do not fit go under "More"), a search and the
    // selection. The counts and "How to cite" are not in it (the header, the pages and the footer have them).
    d.innerHTML =
      `<div class="wrap"><a class="dock-name" href="${esc(a.getAttribute('href'))}" title="Back to the ` +
      `overview">${
        a.querySelector('img')
          ? `<img src="${esc(a.querySelector('img').getAttribute('src'))}" alt="" ` + `width="28" height="28">`
          : ''
      }<span>${esc(a.textContent.trim())}</span></a>` +
      // while the toolbar is slid away on the way down, the bar carries the pages, a search and the selection; each is shown
      // only then (CSS body.bar-hidden), so nothing is doubled while the toolbar is in view
      `<span class="dock-x dock-tabs" role="group" aria-label="Pages"></span>` +
      `<span class="dock-end">` +
      `<span class="dock-x dock-search"><input id="dock-q" type="search" autocomplete="off" spellcheck="false" ` +
      `placeholder="Search" aria-label="Search proteins and sites, or filter"><button type="button" class="dock-ico" ` +
      `data-dock-search aria-label="Search" title="Search and pages">⌕</button></span>` +
      `<button type="button" class="dock-x dock-sel" data-rail-open="filters" aria-label="${K.ACT.filters}"></button>` +
      `</span></div>`;
    d.dataset.bar = (HDR.bar || BAR_ITEMS).join(' ');
  }
  const BAR_ITEMS = ['home', 'switch', 'search', 'tabs', 'summary'],
    HDR = D.header || {};
  // the bar never wraps: the switcher gives up its site name first ("PTM ▾"), then the last pages go under "More", the open page
  // never among them
  function fitDock() {
    const d = document.getElementById('dock'),
      box = d?.querySelector('.dock-tabs');
    if (!box || getComputedStyle(box).display === 'none') return;
    const tabs = [...box.querySelectorAll(':scope > .tab')],
      more = box.querySelector('.dock-more');
    let menu = document.getElementById('dock-more-menu');
    if (!menu) {
      menu = document.createElement('div');
      menu.id = 'dock-more-menu';
      menu.className = 'dock-more-menu';
      menu.hidden = true;
      d.append(menu);
    }
    menu.hidden = true;
    menu.innerHTML = '';
    more?.setAttribute('aria-expanded', 'false');
    tabs.forEach((t) => (t.hidden = false));
    if (more) more.hidden = true;
    d.classList.remove('sw-short', 'tight', 'snug');
    const over = () => box.scrollWidth > box.clientWidth + 1;
    if (!over() || !more) return;
    // first the selection's words and the search box give room, then the tabs and the search box close up (so that every
    // explorer shows the same pages where they fit), then the switcher gives up its site name
    d.classList.add('tight');
    if (!over()) return;
    d.classList.add('snug');
    if (!over()) return;
    d.classList.add('sw-short');
    if (!over()) return;
    more.hidden = false;
    for (let i = tabs.length - 1; i >= 1 && over(); i--) {
      if (tabs[i].getAttribute('aria-current') === 'page') continue;
      tabs[i].hidden = true;
    }
    menu.innerHTML = tabs
      .filter((t) => t.hidden)
      .map((t) => {
        const c = t.cloneNode(true);
        c.hidden = false;
        c.classList.add('more-item');
        return c.outerHTML;
      })
      .join('');
  }
  K.fitDock = fitDock;
  addEventListener('resize', () => fitDock());
  K.clicks.push([
    '.dock-more',
    (el) => {
      const menu = document.getElementById('dock-more-menu');
      if (!menu) return;
      const open = menu.hidden;
      menu.hidden = !open;
      el.setAttribute('aria-expanded', String(open));
      if (open) {
        const r = el.getBoundingClientRect();
        menu.style.top = `${Math.round(r.bottom + 4)}px`;
        menu.style.right = `${Math.max(8, Math.round(innerWidth - r.right))}px`;
        menu.querySelector('a, .tab')?.focus();
      }
    },
  ]);
  const closeMore = (back) => {
    const menu = document.getElementById('dock-more-menu'),
      b = document.querySelector('.dock-more');
    if (!menu || menu.hidden) return;
    menu.hidden = true;
    b?.setAttribute('aria-expanded', 'false');
    if (back) b?.focus();
  };
  document.addEventListener('keydown', (e) => e.key === 'Escape' && closeMore(true));
  document.addEventListener('click', (e) => {
    if (!e.target.closest?.('.dock-more, .dock-more-menu')) closeMore(false);
    else if (e.target.closest?.('.dock-more-menu a')) closeMore(false);
  });
  // the compact bar's parts that follow the page: the tabs, the search text and the selection's counts
  function dockSync() {
    const d = document.getElementById('dock');
    if (!d) return;
    const tabs = d.querySelector('.dock-tabs'),
      src = document.getElementById('tabs');
    if (tabs && src) {
      tabs.innerHTML =
        [...src.querySelectorAll('.tab:not(.rail-btn)')]
          .map((a) => {
            const c = a.cloneNode(true);
            c.removeAttribute('id');
            return c.outerHTML;
          })
          .join('') +
        `<button type="button" class="dock-more" aria-expanded="false" aria-controls="dock-more-menu" hidden>More ▾</button>`;
      fitDock();
    }
    const q = d.querySelector('#dock-q'),
      main = document.getElementById('q');
    if (q && main && document.activeElement !== q) q.value = main.value;
    const sel = d.querySelector('.dock-sel');
    if (sel && K.sel?.nMarks) {
      const on = K.sel.active?.();
      sel.innerHTML = K.sel.loading?.()
        ? `<span class="dock-sel-w">Loading…</span>` +
          (on ? ' <i class="dock-dot" aria-label="a filter is on"></i>' : '')
        : `<b>${int(K.sel.nMarks())}</b><span class="dock-sel-w"> ${esc(K.sel.nMarks() === 1 ? W.mark : W.marks)}</span><span class="dock-sel-p"> · <b>${int(
            K.sel.nProteins()
          )}</b> ${K.sel.nProteins() === 1 ? 'protein' : 'proteins'}</span>` +
          (on ? ' <i class="dock-dot" aria-label="a filter is on"></i>' : '');
      sel.title = on ? 'A selection is on: open the filters' : 'Open the filters';
    }
  }
  K.dockSync = dockSync;
  // a table's column heads say they head columns (the row heads of a table that has them say so themselves)
  (K.afterRender ||= []).push(() =>
    document.querySelectorAll('#view thead th:not([scope])').forEach((th) => th.setAttribute('scope', 'col'))
  );
  (K.afterRender ||= []).push(dockSync);
  K.dock = dock;
  const dockOn = () => {
    const t = document.querySelector('.toolbar'),
      h = dockH(),
      on = h > 0 && !!t && t.getBoundingClientRect().top <= h + 0.5;
    document.body.classList.toggle('dock-on', on);
  };
  addEventListener('scroll', dockOn, { passive: true });
  addEventListener('resize', dockOn);
  const toolbarH = () => {
    dockOn();
    const t = document.querySelector('.toolbar'),
      h = t && getComputedStyle(t).position === 'sticky' ? Math.ceil(t.getBoundingClientRect().height) + dockH() : 0;
    const rail = document.getElementById('rail');
    if (barH != null && h !== barH && rail && document.body.classList.contains('rail-pinned') && rail.scrollTop > 0)
      rail.scrollTop += h - barH;
    barH = h;
    document.documentElement.style.setProperty('--toolbar-h', `${h}px`);
    // what covers the top of the window once the page is scrolled: the toolbar and the strip above it, or on a phone (the toolbar scrolls
    // away) the strip alone; the one offset a jump lands below (CSS scroll-margin-top, K.landOn)
    document.documentElement.style.setProperty('--sticky-h', `${h || dockH()}px`);
  };
  // the search, selection line and tabs slide away on the way down and come back on the way up (a transform: nothing in the page
  // moves); the compact bar above keeps the site, the way home, the switcher, a search, the pages and the selection
  // (website.header.scroll_bar: false keeps the toolbar in view on a large screen; a phone always slides it)
  {
    let lastY = scrollY;
    const tbEl = () => document.querySelector('.toolbar'),
      hide = (on) => {
        document.body.classList.toggle('bar-hidden', on);
        if (on) fitDock();
        const tb = tbEl();
        if (tb) tb.inert = on; // not in the tab order while it is away: the bar has the same things
      };
    K.barReset = () => {
      lastY = scrollY; // a new page starts from where it is drawn, not from where the last one was left
    };
    K.showToolbar = (focusQ) => {
      hide(false);
      lastY = scrollY + 1000; // not slid away again by the scroll that follows
      if (focusQ) document.getElementById('q')?.focus();
    };
    addEventListener(
      'scroll',
      () => {
        const y = scrollY,
          dy = y - lastY,
          tb = tbEl();
        if (!tb || (innerWidth > 700 && HDR.scroll_bar === false)) {
          if (document.body.classList.contains('bar-hidden')) hide(false);
          lastY = y;
          return;
        }
        // near the top the bar is always in full, however small the last step was and whichever page is drawn
        if (y < 8) {
          if (document.body.classList.contains('bar-hidden') || tb.inert) hide(false);
          lastY = y;
          return;
        }
        if (Math.abs(dy) < 6) return;
        lastY = y;
        const busy =
          tb.contains(document.activeElement) && /input|textarea|select/i.test(document.activeElement.tagName);
        hide(dy > 0 && document.body.classList.contains('dock-on') && !busy);
      },
      { passive: true }
    );
    K.clicks.push(['[data-dock-search]', () => K.showToolbar(true)]);
    document.addEventListener('input', (e) => {
      if (e.target.id !== 'dock-q') return;
      const q = document.getElementById('q');
      if (q) {
        q.value = e.target.value;
        q.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.target.id !== 'dock-q' || e.key !== 'Enter') return;
      const q = document.getElementById('q');
      if (q) q.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    });
  }
  try {
    new ResizeObserver(toolbarH).observe(document.querySelector('.toolbar'));
  } catch (e) {
    addEventListener('resize', toolbarH);
  }
  let themed = false;
  // the figures take their colors when drawn: draw again when the system theme changes under "auto"
  try {
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (!document.documentElement.dataset.theme) render();
    });
  } catch (err) {
    /* old browsers */
  }
  // the footer: licenses and privacy, on every page (the Method page has the full text)
  const upd = D.built || D.run?.written; // when `ptmc web` built this site (else when the run was written)
  $('#credit').innerHTML =
    `${esc(D.site.name)} · <a href="${esc(D.kit.url || (CIT.version ? '#method/cite' : '#method/made'))}">App: PTMcontext ${esc(D.kit.version)}</a>` +
    [CIT.version && CIT.date ? hdate(CIT.date) : '', D.kit.commit ? 'build ' + shortCommit(D.kit.commit) : '']
      .filter(Boolean)
      .map(esc)
      .join(', ')
      .replace(/^(.+)$/, ' ($1)') +
    (!CIT.version && upd ? ` · updated <time datetime="${esc(upd)}">${esc(hdate(upd))}</time>` : '') +
    (D.dataset
      ? ` · Data: ${esc(D.dataset.label || 'dataset')} ${esc(D.dataset.version)}${
          D.dataset.doi
            ? ` (<a href="https://doi.org/${esc(D.dataset.doi)}">doi:${esc(D.dataset.doi)}</a>)`
            : D.dataset.date
              ? ` (${esc(hdate(D.dataset.date))})`
              : ''
        }`
      : '') +
    ` · code: ${esc(hlicence(D.kit.licence || 'MIT'))}${CIT.licence ? ` · data: ${esc(hlicence(CIT.licence))}` : ''}` +
    ` · No cookies, no tracking. Protein pages fetch public data from UniProt, AlphaFold DB, PDBe and STRING by accession.`;
  // one footer on every page: Cite · Download · Methods · Keyboard shortcuts · Source code · Data DOI · Privacy, then the theme
  $('#foot-links').innerHTML = [
    ['Cite', link('method', 'cite')],
    (D.downloads || []).length ? ['Download', link('method', 'download')] : null,
    ['Methods', link('method', '')],
    ['Keyboard shortcuts', '', 'data-keys-open'],
    D.kit.url ? ['Source code ↗', D.kit.url] : null,
    D.dataset?.doi ? ['Data DOI', `https://doi.org/${D.dataset.doi}`, '', `doi:${D.dataset.doi}`] : null,
    ['Privacy', link('method', 'privacy')],
  ]
    .filter(Boolean)
    .map(([t, h, attr, title]) =>
      h
        ? `<a href="${esc(h)}"${title ? ` title="${esc(title)}"` : ''}>${esc(t)}</a>`
        : `<button type="button" class="linkish" ${attr}>${esc(t)}</button>`
    )
    .join('');
  setTheme(document.documentElement.dataset.theme || 'auto');
  themed = true;
  // ---- hover text: a label or a short sentence; the detail is in Help and on the card the hover opens ----------------------------
  // The lines of a hover (<br> in the html ones, newlines in a title) are kept in order while the whole stays within HOVER_MAX
  // words; a source note (a muted span of more than 12 words) goes first; one line that is itself too long is cut at a sentence
  // or semicolon outside parentheses. The short footer ("Click for details") is always kept.
  const HOVER_MAX = 40,
    wordsIn = (t) => (String(t).match(/[A-Za-z0-9][\w'’-]*/g) || []).length;
  // a parenthesis of more than 8 words (a definition, a citation) goes first
  const dropLong = (t) => {
    let depth = 0,
      start = 0;
    for (let i = 0; i < t.length; i++) {
      if (t[i] === '(') {
        if (!depth) start = i;
        depth++;
      } else if (t[i] === ')' && depth && !--depth && wordsIn(t.slice(start, i + 1)) > 8)
        return dropLong(t.slice(0, start) + t.slice(i + 1));
    }
    return t;
  };
  const cutLine = (t0, budget) => {
    let t = dropLong(t0).replace(/\s+([:;,.])/g, '$1');
    if (wordsIn(t) <= budget) return t.trim();
    const parts = [];
    let depth = 0,
      at = 0;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (c === '(') depth++;
      else if (c === ')') depth = Math.max(0, depth - 1);
      else if (!depth && (c === ';' || c === '.') && /\s/.test(t[i + 1] || ' ')) {
        parts.push(t.slice(at, i + 1));
        at = i + 1;
      }
    }
    parts.push(t.slice(at));
    let out = '';
    for (const x of parts) {
      if (wordsIn(out + x) > budget) break;
      out += x;
    }
    if (!out.trim()) out = t.split(/\s+/).slice(0, Math.max(3, budget)).join(' ') + '…';
    return out.trim().replace(/;$/, '');
  };
  K.shortHover = (h, html = true) => {
    const sep = html ? '<br>' : '\n',
      txt = (x) => (html ? x.replace(/<\/?[a-z][^>]*>/gi, ' ') : x);
    if (!h || wordsIn(txt(h)) <= HOVER_MAX) return h;
    let lines = String(h).split(sep);
    if (html)
      lines = lines.filter((x) => {
        const m = /^<span class="muted">([^<]*)<\/span>$/.exec(x.trim());
        return !m || wordsIn(m[1]) <= 12;
      });
    const foot = html && /^<span class="muted">[^<]*<\/span>$/.test(lines[lines.length - 1] || '') ? lines.pop() : null;
    const out = [];
    let used = foot ? wordsIn(txt(foot)) : 0;
    for (const x of lines) {
      const n = wordsIn(txt(x));
      if (used + n <= HOVER_MAX) {
        out.push(x);
        used += n;
      } else {
        // only the plain text of a line can be cut (after a bold label); the first line is kept at least in part
        const pre = (/^<b>[^<]*<\/b>/.exec(x) || [''])[0],
          rest = x.slice(pre.length),
          room = HOVER_MAX - used - wordsIn(txt(pre));
        if (!/<\/?[a-z]/i.test(rest) && room >= 6) {
          const cut = cutLine(rest, room);
          out.push(pre + (/^\s/.test(rest) && !/^[:;,.]/.test(cut) ? ' ' : '') + cut);
        } else if (!out.length) out.push(x);
        break;
      }
    }
    if (foot) out.push(foot);
    return out.join(sep);
  };
  (window.PTMC_MODULES || []).forEach((f) => f(K));
  // every hover goes through it: the modules' hover functions, and the titles drawn on the page
  K.tips.forEach((e) => {
    const f = e[1];
    e[1] = (el) => K.shortHover(f(el));
  });
  (K.afterRender ||= []).push(() =>
    document.querySelectorAll('[title]').forEach((e) => {
      const t = e.getAttribute('title');
      if (t.length > 160 && wordsIn(t) > HOVER_MAX) e.setAttribute('title', K.shortHover(t, false));
    })
  );
  // the explorer's links put the selection before the hash (?q=FUS%20R216#P35637): it moves into the hash once, and leaves
  // the address's query, so a search cleared later stays cleared on reload
  (() => {
    const sp = new URLSearchParams(location.search);
    if (!['q', 'f'].some((k) => sp.has(k))) return;
    const [path, qs] = hashPath(location.hash).split('?'),
      hp = new Query(qs || '');
    ['q', 'f'].forEach((k) => {
      if (sp.has(k) && !hp.has(k)) hp.set(k, k === 'f' ? K.sel.fRaw(location.search) : sp.get(k));
      sp.delete(k);
    });
    history.replaceState(
      null,
      '',
      location.pathname + (sp.toString() ? '?' + sp : '') + '#' + (path || '') + (hp.toString() ? '?' + hp : '')
    );
  })();
  // an older site's filter parameters before the hash (?states=2&motifs=1,3, website.legacy_params): read once as this
  // site's filters, written into the hash and taken off the address; a flag naming a variant opens it
  (() => {
    const LP = D.legacy_params || {},
      sp = new URLSearchParams(location.search);
    if (!Object.keys(LP).some((k) => sp.has(k))) return;
    const hp = new Query(location.hash.split('?')[1] || ''),
      f = new URLSearchParams((hp.get('f') || '').replace(/;/g, '&').replace(/~/g, '='));
    let variant = null;
    for (const [name, lp] of Object.entries(LP)) {
      if (!sp.has(name)) continue;
      const raw = sp.get(name);
      sp.delete(name);
      if (lp.variant) {
        if (raw === '1' || raw === 'true') variant = (D.variants || []).find((v) => v.name === lp.variant);
        continue;
      }
      if (!lp.key) continue;
      const vals =
        lp.value != null
          ? raw === '1' || raw === 'true'
            ? [lp.value]
            : []
          : raw
              .split(',')
              .filter(Boolean)
              .map((v) => (lp.values ? lp.values[v] : v))
              .filter((v) => v != null);
      if (vals.length)
        f.set(lp.key, [...new Set([...(f.get(lp.key) || '').split('|').filter(Boolean), ...vals])].join('|'));
    }
    const fs = [...f.entries()]
      .map(
        ([k, v]) =>
          `${k}~${v
            .split('|')
            .map((x) => encodeURIComponent(x).replace(/~/g, '%7E'))
            .join('|')}`
      )
      .join(';');
    if (fs) hp.set('f', fs);
    else hp.delete('f');
    const hash = (location.hash.split('?')[0] || '#overview') + (hp.toString() ? '?' + hp : ''),
      search = sp.toString() ? '?' + sp : '';
    if (variant && !D.variant) {
      location.replace(variant.href + search + hash);
      return;
    }
    history.replaceState(null, '', location.pathname + search + hash);
  })();
  readHash();
  if (S.legacy) writeHash(false);
  hero();
  dock();
  // a protein page opened from the address waits briefly for the protein's sets (its own small file), so it is drawn once
  if (S.view === 'protein' && D.analyses.some((a) => a.kind === 'protein_sets')) {
    const at = String(S.arg).split('/');
    await K.seld?.warm(PI[at[1]] ?? PI[at[0]]);
  }
  render();
})();
