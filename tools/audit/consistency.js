#!/usr/bin/env node
/* Consistency of one fact across the views of a built explorer: the same number, list or name shown in two places must agree.
   node tools/audit/consistency.js <base-url> --explorer <id> [--probes tools/audit/consistency_probes.json] [--verbose] [--out report.json]
   node tools/audit/consistency.js --observations file.json     compare observations already collected (no browser; the unit test)
   The probes run one after another in one browser; run explorers one after another too, not in parallel (a parallel run exhausts memory).
   For each probe of the explorer in the probes file (a protein, and a site of it) the script opens, in a headless browser:
     card      #protein/GENE/ACC/SITE, with the site card's folds open
     page      #protein/GENE/ACC, every fold open
     ix        #interactions?q=ACC
     sites     #sites?q=GENE
     proteins  #proteins?q=GENE
     network   #network?q=GENE
     downloads the Sites and Proteins TSV of the last two selections (the download buttons)
   and takes structured values from each as observations {fact, key, view, route, value, kind}. A fact is compared where two or more
   views give it; a view that does not show it gives no observation. Facts:
     sites_per_protein   the protein page's header, its site table, the Interactions and Sites headings, the Proteins row (and its
                         minimap), the Sites TSV rows, the Proteins TSV column
     string_partners     the Interactions cards, the protein page's partner list and "N of M partners", the Network note
     writers             the names a site's writer or kinase is shown with, from records (a name marked UniProt is left out): the site
                         card, the protein page's site table and Interactions row, the Interactions tab's "Writes:" row
     writers_all         the same with the UniProt names, and the Sites TSV column, which does not tell the two apart; a view that
                         hides some names ("+N in other species") must lie inside the full list
     tcga_filtered, depmap_filtered   the site table's and the Sites card's counts (without hypermutated tumors)
     tcga_all, depmap_all             the site card, the site table's "(M in all)", the map track's ticks for the same site, and the Sites
                                      TSV's tcga_change_tumours or depmap_change_lines added up, which take no filter (the track row is
                                      found by its name, not by where it is drawn)
     gnomad                           the site table, the Sites card and the site card
     tcga_any, depmap_any             a change is listed exactly when the count is above 0: the Sites TSV, the card, the track
     partners_<kind>     the site card's chip for a kind of evidence, and the Sites TSV's list of that kind
     condensates         the protein page's tile, fold header and list, the Proteins row and TSV
     localization        the protein page's "Found in" line, within the compartments drawn as found here and named in the maps' terms table
     writer_line         the site table's writer cell and the site card's writer line read the same
     track_row_changes   the changes of a map track's row ("Tumors (TCGA)", "Cell lines (DepMap)") at the site: the row's ticks (by the
                         row named at the end of each tick's label), the row's change labels (drawn with data-row) and the Sites
                         TSV's tcga_changes or depmap_changes; the changes of one source are never read from another's row
     disease_families    the family names of the protein page's two lists (the checked families, and the additional ones) and the
                         Proteins TSV's list
     tsv_hygiene         no cell of a download holds a control glyph of the page (▸ ▾ ▶ …) or a word run on after "other species"
     mutations_block     the site's mutations as the site card's Mutations block shows them and as the Mutations page shows the same selected
                         site (#mutations?q=ACC:SITE): the changes and the all-samples count of TCGA and DepMap ("in N tumors", "(N in all)"), the
                         ClinVar and gnomAD counts, and each source's observed/expected, p and q; the page's ranked table row of the site
                         (changes, observed/expected, q) and the Sites TSV's tcga_change_tumours / depmap_change_lines join the same facts
                         (tcga_filtered, tcga_all, depmap_filtered, depmap_all, gnomad, clinvar, oe_<source>, p_<source>, q_<source>)
     source_views        each source name of the card's Mutations block (TCGA, DepMap, ClinVar, gnomAD) is a link; the Mutations page it opens has that
                         source's Source and View controls pressed (linked_source), marks the site's row in that source's ranked table (the ClinVar
                         view's list for ClinVar), and the row shows the card's count, observed/expected and q, and the table's download the card's p
                         (gnomAD ranks the lower tail: its q and p are not the card's)
     site_partners       the site card's records summary ("28 partners, 26 papers") and the Interactions tab's chip for the same selected site
     p_<source>          also the p_more of the Mutations page's ranked table download (TCGA), against the p the card's rows print
     tile_more           an Overview tile's "+N more" and the classes the question's page outlines when it is opened from the link
     by_protein <page>: <column>  each cell of a page's table by protein, for a selection of two proteins, against the count for the
                         protein selected alone: the Sites page filtered to the column's classes or values, or the sites of the Sites
                         TSV that have a row of the column's kinds in its page table
     list_lengths        a number that summarizes a list equals the list's length ("Showing the first K of N", "All N protein partners",
                         "Writers or readers on record: K of N")
   Exit 1 on any mismatch; one line per mismatch on stderr: explorer | protein site | fact | views and their values | routes.
   Exit 2 on a usage error or a view that could not be read at all. JSON report on stdout (or --out). */
'use strict';
const fs = require('fs');
const path = require('path');

/* ---------- the comparison (pure: no browser) ---------- */

const STOP = new Set(['and', 'in', 'other', 'species', 'more', 'proteins', 'type', 'i', 'indirect', 'uniprot', 'the', 'of', 'records']);
const GLYPHS = /[▸▾▶▼►◂◀▴…]/g; // the page's control glyphs, which no download cell holds
const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const toNum = (s) => (s == null ? null : +String(s).replace(/,/g, ''));

/* gene-like names of a list as the views write it: "PRMT1 +2 in other species · PRMT5, PRMT7 (UniProt)". Names in a segment
   marked (UniProt) are dropped unless uniprot is true; hidden is the number of names a "+N in other species" stands for. */
function splitNames(text, uniprot) {
  const t = clean(text);
  const out = { names: [], hidden: 0 };
  if (!t || /^[–—-]$/.test(t)) return out;
  for (const seg of t.split(/\s·\s|\s;\s(?=[A-Za-z])/)) {
    const fromUniprot = /\(UniProt\)/.test(seg);
    if (fromUniprot && !uniprot) continue;
    let s = seg
      .replace(GLYPHS, ' ')
      .replace(/\bNo human \w+/i, ' ')
      .replace(/(?:\+\s*)?(\d+)\s+in other species/g, (m, n) => ((out.hidden += +n), ''));
    // an open "+N in other species" lists them with their species: nothing is hidden then
    out.hidden = Math.max(0, out.hidden - (seg.match(/\([A-Z][a-z]*\.? [a-z]+\)/g) || []).length);
    s = s.replace(/\([^)]*\)/g, ' ');
    for (const tok of s.split(/[,;\s]+/)) {
      const x = clean(tok);
      if (/^[A-Za-z][A-Za-z0-9-]*$/.test(x) && !STOP.has(x.toLowerCase())) out.names.push(x);
    }
  }
  out.names = [...new Set(out.names.map((x) => x.toLowerCase()))].sort();
  return out;
}

const show = (o) =>
  o.kind === 'set' ? `{${o.value.join(', ')}}${o.partial ? ' (at least)' : ''}${o.hidden ? ` +${o.hidden} hidden` : ''}` : String(o.value);

/* two observations of one fact agree: numbers and text are equal; sets are equal, or a partial set lies inside the other */
const pnum = (x) => {
  const v = parseFloat(String(x == null ? '' : x).replace('\u2212', '-'));
  return Number.isFinite(v) ? +v.toPrecision(2) : null;
};
function agree(a, b) {
  // a p value is read to the two digits the pages print: a download's 0.6397 and the page's 0.64 are one value; a blank is none
  if (a.kind === 'p' || b.kind === 'p') return pnum(a.value) !== null && pnum(a.value) === pnum(b.value);
  if (a.kind === 'set' && b.kind === 'set') {
    const sa = new Set(a.value),
      sb = new Set(b.value);
    const inside = (x, y) => [...x].every((v) => y.has(v));
    if (a.partial && b.partial) return true;
    if (a.partial) return inside(sa, sb);
    if (b.partial) return inside(sb, sa);
    return sa.size === sb.size && inside(sa, sb);
  }
  return a.value === b.value;
}

