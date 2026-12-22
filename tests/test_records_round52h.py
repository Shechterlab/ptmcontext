"""The partners at a site say which mark they are about (kit-sitecard.js, run in Node): H3 K27 in methyllysine, AKT1
S473, TP53 S15 and the lines that name them."""

from __future__ import annotations

import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest
import yaml

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'ptmcontext' / 'web' / 'assets'
needs_node = pytest.mark.skipif(not shutil.which('node'), reason='needs Node')

COLS = [
    'position',
    'group',
    'partner',
    'partner_name',
    'partner_accession',
    'partner_kind',
    'species',
    'source',
    'id',
    'method',
    'state',
    'state_detail',
    'pubmed',
]


def _records_config(site: str) -> dict:
    return yaml.safe_load((ROOT / 'sites' / f'{site}.yaml').read_text())['website']['protein']['card']['records']


def _run(body: str, site: str = 'methyllysine', extra_card: dict | None = None):
    rc = _records_config(site)
    rc['table'] = 'rec'
    view = {'card': {'records': rc, **(extra_card or {})}}
    script = f"""
global.window = {{}}; global.document = {{ getElementById: () => null, addEventListener: () => {{}} }};
eval(require('fs').readFileSync({json.dumps(str(ASSETS / 'kit-papers.js'))}, 'utf8'));
eval(require('fs').readFileSync({json.dumps(str(ASSETS / 'kit-sitecard.js'))}, 'utf8'));
const D = {{ protein_view: {json.dumps(view)}, tables: {{ rec: {{ columns: {json.dumps(COLS)} }} }}, attribute_specs: {{}}, words: {{}} }};
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}})[c]);
const K = {{ D, W: D.words, esc, int: n => String(n), cap: t => String(t)[0].toUpperCase() + String(t).slice(1), clicks: [],
  link: (v, a, o) => '#' + v + '/' + a + (o && o.open ? '?open=' + o.open : ''), exp: {{ label: k => k }}, map: {{}}, preamble: () => '', CIT: {{}},
  download: () => {{}}, prot: {{ byName: n => ({{ PPP2CA: 'P67775', PPP2R1A: 'P30153' }})[n] || '' }} }};
window.PTMC_MODULES[0](K);
window.PTMC_MODULES[1](K);
{body}"""
    return json.loads(subprocess.run(['node', '-e', script], capture_output=True, text=True, check=True).stdout)


def _rec(group, partner, acc, species, id_, state, detail, name=''):
    return [28, group, partner, name or partner, acc, 'protein', species, 'PDB', id_, 'X-ray, 2.0 Å', state, detail, '']


H = 'Homo sapiens'
CT = 'Thermochaetoides thermophila DSM 1495'
# H3 K27 (UniProt K28) in methyllysine: the records of the release's table, as they stand
H3K27 = [
    _rec('binds_modified', 'CDYL2', 'Q8N8U2', H, '6v2h', 'Kme3', 'M3L modelled'),
    _rec('binds_modified', 'EED', 'O75530', H, '7td5', 'Kme3', 'M3L modelled'),
    _rec('binds_modified', 'EED', 'G0S8H7', CT, '5wfc', 'Kme3', 'M3L modelled'),
    _rec('binds_modified', 'EZH2', 'G0SDW4', f'{H}, {CT}', '5kkl', 'Kme3', 'M3L modelled', 'Putative uncharacterized protein,Histone H3.1 peptide'),
    _rec('binds_modified', 'SUZ12', 'G0RYC6', f'{H}, {CT}', '5kkl', 'Kme3', 'M3L modelled', 'Putative uncharacterized protein,Histone H3.1 peptide'),
    _rec('binds_modified', 'MLLT1', 'Q03111', H, '5j9s', 'Kac', 'ALY modelled'),
    _rec('binds_modified', 'YEATS4', 'O95619', 'Escherichia coli, Homo sapiens', '8iiz', 'Kac', 'ALY modelled', 'Maltodextrin-binding protein,YEATS domain-containing protein 4'),
    _rec('binds_modified', 'malE', 'P0AEX9', 'Escherichia coli, Homo sapiens', '8iiz', 'Kac', 'ALY modelled', 'Maltodextrin-binding protein,YEATS domain-containing protein 4'),
    _rec('binds_other_residue', 'YEATS2', 'Q9ULM3', H, '5iql', 'other_residue', 'KCR modelled'),
    _rec('binds_unmodified', 'KDM6B', 'O15054', H, '5oy3', 'lysine', 'LYS modelled'),
]  # fmt: skip


def _card(rows, site='methyllysine', pos=28, label='K27'):
    return _run(
        f"""
const tb = {{ rec: {json.dumps(rows)}, _s: [] }};
const c = {{ acc: 'P68431', pos: {pos}, label: '{label}', tb, gene: 'H3', isListed: () => false, shown: n => n - 1 }};
const items = K.card.summaryItems(c, {{}});
console.log(JSON.stringify({{
  reader: items.find(x => /structure with|Binding/.test(x[0]))?.[1] || '',
  readerLabel: items.find(x => /structure with|Binding/.test(x[0]))?.[0] || '',
  block: K.card.recordsBlock(c),
  tsv: K.card.recordsTsv(c),
  n: K.card.partnerCount(c),
}}));""",
        site,
    )


