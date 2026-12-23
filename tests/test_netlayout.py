"""The network figure's layout (ptmcontext/web/netlayout.py) and its browser twin (kit-netlayout.js): the same figure every
time, no overlaps, labels that touch nothing, clusters of confusable colours kept apart; and a chosen number of clusters,
reached the same way in Python and in the browser."""

from __future__ import annotations

import json
import math
import shutil
import subprocess
from pathlib import Path

import pytest
from test_network import OPT, _full

from ptmcontext.web import netlayout as NL
from ptmcontext.web import network as NW

ASSETS = Path(__file__).resolve().parents[1] / 'ptmcontext' / 'web' / 'assets'
STATS = Path(__file__).resolve().parents[1] / 'packages' / 'ptmstats' / 'ptmstats' / 'ptmstats.js'


def _view():
    """Four clusters of ten proteins, with their labels, as the layout takes them."""
    full = _full()
    v = NW.make_view(full, OPT)
    nodes = [full['nodes'][g] for g in v['nodes']]
    labels = [dict(x, term=f'term {i} (a detail), via a long mechanism clause') for i, x in enumerate(v['labels'])]
    return {
        'gene': [n[1] for n in nodes],
        'sites': [n[2] for n in nodes],
        'comm': v['comm'],
        'edges': v['edges'],
        'labels': labels,
    }


def _inside(h, p):
    return all(
        (h[(m + 1) % len(h)][0] - h[m][0]) * (p[1] - h[m][1]) - (h[(m + 1) % len(h)][1] - h[m][1]) * (p[0] - h[m][0])
        >= 0
        for m in range(len(h))
    )


def _seg(a, b, c, d):
    def o(p, q, r):
        return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])

    return o(a, b, c) * o(a, b, d) < 0 and o(c, d, a) * o(c, d, b) < 0


def _hulls_meet(h1, h2):
    if any(_inside(h1, p) for p in h2) or any(_inside(h2, p) for p in h1):
        return True
    return any(
        _seg(h1[i], h1[(i + 1) % len(h1)], h2[j], h2[(j + 1) % len(h2)]) for i in range(len(h1)) for j in range(len(h2))
    )


def _box_hits_circle(b, cx, cy, r):
    nx, ny = min(max(cx, b[0]), b[2]), min(max(cy, b[1]), b[3])
    return (cx - nx) ** 2 + (cy - ny) ** 2 < r * r


def _check_invariants(view, L, variant):
    n, k = len(view['gene']), L['k']
    r = [NL.radius(s, k) for s in view['sites']]
    pos = L['pos']
    # no two nodes overlap (positions are rounded to 0.1)
    for i in range(n):
        for j in range(i + 1, n):
            assert math.dist(pos[i], pos[j]) >= r[i] + r[j] - 0.2, (i, j)
    # no cluster label or gene label touches a node, an outline or another label
    boxes = [('c', lb['box']) for lb in L['clabels']] + [('g', lb['box']) for lb in L['glabels']]
    for a in range(len(boxes)):
        for b in range(a + 1, len(boxes)):
            x, y = boxes[a][1], boxes[b][1]
            assert not (x[0] < y[2] and y[0] < x[2] and x[1] < y[3] and y[1] < x[3]), (a, b)
    for kind, box in boxes:
        for i in range(n):
            if kind == 'g' and any(lb['i'] == i and lb['box'] == box for lb in L['glabels']):
                continue  # a gene's own label sits beside its node
            assert not _box_hits_circle(box, pos[i][0], pos[i][1], r[i] - 0.3), (kind, i)
        for h in L['hulls']:
            if kind == 'c':
                assert not any(
                    _inside(h, p) for p in ((box[0], box[1]), (box[2], box[3]), (box[0], box[3]), (box[2], box[1]))
                )
    # no two outlines meet
    for a in range(len(L['hulls'])):
        for b in range(a + 1, len(L['hulls'])):
            assert not _hulls_meet(L['hulls'][a], L['hulls'][b]), (a, b)
    # clusters whose colours look alike are kept 40 units apart (15 on a phone), node edge to node edge
    sh = L['shown']
    comm = view['comm']
    gap_bad = 40.0 if variant == 'desktop' else 15.0
    for a in range(len(sh)):
        for b in range(a + 1, len(sh)):
            if NL.bad_pair(a, b, [NL.slot_of(i) for i in range(len(sh))]):
                d = min(
                    math.dist(pos[i], pos[j]) - r[i] - r[j]
                    for i in range(n)
                    for j in range(n)
                    if comm[i] == sh[a] and comm[j] == sh[b]
                )
                assert d >= gap_bad - 1, (a, b, d)
    # the box holds everything
    for i in range(n):
        assert (
            0 <= pos[i][0] - r[i]
            and pos[i][0] + r[i] <= L['w']
            and 0 <= pos[i][1] - r[i]
            and pos[i][1] + r[i] <= L['h']
        )


