#!/usr/bin/env node
/* Broken-link tracking for a built site: links and controls inside the page's cards and boxes that lead nowhere or do nothing.
   node tools/audit/links.js <base-url> [--yeast <url>] [--external] [--max N] [--concurrency N] [--no-selection] [--only "#overview,#help"] [--verbose] [--out report.json]
     [--budget MINUTES] [--page-seconds S] [--later-links N] [--page-links N] [--simple] [--cache file]
   Visits the Overview and every question page, Proteins, Sites, Disordered regions, Interactions and its question pages, All tests, Methods
   & data, Help, and protein pages (two of the site's own example proteins and, with --yeast, one yeast protein), each without and with a selection (the
   first example search the page offers). On each page:
     internal links   every a[href^="#"] in the page: it must resolve to a view (the address keeps its view, the page is drawn and its
                      title says which question or section it is) or to an element id, with no page error. Checked once per mode.
     controls         buttons, summaries and clickable [data-*] boxes (cursor: pointer) inside #view: each is clicked after a reload, and
                      must change the page (the DOM or the address), fire a download or a popup, open a dialog, print or copy. Up to
                      --max per page (default 8; with a selection half of that); a control that does nothing is dead.
     external links   with --external, each a[href^=http] is checked once for the whole run by tools/audit/external.js (deduped, HEAD then
                      GET, a short timeout, a few requests per host, known-good answers cached 24 h in --cache): 4xx and 5xx are broken; 429,
                      a bot check, a 403 from a bot-blocking host and a network failure are unverified, listed apart and never fail the run.
                      The report always lists them (externalUrls), so tools/audit/all.js can check them once for several runs.
   --simple: for a page that is not an explorer (the landing page, Compare): the one page is visited, its anchors are checked (ids, and
             same-site addresses fetched), its controls clicked.
   --concurrency: pages checked at once, each in its own browser context (default 4; --workers is the old name).
   --budget: minutes for the whole run of one explorer (default 12): no new page is started after that; the pages not visited are listed
   in the report (skipped) and named in the summary, and what was checked still counts. --verbose prints each page and each break as it is found; a
   SIGTERM or SIGINT (a job's time limit) writes the report of what was checked so far.
   --page-seconds: a page still being checked after that many seconds (default 60) is stopped and listed as not finished, with how many
   of its links and controls were reached.
   --page-links: a page with more internal links than this (default 80) has the ones not yet seen on an earlier page checked up to that
   many, evenly spread; the rest are counted in the report (sampled). Links and controls share the page's time: links stop at half of it.
   --later-links: a protein page draws its long sections only when they are opened; the check opens them all and checks their
   external links and up to that many of their new internal links, evenly spread (default 150).
   Exit 1 when an internal link is broken, a control is dead, a page throws, or (with --external) an external link answers 4xx/5xx.
   JSON report on stdout (or --out); a one-line summary and the list of breaks on stderr. */
