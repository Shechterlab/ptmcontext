import re
from pathlib import Path

ASSETS = Path(__file__).resolve().parent.parent / 'ptmcontext' / 'web' / 'assets'


def test_the_maps_download_menu_has_no_evidence_grid_items():
    # the grid has its own key; in the map's menu it was an export of another figure under the map's key
    prot = (ASSETS / 'kit-proteins.js').read_text()
    m = re.search(r'const mapExp = \(kinds\) =>(.*?)\n  function drawMap', prot, re.S)
    assert m and 'fewfig' not in m.group(1) and 'fewp' not in m.group(1)
    assert "K.fewfig.menuItems('fewp')" in prot  # the sites menu keeps it


def test_the_windowed_site_export_still_lists_only_what_its_window_draws():
    fm = (ASSETS / 'kit-fewmap.js').read_text()
    assert 'K.map.figure' in fm and 'K.map.extents' in fm
