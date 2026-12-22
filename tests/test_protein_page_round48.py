"""The protein page's closed "Miscellaneous" group: Disease associations, Other modifications and Sequence sit in it, at the
end of the page, on the four human explorers; a link that opens one of them opens the group."""

from __future__ import annotations

from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'ptmcontext' / 'web' / 'assets'
HUMAN = ('methylarginine', 'methyllysine', 'lysine', 'phospho')
MOVED = ['p-dis', 'p-ptm', 'p-seq']


def protein(site: str) -> dict:
    return yaml.safe_load((ROOT / 'sites' / f'{site}.yaml').read_text())['website']['protein']


def test_all_analyses_is_the_last_group_with_the_three_cards():
    for site in HUMAN:
        groups = protein(site)['groups']
        assert groups[-1]['id'] == 'g-all' and groups[-1]['title'] == 'Miscellaneous', site
        assert groups[-1]['folds'] == MOVED, site
        assert not groups[-1].get('switch'), site
        others = [f for g in groups[:-1] for f in g['folds']]
        assert not set(MOVED) & set(others), site


def test_the_group_is_closed_at_the_start_and_the_order_ends_with_it():
    for site in HUMAN:
        p = protein(site)
        assert not set(MOVED) & set(p['open']), site
        assert p['order'][-3:] == MOVED, site
        assert all(g['folds'] for g in p['groups']), site  # no empty group is left behind


def test_the_rest_keeps_the_section_order():
    for site in HUMAN:
        order = protein(site)['order']
        rest = ['p-cell', 'p-cond', 'p-mutations', 'p-kinds', 'p-ix', 'p-regions', 'p-cluster', 'p-struct', 'p-cons']
        at = [order.index(x) for x in rest]
        assert at == sorted(at), site


def test_a_link_to_a_moved_card_opens_the_group():
    js = (ASSETS / 'kit-proteins.js').read_text()
    # #protein/ACC/p-seq: the group of the fold opens with it
    assert 'GROUPS.find((x) => (x.folds || []).includes(PV.focus))' in js and 'PV.open[g.id] = true' in js
    # an in-page jump does the same
    assert "d.closest('details.pgroup')" in js
    # ?open=p-xxx opens every closed ancestor of the fold, with its id
    ol = (ASSETS / 'kit-openlink.js').read_text()
    assert "parentElement?.closest('details')" in ol and 'a.open = true' in ol