@needs_node
def test_the_summary_counts_only_this_explorers_marks_and_names_other_species():
    out = _card(H3K27)
    assert 'In a structure with Kme1, Kme2 or Kme3' in re.sub('<[^>]+>', '', out['readerLabel'])
    text = re.sub(r'<[^>]+>', '', out['reader'])
    assert text.startswith('2: CDYL2')  # the human Kme3 partners: CDYL2, EED (two human, not the Kac binders)
    assert 'MLLT1' not in text and 'malE' not in text and 'YEATS4' not in text  # Kac binders are not Kme binders
    # the other organisms are folded and named: EED (5wfc), EZH2 and SUZ12 (a chain of more than one organism)
    assert '+3 in other species' in text
    assert 'T. thermophila' in text and 'E. coli' not in text


@needs_node
def test_the_table_groups_by_state_with_species_and_state_columns():
    out = _card(H3K27)
    heads = re.findall(r'<summary><b>([^<]+)</b>', out['block'])
    assert heads[:2] == ['With Kme3', 'With Kac (acetylated)']  # the explorer's own mark first
    assert 'With Kcr (crotonyl)' in heads  # KCR is a modified lysine, not a variant
    assert heads.index('With Kcr (crotonyl)') > heads.index('With Kac (acetylated)')
    assert '<th>Species</th>' in out['block'] and '<th>State</th>' in out['block']
    kme = out['block'].split('With Kme3')[1].split('</details>')[0]
    assert kme.index('CDYL2') < kme.index('EED') < kme.rindex('T. thermophila')  # human proteins first
    assert 'Binds the modified residue' not in out['block']


@needs_node
def test_nothing_is_dropped_and_the_state_and_species_are_in_the_tsv():
    out = _card(H3K27)
    lines = out['tsv'].splitlines()
    head = next(i for i, x in enumerate(lines) if x.startswith('site\t'))
    cols = lines[head].split('\t')
    assert 'state' in cols and 'species' in cols
    assert len(lines) - head - 1 == len(H3K27)
    rows = [dict(zip(cols, x.split('\t'))) for x in lines[head + 1 :]]
    assert {r['state'] for r in rows if r['id'] == '5iql'} == {'Kcr'}


@needs_node
def test_a_chain_made_of_two_proteins_is_labeled_not_dropped():
    out = _card(H3K27)
    blk = out['block']
    assert blk.count('fusion chain') >= 4  # YEATS4 and malE (8iiz), EZH2 and SUZ12 (5kkl)
    assert 'also holds malE' in blk and 'also holds YEATS4' in blk
    assert 'malE' in blk  # the row stays


@needs_node
def test_the_lysine_explorer_has_kac_among_its_own_marks():
    out = _card(H3K27, site='lysine')
    heads = re.findall(r'<summary><b>([^<]+)</b>', out['block'])
    assert heads[0] == 'With Kac (acetylated)' and heads.index('With Kme3') > heads.index('With Kac (acetylated)')
    text = re.sub(r'<[^>]+>', '', out['reader'])
    assert 'MLLT1' in text and 'CDYL2' not in text


AKT = [
    [
        473,
        'binds_other_residue',
        'MTOR',
        'Serine/threonine-protein kinase mTOR',
        'P42345',
        'protein',
        H,
        'PDB',
        '9zbk',
        'cryo-EM, 2.60 Å',
        'other_residue',
        'CYS modelled',
        '41308123',
    ]
]


@needs_node
def test_a_variant_residue_is_not_the_unmodified_residue():
    out = _run(
        f"""
const tb = {{ rec: {json.dumps(AKT)}, _s: [] }};
const c = {{ acc: 'P31749', pos: 473, label: 'S473', tb, gene: 'AKT1', isListed: () => false, shown: n => n }};
console.log(JSON.stringify({{ block: K.card.recordsBlock(c) }}));""",
        'phospho',
    )['block']
    text = re.sub(r'<[^>]+>', ' ', out)
    assert 'Binds the unmodified residue' not in text
    assert 'unmodified residue: 1' not in text
    assert 'Binds a mutated or variant residue there (PDB)' in text and '1 partner' in text


@needs_node
def test_a_contact_distance_is_labeled_as_a_distance():
    out = _run(
        """
const c = { acc: 'P35637', pos: 328, label: 'R328', tb: {}, gene: 'FUS', isListed: () => false, shown: n => n };
const b = { kind: 'rna', entry: '6gbm', dist: 2.8 };
console.log(JSON.stringify({ phrase: K.card.contact.phrase(b), line: K.card.contact.line(c) }));""",
        'methylarginine',
    )
    assert 'distance 2.8 Å' in out['phrase']
    src = (ASSETS / 'kit-sitecard.js').read_text()
    assert ', distance ${b.dist.toFixed(1)} Å' in src  # the card's line