@pytest.mark.parametrize('variant', ['desktop', 'phone'])
def test_the_layout_is_the_same_every_time_and_keeps_its_invariants(variant):
    view = _view()
    a = NL.layout(view, variant)
    b = NL.layout(view, variant)
    assert json.dumps(a, sort_keys=True) == json.dumps(b, sort_keys=True)  # byte for byte
    assert len(a['shown']) == 4 and len(a['pos']) == 40
    assert len(a['clabels']) == 4
    _check_invariants(view, a, variant)
    # a phone has numbered badges and no gene labels; a desktop names the three biggest proteins of each cluster
    if variant == 'phone':
        assert [lb['lines'] for lb in a['clabels']] and not a['glabels']
    else:
        assert 0 < len(a['glabels']) <= 12


def test_the_default_figure_of_the_toy_has_short_names_and_the_full_name_beside_them():
    L = NL.layout(_view(), 'desktop')
    first = min(L['clabels'], key=lambda x: x['c'])
    assert first['short'] == 'term 0' and first['full'].startswith('term 0 (a detail)')
    assert (
        NL.short_name('RNA splicing, via transesterification reactions with bulged adenosine as nucleophile')
        == 'RNA splicing'
    )
    assert NL.short_name('regulation of translation') == 'regulation of translation'
    assert NL.short_name("mRNA 3'-end processing") == "mRNA 3'-end processing"
    assert NL.short_name('protein import (into nucleus), regulation') == 'protein import'
    assert NL.wrap2('intermediate filament cytoskeleton organization') == [
        'intermediate filament',
        'cytoskeleton organization',
    ]


def test_type_for_a_printed_page_is_placed_again_without_laying_out_again():
    view = _view()
    pos = NL.positions(view, 'desktop')
    small = NL.finish(view, pos, 'desktop')
    big = NL.finish(view, pos, 'desktop', 22.0, 18.0)
    assert small['pos'] != [] and small['fs'] == 12.5 and big['fs'] == 22.0
    # the figure is the same one with larger type: the box grows, never shrinks
    assert big['w'] >= small['w'] - 1
    assert all(lb['box'][2] - lb['box'][0] > 0 for lb in big['clabels'])


def _node(prog, payload):
    run = subprocess.run(['node', '-e', prog], input=json.dumps(payload), capture_output=True, text=True)
    assert run.returncode == 0, run.stderr[-800:]
    return json.loads(run.stdout)


def _harness(extra=''):
    return (
        'global.window=global;const fs=require("fs");'
        f'eval(fs.readFileSync({json.dumps(str(STATS))},"utf8"));'
        f'eval(fs.readFileSync({json.dumps(str(ASSETS / "kit-netcore.js"))},"utf8"));'
        f'eval(fs.readFileSync({json.dumps(str(ASSETS / "kit-netlayout.js"))},"utf8"));'
        'const K={};window.PTMC_MODULES.forEach(m=>m(K));const IN=JSON.parse(fs.readFileSync(0,"utf8"));' + extra
    )


