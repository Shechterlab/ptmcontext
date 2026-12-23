"""Round-12 fixes A: the disease tile, the Mutations page, the Overview tiles, Compare. Read from the sources."""

from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

import pytest
import yaml

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'ptmcontext' / 'web' / 'assets'
SITES = ('methylarginine', 'methyllysine', 'lysine', 'phospho')


def src(name: str) -> str:
    return (ASSETS / name).read_text()


def _sections(name: str) -> dict:
    site = yaml.safe_load((ROOT / 'sites' / f'{name}.yaml').read_text())
    return {s['name']: s for s in site['website']['overview']['sections']}


# ---- the disease tile (A1, A2) ------------------------------------------------------------------------------------------


def test_the_tile_row_says_q_and_n_and_drops_a_class_word_the_name_has():
    js = src('kit.js')
    body = js[js.index('const pickTop = ') : js.index('K.clicks.push(', js.index('const pickTop = '))]
    assert 'includes(name.toLowerCase())' in body
    assert '`q ${fq(row.q)}`' in body and '`n ${int(row.a)}`' in body


def test_the_question_page_leads_with_the_tiles_terms_in_the_tiles_order():
    kit, qs = src('kit.js'), src('kit-questions.js')
    tiles = kit[kit.index('function qTiles') : kit.index('function focus(aid)')]
    assert 'card.top && a.parents' in tiles and 'topTerms(' in tiles
    assert 'ontologyBody(a, rows, v.ontology, card)' in qs
    assert 'K.topTerms(' in qs and '{ ...card.top, n: undefined }' in qs


def test_the_selection_rule_leaves_n_open_when_it_is_not_given():
    assert 'picked.length >= (cfg.n ?? Infinity)' in src('kit.js')


@pytest.mark.parametrize('name', SITES)
def test_the_disease_card_title_and_rule(name):
    card = _sections(name)['Disease associations']['cards'][0]
    assert card['title'] == 'Disease associations (Disease Ontology)'
    assert card['top']['rank'] == 'fold' and card['top']['min_genes'] == 15


def test_the_schema_knows_the_rank_key():
    assert '"rank": {"enum": ["fold", "q"]}' in (ROOT / 'ptmcontext/schemas/site.schema.json').read_text()


# ---- the sentences that repeat the bars (A3) ----------------------------------------------------------------------------

ANSWER = r"""
const fs = require('fs'), vm = require('vm');
const win = { PTMC_MODULES: [], addEventListener() {} };
const doc = { addEventListener() {}, querySelectorAll: () => [] };
const K = { esc: s => String(s ?? ''), int: n => String(n), W: { residues: 'sites' }, fxn: v => String(v), PADJ: 0.05, PAL: {}, clicks: [] };
vm.runInContext(fs.readFileSync(process.argv[2], 'utf8'), vm.createContext({ window: win, document: doc, console }));
win.PTMC_MODULES.forEach(f => f(K));
const r = (label, v, dir) => ({ label, v, q: 0.001, dir, n: 10 });
const T = K.tilekit, rows = [r('cancer', 1.16, 'more'), r('Scaffolds', 0.5, 'less')];
const flat = [r('A', 1.0, 'same')];
console.log(JSON.stringify([T.answerOf(rows, false, 't'), T.answerOf(rows, false, 't', true), T.answerOf(flat, false, 't', true)]));
"""


@pytest.mark.skipif(not shutil.which('node'), reason='needs Node')
def test_a_tile_does_not_say_its_bars_again_but_still_says_none_differs(tmp_path):
    script = tmp_path / 'a.js'
    script.write_text(ANSWER)
    out = json.loads(
        subprocess.run(
            ['node', str(script), str(ASSETS / 'kit-tile.js')], capture_output=True, text=True, check=True
        ).stdout
    )
    assert out[0] == 'cancer: 1.16×; Scaffolds: 0.5×.'
    assert out[1] == ''
    assert out[2].startswith('None')
    assert 'K.tilekit.answerOf(ms, SETS(a.id), title, true)' in src('kit.js')


def test_the_dependency_tile_has_no_sentence_under_its_bars():
    assert 'class="tfoot"' not in src('kit-values.js')


# ---- the Mutations page (A4) --------------------------------------------------------------------------------------------


def test_a_source_without_a_site_at_q_05_gets_no_ranked_table():
    js = src('kit-mutations.js')
    assert '.filter((l) => l.sig || M.all[l.s.id])' in js
    body = js[js.index('function sourceTable') : js.index('function chartCard')]
    assert '!l.sig && !M.all[l.s.id]' in body and 'data-mu-all' in body  # the row keeps the link to the top 20 by p


def test_a_proteins_enriched_residue_note_is_said_once_per_table():
    js = src('kit-mutations.js')
    assert js.count('const noted = new Set()') == 2 and 'hotOnce(r)' in js


def test_the_row_of_a_tile_does_not_speak_the_interval():
    assert ".replace(/^(OR|95% CI) [^·]*· /, '')" in src('kit.js')


def test_a_tiles_title_stays_one_piece_on_a_touch_screen():
    js = src('kit.js')
    assert "const words = document.createElement('span')" in js and 'a.append(words)' in js


def test_the_hypermutated_switch_does_not_wrap_on_a_phone():
    css = src('kit.css')
    assert '.mu-ctl .seg button' in css and 'white-space: nowrap' in css[css.index('.mu-ctl .seg > .seg-l') :][:200]


# ---- the order of the Enzymes and readers tiles, the empty tile (A5, A6) ------------------------------------------------


@pytest.mark.parametrize('name', ('methyllysine', 'phospho'))
def test_the_tested_partner_tile_leads_the_enzymes_section(name):
    cards = _sections(name)['Enzymes and readers']['cards']
    first = cards[0]
    assert (first['analysis'] if isinstance(first, dict) else first) == 'partner_class_test'


def test_methylarginine_leads_with_the_perturbations():
    first = _sections('methylarginine')['Enzymes and readers']['cards'][0]
    assert first['analysis'] == 'perturbations'


def test_a_tile_with_no_row_behind_more_is_a_line_outside_the_grid():
    js = src('kit.js')
    assert 'restEmpty: emptyLine(back.empty)' in js and '${b.restEmpty}</details>' in js


# ---- Compare (A7) -------------------------------------------------------------------------------------------------------


def test_a_comparison_group_is_printed_once_per_group_and_the_legend_has_no_repeats():
    js = src('land-compare.js')
    assert 'seen.txt.has(e.id' in js and 'txt: new Set()' in js
    legend = js[js.index('const legend = () =>') : js.index('// ---- the controls')]
    assert 'Circle size grows' not in legend and 'Not tested' not in legend
