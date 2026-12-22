/* How a protein is named and found in a search box: one function for a site's search and the landing page's, so both
   give the same hits in the same order. A row is { acc, gene (the short name shown), genes (every gene), aliases (previous
   and alternative symbols), name, entry, w (weight: marks, or sites, most first) }. Plain script (the landing page inlines
   it); it puts window.PTMNames = { rank, text, exact, pos, siteOf, read, tidy, asksVariants } and reads nothing else. The notations of a site typed in a
   search are read here too (pos, siteOf), for the explorers' search (kit-select.js) and the landing page's. */
(() => {
  'use strict';
  const low = (x) => String(x ?? '').toLowerCase();
  const norm = (x) =>
    String(x ?? '')
      .toUpperCase()
      .replace(/[-\s._/]/g, '');
  const names = (r) => {
    const gs = r.genes?.length ? r.genes : String(r.gene || '').split(/[\s;,]+/);
    return [...new Set([r.gene, ...gs].filter(Boolean))];
  };
  // the best hits for the text: an exact gene (any of the protein's genes), accession, entry name, or other symbol first; then a
  // gene that starts with it, another symbol that does, an accession that does, and a name that contains it (3+ letters)
  const rank = (rows, query, max = 8) => {
    const t = low(query).trim(),
      tn = norm(query);
    if (!t) return [];
    const tiers = [[], [], [], [], []];
    for (const r of rows) {
      const gs = names(r).map(low),
        al = r.aliases || [];
      const ex = al.find((x) => low(x) === t || (tn.length >= 3 && norm(x) === tn));
      if (gs.includes(t) || low(r.acc) === t || low(r.entry) === t) tiers[0].push({ row: r, via: '' });
      else if (ex) tiers[0].push({ row: r, via: ex });
      else if (gs.some((g) => g.startsWith(t))) tiers[1].push({ row: r, via: '' });
      else {
        // another symbol that starts with it: a whole word of it for a short text (H4 is not H41 or H4F5rel)
        const a = al.find((x) =>
          t.length < 4
            ? low(x)
                .split(/[\s\-_./]+/)
                .includes(t)
            : low(x).startsWith(t) || (tn.length >= 3 && norm(x).startsWith(tn))
        );
        if (a) tiers[2].push({ row: r, via: a });
        else if (low(r.acc).startsWith(t)) tiers[3].push({ row: r, via: '' });
        else if (t.length >= 3 && low(r.name).includes(t)) tiers[4].push({ row: r, via: '' });
      }
    }
    const by = (a, b) => (b.row.w || 0) - (a.row.w || 0);
    return tiers
      .flatMap((l, tier) => l.sort(by).map((h) => ({ ...h, tier })))
      .slice(0, max)
      .map((h) => ({ ...h, ...text(h.row, h.via) }));
  };
  // the hits that are exactly the name (gene, accession, entry name or other symbol, hyphens and spaces aside)
  const exact = (rows, name) => rank(rows, name, 1e9).filter((h) => h.tier === 0);
  const AA = 'ACDEFGHIKLMNPQRSTVWY';
  // a position as typed: R216, or 216 alone, with a mark code after it that is read and dropped (K4me3, R3me2s, S15ph); also
  // pS15 (a lower-case p and S, T or Y: phospho) and a residue, its mark and a position of two or more digits (K, ac, 120)
  // -> { letter ('' when none), pos, mark ('' when none) }, or null when it is not one
  const MARK = 'me[1-3][as]?|me|ac|ph|ub|su|cr|sm|gl|ox|ar|ma|la|bu|pr|hib';
  const pos = (t) => {
    const s = String(t ?? ''),
      m = new RegExp(`^([A-Z]?)(\\d+)(${MARK})?$`, 'i').exec(s);
    if (m) {
      return !m[1] || AA.includes(m[1].toUpperCase())
        ? { letter: m[1].toUpperCase(), pos: +m[2], mark: low(m[3]) }
        : null;
    }
    const p = /^p-?([STY])(\d+)$/i.exec(s);
    if (p && s[0] === 'p') return { letter: p[1].toUpperCase(), pos: +p[2], mark: 'ph' };
    const k = /^([KR])(me|ac|ub|su|cr|sm)(\d{2,})$/i.exec(s);
    return k ? { letter: k[1].toUpperCase(), pos: +k[3], mark: low(k[2]) } : null;
  };
  // a name with its site in one word: GENE_R216, GENE-R216, GENE/216, GENE:R216 or H4R3. known(name) gives what the name
  // names (or nothing); -> { name, hit: what known gave, letter, pos, mark } or null
  const siteOf = (t, known) => {
    const w = String(t ?? ''),
      sep = /^(.+?)[:_/-]([A-Z]?\d+[A-Z0-9]*)$/i.exec(w),
      tries = sep ? [[sep[1], sep[2]]] : [];
    for (let i = 1; i < w.length; i++) if (/^[A-Z]\d/i.test(w.slice(i))) tries.push([w.slice(0, i), w.slice(i)]);
    for (const [name, tail] of tries) {
      const p = pos(tail),
        hit = p && known(name);
      if (hit) return { name, hit, ...p };
    }
    return null;
  };
  // residues written out: serine 15, Ser15, phosphoserine 15 (a modification word before the residue sets the mark)
  const RES = {
    alanine: 'A',
    ala: 'A',
    arginine: 'R',
    arg: 'R',
    asparagine: 'N',
    asn: 'N',
    aspartate: 'D',
    asp: 'D',
    cysteine: 'C',
    cys: 'C',
    glutamine: 'Q',
    gln: 'Q',
    glutamate: 'E',
    glu: 'E',
    glycine: 'G',
    gly: 'G',
    histidine: 'H',
    his: 'H',
    isoleucine: 'I',
    ile: 'I',
    leucine: 'L',
    leu: 'L',
    lysine: 'K',
    lys: 'K',
    methionine: 'M',
    met: 'M',
    phenylalanine: 'F',
    phe: 'F',
    proline: 'P',
    pro: 'P',
    serine: 'S',
    ser: 'S',
    threonine: 'T',
    thr: 'T',
    tryptophan: 'W',
    trp: 'W',
    tyrosine: 'Y',
    tyr: 'Y',
    valine: 'V',
    val: 'V',
  };
  const MODS = {
    phospho: 'ph',
    phosphorylated: 'ph',
    methyl: 'me',
    monomethyl: 'me1',
    dimethyl: 'me2',
    trimethyl: 'me3',
    acetyl: 'ac',
    acetylated: 'ac',
    ubiquitinyl: 'ub',
    sumoyl: 'su',
  };
  const RESW = new RegExp(`^(?:(${Object.keys(MODS).join('|')})-?)?(${Object.keys(RES).join('|')})(?:-?(\\d+))?$`, 'i');
  // the words that only link a name to its site (serine 15 of TDP-43, S473 vs T308); read apart from a name only in a
  // phrase that holds a site, and never when written as the symbol some protein carries (OF, IN, ON, FOR are symbols)
  const LINK = new Set(['of', 'in', 'at', 'and', 'vs', 'versus', 'the', 'on', 'from', 'with', 'for']);
  // a phrase written the notations of kit-names.js do not read yet, as the ones they read: residues written out become
  // S15 (S15ph), link words go, and a site written before its protein follows it (serine 15 of TDP-43 -> TDP-43 S15).
  // known(word) gives what a word names (or nothing). A phrase with no site and no written-out residue is returned as typed.
  const tidy = (text, known) => {
    const raw = String(text ?? ''),
      toks = raw.match(/[a-z_]\w*:"[^"]*"|"[^"]*"|[,;]|[^\s,;]+/gi) || [],
      punct = (t) => t === ',' || t === ';',
      plain = (t) => !punct(t) && !/["]/.test(t) && !/^[a-z_]\w*:/i.test(t),
      siteTok = (t) => plain(t) && /^[A-Za-z]/.test(t) && /\d/.test(t) && !!pos(t) && !known(t);
    // a phrase with none of these is a plain list of names: returned as typed
    if (
      !toks.some(
        (t) =>
          plain(t) &&
          (RESW.test(t) ||
            LINK.has(low(t)) ||
            (/^[A-Za-z]\d/.test(t) && pos(t)) ||
            pos(t) ||
            /^[KR](me|ac|ub|su|cr|sm)/.test(t))
      )
    )
      return raw;
    // another word that names a protein, so that a residue word that is also a symbol (MET, ASP) is read as the residue
    let some = null;
    const named = () =>
      (some ??= toks.some((t) => plain(t) && !RESW.test(t) && !LINK.has(low(t)) && !pos(t) && !!known(t)));
    const out = [];
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i],
        r = plain(t) ? RESW.exec(t) : null;
      if (r && !known(t) && (r[3] || /^\d+$/.test(toks[i + 1] || ''))) {
        out.push(`${RES[low(r[2])]}${r[3] || toks[++i]}${MODS[low(r[1] || '')] || ''}`);
      } else if (r && !r[3] && /^\d+$/.test(toks[i + 1] || '') && named()) {
        out.push(`${RES[low(r[2])]}${toks[++i]}${MODS[low(r[1] || '')] || ''}`);
      } else if (plain(t) && /^[KR](me[1-3]?[as]?|ac|ub|su|cr|sm)$/.test(t) && /^\d+$/.test(toks[i + 1] || '')) {
        out.push(`${t[0]}${toks[++i]}${t.slice(1)}`); // residue and mark apart from the position: K, me, 27 -> K27me
      } else out.push(t);
    }
    if (!out.some(siteTok)) return out.join(' ') === toks.join(' ') ? raw : join(out);
    const kept = out.filter((t) => !(LINK.has(low(t)) && (t !== t.toUpperCase() || !known(t)) && plain(t)));
    // a site with no protein before it follows the next protein named
    // a name written again with no site of its own (serine 15 of TDP-43 vs serine 20 of TDP-43) is the same protein, not a second entry
    const res = [],
      seen = new Set();
    let owner = false,
      held = [];
    kept.forEach((t, i) => {
      if (siteTok(t)) return (owner ? res : held).push(t);
      const again = plain(t) && known(t) && seen.has(low(t)) && !(kept[i + 1] && siteTok(kept[i + 1]));
      if (again) return;
      res.push(t);
      if (plain(t) && known(t)) {
        owner = true;
        seen.add(low(t));
        res.push(...held);
        held = [];
      }
    });
    return join([...res, ...held]);
  };
  const join = (xs) => xs.reduce((s, t) => (/^[,;]$/.test(t) ? s + t : s ? `${s} ${t}` : t), '');
  // what a phrase of several words asks for, by one rule for the landing page and the explorers: a name and a site token
  // (TP53 R213 mutation methylation, H3 K4, H3 K4me3) is that site, the other words ignored; a word of the site's form
  // (K4 is also a gene symbol) that follows a protein is a site, never a gene name; two or more sites (AKT1 S473 T308,
  // AKT1 S473 AKT1 T308) are all of them, in sites. With no site token, the words that name proteins are a gene list
  // when two or more do (an ordinary word that names nothing never makes one), else the one protein. known(word) gives
  // what a word names (or nothing). -> { site: { name, hit, letter, pos, mark }, sites?: [that, for each when more than
  // one] } | { list: [words] } | { one: { name, hit } } | null
  const read = (words, known) => {
    const hits = words.map((w) => known(w) || null),
      first = hits.findIndex(Boolean),
      at = first < 0 ? -1 : words.findIndex((w, i) => i > first && pos(w));
    if (at > 0) {
      const sites = [];
      let owner = first;
      words.forEach((w, i) => {
        if (i < first) return;
        if (i > owner && pos(w)) sites.push({ name: words[owner], hit: hits[owner], ...pos(w) });
        else if (hits[i] && sites.length) owner = i; // names before the first site stay as they were: the first protein owns it
      });
      return sites.length > 1 ? { site: sites[0], sites } : { site: sites[0] };
    }
    const named = words.filter((w, i) => hits[i]);
    if (named.length > 1) return { list: named };
    return first >= 0 ? { one: { name: words[first], hit: hits[first] } } : null;
  };
  // the readable name: the short name, then the protein's name and, for a protein several genes encode, how many
  const text = (r, via) => {
    const n = r.genes?.length > 1 ? `${r.genes.length} genes` : '';
    return {
      label: r.gene || r.acc,
      desc: [r.name, n].filter(Boolean).join(', '),
      sub: [via, [r.name, n].filter(Boolean).join(', ')].filter(Boolean).join(' · '),
    };
  };
  // a word that asks about the site's variants (TP53 R213 mutation): the site opens at its variants
  const VARIANT_WORD = /^(mutations?|variants?|cancer)$/i;
  const asksVariants = (words) => words.some((w) => VARIANT_WORD.test(w));
  window.PTMNames = { rank, text, exact, pos, siteOf, read, tidy, asksVariants };
})();
