"""Figure, export and TSV fixes of review 16: every SVG export is well-formed XML, text at Paper size is at least 6 pt, a selection too
small to test is never shown as the selection, the TSV of a figure holds the figure's rows, file names carry the selection."""

from __future__ import annotations

import json
import shutil
import subprocess
import xml.etree.ElementTree as ET
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'ptmcontext' / 'web' / 'assets'
AUDIT = ROOT / 'tools' / 'audit'
needs_node = pytest.mark.skipif(not shutil.which('node'), reason='needs Node')

EXPORT_STUB = """
const fs = require('fs');
global.window = global; const noop = () => {};
global.document = { addEventListener: noop, querySelectorAll: () => [], getElementById: () => null };
const K = { D: { export: {} }, esc: s => String(s), clicks: [], EXP_HELP: {}, afterRender: [] };
eval(fs.readFileSync(%s, 'utf8')); window.PTMC_MODULES.forEach(m => m(K));
"""


def _node(body: str) -> str:
    code = EXPORT_STUB % json.dumps(str(ASSETS / 'kit-export.js')) + body
    run = subprocess.run(['node', '-e', code], capture_output=True, text=True)
    assert run.returncode == 0, run.stderr[-800:]
    return run.stdout


@needs_node
def test_every_svg_export_is_well_formed_xml():
    """the maps figure carried &nbsp; (HTML, not XML): K.exp.finish writes HTML entities as character references"""
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><title>a&nbsp;b</title>'
        '<text>x&nbsp;&middot;&nbsp;y &amp; z &lt; 1 &#160; &#xA0; &unknown; &times;</text></svg>'
    )
    with pytest.raises(ET.ParseError):
        ET.fromstring(svg)
    out = _node(f'console.log(JSON.stringify(K.exp.xmlSafe({json.dumps(svg)})));')
    fixed = json.loads(out)
    root = ET.fromstring(fixed)  # well-formed now
    text = root.find('{http://www.w3.org/2000/svg}text').text
    assert text.startswith('x · y & z < 1') and text.endswith('&unknown; ×')
    assert '&nbsp;' not in fixed and fixed.count('&#160;') == 4


def test_the_overlap_audit_checks_xml_and_the_six_point_floor():
    text = (AUDIT / 'export_overlap.js').read_text()
    for word in ("kind: 'xml'", "kind: 'small'", 'DOMParser', '--paper', '5.95'):
        assert word in text
    assert '--paper' in (AUDIT / 'export_common.js').read_text()
    # every download passes through K.exp.finish: the SVG written, the PNG and the PDF all read the finished figure
    kit = (ASSETS / 'kit.js').read_text()
    assert 'K.exp.finish(K.exp.apply(make()))' in kit


@needs_node
def test_the_rows_audit_parses_and_says_what_it_checks():
    path = AUDIT / 'export_rows.js'
    assert subprocess.run(['node', '--check', str(path)], capture_output=True).returncode == 0
    text = path.read_text()
    for word in ('the TSV has', 'figure shows', 'tab-separated'):
        assert word in text


def test_a_selection_too_small_to_test_is_not_shown_as_the_selection():
    kit = (ASSETS / 'kit.js').read_text()
    # the page's own words, used by the figure's subtitle and the TSV's preamble (the banner above the Overview says the same)
    assert 'const smallText = () =>' in kit and kit.count('smallText()') >= 2
    assert 'selOn() && K.sel.data() && !smallSel() ? K.sel.describe()' in kit
    # a tile figure carries the selection once (figureFrame's line), not also in its subtitle
    tile = kit[kit.index('function tileFigure(card)') : kit.index('// ---- PNG at 300 dpi')]
    assert "sub: a.question || a.describe || ''" in tile and 'selWords()' not in tile and 'small: smallSel()' in tile
    # the TSV takes the rows the figure draws: the whole dataset's for a small selection
    assert 'const tsvRows = (m1) => (smallSel() ? rowsFor(a, m1) : rowsOf(a, m1));' in kit
    assert 'chartRows(a, m, cardOf(a.id), smallSel())' in kit


def test_selection_words_have_no_double_punctuation_and_no_second_tested_again():
    kit = (ASSETS / 'kit.js').read_text()
    assert 'tested again' not in kit[kit.index('const selWords') : kit.index('const SET_TEST')]
    # a figure frame states the selection once (figureFrame's "Selection:" line), so a subtitle does not also carry selWords
    assert "sub: (a.question || a.describe || '') + selWords()" not in kit
    assert 'sub: a.sub + K.selWords()' not in (ASSETS / 'kit-questions.js').read_text().split('K.figureFrame')[1]


