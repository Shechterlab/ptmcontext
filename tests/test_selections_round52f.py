"""Selections, contradictions, routes and phone: more than 2 selected sites are one row each, grouped by protein, with every protein
of a list listed; the Sites tab has no mutation cards; one line where a comparison is too small; one count for condensates; a
selection of no site says so once; the phone header. Source checks, plus a browser check against a served built
methylarginine site (PTMC_WEB=http://localhost:PORT/methylarginine, with a sites.json beside it for the Same genes link)."""

import json
import os
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / 'ptmcontext' / 'web' / 'assets'


def src(name):
    return (ASSETS / name).read_text()


def test_sites_tab_has_no_mutation_cards():
    assert "K.siteFew?.('sites')" not in src('kit-sites.js')
    assert "K.siteFew?.('variants')" in src('kit-mutations.js')


def test_more_than_two_sites_are_rows_grouped_by_protein():
    f = src('kit-few.js')
    assert 'total > 2 &&' in f and 'class="pfold few-row"' in f and 'few-grp' in f
    assert 'data-few-open' in f  # a fact chip opens its row and section
    assert 'Math.floor(MAX / per.size)' in f  # every protein of a list has its share of the first rows
    i = src('kit-interactions.js')
    assert 'K.few.picked(K.few.isAll())' in i and 'expand: true' in i  # "Show all" on the Interactions tab too


def test_open_links_still_find_a_section_inside_a_closed_row():
    # a fold id is unchanged by the row; the address handler opens every closed ancestor of an id in open=
    assert 'const fid = (site, sid) => `few-${slug(site.key)}-${slug(sid)}`;' in src('kit-few.js')
    assert "closest('details')" in src('kit-openlink.js')


def test_toolbar_says_not_tested_when_too_few_to_test():
    k = src('kit.js')
    assert 'selOn() && K.sel.data() && !selTestable()' in k and "'Not tested.'" in k


def test_a_comparison_below_the_minimum_is_one_line():
    k = src('kit.js')
    assert 'if (selOn() && vsOn() && K.sel.data() && !K.sel.testable()) return lead();' in k
    assert 'The shares ' not in k


def test_condensate_tile_is_drawn_again_with_the_sections_list():
    assert 'K.prot.refreshHeadline' in src('kit-proteins.js')
    assert 'K.prot?.refreshHeadline?.()' in src('kit-pcards.js')


def test_records_link_only_where_the_site_has_a_record():
    assert 'parts.length && by.size' in src('kit-sitecard.js')


def test_tested_count_names_the_sites_with_a_change():
    m = src('kit-mutations.js')
    assert 'rows.filter((r) => r.m > 0).length' in m


def test_densest_clusters_counts_follow_the_rows_and_chips_say_show():
    t = src('kit-tables.js')
    assert 'PS.preset != null ? rows.reduce((a, r) => a + r.n, 0)' in t
    assert "chipGroup('Show'" in t and "chipGroup('Sort by'" in t


def test_same_genes_carries_the_genes_of_a_term_search():
    s = src('kit-switch.js')
    assert 'genesTo' in s and 'GENES_MAX' in s and 'encodeURIComponent(genesTo(s.id))' in s


def test_a_selection_of_no_site_draws_the_empty_line_on_every_tab():
    k = src('kit.js')
    assert "['proteins', 'sites', 'interactions', 'network', 'mutations'].includes(S.view)" in k
    assert 'K.tables.emptyState()' in k


def test_loading_tiles_read_ellipsis_and_density_names_its_state():
    assert "return ['…', '', '…']" in src('kit-interactions.js')
    assert 'Rows: ${compact() ?' in src('kit-columns.js')


def test_interactions_page_is_titled_interactions_in_every_site():
    for name in ('methylarginine', 'phospho', 'lysine', 'methyllysine'):
        text = (ROOT / 'sites' / f'{name}.yaml').read_text()
        assert 'title: Protein, RNA and DNA contacts\n' not in text
        assert '      tab: Interactions\n      title: Interactions\n' in text


