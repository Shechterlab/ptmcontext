"""Round 49, the input fixes and the gene list's background: a word that is the current symbol of a reviewed protein with no
mark here never alias-matches another protein and gets no near-symbol suggestion; leftover words a chosen filter would AND
away are dropped and said; a pasted list reaches the list page by typing as by Enter; Save and Test this list are buttons of
the selection bar; the Sites download menu names the table first and each figure by its title; the header counts keep the
selection; the list page's two backgrounds (all reviewed human proteins, or the marked proteins) with the statistics checked
against a hand calculation, the choice in the address and the TSV."""

from __future__ import annotations

import json
import re
import shutil
import subprocess

import pytest
import yaml
from node_harness import ASSETS, HARNESS
from scipy.stats import hypergeom
from test_search import _page_data
from test_set_views import _site

from ptmcontext import site as S
from ptmcontext import web
from sel_parts import selection_of

needs_node = pytest.mark.skipif(not shutil.which('node'), reason='needs Node')


def _asset(name):
    return (ASSETS / name).read_text()


# ---- 1. names -----------------------------------------------------------------------------------------------------------
NAMES_STUB = r"""
const fs = require('fs');
global.window = global; const noop = () => {};
const A = process.argv[1];
for (const f of ['kit-names.js', 'kit-seldata.js', 'kit-select.js']) eval(fs.readFileSync(A + '/' + f, 'utf8'));
const D = {
  proteins: [['Q1', 'USP32', 'Ubiquitin carboxyl-terminal hydrolase 32', 500, 2, 10, 'UBP32_HUMAN'],
    ['Q2', 'TARDBP', 'TAR DNA-binding protein 43', 414, 3, 20, 'TADBP_HUMAN'],
    ['Q3', 'RACK1', 'Receptor of activated protein C kinase 1', 317, 1, 5, 'RACK1_HUMAN'],
    ['Q4', 'DOCK1', 'Dedicator of cytokinesis 1', 1800, 1, 5, 'DOCK1_HUMAN']],
  protein_aliases: { Q1: 'USP10; USPX', Q2: 'TDP-43; TDP43' },
  absent_genes: JSON.parse(process.argv[2]),
  analyses: [], rows: [], words: { mark: 'mark', marks: 'marks', marked: 'marked' }, residues: ['R'], counts: {},
};
const K = { D, W: D.words, A: {}, S: { q: '', f: {} }, esc: (s) => String(s ?? ''), int: String, cap: (t) => t, clicks: [], afterRender: [],
  paramsIn: [], paramsOut: [], views: {}, tabs: [], sections: {}, render: noop, link: (v) => '#' + v };
window.PTMC_MODULES.forEach((m) => m(K));
const out = {};
for (const q of JSON.parse(process.argv[3])) {
  const r = K.sel.parse(q);
  out[q] = { genes: r.genes.map((i) => D.proteins[i][0]), via: r.via, unmatched: r.unmatched, absent: r.absent,
    typos: Object.fromEntries(Object.entries(r.typos).map(([w, t]) => [w, t.map((x) => x[1])])) };
}
console.log(JSON.stringify(out));
"""
ABSENT = ['USP10', 'ROCK1', 'TIAL1', 'TARDBP2']
QUERIES = [
    'USP10 G3BP1 ROCK1 TIAL1',
    'USP10 TDP-43',
    'ROCK1 TDP43',
    'Q2 USP32',
    'TARDBQ',
    'phosphorylated kinases',
]


def _names(absent):
    run = subprocess.run(
        ['node', '-e', NAMES_STUB, str(ASSETS), json.dumps(absent), json.dumps(QUERIES)], capture_output=True, text=True
    )
    assert run.returncode == 0, run.stderr[-1500:]
    return json.loads(run.stdout)


@needs_node
def test_a_current_symbol_of_a_protein_with_no_mark_is_left_out_not_read_as_an_old_name():
    before, after = _names([]), _names(ABSENT)
    # the wrong answer: USP10 is read as the old name of USP32
    assert before['USP10 TDP-43']['via'][0] == ['USP10', ['USP32']]
    r = after['USP10 TDP-43']
    assert r['genes'] == ['Q2'] and r['absent'] == ['USP10'] and [v[0] for v in r['via']] == ['TDP-43']
    r = after['USP10 G3BP1 ROCK1 TIAL1']
    assert r['genes'] == [] and r['via'] == []
    assert sorted(r['absent'] + r['unmatched']) == ['G3BP1', 'ROCK1', 'TIAL1', 'USP10']  # Left out, existing wording


