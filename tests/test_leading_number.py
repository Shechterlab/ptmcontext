"""The number a row leads with (kit.js valOf, decorate): the odds ratio of a test within each protein, with the pooled fold
beside it; the fold of a pooled test or a protein set. The Compare page reads a row the same way (compare.py)."""

from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

import pytest

from ptmcontext.web import compare as CP

KIT = (Path(__file__).resolve().parents[1] / 'ptmcontext' / 'web' / 'assets' / 'kit.js').read_text()


def _cut(start, end):
    i = KIT.index(start)
    return KIT[i : KIT.index(end, i)]


def _read(rows):
    """The rows as kit.js decorates them, with their line of test under the number."""
    js = (
        "const PADJ = 0.05, MIN_EFFECT = 1.1, SETS = (a) => a === 'sets';"
        "const fxn = (v) => v.toFixed(2), fx = (v) => fxn(v) + '×', fq = String;"
        + _cut('  const valOf = (r) =>', '  const split = ')
        + _cut('  const FOLD_METHODS', '      r.label = label(r);')
        + 'r.dir = dir(r); }); return rows; };'
        + _cut('  const ciOf = ', '  // the estimate within abundance deciles of a protein set')
        + f'const out = decorate({json.dumps(rows)}).map((r) => ({{ v: valOf(r), fold: foldOf(r), dir: r.dir, ci: ciOf(r), line: testLine(r) }}));'
        'console.log(JSON.stringify(out));'
    )
    run = subprocess.run(['node', '-e', js], capture_output=True, text=True)
    assert run.returncode == 0, run.stderr[-800:]
    return json.loads(run.stdout)


ROW = {'a': 30, 'b': 70, 'c': 200, 'd': 800, 'or': 0.8, 'fold': None, 'lo': 0.7, 'hi': 0.9, 'p': 1e-5, 'q': 1e-4}


@pytest.mark.skipif(not shutil.which('node'), reason='needs Node')
def test_a_test_within_proteins_leads_with_its_odds_ratio_and_keeps_the_fold_beside_it():
    within, pooled, sets = _read(
        [
            {**ROW, 'analysis': 'res', 'method': 'mantel_haenszel'},
            {**ROW, 'analysis': 'res', 'method': 'fisher', 'or': 1.7, 'lo': 1.1, 'hi': 2.6},
            {**ROW, 'analysis': 'sets', 'method': 'enricher', 'or': None, 'fold': 1.4, 'lo': None, 'hi': None},
        ]
    )
    # the pooled fold (1.5) and the odds ratio within proteins (0.8) point different ways: the row reads as its own test
    assert within['v'] == 0.8 and within['fold'] == pytest.approx(1.5) and within['dir'] == 'less'
    assert within['ci'] == [0.7, 0.9] and within['line'] == '95% CI 0.70–0.90 · fold 1.50× · q 0.0001'
    assert pooled['v'] == pooled['fold'] == pytest.approx(1.5) and pooled['ci'] is None
    assert pooled['line'].startswith('OR 1.70 (1.10–2.60)')
    assert sets['v'] == sets['fold'] == 1.4 and sets['dir'] == 'more'


def test_the_compare_page_reads_a_row_the_same_way():
    an = {'kind': 'residue', 'title': 'T'}
    c = CP.cell({('t', 'x'): {'mantel_haenszel': {**ROW, 'background': 'g'}}}, an, 't', 'x')
    assert c['v'] == c['or'] == 0.8 and c['fold'] == pytest.approx(1.5)
    assert c['measure'] == 'odds ratio' and c['dir'] == 'less' and c['split'] is False
