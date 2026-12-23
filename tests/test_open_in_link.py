"""Open sections in the address (kit-openlink.js, run in Node with a small DOM stand-in): `open=` lists the folds whose state
differs from the default, a leading "-" marks one closed that opens by default, a link reopens them after a render, an id the
page lacks is ignored, and another page starts clean."""

import json
import shutil
import subprocess
from pathlib import Path

import pytest

ASSETS = Path(__file__).resolve().parent.parent / 'ptmcontext' / 'web' / 'assets'


def _src(name):
    return (ASSETS / name).read_text()


def test_the_address_writes_and_reads_open_with_plain_commas_and_the_modules_are_wired():
    kit, mod = _src('kit.js'), _src('kit-openlink.js')
    assert "'open=' + v.split(',').map(encodeURIComponent).join(',')" in kit
    assert '(K.hashOut || []).forEach((f) => f(p))' in kit and 'K.hashOut = [];' in kit
    assert 'K.paramsIn.push' in mod and 'K.hashOut.push' in mod and 'K.afterRender' in mod
    assert 'kit-openlink.js' in (ASSETS.parent / '__init__.py').read_text()
    assert 'keeps the sections that are open' in _src('kit-help.js')


def test_folds_without_an_id_get_one_from_their_section_key():
    assert 'class="dis-group" id="dg-${esc(aid)}-' in _src('kit-questions.js')
    assert 'class="ix-fold" id="ixf-${esc(bkey(pg, sec, bi))}-' in _src('kit-interactions.js')
    assert 'const fid = (site, sid) => `few-${slug(site.key)}-${slug(sid)}`' in _src('kit-few.js')


@pytest.mark.skipif(not shutil.which('node'), reason='needs Node')
def test_open_ids_round_trip_through_the_address_and_reapply_after_a_render():
    script = f"""
global.window = {{}}; global.HTMLDetailsElement = class {{}};
const listeners = {{}};
global.document = {{ addEventListener: (t, f) => (listeners[t] = f), querySelectorAll: () => dom, getElementById: () => null }};
const mk = (id, open) => Object.assign(new HTMLDetailsElement(), {{ id, open }});
let dom = [];
const S = {{ view: 'interactions', arg: '' }}, writes = [];
const K = {{ S, folds: {{}}, paramsIn: [], hashOut: [], afterRender: [], writeHash: () => writes.push(1) }};
eval(require('fs').readFileSync({json.dumps(str(ASSETS / 'kit-openlink.js'))}, 'utf8')); window.PTMC_MODULES.forEach(m => m(K));
const out = () => {{ const p = new URLSearchParams(); K.hashOut.forEach(f => f(p)); return p.get('open'); }};
const res = {{}};
// a link: one fold opened, one closed that opens by default, one the page lacks
K.paramsIn.forEach(f => f(new URLSearchParams('open=few-a-p,-ix-b,nope')));
dom = [mk('few-a-p', false), mk('ix-b', true), mk('other', false)];
K.afterRender.forEach(f => f());
res.applied = dom.map(d => d.open);
res.back = out();
// the reader closes the first again: it is the default, so it leaves the address
dom[0].open = false; listeners.click(); listeners.toggle({{ target: dom[0] }});
res.after = out();
// a new fold opened by a click is recorded; one drawn open without a click is not
dom.push(mk('late', false)); K.afterRender.forEach(f => f());
dom[3].open = true; listeners.click(); listeners.toggle({{ target: dom[3] }});
res.late = out();
// another page starts clean
S.view = 'sites'; K.paramsIn.forEach(f => f(new URLSearchParams('')));
res.other = out();
console.log(JSON.stringify(res));"""
    out = json.loads(subprocess.run(['node', '-e', script], capture_output=True, text=True, check=True).stdout)
    assert out['applied'] == [True, False, False]
    assert out['back'] == 'few-a-p,nope,-ix-b'
    assert out['after'] == 'nope,-ix-b'
    assert out['late'] == 'nope,late,-ix-b'
    assert out['other'] is None


