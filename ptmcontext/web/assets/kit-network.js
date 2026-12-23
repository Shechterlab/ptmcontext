/* The network view (website.network): one network of the site's proteins (the selection's, when there is one), grouped
   into clusters and each cluster named by its most enriched term.
     nodes     proteins with sites; the area of a node follows the sites per 100 of the protein's own candidate residues (or their
               number, the reader's choice). By default the top N by site count;
               isolated ones are dropped.
     edges     the sources the site file lists (a scored table such as STRING physical links, curated complexes), each with
               a switch. Links inside a cluster are drawn in its colour; links between two clusters are one bundle per
               pair of clusters (width: the number of links); the single links of a protein show when it is hovered.
     clusters  Louvain communities (kit-netcore.js), by default at the resolution of the site file, or the number the
               reader asks for. A cluster smaller than the minimum goes on a shelf of small gray ones.
     labels    the term of the smallest q in the cluster (ties to the deeper term), against the network's proteins; one
               source at a time (Name clusters by). Placed outside the cluster's outline, in a short form; the hover and the
               table have the whole name.
     layout    each cluster laid out on its own links, the clusters packed apart (kit-netlayout.js, the twin of
               web/netlayout.py: the default view is laid out when the site is built, any other in the browser, in a Web
               Worker when it is large). A phone gets its own, narrower layout with numbered badges and a list.
     colour    by cluster (default) or by any "colour by" the site file lists (a share of the protein's sites, the commonest
               value among them, the abundance decile, RNA or DNA binding); the cluster outlines and names stay.
     outline   a ring on the proteins with an enzyme or reader role, one style per role, with any colour (on by default).
   The default network is precomputed (data/network.json); a selection or another option makes it again in the browser from
   data/network_full.json, both read when the view is opened. Hover a protein or a cluster to light what it is joined to;
   a click opens the protein page. The table view (cluster, term, q, proteins) is the same network without the figure. SVG,
   PNG (a slide or a 180 mm paper width) and TSV exports. A module of the site kit; without website.network (or in the
   one-file copy) it does nothing. */
