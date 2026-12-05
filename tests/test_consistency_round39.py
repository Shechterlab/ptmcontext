"""Links that land on what they name, counts that agree across views, and one name for a protein (no browser)."""

from pathlib import Path

from ptmcontext.web import propensity as PR

ASSETS = Path(__file__).resolve().parents[1] / 'ptmcontext' / 'web' / 'assets'


def read(name):
    return (ASSETS / name).read_text()


def test_the_waterfall_data_keeps_the_upper_tail_p_of_a_site_with_fewer_changes_than_expected():
    # [O/E, q, k, expected, p (more), p (fewer)]: the release's p of every site, as the site card prints it
    assert PR._cohort(0.94, 1.0, 2, 2.1, 0.64, 0.64) == [0.94, 1.0, 2, 2.1, 0.64, 0.64]
    assert (
        PR._cohort(2.8, 1.0, 6, 2.1, 0.017, 0.9)[5] is None
    )  # the lower tail of a site with more than expected says nothing
    assert PR._cohort(None, None, 0, 2.1, None, None) == [None, None, 0, 2.1, None, None]


def test_a_term_on_the_protein_page_links_to_its_row_on_the_question_page():
    kit, prot = read('kit.js'), read('kit-proteins.js')
    assert "K.paramScope = { rows: ['protein'], term: ['overview'] }" in kit
    assert 'K.termLink = (id, cat)' in kit and 'K.termLink(x.r.analysis || a.id, x.r.category)' in prot
    # the question opens its chart and all its sets and outlines the row, as the +N more link does
    assert 'S.term && !termSeen && S.arg === a.id && rows.some((r) => r.category === S.term)' in kit
    assert 'data-chart="${esc(a.id)}"${CH.has(a.id)' in kit


def test_the_selected_sites_block_can_show_all_its_sites():
    few, table = read('kit-few.js'), read('kit-sitetable.js')
    assert 'Show all ${int(total)}' in few and 'Show the first ${MAX}' in few and '[data-few-all]' in few
    assert 'K.few.picked(K.few.isAll())' in table and 'expand: true' in table


def test_the_changes_note_links_its_sites_and_the_table_length_uses_the_pages_numbering():
    prop, tables = read('kit-propensity.js'), read('kit-tables.js')
    assert 'hotNoteHtml' in prop and "K.link('protein', `${acc}/${t}`)" in prop
    assert read('kit-mutations.js').count('K.prop.hotNoteHtml(') == 2
    assert 'K.prot.length(p.acc, p.len)' in tables and tables.count('plen(p)') == 3


def test_the_interactions_tab_counts_the_partners_the_card_counts():
    card, ix = read('kit-sitecard.js'), read('kit-interactions.js')
    assert 'const partnerRecs = (c) => (has(RC.table) ? at(c.tb, RC.table, c.pos) : []);' in card
    assert 'K.prot?.gene?.(acc.get(l))' in ix