@pytest.mark.skipif(not shutil.which('node'), reason='needs Node')
def test_an_old_fold_id_in_the_address_opens_the_renamed_group():
    script = f"""
global.window = {{}}; global.HTMLDetailsElement = class {{}};
global.document = {{ addEventListener: () => {{}}, querySelector: () => null, querySelectorAll: () => dom, getElementById: () => null }};
const mk = (id, open) => Object.assign(new HTMLDetailsElement(), {{ id, open }});
let dom = [];
const K = {{ S: {{ view: 'interactions', arg: '' }}, folds: {{}}, paramsIn: [], hashOut: [], afterRender: [], writeHash: () => {{}} }};
eval(require('fs').readFileSync({json.dumps(str(ASSETS / 'kit-openlink.js'))}, 'utf8')); window.PTMC_MODULES.forEach(m => m(K));
K.paramsIn.forEach(f => f(new URLSearchParams('open=ixg-partners-and-complexes,-ixg-partners')));
dom = [mk('ixg-protein-partners-and-complexes', false), mk('ixg-binding-proteins', true)];
K.afterRender.forEach(f => f());
console.log(JSON.stringify({{ applied: dom.map(d => d.open), id: K.foldId('ixg-partners'), same: K.foldId('p-ix') }}));"""
    out = json.loads(subprocess.run(['node', '-e', script], capture_output=True, text=True, check=True).stdout)
    assert out == {'applied': [True, False], 'id': 'ixg-binding-proteins', 'same': 'p-ix'}
    assert 'K.foldId?.(id)' in _src('kit.js')  # a saved selection's folds are read through the same table


@pytest.mark.skipif(not shutil.which('node'), reason='needs Node')
def test_a_link_to_a_fold_inside_a_closed_group_opens_the_group_too():
    script = f"""
global.window = {{}}; global.HTMLDetailsElement = class {{}};
const mk = (id, open, parent) => {{
  const d = Object.assign(new HTMLDetailsElement(), {{ id, open }});
  d.parentElement = {{ closest: () => parent || null }};
  return d;
}};
const outer = mk('g-outer', false), group = mk('g-structure', false, outer), fold = mk('p-struct', false, group), other = mk('p-cons', false, outer);
const dom = [outer, group, fold, other];
global.document = {{ addEventListener: () => {{}}, querySelector: () => null, querySelectorAll: () => dom, getElementById: (id) => dom.find((d) => d.id === id) || null }};
const K = {{ S: {{ view: 'protein', arg: 'P62805' }}, folds: {{}}, paramsIn: [], hashOut: [], afterRender: [], writeHash: () => {{}}, landOn: (f) => (K.landed = f().id) }};
eval(require('fs').readFileSync({json.dumps(str(ASSETS / 'kit-openlink.js'))}, 'utf8')); window.PTMC_MODULES.forEach(m => m(K));
K.paramsIn.forEach(f => f(new URLSearchParams('open=p-struct')));
K.afterRender.forEach(f => f());
console.log(JSON.stringify({{ open: dom.map(d => d.open), landed: K.landed, folds: K.folds }}));"""
    out = json.loads(subprocess.run(['node', '-e', script], capture_output=True, text=True, check=True).stdout)
    assert out['open'] == [True, True, True, False]  # the fold, its group and that group's group; not a sibling
    assert out['landed'] == 'p-struct'
    assert out['folds']['g-structure'] is True


def test_show_in_3d_lands_through_the_shared_landing_and_reads_the_site_in_the_entry_it_picks():
    js = _src('kit-3d.js')
    assert "K.landOn?.(() => document.getElementById('s3d'))" in js  # one landing, not a second scroll routine
    assert 'function openFold()' in js and "closest('details')" in js
    # the default entry resolves the site; the menu marks and sorts those entries first; the AlphaFold model is the fallback
    assert 'scanSite(acc, pos)' in js and 'resolves ${rl(site)}' in js and 'at(b.e) - at(a.e)' in js
    assert 'No PDB entry resolves' not in js  # the toggle says it: No experimental structure at R216
    assert 'pLDDT at ${esc(rl(site))}' in js and 'K.prot?.plddt?.(T.acc, site)' in js
    assert 'plddt: (acc, pos) =>' in _src('kit-proteins.js')  # the card's own array


