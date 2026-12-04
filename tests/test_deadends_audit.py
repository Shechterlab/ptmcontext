"""tools/audit/deadends.js: the crawler's documented checks are in the script, and a toy site with a tab that drops the selection, a
header chip that carries it and a count that is not at its target is read and fails (skipped without Node and Playwright)."""

import json
import os
import shutil
import subprocess
from pathlib import Path

import pytest
from test_controls import _playwright

SCRIPT = Path(__file__).resolve().parents[1] / 'tools' / 'audit' / 'deadends.js'
needs_node = pytest.mark.skipif(not shutil.which('node'), reason='needs Node')


def test_the_script_names_its_checks_waits_and_exit_codes():
    text = SCRIPT.read_text()
    assert 'process.exit(issues.length ? 1 : 0)' in text and 'process.exit(2)' in text
    assert "opt('wait', /phospho|lysine/i.test(ROOT) ? 6000 : 3000)" in text  # the slower explorers wait longer
    assert '#scope a[href^="#"]' in text  # the selection chips lie outside #view
    for check in ('lands', 'context', 'item', 'count', 'empty', 'chip', 'more', 'names', 'back', 'copy'):
        assert f"check: '{check}'" in text, check
    assert 'node tools/audit/deadends.js' in text and '--wait' in text


TOY_SITE = """<!doctype html><meta charset="utf-8"><body>
<div id="hero-stats"><a href="#sites?q=P1">12 sites</a></div><nav id="tabs"><a href="#sites">Sites</a></nav>
<div id="view"></div><script>
function draw() {
  const h = location.hash;
  document.querySelector('#view').innerHTML = '<p>' + h + ' a page with enough text to count as drawn here</p>' +
    (h.startsWith('#protein') ? '<a href="#sites">Sites</a> <a href="#proteins?q=P1">Proteins P1</a>' : '');
}
addEventListener('hashchange', draw); draw();
</script></body>"""


@needs_node
def test_a_toy_site_reports_a_dropped_selection_and_a_chip_that_carries_it(tmp_path):
    node_root = _playwright()
    if not node_root:
        pytest.skip('needs Node and Playwright')
    (tmp_path / 'index.html').write_text(TOY_SITE)
    server = subprocess.Popen(
        ['python3', '-m', 'http.server', '8874', '--bind', '127.0.0.1', '--directory', str(tmp_path)],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        run = subprocess.run(
            ['node', str(SCRIPT), 'http://127.0.0.1:8874/', '--start', '#protein/G1/P1', '--wait', '300']
            + ['--max-targets', '5', '--out', str(tmp_path / 'r.json')],
            capture_output=True,
            text=True,
            timeout=300,
            check=False,
            env={**os.environ, 'NODE_PATH': node_root},
        )
    finally:
        server.terminate()
    assert run.returncode == 1, run.stderr[-1500:]
    issues = json.loads((tmp_path / 'r.json').read_text())['issues']
    found = {(i['check'], i['href']) for i in issues}
    assert ('context', '#sites') in found  # the link in the page drops the protein
    assert ('chip', '#sites?q=P1') in found  # the header's whole-dataset number carries it
    assert all(i['href'] != '#proteins?q=P1' or i['check'] != 'context' for i in issues)
