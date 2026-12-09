"""The Overview's tiles, in the order of the vote (five reviewers, Borda count for the order, a majority to put a tile behind
the section's More fold): visible tiles first, then those behind "More in <section>" (website.overview.sections[].show)."""

from __future__ import annotations

from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'ptmcontext' / 'web' / 'assets'

VOTE = {
    'lysine': {
        'Classes and pathways': (
            ['histone', 'panther_group', 'reactome_top_level', 'condensate_proteome'],
            ['panther_subclass', 'condensate_role'],
        ),
        'Other modifications': (['near_phospho', 'near_methylarginine', 'near_methyllysine'], ['near_phospho_high']),
        'Position in the protein': (
            ['domain_class', 'structure_context', 'disorder', 'idr_charge', 'motif'],
            ['which_factor'],
        ),
        'More questions': (
            ['hpa_location', 'cell_hcm_compartment', 'domain_context', 'condensate'],
            ['panther_class', 'reactome_pathway', 'cell_hcm_domain', 'cell_organelle_ip', 'cell_chromatin'],
        ),
    },
    'methylarginine': {
        'Classes and pathways': (
            ['panther_group', 'reactome_top_level', 'condensate_proteome'],
            ['panther_subclass', 'condensate_role'],
        ),
        'Enzymes and readers': (['perturbations', 'reader_classes'], []),
        'Other modifications': (['near_phospho', 'near_methyllysine'], ['near_phospho_high']),
        'Position in the protein': (
            ['domain_class', 'structure_context', 'disorder', 'idr_charge', 'motif'],
            [
                'sticker_context_3',
                'sticker_context_5',
                'sticker_context_3_idr',
                'sticker_context_5_idr',
                'which_factor',
            ],
        ),
        'More questions': (
            ['hpa_location', 'cell_hcm_compartment', 'domain_context', 'condensate'],
            [
                'panther_class',
                'reactome_pathway',
                'cell_hcm_domain',
                'cell_organelle_ip',
                'cell_chromatin',
                'eclip_rna_apexseq',
                'eclip_gene_tsaseq',
                'eclip_gene_hic',
            ],
        ),
    },
    'methyllysine': {
        'Classes and pathways': (
            ['histone', 'panther_group', 'reactome_top_level', 'condensate_proteome'],
            [
                'panther_subclass',
                'condensate_role',
                'histone_me1',
                'histone_me2',
                'histone_me3',
                'panther_group_me1',
                'panther_group_me2',
                'panther_group_me3',
            ],
        ),
        'Enzymes and readers': (['partner_class_test', 'partner_classes'], []),
        'Other modifications': (
            ['near_phospho', 'near_methylarginine'],
            [
                'near_phospho_me1',
                'near_phospho_me2',
                'near_phospho_me3',
                'near_phospho_high',
                'near_phospho_high_me1',
                'near_phospho_high_me2',
                'near_phospho_high_me3',
                'near_methylarginine_me1',
                'near_methylarginine_me2',
                'near_methylarginine_me3',
            ],
        ),
        'Position in the protein': (
            ['domain_class', 'structure_context', 'disorder', 'idr_charge', 'motif'],
            ['disorder_me1', 'disorder_me2', 'disorder_me3', 'which_factor'],
        ),
        'More questions': (
            ['hpa_location', 'cell_hcm_compartment', 'domain_context', 'condensate'],
            ['panther_class', 'reactome_pathway', 'cell_hcm_domain', 'cell_organelle_ip', 'cell_chromatin'],
        ),
    },
    'phospho': {
        'Classes and pathways': (
            ['panther_group', 'reactome_top_level', 'condensate_proteome'],
            ['panther_subclass', 'condensate_role'],
        ),
        'Enzymes and readers': (['partner_class_test', 'partner_classes'], []),
        'Reader motifs and functional scores': (['reader_motifs', 'functional_scores'], []),
        'Other modifications': (['near_methylarginine', 'shared_arginine', 'near_methyllysine'], []),
        'Position in the protein': (['domain_class', 'structure_context', 'disorder', 'idr_charge'], []),
        'More questions': (
            ['hpa_location', 'cell_hcm_compartment', 'domain_context', 'condensate'],
            ['panther_class', 'reactome_pathway', 'cell_hcm_domain', 'cell_organelle_ip', 'cell_chromatin'],
        ),
    },
}


def _sections(site: str) -> dict:
    web = yaml.safe_load((ROOT / 'sites' / f'{site}.yaml').read_text())['website']
    return {s['name']: s for s in web['overview']['sections']}


def _name(card) -> str | None:
    return card if isinstance(card, str) else card.get('analysis')


def test_each_section_lists_the_voted_tiles_first_and_the_rest_behind_more():
    for site, want in VOTE.items():
        secs = _sections(site)
        for name, (visible, hidden) in want.items():
            cards = [_name(c) for c in secs[name]['cards']]
            assert cards == visible + hidden, (site, name)
            assert (secs[name].get('show') or len(cards)) == len(visible), (site, name)
        # the disease section keeps the disease tile first
        assert [_name(c) for c in secs['Disease associations']['cards']][:2] == [
            'disease_ontology',
            'depmap_dependency',
        ]


def test_a_tile_with_no_row_is_a_line_in_the_fold_as_in_the_section():
    js = (ASSETS / 'kit.js').read_text()
    body = js.split('const secBody = (x, bare) => {')[1].split('// the first sections are drawn in full')[0]
    assert 'back = split(cs.slice(k))' in body and 'emptyLine(back.empty)' in body


def test_old_overview_links_still_open_the_hidden_tiles():
    js = (ASSETS / 'kit.js').read_text()
    # an opened question draws all its section's tiles, not only those in front of More
    assert 'cardHas(c, S.arg)' in js


def test_position_tiles_share_one_order_on_every_explorer():
    order = ['domain_class', 'structure_context', 'disorder', 'idr_charge', 'motif']
    for site in VOTE:
        cards = [_name(c) for c in _sections(site)['Position in the protein']['cards']]
        mine = [c for c in cards if c in order]
        assert mine == [c for c in order if c in mine], site
        assert 'disorder' not in [_name(c) for c in _sections(site)['More questions']['cards']], site
