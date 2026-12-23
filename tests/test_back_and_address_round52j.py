"""The address stays short and true: a search is one Back step, a site keeps its place, `/` reaches the box when it is slid away."""

import re
from pathlib import Path

ASSETS = Path(__file__).resolve().parents[1] / 'ptmcontext' / 'web' / 'assets'


def _src(name):
    return (ASSETS / name).read_text()


def test_what_a_typed_search_opens_takes_the_place_of_the_search_in_the_history():
    kit = _src('kit.js')
    assert 'if (push && draft) push = draft = false;' in kit
    assert 'if (first) draft = location.hash !== was;' in kit
    assert 'typing = draft = false;' in kit  # a click elsewhere ends the search: the next page is its own step


def test_the_search_key_brings_the_toolbar_back_first():
    js = _src('kit-help.js')
    key = js[js.index("if (e.key === '/')") :]
    assert key.index('K.showToolbar?.()') < key.index('q.focus()')


def test_opening_a_section_keeps_the_selected_site_in_the_address():
    js = _src('kit-proteins.js')
    assert '(on && PV.site != null)) return;' in js
    assert 'd.open || K.markSection?.(d.id, false)' in js
    assert 'new Set([K.namedFold?.()])' in _src('kit-openlink.js')


def test_the_sections_of_the_page_left_are_forgotten_before_the_next_is_drawn():
    js = _src('kit-openlink.js')
    reset = js[js.index('const reset = () => {') : js.index('// fold ids that were renamed')]
    assert 'K.folds = {};' in reset and 'K.onFoldsReset' in reset
    assert '(K.onFoldsReset ||= []).push(() => (PV.open = {}));' in _src('kit-proteins.js')


def test_domain_names_are_drawn_over_every_box():
    js = _src('kit-pnet.js')
    assert 'edges = spans.flatMap(' in js and js.index('edges = spans.flatMap(') > js.index(
        'fill="${C.dom}" stroke="${C.domEdge}"'
    )


def test_the_full_sequence_names_its_uniprot_entry():
    js = _src('kit-proteins.js')
    assert "fold('p-seq', 'Sequence', seqSum(p, rec)" in js
    assert '/entry#sequences">UniProt ${esc(p.acc || PV.acc)}</a>' in js


def test_the_shared_partner_grid_has_a_key_on_the_page():
    js = _src('kit-interactions.js')
    grid = js[js.index('function pairsHtml(') : js.index('const pairsTsv')]
    assert 'Outlined: 3 or more, and over 1.5× the number expected if independent.' in grid
    assert 'x.n > 1.5 * x.e && x.n >= 3' in grid  # the rule the key states
    assert (
        'STRING physical associations, score 0.7 or more'
        in (ASSETS.parents[2] / 'sites' / 'methylarginine.yaml').read_text()
    )


def test_the_site_card_remembers_the_blocks_the_reader_opened_not_those_the_page_did():
    js = _src('kit-proteins.js')
    assert 'if (g) setTimeout(() => SC_OPEN.set(g, d.open), 0);' in js
    assert js.count('SC_OPEN.set(') == 1


def test_the_small_charts_keep_their_grid_lines():
    assert '<line class="gl"' in _src('kit-tile.js')
    assert '.fr-track .gl {' in (ASSETS / 'kit.css').read_text()


def test_localization_opens_with_its_maps_and_keeps_the_statistics_in_methods():
    js = _src('kit-cell.js')
    assert "${esc(C.intro || '')}${selNote}</p>`" in js
    methods = js[js.index('K.methods.push({') :]
    assert "the effect is Cohen's h of a part's share" in methods and 'evidenceChoice()' in methods
    assert 'F.note?.() || `${keyWords()} ${testWords()}`' in js  # a downloaded figure still carries the full note


def test_the_localization_page_starts_with_the_pictures_of_the_cell():
    js = _src('kit-cell.js')
    assert re.search(r"colourKey\(\) \+\s+drawings \+\s+regionsBlock \+\s+block\('grid'", js)