@pytest.mark.skipif(shutil.which('node') is None, reason='needs Node.js')
@pytest.mark.parametrize('variant', ['desktop', 'phone'])
def test_the_browser_twin_lays_out_the_same_figure_within_half_a_unit(variant):
    view = _view()
    want = NL.layout(view, variant)
    got = _node(
        _harness('console.log(JSON.stringify(K.netlayout.layout(IN.view,IN.variant,5,8)));'),
        {'view': view, 'variant': variant},
    )
    assert abs(got['w'] - want['w']) < 0.5 and abs(got['h'] - want['h']) < 0.5
    assert max(math.dist(a, b) for a, b in zip(got['pos'], want['pos'])) < 0.5
    assert got['shown'] == want['shown']
    assert [lb['lines'] for lb in got['clabels']] == [lb['lines'] for lb in want['clabels']]
    assert [lb['i'] for lb in got['glabels']] == [lb['i'] for lb in want['glabels']]
    assert [(b['a'], b['b'], b['n']) for b in got['bundles']] == [(b['a'], b['b'], b['n']) for b in want['bundles']]
    _check_invariants(view, got, variant)


@pytest.mark.skipif(shutil.which('node') is None, reason='needs Node.js')
def test_the_browser_twin_shortens_names_the_same_way():
    names = [
        'RNA splicing, via transesterification reactions with bulged adenosine as nucleophile',
        'protein import (into nucleus), regulation',
        'chromatin remodeling',
        'regulation of alternative mRNA splicing, via spliceosome',
        None,
    ]
    got = _node(_harness('console.log(JSON.stringify(IN.map(t=>K.netlayout.shortName(t))));'), names)
    assert got == [NL.short_name(t) for t in names]


def _small_view(n=12):
    """One cluster of `n` proteins in a ring with a few chords: few enough that every name is drawn, on a phone too."""
    edges = [[i, (i + 1) % n, 1, 800] for i in range(n)] + [[i, (i + 4) % n, 1, 800] for i in range(0, n, 3)]
    return {
        'gene': [f'G{i:02d}' for i in range(n)],
        'sites': [1 + i % 5 for i in range(n)],
        'comm': [0] * n,
        'edges': edges,
        'labels': [{'term': 'a term', 'n': n}],
    }


def _mean_link(view, pos):
    return sum(math.dist(pos[a], pos[b]) for a, b, *_ in view['edges']) / len(view['edges'])


@pytest.mark.parametrize('variant', ['desktop', 'phone'])
def test_a_small_network_has_longer_links_than_the_same_one_not_named_in_full(variant, monkeypatch):
    view = _small_view()
    longer = _mean_link(view, NL.positions(view, variant)['xy'])
    monkeypatch.setattr(NL, 'named_up_to', lambda _variant: 0)
    assert longer > 1.3 * _mean_link(view, NL.positions(view, variant)['xy'])


@pytest.mark.skipif(shutil.which('node') is None, reason='needs Node.js')
@pytest.mark.parametrize('variant', ['desktop', 'phone'])
def test_the_browser_twin_draws_a_small_network_with_the_same_long_links(variant):
    view = _small_view()
    want = NL.layout(view, variant)
    got = _node(
        _harness('console.log(JSON.stringify(K.netlayout.layout(IN.view,IN.variant,5,8)));'),
        {'view': view, 'variant': variant},
    )
    assert max(math.dist(a, b) for a, b in zip(got['pos'], want['pos'])) < 0.5
    assert [lb['i'] for lb in got['glabels']] == [lb['i'] for lb in want['glabels']]


# ---- a chosen number of clusters ---------------------------------------------------------------------------------------------
def _ring_graph(blocks=12, size=8, seed=5):
    """`blocks` dense groups of `size` proteins in a loose ring, so that coarser resolutions merge neighbours."""
    import random

    rnd = random.Random(seed)
    n = blocks * size
    edges = []
    for b in range(blocks):
        g = range(b * size, (b + 1) * size)
        for i in g:
            for j in g:
                if i < j and rnd.random() < 0.8:
                    edges.append((i, j, 900))
        nxt = ((b + 1) % blocks) * size
        for t in range(3):
            edges.append((b * size + t, nxt + t, 700))
    return n, edges


