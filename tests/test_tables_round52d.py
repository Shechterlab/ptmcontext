"""Tables as TSV and as figures: a cell's child elements are set apart, a cut name is given whole, columns of buttons and links
are left out, a table's rows past the first ones stay in it (hidden), and data_version is the data's."""

import json
import os
import re
import shutil
import subprocess
from pathlib import Path

import pytest

ASSETS = Path(__file__).resolve().parent.parent / 'ptmcontext' / 'web' / 'assets'


def _src(name):
    return (ASSETS / name).read_text()


def test_the_table_reader_sets_child_elements_apart_gives_cut_names_whole_and_drops_action_columns():
    tf = _src('kit-tabfig.js')
    assert 'const cellText = (c, laid)' in tf and 't.startsWith(own.slice(0, -1).trimEnd())' in tf
    assert 'a[data-ext="arrow"]' in tf and 'const isAct = (c)' in tf
    # both readers (the figure's and the TSV's) use them
    assert 'cellText(c, true)' in tf and 'K.plainCell(cellText(c))' in tf and 'isAct(c)' in tf
    assert 'c.textContent).replace' not in tf


def test_a_table_keeps_its_rows_past_the_first_ones_hidden_so_its_tsv_and_row_count_are_whole():
    for name in ('kit-pcards.js', 'kit-pix.js'):
        src = _src(name)
        assert "const MORE = ' data-more hidden';" in src, name
        assert 'MORE' in src.split('const MORE')[1], name
    assert 'list1 = all;' in _src('kit-pcards.js')


def test_the_strings_methylarginines_column_holds_the_partners_count():
    assert 'IDX.get(r.partner_accession)?.[4]' in _src('kit-pix.js')


def test_data_version_is_the_datas_not_the_apps():
    kit = _src('kit.js')
    assert "const tail = () => [(D.dataset && D.dataset.version) || CIT.version || '', selText()];" in kit


def test_the_change_counts_follow_the_hypermutated_switch():
    pc = _src('kit-pcards.js')
    assert 'const cellsAt = (x, q)' in pc and 'a.nh && a.k === 0' in pc
    assert 'CCK.at(tb, x, q)).filter' not in pc and 'cn.map((x) => cellsAt(x, q))' in pc


GET = """
const { chromium } = require('playwright');
const base = process.argv[1];
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1300, height: 900 }, acceptDownloads: true })).newPage();
  await p.goto(base + '/index.html#protein/FUS/P35637');
  await p.reload();
  await p.waitForTimeout(9000);
  await p.evaluate(() => document.querySelectorAll('#view details').forEach((d) => (d.open = true)));
  await p.waitForTimeout(5000);
  const out = {};
  for (const [key, re] of [['string', 'STRING score'], ['clinvar', 'Classification'], ['changes', 'TCGA']]) {
    const id = await p.evaluate((re) => {
      const t = [...document.querySelectorAll('table[data-tx]')].find((t) => new RegExp(re).test(t.tHead?.textContent || ''));
      return t && t.dataset.tx;
    }, re);
    for (const kind of ['tsv', 'svg']) {
      const [d] = await Promise.all([
        p.waitForEvent('download', { timeout: 30000 }),
        p.evaluate(([id, k]) => document.querySelector(`.exp[data-for-tx="${id}"] [data-tblx="${k}"]`).click(), [id, kind]),
      ]);
      out[key + '_' + kind] = require('fs').readFileSync(await d.path(), 'utf8');
    }
  }
  console.log(JSON.stringify(out));
  await b.close();
})();
"""


@pytest.mark.skipif(
    not (os.environ.get('PTMC_WEB') and shutil.which('node')),
    reason='needs Node with Playwright and a served built methylarginine site (PTMC_WEB=http://localhost:PORT)',
)
def test_fus_tables_export_every_row_whole_and_the_figure_says_how_many_it_draws():
    run = subprocess.run(['node', '-e', GET, os.environ['PTMC_WEB'].rstrip('/')], capture_output=True, text=True)
    assert run.returncode == 0, run.stderr[-500:]
    o = json.loads(run.stdout)
    rows = lambda t: [x for x in t.split('\n') if x and not x.startswith('#')]  # noqa: E731
    string = rows(o['string_tsv'])
    assert len(string) == 81 and string[0].split('\t')[2] == 'Methylarginines' and string[1].split('\t')[2].isdigit()
    clin = rows(o['clinvar_tsv'])
    assert len(clin) > 13 and '…' not in o['clinvar_tsv'] and '\tView' not in o['clinvar_tsv']
    assert re.search(r'Drawn: the first 12 of \d+ rows', o['clinvar_svg'])
    assert 'Drawn: the first 6 of 80 rows' in o['string_svg']
