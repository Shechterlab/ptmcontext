/* A table or card drawn as a figure: the same rows the page shows, as text in an SVG, through the kit's figure frame, so a
   table has PDF, SVG and PNG beside its TSV like every chart (title, source and citation strip included). The page's own
   table is read, not the data again, so the figure shows what is on screen: the same sort, filter and page. A long table is
   drawn to its first rows and says so; the TSV has them all.
     K.tableFigure(root, {title, sub, note, cap, total})  the figure (as K.figureFrame returns it) of the tables inside root
     K.tableExport(kind, btn, root, {title, ...}, name, tsv)  the export button's click: kind is pdf, svg, png or tsv
   A module of the site kit. */
(window.PTMC_MODULES ||= []).push((K) => {
  'use strict';
  const { esc, int } = K;
  const SZ = 10.5,
    RH = 17,
    PAD = 20,
    MAXW = 1800,
    MINW = 560,
    MINW_FULL = 760, // with the site's whole list of sources under it, a figure is wide enough that the list is not most of it
    COLMAX = 560; // wide enough that a name is not cut
  // the widest a figure is laid out: at a print width, the width at which the smallest text (10 units) is 6 pt, so the table
  // wraps its cells instead of shrinking its type
  const maxW = () => (K.exp?.mm() ? Math.min(MAXW, Math.floor((10 * K.exp.mm() * 72) / 25.4 / 6)) : MAXW);
  const clean = (s) =>
    String(s || '')
      .replace(/\s+/g, ' ')
      .trim();
  // a cell's text: its child elements are set apart ("R328" and "23 entries" are two words), a cut name ("Amyotrophic…" in a
  // span that carries the whole name as its title) is given whole, and what the page hides is left out; `laid`: also what the
  // layout hides (a table read where it is laid out)
  const cellText = (c, laid) => {
    const out = [];
    const walk = (n) => {
      if (n.nodeType === 3) return out.push(n.nodeValue);
      if (n.nodeType !== 1 || /^(script|style|svg|template)$/i.test(n.tagName) || n.hidden) return;
      if (laid && !n.getClientRects().length) return;
      const t = n.getAttribute('title') || '',
        own = clean(n.textContent);
      if (t && !n.children.length && /…$/.test(own) && t.startsWith(own.slice(0, -1).trimEnd()))
        return out.push(' ', t, ' ');
      const glue = /^(sub|sup)$/i.test(n.tagName);
      if (!glue) out.push(' ');
      n.childNodes.forEach(walk);
      if (!glue) out.push(' ');
    };
    c.childNodes.forEach(walk);
    return clean(
      out
        .join('')
        .replace(/\s+([,;:.)%\]])/g, '$1')
        .replace(/([([])\s+/g, '$1')
    );
  };
  // a cell of buttons or "x ↗" links only (3D, Evidence, View, gnomAD ↗): a way to something, not data
  const ACT = '.row-acts, button.btn, a.btn, a[data-ext="arrow"]';
  const isAct = (c) => {
    if (!c.querySelector(ACT)) return false;
    const q = c.cloneNode(true);
    q.querySelectorAll(ACT).forEach((e) => e.remove());
    return !clean(q.textContent);
  };
  // a small drawing in a cell (the Proteins table's site map): its markup with the page's colors written out, drawn into the figure
  const miniSvg = (c) => {
    const v = c.querySelector('svg.minimap');
    if (!v) return null;
    const w = +v.getAttribute('width') || 150,
      h = +v.getAttribute('height') || 20,
      cs = getComputedStyle(document.documentElement);
    const inner = v.innerHTML.replace(/var\((--[\w-]+)\)/g, (m, n) => cs.getPropertyValue(n).trim() || '#c7d4d9');
    return { w, h, inner };
  };
  const SVGK = 0.85;
  // a table of the page as {head, rows, rot}, read where it is laid out at desktop width whatever the window is: a copy in a frame
  // 1440 px wide with the page's styles, so a phone's stacked cards (no header row, columns hidden for room) do not change what
  // the figure holds
  function readTable(t0) {
    let fr = null,
      t = t0;
    try {
      const sheets = [...document.styleSheets]
        .map((s) => {
          try {
            return [...s.cssRules].map((r) => r.cssText).join('\n');
          } catch (e) {
            return '';
          }
        })
        .join('\n');
      fr = document.createElement('iframe');
      fr.setAttribute('aria-hidden', 'true');
      fr.tabIndex = -1;
      fr.style.cssText = 'position:fixed;left:-100000px;top:0;width:1440px;height:900px;border:0';
      document.body.appendChild(fr);
      const d = fr.contentDocument,
        theme = document.documentElement.getAttribute('data-theme');
      d.open();
      d.write(
        `<!doctype html><html${theme ? ` data-theme="${esc(theme)}"` : ''}><head><meta charset="utf-8"><style>${sheets}</style></head>` +
          `<body><div id="view">${t0.outerHTML}</div></body></html>`
      );
      d.close();
      t = d.querySelector('table') || t0;
    } catch (e) {
      t = t0;
    }
    try {
      return readLaid(t);
    } finally {
      fr?.remove();
    }
  }
  // a table as laid out where it is: only what is shown (rows and cells the page hides are left out)
  function readLaid(t) {
    const shown = (r) => r.getClientRects().length > 0;
    const all = [...t.rows].filter((r) => shown(r) && !r.classList.contains('ev-row'));
    const isHead = (r) => r.parentElement.tagName === 'THEAD' || [...r.cells].every((c) => c.tagName === 'TH');
    const head = all.find(isHead),
      body = all.filter((r) => !isHead(r));
    const cells = (r) =>
      [...r.cells]
        .filter((c) => c.getClientRects().length)
        .flatMap((c) => {
          const n = Math.max(1, Math.min(8, c.colSpan || 1));
          // (the ▸ of a "+N more" fold marks it on the page; in a figure the words stand alone)
          const t = c.querySelector('i.ix-on')
            ? '●'
            : c.querySelector('i.ix-off')
              ? '·'
              : cellText(c, true).replace(/\s*[\u25B6\u25B8\u25BE\u25C0\u25C2]\s*/g, ' ');
          return [
            {
              t,
              svg: miniSvg(c),
              num: c.classList.contains('num') || /^[+−–-]?[\d.,]+(?:\s?[%×x])?$/.test(t),
              rot: c.classList.contains('ix-vh'),
              act: isAct(c) && !c.classList.contains('ix-vh'),
            },
            ...Array(n - 1).fill({ t: '', num: false }),
          ];
        });
    const hd = head ? cells(head) : null,
      bd = body.map(cells);
    // a column of buttons only (3D, Evidence) is not data: left out
    const act = (i) => !!hd && bd.some((r) => r[i]?.act) && bd.every((r) => !r[i] || !r[i].t || r[i].act);
    const keep = (r) => r.filter((_, i) => !act(i));
    const rows = bd.map(keep);
    body.forEach((r, i) => {
      if (r.classList.contains('hl-row')) rows[i].hl = true;
    }); // a highlighted row (kit-hilite.js): tinted in the figure
    return { head: hd && keep(hd), rows };
  }
  function drawTable(tb, cap, avail, parts, y0, P) {
    const rows = tb.rows.slice(0, cap),
      n = Math.max(tb.head ? tb.head.length : 0, ...rows.map((r) => r.length), 1),
      rot = (i) => !!tb.head?.[i]?.rot;
    const nat = Array.from({ length: n }, (_, i) =>
      rot(i)
        ? 34
        : rows.some((r) => r[i]?.svg)
          ? Math.round(rows.find((r) => r[i]?.svg)[i].svg.w * SVGK) + 10
          : Math.min(
              COLMAX,
              Math.max(
                30,
                14 +
                  Math.max(
                    tb.head?.[i] ? K.tw(tb.head[i].t, SZ, 700) : 0,
                    ...rows.map((r) => (r[i] ? K.tw(r[i].t, SZ) : 0))
                  )
              )
            )
    );
    // a rotated head and a small drawing keep their widths; the other columns share what is left, down to the longest word of
    // each (a cell wraps at spaces, so nothing is cut or runs into the next column)
    const keep = (i) => rot(i) || rows.some((r) => r[i]?.svg),
      word = (c, weight) =>
        Math.max(
          0,
          ...String(c?.t || '')
            .split(' ')
            .map((s) => K.tw(s, SZ, weight))
        ),
      mn = nat.map((x, i) =>
        keep(i) ? x : Math.min(x, 14 + Math.max(word(tb.head?.[i], 700), ...rows.map((r) => word(r[i]))))
      ),
      sumMn = mn.reduce((a, b) => a + b, 0),
      sumNat = nat.reduce((a, b) => a + b, 0),
      f = sumNat > avail ? Math.max(0, Math.min(1, (avail - sumMn) / (sumNat - sumMn))) : 1;
    const w = nat.map((x, i) => mn[i] + (x - mn[i]) * f),
      x0 = w.map((_, i) => P + w.slice(0, i).reduce((a, b) => a + b, 0)),
      total = w.reduce((a, b) => a + b, 0);
    let y = y0;
    const T = (x, yy, t, o = {}) =>
      parts.push(
        `<text x="${x.toFixed(1)}" y="${yy.toFixed(1)}" font-size="${o.size || SZ}"${
          o.weight ? ` font-weight="${o.weight}"` : ''
        }${o.anchor ? ` text-anchor="${o.anchor}"` : ''}${
          o.rot ? ` transform="rotate(-60 ${x.toFixed(1)} ${yy.toFixed(1)})"` : ''
        } fill="${o.fill || K.PAL.ink}">${esc(t)}</text>`
      );
    // a cell's text over as many lines as the column needs; nothing is cut
    const LH = SZ * 1.3,
      lines = (c, wide, weight) => (c.t ? K.wrap(c.t, wide, SZ, weight) : []);
    if (tb.head) {
      const hh = tb.head.some((c, i) => rot(i))
        ? Math.max(...tb.head.map((c, i) => (rot(i) ? K.tw(c.t, SZ - 0.5, 700) * 0.87 + 10 : 0)))
        : 0;
      y += hh;
      const hl = tb.head.map((c, i) => (rot(i) ? [] : lines(c, w[i] - 10, 700))),
        hrh = Math.max(RH, ...hl.map((l) => l.length * LH + 6));
      tb.head.forEach((c, i) => {
        if (rot(i)) T(x0[i] + w[i] / 2 - 2, y + RH - 5, c.t, { size: SZ - 0.5, weight: 700, rot: true });
        else
          hl[i].forEach((s, k) =>
            T(c.num ? x0[i] + w[i] - 6 : x0[i] + 4, y + RH - 5 + k * LH, s, {
              weight: 700,
              anchor: c.num ? 'end' : null,
            })
          );
      });
      y += hrh;
      parts.push(`<line x1="${P}" x2="${P + total}" y1="${y}" y2="${y}" stroke="${K.PAL.one}" stroke-width="1"/>`);
    }
    rows.forEach((r, ri) => {
      const mid = (c, i) => rot(i) || (c.num && w[i] < 60 && K.tw(c.t, SZ) <= w[i] - 6),
        rl = r.map((c, i) => (c.svg || !c.t || i >= n ? [] : mid(c, i) ? [c.t] : lines(c, w[i] - 10))),
        rh = Math.max(RH, ...rl.map((l) => l.length * LH + 6));
      if (r.hl)
        parts.push(
          `<rect x="${P}" y="${y}" width="${total.toFixed(1)}" height="${rh}" fill="${K.accentSoft()}"/>` +
            `<rect x="${P}" y="${y}" width="3" height="${rh}" fill="${K.accent()}"/>`
        );
      else if (ri % 2)
        parts.push(`<rect x="${P}" y="${y}" width="${total.toFixed(1)}" height="${rh}" fill="#f3f6f7"/>`);
      r.forEach((c, i) => {
        if (c.svg && i < n) {
          parts.push(
            `<g transform="translate(${(x0[i] + 4).toFixed(1)},${(y + (RH - c.svg.h * SVGK) / 2).toFixed(
              1
            )}) scale(${SVGK})">${c.svg.inner}</g>`
          );
          return;
        }
        rl[i]?.forEach((s, k) => {
          const yy = y + RH - 5 + k * LH;
          if (mid(c, i)) T(x0[i] + w[i] / 2, yy, s, { anchor: 'middle' });
          else T(c.num ? x0[i] + w[i] - 6 : x0[i] + 4, yy, s, { anchor: c.num ? 'end' : null });
        });
      });
      y += rh;
    });
    parts.push(`<line x1="${P}" x2="${P + total}" y1="${y}" y2="${y}" stroke="${K.PAL.line}" stroke-width="1"/>`);
    return { y, total };
  }
  function tableFigure(root, o = {}) {
    const cap = o.cap || 40,
      tables = [...root.querySelectorAll('table')]
        .filter((t) => t.getClientRects().length && !t.parentElement.closest('.exp'))
        .map((t) => ({ t, ...readTable(t) }))
        .filter((x) => x.rows.length);
    const P = PAD,
      parts = [];
    // width: the widest table's natural width, between a small figure and a wide one
    const nat = Math.max(
      0,
      ...tables.map((x) => {
        const n = Math.max(x.head?.length || 0, ...x.rows.slice(0, cap).map((r) => r.length));
        return Array.from({ length: n }, (_, i) =>
          x.head?.[i]?.rot
            ? 34
            : x.rows.slice(0, cap).some((r) => r[i]?.svg)
              ? Math.round(x.rows.find((r) => r[i]?.svg)[i].svg.w * SVGK) + 10
              : Math.min(
                  COLMAX,
                  Math.max(
                    30,
                    14 +
                      Math.max(
                        x.head?.[i] ? K.tw(x.head[i].t, SZ, 700) : 0,
                        ...x.rows.slice(0, cap).map((r) => (r[i] ? K.tw(r[i].t, SZ) : 0))
                      )
                  )
                )
        ).reduce((a, b) => a + b, 0);
      })
    );
    const Wd = Math.round(
      Math.min(
        maxW(),
        Math.max(o.dois ? MINW : MINW_FULL, nat + 2 * P + (tables.some((x) => x.head?.some((c) => c.rot)) ? 150 : 0))
      )
    );
    let y = 0,
      shownRows = 0,
      allRows = 0;
    tables.forEach((x, i) => {
      const cap1 = tables.length > 1 ? Math.min(cap, 25) : cap;
      const det = x.t.closest('details'),
        label = tables.length > 1 && det ? clean(det.querySelector('summary')?.innerText) : '';
      if (label) {
        K.wrap(label, Wd - 2 * P, 12, 700).forEach((s, k) => {
          parts.push(
            `<text x="${P}" y="${y + 14 + 15 * k}" font-size="12" font-weight="700" fill="${K.PAL.ink}">${esc(s)}</text>`
          );
          y += k ? 15 : 0;
        });
        y += 22;
      }
      const d = drawTable(x, cap1, Wd - 2 * P, parts, y, P);
      y = d.y + 12;
      shownRows += Math.min(x.rows.length, cap1);
      allRows += x.rows.length;
      if (i < tables.length - 1) y += 6;
    });
    if (!tables.length) {
      parts.push(`<text x="${P}" y="16" font-size="${SZ}" fill="${K.PAL.muted}">No rows are ` + `shown.</text>`);
      y = 24;
    }
    // the page's key, entry by entry, wrapped between entries (an entry is never split across lines)
    const KS = 10,
      keyLines = [];
    let line = '';
    (o.key || []).forEach((e) => {
      const next = line ? `${line}   ·   ${e}` : e;
      if (line && K.tw(next, KS) > Wd - 2 * P) {
        keyLines.push(line);
        line = e;
      } else line = next;
    });
    if (line) keyLines.push(line);
    keyLines.splice(0, keyLines.length, ...keyLines.flatMap((l) => K.wrap(l, Wd - 2 * P, KS)));
    keyLines.forEach((l, k) =>
      parts.push(`<text x="${P}" y="${y + 12 + 14 * k}" font-size="${KS}" fill="${K.PAL.muted}">${esc(l)}</text>`)
    );
    if (keyLines.length) y += 14 * keyLines.length + 6;
    const total = o.total != null ? o.total : allRows;
    const cut =
      total > shownRows
        ? `Drawn: the first ${int(shownRows)} of ${int(total)} rows, in the order of the ` +
          `page; the TSV has every row.`
        : '';
    return K.figureFrame({
      title: o.title,
      sub: o.sub || '',
      body: parts.join(''),
      bodyH: y,
      W: Wd,
      note: [o.note, cut].filter(Boolean).join(' '),
      extra: { figure_kind: 'table', rows_drawn: shownRows },
      dois: o.dois,
    });
  }
  // the count line under a results page's heading ("1,204 of 3,000 proteins · 4,000 sites"), for a figure's subtitle
  const pageCx = () => clean(document.querySelector('.results-head .cx')?.innerText);
  // a small table of cells ([{t, num}]) as the body of a figure: its markup and height, for a figure that carries its own list
  function textTable(head, rows, Wd, y0 = 0) {
    const parts = [],
      d = drawTable({ head, rows }, rows.length, Wd - 2 * PAD, parts, y0, PAD);
    return { body: parts.join(''), H: d.y - y0 };
  }
  // the color key or legend the page shows with a table (a key by class, in the card that holds the export bar, outside the
  // table): entries of a line each, so the figure carries the key the page does
  const KEYS = '.key, .pc-key, .calls-key, .legend',
    KEYCARD =
      '.cell-block, .vm-block, .tile, .pcard, .idr-card, .qv-members, .tbl-card, article, details, .card, section';
  function keyEntries(btn) {
    const bar = btn?.closest?.('.exp'),
      card = bar && (bar.closest(KEYCARD) || bar.parentElement);
    if (!card) return [];
    const els = [...card.querySelectorAll(KEYS)].filter(
      (e) => e.getClientRects().length && !e.closest('.exp, table, nav, #tabs, .tile-actions, [hidden], summary')
    );
    return els
      .filter((e) => !els.some((o) => o !== e && o.contains(e)))
      .flatMap((e) =>
        e.children.length ? [...e.children].map((c) => clean(c.textContent)) : clean(e.textContent).split(' · ')
      )
      .filter(Boolean);
  }
  // the references a table's rows name themselves: when every row links a paper of the citation file (the findings of a study
  // each), the credit lists those; otherwise the figure's own sources are not known and the whole list stays
  function rowDois(root) {
    const refs = new Set((K.CIT.references || []).map((r) => String(r.doi).toLowerCase())),
      got = new Set();
    const rows = [...root.querySelectorAll('table tbody tr')].filter((r) => !r.classList.contains('ev-row'));
    const own = (r) =>
      [...r.querySelectorAll('a[href*="doi.org/"]')]
        .map((a) => decodeURIComponent(a.getAttribute('href').replace(/^.*doi\.org\//, '')).toLowerCase())
        .filter((d) => refs.has(d));
    for (const r of rows) {
      const d = own(r);
      if (!d.length) return null;
      d.forEach((x) => got.add(x));
    }
    return rows.length ? got : null;
  }
  const tableExport = (kind, btn, root, o, name, tsv) =>
    K.exportFigure(
      kind,
      () => {
        root ||= document.getElementById('view') || document.body; // no panel: the page's own tables
        return tableFigure(root, { dois: K.figDois(o?.cite) || rowDois(root), ...o, key: o?.key ?? keyEntries(btn) });
      },
      name,
      btn,
      tsv
    );
  // ---- a table with no export of its own (the Method page's, a protein page's fold tables): an export bar before it, TSV of every
  // row and the same drawn figure; found after each render and when a fold draws late ------------------------------------------
  const slug = (t) =>
    clean(t)
      .replace(/['\u2019]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 50) || 'table';
  const CONTAINER = 'section, article, .card, .pcard, details, .idr-card';
  // a table's title: the heading of its section; a fold's summary gives its name (its bold or heading part), and the counts beside
  // it ("6 rows, 3 methylarginines") go to the subtitle, so a figure's title and file name carry no counts
  // the nearest heading above the table in its section: a heading before it, or the summary of a fold that holds it (the
  // "Show all rows" fold of a list is no name)
  const headOf = (t) => {
    const more = t.closest('.ix-rows'); // a "Show all rows" fold: the heading above it names the table
    const c = (more ? more.parentElement : t).closest(CONTAINER) || document.getElementById('view') || document.body;
    const named = [...c.querySelectorAll('h2, h3, h4, summary')].filter(
      (h) =>
        h.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING &&
        !h.closest('table, .exp') &&
        (h.tagName !== 'SUMMARY' || (h.parentElement.contains(t) && !h.parentElement.classList.contains('ix-rows')))
    );
    const h = named[named.length - 1] || c.querySelector('h2, h3, h4, summary');
    return h?.tagName === 'SUMMARY' ? h.querySelector('h2, h3, h4, b, strong, .name, [class*=title]') || h : h;
  };
  // a fold's summary with no heading element in it is named by its own words, without the counts and notes beside them
  const nameOf = (h) => {
    if (h?.tagName !== 'SUMMARY') return clean(h?.textContent);
    const c = h.cloneNode(true);
    c.querySelectorAll('.muted, .fsum, .pfm, small, .chev').forEach((e) => e.remove());
    return clean(c.textContent);
  };
  const titleOf = (t) => {
    const c = t.closest(CONTAINER) || document.getElementById('view') || document.body;
    return (nameOf(headOf(t)) || c.id || clean(document.title)).slice(0, 80);
  };
  // a protein page's figure names the protein: "GENE: ClinVar"
  const geneOf = () => {
    if (K.S.view !== 'protein' || !K.S.arg) return '';
    const p = K.sel?.byAcc?.[String(K.S.arg).split('/')[0]];
    return (p && (p.gene || p.acc)) || '';
  };
  const withGene = (title) => {
    const g = geneOf();
    return g && !new RegExp(`\\b${g.replace(/\W/g, '\\$&')}\\b`).test(title) ? `${g}: ${title}` : title;
  };
  const subOf = (t) => {
    const h = headOf(t),
      s = h?.tagName === 'SUMMARY' ? h : h?.closest('summary');
    return clean([...(s ? s.querySelectorAll('.muted, .fsum') : [])].map((x) => x.textContent).join(' · '));
  };
  // every row of the table, shown or kept out of sight beyond the page's first rows (data-more), one line each, without the
  // columns of buttons and links
  // K.tableData[key](table, title): the TSV of a table drawn with data-tsv="key", from the data behind it where the page shows less
  // than there is (a cell of several names, "+6 more"); null: not ready, so the table as drawn
  const tsvOf = (t, title) => K.tableData?.[t.dataset.tsv]?.(t, title) || domTsv(t, title);
  const domTsv = (t, title) => {
    const cells = (r) => [...r.cells].map((c) => ({ t: K.plainCell(cellText(c)), act: isAct(c) }));
    const trs = [...t.tBodies].flatMap((b) => [...b.rows]).filter((r) => !r.classList.contains('ev-row'));
    const head = [...(t.tHead?.rows || [])].map((r) => cells(r).map((c) => ({ ...c, t: K.plainHead(c.t) }))),
      body = trs.map(cells);
    // the accession or address behind a cell's links, as columns of their own beside it (a plain table: one header row, no spans)
    if (head.length === 1 && trs.every((r) => r.cells.length === head[0].length)) {
      const more = K.linkColumns(
        head[0].map((h) => h.t),
        trs.map((r) => [...r.cells])
      );
      for (const c of more.reverse()) {
        head[0].splice(c.after + 1, 0, { t: c.name });
        body.forEach((r, i) => r.splice(c.after + 1, 0, { t: c.values[i] }));
      }
    }
    const n = Math.max(0, ...head.map((r) => r.length), ...body.map((r) => r.length));
    const drop = Array.from(
      { length: n },
      (_, i) => body.some((r) => r[i]?.act) && body.every((r) => !r[i] || !r[i].t || r[i].act)
    );
    const row = (r) =>
      r
        .filter((_, i) => !drop[i])
        .map((c) => c.t)
        .join('\t');
    return (
      K.preamble(title, `the table "${title}" as shown on the page (${int(body.length)} rows).`) +
      [...head.map(row), ...body.map(row)].join('\n') +
      '\n'
    );
  };
  // <site>_<page>_<table>: the page's tab name leads, unless the table's name already starts with it (a protein's page is named by its gene)
  const fileOf = (title) => {
    const pg = K.S.view && K.S.view !== 'protein' ? slug(K.tabName ? K.tabName(K.S.view, K.S.view) : K.S.view) : '',
      t = slug(title);
    return `${K.D.site.id}_${!pg || t.startsWith(pg) ? '' : pg + '_'}${t}`;
  };
  let tblId = 0;
  const FIGURES = K.D.site.features?.table_figures !== false; // website.features.table_figures: false leaves the buttons out
  function bars() {
    const root = document.getElementById('view');
    if (!FIGURES || !root) return;
    const todo = [...root.querySelectorAll('table')].filter(
      (t) =>
        (t.rows.length > 2 || (t.rows.length > 1 && t.closest('.ix-fold'))) &&
        !t.parentElement.closest('.exp, .fr-dl, .hl-tbl') &&
        !t.dataset.tx &&
        !(t.closest(CONTAINER) || root).querySelector('div.exp:not([data-for-tx])')
    ); // a table whose section (or page) has a bar is left alone
    todo.forEach((t) => {
      const box = t.closest('.tbl-card, .tbl-wrap, .cv-wrap') || t;
      t.dataset.tx = String(++tblId);
      box.insertAdjacentHTML(
        'beforebegin',
        K.expBar(['pdf', 'svg', 'png', 'tsv'], 'tblx', titleOf(t)).replace(
          'class="exp"',
          `class="exp" ` + `data-for-tx="${t.dataset.tx}"`
        )
      );
    });
    listBars();
  }
  K.tableBars = bars; // a module that paints a table late (the structure lists) calls it, so the bar is there at once
  if (FIGURES) {
    const mo =
      typeof MutationObserver === 'undefined'
        ? null
        : new MutationObserver(() => {
            clearTimeout(mo.t);
            mo.t = setTimeout(bars, 60);
          });
    (K.afterRender ||= []).push(() => {
      bars();
      const v = document.getElementById('view');
      if (mo && v && !mo.on) {
        mo.on = true;
        mo.observe(v, { childList: true, subtree: true });
      }
    });
  }
  // ---- a section drawn as a list (classes, diseases, clustering, other modifications): a Download menu at its head, made of the
  // rows its spec reads from the section, shown as a table in the figure and as TSV. K.lists[fold id] = {title, head, rows(body)}
  K.lists = K.lists || {};
  function listBars() {
    const root = document.getElementById('view');
    if (!FIGURES || !root) return;
    Object.keys(K.lists).forEach((id) => {
      const f = root.querySelector(`#${id} > .pfold-body`);
      if (!f || !f.firstElementChild || f.querySelector('[data-listx]')) return;
      const spec = K.lists[id];
      if (!spec.rows(f).length) return;
      f.insertAdjacentHTML(
        'afterbegin',
        K.expBar(['pdf', 'svg', 'png', 'tsv'], 'listx', spec.title)
          .replace(/data-listx="(\w+)"/g, `data-listx="$1" data-list-id="${esc(id)}"`)
          .replace('class="exp"', 'class="exp" data-for-tx="list"')
      );
    });
  }
  K.clicks.push([
    '[data-listx]',
    (el) => {
      const spec = K.lists[el.dataset.listId],
        body = el.closest('.pfold-body') || el.closest('details, section') || document.getElementById('view');
      if (!spec || !body) return;
      const rows = spec.rows(body),
        title = withGene(spec.title),
        holder = document.createElement('div');
      holder.style.cssText = 'position:absolute;left:-99999px;top:0;width:900px';
      holder.innerHTML = `<table class="tbl"><thead><tr>${spec.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows
        .map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`)
        .join('')}</tbody></table>`;
      document.body.appendChild(holder);
      const t = holder.querySelector('table');
      const done = () => holder.remove();
      K.tableExport(
        el.dataset.listx,
        el,
        holder,
        { title, cite: slug(spec.title), sub: '', total: rows.length },
        fileOf(spec.title),
        () => {
          const f = spec.tsv?.(body);
          return f ? K.fileTsv(title, f.what, f.head, f.rows) : domTsv(t, title);
        }
      );
      setTimeout(done, 8000);
    },
  ]);
  K.clicks.push([
    '[data-tblx]',
    (el) => {
      const t = document.querySelector(`table[data-tx="${el.closest('.exp').dataset.forTx}"]`);
      if (!t) return;
      const title = titleOf(t),
        shown = withGene(title),
        box = t.closest('.tbl-card, .tbl-wrap, .cv-wrap') || t;
      K.tableExport(
        el.dataset.tblx,
        el,
        box,
        {
          title: shown,
          cite: slug(title),
          sub: subOf(t),
          total: [...t.tBodies].reduce((n, b) => n + b.rows.length, 0),
        },
        fileOf(title),
        async () => {
          if (t.dataset.tsv) await K.names();
          return tsvOf(t, shown);
        }
      );
    },
  ]);
  // ---- a chart of the page (a lollipop, a histogram) with the standard Download menu: PDF, SVG and PNG of the drawing as the page shows
  // it, in the light palette and with the frame's title, subtitle, note and credit; the TSV is the chart's rows --------------------
  // K.chartBar(id, {title, sub, note, svg: () => the page's <svg>, head: [...], rows: () => [[...]] }) is the menu to place beside it
  const CHARTS = {};
  const light =
    '--ink:#111827;--ink-2:#374151;--muted:#5f6f78;--line:#e0e8eb;--line-strong:#c7d4d9;--surface:#ffffff;--more:#b42318;--less:#334155;';
  // the drawing's markup with the styles that come from the page's stylesheet written out as attributes
  function bakedSvg(svg) {
    const vb = svg.getAttribute('viewBox')
        ? svg.getAttribute('viewBox').split(/\s+/).map(Number)
        : [0, 0, +svg.getAttribute('width') || 560, +svg.getAttribute('height') || 200],
      holder = document.createElement('div');
    holder.style.cssText = `position:fixed;left:-100000px;top:0;width:${vb[2]}px;${light}--accent:${K.accent()}`;
    holder.innerHTML = svg.outerHTML;
    document.body.appendChild(holder);
    try {
      holder.querySelectorAll('svg *').forEach((n) => {
        const cs = getComputedStyle(n);
        ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-dasharray', 'font-size', 'font-weight'].forEach(
          (q) => {
            const x = cs.getPropertyValue(q);
            if (x && !(q === 'stroke-dasharray' && x === 'none')) n.setAttribute(q, x);
          }
        );
        ['class', 'style', 'data-tip', 'tabindex'].forEach((x) => n.removeAttribute(x));
        if (n.tagName === 'title') n.remove();
      });
      return { inner: holder.firstElementChild.innerHTML, W: vb[2], H: vb[3] };
    } finally {
      holder.remove();
    }
  }
  // the page's key of a chart, an entry at a time (its mark, then its words), wrapped between entries, as the figure's own key
  function chartKey(root, sel, Wd) {
    const KS = 10.5,
      P = 20,
      GAP = 22;
    const items = [...root.querySelectorAll(sel)].map((e) => {
      const sv = e.querySelector('svg'),
        label = clean(
          [...e.childNodes]
            .filter((n) => n !== sv)
            .map((n) => n.textContent)
            .join(' ')
        ),
        b = sv ? bakedSvg(sv) : null;
      return { b, label, w: (b ? b.W + 6 : 0) + K.tw(label, KS) * 1.08 + GAP, h: Math.max(b ? b.H : 0, 16) };
    });
    const lines = [];
    let x = P;
    items.forEach((it) => {
      if (!lines.length || (x > P && x + it.w > Wd - P)) {
        lines.push([]);
        x = P;
      }
      lines[lines.length - 1].push({ ...it, x });
      x += it.w;
    });
    let y = 0;
    const out = lines.map((ln) => {
      const h = Math.max(...ln.map((i) => i.h)),
        g = ln
          .map(
            (i) =>
              `<g transform="translate(${i.x.toFixed(1)},${y})">${i.b ? `<g transform="translate(0,${((h - i.b.H) / 2).toFixed(1)})">${i.b.inner}</g>` : ''}` +
              `<text x="${i.b ? i.b.W + 6 : 0}" y="${(h / 2 + 3.7).toFixed(1)}" font-size="${KS}" fill="${K.PAL.muted}">${esc(i.label)}</text></g>`
          )
          .join('');
      y += h + 6;
      return g;
    });
    return { svg: out.join(''), h: out.length ? y + 2 : 0 };
  }
  K.chartBar = (id, o) => {
    CHARTS[id] = o;
    // (data-for-tx: the bar is a chart's, so a table beside it still gets its own bar)
    return K.expBar(['pdf', 'svg', 'png', 'tsv'], 'chartx', o.title)
      .replace(/data-chartx="(\w+)"/g, `data-chartx="$1" data-chart-id="${esc(id)}"`)
      .replace('class="exp"', 'class="exp" data-for-tx="chart"');
  };
  K.clicks.push([
    '[data-chartx]',
    (el) => {
      const o = CHARTS[el.dataset.chartId],
        svg = o?.svg();
      if (!svg) return;
      const title = withGene(o.title);
      K.exportFigure(
        el.dataset.chartx,
        () => {
          const f = bakedSvg(svg),
            Wd = f.W + 40,
            key = o.key ? chartKey(svg.closest('[data-chart-for]'), o.key, Wd) : { svg: '', h: 0 };
          return K.figureFrame({
            title,
            sub: o.sub || '',
            W: Wd,
            keySvg: key.svg,
            keyH: key.h,
            body: `<g transform="translate(20,0)">${f.inner}</g>`,
            bodyH: f.H,
            note: (typeof o.note === 'function' ? o.note() : o.note) || '',
            extra: { figure_kind: 'chart' },
            dois: K.figDois(slug(o.file || o.title)),
          });
        },
        fileOf(o.file || o.title),
        el,
        () =>
          K.preamble(title, `the chart "${title}" as shown on the page, one row each.`) +
          [o.head, ...o.rows()].map((r) => r.join('\t')).join('\n') +
          '\n'
      );
    },
  ]);
  // ---- one scheme for the names of downloaded files: <site>_<page or protein>_<figure>[_selection]_<date>.<ext> ----------------
  // applied to every name that starts with the site's id (or its marks' plural, the older tables' form) by K.download
  const today = () => {
    const d = new Date(),
      z = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
  };
  // what a selection is called in a file's name: its gene (one protein) or genes-N (N proteins)
  function selToken() {
    const ids = K.sel?.proteinIds?.();
    if (!ids || !ids.size) return 'selection';
    if (ids.size === 1) {
      const acc = K.D.proteins?.[[...ids][0]]?.[0],
        p = acc && K.sel.byAcc?.[acc],
        g = p && String(p.gene || p.acc).replace(/[^\w.-]+/g, '_');
      if (g) return g;
    }
    return `genes-${ids.size}`;
  }
  function stem(file) {
    const m = /^(.*?)(\.[A-Za-z0-9]{2,4})?$/.exec(file),
      ext = m[2] || '',
      site = K.D.site.id,
      mk = slug(K.W.marks);
    let b = m[1];
    if (mk !== site && b.startsWith(mk + '_')) b = site + b.slice(mk.length);
    else if (!b.startsWith(site + '_')) return file;
    let rest = b.slice(site.length + 1).replace(/(^|_)(p|s|m)-(?=[a-z])/g, '$1'); // a figure's internal id (p-cell) is not a name
    const date = (/_(\d{4}-\d{2}-\d{2})$/.exec(rest) || [])[1];
    if (date) rest = rest.slice(0, -date.length - 1);
    const toks = rest.split('_').filter((t, i, a) => t && t.toLowerCase() !== (a[i - 1] || '').toLowerCase());
    // a protein's page: its gene in the name, in place of its accession
    if (K.S.view === 'protein' && K.S.arg) {
      const acc = String(K.S.arg).split('/')[0],
        p = K.sel?.byAcc?.[acc],
        g = p && (p.gene || p.acc);
      if (g) {
        const k = toks.findIndex((t) => t.toLowerCase() === acc.toLowerCase());
        if (k >= 0) toks.splice(k, 1);
        if (!toks.some((t) => t.toLowerCase() === slug(g))) toks.unshift(g);
      }
    }
    // a possessive loses its apostrophe whole ("release's" is "releases", not "release_s")
    for (let i = toks.length - 1; i > 0; i--)
      if (toks[i] === 's' && /[a-z]$/i.test(toks[i - 1])) toks.splice(i - 1, 2, toks[i - 1] + 's');
    if (K.sel?.active()) {
      const at = toks.indexOf('selection');
      if (at >= 0) toks[at] = selToken();
      else if (K.followsSelection?.(K.S.view)) toks.push(selToken());
    }
    return `${site}_${toks.join('_')}_${date || today()}${ext}`;
  }
  Object.assign(K, { tableFigure, tableExport, pageCx, textTable, stem });
});
