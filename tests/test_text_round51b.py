"""Round 51b: each thing said once, and no two parts of a page contradicting: the tiles of a selection too small to test are
left out, tile tags say what the tile does, a section's summary or a protein's line is not repeated, plurals agree at 1."""

import json
import shutil
import subprocess
from pathlib import Path

import pytest
import yaml

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / 'ptmcontext' / 'web' / 'assets'


def _js(name):
    return (ASSETS / name).read_text(encoding='utf-8')


def _highlights(site):
    d = yaml.safe_load((ROOT / 'sites' / f'{site}.yaml').read_text(encoding='utf-8'))
    out = []

    def walk(x):
        if isinstance(x, dict):
            if 'highlights' in x:
                out.extend(x['highlights'])
            for v in x.values():
                walk(v)
        elif isinstance(x, list):
            for v in x:
                walk(v)

    walk(d)
    return out


def test_too_few_to_test_leaves_the_tiles_out_not_a_not_tested_tile():
    src = _js('kit-interactions.js')
    assert "'Not tested'" not in src and 'needs ${K.sel.MIN.proteins}+' not in src
    assert 'h.rows?.length && selOn() && ready() && !testable()' in src
    assert 'Too few to compare: the tests need at least' in src  # the one line that stays


def test_no_tile_tag_says_not_tested_and_tags_name_what_they_test():
    for site in ('methylarginine', 'methyllysine', 'phospho', 'lysine'):
        tags = [h.get('tag', '') for h in _highlights(site)]
        assert not any('not tested' in t.lower() for t in tags), site
    hs = _highlights('methylarginine')
    rna = [h['tag'] for h in hs if h.get('rows') and h['tag'].startswith('RNA')]
    assert len(rna) == len(set(rna)) == 2
    counts = [h for h in hs if h.get('counts') and h.get('glyph') == 'structure']
    assert counts and counts[0]['tag'] == 'Experimental structures'


@pytest.mark.skipif(not shutil.which('node'), reason='needs Node')
def test_few_layout_says_a_summary_once_and_a_protein_line_once_per_protein():
    script = f"""
global.window = {{}}; global.document = {{ createElement: () => ({{}}), head: {{ appendChild: () => {{}} }} }};
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}})[c]);
const plain = h => String(h ?? '').replace(/<[^>]*>/g, ' ').replace(/\\s+/g, ' ').trim();
const K = {{ esc, plain, int: String, W: {{ marks: 'sites' }}, sel: {{ active: () => true, testable: () => true }},
  fold: (id, t, sum, body) => `<details id="${{id}}"><h3>${{t}}</h3><i>${{sum}}</i>${{body}}</details>` }};
eval(require('fs').readFileSync({json.dumps(str(ASSETS / 'kit-few.js'))}, 'utf8')); window.PTMC_MODULES.forEach(m => m(K));
const site = key => ({{ key, head: 'H' + key, facts: [{{ text: 'whole protein', to: 'w' }}],
  sections: [{{ id: 'n', title: 'Near', sum: 'Inside a region.', body: '<p>Inside a region.</p>' }},
             {{ id: 'w', title: 'Whole', sum: 'long', once: 'P1', body: '<p>whole line</p>' }}] }});
console.log(JSON.stringify(K.few.html({{ title: 'T', sites: [site('a'), site('b')] }})));"""
    h = json.loads(subprocess.run(['node', '-e', script], capture_output=True, text=True, check=True).stdout)
    assert h.count('<i></i>') == 2  # "Near": its summary equals its body, so the summary is empty
    assert h.count('whole line') == 1 and h.count('data-open-fold="few-a-w"') == 1
    assert 'few-b-w' not in h


def test_the_page_head_does_not_repeat_the_selections_name():  # the bar above it names the selection
    src = _js('kit-interactions.js')
    assert 'K.sel.describe()}' not in src.split('function selLine(')[1].split('function ')[0]


def test_counts_of_one_are_singular():
    mut = _js('kit-mutations.js')
    assert 'rows.length === 1 ? W.mark : W.marks' in mut
    assert 'Open ${n === 1 ?' in _js('kit-genelist.js')
    assert 'nVals === 1 && c.unit ? c.unit[0] : c.noun' in _js('kit-counts.js')
    ix = _js('kit-interactions.js')
    assert '.replace(W.marks, W.mark)' in ix and 'K.plural(list.length, W.mark, W.marks)' in ix


def test_the_pinned_sidebar_does_not_repeat_the_selection_bar_but_the_drawer_keeps_it():
    rail = _js('kit-rail.js')
    assert 'besidePage() ? \'\' : `<div class="rail-sel">' in rail  # the drawer covers the bar, so it keeps its copy
    assert "pinned() && matchMedia('(min-width: 1100px)').matches" in rail


def test_a_tile_quoting_the_same_tests_as_an_earlier_one_is_left_out_and_counts_are_said_once():
    src = _js('kit-interactions.js')
    assert 'function tileSig(pg, sec)' in src and 'seenTiles.get(sig) === s.id' in src
    assert 'tests differ · ' not in src  # the headline tile gives its q; the section tile says "n of m tests differ"


def test_identical_tiles_are_shown_once():
    src = _js('kit-interactions.js')
    assert 'function distinctTiles(b)' in src and src.count('distinctTiles(b)') >= 3
