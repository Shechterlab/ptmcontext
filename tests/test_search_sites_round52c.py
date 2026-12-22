"""Round 52c: a search never drops part of what was typed. Two or more named sites, a residue or modification prefix, and residues
written out are read by the one parser in kit-names.js (tidy, read, pos) for the landing page and the four explorers; a pasted gene
list is read as before, and a real gene symbol is never taken for a link word."""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
from pathlib import Path

import pytest

ASSETS = Path(__file__).resolve().parents[1] / 'ptmcontext' / 'web' / 'assets'
needs_node = pytest.mark.skipif(not shutil.which('node'), reason='needs Node')

NAMES = {
    'AKT1': 1,
    'TP53': 2,
    'P53': 2,
    'TDP-43': 3,
    'TARDBP': 3,
    'FUS': 5,
    'MYC': 6,
    'EWSR1': 7,
    'H3': 8,
    'OF': 9,
    'IN': 9,
    'MET': 4,
}


def _node(body):
    script = (
        f'global.window = {{}}; require({json.dumps(str(ASSETS / "kit-names.js"))}); const N = window.PTMNames;'
        f'const NAMES = {json.dumps(NAMES)}; const known = (w) => NAMES[w.toUpperCase()] || null;'
        f'const words = (q) => N.tidy(q, known).split(/[\\s,;]+/).filter(Boolean);'
        f'const sites = (q) => {{ const r = N.read(words(q), known) || {{}}; '
        f'return (r.sites || (r.site ? [r.site] : [])).map((s) => [s.name, s.letter + s.pos, s.mark]); }};'
        f'{body}'
    )
    run = subprocess.run(['node', '-e', script], capture_output=True, text=True, check=False)
    assert run.returncode == 0, run.stderr
    return json.loads(run.stdout)


@needs_node
@pytest.mark.parametrize(
    'query',
    ['AKT1 S473 T308', 'AKT1 S473, AKT1 T308', 'AKT1 S473 vs AKT1 T308', 'AKT1 S473 and AKT1 T308'],
)
def test_two_named_sites_are_both_read(query):
    out = _node(f'console.log(JSON.stringify(sites({json.dumps(query)})));')
    assert out == [['AKT1', 'S473', ''], ['AKT1', 'T308', '']]


@needs_node
def test_a_modification_prefix_keeps_the_site_and_names_its_mark():
    out = _node(
        """console.log(JSON.stringify([sites('p53 pS15'), sites('TP53 pT18'), sites('TDP-43 Rme275'), sites('AKT1 Kac120'),
          sites('TP53 S15ph'), N.pos('p53'), N.pos('pS15'), N.pos('Kme3'), N.pos('PS15')]));"""
    )
    assert out[0] == [['p53', 'S15', 'ph']] and out[1] == [['TP53', 'T18', 'ph']]
    assert out[2] == [['TDP-43', 'R275', 'me']] and out[3] == [['AKT1', 'K120', 'ac']]
    assert out[4] == [['TP53', 'S15', 'ph']]
    assert out[5] == {
        'letter': 'P',
        'pos': 53,
        'mark': '',
    }  # p53 is still the old read: it is a name before it is a site
    assert (
        out[6]['mark'] == 'ph' and out[7] is None and out[8] is None
    )  # one digit after a mark, or a capital P, is no prefix


@needs_node
@pytest.mark.parametrize(
    ('query', 'want'),
    [
        ('arginine 275 of TDP-43', [['TDP-43', 'R275', '']]),
        ('Arg275 in TDP-43', [['TDP-43', 'R275', '']]),
        ('Arg 275 of TDP-43', [['TDP-43', 'R275', '']]),
        ('serine 15 of p53', [['p53', 'S15', '']]),
        ('phosphoserine 15 of TP53', [['TP53', 'S15', 'ph']]),
        ('dimethylarginine 275 at TDP-43', [['TDP-43', 'R275', 'me2']]),
        ('Met 15 of AKT1', [['AKT1', 'M15', '']]),  # MET is a symbol, but another protein is named: the residue
    ],
)
def test_residues_written_out_and_link_words(query, want):
    assert _node(f'console.log(JSON.stringify(sites({json.dumps(query)})));') == want


@needs_node
def test_one_site_after_several_names_is_the_first_names_as_before():
    out = _node("console.log(JSON.stringify([sites('FUS EWSR1 R3'), sites('TP53 R213 mutation methylation')]));")
    assert out == [[['FUS', 'R3', '']], [['TP53', 'R213', '']]]


