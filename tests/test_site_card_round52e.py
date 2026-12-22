"""One card for one site, in one order in all four explorers: the header, the summary rows, then the folds (Interactions, RNA and
DNA contact, Mutations, experiments, Position, Sources, Other attributes). One list of rows, K.card.siteFacts, feeds the summary,
the card's figure (kit-sitefig.js) and its table. Source checks, plus a browser check against served built sites
(PTMC_WEBS=http://localhost:PORT, a server whose root holds <explorer>/web/index.html for the four explorers)."""

import html
import json
import os
import re
import shutil
import subprocess
from pathlib import Path

import pytest
import yaml

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / 'ptmcontext' / 'web' / 'assets'
SITES = ('methylarginine', 'phospho', 'methyllysine', 'lysine')
FOLDS = ['interactions', 'rna', 'variants', 'experiments', 'site', 'records', 'questions']


def _card(site):
    return yaml.safe_load((ROOT / 'sites' / f'{site}.yaml').read_text())['website']['protein']['card']


def src(name):
    return (ASSETS / name).read_text()


def test_the_four_site_files_give_one_fold_order():
    for s in SITES:
        c = _card(s)
        assert c['blocks'] == FOLDS, s
        assert c['open'] == FOLDS[:-1], s  # Other attributes always starts closed
        assert (c.get('labels') or {}).get('changes') == 'In cancers', s


def test_every_site_file_credits_the_site_figure():
    for s in SITES:
        cites = yaml.safe_load((ROOT / 'sites' / f'{s}.yaml').read_text())['website']['figure_cites']
        assert cites['site_card'] and cites['site_card_domains'], s


def test_the_summary_rows_come_in_one_order_with_the_figure_and_table():
    t = src('kit-sitecard.js')
    body = t[t.index('function siteFacts') : t.index('function factsTsv')]
    at = [body.index(f"add('{k}'") for k in ('writer', 'eraser', 'readers')]
    at += [body.index("['rna', 'dna']")]
    at += [body.index(f"add('{k}'") for k in ('variants', 'conservation', 'near')]
    assert at == sorted(at)
    assert 'const rows = siteFacts(c, o).rows.filter((r) => !r.none)' in t  # the page leaves a row with nothing out
    assert 'none recorded' in t and 'factsTsv' in t
    p = src('kit-proteins.js')
    assert "'interactions', 'rna', 'variants', 'experiments', 'site', 'records', 'questions'" in p
    assert 'K.sitefig.figure(s.c, s.facts, s.head)' in p and "['pdf', 'svg', 'png', 'tsv']" in p


def test_the_tsv_columns_and_the_figure_rows():
    t = src('kit-sitecard.js')
    assert "['gene', 'site', 'accession', 'fact', 'value', 'count', 'source', 'id', 'link', 'data_version']" in t
    f = src('kit-sitefig.js')
    assert 'data-fact=' in f and 'K.figureFrame' in f and 'figure_cites' in f


def test_small_fixes_of_the_card():
    t = src('kit-sitecard.js')
    assert '\\u00a0Å</span>' in t  # a unit stays with its number
    p = src('kit-proteins.js')
    assert "' · PubMed ' + K.papers.links(pm)" in p  # a folded list of papers has no closing bracket after it
    assert '.sp-tbl td > .sp-species:first-child' in src('kit.css')


JS = r"""
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [base, jobs] = [process.argv[1], JSON.parse(process.argv[2])];
  const b = await chromium.launch(), out = {};
  for (const [ex, hash] of jobs) {
    const c = await b.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
    const p = await c.newPage();
    await p.goto(`${base}/${ex}/web/index.html${hash}`);
    await p.waitForSelector('#site-card .sc-sum', { timeout: 120000 }).catch(() => {});
    await p.waitForTimeout(9000);
    const r = { folds: await p.evaluate(() => [...document.querySelectorAll('#site-card > details, #site-card > .sc-group, #site-card section.sc-site, #site-card section.sc-src, #site-card section.sc-more')].map((d) => d.id || d.dataset.scGroup || d.className)),
      card: await p.evaluate(() => [...document.querySelectorAll('#site-card .sc-sum .sc-kv > div')].map((d) => [d.querySelector('dt').textContent, d.querySelector('dd').textContent].map((x) => x.replace(/\s+/g, ' ').trim()))) };
    for (const k of ['tsv', 'svg']) {
      await p.click('#site-card [data-xm-toggle]');
      const [d] = await Promise.all([p.waitForEvent('download'), p.click(`#site-card [data-cexp="${k}"]`)]);
      const f = `/tmp/r52e_${process.pid}.${k}`;
      await d.saveAs(f);
      r[k] = fs.readFileSync(f, 'utf8');
      fs.unlinkSync(f);
      await p.waitForTimeout(500);
    }
    out[ex + hash] = r;
    await c.close();
  }
  console.log(JSON.stringify(out));
  await b.close();
})();
"""

