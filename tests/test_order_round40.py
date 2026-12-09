"""Round 40, order: Methods, the Filters panel, the sidebar and Previous/Next, and the selected-site chips follow the Overview (source checks, no browser)."""

from pathlib import Path

ASSETS = Path(__file__).resolve().parents[1] / 'ptmcontext' / 'web' / 'assets'


def read(name):
    return (ASSETS / name).read_text()


def test_the_counted_questions_are_printed_where_their_overview_tile_is():
    kit, counts = read('kit.js'), read('kit-counts.js')
    assert 'K.countMethod = (id) =>' in counts and 'K.methodParts' not in counts
    assert 'K.sections.method = () => {' not in counts
    assert 'Object.keys(D.count_questions || {}).map((id) => A[id])' in kit
    assert "a.kind === 'count' ? K.countMethod(a.id) : questionMethod(a)" in kit


def test_methods_lists_its_questions_under_the_overview_group_headings():
    kit = read('kit.js')
    assert 'methodGroups' in kit and 'grp.set(id, at)' in kit
    assert 'at = x.name;' in kit
    assert '<h3 class="sec-label" id="m-sec-' in kit


def test_the_filter_groups_follow_the_overview_order_and_the_heading_covers_only_its_groups():
    kit, rail, css = read('kit.js'), read('kit-rail.js'), read('kit.css')
    assert 'K.overviewGroups = () =>' in kit
    assert 'function overviewOrder(gs)' in rail and 'return overviewOrder(D.filters' in rail
    assert '<div class="fcover">' in rail and "? '</div>' : ''" in rail
    assert '.fcover {' in css


def test_a_tile_with_no_result_is_last_in_the_sidebar_and_in_previous_next_as_on_the_overview():
    kit, css = read('kit.js'), read('kit.css')
    assert ': ovSections().map(emptyLast);' in kit
    assert 'const emptyLast = (x) =>' in kit and 'const tileNone = (c) =>' in kit
    assert 'const k = x.show > 0 && x.cards.length > x.show ? x.show : x.cards.length' in kit
    assert '.ov-empty + .sec-more {' in css


def test_the_selected_site_chips_read_tcga_depmap_clinvar_gnomad_once():
    table, card = read('kit-sitetable.js'), read('kit-sitecard.js')
    assert "x.kind !== 'somatic'" in table and 'K.card.vc.line(vtb, acc, pos, false, own)' in table
    assert '.filter(({ x }) => !skip?.has(x.id))' in card and 'variantParts(tb, acc, pos, changes, skip)' in card


def test_the_methylation_state_filters_follow_the_enzymes_and_interaction_groups():
    # the Overview puts an explorer's own groups after Enzymes and readers; a filter group with no Overview tile keeps the
    # slot of the group before it, so Methylation state is listed after the interaction groups
    import yaml

    root = ASSETS.parents[2] / 'sites'
    for site, before in (('methyllysine', 'RNA and DNA'), ('methylarginine', 'Interaction evidence')):
        names = [g['name'] for g in yaml.safe_load((root / f'{site}.yaml').read_text())['website']['filters']]
        assert names.index('Methylation state') == names.index(before) + 1, site
