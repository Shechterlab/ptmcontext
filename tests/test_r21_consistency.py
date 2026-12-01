"""One count, one name, one scope for what two views show of the same thing: the Network note's partners, the site table's
changes under the hypermutated filter, one name per condensate, the Found in line's compartments, and the downloads'
columns (the Sites download's partners by region and writers; the Proteins download's count named for its scope)."""

from __future__ import annotations

from pathlib import Path

import yaml

from ptmcontext import context_marks as CM

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'ptmcontext' / 'web' / 'assets'


def _js(name):
    return (ASSETS / name).read_text()


def test_the_network_note_counts_string_partners_as_the_protein_page_does():
    js = _js('kit-network.js')
    assert 'data-nw-pn' in js and 'K.pix.partnersOf' in js
    # the drawn partners stand against the protein's STRING partners in all, kit-pix.js's count
    assert "of its ${int(n)} STRING ${plural(n, 'partner', 'partners')} that" in js


def test_the_site_table_names_the_count_in_all_samples_beside_a_count_without_hypermutated():
    prop = _js('kit-propensity.js')
    assert '(${int(v.all ?? v.kAll)} in all)' in prop and 'v.nh &&' in prop
    st = _js('kit-sitetable.js')
    assert 'all: numOf(v.kAll)' in st and 'nh: !!v.nh' in st
    assert st.count('all: c.all, nh: c.nh') == 2  # the table cell and the small selection's line


def test_found_in_names_a_compartment_as_the_drawing_does_and_the_maps_table_keeps_the_terms():
    cell, pc = _js('kit-cell.js'), _js('kit-pcards.js')
    assert 'places: [...new Set(sets.map((s) => drawnName(aid, s)))]' in cell
    assert 'sets: sets.map((s) => label(aid, s)),' in cell
    assert 'flatMap((m) => m.places)' in pc and 'esc(m.sets.join' in pc


def test_every_site_names_the_two_stress_granule_condensates_once():
    names = {'DEE660B4': 'Stress granule (CD-CODE)', 'A40D6D0A': 'DHX9 stress granule (CD-CODE)'}
    for site in ('methylarginine', 'phospho', 'methyllysine', 'lysine'):
        d = yaml.safe_load((ROOT / 'sites' / f'{site}.yaml').read_text())
        t = d['website']['tables']['condensates']
        assert t['override'] == {k: {'name': v} for k, v in names.items()}, site
        text = (ROOT / 'sites' / f'{site}.yaml').read_text()
        assert all(f'{k}: "{v}"' in text for k, v in names.items()), site  # the questions' own labels say the same


def test_the_sites_download_has_partners_by_region_and_writers():
    d = yaml.safe_load((ROOT / 'sites' / 'methylarginine.yaml').read_text())
    cols = {c['name']: c for c in d['website']['sites']['download']}
    # the partners of a kind of evidence are read from the interactions table, as the card's chip counts them
    assert cols['binds_region_partners'] == {
        'name': 'binds_region_partners',
        'table': 'interactions',
        'kinds': ['intact_binding_region'],
        'field': 'partner',
    }
    assert cols['other_reaction_region_partners']['where'] == {'group': 'other_reaction'}
    assert cols['writer'] == {'name': 'writer', 'writer': True}
    sites = _js('kit-sites.js')
    assert 'c.writer' in sites and 'K.siteWriter(m)' in sites and 'role_labels?.writer' in sites
    assert 'noLoad: true' in _js('kit-sitetable.js') and 'other.noLoad' in _js('kit-proteins.js')


def test_the_proteins_download_names_the_scope_of_a_context_mark_count():
    e = {'id': 'phospho', 'label': 'Phosphosite'}
    assert CM.count_column(e) == 'phospho_sites_without_by_similarity'
    assert CM.count_column({**e, 'drop_evidence': []}) == 'phospho_sites'
    from test_context_marks import _site

    s = _site()
    s['website']['proteins']['download'] = []
    assert [c['name'] for c in CM.expand(s)['website']['proteins']['download']][-1:] == [
        'phos_sites_without_by_similarity'
    ]


def test_the_sites_download_reads_a_site_as_the_card_does():
    """A selection's mark row is [protein, position, classes, attributes, window]; the page's mark is [position, window, ...]."""
    table, prot, sites, card = (
        _js('kit-sitetable.js'),
        _js('kit-proteins.js'),
        _js('kit-sites.js'),
        _js('kit-sitecard.js'),
    )
    # the attributes are decoded as the Sites cards decode them (the selection's own order), not by the page's attribute list
    assert 'const attrOf = (m) => (name) => K.tables.attrStr(m, name);' in table
    # the selection row's position and window reach the card's context, so the records at the site are the site's own
    assert 'at = { pos: m[0], window: m[1] }' in prot
    assert '{ pos, window: other.m[4] }' in prot
    # a partner is named by its gene, else its accession, in the download and on the card's chips
    assert 'partnerName,' in card
    assert "c.field === 'partner' && K.card.partnerName ? K.card.partnerName(r) : r[c.field]" in sites