@pytest.mark.skipif(not shutil.which('node'), reason='needs Node')
def test_the_address_is_short_names_sites_by_accession_and_follows_a_closed_heading():
    script = f"""
global.window = {{}}; global.HTMLDetailsElement = class {{}};
const on = {{}}; let dom = [];
const byId = (id) => dom.find(d => d.id === id) || null;
global.document = {{ addEventListener: (t, f) => (on[t] = f), querySelector: () => null, querySelectorAll: () => dom, getElementById: byId }};
const mk = (id, open, parent) => {{
  const d = Object.assign(new HTMLDetailsElement(), {{ id, open, up: parent || null }});
  const shut = (x) => {{ for (let a = x; a; a = a.up) if (!a.open) return a; return null; }};
  d.parentElement = {{ closest: (s) => (/not/.test(s) ? shut(d.up) : d.up) }};
  d.querySelectorAll = () => dom.filter(x => {{ for (let a = x.up; a; a = a.up) if (a === d) return true; return false; }});
  return d; }};
const S = {{ view: 'protein', arg: 'A' }};
const K = {{ D: {{ proteins: [['P1'], ['Q13148']] }}, S, folds: {{}}, paramsIn: [], hashOut: [], afterRender: [], writeHash: () => {{}} }};
eval(require('fs').readFileSync({json.dumps(str(ASSETS / 'kit-openlink.js'))}, 'utf8')); window.PTMC_MODULES.forEach(m => m(K));
const out = () => {{ const p = new URLSearchParams(); K.hashOut.forEach(f => f(p)); return p.get('open'); }};
const visit = (q) => {{ S.arg += 'x'; K.paramsIn.forEach(f => f(new URLSearchParams(q))); K.afterRender.forEach(f => f()); }};
const click = (d, open) => {{ d.open = open; on.click({{ target: {{ closest: () => ({{ parentElement: d }}) }} }}); on.toggle({{ target: d }}); }};
const page = () => {{ const g = mk('g-a', false); dom = [g, mk('p-x', false, g), mk('p-y', false), mk('few-1-275-nuc', false), mk('few-1-275-near', false)]; }};
const res = {{}};
page(); visit('');
click(dom[0], true); res.heading = out();
click(dom[1], true); res.inside = out();
click(dom[2], true); click(dom[3], true); click(dom[4], true); res.short = out();
click(dom[0], false); res.closed = out();
click(dom[0], true); res.again = out();
page(); visit('open=' + res.short); res.read = dom.map(d => d.open); res.same = out();
page(); visit('open=p-x,few-1-275-nuc'); res.old = dom.map(d => d.open);
page(); visit(''); dom[2].open = true; const now = Date.now; Date.now = () => now() + 5000; on.toggle({{ target: dom[2] }}); res.itself = out();
console.log(JSON.stringify(res));"""
    out = json.loads(subprocess.run(['node', '-e', script], capture_output=True, text=True, check=True).stdout)
    assert out['heading'] == 'g-a'
    assert out['inside'] == 'p-x'  # opening the section opens its heading
    assert out['short'] == 'p-x.y,Q13148-275.nuc.near'
    assert out['closed'] == 'p-y,Q13148-275.nuc.near'  # a closed heading takes its sections with it
    assert sorted(out['again'].split(',')) == ['Q13148-275.nuc.near', 'p-y.x']
    assert out['read'] == [True] * 5 and out['same'] == out['short']
    assert out['old'] == [True, True, False, True, False]  # a link copied earlier still opens its sections
    assert out['itself'] is None  # a section the page opened when its data came in


@pytest.mark.skipif(not shutil.which('node'), reason='needs Node')
def test_an_opened_section_is_a_step_and_closing_it_by_hand_takes_the_step_away():
    script = f"""
global.window = {{}}; global.HTMLDetailsElement = class {{}};
const on = {{}}; let dom = [], ran = null, log = [];
global.setTimeout = (f, ms) => {{ if (ms === 150) ran = f; return 1; }};
global.history = {{ state: null, back: () => log.push('back') }};
global.document = {{ addEventListener: (t, f) => (on[t] = f), querySelector: () => null, querySelectorAll: () => dom, getElementById: (id) => dom.find(d => d.id === id) || null }};
let at = '#ix';
const K = {{ S: {{ view: 'ix', arg: '' }}, folds: {{}}, paramsIn: [], hashOut: [], afterRender: [] }};
K.hashNow = () => {{ const p = new URLSearchParams(); K.hashOut.forEach(f => f(p)); const o = p.get('open'); return '#ix' + (o ? '?open=' + o : ''); }};
K.writeHash = (push) => {{ const h = K.hashNow(); log.push((push ? 'step ' : 'in place ') + h); if (push) history.state = {{ ptmcFrom: at }}; at = h; }};
eval(require('fs').readFileSync({json.dumps(str(ASSETS / 'kit-openlink.js'))}, 'utf8')); window.PTMC_MODULES.forEach(m => m(K));
const mk = (id, open) => Object.assign(new HTMLDetailsElement(), {{ id, open }});
const click = (d) => {{ d.open = !d.open; on.click(); on.toggle({{ target: d }}); ran(); }};
dom = [mk('a-x', false), mk('a-y', false)];
K.paramsIn.forEach(f => f(new URLSearchParams(''))); K.afterRender.forEach(f => f());
click(dom[0]); click(dom[1]); click(dom[1]);
const only = K.onlySections('#ix?open=a-x.y', '#ix?open=a-x');
const after = dom.map(d => d.open);
console.log(JSON.stringify({{ log, only, after, other: K.onlySections('#ix?q=1&open=a-x', '#ix?open=a-x') }}));"""
    out = json.loads(subprocess.run(['node', '-e', script], capture_output=True, text=True, check=True).stdout)
    assert out['log'] == ['step #ix?open=a-x', 'step #ix?open=a-x.y', 'back']
    assert out['only'] is True and out['after'] == [True, False]
    assert out['other'] is False  # another search: the page is drawn