SITES_UNDER_TEST = [
    ('methylarginine', '#protein/TARDBP/Q13148/R275'),
    ('phospho', '#protein/AKT1/P31749/S473'),
    ('lysine', '#protein/H2BC4/P62807/K120'),
    ('methyllysine', '#protein/H3C1/P68431/K27'),
]


def _squash(x):
    return re.sub(r'[\s;:,]+', '', str(x))


def _norm(x):
    return ' '.join(str(x).split())


@pytest.mark.skipif(
    not (os.environ.get('PTMC_WEBS') and shutil.which('node')),
    reason='needs Node with Playwright and served built sites (PTMC_WEBS=http://localhost:PORT)',
)
def test_figure_rows_equal_table_rows_equal_card_rows():
    run = subprocess.run(
        ['node', '-e', JS, os.environ['PTMC_WEBS'].rstrip('/'), json.dumps(SITES_UNDER_TEST)],
        capture_output=True,
        text=True,
    )
    assert run.returncode == 0, run.stderr[-600:]
    out = json.loads(run.stdout)
    for key, r in out.items():
        lines = [x.split('\t') for x in r['tsv'].splitlines()]
        assert lines[0] == [
            'gene',
            'site',
            'accession',
            'fact',
            'value',
            'count',
            'source',
            'id',
            'link',
            'data_version',
        ], key
        table = [(_norm(x[3]), _norm(x[4])) for x in lines[1:]]
        fig = [
            (_norm(m.group(1)), _norm(m.group(2)))
            for m in (
                re.search(r'data-label="([^"]*)" data-value="([^"]*)"', g) for g in r['svg'].split('<g data-fact=')[1:]
            )
        ]
        fig = [(html.unescape(a), html.unescape(b)) for a, b in fig]
        assert fig == table, key  # the figure draws the table's rows
        # the page puts blocks and folds on their own lines; the table sets them apart with '; ' and ': '
        have = [(_norm(a), _squash(b)) for a, b in r['card']]
        assert have == [(a, _squash(b)) for a, b in table if b != 'none recorded'], (
            key
        )  # the page leaves out what is not recorded
        assert 'none recorded' in [x[1] for x in table] or len(have) == len(table), key
        order = [f for f in r['folds'] if f in ('sc-interactions', 'sc-nucleic', 'sc-variants')]
        assert order == ['sc-interactions', 'sc-nucleic', 'sc-variants'], (key, r['folds'])


def test_joined_values_are_set_apart_in_the_figure_and_the_table():
    """A line break or a fold in the card is a separator in the value: never "(-2)Phosphosite with score"."""
    t = (ASSETS / 'kit-sitecard.js').read_text()
    fn = t[t.index('const ENT = {') : t.index('const absUrl')]
    js = (
        fn
        + """console.log(JSON.stringify([
      'S273 (−2)<br><span class="muted">Phosphosite with score ≥ 0.5: none</span>',
      'EZH1 (7TD5) <details><summary>+9 in other species</summary>A612L, Cbx7</details>',
      'a<br><br>b<div></div>', 'plain &amp; simple'].map(plainText)));"""
    )
    if not shutil.which('node'):
        pytest.skip('needs Node')
    out = json.loads(subprocess.run(['node', '-e', js], capture_output=True, text=True, check=True).stdout)
    assert out == [
        'S273 (−2); Phosphosite with score ≥ 0.5: none',
        'EZH1 (7TD5) +9 in other species: A612L, Cbx7',
        'a; b',
        'plain & simple',
    ]