(window.PTMC_MODULES ||= []).push((K) => {
  'use strict';
  const { D, W, esc, int, S } = K;
  const NC = D.network;
  if (!NC || !K.netcore || !K.netlayout) return;
  const OPT = NC.options,
    SRC = NC.sources,
    CB = NC.color_by || [],
    OUT = NC.outline || null,
    SZ = NC.size || { default: 'density', unit: 0.4 };
  const TITLE = NC.title || 'Network';
  const EG = String(D.site?.placeholders?.highlight || '').split(/[,\s]+/)[0];
  const NCOL = 8;
  const CR = OPT.cluster_range || [4, 16, 1];
  // categorical slots for the clusters, ordered so that every prefix stays distinct for deuteranopia, protanopia and tritanopia
  // (Machado 2009, severity 1, CIE76 distance between the simulated colors at least 18 in light and 14 in dark, the gray of the
  // small clusters included; the Okabe-Ito blue and sky and the Okabe-Ito hues in dark mode); clusters are also named on the figure
  // and in the table, which is the non-visual equivalent) and the grey of the small clusters
  const CAT = {
    light: K.netcore.NW_CAT_LIGHT, // kit-netcore.js holds them, for the figures that borrow them
    dark: ['#3987e5', '#e69f00', '#d55e00', '#f0e442', '#009e73', '#56b4e9', '#e0a3c4', '#b87a3d'],
  };
  // a label of a cluster or a gene that is not in focus is dimmed to this, so its text keeps at least 3:1 against the page
  // (the nodes and hulls are dimmed further; the ink and the muted gray of the counts at this opacity on white are above 3:1)
  const LABEL_DIM = '0.8';
  const OTHER = { light: K.netcore.NW_OTHER_LIGHT, dark: '#7d8c97' };
  const EX = { light: { edge: '#52606a', bundle: 0.16, wash: 0.085, intra: 0.32, ink: '#111827', muted: '#5f6f78' } };
  // the figure style guide's sequential ramp (one hue, five steps): a share is drawn in the step it falls in, 0 to 20% and so on
  const RAMP = {
    light: ['#86b6ef', '#5598e7', '#2a78d6', '#1c5cab', '#104281'],
    dark: ['#184f95', '#256abf', '#3987e5', '#6da7ec', '#9ec5f4'],
  };
  const seqStep = (v) => Math.max(0, Math.min(4, Math.floor(v * 5)));
  const seqHex = (v, mode) => RAMP[mode][seqStep(v)];
  // the abundance deciles: ten steps between the ends of that ramp (the lightest step, low, to the darkest, high), so that a
  // decile of the key and of the figure is the same colour in either mode
  const decT = (d) => Math.max(0, Math.min(1, (d - 1) / 9));
  const decVar = (d) => `color-mix(in srgb, var(--fig-seq-5) ${Math.round(decT(d) * 100)}%, var(--fig-seq-1))`;
  const decHex = (d) => mixHex(RAMP.light[0], RAMP.light[4], decT(d));
  const catVar = (k) => `var(--nw-${k + 1})`;
  // RNA, DNA and both take slots 1, 2 and 7 (blue, orange, violet): the three slots furthest apart for every vision (checked
  // with the style guide's palette validator, both modes)
  const BIND_SLOT = K.netcore.NW_BIND_SLOT;
  const slotOf = (kind, v) => (kind === 'binding' ? BIND_SLOT[v] : v);
  // ---- link types: one per source, drawn by the source's style (dashed or not, width, opacity, tint; the site file sets them) ----
  const ST = SRC.map((s) => ({ dash: false, width: 1, opacity: 1, tint: false, rank: 0, ...(s.style || {}) }));
  const OFF = SRC.map((s, i) => (s.off ? -1 : i)).filter((i) => i >= 0);
  // the source that names a link several give: the highest rank
  const typeOf = (fl) => {
    let b = -1;
    SRC.forEach((_, i) => {
      if (fl & (1 << i) && (b < 0 || ST[i].rank > ST[b].rank)) b = i;
    });
    return b;
  };
  const dashOf = (fl) => (ST[typeOf(fl)]?.dash ? ' stroke-dasharray="3 2"' : '');
  const mixHex = (a, b, t) => {
    const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const [x, y] = [p(a), p(b)];
    return (
      '#' +
      x
        .map((v, i) =>
          Math.round(v * (1 - t) + y[i] * t)
            .toString(16)
            .padStart(2, '0')
        )
        .join('')
    );
  };
  // a link's paint: the colour (tinted types are the colour darkened), width, dash and opacity (a CSS value on the page, a number in an export)
  function linkPaint(st, col, k, ex) {
    const stroke = st.tint ? (ex ? mixHex(col, EX.light.ink, 0.4) : `color-mix(in srgb, ${col} 62%, var(--ink))`) : col;
    return {
      stroke,
      width: (k * st.width).toFixed(2),
      dash: st.dash ? ' stroke-dasharray="3 2"' : '',
      op: ex ? Math.min(1, EX.light.intra * st.opacity).toFixed(2) : `min(1, calc(var(--nw-intra) * ${st.opacity}))`,
    };
  }
  // ---- state: the reader's options, kept in this browser ----------------------------------------------------------------
  const DEF = {
    score: OPT.min_score,
    top: OPT.top,
    minc: OPT.min_cluster,
    src: OFF.slice(),
    colour: 'cluster',
    label: 0,
    clusters: OPT.clusters || null,
    size: SZ.default === 'sites' ? 'sites' : 'density', // the node size: sites per 100 candidate residues, or the number of sites
    outline: !!OUT, // the ring of the enzyme and reader roles
  };
  const KEY = 'ptmc-network:' + (D.site?.id || '');
  const UI = {
    ...DEF,
    zoom: 1,
    mode: 'network',
    hi: -1,
    find: '',
    term: -1, // the term to highlight (an index in the full file's terms), -1 for none
    vz: null, // the window on the drawing: { k, fx, fy } (zoom, centre as shares of the width and height), null for all of it
    vzK: '', // the layout the window was made in (d desktop, p phone, '' for a link that does not say); set only by a link
    xf: 'fit', // what an export frames: fit (the pinned proteins), view (what is on screen), whole
    pins: [], // the accessions pinned (the address's p=, up to five)
    mv: {}, // proteins the reader moved: accession -> [dx, dy] from the layout's place, in units of the figure's scale (move=)
    add: [], // accessions added to the drawing from the whole network (add=)
    lon: [], // accessions whose name is always drawn (lshow=)
    loff: [], // accessions whose name is never drawn (lhide=)
    lsz: 'm', // the size of names: s, m or l (lsize=)
    nbWhy: '',
    refocus: '', // a selector to give focus back to after the page is drawn again
    preset: 'screen', // set at each export from the Download menu's size (K.exp), or by exportFrame's opts.preset
    claim: '',
    zc: -1,
    more: false,
    nb: false, // the view is the protein and its partners (it is too far down the list of proteins to draw them all)
    nbSet: null,
    fz: false, // the drawing is zoomed to it
    fapply: false,
    topWas: null, // the number of proteins before it had to be raised to hold the focus
  };
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    ['score', 'top', 'minc', 'src', 'colour', 'label', 'clusters', 'size', 'outline'].forEach(
      (k) => s[k] !== undefined && (UI[k] = s[k])
    );
    if (UI.size !== 'sites' && UI.size !== 'density') UI.size = DEF.size;
    UI.outline = !!OUT && UI.outline !== false;
    UI.src = (Array.isArray(UI.src) ? UI.src : []).filter((i) => Number.isInteger(i) && i >= 0 && i < SRC.length);
    if (!UI.src.length) UI.src = DEF.src.slice();
    if (!OPT.steps.includes(UI.score)) UI.score = DEF.score;
    if (!(UI.label >= 0 && UI.label < NC.labels.length)) UI.label = DEF.label;
    if (UI.clusters != null && !(UI.clusters >= CR[0] && UI.clusters <= CR[1])) UI.clusters = DEF.clusters;
    if (UI.colour !== 'cluster' && !CB.some((c) => c.id === UI.colour)) UI.colour = 'cluster';
  } catch (e) {
    /* no storage: the defaults */
  }
  const save = () => {
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify({
          score: UI.score,
          top: UI.topWas ?? UI.top,
          minc: UI.minc,
          src: UI.src,
          colour: UI.colour,
          label: UI.label,
          clusters: UI.clusters,
          size: UI.size,
          outline: UI.outline,
        })
      );
    } catch (e) {
      /* no storage */
    }
  };
  const isDefault = () =>
    !K.sel?.active() &&
    UI.score === DEF.score &&
    UI.top === DEF.top &&
    UI.colour === 'cluster' &&
    UI.label === DEF.label &&
    UI.clusters === DEF.clusters &&
    UI.size === DEF.size &&
    !UI.nb &&
    !UI.add.length &&
    UI.src.join() === DEF.src.join();
  const phoneNow = () => matchMedia('(max-width: 760px)').matches;
  const layoutKind = () => (phoneNow() ? 'p' : 'd');
  // ---- the files, read when the view first needs them ---------------------------------------------------------------------
  const FILE = { view: null, full: null };
  const wait = {};
  // the focus, noted so that it can be given back when the page is drawn again for a reason of its own (a file arrived)
  const keepFocus = () => {
    const a = document.activeElement,
      n = a?.closest?.('.nw-n'),
      c = a?.closest?.('.nw-cl');
    if (n) UI.refocus = `.nw-n[data-nn="${n.dataset.nn}"]`;
    else if (c) UI.refocus = `.nw-cl[data-nwc="${c.dataset.nwc}"]`;
  };
  const load = (k) => {
    if (FILE[k] || wait[k]) return FILE[k];
    wait[k] = fetch(NC.files[k])
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j) => {
        if (k === 'full') {
          const E = j.edges,
            e = [];
          for (let i = 0; i < E.length; i += 4) e.push([E[i], E[i + 1], E[i + 2], E[i + 3]]);
          j.nodes = j.acc.map((a, i) => [a, j.gene[i], j.sites[i]]);
          j.edges = e;
          j.byAcc = new Map(j.acc.map((a, i) => [a, i]));
        }
        FILE[k] = j;
        delete wait[k];
        if (S.view === 'network') {
          keepFocus();
          K.render();
        }
      })
      .catch((err) => {
        FILE[k] = { error: String(err.message || err) };
        if (S.view === 'network') K.render();
      });
    return null;
  };
  // sites per 100 of the protein's own candidate residues; the units a node is drawn by (the layout's radius follows their
  // square root, as it follows the sites): the number of sites, or the density times the site file's unit (netlayout twin:
  // web/network.py size_units)
  const density = (sites, cand) => (100 * sites) / Math.max(cand, sites, 1);
  const sizeUnits = (sites, cand) =>
    UI.size === 'sites' ? sites : Math.round(Math.max(0.9, SZ.unit * density(sites, cand)) * 1000) / 1000;
  // ---- the model: nodes with their cluster, edges, labels ---------------------------------------------------------------
  const maxShown = () => Math.max(OPT.max_shown || NCOL, UI.clusters || 0);
  const optNow = () => ({
    ...OPT,
    top: UI.top,
    min_score: UI.score,
    label: UI.label,
    clusters: UI.clusters,
    min_cluster: UI.minc,
  });
  let cache = { key: '', M: null };
  function model() {
    const sel = K.sel?.active();
    if (sel && !K.sel.data()) return { wait: 'marks' };
    const key = JSON.stringify([
      UI.score,
      UI.top,
      UI.src,
      UI.label,
      UI.clusters,
      UI.clusters ? UI.minc : 0,
      UI.colour === 'cluster' ? 0 : 1,
      UI.size,
      UI.nb ? UI.pins.join() : '',
      UI.add.join(),
      // what the selection holds now, not only its text: a filter's own file can arrive after the marks and change it
      sel ? [K.sel.describe(), K.sel.key?.(), K.sel.nProteins()] : '',
    ]);
    if (cache.key === key && cache.M) return cache.M;
    let M;
    if (isDefault()) {
      const v = load('view');
      if (!v) return { wait: 'network' };
      if (v.error) return { error: v.error };
      M = {
        nodes: v.nodes.map((a, i) => ({
          acc: a,
          gene: v.gene[i],
          sites: v.sites[i],
          cand: v.cand?.[i] ?? 0,
          sz: v.size ? v.size[i] : v.sites[i],
          dec: v.dec ? v.dec[i] : null,
          bd: v.bind ? v.bind[i] : null,
          rl: v.role ? v.role[i] : -1,
          c: v.comm[i],
          g: -1,
        })),
        edges: v.edges,
        labels: v.labels,
        layout: v.layout,
        nBase: v.nodes.length,
        adds: [],
      };
    } else {
      const f = load('full');
      if (!f) return { wait: 'network' };
      if (f.error) return { error: f.error };
      const pick =
        UI.nb && UI.nbSet
          ? UI.nbSet
          : sel
            ? new Set(f.acc.map((a, i) => (K.sel.protSelected(a) ? i : -1)).filter((i) => i >= 0))
            : null;
      // a selection of one to three proteins is drawn with their partners: alone, they have few links among themselves
      let seeds = 0,
        seedSet = null;
      if (!UI.nb && sel && pick && pick.size && pick.size <= 3) {
        seedSet = new Set(pick);
        seeds = pick.size;
        [...pick].forEach((g) => K.netcore.partnersOf(f, g, UI.score, UI.src).forEach((x) => pick.add(x)));
      }
      const v = K.netcore.makeView(f, UI.nb || seeds ? { ...optNow(), top: 1e9 } : optNow(), pick, UI.src);
      const dsp = (f.color || []).find((c) => c.kind === 'decile'),
        bsp = (f.color || []).find((c) => c.kind === 'binding');
      M = {
        nodes: v.nodes.map((g, i) => ({
          acc: f.acc[g],
          gene: f.gene[g],
          sites: f.sites[g],
          cand: f.cand ? f.cand[g] : 0,
          sz: sizeUnits(f.sites[g], f.cand ? f.cand[g] : 0),
          dec: dsp ? dsp.v[g] : null,
          bd: bsp ? bsp.v[g] : null,
          rl: f.outline ? f.outline.v[g] : -1,
          c: v.comm[i],
          g,
        })),
        edges: v.edges,
        labels: v.labels,
        full: f,
        picked: pick ? pick.size : null,
        seeds,
        seedIdx: seedSet ? new Set(v.nodes.map((g, i) => (seedSet.has(g) ? i : -1)).filter((i) => i >= 0)) : null,
      };
      addProteins(M, f, v);
    }
    M.deg = M.nodes.map(() => 0);
    M.adj = M.nodes.map(() => []);
    M.edges.forEach(([a, b, fl]) => {
      M.deg[a]++;
      M.deg[b]++;
      M.adj[a].push([b, fl]);
      M.adj[b].push([a, fl]);
    });
    cache = { key, M, lay: {}, pend: {} };
    return M;
  }
  // proteins added to the drawing (Find genes): each joins the cluster of its strongest neighbor among the proteins drawn and
  // brings its links to them (the same sources, score and weights as the other links); M.nBase proteins are the layout's,
  // M.adds lists [node, neighbor] for the layout to place them
  function addProteins(M, f, v) {
    M.nBase = M.nodes.length;
    M.adds = [];
    if (!UI.add.length) return;
    const at = new Map(v.nodes.map((g, i) => [g, i]));
    UI.add.forEach((acc) => {
      const g = f.byAcc.get(acc);
      if (g == null || at.has(g)) return;
      const links = K.netcore.linksTo(f, optNow(), UI.src, g, at);
      if (!links.length) return;
      const i = M.nodes.length,
        dsp = (f.color || []).find((c) => c.kind === 'decile'),
        bsp = (f.color || []).find((c) => c.kind === 'binding');
      M.nodes.push({
        acc,
        gene: f.gene[g],
        sites: f.sites[g],
        cand: f.cand ? f.cand[g] : 0,
        sz: sizeUnits(f.sites[g], f.cand ? f.cand[g] : 0),
        dec: dsp ? dsp.v[g] : null,
        bd: bsp ? bsp.v[g] : null,
        rl: f.outline ? f.outline.v[g] : -1,
        c: M.nodes[at.get(links[0][0])].c,
        g,
      });
      links.forEach(([j, fl, sc]) => M.edges.push([at.get(j), i, fl, sc]));
      M.adds.push([i, at.get(links[0][0])]);
      at.set(g, i);
    });
  }
  // clusters as drawn: the colour slot of the shown ones (the communities with the minimum number of proteins or more, in
  // order, as many as the layout takes), or grey on the shelf of small ones
  const share = (l) =>
    l.thin ? ` \u00b7 ${Math.round((100 * l.k) / l.n)}%` : l.weak ? ` \u00b7 q ${l.q.toFixed(2)}` : '';
  const unnamed = (l, c) => ((l.genes || []).length ? `Unnamed: ${l.genes.join(', ')}` : `Cluster ${c + 1}`);
  // a cluster's three best terms, the chosen one marked: "term · k of n · q"
  const topTerms = (l) => {
    const rows = (l.top || []).map(([name, k, M, q]) => ({ name, k, M, q, chosen: name === l.term }));
    if (l.term && !rows.some((r) => r.chosen)) rows.push({ name: l.term, k: l.k, M: l.M, q: l.q, chosen: true });
    return rows;
  };
  const topText = (l, n) =>
    topTerms(l)
      .map(
        (r) => `${r.chosen ? '\u2713 ' : ''}${r.name} \u00b7 ${int(r.k)} of ${int(n)} carry it \u00b7 q ${K.fq(r.q)}`
      )
      .join('\n');
  function clusters(M) {
    const shown = M.labels
        .map((l, c) => c)
        .filter((c) => M.labels[c].n >= UI.minc)
        .slice(0, maxShown()),
      rank = new Map(shown.map((c, i) => [c, i]));
    const out = M.labels.map((l, c) => {
      const r = rank.has(c) ? rank.get(c) : -1,
        sn = K.netlayout.shortName(l.term);
      return {
        c,
        n: l.n,
        other: r < 0,
        rank: r,
        slot: r < 0 ? -1 : r % NCOL,
        term: l.term,
        short: sn,
        l,
        // a cluster no term names is called "Unnamed" with its busiest proteins; a term that holds for a small share of it
        // carries that share, one that is not significant after correction carries its q
        name: (l.term ? l.term + share(l) : '') || unnamed(l, c),
        label: (sn ? sn + share(l) : '') || unnamed(l, c),
      };
    });
    return {
      list: out,
      shown,
      nShown: shown.length,
      nOther: out.filter((x) => x.other).length,
      protsOther: out.filter((x) => x.other).reduce((s, x) => s + x.n, 0),
      n: out.length,
    };
  }
  // ---- colours ---------------------------------------------------------------------------------------------------------------
  const colourSpec = (M) =>
    UI.colour === 'cluster' ? null : (M.full?.color || []).find((c) => c.id === UI.colour) || null;
  // the fill of a node: a CSS value on the page, a literal hex in an export
  function fillOf(M, CL, i, ex) {
    const nd = M.nodes[i],
      sp = colourSpec(M);
    const other = ex ? OTHER.light : 'var(--nw-other)';
    if (!sp) {
      const s = CL.list[nd.c].slot;
      return s < 0 ? other : ex ? CAT.light[s] : catVar(s);
    }
    const v = sp.v[nd.g];
    if (sp.kind === 'decile') return v == null ? other : ex ? decHex(v) : decVar(v);
    if (sp.kind === 'sequential') {
      if (v == null) return other;
      if (ex) return seqHex(v, 'light');
      return `var(--fig-seq-${seqStep(v) + 1})`;
    }
    return v < 0 || v >= NCOL ? other : ex ? CAT.light[slotOf(sp.kind, v)] : catVar(slotOf(sp.kind, v));
  }
  const clusterFill = (x, ex) =>
    x.slot < 0 ? (ex ? OTHER.light : 'var(--nw-other)') : ex ? CAT.light[x.slot] : catVar(x.slot);
  // ---- the outline: a ring outside the node, one style per role (solid, dashed, dotted; a protein of several roles has two
  // thin rings), in ink, so that it holds with any colour and without colour
  const RING = [
    { dash: '', w: 1.3 },
    { dash: '3 2', w: 1.3 },
    { dash: '0.1 2.6', w: 1.7, round: true },
  ];
  // a width on the page is a number the figure's zoom divides (the style's --sw, see .nw-sw), so that lines keep their width on
  // screen when the drawing is zoomed; an export writes it as an attribute
  const swOf = (w, ex) => (ex ? ` stroke-width="${w}"` : ` style="--sw:${w}"`);
  const ringStyle = (v, ink, w = 1, ex = false) => {
    const s = RING[Math.min(v, RING.length - 1)];
    return ` fill="none" stroke="${ink}"${swOf((s.w * w).toFixed(2), ex)}${s.dash ? ` stroke-dasharray="${s.dash}"` : ''}${s.round ? ' stroke-linecap="round"' : ''}`;
  };
  // how far outside a node the pin and hover rings lie: clear of its role ring
  const pinGap = (nd) => (!UI.outline || !OUT || nd.rl == null || nd.rl < 0 ? 2.5 : nd.rl >= RING.length ? 7 : 5.3);
  // v: the role's number in the outline's categories (-1: none); a value past the three styles is "more than one"
  function roleRing(v, x, y, r, ink, ex = false) {
    if (!UI.outline || !OUT || v == null || v < 0) return '';
    const c = `cx="${x.toFixed(1)}" cy="${y.toFixed(1)}"`,
      cl = ex ? 'nw-ring' : 'nw-ring nw-sw';
    return v >= RING.length
      ? `<circle class="${cl}" ${c} r="${(r + 2.2).toFixed(1)}"${ringStyle(0, ink, 0.7, ex)}/><circle class="${cl}" ${c} r="${(r + 4.4).toFixed(1)}"${ringStyle(0, ink, 0.7, ex)}/>`
      : `<circle class="${cl}" ${c} r="${(r + 2.6).toFixed(1)}"${ringStyle(v, ink, 1, ex)}/>`;
  }
  // ---- the layout of the model: precomputed for the default view, else made here (in a worker when large) ---------------
  const viewOf = (M) => ({
    gene: M.nodes.map((n) => n.gene),
    sites: M.nodes.map((n) => n.sz),
    comm: M.nodes.map((n) => n.c),
    edges: M.edges,
    labels: M.labels,
  });
  let lastFig = '';
  let FOC = -1; // the node of the protein the address names, when it is drawn
  // moved and added proteins and the size of names, as the layout takes them (null when the layout is the plain one)
  const LSZ = { s: 0.85, m: 1, l: 1.3 };
  function editOf(M, variant) {
    const k = K.netlayout.settings(variant).k,
      moves = [];
    M.nodes.forEach((nd, i) => {
      const m = UI.mv[nd.acc];
      if (m) moves.push([i, m[0], m[1]]);
    });
    const f = LSZ[UI.lsz] || 1;
    return M.adds?.length || moves.length || f !== 1
      ? { nb: M.nBase ?? M.nodes.length, adds: M.adds || [], moves, f: f !== 1 ? f : 0, k }
      : null;
  }
  function layoutFor(M, variant) {
    const ed = editOf(M, variant);
    if (!ed && M.layout && UI.minc === OPT.min_cluster) return M.layout[variant];
    const key = variant + '|' + UI.minc + (ed ? '|' + JSON.stringify(ed) : ''),
      hold = cache.lay,
      pend = cache.pend;
    if (hold[key]) return hold[key];
    if (pend[key]) return null;
    const view = viewOf(M);
    if (M.nodes.length > 150 && K.netlayout.inWorker) {
      pend[key] = 1;
      K.netlayout.inWorker(view, variant, UI.minc, maxShown(), ed).then((L) => {
        hold[key] = L;
        delete pend[key];
        if (S.view === 'network' && cache.lay === hold) {
          keepFocus();
          K.render();
        }
      });
      return null;
    }
    return (hold[key] = K.netlayout.layout(view, variant, UI.minc, maxShown(), ed));
  }
  // ---- the figure ---------------------------------------------------------------------------------------------------------------
  // the genes to find, with the main search's other names (aliases, entry names) read as the proteins they name
  const findIn = (text, nodes) => K.netcore.findGenes(text, nodes, K.sel?.lookup);
  // the find box is kept in the address (nf=), so a highlight can be shared and Back restores it
  const setFind = (v) => {
    UI.find = v;
    S.nf = String(v).trim().split(/\s+/).filter(Boolean).join(' ');
  };
  // the term to highlight: the drawn proteins that carry it (needs the full file, which holds each protein's terms)
  const termHits = (M) => {
    const f = M.full || fullNow();
    if (UI.term < 0 || !f || !f.terms?.[UI.term]) return null;
    const out = new Set();
    M.nodes.forEach((nd, i) => {
      const g = nd.g >= 0 ? nd.g : f.byAcc?.get(nd.acc);
      if (g != null && f.ann[g]?.includes(UI.term)) out.add(i);
    });
    return out;
  };
  const hit = (M) => {
    const a = UI.find.trim() ? findIn(UI.find, M.nodes).hits : new Set(),
      b = termHits(M);
    return b ? new Set([...a, ...b]) : a;
  };
  // the neighbours of a protein, and what a cluster is joined to: the nodes and the clusters to light
  const lightNode = (M, i) => {
    const nodes = new Set([i, ...M.adj[i].map(([j]) => j)]);
    return { nodes, clusters: new Set([...nodes].map((j) => M.nodes[j].c)) };
  };
  // the nodes of the pinned proteins that this view holds, and what they light together
  let PIN = new Set(); // node indexes of the pins in the model being drawn
  const lightPins = (M, set) => {
    const nodes = new Set(),
      clusters = new Set();
    set.forEach((i) => {
      const l = lightNode(M, i);
      l.nodes.forEach((x) => nodes.add(x));
      l.clusters.forEach((x) => clusters.add(x));
    });
    return { nodes, clusters };
  };
  const lightCluster = (M, c) => {
    const nodes = new Set();
    M.nodes.forEach((nd, i) => nd.c === c && nodes.add(i));
    const mine = [...nodes];
    mine.forEach((i) => M.adj[i].forEach(([j]) => nodes.add(j)));
    return { nodes, clusters: new Set([c]) };
  };
  // what a pin adds to the drawing: its links to other clusters in ink (dashed when only a group source holds them) and a
  // ring round it; the same in the page, in an export and (with hover) when the pointer leaves
  let OVL = { x: '', top: '' };
  function pinOverlay(M, L, pinSet, ex, mini, ink, rs = 1) {
    if (mini || !pinSet.size) return { x: '', cuts: [], top: '' };
    const f1 = (v) => v.toFixed(1),
      k = L.k,
      x = [],
      cuts = [],
      top = [];
    M.edges.forEach(([a, b, fl]) => {
      if (!(pinSet.has(a) || pinSet.has(b))) return;
      if (M.nodes[a].c === M.nodes[b].c) return;
      const w = k < 1 ? 0.7 : 1,
        line = (xy) =>
          `<line${ex ? '' : ' class="nw-sw"'} ${xy} stroke="${ink}" stroke-opacity="0.55"${swOf(w, ex)}${dashOf(fl)}/>`;
      x.push(line(`x1="${f1(L.pos[a][0])}" y1="${f1(L.pos[a][1])}" x2="${f1(L.pos[b][0])}" y2="${f1(L.pos[b][1])}"`));
      cuts.push([L.pos[a], L.pos[b], w, line]);
    });
    pinSet.forEach((i) => {
      const rr = K.netlayout.radius(M.nodes[i].sz, k * rs);
      top.push(
        `<circle${ex ? '' : ' class="nw-sw"'} cx="${f1(L.pos[i][0])}" cy="${f1(L.pos[i][1])}" r="${f1(rr + pinGap(M.nodes[i]))}" fill="none" stroke="${ink}"${swOf(1.5, ex)}/>`
      );
    });
    return { x: x.join(''), cuts, top: top.join('') };
  }
  // ---- why a link exists: its types, their scores and the complexes, for the tooltip -------------------------------------------
  // The whole-network file holds the channel scores and the complexes; the first hover on a link reads it (the tooltip then names them).
  const fullNow = () => (FILE.full && !FILE.full.error ? FILE.full : null);
  function edgeAt(F, ga, gb) {
    if (!F.eix) {
      F.eix = new Map();
      F.edges.forEach((e, i) => F.eix.set(e[0] * F.acc.length + e[1], i));
    }
    return F.eix.get(Math.min(ga, gb) * F.acc.length + Math.max(ga, gb));
  }
  function groupsOf(F, sid, ga, gb) {
    const G = F.groups?.[sid];
    if (!G) return [];
    F.gix ||= {};
    if (!F.gix[sid]) {
      const m = new Map();
      G.forEach(([, ps], k) => ps.forEach((p) => (m.get(p) || m.set(p, []).get(p)).push(k)));
      F.gix[sid] = m;
    }
    const inB = new Set(F.gix[sid].get(gb) || []);
    return (F.gix[sid].get(ga) || []).filter((k) => inB.has(k)).map((k) => G[k][0]);
  }
  const sc3 = (v) => (v / 1000).toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
  function whyText(M, a, b, fl, score) {
    const na = M.nodes[a],
      nb = M.nodes[b],
      F = fullNow(),
      ga = F?.byAcc.get(na.acc),
      gb = F?.byAcc.get(nb.acc),
      known = ga != null && gb != null,
      ei = known ? edgeAt(F, ga, gb) : undefined;
    const lines = [`${na.gene} \u2013 ${nb.gene}`];
    SRC.forEach((s, i) => {
      if (!(fl & (1 << i))) return;
      const v = ei != null ? F.extra?.[s.id]?.[ei] || 0 : 0;
      if (s.kind === 'groups') {
        const names = known ? groupsOf(F, s.id, ga, gb) : [];
        lines.push(
          `${s.label}: in the same complex${names.length ? ` (${names.slice(0, 3).join('; ')}${names.length > 3 ? `; ${names.length - 3} more` : ''})` : ''}`
        );
      } else if (s.kind === 'functional') lines.push(`${s.label}${v ? `: score ${sc3(v)}` : ''}`);
      else lines.push(`${s.label}: ${v ? `channel score ${sc3(v)}, ` : ''}combined score ${sc3(score)}`);
    });
    return lines.join('\n');
  }
  // the drawing as an SVG string: classes and data attributes carry what hovering needs; ex: literal colours and no links
  // mini: the small drawing on a protein's page ({ focus: node index }): no links, no hover state, no search or highlight
  // pins: the nodes that are pinned (the page's, or an export's own)
  // crop: { x, y, w, h } of an export that shows only part of the drawing: names that do not fit in it are left out
  // rs: nodes drawn this much larger than the layout's radius (an export at a small scale keeps its nodes legible)
  function svgOf(M, CL, L, ex, mini = null, pins = null, crop = null, rs = 1) {
    const phone = L.variant === 'phone',
      k = L.k,
      pinSet = mini ? new Set(mini.focus >= 0 ? [mini.focus] : []) : pins || PIN,
      found = mini ? new Set() : hit(M),
      lit = mini ? null : pinSet.size ? lightPins(M, pinSet) : UI.hi >= 0 ? lightCluster(M, UI.hi) : null,
      dim = (i) => (lit && !lit.nodes.has(i)) || (found.size && !found.has(i) && !ex);
    const ink = ex ? EX.light.ink : 'var(--ink)',
      muted = ex ? EX.light.muted : 'var(--muted)',
      bg = ex ? '#ffffff' : 'var(--surface)',
      edgeX = ex ? EX.light.edge : 'var(--nw-edge-x)';
    const r = (i) => K.netlayout.radius(M.nodes[i].sz, k * rs);
    const P = L.pos,
      f1 = (v) => v.toFixed(1);
    const out = [];
    const cbox = new Map();
    if (crop) {
      const grow = (c, ax, ay, bx, by) => {
        const o = cbox.get(c) || [Infinity, Infinity, -Infinity, -Infinity];
        cbox.set(c, [Math.min(o[0], ax), Math.min(o[1], ay), Math.max(o[2], bx), Math.max(o[3], by)]);
      };
      M.nodes.forEach((nd, i) => grow(nd.c, P[i][0] - r(i), P[i][1] - r(i), P[i][0] + r(i), P[i][1] + r(i)));
      L.shown.forEach((c, ci) => L.hulls[ci].forEach((q) => grow(c, q[0], q[1], q[0], q[1])));
    }
    const vis = (c) => {
      if (!crop || !lit || lit.clusters.has(c)) return true;
      const b = cbox.get(c);
      return !b || (b[0] >= crop.x && b[1] >= crop.y && b[2] <= crop.x + crop.w && b[3] <= crop.y + crop.h);
    };
    // bundles: one curve per pair of clusters with many links
    // (in an export the curve is left out under a name, so that no line runs through a text, as a converter draws the halo
    // of a text apart from the text itself)
    // (the boxes are known once every name is placed, so the curves of an export are written after the names)
    const nameBoxes = [],
      bundleSlots = [],
      linkSlots = [];
    const bundleD = (pa, q, pb, w) => {
      const at = (t) => [
          (1 - t) ** 2 * pa[0] + 2 * (1 - t) * t * q[0] + t * t * pb[0],
          (1 - t) ** 2 * pa[1] + 2 * (1 - t) * t * q[1] + t * t * pb[1],
        ],
        pad = w / 2 + 3,
        inside = (t) => {
          const [x, y] = at(t);
          return nameBoxes.some((bx) => x > bx[0] - pad && x < bx[2] + pad && y > bx[1] - pad && y < bx[3] + pad);
        };
      if (!nameBoxes.length) return `M${f1(pa[0])} ${f1(pa[1])}Q${f1(q[0])} ${f1(q[1])} ${f1(pb[0])} ${f1(pb[1])}`;
      const N = 120,
        runs = [];
      let from = null;
      for (let i = 0; i <= N; i++) {
        const free = !inside(i / N);
        if (free && from === null) from = i;
        if ((!free || i === N) && from !== null) {
          runs.push([from / N, (free ? i : i - 1) / N]);
          from = null;
        }
      }
      return runs
        .filter(([t0, t1]) => t1 > t0)
        .map(([t0, t1]) => {
          // the piece of the curve between t0 and t1, again a quadratic
          const a = at(t0),
            e = at(t1),
            dx = 2 * ((1 - t0) * (q[0] - pa[0]) + t0 * (pb[0] - q[0])),
            dy = 2 * ((1 - t0) * (q[1] - pa[1]) + t0 * (pb[1] - q[1])),
            k = (t1 - t0) / 2;
          return `M${f1(a[0])} ${f1(a[1])}Q${f1(a[0] + dx * k)} ${f1(a[1] + dy * k)} ${f1(e[0])} ${f1(e[1])}`;
        })
        .join('');
    };
    out.push('<g class="nw-bundles">');
    L.bundles.forEach((b) => {
      if (!vis(b.a) || !vis(b.b)) return;
      const [pa, q, pb] = b.p,
        w = Math.min(9, 1.2 + 0.95 * Math.sqrt(b.n)) * (phone ? 0.6 : 1);
      const path = () =>
        `<path class="${ex ? 'nw-bd' : 'nw-bd nw-sw'}" data-ba="${b.a}" data-bb="${b.b}" d="${bundleD(pa, q, pb, w)}" fill="none" stroke="${edgeX}" ` +
        `${ex ? `stroke-width="${w.toFixed(1)}" ` : ''}stroke-linecap="round" ` +
        (ex ? `stroke-opacity="${EX.light.bundle}"` : `style="--sw:${w.toFixed(1)};stroke-opacity:var(--nw-bundle)"`) +
        `${lit ? ' opacity="0.15"' : ''}/>`;
      if (ex) bundleSlots.push([out.push('') - 1, path]);
      else out.push(path());
    });
    out.push('</g><g class="nw-hulls">');
    // outlines: a flat wash in the cluster's colour, no stroke
    L.shown.forEach((c, ci) => {
      if (!vis(c)) return;
      const x = CL.list[c],
        d = 'M' + L.hulls[ci].map((p) => f1(p[0]) + ' ' + f1(p[1])).join('L') + 'Z';
      out.push(
        `<path class="${mini ? 'nw-mhl' : 'nw-hl'}"${mini ? '' : ` data-nwc="${c}"`} d="${d}" fill="${clusterFill(x, ex)}" stroke="none" ` +
          (ex ? `fill-opacity="${EX.light.wash}"` : 'style="fill-opacity:var(--nw-wash)"') +
          `${lit && !lit.clusters.has(c) ? ' opacity="0.35"' : ''}/>`
      );
    });
    out.push('</g><g class="nw-intra">');
    // links inside a cluster, in its colour (the small clusters' in grey)
    M.edges.forEach(([a, b, fl, sc]) => {
      const ca = M.nodes[a].c;
      if (ca !== M.nodes[b].c || !vis(ca)) return;
      const x = CL.list[ca],
        o = dim(a) || dim(b),
        t = typeOf(fl),
        pt = linkPaint(ST[t] || ST[0], clusterFill(x, ex), phone ? 0.5 : 0.8, ex),
        xy = `x1="${f1(P[a][0])}" y1="${f1(P[a][1])}" x2="${f1(P[b][0])}" y2="${f1(P[b][1])}"`;
      // on the page a link says why it exists (its types and scores, the complex) in a tooltip; a wider, invisible line takes the pointer
      if (!ex && !mini)
        out.push(
          `<line class="nw-ieh nw-sw" data-a="${a}" data-b="${b}" data-nwc="${ca}" ${xy} stroke="transparent" style="--sw:${phone ? 8 : 6}" pointer-events="stroke"><title>${esc(whyText(M, a, b, fl, sc))}</title></line>`
        );
      const line = (xy) =>
        `<line class="${ex ? 'nw-ie' : 'nw-ie nw-sw'}" data-a="${a}" data-b="${b}" ${xy} stroke="${pt.stroke}"${ex ? ` stroke-width="${pt.width}"` : ''}${pt.dash} ` +
        (ex
          ? `stroke-opacity="${pt.op}"`
          : `style="--sw:${pt.width};stroke-opacity:${pt.op}${o ? ';opacity:0.1' : ''}"`) +
        (ex && o ? ' opacity="0.1"' : '') +
        '/>';
      // in an export a link is cut where it passes under a name (see the bundles)
      if (ex) linkSlots.push([out.push('') - 1, P[a], P[b], pt.width, line]);
      else out.push(line(xy));
    });
    const ovl = pinOverlay(M, L, pinSet, ex, mini, ink, rs);
    if (!ex && !mini) OVL = ovl;
    // (in an export these links are cut under the names as well, once the names are placed)
    out.push(`</g><g class="nw-x">${ex ? '' : ovl.x}`);
    const pinSlot = out.length - 1;
    out.push('</g><g class="nw-nodes">');
    P.forEach((p, i) => {
      if (!vis(M.nodes[i].c)) return;
      const nd = M.nodes[i],
        ring =
          found.has(i) || pinSet.has(i)
            ? ` stroke="${ink}"${swOf(2.4, ex)}`
            : ` stroke="${bg}"${swOf(phone ? 1 : 1.4, ex)}`,
        dot =
          `<circle class="${ex ? 'nw-dot' : 'nw-dot nw-sw'}" cx="${f1(p[0])}" cy="${f1(p[1])}" r="${r(i).toFixed(1)}" fill="${fillOf(M, CL, i, ex)}"${ring}/>` +
          roleRing(nd.rl, p[0], p[1], r(i), ink, ex);
      if (ex || mini) out.push(`<g${dim(i) ? ' opacity="0.18"' : ''}>${dot}</g>`);
      else
        out.push(
          `<a href="${esc(K.link('protein', pageArg(nd.acc)))}" class="nw-n" data-nn="${i}" tabindex="-1" aria-label="${esc(nd.gene)}, ${int(nd.sites)} ${esc(W.marks)}"${dim(i) ? ' style="opacity:0.18"' : ''}>` +
            `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${Math.max(r(i) + 3, phone ? 12 : 7).toFixed(1)}" fill="transparent"/>${dot}</a>`
        );
    });
    out.push('</g><g class="nw-labels">');
    // names: text in ink with a halo, a dot in the cluster's colour beside it (the text itself is never coloured)
    const halo = (w) => `paint-order="stroke" stroke="${bg}" stroke-width="${w}" stroke-linejoin="round"`;
    // a halo behind text: the page uses paint-order; an export (which a PDF converter reads) draws the halo as a text of its own
    const text = (x, y, size, wt, fill, s, extra = '', w = 3.5) =>
      ex
        ? `<text x="${f1(x)}" y="${f1(y)}" font-size="${size}" font-weight="${wt}" fill="${bg}" stroke="${bg}" stroke-width="${w}" stroke-linejoin="round" ${extra}>${esc(s)}</text>` +
          `<text x="${f1(x)}" y="${f1(y)}" font-size="${size}" font-weight="${wt}" fill="${fill}" ${extra}>${esc(s)}</text>`
        : `<text x="${f1(x)}" y="${f1(y)}" font-size="${size}" font-weight="${wt}" fill="${fill}" ${halo(w)} ${extra}>${esc(s)}</text>`;
    const inCrop = (b) =>
      !crop || (b[0] >= crop.x && b[1] >= crop.y && b[2] <= crop.x + crop.w && b[3] <= crop.y + crop.h);
    // on the page a name keeps its size on screen when the drawing is zoomed: it is drawn in a group that the zoom shrinks about
    // the point (ox, oy) where the name meets the drawing (applyView); an export and the small drawing keep the plain text
    const lg = (ox, oy, inner) => (ex || mini ? inner : `<g class="nw-ls" data-o="${f1(ox)} ${f1(oy)}">${inner}</g>`);
    const nameIdx = (accs) => new Set(M.nodes.map((n, i) => (accs.includes(n.acc) ? i : -1)).filter((i) => i >= 0)),
      hid = mini ? new Set() : nameIdx(UI.loff),
      shw = mini ? new Set() : nameIdx(UI.lon);
    L.clabels.forEach((l) => {
      if (!inCrop(l.box) || !vis(l.c)) return;
      const x = CL.list[l.c],
        [x0, y0, x1, y1] = l.box,
        [ax, ay, bx, by] = l.leader,
        fs = L.fs,
        attrs = `class="${mini ? 'nw-mcl' : 'nw-cl'}"${mini ? '' : ` data-nwc="${l.c}"`}${ex || mini ? '' : ' tabindex="-1" role="button" aria-label="' + esc(x.name) + ', ' + int(x.n) + ' proteins"'}`;
      if (phone) {
        const cx = (x0 + x1) / 2,
          cy = (y0 + y1) / 2,
          on = ex ? '#ffffff' : 'var(--nw-on-' + (x.slot + 1) + ')';
        out.push(
          `<g ${attrs}>${lg(
            cx,
            cy,
            `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1((x1 - x0) / 2)}" fill="${clusterFill(x, ex)}" stroke="${bg}" stroke-width="1.2"/>` +
              `<text x="${f1(cx)}" y="${f1(cy + fs * 0.36)}" font-size="${fs}" font-weight="700" fill="${on}" text-anchor="middle">${esc(l.lines[0])}</text>`
          )}</g>`
        );
        return;
      }
      out.push(
        `<g ${attrs}${lit && lit.clusters.has(l.c) === false ? ` opacity="${LABEL_DIM}"` : ''}>` +
          (Math.hypot(bx - ax, by - ay) > 14
            ? `<line${ex ? '' : ' class="nw-sw"'} x1="${f1(ax)}" y1="${f1(ay)}" x2="${f1(bx)}" y2="${f1(by)}" stroke="${muted}"${swOf(0.8, ex)}/>`
            : '') +
          lg(
            bx,
            by,
            `<rect x="${f1(x0)}" y="${f1(y0)}" width="${f1(x1 - x0)}" height="${f1(y1 - y0)}" fill="transparent"/>` +
              `<circle cx="${f1(x0 + 4)}" cy="${f1(y0 + fs * 0.62)}" r="4" fill="${clusterFill(x, ex)}"/>` +
              l.lines.map((s, n) => text(x0 + 12, y0 + fs * (1 + 1.32 * n) - 2, fs, 650, ink, s)).join('') +
              text(x0 + 12, y0 + fs * (1 + 1.32 * l.lines.length) + 0.5, fs - 1.5, 450, muted, l.count, '', 3)
          ) +
          '</g>'
      );
    });
    const named = new Set(L.glabels.map((g) => g.i));
    L.glabels.forEach((g) => {
      if (!inCrop(g.box) || !vis(M.nodes[g.i].c) || hid.has(g.i)) return;
      const [x0, , x1, y1] = g.box,
        gx = g.align === 'end' ? x1 : g.align === 'start' ? x0 : (x0 + x1) / 2,
        gy = y1 - L.gfs * 0.25;
      out.push(
        lg(
          gx,
          gy,
          text(
            gx,
            gy,
            L.gfs,
            550,
            ex ? '#3b4a53' : 'var(--ink-2)',
            g.t,
            `class="nw-gl" data-gi="${g.i}" text-anchor="${g.align}"${dim(g.i) ? ` opacity="${LABEL_DIM}"` : ''}`,
            3
          )
        )
      );
    });
    // a gene that was searched for or pinned is always named, in a place that touches no other label or node
    // (the layout measures a name a little short of how a font draws it: leave room beside each)
    const taken = [
      ...L.clabels.map((l) => l.box),
      ...L.glabels.map((g) => [
        g.box[0] - (g.box[2] - g.box[0]) * 0.15,
        g.box[1],
        g.box[2] + (g.box[2] - g.box[0]) * 0.15,
        g.box[3],
      ]),
    ];
    [...new Set([...found, ...pinSet, ...shw])]
      .filter((i) => !named.has(i) && !hid.has(i))
      .forEach((i) => {
        const gfs = L.gfs + 1,
          w = M.nodes[i].gene.length * gfs * 0.7 + 3,
          h = gfs * 1.15,
          cx = P[i][0],
          cy = P[i][1],
          rr = r(i) + pinGap(M.nodes[i]) + 2, // just past the node and its rings
          dirs = [
            [1, 0],
            [-1, 0],
            [0, -1],
            [0, 1],
            [0.7, -0.7],
            [-0.7, -0.7],
            [0.7, 0.7],
            [-0.7, 0.7],
          ],
          // right, left, above, below and the diagonals; then again further out, with a line to the node
          cands = [1, 2.2, 3.6, 5.5].flatMap((sc) =>
            dirs.map(([dx, dy]) => {
              const ax = cx + dx * rr * sc,
                ay = cy + dy * rr * sc;
              return [
                dx > 0.3 ? ax : dx < -0.3 ? ax - w : ax - w / 2,
                dy > 0.3 ? ay : dy < -0.3 ? ay - h : ay - h / 2,
                dx > 0.3 ? 'start' : dx < -0.3 ? 'end' : 'middle',
                sc,
              ];
            })
          );
        const clearOfNames = (bx, by) => {
            const b = [bx, by, bx + w, by + h];
            return !taken.some((q) => !(b[2] + 3 < q[0] || q[2] + 3 < b[0] || b[3] + 3 < q[1] || q[3] + 3 < b[1]));
          },
          // the other nodes a name would lie on (the name has a halo; it may touch a node when no place is bare)
          onNodes = (bx, by) =>
            P.reduce((t, p, j) => {
              if (j === i) return t;
              const nx = Math.min(Math.max(p[0], bx), bx + w),
                ny = Math.min(Math.max(p[1], by), by + h);
              return t + ((p[0] - nx) ** 2 + (p[1] - ny) ** 2 < (r(j) - 1) ** 2 ? 1 : 0);
            }, 0);
        // right beside its own node, where no other name is, on the fewest other nodes; only when nothing fits there, further out
        // with a line to the node
        const near = cands.filter((c) => c[3] === 1 && clearOfNames(c[0], c[1])),
          ok =
            near.length > 0
              ? near.reduce((a, c) => (onNodes(c[0], c[1]) < onNodes(a[0], a[1]) ? c : a))
              : cands.find((c) => c[3] > 1 && clearOfNames(c[0], c[1]) && onNodes(c[0], c[1]) === 0) || cands[2];
        taken.push([ok[0], ok[1], ok[0] + w, ok[1] + h]);
        if (ok[3] > 1) {
          const nx = Math.min(Math.max(cx, ok[0]), ok[0] + w),
            ny = Math.min(Math.max(cy, ok[1]), ok[1] + h),
            d = Math.hypot(nx - cx, ny - cy) || 1;
          out.push(
            `<line${ex ? '' : ' class="nw-sw"'} x1="${f1(cx + ((nx - cx) / d) * r(i))}" y1="${f1(cy + ((ny - cy) / d) * r(i))}" x2="${f1(nx)}" y2="${f1(ny)}" stroke="${ink}"${swOf(phone ? 0.5 : 0.8, ex)}/>`
          );
        }
        const ax = ok[2] === 'end' ? ok[0] + w : ok[2] === 'start' ? ok[0] : ok[0] + w / 2,
          ay = ok[1] + h - gfs * 0.25;
        out.push(lg(ax, ay, text(ax, ay, gfs, 650, ink, M.nodes[i].gene, `text-anchor="${ok[2]}"`, 3)));
      });
    if (ex) {
      nameBoxes.push(...taken.filter((bx) => bx.every((v) => isFinite(v))));
      bundleSlots.forEach(([k, path]) => (out[k] = path()));
      linkSlots.push(...ovl.cuts.map((c) => [-1, ...c]));
      linkSlots.forEach(([k, pa, pb, w, line]) => {
        const cutTo = (s) => (k >= 0 ? (out[k] = s) : (out[pinSlot] += s));
        cutTo(
          K.netlayout
            .cutSegment(pa, pb, nameBoxes, w / 2 + 1.5)
            .map(([x1, y1, x2, y2]) => line(`x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}"`))
            .join('')
        );
      });
    }
    if (L.shelf && !crop)
      out.push(
        lg(
          L.shelf[0],
          L.shelf[1],
          text(
            L.shelf[0],
            L.shelf[1],
            phone ? L.fs : L.fs - 1.5,
            600,
            muted,
            phone
              ? `Smaller clusters (${int(CL.protsOther)} proteins)`
              : `Smaller clusters (${int(CL.nOther)}, ${int(CL.protsOther)} proteins, gray)`,
            '',
            3
          )
        )
      );
    out.push(`</g><g class="nw-top">${ovl.top}</g>`);
    return { svg: out.join(''), w: L.w, h: L.h };
  }
  // ---- the key and, on a phone, the list of clusters ------------------------------------------------------------------------
  // the size key: circles of 1, 10 and 40 or more sites, or of 5, 25 and 100 sites per 100 candidate residues (area follows the
  // number; the largest is the cap), bottom-aligned
  const sizeKeyOf = () => {
    const per = UI.size !== 'sites',
      vals = per ? ['5', '25', '100'] : ['1', '10', '40+'],
      lead = per ? `${W.marks} per 100 ${W.residues}` : W.marks;
    return {
      units: per ? [5, 25, 100].map((d) => SZ.unit * d) : [1, 10, 40],
      vals,
      lead,
      label: `${lead}: ${vals.join(' \u00b7 ')}`,
    };
  };
  const sizeKey = (k) => {
    const rs = sizeKeyOf().units.map((s) => K.netlayout.radius(s, k)),
      h = 2 * rs[2] + 2;
    let x = 1;
    return `<svg width="${(rs.reduce((t, r) => t + 2 * r + 5, 0) - 4).toFixed(0)}" height="${h.toFixed(0)}" aria-hidden="true">${rs
      .map((r) => {
        const c = `<circle cx="${(x + r).toFixed(1)}" cy="${(h - r - 1).toFixed(1)}" r="${r.toFixed(1)}" fill="none" stroke="var(--muted)"/>`;
        x += 2 * r + 5;
        return c;
      })
      .join('')}</svg>`;
  };
  // the number of proteins drawn, beside the line that says how many are: the cause and its remedy together
  // (a selection of one to three proteins, or a pinned protein, draws them with their partners whatever the number: no select then)
  const TOP_CHOICES = [100, 150, 200, 300, 500];
  const topSelect = () =>
    cache.M &&
    (cache.M.seeds || UI.nb || (K.sel?.active() && K.sel.nProteins() <= TOP_CHOICES[0] && UI.top >= TOP_CHOICES[0]))
      ? ''
      : `<label class="nw-inl"><span>Proteins: top</span><select data-nw="top" aria-label="Number of proteins drawn, those with most ${esc(W.marks)} first">${[
          ...new Set([...TOP_CHOICES, OPT.top, UI.top]),
        ]
          .sort((a, b) => a - b)
          .map((v) => `<option value="${v}"${v === UI.top ? ' selected' : ''}>${int(v)}</option>`)
          .join('')}</select></label>`;
  // the link types, each with a checkbox (the same switch as Links from) and a sample drawn as the links are; a link inside a cluster
  // is in the cluster's colour, the sample in the first one's
  function linkKeyHtml() {
    return `<span class="nw-kg nw-lk" role="group" aria-label="Link types"><span class="nw-sub">Links</span>${SRC.map(
      (s, i) => {
        const pt = linkPaint(ST[i], 'var(--nw-1)', 1.6, false);
        return `<label class="nw-kg nw-src"><input type="checkbox" data-nw-src="${i}"${UI.src.includes(i) ? ' checked' : ''} aria-label="Show ${esc(s.label)} links"><svg width="26" height="10" aria-hidden="true"><line x1="1" y1="5" x2="25" y2="5" stroke="${pt.stroke}" stroke-width="${pt.width}"${pt.dash} style="stroke-opacity:${pt.op}"/></svg><span>${esc(s.label)}</span></label>`;
      }
    ).join('')}</span>`;
  }
  // the outline's key entries: [category number, name] (the roles, and "more than one" when a protein has several)
  const ringCats = () => (OUT?.cats || []).map((c, v) => [v, c]);
  function keyHtml(M, CL, L, sum) {
    const sp = colourSpec(M),
      sw = (col) => `<i class="nw-sw" style="background:${col}"></i>`,
      phone = L && L.variant === 'phone';
    const bits = [
      `<span class="nw-kg">${sizeKey(phone ? 0.6 : 1)}<span>${esc(sizeKeyOf().label)}</span></span>`,
      linkKeyHtml(),
      `<span class="nw-kg"><svg width="26" height="12" aria-hidden="true"><line x1="3" y1="6" x2="23" y2="6" stroke="var(--nw-edge-x)" stroke-opacity="0.35" stroke-width="6" stroke-linecap="round"/></svg><span>Links between clusters</span></span>`,
    ];
    if (sp && sp.kind === 'decile')
      bits.push(
        `<span class="nw-kg"><span class="nw-sub">${esc(sp.name)}</span><span class="nw-sub">1 (lowest)</span><span class="nw-seq" aria-hidden="true">${Array.from({ length: sp.n || 10 }, (_, n) => `<i style="background:${decVar(n + 1)}"></i>`).join('')}</span><span class="nw-sub">${sp.n || 10} (highest)</span><span class="nw-kg">${sw('var(--nw-other)')}No value</span></span>`
      );
    else if (sp && sp.kind === 'sequential')
      bits.push(
        `<span class="nw-kg"><span class="nw-sub">${esc(sp.name)}</span><span class="nw-sub">0%</span><span class="nw-seq" aria-hidden="true">${[1, 2, 3, 4, 5].map((n) => `<i style="background:var(--fig-seq-${n})"></i>`).join('')}</span><span class="nw-sub">100%</span><span class="nw-kg">${sw('var(--nw-other)')}No value</span></span>`
      );
    else if (sp) {
      const meta = NC.color_by.find((c) => c.id === sp.id) || sp,
        cats = meta.cats || sp.cats || [];
      bits.push(
        `<span class="nw-kg"><span class="nw-sub">${esc(sp.name)}</span>${cats.map((c, n) => `<span class="nw-kg">${sw(c === 'Other' ? 'var(--nw-other)' : catVar(slotOf(sp.kind, n)))}${esc(c)}</span>`).join('')}<span class="nw-kg">${sw('var(--nw-other)')}${esc(meta.none_label || 'No value')}</span></span>`
      );
    }
    if (UI.outline && OUT)
      bits.push(
        `<span class="nw-kg"><span class="nw-sub">Outline: ${esc(OUT.name)}</span>${ringCats()
          .map(
            ([v, c]) =>
              `<span class="nw-kg"><svg width="22" height="18" aria-hidden="true"><circle cx="11" cy="9" r="3.4" fill="var(--nw-other)"/>${roleRing(v, 11, 9, 3.4, 'var(--ink)')}</svg>${esc(c)}</span>`
          )
          .join('')}</span>`
      );
    // the count line and its number box stay above the figure; the key (sizes, links, colors, outline) is one block under it
    return {
      head: `<div class="nw-head"><span class="nw-sum" role="status">${sum}</span>${topSelect()}</div>`,
      key: `<div class="nw-key" role="group" aria-label="Key">${bits.join('')}</div>`,
    };
  }
  // a phone names the clusters in a list under the figure: badge, short name, proteins; a tap lights the cluster, a second zooms
  function listHtml(CL) {
    return (
      `<ol class="nw-plist">` +
      CL.shown
        .map((c) => {
          const x = CL.list[c];
          return (
            `<li><button type="button" data-nw-row="${c}" class="${UI.hi === c ? 'on' : ''}" aria-pressed="${UI.hi === c}" title="${esc(topText(x.l, x.n))}"><span class="nw-bdg" style="background:${catVar(x.slot)};color:var(--nw-on-${x.slot + 1})">${x.rank + 1}</span>` +
            `<span class="nw-nm">${esc(x.label)}</span><span class="nw-ct">${int(x.n)}</span></button>${
              UI.hi === c && topTerms(x.l).length
                ? `<ul class="nw-top small muted">${topTerms(x.l)
                    .map(
                      (r) =>
                        `<li>${r.chosen ? '<b>\u2713 ' : ''}${esc(r.name)}${r.chosen ? '</b>' : ''} · ${int(r.k)} of ${int(x.n)} carry it · q ${esc(K.fq(r.q))}</li>`
                    )
                    .join('')}</ul>`
                : ''
            }</li>`
          );
        })
        .join('') +
      '</ol>'
    );
  }
  // ---- the table view: the figure without the figure ----------------------------------------------------------------------
  function tableHtml(M, CL) {
    const by = M.labels.map(() => []);
    M.nodes.forEach((nd, i) => by[nd.c].push(i));
    const T = termHits(M); // a term to highlight filters the table to the proteins that carry it
    const rows = CL.list
      .filter((x) => !T || by[x.c].some((i) => T.has(i)))
      .map((x) => {
        const ps = by[x.c]
          .filter((i) => !T || T.has(i))
          .slice()
          .sort((a, b) => M.nodes[b].sites - M.nodes[a].sites || (M.nodes[a].gene < M.nodes[b].gene ? -1 : 1));
        return (
          `<tr><th scope="row">${x.other ? 'Smaller cluster: ' : ''}${esc(x.name)}${x.l.q != null ? ` <span class="muted">· ${int(x.l.k)} of ${int(x.n)} carry this term</span>` : ''}${
            topTerms(x.l).length
              ? `<ul class="nw-top small muted">${topTerms(x.l)
                  .map(
                    (r) =>
                      `<li>${r.chosen ? '<b>\u2713 ' : ''}${esc(r.name)}${r.chosen ? '</b>' : ''} · ${int(r.k)} of ${int(x.n)} carry it · q ${esc(K.fq(r.q))}</li>`
                  )
                  .join('')}</ul>`
              : ''
          }</th><td class="num">${int(x.n)}</td><td class="num">${
            x.l.q != null ? esc(K.fq(x.l.q)) : '–'
          }</td><td>${esc(x.l.source != null ? NC.labels[x.l.source]?.label || '' : '')}</td><td class="nw-ps">` +
          ps
            .map(
              (i) =>
                `<a href="${esc(K.link('protein', pageArg(M.nodes[i].acc)))}">${esc(M.nodes[i].gene)}</a> <span class="muted">${int(M.nodes[i].sites)}</span>`
            )
            .join(', ') +
          '</td></tr>'
        );
      })
      .join('');
    return (
      `<div class="table-wrap"><table class="nw-table"><caption class="sr-only">Clusters of the network, each with its term and its proteins (the number after a protein is its ${esc(W.marks)})</caption>` +
      `<thead><tr><th>Cluster (term)</th><th class="num">Proteins</th><th class="num">q</th><th>Terms from</th><th>Proteins (${esc(W.marks)})</th></tr></thead><tbody>${rows}</tbody></table></div>`
    );
  }
  // ---- text, in the reader's words -----------------------------------------------------------------------------------------------
  // the name of a scored source's family (STRING physical, for its experiments and databases channels)
  const famOf = (s) => s.family || s.label;
  const sourceNames = () => [...new Set(SRC.filter((s, i) => UI.src.includes(i)).map(famOf))].join(' and ');
  function methodText() {
    const p = SRC.find((s) => s.kind === 'pairs'),
      g = SRC.filter((s) => s.kind === 'groups'),
      fx = SRC.filter((s) => s.kind === 'functional'),
      L = NC.labels[UI.label] || NC.labels[0] || {},
      lab = L.label || 'the annotation';
    const bits = [
      `Nodes: the ${int(OPT.top)} proteins with the most ${W.marks} (or the selected proteins), sized by ${UI.size === 'sites' ? `their number of ${W.marks}` : `their ${W.marks} per 100 ${W.residues} of the protein`}; proteins with no link among them are left out.`,
      p
        ? `Links: two proteins are joined when ${famOf(p)} scores them ${OPT.min_score / 1000} or more${g.length ? ` or ${g.map((x) => x.label).join(' and ')} puts them in one group (groups over ${int(g[0].max_size)} proteins are left out)` : ''}${fx.length ? `; ${fx.map((x) => x.label).join(' and ')} (dashed, faint) can be added from the key` : ''}.`
        : `Links: two proteins are joined when they share a group in ${sourceNames()}.`,
      `Clusters: Louvain communities (Blondel et al. 2008) of the links; the Clusters menu asks for a number, and communities under ${UI.minc} proteins are gray.`,
      `Names: the ${lab} term with the smallest q (hypergeometric test against ${OPT.background === 'drawn' ? 'the proteins drawn' : OPT.background === 'site' ? 'every protein the network can draw' : 'the annotated human proteome'}, Benjamini–Hochberg) among terms of ${OPT.min_term} proteins or more and at most ${Math.round(OPT.max_fraction * 100)}% of that background${L.min_depth ? `, at least ${L.min_depth} levels below the top` : ''}${L.max_size ? `, with at most ${int(L.max_size)} proteins in the whole proteome` : ''}, with at least ${OPT.min_overlap} proteins in the cluster (q is over these terms)${L.non_iea ? ', from curated annotations only' : ''}; a term names a cluster if it holds for ${Math.round(OPT.min_coverage * 100)}% of it or more; ${OPT.thin_term === 'genes' ? 'otherwise the cluster is named by its three busiest proteins' : 'otherwise the best significant term names it, written with its share of the cluster (for example "chromatin organization · 18%"), and a cluster with no significant term is named by its term of smallest p when that is below ' + OPT.weak_p + ' (written with its q), and only when there is none by "Unnamed" and its three busiest proteins'}; the figure shows a short form and the hover and table the full name.`,
    ];
    const cites = [
      ...SRC.map((s) => s.cite).filter(Boolean),
      ...[NC.labels[UI.label] || NC.labels[0]].map((l) => l?.cite).filter(Boolean),
      'Blondel et al., J Stat Mech P10008 (2008), doi:10.1088/1742-5468/2008/10/P10008',
    ];
    return { bits, cites };
  }
  const methodHtml = () => {
    const m = methodText();
    return (
      m.bits.map((t) => `<p>${esc(t)}</p>`).join('') + `<p class="muted small">${m.cites.map(esc).join(' · ')}</p>`
    );
  };
  // ---- the page -----------------------------------------------------------------------------------------------------------------
  const cap1 = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
  const sel = (id, label, opts, val) =>
    `<label class="nw-f"><span>${esc(label)}</span><select data-nw="${id}">${opts
      .map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(val) ? ' selected' : ''}>${esc(t)}</option>`)
      .join('')}</select></label>`;
  // the drawn proteins (the pinned ones when any are pinned) opened on STRING's own site, where any human protein can be added
  // and the score lowered: https://string-db.org/cgi/network?identifiers=ACC%0dACC&species=9606 (string-db.org/help/api/,
  // "Linking to the search results page"); the help states no limit, but a long address may be refused, so at most STRING_MAX
  const STRING_MAX = 300;
  function stringLink() {
    const M = cache.M;
    if (UI.mode !== 'network' || !M || M.wait || !M.nodes) return '';
    const pinned = [...pinNodes(M)],
      all = pinned.length ? pinned : M.nodes.map((n, i) => i).sort((a, b) => M.nodes[b].sites - M.nodes[a].sites),
      ids = [...new Set(all.slice(0, STRING_MAX).map((i) => String(M.nodes[i].acc).split('-')[0]))];
    if (!ids.length) return '';
    const href = `https://string-db.org/cgi/network?identifiers=${ids.join('%0d')}&species=${encodeURIComponent(String(D.partners?.species || 9606))}`,
      what = pinned.length ? 'the pinned proteins' : 'the drawn proteins';
    return `<a class="btn small" href="${esc(href)}" target="_blank" rel="noopener" title="Open ${what}${all.length > STRING_MAX ? ` (the ${STRING_MAX} with most ${esc(W.marks)}; STRING takes a limited list)` : ''} on string-db.org, where other proteins can be added and the score lowered">Open in STRING ↗</a>`;
  }
  const claimOf = (n) => (NC.claim ? String(NC.claim).replace('{n}', n) : TITLE);
  // every control by id; the site file's `controls` lists the ones in the main row, the rest are under "More options"
  const CONTROL_ORDER = [
    'clusters',
    'colour',
    'size',
    'outline',
    'find',
    'term',
    'label',
    'score',
    'minc',
    'sources',
    'claim',
  ];
  // the controls a reader uses less often are always under "More options", whatever the site file lists
  const LESS_USED = new Set(['size', 'outline']);
  const controls = (CL) => {
    const counts = [];
    // no more clusters than groups of three proteins
    const most = cache?.M?.nodes?.length ? Math.min(CR[1], Math.floor(cache.M.nodes.length / 3)) : CR[1];
    for (let v = CR[0]; v <= CR[1]; v += Math.max(1, CR[2])) if (v <= most || v === UI.clusters) counts.push([v, v]);
    const built = {
      label: () =>
        NC.labels.length > 1
          ? sel(
              'label',
              'Name clusters by',
              NC.labels.map((l, i) => [i, l.label]),
              UI.label
            )
          : '',
      clusters: () => sel('clusters', 'Clusters', [['auto', 'Auto'], ...counts], UI.clusters || 'auto'),
      colour: () => sel('colour', 'Color by', [['cluster', 'Cluster'], ...CB.map((c) => [c.id, c.name])], UI.colour),
      size: () =>
        sel(
          'size',
          'Node size',
          [
            ['density', `${cap1(W.marks)} per 100 ${W.residues}`],
            ['sites', `Number of ${W.marks}`],
          ],
          UI.size
        ),
      outline: () =>
        OUT
          ? sel(
              'outline',
              'Outline',
              [
                ['role', OUT.name],
                ['none', 'None'],
              ],
              UI.outline ? 'role' : 'none'
            )
          : '',
      score: () =>
        SRC.some((s) => s.kind === 'pairs')
          ? sel(
              'score',
              `${famOf(SRC.find((s) => s.kind === 'pairs'))}, score`,
              OPT.steps.map((v) => [v, `${v / 1000} or more`]),
              UI.score
            )
          : '',
      minc: () =>
        sel(
          'minc',
          'Smallest cluster',
          [...new Set([3, 5, 8, 10, 15, OPT.min_cluster])].sort((a, b) => a - b).map((v) => [v, v]),
          UI.minc
        ),
      find: () =>
        `<div class="nw-f nw-find" data-nw-find><span>Find genes</span><textarea name="g" rows="1" spellcheck="false" placeholder="${esc(EG ? 'e.g. ' + EG + ', or a list' : 'Gene symbols or accessions')}" aria-label="Genes to highlight: symbols or accessions, separated by commas, spaces or line breaks">${esc(UI.find)}</textarea></div>`,
      term: () => {
        const f = fullNow(),
          M0 = cache?.M,
          seen = new Set();
        if (f && M0)
          M0.nodes.forEach((nd) => (f.ann[nd.g >= 0 ? nd.g : f.byAcc?.get(nd.acc)] || []).forEach((t) => seen.add(t)));
        const names = [...seen].map((t) => f.terms[t][0]).sort();
        return (
          `<div class="nw-f nw-term" data-nw-term><span>Highlight a term</span><input type="text" list="nw-term-list" name="t" autocomplete="off" spellcheck="false" ` +
          `value="${esc(UI.term >= 0 && f?.terms?.[UI.term] ? f.terms[UI.term][0] : '')}" placeholder="e.g. a ${esc((NC.labels[0] || {}).label || 'term')}" aria-label="Term to highlight: the ${esc((NC.labels[0] || {}).label || 'annotation')} terms of the proteins drawn">` +
          `<datalist id="nw-term-list">${names.map((n) => `<option value="${esc(n)}">`).join('')}</datalist></div>`
        );
      },
      sources: () =>
        `<fieldset class="nw-f nw-srcs"><legend>Links from</legend>${SRC.map(
          (s, i) =>
            `<label class="nw-kg nw-src"><input type="checkbox" data-nw-src="${i}"${UI.src.includes(i) ? ' checked' : ''} aria-label="Use ${esc(s.label)}"><span>${esc(s.label)}${s.kind === 'pairs' ? ` (score ${UI.score / 1000} or more)` : ''}</span></label>`
        ).join('')}</fieldset>`,
      claim: () =>
        `<label class="nw-f nw-claim"><span>Export title</span><input type="text" data-nw-claim value="${esc(UI.claim)}" placeholder="${esc(claimOf(CL ? CL.nShown : 'N'))}" aria-label="Title of the exported figure"></label>`,
    };
    const want = new Set([
        ...(NC.controls || ['clusters', 'colour', 'find']),
        ...(NC.controls?.includes('find') || !NC.controls ? ['term'] : []),
      ]),
      phone = phoneNow(),
      main = phone ? [] : CONTROL_ORDER.filter((id) => want.has(id) && !LESS_USED.has(id)),
      rest = CONTROL_ORDER.filter((id) => !main.includes(id));
    const html = (ids) => ids.map((id) => built[id]()).join('');
    // the size of names and what the download frames: under "More options" with the other less-used controls (zoom is on the figure)
    const extra =
      (UI.mode === 'network'
        ? sel(
            'lsz',
            'Name size',
            [
              ['s', 'Small'],
              ['m', 'Medium'],
              ['l', 'Large'],
            ],
            UI.lsz
          )
        : '') +
      `<label class="nw-inl nw-xf"><span>Export</span><select data-nw="xf" aria-label="What the download frames"><option value="fit"${UI.xf === 'fit' ? ' selected' : ''}>Fit pinned</option><option value="view"${UI.xf === 'view' ? ' selected' : ''}>What you see</option><option value="whole"${UI.xf === 'whole' ? ' selected' : ''}>Whole network</option></select></label>` +
      stringLink();
    const dl = K.expBar(['svg', 'png', 'pdf', 'tsv'], 'nwexp', 'the network').replace(
      '<div class="xm-items" role="menu">',
      '$&<button type="button" class="exp-btn xm-item" role="menuitem" data-nw-copy title="Copy a link that opens this network with these settings">Copy link</button>'
    );
    return (
      `<div class="nw-bar nw-row" role="group" aria-label="Network options">${html(main)}` +
      `<div class="nw-btns"><button type="button" class="btn small" data-nw-view="${UI.mode === 'network' ? 'table' : 'network'}">${UI.mode === 'network' ? 'Table view' : 'Network view'}</button>` +
      (UI.mode === 'network'
        ? `<button type="button" class="btn small" data-nw-vreset title="Show the whole drawing">${K.ACT.resetView}</button>`
        : '') +
      `${dl}</div></div>` +
      `<details class="nw-more"${UI.more ? ' open' : ''}><summary>More options</summary><div class="nw-bar" role="group" aria-label="More network options">${html(rest)}${extra}<button type="button" class="btn small" data-nw-reset>Reset all settings</button></div></details>`
    );
  };
  // zoom in, zoom out and fit, on the figure itself (a corner overlay; the keys and labels are those of any button)
  const zoomButtons = () =>
    `<div class="nw-zoom" role="group" aria-label="Zoom"><button type="button" class="btn small" data-nw-zoom="1" aria-label="Zoom in" title="Zoom in (Ctrl or Cmd and the wheel; pinch on a touch screen; drag to move)">+</button>` +
    `<button type="button" class="btn small" data-nw-zoom="-1" aria-label="Zoom out" title="Zoom out (Ctrl or Cmd and the wheel; pinch on a touch screen; drag to move)">−</button>` +
    `<button type="button" class="btn small" data-nw-fitpin aria-label="${UI.pins.length ? 'Fit the pinned proteins' : 'Fit the whole drawing'}" title="${UI.pins.length ? 'Zoom to the pinned proteins and the clusters they touch' : 'Show the whole drawing'}">Fit</button></div>`;
  let curL = null;
  function figureBox(M, CL) {
    const variant = phoneNow() ? 'phone' : 'desktop',
      L = layoutFor(M, variant);
    if (!L) curL = null;
    if (!L)
      return lastFig
        ? `<div class="nw-fig nw-stale" aria-busy="true">${lastFig}</div><p class="muted" role="status">Laying out the network…</p>`
        : '<p class="muted" role="status">Laying out the network…</p>';
    curL = L;
    const s = svgOf(M, CL, L, false);
    const finding = `Network of ${int(M.nodes.length)} ${plural(M.nodes.length, 'protein', 'proteins')} in ${int(CL.nShown)} ${plural(CL.nShown, 'cluster', 'clusters')}: ${CL.shown
      .map((c) => `${CL.list[c].label} (${int(CL.list[c].n)})`)
      .join(', ')}. The table view lists them.`;
    lastFig = `<svg class="nw-svg" viewBox="0 0 ${L.w} ${L.h}" role="group" aria-label="${esc(finding)}">${s.svg}</svg>`;
    return (
      `<div class="nw-fig${UI.vz ? ' nw-zoomed' : ''}" tabindex="0" role="group" aria-label="Network figure: arrow keys move between proteins and clusters, Enter pins a protein or lights a cluster, Escape clears">` +
      `<svg class="nw-svg"${L.w < 700 && !phoneNow() ? ` style="min-width:0;max-width:${Math.round(L.w * 1.4)}px;margin:0 auto"` : ''} data-w="${L.w}" data-h="${L.h}" viewBox="${boxOfVz(
        L,
        UI.vz
      )
        .map((v) => +v.toFixed(2))
        .join(' ')}" role="group" aria-label="${esc(finding)}">${s.svg}</svg>${zoomButtons()}</div>`
    );
  }
  const leadOf = () => NC.lead || String(NC.about || '').split(/(?<=[.!?])\s/)[0];
  // ---- pins: the proteins a reader (or a link from a protein's page) has fixed on --------------------------------------------
  const sameAcc = (a, b) => a === b || String(a).split('-')[0] === String(b).split('-')[0];
  const TOPS = [100, 150, 200, 300, 500, 600];
  const MAXPINS = 5;
  const plural = (n, one, many) => (n === 1 ? one : many);
  const SITE_GENE = new Map((D.proteins || []).map((p) => [p[0], p[1]]));
  const geneOf = (acc, f) =>
    (f && f.nodes ? f.nodes.find((n) => sameAcc(n[0], acc))?.[1] : '') ||
    SITE_GENE.get(acc) ||
    SITE_GENE.get(String(acc).split('-')[0]) ||
    acc;
  const pinNodes = (M) =>
    new Set(UI.pins.map((a) => M.nodes.findIndex((n) => sameAcc(n.acc, a))).filter((i) => i >= 0));
  const linkNames = () => SRC.map((s) => s.label).join(' or ');
  // where the first pin is in this network, or what has to change so that it is: a note, a wait, or `raised` (the view
  // was changed and has to be made again)
  function focusInfo(M) {
    if (!UI.pins.length) return null;
    const missing = UI.pins.filter((a) => !M.nodes.some((n) => sameAcc(n.acc, a)));
    if (!missing.length) return null;
    if (UI.pins.length > 1 || K.sel?.active() || M.seeds)
      return {
        note: `${missing.map((a) => `<b>${esc(geneOf(a, M.full || FILE.full))}</b>`).join(', ')} ${missing.length === 1 ? 'is' : 'are'} not in this network (no link in these sources, or outside the ${int(UI.top)} proteins drawn).`,
      };
    const acc = missing[0],
      f = load('full');
    if (!f) return { wait: true };
    if (f.error) return { note: 'The network data did not load.' };
    const plan = K.netcore.focusPlan(f, optNow(), acc, UI.src),
      gene = esc(geneOf(acc, f)),
      links = linkNames();
    if (plan.status === 'unknown')
      return {
        note: `<b>${gene}</b> is not in this network: it has no ${esc(links)} link at the lowest score the network keeps (${OPT.steps[0] / 1000}).`,
      };
    if (plan.status === 'none')
      return {
        note: `<b>${gene}</b> is not in this network: it has no ${esc(links)} link in the chosen sources.`,
      };
    if (plan.status === 'score')
      return {
        note: `<b>${gene}</b> is not in this network: it has no ${esc(links)} link at a score of ${UI.score / 1000} or more. <button type="button" class="btn small" data-nw-score="${plan.lowerTo}">Lower the score to ${plan.lowerTo / 1000}</button>`,
      };
    // it has partners: say why it was not drawn (by the numbers), then draw more, or only it and its partners
    UI.nbWhy =
      plan.rank < UI.top
        ? `None of ${esc(geneOf(missing[0], M.full || FILE.full))}’s ${int(plan.partners.length)} ${plural(plan.partners.length, 'partner is', 'partners is')} among the top ${int(UI.top)} by ${W.marks}`
        : `${esc(geneOf(missing[0], M.full || FILE.full))} ranks ${int(plan.rank + 1)} by ${W.marks}, outside the top ${int(UI.top)}`;
    const top = TOPS.find((v) => v >= plan.need);
    if (!top) {
      UI.nb = true;
      UI.nbSet = new Set([plan.gi, ...plan.partners]);
      return { raised: true };
    }
    UI.topWas ??= UI.top;
    UI.top = Math.max(top, UI.top);
    return { raised: true };
  }
  // facts a card adds from the site's colour-by data (the domain class most sites are in, the share in disordered regions)
  function factsOf(M, i) {
    const f = M.full || FILE.full;
    if (!f || f.error || !f.color) return [];
    const nd = M.nodes[i],
      gi = nd.g >= 0 ? nd.g : f.byAcc?.get(nd.acc);
    if (gi == null) return [];
    const out = [];
    f.color.forEach((sp) => {
      const v = sp.v[gi],
        meta = NC.color_by.find((x) => x.id === sp.id) || sp;
      if (sp.kind === 'decile' || sp.kind === 'binding') return; // always on the card (cardLines)
      if (v == null || (sp.kind !== 'sequential' && v < 0)) return;
      out.push(
        `${meta.name}: ${sp.kind === 'sequential' ? Math.round(v * 100) + '%' : (meta.cats || sp.cats || [])[v] || ''}`
      );
    });
    return out;
  }
  // the lines of a protein's card, as plain text parts: { b: bold, t: text, m: muted }; the page and the export draw the same
  function cardLines(M, CL, i) {
    const nd = M.nodes[i],
      c = CL.list[nd.c],
      inC = M.adj[i].filter(([j]) => M.nodes[j].c === nd.c).length,
      out = M.deg[i] - inC,
      lines = [];
    lines.push({
      b: nd.gene,
      t: ` · ${c.other ? 'a smaller cluster' : c.label + ' (cluster ' + (c.rank + 1) + ')'}`,
      m: nd.acc,
    });
    lines.push({ b: int(nd.sites), t: ` ${plural(nd.sites, W.mark, W.marks)}` });
    if (nd.cand > 0)
      lines.push({
        b: density(nd.sites, nd.cand).toFixed(1),
        t: ` ${W.marks} per 100 ${W.residues}`,
        m: `${int(nd.sites)} of ${int(nd.cand)}`,
      });
    const dsp = CB.find((c) => c.kind === 'decile'),
      bsp = CB.find((c) => c.kind === 'binding');
    if (dsp) lines.push({ t: nd.dec == null ? `${dsp.name}: no value` : `${dsp.name}: ${nd.dec} of ${dsp.n || 10}` });
    if (bsp) lines.push({ t: `${bsp.name}: ${(bsp.cats || [])[nd.bd] || bsp.none_label || 'none'}` });
    if (OUT && nd.rl >= 0) lines.push({ t: `${OUT.name}: ${(OUT.cats || [])[nd.rl] || ''}` });
    lines.push({
      t: `${int(M.deg[i])} ${plural(M.deg[i], 'protein partner', 'protein partners')} with ${W.marks} in this network (${int(inC)} in cluster, ${int(out)} outside)`,
      ix: nd.acc,
    });
    if (c.l.q != null) {
      lines.push({ t: `Cluster term: ${c.name}` });
      lines.push({
        t: `${int(c.l.k)} of ${int(c.n)} cluster proteins carry this ${NC.labels[c.l.source]?.label || 'term'} term (${int(c.l.M)} of ${int(c.l.N)} in the background) · q ${K.fq(c.l.q)}`,
      });
    }
    factsOf(M, i).forEach((t) => lines.push({ t }));
    return lines;
  }
  const linesHtml = (lines) =>
    lines
      .map(
        (l) =>
          `<div>${l.b != null ? `<b>${esc(l.b)}</b>` : ''}${esc(l.t || '')}${l.m ? ` <span class="muted">${esc(l.m)}</span>` : ''}${l.ix ? ` <span class="muted" data-nw-ix="${esc(l.ix)}"></span>` : ''}</div>`
      )
      .join('');
  const coarse = () => matchMedia('(pointer: coarse)').matches;
  // the card on hover: the lines, then what a click does
  function tipOf(M, CL, i) {
    const pinned = UI.pins.some((a) => sameAcc(a, M.nodes[i].acc));
    return (
      linesHtml(cardLines(M, CL, i)) +
      `<div class="muted">${pinned ? (coarse() ? 'Tap again to open the protein page.' : 'Click again to open the protein page.') : coarse() ? 'Tap to pin it; tap again to open its page.' : 'Click to pin it; click again to open its page. Shift-click pins several.'}</div>`
    );
  }
  // a protein's page from here: its site when the selection names one site of it (H4 R3), else the protein
  const pageArg = (acc) => {
    const q = K.sel?.parse?.(S.q),
      st = q?.sites?.length === 1 ? q.sites[0] : null;
    return st && D.proteins[st[0]]?.[0] === acc ? `${acc}/${st[1]}` : acc;
  };
  // a pinned protein's name is drawn unless hidden: the button turns it the other way
  function nameButton(M, i, one) {
    const nd = M.nodes[i],
      shownNow = !UI.loff.includes(nd.acc);
    return `<button type="button" class="btn small" data-nw-name="${esc(nd.acc)}" data-nw-show="${shownNow ? 0 : 1}">${shownNow ? 'Hide' : 'Show'} name${one ? '' : ' ' + esc(nd.gene)}</button>`;
  }
  // the pinned proteins' panel under the figure: a card each, the link to the page, Unpin
  function pinHtml(M, CL) {
    const set = [...pinNodes(M)];
    if (!set.length) return '';
    const one = set.length === 1;
    const cards = set
      .map((i) => {
        const nd = M.nodes[i],
          lines = cardLines(M, CL, i),
          shown = one ? lines : lines.filter((l, k) => k < 3 || /^Cluster term/.test(l.t || '') === false).slice(0, 5);
        return (
          `<div class="nw-pc">${linesHtml(shown)}<div class="nw-pbtn"><a class="btn small" href="${esc(K.link('protein', pageArg(nd.acc)))}">Open protein page</a>` +
          `<button type="button" class="btn small" data-nw-unpin="${esc(nd.acc)}">Unpin${one ? '' : ' ' + esc(nd.gene)}</button>` +
          nameButton(M, i, one) +
          `</div></div>`
        );
      })
      .join('');
    const hint = coarse()
      ? 'Tap a pinned protein again to open its page.'
      : 'Click a pinned protein again to open its page.';
    return (
      `<aside class="nw-pinpanel" aria-label="Pinned ${plural(set.length, 'protein', 'proteins')}"><div class="nw-pcs">${cards}</div>` +
      `<div class="nw-phint muted">${hint} ${coarse() ? '' : ` Shift-click adds a protein (up to ${MAXPINS}); Escape unpins.`}${one ? '' : ' <button type="button" class="btn small" data-nw-unpinall>Unpin all</button>'}</div></aside>`
    );
  }
  function tipOfCluster(M, CL, c) {
    const x = CL.list[c];
    let within = 0,
      between = 0;
    M.edges.forEach(([a, b]) => {
      const ca = M.nodes[a].c,
        cb = M.nodes[b].c;
      if (ca === c && cb === c) within++;
      else if (ca === c || cb === c) between++;
    });
    return (
      `<b>${esc(x.name)}</b> · cluster ${x.other ? 'among the smaller ones' : x.rank + 1}<br>` +
      `<b>${int(x.n)}</b> proteins<br>${int(within)} links inside, ${int(between)} to other clusters` +
      (x.l.q != null
        ? `<br>${int(x.l.k)} of ${int(x.n)} cluster proteins carry this ${esc(NC.labels[x.l.source]?.label || 'term')} term (${int(x.l.M)} of ${int(x.l.N)} in the background) · q ${esc(K.fq(x.l.q))}`
        : '') +
      (topTerms(x.l).length
        ? `<br><span class="muted">Best terms (how many cluster proteins carry each, q):</span>` +
          topTerms(x.l)
            .map(
              (r) =>
                `<br>${r.chosen ? '<b>\u2713 ' : ''}${esc(r.name)}${r.chosen ? '</b>' : ''} <span class="muted">· ${int(r.k)} of ${int(x.n)} carry it · q ${esc(K.fq(r.q))}</span>`
            )
            .join('')
        : '') +
      `<br><span class="muted">Click to keep its links lit.</span>`
    );
  }
  // what a pasted list found: how many distinct proteins, the ones the network does not hold, and a way to make them the selection
  function termNote(M) {
    const f = M.full || fullNow(),
      hits = termHits(M);
    if (!hits) return UI.term >= 0 ? 'Loading the terms…' : '';
    return `<b>${int(hits.size)} of ${int(M.nodes.length)}</b> drawn proteins carry <b>${esc(f.terms[UI.term][0])}</b>. <button type="button" class="btn small" data-nw-termclear>Clear</button>`;
  }
  function findNote(M) {
    if (!UI.find.trim()) return '';
    const g = findIn(UI.find, M.nodes);
    if (g.tokens.length < 2 && !g.missing.length) return '';
    const f = M.full || FILE.full || (g.missing.length ? load('full') : null),
      fullNodes = f && !f.error ? f.acc.map((a, i) => ({ acc: a, gene: f.gene[i] })) : null,
      // the proteins the network holds but the drawing does not, named as the data names them
      out = fullNodes
        ? g.missing.map((t) => [t, [...findIn(t, fullNodes).hits][0]]).filter(([, gi]) => gi != null)
        : [],
      none = g.missing.filter((t) => !out.some(([u]) => u === t)),
      names = (l) => l.slice(0, 30).map(esc).join(', ') + (l.length > 30 ? ` and ${l.length - 30} more` : '');
    // those with a link to the drawn proteins can be added to the drawing
    const at = new Map(M.nodes.map((n, i) => [f && !f.error ? f.byAcc?.get(n.acc) : -1, i])),
      linked = f && !f.error ? out.filter(([, gi]) => K.netcore.linksTo(f, optNow(), UI.src, gi, at).length) : [],
      unlinked = out.filter((o) => !linked.includes(o)),
      who = (l) => l.map(([, gi]) => f.gene[gi]);
    // why it is not drawn: a selection or a pinned protein limits the drawing to partners, so more proteins would not help
    const reason = M.seeds
        ? `not among the partners of ${M.seeds === 1 ? 'the selected protein' : 'the selected proteins'}`
        : UI.nb
          ? 'not among the partners of the pinned protein'
          : K.sel?.active() && M.picked != null
            ? 'not among the selected proteins'
            : `not among the ${int(M.nodes.length)} drawn (raise the number of proteins)`,
      why = [
        linked.length ? `in the network but ${reason}: ${names(who(linked))}` : '',
        unlinked.length
          ? `in the network, with no link to the drawn proteins in these sources: ${names(who(unlinked))}`
          : '',
        none.length ? `not in this network: ${names(none)}` : '',
      ].filter(Boolean);
    return `<b>${int(g.n)} of ${int(g.m)}</b> ${plural(g.m, 'protein', 'proteins')} found${why.length ? '; ' + why.join('; ') : ''}. ${linked.length ? `<button type="button" class="btn small" data-nw-add="${esc(linked.map(([, gi]) => f.acc[gi]).join(','))}">Add to the drawing</button> ` : ''}<button type="button" class="btn small" data-nw-mksel>Make these the selection</button> <button type="button" class="btn small" data-nw-findclear>Clear</button>`;
  }
  // the proteins added to the drawing, each with a way to take it out
  function addedNote(M) {
    if (!M.adds?.length) return '';
    return `Added to the drawing: ${M.adds
      .map(
        ([i]) =>
          `<b>${esc(M.nodes[i].gene)}</b> <button type="button" class="btn small" data-nw-unadd="${esc(M.nodes[i].acc)}">Remove</button>`
      )
      .join(' ')}`;
  }
  // the one line that says what is drawn: proteins, links, the clusters that are named and the small grey ones, and a number
  // of clusters that could not be reached
  function summaryText(M, CL, sel0) {
    const p = SRC.find((s) => s.kind === 'pairs'),
      g = SRC.filter((s, i) => s.kind !== 'pairs' && UI.src.includes(i)),
      how = `${p ? `${famOf(p)} score ≥ ${UI.score / 1000}` : sourceNames()}${p && g.length ? ' or ' : ''}${g.length ? 'in ' + g.map((s) => s.label).join(' and ') : ''}`,
      n = M.nodes.length,
      total = D.counts?.proteins;
    let head;
    if (M.seeds)
      head = `${int(n)} ${plural(n, 'protein', 'proteins')}: ${M.seeds === 1 ? 'the selected protein' : 'the ' + int(M.seeds) + ' selected'} and ${plural(M.seeds, 'its', 'their')} partners`;
    else if (UI.nb) head = `${int(n)} ${plural(n, 'protein', 'proteins')}: the pinned protein and its partners`;
    else if (sel0) {
      const m = K.sel?.nProteins?.();
      const drawn = new Set(M.nodes.map((nd) => nd.acc)),
        out = [...(K.sel?.proteinIds?.() || [])].map((i) => D.proteins[i]).filter((p) => p && !drawn.has(p[0]));
      head = `${int(n)} of the ${m != null ? int(m) + ' ' : ''}selected ${plural(m, 'protein', 'proteins')} ${plural(n, 'is', 'are')} linked at ${how}${
        out.length && out.length <= 10 && n < UI.top
          ? ` (not linked: ${out.map((p) => esc(p[1] || p[0])).join(', ')})`
          : ''
      }`;
    } else
      // the sentence above says how many of the top proteins are drawn and how many groups they form; this line keeps the rest
      head = `Linked at ${how}${total ? `; ${int(n)} of ${int(total)} ${W.marked} proteins` : ''}`;
    const asked =
      CL.nShown && UI.clusters && UI.clusters !== CL.nShown
        ? `${int(UI.clusters)} clusters asked for; closest is ${int(CL.nShown)}`
        : '';
    return [
      head,
      `${int(M.edges.length)} ${plural(M.edges.length, 'link', 'links')}`,
      asked,
      CL.nOther ? `${int(CL.nOther)} small ${plural(CL.nOther, 'cluster', 'clusters')} (gray)` : '',
    ]
      .filter(Boolean)
      .join(' · ');
  }
  // the answer in one sentence, from the clusters as drawn: how many proteins, how many groups, the largest two
  function answerText(M, CL, sel0) {
    const n = M.nodes.length,
      big = CL.shown
        .map((c) => CL.list[c])
        .sort((a, b) => b.n - a.n)
        .slice(0, 2),
      drawn = M.seeds || UI.nb || sel0,
      groups = `${int(CL.nShown)} ${plural(CL.nShown, 'cluster', 'clusters')}`;
    // the top proteins that have a link are the ones drawn: say so when some of them have none
    const who = drawn
      ? `${int(n)} proteins drawn`
      : `${int(UI.top)} proteins with most ${W.marks}${n < UI.top ? `: ${int(n)} linked` : ''}`;
    const sep = drawn || n >= UI.top ? ': ' : ', ';
    if (!CL.nShown) return `${who}${sep}no cluster of ${int(UI.minc)} or more proteins.`;
    return `${who}${sep}${groups}; largest ${big.map((x) => `${int(x.n)} (${x.label})`).join(', ')}.`;
  }
  // the cluster table under the figure: name, size, how many members carry the naming term, the busiest genes
  function clusterTableHtml(M, CL) {
    const by = M.labels.map(() => []);
    M.nodes.forEach((nd, i) => by[nd.c].push(i));
    const rows = CL.shown
      .map((c) => {
        const x = CL.list[c],
          top = by[c]
            .slice()
            .sort((a, b) => M.nodes[b].sites - M.nodes[a].sites || (M.nodes[a].gene < M.nodes[b].gene ? -1 : 1))
            .slice(0, 5)
            .map((i) => `<a href="${esc(K.link('protein', pageArg(M.nodes[i].acc)))}">${esc(M.nodes[i].gene)}</a>`);
        return (
          `<tr><th scope="row"><span class="nw-cn"><span class="nw-bdg" style="background:${catVar(x.slot)};color:var(--nw-on-${x.slot + 1})">${x.rank + 1}</span><span>${esc(x.name)}</span></span></th><td class="num">${int(x.n)}</td>` +
          `<td>${x.l.q != null ? `${int(x.l.k)} of ${int(x.n)} carry ${x.term ? 'this term' : 'its best term'}` : '–'}</td><td>${top.join(', ')}</td></tr>`
        );
      })
      .join('');
    return (
      `<div class="table-wrap nw-ctable"><table class="nw-table"><caption class="sr-only">The clusters of the network</caption>` +
      `<thead><tr><th>Cluster</th><th class="num">Proteins</th><th>Members with the term</th><th>Top proteins (most ${esc(W.marks)})</th></tr></thead><tbody>${rows}</tbody></table></div>` +
      (CL.nOther
        ? `<p class="muted small">${int(CL.nOther)} smaller ${plural(CL.nOther, 'cluster', 'clusters')} (${int(CL.protsOther)} proteins) are listed in the table view.</p>`
        : '')
    );
  }
  function view() {
    K.noNw = true; // the links this page draws are not given the network's own address parameters
    try {
      return viewInner();
    } finally {
      K.noNw = false;
    }
  }
  function viewInner() {
    if ((S.nf || '') !== UI.find.trim().split(/\s+/).filter(Boolean).join(' ')) UI.find = S.nf || ''; // an address names the genes
    const head = `<div class="page-head results-head"><div><h2>${esc(TITLE)}</h2><p class="cx">${esc(leadOf())} <a href="${esc(location.hash)}" data-jump="nw-how">Methods</a></p></div></div>`;
    let M = model();
    if (M.error) return `${head}<p class="muted">The network could not be read (${esc(M.error)}).</p>`;
    if (M.wait) return head + K.loading('Loading the network…');
    let fi = focusInfo(M);
    if (fi?.raised) {
      cache = { key: '', M: null };
      M = model();
      if (M.error) return `${head}<p class="muted">The network could not be read (${esc(M.error)}).</p>`;
      if (M.wait) return head + K.loading('Loading the network…');
      fi = focusInfo(M);
    }
    if (UI.pins.length && !M.full && !FILE.full) load('full'); // the cards' facts come from it
    const pins = pinNodes(M);
    FOC = UI.pins.length === 1 && pins.size === 1 ? [...pins][0] : -1;
    PIN = new Set([...pins, ...(M.seedIdx || [])]);
    if (FOC >= 0 && UI.fapply) {
      UI.hi = -1;
      UI.fz = M.nodes.length > 60;
      UI.ffocus = true;
      UI.fapply = false;
    }
    const CL = clusters(M);
    const sel0 = K.sel?.active();
    const slot = [];
    if (fi?.wait) slot.push('Looking for the protein in the network…');
    else if (fi?.note) slot.push(`${fi.note} <button type="button" class="btn small" data-nw-fclear>Dismiss</button>`);
    if (FOC >= 0 && !fi && (UI.fz || UI.nb || UI.topWas)) {
      const c = CL.list[M.nodes[FOC].c],
        np = M.nodes.length - 1,
        where = c.other ? 'a smaller cluster' : 'cluster ' + (c.rank + 1) + ': ' + esc(c.label);
      slot.push(
        `Showing <b>${esc(M.nodes[FOC].gene)}</b>${UI.nb ? ` and its ${int(np)} ${plural(np, 'partner', 'partners')}` : ''} (${where}).` +
          (UI.nb && UI.nbWhy
            ? ` ${UI.nbWhy}.`
            : UI.topWas
              ? ` ${UI.nbWhy ? UI.nbWhy + ', so' : 'So'} the ${int(UI.top)} proteins with most ${esc(W.marks)} are drawn.`
              : '') +
          ` <button type="button" class="btn small" data-nw-fclear>Show the whole network</button>`
      );
    }
    if (sel0 && M.seeds) {
      const np = M.nodes.length - M.seedIdx.size;
      // one protein: its own STRING partners, asked live, are on its protein page (the card drawn when the site file has website.partners)
      const one = M.seeds === 1 && D.partners ? M.nodes[[...M.seedIdx][0]] : null;
      slot.push(
        `Your selection has ${int(M.seeds)} ${plural(M.seeds, 'protein', 'proteins')}: ${M.seeds === 1 ? 'it is' : 'they are'} drawn with ${
          one?.acc
            ? `<span data-nw-pn="${esc(one.acc)}" data-np="${np}">${int(np)} of its STRING ${plural(np, 'partner', 'partners')} that ${plural(np, 'has', 'have')} ${esc(W.marks)}</span>`
            : `${M.seeds === 1 ? 'its' : 'their'} ${int(np)} ${plural(np, 'partner', 'partners')}`
        }.` +
          (one?.acc
            ? ` <a href="${esc(K.link('protein', `${one.acc}/interactions`))}">${esc(one.gene)}’s protein partners (STRING) are on its protein page</a>`
            : '')
      );
    }
    const fn = findNote(M),
      tn = termNote(M),
      an = addedNote(M);
    if (an) slot.push(an);
    if (tn) slot.push(tn);
    if (fn) slot.push(fn);
    // one slot above the figure for every note, so that the figure moves only when a note first appears
    const note = slot.length
      ? `<div class="filter-note nw-fnote nw-slot on" role="status">${slot.map((t) => `<p>${t}</p>`).join('')}</div>`
      : '<div class="nw-slot" role="status"></div>';
    const sum = summaryText(M, CL, sel0);
    const body = !M.nodes.length
      ? `<p class="muted">${sel0 ? 'No protein of the selection has a link in the chosen sources, so there is nothing to draw. Choose more sources or a lower score, or widen the selection.' : 'No protein has a link in the chosen sources.'}</p>`
      : UI.mode === 'table'
        ? `<p class="nw-count" role="status">${sum} ${topSelect()}</p>${tableHtml(M, CL)}`
        : (({ head: kh, key }) =>
            `<div class="nw-main">${kh}<div class="nw-row2">${figureBox(M, CL)}${pinHtml(M, CL)}</div>${phoneNow() ? listHtml(CL) : ''}${key}</div>${CL.nShown ? clusterTableHtml(M, CL) : ''}`)(
            keyHtml(M, CL, { variant: phoneNow() ? 'phone' : 'desktop' }, sum)
          );
    const names = `<datalist id="nw-genes">${M.nodes.map((n) => `<option value="${esc(n.gene)}"></option>`).join('')}</datalist>`;
    // a selection's counts are one line, the one above the figure
    const ans =
      M.nodes.length && !(sel0 && !M.seeds && !UI.nb)
        ? `<p class="nw-answer"><b>${esc(answerText(M, CL, sel0))}</b></p>`
        : '';
    return head + ans + controls(CL) + note + body + names + K.fold('nw-how', 'Methods', '', methodHtml(), false);
  }
  // ---- exports ----------------------------------------------------------------------------------------------------------------
  // the figure in the style guide's frame: a title that is a claim, one sentence, a key, the drawing, a caption and the credit.
  // 'screen' is 960 units wide (slides), 'paper' 680 units drawn at 180 mm, where 1 unit is 0.75 pt; the drawing is laid out
  // again at that width, with type at the guide's sizes, never scaled down. No hash, file name or address in the frame.
  const FX = { ink: '#111827', ink2: '#374151', muted: '#5f6f78', line: '#e0e8eb' };
  const SIZES = {
    screen: { W: 960, P: 24, title: 20, sub: 13, direct: 13, gene: 11, key: 12, cap: 11.5, credit: 10 },
    paper: { W: 680, P: 16, title: 13.33, sub: 10.67, direct: 9.33, gene: 8, key: 8.67, cap: 8.67, credit: 8 },
  };
  // the credit strip, in a group that can be cropped: how to cite, the data, the site and its version, when exported
  function creditSvg(y0, Z, P, Wd, drawW) {
    let y = y0;
    const credit = K.creditLines(); // the shared strip: no commit, MD5 or address (their place is the file's metadata)
    const cg = [`<line x1="${P}" x2="${Wd - P}" y1="${y}" y2="${y}" stroke="${FX.line}" stroke-width="0.75"/>`];
    y += 4;
    credit.forEach((ln) =>
      K.wrap(ln, drawW / 1.18, Z.credit).forEach((t) => {
        y += Z.credit * 1.3;
        cg.push(`<text x="${P}" y="${y.toFixed(1)}" font-size="${Z.credit}" fill="${FX.muted}">${esc(t)}</text>`);
      })
    );
    return { svg: `<g id="credit">${cg.join('')}</g>`, y };
  }
  // the document that the shared Download menu and the page's buttons wrap: svg, size, title, description and metadata
  function finishDoc(parts, Wd, H, title, desc, paper) {
    const meta = JSON.stringify(
      K.provenance({
        figure: title,
        view: 'network',
        preset: UI.preset,
        min_score: UI.score / 1000,
        top: UI.top,
        clusters: UI.clusters || 'auto',
        pinned: UI.pins.join(','),
        selection: K.sel?.active() ? K.sel.describe() : '',
      })
    );
    const size = paper ? ` width="180mm" height="${((H * 180) / Wd).toFixed(1)}mm"` : ` width="${Wd}" height="${H}"`;
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg"${size} viewBox="0 0 ${Wd} ${H}" font-family="${K.FF}">` +
      `<title>${esc(title)}</title><desc>${esc(desc)}</desc><metadata id="ptmcontext-provenance">${esc(meta)}</metadata>` +
      `<rect width="${Wd}" height="${H}" fill="#ffffff"/>${parts.join('')}</svg>`;
    return paper
      ? { svg, W: Wd, H, title, desc, meta, mm: K.exp.mm() || 180, dpi: K.exp.preset().dpi || 300 }
      : { svg, W: Wd, H, title, desc, meta, dpi: 192 };
  }
  // the key rows an export shares (whole network and pinned): the size circles, one row per link type in use (drawn as the links
  // are) and the colour-by values; keyItem(width, drawing, label) places a row. rk: the radius scale the nodes are drawn at in
  // the frame (the layout's k times any enlargement times the figure's scale); maxW: the width the frame leaves a row.
  // The circles are those of the figure, never smaller. A row too wide with its words puts the words under the circles; circles
  // that do not fit the frame together are left out from the largest (the words then name only the circles drawn).
  function exportSizeKey(keyItem, FX, rk, maxW, textW) {
    const K0 = sizeKeyOf(),
      all = K0.units.map((v) => K.netlayout.radius(v, rk)),
      wOf = (rs) => rs.reduce((a, r) => a + 2 * r + 4, 0);
    // the circles that fit the frame, smallest first, each as large as in the figure
    let n = all.length;
    while (n > 0 && wOf(all.slice(0, n)) > maxW) n--;
    const rs = all.slice(0, n),
      w = wOf(rs),
      label = `${n ? `${K0.lead}: ${K0.vals.slice(0, n).join(' \u00b7 ')}` : K0.label} (area follows the number)`;
    if (!n) return keyItem(0, '', label);
    const draw = rs
      .map((r, i) => {
        const cx = rs.slice(0, i).reduce((a, q) => a + 2 * q + 4, 0) + r;
        return `<circle cx="${cx.toFixed(1)}" cy="${(rs[n - 1] - r).toFixed(1)}" r="${r.toFixed(1)}" fill="none" stroke="${FX.muted}" stroke-width="0.75"/>`;
      })
      .join('');
    const tall = Math.max(0, rs[n - 1] - 8);
    if (w + 5 + textW(label) > maxW) {
      keyItem(w, draw, '', tall);
      return keyItem(0, '', label);
    }
    keyItem(w, draw, label, tall);
  }
  function exportLinkKey(keyItem) {
    SRC.forEach((s, i) => {
      if (!UI.src.includes(i)) return;
      const pt = linkPaint(ST[i], CAT.light[0], 1.6, true);
      keyItem(
        24,
        `<line x1="1" x2="23" y1="0" y2="0" stroke="${pt.stroke}" stroke-width="${pt.width}"${pt.dash} stroke-opacity="${pt.op}"/>`,
        `${s.label}${s.kind === 'pairs' ? ` (score ${UI.score / 1000} or more)` : ''}`
      );
    });
  }
  function exportOutlineKey(keyItem, FX) {
    if (!UI.outline || !OUT) return;
    keyItem(0, '', `Outline, ${OUT.name}:`);
    ringCats().forEach(([v, c]) =>
      keyItem(18, `<circle cx="9" cy="0" r="3.4" fill="${OTHER.light}"/>${roleRing(v, 9, 0, 3.4, FX.ink)}`, c)
    );
  }
  function exportColourKey(keyItem, FX, sp) {
    if (!sp) return;
    if (sp.kind === 'decile') {
      const n = sp.n || 10;
      keyItem(
        n * 11,
        Array.from(
          { length: n },
          (_, k) => `<rect x="${k * 11}" y="-5" width="10" height="10" fill="${decHex(k + 1)}"/>`
        ).join(''),
        `${sp.name}: 1 (lowest) to ${n} (highest)`
      );
      keyItem(10, `<circle cx="5" cy="0" r="4.5" fill="${OTHER.light}"/>`, 'No value');
      return;
    }
    if (sp.kind === 'sequential') {
      keyItem(
        5 * 11,
        RAMP.light.map((c, n) => `<rect x="${n * 11}" y="-5" width="10" height="10" fill="${c}"/>`).join(''),
        `${sp.name}: 0% to 100%`
      );
      keyItem(10, `<circle cx="5" cy="0" r="4.5" fill="${OTHER.light}"/>`, 'No value');
      return;
    }
    const meta = NC.color_by.find((c) => c.id === sp.id) || sp;
    keyItem(0, '', `${sp.name}:`);
    (meta.cats || sp.cats || []).forEach((c, k) =>
      keyItem(
        10,
        `<circle cx="5" cy="0" r="4.5" fill="${c === 'Other' ? OTHER.light : CAT.light[slotOf(sp.kind, k)]}"/>`,
        c
      )
    );
    keyItem(10, `<circle cx="5" cy="0" r="4.5" fill="${OTHER.light}"/>`, meta.none_label || 'No value');
  }
  function wholeFrame() {
    const M = model(),
      CL = clusters(M),
      Z = SIZES[UI.preset] || SIZES.screen,
      paper = UI.preset === 'paper',
      Wd = Z.W,
      P = Z.P,
      drawW = Wd - 2 * P,
      sp = colourSpec(M),
      WSL = 1.18,
      FF = K.FF,
      view = viewOf(M);
    const pos = K.netlayout.editedPositions(view, 'desktop', UI.minc, maxShown(), editOf(M, 'desktop')),
      fz = LSZ[UI.lsz] || 1;
    let L = K.netlayout.finish(view, pos, 'desktop');
    for (let n = 0; n < 3; n++) {
      const s = drawW / L.w;
      L = K.netlayout.finish(view, pos, 'desktop', Math.max(Z.direct / s, Z.gene / s + 1.5) * fz, (Z.gene / s) * fz);
    }
    const s = drawW / L.w,
      fig = svgOf(M, CL, L, true),
      parts = [],
      T = (x, y, t, size, o = {}) =>
        parts.push(
          `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${size}"${o.weight ? ` font-weight="${o.weight}"` : ''}${o.anchor ? ` text-anchor="${o.anchor}"` : ''} fill="${o.fill || FX.ink}">${esc(t)}</text>`
        );
    const wrapT = (t, size, weight) => K.wrap(t, drawW / WSL, size, weight, FF);
    const title = (UI.claim || '').trim() || claimOf(CL.nShown);
    let y = P;
    wrapT(title, Z.title, 'bold')
      .slice(0, 2)
      .forEach((t) => {
        y += Z.title * 1.15;
        T(P, y, t, Z.title, { weight: 'bold' });
      });
    const top = K.sel?.active() ? 'The selected proteins' : `The ${int(UI.top)} proteins with the most ${W.marks}`,
      p = SRC.find((x) => x.kind === 'pairs'),
      g = SRC.filter((x, i) => x.kind !== 'pairs' && UI.src.includes(i)),
      sub = `${top}, joined by ${p ? `${famOf(p)} (score ${UI.score / 1000} or more)` : sourceNames()}${g.length ? ` and ${g.map((x) => x.label).join(' and ')}` : ''}; the area of a node follows ${UI.size === 'sites' ? `its number of ${W.marks}` : `its ${W.marks} per 100 ${W.residues} of the protein`}.`;
    y += 4;
    wrapT(sub, Z.sub, 400).forEach((t) => {
      y += Z.sub * 1.3;
      T(P, y, t, Z.sub, { fill: FX.muted });
    });
    if (K.sel?.active() && K.sel.summary)
      wrapT(`Selection: ${K.sel.summary()}.`, Z.sub, 400)
        .slice(0, 2)
        .forEach((t) => {
          y += Z.sub * 1.3;
          T(P, y, t, Z.sub, { fill: FX.muted });
        });
    // the key: one row that wraps, with the marks themselves
    y += Z.key * 1.4;
    let kx = P;
    const kw = (t) => K.tw(t, Z.key) * WSL;
    // tall: the half height of a drawing taller than a line of text (the size circles): it gets a row of its own with room above and below
    const keyItem = (w, draw, label, tall = 0) => {
      if (kx > P && (tall || kx + w + 6 + kw(label) > Wd - P)) {
        kx = P;
        y += Z.key * 1.6;
      }
      if (tall) y += tall;
      parts.push(`<g transform="translate(${kx.toFixed(1)},${(y - Z.key * 0.35).toFixed(1)})">${draw}</g>`);
      if (label) T(kx + w + 5, y, label, Z.key, { fill: FX.muted });
      kx += w + 5 + kw(label) + 16;
      if (tall) {
        kx = Wd;
        y += tall * 0.6;
      }
    };
    exportSizeKey(keyItem, FX, L.k * s, Wd - 2 * P, kw);
    exportLinkKey(keyItem);
    keyItem(
      22,
      `<line x1="3" x2="19" y1="0" y2="0" stroke="#52606a" stroke-opacity="0.35" stroke-width="5" stroke-linecap="round"/>`,
      'Links between clusters (width: how many)'
    );
    exportColourKey(keyItem, FX, sp);
    exportOutlineKey(keyItem, FX);
    y += 10;
    const bodyY = y;
    parts.push(`<g transform="translate(${P},${bodyY}) scale(${s.toFixed(5)})">${fig.svg}</g>`);
    y = bodyY + L.h * s + 12;
    // the caption: the method in a sentence, in the reader's words
    const lab = NC.labels[UI.label] || NC.labels[0] || {},
      cap = `${sourceNames()}${p ? `; scores of ${UI.score / 1000} or more` : ''}. Clusters are Louvain communities${UI.clusters ? `, with the resolution chosen to give about ${UI.clusters}` : ''}; each is named by the ${lab.label || 'annotation'} term of smallest q (hypergeometric test, Benjamini–Hochberg q ≤ ${OPT.max_q}), shortened on the figure. ${CL.nOther ? `${int(CL.nOther)} smaller clusters (${int(CL.protsOther)} proteins) are gray at the bottom. ` : ''}${lab.cite ? lab.cite + '. ' : ''}`;
    wrapT(cap, Z.cap, 400)
      .slice(0, 5)
      .forEach((t) => {
        y += Z.cap * 1.3;
        T(P, y, t, Z.cap, { fill: FX.ink2 });
      });
    const cs = creditSvg(y + 8, Z, P, Wd, drawW);
    y = cs.y;
    parts.push(cs.svg);
    return finishDoc(parts, Wd, Math.ceil(y + P), title, `${title}. ${sub} ${cap}`.replace(/\s+/g, ' '), paper);
  }
  // the figure of what is pinned: the pinned proteins with their partners, cropped from the network, the cards as a panel
  // beside it (slide) or under it (paper), the clusters involved as a key, the caption and the credit
  // mode 'fit': the window holds every pinned protein, its partners and each lit cluster whole (outline, proteins, name), with
  // 24 units of margin, and shows no other cluster cut; mode 'view': the window on screen, as it is
  function pinFrame(M, pinIdx, mode = 'fit') {
    const CL = clusters(M),
      Z = SIZES[UI.preset] || SIZES.screen,
      paper = UI.preset === 'paper',
      Wd = Z.W,
      P = Z.P,
      WSL = 1.18,
      view = viewOf(M),
      set = new Set(pinIdx),
      lit = pinIdx.length ? lightPins(M, set) : { nodes: new Set(), clusters: new Set() },
      panelW = paper || !pinIdx.length ? 0 : 270,
      gap = panelW ? 14 : 0,
      Fw = Wd - 2 * P - panelW - gap,
      maxH = paper ? 520 : 580;
    const pos = K.netlayout.editedPositions(view, 'desktop', UI.minc, maxShown(), editOf(M, 'desktop')),
      fz = LSZ[UI.lsz] || 1;
    const comm = M.nodes.map((n) => n.c),
      sites = M.nodes.map((n) => n.sz);
    const cropOf = (L, s) => {
      if (mode === 'view' && curL && L.pos[0] && curL.pos[0]) {
        // the window on screen, moved by what the new layout shifted (every protein by the same amount)
        const vb = curBox();
        return { x: vb[0] + L.pos[0][0] - curL.pos[0][0], y: vb[1] + L.pos[0][1] - curL.pos[0][1], w: vb[2], h: vb[3] };
      }
      const b = K.netlayout.litBox(L, comm, sites, lit.nodes, lit.clusters, 24 / s);
      // a window up to 4:3: a wide one gets height, which shows more of the clusters beside it (only those lying wholly in it)
      if (b.w / b.h > 4 / 3) {
        const h = (b.w * 3) / 4;
        return { x: b.x, y: b.y - (h - b.h) / 2, w: b.w, h };
      }
      return b;
    };
    let L = K.netlayout.finish(view, pos, 'desktop'),
      crop = cropOf(L, 1),
      s = 1;
    for (let n = 0; n < 4; n++) {
      s = Math.min(Fw / crop.w, maxH / crop.h, 2.6);
      L = K.netlayout.finish(view, pos, 'desktop', Math.max(Z.direct / s, Z.gene / s + 1.5) * fz, (Z.gene / s) * fz);
      crop = cropOf(L, s);
    }
    s = Math.min(Fw / crop.w, maxH / crop.h, 2.6);
    const figW = Math.min(Fw, crop.w * s),
      figH = crop.h * s,
      fig = svgOf(M, CL, L, true, null, set, mode === 'fit' ? crop : null, Math.min(2, Math.max(1, 0.9 / s))),
      parts = [],
      wrapW = (w, t, size, weight) => K.wrap(t, w / WSL, size, weight, K.FF),
      T = (x, y, t, size, o = {}) =>
        parts.push(
          `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${size}"${o.weight ? ` font-weight="${o.weight}"` : ''} fill="${o.fill || FX.ink}">${esc(t)}</text>`
        );
    const genes = pinIdx.map((i) => M.nodes[i].gene),
      partners = new Set();
    pinIdx.forEach((i) => M.adj[i].forEach(([j]) => partners.add(j)));
    pinIdx.forEach((i) => partners.delete(i));
    const title =
      (UI.claim || '').trim() ||
      (!pinIdx.length
        ? claimOf(CL.nShown)
        : pinIdx.length === 1
          ? `${genes[0]} and its ${int(partners.size)} ${plural(partners.size, 'partner', 'partners')} in the ${W.mark} network`
          : `${genes.join(', ')}: partners in the ${W.mark} network`);
    let y = P;
    wrapW(Wd - 2 * P, title, Z.title, 'bold')
      .slice(0, 2)
      .forEach((l) => {
        y += Z.title * 1.15;
        T(P, y, l, Z.title, { weight: 'bold' });
      });
    const p = SRC.find((x) => x.kind === 'pairs'),
      g = SRC.filter((x, i) => x.kind !== 'pairs' && UI.src.includes(i)),
      sub = !pinIdx.length
        ? `${K.sel?.active() ? 'The selected proteins' : `The ${int(UI.top)} proteins with the most ${W.marks}`}, joined by ${p ? `${famOf(p)} (score ${UI.score / 1000} or more)` : sourceNames()}${g.length ? ` and ${g.map((x) => x.label).join(' and ')}` : ''}, as shown on screen; the area of a node follows ${UI.size === 'sites' ? `its number of ${W.marks}` : `its ${W.marks} per 100 ${W.residues} of the protein`}.`
        : `The pinned ${plural(pinIdx.length, 'protein', 'proteins')}, the proteins joined to ${pinIdx.length === 1 ? 'it' : 'them'} by ${p ? `${famOf(p)} (score ${UI.score / 1000} or more)` : sourceNames()}${g.length ? ` or ${g.map((x) => x.label).join(' or ')}` : ''}, and the clusters they belong to; the area of a node follows ${UI.size === 'sites' ? `its number of ${W.marks}` : `its ${W.marks} per 100 ${W.residues} of the protein`}.`;
    y += 4;
    wrapW(Wd - 2 * P, sub, Z.sub, 400).forEach((l) => {
      y += Z.sub * 1.3;
      T(P, y, l, Z.sub, { fill: FX.muted });
    });
    // the key: the clusters involved, in their colours, with how many of their proteins hold the term
    y += Z.key * 1.5;
    let kx = P;
    const kw = (l) => K.tw(l, Z.key) * WSL,
      clus = (pinIdx.length ? [...lit.clusters] : CL.shown)
        .filter((c) => CL.list[c])
        .sort((a, b) => CL.list[b].n - CL.list[a].n);
    // tall: the half height of a drawing taller than a line of text (the size circles): it gets a row of its own with room above and below
    const keyItem = (w, draw, label, tall = 0) => {
      if (kx > P && (tall || kx + w + 6 + kw(label) > Wd - P)) {
        kx = P;
        y += Z.key * 1.6;
      }
      if (tall) y += tall;
      parts.push(`<g transform="translate(${kx.toFixed(1)},${(y - Z.key * 0.35).toFixed(1)})">${draw}</g>`);
      if (label) T(kx + w + 5, y, label, Z.key, { fill: FX.muted });
      kx += w + 5 + kw(label) + 16;
      if (tall) {
        kx = Wd;
        y += tall * 0.6;
      }
    };
    clus.forEach((c) => {
      const x = CL.list[c];
      keyItem(
        10,
        `<circle cx="5" cy="0" r="4.5" fill="${clusterFill(x, true)}"/>`,
        `${x.other ? 'Smaller cluster' : x.label} · ${x.l.q != null ? `${int(x.l.k)} of ${int(x.n)} carry this term` : `${int(x.n)} proteins`}`
      );
    });
    if (pinIdx.length)
      keyItem(
        22,
        `<line x1="3" x2="19" y1="0" y2="0" stroke="${EX.light.ink}" stroke-opacity="0.55" stroke-width="1"/>`,
        'Link of a pinned protein to another cluster'
      );
    exportSizeKey(keyItem, FX, L.k * Math.min(2, Math.max(1, 0.9 / s)) * s, Wd - 2 * P, kw);
    exportLinkKey(keyItem);
    exportColourKey(keyItem, FX, colourSpec(M));
    exportOutlineKey(keyItem, FX);
    y += 10;
    const bodyY = y,
      figX = P + (Fw - figW) / 2;
    parts.push(
      `<defs><clipPath id="nwclip"><rect x="${figX.toFixed(1)}" y="${bodyY.toFixed(1)}" width="${figW.toFixed(1)}" height="${figH.toFixed(1)}"/></clipPath></defs>` +
        `<g clip-path="url(#nwclip)"><g transform="translate(${(figX - crop.x * s).toFixed(2)},${(bodyY - crop.y * s).toFixed(2)}) scale(${s.toFixed(5)})">${fig.svg}</g></g>` +
        `<rect x="${figX.toFixed(1)}" y="${bodyY.toFixed(1)}" width="${figW.toFixed(1)}" height="${figH.toFixed(1)}" fill="none" stroke="${FX.line}"/>`
    );
    // the cards, as the page's panel says them (plain text, no hints)
    const cardsX = paper ? P : P + Fw + gap,
      cardW = paper ? Wd - 2 * P : panelW,
      compact = pinIdx.length > 2;
    let cy = paper ? bodyY + figH + 14 : bodyY;
    pinIdx.forEach((i) => {
      const lines = cardLines(M, CL, i),
        shown = compact
          ? lines.filter((l, k) => k < 3 || / of \d+ cluster proteins/.test(l.t || '')).slice(0, 4)
          : lines,
        slot = clusterFill(CL.list[M.nodes[i].c], true),
        top = cy;
      shown.forEach((l, k) => {
        const text = (l.b != null ? l.b : '') + (l.t || '') + (l.m ? '  ' + l.m : ''),
          size = k === 0 ? Z.cap + 1 : Z.cap;
        wrapW(cardW - 12, text, size, k === 0 ? 'bold' : 400).forEach((ln) => {
          cy += size * 1.32;
          T(cardsX + 10, cy, ln, size, { weight: k === 0 ? 700 : 0, fill: k === 0 ? FX.ink : FX.ink2 });
        });
      });
      parts.push(
        `<rect x="${cardsX.toFixed(1)}" y="${(top + 2).toFixed(1)}" width="3" height="${(cy - top).toFixed(1)}" fill="${slot}"/>`
      );
      cy += paper ? 8 : 12;
    });
    y = Math.max(bodyY + figH, cy) + 12;
    // the caption, the method in a sentence
    const lab = NC.labels[UI.label] || NC.labels[0] || {},
      cap = `${sourceNames()}${p ? `; scores of ${UI.score / 1000} or more` : ''}. Clusters are Louvain communities; each is named by the ${lab.label || 'annotation'} term of smallest q (hypergeometric test, Benjamini–Hochberg q ≤ ${OPT.max_q}), shortened on the figure.${lab.cite ? ' ' + lab.cite + '.' : ''}`;
    wrapW(Wd - 2 * P, cap, Z.cap, 400)
      .slice(0, 5)
      .forEach((l) => {
        y += Z.cap * 1.3;
        T(P, y, l, Z.cap, { fill: FX.ink2 });
      });
    const cs = creditSvg(y + 8, Z, P, Wd, Wd - 2 * P);
    parts.push(cs.svg);
    return finishDoc(parts, Wd, Math.ceil(cs.y + P), title, `${title}. ${sub} ${cap}`.replace(/\s+/g, ' '), paper);
  }
  // one function for every Download menu: the figure of the pinned proteins (opts.pinned: accessions, default the page's
  // pins), or of the whole network when nothing is pinned; opts.preset: 'screen' or 'paper'
  function exportFrame(opts = {}) {
    const M = model();
    if (M.wait || M.error) throw new Error('The network is not ready.');
    UI.preset = opts.preset || (K.exp.paper() ? 'paper' : 'screen');
    const accs = opts.pinned || UI.pins,
      idx = [...new Set(accs.map((a) => M.nodes.findIndex((n) => sameAcc(n.acc, a))).filter((i) => i >= 0))],
      mode = opts.frame || UI.xf;
    if (mode === 'whole' || (mode === 'fit' && !idx.length)) return wholeFrame();
    return pinFrame(M, idx, mode === 'view' && curL ? 'view' : 'fit');
  }
  // the rectangle an export will frame, on the figure, for two seconds, when it is not what is on screen
  let xfTimer = 0;
  function showExportFrame() {
    const svg = svgEl(),
      M = cache.M;
    if (!svg || !curL || !M || M.wait) return;
    const vb = curBox();
    let b;
    if (UI.xf === 'whole' || (UI.xf === 'fit' && !PIN.size)) b = [0, 0, curL.w, curL.h];
    else if (UI.xf === 'view') b = vb;
    else {
      const lit = lightPins(M, PIN),
        l = K.netlayout.litBox(
          curL,
          M.nodes.map((n) => n.c),
          M.nodes.map((n) => n.sz),
          lit.nodes,
          lit.clusters,
          24
        );
      b = [l.x, l.y, l.w, l.h];
    }
    svg.querySelectorAll('.nw-xfr').forEach((n) => n.remove());
    if (b.every((v, i) => Math.abs(v - vb[i]) < 1)) return;
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    g.setAttribute('class', 'nw-xfr');
    ['x', 'y', 'width', 'height'].forEach((k, i) => g.setAttribute(k, b[i].toFixed(1)));
    g.setAttribute('fill', 'none');
    g.setAttribute('stroke', 'var(--ink)');
    g.setAttribute('stroke-width', String(Math.max(1.5, vb[2] / 500)));
    g.setAttribute('stroke-dasharray', '8 5');
    g.setAttribute('pointer-events', 'none');
    svg.appendChild(g);
    clearTimeout(xfTimer);
    xfTimer = setTimeout(() => svg.querySelectorAll('.nw-xfr').forEach((n) => n.remove()), 2000);
  }
  K.netcore.exportFrame = exportFrame;
  K.network = { exportFrame };
  function tsv() {
    const M = model(),
      CL = clusters(M),
      sp = colourSpec(M);
    const rows = M.nodes.map((nd, i) => {
      const inC = M.adj[i].filter(([j]) => M.nodes[j].c === nd.c).length;
      return [
        nd.c + 1,
        CL.list[nd.c].other ? 'smaller cluster' : CL.list[nd.c].name,
        CL.list[nd.c].l.id || '',
        CL.list[nd.c].l.q != null ? CL.list[nd.c].l.q.toPrecision(3) : '',
        nd.gene,
        nd.acc,
        nd.sites,
        nd.cand > 0 ? density(nd.sites, nd.cand).toFixed(2) : '',
        nd.dec == null ? '' : nd.dec,
        nd.bd == null || nd.bd < 0 ? '' : (CB.find((c) => c.kind === 'binding')?.cats || [])[nd.bd],
        OUT && nd.rl >= 0 ? (OUT.cats || [])[nd.rl] : '',
        M.deg[i],
        inC,
        M.deg[i] - inC,
        sp
          ? sp.v[nd.g] == null || sp.v[nd.g] < 0
            ? ''
            : sp.kind === 'sequential'
              ? sp.v[nd.g]
              : (NC.color_by.find((c) => c.id === sp.id)?.cats || [])[sp.v[nd.g]]
          : '',
      ];
    });
    return (
      K.preamble(
        `${TITLE}`,
        `${int(M.nodes.length)} proteins, ${int(M.edges.length)} links. ${methodText().cites.join('; ')}.`
      ) +
      [
        'cluster',
        'cluster_term',
        'term_id',
        'q',
        'gene',
        'accession',
        'sites',
        'sites_per_100_candidates',
        'abundance_decile',
        'nucleic_acid_binding',
        'enzyme_role',
        'partners_in_network',
        'partners_in_cluster',
        'partners_outside',
        sp ? sp.name.replace(/\W+/g, '_') : 'color',
      ].join('\t') +
      '\n' +
      rows.map((r) => r.join('\t')).join('\n') +
      '\n'
    );
  }
  // ---- hover and focus: light a protein's or a cluster's neighbourhood without drawing again --------------------------------
  const svgEl = () => document.querySelector('.nw-svg');
  // what the page shows at rest: the pins' neighbourhood (or a cluster) lit, a searched gene ringed
  const staticLit = (M) => (PIN.size ? lightPins(M, PIN) : UI.hi >= 0 ? lightCluster(M, UI.hi) : null);
  const staticDim = (M) => {
    const found = hit(M),
      lit = staticLit(M);
    return (i) => (lit && !lit.nodes.has(i)) || (found.size && !found.has(i));
  };
  function clearLight() {
    const svg = svgEl(),
      M = cache.M;
    if (!svg || !M || M.wait) return;
    const sd = staticDim(M),
      lit = staticLit(M);
    svg.querySelectorAll('.nw-n').forEach((a) => (a.style.opacity = sd(+a.dataset.nn) ? '0.18' : ''));
    svg
      .querySelectorAll('.nw-ie')
      .forEach((l) => (l.style.opacity = sd(+l.dataset.a) || sd(+l.dataset.b) ? '0.1' : ''));
    svg
      .querySelectorAll('.nw-hl')
      .forEach((p) => (p.style.opacity = lit && !lit.clusters.has(+p.dataset.nwc) ? '0.35' : ''));
    svg.querySelectorAll('.nw-bd').forEach((p) => (p.style.opacity = lit ? '0.15' : ''));
    svg
      .querySelectorAll('.nw-gl')
      .forEach((t) => (t.style.opacity = lit && !lit.nodes.has(+t.dataset.gi) ? LABEL_DIM : ''));
    svg
      .querySelectorAll('.nw-cl')
      .forEach((g) => (g.style.opacity = lit && !lit.clusters.has(+g.dataset.nwc) ? LABEL_DIM : ''));
    svg.querySelector('.nw-x').innerHTML = OVL.x;
    svg.querySelector('.nw-top').innerHTML = OVL.top;
  }
  function light(kind, id) {
    const svg = svgEl(),
      M = cache.M,
      L = curL;
    if (!svg || !M || M.wait || !L) return;
    const lit = kind === 'n' ? lightNode(M, id) : lightCluster(M, id),
      f1 = (v) => v.toFixed(1),
      k = L.k;
    svg.querySelectorAll('.nw-n').forEach((a) => (a.style.opacity = lit.nodes.has(+a.dataset.nn) ? '' : '0.16'));
    svg
      .querySelectorAll('.nw-ie')
      .forEach((l) => (l.style.opacity = lit.nodes.has(+l.dataset.a) && lit.nodes.has(+l.dataset.b) ? '' : '0.1'));
    svg.querySelectorAll('.nw-hl').forEach((p) => (p.style.opacity = lit.clusters.has(+p.dataset.nwc) ? '' : '0.35'));
    svg
      .querySelectorAll('.nw-cl')
      .forEach((g) => (g.style.opacity = lit.clusters.has(+g.dataset.nwc) ? '' : LABEL_DIM));
    svg
      .querySelectorAll('.nw-bd')
      .forEach(
        (p) => (p.style.opacity = kind === 'n' ? '0.15' : +p.dataset.ba === id || +p.dataset.bb === id ? '0' : '0.1')
      );
    svg.querySelectorAll('.nw-gl').forEach((t) => (t.style.opacity = lit.nodes.has(+t.dataset.gi) ? '' : LABEL_DIM));
    // the links that cross between clusters: a protein's own, or all of a cluster's, in ink
    const xs = [];
    M.edges.forEach(([a, b, fl]) => {
      const ca = M.nodes[a].c,
        cb = M.nodes[b].c;
      if (ca === cb) return;
      if (kind === 'n' ? a === id || b === id : ca === id || cb === id) xs.push([a, b, fl]);
    });
    const op = kind === 'n' ? 0.55 : 0.2,
      w = (kind === 'n' ? 1 : 0.7) * (k < 1 ? 0.7 : 1);
    svg.querySelector('.nw-x').innerHTML =
      OVL.x +
      xs
        .map(
          ([a, b, fl]) =>
            `<line x1="${f1(L.pos[a][0])}" y1="${f1(L.pos[a][1])}" x2="${f1(L.pos[b][0])}" y2="${f1(L.pos[b][1])}" stroke="var(--ink)" stroke-opacity="${op}" stroke-width="${w}"${kind === 'n' ? dashOf(fl) : ''}/>`
        )
        .join('');
    if (kind === 'n') {
      const rr = K.netlayout.radius(M.nodes[id].sz, k),
        named = L.glabels.some((g) => g.i === id) || PIN.has(id);
      svg.querySelector('.nw-top').innerHTML =
        OVL.top +
        `<circle cx="${f1(L.pos[id][0])}" cy="${f1(L.pos[id][1])}" r="${f1(rr + pinGap(M.nodes[id]))}" fill="none" stroke="var(--ink)" stroke-width="1.5"/>` +
        (named
          ? ''
          : `<text x="${f1(L.pos[id][0])}" y="${f1(L.pos[id][1] - rr - 5)}" font-size="${L.gfs + 1}" font-weight="650" fill="var(--ink)" text-anchor="middle" paint-order="stroke" stroke="var(--surface)" stroke-width="3" stroke-linejoin="round">${esc(M.nodes[id].gene)}</text>`);
    }
  }
  const lightFrom = (t) => {
    const n = t.closest?.('.nw-n'),
      c = t.closest?.('[data-nwc]');
    if (n) return light('n', +n.dataset.nn);
    if (c) return light('c', +c.dataset.nwc);
  };
  document.addEventListener('mouseover', (e) => S.view === 'network' && lightFrom(e.target));
  document.addEventListener('mouseover', (e) => {
    if (S.view === 'network' && !FILE.full && e.target.closest?.('.nw-ieh')) load('full');
  });
  document.addEventListener('mouseout', (e) => {
    if (S.view !== 'network') return;
    if (e.target.closest?.('.nw-n,[data-nwc]') && !e.relatedTarget?.closest?.('.nw-n,[data-nwc]')) clearLight();
    else if (e.target.closest?.('.nw-n,[data-nwc]')) lightFrom(e.relatedTarget);
  });
  document.addEventListener('focusin', (e) => S.view === 'network' && lightFrom(e.target));
  document.addEventListener('focusout', (e) => S.view === 'network' && e.target.closest?.('.nw-fig') && clearLight());
  // one Tab stop for the figure; arrows move between proteins (left, right) and clusters (up, down); Enter acts (a protein is
  // pinned, a cluster lit), Escape clears and the focus stays where it was
  document.addEventListener('keydown', (e) => {
    if (S.view !== 'network') return;
    if (e.key === 'Escape' && !e.target.closest?.('input,textarea,select')) {
      clearLight();
      if (UI.pins.length || UI.hi >= 0 || UI.zc >= 0 || UI.fz) return unpinAll();
      return;
    }
    const fig = e.target.closest?.('.nw-fig');
    if (!fig) return;
    const nodes = [...fig.querySelectorAll('.nw-n')],
      cls = [...fig.querySelectorAll('.nw-cl')],
      curN = e.target.closest('.nw-n'),
      curC = e.target.closest('.nw-cl');
    if ((e.key === 'Enter' || e.key === ' ') && curC && !e.defaultPrevented) {
      e.preventDefault();
      UI.hi = UI.hi === +curC.dataset.nwc ? -1 : +curC.dataset.nwc;
      UI.refocus = `.nw-cl[data-nwc="${curC.dataset.nwc}"]`;
      return K.render();
    }
    const step = (list, cur, d) => {
      const i = cur ? list.indexOf(cur) : d > 0 ? -1 : 0;
      return list[(i + d + list.length) % list.length];
    };
    let to = null;
    if (e.key === 'ArrowRight') to = step(nodes, curN, 1);
    else if (e.key === 'ArrowLeft') to = step(nodes, curN, -1);
    else if (e.key === 'ArrowDown') to = step(cls, curC, 1);
    else if (e.key === 'ArrowUp') to = step(cls, curC, -1);
    if (to) {
      e.preventDefault();
      to.focus({ preventScroll: false });
    }
  });
  // ---- events -----------------------------------------------------------------------------------------------------------------
  K.clicks.push([
    '[data-nw-copy]',
    (el) => {
      K.writeHash(false);
      const done = () => {
        el.textContent = 'Link copied';
        setTimeout(() => (el.textContent = 'Copy link'), 1500);
      };
      try {
        navigator.clipboard.writeText(location.href).then(done, () => {});
      } catch (e) {
        /* no clipboard */
      }
    },
  ]);
  const again = () => {
    cache = { key: '', M: null };
    save();
    K.writeHash(false);
    K.render();
  };
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (S.view !== 'network') return;
    if (t.dataset?.nwSrc != null) {
      const i = +t.dataset.nwSrc;
      UI.src = t.checked ? [...new Set([...UI.src, i])].sort() : UI.src.filter((x) => x !== i);
      if (!UI.src.length) UI.src = [i];
      UI.refocus = `input[data-nw-src="${i}"]`;
      return again();
    }
    const k = t.dataset?.nw;
    if (!k) return;
    if (k === 'colour') UI.colour = t.value;
    else if (k === 'size') UI.size = t.value === 'sites' ? 'sites' : 'density';
    else if (k === 'outline') {
      UI.outline = t.value !== 'none';
      return again();
    } else if (k === 'label') UI.label = +t.value;
    else if (k === 'clusters') UI.clusters = t.value === 'auto' ? null : +t.value;
    else if (k === 'lsz') {
      UI.lsz = t.value === 's' || t.value === 'l' ? t.value : 'm';
      K.writeHash(false);
      return K.render();
    } else if (k === 'xf') {
      UI.xf = t.value;
      return showExportFrame();
    } else if (k === 'minc') {
      UI.minc = +t.value;
      UI.zc = -1;
      save();
      if (UI.clusters) cache = { key: '', M: null };
      K.writeHash(false);
      return K.render();
    } else UI[k === 'score' ? 'score' : 'top'] = +t.value;
    if (k === 'top') UI.topWas = null;
    UI.hi = -1;
    UI.zc = -1;
    UI.fz = false;
    if (UI.colour !== 'cluster' || UI.label !== DEF.label || UI.clusters !== DEF.clusters || UI.size !== DEF.size)
      load('full');
    again();
  });
  document.addEventListener('input', (e) => {
    if (e.target.dataset?.nwClaim != null) UI.claim = e.target.value;
  });
  // a term to highlight: chosen from the drawn proteins' terms (the full file is read when the box takes focus)
  document.addEventListener('focusin', (e) => {
    if (e.target.closest?.('[data-nw-term] input')) load('full');
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest?.('[data-nw-term] input');
    if (!el) return;
    const f = fullNow(),
      v = el.value.trim().toLowerCase();
    UI.term = f && v ? f.terms.findIndex((t) => t[0].toLowerCase() === v) : -1;
    K.render();
  });
  // genes to find: applied when the box loses focus, on Enter (a line break with Shift) and after a paste
  const applyFind = (el) => {
    if (el.value === UI.find) return;
    setFind(el.value);
    K.writeHash(true);
    K.render();
  };
  // a note about the genes will want its line: keep it ready from the moment the box takes focus, so the figure does not move
  document.addEventListener('focusin', (e) => {
    if (e.target.closest?.('[data-nw-find] textarea')) document.querySelector('.nw-slot:empty')?.classList.add('res');
  });
  document.addEventListener('focusout', (e) => e.target.closest?.('[data-nw-find] textarea') && applyFind(e.target));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && e.target.closest?.('[data-nw-find] textarea')) {
      e.preventDefault();
      applyFind(e.target);
    }
  });
  document.addEventListener('paste', (e) => {
    const el = e.target.closest?.('[data-nw-find] textarea');
    if (el) setTimeout(() => applyFind(el), 0);
  });
  // ---- the view: zoom and pan are a window onto the drawing (the svg's viewBox), kept in the address as nz=k,fx,fy -------------
  const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
  const MAXZ = 8;
  const boxOfVz = (L, vz) => {
    const k = vz ? vz.k : 1,
      w = L.w / k,
      h = L.h / k,
      cx = vz ? vz.fx * L.w : L.w / 2,
      cy = vz ? vz.fy * L.h : L.h / 2;
    return [clampN(cx - w / 2, 0, L.w - w), clampN(cy - h / 2, 0, L.h - h), w, h];
  };
  // a window of the figure's own proportions that holds a box
  const windowOf = (L, bx, by, bw, bh) => {
    let w = bw,
      h = bh;
    if (w / h < L.w / L.h) w = h * (L.w / L.h);
    else h = w / (L.w / L.h);
    return [
      clampN(bx + bw / 2 - w / 2, 0, Math.max(0, L.w - w)),
      clampN(by + bh / 2 - h / 2, 0, Math.max(0, L.h - h)),
      Math.min(w, L.w),
      Math.min(h, L.h),
    ];
  };
  const vzOfBox = (L, b) =>
    b[2] >= L.w - 0.5
      ? null
      : { k: clampN(L.w / b[2], 1, MAXZ), fx: (b[0] + b[2] / 2) / L.w, fy: (b[1] + b[3] / 2) / L.h };
  const curBox = () => boxOfVz(curL, UI.vz);
  // names, cluster titles and line widths keep their size on screen when the window is smaller than the drawing: --nw-inv
  // (1 over the zoom) scales the widths (.nw-sw) and each name's group shrinks about its anchor
  function counterScale(svg) {
    const vb = (svg.getAttribute('viewBox') || '').split(/\s+/).map(Number),
      inv = curL && vb[2] > 0 ? Math.min(1, vb[2] / curL.w) : 1;
    svg.style.setProperty('--nw-inv', inv.toFixed(4));
    svg.querySelectorAll('.nw-ls').forEach((g) => {
      const [ox, oy] = g.dataset.o.split(' ').map(Number);
      if (inv >= 0.9999) g.removeAttribute('transform');
      else
        g.setAttribute(
          'transform',
          `matrix(${inv} 0 0 ${inv} ${(ox * (1 - inv)).toFixed(2)} ${(oy * (1 - inv)).toFixed(2)})`
        );
    });
  }
  // a window from a link: the selected and pinned proteins must be on the screen. On a layout other than the one the window was
  // made in (the phone's differs from the desktop's), and on a link that does not say, when none of them is in the window, the
  // window keeps its zoom and centres on them
  function fixView() {
    if (!UI.vzFix || !UI.vz || !curL || !cache.M || cache.M.wait) return;
    UI.vzFix = false;
    const pts = [...PIN].map((i) => curL.pos[i]).filter(Boolean);
    if (!pts.length) return;
    const b = boxOfVz(curL, UI.vz),
      m = Math.min(b[2], b[3]) * 0.04,
      inside = (c) => c[0] >= b[0] + m && c[0] <= b[0] + b[2] - m && c[1] >= b[1] + m && c[1] <= b[1] + b[3] - m;
    if (UI.vzK ? UI.vzK === layoutKind() : pts.some(inside)) return;
    const xs = pts.map((c) => c[0]),
      ys = pts.map((c) => c[1]);
    UI.vz = {
      k: UI.vz.k,
      fx: +((Math.min(...xs) + Math.max(...xs)) / 2 / curL.w).toFixed(4),
      fy: +((Math.min(...ys) + Math.max(...ys)) / 2 / curL.h).toFixed(4),
    };
  }
  function applyView() {
    fixView();
    const svg = svgEl();
    if (!svg || !curL) return;
    svg.setAttribute(
      'viewBox',
      curBox()
        .map((v) => +v.toFixed(2))
        .join(' ')
    );
    svg.closest('.nw-fig')?.classList.toggle('nw-zoomed', !!UI.vz);
    counterScale(svg);
  }
  let vzTimer = 0;
  // set the window (live while a gesture runs; the address follows when it settles)
  function setVz(vz, settle = true) {
    UI.vzFix = false;
    UI.vz = vz && vz.k > 1.001 ? { k: +vz.k.toFixed(3), fx: +vz.fx.toFixed(4), fy: +vz.fy.toFixed(4) } : null;
    applyView();
    clearTimeout(vzTimer);
    vzTimer = setTimeout(() => settle && K.writeHash(false), 250);
  }
  // the window that holds what the pins light (or everything, with none)
  function fitPinnedBox() {
    const M = cache.M;
    if (!M || !curL || !PIN.size) return [0, 0, curL ? curL.w : 1, curL ? curL.h : 1];
    const lit = lightPins(M, PIN),
      b = K.netlayout.litBox(
        curL,
        M.nodes.map((n) => n.c),
        M.nodes.map((n) => n.sz),
        lit.nodes,
        lit.clusters,
        14
      );
    return windowOf(curL, b.x, b.y, b.w, b.h);
  }
  // the page's sticky bars cover the top of a figure that was scrolled under them: after Reset view or Fit, bring it clear of them
  function showFigure() {
    const fig = document.querySelector('.nw-fig');
    if (!fig) return;
    const m = parseFloat(getComputedStyle(fig).scrollMarginTop) || 0;
    if (fig.getBoundingClientRect().top < m) fig.scrollIntoView({ block: 'start', behavior: K.smooth() });
  }
  function zoomBy(f, ax = 0.5, ay = 0.5) {
    if (!curL) return;
    const b = curBox(),
      k = clampN((UI.vz ? UI.vz.k : 1) * f, 1, MAXZ),
      w = curL.w / k,
      h = curL.h / k,
      px = b[0] + b[2] * ax,
      py = b[1] + b[3] * ay;
    setVz(vzOfBox(curL, windowOf(curL, px - w * ax, py - h * ay, w, h)));
  }
  const pointers = new Map();
  let drag = null,
    ndrag = null, // a protein being moved: { i, x, y, moved, ends: [[line, 1 or 2]] }
    dragged = false;
  // the node's link ends on the page (the visible link and its wide hit line), to follow the node while it is dragged
  const endsOf = (svg, i) =>
    [...svg.querySelectorAll(`.nw-ie[data-a="${i}"],.nw-ieh[data-a="${i}"]`)]
      .map((l) => [l, 1])
      .concat([...svg.querySelectorAll(`.nw-ie[data-b="${i}"],.nw-ieh[data-b="${i}"]`)].map((l) => [l, 2]));
  document.addEventListener('dragstart', (e) => e.target.closest?.('.nw-n') && e.preventDefault());
  document.addEventListener('pointerdown', (e) => {
    const fig = e.target.closest?.('.nw-fig');
    if (S.view !== 'network' || !fig || e.target.closest('.nw-zoom') || (e.pointerType === 'mouse' && e.button !== 0))
      return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    // a press on a protein may move it (after a few pixels); a second finger makes it a pinch
    const nodeEl = e.target.closest('.nw-n');
    if (pointers.size > 1) ndrag = null;
    else if (nodeEl && curL && svgEl()) {
      ndrag = { i: +nodeEl.dataset.nn, x: e.clientX, y: e.clientY, moved: false, el: nodeEl, ends: null, ux: 0, uy: 0 };
      drag = null;
      dragged = false;
      return;
    }
    const pts = [...pointers.values()];
    drag = {
      vz: UI.vz,
      box: curBox(),
      x: e.clientX,
      y: e.clientY,
      d: pts.length > 1 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0,
      mx: pts.length > 1 ? (pts[0].x + pts[1].x) / 2 : e.clientX,
      my: pts.length > 1 ? (pts[0].y + pts[1].y) / 2 : e.clientY,
      moved: false,
    };
    dragged = false;
  });
  document.addEventListener('pointermove', (e) => {
    if (ndrag && pointers.has(e.pointerId) && curL) {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const svg = svgEl(),
        rect = svg?.getBoundingClientRect();
      if (!rect || !rect.width) return;
      if (!ndrag.moved && Math.hypot(e.clientX - ndrag.x, e.clientY - ndrag.y) <= 4) return;
      ndrag.moved = dragged = true;
      const upp = curBox()[2] / rect.width,
        p0 = curL.pos[ndrag.i];
      ndrag.ends ||= endsOf(svg, ndrag.i);
      ndrag.ux = (e.clientX - ndrag.x) * upp;
      ndrag.uy = (e.clientY - ndrag.y) * upp;
      ndrag.el.setAttribute('transform', `translate(${ndrag.ux.toFixed(1)} ${ndrag.uy.toFixed(1)})`);
      ndrag.ends.forEach(([l, n]) => {
        l.setAttribute(`x${n}`, (p0[0] + ndrag.ux).toFixed(1));
        l.setAttribute(`y${n}`, (p0[1] + ndrag.uy).toFixed(1));
      });
      return;
    }
    if (!drag || !pointers.has(e.pointerId) || !curL) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const svg = svgEl(),
      rect = svg?.getBoundingClientRect();
    if (!rect || !rect.width) return;
    const pts = [...pointers.values()],
      b0 = drag.box,
      upp = b0[2] / rect.width;
    if (pts.length > 1 && drag.d) {
      // pinch: the zoom follows the fingers' distance, about the point between them
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
        mx = (pts[0].x + pts[1].x) / 2,
        my = (pts[0].y + pts[1].y) / 2,
        k0 = drag.vz ? drag.vz.k : 1,
        k = clampN(k0 * (d / drag.d), 1, MAXZ),
        w = curL.w / k,
        h = curL.h / k,
        ax = (drag.mx - rect.left) / rect.width,
        ay = (drag.my - rect.top) / rect.height,
        px = b0[0] + b0[2] * ax - (mx - drag.mx) * upp * (b0[2] / b0[2]),
        py = b0[1] + b0[3] * ay - (my - drag.my) * upp;
      drag.moved = dragged = true;
      return setVz(vzOfBox(curL, windowOf(curL, px - w * ax, py - h * ay, w, h)), false);
    }
    if (
      pts.length === 1 &&
      (UI.vz || drag.moved) &&
      (drag.moved || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 4)
    ) {
      drag.moved = dragged = true;
      const nb = [b0[0] - (e.clientX - drag.x) * upp, b0[1] - (e.clientY - drag.y) * upp, b0[2], b0[3]];
      setVz(vzOfBox(curL, windowOf(curL, ...nb)), false);
    }
  });
  const endPointer = (e) => {
    pointers.delete(e.pointerId);
    if (ndrag) {
      const nd = ndrag,
        M = cache.M;
      ndrag = null;
      if (nd.moved) setTimeout(() => (dragged = false), 0); // the click that ends a drag comes before this; none may follow
      if (nd.moved && M && M.nodes[nd.i] && curL && e.type === 'pointerup') {
        // kept as the shift from the layout's place, in units of the figure's scale
        const acc = M.nodes[nd.i].acc,
          cur = UI.mv[acc] || [0, 0];
        UI.mv[acc] = [Math.round(cur[0] + nd.ux / curL.k), Math.round(cur[1] + nd.uy / curL.k)];
        if (!UI.mv[acc][0] && !UI.mv[acc][1]) delete UI.mv[acc];
        UI.refocus = `.nw-n[data-nn="${nd.i}"]`;
        K.writeHash(false);
        K.render();
      } else if (nd.moved) K.render();
      return;
    }
    if (!pointers.size && drag) {
      if (drag.moved) setVz(UI.vz, true);
      drag = null;
    } else if (drag) {
      drag.box = curBox();
      drag.vz = UI.vz;
      const pts = [...pointers.values()];
      drag.x = pts[0].x;
      drag.y = pts[0].y;
      drag.d = 0;
    }
  };
  document.addEventListener('pointerup', endPointer);
  document.addEventListener('pointercancel', endPointer);
  // the click that ends a drag is not a click on what lay under the pointer
  document.addEventListener(
    'click',
    (e) => {
      if (dragged) {
        e.stopPropagation();
        e.preventDefault();
        dragged = false;
      }
    },
    true
  );
  // a wheel or a trackpad pinch zooms about the pointer, with Ctrl or Cmd held; without it the page scrolls as ever
  document.addEventListener(
    'wheel',
    (e) => {
      const fig = e.target.closest?.('.nw-fig');
      if (S.view !== 'network' || !fig || !(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const rect = svgEl().getBoundingClientRect();
      zoomBy(Math.exp(-e.deltaY * 0.0025), (e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height);
    },
    { passive: false }
  );
  // a phone's drawing zooms to one cluster: the viewBox runs to its outline over 250 ms (at once under reduced motion)
  function zoomBox(c) {
    const L = curL,
      ci = L.shown.indexOf(c);
    if (ci < 0) return [0, 0, L.w, L.h];
    const h = L.hulls[ci],
      x0 = Math.min(...h.map((p) => p[0])) - 8,
      y0 = Math.min(...h.map((p) => p[1])) - 8,
      x1 = Math.max(...h.map((p) => p[0])) + 8,
      y1 = Math.max(...h.map((p) => p[1])) + 8,
      aspect = L.w / L.h;
    let w = x1 - x0,
      hh = y1 - y0;
    if (w / hh < aspect) w = hh * aspect;
    else hh = w / aspect;
    const cx = (x0 + x1) / 2,
      cy = (y0 + y1) / 2;
    return [Math.max(0, cx - w / 2), Math.max(0, cy - hh / 2), w, hh];
  }
  function applyZoom(animate) {
    const svg = svgEl();
    if (!svg || !curL) return;
    const target = UI.zc >= 0 ? zoomBox(UI.zc) : [0, 0, curL.w, curL.h];
    svg.querySelectorAll('.nw-zl').forEach((n) => n.parentNode.remove());
    if (UI.zc >= 0 && cache.M) {
      // at this scale the names of the cluster's biggest proteins are drawn
      const M = cache.M,
        ids = M.nodes
          .map((n, i) => i)
          .filter((i) => M.nodes[i].c === UI.zc)
          .sort((a, b) => M.nodes[b].sites - M.nodes[a].sites)
          .slice(0, 8);
      svg.querySelector('.nw-top').innerHTML = ids
        .map((i) => {
          const rr = K.netlayout.radius(M.nodes[i].sz, curL.k);
          const zx = (curL.pos[i][0] + rr + 1).toFixed(1),
            zy = (curL.pos[i][1] + 2).toFixed(1);
          return `<g class="nw-ls" data-o="${zx} ${zy}"><text class="nw-zl" x="${zx}" y="${zy}" font-size="${(curL.gfs * 1.15).toFixed(1)}" font-weight="600" fill="var(--ink)" paint-order="stroke" stroke="var(--surface)" stroke-width="3" stroke-linejoin="round">${esc(M.nodes[i].gene)}</text></g>`;
        })
        .join('');
    }
    UI.vzFix = false;
    UI.vz = vzOfBox(curL, target);
    const from = (svg.getAttribute('viewBox') || '').split(/\s+/).map(Number);
    const set = (v) => {
      svg.setAttribute('viewBox', v.map((x) => +x.toFixed(2)).join(' '));
      counterScale(svg);
    };
    if (!animate || matchMedia('(prefers-reduced-motion: reduce)').matches || from.length !== 4) return set(target);
    const t0 = performance.now();
    const tick = (now) => {
      const u = Math.min(1, (now - t0) / 250),
        e = u * u * (3 - 2 * u);
      set(from.map((x, i) => x + (target[i] - x) * e));
      if (u < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  // the address keeps every setting of the figure, so that a link reproduces it and is readable: p= the pinned proteins
  // (comma-separated), clusters= their number, color=, score=, top= the number of proteins, sources=, names= the name source,
  // minsize= the smallest cluster, view=table, zoom= (and nf=, the genes to find, which the page keeps for the main
  // search). Only what differs from the site's defaults is written, and not while this page draws its own links.
  // The shorter names of earlier links (nk, nc, ns, nt, nx, nl, nm, nv, nz) and the spelling colour= are still read.
  const PARAMS = ['clusters', 'color', 'size', 'outline', 'score', 'top', 'sources', 'names', 'minsize', 'view'];
  const accOk = (a) => /^[A-Z0-9][A-Z0-9-]{3,19}$/.test(a);
  const LEGACY = {
    nk: 'clusters',
    nc: 'color',
    colour: 'color',
    ns: 'score',
    nt: 'top',
    nx: 'sources',
    nl: 'names',
    nm: 'minsize',
    nv: 'view',
    nz: 'zoom',
  };
  K.paramsIn.push((p) => {
    if (S.view !== 'network') return;
    Object.entries(LEGACY).forEach(([o, n]) => p.has(o) && !p.has(n) && p.set(n, p.get(o)));
    const pins = (p.get('p') || '').split(',').filter(accOk).slice(0, MAXPINS);
    if (pins.join() !== UI.pins.join()) {
      if (UI.topWas) UI.top = UI.topWas;
      Object.assign(UI, { nb: false, nbSet: null, topWas: null, nbWhy: '', fz: false, hi: -1 });
      cache = { key: '', M: null };
      UI.pins = pins;
      UI.fapply = pins.length === 1;
    }
    // the window on the drawing: zoom, then the centre as shares of the width and height (they hold on any screen)
    // a fourth field names the layout it was made in (d or p): the phone's drawing is laid out differently from the desktop's
    const nzs = (p.get('zoom') || '').split(','),
      nz = nzs.slice(0, 3).map(Number);
    UI.vz =
      nzs.length >= 3 && nz.every(Number.isFinite) && nz[0] > 1 && nz[0] <= MAXZ
        ? { k: nz[0], fx: clampN(nz[1], 0, 1), fy: clampN(nz[2], 0, 1) }
        : null;
    UI.vzK = UI.vz && /^[dp]$/.test(nzs[3] || '') ? nzs[3] : '';
    UI.vzFix = !!UI.vz; // the window is checked against the layout once it is drawn
    // edits: add= proteins added to the drawing, move= ACC:dx:dy for each moved protein, lshow= and lhide= names always or never
    // drawn, lsize= the size of names
    const accs = (k) => (p.get(k) || '').split(',').filter(accOk).slice(0, 60),
      mv = {};
    (p.get('move') || '').split(',').forEach((t) => {
      const [a, x, y] = t.split(':');
      if (accOk(a) && x !== '' && y !== '' && Number.isFinite(+x) && Number.isFinite(+y))
        mv[a] = [Math.round(+x), Math.round(+y)];
    });
    const add = accs('add');
    if (add.join() !== UI.add.join()) {
      UI.add = add;
      cache = { key: '', M: null };
      if (add.length) load('full');
    }
    UI.mv = mv;
    UI.lon = accs('lshow');
    UI.loff = accs('lhide');
    UI.lsz = ['s', 'l'].includes(p.get('lsize')) ? p.get('lsize') : 'm';
    if (PARAMS.some((k) => p.has(k))) {
      const g = (k) => p.get(k),
        n = (k, d) => (p.has(k) && Number.isFinite(+g(k)) ? +g(k) : d),
        next = {
          clusters:
            p.has('clusters') && +g('clusters') >= CR[0] && +g('clusters') <= CR[1] ? +g('clusters') : DEF.clusters,
          colour: p.has('color') && CB.some((c) => c.id === g('color')) ? g('color') : 'cluster',
          size: g('size') === 'sites' || g('size') === 'density' ? g('size') : DEF.size,
          outline: !!OUT && g('outline') !== 'none',
          score: OPT.steps.includes(n('score', -1)) ? n('score', DEF.score) : DEF.score,
          top: n('top', DEF.top) >= 20 && n('top', DEF.top) <= 1000 ? n('top', DEF.top) : DEF.top,
          src: p.has('sources')
            ? [
                ...new Set(
                  g('sources')
                    .split(',')
                    .map((t) =>
                      SRC.some((s) => s.id === t) ? SRC.findIndex((s) => s.id === t) : /^\d+$/.test(t) ? +t : -1
                    )
                    .filter((i) => i >= 0 && i < SRC.length)
                ),
              ].sort((a, b) => a - b)
            : DEF.src.slice(),
          label:
            n('names', DEF.label) >= 0 && n('names', DEF.label) < NC.labels.length ? n('names', DEF.label) : DEF.label,
          minc: n('minsize', DEF.minc) >= 2 ? n('minsize', DEF.minc) : DEF.minc,
          mode: g('view') === 'table' ? 'table' : 'network',
        };
      if (!next.src.length) next.src = DEF.src.slice();
      if (Object.keys(next).some((k) => JSON.stringify(next[k]) !== JSON.stringify(UI[k]))) {
        Object.assign(UI, next);
        cache = { key: '', M: null };
        if (
          UI.colour !== 'cluster' ||
          UI.label !== DEF.label ||
          UI.clusters !== DEF.clusters ||
          UI.top !== DEF.top ||
          UI.size !== DEF.size
        )
          load('full');
      }
    }
  });
  K.paramsOut.push((p) => {
    if (S.view !== 'network' || !K.nwWriting) return;
    if (UI.pins.length) p.set('p', UI.pins.join());
    if (UI.clusters !== DEF.clusters && UI.clusters) p.set('clusters', UI.clusters);
    if (UI.colour !== 'cluster') p.set('color', UI.colour);
    if (UI.size !== DEF.size) p.set('size', UI.size);
    if (OUT && !UI.outline) p.set('outline', 'none');
    if (UI.score !== DEF.score) p.set('score', UI.score);
    const top = UI.topWas ?? UI.top;
    if (top !== DEF.top) p.set('top', top);
    if (UI.src.join() !== DEF.src.join()) p.set('sources', UI.src.map((i) => SRC[i].id).join());
    if (UI.label !== DEF.label) p.set('names', UI.label);
    if (UI.minc !== DEF.minc) p.set('minsize', UI.minc);
    if (UI.mode === 'table') p.set('view', 'table');
    if (UI.vz)
      p.set('zoom', [UI.vz.k, UI.vz.fx, UI.vz.fy, UI.vzFix ? UI.vzK : layoutKind()].filter((v) => v !== '').join());
    if (UI.add.length) p.set('add', UI.add.join());
    const mv = Object.entries(UI.mv);
    if (mv.length) p.set('move', mv.map(([a, [x, y]]) => `${a}:${x}:${y}`).join());
    if (UI.lon.length) p.set('lshow', UI.lon.join());
    if (UI.loff.length) p.set('lhide', UI.loff.join());
    if (UI.lsz !== 'm') p.set('lsize', UI.lsz);
  });
  const writeHashOf = K.writeHash;
  K.writeHash = (push) => {
    K.nwWriting = true;
    try {
      return writeHashOf(push);
    } finally {
      K.nwWriting = false;
    }
  };
  // pin a protein (a click), or add it to the pins (Shift-click, up to five), or take it off; the address follows
  function setPins(next, push = true) {
    if (UI.topWas) UI.top = UI.topWas;
    Object.assign(UI, {
      pins: next.slice(0, MAXPINS),
      nb: false,
      nbSet: null,
      topWas: null,
      nbWhy: '',
      fz: false,
      hi: -1,
    });
    cache = { key: '', M: null };
    K.writeHash(push);
    K.render();
  }
  function unpinAll() {
    if (UI.topWas) UI.top = UI.topWas;
    Object.assign(UI, {
      pins: [],
      fz: false,
      fapply: false,
      hi: -1,
      zc: -1,
      topWas: null,
      nb: false,
      nbSet: null,
      nbWhy: '',
    });
    FOC = -1;
    PIN = new Set();
    cache = { key: '', M: null };
    K.writeHash(false);
    K.render();
  }
  // the drawing zoomed to the focused protein: a window of the figure centred on it, then the node takes focus
  function focusBox() {
    const svg = svgEl(),
      L = curL;
    if (!svg || !L || FOC < 0 || !L.pos[FOC]) return;
    const w = Math.max(L.w / 2.4, 220),
      h = (w * L.h) / L.w,
      c = L.pos[FOC],
      x = Math.max(0, Math.min(L.w - w, c[0] - w / 2)),
      y = Math.max(0, Math.min(L.h - h, c[1] - h / 2));
    UI.vzFix = false;
    UI.vz = vzOfBox(L, [x, y, w, h]);
    UI.fz = false;
    applyView();
    if (UI.ffocus) {
      UI.ffocus = false;
      const a = svg.querySelector(`.nw-n[data-nn="${FOC}"]`);
      a?.focus({ preventScroll: true });
      if (a) {
        const b = a.getBoundingClientRect();
        scrollBy({ top: b.top + b.height / 2 - innerHeight / 2, behavior: K.smooth() });
      }
    }
  }
  (K.afterRender ||= []).push(() => {
    if (S.view !== 'network') return;
    if (UI.zc >= 0) applyZoom(false);
    else if (UI.fz && FOC >= 0) focusBox();
    else applyView();
    if (UI.refocus) {
      document.querySelector(UI.refocus)?.focus({ preventScroll: true });
      UI.refocus = '';
    }
    K.writeHash(false); // the address says what the figure is, whichever way the page was reached
  });
  document.addEventListener(
    'toggle',
    (e) => {
      if (e.target.classList?.contains('nw-more')) UI.more = e.target.open;
    },
    true
  );
  const mq = matchMedia('(max-width: 760px)');
  mq.addEventListener?.('change', () => S.view === 'network' && K.render());
  // a protein's page: the link, and a small drawing of the protein in its cluster, made when it scrolls into view from the
  // default view's file (data/network.json, read once)
  // the proteins that have a link at the default score (one bit each, in the order of the protein list)
  const LINKED = (() => {
    try {
      const b = atob(NC.linked || '');
      return Uint8Array.from(b, (c) => c.charCodeAt(0));
    } catch (e) {
      return null;
    }
  })();
  const hasLinks = (p) => !LINKED || !LINKED.length || p.i == null || !!(LINKED[p.i >> 3] & (1 << (p.i & 7)));
  const previewSlot = (p) =>
    NC.protein_preview === false || NC.protein_link === false || !hasLinks(p)
      ? ''
      : `<span class="nw-prev" data-nw-prev="${esc(p.acc)}" data-href="${esc(K.net.link(p.acc))}"></span>`;
  (K.protActions ||= []).push((p) => {
    if (NC.protein_link === false || !hasLinks(p)) return '';
    const href = esc(K.net.link(p.acc));
    return (
      `<a class="btn small" href="${href}" title="Open the network with ${esc(p.gene || p.acc)} shown, its cluster lit">See in network</a>` +
      // the small drawing sits in the Network section of the Protein interactions fold (kit-pnet.js)
      (K.pix ? '' : previewSlot(p))
    );
  });
  // the protein page's STRING card links here: this protein as the selection, drawn with its partners (a protein the sources do not link has none)
  // the one address of a protein in the network (it pinned and its cluster lit); every link to it is built here
  K.net = { link: (acc) => K.link('network', '', { p: acc }), previewSlot: (p) => previewSlot(p) };
  K.netHref = (p) => (NC.protein_link === false || !hasLinks(p) ? '' : K.net.link(p.acc));
  let viewP = null;
  const loadViewFile = () =>
    (viewP ||= fetch(NC.files.view)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j) => (FILE.view ||= j)));
  // the drawing: the protein, its partners in its cluster (15 at most, most sites first), the links among them, the cluster's
  // name beside it in its colour; the same drawing code as the figure, at a small size
  function previewHtml(j, acc, href) {
    const i = j.nodes.findIndex((n) => sameAcc(n, acc));
    if (i < 0) return '';
    const view = { gene: j.gene, sites: j.sites, comm: j.comm, edges: j.edges, labels: j.labels },
      c = j.comm[i],
      sl = K.netcore.previewSlice(view, i);
    const sub = {
      gene: sl.nodes.map((g) => j.gene[g]),
      sites: sl.nodes.map((g) => (j.size || j.sites)[g]),
      comm: sl.nodes.map(() => 0),
      edges: sl.edges,
      labels: [j.labels[c]],
    };
    const pos = K.netlayout.positions(sub, 'desktop', 1, 1);
    let L = K.netlayout.finish(sub, pos, 'desktop'),
      s = 1;
    for (let n = 0; n < 2; n++) {
      s = Math.min(2.4, 300 / L.w, 190 / L.h);
      L = K.netlayout.finish(sub, pos, 'desktop', 12.5 / s, 10.5 / s);
    }
    s = Math.min(2.4, 300 / L.w, 190 / L.h);
    L.clabels.forEach((l) => (l.count = `${sl.nodes.length} shown of ${j.labels[c].n} in the cluster`));
    const shown = j.labels
        .map((l, k) => k)
        .filter((k) => j.labels[k].n >= OPT.min_cluster)
        .slice(0, OPT.max_shown || NCOL),
      rank = shown.indexOf(c),
      term = j.labels[c].term,
      sn = K.netlayout.shortName(term);
    const MM = {
        nodes: sl.nodes.map((g) => ({
          acc: j.nodes[g],
          gene: j.gene[g],
          sites: j.sites[g],
          sz: (j.size || j.sites)[g],
          rl: j.role ? j.role[g] : -1,
          c: 0,
          g: -1,
        })),
        edges: sl.edges,
        labels: [j.labels[c]],
      },
      CLm = {
        list: [
          {
            c: 0,
            n: j.labels[c].n,
            other: rank < 0,
            rank,
            slot: rank < 0 ? -1 : rank % NCOL,
            term,
            short: sn,
            l: j.labels[c],
            name: term || `Cluster ${c + 1}`,
            label: sn || `Cluster ${c + 1}`,
          },
        ],
        shown: [0],
      };
    const svg = svgOf(MM, CLm, L, false, { focus: 0 }).svg;
    return (
      `<a class="nw-prev-a" href="${href}" aria-label="${esc(j.gene[i])} among ${int(j.labels[c].n)} proteins of its cluster${term ? ', ' + esc(term) : ''}; open the network">` +
      `<svg class="nw-prev-svg" width="${Math.round(L.w * s)}" height="${Math.round(L.h * s)}" viewBox="0 0 ${L.w} ${L.h}" role="img" aria-hidden="true">${svg}</svg></a>` +
      `<span class="nw-prev-cap muted" data-in="${sl.partners}" data-shown="${sl.nodes.length - 1}">${int(sl.partners)} of ${esc(j.gene[i])}’s STRING partners are in this cluster; ${int(sl.nodes.length - 1)} shown</span>`
    );
  }
  // the partners line of a card points to the protein's partners in all (kit-pix.js owns that count)
  // the one-protein selection note names the protein's STRING partners in all, the count its protein page gives (kit-pix.js)
  (K.afterRender ||= []).push(() => {
    document.querySelectorAll('[data-nw-pn]:not([data-done])').forEach((el) => {
      if (!(K.card?.load && K.pix?.partnersOf)) return;
      el.dataset.done = '1';
      K.card.load(el.dataset.nwPn).then(
        (tb) => {
          const n = K.pix.partnersOf(tb).length,
            k = +el.dataset.np;
          if (n >= k && el.isConnected)
            el.textContent = `${int(k)} of its ${int(n)} STRING ${plural(n, 'partner', 'partners')} that ${plural(k, 'has', 'have')} ${W.marks}`;
        },
        () => {}
      );
    });
  });
  (K.afterRender ||= []).push(() => {
    document.querySelectorAll('[data-nw-ix]:not([data-done])').forEach((el) => {
      el.dataset.done = '1';
      K.pix?.countNote(el.dataset.nwIx).then(
        (h) => {
          if (h && el.isConnected) el.innerHTML = `· ${h}`;
        },
        () => {}
      );
    });
  });
  (K.afterRender ||= []).push(() => {
    const els = [...document.querySelectorAll('.nw-prev:not([data-done])')];
    if (!els.length) return;
    const fill = (el) => {
      if (el.dataset.done) return;
      el.dataset.done = '1';
      loadViewFile().then(
        (j) => {
          if (!el.isConnected) return;
          el.innerHTML = previewHtml(j, el.dataset.nwPrev, el.dataset.href);
          // the caption's total is the protein's STRING partners in all (the partner table kit-pix.js reads)
          const cap = el.querySelector('.nw-prev-cap');
          if (cap && K.card?.load && K.pix?.partnersOf)
            K.card.load(el.dataset.nwPrev).then(
              (tb) => {
                const n = K.pix.partnersOf(tb).length;
                if (n >= +cap.dataset.in && cap.isConnected)
                  cap.textContent = `${int(+cap.dataset.in)} of its ${int(n)} STRING partners are in this cluster; ${int(+cap.dataset.shown)} shown`;
              },
              () => {}
            );
        },
        () => {}
      );
    };
    if (!('IntersectionObserver' in window)) return els.forEach(fill);
    const io = new IntersectionObserver(
      (ents) =>
        ents.forEach((en) => {
          if (en.isIntersecting) {
            io.unobserve(en.target);
            fill(en.target);
          }
        }),
      { rootMargin: '200px' }
    );
    els.forEach((el) => io.observe(el));
  });
  K.clicks.push(
    [
      '[data-nw-mksel]',
      () => {
        const g = findIn(UI.find, cache.M?.nodes || []);
        setFind('');
        S.q = g.tokens.join(' ');
        K.writeHash(true);
        K.render();
      },
    ],
    [
      '[data-nw-add]',
      (el) => {
        UI.add = [...new Set([...UI.add, ...el.dataset.nwAdd.split(',').filter(accOk)])];
        K.writeHash(true);
        K.render();
      },
    ],
    [
      '[data-nw-unadd]',
      (el) => {
        const a = el.dataset.nwUnadd;
        UI.add = UI.add.filter((x) => x !== a);
        delete UI.mv[a];
        K.writeHash(true);
        K.render();
      },
    ],
    [
      '[data-nw-name]',
      (el) => {
        const a = el.dataset.nwName,
          on = el.dataset.nwShow === '1';
        UI.lon = UI.lon.filter((x) => x !== a);
        UI.loff = UI.loff.filter((x) => x !== a);
        (on ? UI.lon : UI.loff).push(a);
        K.writeHash(false);
        K.render();
      },
    ],
    [
      '[data-nw-termclear]',
      () => {
        UI.term = -1;
        K.render();
      },
    ],
    [
      '[data-nw-findclear]',
      () => {
        setFind('');
        K.writeHash(true);
        K.render();
      },
    ],
    ['[data-nw-fclear],[data-nw-topback],[data-nw-unpinall]', () => unpinAll()],
    [
      '[data-nw-unpin]',
      (el) =>
        setPins(
          UI.pins.filter((a) => !sameAcc(a, el.dataset.nwUnpin)),
          false
        ),
    ],
    [
      '[data-nw-score]',
      (el) => {
        UI.score = +el.dataset.nwScore;
        UI.fz = false;
        again();
      },
    ],
    [
      '[data-nw-row]',
      (el) => {
        const c = +el.dataset.nwRow;
        if (UI.hi === c && UI.zc !== c) UI.zc = c;
        else if (UI.zc === c) {
          UI.hi = -1;
          UI.zc = -1;
        } else {
          UI.hi = c;
          UI.zc = -1;
        }
        K.render();
      },
    ],
    [
      '.nw-cl,.nw-hl',
      (el) => {
        const c = +el.closest('[data-nwc]').dataset.nwc;
        UI.hi = UI.hi === c ? -1 : c;
        if (el.closest('.nw-cl')) UI.refocus = `.nw-cl[data-nwc="${c}"]`;
        K.render();
      },
    ],
    [
      '[data-nw-view]',
      (el) => {
        UI.mode = el.dataset.nwView;
        K.writeHash(false);
        K.render();
      },
    ],
    ['[data-nw-zoom]', (el) => zoomBy(+el.dataset.nwZoom > 0 ? 1.6 : 1 / 1.6)],
    [
      '[data-nw-fitpin]',
      () => {
        if (!curL) return;
        UI.zc = -1;
        setVz(vzOfBox(curL, fitPinnedBox()));
        showFigure();
      },
    ],
    [
      '[data-nw-vreset]',
      () => {
        UI.zc = -1;
        setVz(null);
        showFigure();
      },
    ],
    [
      '[data-nw-reset]',
      () => {
        Object.assign(UI, {
          ...DEF,
          src: DEF.src.slice(),
          hi: -1,
          vz: null,
          xf: 'fit',
          pins: [],
          mv: {},
          add: [],
          lon: [],
          loff: [],
          lsz: 'm',
          fz: false,
          zc: -1,
          topWas: null,
          nb: false,
          nbSet: null,
          mode: 'network',
        });
        cache = { key: '', M: null };
        setFind('');
        K.writeHash(false);
        again();
      },
    ],
    [
      '.nw-n',
      (el, e) => {
        if (e.metaKey || e.ctrlKey || e.altKey || e.button) return; // the browser's own: a new tab
        const M = cache.M;
        if (!M || M.wait) return;
        const i = +el.dataset.nn,
          acc = M.nodes[i].acc,
          at = UI.pins.findIndex((a) => sameAcc(a, acc));
        if (e.shiftKey) {
          e.preventDefault();
          UI.refocus = `.nw-n[data-nn="${i}"]`;
          return setPins(at >= 0 ? UI.pins.filter((a) => !sameAcc(a, acc)) : [...UI.pins, acc]);
        }
        if (at >= 0) return; // a second click on a pinned protein opens its page
        e.preventDefault();
        UI.refocus = `.nw-n[data-nn="${i}"]`;
        setPins([acc]);
      },
    ],
    [
      '[data-nwexp]',
      (btn) => {
        if (btn.dataset.nwexp !== 'tsv') showExportFrame();
        return K.exportFigure(
          btn.dataset.nwexp,
          exportFrame,
          `${D.site.id}_network${UI.pins.length ? '_pinned' : K.sel?.active() ? '_selection' : ''}`,
          btn,
          tsv
        );
      },
    ]
  );
  K.tips.push(
    [
      '.nw-n',
      (el) => {
        const M = cache.M;
        return M && !M.wait ? tipOf(M, clusters(M), +el.dataset.nn) : '';
      },
    ],
    [
      '[data-nwc]',
      (el) => {
        const M = cache.M;
        return M && !M.wait ? tipOfCluster(M, clusters(M), +el.dataset.nwc) : '';
      },
    ]
  );
  // ---- registration -------------------------------------------------------------------------------------------------------------
  K.views.network = { follows: true, render: view, title: () => K.tabName('network', TITLE) };
  K.tabs.push(() => ['network', TITLE, K.sel?.active() ? 'selection' : null]);
  (K.tabIcons ||= {}).network =
    '<svg class="tab-ico" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" aria-hidden="true"><circle cx="5" cy="7" r="2"/><circle cx="12" cy="17" r="2"/><circle cx="19" cy="6" r="2"/>' +
    '<circle cx="19" cy="17" r="1.6"/><path d="M6.7 8.2l4 7M7 7l10-.7M13.8 16.5l3.8.3M18.6 8l.2 7.4"/></svg>';
  K.sections.network = () => [['view', TITLE, 1, K.link('network')]];
  (K.methods ||= []).push({
    id: 'network',
    title: TITLE,
    html: () => `<section id="m-q-network" class="qm"><h3>${esc(TITLE)}</h3>${methodHtml()}</section>`,
  });
  if (NC.tile?.section)
    (K.ovTiles ||= []).push({
      section: NC.tile.section,
      html: () => {
        const d = NC.default || {};
        return (
          `<article class="tile nw-tile" data-nw-tile tabindex="0"><header><h3>${esc(NC.tile.title || TITLE)}</h3><span class="chev" aria-hidden="true">›</span></header>` +
          `<p class="tsub">${esc(NC.tile.text || '')}</p>` +
          `<p class="nw-chips">${(d.top_labels || []).map((t) => `<span>${esc(t)}</span>`).join('')}</p>` +
          `<p class="tfoot"><span class="muted">${int(d.nodes || 0)} proteins, ${int(d.clusters || 0)} clusters</span> <a href="${esc(K.link('network'))}">Open the network →</a></p></article>`
        );
      },
    });
  K.clicks.push([
    '[data-nw-tile]',
    (el, e) => {
      if (e.target.closest('a')) return;
      K.go('network');
    },
  ]);
});
