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
    'methylarginine': {'H4 R3', 'FUS R216', 'TP53 R337', 'HNRNPA1 R194', 'H4 R19', 'TP53 R110'},
    'phospho': {'AKT1 S473', 'H4 S1', 'H3C1 S11', 'H3C1 S10'},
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
        "splitNames('–',true),"
        "splitNames('No human writer · 2 in other species ▸PRMT11 (A. thaliana), PRMT12 (A. thaliana)',true),"
        "splitNames('No human writer · 2 in other species ▸',true),"
        "splitNames('No human writer · 2 in other species · PRMT11 (A. thaliana), PRMT12 (A. thaliana)',true)]))"
        % str(SCRIPT)
    )
    out = json.loads(subprocess.run(['node', '-e', code], capture_output=True, text=True, check=True).stdout)
    assert out[0] == {'names': ['prmt1'], 'hidden': 2}
    assert out[1] == {'names': ['prmt1', 'prmt5', 'prmt7'], 'hidden': 2}
    assert out[2] == {'names': ['prmt-5', 'prmt1', 'prmt7'], 'hidden': 0}
    assert out[3] == {'names': ['prmt5'], 'hidden': 0}
    assert out[4] == {'names': [], 'hidden': 0}
    # a closed fold, an open one, and a download's cell (parts after " · "): the glyph and "No human writer" are not names
    assert out[5] == {'names': ['prmt11', 'prmt12'], 'hidden': 0}
    assert out[6] == {'names': [], 'hidden': 2}
    assert out[7] == {'names': ['prmt11', 'prmt12'], 'hidden': 0}


@needs_node
def test_a_swapped_track_row_and_a_glyph_in_a_download_are_mismatches(tmp_path):
    key = 'TP53 R337 Tumors (TCGA)'
    run = _run(
        tmp_path,
        [
            ob('track_row_changes', 'map row Tumors (TCGA): ticks', ['C', 'L'], 'set', key=key),
            ob('track_row_changes', 'map row Tumors (TCGA): labels', ['C'], 'set', key=key, partial=True),
            ob('track_row_changes', 'Sites TSV tcga_changes', ['C', 'H', 'L', 'P', 'S'], 'set', key=key),
            ob('tsv_hygiene', 'rule: none', 0, key='H4 Sites TSV'),
            ob('tsv_hygiene', 'Sites TSV: 1 cell, writer of R19: "No human writer ▸"', 1, key='H4 Sites TSV'),
        ],
    )
    assert run.returncode == 1
    lines = [x for x in run.stderr.splitlines() if x.startswith('MISMATCH')]
    assert len(lines) == 2 and any('track_row_changes' in x for x in lines) and any('tsv_hygiene' in x for x in lines)
    run = _run(
        tmp_path,
        [
            ob('track_row_changes', 'map row Tumors (TCGA): ticks', ['C', 'H', 'L', 'P', 'S'], 'set', key=key),
            ob('track_row_changes', 'map row Tumors (TCGA): labels', ['C', 'H'], 'set', key=key, partial=True),
            ob('track_row_changes', 'Sites TSV tcga_changes', ['C', 'H', 'L', 'P', 'S'], 'set', key=key),
            ob('tsv_hygiene', 'rule: none', 0, key='H4 Sites TSV'),
            ob('tsv_hygiene', 'Sites TSV: 0 cells', 0, key='H4 Sites TSV'),
        ],
    )
    assert run.returncode == 0, run.stderr


def test_the_audit_opens_its_probes_one_after_another_in_one_browser():
    text = SCRIPT.read_text()
    assert text.count('chromium.launch(') == 1 and 'Promise.all(ex.probes' not in text


def test_the_map_names_the_row_of_each_change_label_and_the_sites_download_has_the_counts():
    """track_row_changes reads a label's row from its data-row, not from where the text is drawn; the counts behind the
    map's ×N and the site table's N are columns of the Sites download under the release's own names."""
    kit_map = (REPO / 'ptmcontext' / 'web' / 'assets' / 'kit-map.js').read_text()
    assert kit_map.count('data-row="${esc(rowName)}"') == 1
    assert (
        'labelAt(xx, mid, vt, right, ticksX, row[1])' in kit_map and ') => X(x[1])),\n              row[1]\n' in kit_map
    )
    site = (REPO / 'sites' / 'methylarginine.yaml').read_text()
    for name in ('tcga_change_tumours', 'depmap_change_lines'):
        assert f'{{name: {name}, table: site, column: {name}}}' in site


