from pathlib import Path

ASSETS = Path(__file__).resolve().parents[1] / 'ptmcontext' / 'web' / 'assets'


def src(name):
    return (ASSETS / name).read_text(encoding='utf-8')


def test_the_function_text_shows_its_first_sentence_and_the_rest_behind_more():
    js, css = src('kit-proteins.js'), src('kit.css')
    assert 'fnFirst' in js and 'class="fn-rest"' in js and 'data-fn-more' in js
    assert '.fn-text.open .fn-rest' in css and '-webkit-line-clamp: 2' not in css.split('.fn-text {')[1].split('}')[0]


def test_the_cell_summary_gives_the_reference_share_only():
    js = src('kit-cell.js')
    assert 'Highest' not in js and 'highest: ' not in js
    assert 'of mapped proteins (${pctText(pctProteome())} of all reviewed)' in js
    assert '<span>Effect vs mapped proteins</span>' in js


def test_the_mutation_tables_name_who_was_tested_in_one_clause():
    js = src('kit-mutations.js')
    assert 'changed in at least one ${u}.' in js and "esc(s.unit?.[0] || 'sample')" in js
    assert 'count here' not in js


def test_the_site_table_legend_is_one_line_of_sources_and_marks():
    js = src('kit-sitetable.js')
    assert 'O/E: observed/expected.' in js and 'dashed: fewer than expected' in js
    assert 'Counts are of those with a change' not in js


def test_a_tile_with_no_row_at_the_threshold_says_so_briefly():
    js = src('kit-tile.js')
    assert (
        'None ≥ 1.1×' in js and "'No row reaches q ≤ 0.05.'" in js
    )  # a fold above 1.1× that is not significant is not "none"


def test_a_class_tag_wraps_under_its_name():
    css = src('kit.css')
    block = css.split(':has(.fr-tag) {')[1].split('}')[0]
    assert 'overflow: visible' in block and 'line-clamp' not in block
