"""Figures: the credit strip takes the figure's own references or is set small, the printed address has no open=, the page's
conservation panel has no strip, titles name the protein and the nearest heading, tiles keep text off the points, menus."""

import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ASSETS = Path(__file__).resolve().parent.parent / 'ptmcontext' / 'web' / 'assets'


def _src(name):
    return (ASSETS / name).read_text()


def test_the_credit_strip_is_set_small_without_the_figures_own_references_and_the_address_has_no_open():
    kit = _src('kit.js')
    assert 'dois = null,' in kit and 'creditStrip(P, y, Wd, zC, zC * 1.42, dois, floor)' in kit
    assert 'Math.min(size, dois == null ? 8.2 : 8.8)' in kit
    assert 'open=[^&#]*' in kit
    assert 'if (Array.isArray(dois))' in kit


def test_the_conservation_panel_draws_without_the_credit_and_the_download_has_it():
    cv = _src('kit-conserve.js')
    assert 'figure(acc, true).svg' in cv and 'credit: !page' in cv and '() => figure(acc),' in cv


def test_titles_name_the_protein_and_the_nearest_heading():
    tf = _src('kit-tabfig.js')
    assert 'const withGene' in tf and 'ix-rows' in tf and 'DOCUMENT_POSITION_FOLLOWING' in tf
    assert 'fileOf(title),' in tf  # the file name keeps the plain panel name


def test_pdf_is_offered_by_the_conservation_logo_partner_and_evidence_figures():
    for name, attr in (
        ('kit-conserve.js', 'cvexp'),
        ('kit-conserve.js', 'lgexp'),
        ('kit-pnet.js', 'pnexp'),
        ('kit-pnet.js', 'ccexp'),
    ):
        assert re.search(r"\['pdf', 'svg', 'png'[^\]]*\],\s*'%s'" % attr, _src(name)), (name, attr)


def test_the_depmap_tile_has_a_download_menu_and_charts_have_the_standard_one():
    v = _src('kit-values.js')
    assert "[], 'vexp'" not in v and "'vm-exp', a.id" in v
    tf = _src('kit-tabfig.js')
    assert 'K.chartBar = ' in tf and 'data-for-tx="chart"' in tf
    pc = _src('kit-pcards.js')
    assert pc.count('K.chartBar(') == 2


def test_the_tile_figure_keeps_its_text_right_of_the_points_and_labels_the_axis():
    kit = _src('kit.js')
    assert 'X1 = Math.max(X0 + 80, Math.min(470, VX - wmax - 16))' in kit
    assert "k === 0 ? '1×' : `${+(2 ** k).toPrecision(2)}×`" in kit


def test_figure_cites_declared_and_checked():
    import yaml
    from ptmcontext import site as S

    for name in ('methylarginine', 'lysine', 'methyllysine', 'phospho'):
        cfg = yaml.safe_load((REPO / 'sites' / f'{name}.yaml').read_text())
        cites = cfg['website']['figure_cites']
        assert {'clinvar', 'gnomad', 'tcga_changes', 'depmap_changes', 'gene_effect'} <= set(cites)
        assert not S.figure_cites_problems(S.load_site(REPO / 'sites' / f'{name}.yaml'))


def test_chart_key_and_lists_in_assets():
    a = REPO / 'ptmcontext' / 'web' / 'assets'
    prop = (a / 'kit-propensity.js').read_text()
    assert 'Residue number' in prop and 'drawn.ring' in prop
    tab = (a / 'kit-tabfig.js').read_text()
    assert 'function chartKey' in tab and 'data-listx' in tab
    assert "file: 'gene_effect'" in (a / 'kit-pcards.js').read_text()
    pro = (a / 'kit-proteins.js').read_text()
    assert all(f"'{k}': {{" in pro for k in ('p-kinds', 'p-dis', 'p-cluster', 'p-ptm'))
    assert 'data-more hidden' in (a / 'kit-3d.js').read_text()
    assert 'K.sel.ready' in (a / 'kit-values.js').read_text()