CARD_BLOCK = (
    'In cancers\nR3C ×4, R3G ×2, R3K, R3Q, R3W in 9 tumors (TCGA)\n'
    'at this arginine: 9 · without hypermutated: 6 · protein average per arginine: 4.9\n'
    'R3L in 1 cell line (DepMap)\nat this arginine: 1\n'
    'Inherited variants (ClinVar, gnomAD)\nClinVar: 6 variants, 0 pathogenic or likely pathogenic\ngnomAD: 40 variants\n'
    'Changes vs expected\nTCGA 6 observed changes (9 in all) · observed/expected 2.8 (p 0.017, q 1.00) · '
    'DepMap 1 observed change · observed/expected 1.4 (p 0.53, q 1.00) · '
    'ClinVar 6 observed variants · observed/expected 1.4 (count only) · '
    'gnomAD 40 observed variants · observed/expected 1.9 (p 1.4e−4, q 0.13)'
)


@needs_node
def test_the_mutations_block_is_read_the_same_from_the_card_and_the_mutations_page():
    code = (
        'const {mutFacts,rankedRows}=require(%r);'
        'console.log(JSON.stringify({m:mutFacts(%s),r:rankedRows(%s,"H4","R3")}))'
        % (
            str(SCRIPT),
            json.dumps(CARD_BLOCK),
            json.dumps(
                'gnomAD variants, ranked by p\nH4\tR3 (UniProt R4)\t40\t1.9\t1.00\t22\t\nTumors (TCGA), ranked by p\nH4\tR3\t6\t2.8\t1.00\t2.1\t'
            ),
        )
    )
    out = json.loads(subprocess.run(['node', '-e', code], capture_output=True, text=True, check=True).stdout)
    got = {(f['fact'], f['via']): f['value'] for f in out['m']}
    assert got[('tcga_filtered', 'changes vs expected')] == 6
    assert got[('tcga_all', 'changes vs expected (in all)')] == got[('tcga_all', 'in cancers')] == 9
    assert got[('depmap_all', 'in cancers')] == 1 and got[('depmap_filtered', 'changes vs expected')] == 1
    assert got[('gnomad', 'changes vs expected')] == got[('gnomad', 'inherited variants')] == 40
    assert got[('clinvar', 'changes vs expected')] == got[('clinvar', 'inherited variants')] == 6
    assert got[('oe_tcga', 'changes vs expected')] == '2.8' and got[('p_tcga', 'changes vs expected')] == '0.017'
    assert got[('q_gnomad', 'changes vs expected')] == '0.13' and ('q_clinvar', 'changes vs expected') not in got
    rows = {(f['fact']): f['value'] for f in out['r']}
    # the gnomAD table ranks the lower tail, so its q is not the card's; its count and observed/expected are
    assert rows['tcga_filtered'] == 6 and rows['oe_tcga'] == '2.8' and rows['q_tcga'] == '1.00'
    assert rows['gnomad'] == 40 and rows['oe_gnomad'] == '1.9' and 'q_gnomad' not in rows


def test_the_audit_opens_the_mutations_page_at_the_probe_site():
    src = SCRIPT.read_text()
    assert 'mut: `#mutations?q=${acc}:${site}`' in src and 'mutFacts(mp.block)' in src


@needs_node
def test_the_row_a_source_link_lands_on_is_read_as_the_cards_facts():
    code = (
        'const {landedFacts,srcKeyOf,fq}=require(%r);'
        'console.log(JSON.stringify({k:["TCGA","DepMap","gnomAD","ClinVar","x"].map(srcKeyOf),'
        'a:landedFacts("tcga","H4\\tR3 (UniProt R4)\\t6\\t2.8\\t1.00\\t2.1","H4","R3",[{site:"R3 (UniProt R4)",p_more:"0.0171"}]),'
        'g:landedFacts("gnomad","H4\\tR3\\t40\\t1.9\\t0.13\\t22","H4","R3",[{site:"R3",p_more:"0.5"}]),'
        'b:landedFacts("tcga","H4\\tR3\\t6\\t0.5\\t1.00\\t2.1","H4","R3",[{site:"R3",p_more:""}]),'
        'f:[0.0171,0.00014,0.0499,0.31,0].map(fq)}))' % str(SCRIPT)
    )
    out = json.loads(subprocess.run(['node', '-e', code], capture_output=True, text=True, check=True).stdout)
    assert out['k'] == ['tcga', 'depmap', 'gnomad', 'clinvar', None]
    a = {f['fact']: f['value'] for f in out['a']}
    assert a == {'tcga_filtered': 6, 'oe_tcga': '2.8', 'q_tcga': '1.00', 'p_tcga': '0.017'}
    # the gnomAD table ranks the lower tail: its q and p are not the card's
    assert {f['fact']: f['value'] for f in out['g']} == {'gnomad': 40, 'oe_gnomad': '1.9'}
    # a blank p in the download (the release keeps the upper-tail p for a site with more than expected) is not read as 0
    assert 'p_tcga' not in {f['fact'] for f in out['b']}
    assert out['f'] == ['0.017', '1.4e−4', '< 0.05', '0.31', '< 1e−300']


