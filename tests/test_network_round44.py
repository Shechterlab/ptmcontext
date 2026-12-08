"""Round 44: a network link opens on any screen with the selected proteins in view, the protein page's experiments table keeps
its header over its columns, and the cluster table under the figure aligns its headers with its cells. Source-level checks."""

from __future__ import annotations

import re
from pathlib import Path

ASSETS = Path(__file__).resolve().parents[1] / 'ptmcontext' / 'web' / 'assets'
NET = (ASSETS / 'kit-network.js').read_text()
CSS = (ASSETS / 'kit.css').read_text()
PC = (ASSETS / 'kit-pcards.js').read_text()


def test_zoom_names_the_layout_it_was_made_in():
    assert "const layoutKind = () => (phoneNow() ? 'p' : 'd');" in NET
    # the address writes the layout as a fourth field, and still reads the three-field links of earlier versions
    assert 'UI.vzFix ? UI.vzK : layoutKind()' in NET
    assert 'nzs.length >= 3 && nz.every(Number.isFinite)' in NET
    assert "/^[dp]$/.test(nzs[3] || '')" in NET


def test_a_window_from_a_link_is_checked_against_the_layout_once():
    body = NET[NET.index('function fixView()') : NET.index('function applyView()')]
    # nothing to check until the drawing and its model are there
    assert 'if (!UI.vzFix || !UI.vz || !curL || !cache.M || cache.M.wait) return;' in body
    # the selected and pinned proteins are the targets
    assert '[...PIN].map((i) => curL.pos[i])' in body
    # same layout: unchanged; another layout: recentre; no layout in the link: recentre only when none is inside
    assert 'UI.vzK ? UI.vzK === layoutKind() : pts.some(inside)' in body
    assert 'k: UI.vz.k,' in body
    assert NET.index('function applyView() {\n    fixView();') > 0
    # a gesture or a zoom made on the page ends the check
    assert NET.count('UI.vzFix = false;') >= 4


def test_experiments_table_is_not_the_download_row():
    # `.exp` is the Download row (display: flex, hidden in print and PDF); the table must not carry it
    assert re.search(r'^\.exp \{\n  display: flex;', CSS, re.M)
    assert '<table class="pc-tbl pc-exp">' in PC and 'pc-tbl exp' not in PC
    assert '.pc-tbl.pc-exp td{min-width:7rem}' in PC
    assert not re.search(r'<table class="([^"]* )?exp[ "]', PC)


def test_cluster_table_header_matches_cells():
    assert '<th>Cluster</th><th class="num">Proteins</th><th>Members with the term</th><th>Top proteins' in NET
    assert 'class="nw-cn"' in NET
    assert re.search(r'\.nw-table th,\n\.nw-table td \{\n  text-align: left;', CSS)
    assert re.search(r'\.nw-table th\.num,\n\.nw-table td\.num \{\n  text-align: right;', CSS)
    assert re.search(r'\.nw-cn \{\n  display: flex;', CSS)
