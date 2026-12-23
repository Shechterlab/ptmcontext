"""familyQ (ptmstats.js): a row with too few counts has no q and stays in the Benjamini-Hochberg family at p = 1, so no
other row's q gets smaller for its absence."""

import json
import shutil
import subprocess
from pathlib import Path

import pytest

import ptmstats as stats

JS = Path(__file__).resolve().parents[1] / 'ptmstats' / 'ptmstats.js'


@pytest.mark.skipif(not shutil.which('node'), reason='needs Node')
def test_too_few_has_no_q_and_the_others_keep_the_size_of_the_family():
    rows = [{'p': 0.001}, {'p': None, 'few': True}, {'p': 0.02}, {'p': None}, {'p': 0.04}, {'p': None, 'few': True}]
    js = (
        f'global.window = global; eval(require("fs").readFileSync({json.dumps(str(JS))}, "utf8"));'
        f'console.log(JSON.stringify(PTMC_STATS.familyQ({json.dumps(rows)}).map((r) => r.q)));'
    )
    run = subprocess.run(['node', '-e', js], capture_output=True, text=True)
    assert run.returncode == 0, run.stderr[-500:]
    got = json.loads(run.stdout)
    want = stats.benjamini_hochberg([0.001, 1, 0.02, 0.04, 1])  # the row without p or few was never in the family
    assert [got[1], got[3], got[5]] == [None, None, None]
    assert [got[0], got[2], got[4]] == pytest.approx([want[0], want[2], want[3]])