/* The facts of a site's mutations as one view writes them (the text of the site card's Mutations block, or of the Mutations page's
   selected-site block, which draws the same rows): [{ fact, via, value }]. via names the row the number is read from, so two rows of
   one view that state one number are compared too. Sources are read by the label the rows give them (TCGA, DepMap, ClinVar, gnomAD). */
const SRCKEY = (l) => (/tcga/i.test(l) ? 'tcga' : /depmap/i.test(l) ? 'depmap' : /clinvar/i.test(l) ? 'clinvar' : /gnomad/i.test(l) ? 'gnomad' : null);
function mutFacts(text) {
  const out = [],
    t = String(text || '').replace(/[ \t]+/g, ' '),
    num = (x) => toNum(x),
    put = (fact, via, value) => value != null && !Number.isNaN(value) && out.push({ fact, via, value });
  // the card's row of UniProt's natural variants at the residue ("none reported at this residue", or the variants' lines)
  const uv = /UniProt variants ([^\n]+)/.exec(t);
  if (uv) put('uniprot_variants', 'uniprot variants', clean(uv[1]));
  // "Changes vs expected": TCGA 6 observed changes (9 in all) · observed/expected 2.8 (p 0.017, q 1.00) · DepMap 1 observed change · ...
  const re = /([A-Za-z][A-Za-z0-9]*) (\d[\d,]*) observed (?:change|variant)s?(?: \((\d[\d,]*) in all\))?(?: · observed\/expected ([\d.]+)(?: \((?:p ([^,)]+))?(?:, )?(?:q ([^)]+))?\))?)?/g;
  let m;
  while ((m = re.exec(t))) {
    const k = SRCKEY(m[1]);
    if (!k) continue;
    const via = 'changes vs expected';
    if (k === 'tcga') put('tcga_filtered', via, num(m[2]));
    else if (k === 'depmap') put('depmap_filtered', via, num(m[2]));
    else put(k === 'gnomad' ? 'gnomad' : 'clinvar', via, num(m[2]));
    if (m[3] != null) put(k + '_all', via + ' (in all)', num(m[3]));
    if (m[4] != null) put('oe_' + k, via, m[4]);
    if (m[5] != null) put('p_' + k, via, m[5].trim());
    if (m[6] != null) put('q_' + k, via, m[6].trim());
  }
  // "in 9 tumors (TCGA)", "in 1 cell line (DepMap)": every sample with a change, no filter
  for (const x of t.matchAll(/in (\d[\d,]*) [a-z ]+? \(([A-Za-z0-9]+)\)/g)) {
    const k = SRCKEY(x[2]);
    if (k === 'tcga' || k === 'depmap') put(k + '_all', 'in cancers', num(x[1]));
  }
  // the inherited variants rows: "ClinVar: 6 variants, ..." and "gnomAD: 40 variants"
  for (const x of t.matchAll(/(ClinVar|gnomAD): (\d[\d,]*|no) variants?/gi)) {
    const k = SRCKEY(x[1]);
    put(k === 'gnomad' ? 'gnomad' : 'clinvar', 'inherited variants', /^no$/i.test(x[2]) ? 0 : num(x[2]));
  }
  return out;
}

/* the page's own writing of a p or q (kit-propensity.js fq), so a number of a download compares as text with the page's */
function fq(v) {
  const q = toNum(v);
  if (q == null || Number.isNaN(q)) return null;
  if (q === 0) return '< 1e−300';
  if (q < 0.001) return q.toExponential(1).replace('e-', 'e−');
  if (q < 0.1) return q < 0.05 && q.toFixed(3) === '0.050' ? '< 0.05' : q.toFixed(3);
  return q.toFixed(2);
}

/* The facts of the row a source link lands on (a row of that source's ranked table, text "GENE<tab>SITE ...<tab>k<tab>O/E<tab>q<tab>expected"),
   and the p of the same site in the table's download (columns accession, site, p_more or p_fewer): [{ fact, via, value }].
   gnomAD ranks the lower tail, so its q and p are another test than the card's and are not compared. */
function landedFacts(key, rowText, gene, site, tsvRows) {
  const out = [],
    esc = (x) => x.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&'),
    m = new RegExp(`^${esc(gene)}\\t${esc(site)}\\b[^\\t]*\\t(\\d[\\d,]*)\\t([\\d.]+)\\t([^\\t]+)\\t`).exec(String(rowText || '').replace(/\u00a0/g, ' ').trim());
  const fact = key === 'tcga' ? 'tcga_filtered' : key === 'depmap' ? 'depmap_filtered' : key,
    via = `${key} view row`;
  if (m) {
    out.push({ fact, via, value: toNum(m[1]) }, { fact: 'oe_' + key, via, value: m[2] });
    if (key !== 'gnomad') out.push({ fact: 'q_' + key, via, value: clean(m[3]) });
  }
  const t = (tsvRows || []).find((r) => new RegExp(`^${esc(site)}\\b`).test(r.site || ''));
  if (t && key !== 'gnomad') {
    const p = fq(t.p_more);
    // the release's file keeps the upper-tail p only for a site with more than expected: the download's p is blank for the others
    if (p != null && String(t.p_more).trim() !== '') out.push({ fact: 'p_' + key, via: `${key} view download`, value: p });
  }
  return out;
}

/* The card's records summary "28 partners, 26 papers · ..." as the number of partners, and the Interactions tab's chip "28 partners"
   (chips: the texts of its few-site chips): null where the view has no such line. */
const cardPartners = (text) => {
  const m = /(\d[\d,]*) partners?, \d[\d,]* papers?/.exec(String(text || ''));
  return m ? toNum(m[1]) : null;
};
const chipPartners = (chips) => {
  const m = (chips || []).map((c) => /^(\d[\d,]*) partners?$/.exec(clean(c))).find(Boolean);
  return m ? toNum(m[1]) : null;
};

/* The p_more of one site in a ranked table's download (gene and site columns, p_more or p_fewer): the text of the cell, '' when blank; null when the site is not in it. */
function tsvP(text, gene, site) {
  const rows = String(text || '').split('\n').filter((l) => l && !l.startsWith('#'));
  const head = (rows[0] || '').split('\t'),
    ig = head.indexOf('gene'),
    is = head.indexOf('site'),
    ip = head.indexOf('p_more');
  if (ig < 0 || is < 0 || ip < 0) return null;
  const r = rows.slice(1).map((l) => l.split('\t')).find((v) => v[ig] === gene && v[is] === site);
  return r ? clean(r[ip]) : null;
}

/* One site's row in the Mutations page's ranked tables: the heading names the source, the row reads "GENE<tab>SITE ...<tab>k<tab>O/E<tab>q<tab>expected". */
function rankedRows(text, gene, site) {
  const out = [],
    lines = String(text || '').split('\n'),
    esc = (x) => x.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&'),
    row = new RegExp(`^${esc(gene)}\\t${esc(site)}\\b[^\\t]*\\t(\\d[\\d,]*)\\t([\\d.]+)\\t([^\\t]+)\\t`);
  let src = null;
  for (const l of lines) {
    const h = /^(.*), ranked by p$/.exec(l.trim()) || /^(.*) ranked by p$/.exec(l.trim());
    if (h) src = SRCKEY(h[1]);
    const m = src && row.exec(l);
    if (m) {
      const via = 'ranked table';
      out.push({ fact: src === 'tcga' ? 'tcga_filtered' : src === 'depmap' ? 'depmap_filtered' : src, via, value: toNum(m[1]) });
      out.push({ fact: 'oe_' + src, via, value: m[2] });
      // the gnomAD table ranks the lower tail (fewer variants than expected): its q is another test than the card's, which is not compared
      if (src !== 'gnomad') out.push({ fact: 'q_' + src, via, value: clean(m[3]) });
      src = null;
    }
  }
  return out;
}

