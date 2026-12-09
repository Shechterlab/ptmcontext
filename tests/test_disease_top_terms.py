"""The Overview's Disease Ontology tile leads with the specific terms of the largest fold (card `top`); the organ-system classes are its second view."""

import json
import re
import subprocess
from pathlib import Path

import pytest
import yaml

ROOT = Path(__file__).resolve().parents[1]
SITES = ('methylarginine', 'methyllysine', 'lysine', 'phospho')
CFG = {'q': 0.05, 'fold': 1.1, 'min_genes': 15, 'max_genes': 500, 'n': 8, 'rank': 'fold', 'distinct_lineage': True}
CFG_Q = {k: v for k, v in CFG.items() if k != 'rank'}
SRC = (ROOT / 'ptmcontext/web/assets/kit.js').read_text()


def _run(rows, parents, classes, cfg):
    body = re.search(r'// topTerms begin\n(.*?)// topTerms end', SRC, re.S).group(1)
    js = (
        body
        + f'\nconsole.log(JSON.stringify(topTerms({json.dumps(rows)}, {json.dumps(parents)}, {json.dumps(classes)}, {json.dumps(cfg)}, (r) => r.fold).map((x) => [x.row.category, x.cls])));'
    )
    out = subprocess.run(['node', '-'], input=js, capture_output=True, text=True, check=True).stdout
    return json.loads(out)


def _row(cat, q, fold, a=20, c=30, p=None):
    return {'category': cat, 'q': q, 'fold': fold, 'a': a, 'c': c, 'p': q if p is None else p}


# root > cls1 > mid > leaf ; root > cls2 > other ; sibling of leaf under mid
PARENTS = {'cls1': ['root'], 'mid': ['cls1'], 'leaf': ['mid'], 'leaf2': ['mid'], 'cls2': ['root'], 'other': ['cls2']}


def test_rank_by_fold_skip_lineage_and_tag_with_the_first_class():
    rows = [
        _row('mid', 1e-9, 1.5),  # ancestor of leaf: skipped
        _row('leaf', 1e-8, 2.0),
        _row('leaf2', 1e-7, 1.4),  # a sibling of leaf is not its ancestor or descendant: kept
        _row('cls1', 1e-6, 1.3),  # ancestor of leaf: skipped
        _row('other', 1e-5, 1.2),
    ]
    assert _run(rows, PARENTS, ['cls2', 'cls1'], CFG) == [['leaf', 'cls1'], ['leaf2', 'cls1'], ['other', 'cls2']]


def test_without_rank_fold_the_smaller_q_comes_first():
    rows = [
        _row('mid', 1e-9, 1.5),
        _row('leaf', 1e-8, 2.0),  # descendant of mid: skipped
        _row('other', 1e-5, 1.2),
    ]
    assert _run(rows, PARENTS, ['cls2', 'cls1'], CFG_Q) == [['mid', 'cls1'], ['other', 'cls2']]


def test_a_term_that_is_a_class_is_tagged_with_itself():
    assert _run([_row('cls2', 0.01, 1.2)], PARENTS, ['cls1', 'cls2'], CFG) == [['cls2', 'cls2']]
    assert _run([_row('other', 0.01, 1.2)], PARENTS, ['cls1'], CFG) == [['other', '']]


def test_thresholds_and_size_limits():
    rows = [
        _row('a1', 0.06, 2),  # q too large
        _row('a2', 0.01, 1.09),  # fold too small
        _row('a3', 0.01, 2, a=7, c=7),  # 14 genes
        _row('a4', 0.01, 2, a=300, c=201),  # 501 genes
        _row('a5', 0.01, 2, a=15, c=0),  # 15 genes
        _row('a6', 0.01, 2, a=250, c=250),  # 500 genes
        {'category': 'a7', 'q': None, 'fold': 3, 'a': 20, 'c': 30},
    ]
    got = [x[0] for x in _run(rows, {}, [], CFG)]
    assert sorted(got) == ['a5', 'a6']


def test_ties_in_fold_go_to_the_smaller_q_then_p_and_n_caps_the_list():
    rows = [
        _row('x', 0.02, 1.5, p=2e-4),
        _row('y', 0.01, 1.5, p=3e-4),
        _row('z', 0.04, 1.9, p=1e-4),
        _row('w', 0.01, 1.5, p=1e-4),
    ]
    assert [x[0] for x in _run(rows, {}, [], CFG)] == ['z', 'w', 'y', 'x']
    assert [x[0] for x in _run(rows, {}, [], {**CFG, 'n': 2})] == ['z', 'w']
    assert _run([], {}, [], CFG) == []


@pytest.mark.parametrize('name', SITES)
def test_every_site_file_carries_the_rule(name):
    site = yaml.safe_load((ROOT / 'sites' / f'{name}.yaml').read_text())
    sec = next(s for s in site['website']['overview']['sections'] if s['name'] == 'Disease associations')
    card = sec['cards'][0]
    assert card['top'] == CFG and card['classes']
    assert card['title'] == 'Disease associations (Disease Ontology)'


def test_the_tile_has_two_views_and_the_strongest_terms_come_first():
    assert "cfg.rank === 'fold'" in SRC
    assert "['top', 'Strongest terms']" in SRC and "['classes', 'Classes']" in SRC
    assert "TV[card.analysis] !== 'classes' ? 'top' : 'classes'" in SRC


BUILT = ROOT / 'out/methylarginine/statistics.tsv'


def test_built_methylarginine_statistics_give_the_expected_terms_in_order():
    import csv
    import os

    root = Path(os.environ.get('PTMCONTEXT_ROOT', ROOT.parent / 'PTM_Pipeline'))
    terms = root / 'inputs/disease/hdo_2026-09-30_terms.tsv'
    if not BUILT.exists() or not terms.exists():
        pytest.skip('no built methylarginine run')
    names, parents = {}, {}
    for r in csv.DictReader(terms.open(), delimiter='\t'):
        names[r['term_id']] = r['name']
        parents[r['term_id']] = [p for p in r['parents'].split(';') if p]
    rows = [
        {
            'category': r['category'],
            'q': float(r['q']) if r['q'] else None,
            'p': float(r['p']),
            'fold': float(r['fold_enrichment'] or 0),
            'a': int(r['a']),
            'c': int(r['c']),
        }
        for r in csv.DictReader(BUILT.open(), delimiter='\t')
        if r['analysis'] == 'disease_ontology'
    ]
    got = [names[c] for c, _ in _run(rows, parents, [], CFG)]
    assert got == [
        'Emery-Dreifuss muscular dystrophy',
        'Coffin-Siris syndrome',
        'myofibrillar myopathy',
        'complex cortical dysplasia with other brain malformations',
        'Diamond-Blackfan anemia',
        'Charcot-Marie-Tooth disease type 2',
        'microcephaly',
        'spinal muscular atrophy',
    ]