def test_a_chosen_number_of_clusters_is_the_nearest_the_resolutions_reach_and_is_repeatable():
    n, edges = _ring_graph()
    opt = {**NW.DEFAULTS, 'min_cluster': 3}
    counts = {}
    for target in (3, 6, 12):
        comm = NW.communities(n, edges, {**opt, 'clusters': target})
        assert comm == NW.communities(n, edges, {**opt, 'clusters': target})  # the same partition every time
        sizes = {}
        for c in comm:
            sizes[c] = sizes.get(c, 0) + 1
        counts[target] = sum(1 for v in sizes.values() if v >= 3)
    assert abs(counts[12] - 12) <= 1 and abs(counts[6] - 6) <= 2 and counts[3] <= counts[6] <= counts[12]
    # no target: Louvain at the default resolution, as before
    assert NW.communities(n, edges, {**opt, 'clusters': None}) == NW.louvain(n, edges, opt['resolution'])
    assert [round(r, 6) for r in NW.resolutions()][:3] == [0.25, 0.2875, 0.330625] and len(NW.resolutions()) == 24


@pytest.mark.skipif(shutil.which('node') is None, reason='needs Node.js')
def test_the_browser_twin_reaches_the_same_clusters_for_a_chosen_number():
    n, edges = _ring_graph()
    cases = [3, 6, 12, 40]
    opt = {**NW.DEFAULTS, 'min_cluster': 3}
    want = [NW.communities(n, edges, {**opt, 'clusters': t}) for t in cases]
    got = _node(
        _harness(
            'console.log(JSON.stringify(IN.cases.map(t=>K.netcore.communities(IN.n,IN.edges,{...IN.opt,clusters:t}))));'
        ),
        {'n': n, 'edges': edges, 'cases': cases, 'opt': {'resolution': opt['resolution'], 'min_cluster': 3}},
    )
    assert got == want
    # and through make_view: a view asked for a number of clusters has the same nodes, clusters and labels in both
    full = _full()
    o = {**OPT, 'clusters': 3, 'min_cluster': 5}
    py = NW.make_view(full, o)
    js = _node(
        _harness('console.log(JSON.stringify(K.netcore.makeView(IN.F,IN.o,null,null)));'),
        {'F': full, 'o': o},
    )
    assert js['comm'] == py['comm'] and js['nodes'] == py['nodes']


@pytest.mark.skipif(shutil.which('node') is None, reason='needs Node.js')
def test_a_link_to_a_protein_knows_what_the_network_must_change_to_show_it():
    full = _full()
    full['byAcc'] = None
    opt = {**OPT, 'steps': [400, 700, 900]}
    acc = full['nodes'][3][0]
    prog = _harness(
        'const out={};for(const [k,a] of Object.entries(IN.cases))out[k]=K.netcore.focusPlan(IN.F,IN.opt,a,null);'
        'console.log(JSON.stringify(out));'
    )
    got = _node(prog, {'F': full, 'opt': opt, 'cases': {'in': acc, 'iso': 'NOPE', 'iso2': acc.split('-')[0] + '-2'}})
    assert got['in']['status'] == 'ok' and got['iso']['status'] == 'unknown'
    assert got['iso2']['status'] == 'ok' and got['iso2']['gi'] == got['in']['gi']  # an isoform is its base accession
    # what it needs: the rank of the protein and of its best-placed partner by sites, plus one
    order = sorted(
        range(len(full['nodes'])), key=lambda i: (-full['nodes'][i][2], full['nodes'][i][1], full['nodes'][i][0])
    )
    rank = {g: r for r, g in enumerate(order)}
    gi = got['in']['gi']
    partners = [b if a == gi else a for a, b, fl, sc in full['edges'] if gi in (a, b) and (sc >= 700 or fl & 2)]
    assert got['in']['need'] == max(rank[gi], min(rank[g] for g in partners)) + 1
    # a protein whose links are all below the score: lower it; with no link at any score: none
    low = {**full, 'edges': [[a, b, 1, 400] if gi in (a, b) else [a, b, fl, sc] for a, b, fl, sc in full['edges']]}
    none = {**full, 'edges': [e for e in full['edges'] if gi not in e[:2]]}
    res = _node(
        _harness(
            'console.log(JSON.stringify([K.netcore.focusPlan(IN.low,IN.opt,IN.acc,null),K.netcore.focusPlan(IN.none,IN.opt,IN.acc,null)]));'
        ),
        {'low': low, 'none': none, 'opt': opt, 'acc': acc},
    )
    assert res[0]['status'] == 'score' and res[0]['lowerTo'] == 400
    assert res[1]['status'] == 'none'


