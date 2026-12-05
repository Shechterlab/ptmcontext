#!/usr/bin/env node
/* Sideways scroll on a phone: no page of a built explorer may be wider than the screen.
   node tools/audit/phone_scroll.js <base-url> --explorer <id> [--probes tools/audit/consistency_probes.json] [--widths 360,390,430]
     [--verbose] [--parallel] [--out report.json]
   For each width the script opens, in a headless browser, every tab of the site's nav (the nav lists them; a tab that is off is
   skipped) without a query and with the query of each probe of the explorer in the probes file; every section of the Interactions
   tab; the site card and the protein page of each probe; and each question page behind a "Details" link of the Overview. On each
   page it opens every <details> fold and every "Show all" / "More" button that only expands content (a click that changes the
   address is undone), then compares document.documentElement.scrollWidth with clientWidth.
   A page wider than the screen is a failure, with the deepest element whose right edge is past the screen and that lies in no
   scroll container (overflow-x auto, scroll, hidden or clip; fixed elements do not widen the page). Content inside an intended
   horizontal scroll container (.has-x or any overflow-x auto/scroll ancestor) does not count.
   The widths run one after another, each in its own browser and context that are closed before the next starts, and every route is read in
   a new page that is closed (set to about:blank) afterwards, so one page's DOM and expansions are never kept; --parallel runs the
   widths side by side, each in its own browser (about three times the memory). A progress line goes to stderr every 20 pages.
   Exit 1 on any page wider than the screen; one line per failure on stderr:
     SCROLL explorer | width | route | scrollWidth/clientWidth | widest offending element (tag.class, text snippet)
   Exit 2 on a usage error or a page that fails to load. JSON report on stdout (or --out). */
'use strict';
const fs = require('fs');
const path = require('path');

/* ---------- the offender (runs in the page; the unit test runs it on a toy page) ---------- */

function findOffender() {
  const cw = document.documentElement.clientWidth;
  const clips = (cs) => /^(auto|scroll|hidden|clip)$/.test(cs.overflowX);
  const snippet = (el) =>
    (el.innerText || el.value || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  const label = (el) => {
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(Boolean).join('.') : '';
    return el.tagName.toLowerCase() + (cls ? '.' + cls : '');
  };
  let best = null;
  const walk = (el, depth) => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.position === 'fixed') return;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.right > cw + 0.5 && cs.visibility !== 'hidden') {
      if (!best || depth > best.depth || (depth === best.depth && r.right > best.right))
        best = { el, depth, right: r.right };
    }
    // what lies inside a scroll container (or a clipped box) cannot widen the page
    if (el !== document.documentElement && el !== document.body && clips(cs)) return;
    for (const c of el.children) walk(c, depth + 1);
  };
  walk(document.body, 0);
  if (!best) return null;
  return { desc: label(best.el), text: snippet(best.el), right: Math.round(best.right) };
}

function measure() {
  const d = document.documentElement;
  return { scrollWidth: d.scrollWidth, clientWidth: d.clientWidth };
}

const line = (f) =>
  `SCROLL ${f.explorer} | ${f.width} | ${f.route} | ${f.scrollWidth}/${f.clientWidth} | ${f.offender}`;

module.exports = { findOffender, measure, line };

