/* The protein map, as the Methylarginine Site Explorer draws it: the marks as stacked lollipops over a backbone (a bar
   for ordered stretches, a wave for disordered ones, the site's domains as boxes), and rows under it, each from a named
   source:
     the site's own data   domains and disordered regions (the site's inputs), IDRs with their charge, candidate
                           residues, the charge along the chain (computed from the sequence), and the site file's own
                           rows (website.protein.map.rows): evidence along the protein read from its tables in the
                           map-row format (CONTRACTS.md, Map rows: a residue list, a region list, a per-site count), and
                           runs of a motif found in the sequence. The kit knows none of them by name: their words,
                           classes, marks and colors are the site file's, and a row a protein has no data for is absent
     UniProt, live         its domains and repeats, regions and motifs, compositional bias, natural variants,
                           mutagenesis, modified residues and cross-links
     PDBe-KB, live         residues at RNA, DNA, protein and self interfaces in PDB structures, with the entries
     AlphaFold DB, live    the model's confidence (pLDDT)
   Every item has a hover that says what it is and where it comes from, and a click that pins it under the map with
   its links (UniProt entry, PubMed, dbSNP, the papers of a row's sources, PDB entries and "3D" when a viewer is on
   the page: K.show3d). A crosshair reads out the residue under the pointer. Marks are colored by any attribute the
   site file offers, or by a mode the site file makes from the attributes (website.protein.map.colour_by; a class may
   be hollow, and marks the site file names are hatched); the marks the site shows and counts nowhere (rec.shown,
   kit-shown.js) are hatched ticks on the backbone, each with its tag's hover; the marks' labels are placed Auto (merged where they collide), All
   or None. Rows are chosen and ordered in the Rows menu (remembered in this browser); a drag across the map zooms in, a
   double click zooms out. A narrow box gets the map laid out again at its width. The same drawing, in light colors,
   is the map's PDF, SVG and PNG, at screen size or a journal column (85, 114, 174 mm; PNG at 300, 600 or 1000 dpi).
   A module of the site kit. */
