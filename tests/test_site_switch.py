"""The site switcher on a phone: the open menu lies inside the window, above the sticky bars, every item can be
tapped, and a tap opens that explorer with the address kept."""

from __future__ import annotations

import functools
import http.server
import json
import shutil
import subprocess
import threading
from pathlib import Path

import pytest
from test_controls import _playwright

SWITCH = r"""
const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch(), out = [], errs = [];
  for (const w of [320, 390, 430]) {
    const c = await b.newContext({ ...devices['iPhone 13'], viewport: { width: w, height: 800 } }), p = await c.newPage();
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(process.argv[2] + '/toy/index.html#overview');
    await p.waitForSelector('.site-switch-btn', { state: 'attached', timeout: 30000 });
    await p.waitForTimeout(1500);
    const btns = p.locator('.site-switch-btn:visible');
    for (let i = 0; i < (await btns.count()); i++) {
      await btns.nth(i).tap();
      const r = await p.evaluate(() => {
        const m = document.querySelector('.site-switch-list:not([hidden])'), q = m.getBoundingClientRect();
        const hit = [...m.querySelectorAll('a')].map((a) => {
          const k = a.getBoundingClientRect(), e = document.elementFromPoint(k.x + k.width / 2, k.y + k.height / 2);
          return e === a || a.contains(e);
        });
        return { inside: q.left >= 0 && q.right <= innerWidth && q.top >= 0 && q.bottom <= innerHeight, hit };
      });
      await p.keyboard.press('Escape');
      const escaped = await p.evaluate(() => !document.querySelector('.site-switch-list:not([hidden])'));
      await btns.nth(i).tap();
      await p.touchscreen.tap(5, 700);
      const outside = await p.evaluate(() => !document.querySelector('.site-switch-list:not([hidden])'));
      out.push({ w, i, ...r, escaped, outside });
    }
    await btns.first().tap();
    await p.locator('.site-switch-list:not([hidden]) a[data-site="other"]').tap();
    await p.waitForURL(/\/other\//, { timeout: 15000 });
    out.push({ w, url: p.url() });
    await c.close();
  }
  // a computer: the menu is in the full header of every page, not only the home page's
  const p = await b.newPage({ viewport: { width: 1200, height: 800 } }), head = {};
  for (const r of ['#overview', '#sites', '#method']) {
    await p.goto(process.argv[2] + '/toy/index.html' + r);
    await p.reload();
    await p.waitForSelector('.site-switch-btn', { state: 'attached', timeout: 30000 });
    head[r] = await p.locator('.hero .site-switch-btn').isVisible();
  }
  console.log(JSON.stringify({ out, errs, head }));
  await b.close();
})();
"""


def test_the_open_site_menu_fits_the_phone_and_each_item_can_be_tapped(tmp_path):
    from test_search import _build, _toy

    node_root = _playwright()
    if not node_root:
        pytest.skip('needs Node and Playwright')
    index = _build(_toy(tmp_path))
    srv = tmp_path / 'srv'
    for site in ('toy', 'other'):
        shutil.copytree(index.parent, srv / site)
    (srv / 'sites.json').write_text(
        json.dumps({'sites': [{'id': s, 'label': f'{s} Explorer', 'listed': True} for s in ('toy', 'other')]})
    )
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(srv))
    httpd = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    try:
        script = tmp_path / 'switch.js'
        script.write_text(SWITCH)
        run = subprocess.run(
            ['node', str(script), f'http://127.0.0.1:{httpd.server_address[1]}'],
            capture_output=True,
            text=True,
            timeout=240,
            check=False,
            env={**__import__('os').environ, 'NODE_PATH': node_root},
        )
    finally:
        httpd.shutdown()
    assert run.returncode == 0, run.stderr[-1500:]
    got = json.loads(run.stdout.strip().splitlines()[-1])
    assert got['errs'] == []
    assert got['head'] == {'#overview': True, '#sites': True, '#method': True}
    menus = [o for o in got['out'] if 'inside' in o]
    assert menus
    for o in menus:
        assert o['inside'] and o['hit'] and all(o['hit']), o
        assert o['escaped'] and o['outside'], o
    assert [o['url'] for o in got['out'] if 'url' in o] and all(
        '/other/' in o['url'] and o['url'].endswith('#overview') for o in got['out'] if 'url' in o
    )


def test_the_switcher_menu_is_sized_from_the_smaller_of_the_window_and_the_visible_area():
    src = (Path(__file__).resolve().parents[1] / 'ptmcontext/web/assets/kit-switch.js').read_text()
    flat = ' '.join(src.split())
    assert 'Math.min( window.innerHeight, document.documentElement.clientHeight' in flat
    assert 'window.visualViewport?.height' in flat


def test_a_tile_whose_rows_carry_a_second_line_gets_a_wider_name_column_on_a_phone():
    css = (Path(__file__).resolve().parents[1] / 'ptmcontext/web/assets/kit.css').read_text()
    i = css.index('.tile:has(.fr-tag) .fr-row')
    assert '52%' in css[i : i + 200] and '@media (max-width: 700px)' in css[css.rindex('@media', 0, i) :]
