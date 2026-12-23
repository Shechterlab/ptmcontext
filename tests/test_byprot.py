"""A selection of several proteins, by protein (kit-byprot.js, run in Node): one row per protein with the number of its selected
sites that have each kind of evidence, from the page's table or a question's classes, and the settings that name the columns."""

import json
import shutil
import subprocess
from pathlib import Path

import pytest

from ptmcontext import site as S
from ptmcontext.web import MODULES

REPO = Path(__file__).resolve().parent.parent
ASSETS = REPO / 'ptmcontext' / 'web' / 'assets'
EXPLORERS = ['methylarginine', 'phospho', 'methyllysine', 'lysine']


def _run(body: str) -> dict:
    if not shutil.which('node'):
        pytest.skip('node is not installed')
    script = f"""
global.window = {{}};
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}})[c]);
let marks = [0, 1, 2, 3], active = true;
const data = {{ attribute_names: ['evidence'], attributes: {{ evidence: ['x', 'hidden'] }}, analyses: ['q'], classes: {{ q: ['yes', 'no'] }}, counted: {{ q: {{ skip: [3] }} }},
  marks: [[0, 10, [[0]], [[0, 1]]], [0, 20, [[1]], [[1]]], [1, 5, [[0]], []], [2, 7, [[]], [[0]]], [2, 9, [[0]], [[1]]]] }};
const sites = () => {{ const c = {{}}; marks.forEach(i => c[data.marks[i][0]] = (c[data.marks[i][0]] || 0) + 1); return c; }};
const K = {{ esc, int: String, W: {{ mark: 'site', marks: 'sites' }}, S: {{ view: 'interactions' }}, TAIL_HEAD: ['data_version', 'selection'],
  D: {{ site: {{ id: 'x' }}, proteins: [['P1', 'AAA', 'Protein A'], ['P2', 'BBB', 'Protein B'], ['P3', 'CCC', 'Protein C']],
    by_protein: {{ interactions: {{ title: 'By protein', columns: [
      {{ label: 'Crosslink', table: 't', column: 'kind', values: ['x', 'y'] }}, {{ label: 'Class', analysis: 'q', classes: ['yes'] }},
      {{ label: 'Attribute', attribute: 'evidence', values: ['hidden'] }}] }} }} }},
  sel: {{ active: () => active, peek: () => data, data: () => data, nProteins: () => Object.keys(sites()).length, nMarks: () => marks.length,
    compute: () => ({{ key: 'k', marks }}), selectedCountByProtein: sites, describe: () => 'sel', loading: () => false }},
  link: (v, a) => `#${{v}}/${{a}}`, loading: t => t, tsvTail: () => ['v1'], tsvCell: String, preamble: (t, w) => `# ${{t}}\\n# ${{w}}\\n`, clicks: [],
  fewfig: {{ shade: () => ({{ fill: '#fff', dark: false }}), figure: (t, rows, note) => ({{ t, rows, note }}) }}, exp: {{ menu: () => '<menu>' }} }};
let saved = null;
K.protName = i => K.D.proteins[i][1] || K.D.proteins[i][0];
K.PAL = {{ ink: '#111', bg: '#fff' }};
K.exportFigure = (_k, make, name, _b, tsv) => (saved = {{ fig: make(), name, tsv: tsv() }});
eval(require('fs').readFileSync({json.dumps(str(ASSETS / 'kit-byprot.js'))}, 'utf8')); window.PTMC_MODULES.forEach(m => m(K));
const T = {{ columns: [{{ name: 'kind' }}], rows: [[0, 10, 'x'], [0, 10, 'y'], [0, 20, 'z'], [1, 5, 'y'], [2, 9, 'x']] }};
let read = T, failed = '';
K.pageTable = {{ read: () => read, error: () => failed }};
{body}
"""
    done = subprocess.run(['node', '-e', script], capture_output=True, text=True, timeout=60)
    assert done.returncode == 0, done.stderr
    return json.loads(done.stdout)


