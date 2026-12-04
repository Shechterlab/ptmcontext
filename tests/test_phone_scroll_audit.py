"""tools/audit/phone_scroll.js: the plan runs it on the four sites and the offender-finding logic names the element that makes a
page wider than the screen (a toy page; skipped without Node and Playwright)."""

import json
import os
import shutil
import subprocess
from pathlib import Path

import pytest
from test_controls import _playwright

REPO = Path(__file__).resolve().parents[1]
SCRIPT = REPO / 'tools' / 'audit' / 'phone_scroll.js'
PROBES = json.loads((REPO / 'tools' / 'audit' / 'consistency_probes.json').read_text())['explorers']
needs_node = pytest.mark.skipif(not shutil.which('node'), reason='needs Node')


def test_the_audited_sites_are_the_ones_the_plan_runs():
    plan = json.loads(
        subprocess.run(
            ['python3', str(REPO / 'tools' / 'ci_plan.py')], capture_output=True, text=True, check=True
        ).stdout
    )
    sites = [m['site'] for m in plan['phone_scroll_matrix']['include']]
    assert set(sites) == {'methylarginine', 'methyllysine', 'phospho', 'lysine'}
    assert set(sites) <= set(PROBES)


def test_the_script_and_the_job_agree_on_the_widths_and_the_exit_codes():
    text = SCRIPT.read_text()
    assert "'360,390,430'" in text
    assert 'process.exit(2)' in text and 'unreadable.length ? 2 : failures.length ? 1 : 0' in text


TOY = """<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<body style="margin:0"><div id="view">
<div class="has-x" style="overflow-x:auto"><table style="width:900px"><tr><td>inside a scroll container</td></tr></table></div>
<div style="overflow-x:hidden"><p style="width:900px">clipped</p></div>
<div style="position:fixed;left:0;width:900px;height:2px"></div>
<section class="card"><div class="row"><span class="chip wide" style="display:inline-block;width:500px">An unbroken chip that is too wide</span></div></section>
</div></body>"""

CHECK = r"""
const { chromium } = require('playwright');
const { findOffender, measure, line } = require(process.argv[2]);
(async () => {
  const b = await chromium.launch(), out = {};
  for (const w of [360, 390]) {
    const p = await b.newPage({ viewport: { width: w, height: 800 } });
    await p.goto('file://' + process.argv[3]);
    out[w] = { ...(await p.evaluate(measure)), offender: await p.evaluate(findOffender) };
    if (w === 360) out.line = line({ explorer: 'toy', width: w, route: '#r', ...out[w], offender: out[w].offender.desc + ', "' + out[w].offender.text + '"' });
    await p.close();
  }
  console.log(JSON.stringify(out));
  await b.close();
})();
"""


@needs_node
def test_the_offender_is_the_deepest_element_outside_scroll_containers(tmp_path):
    node_root = _playwright()
    if not node_root:
        pytest.skip('needs Node and Playwright')
    page = tmp_path / 'toy.html'
    page.write_text(TOY)
    script = tmp_path / 'check.js'
    script.write_text(CHECK)
    run = subprocess.run(
        ['node', str(script), str(SCRIPT), str(page)],
        capture_output=True,
        text=True,
        timeout=120,
        check=False,
        env={**os.environ, 'NODE_PATH': node_root},
    )
    assert run.returncode == 0, run.stderr[-1500:]
    out = json.loads(run.stdout.strip().splitlines()[-1])
    for w in ('360', '390'):
        assert out[w]['scrollWidth'] > out[w]['clientWidth']
        assert out[w]['offender']['desc'] == 'span.chip.wide'
        assert out[w]['offender']['text'] == 'An unbroken chip that is too wide'
    assert out['line'] == 'SCROLL toy | 360 | #r | 500/360 | span.chip.wide, "An unbroken chip that is too wide"'


@needs_node
def test_without_a_url_or_an_explorer_the_script_exits_2():
    run = subprocess.run(['node', str(SCRIPT)], capture_output=True, text=True)
    assert run.returncode == 2 and 'usage' in run.stderr


def test_the_widths_run_one_after_another_unless_asked_and_progress_is_printed():
    text = SCRIPT.read_text()
    assert "args.includes('--parallel')" in text
    assert 'for (const w of widths) await runBrowser(w)' in text  # the default
    assert 'progress.done % 20 === 0' in text and 'progress: ' in text
    assert 'await ctx.close()' in text and 'await browser.close()' in text


TOY_SITE = """<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<body style="margin:0"><nav id="tabs"><a class="tab" href="#overview">Overview</a><a class="tab" href="#sites">Sites</a></nav>
<div id="view"></div><script>
function draw() {
  document.querySelector('#view').innerHTML = '<p>' + location.hash + ' a page with enough text to count as drawn</p>' +
    '<details><summary>Fold</summary><div style="width:' + (location.hash.startsWith('#sites') ? 600 : 100) + 'px">inside</div></details>' +
    '<a href="#zz/d1">Details</a>' +
    '<button onclick="this.insertAdjacentHTML(\\'afterend\\', \\'<ul><li>row</li></ul>\\')">Show all</button>';
}
addEventListener('hashchange', draw); draw();
</script></body>"""


@needs_node
def test_a_toy_site_is_read_width_by_width_with_progress_and_the_wide_page_fails(tmp_path):
    node_root = _playwright()
    if not node_root:
        pytest.skip('needs Node and Playwright')
    (tmp_path / 'index.html').write_text(TOY_SITE)
    probes = tmp_path / 'probes.json'
    probes.write_text(json.dumps({'explorers': {'toy': {'probes': [{'acc': 'P1', 'gene': 'G', 'site': 'K1'}]}}}))
    server = subprocess.Popen(
        ['python3', '-m', 'http.server', '8873', '--bind', '127.0.0.1', '--directory', str(tmp_path)],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        run = subprocess.run(
            ['node', str(SCRIPT), 'http://127.0.0.1:8873/index.html', '--explorer', 'toy', '--probes', str(probes)]
            + ['--widths', '360,390', '--verbose', '--out', str(tmp_path / 'r.json')],
            capture_output=True,
            text=True,
            timeout=300,
            check=False,
            env={**os.environ, 'NODE_PATH': node_root},
        )
    finally:
        server.terminate()
    assert run.returncode == 1, run.stderr[-1500:]
    report = json.loads((tmp_path / 'r.json').read_text())
    assert not report['unreadable'] and report['pages'] > 0
    assert '360 #zz/d1 ' in run.stderr and '390 #zz/d1 ' in run.stderr  # the Details links are read too
    assert {f['route'].split('?')[0] for f in report['failures']} == {'#sites'}
    assert {f['width'] for f in report['failures']} == {360, 390}
    assert 'progress: toy 360 px,' in run.stderr and 'progress: toy 390 px,' in run.stderr
    # one width after the other: all of 360's progress lines come before the first of 390's
    lines = [ln for ln in run.stderr.splitlines() if ln.startswith('progress:')]
    widths = [ln.split()[2] for ln in lines]
    assert widths == sorted(widths)
