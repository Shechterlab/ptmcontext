/* Open sections in the address. A copied link reopens the sections the reader opened (or closed): `open=` in the hash holds
   the ids of the folds whose state differs from what the page draws by default, comma-separated and shortened (pack below), an
   id with a leading "-" for one closed that opens by default. It is kept for the page shown (a view, or a protein) and dropped on another, and an
   id the page does not have is ignored. A module of the site kit: it reads the address through K.paramsIn, writes it through
   K.hashOut (each section opened is one step of the history), and re-applies the state after every render (folds are drawn again with the page). */
(window.PTMC_MODULES ||= []).push((K) => {
  'use strict';
  const { S } = K;
  // the fetches the page has started and not yet settled: K.landOn holds a landed target in place while any is open
  let open = 0;
  const nativeFetch = window.fetch;
  if (nativeFetch && !nativeFetch.counted) {
    const counted = function (...a) {
      open++;
      const done = () => open--;
      const p = nativeFetch.apply(this, a);
      p.then(done, done);
      return p;
    };
    counted.counted = true;
    window.fetch = counted;
  }
  K.inflight = () => open;
  let key = null; // the page the state below belongs to
  let want = {}; // fold id -> the state the reader (or the link) gave it, where it differs from dflt
  let dflt = {}; // fold id -> the state it was first drawn in on this page
  let land = ''; // the first section a link opened: the page is scrolled to it once it is drawn
  let lastClick = 0,
    pressed = null; // the fold whose own title was clicked last
  const drawn = new WeakSet(); // folds the page has shown: one that is new was drawn in its state, whatever was clicked before
  const ours = new Set(); // ids of the groups opened here because a link opened a section inside
  let timer = 0;
  let base = {}; // the defaults known before the address changed
  let restore = false; // sections the address does not list go back to how the page draws them
  const pageKey = () =>
    S.view === 'protein' ? 'protein/' + String(S.arg || '').split('/')[0] : S.view + '/' + (S.arg || '');
  const reset = () => {
    key = pageKey();
    want = {};
    dflt = {};
    ours.clear();
    K.folds = {}; // before the page is drawn: another page's open sections are not this one's default
    (K.onFoldsReset || []).forEach((f) => f());
  };
  // fold ids that were renamed with their titles: old id -> current id, read wherever open sections come in (the address,
  // a saved selection's folds), so an old link opens the same section
  const ALIAS = {
    'ixg-partners-and-complexes': 'ixg-protein-partners-and-complexes',
    'ixg-partners': 'ixg-binding-proteins',
    'p-score': 'p-sitetab', // the list of counts was removed; its sentence sits under the Sites table
    'p-depmap': 'p-mutations', // the card that held the dependency and the mutations became two cards
    'g-evidence': 'g-structure', // conservation and structure became two headings
    'site-glance': 'p-sitetab', // the site table that briefly sat under the map is the Sites table
  };
  // a page's own renamed sections and folds (website.pages[].aliases: {old id: current id}) say the same
  const pageAlias = (id) => {
    for (const pg of K.D?.pages || []) if (pg.aliases?.[id]) return pg.aliases[id];
    return '';
  };
  K.foldId = (id) => ALIAS[id] || pageAlias(id) || id;
  // The short form in the address. Ids that start alike are one item, the rest after dots (p-cell.struct is p-cell and p-struct);
  // the panels under a selected site are named by accession and position (Q13148-275.partners.nuc), not by the protein's place
  // in this release's list, which another release changes. A dot inside an id is written %2E. Each id in full is read too.
  const FEW = /^few-(\d+)-(\d+)-(.+)$/;
  const dots = (id) => id.replace(/\./g, '%2E');
  const undot = (id) => id.replace(/%2E/gi, '.');
  const headOf = (id) => {
    const m = FEW.exec(id),
      acc = m && K.D?.proteins?.[+m[1]]?.[0];
    if (acc) return { head: `${acc}-${m[2]}`, rest: m[3], few: true };
    const k = id.indexOf('-');
    return k > 0 && !/^few-/.test(id) ? { head: id.slice(0, k), rest: id.slice(k + 1) } : { head: '', rest: id };
  };
  const pack = (ids) => {
    const groups = new Map();
    ids.forEach((id) => {
      const h = headOf(id),
        key = h.head ? (h.few ? 'few ' : '') + h.head : 'id ' + id;
      if (!groups.has(key)) groups.set(key, { ...h, id, parts: [] });
      groups.get(key).parts.push(dots(h.rest));
    });
    return [...groups.values()].map((g) =>
      g.few ? [g.head, ...g.parts].join('.') : g.head ? `${g.head}-${g.parts.join('.')}` : dots(g.id)
    );
  };
  const unpack = (t) => {
    const [head, ...parts] = t.split('.');
    if (!parts.length) return [undot(head)];
    const m = /^(.+)-(\d+)$/.exec(head),
      i = m ? (K.D?.proteins || []).findIndex((p) => p[0] === m[1]) : -1;
    if (i >= 0) return parts.map((x) => `few-${i}-${m[2]}-${undot(x)}`);
    const pre = head.slice(0, head.indexOf('-') + 1);
    return [undot(head), ...parts.map((x) => pre + undot(x))];
  };
  const parse = (v) => {
    const o = {};
    String(v || '')
      .split(',')
      .filter(Boolean)
      .forEach((t) => unpack(t.replace(/^-/, '')).forEach((id) => (o[K.foldId(id)] = t[0] !== '-')));
    return o;
  };
  K.paramsIn.push((p) => {
    base = key === pageKey() ? dflt : {};
    restore = true;
    reset(); // the page is drawn as it draws itself, then this address's sections are put on it (Back, Forward, a link)
    want = parse(p.get('open'));
    land = Object.keys(want).find((id) => want[id]) || '';
  });
  K.hashOut.push((p) => {
    if (key !== pageKey()) return reset();
    const ids = Object.keys(want).filter((id) => !(id in dflt) || want[id] !== dflt[id]),
      opened = ids.filter((id) => want[id]);
    // a heading is left out when a section inside it is listed: opening the section opens it
    const implied = new Set([K.namedFold?.()]);
    opened.forEach((id) => {
      for (
        let a = document.getElementById(id)?.parentElement?.closest('details');
        a;
        a = a.parentElement?.closest('details')
      )
        if (a.id) implied.add(a.id);
    });
    const items = [
      ...pack(opened.filter((id) => !implied.has(id))),
      ...pack(ids.filter((id) => !want[id])).map((x) => '-' + x),
    ];
    if (items.length) p.set('open', items.join(','));
  });
  // the first section a link opened that lies inside `root` (an element), or null: a landing on the root goes to it
  K.openedIn = (root) => {
    const id = Object.keys(want).find((k) => want[k] && root?.querySelector(`[id="${k}"]`));
    return id ? document.getElementById(id) : null;
  };
  // a section the reader opens (or closes, when it opens by default) is a step of the history, so Back undoes it; putting it
  // back by hand takes the step away again
  let step = false;
  const save = (away) => {
    step ||= away;
    clearTimeout(timer);
    timer = setTimeout(() => {
      const push = step;
      step = false;
      if (!push && history.state?.ptmcFrom === K.hashNow?.()) history.back();
      else K.writeHash(push);
    }, 150);
  };
  // the page's sections put in the state the address gives them
  const apply = () => {
    document.querySelectorAll('details[id]').forEach((d) => {
      // another site's card starts in its own state, not in that of the card before it
      if (!drawn.has(d) && !(d.id in want) && !(d.id in K.folds) && !ours.has(d.id) && !K.foldTouched?.(d.id))
        dflt[d.id] = d.open;
      // a section still on the page from before keeps the default it had then
      if (!(d.id in dflt)) dflt[d.id] = drawn.has(d) && d.id in base ? base[d.id] : d.open;
      drawn.add(d);
      if (restore && d.id in dflt && !(d.id in want) && d.open !== dflt[d.id]) {
        d.open = dflt[d.id];
        K.folds[d.id] = d.open;
      }
      if (d.id in want && d.open !== want[d.id]) {
        d.open = want[d.id];
        K.folds[d.id] = d.open;
      }
    });
    restore = false;
    // a section opened by a link sits in groups that may be closed: open them too, so it is visible where the link lands
    Object.keys(want).forEach((id) => {
      if (!want[id]) return;
      for (
        let a = document.getElementById(id)?.parentElement?.closest('details');
        a;
        a = a.parentElement?.closest('details')
      )
        if (!a.open) {
          a.open = true;
          if (a.id) {
            ours.add(a.id);
            K.folds[a.id] = true;
          }
        }
    });
  };
  // Back or Forward to an address that differs in its open sections alone: they open or close, and the page is not drawn again
  const rest = (h) => {
    const [path, qs] = String(h).split('?');
    return [path, ...(qs || '').split('&').filter((x) => x && !/^open=/.test(x))].join('&');
  };
  K.onlySections = (from, to) => {
    if (from == null || key !== pageKey() || rest(from) !== rest(to)) return false;
    want = parse(new URLSearchParams(String(to).split('?')[1] || '').get('open'));
    restore = true;
    apply();
    dropGone(0);
    return true;
  };
  (K.afterRender ||= []).push(() => {
    if (key !== pageKey()) reset();
    apply();
    // arriving by a link that opens a section: the section is scrolled to, below the toolbar (as a section's own address is)
    if (land && document.getElementById(land)) {
      const id = land;
      land = '';
      // a section of the site card lands on the card's header, so the site's name is in view
      K.landOn?.(() => {
        const t = document.getElementById(id);
        return t?.closest?.('#site-card') ? document.getElementById('site-card') : t;
      });
    }
  });
  // ids in open= that the page no longer has (a filter took their section away) leave the address once the page has settled:
  // a copied link and a saved selection do not carry them. The address is rewritten in place, not as a new entry.
  let prune = 0;
  const settled = () => !K.inflight() && !K.sel?.loading?.() && !document.querySelector('#view .ld');
  const dropGone = (tries) => {
    clearTimeout(prune);
    prune = setTimeout(() => {
      if (!Object.keys(want).length || key !== pageKey()) return;
      // a section drawn after the page (a site's records come in late) takes the state the address gives it
      Object.keys(want).forEach((id) => {
        const d = document.getElementById(id);
        if (!d || drawn.has(d) || d.tagName !== 'DETAILS') return;
        drawn.add(d);
        if (!(id in dflt)) dflt[id] = d.open;
        d.open = want[id];
      });
      if (!settled() && tries < 8) return dropGone(tries + 1);
      const gone = Object.keys(want).filter((id) => !document.getElementById(id));
      if (!gone.length) return;
      gone.forEach((id) => delete want[id]);
      K.writeHash(false);
    }, 600);
  };
  (K.afterRender ||= []).push(() => dropGone(0));
  document.addEventListener(
    'click',
    (e) => {
      lastClick = Date.now();
      pressed = e?.target?.closest?.('summary')?.parentElement || null;
    },
    true
  );
  const inside = (d) => {
    let n = 0;
    d.querySelectorAll?.('details[id]').forEach((x) => {
      if (!(x.id in dflt)) return;
      const hidden = !!x.parentElement.closest('details:not([open])');
      if (hidden && x.id in want) n += delete want[x.id];
      else if (!hidden && x.open !== dflt[x.id] && want[x.id] !== x.open) {
        want[x.id] = x.open;
        n++;
      }
    });
    return n;
  };
  document.addEventListener(
    'toggle',
    (e) => {
      const d = e.target;
      if (!(d instanceof HTMLDetailsElement) || !d.id || key !== pageKey()) return;
      const recent = Date.now() - lastClick < 500,
        reader = recent && (d === pressed || drawn.has(d));
      drawn.add(d);
      if (!reader) {
        // opened or closed by the page itself (its data came in): that is how the page draws it, not something to put in a link
        if (!(d.id in want) && !ours.has(d.id)) dflt[d.id] = d.open;
        return;
      }
      if (!(d.id in dflt)) dflt[d.id] = !d.open;
      const inner = inside(d); // closing a heading takes the sections inside it out of the address; opening it puts them back
      if (d.open === dflt[d.id]) delete want[d.id];
      else if (want[d.id] !== d.open) want[d.id] = d.open;
      else if (!inner) return;
      save(d.open !== dflt[d.id]);
    },
    true
  );
});
