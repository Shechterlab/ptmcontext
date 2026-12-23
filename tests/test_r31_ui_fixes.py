"""Round-31 UI fixes: the Network caption counts what is drawn, a remote answer that does not come in is said to have failed,
the phone gets a wrapping tab bar, larger tap targets and an open key on Compare, the explorers' names agree on the landing
page and Compare, and a heading the tile repeats is not a second heading."""

import re
from pathlib import Path

import yaml

from ptmcontext import web

ASSETS = Path(web.__file__).parent / 'assets'
SITES = Path(web.__file__).parents[2] / 'sites'


def _src(name):
    return (ASSETS / name).read_text()


def _css_block(css, selector_start):
    i = css.rindex(selector_start)
    return css[i : css.index('\n}\n', i) + 3]


def test_the_network_caption_counts_the_proteins_drawn_of_the_whole_set():
    js = _src('kit-network.js')
    assert "`Linked at ${how}${total ? `; ${int(n)} of ${int(total)} ${W.marked} proteins` : ''}`" in js
    assert '; ${int(total)} ${W.marked} proteins' not in js


def test_a_remote_answer_that_does_not_come_in_counts_as_failed_and_the_card_says_so():
    js = _src('kit-proteins.js')
    assert 'AbortSignal.timeout?.(30000)' in js
    # the rows of the card that wait on UniProt give the failure's words (kit-map.js has them already)
    # (one in the open protein's rows; the UniProt variants row, shared with the Mutations page, reads the flag as `failed`)
    assert js.count("PV.uniFailed ? 'UniProt did not answer' : 'Loading from UniProt…'") == 1
    assert js.count("failed ? 'UniProt did not answer' : 'Loading from UniProt…'") == 1
    assert "'UniProt did not answer" in _src('kit-map.js')
    # the flag starts false for each protein, and a failure draws the card again
    assert js.count('uniFailed: false,') == 3
    body = js[js.index('PV.uniFailed = true;') :]
    assert 'outerHTML = siteCard(p, rec)' in body[: body.index('return;')]


def test_the_phone_gets_a_wrapping_tab_bar_and_buttons_of_44_px_and_an_ellipsis_for_a_long_hint():
    css = _src('kit.css')
    tabs = css[css.rindex('/* ---- Phone: the tab bar wraps') :]
    assert '@media (max-width: 640px)' in tabs
    block = _css_block(tabs, '  .toolbar .tabs {')
    assert 'flex-wrap: wrap' in block and 'overflow-x: visible' in block and 'mask-image: none' in block
    taps = css[css.rindex('/* ---- Phone: tap targets') :]
    assert '@media (max-width: 700px)' in taps
    assert re.search(r'\.nw-btns \.btn,\s+\.nw-zoom \.btn,[^{]*\{\s+min-height: 44px', taps)
    assert 'footer.site a' in taps and 'padding-block' in taps
    hint = css[css.rindex('.search-field input,\n#dock-q') :]
    assert 'text-overflow: ellipsis' in hint[: hint.index('}')]


def test_the_mutation_chart_names_are_links_at_least_24_px_high():
    js = _src('kit-mutations.js')
    assert 'p.h < 24' in js and 'height="24" fill="transparent"' in js
    assert '${hit}${t}</a>' in js


def test_compare_opens_its_key_on_a_phone_and_its_header_links_are_tall_enough():
    js = _src('land-compare.js')
    assert "matchMedia?.('(max-width: 640px)').matches" in js
    assert "querySelector('.cmp-how')?.setAttribute('open', '')" in js
    css = (Path(web.__file__).parent / 'compare.py').read_text().split('@media (max-width: 640px)')[1]
    assert '.cmp-table thead th a { padding-block' in css


def test_the_landing_links_in_lines_of_text_are_targets_of_24_px_on_a_phone():
    land = (Path(web.__file__).parent / 'landing.py').read_text()
    m = re.search(r'@media \(max-width: 700px\) \{ (\.land-new p a[^}]*)\}', land)
    assert m and '.land-refs a' in m.group(1) and 'padding-block' in m.group(1)
    # the Compare link has its rule with the link (a landing page without Compare has no such rule)
    link = (Path(web.__file__).parent / 'compare.py').read_text()
    assert '@media (max-width: 700px) { .land-compare a { padding-block' in link
    assert 'land-compare' not in land


def test_the_explorers_have_one_name_on_the_landing_page_and_compare():
    landing = yaml.safe_load((SITES / 'landing.yml').read_text())
    cols = landing['compare']['columns']
    for s, short in cols.items():
        name = yaml.safe_load((SITES / f'{s}.yaml').read_text())['website']['name']
        assert name == f'{short} Site Explorer', (s, short, name)
    for s in ('methylarginine', 'methyllysine', 'lysine', 'phospho'):
        stats = yaml.safe_load((SITES / f'{s}.yaml').read_text())['website']['stats']
        assert [x for x in stats if isinstance(x, dict)][0]['label'] == 'studies and databases', s


def test_a_heading_the_tile_repeats_is_a_label_not_a_heading_and_the_cell_columns_have_one_case():
    js = _src('kit.js')
    assert 'bare1 = x.cell || namedByTile(x)' in js and "tag = bare1 ? 'p' : 'h3'" in js
    assert 'id="sec-${id}">${esc(head(x))}</${tag}>' in js
    css = _src('kit.css')
    assert 'text-transform' not in _css_block(css, '.cp-col h4 {')


def test_the_localization_key_says_which_colour_is_above_and_which_below():
    js = _src('kit-cell.js')
    key = js[js.index('function pctKey') :]
    key = key[: key.index('Filled: q')]
    assert 'Red: above, slate: below' in key


def test_a_phone_keeps_the_search_note_that_says_no_protein_matches():
    js = _src('kit-search.js')
    assert js.count('<span class="q-miss">No ${esc(W.marked)} protein matches') == 2
    css = _src('kit.css')
    tail = css[css.rindex('/* ---- Phone: the search note stays') :]
    assert '.q-note:has(.q-miss)' in tail and 'display: block' in tail[: tail.index('}')]
    assert re.search(r'\.q-note \{\s+display: none;', css)  # the other notes stay hidden on a phone


def test_the_compact_bar_closes_up_its_tabs_before_it_puts_any_under_more():
    js = _src('kit.js')
    fit = js[js.index('function fitDock') :]
    fit = fit[: fit.index('more.hidden = false')]
    assert fit.index("add('tight')") < fit.index("add('snug')") < fit.index("add('sw-short')")
    assert "remove('sw-short', 'tight', 'snug')" in fit
    css = _src('kit.css')
    assert '.dock.snug .dock-tabs .tab {' in css and '.dock.snug .dock-search input {' in css
