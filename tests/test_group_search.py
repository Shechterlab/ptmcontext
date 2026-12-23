"""Searching for a group of proteins: link words of a pathway's name are never other names of genes, and a protein is named with
its accession only where another protein has the same gene."""

from __future__ import annotations

import json
import shutil
import subprocess

import pytest
from node_harness import ASSETS
from test_input_round49 import NAMES_STUB

pytestmark = pytest.mark.skipif(not shutil.which('node'), reason='needs Node')


def test_a_link_word_in_lower_case_is_not_another_name_of_a_gene():
    """ "of" is an alias of one gene, "OF" typed as a symbol still finds it"""
    stub = NAMES_STUB.replace("Q1: 'USP10; USPX'", "Q1: 'OF; USPX'")
    assert stub != NAMES_STUB
    run = subprocess.run(
        ['node', '-e', stub, str(ASSETS), '[]', json.dumps(['of', 'OF', 'metabolism of rna'])],
        capture_output=True,
        text=True,
    )
    assert run.returncode == 0, run.stderr[-1500:]
    out = json.loads(run.stdout)
    assert out['of']['genes'] == [] and out['metabolism of rna']['genes'] == []
    assert out['OF']['genes'] == ['Q1']


def test_a_gene_of_two_proteins_is_named_with_the_accession():
    js = (ASSETS / 'kit.js').read_text()
    start = js.index('  let GENES = null;')
    body = js[start : js.index('const NUC', start)]
    script = (
        "const D = { proteins: [['P1', 'H3'], ['P2', 'H3'], ['P3', 'FUS'], ['P4', '']] };"
        + body
        + 'console.log(JSON.stringify([0, 1, 2, 3].map(protName)))'
    )
    run = subprocess.run(['node', '-e', script], capture_output=True, text=True)
    assert run.returncode == 0, run.stderr[-800:]
    assert json.loads(run.stdout) == ['H3 (P1)', 'H3 (P2)', 'FUS', 'P4']