def test_rows_count_each_selected_site_once():
    out = _run("""
const h = K.byprot.html('interactions');
K.clicks.find(c => c[0] === '[data-bypdl]')[1]({ dataset: { bypdl: 'tsv' }, closest: () => ({ dataset: { byp: 'interactions' } }) });
console.log(JSON.stringify({ h, saved, line: K.byprot.countLine() }));""")
    lines = [x.split('\t') for x in out['saved']['tsv'].splitlines() if not x.startswith('#')]
    assert lines[0][:7] == [
        'gene',
        'uniprot_accession',
        'protein_name',
        'selected_sites',
        'Crosslink',
        'Class',
        'Attribute',
    ]
    # a site with two records of a kind counts once; a site that is not selected (P3 position 9) is not counted;
    # a protein whose selected sites the question does not cover has an empty cell; an attribute's value counts sites that no
    # table row names (presence_only evidence)
    assert [x[:7] for x in lines[1:]] == [
        ['AAA', 'P1', 'Protein A', '2', '1', '1', '2'],
        ['BBB', 'P2', 'Protein B', '1', '1', '1', '0'],
        ['CCC', 'P3', 'Protein C', '1', '0', '', '0'],
    ]
    assert out['line'] == '4 of 5 sites on 3 proteins'
    assert out['h'].count('<tr><th scope="row">') == 3 and '#protein/P1' in out['h']
    # the figure shows the page's numbers: the same count, and a dash (not a blank or 0) where the page has one
    facts = {r['label']: [f.get('n', f.get('dash')) for f in r['facts']] for r in out['saved']['fig']['rows']}
    assert facts == {'AAA': [2, 1, 1, 2], 'BBB': [1, 1, 1, 0], 'CCC': [1, 0, 'not measured', 0]}
    assert out['h'].count('title="Not measured">–<') == 1


def test_nothing_for_one_protein_no_selection_or_a_page_without_columns():
    out = _run("""
const r = [K.byprot.html('other')];
marks = [0, 1]; r.push(K.byprot.html('interactions'));
active = false; r.push(K.byprot.html('interactions'), K.byprot.countLine());
console.log(JSON.stringify(r));""")
    assert out == ['', '', '', '']


def test_a_table_that_is_not_here_is_loading_or_says_why():
    out = _run("""
read = null; const r = [K.byprot.html('interactions')];
failed = 'The table t could not be read.'; r.push(K.byprot.html('interactions'));
console.log(JSON.stringify(r));""")
    assert 'Loading' in out[0]
    assert 'Loading' not in out[1] and 'could not be read' in out[1]


def test_the_four_explorers_have_the_same_columns():
    labels, asked = {}, {}
    for name in EXPLORERS:
        cfg = S.load_site(REPO / 'sites' / f'{name}.yaml')
        assert not [x for x in S.page_problems(cfg) if 'by_protein' in x]
        labels[name] = {p: [c['label'] for c in v['columns']] for p, v in cfg['website']['by_protein'].items()}
        # a column counted from a question uses the same question and classes in every explorer
        asked[name] = {
            c['label']: (c['analysis'], c['classes'])
            for v in cfg['website']['by_protein'].values()
            for c in v['columns']
            if c.get('analysis')
        }
    assert all(v == labels['methylarginine'] for v in labels.values())
    assert all(v == asked['methylarginine'] for v in asked.values())
    assert set(labels['methylarginine']) == {'interactions', 'mutations'}


@pytest.mark.parametrize(
    'column, said',
    [
        ({}, 'one of them'),
        ({'table': 'none', 'column': 'kind', 'values': ['x']}, "no table 'none'"),
        ({'table': 'interactions', 'column': 'knd', 'values': ['dna_crosslink']}, "no column 'knd'"),
        ({'table': 'interactions', 'column': 'kind', 'values': ['dna_crosslnk']}, "no rows with 'dna_crosslnk'"),
        ({'table': 'interactions', 'column': 'kind', 'values': ['pclap_peptide']}, "no rows with 'pclap_peptide'"),
        ({'attribute': 'evidence', 'values': ['pclap']}, "no value 'pclap'"),
        ({'analysis': 'intact', 'classes': ['bindng_region']}, "no class 'bindng_region'"),
        ({'analysis': 'intct', 'classes': ['binding_region']}, "no analysis 'intct'"),
    ],
)
def test_a_column_that_would_count_nothing_is_reported(column, said):
    site = S.load_site(REPO / 'sites' / 'methylarginine.yaml')
    site['website']['by_protein'] = {'interactions': {'title': 't', 'columns': [{'label': 'a', **column}]}}
    found = [x for x in S.page_problems(site) if 'by_protein' in x]
    assert found and said in found[0]


def test_a_page_that_does_not_exist_is_reported():
    site = S.load_site(REPO / 'sites' / 'methylarginine.yaml')
    site['website']['by_protein'] = {'interaction': {'title': 't', 'columns': []}}
    assert any("no page 'interaction'" in x for x in S.page_problems(site))


def test_the_module_loads_after_the_grid_it_draws_with():
    assert MODULES.index('kit-byprot.js') > MODULES.index('kit-fewfig.js')
