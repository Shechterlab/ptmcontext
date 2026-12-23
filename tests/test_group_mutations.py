"""The Mutations page of a selection of several proteins (kit-mutations.js, run in Node): the line that counts the selection and
the table by protein are on it, also while the selection's sites and the tumor counts are still being read."""

import json
import shutil

import pytest
from node_harness import ASSETS, run_modules

pytestmark = pytest.mark.skipif(not shutil.which('node'), reason='needs Node')


@pytest.mark.parametrize(
    'sites_read, fetched, said',
    [
        ('null', 'new Promise(noop)', 'Loading the sites'),
        ('{}', 'new Promise(noop)', 'Loading the tumor, cell line and gnomAD counts'),
        ('{}', 'Promise.reject(new Error())', 'The frequencies could not be read'),
    ],
)
def test_the_count_line_and_the_table_by_protein_are_shown(sites_read, fetched, said):
    data = {
        'site': {'id': 'x'},
        'proteins': [],
        'propensity': {'wf': {'file': 'wf.json'}, 'sources': [{'id': 's', 'label': 'S', 'frequency_source': 'f'}]},
    }
    setup = f"""
global.fetch = () => {fetched};
const K = {{ D: {json.dumps(data)}, W: {{ mark: 'site', marks: 'sites' }}, S: {{ view: 'mutations' }}, esc, int: String,
  A: {{}},
  prop: {{ state: {{}}, onHyper: noop }}, clicks: [], tabs: [], views: {{}}, paramsIn: [], paramsOut: [], render: noop, loading: t => t,
  link: v => '#' + v, sel: {{ active: () => true, data: () => ({sites_read}) }},
  byprot: {{ countLine: () => '4 of 9 sites on 2 proteins', html: page => `<section>by protein: ${{page}}</section>` }} }};
"""
    body = 'K.views.mutations.render(); await new Promise(r => setTimeout(r, 20)); console.log(JSON.stringify(K.views.mutations.render()));'
    html = run_modules([ASSETS / 'kit-mutations.js'], setup, body)
    assert said in html
    assert '<p class="cx">4 of 9 sites on 2 proteins</p>' in html
    assert '<section>by protein: mutations</section>' in html
