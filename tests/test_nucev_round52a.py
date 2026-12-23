"""RNA and DNA evidence at a site (kit-nucev.js, run in Node): one list of rows draws the level on the card's summary line,
the table, the TSV and the figure. The lanes are the site file's (website.protein.card.evidence.levels); the residue rows
are those the web build writes for TARDBP and FUS (Q13148, P35637), where a crosslink read from one spectrum's several
possible residues is one of several candidates (place: candidate_residue) and one placed on a single residue is not."""

import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest
import yaml

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / 'ptmcontext' / 'web' / 'assets'
SITES = ('methylarginine', 'phospho', 'methyllysine', 'lysine')


def _levels(site='methylarginine'):
    s = yaml.safe_load((ROOT / 'sites' / f'{site}.yaml').read_text())
    return s['website']['protein']['card']['evidence']['levels']


# TARDBP residue rows near R275 and R293 as the build writes them (start, end, kind, source, place)
TARDBP = [
    [264, 408, 'capri_adj_peptide', 'CAPRI', 'in_fragment'],
    [273, 273, 'rna_crosslink', 'RBS-ID; pRBS-ID; pepR-MS', 'at_residue'],
    [273, 293, 'rbrid_region', 'RBR-ID', 'in_region'],
    [275, 275, 'rna_crosslink', 'pRBS-ID', 'candidate_residue'],
    [276, 276, 'rna_crosslink', 'RBS-ID; pRBS-ID; pepR-MS', 'at_residue'],
    [276, 293, 'rbrid_residue', 'RBR-ID', 'in_region'],
    [277, 277, 'rna_crosslink', 'pepR-MS_focused', 'at_residue'],
    [278, 278, 'rna_crosslink', 'RBS-ID; pRBS-ID', 'candidate_residue'],
    [283, 283, 'rna_crosslink', 'RBS-ID', 'candidate_residue'],
    [287, 287, 'rna_crosslink', 'pRBS-ID; pepR-MS_focused', 'at_residue'],
    [288, 288, 'rna_crosslink', 'pRBS-ID', 'candidate_residue'],
]
FUS = [
    [366, 427, 'capri_adj_peptide', 'CAPRI', 'in_fragment'],
    [370, 370, 'rna_crosslink', 'pepR-MS_focused', 'at_residue'],
]
SOURCES = {
    'pRBS-ID': {'cite': 'Bae et al., Nat Commun 12:6026 (2021), re-analyzed by Sha, Kuster & Trendel, bioRxiv (2025)', 'doi': '10.1038/s41467-021-26317-5'},
    'RBS-ID': {'cite': 'Bae et al., Nat Struct Mol Biol 27:678 (2020), re-analyzed by Sha, Kuster & Trendel, bioRxiv (2025)', 'doi': '10.1038/s41594-020-0436-2'},
    'pepR-MS': {'cite': 'Sha, Kuster & Trendel, bioRxiv (2025)', 'doi': '10.1101/2025.09.05.674461'},
    'pepR-MS_focused': {'label': 'pepR-MS (focused sites)', 'cite': 'Sha, Kuster & Trendel, bioRxiv (2025)', 'doi': '10.1101/2025.09.05.674461'},
    'CAPRI': {'cite': 'Panhale et al., Nat Commun 10:2682 (2019)', 'doi': '10.1038/s41467-019-10585-3'},
    'RBDmap': {'cite': 'Castello et al., Mol Cell 63:696 (2016)', 'doi': '10.1016/j.molcel.2016.06.029'},
    'pCLAP': {'cite': 'Mullari et al., J Proteome Res 16:2762 (2017)', 'doi': '10.1021/acs.jproteome.7b00042'},
    'RBR-ID': {'cite': 'Oksuz et al., Mol Cell 83:2449 (2023)', 'doi': '10.1016/j.molcel.2023.06.012'},
}  # fmt: skip


