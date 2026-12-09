"""A phone never scrolls sideways on the pieces that overflowed at 390 px: the evidence chips of a site's Interactions card
(long names, organisms and links), a long unbroken name in a list, the class list of a method card, the cluster table of the
network and a button in a site card's key-value list."""

from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path

import pytest
from test_controls import _playwright

ASSETS = Path(__file__).resolve().parents[1] / 'ptmcontext' / 'web' / 'assets'
CHIP_CSS = re.search(r'style\.textContent = `(.*?)`;', (ASSETS / 'kit-few.js').read_text(), re.S).group(1)

LONG = "RNA (5'-R(*GP*GP*CP*AP*GP*AP*UP*UP*AP*CP*GP*GP*CP*AP*GP*AP*UP*UP*AP*CP*GP*GP*CP*AP*GP*AP*UP*UP*AP*CP*G)-3')"
LINKS = ''.join(
    f'<a href="#p{i}"><b>GENE{i}</b></a> <span class="sp-species">(Trypanosoma brucei brucei TREU927)</span>, '
    for i in range(8)
)
BODY = f"""
<main class="wrap">
<section class="pcard few"><div class="few-site"><div class="few-facts">
<span class="few-chip">Writes: {LINKS}<details class="sp-more"><summary>+18 more proteins</summary>{LINKS}</details> · <a href="#r">records</a></span>
<span class="few-chip">Binding proteins: {LINKS}</span>
<span class="few-chip">8 partners</span>
</div></div></section>
<ul class="sc-na"><li><span class="muted small">{LONG}</span></li></ul>
<details open><summary>Classes</summary><dl class="qm-classes"><dt>actin cytoskeleton, cytosol, cytoplasmic ribonucleoprotein granule</dt><dd>12 of 40</dd></dl></details>
<div class="table-wrap nw-ctable"><table class="nw-table"><thead><tr><th>Cluster</th><th class="num">Proteins</th><th>Members with the term</th><th>Top proteins</th></tr></thead>
<tbody><tr><th scope="row">1 mRNA splicing, via spliceosome</th><td class="num">120</td><td>80 of 120 carry this term</td><td>THRAP3, ALYREF, YBX1, SNRPB, FMR1</td></tr></tbody></table></div>
<dl class="sc-kv"><div><dt>Tested</dt><dd><button type="button" class="btn small">Add to my tested sites</button></dd></div></dl>
</main>"""

CHECK = r"""
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), out = {};
  for (const w of [360, 390, 430]) {
    const p = await b.newPage({ viewport: { width: w, height: 800 } });
    await p.goto('file://' + process.argv[2]);
    out[w] = await p.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    await p.close();
  }
  console.log(JSON.stringify(out));
  await b.close();
})();
"""


def test_the_interactions_chips_and_lists_do_not_scroll_a_phone_sideways(tmp_path):
    node_root = _playwright()
    if not node_root:
        pytest.skip('needs Node and Playwright')
    page = tmp_path / 'ix.html'
    page.write_text(
        f'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        f'<link rel="stylesheet" href="file://{ASSETS / "kit.css"}"><style>{CHIP_CSS}</style><body style="margin:0">{BODY}</body>'
    )
    script = tmp_path / 'check.js'
    script.write_text(CHECK)
    run = subprocess.run(
        ['node', str(script), str(page)],
        capture_output=True,
        text=True,
        timeout=120,
        check=False,
        env={**__import__('os').environ, 'NODE_PATH': node_root},
    )
    assert run.returncode == 0, run.stderr[-1500:]
    for w, (scroll, client) in json.loads(run.stdout.strip().splitlines()[-1]).items():
        assert scroll <= client, f'{w} px: the page is {scroll} px wide'
