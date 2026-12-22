"""One click on a modification site opens that site's card: the map's heads, the mutations chart, the 3D link, the network's
page button, the selection pill, the evidence chip and the variants chip; the card as a PNG; the map's rows on every visit.
Source checks, plus a browser check against a served built site (PTMC_WEB=http://localhost:PORT, a phospho build)."""

import json
import os
import shutil
import subprocess
from pathlib import Path

import pytest

ASSETS = Path(__file__).resolve().parent.parent / 'ptmcontext' / 'web' / 'assets'


def src(name):
    return (ASSETS / name).read_text()


def test_each_map_head_takes_the_area_nearest_to_it():
    m = src('kit-map.js')
    assert 'r = Math.min(12, a.d / 2)' in m  # a hit circle reaches at most half way to the nearest other head
    assert 'data-mgroup' in m and 'K.map.openGroup' in src('kit-proteins.js')
    assert 'pointer-events="none"${faded' in m  # a neighbor's stick never covers a head
    assert (
        "closest?.('#map-chooser,[data-mlabel],[data-mgroup]')" in m
    )  # the chooser stays open on its own head's click
    assert 'openGroup: (el) => openLabel(el, el.dataset.mgroup)' in m


def test_a_point_of_the_mutations_chart_opens_its_card():
    s = src('kit-mutations.js')
    assert "if (!toggleLabel(r.acc + ':' + r.pos))\n        document.getElementById('mu-read')" not in s
    assert "// a point, labeled or not, opens its site's card (Space labels it)" in s


def test_landings_show_the_card_header():
    assert "K.landOn?.(() => document.getElementById('site-card'))" in src('kit-3d.js')
    assert 'data-s3d-card' in src('kit-3d.js')
    assert "t?.closest?.('#site-card') ? document.getElementById('site-card') : t" in src('kit-openlink.js')
    p = src('kit-proteins.js')
    assert "landOn(() => document.getElementById('site-card'), () => PV.site)" in p
    assert 'PV.qDone = PV.scrolled = false' in p  # the next visit opens the card again


def test_network_links_keep_the_one_selected_site():
    assert src('kit-network.js').count("K.link('protein', pageArg(") >= 4


def test_the_evidence_chip_opens_the_card_not_a_popup():
    s = src('kit-sites.js')
    assert 'evidencePop' not in s and 'evpop' not in s and 'data-evp-close' not in s
    assert "closest('a, button, summary, input'))" in s  # a chip is not excluded from the row's click


def test_card_png_leaves_closed_folds_and_buttons_out():
    s = src('kit-pagepdf.js')
    assert "details:not([open]) > :not(summary)').forEach((x) => x.remove())" in s
    assert '.card-head button, .card-head .btn' in s


def test_map_rows_are_the_same_on_every_visit():
    m = src('kit-map.js')
    assert "const chosen = store.get('ptmc-map-order', null) !== null;" in m
    assert '...(chosen ? store.get' in m and 'DEFAULT_OFF.filter((id) => !chosen ||' in m


def test_enter_on_a_map_site_moves_focus_to_the_card_heading():
    assert 'h.focus({ preventScroll: true })' in src('kit-proteins.js')


HIT = r"""
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), out = {};
  for (const w of [1280, 390]) {
    const p = await (await b.newContext({ viewport: { width: w, height: 900 }, hasTouch: w < 500 })).newPage();
    for (const prot of ['TP53/P04637', 'AKT1/P31749', 'MAPT/P10636']) {
      await p.goto(process.argv[1] + '/index.html#protein/' + prot);
      await p.waitForSelector('#pmap svg [data-msite]', { timeout: 60000 });
      await p.waitForTimeout(3000);
      out[w + prot] = await p.evaluate(async () => {
        const s = document.querySelector('#pmap svg');
        scrollTo(0, s.getBoundingClientRect().top + scrollY - 200);
        await new Promise((r) => setTimeout(r, 300));
        let wrong = 0, n = 0;
        for (const h of s.querySelectorAll('[data-msite][role=button]')) {
          const r = h.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
          if (cy < 0 || cy > innerHeight || cx < 0 || cx > innerWidth) continue;
          n++;
          const t = document.elementFromPoint(cx, cy)?.closest('[data-msite]');
          const ok = t && (t.dataset.msite === h.dataset.msite || t.dataset.mgroup?.split(',').includes(h.dataset.msite));
          if (!ok) wrong++;
        }
        return [n, wrong];
      });
    }
  }
  await p0(b, process.argv[1], out);
  console.log(JSON.stringify(out));
  await b.close();
})();
async function p0(b, base, out) {
  const p = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  await p.goto(base + '/index.html#protein/TP53/P04637');
  await p.waitForSelector('#pmap [data-msite="15"][role=button]', { timeout: 60000 });
  await p.waitForTimeout(3000);
  const h = p.locator('#pmap [data-msite="15"][role=button]').first();
  await h.scrollIntoViewIfNeeded();
  const q = await h.boundingBox();
  await p.mouse.click(q.x + q.width / 2, q.y + q.height / 2);
  await p.waitForTimeout(3000);
  out.s15 = await p.evaluate(() => location.hash);
}
"""


@pytest.mark.skipif(
    not (os.environ.get('PTMC_WEB') and shutil.which('node')),
    reason='needs Node with Playwright and a served built phospho site (PTMC_WEB=http://localhost:PORT)',
)
def test_a_click_at_the_center_of_a_head_opens_that_site():
    run = subprocess.run(['node', '-e', HIT, os.environ['PTMC_WEB'].rstrip('/')], capture_output=True, text=True)
    assert run.returncode == 0, run.stderr[-500:]
    out = json.loads(run.stdout)
    assert out.pop('s15').startswith('#protein/TP53/P04637/S15')
    for k, (n, wrong) in out.items():
        assert n > 10 and wrong == 0, (k, n, wrong)
