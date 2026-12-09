/* The network view's arithmetic (website.network), without a document: Louvain clustering (Blondel et al. 2008), each
   cluster's most enriched term, and the network of a selection or of other options. It is the twin of ptmcontext/web/network.py
   (louvain, label_clusters, make_view): the same steps in the same order on the same integers, so that the page's network
   and the file the build wrote for the default agree; tests/test_network.py runs both on one graph. K.netcore =
   { louvain(n, edges, resolution), labelClusters(comm, ann, terms, opt), makeView(full, opt, select, enabled) }.
   A module of the site kit. */
(window.PTMC_MODULES ||= []).push((K) => {
  'use strict';
  const EPS = 1e-12;
  // communities of n nodes for edges [i, j, w] (integer weights): nodes in index order, a node moves to the neighbouring
  // community of the largest gain (ties to the lower number) and stays unless a move gains more than EPS; communities are
  // numbered by size, then by their lowest node index
  function louvain(n, edges, resolution) {
    const adj = Array.from({ length: n }, () => new Map());
    for (const [i, j, w] of edges) {
      if (i === j) continue;
      adj[i].set(j, (adj[i].get(j) || 0) + w);
      adj[j].set(i, (adj[j].get(i) || 0) + w);
    }
    const sorted = (m) => [...m.entries()].sort((a, b) => a[0] - b[0]);
    let nbrs = adj.map(sorted),
      loop = new Array(n).fill(0),
      nodeComm = Array.from({ length: n }, (_, i) => i);
    for (let level = 0; level < 100; level++) {
      const size = nbrs.length,
        deg = nbrs.map((l, i) => l.reduce((s, [, w]) => s + w, 0) + loop[i]),
        m2 = deg.reduce((s, d) => s + d, 0);
      if (m2 === 0) break;
      const comm = Array.from({ length: size }, (_, i) => i),
        tot = deg.slice();
      let movedAny = false;
      for (let sweep = 0; sweep < 100; sweep++) {
        let moved = false;
        for (let i = 0; i < size; i++) {
          const ci = comm[i],
            wc = new Map();
          for (const [j, w] of nbrs[i]) wc.set(comm[j], (wc.get(comm[j]) || 0) + w);
          tot[ci] -= deg[i];
          let best = ci,
            bestGain = (wc.get(ci) || 0) - (resolution * tot[ci] * deg[i]) / m2;
          for (const c of [...wc.keys()].sort((a, b) => a - b)) {
            if (c === ci) continue;
            const gain = wc.get(c) - (resolution * tot[c] * deg[i]) / m2;
            if (gain > bestGain + EPS) {
              best = c;
              bestGain = gain;
            }
          }
          tot[best] += deg[i];
          comm[i] = best;
          if (best !== ci) moved = movedAny = true;
        }
        if (!moved) break;
      }
      if (!movedAny) break;
      const first = new Map();
      for (let i = 0; i < size; i++) if (!first.has(comm[i])) first.set(comm[i], i);
      const order = [...first.keys()].sort((a, b) => first.get(a) - first.get(b)),
        renum = new Map(order.map((c, k) => [c, k])),
        nxt = order.map(() => new Map()),
        nloop = new Array(order.length).fill(0);
      for (let i = 0; i < size; i++) {
        const ci = renum.get(comm[i]);
        nloop[ci] += loop[i];
        for (const [j, w] of nbrs[i]) {
          const cj = renum.get(comm[j]);
          if (ci === cj) nloop[ci] += w;
          else nxt[ci].set(cj, (nxt[ci].get(cj) || 0) + w);
        }
      }
      nodeComm = nodeComm.map((c) => renum.get(comm[c]));
      nbrs = nxt.map(sorted);
      loop = nloop;
    }
    const sizes = new Map(),
      low = new Map();
    nodeComm.forEach((c, i) => {
      sizes.set(c, (sizes.get(c) || 0) + 1);
      if (!low.has(c)) low.set(c, i);
    });
    const rank = new Map(
      [...sizes.keys()].sort((a, b) => sizes.get(b) - sizes.get(a) || low.get(a) - low.get(b)).map((c, k) => [c, k])
    );
    return nodeComm.map((c) => rank.get(c));
  }
  // a chosen number of clusters: of the resolutions 0.25 and then 24 steps of 15% (by repeated multiplication, as in
  // network.py), the partition whose number of clusters (communities of min_cluster or more proteins) is closest to the
  // target; of equal distance the resolution nearest the default one (in ratio), then the lower
  function communities(n, edges, opt) {
    if (!opt.clusters) return louvain(n, edges, opt.resolution);
    let best = null,
      res = 0.25;
    for (let k = 0; k < 24; k++, res = res * 1.15) {
      const comm = louvain(n, edges, res),
        size = new Map();
      comm.forEach((c) => size.set(c, (size.get(c) || 0) + 1));
      let count = 0;
      size.forEach((v) => v >= opt.min_cluster && count++);
      const d = Math.abs(count - opt.clusters),
        e = Math.abs(Math.log(res / opt.resolution));
      if (best === null || d < best[0] || (d === best[0] && e < best[1])) best = [d, e, comm];
    }
    return best[2];
  }
  // each cluster's term: the smallest q (Benjamini-Hochberg over the terms tested in the cluster; equal to 1e-9 relative)
  // among the terms with min_overlap or more of its proteins that annotate min_term or more of the network's N proteins and
  // at most max_fraction of them (one-sided hypergeometric p against all the network's proteins), a tie going to the deeper
  // term, then the smaller p, the term with fewer proteins, the name; no label above max_q. With opt.label set, only the
  // terms of that source (a term's second item)
  const shortTerm = (t) => {
    const s = String(t || '')
      .replace(/\s*\([^)]*\)/g, '')
      .split(/,?\s+via\s+|,\s+/)[0]
      .trim();
    return s || String(t || '');
  };
  // bg ({N: proteins of each source's background, M: proteins of it each term annotates}, from backgroundOf) is the background
  // of the test and of the min_term and max_fraction rules; without it the proteins of the view are
  // the background the terms are tested against (opt.background): drawn (null), site (every protein the network can draw) or
  // proteome (the whole annotated proteome, counted when the network was made: full.bg; the site's own without it)
  function backgroundOf(full, opt) {
    const mode = opt.background || 'proteome';
    if (mode === 'drawn') return null;
    if (mode === 'proteome' && full.bg) return full.bg;
    const nSrc = full.terms.reduce((a, t) => Math.max(a, t[1] + 1), 0),
      M = full.terms.map(() => 0);
    full.ann.forEach((a) => a.forEach((t) => M[t]++));
    return { N: new Array(nSrc).fill(full.acc ? full.acc.length : full.nodes.length), M };
  }
  function labelClusters(comm, ann, terms, opt, bg) {
    const N = comm.length,
      members = [];
    comm.forEach((c, i) => (members[c] ||= []).push(i));
    const count = new Map();
    ann.forEach((a) => a.forEach((t) => count.set(t, (count.get(t) || 0) + 1)));
    if (bg) count.forEach((m, t) => count.set(t, bg.M[t]));
    const Nt = (t) => (bg ? bg.N[terms[t][1]] : N);
    const ex = new Set(opt.exclude || []),
      ok = new Set();
    count.forEach((m, t) => {
      if (
        m >= opt.min_term &&
        m / Nt(t) <= opt.max_fraction &&
        (opt.label == null || terms[t][1] === opt.label) &&
        !ex.has(terms[t][2]) &&
        !ex.has(terms[t][0])
      )
        ok.add(t);
    });
    const usedIds = new Set(),
      usedNames = new Set();
    const rows = members.map((mem) => {
      const n = mem.length,
        kOf = new Map();
      mem.forEach((i) => ann[i].forEach((t) => ok.has(t) && kOf.set(t, (kOf.get(t) || 0) + 1)));
      const tested = [...kOf.keys()].filter((t) => kOf.get(t) >= opt.min_overlap).sort((a, b) => a - b);
      if (!tested.length) return { n, term: null };
      const ps = tested.map((t) => window.PTMC_STATS.hyperSF(kOf.get(t), Nt(t), count.get(t), n)),
        qs = window.PTMC_STATS.bh(ps);
      const dp = (j) => terms[tested[j]][3] || 0,
        cnt = (j) => count.get(tested[j]),
        nm = (j) => terms[tested[j]][0],
        // does tested[x] beat tested[y] on equal q: deeper, then smaller p, fewer proteins, name
        wins = (x, y) =>
          dp(x) !== dp(y)
            ? dp(x) > dp(y)
            : ps[x] !== ps[y]
              ? ps[x] < ps[y]
              : cnt(x) !== cnt(y)
                ? cnt(x) < cnt(y)
                : nm(x) < nm(y);
      let remaining = tested.map((_, j) => j);
      while (remaining.length) {
        let best = remaining[0];
        for (const j of remaining.slice(1)) {
          const same = Math.abs(qs[j] - qs[best]) <= 1e-9 * Math.max(qs[j], qs[best]);
          if (same ? wins(j, best) : qs[j] < qs[best]) best = j;
        }
        if (!(qs[best] <= opt.max_q)) break;
        const t = tested[best],
          name = shortTerm(terms[t][0]);
        // the term must hold for a fair share of the cluster, and no term names two clusters
        if (kOf.get(t) / n >= opt.min_coverage && !usedIds.has(terms[t][2]) && !usedNames.has(name)) {
          usedIds.add(terms[t][2]);
          usedNames.add(name);
          return {
            n,
            term: terms[t][0],
            id: terms[t][2],
            source: terms[t][1],
            p: ps[best],
            q: qs[best],
            k: kOf.get(t),
            M: count.get(t),
            N: Nt(t),
          };
        }
        remaining = remaining.filter((j) => j !== best);
      }
      if (opt.thin_term !== 'genes') {
        // no term holds for a fair share: the significant term of the smallest q (tie: larger share), shown with its share
        const cand = tested
          .map((_, j) => j)
          .filter(
            (j) =>
              qs[j] <= opt.max_q && !usedIds.has(terms[tested[j]][2]) && !usedNames.has(shortTerm(terms[tested[j]][0]))
          );
        if (cand.length) {
          let j = cand[0];
          for (const x of cand.slice(1)) {
            const same = Math.abs(qs[x] - qs[j]) <= 1e-9 * Math.max(qs[x], qs[j]);
            const k1 = kOf.get(tested[x]),
              k0 = kOf.get(tested[j]);
            if (same ? k1 > k0 || (k1 === k0 && wins(x, j)) : qs[x] < qs[j]) j = x;
          }
          const t = tested[j];
          usedIds.add(terms[t][2]);
          usedNames.add(shortTerm(terms[t][0]));
          return {
            n,
            term: terms[t][0],
            id: terms[t][2],
            source: terms[t][1],
            p: ps[j],
            q: qs[j],
            k: kOf.get(t),
            M: count.get(t),
            N: Nt(t),
            thin: true,
          };
        }
      }
      if (opt.weak_p > 0) {
        // nothing is significant after correction (a selection's own background is rich in what it is about): the term of
        // the smallest p that holds for a fair share and has p <= weak_p, written with its q
        const cand = tested
          .map((_, j) => j)
          .filter(
            (j) =>
              ps[j] <= opt.weak_p &&
              kOf.get(tested[j]) / n >= opt.min_coverage &&
              !usedIds.has(terms[tested[j]][2]) &&
              !usedNames.has(shortTerm(terms[tested[j]][0]))
          );
        if (cand.length) {
          let j = cand[0];
          for (const x of cand.slice(1)) {
            if (
              ps[x] !== ps[j]
                ? ps[x] < ps[j]
                : dp(x) !== dp(j)
                  ? dp(x) > dp(j)
                  : cnt(x) !== cnt(j)
                    ? cnt(x) < cnt(j)
                    : nm(x) < nm(j)
            )
              j = x;
          }
          const t = tested[j];
          usedIds.add(terms[t][2]);
          usedNames.add(shortTerm(terms[t][0]));
          return {
            n,
            term: terms[t][0],
            id: terms[t][2],
            source: terms[t][1],
            p: ps[j],
            q: qs[j],
            k: kOf.get(t),
            M: count.get(t),
            N: Nt(t),
            weak: true,
          };
        }
      }
      return { n, term: null };
    });
    // the three terms of the smallest q each cluster was tested on (term, proteins of the cluster, proteins of the background, q),
    // for the cluster's tooltip: the chosen term is among them or is named by the row
    members.forEach((mem, c) => {
      const kOf = new Map();
      mem.forEach((i) => ann[i].forEach((t) => ok.has(t) && kOf.set(t, (kOf.get(t) || 0) + 1)));
      const tested = [...kOf.keys()].filter((t) => kOf.get(t) >= opt.min_overlap).sort((a, b) => a - b);
      if (!tested.length) return;
      const ps = tested.map((t) => window.PTMC_STATS.hyperSF(kOf.get(t), Nt(t), count.get(t), mem.length)),
        qs = window.PTMC_STATS.bh(ps);
      rows[c].top = tested
        .map((t, j) => j)
        .sort((x, y) => qs[x] - qs[y] || ps[x] - ps[y] || (terms[tested[x]][0] < terms[tested[y]][0] ? -1 : 1))
        .slice(0, 3)
        .map((j) => [terms[tested[j]][0], kOf.get(tested[j]), count.get(tested[j]), qs[j]]);
    });
    return rows;
  }
  // the sources a view uses until the reader chooses (all but those marked off), and the bits of the scored ones
  const defaultSources = (cfg) => cfg.map((s, i) => (s.off ? -1 : i)).filter((i) => i >= 0);
  const pairsBitOf = (cfg) => cfg.reduce((m, s, i) => (s.kind === 'pairs' ? m | (1 << i) : m), 0);
  // the network for the options. full: { sources, nodes: [[acc, gene, sites]], edges: [[a, b, flags, score]], terms, ann };
  // select: a Set of node indexes or null; enabled: the sources' indexes (default all)
  function makeView(full, opt, select, enabled) {
    const cfg = full.sources,
      en = enabled || defaultSources(cfg),
      mask = en.reduce((m, i) => m | (1 << i), 0),
      pairsBit = pairsBitOf(cfg),
      nodes = full.nodes;
    const cand = nodes.map((_, i) => i).filter((i) => !select || select.has(i));
    cand.sort((a, b) => {
      const x = nodes[a],
        y = nodes[b];
      return y[2] - x[2] || (x[1] < y[1] ? -1 : x[1] > y[1] ? 1 : 0) || (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0);
    });
    const keep = new Set(cand.slice(0, opt.top)),
      edges = [];
    for (const [a, b, f0, score] of full.edges) {
      if (!keep.has(a) || !keep.has(b)) continue;
      let fl = f0 & mask,
        w = 0;
      if (fl & pairsBit && score >= opt.min_score) w = score;
      else fl &= ~pairsBit;
      cfg.forEach((s, i) => {
        if ((s.kind === 'groups' || s.kind === 'functional') && fl & (1 << i)) w = Math.max(w, s.weight);
      });
      if (w) edges.push([a, b, fl, score, w]);
    }
    const live = [...new Set(edges.flatMap((e) => [e[0], e[1]]))].sort((a, b) => a - b),
      pos = new Map(live.map((g, k) => [g, k])),
      comm = communities(
        live.length,
        edges.map((e) => [pos.get(e[0]), pos.get(e[1]), e[4]]),
        opt
      );
    const out = {
      nodes: live,
      edges: edges.map((e) => [pos.get(e[0]), pos.get(e[1]), e[2], e[3]]),
      comm,
      labels: labelClusters(
        comm,
        live.map((g) => full.ann[g]),
        full.terms,
        opt,
        backgroundOf(full, opt)
      ),
    };
    // the three proteins with most sites of each cluster: its name when no term names it
    const byC = [];
    live.forEach((g, i) => (byC[comm[i]] ||= []).push(g));
    out.labels.forEach((row, c) => {
      row.genes = (byC[c] || [])
        .slice()
        .sort((x, y) => {
          const p = full.nodes[x],
            q = full.nodes[y];
          return q[2] - p[2] || (p[1] < q[1] ? -1 : p[1] > q[1] ? 1 : 0) || (p[0] < q[0] ? -1 : p[0] > q[0] ? 1 : 0);
        })
        .slice(0, 3)
        .map((g) => full.nodes[g][1]);
    });
    return out;
  }
  // where a protein is, for a link that opens the network at it: its place in `full` (by accession, isoforms by the base one),
  // and what has to change for the default view to hold it. status: 'unknown' (not a node of the network at all), 'none' (no
  // link in the enabled sources at any score), 'score' (a link only below the score: lowerTo is the highest step that has
  // one), 'ok' (a link at the score: `need` is how many proteins, taken by most sites, the view must hold so that the protein
  // and its best-placed partner are in it; `partners` are its partners at the score)
  // the partners of node gi at a score, in the enabled sources: a scored link at or above the score, or a shared group
  function partnersOf(full, gi, score, enabled) {
    const cfg = full.sources,
      en = enabled || defaultSources(cfg),
      mask = en.reduce((m, i) => m | (1 << i), 0),
      pairsBit = pairsBitOf(cfg),
      out = [];
    for (const [a, b, f0, sc] of full.edges) {
      if (a !== gi && b !== gi) continue;
      if ((f0 & mask & pairsBit && sc >= score) || f0 & mask & ~pairsBit) out.push(a === gi ? b : a);
    }
    return out;
  }
  // the links of node gi to the nodes in `drawn` (a Map or Set of node indexes of `full`), by the rule makeView draws links by:
  // [[other node, flags, score, weight]], the strongest first
  function linksTo(full, opt, enabled, gi, drawn) {
    const cfg = full.sources,
      en = enabled || defaultSources(cfg),
      mask = en.reduce((m, i) => m | (1 << i), 0),
      pairsBit = pairsBitOf(cfg),
      out = [];
    for (const [a, b, f0, score] of full.edges) {
      if (a !== gi && b !== gi) continue;
      const o = a === gi ? b : a;
      if (o === gi || !drawn.has(o)) continue;
      let fl = f0 & mask,
        w = 0;
      if (fl & pairsBit && score >= opt.min_score) w = score;
      else fl &= ~pairsBit;
      cfg.forEach((s, i) => {
        if ((s.kind === 'groups' || s.kind === 'functional') && fl & (1 << i)) w = Math.max(w, s.weight);
      });
      if (w) out.push([o, fl, score, w]);
    }
    return out.sort((x, y) => y[3] - x[3] || y[2] - x[2] || x[0] - y[0]);
  }
  function focusPlan(full, opt, acc, enabled) {
    const base = (a) => String(a).split('-')[0],
      gi = full.nodes.findIndex((n) => n[0] === acc || base(n[0]) === base(acc));
    if (gi < 0) return { status: 'unknown' };
    const partners = (score) => partnersOf(full, gi, score, enabled);
    const here = partners(opt.min_score);
    if (!here.length) {
      const lower = (opt.steps || []).filter((s) => s < opt.min_score).sort((x, y) => y - x);
      const to = lower.find((s) => partners(s).length);
      return to ? { status: 'score', lowerTo: to, gi } : { status: 'none', gi };
    }
    const order = full.nodes
        .map((_, i) => i)
        .sort((x, y) => {
          const p = full.nodes[x],
            q = full.nodes[y];
          return q[2] - p[2] || (p[1] < q[1] ? -1 : p[1] > q[1] ? 1 : 0) || (p[0] < q[0] ? -1 : p[0] > q[0] ? 1 : 0);
        }),
      rank = new Map(order.map((g, r) => [g, r]));
    const need = Math.max(rank.get(gi), Math.min(...here.map((g) => rank.get(g)))) + 1;
    return { status: 'ok', need, gi, rank: rank.get(gi), partners: [...new Set(here)] };
  }
  // the genes of a pasted list (separated by commas, spaces, semicolons or line breaks; symbols or accessions) and which of them
  // the nodes hold: { tokens, hits: Set of node indexes, found: tokens that are nodes, missing: tokens that are not }; a token
  // that is no node's name is read as another name of a protein when `lookup` is given
  function findGenes(text, nodes, lookup) {
    const tokens = [
        ...new Set(
          String(text || '')
            .split(/[\s,;]+/)
            .filter(Boolean)
        ),
      ],
      at = new Map();
    nodes.forEach((n, i) => {
      for (const k of [n.gene, n.acc, String(n.acc).split('-')[0]])
        if (k && !at.has(k.toUpperCase())) at.set(k.toUpperCase(), i);
    });
    const hits = new Set(),
      found = [],
      missing = [];
    for (const t of tokens) {
      let i = at.get(t.toUpperCase());
      // another name for a protein (the main search's aliases): `lookup(token)` is { ps: [proteins with .acc] } or null
      if (i == null && lookup) {
        const r = lookup(t);
        for (const q of r?.ps || []) {
          const j = at.get(String(q.acc).toUpperCase());
          if (j != null) {
            hits.add(j);
            i = j;
          }
        }
      }
      if (i == null) missing.push(t);
      else {
        hits.add(i);
        found.push(t);
      }
    }
    return { tokens, hits, found, missing, n: hits.size, m: hits.size + missing.length };
  }
  // the small neighbourhood a protein page draws: the protein, its partners in its own cluster (at most `max`, those with most
  // sites first) and the links among them; view: { gene, sites, comm, edges }
  function previewSlice(view, i, max = 15) {
    const c = view.comm[i],
      seen = new Set();
    for (const [a, b] of view.edges) {
      const j = a === i ? b : b === i ? a : -1;
      if (j >= 0 && view.comm[j] === c) seen.add(j);
    }
    const partners = [...seen]
      .sort(
        (x, y) =>
          view.sites[y] - view.sites[x] ||
          (view.gene[x] < view.gene[y] ? -1 : view.gene[x] > view.gene[y] ? 1 : 0) ||
          x - y
      )
      .slice(0, max);
    const nodes = [i, ...partners],
      at = new Map(nodes.map((g, k) => [g, k])),
      edges = [];
    for (const [a, b] of view.edges) if (at.has(a) && at.has(b)) edges.push([at.get(a), at.get(b)]);
    return { nodes, edges, partners: seen.size };
  }
  // the network's category colors, light mode as its exports draw them (--nw-1 to --nw-8 are the page's), and the three slots its
  // RNA and DNA binding option uses: RNA, DNA, and both. A figure that colors by what a site binds reads these, with its
  // own slot for a protein partner (the network has none)
  const NW_CAT_LIGHT = ['#0072b2', '#eb6834', '#882255', '#56b4e9', '#332288', '#8c564b', '#5b6b8c', '#1baf7a'];
  const NW_BIND_SLOT = [0, 1, 6]; // RNA, DNA, RNA and DNA
  const NW_OTHER_LIGHT = '#9aa3a8'; // no value
  K.netcore = {
    NW_CAT_LIGHT,
    NW_BIND_SLOT,
    NW_OTHER_LIGHT,
    louvain,
    communities,
    labelClusters,
    makeView,
    focusPlan,
    partnersOf,
    linksTo,
    findGenes,
    previewSlice,
  };
});
