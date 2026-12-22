"""The evidence grid of the selected-sites layout (kit-fewfig.js, run in Node): the facts a tab marks with a key become
columns in chip order, a count or a yes/no per site, drawn through the figure frame and written as TSV."""

import json
import shutil
import subprocess
from pathlib import Path

import pytest

ASSETS = Path(__file__).resolve().parent.parent / 'ptmcontext' / 'web' / 'assets'


def _run(body: str) -> dict:
    script = f"""
global.window = {{}};
global.document = {{ createElement: () => {{ let h = ''; return {{ set innerHTML(v) {{ h = v; }},
  get content() {{ const m = /<a[^>]*>(.*?)<\\/a>/.exec(h); const t = h.replace(/<[^>]*>/g, ''); return {{ querySelector: () => m ? {{ textContent: m[1].replace(/<[^>]*>/g, '') }} : null, textContent: t }}; }} }}; }} }};
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}})[c]);
const clicks = [];
const K = {{ esc, int: String, D: {{ site: {{ id: 'x' }}, proteins: [['P1', 'TARDBP'], ['P2', 'FUS']] }}, clicks: {{ push: (...a) => clicks.push(...a) }},
  S: {{ view: 'interactions' }}, TAIL_HEAD: ['data_version', 'selection'], preamble: (t, w) => `# ${{t}}\\n# What: ${{w}}\\n`, tsvTail: () => ['v1', 'sel'],
  accent: () => '#1f6f8b', PAL: {{ ink: '#111', muted: '#555', line: '#eee' }}, tw: t => String(t).length * 6, fit: t => t,
  wrap: t => [String(t)], exp: {{ menu: (k, a, l) => `<menu ${{k.join()}} ${{a}} ${{l}}>` }},
  figureFrame: o => ({{ svg: o.body, H: o.bodyH, W: o.W, key: o.keySvg, note: o.note }}), exportFigure: () => {{}} }};
eval(require('fs').readFileSync({json.dumps(str(ASSETS / 'kit-fewfig.js'))}, 'utf8')); window.PTMC_MODULES.forEach(m => m(K));
const sites = [
  {{ key: '0-275', head: '<a href="#"><b>TARDBP</b> R275</a> <span>x</span>', facts: [
    {{ text: 'Experimental', key: 'badge', label: 'Interaction evidence', word: 'Experimental' }},
    {{ text: '2 partners', key: 'partners', label: 'partners', n: 2, src: 'IntAct; Panhale et al. 2019; PRIDE PXD013338' }}, {{ text: 'by a writer' }},
    {{ text: '7 features nearby', key: 'near', label: 'features nearby', n: 7 }}, {{ text: 'whole protein' }}] }},
  {{ key: '1-12', head: '<a href="#"><b>FUS</b> R12</a>', facts: [
    {{ text: 'Experimental + pred.', key: 'badge', label: 'Interaction evidence', word: 'Experimental + pred.', ring: true }},
    {{ text: '1 partner', key: 'partners', label: 'partners', n: 1 }},
    {{ text: '3 solved structures', key: 'structures', label: 'solved structures', n: 3 }},
    {{ text: '2 features nearby', key: 'near', label: 'features nearby', n: 2 }}] }}];
{body}"""
    return json.loads(subprocess.run(['node', '-e', script], capture_output=True, text=True, check=True).stdout)


@pytest.mark.skipif(not shutil.which('node'), reason='needs Node')
def test_the_grid_keeps_the_tabs_column_order_one_evidence_column_and_leaves_out_facts_without_a_key():
    out = _run('console.log(JSON.stringify(K.fewfig.grid(sites)));')
    # "solved structures" is first shown by the second site, after the partners it follows there; "whole protein" has no key
    assert [c['label'] for c in out['cols']] == [
        'Interaction evidence',
        'partners',
        'solved structures',
        'features nearby',
    ]
    assert [c['count'] for c in out['cols']] == [False, True, True, True]
    assert out['rows'][0]['cells'] == {'badge': {'word': 'Experimental', 'ring': False}, 'partners': 2, 'near': 7}
    assert out['rows'][1]['cells']['badge'] == {'word': 'Experimental + pred.', 'ring': True}
    assert out['rows'][0]['src'] == {'partners': 'IntAct; Panhale et al. 2019; PRIDE PXD013338'}


