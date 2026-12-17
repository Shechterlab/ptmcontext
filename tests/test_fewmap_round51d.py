"""The protein map cut to a site, as a download beside each site's header in the small-selection layout (kit-fewmap.js)."""

import json
import shutil
import subprocess
from pathlib import Path

import pytest

ASSETS = Path(__file__).resolve().parent.parent / 'ptmcontext' / 'web' / 'assets'
SCRIPT = f"""
global.window = {{}}; global.document = {{ createElement: () => ({{}}), head: {{ appendChild: () => {{}} }} }};
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}})[c]);
const M = {{ zoom: [5, 9], ctx: 'keep', off: new Set(['x']) }};
let seen = null, clicks = [];
const K = {{ esc, int: String, W: {{ marks: 'sites' }}, D: {{ proteins: [['Q1', 'G1', 'Gene one', 400, 3, 0]] }},
  sel: {{ active: () => true, testable: () => true, selectedPositions: () => [] }}, clicks,
  fold: () => '', exp: {{ menu: (k, a) => `<menu ${{k.join()}} data-${{a}}>` }}, loadProtein: () => 0,
  prot: {{ first: () => 2 }},
  map: {{ state: M, fileName: (k) => 'n-' + k + M.zoom, figure: (c) => (seen = {{ zoom: M.zoom, off: [...M.off], ctx: M.ctx === c, uni: c.uni }}) }},
  exportFigure: (kind, make, name) => {{ make(); }} }};
for (const f of ['kit-few.js', 'kit-fewmap.js']) {{ eval(require('fs').readFileSync({json.dumps(str(ASSETS))} + '/' + f, 'utf8')); }}
window.PTMC_MODULES.forEach(m => m(K));
const site = {{ key: '0-100', head: 'H', sections: [{{ id: 'a', title: 'T', sum: '', body: '<p>x</p>' }}] }};
const one = K.few.html({{ sites: [site] }}), two = K.few.html({{ sites: [site, site] }}), three = K.few.html({{ sites: [site, site, site] }});
const more = K.few.html({{ sites: [site], more: 2 }});
const h = clicks.find((c) => c[0] === '[data-fewmap]')[1];
global.alert = () => {{}};
const el = {{ dataset: {{ fewmap: 'svg' }}, closest: () => ({{ dataset: {{ fewmapSite: '0-100' }} }}) }};
Promise.resolve(h(el)).then(() => console.log(JSON.stringify({{ one, two, three, more, seen, after: {{ zoom: M.zoom, ctx: M.ctx, off: [...M.off] }} }})));
"""


@pytest.mark.skipif(not shutil.which('node'), reason='needs Node')
def test_offer_for_one_or_two_sites_only_and_the_map_window_is_set_then_put_back():
    out = json.loads(subprocess.run(['node', '-e', SCRIPT], capture_output=True, text=True, check=True).stdout)
    assert out['one'].count('data-fewmap-site="0-100"') == 1 and 'pdf,svg,png' in out['one']
    assert out['two'].count('data-fewmap-site') == 2
    assert 'data-fewmap-site' not in out['three'] and 'data-fewmap-site' not in out['more']
    assert out['seen']['zoom'] == [70, 130] and out['seen']['ctx']
    assert set(out['seen']['off']) == {'x', 'plddt', 'pdb'}  # rows read live on the protein page only are left out
    assert out['after'] == {'zoom': [5, 9], 'ctx': 'keep', 'off': ['x']}


def test_module_is_loaded_after_kit_few_and_draws_nothing_on_the_page():
    init = (ASSETS.parent / '__init__.py').read_text()
    assert init.index("'kit-few.js'") < init.index("'kit-fewmap.js'") < init.index("'kit-proteins.js'")
    src = (ASSETS / 'kit-fewmap.js').read_text()
    assert 'K.map.figure' in src and 'new Map' not in src and 'fetch(' not in src
