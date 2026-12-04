"""The source names of the site card's Mutations rows link to the Mutations page at that source's view; the address keeps the view."""

from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

import pytest

ASSETS = Path(__file__).resolve().parents[1] / 'ptmcontext' / 'web' / 'assets'

STUB = r"""
const fs = require('fs');
global.window = global; const noop = () => {}; global.addEventListener = noop; global.matchMedia = () => ({ matches: false });
const el = () => ({ style: {}, setAttribute: noop, appendChild: noop, addEventListener: noop });
global.document = { createElement: el, head: el(), body: el(), addEventListener: noop, querySelectorAll: () => [] };
const D = JSON.parse(process.argv[1]);
const S = { view: 'mutations' };
const K = { D, A: {}, W: { mark: 'site', marks: 'sites' }, S, esc: (s) => String(s ?? ''), int: (n) => String(n), clicks: [], paramsIn: [], paramsOut: [],
  afterRender: [], views: {}, tabs: [], sel: { siteKey: (x) => (x ? { key: x } : null), active: () => false }, render: noop, link: (v, a, e) => '#' + v + '?' + new URLSearchParams(e || {}) };
for (const f of ['kit-propensity.js', 'kit-mutations.js']) eval(fs.readFileSync(process.argv[2] + '/' + f, 'utf8'));
window.PTMC_MODULES.forEach((m) => m(K));
"""

DATA = {
    'propensity': {
        'shards': 7,
        'wf': {'file': 'wf.json'},
        'cv': {'file': 'cv.json'},
        'gn': {'file': 'gn.json', 'source': 'gnomad_v4_1'},
        'hypermutated': {'per_mb': 10},
        'sources': [
            {'id': 'tcga_mc3', 'label': 'TCGA', 'kind': 'somatic', 'frequency_source': True},
            {'id': 'depmap_24q4', 'label': 'DepMap', 'kind': 'somatic', 'frequency_source': True},
            {'id': 'clinvar', 'label': 'ClinVar', 'kind': 'germline', 'descriptive': True},
            {'id': 'gnomad_v4_1', 'label': 'gnomAD', 'kind': 'germline', 'lower_tail': True},
        ],
    }
}


def _node(body, data=DATA):
    if not shutil.which('node'):
        pytest.skip('needs Node')
    run = subprocess.run(['node', '-e', STUB + body, json.dumps(data), str(ASSETS)], capture_output=True, text=True)
    assert run.returncode == 0, run.stderr[-1500:]
    return json.loads(run.stdout)


def test_each_source_word_names_the_view_that_holds_its_rows():
    got = _node(
        "console.log(JSON.stringify(['TCGA', 'DepMap', 'gnomAD', 'ClinVar', 'Other'].map((w) => K.mut.srcView(w))));"
    )
    assert got == [
        {'mv': 'ranked', 'ms': 'tcga_mc3'},
        {'mv': 'ranked', 'ms': 'depmap_24q4'},
        {'mv': 'ranked', 'ms': 'gnomad_v4_1'},
        {'mv': 'clinvar'},
        None,
    ]


def test_a_source_is_found_by_its_id_when_the_label_says_nothing():
    got = _node("console.log(JSON.stringify([K.mut.srcView('tumors', 'depmap_24q4'), K.mut.srcView('x', 'x')]));")
    assert got == [{'mv': 'ranked', 'ms': 'depmap_24q4'}, None]


def test_without_a_clinvar_view_the_name_stays_plain():
    data = json.loads(json.dumps(DATA))
    del data['propensity']['cv']
    assert _node("console.log(JSON.stringify(K.mut.srcView('ClinVar')));", data) is None


def test_the_address_keeps_the_source_and_the_view_across_a_reload():
    # the address a source link writes is read back as the same source and view, and written out again unchanged
    got = _node(
        'const one = (q) => { K.paramsIn.forEach((f) => f(new URLSearchParams(q))); const p = new URLSearchParams(); '
        'K.paramsOut.forEach((f) => f(p)); return p.toString(); };'
        "console.log(JSON.stringify(['ms=depmap_24q4&mv=ranked', 'ms=gnomad_v4_1&mv=ranked', 'mv=clinvar', 'mv=ranked'].map(one)));"
    )
    assert got == ['ms=depmap_24q4&mv=ranked', 'ms=gnomad_v4_1&mv=ranked', 'mv=clinvar', '']


def test_only_an_address_naming_a_source_view_marks_and_scrolls_to_the_row():
    src = (ASSETS / 'kit-mutations.js').read_text()
    assert "M.pick = M.land = p.has('ms') || p.get('mv') === 'clinvar';" in src
    # the mark is drawn with the table (a redraw keeps it); the scroll happens once
    assert src.count('aria-current="true"') == 2 and 'const stopLand = () => (M.land = false);' in src
    assert "const mark = M.pick && shown.length === 1 && M.view === 'ranked';" in src


def test_the_card_writes_each_source_name_through_one_function():
    prot = (ASSETS / 'kit-proteins.js').read_text()
    assert prot.count('K.card.changes(c, srcOf)') == 1 and prot.count('K.card.variants(c, srcOf)') == 1
    assert 'srcLink,' in prot
    assert 'K.prot?.srcLink?.(s.label, acc, pos, s.id)' in (ASSETS / 'kit-propensity.js').read_text()
    card = (ASSETS / 'kit-sitecard.js').read_text()
    assert card.count('(${src(x.label)})') == 3 and '<b>${src(x.label)}</b>' in card


def test_on_the_mutations_page_the_row_labels_open_the_card_and_the_uniprot_row_is_shared():
    prot = (ASSETS / 'kit-proteins.js').read_text()
    # the card's labels open the Mutations page; the page's copy (no button) opens the card at this block
    assert "to = button ? mutHref(acc, pos) : K.link('protein', `${acc}/${pos}`, { open: 'sc-variants' })" in prot
    # the UniProt variants row is drawn by one function, for the card and for the page's copy, from the cached UniProt call
    assert prot.count('uniVarRow(p, pos) +') == 1 and prot.count('<dt>UniProt variants</dt>') == 1


def test_every_explorer_names_the_first_mutations_row_alike():
    import yaml

    labels = {}
    for f in sorted((Path(__file__).resolve().parents[1] / 'sites').glob('*.yaml')):
        card = (yaml.safe_load(f.read_text()).get('website', {}).get('protein', {}) or {}).get('card') or {}
        if card.get('changes') or card.get('change_counts'):
            labels[f.stem] = (card.get('labels') or {}).get('changes')
    assert labels and set(labels.values()) == {'In cancers'}, labels
