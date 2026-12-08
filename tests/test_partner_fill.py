"""A protein_partners table whose input has no partner_marked or classes column gets them for the protein page."""

import pandas as pd

from ptmcontext.web import search as SE
from ptmcontext.web import partner_fill


def _table():
    return pd.DataFrame(
        {
            'accession': ['P1', 'P1', 'P2'],
            'partner_accession': ['P2', 'Q9', 'P1'],
            'partner': ['AKT2', 'KIN1', 'GENE1'],
            'score': ['0.9', '0.8', '0.9'],
        }
    )


def test_marked_and_classes_are_filled_when_the_input_has_none():
    pt = {'classes': {'kin': {'label': 'Kinases', 'genes': ['kin1']}, 'two': {'label': 'Two', 'genes': ['AKT2']}}}
    t = SE.fill_partners(_table(), pt, {}, {}, None, {'P1', 'P2'})
    assert list(t['partner_marked']) == ['true', 'false', 'true']
    assert list(t['classes']) == ['two', 'kin', '']


def test_a_table_that_has_the_columns_is_left_alone():
    t = _table()
    t['partner_marked'] = 'false'
    t['classes'] = 'x'
    out = SE.fill_partners(t, {'classes': {'kin': {'label': 'K', 'genes': ['KIN1']}}}, {}, {}, None, {'P1'})
    assert list(out['partner_marked']) == ['false'] * 3 and list(out['classes']) == ['x'] * 3


def test_the_tables_to_fill_are_the_search_and_card_partner_tables():
    web = {
        'tables': {'string': {'format': 'protein_partners'}, 'other': {'format': 'residue_evidence'}},
        'search': {'partners': {'table': 'string', 'classes': {}}},
        'protein': {'card': {'writer': {'partners': {'table': 'string'}}}},
    }
    assert partner_fill(web) == {'string': {'classes': {}, 'table': 'string'}}
    assert partner_fill({}) == {}


def test_the_four_explorers_have_the_same_protein_interactions_structure():
    import re
    from pathlib import Path

    import yaml

    root = Path(__file__).resolve().parents[1]
    for site in ('methylarginine', 'phospho', 'methyllysine', 'lysine'):
        web = yaml.safe_load((root / 'sites' / f'{site}.yaml').read_text())['website']
        assert web['protein']['card']['writer']['partners']['table'] == 'string', site
        page = next(p for p in web['pages'] if p['id'] == 'interactions')
        assert any((h.get('share') or {}).get('flag') == 'partner_marked' for h in page['highlights']), site
        sections = {s['id']: s for g in page['groups'] for s in g['sections']}
        assert sections['ixs-partners']['title'] == 'Protein partners (STRING)', site
    pnet = (root / 'ptmcontext/web/assets/kit-pnet.js').read_text()
    assert 'id="pix-network">Network</h4>' in pnet and '>See in network</a>' in pnet
    assert not re.search(r'Protein network|protein network \(STRING\)|See this protein', pnet)
