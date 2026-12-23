"""The protein map's "Data sources" list the references of what the figure draws: declared per row (website.protein.map.cites and
the sources a context mark names), never guessed from words; a drawn row with none declared lists them all."""

import json
import os
import re
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / 'ptmcontext' / 'web' / 'assets'
# what a figure that draws the row or mark must credit: (text in the figure's rows or key, references in the footer)
NEEDS = [
    ('Disordered-region charge', ['Das et al. 2013', 'Holehouse et al. 2017', 'Piovesan et al. 2025']),
    ('Tumors (TCGA)', ['Ellrott et al. 2018', 'Hoadley et al. 2018']),
    ('Phosphosite', ['Ochoa et al. 2020', 'Huang et al. 2018', 'UniProt Consortium 2025']),
    ('Ubiquitination', ['Akimov et al. 2018']),
    ('SUMOylation', ['Hendriks et al. 2017']),
    ('CAPRI', ['Panhale et al. 2019']),
    ('RBDmap', ['Castello et al. 2016']),
    ('pCLAP', ['Mullari et al. 2017']),
    ('RBR-ID', ['Oksuz et al. 2023']),
]


def _site():
    from ptmcontext.site import load_site

    return load_site(ROOT / 'sites' / 'methylarginine.yaml')


def test_every_map_row_of_the_site_declares_its_references_and_each_is_a_reference_of_the_citation_file():
    site = _site()
    mp = site['website']['protein']['map']
    cites = mp['cites']
    from ptmcontext.citation import site_citation

    dois = {r['doi'].lower() for r in site_citation(site)['references']}
    for row in mp['rows']:
        assert 'cf:' + row['id'] in cites, row['id']
    for rid, ds in cites.items():
        assert all(d.lower() in dois for d in ds), (rid, [d for d in ds if d.lower() not in dois])
    for name, src in mp['sources'].items():  # a source the items name is a reference, or has no DOI
        assert not src.get('doi') or src['doi'].lower() in dois, name


def test_the_credit_takes_the_dois_a_figure_rests_on_and_falls_back_to_the_whole_list():
    kit = (ASSETS / 'kit.js').read_text()
    # only the references named (a dataset the figure does not draw is not credited); the release has its own line
    assert "r.type === 'dataset'" not in kit and '.filter((r) => dois.has(' in kit and 'usedReferences' not in kit
    assert 'lines.push(`Data: ${releaseText()}`)' in kit
    mp = (ASSETS / 'kit-map.js').read_text()
    assert 'if (!Array.isArray(CITES[id])) return null;' in mp  # a drawn row with none declared: the whole list
    assert 'used.add(' in mp and 'const dois = citedDois(m);' in mp


GET = """
const { chromium } = require('playwright');
const base = process.argv[1];
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1300, height: 900 }, acceptDownloads: true })).newPage();
  const svg = async (loc) => {
    const [d] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), loc.evaluate((e) => e.click())]);
    return require('fs').readFileSync(await d.path(), 'utf8');
  };
  await p.goto(base + '/index.html#interactions?q=TARDBP');
  await p.reload();
  await p.waitForTimeout(7000);
  const site = p.locator('.few-site').nth(1);
  await site.locator('[data-xm-toggle]').click();
  const r293 = await svg(site.locator('[data-fewmap="svg"]'));
  await p.goto(base + '/index.html#protein/FUS');
  await p.reload();
  await p.waitForTimeout(9000);
  const fus = await svg(p.locator('[data-mexp="svg"]').first());
  console.log(JSON.stringify({ r293, fus }));
  await b.close();
})();
"""


@pytest.mark.skipif(
    not (os.environ.get('PTMC_WEB') and shutil.which('node')),
    reason='needs Node with Playwright and a served built methylarginine site (PTMC_WEB=http://localhost:PORT)',
)
def test_tardbp_window_and_fus_whole_protein_credit_every_row_they_draw():
    run = subprocess.run(['node', '-e', GET, os.environ['PTMC_WEB'].rstrip('/')], capture_output=True, text=True)
    assert run.returncode == 0, run.stderr[-500:]
    figs = json.loads(run.stdout)
    for name, svg in (('TARDBP window', figs['r293']), ('FUS whole protein', figs['fus'])):
        credit = ' '.join(re.sub(r'<[^>]+>', ' ', re.search(r'<g id="credit">(.*?)</g>', svg, re.S).group(1)).split())
        shown = 0
        for word, refs in NEEDS:
            if word in svg.split('<g id="credit">')[0]:
                shown += 1
                for ref in refs:
                    assert ref in credit, (name, word, ref)
        assert shown >= 4, name
        assert credit.count('doi:') < 46, name  # not the site's whole list
