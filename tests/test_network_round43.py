"""The Network view's zoom, editing and STRING link (round 43): names and lines keep their size on screen when the drawing is
zoomed, zoom controls sit on the figure, proteins can be moved and added, names can be hidden or sized, and the drawn proteins
open on STRING's own site. Source-level checks of the kit, plus the layout's edit step run in Node."""

from __future__ import annotations

import math
import shutil
from pathlib import Path

import pytest
from test_netlayout import _harness, _node, _view

ASSETS = Path(__file__).resolve().parents[1] / 'ptmcontext' / 'web' / 'assets'
NET = (ASSETS / 'kit-network.js').read_text()
CSS = (ASSETS / 'kit.css').read_text()
needs_node = pytest.mark.skipif(shutil.which('node') is None, reason='needs Node.js')


def test_names_and_lines_keep_their_size_when_zoomed():
    # a name is drawn in a group the zoom shrinks about its anchor; a width is --sw divided by the zoom
    assert 'class="nw-ls"' in NET and 'counterScale' in NET and "'--nw-inv'" in NET
    assert '.nw-sw {' in CSS and 'var(--nw-inv, 1)' in CSS
    # exports keep their plain text and attribute widths
    assert 'ex ? inner :' not in NET and '(ex || mini ? inner :' in NET
    assert 'const swOf = (w, ex) => (ex ? ` stroke-width="${w}"`' in NET


def test_reset_and_fit_bring_the_figure_clear_of_the_sticky_bars():
    assert 'function showFigure()' in NET and NET.count('showFigure();') == 2
    assert '.nw-fig {\n  position: relative;\n  scroll-margin-top' in CSS


def test_zoom_controls_are_on_the_figure_and_not_under_more_options():
    assert 'class="nw-zoom"' in NET and 'aria-label="Zoom in"' in NET and 'aria-label="Zoom out"' in NET
    assert 'nw-zb' not in NET and 'nw-zb' not in CSS
    extra = NET[NET.index('// the size of names and what the download frames') : NET.index('stringLink();')]
    assert 'data-nw-zoom' not in extra and 'data-nw-fitpin' not in extra
    # the figure's own pan starts on empty space only, never on the buttons
    assert "e.target.closest('.nw-zoom')" in NET


def test_find_note_tells_the_truth_for_a_selection_and_names_the_gene_as_the_data_does():
    assert 'not among the partners of ${M.seeds === 1 ? ' in NET
    assert 'not among the partners of the pinned protein' in NET
    assert 'not among the selected proteins' in NET
    assert '(raise the number of proteins)' in NET  # still said when raising the number can help
    assert 'who(linked)' in NET and 'f.gene[gi]' in NET
    assert 'Add to the drawing' in NET and 'data-nw-add' in NET


def test_the_number_of_proteins_select_is_hidden_when_a_selection_limits_the_drawing():
    body = NET[NET.index('const topSelect = () =>') :][:200]
    assert 'cache.M.seeds || UI.nb' in body


def test_the_find_box_is_styled_like_the_other_inputs():
    assert '.nw-f textarea,' in CSS and 'resize: none' in CSS


def test_edits_are_kept_in_the_address():
    for k in ("'move'", "'add'", "'lshow'", "'lhide'", "'lsize'"):
        assert k in NET
    assert 'Added to the drawing:' in NET and 'data-nw-unadd' in NET
    assert 'Hide' in NET and 'name' in NET and 'data-nw-name' in NET
    # Reset all settings clears them; Reset view does not touch them
    reset = NET[NET.index("'[data-nw-reset]'") :][:700]
    assert 'mv: {}' in reset and 'add: []' in reset and 'lon: []' in reset and "lsz: 'm'" in reset
    vreset = NET[NET.index("'[data-nw-vreset]'") :][:200]
    assert 'mv' not in vreset


def test_exports_use_the_edited_positions_and_the_name_size():
    assert NET.count("editedPositions(view, 'desktop', UI.minc, maxShown(), editOf(M, 'desktop'))") == 2
    assert 'nameIdx(UI.loff)' in NET  # one svgOf draws the page, the exports and the hidden names