(window.PTMC_MODULES ||= []).push((K) => {
  'use strict';
  const { D, W, esc, int, cap } = K;
  const SPECS = D.attribute_specs || {};
  const AT = D.mark_attributes || []; // the order of a mark's attribute values
  const attrIdx = (name) => AT.indexOf(name);
  const CFG = (D.protein_view || {}).map || {}; // the site file's website.protein.map
  const HIDE_PTM = new Set(CFG.hide_ptm_kinds || []); // kinds a context mark of the site file covers (replaces_ptm_kinds)
  const STK = D.stickers || null, // the mark file's sticker residues: a map row, when it names any
    STK_TITLE = STK ? cap(STK.noun.split(' ')[0]) : '';
  const OWN_ROWS = (CFG.rows || []).filter((r) => r && r.id);
  const ROW_INDEX = D.map_rows || []; // the rows' ids, as the items name them
  const SOURCES = CFG.sources || {},
    CITES = CFG.cites || {}; // the DOIs each row rests on, by row id
  const PALETTE = ['#2A78D6', '#EB6834', '#1BAF7A', '#A23B12', '#7C3AED', '#0891B2', '#B45309', '#BE185D'];
  // Kyte & Doolittle (1982), and the EMBOSS charge scale
  const KD = {
    A: 1.8,
    R: -4.5,
    N: -3.5,
    D: -3.5,
    C: 2.5,
    Q: -3.5,
    E: -3.5,
    G: -0.4,
    H: -3.2,
    I: 4.5,
    L: 3.8,
    K: -3.9,
    M: 1.9,
    F: 2.8,
    P: -1.6,
    S: -0.8,
    T: -0.7,
    W: -0.9,
    Y: -1.3,
    V: 4.2,
  };
  const CHARGE = { K: 1, R: 1, H: 0.5, D: -1, E: -1 };
  // a centered sliding mean (shorter at the ends)
  const slide = (v, w) => {
    const h = Math.floor(w / 2),
      c = [0];
    v.forEach((x) => c.push(c[c.length - 1] + x));
    return v.map((_, i) => {
      const a = Math.max(0, i - h),
        b = Math.min(v.length, i + h + 1);
      return (c[b] - c[a]) / (b - a);
    });
  };
  const AF_BINS = [
    [90, '#0053d6', 'very high (> 90)'],
    [70, '#65cbf3', 'confident (70–90)'],
    [50, '#ffdb13', 'low (50–70)'],
    [0, '#ff7d45', 'very low (< 50)'],
  ];
  const afColour = (v) => AF_BINS.find(([t]) => v > t || t === 0)[1];
  // the theme's colors for what the kit draws itself; exports are always light
  const TOK = {
    light: {
      dom: '#D6ECF0',
      domEdge: '#0E7490',
      domInk: '#0F3B47',
      uniDom: '#B9DDE6',
      uniRep: '#DCEEF3',
      uniEdge: '#5B97A6',
      region: '#E3ECF6',
      regionEdge: '#8FA5BF',
      motif: '#FFFFFF',
      motifEdge: '#334155',
      bias: '#FDE3D4',
      biasEdge: '#D9A486',
      boxInk: '#1F2937',
      variant: '#8A99A3',
      ptm: '#7C8A93',
      own: '#E07B39',
      rtick: '#B8C2C8',
      rna: '#7B4FBF',
      dna: '#B7791F',
      protein: '#0E7490',
      self: '#7FA9B6',
      chargeP: '#2F6FD6',
      chargeN: '#D64545',
      hydroP: '#B7791F',
      hydroN: '#3B82A0',
      none: '#A3AEB3',
      single: '#B42318',
      aro: { F: '#0E7490', Y: '#7C3AED', W: '#B45309' },
    },
    dark: {
      dom: '#1F5566',
      domEdge: '#4E9DB3',
      domInk: '#E3F4F8',
      uniDom: '#1F5566',
      uniRep: '#183F4B',
      uniEdge: '#4E9DB3',
      region: '#213847',
      regionEdge: '#4F6F8A',
      motif: '#142229',
      motifEdge: '#93A8B0',
      bias: '#4A2A1C',
      biasEdge: '#8C5B42',
      boxInk: '#E8EFF2',
      variant: '#7E8E95',
      ptm: '#8FA3AB',
      own: '#F0A070',
      rtick: '#4A5F68',
      rna: '#A98BE0',
      dna: '#D9A548',
      protein: '#3FB5CF',
      self: '#6E98A5',
      chargeP: '#5B8FE0',
      chargeN: '#E06A6A',
      hydroP: '#D9A548',
      hydroN: '#5BA3C0',
      none: '#6D7D84',
      single: '#E0708A',
      aro: { F: '#3FB5CF', Y: '#A98BE0', W: '#D9A548' },
    },
  };
  const isDark = () => {
    const t = document.documentElement.dataset.theme;
    return t === 'dark' || (t !== 'light' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  };
  function pal(ex) {
    const css = (v) => (ex ? '' : getComputedStyle(document.documentElement).getPropertyValue(v).trim());
    const dark = !ex && isDark();
    return {
      ...TOK[dark ? 'dark' : 'light'],
      dark,
      ink: css('--ink') || '#111827',
      muted: css('--muted') || '#5f6f78',
      line: css('--line-strong') || '#c7d4d9',
      faint: css('--line') || '#e0e8eb',
      surf: css('--surface') || '#ffffff',
      accent: css('--accent') || K.accent(),
    };
  }
  // a color the site file gives (with its dark-theme twin); 'ink' is the text color
  const cfgColour = (o, key, P, dflt) => {
    const v = (P.dark && o?.[key + '_dark']) || o?.[key] || dflt;
    return v === 'ink' ? P.ink : v;
  };
  // the regions the run's layers draw (tracks.json): each kind is a row, or the backbone's boxes or wave; the map knows
  // no layer by name. A row of segments is colored by the classes of the analysis that drew it, if it has any.
  const TRACKS = D.tracks || [];
  // not the charge row's red and blue, nor AlphaFold's bands: a track that means them says so with its own colors
  const SEG_PAL = ['#9DB8C7', '#E2B44C', '#8E7CC3', '#1BAF7A', '#B45309', '#BE185D', '#7C8A93', '#0E7490'],
    SEG_PLAIN = '#9DB8C7';
  const trackRow = (t) => (t.style === 'segments' ? 'tr:' : 'bb:') + t.kind;
  const kindsOf = (style) => new Set(TRACKS.filter((t) => t.style === style).map((t) => t.kind));
  const trackOf = (kind) => TRACKS.find((t) => t.kind === kind) || { kind, title: kind, roles: [] };
  // a track's classes: its question's labels, or the classes its own units carry (a file's class column)
  const segLabels = (t) =>
    t.analysis ? (K.A[t.analysis] || {}).labels || {} : Object.fromEntries((t.classes || []).map((c) => [c, c]));
  const segColour = (t, cls) =>
    (t.colours || {})[cls] ||
    (!cls
      ? SEG_PLAIN
      : ((k) => (k >= 0 ? SEG_PAL[k % SEG_PAL.length] : '#cbd5e1'))(Object.keys(segLabels(t)).indexOf(cls)));
  const store = {
    get: (k, d) => {
      try {
        const v = localStorage.getItem(k);
        return v == null ? d : JSON.parse(v);
      } catch (e) {
        return d;
      }
    },
    set: (k, v) => {
      try {
        localStorage.setItem(k, JSON.stringify(v));
      } catch (e) {
        /* */
      }
    },
  };
  // what lasts for the browser session only (the fold of the combined row, the marks the reader turned off in its legend)
  const sstore = {
    get: (k, d) => {
      try {
        const v = sessionStorage.getItem(k);
        return v == null ? d : JSON.parse(v);
      } catch (e) {
        return d;
      }
    },
    set: (k, v) => {
      try {
        sessionStorage.setItem(k, JSON.stringify(v));
      } catch (e) {
        /* */
      }
    },
  };
  // the "All modifications" block (website.protein.map.combined_marks): a thin lane for each modification, the site's
  // own first, with a legend that turns a modification off and on; the context marks' own rows (map rows with
  // context_mark) fold behind it
  const CMB = CFG.combined_marks === false ? null : CFG.combined_marks || {};
  const HOV = CFG.hover || {}; // the hovers' fields (website.protein.map.hover)
  const HOVER_CTX = HOV.context || ['mark', 'residue', 'detail', 'source', 'click'];
  const CTX_ROWS = OWN_ROWS.filter((r) => r.context_mark);
  const CTX_IDS = [...new Set(CTX_ROWS.map((r) => r.context_mark))];
  const COMB_ON = !!CMB && CTX_IDS.length + 1 >= (CMB.min_marks || 3);
  const coarse = () => !!window.matchMedia?.('(pointer: coarse)').matches;
  // the site's own marks by a score (website.protein.map.marks_view: {attribute, at_least, label}): drawn at first only
  // where the attribute's number passes (a mark without one does not), the row's label a link to show every mark; the
  // choice is kept in the browser. Absent where the attribute is (an optional one a run lacks).
  const MV =
    CFG.marks_view && SPECS[CFG.marks_view.attribute]
      ? {
          ...CFG.marks_view,
          label: CFG.marks_view.label || `${SPECS[CFG.marks_view.attribute].label} ≥ ${CFG.marks_view.at_least}`,
        }
      : null;
  const MV_ALL = { on: !!store.get('ptmc-map-marks-all', true) }; // every mark at first; the score cut is the reader's option
  const MV_PASS = (m) => {
    if (!MV || MV_ALL.on) return true;
    const v = m[3]?.[attrIdx(MV.attribute)];
    return v !== '' && v != null && Number(v) >= Number(MV.at_least);
  };
  // the inputs that fill a role, by version (for the hovers' provenance)
  const rolesOf = (x) => x.roles || (x.role ? [x.role] : []);
  const roleVersion = (role) =>
    Object.values(D.inputs || {})
      .filter((x) => rolesOf(x).includes(role))
      .map((x) => x.version)
      .join('; ');
  // a source's short name for a link: its version's words before a date or number, else its record's host
  const sourceName = (x) =>
    (String(x.version || '').match(/^[^\d(]+/) || [''])[0].trim() ||
    (() => {
      try {
        return new URL(x.record).host;
      } catch (e) {
        return 'source';
      }
    })();
  const tracksVersion = (t) => [...new Set((t.roles || []).map(roleVersion).filter(Boolean))].join('; ');
  // the source's own page for this protein (a manifest entry's record), for each input of a track's roles
  const recordLinks = (t, acc) =>
    Object.values(D.inputs || {})
      .filter((x) => (t.roles || []).some((r) => rolesOf(x).includes(r)) && x.record)
      .map(
        (x) =>
          `<a href="${esc(x.record.replace('{acc}', encodeURIComponent(acc)))}">${esc(sourceName(x))} ${esc(acc)}</a>`
      )
      .join(' · ');
  // where a site row's items come from: the versions of the inputs it reads (the marks table is the site's own)
  const ownTables = (r) => (Array.isArray(r.from) ? r.from : r.from ? [r.from] : []);
  const ownVersion = (r) =>
    [
      ...new Set(
        ownTables(r)
          .map((f) =>
            f.role
              ? roleVersion(f.role)
              : (Object.values(D.inputs || {}).find((x) => x.use && x.use === W.marks) || {}).version || ''
          )
          .filter(Boolean)
      ),
    ].join('; ');
  const fmtNum = (v) =>
    Number.isInteger(v)
      ? int(v)
      : Number(v)
          .toPrecision(3)
          .replace(/\.?0+$/, '');

  // ---- the rows -------------------------------------------------------------------------------------------------
  const trackHelp = (t) => `${t.help || t.title}${tracksVersion(t) ? ` (${tracksVersion(t)})` : ''}`;
  const PDB_ON = CFG.pdb_contacts !== false;
  const BUILT = [
    [
      'uni_dom',
      'UniProt domains',
      'live',
      'Domains, repeats and zinc fingers of the UniProt entry, retrieved when the page opens',
    ],
    [
      'regions',
      'Regions',
      'live',
      'Regions and motifs (outlined) of the UniProt entry (its “Disordered” regions are left out), retrieved when the page opens',
    ],
    ['composition', 'Composition', 'live', 'Compositional bias of the UniProt entry, retrieved when the page opens'],
    ...TRACKS.filter((t) => t.style === 'segments').map((t) => [trackRow(t), t.title, 'site', trackHelp(t)]),
    [
      'charge',
      'Charge',
      'sequence',
      'Net charge along the chain: a 5-residue sliding mean on the EMBOSS charge scale ' +
        '(K, R +1; H +0.5; D, E −1), positive up (blue), negative down (red); the axis runs from −0.5 to +0.5, and a dot marks a mean beyond it',
    ],
    [
      'hydropathy',
      'Hydropathy',
      'sequence',
      'Hydropathy along the chain: a 9-residue sliding mean of the Kyte–Doolittle ' +
        'scale (J Mol Biol 157:105, 1982), hydrophobic up (amber), hydrophilic down ' +
        '(teal); the axis runs from −3 to +3',
    ],
    ...(STK
      ? [
          [
            'aromatic',
            STK_TITLE,
            'sequence',
            `${cap(STK.nouns)} (${STK.residues.join(', ')}): the “stickers” of many disordered regions`,
          ],
        ]
      : []),
    [
      'residues',
      `All ${W.residues}`,
      'sequence',
      `Every ${W.residue.replace(/^an? /, '')} of the sequence: the ${W.marks} in their ` + `color, the others gray`,
    ],
    [
      'uni_mark',
      `${cap(W.marks)} in UniProt`,
      'live',
      `The ${W.marks} as UniProt reports them (Modified residue ` +
        `features named in the modification’s profile), inked where this explorer has the ${W.mark} too`,
    ],
    [
      'variants',
      'Variants',
      'live',
      `Natural variants of the UniProt entry, retrieved when the page opens; inked and labeled where ` +
        `they change a ${W.mark}`,
    ],
    [
      'mutagen',
      'Mutagenesis',
      'live',
      `Mutagenesis features of the UniProt entry (diamonds), retrieved when the page opens; inked and ` +
        `labeled where they change a ${W.mark}`,
    ],
    [
      'ptm',
      'Other modifications',
      'live',
      'Modified residues, cross-links, glycosylation and lipidation of the UniProt entry, retrieved when the page opens, one row per kind',
    ],
    ...(PDB_ON
      ? [
          [
            'pdb',
            'Contacts in PDB structures',
            'live',
            'Residues at an interface with RNA, DNA, another protein or another copy in ' +
              'experimental structures (PDBe-KB, retrieved when opened). Click for the PDB entries',
          ],
        ]
      : []),
    [
      'plddt',
      'AlphaFold',
      'live',
      'The AlphaFold DB model’s confidence (pLDDT) per residue, retrieved when the page opens; drawn only ' +
        'where the model’s sequence is this one',
    ],
  ];
  // the site file's own rows, each placed after the row it names (after:), else at the end
  const ownId = (r) => 'cf:' + r.id;
  const ownHelp = (r) => `${r.help || r.title}${ownVersion(r) ? ` (${ownVersion(r)})` : ''}`;
  const ROWS = (() => {
    const rows = BUILT.slice();
    OWN_ROWS.filter((r) => r.place !== 'backbone').forEach((r) => {
      const entry = [ownId(r), r.title, r.sequence ? 'sequence' : 'site', ownHelp(r)];
      const anchor = r.after
        ? [r.after, 'cf:' + r.after].map((a) => rows.findIndex((x) => x[0] === a)).find((k) => k >= 0)
        : -1;
      if (anchor != null && anchor >= 0) rows.splice(anchor + 1, 0, entry);
      else {
        const k = rows.findIndex((x) => x[0] === 'plddt');
        rows.splice(k >= 0 ? k : rows.length, 0, entry);
      }
    });
    return [
      ...TRACKS.filter((t) => t.style !== 'segments').map((t) => [
        trackRow(t),
        t.title,
        'on the backbone',
        trackHelp(t),
      ]),
      ...OWN_ROWS.filter((r) => r.place === 'backbone').map((r) => [ownId(r), r.title, 'on the backbone', ownHelp(r)]),
      ...rows,
    ];
  })();
  const ROW_OF = Object.fromEntries(ROWS.map((r) => [r[0], r]));
  const OWN = Object.fromEntries(OWN_ROWS.map((r) => [ownId(r), r]));
  // every row is drawn unless turned off, so a site's new row shows without anyone turning it on; a row new since the
  // reader's choices were saved takes its default
  const DEFAULT_OFF = [
    'composition',
    'aromatic',
    ...OWN_ROWS.filter((r) => (r.cards_default ?? r.default) === 'off').map(ownId),
    ...(CFG.default_off || []), // website.protein.map.default_off: the grey live UniProt row, ...
  ];
  const DEFAULT_ORDER = ROWS.map((r) => r[0]);
  const known = new Set(store.get('ptmc-map-known', []));
  // the reader's row choices are saved together (off, order, known) when a row is changed; a browser with `known` but no
  // saved order holds no choice (an earlier build wrote `known` on the first visit alone), so the defaults apply
  const chosen = store.get('ptmc-map-order', null) !== null;
  const M = {
    off: new Set([
      ...(chosen ? store.get('ptmc-map-off', []).filter((id) => ROW_OF[id]) : []),
      ...DEFAULT_OFF.filter((id) => !chosen || !known.has(id) || !store.get('ptmc-map-known', null)),
    ]),
    order: store.get('ptmc-map-order', DEFAULT_ORDER),
    colour: store.get('ptmc-map-colour', null),
    labels: store.get('ptmc-map-labels', 'auto'),
    size: { mm: '', dpi: 600, ...store.get('ptmc-map-size', {}) },
    keyOpen: store.get('ptmc-map-key', null),
    fold: COMB_ON ? !!sstore.get('ptmc-map-fold', CMB.default !== 'unfolded') : false, // the per-mark rows folded behind the combined row
    combOff: new Set(sstore.get('ptmc-map-comb-off', [])), // marks turned off in the combined row's legend
    zoom: null,
    items: [],
    rowsMenu: false,
    opts: false,
    ctx: null,
    d3: [],
  };
  const isOn = (id) => !M.off.has(id) && !!ROW_OF[id];
  const isBackbone = (id) => ROW_OF[id]?.[2] === 'on the backbone';
  // the reader's order, with rows they have not seen yet in their default place
  const rowOrder = () => {
    const out = M.order.filter((id) => ROW_OF[id]);
    DEFAULT_ORDER.forEach((id, k) => {
      if (out.includes(id)) return;
      const prev = DEFAULT_ORDER.slice(0, k)
        .reverse()
        .find((x) => out.includes(x));
      out.splice(prev ? out.indexOf(prev) + 1 : 0, 0, id);
    });
    return out;
  };

  // ---- colors for the marks --------------------------------------------------------------------------------------
  // the ways to color them: the site file's order (an attribute by name, or a mode made from the attributes), then
  // every other color attribute, then one color
  const MODES = (() => {
    const out = [],
      seen = new Set();
    (CFG.colour_by || []).forEach((m) => {
      if (typeof m === 'string') {
        if (SPECS[m] && !seen.has(m)) {
          out.push({ id: m, label: SPECS[m].label, attr: m });
          seen.add(m);
        }
      } else if (m?.analysis && m.id && !seen.has(m.id)) {
        // colored by the classes a question assigns each mark (a mark in several takes the first listed): the question's own
        // labels, the site file's colors or the palette in the question's order
        const col = (D.mark_columns || []).indexOf(m.analysis),
          lab = K.A?.[m.analysis]?.labels || {};
        if (col < 0) return;
        out.push({
          ...m,
          own: true,
          classes: Object.keys(lab).map((code, k) => ({
            label: lab[code],
            colour: (m.colours || {})[code] || PALETTE[k % PALETTE.length],
            test: (mark) =>
              String(mark[2]?.[col] ?? '')
                .split(';')
                .includes(code),
          })),
          otherwise: { label: 'None of these', colour: TOK.light.none, colour_dark: TOK.dark.none },
        });
        seen.add(m.id);
      } else if (m?.id && !seen.has(m.id)) {
        out.push({ ...m, own: true });
        seen.add(m.id);
      }
    });
    Object.entries(SPECS)
      .filter(([k, s]) => s.colour && !seen.has(k))
      .forEach(([k, s]) => out.push({ id: k, label: s.label, attr: k }));
    out.push({ id: 'single', label: 'Single color' });
    return out;
  })();
  const mode = () => MODES.find((x) => x.id === M.colour) || MODES[0];
  // a mark's values of an attribute, as a list (a category is one value; none is an empty list)
  const valsOf = (m, name) => {
    const s = SPECS[name];
    if (!s) return [];
    const v = String(m[3]?.[attrIdx(name)] ?? '');
    return v === '' ? [] : s.kind === 'list' ? v.split(s.separator || '; ') : [v];
  };
  const RX = {};
  const holds = (m, c) => {
    if (!SPECS[c.attribute]) return false; // an attribute these marks lack: the condition never holds
    const v = valsOf(m, c.attribute);
    if (c.has && !v.some((x) => c.has.includes(x))) return false;
    if (c.lacks && v.some((x) => c.lacks.includes(x))) return false;
    if (c.matches != null && !v.some((x) => (RX[c.matches] ||= new RegExp(c.matches)).test(x))) return false;
    if (c.empty != null && (v.length === 0) !== c.empty) return false;
    return true;
  };
  const hatched = (m) => !!(CFG.hatch || []).length && CFG.hatch.every((c) => holds(m, c));
  // the key's words for a hatched head: the site file's, else the value its first condition names
  const HATCH_LABEL =
    CFG.hatch_label ||
    ((c) =>
      c && SPECS[c.attribute]
        ? (SPECS[c.attribute].values || {})[(c.has || [])[0]] || SPECS[c.attribute].label
        : 'Hatched')((CFG.hatch || [])[0]);
  // the color of an attribute's value: the site file's colors, or the palette in the order of its values
  function attrColour(name, v) {
    const s = SPECS[name] || {},
      order = Object.keys(s.values || {}),
      first = String(v ?? '').split(s.separator || '; ')[0],
      k = order.indexOf(first);
    return (
      (s.colours || {})[first] ||
      (first === '' || /^(none|no)$/i.test(first)
        ? TOK.light.none
        : PALETTE[(k >= 0 ? k : order.length) % PALETTE.length])
    );
  }
  const RAMP = [
    [5, '#1f2937', '5 or more'],
    [3, '#4b5563', '3–4'],
    [2, '#9ca3af', '2'],
    [-Infinity, '#d1d5db', '1'],
  ];
  // a mark's color, its words and whether it is drawn hollow or hatched, in the mode chosen
  function siteColour(mark, ex) {
    const P = pal(ex),
      md = mode(),
      hat = hatched(mark);
    if (md.own) {
      const k = (md.classes || []).findIndex((cl) =>
          cl.test ? cl.test(mark) : (cl.when || []).every((c) => holds(mark, c))
        ),
        cl = k >= 0 ? md.classes[k] : md.otherwise || { label: '', colour: P.none };
      return {
        c: cfgColour(cl, 'colour', P, P.none),
        label: cl.label,
        key: k >= 0 ? String(k) : 'otherwise',
        hollow: !!cl.hollow,
        hatched: hat,
      };
    }
    if (md.id === 'single' || !SPECS[md.attr]) return { c: P.single, label: '', key: '', hatched: hat };
    const s = SPECS[md.attr],
      v = mark[3][attrIdx(md.attr)] ?? '';
    if (s.kind === 'number') {
      const n = Number(v);
      if (v === '' || !Number.isFinite(n)) return { c: P.none, label: 'none', key: '', hatched: hat };
      const b = RAMP.find(([t]) => n >= t);
      return { c: b[1], label: b[2], key: b[2], hatched: hat };
    }
    const first = String(v).split(s.separator || '; ')[0];
    return {
      c: attrColour(md.attr, first),
      label: K.sel?.valueLabel ? K.sel.valueLabel(md.attr, first) : first,
      key: first,
      hatched: hat,
    };
  }
  // the classes of the mode: a made mode lists every class (a color always means the same); an attribute, the values
  // its marks here have
  function modeLegend(ctx, ex) {
    const md = mode(),
      P = pal(ex);
    if (md.own)
      return [...(md.classes || []), ...(md.otherwise ? [md.otherwise] : [])].map((cl) => ({
        c: cfgColour(cl, 'colour', P, P.none),
        label: cl.label,
        hollow: !!cl.hollow,
      }));
    if (md.id === 'single' || !SPECS[md.attr]) return [{ c: P.single, label: cap(W.marks) }];
    const seen = new Map();
    ctx.rec.marks.forEach((m) => {
      const c = siteColour(m, ex);
      if (!seen.has(c.label)) seen.set(c.label, c);
    });
    const s = SPECS[md.attr],
      order =
        s.kind === 'number'
          ? RAMP.map((r) => r[2])
          : Object.keys(s.values || {}).map((v) => (K.sel?.valueLabel ? K.sel.valueLabel(md.attr, v) : v));
    return [...seen.entries()]
      .sort((x, y) => (order.indexOf(x[0]) + 1 || 99) - (order.indexOf(y[0]) + 1 || 99))
      .map(([l, c]) => ({ c: c.c, label: l }));
  }

  // ---- marks drawn the same way on the map, in its key and in the exports ------------------------------------------
  const r1 = (v) => Math.round(v * 10) / 10;
  const MK = {
    head: (P, x, y, r, c, hollow, attr = '', stroke) =>
      `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r}" fill="${hollow ? P.surf : c}" stroke="${hollow ? c : stroke || P.surf}" stroke-width="${hollow ? 1.6 : stroke ? 2 : 1}"${
        hollow ? ' stroke-dasharray="2.2 1.4"' : ''
      }${attr}/>`,
    // a hatched head: a rim in its color crossed by diagonal chords, so it reads apart from a solid head in gray too
    hatch: (P, x, y, r0, c, attr = '', stroke) => {
      const r = Math.max(2, r0 * 0.8);
      let d = '';
      for (const off of [-r * 0.5, 0, r * 0.5]) {
        const h = (Math.sqrt(r * r - off * off) - 0.4) / Math.SQRT2,
          cx = x + off / Math.SQRT2,
          cy = y + off / Math.SQRT2;
        d += `M${r1(cx - h)} ${r1(cy + h)}L${r1(cx + h)} ${r1(cy - h)}`;
      }
      return (
        `<g${attr}><circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="${P.surf}" stroke="${stroke || c}" stroke-width="${stroke ? 2 : 1.2}"/><path d="${d}" stroke="${c}" stroke-width="0.9" ` +
        `stroke-linecap="round"/></g>`
      );
    },
    // a hatched tick: an outlined bar in its color crossed by diagonal strokes (a mark shown and counted nowhere)
    htick: (P, x, y, h, c, attr = '', stroke) => {
      const w = 5,
        x0 = x - w / 2,
        y0 = y - h / 2;
      let d = '';
      for (let t = -w; t < h; t += 3) {
        const a = Math.max(0, -t),
          b = Math.min(w, h - t);
        if (b > a) d += `M${r1(x0 + a)} ${r1(y0 + t + a)}L${r1(x0 + b)} ${r1(y0 + t + b)}`;
      }
      return (
        `<g${attr}><rect x="${r1(x0)}" y="${r1(y0)}" width="${w}" height="${r1(h)}" rx="1" fill="${P.surf}" stroke="${stroke || c}" stroke-width="${stroke ? 1.8 : 1.1}"/><path d="${d}" stroke="${c}" stroke-width="0.9" ` +
        `stroke-linecap="round"/></g>`
      );
    },
    tick: (x, y, h, c, attr = '', w = 2, op = 1) =>
      `<rect x="${r1(x - w / 2)}" y="${r1(y - h / 2)}" width="${r1(w)}" height="${r1(h)}" rx="0.6" fill="${c}"${op < 1 ? ` fill-opacity="${op}"` : ''}${attr}/>`,
    box: (x, y, w, h, c, op = 1, attr = '') =>
      `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(Math.max(1.5, w))}" height="${r1(h)}" rx="1" fill="${c}"${op < 1 ? ` fill-opacity="${op}"` : ''}${attr}/>`,
    pred: (x, y, w, h, c, op, attr = '') =>
      MK.box(
        x,
        y,
        w,
        h,
        c,
        op,
        (w >= 4 ? ` stroke="${c}" stroke-width="0.7" ` + `stroke-dasharray="2 1.2"` : '') + attr
      ),
    dot: (x, y, c, op = 1, attr = '') =>
      `<circle cx="${r1(x)}" cy="${r1(y)}" r="2.8" fill="${c}"${op < 1 ? ` fill-opacity="${op}"` : ''} stroke="${c}" stroke-width="0.8"${attr}/>`,
    diamond: (x, y, s, fill, stroke, attr = '') =>
      `<rect x="${r1(x - s / 2)}" y="${r1(y - s / 2)}" width="${s}" height="${s}" transform="rotate(45 ${r1(x)} ${r1(y)})" fill="${fill}" stroke="${stroke}" stroke-width="1.1"${attr}/>`,
  };
  // a key entry: the mark, drawn in a 20 x 12 box whose left middle is (x, y)
  const SW = {
    head: (c, hollow) => (P, x, y) => MK.head(P, x + 10, y, 4.6, c, hollow),
    hatch: (c) => (P, x, y) => MK.hatch(P, x + 10, y, 5, c),
    htick: (c) => (P, x, y) => MK.htick(P, x + 10, y, 12, c),
    tick: (c, op) => (P, x, y) => MK.tick(x + 10, y, 12, c, '', 2.4, op),
    box: (c, op, stroke) => (P, x, y) =>
      `<rect x="${x}" y="${y - 5}" width="20" height="10" rx="2" fill="${c}"${op < 1 ? ` fill-opacity="${op}"` : ''}${
        stroke ? ` stroke="${stroke}" stroke-width="0.8"` : ''
      }/>`,
    pred: (c, op) => (P, x, y) => MK.pred(x, y - 5, 20, 10, c, op),
    dot: (c, op) => (P, x, y) => MK.dot(x + 10, y, c, op),
    diamond: (fill, stroke) => (P, x, y) => MK.diamond(x + 10, y, 6, fill, stroke),
    wave: (c) => (P, x, y) =>
      `<path d="M${x} ${y} Q${x + 2.5} ${y - 4} ${x + 5} ${y} T${x + 10} ${y} T${x + 15} ${y} T${x + 20} ${y}" fill="none" ` +
      `stroke="${c}" stroke-width="1.4"/>`,
    split: (up, dn) => (P, x, y) =>
      `<rect x="${x}" y="${y - 6}" width="20" height="6" fill="${up}"/><rect x="${x}" y="${y}" width="20" ` +
      `height="6" fill="${dn}"/>`,
  };
  const swatchHtml = (draw, P) =>
    `<svg class="sw" width="22" height="14" viewBox="0 -7 22 14" aria-hidden="true">${draw(P, 1, 0)}</svg>`;

  // ---- UniProt features, by kind ----------------------------------------------------------------------------------
  const fpos = (f) => [f.location?.start?.value, f.location?.end?.value];
  const evid = (f) => f.evidences || [];
  const pubmed = (f) => [
    ...new Set(
      evid(f)
        .filter((e) => e.source === 'PubMed')
        .map((e) => e.id)
    ),
  ];
  const ecos = (f) => [...new Set(evid(f).map((e) => e.evidenceCode))];
  const ECO = {
    'ECO:0000269': 'experimental',
    'ECO:0007744': 'large-scale experiment',
    'ECO:0000250': 'by similarity',
    'ECO:0000255': 'sequence analysis',
    'ECO:0000305': 'curator inference',
    'ECO:0000303': 'from a paper',
    'ECO:0000256': 'automatic annotation',
    'ECO:0007829': 'automatic annotation',
  };
  // where a UniProt feature comes from: the entry (live, today), its evidence and its papers
  function featureProv(acc, f, full) {
    const pm = pubmed(f),
      ev = [...new Set(ecos(f).map((e) => ECO[e] || e))].join(', ');
    const entry = full
      ? `<a href="https://www.uniprot.org/uniprotkb/${esc(acc)}/entry">UniProt ${esc(acc)}</a>`
      : `UniProt ${esc(acc)}`;
    return `<br><span class="muted">${entry} (retrieved when opened${
      ctxUni() ? ', entry version ' + esc(ctxUni()) : ''
    }) · ${esc(f.type)}${ev ? ' · ' + esc(ev) : ''}${
      pm.length
        ? ' · PubMed ' +
          (full
            ? K.papers.links(K.papers.ids(pm))
            : esc(pm.slice(0, 4).join(', ')) + (pm.length > 4 ? ` +${pm.length - 4}` : ''))
        : ''
    }</span>`;
  }
  const ctxUni = () => M.ctx?.uni?.entryAudit?.entryVersion;
  // the kinds of UniProt PTM features (config/uniprot_ptm_kinds.json); the profile's own mark has a row of its own
  const OWNPTM = new Set((D.profile_uniprot || []).map((x) => x.toLowerCase()));
  const ownPtm = (f) =>
    f.type === 'Modified residue' &&
    OWNPTM.has(
      String(f.description || '')
        .split(';')[0]
        .trim()
        .toLowerCase()
    );
  function ptmKind(f) {
    const d = String(f.description || '');
    const rule = (D.ptm_kinds || []).find(
      (r) => r.types.includes(f.type) && (!r.match || new RegExp(r.match, 'i').test(d))
    );
    return rule ? rule.kind : 'Other PTM';
  }

  // the site's domains, those with the same name merged where they overlap (InterPro lists one domain per member hit)
  function mergedDomains(rec, any) {
    const out = [];
    const kinds = kindsOf('domains');
    rec.units
      .filter((u) => kinds.has(u[0]) && (any || isOn('bb:' + u[0])))
      .sort((x, y) => x[1] - y[1])
      .forEach((u) => {
        const prev = out.find((o) => o[0] === u[0] && o[3] === u[3] && u[1] <= o[2] && u[2] >= o[1]);
        if (prev) {
          prev[1] = Math.min(prev[1], u[1]);
          prev[2] = Math.max(prev[2], u[2]);
        } else out.push([...u]);
      });
    return out;
  }
  // a region's accession, linked to the database that defines it (config/ref_links.json); others stay plain text
  const refLink = (ref) => {
    const r = (D.ref_links || []).find((x) => ref && new RegExp(x.pattern).test(ref));
    return r ? r.url.replace('{ref}', encodeURIComponent(ref)) : null;
  };

  // ---- the site file's rows: their items, loaded with the protein (data/map/NN.json, or inlined) ---------------------
  const mapInline = (() => {
    try {
      return JSON.parse(document.getElementById('map-data')?.textContent || '{}');
    } catch (e) {
      return {};
    }
  })();
  const mapFiles = {};
  const shardKey = (acc) =>
    String([...acc].reduce((n, c) => n + c.charCodeAt(0), 0) % (D.map_shards || 64)).padStart(2, '0');
  // the items of a protein ([row index, start, end, class, label, value, ref, sources]), or null while they load
  // a source's own names (an InterPro family, a class) are shown in American spelling: once for a shard's items
  const americanLabels = (shard) => {
    if (shard && !shard.__us) {
      Object.defineProperty(shard, '__us', { value: true });
      Object.values(shard).forEach((items) =>
        items.forEach((x) => {
          if (typeof x[4] === 'string' && x[4]) x[4] = K.us(x[4]);
        })
      );
    }
    return shard;
  };
  function itemsOf(acc) {
    if (!D.map_shards) return [];
    const key = shardKey(acc);
    if (mapInline[key]) return americanLabels(mapInline[key])[acc] || [];
    if (!(key in mapFiles)) {
      mapFiles[key] = null;
      fetch(`data/map/${key}.json`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then(
          (j) => {
            mapFiles[key] = americanLabels(j);
          },
          () => {
            mapFiles[key] = { __failed: true };
          }
        )
        .then(() => {
          if (M.ctx && shardKey(M.ctx.p.acc) === key) redraw();
          (K.mapReady || []).forEach((f) => f(key));
        });
      return null;
    }
    const f = mapFiles[key];
    return f == null ? null : f.__failed ? [] : f[acc] || [];
  }
  // a change named in UniProt numbering ("R46G" at UniProt 46) as the page numbers the protein (histones without the initiator
  // methionine: "R45G"), so the map's labels and hovers agree with its sites
  const renum = (q, lab) => {
    const acc = K.protState?.()?.acc,
      s = acc && K.prot?.shownPos ? K.prot.shownPos(acc, q) : q;
    return s === q || !lab ? lab : String(lab).replace(new RegExp('^([A-Z])' + q + '(?!\\d)'), '$1' + s);
  };
  const ownItems = (acc, r) => {
    const all = itemsOf(acc);
    if (!all) return null;
    const k = ROW_INDEX.indexOf(r.id);
    return all.filter((x) => x[0] === k);
  };
  // the entities (cell lines) a site row names for each change (website.protein.map.rows[].from.names), for the cards and the
  // protein page's site table: `column` is the marks column the row's labels come from (an attribute's column). false when no row
  // names entities for it, null while the protein's items load, else {title, row, link, at: Map(position -> [{change, n, list:
  // [[id, name, group]], more}])}: the row's words for them, its title, the link ({id}) and, at each residue, each change's
  // lines (n counts all of them; `more` is how many the list leaves out)
  const namedRow = (column) =>
    OWN_ROWS.map((r) => ({ r, f: ownTables(r).find((x) => x && x.names && x.marks) })).find(
      (x) => x.f && x.f.columns?.label === column
    );
  // the site rows that name entities, [{column, row (the row's title), title (the entities' word), link}]
  const namedRows = () =>
    OWN_ROWS.map((r) => ({ r, f: ownTables(r).find((x) => x && x.names && x.marks) }))
      .filter((x) => x.f?.columns?.label)
      .map(({ r, f }) => ({
        column: f.columns.label,
        row: r.title,
        title: f.names.title || 'Listed',
        link: f.names.link || '',
      }));
  function namedChanges(acc, column) {
    const hit = namedRow(column);
    if (!hit) return false;
    const its = ownItems(acc, hit.r);
    if (!its) return null;
    const at = new Map();
    for (const x of its) {
      if (!x[6]) continue;
      const list = String(x[6])
        .split('||')
        .filter(Boolean)
        .map((e) => e.split('|'));
      if (!list.length) continue;
      if (!at.has(x[1])) at.set(x[1], []);
      at.get(x[1]).push({
        change: String(x[4] || ''),
        n: +x[5] || list.length,
        list,
        more: Math.max(0, (+x[5] || 0) - list.length),
      });
    }
    return { title: hit.f.names.title || 'Listed', row: hit.r.title, link: hit.f.names.link || '', at };
  }
  // runs of a motif in the sequence (website.protein.map.rows[].sequence): at least min matches, each within gap
  // residues of the one before; strong ones counted apart and naming the run when there are enough
  function motifRuns(seq, sq) {
    const re = new RegExp(sq.motif, 'g'),
      strong = sq.strong ? new RegExp(sq.strong.motif) : null,
      gap = sq.gap ?? Infinity,
      out = [];
    let cur = null,
      m;
    const close = () => {
      if (cur && cur.n >= sq.min) out.push(cur);
    };
    while ((m = re.exec(seq))) {
      if (!m[0]) {
        re.lastIndex++;
        continue;
      }
      const pos = m.index + 1,
        end = m.index + m[0].length,
        s = strong && strong.test(m[0]) ? 1 : 0;
      if (cur && pos - cur.last <= gap) {
        cur.last = pos;
        cur.n++;
        cur.strong += s;
        cur.end = end;
      } else {
        close();
        cur = { start: pos, last: pos, end, n: 1, strong: s };
      }
    }
    close();
    return out.map((c) => ({ ...c, label: sq.strong && c.strong >= sq.strong.min ? sq.strong.label : sq.label || '' }));
  }
  const sourcesHtml = (names, full) =>
    names
      .filter(Boolean)
      .map((n) => {
        const s = SOURCES[n] || {},
          lab = s.label || n;
        if (!full) return esc(lab);
        const href = s.doi ? `https://doi.org/${s.doi}` : s.url || '';
        return `${href ? `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(lab)}</a>` : esc(lab)}${
          s.cite ? ` <span class="muted">(${esc(s.cite)})</span>` : ''
        }`;
      })
      .join(full ? '<br>' : ', ');

  // ---- PDB interfaces, live from PDBe-KB ----------------------------------------------------------------------------
  const PDBK = {};
  const PDB_KEYS = [
    ['rna', 'RNA contact (PDB)', 'At an interface with RNA'],
    ['dna', 'DNA contact (PDB)', 'At an interface with DNA'],
    ['protein', 'Protein contact (PDB)', 'At an interface with a different protein'],
    [
      'self',
      'Self-contact (PDB)',
      'At an interface with another copy of this same protein (a homodimer or larger homo-oligomer)',
    ],
  ];
  function loadPdbk(acc) {
    if (PDBK[acc]) return;
    PDBK[acc] = { state: 'loading' };
    const sig = window.AbortSignal?.timeout ? { signal: AbortSignal.timeout(20000) } : {};
    fetch(`https://www.ebi.ac.uk/pdbe/graph-api/uniprot/interface_residues/${encodeURIComponent(acc)}`, sig)
      .then((r) => (r.status === 404 ? {} : r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => {
        const at = { rna: new Map(), dna: new Map(), protein: new Map(), self: new Map() };
        for (const part of (d[acc] || {}).data || []) {
          const key =
              part.accession === 'RNA'
                ? 'rna'
                : part.accession === 'DNA'
                  ? 'dna'
                  : part.accession === acc
                    ? 'self'
                    : 'protein',
            name = part.name || part.accession;
          for (const res of part.residues || []) {
            for (let k = res.startIndex; k <= res.endIndex; k++) {
              let e = at[key].get(k);
              if (!e) at[key].set(k, (e = { names: new Set(), entries: new Map() }));
              e.names.add(name);
              (res.interactingPDBEntries || []).forEach((pe) => {
                let x = e.entries.get(pe.pdbId);
                if (!x) e.entries.set(pe.pdbId, (x = { chains: new Set(), names: new Set() }));
                String(pe.chainIds || '')
                  .split(',')
                  .map((c) => c.trim())
                  .filter(Boolean)
                  .forEach((c) => x.chains.add(c));
                x.names.add(name);
              });
            }
          }
        }
        // consecutive residues at one kind of interface: one run, with every partner and entry along it
        const runs = {};
        for (const [key] of PDB_KEYS) {
          const pos = [...at[key].keys()].sort((a, b) => a - b),
            out = [];
          pos.forEach((q) => {
            const e = at[key].get(q),
              last = out[out.length - 1];
            const run =
              last && last.b === q - 1
                ? last
                : (out.push({ a: q, b: q, names: new Set(), entries: new Map() }), out[out.length - 1]);
            run.b = q;
            e.names.forEach((n) => run.names.add(n));
            e.entries.forEach((x, id) => {
              const y = run.entries.get(id) || { chains: new Set(), names: new Set() };
              x.chains.forEach((c) => y.chains.add(c));
              x.names.forEach((n) => y.names.add(n));
              run.entries.set(id, y);
            });
          });
          runs[key] = out;
        }
        PDBK[acc] = { state: PDB_KEYS.some(([k]) => runs[k].length) ? 'ok' : 'none', runs, at };
      })
      .catch(() => {
        PDBK[acc] = { state: 'failed' };
      })
      .then(() => {
        if (M.ctx?.p.acc === acc) redraw();
      });
  }

  // ---- drawing --------------------------------------------------------------------------------------------------
  // o.Wd lays the map out at another width (a narrow screen, a journal column); o.ex draws it for export, in light colors
  function draw(ctx, o = {}) {
    const c = { ctx, o }; // what each step makes and the later ones read
    draw_setup(c);
    draw_marks(c);
    draw_labels(c);
    draw_rowlabel(c);
    draw_backbone(c);
    draw_heads(c);
    draw_rowsetup(c);
    draw_rows(c);
    draw_axis(c);
    return draw_finish(c);
  }
  function draw_setup(c) {
    const { o, ctx } = c;
    const ex = !!o.ex,
      Wd = o.Wd || 1000,
      narrow = Wd < 700;
    const ML = narrow ? Math.min(Wd < 460 ? 100 : 128, Math.round(Wd * (Wd < 460 ? 0.29 : 0.35))) : 168, // a phone: the tracks get the width
      MR = narrow ? 14 : 18,
      X0 = ML,
      X1 = Wd - MR;
    const P = pal(ex);
    const { p, rec, uni, af } = ctx,
      L = p.len,
      seq = rec.seq || '';
    const [za, zb] = M.zoom || [K.prot?.first ? K.prot.first(p.acc) : 1, L], // the whole protein as the page numbers it
      span = zb - za + 1;
    const X = (pos) => X0 + ((pos - za + 0.5) / span) * (X1 - X0),
      inView = (a, b) => b >= za && a <= zb;
    const XA = (a) => X(Math.max(a, za) - 0.5),
      XB = (b) => X(Math.min(b, zb) + 0.5); // a stretch's edges, in view
    const items = [];
    const it = (x) => items.push(x) - 1;
    const parts = [],
      back = [],
      legend = [],
      drawnRows = [],
      used = new Set(); // the ids of the rows and tracks drawn, for the credit (CFG.cites)
    c.cur = 'Backbone'; // the key groups its entries by the track they belong to
    const key = (draw, label) => {
      if (label && !legend.some((l) => l.label === label)) legend.push({ draw, label, row: c.cur });
    };
    const sel = ctx.selected; // positions of the selected marks, or null
    const atMark = new Set(rec.marks.map((m) => m[0]));
    const markAt = new Map(rec.marks.map((m) => [m[0], m]));
    // a residue as the page numbers it (K.prot: histones without the initiator methionine), else its UniProt position
    const shown = (q) => (K.prot?.shownPos ? K.prot.shownPos(p.acc, q) : q);
    const resName = (q) => (K.prot?.siteLabel ? K.prot.siteLabel(p.acc, q) : `${seq[q - 1] || ''}${q}`);
    const span2 = (a, b) => (a === b ? resName(a) : rngOf(p.acc, a, b));
    const inside = (a, b) => rec.marks.filter((m) => m[0] >= a && m[0] <= b).map((m) => m[0]);
    const insideHtml = (a, b, full) => {
      const ins = inside(a, b);
      if (!ins.length || a === b) return '';
      return `<br>${int(ins.length)} ${esc(ins.length === 1 ? W.mark : W.marks)} inside: ${
        full
          ? ins
              .slice(0, 40)
              .map(
                (q) =>
                  `<button type="button" ` + `class="linkish mono" data-site-open="${q}">${esc(resName(q))}</button>`
              )
              .join(' ')
          : esc(ins.slice(0, 8).map(resName).join(', ')) + (ins.length > 8 ? ` +${ins.length - 8}` : '')
      }`;
    };
    Object.assign(c, {
      rec,
      X,
      inView,
      X0,
      X1,
      shown,
      resName,
      ex,
      narrow,
      ML,
      P,
      p,
      XA,
      XB,
      it,
      parts,
      back,
      drawnRows,
      used,
      key,
      insideHtml,
      uni,
      span2,
      sel,
      Wd,
      seq,
      za,
      zb,
      atMark,
      inside,
      af,
      L,
      span,
      markAt,
      items,
      legend,
    });
  }
  function draw_marks(c) {
    const { rec, inView, X } = c;
    // the marks: stacked heads (a head moves up a level within 11 px of the one before it at that level)
    const marks = rec.marks.filter((m) => inView(m[0], m[0]) && MV_PASS(m)).sort((a, b) => a[0] - b[0]);
    const lastX = [];
    const level = new Map();
    marks.forEach((m) => {
      const x = X(m[0]);
      let l = 0;
      while (l < 9 && lastX[l] != null && x - lastX[l] < 11) l++;
      lastX[l] = x;
      level.set(m[0], l);
    });
    const nLev = Math.max(1, ...[...level.values()].map((v) => v + 1));
    Object.assign(c, { marks, nLev, level });
  }
  function draw_labels(c) {
    const { marks, resName, X, X0, X1, nLev } = c;
    // labels: Auto (3 lines, merged where they collide; none above 120 marks), All (12 lines), None
    const labels = [];
    const lmode = M.labels,
      maxLines = lmode === 'all' ? 12 : lmode === 'auto' ? 3 : 0;
    if (maxLines && !(lmode === 'auto' && marks.length > 120)) {
      const lineEnd = [];
      marks.forEach((m) => {
        const txt = resName(m[0]),
          w = K.tw(txt, 10.5) + 6,
          x = X(m[0]);
        let line = 0;
        // a line is free if the label fits after the one before it there, and the stick it hangs from (down to its head)
        // clears the labels on the lines below
        const free = (l) =>
          (lineEnd[l] == null || x - w / 2 >= lineEnd[l]) && lineEnd.slice(0, l).every((e) => e == null || e + 2 <= x);
        while (line < maxLines && !free(line)) line++;
        if (line < maxLines) {
          lineEnd[line] = x + w / 2;
          labels.push({ x, line, base: txt, txt, pos: [m[0]], n: 1 });
        } else {
          // no line free: the nearest label to the left takes it ("R213 +3"), and its line ends further right
          const prev = labels[labels.length - 1];
          if (!prev) return;
          prev.pos.push(m[0]);
          prev.n++;
          prev.txt = prev.n === 2 ? `${prev.base}/${resName(prev.pos[1])}` : `${prev.base} +${prev.n - 1}`;
          prev.left ??= prev.x - (K.tw(prev.base, 10.5) + 6) / 2;
          lineEnd[prev.line] = Math.max(lineEnd[prev.line], prev.left + K.tw(prev.txt, 10.5) + 6);
        }
      });
    }
    // inside the frame: a label that would run past an edge is pushed back; one pushed into the label before it on
    // its line joins it ("R213 +3")
    const lw = (l) => K.tw(l.txt, 10.5) + 6;
    const place = (l) => {
      const w = lw(l);
      let left = l.left ?? l.x - w / 2;
      left = Math.max(X0 - 6, Math.min(left, X1 + 10 - w));
      l.left = left === l.x - w / 2 && l.left == null ? null : left;
      return [left, left + w];
    };
    for (let again = true; again; ) {
      again = false;
      for (let k = 1; k < labels.length; k++) {
        const b = labels[k],
          a = labels
            .slice(0, k)
            .reverse()
            .find((q) => q.line === b.line);
        if (!a || place(a)[1] <= place(b)[0]) continue;
        a.pos.push(...b.pos);
        a.n += b.n;
        a.left ??= a.x - (K.tw(a.base, 10.5) + 6) / 2;
        a.txt = a.n === 2 ? `${a.base}/${resName(a.pos[1])}` : `${a.base} +${a.n - 1}`;
        labels.splice(k, 1);
        again = true;
        break;
      }
    }
    const nLines = labels.length ? Math.max(...labels.map((l) => l.line)) + 1 : 0;
    const top = 8 + nLines * 13,
      headY = (l) => top + 8 + (nLev - 1 - l) * 11,
      yB = top + 8 + nLev * 11 + 14;
    Object.assign(c, { labels, lw, top, headY, yB });
  }
  function draw_rowlabel(c) {
    const {
      drawnRows,
      used,
      ML,
      parts,
      P,
      ex,
      labels,
      lw,
      X1,
      X0,
      top,
      headY,
      level,
      p,
      inView,
      insideHtml,
      it,
      back,
      XA,
      XB,
      yB,
      key,
    } = c;
    // a row's label: left, bold, as large as fits its column (and its hover: what it is and where it comes from)
    const rowLabel = (lab, yMid, help, aside) => {
      if (!aside) drawnRows.push(lab);
      if (c.rowId) used.add(c.rowId);
      c.cur = lab;
      // a row that names another to swap with (map row `swap`): its label is a link that turns this row off and that one on
      const sw =
        c.rowSwap && !ex
          ? ` data-map-swap="${esc(c.rowSwap)}" data-map-swap-from="${esc(c.rowFrom)}" text-decoration="underline" style="cursor:pointer"`
          : c.rowToggle && !ex
            ? ` data-map-marks-toggle="1" text-decoration="underline" style="cursor:pointer"`
            : '';
      if (sw) help += ' Click the label to switch rows.';
      const size = 11;
      let t = lab; // track labels are never smaller than 11; one that does not fit is cut, its hover has the whole
      if (K.tw(t, size, 600) > ML - 6) {
        // a label that does not fit wraps onto two lines at a space (the hover has the whole), the second cut only if it still does not fit
        const cut = (x) => {
          while (x.length > 3 && K.tw(x + '…', 10, 600) > ML - 6) x = x.slice(0, -1);
          return x + '…';
        };
        const ws = lab.split(' ');
        let a = '',
          k = 0;
        while (k < ws.length && K.tw((a ? a + ' ' : '') + ws[k], 10, 600) <= ML - 6) a += (a ? ' ' : '') + ws[k++];
        const b0 = ws.slice(k).join(' ') || '',
          b = b0 && K.tw(b0, 10, 600) > ML - 6 ? cut(b0) : b0;
        if (a && b) {
          // two lines need more than a row's own height: the row starts lower and its label stays on it, so it does not meet
          // the labels above and below
          const dy = aside ? 0 : 10;
          parts.push(
            `<text x="2" y="${r1(yMid + dy - 7)}" font-size="10" font-weight="600" fill="${P.muted}"${
              ex ? '' : ` data-rowhelp="${esc(lab + ': ' + help)}"`
            }${sw}>${esc(a)}</text><text ` +
              `x="2" y="${r1(yMid + dy + 5.5)}" font-size="10" font-weight="600" fill="${P.muted}">${esc(b)}</text>`
          );
          c.y += dy;
          return;
        }
      }
      if (K.tw(t, size, 600) > ML - 6) {
        while (t.length > 3 && K.tw(t + '…', size, 600) > ML - 6) t = t.slice(0, -1);
        t += '…';
      }
      parts.push(
        `<text x="2" y="${r1(yMid + size * 0.36)}" font-size="${r1(size)}" font-weight="600" fill="${P.muted}"${
          ex ? '' : ` data-rowhelp="${esc(lab + ': ' + help)}"`
        }${sw}>${esc(t)}</text>`
      );
    };
    labels.forEach((l) => {
      // inside the frame: a label that would run past the right edge ends at it
      const w = lw(l);
      if (l.left != null) l.left = Math.min(l.left, X1 + 10 - w);
      else if (l.x + w / 2 > X1 + 10) l.left = X1 + 10 - w;
      if (l.left == null && l.x - w / 2 < X0 - 6) l.left = X0 - 6;
      const y = top - l.line * 13 - 2,
        hy = headY(level.get(l.pos[0])) - 5;
      parts.push(
        `<line x1="${r1(l.x)}" x2="${r1(l.x)}" y1="${r1(y + 2)}" y2="${r1(hy)}" stroke="${P.line}" stroke-width="0.7"/>`
      );
      const tx =
        l.left != null
          ? `<text x="${r1(l.left + 3)}" y="${r1(y)}" font-size="10.5" fill="${P.ink}">${esc(l.txt)}</text>`
          : `<text x="${r1(l.x)}" y="${r1(y)}" font-size="10.5" text-anchor="middle" fill="${P.ink}">${esc(l.txt)}</text>`;
      // a label is a button: one site opens it, several open a chooser (not in an export)
      const lx = l.left != null ? l.left : l.x - w / 2;
      parts.push(
        ex
          ? tx
          : `<g data-mlabel="${l.pos.join(',')}" tabindex="0" role="button" style="cursor:pointer" aria-label="${esc(
              l.pos.length > 1
                ? `Choose among ${l.pos.length} sites: ${l.pos.map(c.resName).join(', ')}`
                : `Open site ${c.resName(l.pos[0])}`
            )}"><rect x="${r1(lx)}" y="${r1(y - 11)}" width="${r1(w)}" height="14" rx="3" fill="transparent"/>${tx}</g>`
      );
    });
    // the site file's rows drawn behind the marks (dense windows, say): bands from the heads to the backbone
    OWN_ROWS.filter((r) => r.place === 'backbone' && isOn(ownId(r))).forEach((r) => {
      const its = ownItems(p.acc, r) || [],
        c = cfgColour(r, 'colour', P, P.ink),
        op = r.opacity ?? 0.08;
      its
        .filter((x) => inView(x[1], x[2]))
        .forEach((x) => {
          const tip = (full) =>
            `<b>${esc(r.title)}</b> ${rngOf(p.acc, x[1], x[2])}${x[4] ? '<br>' + esc(renum(x[1], x[4])) : ''}${insideHtml(x[1], x[2], full)}<br><span ` +
            `class="muted">${esc(ownHelp(r))}</span>`;
          const k = it({ tip: tip(false), card: tip(true), a: x[1], b: x[2], src: { own: r, x } });
          back.push(MK.box(XA(x[1]), top + 2, XB(x[2]) - XA(x[1]), yB + 8 - top - 2, c, op, ` rx="3" data-mi="${k}"`));
        });
      if (its.some((x) => inView(x[1], x[2]))) {
        used.add(ownId(r));
        key(SW.box(c, Math.min(1, op * 3)), r.title);
      }
    });
    Object.assign(c, { rowLabel });
  }
  // text is measured in the export's Arial-like face; a wider face a reader's system falls back to (Verdana, DejaVu Sans)
  // is up to this much wider, so a label placed by its measured width keeps that margin
  const SL = 1.15;
  function draw_backbone(c) {
    const { rec, inView, parts, X0, X1, yB, P, XA, XB, span2, p, it, key, uni, insideHtml, used } = c;
    // backbone: a bar where ordered, a wave where disordered (the site's disorder), the site's domains as boxes
    const disK = kindsOf('disorder'),
      segK = kindsOf('segments');
    const dis = rec.units.filter((u) => disK.has(u[0]) && isOn('bb:' + u[0]) && inView(u[1], u[2]));
    const segs = rec.units.filter((u) => segK.has(u[0]));
    // the backbone and the waves are drawn only where no domain box covers them (a box hides them, and a name set in the box
    // must not have a line behind it), and the straight bar only where no wave is
    const boxes = mergedDomains(rec)
      .filter((u) => inView(u[1], u[2]))
      .map(([, s, e]) => [XA(s), XA(s) + Math.max(2, XB(e) - XA(s))])
      .sort((m, n) => m[0] - n[0]);
    const apart = (a, b, holes) => {
      const out = [];
      let x = a;
      holes.forEach(([h0, h1]) => {
        if (h1 <= x || h0 >= b) return;
        if (h0 > x) out.push([x, h0]);
        x = Math.max(x, h1);
      });
      if (x < b) out.push([x, b]);
      return out.filter(([m, n]) => n - m >= 0.5);
    };
    const waves = dis.map(([, s, e]) => [XA(s), XB(e)]).filter(([a, b]) => b - a >= 2);
    apart(
      X0,
      X1,
      [...boxes, ...waves].sort((m, n) => m[0] - n[0])
    ).forEach(([a, b]) =>
      parts.push(`<line x1="${r1(a)}" x2="${r1(b)}" y1="${yB}" y2="${yB}" stroke="${P.muted}" stroke-width="2"/>`)
    );
    let waveDrawn = ''; // the key names the wave only when a stretch of it shows (a domain box can cover all of it)
    dis.forEach(([kind, s, e]) => {
      const a = XA(s),
        b = XB(e);
      if (b - a < 2) return;
      let d = '';
      apart(a, b, boxes).forEach(([a2, b2]) => {
        waveDrawn ||= kind;
        let x = a2,
          up = true;
        d += `M${r1(a2)},${yB}`;
        while (x < b2) {
          const nx = Math.min(b2, x + 5);
          d += ` Q${r1((x + nx) / 2)},${up ? yB - 5 : yB + 5} ${r1(nx)},${yB}`;
          x = nx;
          up = !up;
        }
      });
      // the other regions here that come from the same input (an IDR made from this disorder), not every track's
      const t = trackOf(kind),
        over = segs
          .filter(
            ([k2, is, ie]) => is <= e && ie >= s && (trackOf(k2).roles || []).some((r) => (t.roles || []).includes(r))
          )
          .slice(0, 6);
      const tip = (full) =>
        `<b>${esc(t.title)} ${span2(s, e)}</b>${over
          .map(
            ([k2, is, ie, lab]) => `<br>${esc(trackOf(k2).title)} ${rngOf(p.acc, is, ie)}${lab ? ': ' + esc(lab) : ''}`
          )
          .join('')}<br><span ` +
        `class="muted">${esc(tracksVersion(t))}</span>${
          full && recordLinks(t, p.acc) ? '<br>' + recordLinks(t, p.acc) : ''
        }`;
      const k = it({ tip: tip(false), card: tip(true), a: s, b: e, src: { track: t } });
      if (d)
        parts.push(
          `<path d="${d}" fill="none" stroke="${P.muted}" stroke-width="1.6" data-mi="${k}" pointer-events="stroke"/>`
        );
      parts.push(
        `<rect x="${r1(a)}" y="${yB - 7}" width="${r1(b - a)}" height="14" ` + `fill="transparent" data-mi="${k}"/>`
      );
    });
    if (waveDrawn) {
      used.add('bb:' + waveDrawn);
      key(SW.wave(P.muted), trackOf(waveDrawn).title);
    }
    // a short name for a domain: the UniProt domain over most of it, else the site's name before any " · "
    const uniDoms = (uni?.features || []).filter((f) => ['Domain', 'Zinc finger'].includes(f.type));
    const shortName = (s, e, lab) => {
      const u = uniDoms.find((f) => {
        const [a, b] = fpos(f);
        return Math.min(b, e) - Math.max(a, s) + 1 >= 0.5 * (e - s + 1);
      });
      return (u?.description || String(lab || '').split(' · ')[0]).replace(/\s*;.*$/, '');
    };
    const below = [],
      inside = [], // the names inside boxes, drawn after every box so that a box over another never hides one
      named = []; // x-spans of the names written inside boxes: a box over the same span gets its name below, or none
    mergedDomains(rec)
      .filter((u) => inView(u[1], u[2]))
      .forEach(([kind, s, e, lab, src, , ref]) => {
        const a = XA(s),
          b = XB(e),
          w = Math.max(2, b - a),
          t = trackOf(kind),
          ver = tracksVersion(t);
        const from = (D.unit_sources || [])[src] || ver,
          short = shortName(s, e, lab);
        const link = refLink(ref);
        const tip = (full) =>
          `<b>${esc(lab || t.title)}</b>${
            ref ? ` (${full && link ? `<a href="${esc(link)}">${esc(ref)}</a>` : esc(ref)})` : ''
          }<br>${span2(s, e)}${insideHtml(s, e, full)}<br><span ` +
          `class="muted">${esc(t.title)}: ${esc(from)}${
            ver && !from.includes(ver) ? ' (' + esc(ver) + ')' : ''
          }</span>${full && recordLinks(t, p.acc) ? '<br>' + recordLinks(t, p.acc) : ''}`;
        const k = it({ tip: tip(false), card: tip(true), a: s, b: e, src: { track: t } });
        parts.push(
          `<rect x="${r1(a)}" y="${yB - 8}" width="${r1(w)}" height="16" rx="4" fill="${P.dom}" stroke="${P.domEdge}" stroke-width="1" ` +
            `data-mi="${k}"/>`
        );
        const tw = short ? K.tw(short, 10, 600) * SL : 0,
          mid = (a + b) / 2,
          // a name stays out of a box another box's edge would cut through
          cut = boxes.some(
            ([x0, x1]) =>
              !(Math.abs(x0 - a) < 0.01 && Math.abs(x1 - (a + w)) < 0.01) &&
              [x0, x1].some((x) => x > mid - tw / 2 - 2 && x < mid + tw / 2 + 2)
          ),
          free = !cut && !named.some(([n0, n1]) => mid - tw / 2 < n1 + 6 && mid + tw / 2 > n0 - 6);
        if (short && tw + 8 < w && free) {
          named.push([mid - tw / 2, mid + tw / 2]);
          inside.push(
            `<text x="${r1((a + b) / 2)}" y="${yB + 3.5}" font-size="10" ` +
              `font-weight="600" text-anchor="middle" fill="${P.domInk}" pointer-events="none">${esc(short)}</text>`
          );
        } else if (short) below.push([(a + b) / 2, short]);
        used.add('bb:' + kind);
        key(SW.box(P.dom, 1, P.domEdge), t.title);
      });
    parts.push(...inside);
    Object.assign(c, { below, dis, segs });
  }
  function draw_heads(c) {
    const {
      marks,
      X,
      headY,
      level,
      ex,
      sel,
      ctx,
      resName,
      parts,
      yB,
      P,
      p,
      rowLabel,
      top,
      nLev,
      key,
      rec,
      inView,
      it,
    } = c;
    // sticks and heads
    const ringed = []; // highlighted heads already ringed: a neighbor's ring is drawn larger, so two rings never coincide
    marks.forEach((m) => {
      const x = X(m[0]),
        y = headY(level.get(m[0])),
        c = siteColour(m, ex),
        faded = sel && !sel.has(m[0]),
        on = ctx.site === m[0] && !ex;
      const op = faded && !on ? ' opacity="0.28"' : '',
        attr = `${op}${
          ex
            ? ''
            : ` data-msite="${m[0]}" tabindex="0" ` +
              `role="button" aria-label="${esc(resName(m[0]))}${c.label ? ', ' + esc(c.label) : ''}"`
        }`;
      parts.push(
        `<line x1="${r1(x)}" x2="${r1(x)}" y1="${yB - 3}" y2="${r1(y + 5)}" stroke="${P.line}" stroke-width="1" pointer-events="none"${faded ? ' opacity="0.28"' : ''}/>`
      );
      parts.push(
        c.hatched
          ? MK.hatch(P, x, y, on ? 6.5 : 5, c.c, attr, on ? P.ink : null)
          : MK.head(P, x, y, on ? 6.5 : 5, c.c, c.hollow, attr, on ? P.ink : null)
      );
      if (K.hl?.isSite(p.i, m[0], true)) {
        const near = ringed.filter((q) => Math.abs(q[0] - x) < 22 && Math.abs(q[1] - y) < 22).length;
        ringed.push([x, y]);
        parts.push(
          `<circle cx="${r1(x)}" cy="${r1(y)}" r="${(on ? 10.5 : 9) + 3 * near}" fill="none" ` +
            `stroke="${ex ? K.accent() : 'var(--accent)'}" stroke-width="2.2" stroke-dasharray="3 2" ` +
            `pointer-events="none"><title>Highlighted</title></circle>`
        );
      }
    });
    if (marks.length || (MV && rec.marks.length)) {
      c.rowToggle = !!MV;
      rowLabel(
        MV
          ? `${cap(W.marks)}: ${MV_ALL.on ? 'all' : `${MV.label} (${marks.length} of ${rec.marks.length})`}`
          : cap(W.marks),
        top + 8 + (nLev - 1) * 5.5,
        MV
          ? `the ${W.marks} in this explorer${MV_ALL.on ? '' : ` with ${MV.label}`}, colored as chosen above (${marks.length} of ${rec.marks.length} here)`
          : `the ${W.marks} in this explorer, colored as ` + `chosen above; click one for its card`,
        true
      );
      c.rowToggle = false;
    }
    if (marks.some((m) => hatched(m))) key(SW.hatch(P.muted), HATCH_LABEL);
    // the marks the site shows and counts nowhere (K.shown, website.shown_marks): hatched ticks on the backbone, in
    // their color, each with its tag's hover; a click pins it with a link to its card
    const shownHere = (rec.shown || []).filter((m) => inView(m[0], m[0]));
    shownHere.forEach((m) => {
      const x = X(m[0]),
        c = siteColour(m, ex),
        on = ctx.site === m[0] && !ex;
      const words = K.shown?.tip ? K.shown.tip(m, true) : '';
      const tipOf = (full) =>
        `<b>${esc(resName(m[0]))}</b> · ${esc(K.shown?.row ? K.shown.row() : '')}${c.label ? ' · ' + esc(c.label) : ''}<br><span ` +
        `class="win mono">${esc(m[1] || '')}</span><br><span class="muted">${esc(words)}</span>` +
        (full ? `<br><button type="button" class="linkish" data-site-open="${m[0]}">Open its card</button>` : '');
      const k = it({ tip: tipOf(false), card: tipOf(true), a: m[0], b: m[0] });
      parts.push(MK.htick(P, x, yB - 9, 13, c.c, ex ? '' : ` data-mi="${k}" data-shown="${m[0]}"`, on ? P.ink : null));
    });
    if (shownHere.length) {
      if (!marks.length)
        rowLabel(cap(W.marks), yB - 9, `the ${W.marks} in this explorer; hatched: shown, not counted`, true);
      key(SW.htick(P.muted), K.shown?.row ? K.shown.row() : 'Shown, not counted');
    }
  }
  function draw_rowsetup(c) {
    const {
      yB,
      below,
      Wd,
      parts,
      P,
      rowLabel,
      X0,
      za,
      zb,
      X1,
      XA,
      XB,
      inside,
      it,
      uni,
      ctx,
      inView,
      insideHtml,
      p,
      key,
      seq,
      span2,
      atMark,
      X,
      marks,
      resName,
      ex,
    } = c;
    c.y = yB + 22;
    if (below.length) {
      // names of domains too narrow to hold them, under the backbone where there is room
      // a name that would touch the one before goes on a second line
      const right = [-1e9, -1e9];
      below
        .sort((a, b) => a[0] - b[0])
        .forEach(([mx, t]) => {
          const w = K.tw(t, 9.5) * SL,
            ln = right.findIndex((r) => mx - w / 2 > r + 6);
          if (ln >= 0 && mx + w / 2 < Wd) {
            parts.push(
              `<text x="${r1(mx)}" y="${yB + 20 + ln * 11}" font-size="9.5" ` +
                `text-anchor="middle" fill="${P.muted}">${esc(t)}</text>`
            );
            right[ln] = mx + w / 2;
          }
        });
      c.y += right[1] > -1e9 ? 19 : 8;
    }
    // ---- the rows ----
    const zoomed = !!M.zoom;
    const noneIn = (lab, help) => {
      rowLabel(lab, c.y + 6, help);
      parts.push(`<text x="${X0}" y="${c.y + 9}" font-size="10" ` + `fill="${P.muted}">none in ${za}–${zb}</text>`);
      c.y += 18;
    };
    const msg = (lab, help, text) => {
      rowLabel(lab, c.y + 6, help);
      parts.push(`<text x="${X0}" y="${c.y + 9}" font-size="10" ` + `fill="${P.muted}">${esc(text)}</text>`);
      c.y += 20;
    };
    const baseLine = (yy) =>
      parts.push(`<line x1="${X0}" x2="${X1}" y1="${r1(yy)}" y2="${r1(yy)}" stroke="${P.faint}" stroke-width="0.8"/>`);
    // a label beside a tick, with a halo, flipped left at the right edge; skipped where it would hit the one before
    // (ticks: the x of every tick in the row; a label that would stand over another tick is left out, its hover has the name)
    const labelAt = (xx, yy, text, right, ticks = [], rowName = '') => {
      // the label goes right of its mark, else left of it, and never over another tick; a list of items that fits neither way
      // is cut to its first items and a count ("R213* ×71, R213Q ×9 +3 more")
      const items = text.split(', '),
        variants = [text];
      for (let n = items.length - 1; n >= 1; n--)
        variants.push(`${items.slice(0, n).join(', ')} +${items.length - n} more`);
      for (const t of variants) {
        const tw = K.tw(t, 9) * SL,
          rightFirst = xx + 4 + tw <= Wd - 2;
        for (const flip of rightFirst ? [false, true] : [true]) {
          const left = flip ? xx - 4 - tw : xx + 4;
          if (left <= right.v + 5 || left < X0) continue; // never into the row names
          if (ticks.some((q) => Math.abs(q - xx) > 1 && q + 3 > left && q - 2 < left + tw)) continue;
          parts.push(
            `<text x="${r1(flip ? xx - 4 : xx + 4)}" y="${r1(yy - 4)}" font-size="9" fill="${P.ink}" stroke="${P.surf}" stroke-width="2.5" ` +
              `paint-order="stroke"${flip ? ' text-anchor="end"' : ''}${rowName ? ` data-row="${esc(rowName)}"` : ''}>${esc(t)}</text>`
          );
          right.v = flip ? xx : xx + 4 + tw;
          return;
        }
      }
    };
    // boxes in lanes, each named inside, after it, or cut (UniProt's regions, a site's families)
    const lanes = (list, maxL = 5, lab = () => '') => {
      const ends = [];
      return list.map((f) => {
        const a = XA(f.a),
          w = Math.max(2, XB(f.b) - a),
          t = lab(f),
          tw = t ? K.tw(t, 9.5) * SL : 0;
        const inside = t && w > tw + 6,
          after = t && !inside && a + w + 8 + tw < X1,
          reach = after ? a + w + 6 + tw : a + w;
        let l = ends.findIndex((e) => e < a - 1);
        if (l < 0 && ends.length < maxL) {
          ends.push(-1e9);
          l = ends.length - 1;
        }
        let text = t,
          how = inside ? 'in' : after ? 'after' : t && w > 40 ? 'cut' : '';
        if (l < 0) {
          l = ends.indexOf(Math.min(...ends));
          text = '';
          how = '';
        }
        if (how === 'cut') {
          while (text.length > 3 && K.tw(text + '…', 9.5) * SL > w - 6) text = text.slice(0, -1);
          text += '…';
        }
        ends[l] = Math.max(ends[l], how === 'after' ? reach : a + w);
        return { f, a, w, l, text, how };
      });
    };
    const namedBoxes = (list, fill, stroke, ink, labOf, tipOf, srcOf) => {
      const placed = lanes(
          list.slice().sort((p1, p2) => p1.a - p2.a || p2.b - p2.a - (p1.b - p1.a)),
          5,
          labOf
        ),
        nl = Math.max(1, ...placed.map((x) => x.l + 1));
      placed.forEach(({ f, a, w, l, text, how }) => {
        const yy = c.y + l * 15,
          k = it({ tip: tipOf(f, false), card: tipOf(f, true), a: f.a, b: f.b, src: srcOf ? srcOf(f) : undefined });
        parts.push(
          `<rect x="${r1(a)}" y="${yy}" width="${r1(w)}" height="12" rx="3" fill="${fill(f)}"${
            stroke(f) ? ` stroke="${stroke(f)}" stroke-width="0.8"` : ''
          } data-mi="${k}"/>`
        );
        if (how === 'in' || how === 'cut')
          parts.push(
            `<text x="${r1(how === 'in' ? a + w / 2 : a + 3)}" y="${yy + 9}" font-size="9.5"${
              how === 'in' ? ' text-anchor="middle"' : ''
            } fill="${ink}" pointer-events="none">${esc(text)}</text>`
          );
        else if (how === 'after')
          parts.push(`<text x="${r1(a + w + 4)}" y="${yy + 9}" font-size="9.5" fill="${ink}">${esc(text)}</text>`);
      });
      return nl * 15;
    };
    const uniRow = (row, types, fill, stroke, labOf, keyFill, filter = () => true) => {
      if (!uni) {
        msg(row[1], row[3], ctx.uniFailed ? 'UniProt did not answer' : 'Loading from UniProt…');
        return;
      }
      let all = (uni.features || []).filter((f) => types.includes(f.type) && filter(f));
      if (!all.length) return;
      // five or more repeats of one kind (EWSR1's 31 tandem repeats) are one band, "31 × <kind>", not a stack of boxes
      const kindOf = (f) =>
          String(f.description || '')
            .replace(/\s*\d+\s*$/, '')
            .trim(),
        groups = {};
      all.filter((f) => f.type === 'Repeat').forEach((f) => (groups[kindOf(f)] ||= []).push(f));
      Object.entries(groups)
        .filter(([, g]) => g.length >= 5)
        .forEach(([k, g]) => {
          const lo = Math.min(...g.map((f) => fpos(f)[0])),
            hi = Math.max(...g.map((f) => fpos(f)[1]));
          all = all
            .filter((f) => !g.includes(f))
            .concat([
              {
                ...g[0],
                description: `${g.length} × ${k || 'repeat'}`,
                location: { start: { value: lo }, end: { value: hi } },
              },
            ]);
        });
      const fs = all.filter((f) => inView(...fpos(f))).map((f) => ({ a: fpos(f)[0], b: fpos(f)[1], u: f }));
      if (!fs.length) {
        if (zoomed) noneIn(row[1], row[3]);
        return;
      }
      const h = namedBoxes(
        fs,
        (f) => fill(f.u),
        (f) => stroke(f.u),
        P.boxInk,
        (f) => labOf(f.u),
        (f, full) =>
          `<b>${esc(f.u.type)}</b> ${esc(K.card.uniText(f.u.description))}<br>${rngOf(p.acc, f.a, f.b)}${insideHtml(f.a, f.b, full)}` +
          featureProv(p.acc, f.u, full)
      );
      rowLabel(row[1], c.y + 6, row[3]);
      c.y += h + 6;
      keyFill.forEach(([c, l, st]) => key(SW.box(c, 1, st), l));
    };
    // a row's hover and pinned card for one item. A context mark's hover is the concise one the site file lists
    // (website.protein.map.hover.context); its pinned card has everything
    const ownTipper = (r) => {
      const CL = r.classes || {},
        order = Object.keys(CL),
        clsOf = (x) => CL[x[3]] || {};
      // a row whose items name entities (website.protein.map.rows[].from.names: a cell line of a change, say): the ref holds
      // 'id|name|group' entries separated by '||'; the names, their group on hover, and in the pinned card a link to each
      const NAMES = [].concat(r.from || []).find((f) => f && f.names)?.names;
      const namesHtml = (x, full) => {
        if (!NAMES || !x[6]) return '';
        const list = String(x[6])
          .split('||')
          .filter(Boolean)
          .map((e) => e.split('|'));
        const more = Math.max(0, (+x[5] || 0) - list.length);
        const one = ([id, name, group]) => {
          const t = esc(name || id) + (group && !full ? ` (${esc(group)})` : '');
          return full && NAMES.link
            ? `<a href="${esc(NAMES.link.replace('{id}', encodeURIComponent(id)))}" target="_blank" rel="noopener" title="${esc(
                [group, id].filter(Boolean).join(' · ')
              )}">${t}</a>`
            : t;
        };
        return `${esc(NAMES.title || 'Listed')}: ${list.map(one).join(', ')}${more ? ` and ${int(more)} more` : ''}`;
      };
      const valText = (v) =>
        v == null || v === ''
          ? ''
          : (r.value ? (v === 1 ? r.value.one || r.value.many : r.value.many || r.value.one) || '{n}' : '{n}').replace(
              '{n}',
              fmtNum(v)
            );
      const ctxHover = (x) => {
        const head = [],
          lines = [],
          label = String(renum(x[1], x[4]) || '');
        HOVER_CTX.forEach((f) => {
          if (f === 'mark') head.push(`<b>${esc(r.title)}</b>`);
          else if (f === 'residue') head.push(esc(resName(x[1])));
          else if (f === 'detail') {
            if (label && label !== r.title) lines.push(esc(label));
          } else if (f === 'score') {
            if (x[5] != null) lines.push(esc(valText(x[5])));
          } else if (f === 'source') {
            const names = [
              ...new Set(
                String(x[7] || '')
                  .split('; ')
                  .filter(Boolean)
              ),
            ].filter((n) => !label.includes(n));
            if (names.length) lines.push(esc(names.map((n) => SOURCES[n]?.label || n).join(', ')));
          } else if (f === 'click')
            lines.push(`<span class="muted">${coarse() ? 'Tap again' : 'Click'} for details and links</span>`);
        });
        return [head.join(' · '), ...lines].filter(Boolean).join('<br>');
      };
      return (x, full) => {
        if (r.context_mark && !full) return ctxHover(x);
        const cs = clsOf(x),
          head =
            !order.length && x[4] && x[1] === x[2]
              ? `<b>${esc(renum(x[1], x[4]))}</b>${x[5] != null ? ' ' + esc(valText(x[5])) : ''}`
              : `<b>${esc(cs.label || renum(x[1], x[4]) || r.title)}</b> ${span2(x[1], x[2])}${
                  cs.label && x[4] ? '<br>' + esc(renum(x[1], x[4])) : ''
                }${x[5] != null ? '<br>' + esc(valText(x[5])) : ''}`;
        const words =
          r.sequence?.words && x[8]
            ? '<br>' + esc(r.sequence.words.replace('{n}', x[8].n).replace('{strong}', x[8].strong))
            : '';
        const srcs = [...String(x[7] || '').split('; '), ...(cs.sources || [])].filter(Boolean);
        const nm = namesHtml(x, full);
        const ref = nm
          ? `<br>${nm}`
          : x[6] && !NAMES
            ? `<br>${
                full && refLink(x[6])
                  ? `<a href="${esc(refLink(x[6]))}" target="_blank" ` + `rel="noopener">${esc(x[6])}</a>`
                  : esc(x[6])
              }`
            : '';
        return (
          head +
          (x[1] === x[2] && atMark.has(x[1]) ? ` · at a ${esc(W.mark)}` : '') +
          words +
          ref +
          insideHtml(x[1], x[2], full) +
          (srcs.length
            ? `<br>${
                full
                  ? sourcesHtml([...new Set(srcs)], true)
                  : esc([...new Set(srcs)].map((n) => SOURCES[n]?.label || n).join(', '))
              }`
            : '') +
          (cs.help ? `<br><span class="muted">${esc(cs.help)}</span>` : '') +
          `<br><span class="muted">${esc(r.title)}${
            full
              ? ': ' + esc(ownHelp(r))
              : r.sequence
                ? ', found in the sequence'
                : ownVersion(r)
                  ? ' · ' + esc(ownVersion(r))
                  : ''
          }</span>`
        );
      };
    };
    // the "All modifications" block (website.protein.map.combined_marks): one thin lane for each modification the protein has,
    // the site's own first, a short name on the left and a colored tick at each position; a legend with counts turns a
    // modification off and on (aria-pressed; the lane's name, not only its color, tells them apart)
    const combinedRow = () => {
      const acc = p.acc,
        marksIn = marks.filter((m) => inView(m[0], m[0]));
      const defs = {
        site: {
          id: 'site',
          label: cap(W.marks),
          short: D.profile_short || cap(W.marks),
          col: P.accent,
          help: `the ${W.marks} of this explorer`,
          total: new Set(marks.map((m) => m[0])).size,
          pts: marksIn.map((m) => ({ pos: m[0], own: true })),
        },
      };
      // split: {attribute, short?}: the site's own lane becomes one lane for each value of the attribute the protein has (a mark
      // with several values is in each of their lanes), named by `short` (else the value's label), in the attribute's colors
      const SPL = CMB.split && SPECS[CMB.split.attribute] ? CMB.split : null,
        siteIds = ['site'];
      if (SPL) {
        const s = SPECS[SPL.attribute],
          ix = attrIdx(SPL.attribute),
          valsOf = (m) =>
            String(m[3]?.[ix] ?? '')
              .split(s.separator || '; ')
              .filter(Boolean),
          has = new Set();
        ctx.rec.marks.forEach((m) => valsOf(m).forEach((v) => has.add(v)));
        const known = Object.keys(s.values || {}),
          vals = [...known.filter((v) => has.has(v)), ...[...has].filter((v) => !known.includes(v)).sort()];
        delete defs.site;
        siteIds.length = 0;
        vals.forEach((v) => {
          const id = `site:${v}`,
            label = K.sel?.valueLabel ? K.sel.valueLabel(SPL.attribute, v) : (s.values || {})[v] || v;
          siteIds.push(id);
          defs[id] = {
            id,
            label,
            short: (SPL.short || {})[v] || label,
            col: attrColour(SPL.attribute, v),
            help: label,
            total: new Set(marks.filter((m) => valsOf(m).includes(v)).map((m) => m[0])).size,
            pts: marksIn.filter((m) => valsOf(m).includes(v)).map((m) => ({ pos: m[0], own: true })),
          };
        });
      }
      CTX_IDS.forEach((id) => {
        const rows = CTX_ROWS.filter((r) => r.context_mark === id),
          r = rows.find((q) => isOn(ownId(q))) || rows[rows.length - 1],
          its = ownItems(acc, r);
        const tipOf = ownTipper(r);
        defs[id] = {
          id,
          label: rows[rows.length - 1].title, // the entry's name, not its subset row's
          short: rows[rows.length - 1].short || rows[rows.length - 1].title,
          col: cfgColour(r, 'colour', P, P.variant),
          help: r.help || r.title,
          loaded: its != null, // null while the protein's items load: the count is not 0 yet
          total: new Set((its || []).map((x) => x[1])).size,
          // when a score subset is shown (its row is on), the entry's whole count and the cut-off are printed beside it
          all: new Set((ownItems(acc, rows[rows.length - 1]) || []).map((x) => x[1])).size,
          cut: r === rows[rows.length - 1] ? '' : String(r.title || '').replace(/^[^:]*:\s*/, ''),
          pts: (its || [])
            .filter((x) => inView(x[1], x[1]))
            .map((x) => ({ pos: x[1], x, r, tip: () => tipOf(x, false), card: () => tipOf(x, true) })),
        };
      });
      const named = (CMB.order || []).flatMap((k) => (k === 'site' ? siteIds : [k])).filter((k) => defs[k]),
        order = [...new Set([...named, ...siteIds, ...CTX_IDS])].map((k) => defs[k]);
      const lab = CMB.label || 'All modifications';
      const lanes = order.filter((d) => d.pts.length && !M.combOff.has(d.id)),
        lh = 9,
        hh = 13,
        top = c.y,
        th = hh + lanes.length * lh + 3;
      // the block's key names each modification the protein has, in view or not: its references are credited
      order
        .filter((d) => d.total || d.all)
        .forEach((d) => CTX_ROWS.filter((r) => r.context_mark === d.id).forEach((r) => c.used.add(ownId(r))));
      rowLabel(
        lab,
        top + 6,
        `${order.map((d) => `${d.short}: ${d.label}`).join('; ')}. One lane for each modification the protein has, ` +
          `a tick at each position. ${CMB.help || ''}`.trim()
      );
      lanes.forEach((d, k) => {
        const yc = top + hh + k * lh + lh / 2;
        baseLine(yc);
        parts.push(
          `<text x="${X0 - 5}" y="${r1(yc + 2.6)}" text-anchor="end" font-size="7.5" font-weight="600" fill="${P.ink}"${
            ex
              ? ''
              : ` data-rowhelp="${esc(`${d.short}: ${d.label}, ${new Set(d.pts.map((q) => q.pos)).size} in view`)}"`
          }>${esc(d.short)}</text>`
        );
        d.pts.forEach((q) => {
          q.x = X(q.pos);
          let attr = '';
          if (!ex) {
            const i = it(
              q.own
                ? {
                    get tip() {
                      return K.prot?.siteTip ? K.prot.siteTip(q.pos) : resName(q.pos);
                    },
                    site: q.pos,
                    noclick: true,
                    a: q.pos,
                    b: q.pos,
                  }
                : {
                    get tip() {
                      return (this._t ||= q.tip());
                    },
                    card: q.card,
                    a: q.x[1],
                    b: q.x[2],
                    src: { own: q.r, x: q.x },
                    noclick: true,
                  }
            );
            attr = ` data-mi="${i}"`;
          }
          const tk = MK.tick(q.x, yc, lh - 2, d.col, '', 2);
          parts.push(
            attr
              ? `<g${attr}><rect x="${r1(q.x - 3)}" y="${r1(yc - lh / 2)}" width="6" height="${lh}" fill="transparent"/>${tk}</g>`
              : tk
          );
        });
      });
      c.y += th + 2;
      // the legend: an entry for each modification, with its count, a button that turns it off and on
      let lx = X0,
        ly = c.y;
      const gap = 14;
      order.forEach((d) => {
        const n = new Set(d.pts.map((q) => q.pos)).size, // marks, not records: two records at one residue are one mark
          off = M.combOff.has(d.id),
          // the count is the protein's, as the Other modifications section counts it; the zoom only changes the hover's "in view"
          shownN = d.total,
          text = `${d.label} (${d.loaded === false ? '–' : d.cut ? `${shownN} of ${d.all}, ${d.cut}` : shownN})`,
          what =
            d.loaded === false
              ? 'still loading'
              : `${shownN} in the protein${d.cut ? ` with ${d.cut} (${d.all} in all)` : ''}${n < shownN ? `; ${n} in view` : ''}`,
          w = 14 + K.tw(text, 9.5) * SL;
        if (lx > X0 && lx + w > X1) {
          lx = X0;
          ly += 15;
        }
        const attr = ex
          ? ''
          : ` data-comb="${esc(d.id)}" tabindex="0" role="button" aria-pressed="${!off}" aria-label="${esc(d.label)}, ${esc(what)}, ${off ? 'hidden' : 'shown'}. Press to ${off ? 'show' : 'hide'}" style="cursor:pointer"`;
        parts.push(
          `<g${attr}>${ex ? '' : `<title>${esc(`${d.label}: ${what} (positions, not records). ${d.help || ''}`.trim())}</title>`}<rect x="${r1(lx - 2)}" y="${r1(ly - 1)}" width="${r1(w + 2)}" height="13" rx="3" fill="transparent"/>` +
            MK.tick(lx + 3, ly + 5.5, 10, d.col, '', 2.4, off ? 0.35 : 1) +
            `<text x="${r1(lx + 10)}" y="${r1(ly + 9)}" font-size="9.5" fill="${off ? P.muted : P.ink}"${off ? ' text-decoration="line-through"' : ''}>${esc(text)}</text></g>`
        );
        lx += w + gap;
      });
      c.y = ly + 17;
    };
    // a row of the site file's: its items, each drawn by its class's mark, with its words and sources
    const ownRow = (id, r) => {
      const row = ROW_OF[id];
      let its;
      if (r.sequence) {
        if (!seq) return;
        ctx.motif ||= {};
        const runs = (ctx.motif[r.id] ||= motifRuns(seq, r.sequence));
        its = runs.map((c) => [0, c.start, c.end, '', c.label, null, '', '', c]);
      } else {
        its = ownItems(p.acc, r);
        if (its == null) {
          msg(row[1], row[3], 'loading…');
          return;
        }
      }
      if (!its.length) return; // no data here: the row is absent
      const CL = r.classes || {},
        order = Object.keys(CL);
      let shown = its.filter((x) => inView(x[1], x[2]));
      if (!shown.length) {
        if (zoomed) noneIn(row[1], row[3]);
        return;
      }
      if (r.merge) {
        // pieces of one entry: one box
        const out = [];
        shown
          .slice()
          .sort((x1, x2) => x1[1] - x2[1])
          .forEach((x) => {
            const prev = out.find((q) => q[3] === x[3] && q[4] === x[4] && q[6] === x[6] && x[1] <= q[2] + 1);
            if (prev) prev[2] = Math.max(prev[2], x[2]);
            else out.push([...x]);
          });
        shown = out;
      }
      const base = cfgColour(r, 'colour', P, P.variant),
        ink = cfgColour(r, 'ink', P, P.boxInk);
      const clsOf = (x) => CL[x[3]] || {};
      const colourOf = (x) => cfgColour(clsOf(x), 'colour', P, base);
      const markOf = (x) => clsOf(x).mark || r.mark || (x[1] === x[2] ? 'tick' : 'box');
      const vOp = r.value?.opacity,
        opOf = (x) =>
          vOp && x[5] != null
            ? r1(0.18 + 0.32 * Math.min(1, Math.max(0, (x[5] - vOp[0]) / Math.max(1e-9, vOp[1] - vOp[0]))))
            : (clsOf(x).opacity ?? r.opacity ?? 1);
      const tipOf = ownTipper(r);
      if (shown.every((x) => markOf(x) === 'named')) {
        const h = namedBoxes(
          shown.map((x) => ({ a: x[1], b: x[2], x })),
          (f) => colourOf(f.x),
          () => '',
          ink,
          (f) => f.x[4],
          (f, full) => tipOf(f.x, full),
          (f) => ({ own: r, x: f.x })
        );
        rowLabel(row[1], c.y + 6, row[3]);
        c.y += h + 6;
        [...new Set(shown.map((x) => x[3]))].forEach((c) =>
          key(SW.box(cfgColour(CL[c], 'colour', P, base)), CL[c]?.label || r.title)
        );
        return;
      }
      const h = r.value?.size ? 18 : 14,
        mid = c.y + h / 2;
      baseLine(mid);
      const rank = (x) => (order.length ? order.indexOf(x[3]) : 0);
      shown
        .slice()
        .sort((x1, x2) => rank(x1) - rank(x2) || x2[2] - x2[1] - (x1[2] - x1[1]))
        .forEach((x) => {
          const mk = markOf(x),
            c = colourOf(x),
            op = opOf(x),
            k = it({
              tip: tipOf(x, false),
              card: tipOf(x, true),
              a: x[1],
              b: x[2],
              src: { own: r, x },
              noclick: !!r.context_mark,
            }),
            attr = ` data-mi="${k}"`;
          const a = XA(x[1]),
            w = Math.max(1.6, XB(x[2]) - a),
            hit = x[1] === x[2] && atMark.has(x[1]);
          if (mk === 'tick') {
            const th = r.value?.size && x[5] != null ? Math.min(16, 6 + 3 * Math.log2(Math.max(1, x[5]))) : 12;
            parts.push(
              MK.tick(
                X(x[1]),
                mid,
                th,
                r.labels === 'marks' && hit && !CL[x[3]]?.colour ? P.ink : c,
                attr,
                Math.max(2, Math.min(3, XB(x[1]) - XA(x[1]))),
                op
              )
            );
          } else if (mk === 'dot') parts.push(MK.dot(X(x[1]), mid, c, op, attr));
          else if (mk === 'diamond') parts.push(MK.diamond((a + a + w) / 2, mid, 6, c, c, attr));
          else if (mk === 'pred') parts.push(MK.pred(a, mid - 4, w, 8, c, op, attr));
          else parts.push(MK.box(a, mid - 4, w, 8, c, op, attr));
        });
      if (r.labels === 'marks') {
        // at a mark, its items named: "R563C ×3, R563L"
        const right = { v: -1e9 },
          at = new Map();
        shown
          .filter((x) => x[1] === x[2] && atMark.has(x[1]) && x[4])
          .forEach((x) => {
            if (!at.has(x[1])) at.set(x[1], []);
            at.get(x[1]).push(x);
          });
        [...at.entries()]
          .sort((a1, a2) => a1[0] - a2[0])
          .forEach(([q, xs]) =>
            labelAt(
              X(q),
              mid,
              xs.map((x) => renum(x[1], x[4]) + (x[5] > 1 ? ` ×${x[5]}` : '')).join(', '),
              right,
              shown.filter((x) => markOf(x) === 'tick').map((x) => X(x[1])),
              row[1]
            )
          );
      }
      rowLabel(row[1], mid, row[3]);
      c.y += h + 6;
      const inked = (x) => r.labels === 'marks' && x[1] === x[2] && atMark.has(x[1]) && !CL[x[3]]?.colour;
      const drawn = [...new Set(shown.filter((x) => !inked(x)).map((x) => x[3]))].sort(
        (c1, c2) => (order.indexOf(c1) + 1 || 99) - (order.indexOf(c2) + 1 || 99)
      );
      drawn.forEach((cl) => {
        const x = shown.find((q) => q[3] === cl && !inked(q)),
          mk = markOf(x),
          c = colourOf(x),
          op = vOp ? 0.4 : opOf(x),
          lab = CL[cl]?.label || r.title;
        key(
          mk === 'tick'
            ? SW.tick(c, op)
            : mk === 'dot'
              ? SW.dot(c, op)
              : mk === 'diamond'
                ? SW.diamond(c, c)
                : mk === 'pred'
                  ? SW.pred(c, op)
                  : SW.box(c, op),
          (!CL[cl] && r.key) || lab
        );
      });
      if (shown.some(inked)) key(SW.tick(P.ink), `${r.key || r.title}, at a ${W.mark}`);
    };
    // PDB interfaces (PDBe-KB, live): one row per kind of partner
    const pdbRows = (row) => {
      const st = PDBK[p.acc];
      if (!st || st.state === 'loading') {
        msg(row[1], row[3], 'asking PDBe-KB…');
        c.y += 20 * (PDB_KEYS.length - 1);
        return;
      } // room for the rows it will bring, so the rows below stay put
      if (st.state === 'failed') {
        msg(row[1], row[3], 'PDBe-KB did not answer');
        return;
      }
      if (st.state !== 'ok') return;
      for (const [k, title, what] of PDB_KEYS) {
        const runs = st.runs[k];
        if (!runs.length) continue;
        const shown = runs.filter((r) => inView(r.a, r.b));
        if (!shown.length) {
          if (zoomed) noneIn(title, row[3]);
          continue;
        }
        const col = P[k],
          mid = c.y + 7;
        baseLine(mid);
        shown.forEach((run) => {
          const names = [...run.names],
            ids = [...run.entries.keys()];
          const tip = (full) =>
            `<b>${esc(title)}</b> ${span2(run.a, run.b)}<br>${esc(what)} in ${int(ids.length)} PDB entr${ids.length === 1 ? 'y' : 'ies'} (PDBe-KB, all partners)${
              k === 'protein'
                ? '<br>' + esc(names.slice(0, 6).join(', ')) + (names.length > 6 ? ` and ${names.length - 6} more` : '')
                : ''
            }${insideHtml(run.a, run.b, full)}` +
            (full
              ? `<br>${ids
                  .slice(0, 30)
                  .map((id) => {
                    const e = run.entries.get(id),
                      d3 =
                        typeof K.show3d === 'function'
                          ? M.d3.push({
                              acc: p.acc,
                              pdb: id,
                              chains: [...e.chains],
                              start: run.a,
                              end: run.b,
                              kind: k,
                              partners: [...e.names],
                              residues: inside(run.a, run.b),
                              source: 'map',
                            }) - 1
                          : -1;
                    return (
                      `<a href="https://www.rcsb.org/structure/${esc(id)}" target="_blank" rel="noopener" ` +
                      `class="mono">${esc(id.toUpperCase())}</a>${
                        e.chains.size ? ` <span class="muted">chain ${esc([...e.chains].join(', '))}</span>` : ''
                      }${
                        k === 'protein' ? ` <span class="muted">${esc([...e.names].slice(0, 2).join(', '))}</span>` : ''
                      }${
                        d3 >= 0
                          ? ` <button ` + `type="button" class="linkish" data-map3d="${d3}">Open in 3D</button>`
                          : ''
                      }`
                    );
                  })
                  .join('<br>')}${ids.length > 30 ? `<br>and ${int(ids.length - 30)} more` : ''}`
              : '<br><i>click for the PDB entries</i>') +
            `<br><span class="muted">${
              full
                ? `<a href="https://www.ebi.ac.uk/pdbe/pdbe-kb/proteins/${esc(p.acc)}" target="_blank" ` +
                  `rel="noopener">PDBe-KB ${esc(p.acc)}</a>`
                : 'PDBe-KB'
            } interface residues, retrieved when the page opens</span>`;
          const kk = it({ tip: tip(false), card: () => tip(true), a: run.a, b: run.b });
          parts.push(MK.box(XA(run.a), mid - 5, XB(run.b) - XA(run.a), 10, col, 0.85, ` data-mi="${kk}"`));
        });
        rowLabel(title, mid, row[3]);
        c.y += 20;
        key(SW.box(col, 0.85), title);
      }
    };
    Object.assign(c, { zoomed, noneIn, msg, baseLine, labelAt, uniRow, ownRow, combinedRow, pdbRows });
  }
  function draw_rows(c) {
    const {
      ownRow,
      combinedRow,
      pdbRows,
      uniRow,
      P,
      segs,
      inView,
      noneIn,
      XA,
      XB,
      span2,
      insideHtml,
      p,
      it,
      parts,
      key,
      rowLabel,
      seq,
      ctx,
      X,
      za,
      span,
      zb,
      X0,
      X1,
      markAt,
      ex,
      uni,
      msg,
      zoomed,
      baseLine,
      atMark,
      labelAt,
      resName,
      af,
      L,
    } = c;
    if (COMB_ON) combinedRow();
    // the residues another modification row of this map already shows: the marks, the context marks' rows or their lanes in the All modifications block.
    // A UniProt row whose features all lie there repeats them and is not drawn (the Rows menu still lists it); null while an
    // item list loads
    const coveredPos = () => {
      const s = new Set(atMark);
      const add = (r) => {
        const its = ownItems(p.acc, r);
        if (its == null) return false;
        its.forEach((x) => s.add(x[1]));
        return true;
      };
      let ok = true;
      CTX_IDS.forEach((cid) => {
        const rows = CTX_ROWS.filter((r) => r.context_mark === cid),
          shown = COMB_ON && M.fold ? !M.combOff.has(cid) : rows.some((r) => isOn(ownId(r)));
        if (shown) ok = add(rows[rows.length - 1]) && ok;
      });
      return ok ? s : null;
    };
    for (const id of rowOrder()) {
      if (!isOn(id) || isBackbone(id)) continue;
      if (COMB_ON && M.fold && OWN[id]?.context_mark) continue; // folded behind the combined row
      const row = ROW_OF[id];
      c.rowId = id;
      if (OWN[id]) {
        c.rowSwap = OWN[id].swap ? ownId({ id: OWN[id].swap }) : '';
        c.rowFrom = id;
        ownRow(id, OWN[id]);
        c.rowSwap = '';
      } else if (id === 'pdb') pdbRows(row);
      else if (id === 'uni_dom')
        uniRow(
          row,
          ['Domain', 'Repeat', 'Zinc finger'],
          (f) => (f.type === 'Repeat' ? P.uniRep : P.uniDom),
          () => P.uniEdge,
          (f) => f.description,
          [[P.uniDom, 'Domain (UniProt)', P.uniEdge]]
        );
      else if (id === 'regions')
        uniRow(
          row,
          ['Region', 'Motif'],
          (f) => (f.type === 'Motif' ? P.motif : P.region),
          (f) => (f.type === 'Motif' ? P.motifEdge : P.regionEdge),
          (f) => f.description,
          [[P.region, 'Region (UniProt)', P.regionEdge]],
          (f) => !/^disordered$/i.test(f.description || '')
        );
      else if (id === 'composition')
        uniRow(
          row,
          ['Compositional bias'],
          () => P.bias,
          () => P.biasEdge,
          (f) => String(f.description || '').replace(/ residues$/, '-rich'),
          [[P.bias, 'Compositional bias (UniProt)', P.biasEdge]]
        );
      else if (id.startsWith('tr:')) {
        // a track's regions, colored by class when they have one; a row is drawn only for a protein that has some
        const t = trackOf(id.slice(3)),
          mine = segs.filter((u) => u[0] === t.kind);
        if (!mine.length) continue;
        const shown = mine.filter((u) => inView(u[1], u[2]));
        if (!shown.length) {
          noneIn(row[1], row[3]);
          continue;
        }
        const what = (K.A[t.analysis] || {}).describe || '';
        shown.forEach(([, s, e, lab, , code, ref]) => {
          const a = XA(s),
            b = XB(e),
            link = refLink(ref);
          const tip = (full) =>
            `<b>${esc(t.title)} ${span2(s, e)}</b>${
              lab ? '<br>' + esc(lab) : code ? '<br>' + esc(segLabels(t)[code] || code) : ''
            }${
              ref ? `<br>${full && link ? `<a href="${esc(link)}">${esc(ref)}</a>` : esc(ref)}` : ''
            }${insideHtml(s, e, full)}<br><span ` +
            `class="muted">${esc(t.help || '')}${
              tracksVersion(t) ? ' (' + esc(tracksVersion(t)) + ')' : ''
            }${what ? '; ' + esc(what) : ''}</span>${
              full && recordLinks(t, p.acc) ? '<br>' + recordLinks(t, p.acc) : ''
            }`;
          const k = it({ tip: tip(false), card: tip(true), a: s, b: e, src: { track: t } });
          parts.push(
            `<rect x="${r1(a)}" y="${c.y}" width="${r1(Math.max(2, b - a))}" height="12" rx="3" fill="${segColour(t, code)}" data-mi="${k}"/>`
          );
        });
        const here = new Set(shown.map((u) => u[5]).filter(Boolean));
        if (t.analysis || t.colours || t.classes)
          Object.keys(segLabels(t))
            .filter((c) => here.has(c))
            .forEach((c) => key(SW.box(segColour(t, c)), segLabels(t)[c]));
        else key(SW.box(SEG_PLAIN), t.title);
        rowLabel(row[1], c.y + 6, row[3]);
        c.y += 20;
      } else if ((id === 'charge' || id === 'hydropathy') && seq) {
        const h = 34,
          mid = c.y + h / 2,
          isC = id === 'charge',
          scale = isC ? 0.5 : 3, // the charge axis is ±0.5: 95% of rolling means of the site's proteins lie inside it
          clipped = [],
          cu = isC ? P.chargeP : P.hydroP,
          cd = isC ? P.chargeN : P.hydroN;
        const sm = isC
          ? (ctx.charge ||= slide(
              [...seq].map((c) => CHARGE[c] || 0),
              5
            ))
          : (ctx.hydro ||= slide(
              [...seq].map((c) => KD[c] ?? 0),
              9
            ));
        let up = `M${r1(X(za))},${mid}`,
          dn = up;
        const step = Math.max(1, Math.floor(span / 1400));
        for (let i = za; i <= zb; i += step) {
          const c = Math.max(-scale, Math.min(scale, sm[i - 1])) / scale,
            xx = r1(X(i));
          if (isC && Math.abs(sm[i - 1]) > scale) clipped.push([xx, mid - Math.sign(c) * (h / 2)]);
          up += ` L${xx},${r1(mid - (Math.max(0, c) * h) / 2)}`;
          dn += ` L${xx},${r1(mid - (Math.min(0, c) * h) / 2)}`;
        }
        up += ` L${r1(X(zb))},${mid} Z`;
        dn += ` L${r1(X(zb))},${mid} Z`;
        parts.push(
          `<line x1="${X0}" x2="${X1}" y1="${mid}" y2="${mid}" stroke="${P.line}" stroke-width="0.6"/>` +
            `<path d="${up}" fill="${cu}" opacity="0.75"/><path d="${dn}" fill="${cd}" opacity="0.75"/>` +
            clipped.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.2" fill="${P.muted}"/>`).join('')
        );
        parts.push(
          `<text x="${X1 + 2}" y="${c.y + 8}" font-size="8.5" fill="${P.muted}">+${scale}</text><text x="${X1 + 2}" y="${c.y + h - 2}" font-size="8.5" ` +
            `fill="${P.muted}">−${scale}</text>`
        );
        rowLabel(row[1], mid, row[3]);
        c.y += h + 8;
        key(SW.split(cu, cd), isC ? 'Charge, 5-aa mean (+ / −)' : 'Hydropathy, 9-aa mean (hydrophobic / hydrophilic)');
      } else if (id === 'aromatic' && seq) {
        for (let i = za; i <= zb; i++)
          if (STK.residues.includes(seq[i - 1])) {
            const xx = r1(X(i));
            parts.push(
              `<line x1="${xx}" x2="${xx}" y1="${c.y + (seq[i - 1] === 'W' ? 0 : 2)}" y2="${c.y + 12}" stroke="${P.aro[seq[i - 1]] || P.muted}" stroke-width="1"/>`
            );
          }
        rowLabel(row[1], c.y + 6, row[3]);
        c.y += 20;
        STK.residues
          .filter((aa) => seq.slice(za - 1, zb).includes(aa))
          .forEach((aa) => key(SW.tick(P.aro[aa] || P.muted), `${STK_TITLE} ${aa}`));
      } else if (id === 'residues' && seq) {
        const res = new Set(D.residues || []);
        let plain = false;
        for (let i = za; i <= zb; i++)
          if (res.has(seq[i - 1])) {
            const xx = r1(X(i)),
              m = markAt.get(i);
            if (!m) plain = true;
            parts.push(
              `<line x1="${xx}" x2="${xx}" y1="${c.y + (m ? 0 : 3)}" y2="${c.y + (m ? 14 : 11)}" stroke="${m ? siteColour(m, ex).c : P.rtick}" stroke-width="${m ? 2 : 0.9}"/>`
            );
          }
        rowLabel(row[1], c.y + 7, row[3]);
        c.y += 20;
        if (plain) key(SW.tick(P.rtick), `Other ${W.residue.replace(/^an? /, '')} (not a ${W.mark})`);
      } else if (id === 'variants' || id === 'mutagen') {
        if (!uni) {
          msg(row[1], row[3], ctx.uniFailed ? 'UniProt did not answer' : 'Loading from UniProt…');
          continue;
        }
        const isMut = id === 'mutagen',
          allV = (uni.features || []).filter((f) => f.type === (isMut ? 'Mutagenesis' : 'Natural variant')),
          fs = allV.filter((f) => inView(...fpos(f)));
        if (!fs.length) {
          if (allV.length && zoomed) noneIn(row[1], row[3]);
          continue;
        }
        const mid = c.y + 7,
          right = { v: -1e9 },
          done = new Set(),
          ticksX = fs.map((f) => X(fpos(f)[0]));
        baseLine(mid);
        let hits = 0;
        fs.sort((a, b) => fpos(a)[0] - fpos(b)[0]).forEach((f) => {
          const [s, e] = fpos(f),
            xx = X(s),
            at = s === e && atMark.has(s);
          const alt = f.alternativeSequence
            ? `${f.alternativeSequence.originalSequence || ''}${shownOf(p.acc, s)}${(
                f.alternativeSequence.alternativeSequences || []
              ).join('/')}`
            : `${shownOf(p.acc, s)}`;
          const snp = [
            ...new Set((f.featureCrossReferences || []).filter((x) => x.database === 'dbSNP').map((x) => x.id)),
          ];
          const desc = String(f.description || '')
            .replace(/;?\s*dbSNP:rs\d+/g, '')
            .trim();
          const tip = (full) =>
            `<b>${esc(f.type)} ${esc(alt)}</b>${at ? ` · at a ${esc(W.mark)}` : ''}${desc ? '<br>' + esc(desc) : ''}${
              snp.length
                ? '<br>dbSNP ' +
                  (full
                    ? snp.map((x) => `<a href="https://www.ncbi.nlm.nih.gov/snp/${esc(x)}">${esc(x)}</a>`).join(', ')
                    : esc(snp.join(', ')))
                : ''
            }` + featureProv(p.acc, f, full);
          const k = it({ tip: tip(false), card: tip(true), a: s, b: e }),
            col = at ? P.ink : P.variant;
          if (isMut) parts.push(MK.diamond(s === e ? xx : (XA(s) + XB(e)) / 2, mid, 6, col, col, ` data-mi="${k}"`));
          else parts.push(MK.tick(xx, mid, at ? 14 : 9, col, ` data-mi="${k}"`, at ? 3 : 2));
          if (at && !done.has(s)) {
            // every change at a mark in one label, and the disease named first: "R514G/S ALS6", "R26A"
            done.add(s);
            hits++;
            const same = fs.filter((g) => fpos(g)[0] === s && fpos(g)[1] === s),
              tos = [...new Set(same.flatMap((g) => g.alternativeSequence?.alternativeSequences || []))];
            const dis = [
              ...new Set(
                same.map((g) => (/\bin ([A-Z][A-Za-z0-9-]+)/.exec(g.description || '') || [])[1]).filter(Boolean)
              ),
            ];
            const vt = `${
              f.alternativeSequence?.originalSequence || seq[s - 1] || ''
            }${shownOf(p.acc, s)}${tos.join('/')}${dis.length ? ' ' + dis[0] : ''}`;
            labelAt(xx, mid, vt, right, ticksX, row[1]);
          }
        });
        rowLabel(row[1], mid, row[3]);
        c.y += 20;
        key(
          isMut ? SW.diamond(P.variant, P.variant) : SW.tick(P.variant),
          isMut ? 'Mutagenesis (UniProt)' : 'Natural variant (UniProt)'
        );
        if (hits)
          key(isMut ? SW.diamond(P.ink, P.ink) : SW.tick(P.ink), `${isMut ? 'Mutagenesis' : 'Variant'} at a ${W.mark}`);
      } else if (id === 'uni_mark') {
        if (!uni) {
          msg(row[1], row[3], ctx.uniFailed ? 'UniProt did not answer' : 'Loading from UniProt…');
          continue;
        }
        const all = (uni.features || []).filter(ownPtm),
          fs = all.filter((f) => inView(...fpos(f)));
        if (!all.length) continue;
        if (all.every((f) => atMark.has(fpos(f)[0]))) continue; // every one is a mark of the top row
        if (!fs.length) {
          noneIn(row[1], row[3]);
          continue;
        }
        const mid = c.y + 7;
        fs.forEach((f) => {
          const [s] = fpos(f),
            at = atMark.has(s);
          const tip = (full) =>
            `<b>${esc(f.description ? K.card.uniText(f.description) : f.type)}</b> ${esc(resName(s))}${
              at
                ? ` · also a ${esc(W.mark)} in this explorer`
                : ` · <b>not</b>` + ` among the ${esc(W.marks)} of this explorer`
            }` + featureProv(p.acc, f, full);
          const k = it({ tip: tip(false), card: tip(true), a: s, b: s });
          parts.push(MK.tick(X(s), mid, 11, at ? P.ink : P.own, ` data-mi="${k}"`, 2.4));
        });
        rowLabel(row[1], mid, row[3]);
        c.y += 18;
        if (fs.some((f) => atMark.has(fpos(f)[0]))) key(SW.tick(P.ink), `In UniProt and this explorer`);
        if (fs.some((f) => !atMark.has(fpos(f)[0]))) key(SW.tick(P.own), `In UniProt only`);
      } else if (id === 'ptm') {
        if (!uni) {
          msg(row[1], row[3], ctx.uniFailed ? 'UniProt did not answer' : 'Loading from UniProt…');
          continue;
        }
        const all = (uni.features || []).filter(
          (f) =>
            ['Modified residue', 'Cross-link', 'Glycosylation', 'Lipidation'].includes(f.type) &&
            !ownPtm(f) &&
            !HIDE_PTM.has(ptmKind(f))
        );
        const fs = all.filter((f) => inView(...fpos(f)));
        if (!fs.length) {
          if (all.length && zoomed) noneIn(row[1], row[3]);
          continue;
        }
        const covered = coveredPos(),
          kinds = (D.ptm_kinds || [])
            .map((r) => r.kind)
            .filter((k, i, a) => a.indexOf(k) === i && fs.some((f) => ptmKind(f) === k));
        if (fs.some((f) => ptmKind(f) === 'Other PTM') && !kinds.includes('Other PTM')) kinds.push('Other PTM');
        // a kind whose features all lie at residues another row shows is not drawn again
        const fresh = kinds.filter((k) => !covered || fs.some((f) => ptmKind(f) === k && !covered.has(fpos(f)[0])));
        if (!fresh.length) continue;
        fresh.forEach((kind) => {
          const mid = c.y + 6;
          fs.filter((f) => ptmKind(f) === kind).forEach((f) => {
            const [s] = fpos(f),
              at = atMark.has(s);
            const tip = (full) =>
              `<b>${esc(f.description || f.type)}</b> ${esc(resName(s))}${at ? ` · at a ${esc(W.mark)}` : ''}` +
              featureProv(p.acc, f, full);
            const k = it({ tip: tip(false), card: tip(true), a: s, b: s });
            parts.push(MK.tick(X(s), mid, 11, at ? P.ink : P.ptm, ` data-mi="${k}"`, 2.4));
          });
          rowLabel(kind, mid, `${row[3]}. This row: ${kind}`);
          c.y += 17;
        });
        key(SW.tick(P.ptm), 'Other PTM (UniProt)');
        c.y += 4;
      } else if (id === 'plddt') {
        if (!af) {
          msg(
            row[1],
            row[3],
            ctx.afFailed ? 'AlphaFold DB did not answer' : ctx.afNone ? 'No model' : 'asking AlphaFold DB…'
          );
          continue;
        }
        const pl = af.plddt;
        if (!pl || pl.length !== L) {
          msg(row[1], row[3], 'The model’s sequence differs from this one: not drawn');
          continue;
        }
        let run = za;
        for (let i = za + 1; i <= zb + 1; i++) {
          if (i <= zb && afColour(pl[i - 1]) === afColour(pl[run - 1])) continue;
          parts.push(
            `<rect x="${X(run - 0.5).toFixed(2)}" y="${c.y}" width="${(X(i - 0.5) - X(run - 0.5) + 0.3).toFixed(
              2
            )}" height="10" ` + `fill="${afColour(pl[run - 1])}"/>`
          );
          run = i;
        }
        rowLabel(`${row[1]} v${af.version}`, c.y + 5, `${row[3]}. Bands: ${AF_BINS.map((b) => b[2]).join(', ')}`);
        c.y += 18;
        AF_BINS.forEach(([, c, l]) => key(SW.box(c), `pLDDT ${l}`));
      }
    }
  }
  function draw_axis(c) {
    const { parts, X0, X1, P, span, narrow, shown, za, zb, X, rowLabel, ex, ctx, inView, back, XA, XB } = c;
    // the position axis, at the foot
    c.y += 4;
    parts.push(`<line x1="${X0}" x2="${X1}" y1="${c.y}" y2="${c.y}" stroke="${P.faint}"/>`);
    const raw = span / (narrow ? 4 : 8),
      mag = Math.pow(10, Math.floor(Math.log10(Math.max(1, raw)))),
      step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) || mag * 10;
    const off = shown(1) - 1;
    for (let t = Math.ceil((za + off) / step) * step; t - off <= zb; t += step) {
      if (t - off < za) continue;
      parts.push(
        `<line x1="${r1(X(t - off))}" x2="${r1(X(t - off))}" y1="${c.y}" y2="${c.y + 4}" stroke="${P.muted}"/><text x="${r1(X(t - off))}" y="${c.y + 15}" font-size="10" ` +
          `text-anchor="middle" fill="${P.muted}">${int(t)}</text>`
      );
    }
    rowLabel(
      off ? 'aa (numbered)' : 'aa',
      c.y + 11,
      off
        ? 'Residue positions as papers number this protein (UniProt position ' +
            (off > 0 ? '+' : '−') +
            Math.abs(off) +
            ')'
        : 'Residue positions on the sequence of this explorer’s snapshot',
      true
    );
    c.y += 22;
    // a region the page was opened at (#protein/ACC/120-180): a faint band behind every row
    if (!ex && ctx.span && inView(ctx.span[0], ctx.span[1]))
      back.unshift(
        `<rect x="${r1(XA(ctx.span[0]))}" y="0" width="${r1(XB(ctx.span[1]) - XA(ctx.span[0]))}" height="${c.y}" fill="${P.accent}" opacity="0.08" ` +
          `pointer-events="none"/>`
      );
    if (!ex)
      parts.push(
        `<line id="map-cross" x1="0" x2="0" y1="0" y2="${c.y}" stroke="${P.ink}" stroke-width="0.6" ` +
          `stroke-dasharray="2 2" visibility="hidden" pointer-events="none"/><rect id="map-drag" x="0" y="0" ` +
          `width="0" height="${c.y}" fill="${P.ink}" opacity="0.08" visibility="hidden" pointer-events="none"/>`
      );
  }
  function draw_finish(c) {
    const { ex, items, drawnRows, used, back, parts, X, za, zb, Wd, X0, X1, legend, P } = c;
    if (!ex) {
      M.items = items;
      M.drawn = drawnRows;
    }
    const svg = back.join('') + parts.join('');
    return {
      svg: ex ? svg.replace(/ data-(mi|msite|mlabel|rowhelp)="[^"]*"/g, '') : svg,
      H: c.y + 4,
      X,
      za,
      zb,
      Wd,
      X0,
      X1,
      legend,
      drawn: drawnRows,
      used,
      items,
      P,
    };
  }

  // ---- on the page --------------------------------------------------------------------------------------------------
  const PANEL = [
      ['', 'Screen layout'],
      ['85', 'Single column, 85 mm'],
      ['180', 'Double column, 180 mm'],
      ['custom', 'Custom width…'],
    ],
    PRESET = new Set(['', '85', '180']),
    DPI = [300, 600, 1000];
  // a journal column: the canvas narrowed until its smallest labels (8.5 units) print at 6 pt, as the explorer's panels
  const panelUnits = (mm) => Math.round(mm / ((6 * 25.4) / 72 / 8.5));
  function controls() {
    return (
      `<div class="map-ctl${M.opts ? ' opts-open' : ''}"><label class="map-opt-item">Color ${esc(W.marks)} by <select data-map-colour>${MODES.map(
        (md) =>
          `<option value="${esc(md.id)}"${mode().id === md.id ? ' selected' : ''}${
            md.help ? ` title="${esc(md.help)}"` : ''
          }>${esc(md.label)}</option>`
      ).join('')}</select></label>` +
      `<span class="lbl map-opt-item">Labels <span class="seg">${[
        [
          'auto',
          'Auto',
          'Up to three lines of labels; neighbors too close share one (R213 +3), and none ' +
            'above 120 marks. Zoom in to separate them',
        ],
        ['all', 'All', 'Every mark its own label, on as many lines as it needs'],
        ['none', 'None', 'No labels'],
      ]
        .map(
          ([k, l, t]) =>
            `<button type="button" ` +
            `data-map-labels="${k}" aria-pressed="${M.labels === k}" title="${esc(t)}">${l}</button>`
        )
        .join('')}</span></span>` +
      (COMB_ON
        ? `<button type="button" class="btn small map-opt-item" data-map-fold aria-expanded="${!M.fold}" ` +
          `title="${esc(`The ${CTX_IDS.length} other modifications each have a row; they start folded into the All modifications block`)}">${
            M.fold ? 'Show each modification' : 'Fold into All modifications'
          }</button>`
        : '') +
      `<span class="rows-wrap map-opt-item"><button type="button" class="btn small" data-map-rows aria-expanded="${M.rowsMenu}">Rows ▾</button>${M.rowsMenu ? rowsMenu() : ''}</span>` +
      (M.zoom
        ? `<span class="map-range small" id="map-range">residues ${K.prot?.range && M.ctx?.p ? K.prot.range(M.ctx.p.acc, M.zoom[0], M.zoom[1]) : int(M.zoom[0]) + '–' + int(M.zoom[1])} of ${int(plen(M.ctx?.p))}</span><button ` +
          `type="button" class="btn small" data-map-unzoom title="Show the whole protein again (double-click the ` +
          `map, or press Esc)">${K.ACT.resetView}</button>`
        : '') +
      '</div>'
    );
  }
  // a phone: the controls above the drawing sit behind this button, in the row of the exports (CSS shows it there only)
  const optsButton = () =>
    `<button type="button" class="btn small map-opt" data-map-opts aria-expanded="${!!M.opts}">Options ${M.opts ? '▴' : '▾'}</button>`;
  // the exports' size and resolution: a menu beside the PDF, SVG and PNG buttons, not a row of the map's controls
  function exportOpts() {
    return (
      `<details class="exp-opt"><summary title="The exports' size: the screen layout, or a journal column, ` +
      `laid out again at that width">Size</summary><div class="exp-opt-body">` +
      `<label>Export size <select data-map-size>${PANEL.map(
        ([v, l]) =>
          `<option value="${v}"${(PRESET.has(String(M.size.mm)) ? String(M.size.mm) : 'custom') === v ? ' selected' : ''}>${l}</option>`
      ).join('')}</select></label>` +
      (PRESET.has(String(M.size.mm))
        ? ''
        : `<label>Width <input type="number" data-map-mm min="40" max="400" step="1" value="${esc(M.size.mm === 'custom' ? 120 : M.size.mm)}" ` +
          `style="width:4.5rem"> mm</label>`) +
      (`<label>PNG <select data-map-dpi${M.size.mm ? '' : ' disabled title="Pick a column width first"'}>${DPI.map(
        (v) => `<option value="${v}"${+M.size.dpi === v ? ' selected' : ''}>${v} dpi</option>`
      ).join('')}</select>` +
        `</label></div></details>`)
    );
  }
  function rowsMenu() {
    return (
      `<div class="rows-menu" role="menu"><p class="flabel">On the backbone</p>` +
      ROWS.filter((r) => isBackbone(r[0]))
        .map(
          (r) =>
            `<label title="${esc(r[3])}"><input ` +
            `type="checkbox" data-map-row="${r[0]}"${isOn(r[0]) ? ' checked' : ''}> ${esc(r[1])}</label>`
        )
        .join('') +
      `<p class="flabel">Rows, top to bottom</p>` +
      rowOrder()
        .filter((id) => !isBackbone(id))
        .map((id) => {
          const r = ROW_OF[id];
          return (
            `<div class="rm-row" draggable="true" data-map-drag="${esc(id)}">` +
            `<button type="button" class="rm-grip" data-map-grip="${esc(id)}" aria-label="${esc(`Move ${r[1]}: drag, or use the up and down arrow keys`)}" ` +
            `title="Drag to move, or press the up and down arrow keys">⠿</button>` +
            `<label title="${esc(r[3])}"><input type="checkbox" data-map-row="${id}"${isOn(id) ? ' checked' : ''}> ${esc(r[1])} <span class="muted">${esc(r[2])}${
              COMB_ON && M.fold && OWN[id]?.context_mark ? ', folded in All modifications' : ''
            }</span></label>` +
            `<span><button type="button" data-map-move="${id}" data-d="-1" aria-label="${esc(`Move ${r[1]} up`)}">↑</button><button ` +
            `type="button" data-map-move="${id}" data-d="1" aria-label="${esc(`Move ${r[1]} down`)}">↓</button></span></div>`
          );
        })
        .join('') +
      `<p class="rm-foot"><button type="button" class="linkish" data-map-reset-order>Reset order</button> · ` +
      `<button type="button" class="linkish" data-map-defaults>Default rows</button></p></div>`
    );
  }
  // the key under the map, drawn with the map's own marks: the color mode first, then what the rows drew
  function keyHtml(ctx, m) {
    const md = mode(),
      P = m.P;
    const open = M.keyOpen ?? false; // collapsed until opened: the color mode's entries and, by track, only the tracks on screen
    const groups = [];
    m.legend.forEach((e) => {
      let g = groups.find((x) => x.row === e.row);
      if (!g) groups.push((g = { row: e.row, items: [] }));
      g.items.push(e);
    });
    return (
      `<details class="map-key" data-map-key${open ? ' open' : ''}><summary>Key <span class="muted">· ${esc(md.label)}${
        groups.length ? `, ${groups.length} track${groups.length === 1 ? '' : 's'}` : ''
      }</span></summary>` +
      `<div class="map-legend"><b>${esc(md.label)}</b>` +
      modeLegend(ctx, false)
        .map((e) => `<span>${swatchHtml(SW.head(e.c, e.hollow), P)}${esc(e.label)}</span>`)
        .join('') +
      '</div>' +
      groups
        .map(
          (g) =>
            `<div class="map-legend lg-group"><b>${esc(g.row)}</b>${g.items
              .map((e) => `<span class="rl">${swatchHtml(e.draw, P)}${esc(e.label)}</span>`)
              .join('')}</div>`
        )
        .join('') +
      '</details>'
    );
  }
  // The reserved height is let go when the rows have had their six seconds, so the box is no taller than its drawing
  // (the key, collapsed, would otherwise sit above a blank band). Letting go moves what is under the map, so it waits
  // until nothing under the map is on screen (the map's bottom edge is below the window, or above it, where the browser
  // keeps the place), and is tried again as the page scrolls. A box whose drawing already fills it is simply released.
  function release(hold) {
    hold.t = 0;
    const el = hold.el;
    if (M.hold !== hold || !el.isConnected || !el.style.minHeight) return;
    const natural = () => {
      const keep = el.style.minHeight;
      el.style.minHeight = '';
      const h = el.offsetHeight;
      el.style.minHeight = keep;
      return h;
    };
    const safe = () => {
      const b = el.getBoundingClientRect().bottom;
      return b > innerHeight || b < 0;
    };
    const go = () => {
      if (M.hold !== hold || !el.isConnected || !el.style.minHeight) {
        removeEventListener('scroll', go);
        return true;
      }
      if (natural() >= el.offsetHeight - 1 || safe()) {
        el.style.minHeight = '';
        removeEventListener('scroll', go);
        return true;
      }
      return false;
    };
    if (!go()) addEventListener('scroll', go, { passive: true });
  }
  const observed = new WeakSet();
  const widthOf = (el) => {
    const w = el.clientWidth;
    return w > 0 && w < 700 ? Math.max(300, Math.round(w)) : 1000;
  };
  const plain = (h) =>
    String(h || '')
      .replace(/<br>/g, '. ')
      .replace(/<[^>]+>/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 240);
  // a pinned item whose card has no link of its own gets one line saying where it comes from. A row the pipeline computes
  // (a track the layers draw, a motif found in the sequence) links to its Method section; a row from the site's own
  // tables links to the page its `link` names ({gene}, {label}, {position}), when the site file gives one
  const sourceLine = (x) => {
    const s = x.src;
    if (!s) return '';
    const line = (href, text) =>
      `<br><span class="muted">Source: <a href="${esc(href)}"${
        /^https?:/.test(href) ? ' target="_blank" rel="noopener"' : ''
      }>${esc(text)}</a></span>`;
    if (s.track)
      return line(
        K.link('method', s.track.analysis && K.A[s.track.analysis] ? 'q-' + s.track.analysis : 'map-' + s.track.kind),
        `${s.track.title}, how it was made`
      );
    const r = s.own;
    if (!r) return '';
    if (r.sequence) return line(K.link('method', 'map-' + r.id), `${r.title}, how it was found`);
    if (!r.link) return '';
    const p = M.ctx?.p || {},
      enc = (v) =>
        encodeURIComponent(
          String(v ?? '')
            .split(/[;,]/)[0]
            .trim()
        );
    return line(
      r.link
        .replace('{gene}', enc(String(p.gene || p.acc || '').split(/[\s;,]+/)[0]))
        .replace('{label}', enc(s.x?.[4]))
        .replace('{position}', enc(s.x?.[1])),
      `${r.title}, at its source`
    );
  };
  // the pinned detail: the item's full text and links, until it is closed, Esc is pressed, or the same item is clicked again
  function showPin(p) {
    const pin = document.getElementById('map-pin');
    if (!pin) return;
    pin.hidden = false;
    pin.innerHTML =
      `<button type="button" class="pin-x" data-pin-close aria-label="Close the ` +
      `pinned detail">×</button>${p.html}`;
  }
  function closePin(focus) {
    const was = M.pin;
    M.pin = null;
    const pin = document.getElementById('map-pin');
    if (pin) {
      pin.hidden = true;
      pin.innerHTML = '';
    }
    if (focus && was) {
      const n = [...document.querySelectorAll('#pmap [data-mi]')].find((e) => M.items[+e.dataset.mi]?.tip === was.key);
      n?.focus?.({ preventScroll: true });
    }
  }
  function togglePin(x) {
    if (!x) return;
    if (M.pin && M.pin.key === x.tip) {
      closePin();
      return;
    }
    const card = typeof x.card === 'function' ? x.card() : x.card || x.tip;
    M.pin = { key: x.tip, acc: M.ctx?.p?.acc, html: card + (/<a [^>]*href=/.test(card) ? '' : sourceLine(x)) };
    showPin(M.pin);
    const pin = document.getElementById('map-pin'),
      r = pin?.getBoundingClientRect();
    if (r && (r.bottom > innerHeight || r.top < 0)) pin.scrollIntoView({ block: 'nearest' });
  }
  function render(el, ctx) {
    M.ctx = ctx;
    if (!el) return;
    if (PDB_ON && isOn('pdb')) loadPdbk(ctx.p.acc);
    M.d3 = [];
    const m = draw(ctx, { Wd: widthOf(el) });
    // the live rows arrive in turn and each redraw can change the height: for the first seconds on a protein the box keeps the tallest height seen
    const hold =
      M.hold && M.hold.acc === ctx.p.acc && M.hold.el === el && Date.now() < M.hold.until
        ? M.hold
        : (M.hold = { acc: ctx.p.acc, until: Date.now() + 6000, h: 0, el });
    el.style.minHeight = hold.h ? hold.h + 'px' : '';
    el.innerHTML =
      controls() +
      (`<div class="map-svg"><svg viewBox="0 0 ${m.Wd} ${m.H}" role="group" ` +
        `aria-label="Map of ${esc(ctx.p.gene || ctx.p.acc)}"${
          m.Wd < 1000 ? ` style="max-width:${m.Wd}px"` : ''
        }>${m.svg}</svg></div>`) +
      (`<p class="map-read muted" id="map-read"></p><div id="map-pin" class="map-pin" role="region" ` +
        `aria-label="Pinned detail" hidden></div>`) +
      keyHtml(ctx, m);
    // items are reachable by keyboard: one tab stop, the arrow keys move along the rows, Enter or Space pins the detail
    // (an item drawn as a visible shape under a transparent hit target has both carry its number: the topmost one is the button)
    const top = new Map();
    el.querySelectorAll('[data-mi]:not([data-msite])').forEach((n) => top.set(n.dataset.mi, n));
    [...top.values()].forEach((n, i) => {
      n.setAttribute('tabindex', i === 0 ? '0' : '-1');
      n.setAttribute('role', 'button');
      n.setAttribute('aria-label', plain(M.items[+n.dataset.mi]?.tip));
    });
    // the sites: one tab stop (the arrow keys move along them). Each head takes the area nearest to it, up to 24 px across:
    // its hit circle reaches at most half way to the nearest other head, so no head's area covers another's center.
    // Heads under 7 px apart cannot be told apart by a click: a click on any of them opens the chooser of the group.
    const sites = [...el.querySelectorAll('svg [data-msite][role=button]')];
    sites.forEach((n, i) => n.setAttribute('tabindex', i === 0 ? '0' : '-1'));
    {
      const sv = el.querySelector('svg'),
        w = sv.getBoundingClientRect().width,
        sc = w / m.Wd;
      if (sc > 0) {
        const pts = sites
          .map((n) => {
            const b = n.getBBox();
            return { n, b, x: b.x + b.width / 2, y: b.y + b.height / 2, d: 24, g: [] };
          })
          .sort((a, b) => a.x - b.x);
        pts.forEach((a, i) => {
          for (let j = i + 1; j < pts.length && (pts[j].x - a.x) * sc < 24; j++) {
            const q = pts[j];
            if (q.n.dataset.msite === a.n.dataset.msite) continue;
            const d = Math.hypot(q.x - a.x, q.y - a.y) * sc;
            a.d = Math.min(a.d, d);
            q.d = Math.min(q.d, d);
            if (d < 7) {
              a.g.push(q);
              q.g.push(a);
            }
          }
        });
        // the head and those under 7 px from it (the ones a click on it could mean), in order
        const group = (a) => [...new Set([a, ...a.g].map((q) => +q.n.dataset.msite))].sort((x, y) => x - y);
        pts.forEach((a) => {
          const grp = a.g.length ? group(a).join(',') : '';
          if (grp) a.n.setAttribute('data-mgroup', grp);
          const r = Math.min(12, a.d / 2);
          if (a.g.length || r <= (Math.max(a.b.width, a.b.height) * sc) / 2) return;
          const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
          c.setAttribute('cx', a.x);
          c.setAttribute('cy', a.y);
          c.setAttribute('r', r / sc);
          c.setAttribute('fill', 'transparent');
          c.setAttribute('data-msite', a.n.dataset.msite);
          c.setAttribute('aria-hidden', 'true');
          a.n.parentNode.insertBefore(c, a.n);
        });
      }
    }
    if (M.pin && M.pin.acc === ctx.p.acc) showPin(M.pin);
    M.geom = m;
    hold.h = Math.max(hold.h, el.offsetHeight);
    if (!hold.t) hold.t = setTimeout(() => release(hold), Math.max(0, hold.until - Date.now()) + 50);
    // laid out again when the box's width class changes (a narrow screen, a fold opened, the window resized)
    if (!observed.has(el) && window.ResizeObserver) {
      observed.add(el);
      new ResizeObserver(() => {
        if (M.geom && el.isConnected && widthOf(el) !== M.geom.Wd && M.ctx) render(el, M.ctx);
      }).observe(el);
    }
    const svg = el.querySelector('svg'),
      cross = el.querySelector('#map-cross'),
      drag = el.querySelector('#map-drag');
    const toPos = (ev) => {
      const r = svg.getBoundingClientRect(),
        x = ((ev.clientX - r.left) / r.width) * m.Wd;
      if (x < m.X0 || x > m.X1) return null;
      return Math.max(
        1,
        Math.min(ctx.p.len, Math.round(m.za - 0.5 + ((x - m.X0) / (m.X1 - m.X0)) * (m.zb - m.za + 1)))
      );
    };
    let d0 = null;
    svg.addEventListener('mousemove', (ev) => {
      const pos = toPos(ev);
      if (pos == null) {
        cross.setAttribute('visibility', 'hidden');
        return;
      }
      const x = m.X(pos).toFixed(1);
      cross.setAttribute('x1', x);
      cross.setAttribute('x2', x);
      cross.setAttribute('visibility', 'visible');
      document.getElementById('map-read').innerHTML = readout(ctx, pos);
      if (d0 != null) {
        const a = Math.min(m.X(d0), m.X(pos)),
          b = Math.max(m.X(d0), m.X(pos));
        drag.setAttribute('x', a.toFixed(1));
        drag.setAttribute('width', (b - a).toFixed(1));
        drag.setAttribute('visibility', 'visible');
      }
    });
    svg.addEventListener('mouseleave', () => {
      cross.setAttribute('visibility', 'hidden');
    });
    M.cross = (pos) => {
      if (pos == null || pos < m.za || pos > m.zb) {
        cross.setAttribute('visibility', 'hidden');
        return;
      }
      const x = m.X(pos).toFixed(1);
      cross.setAttribute('x1', x);
      cross.setAttribute('x2', x);
      cross.setAttribute('visibility', 'visible');
    };
    svg.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 || ev.target.closest('[data-mi],[data-msite],[data-comb],[data-mlabel]')) return;
      d0 = toPos(ev);
      if (d0 == null) return;
      svg.setPointerCapture(ev.pointerId);
      ev.preventDefault();
    });
    const end = (ev) => {
      if (d0 == null) return;
      const p1 = toPos(ev) ?? d0,
        a = Math.min(d0, p1),
        b = Math.max(d0, p1);
      d0 = null;
      drag.setAttribute('visibility', 'hidden');
      if (ev.type === 'pointerup' && b - a + 1 >= 8) {
        M.zoom = [a, b];
        render(el, ctx);
      }
    };
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', end);
    svg.addEventListener('pointermove', (ev) => {
      if (d0 != null) svg.dispatchEvent(new MouseEvent('mousemove', ev));
    });
    svg.addEventListener('dblclick', (ev) => {
      if (M.zoom && !ev.target.closest('[data-mi],[data-msite],[data-comb],[data-mlabel]')) {
        M.zoom = null;
        render(el, ctx);
      }
    });
  }
  // the residue under the pointer: what the map knows about it
  // a position and a stretch as the protein page numbers them (K.prot, kit-proteins.js)
  const plen = (p) => (p ? (K.prot?.length ? K.prot.length(p.acc, p.len) : p.len) : 0);
  const shownOf = (acc, q) => (K.prot?.shownPos ? K.prot.shownPos(acc, q) : q);
  const rngOf = (acc, a, b) => (K.prot?.range ? K.prot.range(acc, a, b) : `${a}–${b}`);
  function readout(ctx, pos) {
    const { rec, uni, af } = ctx,
      aa = (rec.seq || '')[pos - 1] || '';
    const out = [`<b>${esc(K.prot?.siteLabel && ctx.p ? K.prot.siteLabel(ctx.p.acc, pos) : aa + pos)}</b>`];
    const mk = rec.marks.find((m) => m[0] === pos);
    if (mk) {
      const c = siteColour(mk);
      out.push(`${esc(W.mark)}${c.label ? ': ' + esc(c.label) : ''}`);
    }
    const sm = (rec.shown || []).find((m) => m[0] === pos);
    if (sm) {
      const c = siteColour(sm);
      out.push(`${esc(K.shown?.row ? K.shown.row() : '')}${c.label ? ': ' + esc(c.label) : ''}`);
    }
    // each track's regions at the residue: domains by name, other regions by their track and class
    const at = rec.units.filter((u) => u[1] <= pos && u[2] >= pos),
      domK = kindsOf('domains');
    [
      ...new Set(at.filter((u) => domK.has(u[0])).map((u) => String(u[3]).split(' · ')[0] || trackOf(u[0]).title)),
    ].forEach((t) => out.push(esc(t)));
    at.filter((u) => !domK.has(u[0])).forEach((u) => {
      const t = trackOf(u[0]);
      out.push(
        `${esc(t.title)} ${K.prot?.range && ctx.p ? K.prot.range(ctx.p.acc, u[1], u[2]) : u[1] + '–' + u[2]}${u[5] && segLabels(t)[u[5]] ? ' (' + esc(segLabels(t)[u[5]]) + ')' : ''}`
      );
    });
    (uni?.features || [])
      .filter(
        (f) =>
          ['Region', 'Motif', 'Compositional bias'].includes(f.type) &&
          fpos(f)[0] <= pos &&
          fpos(f)[1] >= pos &&
          !/^disordered$/i.test(f.description || '')
      )
      .slice(0, 3)
      .forEach((f) =>
        out.push(`${f.type === 'Compositional bias' ? 'compositional bias: ' : ''}${esc(f.description)}`)
      );
    (uni?.features || [])
      .filter((f) => ['Modified residue', 'Cross-link'].includes(f.type) && fpos(f)[0] === pos)
      .forEach((f) => out.push(esc(f.description)));
    const vars = (uni?.features || [])
      .filter((f) => f.type === 'Natural variant' && fpos(f)[0] === pos)
      .flatMap((f) => f.alternativeSequence?.alternativeSequences || []);
    if (vars.length) out.push(`variants: ${esc(aa)}→${esc([...new Set(vars)].join(', '))}`);
    // contacts and the site's own evidence here
    const ev = [];
    OWN_ROWS.filter((r) => !r.sequence && isOn(ownId(r))).forEach((r) => {
      const its = (ownItems(ctx.p.acc, r) || []).filter((x) => x[1] <= pos && x[2] >= pos);
      const w = [...new Set(its.map((x) => (r.classes || {})[x[3]]?.label || renum(x[1], x[4]) || r.title))];
      if (w.length) ev.push(`${esc(r.title)}: ${esc(w.slice(0, 3).join('; '))}`);
    });
    const pk = PDBK[ctx.p.acc];
    if (pk?.state === 'ok')
      PDB_KEYS.forEach(([k, title]) => {
        const e = pk.at[k].get(pos);
        if (e) ev.push(`${esc(title)} (${int(e.entries.size)} entr${e.entries.size === 1 ? 'y' : 'ies'})`);
      });
    if (ev.length) out.push(`<b>here</b> ${ev.join(' · ')}`);
    const seq = rec.seq || '',
      signed = (v) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(2);
    ctx.charge ||= slide(
      [...seq].map((c) => CHARGE[c] || 0),
      5
    );
    ctx.hydro ||= slide(
      [...seq].map((c) => KD[c] ?? 0),
      9
    );
    if (seq)
      out.push(
        `charge ${signed(ctx.charge[pos - 1])} (5-aa mean)`,
        `hydropathy ${signed(ctx.hydro[pos - 1])} (9-aa mean)`
      );
    if (af?.plddt && af.plddt.length === ctx.p.len) out.push(`pLDDT ${Number(af.plddt[pos - 1]).toFixed(1)}`);
    return out.join(' · ');
  }

  // ---- the map as a figure (PDF, SVG, PNG), in light colors, at the screen layout or a journal column ------------------
  function wrapLegend(entries, x0, y0, width, P, title) {
    const fs = 10,
      lh = 16;
    let x = x0,
      y = y0,
      svg = '';
    if (title) {
      svg += `<text x="${x}" y="${r1(y + 3.5)}" font-size="${fs}" font-weight="700" fill="${P.muted}">${esc(title)}</text>`;
      x += K.tw(title, fs, 700) * SL + 10;
    }
    let row = null;
    entries.forEach((e) => {
      // the key's groups carry the name of their track (as the key under the map does)
      if (e.row && e.row !== row) {
        row = e.row;
        const tw = K.tw(row, fs, 700) * SL + 8;
        if (x > x0 && x + tw + 25 > x0 + width) {
          x = x0;
          y += lh;
        }
        svg += `<text x="${r1(x)}" y="${r1(y + 3.5)}" font-size="${fs}" font-weight="700" fill="${P.muted}">${esc(row)}</text>`;
        x += tw;
      }
      const w = 25 + K.tw(e.label, fs) * SL;
      if (x > x0 && x + w > x0 + width) {
        x = x0;
        y += lh;
      }
      svg +=
        e.draw(P, x, y) +
        `<text x="${r1(x + 25)}" y="${r1(y + 3.5)}" font-size="${fs}" fill="${P.ink}">${esc(e.label)}</text>`;
      x += w + 12;
    });
    return { svg, h: y - y0 + lh };
  }
  // the width in mm the exports print at: the size chosen in the Download menu (K.exp), else the map's own column choice
  const printMm = () => K.exp.mm() || +M.size.mm || 0,
    printDpi = () => (K.exp.mm() ? K.exp.preset().dpi || 300 : +M.size.dpi);
  // the DOIs of the references the figure rests on, or null (the site's whole list) when a row drawn declares none. A row's are
  // those the site file gives it (website.protein.map.cites, by row id: a built-in row, 'bb:<kind>' or 'tr:<kind>' for a track,
  // 'cf:<id>' for a site row) and those of the sources its drawn items name (the item's own, and its class's)
  const citedDois = (m) => {
    const dois = new Set(),
      add = (d) => d && dois.add(String(d).toLowerCase());
    for (const id of m.used) {
      if (!Array.isArray(CITES[id])) return null;
      CITES[id].forEach(add);
    }
    m.items.forEach((i) => {
      const x = i.src?.x;
      if (!x) return;
      [...String(x[7] || '').split('; '), ...(i.src.own?.classes?.[x[3]]?.sources || [])].forEach((n) =>
        add(SOURCES[n]?.doi)
      );
    });
    return dois;
  };
  function figure(ctx) {
    const mm = printMm(),
      FW = mm ? panelUnits(mm) : 1000,
      Pd = FW < 500 ? 10 : 20,
      P = pal(true),
      p = ctx.p;
    const m = draw(ctx, { ex: true, Wd: FW - 2 * Pd }),
      parts = [];
    const name = p.name && p.name !== p.gene ? `${p.name}${p.gene ? ` (${p.gene})` : ''}` : p.gene || p.acc;
    const title = `${name} protein map`;
    const ts = Math.max(11, Math.min(17, (17 * (FW - 2 * Pd)) / Math.max(1, K.tw(title, 17, 700))));
    parts.push(
      `<text x="${Pd}" y="${Pd + 12}" font-size="${r1(ts)}" font-weight="bold" fill="${P.ink}">${esc(title)}</text>`
    );
    const sub = `${p.acc} · ${int(plen(p))} aa · ${int(ctx.rec.marks.length)} ${
      ctx.rec.marks.length === 1 ? W.mark : W.marks
    }${M.zoom ? ` · showing ${K.prot?.range ? K.prot.range(p.acc, M.zoom[0], M.zoom[1]) : M.zoom[0] + '–' + M.zoom[1]}` : ''}`;
    let y = Pd + 30;
    K.wrap(sub, FW - 2 * Pd, 11).forEach((t) => {
      parts.push(`<text x="${Pd}" y="${y}" font-size="11" fill="${P.muted}">${esc(t)}</text>`);
      y += 14;
    });
    y += 4;
    parts.push(`<g transform="translate(${Pd},${y})">${m.svg}</g>`);
    y += m.H + 6;
    // the key wraps inside the width: the color mode, then what the rows drew
    const l1 = wrapLegend(
      modeLegend(ctx, true).map((e) => ({ draw: SW.head(e.c, e.hollow), label: e.label })),
      Pd,
      y + 6,
      FW - 2 * Pd,
      P,
      mode().label
    );
    parts.push(l1.svg);
    y += l1.h + 4;
    if (m.legend.length) {
      const l2 = wrapLegend(m.legend, Pd, y + 6, FW - 2 * Pd, P);
      parts.push(l2.svg);
      y += l2.h + 4;
    }
    // where each row comes from
    const src = [
      `${cap(W.marks)}: ${D.site.name}`,
      ...[
        ...new Set(
          [...TRACKS.map(tracksVersion), ...OWN_ROWS.filter((r) => isOn(ownId(r)) && !r.sequence).map(ownVersion)]
            .filter(Boolean)
            .flatMap((v) => String(v).split('; '))
        ),
      ],
      `UniProt ${p.acc}, retrieved when the page was opened`,
      ...(PDB_ON && isOn('pdb') && PDBK[p.acc]?.state === 'ok'
        ? ['PDB interfaces: PDBe-KB, retrieved when the page was opened']
        : []),
      ...(ctx.af ? [`AlphaFold ` + `DB model v${ctx.af.version}`] : []),
    ];
    const dois = citedDois(m);
    y += 6;
    K.wrap('Sources: ' + src.join('; ') + '.', FW - 2 * Pd, 9.5).forEach((t) => {
      parts.push(`<text x="${Pd}" y="${y}" font-size="9.5" ` + `fill="${P.ink}">${esc(t)}</text>`);
      y += 12.5;
    });
    y += 4;
    {
      const cs = K.creditStrip(Pd, y, FW, 10.2, 14.5, dois);
      parts.push(cs.svg);
      y = cs.y + 6;
    }
    const H = Math.ceil(y + Pd - 8);
    const desc = `${title}. ${sub}. Rows: ${m.drawn.join(', ')}. Sources: ${src.join('; ')}. ${K.creditLines(dois).join(' ')}`;
    const meta = JSON.stringify(
      K.provenance({
        figure: title,
        protein: p.acc,
        zoom: M.zoom || null,
        colour_by: mode().id,
        rows: m.drawn,
        ...(mm ? { width_mm: mm, png_dpi: printDpi() } : {}),
      })
    );
    const size = mm ? `width="${mm}mm" height="${((H * mm) / FW).toFixed(1)}mm"` : `width="${FW}" height="${H}"`;
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" ${size} viewBox="0 0 ${FW} ${H}" font-family="${K.FF.replace(/"/g, "'")}">` +
      `<title>${esc(title)}</title><desc>${esc(desc)}</desc><metadata id="ptmcontext-provenance">${esc(meta)}</metadata>` +
      `<rect width="${FW}" height="${H}" fill="#ffffff"/>${parts.join('')}</svg>`;
    return { svg, W: FW, H, title, desc, meta, ...(mm ? { mm, dpi: printDpi() } : {}) };
  }
  // the export's file name: the site, the gene, the zoom, the column width and resolution, and the date
  function fileName(kind) {
    const p = M.ctx?.p || {},
      gene = String(p.gene || p.acc || 'protein')
        .split(/[\s;,]+/)[0]
        .replace(/[^\w.-]+/g, '-'),
      mm = printMm();
    return `${D.site.id}_${gene}_map${
      M.zoom ? `_${M.zoom[0]}-${M.zoom[1]}` : ''
    }${mm && kind !== 'tsv' ? `_${mm}mm` : ''}${
      mm && kind === 'png' ? `_${printDpi()}dpi` : ''
    }_${new Date().toISOString().slice(0, 10)}`;
  }

  // ---- events ------------------------------------------------------------------------------------------------------
  const redraw = () => {
    const el = document.getElementById('pmap');
    if (el && M.ctx) render(el, M.ctx);
  };
  // a mark of the combined row turned off or on in its legend (kept for the session); focus stays on its entry
  function toggleComb(id) {
    if (M.combOff.has(id)) M.combOff.delete(id);
    else M.combOff.add(id);
    sstore.set('ptmc-map-comb-off', [...M.combOff]);
    redraw();
    [...document.querySelectorAll('#pmap [data-comb]')]
      .find((e) => e.dataset.comb === id)
      ?.focus({ preventScroll: true });
  }
  // the rows the Rows menu lists (the backbone overlays are not rows), moved one place or dropped on another row
  const listRows = () => rowOrder().filter((id) => !isBackbone(id));
  function setRows(rows, focus) {
    M.order = [...ROWS.map((r) => r[0]).filter(isBackbone), ...rows];
    saveRows();
    K.writeHash(false); // the order is in the address (rows=), so a link to the map keeps it
    redraw();
    if (focus) document.querySelector(focus)?.focus({ preventScroll: true });
  }
  function moveRow(id, d, focus) {
    const rows = listRows(),
      i = rows.indexOf(id),
      j = i + d;
    if (i < 0 || j < 0 || j >= rows.length) return;
    [rows[i], rows[j]] = [rows[j], rows[i]];
    setRows(rows, focus || `[data-map-grip="${id}"]`);
  }
  function dropRow(id, onto, after) {
    const rows = listRows().filter((x) => x !== id),
      k = rows.indexOf(onto);
    if (k < 0 || id === onto) return;
    rows.splice(k + (after ? 1 : 0), 0, id);
    setRows(rows, `[data-map-grip="${id}"]`);
  }
  document.addEventListener('keydown', (e) => {
    const g = e.target.closest?.('[data-map-grip]');
    if (!g || e.altKey || e.ctrlKey || e.metaKey) return;
    const d = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!d) return;
    e.preventDefault();
    moveRow(g.dataset.mapGrip, d);
  });
  let dragId = null;
  document.addEventListener('dragstart', (e) => {
    const r = e.target.closest?.('[data-map-drag]');
    if (!r) return;
    dragId = r.dataset.mapDrag;
    e.dataTransfer.effectAllowed = 'move';
    try {
      e.dataTransfer.setData('text/plain', dragId);
    } catch (err) {
      /* */
    }
    r.classList.add('rm-drag');
  });
  document.addEventListener('dragover', (e) => {
    const r = e.target.closest?.('[data-map-drag]');
    if (!dragId || !r) return;
    e.preventDefault();
    const b = r.getBoundingClientRect();
    document.querySelectorAll('.rm-over,.rm-over-after').forEach((x) => x.classList.remove('rm-over', 'rm-over-after'));
    r.classList.add(e.clientY > b.top + b.height / 2 ? 'rm-over-after' : 'rm-over');
  });
  document.addEventListener('drop', (e) => {
    const r = e.target.closest?.('[data-map-drag]');
    if (!dragId || !r) return;
    e.preventDefault();
    const b = r.getBoundingClientRect(),
      id = dragId;
    dragId = null;
    dropRow(id, r.dataset.mapDrag, e.clientY > b.top + b.height / 2);
  });
  document.addEventListener('dragend', () => {
    dragId = null;
    document
      .querySelectorAll('.rm-drag,.rm-over,.rm-over-after')
      .forEach((x) => x.classList.remove('rm-drag', 'rm-over', 'rm-over-after'));
  });
  // the order of the rows is part of the address, when it is not the default: #protein/TP53?rows=a,b,c
  K.paramsOut.push((p) => {
    const o = rowOrder().join(',');
    if (o !== DEFAULT_ORDER.join(',') && M.order !== DEFAULT_ORDER) p.set('rows', o);
  });
  K.paramsIn.push((p) => {
    const r = (p.get('rows') || '').split(',').filter((id) => ROW_OF[id]);
    if (r.length && r.join(',') !== M.order.join(',')) M.order = r;
  });
  const saveRows = () => {
    store.set('ptmc-map-off', [...M.off]);
    store.set('ptmc-map-order', rowOrder());
    store.set('ptmc-map-known', DEFAULT_ORDER);
  };
  if (!store.get('ptmc-map-known', null) || DEFAULT_ORDER.some((id) => !known.has(id)))
    store.set('ptmc-map-known', DEFAULT_ORDER);
  K.clicks.push(
    [
      '[data-map-labels]',
      (el) => {
        M.labels = el.dataset.mapLabels;
        store.set('ptmc-map-labels', M.labels);
        redraw();
      },
    ],
    [
      '[data-map-marks-toggle]',
      () => {
        MV_ALL.on = !MV_ALL.on;
        store.set('ptmc-map-marks-all', MV_ALL.on);
        redraw();
      },
    ],
    [
      '[data-map-swap]',
      (el) => {
        // a row swaps with another: this one off, that one on
        if (!ROW_OF[el.dataset.mapSwap]) return;
        M.off.add(el.dataset.mapSwapFrom);
        M.off.delete(el.dataset.mapSwap);
        saveRows();
        redraw();
      },
    ],
    [
      '[data-map-opts]',
      () => {
        M.opts = !M.opts;
        document.querySelectorAll('[data-map-opts]').forEach((b) => {
          b.setAttribute('aria-expanded', String(M.opts));
          b.textContent = `Options ${M.opts ? '▴' : '▾'}`;
        });
        redraw();
      },
    ],
    [
      '[data-map-fold]',
      () => {
        M.fold = !M.fold;
        sstore.set('ptmc-map-fold', M.fold);
        redraw();
      },
    ],
    ['[data-comb]', (el) => toggleComb(el.dataset.comb)],
    [
      '[data-map-rows]',
      () => {
        M.rowsMenu = !M.rowsMenu;
        redraw();
      },
    ],
    [
      '[data-map-row]',
      (el) => {
        const id = el.dataset.mapRow;
        if (el.checked) M.off.delete(id);
        else M.off.add(id);
        saveRows();
        redraw();
      },
    ],
    [
      '[data-map-move]',
      (el) =>
        moveRow(el.dataset.mapMove, +el.dataset.d, `[data-map-move="${el.dataset.mapMove}"][data-d="${el.dataset.d}"]`),
    ],
    [
      '[data-map-grip]',
      () => {
        /* a click on the handle does nothing: it is dragged or moved with the arrow keys */
      },
    ],
    [
      '[data-map-reset-order]',
      () => {
        M.order = DEFAULT_ORDER.slice();
        saveRows();
        K.writeHash(false);
        redraw();
      },
    ],
    [
      '[data-map-defaults]',
      () => {
        M.off = new Set(DEFAULT_OFF);
        M.order = DEFAULT_ORDER.slice();
        saveRows();
        K.writeHash(false);
        redraw();
      },
    ],
    [
      '[data-map-unzoom]',
      () => {
        M.zoom = null;
        redraw();
      },
    ],
    [
      '[data-map3d]',
      (el) => {
        const x = M.d3[+el.dataset.map3d];
        if (x && typeof K.show3d === 'function') K.show3d(x);
      },
    ],
    [
      '[data-mi]',
      (el) => {
        if (!el.closest('#pmap') || el.hasAttribute('data-msite')) return;
        const x = M.items[+el.dataset.mi];
        if (x?.site != null)
          K.site?.focus(M.ctx.p.acc, x.site, { from: 'map' }); // a site's glyph in the combined row: its card
        else togglePin(x);
      },
    ],
    ['[data-pin-close]', () => closePin(true)],
    ['[data-mlabel]', (el) => openLabel(el)]
  );
  document.addEventListener('change', (e) => {
    const d = e.target.dataset || {};
    if (d.mapColour != null) {
      M.colour = e.target.value;
      store.set('ptmc-map-colour', M.colour);
      redraw();
    }
    if (d.mapMm != null) {
      const v = Math.max(40, Math.min(400, Math.round(+e.target.value) || 120));
      M.size.mm = String(v);
      store.set('ptmc-map-size', M.size);
    }
    if (d.mapSize != null) {
      M.size.mm =
        e.target.value === 'custom' ? (PRESET.has(String(M.size.mm)) ? '120' : String(M.size.mm)) : e.target.value;
      store.set('ptmc-map-size', M.size);
      const box = e.target.closest('.exp-opt-body'),
        had = box?.querySelector('[data-map-mm]');
      if (box && e.target.value === 'custom' && !had) {
        e.target
          .closest('label')
          .insertAdjacentHTML(
            'afterend',
            `<label>Width <input type="number" data-map-mm min="40" max="400" step="1" value="${esc(M.size.mm)}" style="width:4.5rem"> mm</label>`
          );
      } else if (had && e.target.value !== 'custom') had.closest('label').remove();
      document.querySelectorAll('[data-map-dpi]').forEach((x) => {
        x.disabled = !M.size.mm;
        x.title = M.size.mm ? '' : 'Pick a column width first';
      });
    }
    if (d.mapDpi != null) {
      M.size.dpi = +e.target.value;
      store.set('ptmc-map-size', M.size);
    }
  });
  document.addEventListener(
    'toggle',
    (e) => {
      if (e.target.matches?.('[data-map-key]')) {
        M.keyOpen = e.target.open;
      }
    },
    true
  );
  // a theme switch redraws the map in the theme's colors
  new MutationObserver(() => redraw()).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  document.addEventListener('keydown', (e) => {
    const st = e.target.closest?.('#pmap svg [data-msite][role=button]');
    if (st && ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
      const all = [...document.querySelectorAll('#pmap svg [data-msite][role=button]')],
        j = all.indexOf(st) + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1);
      if (all[j]) {
        e.preventDefault();
        st.setAttribute('tabindex', '-1');
        all[j].setAttribute('tabindex', '0');
        all[j].focus();
      }
      return;
    }
    const cb = e.target.closest?.('#pmap [data-comb]');
    if (cb && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      toggleComb(cb.dataset.comb);
      return;
    }
    const n = e.target.closest?.('#pmap [data-mi]:not([data-msite])');
    if (n && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      togglePin(M.items[+n.dataset.mi]);
      return;
    }
    if (n && ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
      const all = [...document.querySelectorAll('#pmap [data-mi][role=button]:not([data-msite])')],
        j = all.indexOf(n) + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1);
      if (all[j]) {
        e.preventDefault();
        n.setAttribute('tabindex', '-1');
        all[j].setAttribute('tabindex', '0');
        all[j].focus();
      }
      return;
    }
    if (
      e.key !== 'Escape' ||
      e.defaultPrevented ||
      document.querySelector('dialog[open]') ||
      !document.getElementById('pmap')
    )
      return;
    if (M.rowsMenu) {
      M.rowsMenu = false;
      e.preventDefault();
      redraw();
      document.querySelector('[data-map-rows]')?.focus(); // the menu's button gets the focus back
    } else if (M.pin) {
      closePin(true);
      e.stopPropagation();
    } else if (M.zoom) {
      M.zoom = null;
      redraw();
    }
  });
  // the Method sections those links open: one for each row the pipeline computes, without a question of its own
  (K.methodParts ||= []).push(() => {
    const sec = (id, title, body) =>
      `<section id="m-map-${esc(id)}" class="qm"><h3>${esc(title)} <span class="muted ` +
      `small">protein map</span></h3>${body}</section>`;
    const rows = OWN_ROWS.filter((r) => r.sequence).map((r) =>
      sec(
        r.id,
        r.title,
        `<p>${esc(r.help || r.title)}.</p><p>Found ` +
          `in each protein’s sequence as the site file states (${esc(r.sequence.motif)}${
            r.sequence.min
              ? `, at least ${int(r.sequence.min)} within ${int(r.sequence.gap ?? 0)} residues ` + `of each other`
              : ''
          }); nothing is read from a table, and no test is run.</p>`
      )
    );
    const tracks = (D.tracks || [])
      .filter((t) => !(t.analysis && K.A[t.analysis]))
      .map((t) =>
        sec(
          t.kind,
          t.title,
          `<p>${esc(t.help || t.title)}.</p>${tracksVersion(t) ? `<p>From ${esc(tracksVersion(t))}.</p>` : ''}`
        )
      );
    return rows.concat(tracks).join('');
  });
  // ---- the one count of other modifications --------------------------------------------------------------------------
  // Every place that says how many other modifications a protein has, or how many lie near its marks, reads these two
  // functions: the map's legend, the Other modifications section, the hover and card lists, the Sites table. One window
  // (website.context_window, as the run's "Other marks nearby" column reads it), the residue itself left out, a residue
  // counted once for each kind of modification on it; a score cut-off (the entry's subset, "score ≥ 0.5") is a count of
  // its own, printed with its cut-off, never mixed into the count of every site.
  const ctxWindow = K.nearWindow; // the one window (kit-cols.js)
  // the protein's context marks, from the same items as the map's legend, or null while the map's items load:
  // [{id, label, short, pos: every position of the entry's table, high: the positions inside its score subset (null
  // without one), cut: the subset's cut-off as words, score: position -> score of the subset's items}]
  function contextMarks(acc) {
    const its = itemsOf(acc);
    if (!its) return null;
    return CTX_IDS.map((id) => {
      const rows = CTX_ROWS.filter((r) => r.context_mark === id),
        full = rows[rows.length - 1],
        at = (r) => its.filter((x) => x[0] === ROW_INDEX.indexOf(r.id)),
        score = new Map(),
        sub = rows.slice(0, -1);
      sub.forEach((r) =>
        at(r).forEach((x) => {
          const m = String(x[4] || '').match(/(-?\d*\.?\d+)\s*$/);
          if (m) score.set(x[1], m[1]);
        })
      );
      const uniq = (xs) => [...new Set(xs.map((x) => x[1]))].sort((p, q) => p - q);
      return {
        id,
        label: full.title,
        short: full.short || full.title,
        pos: uniq(at(full)),
        high: sub.length ? uniq(sub.flatMap(at)) : null,
        cut: sub.length ? String(sub[0].title || '').replace(/^[^:]*:\s*/, '') : '',
        score,
        // the evidence the count leaves out (the map row's exclude), as the count's own scope
        left: (full.from?.exclude || []).flatMap((e) => e.in || (e.equals ? [e.equals] : [])),
      };
    }).filter((c) => c.pos.length);
  }
  // the context marks within `win` residues of any of `from` (either side, a residue itself left out), by kind:
  // { win, kinds: [{id, label, short, cut, n, high, near: [{pos, dist, from}], nearHigh}], residues: distinct positions
  // near in all kinds }; dist is mark minus residue, taken to the nearest of `from`; null while the items load
  function nearMarks(acc, from, win = ctxWindow()) {
    const cm = contextMarks(acc);
    return cm ? K.nearIn(cm, from, win) : null;
  }
  // the context marks within win residues of a position, nearest first: [{mark, res, pos, dist, score}] (the hover's and card's list)
  function nearby(acc, pos, win = ctxWindow()) {
    const nm = nearMarks(acc, [pos], win);
    if (!nm) return [];
    return nm.kinds
      .flatMap((k) =>
        k.near.map((x) => ({
          mark: k.label,
          res: K.prot?.siteLabel ? K.prot.siteLabel(acc, x.pos) : String(x.pos),
          pos: x.pos,
          dist: x.dist,
          score: k.score.get(x.pos) ?? null,
        }))
      )
      .sort((a, b) => Math.abs(a.dist) - Math.abs(b.dist) || a.dist - b.dist);
  }
  // on a touch screen the first tap on a mark shows its hover, a second tap on the same mark opens its detail
  {
    let last = null,
      kind = '';
    const markOf = (t) => t.closest?.('#pmap [data-msite], #pmap [data-mi]');
    document.addEventListener(
      'pointerdown',
      (e) => {
        kind = e.pointerType;
        if (kind === 'touch' && markOf(e.target) !== last) last = null;
      },
      true
    );
    document.addEventListener(
      'click',
      (e) => {
        const n = kind === 'touch' ? markOf(e.target) : null;
        if (!n || n.hasAttribute('data-comb')) return;
        if (n === last) {
          last = null;
          return;
        }
        last = n;
        e.preventDefault();
        e.stopPropagation();
        n.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: e.clientX, clientY: e.clientY }));
      },
      true
    );
  }
  // every hover ends with the same muted line (a mark's own click opens its card instead)
  const CLICK = () => `<br><span class="muted">${coarse() ? 'Tap again' : 'Click'} for details and links</span>`;
  K.tips.push(
    [
      '[data-mi]',
      (el) => {
        const x = M.items[+el.dataset.mi];
        return x && x.tip ? x.tip + (el.hasAttribute('data-msite') || x.noclick ? '' : CLICK()) : '';
      },
    ],
    ['[data-rowhelp]', (el) => esc(el.dataset.rowhelp)]
  );
  // black or white text, whichever reads better on a color (WCAG relative luminance)
  function textOn(hex) {
    const v = String(hex).replace('#', ''),
      c = [0, 2, 4]
        .map((i) => parseInt(v.slice(i, i + 2), 16) / 255)
        .map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
    const L = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    return (L + 0.05) / 0.05 > 1.05 / (L + 0.05) ? '#111827' : '#ffffff';
  }
  // a fill that carries small text at 4.5:1 or better (WCAG AA): the color itself when black or white text passes on it,
  // else the color darkened step by step until white text does; {bg, fg}
  function readable(hex) {
    const lum = (h) => {
      const v = String(h).replace('#', '');
      const c = [0, 2, 4]
        .map((i) => parseInt(v.slice(i, i + 2), 16) / 255)
        .map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    if (!/^#?[0-9a-f]{6}$/i.test(String(hex))) return { bg: hex, fg: textOn(hex) };
    const L = lum(hex);
    if ((L + 0.05) / 0.05 >= 4.5) return { bg: hex, fg: '#111827' };
    let rgb = [0, 2, 4].map((i) =>
        parseInt(
          String(hex)
            .replace('#', '')
            .slice(i, i + 2),
          16
        )
      ),
      bg = hex;
    for (let k = 0; k < 20 && 1.05 / (lum(bg) + 0.05) < 4.5; k++) {
      rgb = rgb.map((x) => Math.round(x * 0.92));
      bg = '#' + rgb.map((x) => x.toString(16).padStart(2, '0')).join('');
    }
    return { bg, fg: '#ffffff' };
  }
  // what other modules may read: the mark's color in the mode chosen (a 3D view follows it), the modes, the figure
  // a size chosen in the Download menu replaces the map's own column choice
  K.exp.onPreset(() => {
    if (!M.size.mm) return;
    M.size.mm = '';
    store.set('ptmc-map-size', M.size);
    document.querySelectorAll('[data-map-size]').forEach((s) => {
      s.value = '';
    });
  });
  // a map label: one site opens like its dot; a merged label opens a small chooser of its sites (Escape closes it)
  const hideMapTip = () => {
    const t = document.getElementById('tip');
    if (t) t.hidden = true;
  };
  function closeChooser(back) {
    const c = document.getElementById('map-chooser');
    if (!c) return;
    const from = c._from;
    c.remove();
    if (back && from?.isConnected) from.focus();
  }
  function openLabel(el, list) {
    hideMapTip();
    closeChooser();
    const pos = (list || el.dataset.mlabel).split(',').map(Number),
      acc = M.ctx.p.acc;
    if (pos.length === 1) {
      K.site?.focus(acc, pos[0], { from: 'map' });
      return;
    }
    const nm = (q) => (K.prot?.siteLabel ? K.prot.siteLabel(acc, q) : String(q));
    const box = document.createElement('div');
    box.id = 'map-chooser';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', 'Sites at this label');
    box._from = el;
    box.innerHTML = pos
      .map(
        (q, i) =>
          `${i ? '<span class="muted"> · </span>' : ''}<a href="#" class="mono" data-chooser-site="${q}">${esc(nm(q))}</a>`
      )
      .join('');
    const r = el.getBoundingClientRect();
    box.style.cssText =
      `position:fixed;z-index:60;left:${Math.max(8, Math.min(r.left, innerWidth - 240))}px;top:${r.bottom + 4}px;` +
      'max-width:min(92vw,28rem);padding:.4rem .6rem;background:var(--bg,#fff);color:var(--ink,inherit);' +
      'border:1px solid var(--line,#999);border-radius:6px;box-shadow:0 2px 8px rgba(0,0,0,.25)';
    document.body.appendChild(box);
    box.querySelector('a')?.focus();
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('[data-chooser-site]');
    if (a) {
      e.preventDefault();
      const q = +a.dataset.chooserSite;
      closeChooser();
      K.site?.focus(M.ctx.p.acc, q, { from: 'map' });
    } else if (!e.target.closest?.('#map-chooser,[data-mlabel],[data-mgroup]')) closeChooser();
    if (e.target.closest?.('#pmap')) hideMapTip();
  });
  document.addEventListener(
    'keydown',
    (e) => {
      const lab = e.target.closest?.('[data-mlabel]');
      if (lab && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        openLabel(lab);
      } else if (e.key === 'Escape' && document.getElementById('map-chooser')) {
        e.preventDefault();
        e.stopPropagation();
        closeChooser(true);
      }
    },
    true
  );
  addEventListener('hashchange', () => {
    closeChooser();
    hideMapTip();
  });
  // the protein's domains and disordered regions as the map draws them, for a figure of its own (the interaction evidence at the
  // sites): [kind, start, end, label, source index, , reference] rows, the map's titles and colors, whether or not the map's rows are on
  const regionsOf = (rec, ex) => {
    const P = pal(ex),
      disK = kindsOf('disorder'),
      domT = [...kindsOf('domains')].map((k) => trackOf(k).title)[0],
      disT = [...disK].map((k) => trackOf(k).title)[0];
    return {
      dom: mergedDomains(rec, true),
      dis: rec.units.filter((u) => disK.has(u[0])),
      domTitle: domT || '',
      disTitle: disT || '',
      colours: { dom: P.dom, domEdge: P.domEdge, domInk: P.domInk, wave: P.muted },
      from: (u) => (D.unit_sources || [])[u[4]] || tracksVersion(trackOf(u[0])),
      title: (u) => trackOf(u[0]).title,
    };
  };
  // the stretches a protein's map draws as a box or region (the tracks' units, UniProt domains and regions, the site rows' extents),
  // [[start, end]]: what a zoomed download widens to when one holds its site
  const extents = (rec, uni, acc) => [
    ...rec.units.filter((u) => u[2] > u[1]).map((u) => [u[1], u[2]]),
    ...(uni?.features || [])
      .filter((f) => ['Domain', 'Zinc finger', 'Region'].includes(f.type))
      .map(fpos)
      .filter(([b, e]) => b > 0 && e > b),
    ...(itemsOf(acc) || []).filter((x) => x[2] > x[1]).map((x) => [x[1], x[2]]),
  ];
  K.map = {
    extents,
    regions: regionsOf,
    render,
    exportOpts,
    optsButton,
    cross: (pos) => M.cross?.(pos),
    openGroup: (el) => openLabel(el, el.dataset.mgroup), // heads too close to tell apart: the chooser
    nearby,
    nearMarks,
    ctxWindow,
    contextMarks,
    ctxIds: () => CTX_IDS.slice(),
    namedChanges,
    namedRows,
    figure,
    fileName,
    siteColour,
    attrColour,
    textOn,
    readable,
    modes: () => MODES.map((md) => ({ id: md.id, label: md.label })),
    mode: () => mode().id,
    reset: () => {
      M.zoom = null;
      M.rowsMenu = false;
      M.pin = null;
    },
    state: M,
  };
});