'use strict';
const { chromium, request } = require('playwright');
const fs = require('fs');
const args = process.argv.slice(2);
const base = args.find((a) => !a.startsWith('--') && /^https?:/.test(a));
if (!base) {
  console.error(
    'usage: links.js <base-url> [--yeast <url>] [--external] [--max N] [--workers N] [--no-selection] [--out file]'
  );
  process.exit(2);
}
const opt = (k) => {
  const i = args.indexOf('--' + k);
  return i >= 0 ? args[i + 1] : null;
};
const flag = (k) => args.includes('--' + k);
const MAX = +(opt('max') || 8);
const WORKERS = +(opt('concurrency') || opt('workers') || 4);
const yeast = opt('yeast');
const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
const norm = (u) => u.replace(/\/?(index\.html)?(#.*)?$/, '/index.html');

const report = {
  sites: [],
  broken: [],
  dead: [],
  errors: [],
  sampled: [], // pages with more new internal links than --page-links: how many were checked
  moved: [], // controls listed on a page and not found when it was loaded again: not clicked
  skipped: [], // pages not visited: the --budget ran out
  external: { ok: 0, broken: [], unverified: [] },
  externalUrls: [], // every external address seen: {url, where, text}
  checked: { pages: 0, links: 0, controls: 0 },
};
const externals = new Map(); // url -> first page it was seen on
const siteUrls = new Map(); // --simple: same-site addresses (a page of the site, a file) to fetch
const SIMPLE = flag('simple');
let T0 = Date.now(); // restarted for each explorer: the budget is per explorer
const BUDGET = +(opt('budget') || 12) * 60000;
const PAGE_LIMIT = +(opt('page-seconds') || 60) * 1000; // one page's longest visit
const PAGE_LINKS = +(opt('page-links') || 80); // internal links tried on one page
const LATER_LINKS = +(opt('later-links') || 150); // internal links checked in the sections a page draws when opened
// a break, kept for the report and, with --verbose, printed as it is found
const note = (list, item) => {
  report[list].push(item);
  if (flag('verbose')) console.error(`  ${list}: ${JSON.stringify(item)}`);
};

// what makes a control "do something": the page's markup or address changed, or a download, popup, dialog, print or copy happened
const SNAP = () => {
  const b = document.body.innerHTML;
  let h = 0;
  for (let i = 0; i < b.length; i += 7) h = (h * 31 + b.charCodeAt(i)) | 0;
  return `${location.href}|${b.length}|${h}|${window.__lk || 0}|${document.querySelectorAll('dialog[open],[role=dialog]').length}`;
};
const INIT = () => {
  new MutationObserver(() => (window.__lkChanged = performance.now())).observe(document, {
    childList: true,
    subtree: true,
  });
  window.print = () => (window.__lk = (window.__lk || 0) + 1);
  try {
    navigator.clipboard.writeText = () => ((window.__lk = (window.__lk || 0) + 1), Promise.resolve());
  } catch (e) {
    /* no clipboard */
  }
  window.open = () => ((window.__lk = (window.__lk || 0) + 1), null);
};
const settle = (pg, ms = 1200) => pg.waitForTimeout(ms);
// data that arrives late draws the page again: on a slow machine a click can fall on an element being replaced. Wait until
// nothing was added or removed for half a second (10 s at most; a page that never rests is tried as it is)
const quiet = (pg) =>
  pg
    .waitForFunction(() => performance.now() - (window.__lkChanged || 0) > 500, null, { timeout: 10000, polling: 100 })
    .catch(() => {});

async function open(pg, url) {
  await pg.goto('about:blank'); // a new document each time: a hash-only change would keep the state of the last click
  await pg.goto(url, { waitUntil: 'load' });
  await pg
    .waitForFunction(() => ((document.getElementById('view') || document.body).innerText || '').length > 30, null, {
      timeout: 20000,
    })
    .catch(() => {});
  await settle(pg);
  await quiet(pg);
}

// the controls of the page worth a click: outermost, visible, enabled
const CONTROLS = () => {
  const root = document.getElementById('view') || document.body;
  const out = [];
  const seen = new Set();
  root.querySelectorAll('*').forEach((el) => {
    if (el.closest('a[href]') || el.closest('select, input, textarea, label')) return;
    const tag = el.tagName.toLowerCase();
    const ds = Object.keys(el.dataset || {}).length > 0;
    const isBtn =
      tag === 'button' ||
      tag === 'summary' ||
      el.getAttribute('role') === 'button' ||
      el.getAttribute('role') === 'tab';
    if (!isBtn && !(ds && getComputedStyle(el).cursor === 'pointer')) return;
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') return;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || getComputedStyle(el).visibility === 'hidden') return;
    if (out.some((o) => o.contains(el))) return; // outermost only
    if (seen.has(el)) return;
    seen.add(el);
    out.push(el);
  });
  // the selection bar's "⋯" menu: opened, so that its items are controls of the page too (each is clicked like the rest)
  const mb = document.querySelector('#scope [data-sel-menu]');
  if (mb && mb.getAttribute('aria-expanded') === 'false') mb.click();
  const menu = new Set(document.querySelectorAll('#scope .sel-menu-pop [role="menuitem"]'));
  menu.forEach((el) => out.push(el));
  out.forEach((el, i) => el.setAttribute('data-lk', String(i)));
  return out.map((el, i) => ({
    menu: menu.has(el),
    i,
    text: (el.getAttribute('aria-label') || el.textContent || el.title || '').trim().replace(/\s+/g, ' ').slice(0, 50),
    tag: el.tagName.toLowerCase(),
    data: Object.keys(el.dataset || {})
      .slice(0, 2)
      .join(','),
  }));
};

// every internal and external anchor of the page's cards and boxes
const ANCHORS = () => {
  const root = document.getElementById('view') || document.body;
  return [...root.querySelectorAll('a[href]')].map((a) => ({
    href: a.getAttribute('href'),
    text: (a.textContent || a.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 50),
    blank: a.target === '_blank',
  }));
};

async function checkHash(pg, url, href, state) {
  const key = href.split('?')[0];
  const mode = /[?&]q=/.test(url) ? 'selection ' : '';
  if (state.hashes.has(mode + key)) return state.hashes.get(mode + key);
  const res = { href, ok: true, why: '' };
  state.hashes.set(mode + key, res);
  if (href === '#' || href === '') return Object.assign(res, { ok: false, why: 'an empty link (#)' });
  if (SIMPLE) {
    // a page without views: the address must name an element
    const id = decodeURIComponent(key.replace(/^#/, ''));
    if (!(await pg.evaluate((i) => !!document.getElementById(i) || !!document.getElementsByName(i).length, id)))
      Object.assign(res, { ok: false, why: 'no element with this id' });
    return res;
  }
  if (/[{}]|%7B/i.test(href)) return res; // a template, not a link
  const seg = key.replace(/^#/, '').split('/')[0];
  const errs = [];
  const onerr = (e) => errs.push(String(e.message).slice(0, 120));
  pg.on('pageerror', onerr);
  await pg.evaluate((h) => (location.hash = h), href);
  await pg.waitForTimeout(350);
  // with a selection the view first says "Loading the selection…": the check reads the page once that is gone
  await pg
    .waitForFunction(
      () => !/Loading/.test((document.getElementById('view') || document.body).innerText.slice(0, 400)),
      null,
      {
        timeout: 8000,
      }
    )
    .catch(() => {});
  const got = await pg.evaluate(
    ([key, seg]) => ({
      hash: location.hash.split('?')[0],
      title: document.title,
      len: (document.getElementById('view')?.innerText || '').length,
      head: (document.getElementById('view')?.innerText || '').slice(0, 300),
      id: !!(
        document.getElementById(decodeURIComponent(key.replace(/^#/, '').split('/').pop())) ||
        document.getElementById(decodeURIComponent(seg))
      ),
      bare: !key.includes('/'),
    }),
    [key, seg]
  );
  pg.off('pageerror', onerr);
  const sameView = got.hash.replace(/^#/, '').split('/')[0] === seg;
  if (errs.length) Object.assign(res, { ok: false, why: 'page error: ' + errs[0] });
  else if (!sameView && !got.id)
    Object.assign(res, { ok: false, why: `goes to ${got.hash || '#'}, not a view or an element` });
  else if (sameView && got.len < 30 && !got.id) Object.assign(res, { ok: false, why: 'draws an empty page' });
  else if (
    sameView &&
    key.includes('/') &&
    !got.id &&
    (seg === 'overview' || seg === 'interactions') &&
    state.roots.get(seg)?.has(got.head)
  )
    Object.assign(res, { ok: false, why: 'draws the start of the view: no such section or question' });
  void url;
  return res;
}

async function visit(ctx, site, label, url, sel, state, out, prog = {}) {
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('pageerror', (e) => errs.push(String(e.message).slice(0, 140)));
  let downloads = 0;
  pg.on('download', () => downloads++);
  let popups = 0;
  pg.on('popup', (p) => (popups++, p.close().catch(() => {})));
  pg.on('dialog', (d) => (state.dialogs++, d.dismiss().catch(() => {})));
  await pg.addInitScript(INIT);
  const full = url + (sel ? (url.includes('?') ? '&' : '?') + 'q=' + encodeURIComponent(sel) : '');
  const where = `${site} ${label || '(page)'}${sel ? ' [selection]' : ''}`;
  await open(pg, full);
  out.checked.pages++;
  if (errs.length) note('errors', { where, why: errs[0] });
  // anchors: those the page draws, then those of the long sections it draws only when opened (a protein page), opened all
  // at once; of those, the internal links not already seen are checked up to LATER_LINKS, evenly spread
  const anchors = await pg.evaluate(ANCHORS);
  const later = await pg.evaluate(() => {
    if (!document.querySelector('#view .pfold-body[data-later]') || !window.PTMC?.drawOpenFolds) return null;
    document.querySelectorAll('#view .pfold-body[data-later]').forEach((b) => {
      b.parentElement.open = true;
      const g = b.closest('details.pgroup');
      if (g) g.open = true;
    });
    window.PTMC.drawOpenFolds();
    return true;
  });
  if (later) {
    await settle(pg);
    const seen = new Set(anchors.map((a) => a.href)),
      more = (await pg.evaluate(ANCHORS)).filter((a) => !seen.has(a.href) && (seen.add(a.href), true)),
      ext = more.filter((a) => !/^#/.test(a.href)),
      hash = more.filter((a) => /^#/.test(a.href)),
      step = Math.max(1, Math.ceil(hash.length / LATER_LINKS));
    anchors.push(...ext, ...hash.filter((_, k) => k % step === 0));
    await open(pg, full); // the links and controls are tried from the page as it loads, its long sections closed
  }
  {
    // the internal links not yet checked on this site, evenly spread down to PAGE_LINKS; the rest are listed as sampled
    const mode = /[?&]q=/.test(full) ? 'selection ' : '';
    const fresh = (a) => /^#/.test(a.href) && !state.hashes.has(mode + a.href.split('?')[0]);
    const nf = anchors.filter(fresh);
    if (nf.length > PAGE_LINKS) {
      const step = nf.length / PAGE_LINKS;
      const keep = new Set(Array.from({ length: PAGE_LINKS }, (_, k) => nf[Math.floor(k * step)]));
      const rest = anchors.filter((a) => !fresh(a) || keep.has(a));
      out.sampled.push(`${where}: ${rest.length} of ${anchors.length} links`);
      anchors.splice(0, anchors.length, ...rest);
    }
  }
  prog.links = [0, anchors.length];
  const tLinks = Date.now() + PAGE_LIMIT / 2;
  for (const a of anchors) {
    if (/^#/.test(a.href) && Date.now() > tLinks) continue; // the controls get the rest of the page's time
    out.checked.links++;
    prog.links[0]++;
    if (/^#/.test(a.href)) {
      const r = await checkHash(pg, full, a.href, state);
      if (!r.ok && !state.reported.has(a.href + '|' + r.why)) {
        state.reported.add(a.href + '|' + r.why);
        note('broken', { where, href: a.href, text: a.text, why: r.why });
      }
    } else if (/^https?:/i.test(a.href)) {
      if (!externals.has(a.href)) externals.set(a.href, { where, text: a.text });
    } else if (SIMPLE && !/^(mailto:|tel:|javascript:)/i.test(a.href)) {
      const u = new URL(a.href, full).href.replace(/#.*/, '');
      if (u.startsWith(new URL(full).origin) && !siteUrls.has(u)) siteUrls.set(u, { where, text: a.text });
    } else if (/^(mailto:|tel:)/i.test(a.href)) {
      /* not checked */
    } else if (/^javascript:/i.test(a.href))
      out.broken.push({ where, href: a.href, text: a.text, why: 'a javascript: link' });
  }
  // controls: listed on the page as it loads (the links above have moved it to other views)
  await open(pg, full);
  const controls = await pg.evaluate(CONTROLS);
  const max = sel ? Math.ceil(MAX / 2) : MAX;
  const body = controls.filter((c) => !c.menu),
    items = state.menuDone ? [] : controls.filter((c) => c.menu); // the menu's items: all of them, once per site
  if (items.length) state.menuDone = true;
  const pick = [
    ...(body.length <= max ? body : body.filter((_, k) => k % Math.ceil(body.length / max) === 0).slice(0, max)),
    ...items,
  ];
  prog.controls = [0, pick.length];
  for (const c of pick) {
    prog.controls[0]++;
    await open(pg, full);
    // the same control on the new page, by what it says: its place changes when the page draws one more or one less
    const same = (await pg.evaluate(CONTROLS)).filter((x) => x.text === c.text && x.tag === c.tag && x.data === c.data);
    if (!same.length) {
      out.moved.push(`${where}: ${c.tag} “${c.text}”`);
      continue;
    }
    const at = same.reduce((a, x) => (Math.abs(x.i - c.i) < Math.abs(a.i - c.i) ? x : a));
    out.checked.controls++;
    const loc = pg.locator(`[data-lk="${at.i}"]`).first();
    const e0 = errs.length;
    const d0 = downloads + popups + state.dialogs;
    try {
      await loc.scrollIntoViewIfNeeded({ timeout: 3000 });
      await loc.hover({ timeout: 3000 }).catch(() => {});
      await pg.waitForTimeout(150);
      const before = await pg.evaluate(SNAP);
      await loc.click({ timeout: 3000 });
      await pg.waitForTimeout(900);
      const after = await pg.evaluate(SNAP).catch(() => 'navigated');
      const did = after !== before || downloads + popups + state.dialogs > d0;
      if (errs.length > e0) note('errors', { where, control: `${c.tag} “${c.text}”`, why: errs[errs.length - 1] });
      else if (!did)
        note('dead', {
          where,
          control: `${c.tag} “${c.text}”${c.data ? ' [' + c.data + ']' : ''}`,
          why: 'nothing changed after a click',
        });
    } catch (e) {
      // not clickable here (covered, moved away): not a break of the page's own
      void e;
    }
  }
  await pg.close();
}

async function discover(ctx, root) {
  const pg = await ctx.newPage();
  await open(pg, root + '#overview');
  const seeds = [];
  const add = async () => {
    const h = await pg.evaluate(() =>
      [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href').split('?')[0])
    );
    h.forEach((x) => seeds.push(x));
  };
  await add();
  const eg = await pg.evaluate(() => document.querySelector('[data-try]')?.dataset.try || '');
  const names = await pg.evaluate(() =>
    ((window.PTMC && window.PTMC.D.site.examples) || []).map((e) => String(e).split(/\s+/)[0]).filter(Boolean)
  );
  const ix = await (async () => {
    await open(pg, root + '#interactions');
    await add();
    return null;
  })();
  void ix;
  const gene =
    (await pg.evaluate(() =>
      [...document.querySelectorAll('a[href*="#protein/"]')].map((a) => a.getAttribute('href').split('?')[0])
    )) || [];
  await open(pg, root + '#proteins');
  const prot = await pg.evaluate(() =>
    [...document.querySelectorAll('a[href*="#protein/"]')].map((a) => a.getAttribute('href').split('?')[0])
  );
  // the protein pages: the site's own example proteins (its site file's examples) when it lists them, else the first proteins its table lists
  const have = (g) => [...gene, ...prot, ...seeds].find((h) => new RegExp('^#protein/' + g + '(/|$)', 'i').test(h));
  await pg.close();
  const views = ['#overview', '#proteins', '#sites', '#idrs', '#interactions', '#statistics', '#method', '#help'];
  const pages = [...new Set([...views, ...seeds.filter((h) => /^#(overview|interactions|method)\//.test(h))])];
  const named = names.map((g) => have(g.replace(/[^\w.-]/g, ''))).filter(Boolean);
  const proteins = [...new Set([...named, ...prot])].slice(0, 2);
  return { pages, proteins, prot: prot[0], eg };
}

async function runSite(browser, name, root, isYeast) {
  T0 = Date.now();
  if (SIMPLE) return runSimple(browser, name, root);
  const ctx0 = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    permissions: ['clipboard-read', 'clipboard-write'],
    acceptDownloads: true,
  });
  const d = await discover(ctx0, root);
  await ctx0.close();
  const jobs = [];
  const only = opt('only') ? opt('only').split(',') : null;
  const pages = only ? d.pages.filter((h) => only.includes(h)) : d.pages;
  const proteins = isYeast ? [d.prot].filter(Boolean) : d.proteins;
  [...pages, ...proteins].forEach((h) => {
    jobs.push([h, '']);
    if (d.eg && !flag('no-selection')) jobs.push([h, d.eg]);
  });
  report.sites.push({ site: name, url: root, pages: pages.length, proteins, selection: d.eg });
  const state = { hashes: new Map(), roots: new Map(), reported: new Set(), dialogs: 0 };
  // what the views draw at their start, with and without the selection: a section address that draws it names nothing
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const pg = await ctx.newPage();
    for (const v of ['overview', 'interactions'])
      for (const q of d.eg ? ['', '?q=' + encodeURIComponent(d.eg)] : ['']) {
        await open(pg, root + '#' + v + q);
        const t = await pg.evaluate(() => (document.getElementById('view')?.innerText || '').slice(0, 300));
        (state.roots.get(v) || state.roots.set(v, new Set()).get(v)).add(t);
      }
    await ctx.close();
  }
  await runJobs(browser, name, root, jobs, state);
}

// a page without views (the landing page, Compare): visited once; its same-site addresses are fetched
async function runSimple(browser, name, root) {
  report.sites.push({ site: name, url: root, pages: 1, proteins: [], selection: '' });
  const state = { hashes: new Map(), roots: new Map(), reported: new Set(), dialogs: 0 };
  await runJobs(browser, name, root, [['', '']], state);
  const rc = await request.newContext(proxy ? { proxy: { server: proxy } } : {});
  for (const [u, src] of siteUrls) {
    report.checked.links++;
    let st = null;
    for (const m of ['head', 'get']) {
      st = await rc[m](u, { timeout: 15000 }).then(
        (r) => r.status(),
        () => null
      );
      if (st != null && st < 400) break;
    }
    if (st == null || st >= 400)
      note('broken', { where: src.where, href: u, text: src.text, why: st ? `HTTP ${st}` : 'no answer' });
  }
  await rc.dispose();
}

// the jobs [view, selection] of one site, WORKERS at a time, each worker in its own browser context
async function runJobs(browser, name, root, jobs, state) {
  let next = 0;
  const newCtx = () =>
    browser.newContext({
      viewport: { width: 1440, height: 1000 },
      permissions: ['clipboard-read', 'clipboard-write'],
      acceptDownloads: true,
    });
  const worker = async () => {
    let ctx = await newCtx();
    for (;;) {
      const k = next++;
      if (k >= jobs.length) break;
      const [h, sel] = jobs[k];
      const tag = `${name} ${h || '(page)'}${sel ? ' [selection]' : ''}`;
      if (Date.now() - T0 > BUDGET) {
        report.skipped.push(`${tag} (the ${BUDGET / 60000} minute budget was used up)`);
        continue;
      }
      if (flag('verbose')) console.error(`[${k + 1}/${jobs.length}] ${tag}`);
      let timer;
      const slow = new Promise((resolve) => (timer = setTimeout(() => resolve('slow'), PAGE_LIMIT)));
      const prog = {};
      try {
        const run = visit(ctx, name, h, root + h, sel, state, report, prog);
        run.catch(() => {}); // when the page is given up its context is closed under it
        const r = await Promise.race([run, slow]);
        if (r === 'slow') {
          // one page over its limit (a very large protein page with thousands of links): listed as not finished, and the
          // worker goes on with a fresh browser context instead of holding up the rest
          const at = (p) => (p ? `${p[0]} of ${p[1]}` : 'none');
          report.skipped.push(
            `${tag} (stopped after ${PAGE_LIMIT / 1000} s; reached links ${at(prog.links)}, controls ${at(prog.controls)})`
          );
          await ctx.close().catch(() => {});
          ctx = await newCtx();
        }
      } catch (e) {
        note('errors', { where: `${name} ${h}`, why: 'the visit failed: ' + String(e.message).slice(0, 120) });
      } finally {
        clearTimeout(timer);
      }
    }
    await ctx.close();
  };
  await Promise.all(Array.from({ length: WORKERS }, worker));
}

function finish(note) {
  const fail =
    report.broken.length +
    report.dead.length +
    report.errors.length +
    (flag('external') ? report.external.broken.length : 0);
  const out = JSON.stringify(report, null, 1);
  if (opt('out')) fs.writeFileSync(opt('out'), out);
  else console.log(out);
  const L = [];
  report.broken.forEach((b) => L.push(`BROKEN LINK  ${b.where}: ${b.href} (“${b.text}”) ${b.why}`));
  report.dead.forEach((b) => L.push(`DEAD CONTROL ${b.where}: ${b.control} ${b.why}`));
  report.errors.forEach((b) => L.push(`PAGE ERROR   ${b.where}${b.control ? ' ' + b.control : ''}: ${b.why}`));
  report.external.broken.forEach((b) => L.push(`HTTP ${b.status}     ${b.url} (on ${b.where})`));
  report.external.unverified.forEach((b) => L.push(`unverified   ${b.url}: ${b.why} (on ${b.where})`));
  console.error(
    `${report.checked.pages} pages, ${report.checked.links} links, ${report.checked.controls} controls; ` +
      `${report.broken.length} broken, ${report.dead.length} dead, ${report.errors.length} errors` +
      (flag('external')
        ? `; external ${report.external.ok} ok (${report.external.cached} cached), ${report.external.broken.length} broken, ${report.external.unverified.length} unverified`
        : '')
  );
  if (L.length) console.error(L.join('\n'));
  if (note) console.error(note);
  if (report.sampled.length)
    console.error(
      `${report.sampled.length} pages had more new links than --page-links ${PAGE_LINKS}: ${report.sampled.join('; ')}`
    );
  if (report.moved.length)
    console.error(`${report.moved.length} controls not found again and not clicked: ${report.moved.join('; ')}`);
  if (report.skipped.length)
    console.error(
      `${report.skipped.length} pages not visited or not finished (--budget ${BUDGET / 60000} minutes, --page-seconds ${PAGE_LIMIT / 1000}): ${report.skipped.join('; ')}`
    );
  return fail;
}
// a job's time limit (SIGTERM) or Ctrl-C: the report of what was checked so far, and a failure
['SIGTERM', 'SIGINT'].forEach((s) =>
  process.on(s, () => {
    finish(`stopped by ${s}: the report holds what was checked before it`);
    process.exit(1);
  })
);
(async () => {
  const browser = await chromium.launch();
  await runSite(browser, 'main', norm(base), false);
  if (yeast) await runSite(browser, 'yeast', norm(yeast), true);
  await browser.close();
  report.externalUrls = [...externals].map(([url, src]) => ({ url, ...src }));
  if (flag('external'))
    Object.assign(report.external, await require('./external.js').checkExternal(externals, { cache: opt('cache') }));
  const fail = finish();
  process.exit(fail ? 1 : 0);
})();
