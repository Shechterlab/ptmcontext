"""tools/audit/consistency.js: the probe file names real sites and the comparison finds a fact shown two ways (no browser)."""

import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest
from ci_sites import PUBLISHED

REPO = Path(__file__).resolve().parents[1]
SCRIPT = REPO / 'tools' / 'audit' / 'consistency.js'
PROBES = json.loads((REPO / 'tools' / 'audit' / 'consistency_probes.json').read_text())['explorers']
# the probes the audit was asked to hold (explorer: gene site)
WANTED = {
    'methylarginine': {'H4 R3', 'FUS R216', 'TP53 R337', 'HNRNPA1 R194'},
    'phospho': {'AKT1 S473', 'H4 S1', 'H3C1 S11'},
    'methyllysine': {'H3C1 K4'},
    'lysine': {'H4 K16'},
}
needs_node = pytest.mark.skipif(not shutil.which('node'), reason='needs Node')


def test_the_probe_file_holds_the_probes_of_each_explorer():
    for explorer, probes in WANTED.items():
        assert {f'{p["gene"]} {p["site"]}' for p in PROBES[explorer]['probes']} == probes, explorer


def test_every_probe_has_an_accession_and_a_site_of_the_residue_the_explorer_marks():
    residues = {'methylarginine': 'R', 'methyllysine': 'K', 'lysine': 'K'}
    for explorer, cfg in PROBES.items():
        assert explorer in PUBLISHED, explorer
        for p in cfg['probes']:
            assert re.fullmatch(r'[OPQ][0-9][A-Z0-9]{3}[0-9]|[A-NR-Z][0-9]([A-Z][A-Z0-9]{2}[0-9]){1,2}', p['acc']), p
            assert re.fullmatch(r'[A-Z]\d+', p['site']), p
            if explorer in residues:
                assert p['site'][0] == residues[explorer], p
            assert p['gene'], p


def test_the_audited_sites_are_the_ones_the_plan_runs():
    plan = json.loads(
        subprocess.run(
            ['python3', str(REPO / 'tools' / 'ci_plan.py')], capture_output=True, text=True, check=True
        ).stdout
    )
    sites = [m['site'] for m in plan['consistency_matrix']['include']]
    assert sites and set(sites) <= set(PROBES)
    assert {'methylarginine', 'phospho'} <= set(sites)


def _run(tmp_path, observations):
    f = tmp_path / 'obs.json'
    f.write_text(json.dumps(observations))
    return subprocess.run(['node', str(SCRIPT), '--observations', str(f)], capture_output=True, text=True)


def ob(fact, view, value, kind='num', key='FUS R216', route='#a', **extra):
    return {
        'explorer': 'methylarginine',
        'key': key,
        'fact': fact,
        'view': view,
        'route': route,
        'value': value,
        'kind': kind,
        **extra,
    }


@needs_node
def test_agreeing_views_pass(tmp_path):
    run = _run(
        tmp_path,
        [
            ob('sites_per_protein', 'page header', 31),
            ob('sites_per_protein', 'Sites heading', 31),
            ob('writers', 'card', ['prmt5'], 'set'),
            ob('writers', 'row', ['prmt1', 'prmt5'], 'set', partial=False),
            ob('writers', 'table', ['prmt5'], 'set', partial=True),
        ],
    )
    assert run.returncode == 1  # card {prmt5} against row {prmt1, prmt5}, neither partial
    assert 'writers' in run.stderr
    run = _run(
        tmp_path,
        [
            ob('sites_per_protein', 'page header', 31),
            ob('sites_per_protein', 'Sites heading', 31),
            ob('writers', 'row', ['prmt1', 'prmt5'], 'set'),
            ob('writers', 'table', ['prmt5'], 'set', partial=True),
            ob('tcga_all', 'card', None),  # a view that does not show it gives nothing to compare
            ob('tcga_all', 'map', 3),
        ],
    )
    assert run.returncode == 0, run.stderr
    assert '0 mismatches' in run.stderr


@needs_node
def test_a_mismatch_is_one_line_with_the_views_values_and_routes(tmp_path):
    run = _run(
        tmp_path,
        [
            ob('string_partners', 'Interactions card', 562, route='#interactions?q=P62805', key='H4'),
            ob('string_partners', 'Network note', 305, route='#network?q=H4', key='H4'),
            ob('condensates', 'page tile', 12, key='FUS'),
            ob('condensates', 'Proteins row', 12, key='FUS'),
        ],
    )
    assert run.returncode == 1
    lines = [x for x in run.stderr.splitlines() if x.startswith('MISMATCH')]
    assert len(lines) == 1
    assert lines[0] == (
        'MISMATCH methylarginine | H4 | string_partners | Interactions card: 562 vs Network note: 305'
        ' | #interactions?q=P62805 ; #network?q=H4'
    )
    report = json.loads(run.stdout)
    assert report['mismatches'][0]['views'][1] == {'view': 'Network note', 'value': '305', 'route': '#network?q=H4'}


@needs_node
def test_names_are_read_from_the_views_wordings():
    code = (
        'const {splitNames}=require(%r);'
        'console.log(JSON.stringify(['
        "splitNames('PRMT1 +2 in other species · PRMT5, PRMT7 (UniProt)',false),"
        "splitNames('PRMT1 +2 in other species · PRMT5, PRMT7 (UniProt)',true),"
        "splitNames('PRMT1 +2 in other species PRMT7 (T. brucei), prmt-5 (C. elegans)',false),"
        "splitNames('PRMT5 (indirect) · records',false),"
        "splitNames('–',true)]))" % str(SCRIPT)
    )
    out = json.loads(subprocess.run(['node', '-e', code], capture_output=True, text=True, check=True).stdout)
    assert out[0] == {'names': ['prmt1'], 'hidden': 2}
    assert out[1] == {'names': ['prmt1', 'prmt5', 'prmt7'], 'hidden': 2}
    assert out[2] == {'names': ['prmt-5', 'prmt1', 'prmt7'], 'hidden': 0}
    assert out[3] == {'names': ['prmt5'], 'hidden': 0}
    assert out[4] == {'names': [], 'hidden': 0}