def _run(body: str, site='methylarginine') -> dict:
    script = f"""
global.window = {{}};
global.document = {{ addEventListener: () => {{}} }};
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}})[c]);
const clicks = [];
const T = {json.dumps({'residues': TARDBP, 'residues_fus': FUS})};
const asRows = a => a.map(([start, end, kind, source, place]) => ({{ start, end, kind, source, place }}));
const K = {{ esc, int: String, D: {{ site: {{ id: 'x' }}, tables: {{ residues: {{}}, contacts: {{}}, contacts_near: {{}} }},
    attribute_specs: {{ evidence: {{ kind: 'list', separator: '; ' }} }},
    protein_view: {{ map: {{ sources: {json.dumps(SOURCES)} }}, card: {{ evidence: {{ entries: {{ url: 'https://www.rcsb.org/structure/{{id}}' }},
      sequences: {{ tables: ['contacts', 'contacts_near'], kinds: {{ rna: 'RNA', dna: 'DNA' }} }}, levels: {json.dumps(_levels(site))} }} }} }} }},
  clicks: {{ push: (...a) => clicks.push(...a) }}, TAIL_HEAD: ['data_version'], preamble: () => '# What: rows\\n', tsvTail: () => ['v1'],
  accent: () => '#b45309', PAL: {{ ink: '#111', muted: '#555', line: '#eee', bg: '#fff' }}, NUC: {{ rna: '#7B4FBF', dna: '#B7791F' }}, tw: t => String(t).length * 6,
  exp: {{ menu: (k, a, l) => `<menu ${{k.join()}} ${{a}}>` }},
  card: {{ rows: (tb, n) => asRows(tb[n] || []), at: (tb, n, pos) => (tb[n] || []).filter(r => r.position === pos) }},
  figureFrame: o => ({{ svg: o.body + o.keySvg, key: o.keySvg, W: o.W, H: o.bodyH, bodyEnd: o.bodyH, title: o.title, note: o.note }}), exportFigure: () => {{}} }};
eval(require('fs').readFileSync({json.dumps(str(ASSETS / 'kit-nucev.js'))}, 'utf8')); window.PTMC_MODULES.forEach(m => m(K));
const ctx = (gene, pos, res, flags = [], contacts = [], seq = '') => ({{ gene, acc: 'Q', pos, label: 'R' + pos, seq, shown: q => q,
  tb: {{ residues: res, contacts }}, attr: n => (n === 'evidence' ? flags.join('; ') : '') }});
{body}"""
    done = subprocess.run(['node', '-e', script], capture_output=True, text=True, check=True)
    return json.loads(done.stdout)


NODE = pytest.mark.skipif(not shutil.which('node'), reason='needs Node')
T275 = "ctx('TARDBP', 275, T.residues, ['rbdmap_fragment', 'pclap_peptide', 'capri_adj_peptide'])"
T293 = "ctx('TARDBP', 293, T.residues, ['rbdmap_fragment', 'pclap_lysc_region'])"


@NODE
def test_tardbp_r275_is_one_of_several_candidate_residues_and_says_so_on_its_summary_line():
    out = _run(f'const c = {T275}; console.log(JSON.stringify({{ s: K.nuc.summary(c), r: K.nuc.rows(c) }}));')
    assert out['s'] == 'RNA: one of several residues · DNA: none recorded'
    xl = next(r for r in out['r']['rows'] if r['id'] == 'xl_rna')
    assert (xl['result'], xl['precision'], xl['position'], xl['distance']) == ('candidate', 'residue', 'R275', 0)
    assert [s['label'] for s in xl['sources']] == ['Bae 2021']
    assert xl['sources'][0]['url'] == 'https://doi.org/10.1038/s41467-021-26317-5'


