/* The Interactions view of a protein, site first: who binds each of its marks (the records of
   website.tables, grouped by what they show), then its protein partners and the complexes that hold it (the partner table, with the
   share of partners that carry the mark against the dataset's share of all proteins), then the writers and readers among its
   partners and the marks of its other partners that they bind. The network and the interface lists follow (kit-pnet.js).
   Reads website.protein.card.writer.partners (the partner table and its classes) and website.protein.card.records; knows no
   mark, class or organism by name. A module of the site kit: K.pix. */
(window.PTMC_MODULES ||= []).push((K) => {
  'use strict';
  const { D, W, esc, int, cap } = K;
  const CARD = D.protein_view?.card || {},
    PT = CARD.writer?.partners || null;
  if (!PT || !K.card) return;
  const UI = { tab: 'partners', all: false, rows: matchMedia('(max-width: 700px)').matches ? 3 : 6 };
  // a row kept out of sight beyond the rows the page shows: the table, its TSV and its row count hold every row
  const MORE = ' data-more hidden';
  const num = (v) => (v === '' || v == null || !isFinite(+v) ? null : +v);
  const pc = (k, n) => (n ? `${Math.round((100 * k) / n)}%` : '–');
  const IDX = new Map((D.proteins || []).map((p) => [p[0], p]));
  const isListed = (a) => IDX.has(a);
  // a protein in a list: gene and accession, linked to its page here or to UniProt (the sitecard's one drawing)
  const link = (acc, name, show) => K.card.protRef(acc, name, { listed: isListed(acc), show });
  // the class names: the card's own, else those of the partner filter (website.search.partners); a partner may have several
  const LABELS = Object.keys(PT.classes || {}).length ? PT.classes : D.search?.partners?.classes || {};
  const codesOf = (c) =>
    String(c || '')
      .split(/\s*;\s*/)
      .filter(Boolean);
  const firstClass = (r) => codesOf(r.classes).find((c) => LABELS[c]);
  const classWord = (c) =>
    codesOf(c)
      .map((x) =>
        String(LABELS[x] || x)
          .replace(/^an? /, '')
          .replace(/\s+associated with \{gene\}$/, '')
          .replace(/\{gene\}/g, '')
      )
      .join(', ');
  // the class as one partner's label: a plural acronym loses its s, and a trailing "proteins" is dropped
  const classOne = (c) =>
    classWord(c)
      .replace(/\s+proteins$/i, '')
      .replace(/([A-Z])s$/, '$1');

  // ---- the complexes the protein is in: the page table of the Interactions page, read once, when the tab is on --------------
  let CX = null,
    cxAsk = false;
  const cxLoad = () => {
    if (CX || cxAsk) return CX;
    cxAsk = true;
    let inl = null;
    try {
      inl = JSON.parse(document.getElementById('page-table-data')?.textContent || '{}').complexes;
    } catch (e) {
      inl = null;
    }
    (inl ? Promise.resolve(inl) : fetch('data/pages/complexes.json').then((r) => (r.ok ? r.json() : null))).then(
      (d) => {
        CX = d || { rows: [] };
        K.render();
      },
      () => {
        CX = { rows: [] };
        K.render();
      }
    );
    return CX;
  };
  const complexesOf = (acc) =>
    (cxLoad()?.rows || [])
      .filter((r) => (r[5] || []).includes(acc))
      .sort(
        (a, b) =>
          (a[2] === 'curated' ? 0 : 1) - (b[2] === 'curated' ? 0 : 1) ||
          (num(a[7]) ?? 1) - (num(b[7]) ?? 1) ||
          b[4] - a[4]
      );

  // ---- the reader and writer paths: a partner of a class, and the partners of this protein that it also binds ------------------
  const PATHS = {}; // acc -> [{ acc, name, cls, also: [names] }] or undefined while asked
  function askPaths(acc, parts) {
    if (acc in PATHS) return;
    PATHS[acc] = undefined;
    const cls = parts.filter(firstClass).slice(0, 8),
      mine = new Map(parts.map((r) => [r.partner_accession, r.partner]));
    Promise.all(cls.map((r) => K.card.load(r.partner_accession).then((tb) => ({ r, tb })))).then((xs) => {
      PATHS[acc] = xs.map(({ r, tb }) => ({
        acc: r.partner_accession,
        name: r.partner,
        cls: firstClass(r),
        also: tb
          ? K.card
              .rows(tb, PT.table)
              .filter((q) => mine.has(q.partner_accession) && q.partner_accession !== acc && !firstClass(q))
              .map((q) => [q.partner_accession, q.partner])
          : [],
      }));
      fillPaths(acc);
    });
  }
  function fillPaths(acc) {
    const el = document.querySelector('[data-pix-paths]');
    if (!el || el.dataset.pixPaths !== acc || !PATHS[acc]) return;
    const xs = PATHS[acc];
    el.innerHTML = xs.length
      ? `<ul class="pix-paths">${xs
          .map(
            (x) =>
              `<li>${link(x.acc, x.name)} <span class="muted">(${esc(classOne(x.cls))}):</span> ${
                x.also.length
                  ? `<span class="muted">also binds</span> ${x.also
                      .slice(0, 8)
                      .map(([a, n]) => link(a, n))
                      .join(', ')}${x.also.length > 8 ? ` <span class="muted">+${x.also.length - 8}</span>` : ''}`
                  : '<span class="muted">none</span>'
              }</li>`
          )
          .join('')}</ul>`
      : '<p class="muted small">None of its protein partners is in a writer or reader class.</p>';
  }

  // a protein's partners in the site's partner table: the one list the protein page, its folds and every pointer count
  const partnersOf = (tb) => (tb && K.card.has(PT.table) ? K.card.rows(tb, PT.table) : []);
  // a line for another page (the Network panel): how many partners the protein has in all, linking to this section
  const countNote = (acc) =>
    K.card.load(acc).then((tb) => {
      const n = partnersOf(tb).length;
      return n
        ? `${int(n)} protein partners (STRING) in <a href="${esc(K.link('protein', acc + '/interactions'))}">Protein interactions</a>`
        : '';
    });
  // ---- the view ---------------------------------------------------------------------------------------------------------
  // graph: the small STRING graph (kit-pnet.js), drawn under the partner table; after: what follows the lists (the interfaces)
  function html(p, rec, tb, graph = '', after = '') {
    if (!tb) return K.loading('Loading the interaction tables…') + graph + after;
    const gene = p.gene || p.acc,
      parts = partnersOf(tb).sort((a, b) => (num(b.score) || 0) - (num(a.score) || 0));
    const who = K.card.proteinRecords?.(
      p,
      tb,
      (pos) => K.prot.siteLabel(p.acc, pos),
      isListed,
      (pos) => K.prot.summaryAt?.(p.acc, pos)?.writer?.[1]
    );
    let out = '';
    // a one-line guide to the lists below (the STRING graph and the Network are drawn by kit-pnet.js)
    const go = (id, t) => `<a href="${esc(location.hash)}" data-jump="${id}">${t}</a>`,
      guide = [
        who?.n && go('pix-sites', 'Proteins at the sites'),
        parts.length && go('pix-string', 'Protein partners (STRING)'),
        K.netHref?.(p) && go('pix-network', 'Network'),
      ].filter(Boolean);
    if (parts.length || who?.n) out += `<p class="small pix-guide muted">In this section: ${guide.join(' · ')}</p>`;
    // 1. who binds each mark
    if (who)
      out +=
        `<section class="pix-sec"><h4 id="pix-sites">Proteins at the sites</h4>` +
        (who.n
          ? `<p class="sub">Writers or readers on record: ${int(who.n)} of ${int(rec.marks.length)} ${esc(W.marks)}.</p><div class="tbl-card"><table class="tbl compact stackable pix-who"><thead><tr><th>` +
            `Site</th><th>Binding and writing proteins</th><th class="num">Papers</th></tr></thead><tbody>${who.rows
              .map((r, i) => (UI.all || i < UI.rows ? r : r.replace(/^<tr/, `<tr${MORE}`)))
              .join('')}</tbody></table>` +
            `</div>` +
            (who.rows.length > UI.rows
              ? `<p><button type="button" class="linkish small" data-pix-all>${
                  UI.all ? 'Fewer sites' : `All ${int(who.rows.length)} sites`
                }</button></p>`
              : '')
          : K.noData(`No record names a binding or writing protein at a ${W.mark} of ${gene}.`)) +
        '</section>';
    // 2. partners and complexes
    if (parts.length) {
      const marked = parts.filter((r) => r.partner_marked === 'true').length,
        base = D.counts?.proteins && D.run?.snapshot?.entries ? D.counts.proteins / D.run.snapshot.entries : null;
      const cx = UI.tab === 'complexes' ? complexesOf(p.acc) : null,
        nCx = K.proteinAttr?.(p.acc, 'complexes');
      const tab = (id, label, n) =>
        `<button type="button" role="tab" data-pix-tab="${id}" aria-pressed="${UI.tab === id}">${esc(label)} <span class="muted">${n == null ? '' : int(n)}</span></button>`;
      out +=
        `<section class="pix-sec"><h4 id="pix-string">${UI.tab === 'complexes' ? 'Protein complexes' : 'Protein partners (STRING)'}</h4><div class="seg" role="group" ` +
        `aria-label="Protein partners or complexes">${tab('partners', 'Protein partners', parts.length)}${tab(
          'complexes',
          'Complexes',
          nCx === '' || nCx == null ? null : +nCx
        )}</div>`;
      if (UI.tab === 'partners') {
        out +=
          `<p class="pix-head"><b>${int(marked)} of ${int(parts.length)} partners (${pc(marked, parts.length)})</b> have ${esc(W.marks)}${
            base != null ? `; reviewed proteome ${pc(D.counts.proteins, D.run.snapshot.entries)}` : ''
          }. <span class="muted small">STRING physical, score ≥ ${esc(String(D.partners?.min_score ?? 0.7))}.</span>` +
          `</p>` +
          (`<div class="tbl-card"><table class="tbl compact pix-parts"><thead><tr><th>Protein</th><th class="num">` +
            `STRING score</th><th>${esc(cap(W.marks))}</th><th>Class</th></tr></thead><tbody>`) +
          parts
            .map(
              (r, i) =>
                `<tr${UI.all || i < UI.rows ? '' : MORE}><td>${link(r.partner_accession, r.partner, true)}</td><td ` +
                `class="num">${esc(num(r.score) != null ? num(r.score).toFixed(3) : '')}</td><td>${
                  r.partner_marked === 'true'
                    ? `<span class="yes" ` +
                      `title="This partner has ${esc(W.marks)} in this dataset">${((n) => (n ? int(n) : esc(W.marks)))(IDX.get(r.partner_accession)?.[4])}</span>`
                    : '<span class="muted">–</span>'
                }</td><td>${r.classes ? esc(classWord(r.classes)) : '<span class="muted">–</span>'}</td></tr>`
            )
            .join('') +
          `</tbody></table></div>` +
          (parts.length > UI.rows
            ? `<p><button type="button" class="linkish small" ` +
              `data-pix-all>${UI.all ? 'Fewer protein partners' : `All ${int(parts.length)} protein partners`}</button></p>`
            : '');
      } else if (!cx) out += K.loading('Loading the complexes…');
      else
        out += cx.length
          ? `<p class="pix-head"><b>${int(cx.length)} complex${cx.length === 1 ? '' : 'es'}</b> hold ${esc(gene)} and at least ` +
            `one other protein with ${esc(W.marks)}. <span class="muted small">Curated first, then predicted; q is ` +
            `the dataset’s test of the complex.</span></p><div class="tbl-card"><table class="tbl compact pix-cx">` +
            `<thead><tr><th>Complex</th><th>Source</th><th class="num">Members</th><th>With ${esc(W.marks)}</th></tr>` +
            `</thead><tbody>` +
            cx
              .map(
                (r, i) =>
                  `<tr${UI.all || i < 8 ? '' : MORE}><td>${esc(r[1] || r[0])}</td><td>${esc(
                    (D.page_tables?.complexes?.columns?.[2]?.values || {})[r[2]] || r[2]
                  )}</td><td ` +
                  `class="num">${int(r[3])}</td><td>${int(r[4])}<span class="muted small"> · ${(r[5] || [])
                    .filter((a) => a !== p.acc)
                    .slice(0, 4)
                    .map((a) => link(a, IDX.get(a)?.[1]))
                    .join(', ')}${(r[5] || []).length > 5 ? ' …' : ''}</span></td></tr>`
              )
              .join('') +
            (`</tbody></table>` + `</div>`) +
            (cx.length > 8
              ? `<p><button type="button" class="linkish small" data-pix-all>${
                  UI.all ? 'Fewer' : `All ${int(cx.length)}`
                }</button></p>`
              : '')
          : `<p class="muted small">No complex of the sets used here holds ${esc(gene)} with another protein that ` +
            `has ${esc(W.marks)}.</p>`;
      out += '</section>' + graph;
      // 3. writers and readers
      if (Object.keys(LABELS).length) {
        askPaths(p.acc, parts);
        out +=
          `<section class="pix-sec"><h4>` +
          `Writer and reader proteins</h4><div data-pix-paths="${esc(p.acc)}"><p class="muted small">Looking up their ` +
          `partners…</p></div></section>`;
      }
    } else out += graph;
    return out + after;
  }
  // the protein page's header: a button to the STRING protein partners, the one home of that table (this section)
  (K.protActions ||= []).push(
    (p, light) =>
      (!light &&
        `<a class="btn small" href="${esc(K.link('protein', p.acc + '/interactions', { open: 'pix-string,g-binding,p-ix' }))}" ` +
          `title="STRING protein partners of ${esc(p.gene || p.acc)}, the proteins at its ${esc(W.marks)} and its network">` +
          `Protein partners (STRING)</a>`) ||
      ''
  );
  K.pix = {
    html,
    partnersOf,
    countNote,
    fillPaths: () => {
      const el = document.querySelector('[data-pix-paths]');
      if (el) fillPaths(el.dataset.pixPaths);
    },
  };
  (K.afterRender ||= []).push(() => K.pix.fillPaths());
  K.clicks.push([
    '[data-pix-tab]',
    (b) => {
      UI.tab = b.dataset.pixTab;
      UI.all = false;
      K.render();
    },
  ]);
  K.clicks.push([
    '[data-pix-all]',
    () => {
      UI.all = !UI.all;
      const y = scrollY;
      K.render();
      scrollTo(0, y);
    },
  ]);
});
