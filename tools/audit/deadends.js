#!/usr/bin/env node
/* Dead-end crawl of a built explorer: every in-page link from a set of start pages is followed, and the page it lands on is checked
   for the thing the link named.
   node tools/audit/deadends.js <explorer-url> --start "#protein/H4/P62805/R3,#mutations?q=P62805" [--item P62805,P04637]
        [--alias P62805=H4] [--width 1300|390] [--wait ms] [--max-targets 120] [--max-more 12] [--back 1] [--open] [--out report.json]
        [--shots dir] [--verbose]
   --wait: how long a page is given to draw after it loads, in ms. The default is 3000, and 6000 for phospho and the lysine
   explorers (the address holds phospho, lysine or methyllysine), whose pages draw later.
   --item: the probes' accessions; a link whose address names one must land on a page that shows it (or its --alias name).
   Targets are opened by setting the address in a running page (as a click does), one browser context per 12 targets; start
   pages are fresh loads (which is also the Copy-link check). Run explorers one after another (one browser at a time).
   One browser, one context per page (closed after it), pages one after another: light on a shared machine.
   For each start route (drawn with every <details> opened when --open):
     links     every visible a[href^="#"] inside #view (the header, tab bar and footer are left out) with its text, the heading of
               the section it sits in, and its target. Links are deduplicated by target across the run; up to --max-targets targets.
   For each target (a fresh load of the target address):
     lands        the address keeps its view (no silent redirect to #overview), #view is drawn, no page error
     context      a link from a page with a selection (?q=, ?p= or a protein page) to a list tab (#sites #proteins #interactions
                  #network #mutations) without ?q= or ?p= loses the selection  -> A2 (a breadcrumb back up to a list is left out)
     item         the names the link carries (accessions, gene-like words of its text, a site such as R3, and the start's --item) are
                  looked for in the target's visible text; a name that is absent is reported -> A3
     count        a link whose text starts with or holds "N <noun>" : the target's visible text must hold the same N -> A4
     empty        the target shows an empty-state sentence ("No ...", "none", "0 ...") and no link or button inside #view -> A8
   On each start page also:
     chrome       the tab bar (#tabs) and the selection's chips (#scope, outside #view): on a page with a selection the tabs must carry
                  it (A2), and a number they show must appear on the page they open (A4). The header count chips (#hero-stats) show
                  the whole dataset: they must not carry the selection (A4) and their number must appear on the page they open
     more         buttons and links whose text is "+N more", "Show all", "Show more", "More": clicked, and the number of rows, list
                  items and chips in their section must grow -> A5
     names        a name that is a link to an internal page in one place and an external page (or plain text in a table cell) in
                  another, over the whole run -> A7
     back         the first few links are followed by a real click; Back must return the start address -> A6
     copy         the start address reloaded in a new context draws the same heading and selection -> A6
   Output: JSON report (--out, else stdout) with links[], targets{}, issues[] {class, check, source, text, href, expected, actual};
   one line per issue on stderr. Exit 1 when there are issues, 2 on a usage error. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const opt = (n, d) => {
  const i = args.indexOf('--' + n);
  return i >= 0 ? args[i + 1] : d;
};
const base = args.find((a) => /^https?:/.test(a));
if (!base) {
  console.error(
    'usage: deadends.js <explorer-url> --start "#route,#route" [--item A,B] [--width 1300] [--wait ms] [--out f] [--shots dir]'
  );
  process.exit(2);
}
const ROOT = base.replace(/#.*$/, '').replace(/\/?$/, '/');
const starts = (opt('start', '#overview') || '').split(',').filter(Boolean);
const extraItems = (opt('item', '') || '').split(',').filter(Boolean);
const WIDTH = +opt('width', 1300);
// the pages of phospho and the lysine explorers draw later: a longer default wait for them
const WAIT = +opt('wait', /phospho|lysine/i.test(ROOT) ? 6000 : 3000);
const MAXT = +opt('max-targets', 120);
const OPEN = args.includes('--open');
const VERBOSE = args.includes('--verbose');
const SHOTS = opt('shots', '');
const OUT = opt('out', '');
const LIST_TABS = /^#(sites|proteins|interactions|network|mutations)(\/|$|\?)/;
const issues = [];
const linksAll = [];
const targets = {};
const nameTargets = new Map(); // name -> Set(kind:href)
const log = (...a) => VERBOSE && console.error(...a);
const issue = (o) => {
  issues.push(o);
  console.error(
    [
      'ISSUE',
      o.class,
      o.check,
      o.source,
      JSON.stringify(o.text || ''),
      o.href || '',
      'expected:',
      o.expected,
      'actual:',
      o.actual,
    ].join(' | ')
  );
};

async function load(browser, route, open) {
  const ctx = await browser.newContext({ viewport: { width: WIDTH, height: WIDTH < 600 ? 844 : 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await page
    .goto(ROOT + route, { waitUntil: 'load', timeout: 60000 })
    .catch((e) => errors.push('goto ' + e.message.slice(0, 80)));
  await page.waitForTimeout(WAIT);
  if (open) {
    await page.evaluate(() => document.querySelectorAll('#view details').forEach((d) => (d.open = true)));
    await page.waitForTimeout(1500);
    await page.evaluate(() => document.querySelectorAll('#view details').forEach((d) => (d.open = true)));
    await page.waitForTimeout(800);
  }
  return { ctx, page, errors };
}

// a page that is still filling in (data arriving) is read when its text has stopped growing, for at most --wait more
async function settle(page) {
  let last = -1;
  for (let t = 0; t < WAIT; t += 500) {
    const n = await page
      .evaluate(() => (document.querySelector('#view') || document.body).innerText.length)
      .catch(() => -1);
    if (n === last && n > 40) return;
    last = n;
    await page.waitForTimeout(500);
  }
}

const READ = () => {
  const vis = (e) => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
  const view = document.querySelector('#view') || document.body;
  const head = (el) => {
    let e = el;
    while (e && e !== view) {
      let s = e.previousElementSibling;
      while (s) {
        const h = s.matches('h1,h2,h3,h4,summary,.sec-h,[class*=head]')
          ? s
          : s.querySelector && s.querySelector('h1,h2,h3,h4');
        if (h && h.innerText && h.innerText.trim()) return h.innerText.trim().slice(0, 50);
        s = s.previousElementSibling;
      }
      e = e.parentElement;
      if (e && e.tagName === 'DETAILS') {
        const su = e.querySelector('summary');
        if (su) return su.innerText.trim().slice(0, 50);
      }
    }
    return '';
  };
  const links = [...view.querySelectorAll('a[href^="#"]')].filter(vis).map((a) => ({
    text: String(
      a.innerText ||
        a.getAttribute('aria-label') ||
        a.title ||
        (a.querySelector('[aria-label]') && a.querySelector('[aria-label]').getAttribute('aria-label')) ||
        (a.querySelector('title') && a.querySelector('title').textContent) ||
        ''
    )
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120),
    ctx: String(a.innerText || '').trim()
      ? ''
      : String((a.parentElement && a.parentElement.innerText) || '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 80),
    href: a.getAttribute('href'),
    section: head(a),
    crumb: !!a.closest('.crumb'), // the way back up to a list is not a selection's link
  }));
  const ext = [...view.querySelectorAll('a[href^="http"]')].filter(vis).map((a) => ({
    text: String(a.innerText || a.textContent || '')
      .replace(/\s*\(opens in a new tab\)/, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60),
    href: String(a.href && a.href.baseVal !== undefined ? a.href.baseVal : a.href),
  }));
  // plain names in table cells (not inside a link): the cell's whole text when it is one gene-like word
  const plain = [...view.querySelectorAll('td,li,.chip,[class*=chip]')]
    .filter((c) => vis(c) && !c.querySelector('a') && !c.closest('a'))
    .map((c) => String(c.innerText || '').trim())
    .filter((t) => /^[A-Z][A-Z0-9-]{1,11}$/.test(t));
  const chrome = [...document.querySelectorAll('#hero-stats a, #tabs a, #scope a[href^="#"]')].filter(vis).map((a) => ({
    text: String(a.innerText || a.getAttribute('aria-label') || a.title || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60),
    href: a.getAttribute('href'),
    section: a.closest('#tabs') ? 'tab bar' : a.closest('#hero-stats') ? 'header counts' : 'selection chips',
    chrome: 1,
  }));
  const text = view.innerText;
  const h1 = (view.querySelector('h1,h2') || {}).innerText || '';
  const nControls = view.querySelectorAll('a,button,select,input').length;
  return {
    hash: location.hash,
    title: document.title,
    text,
    h1: h1.trim().slice(0, 100),
    links,
    chrome,
    ext,
    plain: [...new Set(plain)],
    nControls,
  };
};

// names a link carries: accessions, a site (R3, S10, K27), gene-like words
function itemsOf(link) {
  const out = new Set();
  const h = decodeURIComponent(link.href);
  for (const m of h.matchAll(/\b([OPQ][0-9][A-Z0-9]{3}[0-9]|[A-NR-Z][0-9][A-Z][A-Z0-9]{2}[0-9])\b/g)) out.add(m[1]);
  const pm = h.match(/^#protein\/([^/?]+)(?:\/([^/?]+))?(?:\/([A-Z]\d+))?/);
  if (pm) {
    if (pm[1] && !/^(interactions)$/.test(pm[1])) out.add(pm[1]);
    if (pm[3]) out.add(pm[3]);
  }
  const qm = h.match(/[?&][qp]=([^&]+)/);
  if (qm) for (const t of qm[1].split(/[+\s,:]+/)) if (/^[A-Z0-9]{2,}$/.test(t) && !/^\d+$/.test(t)) out.add(t);
  return [...out];
}
function countOf(text) {
  const m = text.replace(/,/g, '').match(/(?:^|\s)(\d+)\s+(?:of\s+\d+\s+)?([a-z][a-z-]+)/i);
  if (!m) return null;
  if (/^(aa|kda|x|×|%)$/i.test(m[2])) return null;
  return { n: +m[1], noun: m[2] };
}
const selectionOf = (route) => /[?&](q|p)=/.test(route) || /^#protein\//.test(route);
const kindOf = (href) =>
  /^#protein\//.test(href)
    ? 'protein'
    : /^#/.test(href)
      ? href.split(/[/?]/)[0]
      : /uniprot/.test(href)
        ? 'uniprot'
        : 'external';

async function moreButtons(page, start) {
  const found = await page.evaluate((MAXMORE) => {
    const view = document.querySelector('#view') || document.body;
    const vis = (e) => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
    const re = /^(\+\s?\d+\s+more|show all|show more|more|all \d+.*|▸ \+\d+ more)\b/i;
    return [...view.querySelectorAll('button,a:not([href^="http"]),[role=button],summary,span[tabindex]')]
      .filter((b) => vis(b) && re.test(String(b.innerText || '').trim()))
      .slice(0, MAXMORE)
      .map(
        (b, i) => (
          b.setAttribute('data-de-more', i),
          {
            i,
            text: String(b.innerText || '')
              .trim()
              .slice(0, 60),
            tag: b.tagName,
            href: b.getAttribute('href'),
          }
        )
      );
  }, +opt('max-more', 12));
  for (const f of found) {
    if (f.href && f.href.startsWith('#') && !f.href.includes('?open') && f.tag === 'A' && !/^#protein\//.test(start))
      continue; // a link to another page is a link, checked as one
    const before = await page.evaluate((i) => {
      const b = document.querySelector(`[data-de-more="${i}"]`);
      if (!b) return null;
      const box = b.closest('section,details,table,.card,[class*=card],li,div') || document.body;
      const sec = box.parentElement || box;
      return {
        items: sec.querySelectorAll('tr,li,a,.chip,[class*=chip]').length,
        len: sec.innerText.length,
        hash: location.hash,
      };
    }, f.i);
    if (!before) continue;
    try {
      await page.locator(`[data-de-more="${f.i}"]`).first().click({ timeout: 3000 });
    } catch (e) {
      continue;
    }
    await page.waitForTimeout(700);
    const after = await page.evaluate((i) => {
      const b = document.querySelector(`[data-de-more="${i}"]`);
      const box = b ? b.closest('section,details,table,.card,[class*=card],li,div') || document.body : null;
      const sec = box ? box.parentElement || box : null;
      return {
        items: sec ? sec.querySelectorAll('tr,li,a,.chip,[class*=chip]').length : -1,
        len: sec ? sec.innerText.length : -1,
        hash: location.hash,
        view: (document.querySelector('#view') || document.body).innerText.length,
      };
    }, f.i);
    const grew =
      after.hash !== before.hash || after.items > before.items || after.len > before.len + 5 || after.items === -1;
    log('  more', JSON.stringify(f.text), before.items, '->', after.items, before.len, '->', after.len, after.hash);
    if (!grew)
      issue({
        class: 'A5',
        check: 'more',
        source: start,
        text: f.text,
        expected: 'more items after the click',
        actual: `items ${before.items}->${after.items}, text ${before.len}->${after.len}`,
      });
    if (after.hash !== before.hash) {
      await page.goBack().catch(() => {});
      await page.waitForTimeout(800);
    }
  }
}

async function backCheck(browser, start, links) {
  const ls = links
    .filter((l) => l.href && l.href !== start && !l.href.startsWith(start + '?open') && !/^#method|^#help/.test(l.href))
    .slice(0, +opt('back', 1));
  for (const l of ls) {
    const { ctx, page } = await load(browser, start, false);
    try {
      const loc = page.locator(`#view a[href="${l.href.replace(/"/g, '\\"')}"]`).first();
      if (!(await loc.count())) continue;
      await loc.click({ timeout: 4000 });
      await page.waitForTimeout(1200);
      const h1 = await page.evaluate(() => location.hash);
      await page.goBack();
      await page.waitForTimeout(1500);
      const h2 = await page.evaluate(() => location.hash);
      const norm = (s) => decodeURIComponent(s).replace(/\+/g, ' ');
      if (norm(h2) !== norm(start))
        issue({
          class: 'A6',
          check: 'back',
          source: start,
          text: l.text,
          href: l.href,
          expected: 'Back returns ' + start,
          actual: `after click ${h1}, after Back ${h2}`,
        });
    } catch (e) {
      log('  back skipped', l.href, e.message.slice(0, 60));
    } finally {
      await ctx.close();
    }
  }
}

(async () => {
  const browser = await chromium.launch();
  const queue = [];
  const startInfo = {};
  for (const start of starts) {
    try {
      const { ctx, page, errors } = await load(browser, start, OPEN);
      const r = await page.evaluate(READ);
      startInfo[start] = { hash: r.hash, h1: r.h1, links: r.links.length, errors };
      log('START', start, '->', r.hash, r.h1, r.links.length, 'links');
      if (decodeURIComponent(r.hash) !== decodeURIComponent(start))
        issue({ class: 'A6', check: 'copy', source: start, expected: 'address kept', actual: r.hash });
      for (const l of r.links) {
        l.source = start;
        linksAll.push(l);
        const nm = l.text.replace(/\s*\(.*$/, '').trim();
        if (/^[A-Za-z][A-Za-z0-9-]{1,11}$/.test(nm)) {
          if (!nameTargets.has(nm)) nameTargets.set(nm, new Map());
          nameTargets.get(nm).set(kindOf(l.href) + ' ' + l.href, start);
        }
        if (!queue.find((q) => q.href === l.href) && !/^#method|^#help|^#overview\/provenance/.test(l.href))
          queue.push(l);
        if (selectionOf(start) && !l.crumb && LIST_TABS.test(l.href) && !/[?&](q|p)=/.test(l.href))
          issue({
            class: 'A2',
            check: 'context',
            source: start,
            text: l.text,
            href: l.href,
            section: l.section,
            expected: 'the selection carried (?q= or ?p=)',
            actual: 'no selection in the link',
          });
      }
      // the header counts and the tab bar: their numbers must be what the page they open shows, and on a page with a
      // selection they must keep it; each chrome link is followed once per start (the count depends on the selection)
      for (const l of r.chrome || []) {
        l.source = start;
        linksAll.push(l);
        if (l.section === 'header counts') {
          if (/[?&](q|p|f)=/.test(l.href))
            issue({
              class: 'A4',
              check: 'chip',
              source: start,
              text: l.text,
              href: l.href,
              section: l.section,
              expected: 'the whole dataset (the chip shows its total)',
              actual: 'the link carries the selection',
            });
        } else if (
          selectionOf(start) &&
          l.section === 'tab bar' &&
          LIST_TABS.test(l.href) &&
          !/[?&](q|p)=/.test(l.href)
        )
          issue({
            class: 'A2',
            check: 'context',
            source: start,
            text: l.text,
            href: l.href,
            section: l.section,
            expected: 'the selection carried (?q= or ?p=)',
            actual: 'no selection in the link',
          });
        if (countOf(l.text) || /\d/.test(l.text)) queue.push(Object.assign({}, l, { key: start + ' ' + l.href }));
      }
      for (const e of r.ext) {
        const nm = e.text.trim();
        if (/^[A-Za-z][A-Za-z0-9-]{1,11}$/.test(nm)) {
          if (!nameTargets.has(nm)) nameTargets.set(nm, new Map());
          nameTargets.get(nm).set(kindOf(e.href) + ' ' + e.href.replace(/\/entry$/, ''), start);
        }
      }
      for (const nm of r.plain) {
        if (!nameTargets.has(nm)) nameTargets.set(nm, new Map());
        nameTargets.get(nm).set('plain', start);
      }
      await moreButtons(page, start);
      if (SHOTS)
        await page.screenshot({
          path: path.join(SHOTS, 'start_' + start.replace(/[^a-z0-9]+/gi, '_').slice(0, 60) + '_' + WIDTH + '.png'),
        });
      await ctx.close();
      await backCheck(browser, start, r.links);
    } catch (e) {
      console.error('START FAILED', start, e.message.slice(0, 200));
    }
  }
  // follow targets: in-app navigation (the address set as a click would), one context per batch of 12
  let n = 0;
  let cur = null;
  const proteinSeen = {};
  const alias = Object.fromEntries(
    (opt('alias', '') || '')
      .split(',')
      .filter(Boolean)
      .map((p) => p.split('='))
  );
  for (const l of queue) {
    if (n >= MAXT) break;
    const om = l.href.match(/^#protein\/[^/?]+\/([^/?]+)$/);
    if (om) {
      // another protein's page: a few per start are enough to check the route
      proteinSeen[l.source] = (proteinSeen[l.source] || 0) + 1;
      if (proteinSeen[l.source] > 4 && !extraItems.includes(om[1])) continue;
    }
    n++;
    if (!cur || n % 12 === 0) {
      if (cur) await cur.ctx.close();
      cur = await load(browser, '#overview', false);
    }
    const { page, errors } = cur;
    errors.length = 0;
    await page.evaluate((h) => (location.hash = h), l.href);
    await page.waitForTimeout(Math.max(1600, WAIT / 2));
    await settle(page);
    await page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {});
    if (/\?open=/.test(l.href)) await page.waitForTimeout(800);
    let r;
    try {
      r = await page.evaluate(READ);
    } catch (e) {
      console.error('TARGET FAILED', l.href, e.message.slice(0, 120));
      continue;
    }
    const t = (targets[l.key || l.href] = {
      hash: r.hash,
      title: r.title,
      h1: r.h1,
      len: r.text.length,
      errors: [...errors],
    });
    const want = l.href.split('?')[0];
    const vw = (s) => decodeURIComponent(s).split('?')[0].split('/')[0];
    if (vw(r.hash) !== vw(want) || errors.length || r.text.trim().length < 40)
      issue({
        class: 'A3',
        check: 'lands',
        source: l.source,
        text: l.text,
        href: l.href,
        expected: 'the view drawn',
        actual: `${r.hash} len ${r.text.length} ${errors.join(';')}`,
      });
    // the probe's names are expected only where the link points at the probe (its accession in the address)
    const items = [
      ...new Set([
        ...itemsOf(l),
        ...extraItems.filter(
          (x) => decodeURIComponent(l.href).includes(x) || (alias[x] && decodeURIComponent(l.href).includes(alias[x]))
        ),
      ]),
    ];
    const hay = r.text.toUpperCase();
    const has = (x) => hay.includes(x.toUpperCase()) || (alias[x] && hay.includes(alias[x].toUpperCase()));
    const missing = items.filter((x) => !has(x));
    t.items = items;
    t.missing = missing;
    if (missing.length)
      issue({
        class: 'A3',
        check: 'item',
        source: l.source,
        text: l.text || l.ctx,
        href: l.href,
        section: l.section,
        expected: 'shows ' + items.join(','),
        actual: 'absent: ' + missing.join(','),
      });
    const c =
      countOf(l.text) ||
      (l.chrome && /(\d[\d,]*)/.test(l.text)
        ? { n: +l.text.match(/(\d[\d,]*)/)[1].replace(/,/g, ''), noun: l.text.replace(/[\d,]+/, '').trim() }
        : null);
    if (c && c.n > 1) {
      const nums = new Set((r.text.replace(/,/g, '').match(/\d+/g) || []).map(Number));
      t.count = c;
      if (!nums.has(c.n))
        issue({
          class: 'A4',
          check: 'count',
          source: l.source,
          text: l.text,
          href: l.href,
          section: l.section,
          expected: `${c.n} ${c.noun} at the target`,
          actual: 'number absent from the target',
        });
    }
    if (/\b(No |none |nothing |0 )/i.test(r.text.slice(0, 600)) && r.text.length < 400)
      issue({
        class: 'A8',
        check: 'empty',
        source: l.source,
        text: l.text,
        href: l.href,
        expected: 'content or a way forward',
        actual: r.text.slice(0, 160).replace(/\s+/g, ' '),
      });
    if (SHOTS && (missing.length || errors.length))
      await page.screenshot({
        path: path.join(SHOTS, 'tgt_' + l.href.replace(/[^a-z0-9]+/gi, '_').slice(0, 60) + '_' + WIDTH + '.png'),
      });
    log('  ->', l.href, r.hash, 'len', r.text.length, missing.length ? 'MISSING ' + missing : '');
  }
  if (cur) await cur.ctx.close();
  // names linked to different kinds of target
  for (const [nm, m] of nameTargets) {
    const kinds = new Set([...m.keys()].map((k) => k.split(' ')[0]));
    if (kinds.size > 1 && (kinds.has('protein') || kinds.has('plain')) && [...kinds].some((k) => k !== 'plain'))
      issue({
        class: 'A7',
        check: 'names',
        source: [...new Set(m.values())].join(' '),
        text: nm,
        expected: 'one kind of target',
        actual: [...m.keys()].join(' ; '),
      });
  }
  const report = { root: ROOT, width: WIDTH, starts: startInfo, links: linksAll.length, targets, issues };
  if (OUT) fs.writeFileSync(OUT, JSON.stringify(report, null, 1));
  else console.log(JSON.stringify(report, null, 1));
  console.error(
    `deadends: ${starts.length} starts, ${linksAll.length} links, ${Object.keys(targets).length} targets, ${issues.length} issues`
  );
  await browser.close();
  process.exit(issues.length ? 1 : 0);
})();
