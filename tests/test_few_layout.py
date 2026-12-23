"""The small-selection layout (kit-few.js, run in Node): a header per site, key-fact chips that open a section, folded
sections with a one-line summary, and the rule for when a selection counts as small."""

import json
import shutil
import subprocess
from pathlib import Path

import pytest

ASSETS = Path(__file__).resolve().parent.parent / 'ptmcontext' / 'web' / 'assets'


@pytest.mark.skipif(not shutil.which('node'), reason='needs Node')
def test_few_layout_folds_sections_and_links_chips_to_them():
    script = f"""
global.window = {{}}; global.document = {{ createElement: () => ({{}}), head: {{ appendChild: () => {{}} }} }};
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}})[c]);
let on = true, testable = true;
const plain = h => String(h ?? '').replace(/<[^>]*>/g, ' ').replace(/\\s+/g, ' ').trim();
const K = {{ esc, plain, int: String, W: {{ marks: 'sites' }}, sel: {{ active: () => on, testable: () => testable }},
  fold: (id, t, sum, body, open) => `<details id="${{id}}"${{open ? ' open' : ''}}><h3>${{t}}</h3><i>${{sum}}</i>${{body}}</details>` }};
eval(require('fs').readFileSync({json.dumps(str(ASSETS / 'kit-few.js'))}, 'utf8')); window.PTMC_MODULES.forEach(m => m(K));
const one = (more) => K.few.html({{ title: 'T', note: 'N', more, sites: [{{ key: 'a/1', head: 'HEAD',
  facts: [{{ text: '3 partners', to: 'p' }}, {{ text: 'gone', to: 'none' }}, {{ text: 'plain' }}],
  sections: [{{ id: 'p', title: 'Partners', sum: '3 partners', body: '<p>x</p>' }}, {{ id: 'q', title: 'Empty', sum: '', body: '' }}] }}] }});
const html = one(1), rows = one(2);
console.log(JSON.stringify({{ html, rows, small: K.few.active(3), big: (testable = true, K.few.active(K.few.MAX + 1)),
  bigUntestable: (testable = false, K.few.active(K.few.MAX + 1)), none: (on = false, K.few.active(3)) }}));"""
    out = json.loads(subprocess.run(['node', '-e', script], capture_output=True, text=True, check=True).stdout)
    h = out['html']
    assert 'HEAD' in h and h.count('<details') == 1 and ' open' not in h  # folded; an empty section is left out
    assert 'data-open-fold="few-a-1-p"' in h and 'id="few-a-1-p"' in h
    assert 'data-open-fold="few-a-1-none"' not in h and '<span class="few-chip">gone</span>' in h
    assert 'Showing the first 1 of 2.' in h
    # more than 2 sites: a row each, the card inside it; its chip opens the row and the section
    r = out['rows']
    assert 'class="pfold few-row"' not in h and 'class="few-site"' in h
    assert (
        'few-row' in r
        and 'id="few-a-1-row"' in r
        and 'data-few-open="few-a-1-p"' in r
        and 'data-few-row="few-a-1-row"' in r
    )
    assert 'Showing the first 1 of 3.' in r
    assert out['small'] and not out['big'] and out['bigUntestable'] and not out['none']


def test_a_section_can_start_open_and_the_mutations_rows_come_from_the_cards_function():
    few = (ASSETS / 'kit-few.js').read_text()
    assert '!!x.open' in few
    prot = (ASSETS / 'kit-proteins.js').read_text()
    # the card and the Mutations page's selected sites draw the rows with one function, each label linking to the Mutations page
    assert prot.count('mutRows(') == 3 and 'mutationRows,' in prot
    assert "K.link('mutations', '', { q: `${acc}:${K.prot.siteLabel(acc, pos)}` })" in prot
    table = (ASSETS / 'kit-sitetable.js').read_text()
    assert 'K.prot.mutationRows(acc, pos,' in table and 'open: true' in table
    mut = (ASSETS / 'kit-mutations.js').read_text()
    # a small selection lists each tested site in the ranked tables, the rows of q of 0.05 or more lighter
    assert 'fewRows(l)' in mut and 'l.sig || M.all[l.s.id] || fewRows(l)' in mut