@pytest.mark.skipif(shutil.which('node') is None, reason='needs Node.js')
def test_a_pasted_list_of_genes_is_split_matched_and_counted():
    nodes = [{'gene': 'FUS', 'acc': 'P35637'}, {'gene': 'TAF15', 'acc': 'Q92804'}, {'gene': 'EWSR1', 'acc': 'Q01844-2'}]
    text = 'fus, TAF15;\nQ01844  NOPE\tP35637 xyz'
    got = _node(
        _harness('const g=K.netcore.findGenes(IN.text,IN.nodes);console.log(JSON.stringify({...g,hits:[...g.hits]}));'),
        {'text': text, 'nodes': nodes},
    )
    assert got['tokens'] == ['fus', 'TAF15', 'Q01844', 'NOPE', 'P35637', 'xyz']  # each once, in order
    assert sorted(got['hits']) == [0, 1, 2]  # a symbol in any case, an accession, an isoform by its base accession
    assert got['found'] == ['fus', 'TAF15', 'Q01844', 'P35637'] and got['missing'] == ['NOPE', 'xyz']


@pytest.mark.skipif(shutil.which('node') is None, reason='needs Node.js')
def test_a_name_that_is_no_node_is_read_through_the_main_searchs_other_names():
    nodes = [{'gene': 'TARDBP', 'acc': 'Q13148'}, {'gene': 'FUS', 'acc': 'P35637'}]
    got = _node(
        _harness(
            "const al={TDP43:[{acc:'Q13148'}]};const lk=(t)=>al[t.toUpperCase()]?{ps:al[t.toUpperCase()],via:true}:null;"
            'const g=K.netcore.findGenes(IN.text,IN.nodes,lk);console.log(JSON.stringify({...g,hits:[...g.hits]}));'
        ),
        {'text': 'tdp43 FUS NOPE', 'nodes': nodes},
    )
    assert sorted(got['hits']) == [0, 1] and got['found'] == ['tdp43', 'FUS'] and got['missing'] == ['NOPE']


@pytest.mark.skipif(shutil.which('node') is None, reason='needs Node.js')
def test_the_preview_of_a_protein_is_it_and_the_busiest_partners_of_its_own_cluster():
    view = _view()
    comm = view['comm']
    hub = max(
        range(len(comm)), key=lambda i: sum(1 for a, b, *_ in view['edges'] if i in (a, b) and comm[a] == comm[b])
    )
    got = _node(
        _harness('console.log(JSON.stringify(K.netcore.previewSlice(IN.view,IN.i,IN.max)));'),
        {'view': view, 'i': hub, 'max': 4},
    )
    partners = {b if a == hub else a for a, b, *_ in view['edges'] if hub in (a, b) and comm[a] == comm[b]}
    assert (
        got['nodes'][0] == hub and len(got['nodes']) == min(4, len(partners)) + 1 and got['partners'] == len(partners)
    )
    want = sorted(partners, key=lambda j: (-view['sites'][j], view['gene'][j], j))[:4]
    assert got['nodes'][1:] == want  # most sites first
    assert all(comm[got['nodes'][a]] == comm[hub] for e in got['edges'] for a in e)  # only links inside the cluster
    assert all(a < len(got['nodes']) and b < len(got['nodes']) for a, b in got['edges'])


