/* Every TSV a built site offers, read for what a reader of the file cannot use: a list cut short ("+6 more", "…"), rows of unequal
   length, an unnamed or repeated column, a file without rows, a protein or partner named with no accession beside it, an
   accession column that holds something else.
   node tools/audit/tsv_clear.js <url> [--routes a,b] [--proteins P35637,Q13148] [--out dir]   exit 1 on a hit */
const { chromium } = require('playwright'),
  fs = require('fs'), path = require('path');
const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const url = args.find((a) => /^https?:/.test(a)), out = opt('out');
const CUT = /\+\s?\d[\d,]*( more| in other)|[A-Za-z0-9)],? \+\d[\d,]*$(?<!(at|and|or) \+\d+|SHL\+\d+|e\+\d+)|(^|[\s,;])…$|▸|▾/;
function read(text) {
  const lines = text.replace(/\n+$/, '').split('\n\n')[0].split('\n').filter((l) => !l.startsWith('#')), // the first table of a file of two
    rows = lines.map((l) => l.split('\t')), head = rows.shift() || [], hits = [];
  if (!rows.length) hits.push('no rows');
  const odd = rows.filter((r) => r.length !== head.length).length;
  if (odd) hits.push(`${odd} rows with another number of columns than the header`);
  if (head.some((h) => !h.trim())) hits.push('a column without a name');
  if (new Set(head).size !== head.length) hits.push('a column name used twice');
  head.forEach((h, j) => { const x = rows.find((r) => CUT.test(r[j] || '')); if (x) hits.push(`cut short in "${h}": ${x[j].slice(-70)}`); });
  if (head.some((h) => /^(gene|protein|partner|member)$/i.test(h.trim())) && !head.some((h) => /accession|uniprot/i.test(h))) hits.push('a protein without its accession');
  head.forEach((h, j) => { if (!/accession$/i.test(h)) return; const x = rows.find((r) => r[j] && !r[j].split('; ').every((a) => /^([OPQ]\d[A-Z0-9]{3}\d|[A-NR-Z]\d([A-Z][A-Z0-9]{2}\d){1,2})(-\d+)?$/.test(a))); if (x) hits.push(`not an accession in "${h}": ${x[j]}`); });
  if (!/^# What:/m.test(text)) hits.push('no line that says what the rows are');
  return { head, rows, hits };
}
(async () => {
  const b = await chromium.launch(), pg = await (await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })).newPage();
  pg.on('pageerror', (e) => console.log('page error:', e.message));
  await pg.route('**/*', (r) => (/^https?:\/\/(localhost|127\.0\.0\.1)/.test(r.request().url()) ? r.continue() : r.abort()));
  await pg.addInitScript(() => {
    window.__t = []; const o = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (x) => { if (x && /tab-separated|text\/plain|csv/.test(x.type)) x.text().then((t) => window.__t.push(t)); return o(x); };
    HTMLAnchorElement.prototype.click = function () { if (this.download) window.__name = this.download; else this.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); };
  });
  await pg.goto(url); await pg.waitForSelector('#view *', { timeout: 60000 }); await pg.waitForTimeout(2500);
  const info = await pg.evaluate(() => ({ an: Object.keys(PTMC.A).filter((i) => !i.startsWith('@')), tabs: [...document.querySelectorAll('#tabs a.tab')].map((a) => a.getAttribute('href')).filter((h) => /^#/.test(h || '') && !/^#protein/.test(h)), pr: PTMC.D.proteins.slice(0, 2).map((p) => p[0]) }));
  const routes = opt('routes') ? opt('routes').split(',') : [...info.tabs, ...(opt('proteins') ? opt('proteins').split(',') : info.pr).map((a) => '#protein/' + a), ...info.an.map((i) => '#overview/' + i)];
  const seen = new Set(); let n = 0, bad = 0;
  for (const h of routes) {   // the pages a page of questions lists (#interactions/<question>) are read after it
    await pg.evaluate((x) => { location.hash = x; }, h); await pg.waitForTimeout(3000);
    for (let i = 0; i < 4; i++) { await pg.evaluate(() => document.querySelectorAll('#view details:not([open]) > summary').forEach((s) => s.click())); await pg.waitForTimeout(1200); }
    if (/^#[a-z]+$/.test(h)) routes.push(...(await pg.evaluate((v) => [...new Set([...document.querySelectorAll('#view a[href]')].map((a) => a.getAttribute('href').split('?')[0]))].filter((x) => x.startsWith(v + '/')), h)).filter((x) => !routes.includes(x)));
    const btns = await pg.evaluate(() => (window.__b = [...document.querySelectorAll('#view button')].filter((x) => /\bTSV\b/i.test(x.textContent))).map((x, i) => ({ i, l: x.closest('.exp')?.getAttribute('aria-label') || x.textContent.trim() })));
    for (const x of btns) {
      // the 3D viewer's and the STRING network's own menus hold pictures and answers of other servers, not the site's data
      if (seen.has(h.split('/')[0] + x.l) || /^(Structure controls|Download protein partners \(STRING\)$)/.test(x.l)) continue;
      await pg.evaluate(([i, l]) => { window.__t = []; window.__name = ''; let e = window.__b[i]; if (!e.isConnected) e = [...document.querySelectorAll('#view button')].find((y) => /\bTSV\b/i.test(y.textContent) && (y.closest('.exp')?.getAttribute('aria-label') || y.textContent.trim()) === l); e?.click(); }, [x.i, x.l]);
      await pg.waitForFunction(() => window.__t.length, null, { timeout: 12000 }).catch(() => {});
      const [t, name] = await pg.evaluate(() => [window.__t[0], window.__name]); n++;
      if (!t) { bad++; console.log(`HIT ${h} · ${x.l}: no file`); continue; }
      const key = h.split('/')[0] + x.l; seen.add(key);
      const r = read(t); if (r.hits.length) bad++;
      console.log(`${r.hits.length ? 'HIT' : 'ok '} ${h} · ${x.l} · ${name} · ${r.rows.length} rows\n    ${r.head.join(' | ').slice(0, 330)}\n    ${(r.rows[0] || []).join(' | ').slice(0, 330)}${r.hits.map((k) => '\n    ! ' + k).join('')}`);
      if (out) { fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, name || `file${n}.tsv`), t); }
    }
  }
  console.log(`TSV files read: ${n}; with a hit: ${bad}`); await b.close(); process.exit(bad ? 1 : 0);
})();