function compare(observations) {
  const groups = new Map();
  for (const o of observations) {
    if (o.value == null || (o.kind === 'num' && Number.isNaN(o.value))) continue;
    const k = `${o.explorer}\u0000${o.key}\u0000${o.fact}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(o);
  }
  const mismatches = [];
  for (const [, list] of groups) {
    if (list.length < 2) continue;
    const bad = new Set();
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++)
        if (!agree(list[i], list[j])) {
          bad.add(i);
          bad.add(j);
        }
    if (!bad.size) continue;
    const rows = [...bad].map((i) => list[i]);
    mismatches.push({
      explorer: rows[0].explorer,
      key: rows[0].key,
      fact: rows[0].fact,
      views: rows.map((o) => ({ view: o.view, value: show(o), route: o.route })),
    });
  }
  return mismatches;
}

const line = (m) =>
  `${m.explorer} | ${m.key} | ${m.fact} | ${m.views.map((v) => `${v.view}: ${v.value}`).join(' vs ')} | ${[...new Set(m.views.map((v) => v.route))].join(' ; ')}`;

/* ---------- the tables by protein (website.by_protein) ---------- */

// the Sites filter that keeps what a column counts; null for a column of a page table, which Sites has no filter for
const byProteinFilter = (c) => {
  const key = c.analysis ? 'a:' + c.analysis : c.attribute ? 't:' + c.attribute : null;
  return key && `${key}~${(c.classes || c.values).map(encodeURIComponent).join('|')}`;
};
// of a protein's sites (positions), those with a row of the column's kinds in its page table (data/pages/<table>.json)
function tableCount(table, protein, positions, column, values) {
  const j = table.columns.findIndex((x) => x.name === column) + 2,
    want = new Set(values),
    at = new Set(table.rows.filter((r) => r[0] === protein && want.has(r[j])).map((r) => r[1]));
  return [...new Set(positions)].filter((p) => at.has(p)).length;
}
// the two proteins the tables are read for: the probes' first two, else one of them and the protein with most sites
function byProteinPair(probes, proteins) {
  const accs = [...new Set(probes.map((p) => p.acc))];
  const rest = [...proteins].sort((a, b) => b[4] - a[4]).map((p) => p[0]);
  return [...new Set([...accs, ...rest])].slice(0, 2);
}

module.exports = { byProteinFilter, tableCount, byProteinPair, compare, splitNames, agree, line, mutFacts, rankedRows, landedFacts, srcKeyOf: SRCKEY, fq, cardPartners, chipPartners, tsvP };

/* ---------- the run ---------- */
function run() {
  if (opt('observations')) finish(JSON.parse(fs.readFileSync(opt('observations'), 'utf8')), {});
  else
    main().catch((e) => {
      console.error(e.stack || e);
      process.exit(2);
    });
}
const args = process.argv.slice(2);
const opt = (k) => {
  const i = args.indexOf('--' + k);
  return i >= 0 ? args[i + 1] : null;
};
const flag = (k) => args.includes('--' + k);
const finish = (observations, extra) => {
  const mismatches = compare(observations);
  if (flag('verbose')) {
    const n = {};
    for (const o of observations) n[o.fact] = (n[o.fact] || 0) + 1;
    console.error('facts: ' + Object.entries(n).map(([k, v]) => `${k} ${v}`).join(', '));
  }
  const report = { observations: observations.length, mismatches, ...extra };
  if (opt('out')) fs.writeFileSync(opt('out'), JSON.stringify(report, null, 1));
  else console.log(JSON.stringify(report, null, 1));
  for (const m of mismatches) console.error('MISMATCH ' + line(m));
  console.error(`consistency: ${observations.length} observations, ${mismatches.length} mismatch${mismatches.length === 1 ? '' : 'es'}`);
  process.exit(mismatches.length ? 1 : 0);
};

async function main() {
  const base = args.find((a) => !a.startsWith('--') && /^https?:/.test(a));
  const explorer = opt('explorer');
  if (!base || !explorer) {
    console.error('usage: consistency.js <base-url> --explorer <id> [--probes file] [--verbose] [--out file]');
    process.exit(2);
  }
  const probeFile = opt('probes') || path.join(__dirname, 'consistency_probes.json');
  const cfg = JSON.parse(fs.readFileSync(probeFile, 'utf8'));
  const ex = (cfg.explorers || {})[explorer];
  if (!ex) {
    console.error(`no probes for explorer ${explorer} in ${probeFile}`);
    process.exit(2);
  }
  const { chromium } = require('playwright');
  // the names of one writer cell in each view: from records (writers) and with the UniProt names (writers_all)
  const addWriters = (probe, site, view, route, text, isTsv) => {
    const rec = splitNames(text, false),
      all = splitNames(text, true);
    if (!isTsv) add(probe, site, 'writers', view, route, rec.names, { partial: rec.hidden > 0, hidden: rec.hidden });
    add(probe, site, 'writers_all', view, route, all.names, { partial: !isTsv && all.hidden > 0, hidden: all.hidden });
  };
  const verbose = flag('verbose');
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  const obs = [];
  const unreadable = [];

  /* a route drawn and settled: its text stops changing; every fold opened (they draw their long sections when opened) */
  async function open(hash, { folds = true } = {}) {
    await page.goto(base.replace(/#.*$/, '') + hash);
    await page.evaluate((h) => {
      if (location.hash !== h) location.hash = h;
    }, hash);
    let last = -1,
      same = 0;
    for (let i = 0; i < 60 && same < 3; i++) {
      await page.waitForTimeout(400);
      const n = await page.evaluate(() => (document.querySelector('#view') || document.body).innerText.length);
      same = n === last && n > 40 ? same + 1 : 0;
      last = n;
    }
    if (folds) {
      for (let pass = 0; pass < 4; pass++) {
        const closed = await page.evaluate(() => {
          const c = [...document.querySelectorAll('#view details:not([open]), #site-card details:not([open])')];
          c.forEach((d) => (d.open = true));
          return c.length;
        });
        await page.waitForTimeout(700);
        if (!closed) break;
      }
      await page.waitForTimeout(500);
    }
  }
  // a number that summarizes a list, and the list's length: two observations of one fact
  const addList = (probe, label, view, route, summary, length) => {
    add(probe, null, 'list_lengths', `${label}: number`, route, summary, { key: `${probe.gene} ${view}` });
    add(probe, null, 'list_lengths', `${label}: list`, route, length, { key: `${probe.gene} ${view}` });
  };
  const add = (probe, site, fact, view, route, value, extra = {}) => {
    if (value == null) return;
    const kind = extra.kind || (Array.isArray(value) ? 'set' : typeof value === 'number' ? 'num' : 'text');
    obs.push({ explorer, key: site ? `${probe.gene} ${site}` : probe.gene, fact, view, route, value, kind, ...extra });
  };

  async function download(selector, scope = '#view') {
    try {
      await page.evaluate((sc) => document.querySelector(`${sc} .xm-toggle`)?.click(), scope);
      const item = page.locator(selector).first();
      if (!(await item.count())) return null;
      const [d] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), item.click()]);
      const text = fs.readFileSync(await d.path(), 'utf8');
      const rows = text.split('\n').filter((l) => l && !l.startsWith('#'));
      const head = rows[0].split('\t');
      return rows.slice(1).map((r) => {
        const v = r.split('\t');
        return Object.fromEntries(head.map((h, i) => [h, v[i] == null ? '' : v[i]]));
      });
    } catch (e) {
      if (verbose) console.error('download failed:', e.message.slice(0, 120));
      return null;
    }
  }
  // a download from the menu of one section of the page (its Download toggle, then the item)
  async function downloadIn(section, item) {
    try {
      await page.evaluate((sel) => document.querySelector(sel + ' .xm-toggle')?.click(), section);
      const it = page.locator(`${section} ${item}`).first();
      if (!(await it.count())) return null;
      const [d] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), it.click()]);
      return fs.readFileSync(await d.path(), 'utf8');
    } catch (e) {
      if (verbose) console.error('download failed:', e.message.slice(0, 120));
      return null;
    }
  }
  const col = (row, names) => {
    for (const n of [].concat(names || [])) if (n in row) return row[n];
    return null;
  };
  const cols = ex.columns || {};

  for (const probe of ex.probes) {
    const { gene, acc, site } = probe;
    const routes = {
      card: `#protein/${gene}/${acc}/${site}`,
      page: `#protein/${gene}/${acc}`,
      ix: `#interactions?q=${acc}`,
      sites: `#sites?q=${gene}`,
      proteins: `#proteins?q=${gene}`,
      network: `#network?q=${gene}`,
      mut: `#mutations?q=${acc}:${site}`,
      ixs: `#interactions?q=${acc}:${site}`,
    };
    if (verbose) console.error(`probe ${explorer} ${gene} ${site}`);
    try {
      /* ---- the protein page ---- */
      await open(routes.page);
      // the Sites and mutations table starts folded: open it, and let the page draw it, before reading its rows
      await page.evaluate(() => {
        const d = document.getElementById('p-sitetab');
        if (d && !d.open) d.open = true;
      });
      await page.waitForTimeout(400);
      const pg = await page.evaluate(() => {
        const txt = (sel) => (document.querySelector(sel) || {}).innerText || '';
        const out = {};
        out.map = txt('#p-map').slice(0, 600);
        out.overview = txt('#g-overview');
        const t = document.querySelector('#p-sitetab table');
        if (t) {
          const heads = [...t.querySelectorAll('thead th')].map((h) => h.innerText.replace(/\s+/g, ' ').trim());
          out.heads = heads;
          out.rows = [...t.querySelectorAll('tbody tr')].map((tr) =>
            [...tr.children].map((c) => c.innerText.replace(/\s+/g, ' ').trim())
          );
          // the cells' text with every fold counted as open (innerText leaves out a closed fold's content)
          out.rowsText = [...t.querySelectorAll('tbody tr')].map((tr) => [...tr.children].map((c) => c.textContent.replace(/\s+/g, ' ').trim()));
        }
        out.ticks = [...document.querySelectorAll('#p-map svg [data-mi][aria-label]')].map((e) => e.getAttribute('aria-label'));
        out.rowLabels = [...document.querySelectorAll('#p-map svg text[data-row]')].map((t) => ({ row: t.getAttribute('data-row'), text: t.textContent }));
        out.dis = txt('#view');
        out.ix = txt('#p-ix');
        out.cond = txt('#p-cond');
        out.condNames = [...document.querySelectorAll('#p-cond a')]
          .filter((a) => /CD-CODE/.test(a.textContent))
          .map((a) => {
            const blk = a.closest('li, tr, article, div') || a.parentElement;
            return (blk.querySelector('h3, h4, b, strong, .name, .pc-name') || blk).innerText.split('\n')[0].trim();
          });
        out.cell = txt('#p-cell');
        out.mapTerms = [...document.querySelectorAll('#p-cell .pc-maps td')].map((td) => td.textContent);
        out.few = [...document.querySelectorAll('#p-ix .few-site, #view .few-site, #view .few-row')].slice(0, 400).map((e) => ({
          head: (e.querySelector('.few-head a, summary h3 a, summary h3') || {}).textContent || '',
          writes: [...e.querySelectorAll('.few-chip')].map((c) => c.textContent.replace(/\s+/g, ' ').trim()).find((x) => /^Writes:|^Phosphorylated by:|^Kinases?:/.test(x)) || null,
        }));
        return out;
      });
      const ROUTE = routes.page;
      const siteNoun = /(\d[\d,]*)\s+([A-Za-z][A-Za-z ]*?)\s+on\s+[\d,]+\s+aa/i.exec(pg.map);
      if (siteNoun) add(probe, null, 'sites_per_protein', 'page header', ROUTE, toNum(siteNoun[1]));
      if (pg.rows) {
        add(probe, null, 'sites_per_protein', 'page site table rows', ROUTE, pg.rows.length);
        const hi = (re) => pg.heads.findIndex((h) => re.test(h));
        const iW = hi(/^(writers?|kinases?)\b/i),
          iT = hi(/^TCGA/i),
          iD = hi(/^DepMap/i),
          iG = hi(/^gnomAD/i);
        const row = pg.rows.find((r) => r[0] === site || r[0].startsWith(site + ' '));
        if (row) {
          if (iW >= 0) {
            addWriters(probe, site, 'page site table', ROUTE, row[iW]);
            probe._tableWriter = pg.rowsText[pg.rows.indexOf(row)][iW];
          }
          const cell = (i, f) => {
            if (i < 0) return;
            const c = row[i] || '';
            // "none observed" says nothing of the tumors a filter left out; "N observed changes (M in all)" gives both
            const none = /none observed/.test(c);
            const n = none ? 0 : toNum((/(\d[\d,]*)\s+observed\s+(?:changes?|variants?)/.exec(c) || [])[1]);
            const all = none ? null : (/\((\d[\d,]*) in all\)/.exec(c) || [])[1];
            if (n == null) return;
            if (f === 'gnomad') return add(probe, site, 'gnomad', 'page site table', ROUTE, n);
            add(probe, site, f + '_filtered', 'page site table', ROUTE, n);
            if (!none) {
              const m = all != null ? toNum(all) : n;
              add(probe, site, f + '_all', 'page site table', ROUTE, m);
              add(probe, site, f + '_any', 'page site table', ROUTE, m > 0 ? 1 : 0);
            }
          };
          cell(iT, 'tcga');
          cell(iD, 'depmap');
          cell(iG, 'gnomad');
        }
      }
      // the map track's ticks at the site: the sum of the tumors (or cell lines) of each change, by the row the tick belongs to
      const tick = {};
      for (const label of pg.ticks) {
        const m = /^([A-Z*])(\d+)([A-Z*])\s+in\s+(\d[\d,]*)\s+(tumou?rs?|cell lines?)\b.*?\.\s*([^.]+)$/.exec(label);
        if (!m) continue;
        const k = `${m[6]}|${m[2]}`;
        tick[k] = (tick[k] || 0) + toNum(m[4]);
      }
      probe._ticks = tick;
      probe._tickNames = pg.ticks.flatMap((label) => {
        const m = /^([A-Z*]\d+[A-Z*])\s+in\s+\d[\d,]*\s+(?:tumou?rs?|cell lines?)\b.*?\.\s*([^.]+)$/.exec(label);
        return m ? [{ name: m[1], row: m[2].replace(/:.*$/, '').trim() }] : [];
      });
      // the string partners and "N of M partners"
      const sp = /([\d,]+)\s+of\s+([\d,]+)\s+partners/.exec(pg.ix);
      if (sp) add(probe, null, 'string_partners', 'page "N of M partners"', ROUTE, toNum(sp[2]));
      const all = /All\s+([\d,]+)\s+protein partners/.exec(pg.ix);
      if (all) add(probe, null, 'string_partners', 'page partner list heading', ROUTE, toNum(all[1]));
      // condensates
      const tile = /([\d,]+)\s*\n?\s*CD-CODE condensates?/.exec(pg.overview);
      if (tile) add(probe, null, 'condensates', 'page tile', ROUTE, toNum(tile[1]));
      const head = /([\d,]+)\s+condensates?\b/.exec(pg.cond);
      if (head) add(probe, null, 'condensates', 'page condensate fold', ROUTE, toNum(head[1]));
      const cnames = [...new Set(pg.condNames.map((x) => x.toLowerCase().replace(/\s*\(cd-code\)$/, '')))].sort();
      if (cnames.length) {
        add(probe, null, 'condensates', 'page condensate list', ROUTE, cnames.length);
        probe._cnames = cnames;
      }
      // localization: "Found in" within the compartments listed as found here
      const fin = /Found in:\s*(.+)/.exec(pg.cell);
      if (fin) {
        // the compartments of the line; those after a ";" carry a probability, and only "≥ 0.8" ones are drawn as found here
        const foundIn = fin[1]
          .split(/\s*;\s*/)
          .flatMap((seg, i) => (i && !/≥\s*0\.8/.test(seg) ? [] : seg.replace(/\bprobability.*$|\([^)]*\)/g, '').split('·')))
          .map((x) => clean(x).toLowerCase())
          .filter(Boolean);
        const here = [...pg.cell.matchAll(/(?:^|\n)([^\n]+)\nFound here/g)].map((m) => clean(m[1].replace(/\([^)]*\)/g, '')).toLowerCase());
        // the line's compartments are each drawn (found here) or named in the table of the maps' terms below it
        const terms = pg.mapTerms
          .filter((t) => !/not in this map|^\s*not\b/i.test(t))
          .flatMap((t) => t.replace(/\([^)]*\)/g, '').split('·'))
          .map((x) => clean(x).toLowerCase())
          .filter(Boolean);
        if (foundIn.length && (here.length || terms.length)) {
          add(probe, null, 'localization', 'page "Found in" line', ROUTE, foundIn.sort(), { partial: true });
          add(probe, null, 'localization', 'page drawing and map terms', ROUTE, [...new Set([...here, ...terms])].sort());
        }
      }
      probe._rowLabels = pg.rowLabels;
      // the protein page's disease families: the names of both lists ("Disease families (DisGeNET)", "More disease families")
      {
        const ls = pg.dis.split('\n').map(clean);
        const names = [];
        let on = false;
        for (const l of ls) {
          if (/^(Disease families \(DisGeNET\)|More disease families) \d+$/.test(l)) on = true;
          else if (on) {
            const m = /^(.+?)\s+[\d.,]+×\s+q\s/.exec(l);
            if (m) names.push(m[1].toLowerCase());
            else on = false;
          }
        }
        if (names.length) probe._families = [...new Set(names)].sort();
      }
      // the Interactions rows drawn on the page (the same rows as the Interactions tab)
      const fe = pg.few.find((f) => new RegExp(`\\b${site}$`).test(clean(f.head)));
      if (fe && fe.writes) {
        addWriters(probe, site, 'page Interactions row', ROUTE, fe.writes.replace(/^[^:]+:/, '').split(/·\s*(?:erases|binds|\+\d+ more)/)[0]);
      }
    } catch (e) {
      unreadable.push(`${gene} page: ${e.message.slice(0, 100)}`);
    }

    try {
      /* ---- the Interactions tab ---- */
      await open(routes.ix, { folds: false });
      const ix = await page.evaluate(() => {
        const few = [...document.querySelectorAll('#view .few-site, #view .few-row')].map((e) => ({
          head: (e.querySelector('.few-head a, summary h3 a, summary h3') || {}).textContent || '',
          text: e.innerText,
          chips: [...e.querySelectorAll('.few-chip')].map((c) => c.textContent.replace(/\s+/g, ' ').trim()),
        }));
        return { few, text: document.querySelector('#view').innerText };
      });
      const R = routes.ix;
      // "N of M <marks> on 1 protein": N is the protein's count, M the dataset's
      const tot = /(\d[\d,]*)(?:\s+of\s+[\d,]+)?\s+[A-Za-z][A-Za-z ]*?\s+on\s+(\d+)\s+proteins?/.exec(ix.text);
      if (tot && +tot[2] === 1) add(probe, null, 'sites_per_protein', 'Interactions heading', R, toNum(tot[1]));
      const showing = /Showing the first (\d+) of (\d[\d,]*)/.exec(ix.text);
      if (showing) addList(probe, '"Showing the first K of N"', 'Interactions cards', R, Math.min(toNum(showing[1]), toNum(showing[2])), ix.few.length);
      const strings = new Set([...ix.text.matchAll(/([\d,]+)\s+STRING physical associations/g)].map((m) => toNum(m[1])));
      for (const n of strings) add(probe, null, 'string_partners', 'Interactions card', R, n);
      const card = ix.few.find((f) => new RegExp(`\\b${site}$`).test(clean(f.head)));
      if (card) {
        const wc = card.chips.find((c) => /^Writes:|^Phosphorylated by:|^Kinases?:/.test(c));
        if (wc) {
          addWriters(probe, site, 'Interactions row', R, wc.replace(/^[^:]+:/, '').split(/·\s*(?:erases|binds|\+\d+ more)/)[0]);
        } else {
          addWriters(probe, site, 'Interactions row', R, '');
        }
      }
    } catch (e) {
      unreadable.push(`${gene} interactions: ${e.message.slice(0, 100)}`);
    }

    let sitesTsv = null,
      proteinsTsv = null;
    try {
      /* ---- the Sites tab ---- */
      await open(routes.sites, { folds: false });
      const st = await page.evaluate(() => document.querySelector('#view').innerText);
      const R = routes.sites;
      const heading = /(\d[\d,]*)\s+of\s+[\d,]+\s+[A-Za-z][A-Za-z ]*?\s+on\s+(\d+)\s+proteins?/.exec(st);
      if (heading && +heading[2] === 1) add(probe, null, 'sites_per_protein', 'Sites heading', R, toNum(heading[1]));
      const lines = st.split('\n');
      const starts = lines.map((l, i) => (new RegExp(`^${gene.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')} ${site}\\b`).test(l) ? i : -1)).filter((i) => i >= 0);
      if (starts.length) {
        const blk = lines.slice(starts[0], starts[0] + 40).join('\n');
        const o = /TCGA (\d[\d,]*), DepMap (\d[\d,]*), gnomAD (\d[\d,]*)/.exec(blk);
        if (o) {
          add(probe, site, 'tcga_filtered', 'Sites card', R, toNum(o[1]));
          add(probe, site, 'depmap_filtered', 'Sites card', R, toNum(o[2]));
          add(probe, site, 'gnomad', 'Sites card', R, toNum(o[3]));
        }
      }
      sitesTsv = await download('#view .xm-item[data-sites-exp=tsv]');
    } catch (e) {
      unreadable.push(`${gene} sites: ${e.message.slice(0, 100)}`);
    }

    try {
      /* ---- the Proteins tab ---- */
      await open(routes.proteins, { folds: false });
      const pr = await page.evaluate((acc) => {
        const tr = document.querySelector(`#view tr.row[data-acc="${acc}"]`);
        if (!tr) return null;
        const cells = {};
        tr.querySelectorAll('td[data-label]').forEach((td) => (cells[td.dataset.label] = td.innerText.replace(/\s+/g, ' ').trim()));
        const ticks = tr.querySelectorAll('svg.minimap line:not([y1="10"])').length;
        return { cells, ticks };
      }, acc);
      const R = routes.proteins;
      if (pr) {
        add(probe, null, 'sites_per_protein', 'Proteins row', R, toNum(pr.cells.Sites));
        if (pr.ticks) add(probe, null, 'sites_per_protein', 'Proteins row minimap', R, pr.ticks);
        if (pr.cells.Condensates != null && /^\d/.test(pr.cells.Condensates)) add(probe, null, 'condensates', 'Proteins row', R, toNum(pr.cells.Condensates));
      }
      proteinsTsv = await download('#view .xm-item[data-ptsv=tsv]');
    } catch (e) {
      unreadable.push(`${gene} proteins: ${e.message.slice(0, 100)}`);
    }

    try {
      await open(routes.network, { folds: false });
      const nt = await page.evaluate(() => document.querySelector('#view').innerText);
      const m = /drawn with (\d[\d,]*) of its (\d[\d,]*) STRING partners/.exec(nt);
      if (m) add(probe, null, 'string_partners', 'Network note', routes.network, toNum(m[2]));
    } catch (e) {
      unreadable.push(`${gene} network: ${e.message.slice(0, 100)}`);
    }

    /* ---- the downloads ---- */
    // no cell of a download holds a glyph of the page's controls, or a word run on after "other species"
    for (const [view, rows, R] of [
      ['Sites TSV', sitesTsv, routes.sites + ' (Sites TSV)'],
      ['Proteins TSV', proteinsTsv, routes.proteins + ' (Proteins TSV)'],
    ]) {
      if (!rows) continue;
      const bad = [];
      for (const r of rows)
        for (const [k, v] of Object.entries(r))
          if (/[▸▾▶▼►◂◀▴…]|other species(?=[A-Za-z])/.test(v)) bad.push(`${k} of ${r.site || r.gene}: "${clean(v).slice(0, 60)}"`);
      add(probe, null, 'tsv_hygiene', 'rule: none', R, 0, { key: `${gene} ${view}` });
      add(probe, null, 'tsv_hygiene', `${view}: ${bad.length} cell${bad.length === 1 ? '' : 's'}${bad.length ? ', ' + bad[0] : ''}`, R, bad.length, { key: `${gene} ${view}` });
    }
    if (sitesTsv) {
      const rows = sitesTsv.filter((r) => (r.uniprot_accession || r.accession) === acc);
      const R = routes.sites + ' (Sites TSV)';
      add(probe, null, 'sites_per_protein', 'Sites TSV rows', R, rows.length);
      const r = rows.find((x) => x.site === site);
      if (r) {
        const w = col(r, cols.writer);
        if (w != null) {
          addWriters(probe, site, 'Sites TSV', R, w, true);
        }
        const t = col(r, cols.tcga_changes);
        if (t != null) add(probe, site, 'tcga_any', 'Sites TSV', R, t.trim() ? 1 : 0);
        const d = col(r, cols.depmap_changes);
        if (d != null) add(probe, site, 'depmap_any', 'Sites TSV', R, d.trim() ? 1 : 0);
        for (const [f, names] of [
          ['tcga', cols.tcga_change_tumours],
          ['depmap', cols.depmap_change_lines],
        ]) {
          const v = col(r, names);
          if (v == null) continue;
          const n = v.split(/[;,]\s*/).reduce((a, x) => a + (toNum(x) || 0), 0);
          add(probe, site, f + '_all', 'Sites TSV counts', R, n);
          add(probe, site, f + '_any', 'Sites TSV counts', R, n > 0 ? 1 : 0);
        }
        probe._tsvRow = r;
      }
    }
    if (proteinsTsv) {
      const r = proteinsTsv.find((x) => (x.uniprot_accession || x.accession) === acc);
      const R = routes.proteins + ' (Proteins TSV)';
      if (r) {
        const n = col(r, cols.sites_total);
        if (n != null) add(probe, null, 'sites_per_protein', 'Proteins TSV', R, toNum(n));
        const fn = col(r, cols.disease_families);
        if (fn != null && probe._families) {
          // the page names a source's British spelling as American (kit.js), and a download keeps the source's
          const us = (x) => clean(x).toLowerCase().replace(/behavioural/g, 'behavioral').replace(/haematological/g, 'hematological');
          add(probe, null, 'disease_families', 'page lists', routes.page, probe._families);
          add(probe, null, 'disease_families', 'Proteins TSV', R, [...new Set(fn.split(';').map(us).filter(Boolean))].sort());
        }
        const cn = col(r, cols.condensate_names);
        if (cn != null) {
          const names = cn.split(';').map((x) => clean(x).toLowerCase().replace(/\s*\(cd-code\)$/, '')).filter(Boolean);
          add(probe, null, 'condensates', 'Proteins TSV', R, names.length);
          if (probe._cnames) add(probe, null, 'condensate_names', 'page condensate list', routes.page, probe._cnames);
          add(probe, null, 'condensate_names', 'Proteins TSV', R, names.sort());
        }
      }
    }

    /* ---- the site card ---- */
    try {
      await open(routes.card);
      const cd = await page.evaluate(() => {
        const sc = document.querySelector('#site-card');
        if (!sc) return null;
        const mutLink = sc.querySelector('#sc-variants dt a[href^="#mutations"]');
        return {
          text: sc.innerText,
          writerText: (([...sc.querySelectorAll('dt')].find((d) => /^(Writers?|Kinases?)$/.test(d.textContent.trim())) || {}).nextElementSibling || {}).textContent,
          mut: (sc.querySelector('#sc-variants') || {}).innerText,
          mutHref: mutLink ? mutLink.getAttribute('href') : null,
          srcLinks: [...sc.querySelectorAll('#sc-variants dd a[href^="#mutations"]')].map((a) => ({ text: a.textContent.trim(), href: a.getAttribute('href') })),
          chips: [...sc.querySelectorAll('[data-ev-kind]')].map((c) => ({ kind: c.dataset.evKind, text: c.textContent.trim(), title: c.title })),
        };
      });
      const R = routes.card;
      if (cd) {
        const lines = cd.text.split('\n').map(clean);
        const after = (re) => {
          const i = lines.findIndex((l) => re.test(l));
          return i >= 0 ? lines[i + 1] : null;
        };
        const wr = after(/^(Writers?|Kinases?)$/);
        if (wr != null) {
          addWriters(probe, site, 'site card', R, wr);
          // the site table's writer cell is the card's line: the same words
          if (probe._tableWriter != null) {
            add(probe, site, 'writer_line', 'site card', R, clean(cd.writerText || wr));
            add(probe, site, 'writer_line', 'page site table', routes.page, clean(probe._tableWriter));
          }
        }
        probe._mut = /Changes vs expected/.test(cd.mut || '');
        probe._srcLinks = cd.srcLinks;
        // a source's table lists the site when the card gives it an observed/expected; the ClinVar view when the card counts a pathogenic variant there
        probe._hasRow = new Set(mutFacts(cd.mut).filter((f) => f.fact.startsWith('oe_') && f.fact !== 'oe_clinvar').map((f) => f.fact.slice(3)));
        const plp = /ClinVar:? [^·\n]*?(\d[\d,]*) pathogenic or likely/i.exec(cd.mut || '');
        probe._plp = plp ? toNum(plp[1]) : null;
        if (probe._plp) probe._hasRow.add('clinvar');
        if (probe._plp) add(probe, site, 'clinvar_plp', 'card Mutations block (inherited variants)', R, probe._plp);
        // the Mutations page is opened by the link the card's own labels carry (the card says which site it is, e.g. T11 for a probe named S11)
        if (probe._mut) {
          if (cd.mutHref) routes.mut = cd.mutHref;
          else unreadable.push(`${gene} ${site} card: the Mutations block's labels do not link to the Mutations page`);
        }
        for (const f of mutFacts(cd.mut)) add(probe, site, f.fact, `card Mutations block (${f.via})`, R, f.value);
        probe._partners = cardPartners(cd.text);
        const vr = after(/^Variants$/);
        if (vr) {
          const g = (re) => {
            const m = re.exec(vr);
            return m ? (/^no$/i.test(m[1]) ? 0 : toNum(m[1])) : null;
          };
          const tc = g(/TCGA (\d[\d,]*) tumou?rs?/),
            dm = g(/DepMap (\d[\d,]*) cell lines?/),
            gn = g(/gnomAD (\d[\d,]*|no) variants?/);
          // the card names a source only when it has a change; its counts take no filter
          for (const [f, v] of [
            ['tcga', tc == null ? 0 : tc],
            ['depmap', dm == null ? 0 : dm],
          ]) {
            add(probe, site, f + '_all', 'site card', R, v);
            add(probe, site, f + '_any', 'site card', R, v > 0 ? 1 : 0);
          }
          if (gn != null) add(probe, site, 'gnomad', 'site card', R, gn);
        }
        // the evidence chips: the number on a chip equals the partners of that kind the Sites download lists
        for (const c of cd.chips) {
          const n = toNum((/(\d[\d,]*)\s*$/.exec(c.text) || [])[1]);
          const tn = toNum((/(\d[\d,]*)\s+partners?/.exec(c.title) || [])[1]);
          if (n == null) continue;
          if (tn != null) addList(probe, `card chip ${c.kind}`, `card ${site} ${c.kind}`, R, n, tn);
          const colName = (cols.partners || {})[c.kind];
          if (colName && probe._tsvRow && colName in probe._tsvRow) {
            const list = probe._tsvRow[colName].split(';').map(clean).filter(Boolean);
            add(probe, site, `partners_${c.kind}`, 'site card chip', R, n);
            add(probe, site, `partners_${c.kind}`, 'Sites TSV list', routes.sites + ' (Sites TSV)', new Set(list.map((x) => x.toLowerCase())).size);
          }
        }
      }
      // the changes of each track's row at the site: the row's ticks, its labels and the Sites TSV's list
      {
        const chg = /^([A-Z*])(\d+)([A-Z*])$/;
        const alts = (names, pos) => [...new Set(names.map((x) => chg.exec(x)).filter((m) => m && +m[2] === pos).map((m) => m[3]))].sort();
        const sitePos = +site.replace(/^\D+/, '');
        for (const [track, colNames] of [
          ['Tumors (TCGA)', cols.tcga_changes],
          ['Cell lines (DepMap)', cols.depmap_changes],
        ]) {
          const R = routes.page,
            key = `${gene} ${site} ${track}`;
          const ticks = (probe._tickNames || []).filter((t) => t.row === track).map((t) => t.name);
          const labels = (probe._rowLabels || [])
            .filter((l) => l.row === track)
            .flatMap((l) => l.text.split(', ').map((x) => x.replace(/\s+×\d+$/, '')));
          const tsv = probe._tsvRow ? col(probe._tsvRow, colNames) : null;
          if (ticks.length || labels.length) {
            add(probe, site, 'track_row_changes', `map row ${track}: ticks`, R, alts(ticks, sitePos), { key });
            if (labels.some((x) => chg.test(x)))
              add(probe, site, 'track_row_changes', `map row ${track}: labels`, R, alts(labels, sitePos), { key, partial: true });
          }
          if (tsv != null) {
            const tsvPos = +(col(probe._tsvRow, cols.position) || sitePos);
            add(probe, site, 'track_row_changes', `Sites TSV ${colNames[0]}`, routes.sites + ' (Sites TSV)', alts(tsv.split(';').map(clean), tsvPos), { key });
          }
        }
      }
      // the map track's ticks at the site, against the site table's counts "in all"
      const pos = site.replace(/^\D+/, ''); // the map's ticks are numbered as the site is (histones without the Met)
      for (const [track, f] of [
        ['Tumors (TCGA)', 'tcga_all'],
        ['Cell lines (DepMap)', 'depmap_all'],
      ]) {
        const have = Object.keys(probe._ticks || {}).some((k) => k.startsWith(track + '|'));
        const sum = (probe._ticks || {})[`${track}|${pos}`];
        if (have || sum != null) {
          add(probe, site, f, `map track ${track}`, routes.page, sum || 0);
          add(probe, site, f.replace('_all', '_any'), `map track ${track}`, routes.page, sum > 0 ? 1 : 0);
        }
      }
    } catch (e) {
      unreadable.push(`${gene} ${site} card: ${e.message.slice(0, 100)}`);
    }

    // the Mutations page with the site selected: the site's mutations rows drawn by the card's own function, and its ranked-table rows
    if (probe._mut)
      try {
        await open(routes.mut);
      const mp = await page.evaluate(() => ({
        block: [...document.querySelectorAll('#view .few-site')].map((e) => e.innerText).join('\n'),
        view: document.querySelector('#view').innerText,
        labelLinks: [...document.querySelectorAll('#view .few-site dt a')].map((a) => a.getAttribute('href')),
      }));
      const R = routes.mut;
      // on the page, a row label opens the site's card (a link to the page itself does nothing)
      if (mp.labelLinks.some((h) => !/^#protein\//.test(h))) unreadable.push(`${gene} ${site} mutations page: a row label does not open the site card (${mp.labelLinks.find((h) => !/^#protein\//.test(h))})`);
      if (/Changes vs expected/.test(mp.block)) {
        for (const f of mutFacts(mp.block)) add(probe, site, f.fact, `Mutations page selection (${f.via})`, R, f.value);
        for (const f of rankedRows(mp.view, gene, site)) add(probe, site, f.fact, `Mutations page ${f.via}`, R, f.value);
      } else unreadable.push(`${gene} ${site} mutations page: the selected site's mutations rows are not shown`);
      // the TCGA table's download: the p the page's card rows print for the site is in its p_more column
      const cardP = mutFacts(mp.block).find((f) => f.fact === 'p_tcga');
      const sec = await page.evaluate(() => {
        const e = [...document.querySelectorAll('#view [data-mu-rank]')].find((x) => /tcga/i.test((x.querySelector('h3') || {}).textContent || ''));
        return e ? e.dataset.muRank : null;
      });
      if (cardP && sec) {
        const text = await downloadIn(`#view [data-mu-rank="${sec}"]`, '[data-murank=tsv]');
        const v = text == null ? null : tsvP(text, gene, site);
        if (v != null) {
          add(probe, site, 'p_tcga', 'Mutations page card rows', R, cardP.value, { kind: 'p' });
          add(probe, site, 'p_tcga', 'Mutations page TCGA table download (p_more)', R, v, { kind: 'p' });
        }
      }
    } catch (e) {
      unreadable.push(`${gene} ${site} mutations page: ${e.message.slice(0, 100)}`);
    }

    // each source name of the card's Mutations block opens the Mutations page at that source's view: the page's Source and View controls
    // name the same source, and the site's marked row in that source's table has the card's count, observed/expected, p and q
    if (probe._mut) {
      const seen = new Set();
      if (!(probe._srcLinks || []).length) unreadable.push(`${gene} ${site} card: no source name of the Mutations block is a link`);
      for (const lk of probe._srcLinks || []) {
        const key = SRCKEY(lk.text);
        if (!key || seen.has(key + lk.href)) continue;
        seen.add(key + lk.href);
        const R = lk.href,
          via = `Mutations page ${key} view`;
        try {
          await open(R);
          const st = await page.evaluate(() => {
            const on = (a) => (document.querySelector(`#view [${a}][aria-pressed="true"]`) || {}).textContent || '';
            const cur = document.querySelector('#view .mu-go[aria-current], #view .mu-cvr[aria-current]');
            const sec = cur && cur.closest('[data-mu-rank]');
            return {
              src: on('data-mu-src'),
              view: on('data-mu-view'),
              row: cur ? cur.innerText : '',
              all: cur ? ((cur.querySelector('.mu-all') || {}).textContent || '') : '',
              rank: sec ? sec.dataset.muRank : '',
              inView: !!cur && !!document.querySelector('#view').contains(cur),
            };
          });
          add(probe, site, 'linked_source_' + key, 'card source link', R, key);
          add(probe, site, 'linked_source_' + key, `${via}: pressed controls`, R, key === 'clinvar' ? (/clinvar/i.test(st.view) ? 'clinvar' : SRCKEY(st.view) || 'view: ' + clean(st.view)) : /ranked/i.test(st.view) ? SRCKEY(st.src) || 'source: ' + clean(st.src) : 'view: ' + clean(st.view));
          if (!st.inView) {
            // no row is expected where the card has no observed/expected for the source (the site has no test there) or no pathogenic variant
            if (probe._hasRow.has(key)) unreadable.push(`${gene} ${site} ${key} view: the site's row is not marked`);
            continue;
          }
          if (key === 'clinvar') {
            // the ClinVar view lists the site with its pathogenic and likely pathogenic variants
            if (!new RegExp(site.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&') + '\\b').test(st.row)) unreadable.push(`${gene} ${site} clinvar view: the marked row is another site (${clean(st.row).slice(0, 40)})`);
            else if (probe._plp != null) add(probe, site, 'clinvar_plp', 'Mutations page clinvar view row', R, toNum(st.all));
          } else {
            const tsv = await download(`#view [data-mu-rank="${st.rank}"] .xm-item[data-murank=tsv]`, `#view [data-mu-rank="${st.rank}"]`);
            for (const f of landedFacts(key, st.row, gene, site, tsv)) add(probe, site, f.fact, f.via, R, f.value);
          }
          add(probe, site, 'linked_source_' + key, `${via}: marked row in the table of`, R, key === 'clinvar' ? 'clinvar' : SRCKEY(st.rank) || st.rank);
        } catch (e) {
          unreadable.push(`${gene} ${site} ${key} view: ${e.message.slice(0, 100)}`);
        }
      }
    }
    // the site's partners: the card's records summary and the Interactions tab's chip for the same site
    if (probe._partners != null)
      try {
        await open(routes.ixs, { folds: false });
        const chips = await page.evaluate(() => [...document.querySelectorAll('#view .few-chip')].map((e) => e.textContent));
        const n = chipPartners(chips);
        if (n != null) {
          add(probe, site, 'site_partners', 'site card records summary', routes.card, probe._partners);
          add(probe, site, 'site_partners', 'Interactions tab chip', routes.ixs, n);
        }
      } catch (e) {
        unreadable.push(`${gene} ${site} interactions tab: ${e.message.slice(0, 100)}`);
      }
  }

  // each cell of a table by protein of two proteins, against the same count for the protein selected alone: the Sites page
  // filtered to what the column counts, or (a page table's column) the protein's sites in the Sites download with such a row
  try {
    await open('#overview', { folds: false });
    const D = await page.evaluate(() => {
      const d = JSON.parse(document.getElementById('site-data').textContent);
      return { by_protein: d.by_protein || {}, proteins: d.proteins };
    });
    const pair = byProteinPair(ex.probes, D.proteins);
    const sitesShown = async (route) => {
      await open(route, { folds: false });
      const t = await page.evaluate(() => document.querySelector('#view').innerText);
      const m = /(\d[\d,]*)\s+of\s+[\d,]+\s+[A-Za-z][A-Za-z ]*?\s+on\s+(\d+)\s+proteins?/.exec(t);
      if (/^No \S.* match\b/m.test(t)) return 0;
      if (!m) throw new Error(`no count on ${route}`);
      return toNum(m[1]);
    };
    const tables = {},
      positions = {},
      alone = {};
    const countAlone = async (acc, c) => {
      const filter = c && byProteinFilter(c),
        route = `#sites?q=${acc}${filter ? '&f=' + filter : ''}`;
      if (!c || filter) return [route, (alone[route] ??= await sitesShown(route))];
      tables[c.table] ??= await page.evaluate((n) => fetch(`data/pages/${n}.json`).then((r) => r.json()), c.table);
      if (!positions[acc]) {
        await open(route, { folds: false });
        const rows = await download('#view .xm-item[data-sites-exp=tsv]');
        positions[acc] = rows
          .filter((r) => col(r, ['uniprot_accession', 'accession']) === acc)
          .map((r) => +col(r, ['uniprot_position', ...[].concat(cols.position || [])]));
        if (!positions[acc].length) throw new Error(`no site positions in the download of ${route}`);
      }
      const pi = D.proteins.findIndex((p) => p[0] === acc);
      return [route + ' (Sites TSV)', tableCount(tables[c.table], pi, positions[acc], c.column, c.values)];
    };
    for (const [pid, cfg] of Object.entries(D.by_protein)) {
      const route = `#${pid}?q=${pair.join('%20')}`;
      await open(route, { folds: false });
      const t = await page.evaluate(() => {
        const el = document.querySelector('#view section.byp table');
        return (
          el && {
            heads: [...el.querySelectorAll('thead th')].map((h) => h.textContent.trim()),
            rows: [...el.querySelectorAll('tbody tr')].map((tr) => ({
              path: tr.querySelector('th a').getAttribute('href').split('?')[0].split('/').map(decodeURIComponent),
              cells: [...tr.querySelectorAll('td')].map((c) => c.textContent.trim()),
            })),
          }
        );
      });
      if (!t || t.rows.length !== 2) {
        unreadable.push(`${pid}: no table of the two proteins at ${route}`);
        continue;
      }
      // a row's protein, read from its link (the accession is one part of the address)
      for (const row of t.rows) row.acc = row.path.find((x) => D.proteins.some((p) => p[0] === x));
      // the first column of numbers is every selected site; a column the build lacks data for is not on the page
      const columns = [null, ...cfg.columns];
      for (const [j, head] of t.heads.slice(1).entries()) {
        const c = columns.find((x) => x && x.label === head) || null;
        for (const row of t.rows) {
          const label = `by_protein ${pid}: ${j ? head : 'sites'}`;
          const [aloneRoute, n] = await countAlone(row.acc, c);
          // a dash is "not measured": none of the protein's sites may then be counted
          add({ gene: row.acc }, null, label, 'table by protein', route, /^[–-]$/.test(row.cells[j]) ? 0 : toNum(row.cells[j]));
          add({ gene: row.acc }, null, label, 'the protein alone', aloneRoute, n);
        }
      }
    }
  } catch (e) {
    unreadable.push(`tables by protein: ${e.message.slice(0, 100)}`);
  }

  // each Overview tile's "+N more" and the classes its question outlines when opened from the link (once for the explorer)
  try {
    await open('#overview', { folds: false });
    const ids = await page.evaluate(() => [...document.querySelectorAll('article[data-tile] a.tmore')].map((a) => a.closest('[data-tile]').dataset.tile).slice(0, 8));
    for (const id of ids) {
      await open('#overview', { folds: false });
      await page.waitForTimeout(2000);
      const more = await page.evaluate((i) => +((/\+(\d+)/.exec((document.querySelector(`article[data-tile="${i}"] a.tmore`) || {}).textContent) || [])[1] || NaN), id);
      await page.evaluate((i) => document.querySelector(`article[data-tile="${i}"] a.tmore`).click(), id);
      // the outline lasts a few seconds and a long chart takes a moment to draw: the most rows seen outlined
      let marked = 0;
      for (let i = 0; i < 10; i++) {
        await page.waitForTimeout(400);
        marked = Math.max(marked, await page.evaluate(() => document.querySelectorAll('#view .qrow.more-mark').length));
      }
      if (verbose) console.error(`tile ${id}: +${more}, outlined ${marked}`);
      add({ gene: id }, null, 'tile_more', 'Overview tile +N more', '#overview', more, { key: `tile ${id}` });
      add({ gene: id }, null, 'tile_more', "the question page's outlined classes", `#overview/${id}`, marked, { key: `tile ${id}` });
    }
  } catch (e) {
    unreadable.push(`overview tiles: ${e.message.slice(0, 100)}`);
  }

  await browser.close();
  if (unreadable.length) for (const u of unreadable) console.error('UNREADABLE ' + u);
  finish(obs, { unreadable, pageErrors: pageErrors.slice(0, 20) });
}

if (require.main === module) run();