@pytest.mark.skipif(shutil.which('node') is None, reason='needs Node.js')
def test_the_see_in_network_link_carries_the_filter_and_follows_the_yaml_switches():
    prog = _harness(
        """
const el=()=>({addEventListener(){}});
global.matchMedia=()=>({matches:false,addEventListener(){}});
global.document=el();global.document.querySelectorAll=()=>[];
global.localStorage={getItem(){return null},setItem(){}};
const mk=(extra)=>{const K2={D:{site:{id:'x'},network:{options:{steps:[700],min_score:700,top:300,min_cluster:5,cluster_range:[4,16,1]},
 sources:[{kind:'pairs',label:'L'}],labels:[{label:'GO'}],color_by:[],files:{view:'v.json',full:'f.json'},...extra}},
 W:{marks:'sites',mark:'site'},esc:(s)=>String(s),int:(n)=>String(n),S:{view:'protein'},netcore:K.netcore,netlayout:K.netlayout,
 views:{},tabs:[],clicks:[],tips:[],sections:{},methods:[],afterRender:[],paramsIn:[],paramsOut:[],sel:{active:()=>true},
 link:(v,a,e)=>'#'+v+(a?'/'+a:'')+'?f=HIGHCONF'+(e?'&'+new URLSearchParams(e):'')};
 window.PTMC_MODULES.forEach(m=>m(K2));return K2.protActions;};
eval(fs.readFileSync(IN.net,'utf8'));
const out=[mk({}),mk({protein_link:false}),mk({protein_preview:false})].map(a=>a.map(f=>f({acc:'P35637',gene:'FUS'})).join(''));
console.log(JSON.stringify(out));
"""
    )
    prog = prog.replace(
        'const K={};window.PTMC_MODULES.forEach(m=>m(K));',
        'const K={};window.PTMC_MODULES.forEach(m=>m(K));window.PTMC_MODULES.length=0;',
    )
    got = _node(prog, {'net': str(ASSETS / 'kit-network.js')})
    assert 'href="#network?f=HIGHCONF&amp;p=P35637"' in got[0] or 'href="#network?f=HIGHCONF&p=P35637"' in got[0]
    assert 'See in network' in got[0] and 'data-nw-prev="P35637"' in got[0]
    assert got[1] == ''  # protein_link: false
    assert 'See in network' in got[2] and 'data-nw-prev' not in got[2]  # protein_preview: false


@pytest.mark.skipif(shutil.which('node') is None, reason='needs Node.js')
def test_a_pinned_page_keeps_every_setting_in_the_address_and_offers_one_export_function():
    prog = _harness(
        """
const el=()=>({addEventListener(){}});
global.matchMedia=()=>({matches:false,addEventListener(){}});
global.document=el();global.document.querySelectorAll=()=>[];
global.localStorage={getItem(){return null},setItem(){}};
global.fetch=()=>Promise.reject(new Error('no network here'));
window.PTMC_MODULES.length=0;
eval(fs.readFileSync(IN.net,'utf8'));
const K2={D:{site:{id:'x'},counts:{proteins:100},network:{options:{steps:[400,700],min_score:700,top:300,min_cluster:5,cluster_range:[4,16,1],max_shown:8},
 sources:[{kind:'pairs',id:'p',label:'L'},{kind:'groups',id:'g',label:'G'}],labels:[{label:'GO'},{label:'R'}],color_by:[{id:'disordered',name:'D',kind:'sequential'}],files:{view:'v.json',full:'f.json'}}},
 W:{marks:'sites',mark:'site'},esc:(s)=>String(s),int:(n)=>String(n),S:{view:'network'},netcore:K.netcore,netlayout:K.netlayout,
 views:{},tabs:[],clicks:[],tips:[],sections:{},methods:[],afterRender:[],paramsIn:[],paramsOut:[],sel:{active:()=>false},
 render:()=>{},writeHash:()=>{},link:(v,a,e)=>'#'+v};
window.PTMC_MODULES.forEach(m=>m(K2));
const into=(q)=>{K2.paramsIn.forEach(f=>f(new URLSearchParams(q)));const o=new URLSearchParams();K2.paramsOut.forEach(f=>f(o));const none=new URLSearchParams();K2.nwWriting=false;K2.paramsOut.forEach(f=>f(none));K2.nwWriting=true;return none.toString()+'|'+o.toString();};
K2.nwWriting=true;
console.log(JSON.stringify([into('p=P35637,Q92804,BAD&clusters=8&colour=disordered&score=400&sources=1&view=table&top=500'),into('p=P35637&nz=2.5,0.4,0.6&nk=8'),into('clusters=8&color=disordered'),typeof K2.netcore.exportFrame,typeof K2.network.exportFrame]));
"""
    )
    got = _node(prog, {'net': str(ASSETS / 'kit-network.js')})
    assert got[0].startswith(
        '|'
    )  # a link followed from the page does not carry the settings: only the page's own address does
    q = dict(x.split('=') for x in got[0][1:].split('&'))
    # every setting that differs from the defaults is written; a bad accession is dropped; the pins come out comma-separated
    assert q['p'] == 'P35637%2CQ92804' and q['clusters'] == '8' and q['color'] == 'disordered' and q['score'] == '400'
    assert q['sources'] == 'g' and q['view'] == 'table' and q['top'] == '500'
    # an address with a pin and no settings leaves the settings as they were
    assert got[1].startswith('|p=P35637') and 'clusters=8' in got[1]
    assert 'zoom=2.5%2C0.4%2C0.6' in got[1]  # the zoom and its centre are in the address
    # an old link with colour= still sets the colour, and every address is written with color=
    assert q['color'] == 'disordered' and 'colour' not in q
    assert 'color=disordered' in got[2].split('|')[1] and 'colour' not in got[2]
    assert got[3] == 'function' and got[4] == 'function'


