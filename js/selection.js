/* mapCreator — 4-point selection tool on Leaflet (free quad / rectangle / square) */
(function (MC) {
  'use strict';
  const G = MC.G;
  const ZP = 22; // internal precision zoom for pixel maths
  const px = (ll) => G.project(ll.lat, ll.lng, ZP);
  const ll = (p) => { const u = G.unproject(p.x, p.y, ZP); return L.latLng(u.lat, u.lng); };

  const S = {
    mode: 'rect',       // tool used to draw next selection
    kind: null,         // kind of current selection: quad | rect | square
    pts: [],            // L.LatLng[]
    drawing: false,
    onChange: () => {},
    onHint: () => {},
  };

  let map, shade, poly, rubber, centerH, rotateH;
  let markers = [], labels = [];
  let rectStart = null;
  let cursor = null;

  S.init = function (m) {
    map = m;
    const world = [[-85, -540], [-85, 540], [85, 540], [85, -540]];
    shade = L.polygon([world], { stroke: false, fillColor: '#02060c', fillOpacity: 0.5, interactive: false, className: 'sel-shade', pmIgnore: true });
    poly = L.polygon([], { color: '#3df5c8', weight: 2, dashArray: '7 6', fillColor: '#3df5c8', fillOpacity: 0.05, interactive: false, className: 'sel-poly', pmIgnore: true }).addTo(map);
    rubber = L.polyline([], { color: '#ffd166', weight: 1.5, dashArray: '4 6', interactive: false, pmIgnore: true }).addTo(map);

    centerH = L.marker([0, 0], { draggable: true, icon: L.divIcon({ className: 'h-center', html: '<span></span>', iconSize: [30, 30] }), title: 'اسحب لتحريك التحديد', pmIgnore: true });
    rotateH = L.marker([0, 0], { draggable: true, icon: L.divIcon({ className: 'h-rotate', html: '<span></span>', iconSize: [26, 26] }), title: 'اسحب لتدوير التحديد', pmIgnore: true });
    bindMove(centerH);
    bindRotate(rotateH);

    map.on('click', onClick);
    map.on('mousedown', onDown);
    map.on('mousemove', onMove);
    map.on('mouseup', onUp);
    map.on('zoomend', () => S.redraw());
  };

  S.setMode = function (mode) {
    S.mode = mode;
    S.start();
  };

  S.start = function () {
    S.cancel(true);
    S.drawing = true;
    S.pts = [];
    S.kind = null;
    map.doubleClickZoom.disable();
    map.getContainer().classList.add('is-drawing');
    if (S.mode === 'quad') S.onHint('انقر على الخريطة لوضع النقطة 1 من 4 — يمكنك اختيار أي 4 نقاط بحرية');
    else S.onHint('اضغط واسحب على الخريطة لرسم ' + (S.mode === 'square' ? 'مربع' : 'مستطيل'));
    S.redraw();
  };

  S.cancel = function (silent) {
    const was = S.drawing;
    S.drawing = false;
    rectStart = null;
    map.dragging.enable();
    map.doubleClickZoom.enable();
    map.getContainer().classList.remove('is-drawing');
    rubber.setLatLngs([]);
    if (was && S.pts.length < 4) { S.pts = []; S.kind = null; }
    if (!silent) { S.redraw(); S.onChange(); S.onHint(''); }
  };

  S.clear = function () {
    S.cancel(true);
    S.pts = [];
    S.kind = null;
    S.redraw();
    S.onChange();
    S.onHint('اختر أداة ثم حدّد المنطقة على الخريطة');
  };

  S.set = function (latlngs, kind) {
    S.cancel(true);
    S.pts = latlngs.map((p) => L.latLng(p.lat ?? p[0], p.lng ?? p[1]));
    S.kind = kind || 'quad';
    normalize();
    S.redraw();
    S.onChange();
  };

  S.has = () => S.pts.length === 4 && !S.drawing;
  S.center = function () {
    if (!S.pts.length) return null;
    const p = S.pts.map(px);
    return ll({ x: p.reduce((a, q) => a + q.x, 0) / p.length, y: p.reduce((a, q) => a + q.y, 0) / p.length });
  };
  S.isAxisRect = function () {
    if (S.pts.length !== 4) return false;
    const p = S.pts.map(px), e = 2; // within 2px at z22
    return Math.abs(p[0].y - p[1].y) < e && Math.abs(p[2].y - p[3].y) < e && Math.abs(p[0].x - p[3].x) < e && Math.abs(p[1].x - p[2].x) < e;
  };

  function normalize() {
    if (S.pts.length !== 4) return;
    const o = G.orderQuad(S.pts.map((p) => Object.assign(px(p), { ll: p })));
    S.pts = o.map((q) => q.ll);
  }

  function rectFrom(a, b, square) {
    const A = px(a), B = px(b);
    if (square) {
      const dx = B.x - A.x, dy = B.y - A.y, s = Math.max(Math.abs(dx), Math.abs(dy));
      B.x = A.x + Math.sign(dx || 1) * s;
      B.y = A.y + Math.sign(dy || 1) * s;
    }
    return { A, B, corners: [A, { x: B.x, y: A.y }, B, { x: A.x, y: B.y }].map(ll) };
  }

  // ---- drawing events ------------------------------------------------------
  function onClick(e) {
    if (!S.drawing || S.mode !== 'quad') return;
    S.pts.push(e.latlng);
    if (S.pts.length === 4) finish();
    else {
      S.onHint('النقطة ' + (S.pts.length + 1) + ' من 4 — (Backspace للتراجع، Esc للإلغاء)');
      S.redraw();
      S.onChange();
    }
  }
  function onDown(e) {
    if (!S.drawing || S.mode === 'quad') return;
    if (e.originalEvent && e.originalEvent.button !== 0) return;
    rectStart = e.latlng;
    map.dragging.disable();
  }
  function onMove(e) {
    cursor = e.latlng;
    if (!S.drawing) return;
    if (S.mode === 'quad') {
      if (S.pts.length) {
        const line = S.pts.concat([cursor]);
        if (S.pts.length === 3) line.push(S.pts[0]);
        rubber.setLatLngs(line);
      }
    } else if (rectStart) {
      S.pts = rectFrom(rectStart, cursor, S.mode === 'square').corners;
      S.kind = S.mode;
      S.redraw(true);
      S.onChange();
    }
  }
  function onUp() {
    if (!S.drawing || !rectStart) return;
    map.dragging.enable();
    const A = px(rectStart), B = cursor ? px(cursor) : A;
    rectStart = null;
    if (Math.abs(A.x - B.x) < 40 && Math.abs(A.y - B.y) < 40) { S.pts = []; S.redraw(); return; }
    finish();
  }
  S.undoPoint = function () {
    if (S.drawing && S.mode === 'quad' && S.pts.length) {
      S.pts.pop();
      rubber.setLatLngs([]);
      S.onHint('النقطة ' + (S.pts.length + 1) + ' من 4');
      S.redraw();
      S.onChange();
    }
  };

  function finish() {
    S.kind = S.kind || S.mode;
    if (S.mode === 'quad') S.kind = 'quad';
    S.drawing = false;
    map.dragging.enable();
    map.doubleClickZoom.enable();
    map.getContainer().classList.remove('is-drawing');
    rubber.setLatLngs([]);
    normalize();
    S.redraw();
    S.onChange(true);
    S.onHint('تم التحديد ✓ — اسحب الزوايا للتعديل، أو المركز للتحريك، أو المقبض العلوي للتدوير');
  }

  // ---- handles -------------------------------------------------------------
  function vertexMarker(i) {
    const m = L.marker([0, 0], {
      draggable: true,
      icon: L.divIcon({ className: 'h-vertex', html: '<span>' + (i + 1) + '</span>', iconSize: [26, 26] }),
      title: 'اسحب لتعديل الزاوية',
      zIndexOffset: 1000,
      pmIgnore: true,
    });
    m.on('drag', (e) => {
      const D = e.target.getLatLng();
      if ((S.kind === 'rect' || S.kind === 'square') && S.pts.length === 4) {
        const fixed = S.pts[(i + 2) % 4];
        const r = rectFrom(fixed, D, S.kind === 'square');
        const c = r.corners; // [F, (D.x,F.y), D, (F.x,D.y)]
        S.pts[(i + 2) % 4] = c[0];
        S.pts[(i + 1) % 4] = c[1];
        S.pts[i] = c[2];
        S.pts[(i + 3) % 4] = c[3];
      } else S.pts[i] = D;
      S.redraw(true, i);
      S.onChange();
    });
    m.on('dragend', () => { normalize(); S.redraw(); S.onChange(true); });
    return m;
  }
  function bindMove(h) {
    let start, orig;
    h.on('dragstart', () => { start = px(h.getLatLng()); orig = S.pts.map(px); });
    h.on('drag', () => {
      const c = px(h.getLatLng()), dx = c.x - start.x, dy = c.y - start.y;
      S.pts = orig.map((p) => ll({ x: p.x + dx, y: p.y + dy }));
      S.redraw(true, 'center');
      S.onChange();
    });
    h.on('dragend', () => { S.redraw(); S.onChange(true); });
  }
  function bindRotate(h) {
    let c, orig, a0;
    h.on('dragstart', () => {
      orig = S.pts.map(px);
      c = { x: orig.reduce((a, p) => a + p.x, 0) / 4, y: orig.reduce((a, p) => a + p.y, 0) / 4 };
      const p = px(h.getLatLng());
      a0 = Math.atan2(p.y - c.y, p.x - c.x);
      map.getContainer().classList.add('is-rotating');
    });
    h.on('drag', () => {
      const p = px(h.getLatLng());
      const a = Math.atan2(p.y - c.y, p.x - c.x) - a0, co = Math.cos(a), si = Math.sin(a);
      S.pts = orig.map((q) => ll({ x: c.x + (q.x - c.x) * co - (q.y - c.y) * si, y: c.y + (q.x - c.x) * si + (q.y - c.y) * co }));
      S.kind = 'quad';
      S.redraw(true, 'rotate');
      S.onChange();
    });
    h.on('dragend', () => {
      map.getContainer().classList.remove('is-rotating');
      // keep vertex numbering stable: don't re-sort here (would jump), just refresh
      normalize();
      S.redraw();
      S.onChange(true);
    });
  }

  function rotateHandlePos() {
    // place above midpoint of edge 1→2 (top edge), pushed outward by 34 screen px
    const z = map.getZoom();
    const p = S.pts.map((q) => map.project(q, z));
    const c = { x: (p[0].x + p[1].x + p[2].x + p[3].x) / 4, y: (p[0].y + p[1].y + p[2].y + p[3].y) / 4 };
    const m = { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 };
    let dx = m.x - c.x, dy = m.y - c.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len; dy /= len;
    return map.unproject(L.point(m.x + dx * 34, m.y + dy * 34), z);
  }

  // ---- render --------------------------------------------------------------
  S.redraw = function (live, skip) {
    if (!map) return;
    const n = S.pts.length;
    poly.setLatLngs(n >= 2 ? S.pts : []);
    poly.setStyle({ dashArray: S.drawing ? '4 6' : '7 6' });

    // spotlight shade with hole
    const world = [[-85, -540], [-85, 540], [85, 540], [85, -540]];
    if (n === 4 && !S.drawing) {
      shade.setLatLngs([world, S.pts]);
      if (!map.hasLayer(shade)) shade.addTo(map);
    } else if (map.hasLayer(shade)) map.removeLayer(shade);

    // vertex markers
    while (markers.length < 4) markers.push(vertexMarker(markers.length));
    markers.forEach((m, i) => {
      if (i < n) {
        if (skip !== i) m.setLatLng(S.pts[i]);
        if (!map.hasLayer(m)) m.addTo(map);
      } else if (map.hasLayer(m)) map.removeLayer(m);
    });

    // edge labels
    labels.forEach((l) => map.removeLayer(l));
    labels = [];
    if (n >= 2) {
      const edges = n === 4 ? 4 : n - 1;
      for (let i = 0; i < edges; i++) {
        const a = S.pts[i], b = S.pts[(i + 1) % n];
        const mid = ll({ x: (px(a).x + px(b).x) / 2, y: (px(a).y + px(b).y) / 2 });
        labels.push(L.marker(mid, { interactive: false, pmIgnore: true, icon: L.divIcon({ className: 'edge-label', html: '<span>' + G.fmtLen(G.distance(a, b)) + '</span>', iconSize: null }) }).addTo(map));
      }
    }

    // centre + rotate handles
    if (n === 4 && !S.drawing) {
      if (skip !== 'center') centerH.setLatLng(S.center());
      if (skip !== 'rotate') rotateH.setLatLng(rotateHandlePos());
      if (!map.hasLayer(centerH)) centerH.addTo(map);
      if (!map.hasLayer(rotateH)) rotateH.addTo(map);
    } else {
      if (map.hasLayer(centerH)) map.removeLayer(centerH);
      if (map.hasLayer(rotateH)) map.removeLayer(rotateH);
    }
    void live;
  };

  S.toJSON = () => ({ kind: S.kind, pts: S.pts.map((p) => [+p.lat.toFixed(8), +p.lng.toFixed(8)]) });

  MC.S = S;
})((window.MC = window.MC || {}));
