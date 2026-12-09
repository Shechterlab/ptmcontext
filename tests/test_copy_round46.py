"""Visible text says protein where the item counted, ranked or drawn is a protein."""

from pathlib import Path

ASSETS = Path(__file__).resolve().parent.parent / 'ptmcontext' / 'web' / 'assets'


def _js(name):
    return (ASSETS / name).read_text(encoding='utf-8')


def test_cluster_table_header_says_proteins():
    src = _js('kit-network.js')
    assert '<th>Top proteins (most ${esc(W.marks)})</th>' in src
    assert 'Top genes' not in src


def test_cluster_table_caption_says_protein():
    src = _js('kit-network.js')
    assert '(the number after a protein is its ${esc(W.marks)})' in src
    assert 'the number after a gene' not in src


def test_network_find_box_keeps_gene():
    assert '<span>Find genes</span>' in _js('kit-network.js')


def test_list_summary_counts_proteins():
    src = _js('kit-mutations.js')
    assert "P.nGenes === 1 ? 'protein' : 'proteins'" in src
    assert "n(gh.genes, 'protein', 'proteins')" in src


def test_named_selection_note_says_proteins():
    assert 'the test would be of the choice of proteins.' in _js('kit.js')
