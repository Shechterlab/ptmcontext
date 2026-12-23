import shutil
from pathlib import Path

import pytest
from node_harness import run_modules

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


@pytest.mark.skipif(not shutil.which('node'), reason='needs Node')
def test_a_tile_with_no_row_at_the_threshold_says_so_briefly():
    setup = (
        'const K = { D: {}, W: {}, S: {}, A: {}, esc, int: String, cap: t => t, fxn: String, PADJ: 0.05, clicks: [] };'
    )
    body = """
const row = (q, dir, v) => ({ label: 'x', q, dir, v });
console.log(JSON.stringify([[row(0.4, 'ns', 1.5), row(0.9, 'ns', 1)], [row(0.4, 'ns', 1.5), row(0.01, 'same', 1.05)]]
  .map(rows => K.tilekit.answerOf(rows, false, 'title'))));"""
    none, near = run_modules([Path(ASSETS) / 'kit-tile.js'], setup, body)
    assert none == 'No row reaches q ≤ 0.05.'
    # a fold under 1.1× that its test finds is said, not hidden as "no row"
    assert near == 'None ≥ 1.1×; 1 with q ≤ 0.05 below 1.1×.'


def test_a_class_tag_wraps_under_its_name():
    css = src('kit.css')
    block = css.split(':has(.fr-tag) {')[1].split('}')[0]
    assert 'overflow: visible' in block and 'line-clamp' not in block