@NODE
def test_tardbp_r293_is_in_a_peptide_and_the_candidates_beside_it_are_listed_with_their_distance():
    out = _run(f'const c = {T293}; console.log(JSON.stringify({{ s: K.nuc.summary(c), r: K.nuc.rows(c) }}));')
    assert out['s'] == 'RNA: in a peptide · DNA: none recorded'
    rows = {r['id']: r for r in out['r']['rows']}
    assert rows['pep_rbrid']['result'] == 'yes' and rows['pep_rbrid']['position'] == '276–293'
    assert rows['xl_rna']['result'] == 'none recorded'
    near = rows['xl_rna_near']
    assert near['position'].split('; ') == ['283 (one of several)', '287', '288 (one of several)']  # in residue order
    assert near['distance'].split('; ') == ['−10', '−6', '−5']


@NODE
def test_a_crosslink_placed_on_one_residue_is_a_level_one_yes_and_a_neighbor_does_not_count_as_the_site():
    out = _run(
        """const a = ctx('TARDBP', 276, T.residues), f = ctx('FUS', 371, T.residues_fus, ['capri_adj_peptide']);
        console.log(JSON.stringify({ a: K.nuc.rows(a), fs: K.nuc.summary(f), fr: K.nuc.rows(f), near: K.nuc.crosslinkNearOnly(f, 'rna_crosslink'),
          here: K.nuc.crosslinkNearOnly(a, 'rna_crosslink') }));"""
    )
    assert out['a']['levels']['rna'] == 1 and not out['here']
    xl = next(r for r in out['a']['rows'] if r['id'] == 'xl_rna')
    assert xl['result'] == 'yes' and xl['marks'][0]['mark'] == 'placed'
    # FUS R371: the crosslink is on 370, so the site has none of its own and an "RNA-crosslinked peptide" tag is not earned
    assert out['near'] is True
    rows = {r['id']: r for r in out['fr']['rows']}
    assert rows['xl_rna']['result'] == 'none recorded' and rows['xl_rna_near']['distance'] == '−1'
    assert out['fs'] == 'RNA: in or beside a bound fragment · DNA: none recorded'


@NODE
def test_a_pdb_contact_within_4_angstrom_is_at_this_residue_and_a_site_with_nothing_says_none_recorded():
    out = _run(
        """const c = ctx('FUS', 371, T.residues_fus, [], [{ position: 371, kind: 'rna', entry: '6gbm', distance: '3.18', offset: '' },
          { position: 371, kind: 'rna', entry: '6snj', distance: '2.57', offset: '' }, { position: 371, kind: 'rna', entry: '1abc', distance: '3.0', offset: '2' }]);
        const none = ctx('TARDBP', 100, T.residues);
        console.log(JSON.stringify({ c: K.nuc.rows(c), none: K.nuc.summary(none), nr: K.nuc.rows(none) }));"""
    )
    pdb = next(r for r in out['c']['rows'] if r['id'] == 'pdb_rna')
    assert (
        pdb['result'] == 'yes' and pdb['position'] == 'PDB 6SNJ, distance 2.6 Å'
    )  # the closest entry; a neighbor's contact (offset) is not the site's
    assert out['c']['levels']['rna'] == 1
    assert out['none'] == 'RNA: none recorded · DNA: none recorded'
    assert all(r['result'] == 'none recorded' for r in out['nr']['rows'])  # never "no" or "not measured"
    assert not {r['result'] for r in out['nr']['rows']} & {'no', 'not measured'}