@pytest.mark.skipif(shutil.which('node') is None, reason='needs Node.js')
def test_the_partners_of_a_protein_and_the_genes_of_a_pasted_list_are_counted_once_each():
    full = _full()
    gi = 3
    acc = full['nodes'][gi][0]
    prog = _harness(
        'console.log(JSON.stringify({p:K.netcore.partnersOf(IN.F,IN.gi,700,null),'
        'plan:K.netcore.focusPlan(IN.F,IN.opt,IN.acc,null),'
        'g:(()=>{const g=K.netcore.findGenes(IN.text,IN.nodes);return {n:g.n,m:g.m,missing:g.missing}})()}));'
    )
    nodes = [{'gene': full['nodes'][gi][1], 'acc': acc}, {'gene': 'OTHER', 'acc': 'Q00000'}]
    got = _node(
        prog,
        {
            'F': full,
            'gi': gi,
            'acc': acc,
            'opt': {**OPT, 'steps': [400, 700, 900]},
            'text': f'{full["nodes"][gi][1]} {acc} NOPE',
            'nodes': nodes,
        },
    )
    want = sorted({b if a == gi else a for a, b, fl, sc in full['edges'] if gi in (a, b) and (sc >= 700 or fl & 2)})
    assert sorted(got['p']) == want
    assert got['plan']['rank'] >= 0 and got['plan']['partners']  # the rank is what "outside the N drawn" is read from
    assert (
        got['g']['n'] == 1 and got['g']['m'] == 2 and got['g']['missing'] == ['NOPE']
    )  # a symbol and its accession are one protein


