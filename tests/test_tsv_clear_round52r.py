"""Every TSV names its protein by gene and accession and gives the UniProt position beside a site's name (kit-tsv.js), and a table
that shows less than there is downloads the data behind it: the site records, partners and complexes of a protein, its PDB entries,
predicted complexes, other modifications, classes and diseases."""

import json
import shutil
import subprocess
from pathlib import Path

import pytest

ASSETS = Path(__file__).resolve().parents[1] / 'ptmcontext' / 'web' / 'assets'
NODE = pytest.mark.skipif(not shutil.which('node'), reason='needs Node')


def _read(name):
    return (ASSETS / name).read_text()


def _run(body, view='protein', arg='P1'):
    script = f"""
global.window = {{}};
const K = {{ D: {{ proteins: [['P1', 'GENEA'], ['P2', 'GENEB']] }}, S: {{ view: {json.dumps(view)}, arg: {json.dumps(arg)} }},
  int: String, tsvCell: v => String(v ?? '').replace(/[\\t\\r\\n]+/g, ' '), preamble: (t, w) => `# ${{t}}\\n# What: ${{w}}\\n`,
  prot: {{ uniPos: (a, n) => n + 1 }} }};
eval(require('fs').readFileSync({json.dumps(str(ASSETS / 'kit-tsv.js'))}, 'utf8')); window.PTMC_MODULES.forEach(m => m(K));
console.log(JSON.stringify({body}));"""
    return json.loads(subprocess.run(['node', '-e', script], capture_output=True, text=True, check=True).stdout)


def _table(text):
    return [r.split('\t') for r in text.rstrip('\n').split('\n') if not r.startswith('#')]


@NODE
def test_a_protein_pages_file_gets_the_gene_the_accession_and_the_uniprot_position():
    out = _table(_run(r"K.namedTsv('# T\nSite\tChange\nR3\tR3C\nRGG region\tx\n')"))
    assert out == [
        ['gene', 'uniprot_accession', 'Site', 'uniprot_position', 'Change'],
        ['GENEA', 'P1', 'R3', '4', 'R3C'],
        ['GENEA', 'P1', 'RGG region', '', 'x'],
    ]
    # a table whose own Gene column is another gene keeps it, and the page's protein is told apart
    assert _table(_run(r"K.namedTsv('# T\nGene\tn\nX1\t2\n')"))[0] == [
        'gene_of_protein',
        'uniprot_accession',
        'Gene',
        'n',
    ]


@NODE
def test_a_file_that_names_its_proteins_is_left_as_it_is_and_an_accession_gets_its_gene():
    same = r"'# T\ngene\tuniprot_accession\tuniprot_position\nGENEB\tP2\t9\n'"
    assert _run(f'K.namedTsv({same}) === {same}')
    out = _table(_run(r"K.namedTsv('# T\nsite\taccession\tposition\nGENEB R3\tP2\t4\n')", view='mutations', arg=''))
    assert out == [['site', 'gene', 'accession', 'position'], ['GENEB R3', 'GENEB', 'P2', '4']]
    # no header lines (a file for another program), and rows of another shape: untouched
    for t in (r"'source\ttarget\na\tb\n'", r"'# T\na\tb\n1\n'"):
        assert _run(f'K.namedTsv({t}) === {t}')


@NODE
def test_a_second_table_in_a_file_keeps_its_rows():
    out = _run(r"K.namedTsv('# T\na\tb\n1\t2\n\nx\ty\tz\n3\t4\t5\n')")
    assert out == '# T\ngene\tuniprot_accession\ta\tb\nGENEA\tP1\t1\t2\n\nx\ty\tz\n3\t4\t5\n'


@NODE
def test_marks_that_repeat_a_word_are_left_out_of_a_cell():
    out = _run("['▲ increased', '○ no significant change', '★★☆☆', '–', 'R3 · R5'].map(K.plainCell)")
    assert out == ['increased', 'no significant change', '2 of 4 stars', '', 'R3 · R5']
    assert _run("K.plainHead('q ▴')") == 'q'


@NODE
def test_numbers_are_written_as_other_programs_read_them():
    out = _table(
        _run(
            r"K.namedTsv('# T\naccession\tgene\tq\tx\nP2\tGENEB\t4.5e−8\t−0.3\nP2\tGENEB\t< 1e−300\tR3 −2 aa\n')",
            arg='',
        )
    )
    assert out[1:] == [['P2', 'GENEB', '4.5e-8', '-0.3'], ['P2', 'GENEB', '< 1e-300', 'R3 −2 aa']]
    assert _run("['11,627', '213, 216', '1,2'].map(K.plainCell)") == ['11627', '213, 216', '1,2']


def test_every_tsv_goes_through_the_one_step_and_the_module_is_registered():
    from ptmcontext.web import MODULES

    assert MODULES.index('kit-tsv.js') < MODULES.index('kit-tabfig.js')
    assert 'data = K.namedTsv(data)' in _read('kit.js')


def test_a_table_that_shows_less_than_there_is_names_its_data():
    pix, d3, cards, prot = (_read(f) for f in ('kit-pix.js', 'kit-3d.js', 'kit-pcards.js', 'kit-proteins.js'))
    for key, src in (
        ('siteRecords', pix),
        ('partners', pix),
        ('complexes', pix),
        ('predictedPartners', d3),
        ('pdbEntries', d3),
        ('cellMaps', cards),
        ('rnaMaps', cards),
    ):
        assert f'data-tsv="{key}"' in src and f'{key}: (_t, title)' in src, key
    assert 'tsv: () => K.ptmFile' in prot and 'tsv: () => PV.kindFile' in prot
    card = _read('kit-sitecard.js')
    for col in ('partner_accession', 'partner_species', 'source_id', 'method', 'pubmed', 'doi', 'citation'):
        assert col in card[card.index('const REC_COLS') : card.index('function proteinRecordsTsv')], col


@NODE
def test_a_partner_outside_the_dataset_has_its_name_once_the_names_file_is_read():
    js = """
global.window = {}; global.fetch = async (u) => ({ ok: u === 'data/names.json', json: async () => ({ P1: 'other', P9: 'Protein nine' }) });
const at = async (file) => {
  window.PTMC_MODULES = [];
  const K = { D: { proteins: [['P1', 'GENEA', 'Protein one']], names_file: file }, S: {}, int: String };
  (0, eval)(SRC); window.PTMC_MODULES.forEach((m) => m(K));
  const before = K.nameOf('P9'); await K.names(); return [before, K.nameOf('P9'), K.nameOf('P1')];
};
(async () => console.log(JSON.stringify([await at('data/names.json'), await at('gone.json'), await at(undefined)])))();"""
    src = 'const SRC = ' + json.dumps(_read('kit-tsv.js')) + ';' + js
    out = json.loads(subprocess.run(['node', '-e', src], capture_output=True, text=True, check=True).stdout)
    assert out == [['', 'Protein nine', 'Protein one'], ['', '', 'Protein one'], ['', '', 'Protein one']]