@NODE
def test_the_figure_the_table_and_the_tsv_carry_the_same_rows_and_no_rbdmap_or_pclap_extent_is_written():
    out = _run(
        f"""const cs = [{T275}, {T293}];
        const f = K.nuc.figure(cs), t = K.nuc.tsv(cs), h = K.nuc.tableHtml(cs.map(c => K.nuc.rows(c)));
        console.log(JSON.stringify({{ svg: f.svg, key: f.key, t, h, rows: cs.map(c => K.nuc.rows(c)) }}));"""
    )
    tsv = [r.split('\t') for r in out['t'].rstrip('\n').split('\n') if not r.startswith('#')]
    assert 'RBDmap' in out['t'] and 'Castello 2016' in out['t'] and 'Mullari 2017' in out['t']  # a yes has its source
    assert tsv[0][:10] == [
        'uniprot_accession', 'site', 'uniprot_position', 'measured', 'result', 'precision', 'measured_position', 'distance_aa',
        'source', 'reference',
    ]  # fmt: skip
    ids_tsv = [(s['site'], r['id']) for s in out['rows'] for r in s['rows']]
    drawn = re.findall(r'<g data-row="([^"]+)" data-site="([^"]+)"', out['svg'])
    assert sorted((s, i) for i, s in drawn) == sorted(ids_tsv) and len(tsv) - 1 == len(ids_tsv)
    assert len(re.findall(r'data-nuc-row=', out['h'])) == len(ids_tsv)
    for row in tsv[1:]:
        if 'RBDmap' in row[1] or 'pCLAP' in row[1]:
            assert row[2] == 'yes' and row[4] == 'extent not shown'
    for s in out['rows']:
        for r in s['rows']:
            if r['lane'] in ('yes_rbdmap', 'yes_pclap'):
                assert all(m['a'] == m['b'] for m in r['marks'])  # a mark at the site, never a stretch
    assert 'on this residue alone' in out['key'] and 'peptide' in out['key'] and 'region' in out['key']
    assert (
        'one of several residues' in out['key']
    )  # the outline is drawn (R275, candidates beside it): the key names it


@NODE
def test_the_key_names_only_the_marks_the_figure_draws():
    out = _run("const f = K.nuc.figure([ctx('TARDBP', 100, T.residues)]); console.log(JSON.stringify({ key: f.key }));")
    assert out['key'] == ''


@NODE
def test_a_far_apart_site_is_left_out_of_the_figure_window_but_not_out_of_the_tsv():
    out = _run(
        """const cs = [ctx('TARDBP', 275, T.residues), ctx('TARDBP', 400, T.residues)];
        console.log(JSON.stringify({ n: K.nuc.figureSites(cs).length, w: K.nuc.window(K.nuc.figureSites(cs)), t: K.nuc.tsv(cs).trim().split('\\n').filter(l => l[0] !== '#').length - 1 }));"""
    )
    assert out['n'] == 1 and out['w']['b'] - out['w']['a'] <= 60
    assert out['t'] == 2 * 15  # the same rows for each site


def test_every_site_file_carries_the_same_lanes_and_the_placed_rule_on_its_residue_tables():
    base = _levels()
    for site in SITES:
        s = yaml.safe_load((ROOT / 'sites' / f'{site}.yaml').read_text())
        lv = _levels(site)
        same = [x for x in lv['lanes'] if x['how'] != 'flag']  # RBDmap and pCLAP: the methylarginine explorer only
        assert same == [x for x in base['lanes'] if x['how'] != 'flag'], site
        assert {k: v for k, v in lv.items() if k not in ('lanes', 'flags')} == {
            k: v for k, v in base.items() if k not in ('lanes', 'flags')
        }, site
        tables = s['website']['tables']
        for name in ('residues', 'chain_evidence'):
            assert tables[name]['placed']['role'] == 'rna_crosslinks_single', (site, name)
            assert s['inputs']['rna_crosslinks_single'], site
        assert tables['residues']['columns']['place'] == 'localisation'


def test_placed_turns_the_crosslinks_no_unit_places_alone_into_candidates_and_leaves_the_rest():
    import pandas as pd

    from ptmcontext.web import tables as T

    frame = pd.DataFrame(
        {
            'acc': ['Q', 'Q', 'Q', 'Q'],
            'start': ['273', '275', '275', '9'],
            'type': ['rna_crosslink', 'rna_crosslink', 'dna_crosslink', 'capri_adj_peptide'],
            'loc': ['at_residue', 'at_residue', 'at_residue', 'in_fragment'],
        }
    )
    spec = {
        'columns': {'accession': 'acc', 'start': 'start'},
        'placed': {'role': 'r', 'kind': 'rna_crosslink', 'type_column': 'type', 'column': 'loc', 'was': 'at_residue', 'becomes': 'candidate_residue'},
    }  # fmt: skip
    T.PLACED.clear()
    assert T._place(spec, frame)['loc'].tolist() == ['at_residue'] * 3 + ['in_fragment']  # role not read: unchanged
    T.PLACED['r'] = {('Q', 273)}
    try:
        assert T._place(spec, frame)['loc'].tolist() == ['at_residue', 'candidate_residue', 'at_residue', 'in_fragment']
    finally:
        T.PLACED.clear()


