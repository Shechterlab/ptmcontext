"""A parameter of one page is not carried to another: the protein map's rows= stays on the protein page."""

from __future__ import annotations

from pathlib import Path

ASSETS = Path(__file__).resolve().parents[1] / 'ptmcontext' / 'web' / 'assets'


def test_rows_is_scoped_to_the_protein_page():
    kit = (ASSETS / 'kit.js').read_text()
    assert "K.paramScope = { rows: ['protein'], term: ['overview'] }" in kit
    # the address a page writes and the links it carries both drop another page's parameters
    assert 'scopeTo(p, view);' in kit and 'function selParams(q = S.q, view = S.view)' in kit
    link = kit[kit.index('function carry(href)') : kit.index('const movedHome')]
    assert link.count('view\n      );') == 1
    # an address that carries another page's parameter is written back without it
    assert 'K.paramScope[k].includes(S.view))) S.legacy = true' in kit