@needs_node
def test_a_gene_word_joined_by_and_gets_its_spaces_back():
    out = _run(
        """
console.log(JSON.stringify([
  K.card.uniText('Loss of interaction with PPP2R5C, PPP2CAANDPPP2R1A.'),
  K.card.uniText('Strand and sandwich BRANDON'),
  K.card.uniText('Loss of interaction with PPP2R5C and PPP2R1A.'),
]));"""
    )
    assert out[0] == 'Loss of interaction with PPP2R5C, PPP2CA and PPP2R1A.'
    assert out[1] == 'Strand and sandwich BRANDON'
    assert out[2] == 'Loss of interaction with PPP2R5C and PPP2R1A.'


H3_JSON = {
    'comments': [{'commentType': 'DISEASE', 'disease': {'acronym': 'GLM'}}],
    'features': [
        {
            'type': 'Natural variant',
            'location': {'start': {'value': 28}, 'end': {'value': 28}},
            'alternativeSequence': {'originalSequence': 'K', 'alternativeSequences': ['M']},
            'description': 'in GLM; non-brain stem pediatric glioblastoma and diffuse intrinsic pontine glioma; somatic mutation; results in a global decrease of H3K27me3 levels; dbSNP:rs1057519904',
        },
        {
            'type': 'Natural variant',
            'location': {'start': {'value': 28}, 'end': {'value': 28}},
            'alternativeSequence': {'originalSequence': 'K', 'alternativeSequences': ['R']},
            'description': 'in dbSNP:rs1',
        },
    ],
}
TP53_JSON = {
    'comments': [{'commentType': 'DISEASE', 'disease': {'acronym': 'LFS'}}],
    'features': [
        {
            'type': 'Natural variant',
            'location': {'start': {'value': 15}, 'end': {'value': 15}},
            'alternativeSequence': {'originalSequence': 'S', 'alternativeSequences': ['R']},
            'description': 'in a sporadic cancer; somatic mutation',
        }
    ],
}


@needs_node
def test_uniprot_disease_variants_lead_the_variants_line():
    out = _run(
        f"""
const c = {{ acc: 'P68431', pos: 28, label: 'K27', tb: {{}}, gene: 'H3', isListed: () => false, shown: n => n - 1 }};
const c2 = {{ acc: 'P04637', pos: 15, label: 'S15', tb: {{}}, gene: 'TP53', isListed: () => false, shown: n => n }};
K.card.vc.entries = [1]; K.card.vc.siteVariants = () => [{{ n: 4 }}]; K.card.vc.hasChanges = () => false;
K.card.vc.line = () => '<a href="#x">ClinVar 4 variants</a>';
const v = (cc, j) => K.card.summaryItems(cc, {{ uniJson: j }}).find(x => x[0].includes('Variants'))?.[1] || '';
console.log(JSON.stringify([v(c, {json.dumps(H3_JSON)}), v(c2, {json.dumps(TP53_JSON)})]));""",
    )
    h3, p53 = out
    assert h3.startswith('<b>K27M</b>: in GLM; non-brain stem pediatric glioblastoma')
    assert h3.index('K27M') < h3.index('ClinVar') and 'dbSNP' not in h3 and 'K27R' not in h3
    assert p53.startswith('<b>S15R</b>: in a sporadic cancer; somatic mutation') and p53.index('S15R') < p53.index(
        'ClinVar'
    )


def _src(name):
    return (ASSETS / name).read_text()


def test_the_header_pill_names_every_modification_of_a_lysine():
    src = _src('kit-proteins.js')
    assert "SPECS[n].kind === 'list' && !SPECS[n].provenance" in src and 'const pillsOf' in src
    for site, attr in (('lysine', 'acyl_type'), ('methyllysine', 'state')):
        a = yaml.safe_load((ROOT / 'sites' / f'{site}.yaml').read_text())['marks']['attributes'][attr]
        assert a['kind'] == 'list' and a['colour'] is True and not a.get('provenance') and a.get('join_rows')


def test_every_explorer_lists_partners_by_state_and_keeps_the_unmodified_group_alone():
    for site in ('methyllysine', 'lysine', 'phospho', 'methylarginine'):
        rc = _records_config(site)
        assert rc['state_groups'] and rc['own_states'], site
        assert all(set(x['groups']) == {'binds_unmodified'} for x in rc['rollup']), site
    assert set(_records_config('methyllysine')['own_states']) == {'Kme1', 'Kme2', 'Kme3'}
    for code, state in {
        'KCR': 'Kcr',
        'PRK': 'Kpr',
        'BTK': 'Kbu',
        'LBZ': 'Kbz',
        'SLL': 'Ksucc',
        'KHB': 'Kbhb',
        'D8R': 'Kla',
    }.items():
        assert _records_config('lysine')['components'][code] == state
