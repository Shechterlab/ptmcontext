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