def test_a_scale_row_exists_only_where_the_explorer_loads_its_input():
    """A row says "none recorded" only for data the explorer reads: a lane on a kind the residue table or the evidence attribute
    does not carry would be a false none (RBDmap and pCLAP are read by the methylarginine explorer only)."""
    for site in SITES:
        s = yaml.safe_load((ROOT / 'sites' / f'{site}.yaml').read_text())
        w = s['website']
        loaded = set(w['tables']['residues']['include'][0]['in'])
        flags = set((s['marks'].get('attributes', {}).get('evidence') or {}).get('values', {}))
        lv = w['protein']['card']['evidence']['levels']
        for lane in lv['lanes']:
            if lane['how'] == 'flag':
                assert set(lane['values']) & flags, (site, lane['id'])
                assert lv.get('flags'), (site, lane['id'])
            elif lane['how'] in ('residue', 'span'):
                assert set(lane['kinds']) <= loaded, (site, lane['id'])
        if site != 'methylarginine':
            assert not [x for x in lv['lanes'] if x['how'] == 'flag'] and 'flags' not in lv, site
            text = (ROOT / 'sites' / f'{site}.yaml').read_text()
            assert 'RBDmap and pCLAP evidence' not in text


def test_the_figure_credits_the_sequence_the_domains_and_the_structures():
    """The RNA/DNA figure draws the UniProt sequence, InterPro domains and PDB contacts, besides its rows' studies."""
    import yaml

    root = Path(__file__).resolve().parents[1]
    for site in ('methylarginine', 'phospho', 'lysine', 'methyllysine'):
        cites = yaml.safe_load((root / f'sites/{site}.yaml').read_text())['website']['figure_cites']['rna_dna_contact']
        assert {'10.1093/nar/gkae1010', '10.1093/nar/gkae1082', '10.1093/nar/gkac1077'} == set(cites), site
    assert "figDois?.('rna_dna_contact')" in (root / 'ptmcontext/web/assets/kit-nucev.js').read_text()


@NODE
def test_a_contact_of_a_residue_beside_the_site_is_a_row_of_its_own_and_gives_the_site_no_level():
    # H3 K27 (UniProt 28): the DNA contact is of R26, two residues before it
    out = _run(
        """const near = [{ position: 28, kind: 'dna', offset: -2, entry: '9ymf', entries: 12 }];
        const seq = 'M'.repeat(25) + 'R' + 'A' + 'K' + 'S'.repeat(40);
        const r = K.nuc.rows(ctx('H3', 28, [], [], near, seq));
        const dna = r.rows.filter((x) => x.lane === 'pdb_dna');
        console.log(JSON.stringify({ dna, levels: r.levels }));""",
        'methyllysine',
    )
    at, near = out['dna']
    assert at['result'] == 'none recorded'
    assert near['result'] == 'yes' and near['position'] == 'R26 (PDB 9YMF)'
    assert [m['a'] for m in near['marks']] == [26]
    assert near['sources'][0]['url'].endswith('/9ymf')
    assert out['levels'] == {}


def test_the_names_on_one_proteins_cell_map_are_wrapped_at_the_size_they_are_drawn():
    js = (ASSETS / 'kit-cell.js').read_text()
    assert 'const [NF, VF] = ONE ? [18, 15.5] : [14, 13];' in js
    css = js.replace("' +\n      '", '')
    assert '.cell-onep .cd-name{font-size:18px}' in css and '.cd-val{font-size:15.5px}' in css
