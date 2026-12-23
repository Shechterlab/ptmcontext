"""A filter's chip in the selection bar (kit-rail.js, run in Node): the source named in brackets after a question is left out
of the chip's words and kept in its hover."""

import json
import re
import shutil

import pytest
from node_harness import ASSETS, run_modules

pytestmark = pytest.mark.skipif(not shutil.which('node'), reason='needs Node')


def test_a_chip_drops_the_source_name_in_brackets_and_keeps_it_in_the_hover():
    setup = """
const K = { D: { counts: { marks: 9 }, analyses: [] }, W: { mark: 'site', marks: 'sites' }, A: { q: { title: 'Fold (SourceDB)' } },
  S: { q: '', f: { 'a:q': ['yes'] } }, esc, int: String, clicks: [], selTools: [], searchNote: true, render: noop, writeHash: noop,
  sel: { active: () => true, peek: () => ({}), compute: () => ({ marks: [1, 2], proteins: new Set([0]), unresolved: [],
    cons: [['a:q', ['yes'], false]], q: { genes: [], sites: [] } }), keyName: () => 'Fold (SourceDB)', valueName: (k, v) => v,
    flagPhrase: () => '', leftOut: x => x, notesOf: () => [] } };
"""
    html = run_modules([ASSETS / 'kit-rail.js'], setup, 'console.log(JSON.stringify(K.sel.bar()));')
    chip = re.search(r'<span class="sel-chip" title="([^"]*)">(.*?)</span></button>', html, re.S)
    assert chip, html
    words = re.sub(r'<[^>]+>', '', chip.group(2))
    assert 'Fold' in words and 'yes' in words and 'SourceDB' not in words
    assert 'SourceDB' in json.dumps(chip.group(1))