@needs_node
def test_no_near_symbol_is_suggested_for_a_current_symbol_of_a_protein_with_no_mark():
    assert 'RACK1' in _names([])['ROCK1 TDP43']['typos'].get('ROCK1', [])  # the wrong suggestion
    assert _names(ABSENT)['ROCK1 TDP43']['typos'] == {}
    # a true typo still gets its suggestion
    assert _names(ABSENT)['TARDBQ']['typos'] == {'TARDBQ': ['TARDBP']}


@needs_node
def test_other_names_and_accessions_still_work():
    r = _names(ABSENT)
    assert r['ROCK1 TDP43']['genes'] == ['Q2'] and r['ROCK1 TDP43']['via'] == [['TDP43', ['TARDBP']]]
    assert r['Q2 USP32']['genes'] == ['Q2', 'Q1'] and r['Q2 USP32']['via'] == []
    assert _names(ABSENT)['USP10 TDP-43']['via'] == [['TDP-43', ['TARDBP']]]  # TDP-43 is an alias, not a symbol


def test_the_pages_data_carry_the_symbols_of_the_proteins_without_a_mark(tmp_path):
    root = _site(tmp_path, views=False)
    S.run(root / 'sites' / 'toy.yaml', root=root / 'data', log=lambda *_: None)
    index = web.build(root / 'sites' / 'toy.yaml', log=lambda *_: None)
    D = _page_data(index)
    # P4 and P6-P8 have no mark: their gene symbols; the marked proteins' are in the protein list
    assert D['absent_genes'] == ['GP4', 'GP6', 'GP7', 'GP8']


# ---- 2. a chosen filter and the words left in the box -------------------------------------------------------------------
@needs_node
def test_words_that_name_no_protein_are_unmatched_so_a_chosen_filter_can_drop_them():
    r = _names(ABSENT)['phosphorylated kinases']
    assert r['unmatched'] == ['phosphorylated', 'kinases'] and r['genes'] == []
    search = _asset('kit-search.js')
    assert "K.sel.parse(kept.join(' ')).unmatched" in search
    assert 'Left out of the search: ' in search and 'dropped = unused.length' in search


# ---- 3. one paste, one result -------------------------------------------------------------------------------------------
def test_a_pasted_list_opens_the_list_page_by_typing_as_by_enter():
    kit = _asset('kit.js')
    typing = kit[kit.index("$('#q').addEventListener('input'") : kit.index("$('#q').addEventListener('blur'")]
    assert 'pasted = n - nWords >= 2' in typing and 'if (pasted && K.openList?.())' in typing
    assert '!openIfOne() && !K.openLight?.(S.q) && !K.openList?.()' in kit  # Enter: the same K.openList


# ---- 4. the selection bar -----------------------------------------------------------------------------------------------
def test_save_and_test_this_list_are_buttons_of_the_selection_bar():
    rail = _asset('kit-rail.js')
    bar = rail[rail.index('function toolsHtml') : rail.index('function menuEls')]
    visible = bar[bar.index('<span class="sel-tools">') :]
    assert (
        visible.index('data-sel-share')
        < visible.index('data-sel-save')
        < visible.index('K.listLink')
        < visible.index('Clear all')
    )
    assert '.filter((f) => f !== K.listLink)' in bar  # not again in the menu
    assert (
        "e.target.closest('[data-sel-menu], [data-sel-save]')" in rail
    )  # the bar's Save opens its field, the click does not close it


# ---- 5. the Sites download menu -----------------------------------------------------------------------------------------
def test_the_sites_menu_lists_the_table_first_and_names_the_figure():
    sites, exp = _asset('kit-sites.js'), _asset('kit-export.js')
    assert "{ names: { tsv: 'Site table (TSV)' }, dataFirst: true, figure: 'Sites' }" in sites
    assert 'o.dataFirst ? dataFirst(fs, attrs, o)' in exp
    d = exp[exp.index('const dataFirst') : exp.index('function menu(')]
    assert d.index('!isFig(k)') < d.index('sizes()') < d.index('.filter(isFig)')
    assert '`${o.figure} (${LABELS[k]})`' in d


