"""Round-19 fixes: the site card's partner list is the records' (grouped by kind, the chips filter it), the protein map leaves
out repeated UniProt rows and keeps its labels out of the row names, the long name lists fold, the writers are one list in
every view, and the other explorers' Interactions pages follow the methylarginine order and kind names."""

from pathlib import Path

import yaml

from ptmcontext import web

ASSETS = Path(web.__file__).parent / 'assets'
SITES = Path(web.__file__).parents[2] / 'sites'


def _src(name):
    return (ASSETS / name).read_text()


def _site(name):
    return yaml.safe_load((SITES / f'{name}.yaml').read_text())


def test_the_card_lists_the_partners_of_the_records_by_kind_and_its_chips_filter_them():
    js = _src('kit-sitecard.js')
    body = js[js.index('function partnerLists') :]
    body = body[: body.index('function recordsTsv')]
    assert 'recordGroups(c, rs)' in body and 'partnerRecs(c)' in js
    assert 'data-ixp=' in body and 'aria-pressed' in body and 'ixp-grp' in body
    assert 'b.n - a.n' in body  # the most structures or records first
    assert "'[data-ixp]'" in js
    ix = _src('kit-interactions.js')
    assert 'body: lists || tags + entries' in ix and 'K2.partnerLists(c)' in ix


def test_the_map_leaves_out_repeated_uniprot_rows_and_keeps_labels_out_of_the_row_names():
    js = _src('kit-map.js')
    assert 'const coveredPos = ' in js and 'const fresh = kinds.filter' in js
    assert 'all.every((f) => atMark.has(fpos(f)[0]))' in js
    assert 'left < X0' in js
    assert 'cut = boxes.some' in js


def test_the_name_lists_of_the_protein_header_fold_behind_a_caret_and_are_not_paragraphs():
    js = _src('kit-proteins.js')
    assert 'const namesRun' in js and '▸ +' in js
    assert 'namesRun(genesOf(p), 8)' in js and 'namesRun(names)' in js
    assert '<p class="aliases' not in js  # a details element cannot sit in a paragraph


def test_the_writers_are_one_list_in_the_card_the_interactions_page_and_the_protein_page():
    sc = _src('kit-sitecard.js')
    assert "s.role === 'writer' && o.writer" in sc
    assert 'function proteinRecords(p, tb, siteLabel, isListed, writerOf)' in sc
    assert 'summaryAt?.(c.acc, c.pos' in _src('kit-interactions.js')
    assert 'summaryAt?.(p.acc, pos)' in _src('kit-pix.js')


def test_the_other_partners_of_the_summary_line_open_in_place():
    sc = _src('kit-sitecard.js')
    assert '<details class="sp-more"><summary>+${int(rest.size)} more protein' in sc


def test_every_explorer_follows_the_methylarginine_order_and_kind_names_in_its_interactions_page():
    def groups(name):
        pg = next(p for p in _site(name)['website']['pages'] if p['id'] == 'interactions')
        return [[s['id'] for s in g['sections']] for g in pg['groups']]

    ref = groups('methylarginine')
    assert ref[1][:1] == ['ix-who'] and 'ixs-partners' in ref[1] and ref[1].index('ixs-partners') == 1
    for name in ('phospho', 'methyllysine', 'lysine'):
        g = groups(name)
        assert g[0][0] == 'ix-who' and g[0][-1] == 'ixs-intact', name
        assert g[1] == ['ixs-pdb', 'ixs-predicted'], name
        assert g[2][-1] == 'ixs-go', name
        if name != 'lysine':
            assert g[0][1] == 'ixs-partners', name
        labels = _site(name)['website']['protein']['card']['records']['labels']
        mr = _site('methylarginine')['marks']['attributes']['partner_class']['values']
        for k in ('binds_unmodified', 'binds_other_residue', 'binds_state_not_read', 'nucleic_acid', 'self'):
            assert labels[k] == mr[k], (name, k)