def test_the_audit_follows_each_source_link_of_the_card():
    src = SCRIPT.read_text()
    assert 'sc.querySelectorAll(\'#sc-variants dd a[href^="#mutations"]\')' in src
    assert 'landedFacts(key, st.row, gene, site, tsv)' in src and "'linked_source_' + key" in src


@needs_node
def test_a_p_in_a_download_is_read_to_the_digits_the_page_prints_and_a_blank_is_a_mismatch(tmp_path):
    tsv = (
        '# Exported\nrank\tgene\taccession\tsite\tp_more\tq_more\n1\tH4\tP62805\tR3\t0.017\t1\n'
        '3\tH4\tP62805\tR35\t0.6397\t1\n4\tH4\tP62805\tR67\t\t1\n'
    )
    code = (
        'const {tsvP}=require(%r);console.log(JSON.stringify([tsvP(%s,"H4","R35"),tsvP(%s,"H4","R67"),tsvP(%s,"H4","R9")]))'
        % (str(SCRIPT), json.dumps(tsv), json.dumps(tsv), json.dumps(tsv))
    )
    out = json.loads(subprocess.run(['node', '-e', code], capture_output=True, text=True, check=True).stdout)
    assert out == ['0.6397', '', None]
    same = [ob('p_tcga', 'card rows', '0.64', 'p', key='H4 R35'), ob('p_tcga', 'TSV', '0.6397', 'p', key='H4 R35')]
    assert _run(tmp_path, same).returncode == 0
    blank = [ob('p_tcga', 'card rows', '0.64', 'p', key='H4 R35'), ob('p_tcga', 'TSV', '', 'p', key='H4 R35')]
    run = _run(tmp_path, blank)
    assert run.returncode == 1 and 'p_tcga | card rows: 0.64 vs TSV: ' in run.stderr


@needs_node
def test_the_partners_of_a_site_are_read_from_the_card_summary_and_the_interactions_chip(tmp_path):
    code = (
        'const {cardPartners,chipPartners}=require(%r);console.log(JSON.stringify([cardPartners("28 partners, 26 papers · methylates the site (enzyme): 3"),'
        'cardPartners("1 partner, 1 paper"),cardPartners("nothing"),chipPartners(["whole protein","23 partners","21 solved structures"]),chipPartners(["1 partner"]),chipPartners([])]))'
        % str(SCRIPT)
    )
    out = json.loads(subprocess.run(['node', '-e', code], capture_output=True, text=True, check=True).stdout)
    assert out == [28, 1, None, 23, 1, None]
    run = _run(
        tmp_path,
        [
            ob('site_partners', 'site card records summary', 28, key='H4 R3'),
            ob('site_partners', 'Interactions tab chip', 23, key='H4 R3'),
        ],
    )
    assert (
        run.returncode == 1
        and 'site_partners | site card records summary: 28 vs Interactions tab chip: 23' in run.stderr
    )


def test_the_audit_compares_the_overview_tiles_more_with_the_classes_the_page_outlines():
    src = SCRIPT.read_text()
    assert "'tile_more'" in src and 'more-mark' in src and 'tmore' in src


def _call(expression):
    script = f'const C = require({json.dumps(str(SCRIPT))}); console.log(JSON.stringify({expression}));'
    done = subprocess.run(['node', '-e', script], capture_output=True, text=True)
    assert done.returncode == 0, done.stderr
    return json.loads(done.stdout)


@needs_node
def test_a_column_of_a_table_by_protein_is_counted_for_the_protein_alone():
    # the Sites filter of a question's or an attribute's column; a page table's column has none
    columns = [
        {'analysis': 'q', 'classes': ['a', 'b c']},
        {'attribute': 'e', 'values': ['x']},
        {'table': 't', 'column': 'kind', 'values': ['k']},
    ]
    assert _call(f'{json.dumps(columns)}.map(C.byProteinFilter)') == ['a:q~a|b%20c', 't:e~x', None]
    # a table's column: the protein's sites with a row of its kinds, each site once
    table = {
        'columns': [{'name': 'kind'}],
        'rows': [[0, 5, 'k'], [0, 5, 'k'], [0, 7, 'other'], [0, 9, 'k'], [1, 7, 'k']],
    }
    assert _call(f"C.tableCount({json.dumps(table)}, 0, [5, 5, 7, 8], 'kind', ['k'])") == 1


@needs_node
def test_the_tables_by_protein_are_read_for_two_proteins_even_with_one_probed():
    proteins = [['P1', 'A', 'a', 100, 2], ['P2', 'B', 'b', 100, 9], ['P3', 'C', 'c', 100, 5]]

    def pair(probes):
        rows = [{'acc': a} for a in probes]
        return _call(f'C.byProteinPair({json.dumps(rows)}, {json.dumps(proteins)})')

    assert pair(['P1', 'P1', 'P3']) == ['P1', 'P3']
    assert pair(['P1', 'P1']) == ['P1', 'P2']
