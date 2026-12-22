"""Figures: the credit strip takes the figure's own references or is set small, the printed address has no open=, the page's
conservation panel has no strip, titles name the protein and the nearest heading, tiles keep text off the points, menus."""

import re
from pathlib import Path

ASSETS = Path(__file__).resolve().parent.parent / 'ptmcontext' / 'web' / 'assets'


def _src(name):
    return (ASSETS / name).read_text()


def test_the_credit_strip_is_set_small_without_the_figures_own_references_and_the_address_has_no_open():
    kit = _src('kit.js')
    assert 'dois = null,' in kit and 'creditStrip(P, y, Wd, zC, zC * 1.42, dois, floor)' in kit
    assert 'size = Math.max(Math.min(size, 8.2), floor);' in kit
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