@pytest.mark.skipif(not shutil.which('node'), reason='needs Node')
def test_the_tsv_has_a_row_per_site_a_column_per_fact_the_words_and_the_accession_and_position():
    out = _run('console.log(JSON.stringify({ t: K.fewfig.tsv(sites) }));')
    rows = [r.split('\t') for r in out['t'].rstrip('\n').split('\n') if not r.startswith('#')]
    assert '# What: ' in out['t']
    assert rows[0] == [
        'site', 'uniprot_accession', 'uniprot_position', 'Interaction evidence', 'partners', 'solved structures', 'features nearby',
        'partners source', 'data_version', 'selection',
    ]  # fmt: skip
    assert rows[1] == [
        'TARDBP R275', 'P1', '275', 'Experimental', '2', '0', '7', 'IntAct; Panhale et al. 2019; PRIDE PXD013338', 'v1', 'sel',
    ]  # fmt: skip
    assert rows[2] == ['FUS R12', 'P2', '12', 'Experimental + pred.', '1', '3', '2', '', 'v1', 'sel']


@pytest.mark.skipif(not shutil.which('node'), reason='needs Node')
def test_the_figure_shades_counts_per_column_draws_a_dot_and_a_ring_and_the_key_names_them():
    out = _run(
        "const f = K.fewfig.figure('T', sites, 'n'); console.log(JSON.stringify({ svg: f.svg, key: f.key, H: f.H }));"
    )
    assert out['svg'].count('<circle') == 2 and 'fill="none"' in out['svg']  # a dot and a ring
    assert out['svg'].count('<rect') == 5  # one shaded cell per count
    assert 'count, per column' in out['key'] and '>Experimental</text>' in out['key']
    assert '>Experimental + pred.</text>' in out['key'] and out['key'].count('<circle') == 2


@pytest.mark.skipif(not shutil.which('node'), reason='needs Node')
def test_the_menu_is_drawn_only_when_a_fact_is_in_the_grid_and_serves_the_four_formats():
    out = _run(
        "console.log(JSON.stringify({ on: K.fewfig.bar('Sites', sites), off: K.fewfig.bar('Sites', [{ key: '0-1', head: 'x', facts: [{ text: 'a' }] }]) }));"
    )
    assert 'pdf,svg,png,tsv' in out['on'] and 'data-few-fig="sites"' in out['on'] and out['off'] == ''


def test_the_tabs_hand_over_keyed_facts_and_the_module_is_registered():
    from ptmcontext.web import MODULES

    assert MODULES.index('kit-fewfig.js') > MODULES.index('kit-few.js')
    inter = (ASSETS / 'kit-interactions.js').read_text()
    assert "key: 'partners'" in inter and "key: 'near'" in inter and "key: 'whole'" not in inter
    assert 'key: `src-${x.id}`' in (ASSETS / 'kit-sitetable.js').read_text()
    assert 'K.fewfig?.bar(' in (ASSETS / 'kit-few.js').read_text()


def test_the_protein_page_offers_the_grid_in_its_sites_menu_from_the_cards_own_counts():
    prot = (ASSETS / 'kit-proteins.js').read_text()
    assert "K.fewfig.menuItems('fewp')" in prot and 'K.card.gridFacts(cardCtx(p, PV.rec, m))' in prot
    card = (ASSETS / 'kit-sitecard.js').read_text()
    assert 'function gridFacts(c)' in card and 'gridFacts,' in card
    assert '${o.extra' in (ASSETS / 'kit-export.js').read_text()
