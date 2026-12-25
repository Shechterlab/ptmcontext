"""marks.annotations: a table of one row per site whose columns join the marks table for the website (no test reads them)."""

import json
from pathlib import Path

import pandas as pd
import pytest
import yaml

from ptmcontext import site as ST

ROOT = Path(__file__).resolve().parents[1]
SPEC = {'accession': 'acc', 'position': 'pos'}
ANN = {'input': 'scores', 'accession': 'entry', 'position': 'n', 'columns': {'score': 'mean', 'lines': 'names'}}
MARKS = pd.DataFrame({'acc': ['P1', 'P1', 'P2'], 'pos': ['5', '9', '5'], 'state': ['a', 'b', 'c']})


def scores(rows):
    return pd.DataFrame(rows, columns=['entry', 'n', 'mean', 'names'])


def test_the_columns_join_on_accession_and_position():
    t = ST.annotate_marks(
        SPEC, MARKS, scores([['P2', '5', '0.5644', 'RS4;11|K-562'], ['P1', '9', '0.1', ''], ['P9', '1', '1', '']]), ANN
    )
    assert t['score'].tolist() == ['', '0.1', '0.5644'] and t['lines'].tolist() == ['', '', 'RS4;11|K-562']
    assert t[['acc', 'pos', 'state']].equals(MARKS)


def test_a_residue_on_two_rows_a_missing_column_and_a_taken_name_are_errors():
    two = scores([['P1', '5', '1', ''], ['P1', '5', '2', '']])
    with pytest.raises(ValueError, match='more than one row'):
        ST.annotate_marks(SPEC, MARKS, two, ANN)
    with pytest.raises(ValueError, match='no column'):
        ST.annotate_marks(SPEC, MARKS, two, {**ANN, 'columns': {'score': 'other'}})
    with pytest.raises(ValueError, match='already has a column'):
        ST.annotate_marks(SPEC, MARKS, two, {**ANN, 'columns': {'state': 'mean'}})


def test_decimals_round_the_number_and_the_bands_read_the_tables_own():
    spec = {
        **SPEC,
        'attributes': {
            'mean': {'column': 'score', 'kind': 'number', 'decimals': 3},
            'band': {'column': 'score', 'kind': 'category', 'bands': [0.34, 0.564]},
        },
    }
    t = MARKS.assign(score=['0.5638', '', '0.3400'])
    got = ST.mark_attributes(spec, t, pd.DataFrame({'accession': ['P1', 'P1', 'P2'], 'position': [5, 9, 5]}))
    assert got['a.mean'].tolist() == ['0.564', '', '0.340'] and got['a.band'].tolist() == ['b1', '', 'b1']


@pytest.mark.parametrize('name', ['methylarginine', 'methyllysine', 'lysine', 'phospho'])
def test_every_explorer_has_the_columns_and_filters(name):
    site = yaml.safe_load((ROOT / f'sites/{name}.yaml').read_text())
    attrs, web = site['marks']['attributes'], site['website']
    new = ['depmap_cell_lines', 'alphamissense_mean', 'alphamissense_band']
    assert all(attrs[n]['compare'] is False for n in new)  # shown and filtered, never a question of their own
    assert set(web['sites']['table'][i].get('attribute') for i in range(len(web['sites']['table']))) >= set(new[:2])
    assert web['protein']['card']['change_lists'] == ['depmap_cell_lines']
    held = {a for g in web['filters'] for a in g.get('attributes', [])}
    assert held >= {'depmap_any', 'depmap_cell_lines', 'alphamissense_band'}
    manifest = json.loads((ROOT / site.get('manifest', 'inputs.json')).read_text())
    assert site['marks']['annotations'][0]['input'] in manifest.get('inputs', manifest)
