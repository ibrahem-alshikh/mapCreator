/* mapCreator — real shapes from OpenStreetMap: search results drawn on the map (wadis, mountains,
   areas…), "complete the whole wadi" via Overpass, add any of them to the project, and a layer
   that shows the wadis, valleys, ridges and peaks in the current view. */
(function (MC) {
  'use strict';
  const OSM = {};
  const t = (s) => (MC.t ? MC.t(s) : s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---- Overpass with fallback servers (the first that answers moves to the front) --------------
  const EPS = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
  // Servers are often busy: start the best-known one, then (every 4 s, or as soon as one fails)
  // the next, and take the first real JSON answer. Each request gives up after 30 s.
  OSM.overpass = async function (q, signal) {
    const t0 = Date.now();
    try { return await race(q, signal); } catch (e) {
      if (e.name === 'AbortError' || Date.now() - t0 > 8000) throw e;
      await new Promise((r) => setTimeout(r, 2500));
      if (signal && signal.aborted) throw new DOMException('aborted', 'AbortError');
      return race(q, signal);
    }
  };
  function race(q, signal) {
    return new Promise((resolve, reject) => {
      const order = EPS.slice(), ctrls = [];
      let started = 0, failed = 0, done = false, timer = null, last = new Error('Overpass');
      const finish = (fn, v) => { if (done) return; done = true; clearTimeout(timer); ctrls.forEach((c) => c.abort()); fn(v); };
      if (signal) signal.addEventListener('abort', () => finish(reject, new DOMException('aborted', 'AbortError')), { once: true });
      const next = () => {
        if (done || started >= order.length) return;
        const ep = order[started++], c = new AbortController(), kill = setTimeout(() => c.abort(), 30000);
        ctrls.push(c);
        clearTimeout(timer);
        timer = setTimeout(next, 4000);
        fetch(ep, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: c.signal })
          .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
          .then((d) => {
            if (!d || !Array.isArray(d.elements)) throw new Error('bad answer');
            if (d.remark && /error|timed out/i.test(d.remark) && !d.elements.length) throw new Error(d.remark);
            EPS.splice(EPS.indexOf(ep), 1); EPS.unshift(ep); // remember the server that answered
            finish(resolve, d);
          })
          .catch((e) => {
            clearTimeout(kill);
            if (done) return;
            last = e;
            if (++failed >= order.length) finish(reject, last);
            else next();
          });
      };
      next();
    });
  }

  // ---- geometry helpers ([lng, lat] like GeoJSON) ---------------------------------------------
  const ll = (c) => L.latLng(c[1], c[0]);
  const same = (a, b) => Math.abs(a[0] - b[0]) < 1e-7 && Math.abs(a[1] - b[1]) < 1e-7;
  // join line pieces that touch end-to-end into as few chains as possible
  OSM.mergeLines = function (lines) {
    const segs = lines.filter((l) => l.length > 1).map((l) => l.slice());
    let changed = true;
    while (changed) {
      changed = false;
      outer: for (let i = 0; i < segs.length; i++) {
        for (let j = 0; j < segs.length; j++) {
          if (i === j) continue;
          const a = segs[i], b = segs[j];
          let m = null;
          if (same(a[a.length - 1], b[0])) m = a.concat(b.slice(1));
          else if (same(a[a.length - 1], b[b.length - 1])) m = a.concat(b.slice(0, -1).reverse());
          else if (same(a[0], b[b.length - 1])) m = b.concat(a.slice(1));
          else if (same(a[0], b[0])) m = a.slice().reverse().concat(b.slice(1));
          if (m) { segs[i] = m; segs.splice(j, 1); changed = true; break outer; }
        }
      }
    }
    return segs.sort((p, q) => q.length - p.length);
  };
  const linesOf = (g) => (g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []);
  const polysOf = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []);
  function measure(g) {
    const ls = linesOf(g), ps = polysOf(g);
    if (ls.length) return { len: ls.reduce((s, l) => s + MC.G.lineLength(l.map(ll)), 0), parts: ls.length };
    if (ps.length) return { area: ps.reduce((s, p) => s + Math.abs(MC.G.area(p[0].slice(0, -1).map(ll))), 0), parts: ps.length };
    return {};
  }

  // what a result is, in words
  function kindOf(cls, type, g) {
    if (cls === 'waterway') return { k: 'wadi', label: 'وادٍ / مجرى سيل', color: '#4cc9f0' };
    if (cls === 'natural' && type === 'valley') return { k: 'wadi', label: 'وادٍ', color: '#4cc9f0' };
    if (cls === 'natural' && type === 'peak') return { k: 'mountain', label: 'قمة جبل', color: '#e0a458' };
    if (cls === 'natural' && type === 'ridge') return { k: 'mountain', label: 'سلسلة / حافة جبلية', color: '#e0a458' };
    if (cls === 'natural' && (type === 'bare_rock' || type === 'mountain_range' || type === 'hill')) return { k: 'mountain', label: 'جبل / كتلة صخرية', color: '#e0a458' };
    if (cls === 'natural') return { k: 'nature', label: 'معلم طبيعي', color: '#7bd389' };
    if (cls === 'boundary') return { k: 'area', label: 'حدود إدارية', color: '#ff5d73' };
    if (cls === 'place') return { k: g.type === 'Point' ? 'place' : 'area', label: 'مكان / حي', color: '#ffd166' };
    return { k: g.type === 'Point' ? 'place' : 'area', label: 'معلم', color: '#ffd166' };
  }

  // two pieces belong together when their boxes are within ~15 km of each other
  const near = (a, b) => !(b.getSouth() > a.getNorth() + 0.14 || b.getNorth() < a.getSouth() - 0.14 || b.getWest() > a.getEast() + 0.14 || b.getEast() < a.getWest() - 0.14);

  // ---- search (Nominatim with shapes); pieces of the same wadi come back as one result -------------
  OSM.search = async function (q, signal) {
    const u = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=12&polygon_geojson=1&polygon_threshold=0.00003&accept-language=ar,en&q=' + encodeURIComponent(q);
    const list = await (await fetch(u, { signal })).json();
    const out = [], byKey = new Map();
    list.forEach((it) => {
      const name = it.name || it.display_name.split(',')[0];
      const kind = kindOf(it.category, it.type, it.geojson);
      const line = /LineString/.test(it.geojson.type);
      const key = line ? name + '|' + it.category : null;
      const pb = line ? L.geoJSON(it.geojson).getBounds() : null;
      const g = key && (byKey.get(key) || []).find((x) => near(x._b, pb));
      if (g) {
        g.geojson.coordinates.push(...linesOf(it.geojson));
        g._b.extend(pb);
        g.pieces++;
        g.osm.push(it.osm_type + '/' + it.osm_id);
        return;
      }
      const item = {
        name, kind, display: it.display_name, lat: +it.lat, lon: +it.lon, cls: it.category, type: it.type,
        geojson: line ? { type: 'MultiLineString', coordinates: linesOf(it.geojson).slice() } : it.geojson,
        pieces: 1, osm: [it.osm_type + '/' + it.osm_id],
      };
      if (key) { Object.defineProperty(item, '_b', { value: L.latLngBounds(pb.getSouthWest(), pb.getNorthEast()), writable: true }); byKey.set(key, (byKey.get(key) || []).concat([item])); }
      out.push(item);
    });
    return out;
  };

  // ---- highlight + card --------------------------------------------------------------------------
  let hl = null, card = null, cur = null, completeAbort = null;
  function ensureUI() {
    if (card) return;
    card = document.createElement('div');
    card.className = 'osm-card glass';
    card.id = 'osmCard';
    card.hidden = true;
    document.body.appendChild(card);
    card.addEventListener('click', (e) => {
      if (e.target.closest('.oc-x')) OSM.clear();
      else if (e.target.closest('.oc-add')) OSM.add(cur);
      else if (e.target.closest('.oc-zoom')) zoom();
      else if (e.target.closest('.oc-full')) complete(cur);
    });
  }
  function draw(item) {
    const map = MC.map;
    if (hl) hl.remove();
    const col = item.kind.color;
    hl = L.geoJSON(item.geojson, {
      interactive: false,
      style: (f) => (/Polygon/.test(f.geometry.type)
        ? { color: col, weight: 3, fillColor: col, fillOpacity: 0.18, dashArray: item.kind.k === 'area' ? '8 6' : null }
        : { color: col, weight: 4.5, opacity: 0.95, lineCap: 'round' }),
      pointToLayer: (f, p) => L.circleMarker(p, { radius: 11, color: col, weight: 3, fillColor: col, fillOpacity: 0.35 }),
    }).addTo(map);
    // glow under lines so they read on any basemap
    if (/LineString/.test(item.geojson.type)) {
      L.geoJSON(item.geojson, { interactive: false, style: { color: '#03151a', weight: 9, opacity: 0.45, lineCap: 'round' } }).addTo(hl);
      hl.eachLayer((l) => l.options && l.options.weight === 4.5 && l.bringToFront && l.bringToFront());
    }
  }
  function zoom() {
    if (!hl) return;
    const b = hl.getBounds();
    // keep clear of the side panel (right), the card (top) and the loupe (bottom-left)
    const panel = document.body.classList.contains('panel-off') ? 0 : (document.getElementById('panel').offsetWidth || 0);
    if (b.isValid() && cur && cur.geojson.type !== 'Point') MC.map.flyToBounds(b, { paddingTopLeft: [40, 150], paddingBottomRight: [panel + 40, 60], maxZoom: 17, duration: 1.1 });
    else if (cur) MC.map.flyTo([cur.lat, cur.lon], Math.max(MC.map.getZoom(), 15), { duration: 1.1 });
  }
  function addLabel(item) {
    const g = item.geojson.type;
    if (g === 'Point') return 'معلم';
    if (/Polygon/.test(g)) return 'مساحة';
    return item.chains && item.chains.length > 1 ? 'مسارات (' + item.chains.length + ')' : 'مسار';
  }
  function render(status) {
    ensureUI();
    const it = cur, m = measure(it.geojson);
    if (/LineString/.test(it.geojson.type)) it.chains = OSM.mergeLines(linesOf(it.geojson));
    const meta = [];
    if (m.len) meta.push(t('الطول') + ' ≈ ' + t(MC.G.fmtLen(m.len)));
    if (m.area) meta.push(t('المساحة') + ' ≈ ' + t(MC.G.fmtArea(m.area)));
    if (it.chains) meta.push(it.chains.length === 1 ? t('خط متصل واحد') : it.chains.length + ' ' + t('أجزاء منفصلة'));
    meta.push('OpenStreetMap');
    card.innerHTML =
      '<div class="oc-head"><span class="oc-kind" style="--c:' + it.kind.color + '">' + esc(t(it.kind.label)) + '</span>' +
      '<b data-raw>' + esc(it.name) + '</b><button class="icon-btn oc-x" title="' + t('إغلاق') + '">×</button></div>' +
      '<div class="oc-meta">' + meta.map(esc).join(' · ') + '</div>' +
      (status ? '<div class="oc-status">' + status + '</div>' : '') +
      (it.kind.k === 'mountain' && it.geojson.type === 'Point'
        ? '<div class="oc-note">' + t('قواعد البيانات المفتوحة تسجّل هذا الجبل كنقطة قمّته فقط، بلا حدود مرسومة') + '</div>' : '') +
      '<div class="oc-row"><button class="btn primary oc-add">＋ ' + t('إضافة إلى المشروع') + ' <small>' + t(addLabel(it)) + '</small></button>' +
      (it.kind.k === 'wadi' && it.name && !it.full ? '<button class="btn ghost oc-full">' + t('الوادي كاملاً') + '</button>' : '') +
      '<button class="btn ghost oc-zoom">' + t('تقريب') + '</button></div>';
    card.hidden = false;
  }

  // show a result (from search or from the layer)
  OSM.show = function (item, opts = {}) {
    if (completeAbort) completeAbort.abort();
    cur = item;
    draw(item);
    render();
    if (opts.zoom !== false) zoom();
    if (item.kind.k === 'wadi' && item.name && !item.full && opts.complete !== false) complete(item);
  };
  OSM.clear = function () {
    if (completeAbort) completeAbort.abort();
    if (hl) { hl.remove(); hl = null; }
    if (card) card.hidden = true;
    cur = null;
  };

  // fetch every piece of the wadi with that name around what we already have (grows up to 3 times)
  const fullCache = new Map(); // wadis already completed this session
  const cacheKey = (item) => { const c = L.geoJSON(item.geojson).getBounds().getCenter(); return item.name + '|' + c.lat.toFixed(1) + ',' + c.lng.toFixed(1); };

  // Overpass: grow outward from what we have, ~15 km per round (max ~3° across, 6 rounds)
  async function viaOverpass(item, name, signal, onGrow) {
    const ids = new Set(), lines = [];
    let b = L.geoJSON(item.geojson).getBounds();
    for (let round = 0; round < 6; round++) {
      const P = 0.14, S = Math.max(b.getSouth() - P, b.getNorth() - 3), N = Math.min(b.getNorth() + P, b.getSouth() + 3);
      const W = Math.max(b.getWest() - P, b.getEast() - 3), E = Math.min(b.getEast() + P, b.getWest() + 3);
      const bb = [S, W, N, E].map((v) => v.toFixed(5)).join(',');
      const d = await OSM.overpass('[out:json][timeout:25];(way["waterway"]["name"="' + name + '"](' + bb + ');way["natural"="valley"]["name"="' + name + '"](' + bb + '););out geom;', signal);
      let added = 0;
      d.elements.forEach((e) => {
        if (ids.has(e.id) || !e.geometry) return;
        ids.add(e.id); added++;
        lines.push(e.geometry.map((p) => [p.lon, p.lat]));
      });
      if (!lines.length) break;
      const nb = L.geoJSON({ type: 'MultiLineString', coordinates: lines }).getBounds();
      if (!added || nb.equals(b)) break;
      b = nb;
      onGrow(lines);
    }
    return lines;
  }
  // Nominatim: every piece with that name inside a box around the wadi (up to 40)
  async function viaNominatim(item, signal) {
    const b = L.geoJSON(item.geojson).getBounds().pad(0.25), P = 0.2;
    const vb = [b.getWest() - P, b.getNorth() + P, b.getEast() + P, b.getSouth() - P].map((v) => v.toFixed(4)).join(',');
    const u = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=40&bounded=1&polygon_geojson=1&polygon_threshold=0.00003&viewbox=' + vb + '&q=' + encodeURIComponent(item.name);
    const list = await (await fetch(u, { signal })).json();
    const lines = [];
    list.forEach((it) => { if ((it.name || '') === item.name && /LineString/.test(it.geojson.type)) lines.push(...linesOf(it.geojson)); });
    return lines;
  }

  async function complete(item) {
    if (completeAbort) completeAbort.abort();
    completeAbort = new AbortController();
    const signal = completeAbort.signal;
    const key = cacheKey(item);
    if (fullCache.has(key)) {
      item.geojson = { type: 'MultiLineString', coordinates: fullCache.get(key) };
      item.pieces = item.geojson.coordinates.length; item.full = true;
      draw(item); render('✓ ' + t('اكتمل الوادي') + ' — ' + t('عدد القطع') + ': ' + item.pieces);
      return;
    }
    const busy = (n) => render('<i class="spin"></i>' + t('جارٍ جلب الوادي كاملاً من OpenStreetMap…') + (n ? ' (' + n + ')' : ''));
    busy();
    const name = item.name.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    // show whichever source brings more pieces, as soon as it does
    const better = (lines) => {
      if (signal.aborted || cur !== item || !lines || lines.length <= item.geojson.coordinates.length) return false;
      item.geojson = { type: 'MultiLineString', coordinates: lines.slice() };
      item.pieces = lines.length;
      draw(item);
      return true;
    };
    const nom = viaNominatim(item, signal).then((l) => { if (better(l)) busy(l.length); return l; }).catch(() => null);
    let over = null;
    try { over = await viaOverpass(item, name, signal, (l) => { if (better(l)) busy(l.length); }); } catch (e) { if (e.name === 'AbortError') return; }
    const nl = await nom;
    if (signal.aborted || cur !== item) return;
    if (over && over.length) better(over);
    else if (nl && nl.length) better(nl);
    const ok = (over && over.length) || (nl && nl.length);
    if (ok) {
      item.full = true;
      fullCache.set(key, item.geojson.coordinates);
      draw(item);
      render('✓ ' + t('اكتمل الوادي') + ' — ' + t('عدد القطع') + ': ' + item.pieces + (over && over.length ? '' : ' · ' + t('من البحث الموسّع (خوادم Overpass مشغولة)')));
      zoom();
    } else {
      render('<span class="bad">' + t('تعذّر جلب الوادي كاملاً (خوادم OpenStreetMap مشغولة) — يُعرض ما وُجد في البحث') + '</span> ' + t('اضغط «الوادي كاملاً» لإعادة المحاولة'));
    }
  }

  // ---- add to the project as a real feature ------------------------------------------------------
  function ensureCat(id) {
    const P = MC.Fx.project;
    if (id === 'wadi' && !P.categories.some((c) => c.id === 'wadi')) {
      const i = P.categories.findIndex((c) => c.id === 'other');
      P.categories.splice(i < 0 ? P.categories.length : i, 0, { id: 'wadi', name: 'وادٍ / مجرى سيل', color: '#4cc9f0', icon: '🏞️' });
    }
    return P.categories.some((c) => c.id === id) ? id : null;
  }
  OSM.add = function (item) {
    if (!item) return;
    const Fx = MC.Fx;
    const cat = ensureCat(item.kind.k === 'wadi' ? 'wadi' : item.kind.k === 'mountain' ? 'mountain' : item.kind.k === 'nature' ? 'nature' : item.kind.k === 'area' ? 'survey' : 'heritage');
    const props = (extra) => Object.assign(cat ? { cat } : {}, {
      name: item.name,
      desc: 'OpenStreetMap (' + item.osm.slice(0, 3).join('، ') + (item.osm.length > 3 ? '…' : '') + ')' + (item.display ? '\n' + item.display : ''),
      fields: [{ k: t('المصدر'), v: 'OpenStreetMap — ODbL' }, { k: t('النوع'), v: t(item.kind.label) }],
    }, extra || {});
    const g = item.geojson;
    let made = [];
    if (g.type === 'Point') made.push(Fx.add({ type: 'Point', coordinates: g.coordinates.slice() }, props()));
    else if (/Polygon/.test(g.type)) {
      const ps = polysOf(g).sort((a, b) => b[0].length - a[0].length);
      made.push(Fx.add({ type: 'Polygon', coordinates: [ps[0][0].slice()] }, props()));
    } else {
      const chains = item.chains || OSM.mergeLines(linesOf(g));
      if (chains.length === 1) made.push(Fx.add({ type: 'LineString', coordinates: chains[0] }, props()));
      else {
        const d = Fx.addFolder(item.name);
        chains.forEach((c, i) => made.push(Fx.add({ type: 'LineString', coordinates: c }, props({ name: item.name + ' (' + (i + 1) + ')', folder: d.id }))));
      }
    }
    MC.FxUI && MC.FxUI.setTab && MC.FxUI.setTab('features');
    if (made.length === 1) Fx.select(made[0].id);
    OSM.clear();
    MC.toast(made.length === 1 ? t('أُضيف إلى المشروع') + ': ' + item.name
      : t('أُضيف إلى المشروع') + ': ' + made.length + ' ' + t('أجزاء في مجلد') + ' «' + item.name + '»', 'ok', 4000);
  };

  // ---- layer: wadis, valleys, ridges and peaks in the current view ------------------------------
  let layer = null, loaded = null, loadAbort = null, chip = null, timer = null;
  const seen = new Set();
  function setChip(text) {
    if (!chip) { chip = document.createElement('div'); chip.className = 'osm-chip glass'; document.body.appendChild(chip); }
    chip.hidden = !text;
    chip.innerHTML = text || '';
  }
  function addElement(e) {
    if (seen.has(e.type + e.id)) return;
    seen.add(e.type + e.id);
    const tags = e.tags || {}, name = tags.name || '';
    if (e.type === 'node') {
      const m = L.circleMarker([e.lat, e.lon], { radius: 5, color: '#3b2a17', weight: 1.5, fillColor: '#e0a458', fillOpacity: 1 });
      if (name) m.bindTooltip('⛰ ' + esc(name) + (tags.ele ? ' · ' + esc(tags.ele) + ' م' : ''), { direction: 'top', className: 'osm-tip' });
      m.on('click', () => OSM.show({ name: name || t('قمة بلا اسم'), kind: kindOf('natural', 'peak'), lat: e.lat, lon: e.lon, geojson: { type: 'Point', coordinates: [e.lon, e.lat] }, pieces: 1, osm: ['node/' + e.id] }, { zoom: false }));
      m.addTo(layer);
      return;
    }
    if (!e.geometry) return;
    const coords = e.geometry.map((p) => [p.lat, p.lon]);
    const wadi = !!tags.waterway || tags.natural === 'valley';
    const style = wadi
      ? { color: '#4cc9f0', weight: name ? 3 : 1.6, opacity: name ? 0.95 : 0.7, dashArray: tags.natural === 'valley' ? '6 5' : null }
      : { color: '#e0a458', weight: 2.5, opacity: 0.9, dashArray: '2 5' };
    const l = L.polyline(coords, style);
    if (name) l.bindTooltip((wadi ? '〰 ' : '⛰ ') + esc(name), { sticky: true, className: 'osm-tip' });
    l.on('click', (ev) => {
      L.DomEvent.stopPropagation(ev);
      const kind = wadi ? kindOf('waterway', tags.waterway) : kindOf('natural', 'ridge');
      OSM.show({ name: name || t(wadi ? 'مجرى بلا اسم' : 'حافة بلا اسم'), kind, lat: ev.latlng.lat, lon: ev.latlng.lng,
        geojson: { type: 'MultiLineString', coordinates: [e.geometry.map((p) => [p.lon, p.lat])] }, pieces: 1, osm: ['way/' + e.id] }, { zoom: false, complete: !!name });
    });
    l.addTo(layer);
  }
  async function loadView() {
    const map = MC.map;
    if (!layer) return;
    const z = map.getZoom();
    if (z < 10) { setChip('〰 ' + t('قرّب الخريطة أكثر (z10 فما فوق) لعرض الأودية والجبال')); return; }
    const vb = map.getBounds();
    if (loaded && loaded.b.contains(vb) && loaded.z <= z) { setChip(loaded.msg); return; }
    const b = vb.pad(0.35);
    if (loadAbort) loadAbort.abort();
    loadAbort = new AbortController();
    const bb = [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()].map((v) => v.toFixed(4)).join(',');
    const named = z < 12 ? '["name"]' : '';
    setChip('<i class="spin"></i>' + t('جارٍ تحميل الأودية والجبال…'));
    try {
      const d = await OSM.overpass('[out:json][timeout:40];(way["waterway"~"^(river|stream|wadi|canal)$"]' + named + '(' + bb + ');way["natural"~"^(valley|ridge)$"]' + named + '(' + bb + ');node["natural"="peak"]' + named + '(' + bb + '););out geom;', loadAbort.signal);
      if (!layer) return;
      if (seen.size > 6000) { layer.clearLayers(); seen.clear(); }
      d.elements.forEach(addElement);
      const w = d.elements.filter((e) => e.type === 'way' && e.tags && (e.tags.waterway || e.tags.natural === 'valley')).length;
      const p = d.elements.filter((e) => e.type === 'node').length;
      const msg = '〰 ' + w + ' ' + t('مجرى ووادٍ') + ' · ⛰ ' + p + ' ' + t('قمة') + (z < 12 ? ' · ' + t('المسمّاة فقط؛ قرّب لعرض الكل') : '');
      loaded = { b, z: z < 12 ? z : 12, msg };
      setChip(msg);
    } catch (e) {
      if (e.name !== 'AbortError') setChip('<span class="bad">' + t('تعذّر تحميل الأودية — خوادم OpenStreetMap مشغولة، حرّك الخريطة للمحاولة مجدداً') + '</span>');
    }
  }
  OSM.setLayer = function (on) {
    const map = MC.map;
    if (on && !layer) {
      layer = L.featureGroup().addTo(map);
      map.on('moveend', onMove);
      loadView();
    } else if (!on && layer) {
      layer.remove(); layer = null; loaded = null; seen.clear();
      map.off('moveend', onMove);
      if (loadAbort) loadAbort.abort();
      setChip('');
    }
  };
  function onMove() { clearTimeout(timer); timer = setTimeout(loadView, 700); }

  MC.OSM = OSM;
})((window.MC = window.MC || {}));
