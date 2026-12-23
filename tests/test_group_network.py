"""The Network page of a selection of several proteins (kit-network.js, run in Node): the counts line names the selected
proteins that have no link, no answer sentence repeats it, and the Clusters choice stops at one cluster per three proteins."""

import json
import re
import shutil

import pytest
from node_harness import ASSETS, run_modules

pytestmark = pytest.mark.skipif(not shutil.which('node'), reason='needs Node')

STATS = ASSETS.parents[2] / 'packages' / 'ptmstats' / 'ptmstats' / 'ptmstats.js'


def _page(n, edges, selected):
    """The page's HTML for `n` proteins joined by `edges` (pairs of indices) of which `selected` are selected."""
    full = {
        'sources': [{'kind': 'pairs', 'id': 'p'}],
        'acc': [f'P{i:02d}' for i in range(n)],
        'gene': [f'G{i:02d}' for i in range(n)],
        'sites': [1] * n,
        'edges': [x for a, b in edges for x in (a, b, 1, 900)],
        'terms': [],
        'ann': [[] for _ in range(n)],
    }
    network = {
        'options': {
            'min_score': 700,
            'top': 100,
            'min_cluster': 3,
            'steps': [700],
            'cluster_range': [4, 16, 1],
            'resolution': 1,
            'min_overlap': 2,
            'min_term': 2,
            'max_fraction': 0.5,
            'min_coverage': 0.5,
            'weak_p': 0.05,
            'background': 'site',
        },
        'sources': [{'kind': 'pairs', 'id': 'p', 'label': 'Links', 'family': 'Links'}],
        'labels': [{'label': 'Terms'}],
        'files': {'full': 'full.json', 'view': 'view.json'},
        'controls': ['clusters'],
    }
    data = {'site': {'id': 'x'}, 'proteins': [[f'P{i:02d}', f'G{i:02d}'] for i in range(n)], 'network': network}
    setup = f"""
const FULL = {json.dumps(full)}, PICK = {json.dumps(list(selected))};
global.fetch = () => Promise.resolve({{ ok: true, json: () => Promise.resolve(FULL) }});
const K = {{ D: {json.dumps(data)}, W: {{ mark: 'site', marks: 'sites', marked: 'marked' }}, S: {{ view: 'network', q: 'x' }}, esc,
  int: String, cap: t => t, fq: String, fxn: String, clicks: [], tips: [], tabs: [], views: {{}}, sections: {{}}, paramsIn: [], paramsOut: [],
  afterRender: [], render: noop, writeHash: noop, link: v => '#' + v, loading: t => t, fold: () => '', expBar: () => '',
  exp: {{}}, ACT: {{}}, tw: t => t.length * 6, wrap: t => [t], accent: () => '#336699',
  sel: {{ active: () => true, data: () => ({{}}), describe: () => 'sel', nProteins: () => PICK.length,
    protSelected: a => PICK.includes(Number(a.slice(1))), proteinIds: () => PICK }} }};
"""
    return run_modules(
        [STATS, ASSETS / 'kit-netcore.js', ASSETS / 'kit-netlayout.js', ASSETS / 'kit-network.js'],
        setup,
        'K.views.network.render(); await new Promise(r => setTimeout(r, 20)); console.log(JSON.stringify(K.views.network.render()));',
    )


def test_the_counts_line_names_the_selected_proteins_with_no_link_and_no_answer_repeats_it():
    html = _page(6, [(0, 1), (4, 5)], selected=[0, 1, 2, 3])
    assert '2 of the 4 selected proteins are linked' in html
    assert re.findall(r'\(not linked: ([^)]*)\)', html)[0] == 'G02, G03'
    assert 'class="nw-answer"' not in html


@pytest.mark.parametrize('n, offered', [(12, [4]), (20, [4, 5, 6]), (60, list(range(4, 17)))])
def test_the_clusters_choice_stops_at_one_cluster_per_three_proteins_drawn(n, offered):
    ring = [(i, (i + 1) % n) for i in range(n)]
    html = _page(n, ring, selected=range(n))
    menu = re.search(r'<select data-nw="clusters".*?</select>', html, re.S).group(0)
    assert [int(v) for v in re.findall(r'value="(\d+)"', menu)] == offered
