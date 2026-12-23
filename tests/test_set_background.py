"""The background of a one-sided set test, as the pages name it: all proteins, since its counts include the marked ones."""

from ptmcontext.statistics import set_background


def test_the_background_of_a_set_test_is_all_proteins_not_the_others():
    assert set_background('other reviewed human proteins') == 'all reviewed human proteins'
    assert set_background('the other proteins a map places') == 'all proteins a map places'
    assert set_background('proteins the experiment measured') == 'proteins the experiment measured'
    assert set_background('') == ''