def test_the_strongest_terms_caption_names_the_first_row_like_the_other_tiles():
    kit = (ASSETS / 'kit.js').read_text()
    assert 'summaryLine(shown, card.summary, { ...card, tops: true })' in kit
    assert 'card.tops' in kit and "rows.find((r) => r.dir === 'more')" in kit


@needs_node
def test_file_names_name_the_gene_or_the_number_of_genes_and_keep_possessives_whole():
    script = f"""
const fs = require('fs');
global.window = global; global.document = {{ createElement: () => ({{}}), head: {{ appendChild() {{}} }}, addEventListener() {{}}, getElementById: () => null }};
let ids = new Set([3]);
const S = {{ view: 'overview', arg: '' }};
const K = {{ D: {{ site: {{ id: 'toy' }}, proteins: [['P0'], ['P1'], ['P2'], ['P3']] }}, W: {{ marks: 'toyarginines' }}, S, esc: s => String(s), int: n => String(n), clicks: [], tw: t => t.length * 6, followsSelection: () => true,
  sel: {{ active: () => true, proteinIds: () => ids, byAcc: {{ P3: {{ gene: 'AKT1', acc: 'P3' }} }} }} }};
eval(fs.readFileSync({json.dumps(str(ASSETS / 'kit-tabfig.js'))}, 'utf8'));
window.PTMC_MODULES.forEach(m => m(K));
const out = [K.stem('toy_partner_classes_selection_2026-01-02.svg')];
ids = new Set([0, 1, 2, 3, 3, 1]);
out.push(K.stem('toy_partner_classes_selection_2026-01-02.svg'), K.stem('toy_mutations_the_release_s_site_2026-01-02.svg'));
console.log(JSON.stringify(out));
"""
    run = subprocess.run(['node', '-e', script], capture_output=True, text=True)
    assert run.returncode == 0, run.stderr[-800:]
    assert json.loads(run.stdout) == [
        'toy_partner_classes_AKT1_2026-01-02.svg',
        'toy_partner_classes_genes-4_2026-01-02.svg',
        'toy_mutations_the_releases_site_genes-4_2026-01-02.svg',
    ]


def test_triangles_missing_from_the_pdf_font_are_drawn_as_shapes():
    kit = (ASSETS / 'kit.js').read_text()
    assert 'function drawTriangles(svgEl)' in kit and 'drawTriangles(svgEl);' in kit and "'<polygon'" not in kit
    assert "createElementNS(NS, 'polygon')" in kit


def test_network_clusters_use_a_color_blind_safe_order_and_keep_their_labels_readable():
    net = (ASSETS / 'kit-network.js').read_text()
    core = (ASSETS / 'kit-netcore.js').read_text()  # the one place the light colors are written
    assert (
        "const NW_CAT_LIGHT = ['#0072b2', '#eb6834', '#882255', '#56b4e9', '#332288', '#8c564b', '#5b6b8c', '#1baf7a']"
        in core
    )
    assert 'light: K.netcore.NW_CAT_LIGHT,' in net
    assert "const LABEL_DIM = '0.8';" in net and 'opacity="0.35"' not in net[net.index('L.glabels.forEach') :][:900]


def test_the_export_title_of_the_network_is_the_section_heading():
    net = (ASSETS / 'kit-network.js').read_text()
    assert "const claimOf = (n) => (NC.claim ? String(NC.claim).replace('{n}', n) : TITLE);" in net
    for site in ('methylarginine', 'phospho', 'lysine', 'methyllysine'):
        assert 'form {n} functional clusters' not in (ROOT / 'sites' / f'{site}.yaml').read_text()


def test_table_figures_wrap_their_cells_and_drop_the_fold_marker():
    tab = (ASSETS / 'kit-tabfig.js').read_text()
    assert 'function fit(' not in tab and "'…'" not in tab  # nothing is cut with an ellipsis
    assert (
        'K.wrap(c.t, wide, SZ, weight)' in tab.replace('lines(c, wide, weight)', 'x')
        or 'K.wrap(c.t, wide, SZ, weight)' in tab
    )
    assert '\\u25B8' in tab  # the ▸ of a "+N more" fold is left out of a cell's text
    assert 'function readTable(t0)' in tab and 'width:1440px' in tab  # read at desktop width whatever the window
    assert 'const maxW = () =>' in tab


def test_a_folds_name_is_its_own_words_not_the_note_beside_them():
    tab = (ASSETS / 'kit-tabfig.js').read_text()
    assert "querySelectorAll('.muted, .fsum, .pfm, small, .chev')" in tab
    assert '|| h.firstElementChild || h' not in tab


def test_the_mutations_chart_names_its_two_colors():
    mu = (ASSETS / 'kit-mutations.js').read_text()
    assert (
        "[LIGHT.hot, LIGHT.hot, 'more than expected']" in mu and "[LIGHT.cold, LIGHT.cold, 'fewer than expected']" in mu
    )