@needs_node
def test_a_pasted_gene_list_is_read_as_before():
    out = _node(
        """console.log(JSON.stringify(['TP53 MYC FUS', 'TP53, MYC; FUS', 'TP53 of MYC', 'TP53 OF MYC', 'MET 15', 'FUS EWSR1 H3',
          'arginine', 'of in'].map((q) => [N.tidy(q, known) === q, Object.keys(N.read(words(q), known) || {})[0]])));"""
    )
    assert [o[0] for o in out] == [True] * 8  # nothing rewritten
    assert [o[1] for o in out][:3] == ['list', 'list', 'list']
    assert out[4][1] == 'site'  # MET 15 is the protein's position, as before


@needs_node
def test_a_symbol_written_as_one_is_not_a_link_word():
    # OF, IN, ON and FOR are symbols some protein carries: written as the symbol (capitals), never ignored
    out = _node(
        """console.log(JSON.stringify([N.tidy('TDP-43 R275 OF FUS', known), N.tidy('TDP-43 R275 of FUS', known),
          N.tidy('TDP-43 R275 IN FUS', known), N.tidy('AKT1 S473 vs AKT1 T308', known)]));"""
    )
    assert out == ['TDP-43 R275 OF FUS', 'TDP-43 R275 FUS', 'TDP-43 R275 IN FUS', 'AKT1 S473 AKT1 T308']


@needs_node
def test_a_link_word_is_only_dropped_in_a_phrase_with_a_site():
    out = _node(
        "console.log(JSON.stringify([N.tidy('kinase of the cell', known), N.tidy('protein in nucleus', known)]));"
    )
    assert out == ['kinase of the cell', 'protein in nucleus']


@needs_node
def test_every_link_and_residue_word_that_is_a_shipped_symbol_is_guarded():
    """Against the symbols and aliases a site ships (proteins.json of the landing page: PTMC_PROTEINS_JSON, or the one in a
    built site folder): each link word that is a symbol stays when typed as the symbol; each residue word that is one reads as a
    residue only beside another protein's name."""
    path = os.environ.get('PTMC_PROTEINS_JSON')
    if not path or not Path(path).exists():
        pytest.skip("set PTMC_PROTEINS_JSON to a built site folder's proteins.json")
    rows = json.loads(Path(path).read_text())['p']
    syms = {
        re.sub(r'[-\s._/]', '', n.upper())
        for r in rows
        for n in [r[0], r[1], *(r[4] if len(r) > 4 else []), *(r[5] if len(r) > 5 else [])]
    }
    link = ['of', 'in', 'at', 'and', 'vs', 'versus', 'the', 'on', 'from', 'with', 'for']
    shipped = [w for w in link if w.upper() in syms]  # OF, IN, ON, FOR in the live build
    out = _node(
        f"""const bad = {json.dumps(shipped)}.filter((w) => {{
          const q = 'TDP-43 R275 ' + w.toUpperCase() + ' FUS';
          return N.tidy(q, (x) => (x.toUpperCase() === w.toUpperCase() ? 1 : NAMES[x.toUpperCase()])) !== q;
        }});
        console.log(JSON.stringify(bad));"""
    )
    assert out == []


def test_each_parser_reads_a_phrase_through_the_one_function():
    sel, land, kit = ((ASSETS / n).read_text() for n in ('kit-select.js', 'land-search.js', 'kit.js'))
    assert 'PTMNames?.tidy?.(' in sel and 'N.tidy(q, known)' in land and 'typedRes' in sel
    assert 'function openFew()' in kit and "go('sites')" in kit and 'Not available, left out:' in kit
    assert '/#sites?' in land and 'manyLinks' in land


def test_a_gene_symbol_with_no_separator_is_not_read_as_another_genes_site():
    """DPP6 is not position 6 of DP: a residue the explorer has no marks on must be the protein's own there."""
    sel = (ASSETS / 'kit-select.js').read_text()
    assert 'const glued = so && so.letter && !RESIDUES.has(so.letter)' in sel
    assert 'if (so && !(glued && so.hit.ps.every((p) => siteProblem(p, so.pos, so.letter)))) {' in sel
    assert sel.index('const glued = so') < sel.index('named(so.name, so.hit);')