def test_open_in_string_uses_the_documented_network_url():
    assert "https://string-db.org/cgi/network?identifiers=${ids.join('%0d')}&species=" in NET
    assert 'Open in STRING ↗' in NET
    assert 'const STRING_MAX = 300' in NET
    assert 'pinned.length ? pinned : ' in NET  # the pinned proteins when any are pinned


@needs_node
def test_a_moved_protein_shifts_and_the_others_stay():
    view = _view()
    prog = _harness(
        'const v=IN.view,e={nb:v.gene.length,adds:[],moves:[[3,40,-25]],f:0};'
        'const a=K.netlayout.layout(v,"desktop",5,8),b=K.netlayout.layout(v,"desktop",5,8,e);'
        'console.log(JSON.stringify({a:a.pos,b:b.pos}));'
    )
    got = _node(prog, {'view': view})
    d = [(q[0] - p[0], q[1] - p[1]) for p, q in zip(got['a'], got['b'])]
    # the moved protein is 40 and -25 away from where it was, up to the shift of the frame that every protein shares
    others = [x for i, x in enumerate(d) if i != 3]
    shift = others[0]
    assert all(math.dist(x, shift) < 1.5 for x in others)
    assert math.dist(d[3], (shift[0] + 40, shift[1] - 25)) < 1.5


@needs_node
def test_an_added_protein_sits_beside_its_neighbor_and_touches_no_other_node():
    view = _view()
    n = len(view['gene'])
    full = {
        'gene': view['gene'] + ['NEW'],
        'sites': view['sites'] + [6],
        'comm': view['comm'] + [view['comm'][0]],
        'edges': view['edges'] + [[0, n, 1, 900]],
        'labels': view['labels'],
    }
    prog = _harness(
        'const v=IN.view,e={nb:IN.n,adds:[[IN.n,0]],moves:[],f:0};'
        'const L=K.netlayout.layout(v,"desktop",5,8,e);'
        'console.log(JSON.stringify({pos:L.pos,k:L.k,w:L.w,h:L.h}));'
    )
    got = _node(prog, {'view': full, 'n': n})
    pos = got['pos']
    assert len(pos) == n + 1
    near = math.dist(pos[n], pos[0])
    assert near < 60
    # not on top of any node
    assert min(math.dist(pos[n], p) for p in pos[:n]) > 3
    assert 0 <= pos[n][0] <= got['w'] and 0 <= pos[n][1] <= got['h']


@needs_node
def test_links_to_the_drawn_proteins_follow_the_rule_the_drawing_uses():
    full = {
        'sources': [{'kind': 'pairs', 'id': 'string'}, {'kind': 'groups', 'id': 'cx', 'weight': 700}],
        'nodes': [['A', 'A1', 5], ['B', 'B1', 4], ['C', 'C1', 3]],
        'edges': [[0, 1, 1, 800], [0, 2, 1, 300], [1, 2, 2, 0]],
    }
    prog = _harness(
        'const f=IN.full,o={min_score:500};'
        'const out=K.netcore.linksTo(f,o,[0,1],2,new Map([[0,0],[1,1]]));console.log(JSON.stringify(out));'
    )
    out = _node(prog, {'full': full})
    # C joins A at score 300 (below 500: no link) and B by the complex (weight 700)
    assert [x[0] for x in out] == [1] and out[0][3] == 700


def test_a_selected_pinned_or_found_name_sits_beside_its_own_node():
    # the first places are one step past the node's radius and its rings (scale 1), judged against other names only
    assert 'rr = r(i) + pinGap(M.nodes[i]) + 2' in NET
    assert 'const near = cands.filter((c) => c[3] === 1 && clearOfNames(c[0], c[1]))' in NET
    # a line only when no such place is free: in ink, at the width of the other links, ending at the node's edge
    assert 'stroke="${ink}"${swOf(phone ? 0.5 : 0.8, ex)}' in NET
    assert '* r(i))}" y1=' in NET