# ---- 6. the header counts -----------------------------------------------------------------------------------------------
def test_the_header_counts_keep_the_selection():
    kit = _asset('kit.js')
    assert 'data-whole' not in kit and 'wholeSet' not in kit and "'whole' in" not in kit


# ---- 7. the list page's background --------------------------------------------------------------------------------------
def _build(tmp_path, min_shared=None):
    root = _site(tmp_path, views=False)
    p = root / 'sites' / 'toy.yaml'
    site = yaml.safe_load(p.read_text())
    site['website']['front'] = {
        'cards': [
            {
                'title': 'Disease',
                'analyses': ['onto', 'term', 'fam'],
                'facets': [{'analysis': 'onto'}, {'analysis': 'term'}],
                'home': {'analysis': 'onto'},
            }
        ]
    }
    if min_shared:
        site['website'].setdefault('compare', {})['min_shared'] = min_shared
    for a in site['analyses']:
        if a['id'] == 'onto':
            a['whole_universe'] = (
                True  # its background is the whole reviewed proteome (8 proteins); 'term' keeps the annotated
            )
    p.write_text(yaml.safe_dump(site, sort_keys=False))
    S.run(p, root=root / 'data', log=lambda *_: None)
    return root, web.build(p, log=lambda *_: None)


BODY = """
  K.exp = K.exp || { label: k => 'Data (' + k.toUpperCase() + ')' };
  K.fx = v => String(v); K.fq = v => String(v); K.g6 = v => String(v); K.preamble = (t, w) => '# ' + t + ': ' + w + NL;
  K.sel.data(); await K.sel.ready;
  const text = 'GP1 gp2';
  const L = K.geneList.read(text);
  S0.q = text; S0.view = 'list';
  const out = { prots: L.prots, ps: Object.fromEntries(Object.entries(K.sel.peek().protein_sets).map(([a, p]) => [a, { N: p.N, whole: !!p.whole }])) };
  const page = (bg) => { S0.lbg = bg; const html = K.views.list.render(''); return { html, tsv: K.geneList.tsv(), rows: K.geneList.test(L.prots) }; };
  out.all = page('all'); out.marked = page('marked');
  const p = new URLSearchParams(); S0.lbg = 'marked'; S0.view = 'list'; K.paramsOut.forEach(f => f(p)); out.urlMarked = p.toString();
  const p2 = new URLSearchParams(); S0.lbg = 'all'; K.paramsOut.forEach(f => f(p2)); out.urlAll = p2.toString();
  const p3 = new URLSearchParams('bg=marked'); K.paramsIn.forEach(f => f(p3)); out.readMarked = S0.lbg;
  const p4 = new URLSearchParams(''); K.paramsIn.forEach(f => f(p4)); out.readDefault = S0.lbg;
  console.log(JSON.stringify(out));
"""


def _run_list(tmp_path, min_shared=None):
    root, index = _build(tmp_path, min_shared)
    (tmp_path / 'd.json').write_text(json.dumps(_page_data(index)))
    head = (
        f'const ASSETS = {json.dumps(str(ASSETS))}, BUILT = {json.dumps(str(index.parent / "assets"))}, DATA = {json.dumps(str(tmp_path / "d.json"))}, '
        f'SEL = {json.dumps(str(index.parent / "data" / "sel"))};'
    )
    harness = HARNESS.replace(
        'window.PTMC_MODULES.forEach',
        "eval(fs.readFileSync(ASSETS + '/kit-genelist.js', 'utf8')); window.PTMC_MODULES.forEach",
    )
    run = subprocess.run(
        ['node', '-e', head + harness + '(async () => {' + BODY + '})();'], capture_output=True, text=True
    )
    assert run.returncode == 0, run.stderr[-1500:]
    return index, json.loads(run.stdout)


