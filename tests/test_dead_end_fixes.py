"""Links that led nowhere useful (the dead-end review): the tabs of a protein or site page carry it, the header counts open the
whole dataset, Back does not pick up the folds of the page left, a protein's complexes open at the complex, the app's label has one
target and the DepMap tile has the Methods link the other tiles have. Text checks on the sources (the built pages were crawled by
tools/audit/deadends.js)."""

from pathlib import Path

ASSETS = Path(__file__).resolve().parents[1] / 'ptmcontext' / 'web' / 'assets'
WEB = ASSETS.parent


def _read(name):
    return (ASSETS / name).read_text()


def test_the_tabs_of_a_protein_or_site_page_carry_it_when_nothing_is_selected():
    kit = _read('kit.js')
    assert "S.view === 'protein' && S.arg && !sel" in kit
    assert "link(v, '', { q: tabQ })" in kit
    assert (
        "v !== 'method' && v !== 'help' && v !== 'overview'" in kit
    )  # the Overview, Methods and Help are not lists of it
    # the dataset total is not shown on a tab that opens with the protein or site selected
    assert "n !== 'selection' && !carries(v)" in kit


def test_the_header_counts_are_the_whole_datasets_and_their_links_say_so():
    kit = _read('kit.js')
    assert 'wholeSet(link(' in kit and 'class="stat" data-whole' in kit
    assert "'whole' in a.dataset" in kit  # the click does not add the selection back
    assert "'whole' in t.dataset" in kit and 'location.hash = t.getAttribute' in kit  # nor does the in-page handler


def test_going_back_to_an_address_without_open_sections_draws_its_defaults():
    assert '} else reset(); // an address without open=' in _read('kit-openlink.js')


def test_a_protein_complexes_open_the_interactions_page_with_the_protein_at_the_complex():
    proteins, ix = _read('kit-proteins.js'), _read('kit-interactions.js')
    assert 'setHref(a, p, x.s)' in proteins and 'q: p.acc' in proteins
    assert "p.get('set')" in ix and 'ix-sets-row' in ix and 'K.landOn?.(focusRow)' in ix


def test_the_app_label_has_one_target_the_apps_code():
    assert "D.kit.url || (CIT.version ? '#method/cite' : '#method/made')" in _read('kit.js')
    init = (WEB / '__init__.py').read_text()
    assert "kit_citation().get('url') or '#method/cite'" in init and "'#method/download' if" not in init


def test_the_landing_counts_link_to_the_pages_the_header_chips_open():
    land = (WEB / 'landing.py').read_text()
    assert "num_to = ['#sites', '#proteins']" in (WEB / '__init__.py').read_text()
    assert 'c["href"] + to[i]' in land


def test_the_depmap_tile_has_the_download_menu_with_the_methods_link():
    assert "K.tilekit.dlMenu(card.title || a.title, [], 'vexp', a.id)" in _read('kit-values.js')
