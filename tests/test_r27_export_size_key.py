"""The network export's size key keeps inside the frame and draws the circles of the figure (kit-network.js, the key function run
in Node on its own); the Interactions page gives a roll of one group of the same name no second heading (kit-interactions.js)."""

from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path

ASSETS = Path(__file__).resolve().parents[1] / 'ptmcontext' / 'web' / 'assets'


def _key(rk: float, maxw: float, size: str = 'per', text_w: float = 300):
    src = (ASSETS / 'kit-network.js').read_text()
    fn = src[src.index('  function exportSizeKey') : src.index('  function exportLinkKey')]
    script = f"""
const UI = {{ size: {json.dumps(size)} }}, W = {{ marks: 'marks', residues: 'residues' }}, SZ = {{ unit: 1 }};
const K = {{ netlayout: {{ radius: (v, k) => k * Math.min(14, 2.2 * Math.sqrt(Math.max(v, 0))) }} }};
const sizeKeyOf = () => {{
  const per = UI.size !== 'sites', vals = per ? ['5', '25', '100'] : ['1', '10', '40+'], lead = per ? 'marks per 100 residues' : 'marks';
  return {{ units: per ? [5, 25, 100].map((d) => SZ.unit * d) : [1, 10, 40], vals, lead, label: lead + ': ' + vals.join(' \\u00b7 ') }};
}};
{fn}
const items = [];
exportSizeKey((w, draw, label, tall) => items.push({{ w, draw, label, tall }}), {{ muted: '#000' }}, {rk}, {maxw}, () => {text_w});
console.log(JSON.stringify(items));"""
    return json.loads(subprocess.run(['node', '-e', script], capture_output=True, text=True, check=True).stdout)


def _radii(items):
    return [float(r) for r in re.findall(r' r="([\d.]+)"', ''.join(i['draw'] for i in items))]


def test_circles_that_fit_are_drawn_at_the_figure_scale_with_all_values():
    items = _key(1.0, 912)
    assert len(_radii(items)) == 3 and items[0]['w'] <= 912
    assert '5 · 25 · 100' in items[0]['label']
    assert abs(_radii(items)[2] - 14.0) < 0.06  # the figure's own circle, unscaled


def test_a_wide_scale_never_runs_outside_the_frame_and_names_only_the_circles_drawn():
    items = _key(26.8, 912)  # the zoom of a small network: a 100 circle alone is 750 px
    r = _radii(items)
    assert 0 < len(r) < 3
    assert sum(2 * x + 4 for x in r) <= 912
    assert items[-1]['label'].endswith('5 \u00b7 25 (area follows the number)')
    assert r[0] == min(r)  # smallest first, not shrunk: radius of 5 per 100 at this scale


def test_no_circle_fits_leaves_the_words_without_circles():
    items = _key(500.0, 912)
    assert _radii(items) == [] and items[0]['w'] == 0


def test_words_too_wide_for_the_row_go_under_the_circles():
    items = _key(1.0, 400, text_w=900)
    assert len(items) == 2 and items[0]['label'] == '' and items[1]['label'] and items[1]['w'] == 0


def test_sites_key_names_the_values_drawn():
    items = _key(30.0, 912, size='sites')
    assert '40+' not in items[-1]['label'] and items[-1]['label'].startswith('marks: 1')


def test_roll_of_one_group_with_the_same_label_has_no_heading():
    src = (ASSETS / 'kit-interactions.js').read_text()
    head = src[src.index('const rollHead =') : src.index('const inner = groupsOf')]
    assert 'inRoll.length === 1' in head and '.toLowerCase()' in head
    assert 'class="ix-roll"' in head  # a roll with several groups, or another name, keeps it
