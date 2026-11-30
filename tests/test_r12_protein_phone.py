"""Round-12 fixes on the protein page, the site card, Interactions and the proteins download."""

from __future__ import annotations

import json
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'ptmcontext' / 'web' / 'assets'


def read(name):
    return (ASSETS / name).read_text()


def test_group_counts_follow_the_folds_drawn():
    js = read('kit-proteins.js')
    assert 'function groupCounts()' in js and '(K.afterRender ||= []).push(groupCounts)' in js
    assert "if (d.classList?.contains('pfold')) groupCounts();" in js


def test_condensate_tile_counts_the_sections_list():
    cards, prot = read('kit-pcards.js'), read('kit-proteins.js')
    assert 'K.pcCondensates = (acc)' in cards
    assert 'K.pcCondensates?.(p.acc)' in prot and 'own.analysis === f.analysis' in prot


def test_function_first_sentence_has_no_references():
    js = read('kit-proteins.js')
    assert 'fnRefs' in js and "first1.replace(/\\s*\\((?:PubMed:\\d+|[,;\\s])+\\)/g, '')" in js


def test_map_controls_behind_options_on_a_phone():
    js, css = read('kit-map.js'), read('kit.css')
    assert 'data-map-opts' in js and 'optsButton' in js and 'map-opt-item' in js
    assert 'K.map?.optsButton?.()' in read('kit-proteins.js')
    assert '.map-ctl:not(.opts-open) .map-opt-item' in css
    assert '.pgroup[open] > summary .fsum' in css
    # a two-line row label keeps clear of the labels above and below
    assert 'const dy = aside ? 0 : 10;' in js


def test_localization_says_each_thing_once():
    js = read('kit-pcards.js')
    assert 'sum: `Located in ${nPl} of ${ms.length} maps`,' in js
    assert 'maps locate it' not in js
    assert 'main.has(b) - main.has(a) || nMaps(b) - nMaps(a)' in js
    assert '.filter((x) => x[0])' in js  # no "0 condensates" beside "no condensate"


def test_site_card_phone_row_and_closed_folds():
    prot, css = read('kit-proteins.js'), read('kit.css')
    for label in ('Show in 3D', 'Source evidence', 'Open in a new tab', 'Copy link'):
        assert f'aria-label="{label}"' in prot
    assert '.site-card .card-head .tools .btn-t' in css
    assert '.pfold:not([open]) > summary .fpic' in css
    assert '.site-card .sc-kv .mono .win' in css


def test_alphamissense_note_names_what_is_less_reliable():
    js = read('kit-proteins.js')
    assert ', less reliable in a disordered region' in js
    assert 'disordered region: less reliable' not in js


def test_domain_class_names_its_source():
    for site in ('methylarginine', 'methyllysine', 'lysine', 'phospho'):
        spec = yaml.safe_load((ROOT / 'sites' / f'{site}.yaml').read_text())
        a = next(x for x in spec['analyses'] if x['id'] == 'domain_class')
        assert a['title'] == 'Nearest domain class (InterPro)'


def test_interactions_split_tudor_partners_as_the_overview_does():
    spec = yaml.safe_load((ROOT / 'sites' / 'methylarginine.yaml').read_text())
    cls = spec['website']['search']['partners']['classes']
    blocks = [
        b
        for pg in spec['website']['pages']
        for g in pg['groups']
        for s in g['sections']
        for b in s.get('blocks', [])
        if b.get('kind') == 'bars'
    ]
    vals = blocks[0]['groups']['values']
    assert 'tudor' not in vals
    assert vals['reader_tudor']['partner_class'] in cls and vals['tudor_other']['partner_class'] in cls
    assert 'partnerClass' in read('kit-interactions.js') or 'K.partnerClass' in read('kit-interactions.js')
    schema = json.loads((ROOT / 'ptmcontext' / 'schemas' / 'site.schema.json').read_text())
    assert 'partner_class' in json.dumps(schema)


def test_proteins_download_names_the_condensates():
    spec = yaml.safe_load((ROOT / 'sites' / 'methylarginine.yaml').read_text())
    cols = spec['website']['proteins']['download']
    names = [c['name'] for c in cols]
    assert names.index('condensate_names') == names.index('condensates') + 1
    col = cols[names.index('condensate_names')]
    assert col['attribute'] == 'condensates' and col['table_lookup'] == 'condensates' and col['lookup'] == 'name'
    assert 'c.table_lookup' in read('kit-tables.js')
