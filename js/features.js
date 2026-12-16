/* mapCreator — research layer: landmarks (points), paths (lines), areas (polygons) */
(function (MC) {
  'use strict';
  const G = MC.G, DB = MC.DB;

  const DEFAULT_CATS = [
    { id: 'heritage', name: 'موقع أثري', color: '#f4a259', icon: '🏛️' },
    { id: 'religious', name: 'معلم ديني', color: '#3df5c8', icon: '🕌' },
    { id: 'historic', name: 'مبنى تاريخي', color: '#e76f51', icon: '🏰' },
    { id: 'inscription', name: 'نقش / فن صخري', color: '#c77dff', icon: '🪨' },
    { id: 'water', name: 'بئر / مصدر ماء', color: '#2bb3ff', icon: '💧' },
    { id: 'nature', name: 'معلم طبيعي', color: '#7bd389', icon: '🌴' },
    { id: 'mountain', name: 'جبل / تضاريس', color: '#b08968', icon: '⛰️' },
    { id: 'wadi', name: 'وادٍ / مجرى سيل', color: '#4cc9f0', icon: '🏞️' },
    { id: 'route', name: 'طريق / درب', color: '#ffd166', icon: '🛤️' },
    { id: 'survey', name: 'منطقة دراسة', color: '#ff5d73', icon: '📐' },
    { id: 'other', name: 'أخرى', color: '#adb5bd', icon: '📍' },
  ];
  const TYPE = {
    Point: { key: 'point', label: 'معلم', plural: 'المعالم', glyph: '◉' },
    LineString: { key: 'line', label: 'مسار', plural: 'المسارات', glyph: '〰' },
    Polygon: { key: 'area', label: 'مساحة', plural: 'المساحات', glyph: '⬠' },
  };

  const Fx = {
    project: null, selectedId: null, tool: null, labels: true, hiddenCats: new Set(), coordFmt: 'dd',
    TYPE, DEFAULT_CATS,
    onChange: () => {}, onSelect: () => {}, onTool: () => {}, onMeasure: () => {},
  };
  let map, group, layers = new Map(), undo = [], redo = [], saveT = 0, rulerLayer = null;

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const ll = (c) => ({ lat: c[1], lng: c[0] });
  Fx.uid = uid;

  // ---- projects ------------------------------------------------------------
  function blankProject(name) {
    return { id: 'p.' + uid(), name: name || 'مشروع جديد', created: Date.now(), updated: Date.now(), categories: JSON.parse(JSON.stringify(DEFAULT_CATS)), folders: [], features: [] };
  }
  Fx.listProjects = async () => (await DB.all('projects')).map((p) => ({ id: p.id, name: p.name, updated: p.updated, n: p.features.length })).sort((a, b) => b.updated - a.updated);
  Fx.openProject = async function (id) {
    let p = id && (await DB.get('projects', id));
    if (!p) {
      const list = await Fx.listProjects();
      p = list.length ? await DB.get('projects', list[0].id) : null;
    }
    if (!p) { p = blankProject('مشروعي الأول'); await DB.put('projects', p.id, p); }
    p.folders = p.folders || [];
    Fx.project = p;
    Fx.activeFolder = null;
    undo = []; redo = [];
    Fx.selectedId = null;
    await DB.put('meta', 'current', p.id);
    Fx.render();
    Fx.onSelect(null);
    Fx.onChange('project');
    return p;
  };
  Fx.newProject = async function (name) {
    const p = blankProject(name);
    await DB.put('projects', p.id, p);
    return Fx.openProject(p.id);
  };
  Fx.importProject = async function (p) {
    p.id = 'p.' + uid();
    p.updated = Date.now();
    p.categories = p.categories && p.categories.length ? p.categories : JSON.parse(JSON.stringify(DEFAULT_CATS));
    await DB.put('projects', p.id, p);
    return Fx.openProject(p.id);
  };
  Fx.renameProject = function (name) { Fx.project.name = name; persist(); Fx.onChange('project'); };
  Fx.deleteProject = async function () {
    await DB.del('projects', Fx.project.id);
    return Fx.openProject(null);
  };
  function persist() {
    clearTimeout(saveT);
    const p = Fx.project;
    saveT = setTimeout(() => { p.updated = Date.now(); DB.put('projects', p.id, p); }, 250);
  }
  Fx.persist = persist;

  // ---- undo ----------------------------------------------------------------
  function snapshot() {
    undo.push(JSON.stringify({ f: Fx.project.features, c: Fx.project.categories, d: Fx.project.folders }));
    if (undo.length > 60) undo.shift();
    redo = [];
  }
  function restore(from, to) {
    if (!from.length) return false;
    to.push(JSON.stringify({ f: Fx.project.features, c: Fx.project.categories, d: Fx.project.folders }));
    const s = JSON.parse(from.pop());
    Fx.project.features = s.f;
    Fx.project.categories = s.c;
    Fx.project.folders = s.d || [];
    if (Fx.selectedId && !Fx.get(Fx.selectedId)) Fx.selectedId = null;
    Fx.render();
    persist();
    Fx.onSelect(Fx.selectedId ? Fx.get(Fx.selectedId) : null);
    Fx.onChange('undo');
    return true;
  }
  Fx.snapshot = snapshot;
  Fx.undo = () => restore(undo, redo);
  Fx.redo = () => restore(redo, undo);
  Fx.canUndo = () => undo.length > 0;
  Fx.canRedo = () => redo.length > 0;

  // ---- model ---------------------------------------------------------------
  Fx.get = (id) => Fx.project.features.find((f) => f.id === id);
  Fx.cat = (id) => Fx.project.categories.find((c) => c.id === id) || Fx.project.categories[Fx.project.categories.length - 1] || DEFAULT_CATS[9];
  Fx.color = (f) => f.properties.color || Fx.cat(f.properties.cat).color;

  Fx.add = function (geometry, props) {
    snapshot();
    const type = TYPE[geometry.type];
    const n = Fx.project.features.filter((f) => f.geometry.type === geometry.type).length + 1;
    const defCat = geometry.type === 'LineString' ? 'route' : geometry.type === 'Polygon' ? 'survey' : 'heritage';
    const f = {
      type: 'Feature', id: 'f.' + uid(), geometry,
      properties: Object.assign({ name: (MC.t ? MC.t(type.label) : type.label) + ' ' + n, folder: Fx.activeFolder && Fx.folder(Fx.activeFolder) ? Fx.activeFolder : null, cat: Fx.project.categories.some((c) => c.id === defCat) ? defCat : Fx.project.categories[0].id, desc: '', fields: [], photos: [], created: Date.now(), updated: Date.now() }, props || {}),
    };
    Fx.project.features.push(f);
    renderOne(f);
    persist();
    Fx.onChange('add', f);
    return f;
  };
  Fx.update = function (id, patch, opts = {}) {
    const f = Fx.get(id);
    if (!f) return;
    if (!opts.noUndo) snapshot();
    if (patch.geometry) f.geometry = patch.geometry;
    if (patch.properties) Object.assign(f.properties, patch.properties);
    f.properties.updated = Date.now();
    if (!opts.keepLayer) renderOne(f);
    else styleLayer(f);
    persist();
    Fx.onChange('update', f);
  };
  Fx.remove = function (id) {
    snapshot();
    Fx.project.features = Fx.project.features.filter((f) => f.id !== id);
    const l = layers.get(id);
    if (l) { group.removeLayer(l); layers.delete(id); }
    if (Fx.selectedId === id) { Fx.selectedId = null; Fx.onSelect(null); }
    persist();
    Fx.onChange('remove');
  };
  Fx.duplicate = function (id) {
    const f = Fx.get(id);
    const c = JSON.parse(JSON.stringify(f));
    // shift slightly east so the copy is visible
    const shift = (co) => (typeof co[0] === 'number' ? [co[0] + 0.0003, co[1]] : co.map(shift));
    c.geometry.coordinates = shift(c.geometry.coordinates);
    delete c.id;
    const n = Fx.add(c.geometry, Object.assign(c.properties, { name: c.properties.name + ' (نسخة)', photos: [] }));
    Fx.select(n.id);
  };
  Fx.addMany = function (features) {
    snapshot();
    features.forEach((f) => {
      f.id = 'f.' + uid();
      f.properties = Object.assign({ name: 'بدون اسم', cat: 'other', desc: '', fields: [], photos: [], created: Date.now(), updated: Date.now() }, f.properties || {});
      if (!Fx.project.categories.some((c) => c.id === f.properties.cat)) f.properties.cat = Fx.project.categories[Fx.project.categories.length - 1].id;
      if (f.properties.folderName) {
        const nm = String(f.properties.folderName).trim();
        let d = Fx.project.folders.find((x) => x.name === nm);
        if (!d) { d = { id: 'd.' + uid(), name: nm, visible: true, open: true }; Fx.project.folders.push(d); }
        f.properties.folder = d.id;
      }
      delete f.properties.folderName;
      if (f.properties.folder && !Fx.folder(f.properties.folder)) f.properties.folder = null;
      Fx.project.features.push(f);
    });
    Fx.render();
    persist();
    Fx.onChange('import');
  };
  Fx.setCategories = function (cats) {
    snapshot();
    Fx.project.categories = cats;
    Fx.render();
    persist();
    Fx.onChange('cats');
  };

  // ---- folders (layers) ----------------------------------------------------
  Fx.folder = (id) => (Fx.project.folders || []).find((d) => d.id === id);
  Fx.addFolder = function (name) {
    snapshot();
    const d = { id: 'd.' + uid(), name: name || 'مجلد جديد', visible: true, open: true };
    Fx.project.folders.push(d);
    persist();
    Fx.onChange('folders');
    return d;
  };
  Fx.updateFolder = function (id, patch, noUndo) {
    const d = Fx.folder(id);
    if (!d) return;
    if (!noUndo) snapshot();
    Object.assign(d, patch);
    if ('visible' in patch) Fx.render();
    persist();
    Fx.onChange('folders');
  };
  Fx.deleteFolder = function (id, withItems) {
    snapshot();
    Fx.project.folders = Fx.project.folders.filter((d) => d.id !== id);
    if (withItems) Fx.project.features = Fx.project.features.filter((f) => f.properties.folder !== id);
    else Fx.project.features.forEach((f) => { if (f.properties.folder === id) f.properties.folder = null; });
    if (Fx.activeFolder === id) Fx.activeFolder = null;
    if (Fx.selectedId && !Fx.get(Fx.selectedId)) { Fx.selectedId = null; Fx.onSelect(null); }
    Fx.render();
    persist();
    Fx.onChange('folders');
  };
  Fx.moveToFolder = function (ids, folderId) {
    snapshot();
    const set = new Set(ids);
    Fx.project.features.forEach((f) => { if (set.has(f.id)) f.properties.folder = folderId || null; });
    Fx.render();
    persist();
    Fx.onChange('folders');
  };

  // ---- measurements --------------------------------------------------------
  Fx.coords = function (f) {
    const g = f.geometry;
    if (g.type === 'Point') return [ll(g.coordinates)];
    if (g.type === 'LineString') return g.coordinates.map(ll);
    return g.coordinates[0].slice(0, -1).map(ll);
  };
  Fx.measure = function (f) {
    const c = Fx.coords(f), t = f.geometry.type;
    if (t === 'Point') return { kind: 'point', lat: c[0].lat, lng: c[0].lng };
    if (t === 'LineString') {
      return { kind: 'line', length: G.lineLength(c), vertices: c.length, bearing: c.length > 1 ? G.bearing(c[0], c[c.length - 1]) : 0, straight: c.length > 1 ? G.distance(c[0], c[c.length - 1]) : 0 };
    }
    const ce = G.centroid(c);
    return { kind: 'area', area: G.area(c), perimeter: G.perimeter(c), vertices: c.length, centroid: ce };
  };
  Fx.summary = function (f) {
    const m = Fx.measure(f);
    if (m.kind === 'point') return G.fmtCoord(m.lat, m.lng, Fx.coordFmt);
    if (m.kind === 'line') return G.fmtLen(m.length) + ' · ' + m.vertices + ' نقطة';
    return G.fmtArea(m.area) + ' · محيط ' + G.fmtLen(m.perimeter);
  };
  Fx.bounds = function (f) { return L.latLngBounds(Fx.coords(f).map((p) => [p.lat, p.lng])); };

  // ---- elevation (Open-Meteo, Copernicus DEM 90 m) -------------------------
  Fx.elevation = async function (pts) {
    const out = [];
    for (let i = 0; i < pts.length; i += 100) {
      const chunk = pts.slice(i, i + 100);
      const url = 'https://api.open-meteo.com/v1/elevation?latitude=' + chunk.map((p) => p.lat.toFixed(6)).join(',') + '&longitude=' + chunk.map((p) => p.lng.toFixed(6)).join(',');
      const r = await fetch(url);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      out.push(...j.elevation);
    }
    return out;
  };

  // ---- photos --------------------------------------------------------------
  Fx.addPhoto = async function (id, file) {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const cv = document.createElement('canvas');
    cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
    cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
    const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.85));
    const pid = 'ph.' + uid();
    await DB.put('photos', pid, blob);
    const f = Fx.get(id);
    Fx.update(id, { properties: { photos: (f.properties.photos || []).concat([pid]) } }, { keepLayer: true });
    return pid;
  };
  Fx.photoURL = async function (pid) {
    const b = await DB.get('photos', pid);
    return b ? URL.createObjectURL(b) : null;
  };

  // ---- map rendering -------------------------------------------------------
  Fx.init = function (m) {
    map = m;
    map.createPane('fxPane');
    map.getPane('fxPane').style.zIndex = 420;
    group = L.featureGroup().addTo(map);
    if (map.pm) {
      map.pm.setLang('ar-el', {
        tooltips: {
          placeMarker: 'انقر لوضع المعلم',
          firstVertex: 'انقر لوضع النقطة الأولى',
          continueLine: 'انقر لإضافة نقطة — انقر مرتين للإنهاء',
          finishLine: 'انقر على آخر نقطة أو انقر مرتين للإنهاء',
          finishPoly: 'انقر على النقطة الأولى لإغلاق المساحة',
        },
      }, 'en');
      map.on('pm:create', onCreate);
      map.on('pm:drawend', () => { if (Fx.tool) setTool(null, true); });
    }
    map.on('click', (e) => {
      if (e.originalEvent && e.originalEvent._fx) return;
      if (!Fx.tool && Fx.selectedId && !MC.S.drawing) Fx.select(null);
    });
  };

  function pinIcon(f, selected) {
    const c = Fx.cat(f.properties.cat), col = Fx.color(f);
    return L.divIcon({
      className: 'fx-pin' + (selected ? ' sel' : ''),
      html: '<div style="--c:' + col + '"><span>' + (c.icon || '📍') + '</span></div>',
      iconSize: [34, 42], iconAnchor: [17, 40], tooltipAnchor: [0, -38],
    });
  }
  function styleFor(f, selected) {
    const col = Fx.color(f);
    const line = f.geometry.type === 'LineString';
    return { color: col, weight: selected ? 5 : line ? 4 : 2.5, opacity: 0.95, fillColor: col, fillOpacity: selected ? 0.28 : 0.18, dashArray: f.properties.dashed ? '8 7' : null, pane: 'fxPane', className: 'fx-shape' + (selected ? ' sel' : '') };
  }
  function visible(f) {
    if (Fx.hiddenCats.has(f.properties.cat)) return false;
    const d = f.properties.folder && Fx.folder(f.properties.folder);
    return !(d && d.visible === false);
  }
  Fx.isVisible = visible;

  function makeLayer(f) {
    const sel = f.id === Fx.selectedId;
    const g = f.geometry;
    let l;
    if (g.type === 'Point') l = L.marker([g.coordinates[1], g.coordinates[0]], { icon: pinIcon(f, sel), pmIgnore: true, riseOnHover: true, pane: 'markerPane' });
    else if (g.type === 'LineString') l = L.polyline(g.coordinates.map((c) => [c[1], c[0]]), styleFor(f, sel));
    else l = L.polygon(g.coordinates[0].slice(0, -1).map((c) => [c[1], c[0]]), styleFor(f, sel));
    l.fxId = f.id;
    l.on('click', (e) => {
      if (Fx.tool) return;
      if (e.originalEvent) e.originalEvent._fx = true;
      L.DomEvent.stopPropagation(e);
      Fx.select(f.id);
    });
    bindTip(l, f);
    return l;
  }
  function bindTip(l, f) {
    l.unbindTooltip();
    const name = MC.util ? MC.util.escapeHtml(f.properties.name) : f.properties.name;
    l.bindTooltip(name, { permanent: Fx.labels, direction: f.geometry.type === 'Point' ? 'top' : 'center', className: 'fx-label', interactive: false, opacity: 1 });
  }
  function styleLayer(f) {
    const l = layers.get(f.id);
    if (!l) return;
    const sel = f.id === Fx.selectedId;
    if (l.setIcon) l.setIcon(pinIcon(f, sel));
    else l.setStyle(styleFor(f, sel));
    bindTip(l, f);
  }
  function renderOne(f) {
    const old = layers.get(f.id);
    if (old) { if (old.pm) old.pm.disable(); group.removeLayer(old); layers.delete(f.id); }
    if (!visible(f)) return;
    const l = makeLayer(f);
    layers.set(f.id, l);
    group.addLayer(l);
    if (f.id === Fx.selectedId) enableEdit(f, l);
  }
  Fx.render = function () {
    layers.forEach((l) => { if (l.pm) l.pm.disable(); });
    group.clearLayers();
    layers.clear();
    Fx.project.features.forEach(renderOne);
  };
  Fx.setLabels = function (on) { Fx.labels = on; Fx.project.features.forEach((f) => { const l = layers.get(f.id); if (l) bindTip(l, f); }); };
  Fx.toggleCat = function (id) {
    if (Fx.hiddenCats.has(id)) Fx.hiddenCats.delete(id); else Fx.hiddenCats.add(id);
    Fx.render();
    Fx.onChange('visibility');
  };

  // ---- selection & editing -------------------------------------------------
  function geomFromLayer(l, type) {
    if (type === 'Point') { const p = l.getLatLng(); return { type, coordinates: [+p.lng.toFixed(8), +p.lat.toFixed(8)] }; }
    if (type === 'LineString') return { type, coordinates: l.getLatLngs().map((p) => [+p.lng.toFixed(8), +p.lat.toFixed(8)]) };
    const ring = l.getLatLngs()[0].map((p) => [+p.lng.toFixed(8), +p.lat.toFixed(8)]);
    ring.push(ring[0]);
    return { type, coordinates: [ring] };
  }
  function enableEdit(f, l) {
    if (f.geometry.type === 'Point') {
      l.dragging && l.dragging.enable();
      l.off('dragend').on('dragend', () => Fx.update(f.id, { geometry: geomFromLayer(l, 'Point') }, { keepLayer: true }));
    } else if (l.pm) {
      l.pm.enable({ allowSelfIntersection: f.geometry.type !== 'Polygon', snappable: true, draggable: true });
      l.off('pm:edit').on('pm:edit', () => {
        Fx.update(f.id, { geometry: geomFromLayer(l, f.geometry.type) }, { keepLayer: true });
      });
    }
  }
  Fx.select = function (id, opts = {}) {
    const prev = Fx.selectedId;
    Fx.selectedId = id;
    if (prev && prev !== id) { const f = Fx.get(prev); if (f) renderOne(f); }
    if (id) {
      const f = Fx.get(id);
      if (!f) return;
      if (!visible(f)) {
        Fx.hiddenCats.delete(f.properties.cat);
        const d = f.properties.folder && Fx.folder(f.properties.folder);
        if (d) d.visible = true;
        Fx.render();
      }
      else renderOne(f);
      if (opts.fly) Fx.zoomTo(id);
    }
    Fx.onSelect(id ? Fx.get(id) : null);
  };
  Fx.zoomTo = function (id) {
    const f = Fx.get(id);
    if (!f) return;
    if (f.geometry.type === 'Point') map.flyTo([f.geometry.coordinates[1], f.geometry.coordinates[0]], Math.max(map.getZoom(), 17), { duration: 0.8 });
    else map.flyToBounds(Fx.bounds(f), { padding: [60, 60], paddingBottomRight: [380, 60], maxZoom: 19, duration: 0.8 });
  };

  // ---- drawing tools -------------------------------------------------------
  const DRAW = { point: 'Marker', line: 'Line', area: 'Polygon', ruler: 'Line' };
  function setTool(tool, fromEnd) {
    if (!map.pm) return;
    if (!fromEnd && map.pm.globalDrawModeEnabled()) map.pm.disableDraw();
    Fx.tool = tool;
    clearRuler();
    if (tool) {
      if (MC.S.drawing) MC.S.cancel();
      map.doubleClickZoom.disable();
      const ghost = { color: tool === 'ruler' ? '#ffd166' : '#3df5c8', weight: 3, dashArray: tool === 'ruler' ? '6 6' : null };
      map.pm.enableDraw(DRAW[tool], {
        snappable: true, snapDistance: 18, continueDrawing: false, finishOn: tool === 'point' ? null : 'dblclick',
        allowSelfIntersection: tool !== 'area', tooltips: true,
        markerStyle: { icon: L.divIcon({ className: 'fx-pin ghost', html: '<div style="--c:#3df5c8"><span>📍</span></div>', iconSize: [34, 42], iconAnchor: [17, 40] }) },
        templineStyle: ghost, hintlineStyle: Object.assign({}, ghost, { dashArray: '4 6', opacity: 0.8 }), pathOptions: ghost,
      });
    } else {
      setTimeout(() => map.doubleClickZoom.enable(), 300);
    }
    Fx.onTool(tool);
  }
  Fx.setTool = (t) => setTool(Fx.tool === t ? null : t);
  Fx.cancelTool = function () {
    if (Fx.tool || rulerLayer) { setTool(null); return true; }
    return false;
  };
  function clearRuler() { if (rulerLayer) { map.removeLayer(rulerLayer); rulerLayer = null; Fx.onMeasure(null); } }

  function onCreate(e) {
    const tool = Fx.tool;
    const layer = e.layer;
    if (tool === 'ruler') {
      const pts = layer.getLatLngs();
      map.removeLayer(layer);
      rulerLayer = L.layerGroup().addTo(map);
      L.polyline(pts, { color: '#ffd166', weight: 3, dashArray: '6 6', pmIgnore: true, interactive: false }).addTo(rulerLayer);
      let acc = 0;
      pts.forEach((p, i) => {
        if (i) acc += G.distance(pts[i - 1], p);
        L.circleMarker(p, { radius: 4, color: '#ffd166', fillColor: '#1a1200', fillOpacity: 1, weight: 2, pmIgnore: true, interactive: false }).addTo(rulerLayer);
        if (i) L.marker(p, { interactive: false, pmIgnore: true, icon: L.divIcon({ className: 'edge-label', html: '<span>' + G.fmtLen(acc) + '</span>', iconSize: null }) }).addTo(rulerLayer);
      });
      Fx.tool = null;
      Fx.onTool(null);
      Fx.onMeasure({ length: acc, pts: pts.length, bearing: G.bearing(pts[0], pts[pts.length - 1]) });
      setTimeout(() => map.doubleClickZoom.enable(), 300);
      return;
    }
    const type = e.shape === 'Marker' ? 'Point' : e.shape === 'Line' ? 'LineString' : 'Polygon';
    const geom = geomFromLayer(layer, type);
    map.removeLayer(layer);
    if (type === 'LineString' && geom.coordinates.length < 2) return;
    if (type === 'Polygon' && geom.coordinates[0].length < 4) return;
    const f = Fx.add(geom);
    Fx.select(f.id);
    Fx.onChange('created', f);
  }
  Fx.addPointAt = function (lat, lng, props) {
    const f = Fx.add({ type: 'Point', coordinates: [+lng.toFixed(8), +lat.toFixed(8)] }, props);
    Fx.select(f.id);
    return f;
  };

  // ---- draw onto an exported image -----------------------------------------
  // toPx(lat,lng) → {x,y} in output canvas; opts {labels, scale}
  Fx.drawOnCanvas = function (ctx, toPx, W, H, opts = {}) {
    const k = opts.scale || Math.max(1, Math.min(6, Math.max(W, H) / 1400));
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const feats = Fx.project.features.filter(visible);
    const order = { Polygon: 0, LineString: 1, Point: 2 };
    feats.sort((a, b) => order[a.geometry.type] - order[b.geometry.type]);
    const labels = [];
    for (const f of feats) {
      const col = Fx.color(f), pts = Fx.coords(f).map((p) => toPx(p.lat, p.lng));
      if (f.geometry.type === 'Point') {
        const p = pts[0];
        const tol = opts.pad ? 80 * k : 50;
        if (p.x < -tol || p.y < -tol || p.x > W + tol || p.y > H + tol) continue;
        const r = 13 * k;
        ctx.beginPath();
        ctx.arc(p.x, p.y - r * 1.3, r, Math.PI * 0.85, Math.PI * 2.15);
        ctx.lineTo(p.x, p.y);
        ctx.closePath();
        ctx.fillStyle = col; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.2 * k;
        ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 6 * k;
        ctx.fill(); ctx.shadowBlur = 0; ctx.stroke();
        ctx.font = Math.round(r * 1.1) + 'px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(Fx.cat(f.properties.cat).icon || '', p.x, p.y - r * 1.3);
        labels.push({ t: f.properties.name, x: p.x, y: p.y - r * 2.6 - 4 * k });
      } else {
        ctx.beginPath();
        pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        if (f.geometry.type === 'Polygon') {
          ctx.closePath();
          ctx.globalAlpha = 0.22; ctx.fillStyle = col; ctx.fill(); ctx.globalAlpha = 1;
        }
        ctx.setLineDash(f.properties.dashed ? [10 * k, 8 * k] : []);
        ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = (f.geometry.type === 'LineString' ? 6 : 4.5) * k; ctx.stroke();
        ctx.strokeStyle = col; ctx.lineWidth = (f.geometry.type === 'LineString' ? 3.6 : 2.6) * k; ctx.stroke();
        ctx.setLineDash([]);
        const c = f.geometry.type === 'Polygon' ? (() => { const ce = G.centroid(Fx.coords(f)); return toPx(ce.lat, ce.lng); })() : pts[Math.floor(pts.length / 2)];
        labels.push({ t: f.properties.name, x: c.x, y: c.y });
      }
    }
    if (opts.labels !== false) {
      ctx.font = '600 ' + Math.round(13 * k) + 'px "IBM Plex Sans Arabic", "Segoe UI", Tahoma, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl';
      labels.forEach((l) => {
        const tl = opts.pad ? 500 * k : 0;
        if (l.x < -tl || l.y < -tl || l.x > W + tl || l.y > H + tl) return;
        ctx.lineWidth = 4 * k; ctx.strokeStyle = 'rgba(5,10,18,.85)'; ctx.strokeText(l.t, l.x, l.y);
        ctx.fillStyle = '#fff'; ctx.fillText(l.t, l.x, l.y);
      });
    }
    ctx.restore();
  };

  Fx.boot = async function () {
    const cur = await DB.get('meta', 'current');
    return Fx.openProject(cur);
  };

  MC.Fx = Fx;
})((window.MC = window.MC || {}));
