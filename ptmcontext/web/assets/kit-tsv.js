/* What every TSV of the site holds, whatever drew it: the protein it is about, by gene and UniProt accession; the UniProt position
   beside a site's name; and for a table read off the page, plain cells with the accession or address behind each link.
   A table with more behind it than it shows names its own data: K.tableData[key] for a table drawn with data-tsv="key"
   (kit-tabfig.js), or tsv(el) of a list in K.lists. K.fileTsv writes such a file. A module of the site kit. */
(window.PTMC_MODULES ||= []).push((K) => {
  'use strict';
  const { D, int } = K;
  const line = (r) => r.map(K.tsvCell).join('\t');
  // title, what one row is, the column names, the rows
  K.tableData = K.tableData || {};
  K.fileTsv = (title, what, head, rows) =>
    K.preamble(title, `${what} (${int(rows.length)} row${rows.length === 1 ? '' : 's'}).`) +
    [head, ...rows].map(line).join('\n') +
    '\n';
  const GENE = new Map((D.proteins || []).map((p) => [p[0], p[1] || '']));
  // a protein's full name by accession: those of the page's data, and those of the other reviewed proteins once K.names() has read
  // their file (D.names_file), which a table's download waits for; where it cannot be read, those names stay empty
  const NAME = new Map((D.proteins || []).map((p) => [p[0], p[2] || '']));
  let names = null;
  K.names = () =>
    (names ||= (D.names_file ? fetch(D.names_file) : Promise.reject())
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j) => Object.entries(j).forEach(([a, n]) => NAME.has(a) || NAME.set(a, n)))
      .catch(() => {}));
  K.nameOf = (acc) => NAME.get(acc) || '';
  const ACC = /^(uniprot_)?accession$/;
  // the protein whose page is open, as {acc, gene}
  const pageProtein = () => {
    if (K.S.view !== 'protein' || !K.S.arg) return null;
    const acc = String(K.S.arg).split('/')[0];
    return GENE.has(acc) ? { acc, gene: GENE.get(acc) || acc } : null;
  };
  const posOf = (acc, label) => {
    const m = /^(?:\S+ )?[A-Z](\d+)$/.exec(String(label).trim());
    return m && K.prot?.uniPos ? K.prot.uniPos(acc, +m[1]) : '';
  };
  // a number as other programs read it: the page's minus sign (−) becomes a hyphen in a cell that is a number and nothing else
  const plainNumbers = (text) =>
    text.replace(/(^|\t)[<>≤≥]?\s?[−+]?\d[\d.]*(?:e[−+-]?\d+)?(?=\t|$)/gm, (m) => m.replace(/−/g, '-'));
  // a file with its header lines (#), then one table: the columns a reader needs to join it to other data are put in where the
  // table leaves them out. A table of another shape (a second one below the first) keeps its rows
  K.namedTsv = (text) => {
    if (typeof text !== 'string' || !text.startsWith('#')) return text;
    text = plainNumbers(text);
    const all = text.split('\n'),
      at = all.findIndex((l) => !l.startsWith('#')),
      head = (all[at] || '').split('\t'),
      low = head.map((h) => h.trim().toLowerCase()),
      p = pageProtein();
    if (at < 0 || head.length < 2) return text;
    let end = all.findIndex((l, i) => i > at && !l);
    if (end < 0) end = all.length;
    const rows = all.slice(at + 1, end).map((l) => l.split('\t'));
    if (rows.some((r) => r.length !== head.length)) return text;
    const accAt = low.findIndex((h) => ACC.test(h)),
      siteAt = low.indexOf('site'),
      add = []; // [column index it goes before, name, value(row)]
    if (accAt < 0 && p) {
      add.push(
        [0, low.includes('gene') ? 'gene_of_protein' : 'gene', () => p.gene],
        [0, 'uniprot_accession', () => p.acc]
      );
    } else if (accAt >= 0 && !low.some((h) => /^gene(_of_protein)?$/.test(h)))
      add.push([accAt, 'gene', (r) => GENE.get(r[accAt]) ?? '']);
    if (siteAt >= 0 && !low.some((h) => /position/.test(h)) && (accAt >= 0 || p)) {
      const v = rows.map((r) => posOf(accAt >= 0 ? r[accAt] : p.acc, r[siteAt]));
      if (v.some((x) => x !== '')) add.push([siteAt + 1, 'uniprot_position', (_r, i) => v[i]]);
    }
    if (!add.length) return text;
    const put = (r, i, f) => {
      const o = [];
      for (let j = 0; j <= r.length; j++) {
        add.filter((a) => a[0] === j).forEach((a) => o.push(f(a, i)));
        if (j < r.length) o.push(r[j]);
      }
      return o.join('\t');
    };
    return [
      ...all.slice(0, at),
      put(head, -1, (a) => a[1]),
      ...rows.map((r, i) => put(r, i, (a) => K.tsvCell(a[2](r, i)))),
      ...all.slice(end),
    ].join('\n');
  };

  // ---- a table read off the page ------------------------------------------------------------------------------------------------
  // a cell's words without the marks that repeat them: an arrow or circle before a word, stars for a number, a dash
  // for nothing, the commas of a large number
  K.plainCell = (t) => {
    const s = String(t)
      .replace(/([★☆]{2,})/g, (m) => `${(m.match(/★/g) || []).length} of ${m.length} stars`)
      .replace(/(^|\s)[▲▼△▽○●◐◆◇■□]\s*(?=\S)/g, '$1')
      .trim();
    if (/^[–—-]$/.test(s)) return '';
    return /^\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s; // 11,627 as a number
  };
  K.plainHead = (t) => String(t).replace(/\s*[▴▾▲▼]\s*$/, '');
  // the accession a protein link names: a page here is addressed by accession or by gene
  const accOf = (a) => {
    const h = a.getAttribute('href') || '',
      here = /^#protein\/([^/?]+)/.exec(h)?.[1];
    if (here) return GENE.has(here) ? here : K.prot?.byName?.(decodeURIComponent(here)) || '';
    return /uniprot\.org\/uniprotkb\/([A-Z0-9]+(?:-\d+)?)(?:\/|$)/.exec(h)?.[1] || '';
  };
  K.accOfLink = accOf;
  // the columns that stand behind the links of a table's cells: per column, the accessions its protein links name, and the addresses
  // of its links to other sites. cells: rows of <td>; returns [{after: column, name, values}]
  K.linkColumns = (head, cells) => {
    const own = pageProtein()?.acc,
      out = [];
    head.forEach((h, j) => {
      const links = cells.map((r) => (r[j] ? [...r[j].querySelectorAll('a[href]')] : []));
      const uniq = (xs) => [...new Set(xs.filter(Boolean))].join('; ');
      const accs = links.map((ls) => uniq(ls.map(accOf).filter((a) => a !== own))),
        urls = links.map((ls) =>
          uniq(ls.map((a) => (/^https?:/.test(a.getAttribute('href')) && !accOf(a) ? a.href : '')))
        );
      const name = h.trim();
      if (accs.some(Boolean))
        out.push({
          after: j,
          name: /^(site|protein|gene)$/i.test(name) ? 'uniprot_accession' : `${name} accession`.trim(),
          values: accs,
        });
      if (urls.some(Boolean)) out.push({ after: j, name: `${name} link`.trim(), values: urls });
    });
    return out.filter((c, i) => out.findIndex((x) => x.name === c.name) === i && !head.includes(c.name));
  };
});
