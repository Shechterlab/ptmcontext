"""Download and figure fixes: the evidence matrix names its columns whole and has a key, interface list menu, Proteins figure
waits for the marks, evidence grid cohort, null panels, tile row names, joined words, structure components, unused CSS.
Source checks."""

from pathlib import Path

ASSETS = Path(__file__).resolve().parent.parent / 'ptmcontext' / 'web' / 'assets'


def src(name):
    return (ASSETS / name).read_text()


def test_matrix_figure_prints_whole_names_and_a_key():
    s = src('kit-interactions.js')
    assert 'slice(0, 26)' not in s
    assert "'more often'" in s and "'less often'" in s and "'not significant'" in s


def test_interface_list_has_a_download_menu():
    p = src('kit-pnet.js')
    assert "'pn-iface'" in p and "'listx'" in p


def test_proteins_figure_waits_for_the_marks():
    t = src('kit-tables.js')
    assert 'K.sel.ready' in t and "'[data-ptsv]'" in t


def test_evidence_grid_names_the_filter_and_the_selection():
    f, p = src('kit-fewfig.js'), src('kit-proteins.js')
    assert 'o.shown' in f and 'K.sel.describe()' in f
    assert 'Showing the ${W.marks} with' in p


def test_export_of_a_null_panel_falls_back():
    assert "document.getElementById('view') || document.body" in src('kit-tabfig.js')
    assert 'document.body, // a panel outside a fold' in src('kit-sitetable.js')


def test_tile_figure_names_rows_as_the_tile_does():
    assert 'r.glabel || FR.row_labels?.[a.id]?.[r.category] || r.label, LW' in src('kit.js')


def test_list_cells_keep_their_words_apart():
    p = src('kit-proteins.js')
    assert 'const flat = (n)' in p and ".ot-name a'" in p


def test_page_records_use_the_card_components():
    s = src('kit-interactions.js')
    assert 'RCARD.components' in s and 'byComponent(name' in s


def test_table_figure_counts_the_whole_table():
    assert 'total: blockRows(table(b.table), b).length' in src('kit-interactions.js')


def test_the_unused_evpop_styles_are_gone():
    assert 'evpop' not in src('kit.css')


def test_the_key_of_a_chart_and_of_its_figure_say_the_same():
    kit = (ASSETS / 'kit.js').read_text()
    assert "descr ? 'shown, not tested' : DIR_WORDS.ns" in kit
    assert not [f.name for f in sorted(ASSETS.glob('*.js')) if 'no difference (q' in f.read_text()]
