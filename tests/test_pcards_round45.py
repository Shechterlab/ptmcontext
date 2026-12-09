"""Round 45: the findings card is "Published findings on its methylation" and sits right after the sites table; the
interaction evidence figure colors its dots by what they bind (the network's colors and words) and draws the protein's
domains and disordered regions as the map does."""

from __future__ import annotations

import re
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'ptmcontext' / 'web' / 'assets'
HUMAN = ('methylarginine', 'methyllysine', 'lysine', 'phospho')


def read(name: str) -> str:
    return (ASSETS / name).read_text()


def protein(site: str) -> dict:
    return yaml.safe_load((ROOT / 'sites' / f'{site}.yaml').read_text())['website']['protein']


def test_card_title_is_published_findings():
    p = protein('methylarginine')
    assert p['cards']['experiments']['title'] == 'Published findings on its methylation'
    for f in list((ROOT / 'sites').glob('*.yaml')) + [ASSETS / 'kit-pcards.js']:
        assert 'Experiments on its methylation' not in f.read_text(), f


def test_card_follows_the_sites_table_on_every_explorer():
    for site in HUMAN:
        p = protein(site)
        order = p['order']
        assert order.index('p-exp') == order.index('p-sitetab') + 1, site
        grp = next(g for g in p['groups'] if g['id'] == 'g-overview')
        assert grp['folds'][:3] == ['p-map', 'p-sitetab', 'p-exp'], site
        assert all('p-exp' not in g['folds'] for g in p['groups'] if g['id'] != 'g-overview'), site
        assert [f for g in p['groups'] for f in g['folds']] == order, site


def test_sidebar_and_methods_use_the_card_title_from_the_site_file():
    js = read('kit-pcards.js')
    assert 'PC[kind]?.title || title' in js  # the sidebar entry
    assert "'p-exp', 'Published findings'" in js


def test_dots_use_the_networks_colors_and_words():
    pn, nc, nw = read('kit-pnet.js'), read('kit-netcore.js'), read('kit-network.js')
    # the slots and hex values have one source, kit-netcore.js, which the network reads
    assert 'const NW_BIND_SLOT = [0, 1, 6];' in nc and 'const BIND_SLOT = K.netcore.NW_BIND_SLOT;' in nw
    assert re.search(r"const NW_CAT_LIGHT = \['#0072b2'", nc) and 'light: K.netcore.NW_CAT_LIGHT,' in nw
    assert "NW_OTHER_LIGHT = '#9aa3a8'" in nc and 'OTHER = { light: K.netcore.NW_OTHER_LIGHT,' in nw
    assert not re.search(r'#(0072b2|eb6834|9aa3a8)', nw, re.I)
    assert 'K.netcore.NW_CAT_LIGHT[k]' in pn and '`var(--nw-${k + 1})`' in pn
    assert "kind === 'binding'" in pn and 'BD?.labels?.both' in pn
    part = pn.split('const BD = ')[1].split('// ---- hooks into the protein page')[0]
    assert not re.search(r'#(0072b2|eb6834|5b6b8c|2a78d6|6250d6)', part, re.I)


def test_the_figure_has_the_regions_track_key_and_export():
    pn, mp = read('kit-pnet.js'), read('kit-map.js')
    assert 'regions: regionsOf' in mp and 'mergedDomains(rec, true)' in mp
    assert 'K.map.regions(M.rec, true)' in pn  # the export draws the track in the light colors
    assert 'keySvg: key.svg' in pn and 'ccKeyHtml(CC.cur)' in pn
    assert 'hollow: true' in pn and "'predicted only'" in pn
    # a dot opens its site card and speaks on hover and on focus
    assert 'data-cc-pos' in pn and 'tabindex="0"' in pn and "addEventListener('focusin'" in pn
    # no peptide extents or sequences are drawn
    assert 'rbdmap' not in pn.lower() and 'pclap' not in pn.lower()


def test_site_names_skip_the_ones_that_collide():
    pn = read('kit-pnet.js')
    body = pn.split('function nameSites(')[1].split('function ccSvg(')[0]
    assert 'end + 3' in body and 'K.prot.siteLabel' in body
