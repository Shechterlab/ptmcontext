"""The Interactions page of a selection of several proteins (kit-interactions.js, run in Node): which sections get a tile and
which are only named under them, which table a tile of two counts, which sets a tile names, and the protein pills."""

import json
import re
import shutil

import pytest
from node_harness import ASSETS, run_modules

pytestmark = pytest.mark.skipif(not shutil.which('node'), reason='needs Node')


def _page(sections):
    return [
        {
            'id': 'interactions',
            'tab': 'Interactions',
            'title': 'T',
            'groups': [{'name': 'G', 'open': True, 'sections': sections}],
        }
    ]


def _hub(sections, proteins=(0, 1), n_proteins=20, tables=None, sets=None):
    """The page's HTML for a selection of `proteins` (indices), each with one selected site. `tables` maps a table's name to
    the proteins its rows are about; `sets` maps a protein set to the number of selected proteins in it."""
    tables, sets = tables or {}, sets or {}
    fisher = {'a': 1, 'b': 1, 'c': 1, 'd': 1, 'or': 1, 'p': 1}
    data = {
        'site': {'id': 'x'},
        'proteins': [[f'P{i}', f'G{i}', f'Protein {i}'] for i in range(n_proteins)],
        'counts': {'proteins': n_proteins},
        'run': {},
        'analyses': [{'id': 'q', 'kind': 'residues', 'title': 'Q'}, {'id': 's', 'kind': 'protein_sets', 'title': 'S'}],
        'rows': [{'analysis': 'q', 'category': 'c', 'method': 'mantel_haenszel', 'q': 0.01, 'eff': 2, **fisher}]
        + [
            {'analysis': 's', 'category': c, 'label': f'Set {c}', 'method': 'enricher', 'q': 0.01, **fisher}
            for c in sets
        ],
        'page_tables': {
            k: {'n': len(v), 'key': 'protein', 'columns': [{'name': 'v', 'label': 'V'}]} for k, v in tables.items()
        },
        'pages': _page(sections),
    }
    inline = {
        k: {'key': 'protein', 'columns': [{'name': 'v', 'label': 'V'}], 'rows': [[i, 'x'] for i in v]}
        for k, v in tables.items()
    }
    mine = {
        'q': [{'category': 'c', 'q': None, 'a': 0, 'b': 0, 'c': 0, 'd': 0}],
        's': [{'category': c, 'a': a, 'b': 1, 'c': 1, 'd': 1, 'q': 0.5} for c, a in sets.items()],
    }
    setup = f"""
const DATA = {json.dumps(data)}, MINE = {json.dumps(mine)}, PICK = {json.dumps(list(proteins))};
document.getElementById = id => (id === 'page-table-data' ? {{ textContent: {json.dumps(json.dumps(inline))} }} : null);
const sd = {{ marks: PICK.map(i => [i, 1, [], []]), attribute_names: [], attributes: {{}} }};
const K = {{ D: DATA, W: {{ mark: 'site', marks: 'sites', marked: 'marked', residue: 'residue', residues: 'residues' }},
  A: Object.fromEntries(DATA.analyses.map(a => [a.id, a])), S: {{ view: 'interactions', q: 'x' }}, esc, int: String, cap: t => t,
  fxn: String, fq: String, PADJ: 0.05, clicks: [], tips: [], tabs: [], views: {{}}, sections: {{}}, paramsIn: [],
  link: (v, a) => '#' + v + (a ? '/' + a : ''), exp: {{ pageMenu: () => '' }}, fold: (id, t, sum, body) => `<section>${{body}}</section>`,
  gloss: t => t, loading: t => t,
  byprot: {{ on: () => false, html: () => '', countLine: () => 'counts' }},
  sel: {{ active: () => true, testable: () => true, data: () => sd, MIN: {{ proteins: 2, marks: 2 }},
    compute: () => ({{ key: 'k', marks: PICK.map((_, i) => i), proteins: new Set(PICK) }}),
    rows: id => MINE[id], selectedCountByProtein: () => Object.fromEntries(PICK.map(i => [i, 1])) }} }};
"""
    return run_modules(
        [ASSETS / 'kit-interactions.js'], setup, "console.log(JSON.stringify(K.views.interactions.render('')));"
    )


def _tiles(html):
    return {
        m[0]: m[1] for m in re.findall(r'data-ix-tile="#interactions/(\w+)".*?</header>(.*?)</article>', html, re.S)
    }


def _named(html, words):
    found = re.search(rf'<p class="small muted ix-none">{words}: (.*?)</p>', html)
    assert html.count(f'{words}:') <= 1
    return re.findall(r'href="#interactions/(\w+)"', found.group(1)) if found else []


def _table(name, title=None):
    return {'kind': 'table', 'table': name, **({'title': title} if title else {})}