@pytest.mark.skipif(shutil.which('node') is None, reason='needs Node.js')
def test_the_frame_of_a_pinned_view_holds_every_lit_cluster_whole_with_its_margin():
    view = _view()
    prog = _harness(
        'const L=K.netlayout.layout(IN.view,"desktop",5,8);'
        'const B=K.netlayout.litBox(L,IN.view.comm,IN.view.sites,new Set(IN.nodes),new Set(IN.clusters),IN.margin);'
        'console.log(JSON.stringify({L:{pos:L.pos,k:L.k,shown:L.shown,hulls:L.hulls,clabels:L.clabels.map(l=>({c:l.c,box:l.box}))},B}));'
    )
    comm = view['comm']
    got = _node(prog, {'view': view, 'nodes': [0], 'clusters': [comm[0], comm[25]], 'margin': 24})
    L, B = got['L'], got['B']
    lit = {comm[0], comm[25]}

    def inside(x, y, m=0):
        return (
            B['x'] + m - 1e-6 <= x <= B['x'] + B['w'] - m + 1e-6
            and B['y'] + m - 1e-6 <= y <= B['y'] + B['h'] - m + 1e-6
        )

    # every protein of a lit cluster, with its circle and the margin; every point of its outline; its name
    for i, c in enumerate(comm):
        if c in lit:
            r = NL.radius(view['sites'][i], L['k'])
            assert inside(L['pos'][i][0] - r, L['pos'][i][1] - r, 24) and inside(
                L['pos'][i][0] + r, L['pos'][i][1] + r, 24
            )
    for c in lit:
        ci = L['shown'].index(c)
        assert all(inside(x, y, 24) for x, y in L['hulls'][ci])
        box = next(lb['box'] for lb in L['clabels'] if lb['c'] == c)
        assert inside(box[0], box[1], 24) and inside(box[2], box[3], 24)
    # and the window is no larger than it has to be: one of the margins touches the extreme
    assert B['w'] > 48 and B['h'] > 48


@pytest.mark.skipif(shutil.which('node') is None, reason='needs Node.js')
def test_an_exported_link_is_cut_where_it_passes_under_a_name():
    cases = {
        'through': [[0, 0], [100, 0], [[40, -5, 60, 5]]],
        'clear': [[0, 0], [100, 0], [[40, 10, 60, 20]]],
        'two': [[0, 0], [100, 100], [[20, 15, 30, 35], [60, 55, 70, 75]]],
        'vertical': [[50, 0], [50, 100], [[40, 40, 60, 60]]],
    }
    got = _node(
        _harness(
            'const o={};for(const [k,[a,b,bx]] of Object.entries(IN))o[k]=K.netlayout.cutSegment(a,b,bx,1);'
            'console.log(JSON.stringify(o));'
        ),
        cases,
    )
    assert got['through'] == [[0, 0, 39, 0], [61, 0, 100, 0]]
    assert got['clear'] == [[0, 0, 100, 0]]
    assert len(got['two']) == 3
    assert got['vertical'] == [[50, 0, 50, 39], [50, 61, 50, 100]]
    for pieces, boxes in ((got['two'], cases['two'][2]),):
        for x0, y0, x1, y1 in pieces:
            for b in boxes:
                assert not (b[0] < (x0 + x1) / 2 < b[2] and b[1] < (y0 + y1) / 2 < b[3])


def _small():
    """Six linked proteins and two pairs: a selection's network, one shown cluster above a shelf of small ones."""
    ring = [[i, (i + 1) % 6, 0.9] for i in range(6)] + [[0, 3, 0.8]]
    return {
        'gene': ['LMNA', 'EMD', 'SUN1', 'SUN2', 'SYNE1', 'SYNE2', 'FHL1', 'DMD', 'TTN', 'MYH7'],
        'sites': [15, 6, 5, 4, 3, 2, 1, 1, 4, 1],
        'comm': [0] * 6 + [1, 1, 2, 2],
        'edges': ring + [[6, 7, 0.9], [8, 9, 0.9]],
        'labels': [
            {'term': None, 'genes': ['LMNA']},
            {'term': None, 'genes': ['FHL1']},
            {'term': None, 'genes': ['TTN']},
        ],
    }


@pytest.mark.skipif(shutil.which('node') is None, reason='needs Node.js')
@pytest.mark.parametrize('variant', ['desktop', 'phone'])
def test_a_small_network_names_its_proteins_in_every_cluster(variant):
    view = _small()
    want = NL.layout(view, variant)
    named = {lb['t'] for lb in want['glabels']}
    # a name with no free place is left out: a phone's drawing is half the size, so more of them are
    assert 'TTN' in named and len(named) >= (6 if variant == 'phone' else 8)
    got = _node(
        _harness('console.log(JSON.stringify(K.netlayout.layout(IN.view,IN.variant,5,8)));'),
        {'view': view, 'variant': variant},
    )
    assert [lb['i'] for lb in got['glabels']] == [lb['i'] for lb in want['glabels']]
    _check_invariants(view, got, variant)
