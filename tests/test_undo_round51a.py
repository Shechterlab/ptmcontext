"""Round 51a, undo and links: every change to the selection raises the Undo toast; Undo goes back one history entry when the
previous entry is the state it restores, else writes the whole address; Clear all keeps the page; open sections the page no
longer has leave the address; a link's unknown filter keys and values are left out and said; one Copy link; the Saved menu
after Clear all. A toy site, in a browser where one is available."""

from __future__ import annotations

import functools
import http.server
import json
import subprocess
import threading
from pathlib import Path

import pytest
from test_controls import _playwright
from test_search import _build, _toy

ASSETS = Path(__file__).resolve().parents[1] / 'ptmcontext' / 'web' / 'assets'

SCRIPT = r"""
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), out = { errs: [] };
  const p = await b.newPage({ viewport: { width: 1500, height: 900 } });
  p.on('pageerror', (e) => out.errs.push(e.message));
  const U = process.argv[2] + '/index.html';
  const st = () => p.evaluate(() => {
    const t = document.getElementById('ptmc-toast');
    return { h: location.hash, n: history.length, toast: t && !t.hidden ? t.textContent : null, act: !!(t && !t.hidden && t.querySelector('[data-toast-act]')),
      q: document.getElementById('q').value, saved: document.querySelectorAll('#scope .saved-dd').length,
      share: document.querySelectorAll('#scope [data-sel-share]').length, copy: document.querySelectorAll('#scope [data-sel-copy]').length };
  });
  const wait = (ms) => p.waitForTimeout(ms);
  const go = async (h) => { await p.goto(U + h); await p.waitForSelector('#tabs a.tab', { state: 'attached', timeout: 20000 }); await wait(2500); };
  // a chip x: toast; Undo goes back (no new entry); Forward returns
  await go('#sites?q=ONE&f=r:go~experimental&open=nothere');
  out.load = await st();
  await p.click('[data-sel-clear="r:go"]'); await wait(300);
  out.chip = await st();
  await p.click('[data-toast-act]'); await wait(500);
  out.undo = await st();
  // a change that is not the previous entry: Undo writes the whole address
  await p.click('[data-sel-clear="r:go"]'); await wait(200);
  await p.click('[data-sel-clear-q]'); await wait(200);
  await p.click('[data-toast-act]'); await wait(500);
  out.undo2 = await st();
  // Clear all stays on the page; Undo restores it
  await go('#sites?q=ONE&f=r:go~experimental');
  await p.click('[data-sel-clear-all]'); await wait(400);
  out.clear = await st();
  await p.click('[data-toast-act]'); await wait(500);
  out.clearUndo = await st();
  // a link with a filter or a value the site does not have
  await go('#sites?f=r:nonexistent~x;r:go~Nuclues');
  out.bad = await st();
  // the saved menu stays after Clear all
  await go('#sites?q=ONE');
  await p.click('[data-sel-save]'); await p.fill('#sel-save-name', 'One'); await p.keyboard.press('Enter'); await wait(500);
  await p.click('[data-sel-clear-all]'); await wait(400);
  out.savedAfterClear = await st();
  console.log(JSON.stringify(out));
  await b.close();
})();
"""


@pytest.fixture(scope='module')
def browsed(tmp_path_factory):
    node_root = _playwright()
    if not node_root:
        pytest.skip('needs Node and Playwright')
    tmp = tmp_path_factory.mktemp('r51a')
    index = _build(_toy(tmp))
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(index.parent))
    httpd = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    try:
        (tmp / 'run.js').write_text(SCRIPT)
        run = subprocess.run(
            ['node', str(tmp / 'run.js'), f'http://127.0.0.1:{httpd.server_address[1]}'],
            capture_output=True,
            text=True,
            timeout=240,
            env={**__import__('os').environ, 'NODE_PATH': node_root},
        )
    finally:
        httpd.shutdown()
    assert run.returncode == 0, run.stderr[-1500:]
    return json.loads(run.stdout.strip().splitlines()[-1])


def test_open_sections_the_page_does_not_have_leave_the_address(browsed):
    assert browsed['errs'] == []
    assert browsed['load']['h'] == '#sites?q=ONE&f=r:go~experimental'


def test_removing_a_filter_chip_raises_undo_which_goes_back_without_a_new_entry(browsed):
    chip, undo, load = browsed['chip'], browsed['undo'], browsed['load']
    assert chip['toast'] == 'Filter removed.Undo' and chip['act'] and chip['h'] == '#sites?q=ONE'
    assert undo['h'] == load['h'] and undo['n'] == chip['n']


def test_undo_after_other_steps_restores_the_whole_address(browsed):
    assert browsed['undo2']['h'] == '#sites?q=ONE'


def test_clear_all_keeps_the_page_and_undo_restores_the_selection(browsed):
    assert browsed['clear']['h'] == '#sites' and browsed['clear']['toast'] == 'Selection cleared.Undo'
    assert browsed['clearUndo']['h'] == '#sites?q=ONE&f=r:go~experimental'
    assert browsed['clearUndo']['n'] == browsed['clear']['n']


def test_a_link_with_filters_the_site_does_not_have_drops_them_and_says_so(browsed):
    bad = browsed['bad']
    assert bad['h'] == '#sites'
    assert bad['toast'] == 'Not available, left out: r:nonexistent, r:go~Nuclues' and not bad['act']


def test_one_copy_link_and_the_saved_menu_after_clear_all(browsed):
    assert browsed['load']['share'] == 1 and browsed['load']['copy'] == 0
    assert browsed['savedAfterClear']['saved'] == 1


def test_the_sources_say_what_the_brief_asks():
    kit = (ASSETS / 'kit.js').read_text()
    rail = (ASSETS / 'kit-rail.js').read_text()
    assert 'ptmcFrom' in kit and 'history.back()' in kit and 'hashNow' in kit
    assert (
        "K.undoable?.('Filter removed.')" in rail
        and "'Filters cleared.'" in rail
        and "'Saved selection deleted.'" in rail
    )
    assert 'data-sel-copy' not in rail