def test_a_section_with_no_test_or_no_record_is_named_once_and_has_no_tile():
    html = _hub(
        [
            {
                'id': 'untested',
                'title': 'Untested',
                'blocks': [{'kind': 'forest', 'rows': [{'analysis': 'q', 'category': 'c'}]}],
            },
            {'id': 'empty', 'title': 'Empty', 'blocks': [_table('e')]},
            {'id': 'full', 'title': 'Full', 'blocks': [_table('f')]},
        ],
        tables={'e': [19], 'f': [0, 1]},
    )
    assert list(_tiles(html)) == ['full']
    assert _named(html, 'Not tested on this selection') == ['untested']
    assert _named(html, 'No records for this selection') == ['empty']


def test_a_tile_of_two_tables_counts_the_first_one_with_rows_for_the_selection():
    html = _hub(
        [{'id': 'two', 'title': 'Two', 'blocks': [_table('e', 'First'), _table('f', 'Second'), _table('g', 'Third')]}],
        tables={'e': [19], 'f': [0, 1], 'g': [0]},
    )
    tile = _tiles(html)['two']
    assert '<b>2</b>' in tile and 'Second' in tile and 'Third' not in tile
    assert _named(html, 'No records for this selection') == []


def test_a_tile_of_sets_names_only_sets_that_hold_selected_proteins():
    section = [{'id': 'sets', 'title': 'Sets', 'blocks': [{'kind': 'sets', 'analysis': 's'}]}]
    tile = _tiles(_hub(section, sets={'none': 0, 'two': 2}))['sets']
    assert 'Set two' in tile and 'Set none' not in tile
    html = _hub(section, sets={'none': 0, 'other': 0})
    assert _tiles(html) == {} and _named(html, 'No records for this selection') == ['sets']


@pytest.mark.parametrize('n, named, more', [(13, 13, 0), (15, 15, 0), (16, 12, 4)])
def test_protein_pills_name_up_to_fifteen_proteins_then_twelve_and_a_more_link(n, named, more):
    html = _hub([{'id': 'full', 'title': 'Full', 'blocks': [_table('f')]}], proteins=range(n), tables={'f': [0]})
    pills = re.search(r'<div class="ppills">(.*?)</div>', html, re.S).group(1)
    assert len(re.findall(r'href="#protein[^"]*">G\d+', pills)) == named
    assert re.findall(r'>\+(\d+) more<', pills) == ([str(more)] if more else [])


def test_a_grouped_tables_download_holds_that_groups_rows_under_its_heading():
    columns = [{'name': 'kind', 'label': 'Kind', 'values': {'a': 'Alpha', 'b': 'Beta'}}, {'name': 'v', 'label': 'V'}]
    block = {'kind': 'table', 'table': 't', 'title': 'All kinds', 'group_by': 'kind'}
    section = {'id': 's', 'title': 'S', 'blocks': [block]}
    page = {'id': 'interactions', 'tab': 'Interactions', 'title': 'T', 'groups': [{'name': 'G', 'sections': [section]}]}
    data = {
        'site': {'id': 'x'},
        'proteins': [['P0', 'G0'], ['P1', 'G1'], ['P2', 'G2']],
        'run': {},
        'analyses': [],
        'rows': [],
        'page_tables': {'t': {'n': 3, 'key': 'protein', 'columns': columns}},
        'pages': [page],
    }
    rows = [[0, 'a', 'first'], [1, 'b', 'second'], [2, 'a', 'third']]
    inline = {'t': {'key': 'protein', 'columns': columns, 'rows': rows}}
    setup = f"""
document.getElementById = id => (id === 'page-table-data' ? {{ textContent: {json.dumps(json.dumps(inline))} }} : null);
const K = {{ D: {json.dumps(data)}, W: {{ mark: 'site', marks: 'sites' }}, A: {{}}, S: {{ view: 'interactions' }}, esc, int: String,
  cap: t => t, clicks: [], tips: [], tabs: [], views: {{}}, sections: {{}}, paramsIn: [], link: v => '#' + v,
  preamble: title => '# ' + title + String.fromCharCode(10) }};
"""
    body = """
const table = group => ({ dataset: group == null ? {} : { ixGroup: group }, closest: () => ({ dataset: { ixOpen: 'interactions.s.0' } }) });
console.log(JSON.stringify([K.tableData.questionTable(table('a')), K.tableData.questionTable(table(null))]));"""
    one, whole = run_modules([ASSETS / 'kit-interactions.js'], setup, body)

    def last_cells(text):
        return [x.split('\t')[-1] for x in text.splitlines()[2:]]

    assert one.splitlines()[0] == '# Interactions: Alpha' and last_cells(one) == ['first', 'third']
    assert whole.splitlines()[0] == '# Interactions: All kinds' and last_cells(whole) == ['first', 'second', 'third']