@needs_node
def test_the_list_page_tests_within_the_reviewed_proteome_by_default_as_a_hand_calculation(tmp_path):
    index, out = _run_list(tmp_path, min_shared=1)  # the toy's list has two proteins: every set holding one is tested
    assert out['ps']['onto'] == {'N': 8, 'whole': True}  # P1-P8, every protein of the snapshot
    assert out['ps']['term']['whole'] is False  # an annotated background: no reviewed-proteome count
    rows = {r['set']: r for r in out['all']['rows']}
    assert {r['question'] for r in out['all']['rows']} == {
        'onto'
    }  # a set with no such count is under the marked background only
    # the list is P1 and P2 (both marked); the ontology's sets hold the members of those under them: ONTO of test_set_views
    N, n = 8, 2
    exp = {'D0': (2, 7), 'D1': (2, 4), 'D2': (2, 3), 'D3': (0, 3)}
    for s, (k, M) in exp.items():
        r = rows[s]
        assert (r['k'], r['n'], r['M'], r['N']) == (k, n, M, N), s
        if not k:
            assert r['p'] is None and r['q'] is None, s  # none of the list: counted at p = 1, no p or q shown
            continue
        want = float(hypergeom.sf(k - 1, N, M, n))
        assert r['p'] == pytest.approx(want, rel=1e-9), s
        assert r['fold'] == pytest.approx((k / n) / (M / N))
    assert rows['D1']['p'] == pytest.approx(6 / 28)  # C(4,2) / C(8,2)
    # Benjamini-Hochberg over every set tested (D4 holds one protein: min_size 2 leaves it out of the tested sets)
    ps = sorted(1.0 if r['p'] is None else r['p'] for r in rows.values())
    m = len(ps)
    q, prev = {}, 1.0
    for i in range(m - 1, -1, -1):
        prev = min(prev, ps[i] * m / (i + 1))
        q[i] = prev
    for r in rows.values():
        if r['p'] is not None:
            assert r['q'] == pytest.approx(q[ps.index(r['p'])], rel=1e-9)


@needs_node
def test_a_set_holding_fewer_than_three_of_the_list_shows_its_counts_and_no_p_or_q(tmp_path):
    _, out = _run_list(tmp_path)
    for bg in ('all', 'marked'):
        rows = out[bg]['rows']
        assert any(r['k'] == 2 and r['fold'] for r in rows)
        assert all(r['few'] and r['p'] is None and r['q'] is None for r in rows)
        assert '2 of 2' in out[bg]['html']


@needs_node
def test_the_marked_background_is_the_one_before_and_the_page_says_which(tmp_path):
    index, out = _run_list(tmp_path)
    sel = selection_of(index.parent)
    marked = out['marked']['rows']
    assert {r['question'] for r in marked} == {'onto', 'term'}
    onto = {r['set']: r for r in marked if r['question'] == 'onto'}
    assert onto['D1']['N'] == len(
        sel['protein_sets']['onto']['in_background']
    )  # the marked proteins of the source's background
    h_all, h_marked = out['all']['html'], out['marked']['html']
    assert 'All reviewed human proteins' in h_all and 'Proteins with a methylarginine' in h_all
    m = re.search(r'Background: 8 reviewed human proteins \(UniProt\)(?:; (\d+) of (\d+) sets)?\.', h_all)
    assert m, 'background line'
    n_whole, n_all = len(out['all']['rows']), len(out['marked']['rows'])
    if n_whole < n_all:
        assert (int(m.group(1)), int(m.group(2))) == (n_whole, n_all)
    else:
        assert m.group(1) is None
    assert 'aria-pressed="true"' in h_all and 'data-gl-bg="marked"' in h_all
    assert 'Background: ' in h_marked and 'reviewed human proteins (UniProt)' not in h_marked
    assert 'In set / background (methylated)' in h_marked and 'In set / background</th>' in h_all
    # the TSV: a background column with the value, the count column named for what it counts
    head = [x for x in out['all']['tsv'].split('\n') if x.startswith('set\t')][0].split('\t')
    assert head[-1] == 'background' and 'background_size' in head
    assert {
        ln.split('\t')[-1] for ln in out['all']['tsv'].strip().split('\n') if not ln.startswith(('#', 'set\t'))
    } == {'all'}
    assert {
        ln.split('\t')[-1] for ln in out['marked']['tsv'].strip().split('\n') if not ln.startswith(('#', 'set\t'))
    } == {'marked'}


@needs_node
def test_the_background_is_in_the_address(tmp_path):
    _, out = _run_list(tmp_path)
    assert out['urlMarked'] == 'bg=marked' and out['urlAll'] == ''
    assert out['readMarked'] == 'marked' and out['readDefault'] == 'all'


def test_background_line_counts_the_sets_tested_under_the_proteome_background():
    js = (ASSETS / 'kit-genelist.js').read_text(encoding='utf-8')
    assert 'const setsNote = () =>' in js
    assert 'of ${int(all)} sets' in js
    assert 'reviewed human proteins (UniProt)${setsNote()}' in js
