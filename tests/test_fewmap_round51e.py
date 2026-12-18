"""The site's map download: its window widens to a domain or region, and the credit lists the sources the figure draws."""

import json
import shutil
import subprocess
from pathlib import Path

import pytest

ASSETS = Path(__file__).resolve().parent.parent / 'ptmcontext' / 'web' / 'assets'
SCRIPT = f"""
global.window = {{}}; global.document = {{ createElement: () => ({{}}), head: {{ appendChild: () => {{}} }} }};
const esc = s => String(s ?? '');
const M = {{ zoom: null, ctx: null, off: new Set() }};
let seen = [];
const ext = [[250, 330], [200, 400], [290, 296]];
const K = {{ esc, D: {{ proteins: [['Q1', 'G1', 'Gene one', 500, 3, 0]] }}, sel: {{ active: () => false }}, clicks: [],
  fold: () => '', exp: {{ menu: () => '' }}, loadProtein: () => 0, prot: {{ first: () => 1 }},
  map: {{ state: M, extents: () => ext, fileName: () => 'n', figure: () => (seen.push(M.zoom.slice()), '') }},
  exportFigure: (k, make) => make() }};
for (const f of ['kit-few.js', 'kit-fewmap.js']) eval(require('fs').readFileSync({json.dumps(str(ASSETS))} + '/' + f, 'utf8'));
window.PTMC_MODULES.forEach(m => m(K));
const h = K.clicks.find((c) => c[0] === '[data-fewmap]')[1];
global.alert = () => {{}};
const run = async (pos) => h({{ dataset: {{ fewmap: 'svg' }}, closest: () => ({{ dataset: {{ fewmapSite: '0-' + pos }} }}) }});
(async () => {{ await run(293); await run(100); await run(10); console.log(JSON.stringify(seen)); }})();
"""


@pytest.mark.skipif(not shutil.which('node'), reason='needs Node')
def test_window_widens_to_a_domain_or_region_within_120_residues():
    out = json.loads(subprocess.run(['node', '-e', SCRIPT], capture_output=True, text=True, check=True).stdout)
    # 293: 263-323 widened to 250-330 (81 aa); 200-400 would be too long; 290-296 is inside already
    assert out[0] == [250, 330]
    assert out[1] == [70, 130]  # no extent holds residue 100: site +/- 30
    assert out[2] == [1, 40]  # the start of the chain


def test_credit_lines_take_the_words_a_figure_draws():
    kit = (ASSETS / 'kit.js').read_text()
    assert 'function creditLines(words)' in kit and 'usedReferences' in kit
    assert "r.type === 'dataset'" in kit
    mp = (ASSETS / 'kit-map.js').read_text()
    assert 'K.creditStrip(Pd, y, FW, 10.2, 14.5, words)' in mp
    assert 'if (waveDrawn) key(' in mp and 'extents,' in mp
