"""The disease families the Mutations page gives a ClinVar variant are those of the release's own column (`disease_families` of the
ClinVar change tables, PTM_Pipeline v1.8.0): the page applies the release's rules to each condition name."""

import json

import pandas as pd
import pytest

from conftest import REPO
from ptmcontext.web import disease_families as DF


@pytest.mark.parametrize('residue', list('RKSTY'))
def test_families_equal_the_release_column(reference_root, residue):
    inputs = json.loads((REPO / 'inputs.json').read_text())['inputs']
    table = reference_root / inputs[f'clinvar_changes_{residue}']['file']
    rules = reference_root / inputs['disease_families']['file']
    if not table.exists() or not rules.exists():
        pytest.skip('the ClinVar tables are not in the checkout')
    rules = DF.read_rules(rules)
    df = pd.read_csv(table, sep='\t', dtype=str, usecols=['conditions', 'disease_families'], keep_default_na=False)
    df = df.drop_duplicates()
    family = {}
    compared = 0
    for conditions, column in df.itertuples(index=False):
        names = DF.condition_names(conditions)
        for n in names:
            if n not in family:
                family[n] = DF.family(rules, n)
        want = {x.strip() for x in column.split(';') if x.strip()} - {DF.UNASSIGNED}
        assert {family[n] for n in names} - {DF.UNASSIGNED} == want, conditions
        compared += bool(want)
    assert compared > 100