if (require.main === module) {
  main().catch((e) => {
    console.error(e.stack || e);
    process.exit(2);
  });
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (k) => {
    const i = args.indexOf('--' + k);
    return i >= 0 ? args[i + 1] : null;
  };
  const verbose = args.includes('--verbose');
  const base = args.find((a) => !a.startsWith('--') && /^https?:/.test(a));
  const explorer = opt('explorer');
  const usage = () => {
    console.error(
      'usage: phone_scroll.js <base-url> --explorer <id> [--probes file] [--widths 360,390,430] [--verbose] [--parallel] [--out file]'
    );
    process.exit(2);
  };
  if (!base || !explorer) usage();
  const widths = (opt('widths') || '360,390,430').split(',').map((w) => +w.trim());
  if (!widths.length || widths.some((w) => !(w >= 200 && w <= 2000))) usage();
  const probeFile = opt('probes') || path.join(__dirname, 'consistency_probes.json');
  const cfg = JSON.parse(fs.readFileSync(probeFile, 'utf8'));
  const ex = (cfg.explorers || {})[explorer];
  if (!ex) {
    console.error(`no probes for explorer ${explorer} in ${probeFile}`);
    process.exit(2);
  }
  const probes = (ex.phone_scroll || ex).probes || [];
  const { chromium } = require('playwright');
  const parallel = args.includes('--parallel');
  const launchArgs = ['--disable-dev-shm-usage', '--disable-gpu'];
  const failures = [];
  const unreadable = [];
  const seen = [];
  const t0 = Date.now();
  const progress = { done: 0, total: 0 };
  const tick = (width, force) => {
    if (force || progress.done % 20 === 0)
      console.error(
        `progress: ${explorer} ${width} px, ${progress.done}/${progress.total} pages, ${Math.round((Date.now() - t0) / 60000)} min`
      );
  };

  // one width: its own browser and context, closed at the end (the widths run one after another unless --parallel)
  const runWidth = async (width, browser) => {
    let ctx = null;
    let page = null;
    const pageErrors = [];
    // closing the context ends its renderer process, which gives the page's memory back at once
    const release = async () => {
      page = null;
      if (ctx) await ctx.close().catch(() => {});
      ctx = null;
    };
    const fresh = async () => {
      await release();
      ctx = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: 'reduce' });
      page = await ctx.newPage();
      page.setDefaultNavigationTimeout(90000);
      page.on('pageerror', (e) => pageErrors.length < 50 && pageErrors.push(e.message));
    };
    await fresh();

    /* a route drawn and settled: its text stops changing */
    async function settle() {
      let last = -1,
        same = 0;
      for (let i = 0; i < 60 && same < 3; i++) {
        await page.waitForTimeout(300);
        const n = await page.evaluate(() => (document.querySelector('#view') || document.body).innerText.length);
        same = n === last && n > 40 ? same + 1 : 0;
        last = n;
      }
    }
    async function load(hash) {
      const url = base.replace(/#.*$/, '') + hash;
      await fresh(); // a new page for each route: a same-address hash change would keep the last page's state, and the last DOM is freed
      const resp = await page.goto(url);
      if (!resp || (resp.status() >= 400 && resp.status() !== 304)) throw new Error(`HTTP ${resp && resp.status()}`);
      await page.evaluate((h) => {
        if (location.hash !== h) location.hash = h;
      }, hash);
      await settle();
      if (await page.evaluate(() => !document.querySelector('#view'))) throw new Error('no #view');
    }
    /* every fold and every button that only expands content, until nothing new opens */
    async function expand() {
      const hash = await page.evaluate(() => location.hash);
      for (let pass = 0; pass < 5; pass++) {
        const n = await page.evaluate(() => {
          let k = 0;
          for (const d of document.querySelectorAll('#view details:not([open]), #site-card details:not([open])')) {
            d.open = true;
            k++;
          }
          return k;
        });
        /* the clicks run in the page: a button that a click before it drew again is gone (detached) and is skipped at once,
           where a browser-driven click waited its 2 s timeout for each of them; the next pass finds the new button */
        let clicked = 0;
        const buttons = await page.evaluate(() => {
          const re = /^(show (all|more|the first|the top|\d)|more\b|\+\s?\d)/i;
          const skip = /3d|network|download|pdf|chart/i;
          window.__psButtons = [...document.querySelectorAll('#view button, #site-card button')].filter(
            (b) => !b.disabled && b.getClientRects().length && re.test(b.innerText.trim()) && !skip.test(b.innerText)
          );
          return window.__psButtons.length;
        });
        for (let i = 0; i < buttons; i++) {
          const ok = await page.evaluate((i) => {
            const b = window.__psButtons[i];
            if (!b || !b.isConnected || b.disabled || !b.getClientRects().length) return false;
            b.click();
            return true;
          }, i);
          if (!ok) continue;
          clicked++;
          if ((await page.evaluate(() => location.hash)) !== hash) {
            await page.evaluate((h) => (location.hash = h), hash);
            await page.waitForTimeout(500);
          }
        }
        await page.evaluate(() => {
          window.__psButtons = null;
        });
        await page.waitForTimeout(clicked || n ? 600 : 100);
        if (!clicked && !n) break;
      }
    }
    // a page the browser lost (out of memory) or a slow load: once more (load opens a new page)
    const loadAgain = async (hash) => {
      try {
        await load(hash);
      } catch (e) {
        await load(hash);
      }
    };
    async function check(route) {
      seen.push({ width, route });
      progress.done++;
      tick(width);
      const t1 = Date.now();
      let t2 = t1;
      const attempt = async () => {
        await load(route);
        t2 = Date.now();
        await expand();
        const m = await page.evaluate(measure);
        return { m, o: m.scrollWidth > m.clientWidth ? await page.evaluate(findOffender) : null };
      };
      let r, err;
      // a page the browser lost (out of memory) or a slow load: up to twice more, in a new page
      for (let tries = 0; tries < 3 && !r; tries++) {
        try {
          r = await attempt();
        } catch (e) {
          err = e;
        }
      }
      await release();
      if (!r) {
        unreadable.push({ explorer, width, route, error: String(err.message || err).slice(0, 200) });
        console.error(`UNREADABLE ${explorer} | ${width} | ${route} | ${String(err.message || err).slice(0, 120)}`);
        return;
      }
      if (verbose)
        console.error(
          `${width} ${route} ${r.m.scrollWidth}/${r.m.clientWidth} load ${t2 - t1} ms, expand ${Date.now() - t2} ms`
        );
      if (r.m.scrollWidth > r.m.clientWidth) {
        failures.push({
          explorer,
          width,
          route,
          ...r.m,
          offender: r.o ? `${r.o.desc}, "${r.o.text}"` : '(none found: no visible element past the screen)',
        });
      }
    }
    const links = (re) =>
      page.evaluate((src) => {
        const rx = new RegExp(src, 'i');
        return [
          ...new Set(
            [...document.querySelectorAll('#view a[href^="#"]')]
              .filter((a) => rx.test(a.getAttribute('href')))
              .map((a) => a.getAttribute('href'))
          ),
        ];
      }, re.source);

    /* the tabs the nav lists, as the first page shows them */
    await load('#overview');
    const tabs = await page.evaluate(() =>
      [...document.querySelectorAll('#tabs a.tab[href^="#"]')].map((a) => a.getAttribute('href').split('?')[0])
    );
    const tabRoutes = [
      ...new Set([
        '#overview',
        '#sites',
        '#proteins',
        '#interactions',
        '#network',
        '#mutations',
        '#method',
        '#help',
        ...tabs,
      ]),
    ];
    const routes = [];
    for (const t of tabRoutes) {
      if (t === '#protein' || t.startsWith('#protein/')) continue;
      routes.push(t);
    }
    for (const p of probes) for (const t of tabRoutes) if (!t.startsWith('#protein')) routes.push(`${t}?q=${p.acc}`);
    progress.total += routes.length + probes.length * 2;
    for (const r of routes) await check(r);

    /* sections of the Interactions tab, and the Overview's question pages */
    try {
      await loadAgain('#interactions');
      for (const r of await links(/^#interactions[/?]/))
        if (!routes.includes(r)) (routes.push(r), progress.total++, await check(r));
      await loadAgain('#overview');
      // both lists are read before the first check, which closes this page
      const overview = await links(/^#overview[/?]|^#q[/=]|^#question/);
      const details = await page.evaluate(() =>
        [...document.querySelectorAll('#view a[href^="#"]')]
          .filter((a) => /^details\b/i.test(a.innerText.trim()))
          .map((a) => a.getAttribute('href'))
      );
      for (const r of overview) if (!routes.includes(r)) (routes.push(r), progress.total++, await check(r));
      for (const r of [...new Set(details)])
        if (!routes.includes(r)) (routes.push(r), progress.total++, await check(r));
    } catch (e) {
      unreadable.push({
        explorer,
        width,
        route: '#interactions / #overview',
        error: String(e.message || e).slice(0, 200),
      });
      console.error(
        `UNREADABLE ${explorer} | ${width} | #interactions / #overview | ${String(e.message || e).slice(0, 120)}`
      );
    }

    /* the site card and the protein page of each probe */
    for (const p of probes) {
      await check(`#protein/${p.gene}/${p.acc}/${p.site}`);
      await check(`#protein/${p.gene}/${p.acc}`);
    }
    if (pageErrors.length && verbose)
      console.error(`${width}: ${pageErrors.length} page errors, first: ${pageErrors[0]}`);
    tick(width, true);
    await release();
  };
  const runBrowser = async (width) => {
    const browser = await chromium.launch({ args: launchArgs });
    try {
      await runWidth(width, browser);
    } finally {
      await browser.close().catch(() => {});
    }
  };
  if (parallel) await Promise.all(widths.map(runBrowser));
  else for (const w of widths) await runBrowser(w);
  failures.sort((x, y) => x.width - y.width);

  const report = { explorer, widths, pages: seen.length, failures, unreadable };
  if (opt('out')) fs.writeFileSync(opt('out'), JSON.stringify(report, null, 1));
  else console.log(JSON.stringify(report, null, 1));
  for (const f of failures) console.error(line(f));
  console.error(
    `phone_scroll: ${explorer}, ${seen.length} pages at ${widths.join(', ')} px, ${failures.length} wider than the screen`
  );
  process.exit(unreadable.length ? 2 : failures.length ? 1 : 0);
}
