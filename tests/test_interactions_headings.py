"""The Interactions page names its folds and rows with labels, never with a raw code: every value a grouped table block
names in its roll or its filter has a label in the site's column map."""

from pathlib import Path

import pytest
import yaml

SITES = Path(__file__).parents[1] / 'sites'
NAMES = ('methylarginine', 'phospho', 'lysine', 'methyllysine')


def _find(o, key):
    if isinstance(o, dict):
        if key in o:
            yield o[key]
        for v in o.values():
            yield from _find(v, key)
    elif isinstance(o, list):
        for v in o:
            yield from _find(v, key)


@pytest.mark.parametrize('name', NAMES)
def test_interactions_group_values_all_have_labels(name):
    site = yaml.safe_load((SITES / f'{name}.yaml').read_text())
    web = site['website']
    colmaps = [c for c in _find(web, 'columns') if isinstance(c, dict)]
    page = next(p for p in web['pages'] if p['id'] == 'interactions')
    checked = 0
    for grp in page['groups']:
        for sec in grp['sections']:
            for b in sec.get('blocks', []):
                if not b.get('group_by'):
                    continue
                key = f'{b["table"]}.{b["group_by"]}'
                meta = next((m[key] for m in colmaps if key in m), None) or next(
                    (m[b['group_by']] for m in colmaps if b['group_by'] in m), {}
                )
                labels = meta.get('values', {})
                used = [v for r in b.get('rollup', []) for v in r['values']]
                for w in b.get('where', []):
                    used += w.get('in', [])
                raw = sorted(set(used) - set(labels))
                assert not raw, (name, sec['id'], 'values shown as raw codes', raw)
                assert all(labels[v] != v for v in used), (name, sec['id'])
                checked += 1
    assert checked
