"""Links that led nowhere useful (the dead-end review): the tabs of a protein or site page carry it, the header counts open the
whole dataset, Back does not pick up the folds of the page left, a protein's complexes open at the complex, the app's label has one
target and the DepMap tile has the Methods link the other tiles have. Text checks on the sources (the built pages were crawled by
tools/audit/deadends.js)."""

import json
import shutil
import subprocess
from pathlib import Path

import pytest

ASSETS = Path(__file__).resolve().parents[1] / 'ptmcontext' / 'web' / 'assets'
WEB = ASSETS.parent


def _read(name):
    return (ASSETS / name).read_text()


def test_the_tabs_of_a_protein_or_site_page_carry_it_when_nothing_is_selected():
    kit = _read('kit.js')
    assert "S.view === 'protein' && S.arg && !sel" in kit
    assert "link(v, '', { q: tabQ })" in kit
    assert (
        "v !== 'method' && v !== 'help' && v !== 'overview'" in kit
    )  # the Overview, Methods and Help are not lists of it
    # the dataset total is not shown on a tab that opens with the protein or site selected
    assert "n !== 'selection' && !carries(v)" in kit


def test_the_header_counts_keep_the_selection_when_clicked():
    kit = _read('kit.js')
    assert 'wholeSet' not in kit and "'whole' in" not in kit and 'data-whole' not in kit
    assert 'class="stat" href=' in kit  # a link written without the selection gets it when followed (carryLink)


@pytest.mark.skipif(not shutil.which('node'), reason='needs Node')
def test_going_back_to_an_address_without_open_sections_draws_its_defaults():
    # run in Node: a section opened by the reader, another one closed, then Back to the page's address without open=
    script = f"""
global.window = {{}}; global.HTMLDetailsElement = class {{}};
const on = {{}}; let dom = [];
global.document = {{ addEventListener: (t, f) => (on[t] = f), querySelector: () => null, querySelectorAll: () => dom, getElementById: (id) => dom.find(d => d.id === id) || null }};
const K = {{ S: {{ view: 'interactions', arg: '' }}, folds: {{}}, paramsIn: [], hashOut: [], afterRender: [], writeHash: () => {{}} }};
eval(require('fs').readFileSync({json.dumps(str(WEB / 'assets' / 'kit-openlink.js'))}, 'utf8')); window.PTMC_MODULES.forEach(m => m(K));
const mk = (id, open) => Object.assign(new HTMLDetailsElement(), {{ id, open }});
const out = () => {{ const p = new URLSearchParams(); K.hashOut.forEach(f => f(p)); return p.get('open'); }};
const visit = (q) => {{ K.paramsIn.forEach(f => f(new URLSearchParams(q))); K.afterRender.forEach(f => f()); }};
const click = (d) => {{ d.open = !d.open; on.click(); on.toggle({{ target: d }}); }};
dom = [mk('ix-a', false), mk('ix-b', true)]; visit('');
click(dom[0]); click(dom[1]);
const left = out();
visit('');
console.log(JSON.stringify({{ left, open: dom.map(d => d.open), after: out() }}));
process.exit(0);"""
    out = json.loads(subprocess.run(['node', '-e', script], capture_output=True, text=True, check=True).stdout)
    assert out == {'left': 'ix-a,-ix-b', 'open': [False, True], 'after': None}


def test_a_protein_complexes_open_the_interactions_page_with_the_protein_at_the_complex():
    proteins, ix = _read('kit-proteins.js'), _read('kit-interactions.js')
    assert 'setHref(a, p, x.s)' in proteins and 'q: p.acc' in proteins
    assert "p.get('set')" in ix and 'ix-sets-row' in ix and 'K.landOn?.(focusRow)' in ix


def test_the_app_label_has_one_target_the_apps_code():
    assert "D.kit.url || (CIT.version ? '#method/cite' : '#method/made')" in _read('kit.js')
    init = (WEB / '__init__.py').read_text()
    assert "kit_citation().get('url') or '#method/cite'" in init and "'#method/download' if" not in init


def test_the_landing_counts_link_to_the_pages_the_header_chips_open():
    land = (WEB / 'landing.py').read_text()
    assert "num_to = ['#sites', '#proteins']" in (WEB / '__init__.py').read_text()
    assert 'c["href"] + to[i]' in land


def test_the_depmap_tile_has_the_download_menu_with_the_methods_link():
    assert "dlMenu(card.title || a.title, ['pdf', 'svg', 'png', 'tsv'], 'vm-exp', a.id)" in _read('kit-values.js')
