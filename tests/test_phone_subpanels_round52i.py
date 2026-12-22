"""Opened sections on a phone, the Structure and Conservation headings, and labels that would touch in figures."""

from pathlib import Path

import pytest
import yaml

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'ptmcontext' / 'web' / 'assets'


def _src(name):
    return (ASSETS / name).read_text()


@pytest.mark.parametrize('site', ['methylarginine', 'methyllysine', 'lysine', 'phospho'])
def test_structure_and_conservation_are_two_headings(site):
    groups = yaml.safe_load((ROOT / 'sites' / f'{site}.yaml').read_text())['website']['protein']['groups']
    folds = {g['title']: g['folds'] for g in groups}
    assert folds['Structure'] == ['p-struct'] and folds['Conservation'] == ['p-cons']
    assert 'Conservation and structure' not in folds
    assert "'g-evidence': 'g-structure'" in _src('kit-openlink.js')


def test_a_heading_with_one_section_opens_it():
    assert 'if (f.length === 1) f[0].open = true;' in _src('kit-proteins.js')


def test_stacked_tables_wrap_their_cells_and_column_names_in_every_density():
    css = _src('kit.css')
    block = css[css.index('---- Phone: opened sections.') :]
    assert 'table.stackable.stackable.stackable td[data-label]::before' in block and 'white-space: normal' in block
    assert "'. s'" in block  # the section's line starts where its title does


def test_a_wide_table_has_one_scroll_hint_right_above_it():
    t = _src('kit-tablefit.js')
    assert 'const HINT = new WeakMap();' in t
    assert 'if (h && el.previousElementSibling !== h) el.before(h);' in t


def test_labels_that_would_touch_are_set_apart_in_figures():
    assert 'top - 22 - 15 * lev[c.pos]' in _src('kit-nucev.js')
    kit = _src('kit.js')
    assert ': thinTicks(\n            sc.grid.map(' in kit
