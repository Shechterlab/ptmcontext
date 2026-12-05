#!/usr/bin/env node
/* Audit of a figure and its data file: where an export bar offers both an SVG and a TSV, a figure that shows values (a fold such as
   "3.1×") must have a TSV with rows, and a TSV with rows that the figure does not show is not a hit. A TSV that holds only its
   header and # lines beside a figure of values is one made from another result than the figure's.
   Usage:  NODE_PATH=<dir with playwright> node tools/audit/export_rows.js <page url> [--routes a,b] [--selection q] [--proteins P1,P2] [--cdn dir] [--out file]
   Prints each such bar and exits with the number of them (0: clean). It knows no site: the routes come from the page's own data. */
const fs = require('fs');
const { walk, opts, BTN } = require('./export_common');

const args = process.argv.slice(2);
const url = args.find(a => !a.startsWith('--') && /^https?:/.test(a));
const opt = (name, dflt) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : dflt; };
if (!url) { console.error('usage: export_rows.js <page url> [--routes a,b] [--selection q] [--proteins P1,P2] [--out file]'); process.exit(2); }

// the values a figure shows: a fold ("3.1×") or a share ("12%") in a text of the SVG
const VALUE = /\d(?:[.,]\d+)?\s?×|\bq\s?[<=]?\s?\d/;
const valuesOf = svg => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(m => m[1]).filter(s => VALUE.test(s)).length;
const rowsOf = tsv => tsv.split('\n').filter(l => l.trim() && !l.startsWith('#')).length - 1;      // the header is the first of them

(async () => {
  const o = opts(args), report = {}; let total = 0, checked = 0;
  await walk(o, async (pg, e) => {
    // the TSV of the bar that the SVG button belongs to, caught as the page offers it
    const tsv = await pg.evaluate(async ([sel, i]) => {
      const bar = [...document.querySelectorAll(sel)][i].closest('.exp'), b = bar && [...bar.querySelectorAll('button')].find(x => /\(TSV\)$|^TSV$/.test((x.textContent || '').trim()));
      if (!b) return null;
      if (!window.__tsvHook) { window.__tsvHook = true; const c = URL.createObjectURL.bind(URL); URL.createObjectURL = x => { if (x && /tab-separated/.test(x.type)) x.text().then(t => { window.__tsv = t; }); return c(x); }; }
      window.__tsv = null; b.click();
      for (let k = 0; k < 40 && window.__tsv == null; k++) await new Promise(r => setTimeout(r, 100));
      return window.__tsv;
    }, [BTN, e.btn.i]);
    if (tsv == null) return;
    checked++;
    const values = valuesOf(e.svg), rows = rowsOf(tsv);
    if (values && rows < 1) { total++; report[e.key] = { values, rows }; console.log(`${e.key}\n\tthe figure shows ${values} values; the TSV has ${rows} rows`); }
  });
  const out = opt('out'); if (out) fs.writeFileSync(out, JSON.stringify({ total, report }, null, 1));
  console.log(`figure and TSV pairs checked: ${checked}; hits: ${total}`);
  process.exit(total ? 1 : 0);
})();
