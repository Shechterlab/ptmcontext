"""Round 42, order: the Methods sections of questions that belong to another tab are grouped under that tab's name (source checks, no browser)."""

from pathlib import Path

ASSETS = Path(__file__).resolve().parents[1] / 'ptmcontext' / 'web' / 'assets'


def read(name):
    return (ASSETS / name).read_text()


def test_a_question_without_a_tile_takes_the_tab_that_holds_it():
    kit = read('kit.js')
    assert 'methodTabs = new Map(' in kit
    assert 'if (grp.has(a.id) || grp.has(base(a).id)) return [];' in kit
    # the tab comes from data already there: the question's home, the site's legacy links, the page that holds it
    assert 'K.questionHome?.(a.id) || (D.legacy_links || {})[a.id]' in kit
    assert 'const pageHolds = (() => {' in kit and 'walk(pg.groups, pg.id)' in kit


def test_the_tab_groups_follow_the_overview_groups_in_the_order_of_the_tab_bar():
    kit = read('kit.js')
    assert 'const barTabs = () => {' in kit and 'TAB_ORDER.slice(1, upTo)' in kit
    assert 'tabName(v, have.get(v)?.[1] || TAB_NAME[v])' in kit  # the name the tab bar shows
    start = kit.index('const methodPlan = () => {')
    plan = kit[start : kit.index('const methodHead', start)]
    assert 'main: all.filter((a) => !methodTabs.has(a.id))' in plan
    assert 'tabs: tabs' in plan
    page = kit[kit.rindex('const P = methodPlan(),') :]
    assert page.index('P.main') < page.index('P.parts') < page.index('P.methods') < page.index('P.tabs')
    assert 'methodHead(t.name)' in page


def test_the_heading_of_a_tab_group_is_marked_as_the_overview_groups_are():
    kit = read('kit.js')
    assert '<h3 class="sec-label" id="m-sec-${esc(name.replace(' in kit
    assert kit.count('<h3 class="sec-label" id="m-sec-') == 1


def test_the_sidebar_lists_the_sections_in_the_order_they_are_printed():
    kit = read('kit.js')
    start = kit.index('K.sections.method = () =>')
    side = kit[start : start + 1800]
    assert 'methodPlan()' in side and 'P.tabs.flatMap' in side


def test_modules_name_their_tab():
    assert "methodPart.tab = 'mutations'" in read('kit-mutations.js')
    assert "tab: 'proteins'" in read('kit-tables.js')
