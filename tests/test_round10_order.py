"""Round 10, order: the owner's order of groups on the filter rail, the Compare page, Methods, Interactions, the Overview
of lysine, the site card and Help."""

from __future__ import annotations

import json
from pathlib import Path

import yaml
from test_context_marks import ENTRY, _site, table  # noqa: F401

from ptmcontext import context_marks as CM

ROOT = Path(__file__).resolve().parents[1]
HUMAN = ('methylarginine', 'methyllysine', 'lysine', 'phospho')
RAIL_FIRST = ['Localization', 'Disease associations and mutations', 'Classes and pathways']


def site(name: str) -> dict:
    return yaml.safe_load((ROOT / 'sites' / f'{name}.yaml').read_text())


def test_a_filters_group_of_the_context_name_holds_its_place(table):  # noqa: F811
    s = _site()
    s['website']['filters'] = [{'name': 'Other modifications'}, {'name': 'Last', 'analyses': []}]
    w = CM.expand(s)['website']
    assert [g['name'] for g in w['filters']] == ['Other modifications', 'Last']
    assert w['filters'][0]['attributes'] == ['ctx_near_phos']


def test_every_explorer_lists_the_filter_groups_in_the_owner_order():
    for n in HUMAN:
        names = [g['name'] for g in site(n)['website']['filters']]
        assert names[: len(RAIL_FIRST)] == RAIL_FIRST, n
        assert names[-1] in ('Studies and databases', 'Databases'), n
        assert 'Disease associations and variants' not in names
        assert names.index('Other modifications') < names.index('Sequence motif'), n
        assert names.index('Sequence motif') < names.index('Structural context'), n


def test_compare_lists_its_groups_in_the_owner_order():
    ids = [g['id'] for g in yaml.safe_load((ROOT / 'sites' / 'landing.yml').read_text())['compare']['groups']]
    assert ids == ['cell', 'disease', 'panther', 'condensates', 'nucleic', 'disorder', 'motifs']


def test_methods_lists_the_questions_in_the_overview_order_with_controls_last():
    js = (ROOT / 'ptmcontext' / 'web' / 'assets' / 'kit.js').read_text()
    assert 'const methodOrder = (withCounts) =>' in js
    assert (
        "a.kind === 'count' ? K.countMethod(a.id) : questionMethod(a)" in js
        and 'const all = methodOrder(true)' in js
        and 'qs = (as) => as.filter((a) => !K.listHides(a)).map((a) => [`m-q-${a.id}`' in js
    )
    assert 'D.analyses.map(questionMethod)' not in js
    assert 'a.control_of ? 2e6 : 0' in js


def test_the_interactions_page_lists_partners_then_structures_then_rna_and_dna():
    for n in HUMAN:
        pg = next(p for p in site(n)['website']['pages'] if p['id'] == 'interactions')
        names = [g['name'] for g in pg['groups']]
        body = [x for x in names if x != 'Summary']
        assert body == ['Binding proteins and partners', 'Structures and models', 'RNA and DNA'], n
        assert names[0] == ('Summary' if n == 'methylarginine' else body[0]), n
        assert not [s for g in pg['groups'] for s in g['sections'] if s.get('place') == 'top'], n
        assert pg['groups'][names.index('Binding proteins and partners')].get('open') is True
    ma = next(p for p in site('methylarginine')['website']['pages'] if p['id'] == 'interactions')
    last = ma['groups'][-1]
    assert last['name'] == 'RNA and DNA' and 'ix-nac' in [s['id'] for s in last['sections']]


def test_lysine_overview_puts_its_modification_sections_in_the_explorers_own_slot():
    site_ = site('lysine')['website']['overview']
    assert 'group_order' not in site_  # the shared order, with "*" after Enzymes and readers, applies
    shared = json.loads((ROOT / 'ptmcontext/config/overview_groups.json').read_text())['shared']
    assert shared.index('Enzymes and readers') + 1 == shared.index('*') == shared.index('Other modifications') - 1
    names = [s['name'] for s in site_['sections']]
    assert names.index('Same lysine, different modifications') < names.index('Modification type')


def test_methyllysine_classes_show_the_all_states_tiles_and_fold_the_per_state_ones():
    sec = next(
        s for s in site('methyllysine')['website']['overview']['sections'] if s['name'] == 'Classes and pathways'
    )
    ids = [c['analysis'] for c in sec['cards']]
    per_state = [i for i in ids if i.endswith(('_me1', '_me2', '_me3'))]
    assert per_state and ids[-len(per_state) :] == per_state
    # the all-states tiles of the vote show; the per-state tiles are behind "More" with the others the vote hid
    assert sec['show'] <= len(ids) - len(per_state) and set(per_state) <= set(ids[sec['show'] :])


def test_the_four_site_files_pass_the_site_checks():
    from ptmcontext import site as S

    for n in HUMAN:
        assert not S.website_problems(S.load_site(ROOT / 'sites' / f'{n}.yaml')), n


def test_the_site_card_has_a_mutations_block_then_an_interactions_block():
    src = (ROOT / 'ptmcontext/web/assets/kit-proteins.js').read_text()
    card = (ROOT / 'ptmcontext/web/assets/kit-sitecard.js').read_text()
    assert '<h4>Mutations at ${esc(siteOf(p, m[0]))}</h4>' in src and 'id="sc-variants"' in src
    assert 'Variants at' not in src
    assert (
        src.index('id="sc-variants"') < src.index('id="sc-interactions"') < src.index('${wr}${callsRow ?')
    )  # the code; the card's order is website.protein.card.blocks
    assert "group('records', 'Sources'" in src and 'UniProt and sources' not in src
    assert '<summary>Key</summary>' not in card


def test_the_mutations_page_leads_with_the_chart_then_one_compact_table():
    mu = (ROOT / 'ptmcontext/web/assets/kit-mutations.js').read_text()
    assert "answer = (c ? c.html : '') + sourceTable(lists) + (c ? c.forms : '')" in mu
    body = mu[mu.index('function sourceTable') : mu.index('function chartCard')]
    names = ['TCGA tumors', 'DepMap cell lines', 'ClinVar (clinical variants)', 'gnomAD (population variants)']
    for site in sorted((ROOT / 'sites').glob('*.yaml')):  # each source names its row, its question and its class
        cfg = yaml.safe_load(site.read_text())
        if (cfg.get('website') or {}).get('propensity'):
            assert [s['row']['label'] for s in cfg['website']['propensity']['sources']] == names, site.name
    assert body.count('<th scope="col">') == 3 and 'Sites with q &lt; 0.05' in body and 'vs other' in body
    assert 'sourceTiles' not in mu and 'mu-src-0' not in mu and 'Per-site tests:' not in mu
    # the ranked tables follow the table; the bar and the chart come first in the ranked view
    assert "${V === 'ranked' ? bar + answer : ''}" in mu and '${body}' in mu
    assert "TILE_IDS = ['cancer_change', 'clinvar_plp', 'gnomad_variant']" in mu


def test_help_ends_with_whats_new_and_what_changed():
    js = (ROOT / 'ptmcontext/web/assets/kit-help.js').read_text()
    body = js[js.index('function helpPage()') : js.index('// the rest of the old Help page')]
    assert body.index("'h-search'") < body.index('whatsNew() +') < body.index('appChanges() +')
    assert body.index("'h-mutations'") < body.index('whatsNew() +')
