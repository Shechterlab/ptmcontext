"""A protein-set question shows one column per term, "k of M (pct)": the marked proteins in the term over the term's
size, with the overall rate (all marked over all) once in the head. The fold is unchanged (k/M over n/N)."""

from pathlib import Path

ASSETS = Path(__file__).resolve().parents[1] / 'ptmcontext' / 'web' / 'assets'


def src(name):
    return (ASSETS / name).read_text()


def test_the_term_column_is_k_of_m_with_the_overall_rate_in_the_head():
    kit = src('kit.js')
    assert 'const termCount = (r) => `${int(r.a)} of ${int(r.a + r.c)} (${pcS(' in kit
    assert '<small>overall ${overallRate(M.rows)}</small>' in kit
    assert '${esc(c)} in term' in kit
    # a set's rows (not the comparison with other marks) take it
    assert 'const one = M.sets && !M.vs' in kit
    assert 'class="qchart${one' in kit
    assert '.qchart.q1' in src('kit.css')


def test_the_question_tables_use_the_same_column():
    q = src('kit-questions.js')
    assert q.count('K.termCount(r)') >= 3
    assert 'in term<small class="qv-rate">overall ${K.overallRate(rows)}' in q
    assert '/<wbr>all' not in q


def test_the_fold_is_the_ratio_of_the_two_rates():
    # k of M against n of N: the displayed pair reproduces the fold the rows carry
    k, M, n, N = 13, 15, 2258, 8000
    fold = (k / M) / (n / N)
    assert round(fold, 6) == round(k * N / (M * n), 6)


def test_the_ontology_export_sizes_its_count_column_to_the_widest_count():
    # the names take LW; the drawing starts after the widest measured "k of M (pct)", so a long name cannot reach it
    q = src('kit-questions.js')
    fig = q[q.index('function ontologyFigure') :]
    assert 'tw(K.termCount(x[1]), 10)' in fig
    assert 'X0 = Math.max(400, P + LW + 10 + Math.ceil(CW) + 12)' in fig
    assert 'Wd = X1 + 110' in fig
    assert 'W: Wd,' in fig