def test_phone_labels_do_not_overlap_and_a_selection_header_is_short():
    css = (ASSETS / 'kit.css').read_text()
    assert 'display: flow-root; /* the row is as tall as its wrapped label */' in css
    assert 'float: left;\n    margin: 0.1rem 0 0 -6.8rem;' in css
    assert 'body.has-selection #scope.scope {\n    flex-wrap: nowrap;' in css
    assert 'body.has-selection .toolbar .tabs {\n    flex-wrap: nowrap;' in css


BROWSE = r"""
const { chromium } = require('playwright');
const base = process.argv[1];
async function settle(p) {
  let last = 0, st = 0;
  for (let i = 0; i < 80; i++) {
    await p.waitForTimeout(250);
    const h = await p.evaluate(() => document.documentElement.scrollHeight + document.querySelectorAll('main *').length);
    if (h === last) { if (++st > 8 && i > 10) break; } else { st = 0; last = h; }
  }
}
(async () => {
  const b = await chromium.launch(), out = {};
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const go = async (h) => { await p.goto('about:blank'); await p.goto(base + '/index.html#' + h); await settle(p); };
  await go('mutations?q=FUS');
  out.rows = await p.evaluate(() => [document.querySelectorAll('.few-row').length, Math.round(document.querySelector('.few-row').getBoundingClientRect().top + scrollY)]);
  await go('mutations?q=' + encodeURIComponent('TAF15 EWSR1 FUS'));
  out.groups = await p.evaluate(() => [...document.querySelectorAll('.few-grp')].map((e) => e.innerText.split(' ')[0]));
  await go('sites?q=FUS');
  out.sites = await p.evaluate(() => [document.querySelectorAll('.few-row,.few-site').length, Math.round(document.querySelector('#sites-table').getBoundingClientRect().top + scrollY)]);
  await go('overview?q=FUS&vs=marks');
  out.vs = await p.evaluate(() => [document.documentElement.scrollHeight, (document.querySelector('main').innerText.match(/Too few to test/g) || []).length]);
  await go('protein/TP53');
  out.cond = await p.evaluate(() => [
    (document.body.innerText.match(/(\d+)\n(?=CD-CODE condensates)/) || [])[1],
    (document.body.innerText.match(/(\d+) CD-CODE condensates, most/) || [])[1],
  ]);
  const ph = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })).newPage();
  await ph.goto(base + '/index.html#sites?q=FUS'); await settle(ph);
  out.phone = await ph.evaluate(() => [Math.round(document.querySelector('.toolbar').getBoundingClientRect().height), document.documentElement.scrollWidth - innerWidth]);
  console.log(JSON.stringify(out));
  await b.close();
})();
"""


@pytest.mark.skipif(
    not (os.environ.get('PTMC_WEB') and shutil.which('node')),
    reason='needs Node with Playwright and a served built methylarginine site (PTMC_WEB=http://localhost:PORT/methylarginine)',
)
def test_selections_in_the_browser():
    run = subprocess.run(['node', '-e', BROWSE, os.environ['PTMC_WEB'].rstrip('/')], capture_output=True, text=True)
    assert run.returncode == 0, run.stderr[-500:]
    out = json.loads(run.stdout)
    assert out['rows'][0] >= 25 and out['rows'][1] < 900  # a row list within the first screen
    assert set(out['groups']) == {'FUS', 'EWSR1', 'TAF15'}  # every protein of the list
    assert out['sites'][0] == 0 and out['sites'][1] < 900  # no cards above the Sites table
    assert out['vs'][0] < 2500 and out['vs'][1] == 1  # one line, not a card per question
    assert out['cond'][0] == out['cond'][1]  # the tile and the section count the same condensates
    assert out['phone'][0] < 220 and out['phone'][1] <= 0  # a short header, no sideways scroll
