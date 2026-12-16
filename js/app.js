/* mapCreator — application wiring */
var DEFAULT_JS = `// @name توهج الطرق
// img: ImageData  |  h: أدوات مساعدة  |  ctx: { zoom, gsd, preview }
// أعد img بعد تعديله (أو صورة جديدة). h.map(img, (r,g,b,a,x,y) => [r,g,b,a])
return h.map(img, (r, g, b) => {
  const y = h.lum(r, g, b);
  const gray = Math.abs(r - g) < 14 && Math.abs(g - b) < 16; // أسطح رمادية (طرق/أسفلت)
  return gray && y < 150
    ? [40, 220 + (y / 6), 255]        // تلوين الطرق بالسماوي
    : [y * 0.55, y * 0.55, y * 0.6];  // تعتيم الباقي
});`;

(function (MC) {
  'use strict';
  const { G, T, F, S, Lp, E } = MC;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const KEY = 'earthlens.v1';

  // ---- state ---------------------------------------------------------------
  const defaults = {
    providerId: 'Esri.WorldImagery', labels: false, native: 19, zoom: 19,
    crop: 'warp', fmt: 'png', quality: 92, incLabels: false, stamp: false, transparent: true, bg: '#ffffff',
    quick: {}, filter: { name: 'أصلي', steps: [] }, presetId: 'none', userPresets: [], userProviders: [],
    mapPreview: true, view: { lat: 21.4225, lng: 39.8262, z: 10 }, selection: null, mode: 'rect',
    tab: 'features', overlays: null, panelOff: false, loupeSize: 'large', waybackRel: null, drawFx: false, drawFxLabels: true, fxLabels: true, coordFmt: 'dd',
  };
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { saved = {}; }
  const st = (MC.state = Object.assign({}, defaults, saved));
  F.QUICK.forEach((q) => { if (st.quick[q.key] == null) st.quick[q.key] = q.def; });
  if (!Array.isArray(st.overlays)) st.overlays = st.labels ? ['places'] : []; // migrate the old on/off switch
  if (st.waybackRel) T.BUILTIN.find((p) => p.id === 'Esri.Wayback').rel = st.waybackRel;
  if (st.providerId === 'EOX.S2.2020') { st.providerId = 'EOX.S2'; st.s2Year = '2020'; } // older single-year entry
  T.setS2Year(st.s2Year || '2024');
  st.userProviders.forEach((p) => T.list.push(p));
  if (!T.list.some((p) => p.id === st.providerId)) st.providerId = defaults.providerId;

  let saveT;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      const c = map.getCenter();
      st.view = { lat: c.lat, lng: c.lng, z: map.getZoom() };
      st.bearing = map.getBearing ? Math.round(map.getBearing() * 10) / 10 : 0;
      st.selection = S.pts.length === 4 ? S.toJSON() : null;
      try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* quota */ }
    }, 300);
  }

  MC.pipeline = function () {
    const q = F.QUICK.filter((d) => Math.abs((st.quick[d.key] ?? d.def) - d.def) > 1e-6).map((d) => d.toStep(st.quick[d.key]));
    return q.concat(st.filter.steps || []);
  };

  // ---- toasts --------------------------------------------------------------
  MC.toast = function (msg, kind = 'ok', ms = 3200) {
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.textContent = msg;
    $('#toasts').appendChild(el);
    requestAnimationFrame(() => el.classList.add('in'));
    setTimeout(() => { el.classList.remove('in'); setTimeout(() => el.remove(), 300); }, ms);
  };

  // ---- map -----------------------------------------------------------------
  const canRotate = !!(L.Map.prototype.setBearing);
  const map = L.map('map', {
    zoomControl: false, maxZoom: 22, minZoom: 2, worldCopyJump: true, attributionControl: true,
    rotate: canRotate, bearing: canRotate ? st.bearing || 0 : 0, rotateControl: false, touchRotate: canRotate, shiftKeyRotate: canRotate,
  }).setView([21.4225, 39.8262], 10); // always open on Makkah al-Mukarramah, seen from afar
  L.control.zoom({ position: 'bottomright' }).addTo(map);
  map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
  MC.map = map;

  // ---- compass & map rotation --------------------------------------------------
  const norm = (a) => ((a % 360) + 540) % 360 - 180; // -180..180
  function showBearing() {
    const b = map.getBearing ? map.getBearing() : 0;
    $('#compassRose').style.transform = 'rotate(' + -b + 'deg)';
    $('#bearingVal').textContent = Math.round(norm(b)) + '°';
    $('#compass').classList.toggle('rotated', Math.abs(norm(b)) > 0.5);
  }
  let rotAnim = null;
  function rotateTo(target) {
    if (!canRotate) return;
    cancelAnimationFrame(rotAnim);
    const from = map.getBearing(), delta = norm(target - from), t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / 350), e = 1 - Math.pow(1 - k, 3);
      map.setBearing(from + delta * e);
      if (k < 1) rotAnim = requestAnimationFrame(step); else save();
    };
    rotAnim = requestAnimationFrame(step);
  }
  MC.rotateTo = rotateTo;
  if (canRotate) {
    map.on('rotate', showBearing);
    $('#rotL').addEventListener('click', () => rotateTo(map.getBearing() - 15));
    $('#rotR').addEventListener('click', () => rotateTo(map.getBearing() + 15));
    // drag the dial to rotate, click (no drag) to reset north
    const dial = $('#compassDial');
    let drag = null;
    const angleOf = (e) => { const r = dial.getBoundingClientRect(); return (Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2))) * 180) / Math.PI; };
    dial.addEventListener('pointerdown', (e) => { drag = { a: angleOf(e), b: map.getBearing(), moved: false }; dial.setPointerCapture(e.pointerId); e.preventDefault(); });
    dial.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const d = norm(angleOf(e) - drag.a);
      if (Math.abs(d) > 2) drag.moved = true;
      if (drag.moved) map.setBearing(drag.b - d);
    });
    dial.addEventListener('pointerup', () => { if (drag && !drag.moved) rotateTo(0); else save(); drag = null; });
    showBearing();
  } else $('#compass').hidden = true;

  let baseLayer = null;
  function setBase() {
    if (baseLayer) map.removeLayer(baseLayer);
    const p = T.find(st.providerId);
    baseLayer = T.leafletLayer(p, Math.min(st.native, p.maxNativeZoom + 4)).addTo(map);
    baseLayer.bringToBack();
    applyMapCss();
  }
  const ovLayers = {};
  function setLabels() {
    T.OVERLAYS.forEach((o) => {
      const on = st.overlays.includes(o.id);
      if (on && !ovLayers[o.id]) ovLayers[o.id] = T.leafletLayer(o).addTo(map);
      if (!on && ovLayers[o.id]) { map.removeLayer(ovLayers[o.id]); delete ovLayers[o.id]; }
    });
    $('#ovCount').textContent = st.overlays.length || '';
    $('#incLabels').closest('label').lastChild.textContent = st.overlays.length
      ? ' تضمين الطبقات الظاهرة (' + st.overlays.length + ') في الصورة'
      : ' تضمين الطبقات في الصورة (لا توجد طبقة ظاهرة)';
  }
  // the "Labels" menu: every overlay can be shown / hidden on its own
  function buildOverlayMenu() {
    $('#ovMenu').innerHTML = T.OVERLAYS.map((o) =>
      '<label><input type="checkbox" data-ov="' + o.id + '"' + (st.overlays.includes(o.id) ? ' checked' : '') + '><span>' + o.name + '<small>' + o.sub + '</small></span></label>').join('') +
      '<div class="ov-all"><button class="btn ghost" data-all="1">إظهار الكل</button><button class="btn ghost" data-all="0">إخفاء الكل</button></div>' +
      '<label class="ov-osm"><input type="checkbox" id="osmLayerChk"' + (st.osmLayer ? ' checked' : '') + '><span>الأودية والجبال (OpenStreetMap)<small>رسم مجاري الأودية والحواف والقمم في المنطقة الظاهرة؛ انقر أي وادٍ لعرضه كاملاً وإضافته</small></span></label>';
  }
  buildOverlayMenu();
  if (st.osmLayer) MC.OSM.setLayer(true);
  $('#ovBtn').addEventListener('click', (e) => { e.stopPropagation(); $('#ovMenu').classList.toggle('open'); });
  $('#ovMenu').addEventListener('click', (e) => e.stopPropagation());
  document.addEventListener('click', () => $('#ovMenu').classList.remove('open'));
  $('#ovMenu').addEventListener('change', (e) => {
    if (e.target.id === 'osmLayerChk') { st.osmLayer = e.target.checked; MC.OSM.setLayer(st.osmLayer); save(); return; }
    const id = e.target.dataset.ov;
    if (!id) return;
    st.overlays = st.overlays.filter((x) => x !== id).concat(e.target.checked ? [id] : []);
    st.overlays = T.OVERLAYS.map((o) => o.id).filter((x) => st.overlays.includes(x)); // keep draw order
    setLabels(); Lp.update(); updateResolution(); save();
  });
  $('#ovMenu').addEventListener('click', (e) => {
    const b = e.target.closest('[data-all]');
    if (!b) return;
    st.overlays = b.dataset.all === '1' ? T.OVERLAYS.map((o) => o.id) : [];
    buildOverlayMenu(); setLabels(); Lp.update(); updateResolution(); save();
  });

  // ---- Esri Wayback: pick the imagery date ----------------------------------
  const WB = T.BUILTIN.find((p) => p.id === 'Esri.Wayback');
  let wbLoaded = false;
  async function loadWayback() {
    if (wbLoaded) return;
    wbLoaded = true;
    const sel = $('#waybackSel');
    sel.innerHTML = '<option>…</option>';
    try {
      const cfg = await (await fetch('https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json')).json();
      const rel = Object.keys(cfg).map((k) => ({ k, d: (cfg[k].itemTitle.match(/\d{4}-\d{2}-\d{2}/) || [''])[0] }))
        .filter((r) => r.d).sort((a, b) => (a.d < b.d ? 1 : -1));
      sel.innerHTML = rel.map((r) => '<option value="' + r.k + '">' + r.d + '</option>').join('');
      if (!st.waybackRel || !cfg[st.waybackRel]) st.waybackRel = rel[0].k;
      sel.value = st.waybackRel;
      if (WB.rel !== st.waybackRel) { WB.rel = st.waybackRel; if (st.providerId === WB.id) { setBase(); Lp.update(); } }
    } catch (e) {
      wbLoaded = false;
      sel.innerHTML = '<option>' + WB.rel + '</option>';
      MC.toast('تعذّر تحميل قائمة تواريخ Wayback', 'err');
    }
  }
  $('#waybackSel').addEventListener('change', (e) => {
    st.waybackRel = WB.rel = e.target.value;
    setBase(); Lp.update(); save();
    MC.toast('صورة بتاريخ ' + e.target.selectedOptions[0].textContent);
  });
  function syncWayback() {
    const on = st.providerId === WB.id;
    $('#waybackSel').hidden = !on;
    if (on) loadWayback();
    $('#s2Sel').hidden = st.providerId !== 'EOX.S2';
  }
  // ---- Sentinel-2: pick the year --------------------------------------------
  (() => {
    const p = T.BUILTIN.find((q) => q.id === 'EOX.S2'), sel = $('#s2Sel');
    sel.innerHTML = p.years.map((y) => '<option value="' + y + '">' + y + (y === '2016' ? ' · CC BY' : '') + '</option>').join('');
    sel.value = p.year;
    sel.addEventListener('change', () => {
      st.s2Year = T.setS2Year(sel.value).year;
      setBase(); Lp.update(); save();
    });
  })();

  // ---- map-only mode: hide the side panel -------------------------------------
  function setPanel(off) {
    st.panelOff = off;
    document.body.classList.toggle('panel-off', off);
    $('#panelBtn').classList.toggle('on', off);
    $('#panelBtn').title = off ? 'إظهار اللوحة الجانبية (H)' : 'إخفاء اللوحة الجانبية (H)';
    $('#panelHandle').title = off ? 'إظهار اللوحة الجانبية (H)' : 'طي اللوحة الجانبية (H)';
    setTimeout(() => map.invalidateSize(), 50);
    save();
  }
  $('#panelBtn').addEventListener('click', () => setPanel(!st.panelOff));
  $('#panelHandle').addEventListener('click', () => setPanel(!st.panelOff));
  // keep the search truly centred: both side columns as wide as the wider group
  const sideRO = new ResizeObserver(() => {
    const bar = document.querySelector('.topbar');
    const w = Math.max($('.topbar .brand').offsetWidth, $('.topbar .top-actions').offsetWidth);
    bar.style.setProperty('--side', w + 'px');
    // not enough room to centre it: let the search take whatever space is left
    bar.classList.toggle('tight', bar.clientWidth - 2 * w - 24 < 300);
  });
  sideRO.observe(document.querySelector('.topbar'));
  sideRO.observe($('.topbar .brand'));
  sideRO.observe($('.topbar .top-actions'));
  // no slide animation on first paint
  document.body.classList.add('no-anim');
  setTimeout(() => document.body.classList.remove('no-anim'), 400);
  MC.togglePanel = () => setPanel(!st.panelOff);
  setPanel(!!st.panelOff);

  // ---- selection -----------------------------------------------------------
  S.init(map);
  S.onHint = (t) => { if (t) $('#hint').textContent = t; };
  S.onChange = (final) => {
    updateSelectionUI();
    updateResolution();
    Lp.update();
    if (final) save();
  };
  Lp.init(map);
  MC.Fx.init(map);

  // ---- UI: provider --------------------------------------------------------
  function fillProviders() {
    const sel = $('#providerSelect');
    sel.innerHTML = '';
    Object.keys(T.GROUPS).forEach((g) => {
      const items = T.list.filter((p) => (p.custom ? 'custom' : p.group || 'custom') === g);
      if (!items.length) return;
      const og = document.createElement('optgroup');
      og.label = T.GROUPS[g];
      items.forEach((p) => {
        const o = document.createElement('option');
        o.value = p.id;
        o.textContent = p.name + (p.custom ? ' ★' : '');
        og.appendChild(o);
      });
      sel.appendChild(og);
    });
    const add = document.createElement('option');
    add.value = '__add';
    add.textContent = '+ إضافة مزوّد (رابط / JSON / كود Leaflet)…';
    sel.appendChild(add);
    sel.value = st.providerId;
  }
  $('#providerSelect').addEventListener('change', (e) => {
    if (e.target.value === '__add') { e.target.value = st.providerId; openProviderDialog(); return; }
    st.providerId = e.target.value;
    const p = T.find(st.providerId);
    st.native = p.maxNativeZoom;
    $('#nativeSel').value = st.native;
    setBase();
    syncWayback();
    updateResolution();
    Lp.update();
    save();
  });

  function addProvider(p, silent) {
    T.list = T.list.filter((x) => x.id !== p.id);
    T.list.push(p);
    st.userProviders = st.userProviders.filter((x) => x.id !== p.id).concat([p]);
    st.providerId = p.id;
    st.native = p.maxNativeZoom;
    fillProviders();
    $('#nativeSel').value = st.native;
    setBase();
    updateResolution();
    Lp.update();
    save();
    if (!silent) MC.toast('أُضيف المزوّد: ' + p.name);
  }
  function parseProviderText(text, name) {
    text = text.trim();
    if (/L\.tileLayer/.test(text)) return T.parseLeafletSnippet(text);
    if (/^[\[{]/.test(text)) {
      const o = JSON.parse(text);
      return T.normalize(o.provider || o, name);
    }
    if (/^https?:\/\//.test(text)) return T.normalize({ url: text, name: name || new URL(text.replace(/\{[^}]+\}/g, '0')).hostname }, name);
    throw new Error('صيغة غير معروفة');
  }
  function openProviderDialog() {
    openModal('#providerModal');
    $('#providerText').focus();
  }
  $('#providerAddBtn').addEventListener('click', () => {
    try {
      const p = parseProviderText($('#providerText').value, $('#providerName').value.trim() || undefined);
      if ($('#providerName').value.trim()) p.name = $('#providerName').value.trim();
      addProvider(p);
      closeModal('#providerModal');
      $('#providerText').value = '';
    } catch (e) { MC.toast('تعذّر إضافة المزوّد: ' + e.message, 'err', 5000); }
  });

  // ---- UI: selection tools -------------------------------------------------
  function setModeButtons() {
    $$('#modeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.mode === st.mode));
  }
  $$('#modeSeg button').forEach((b) => b.addEventListener('click', () => {
    st.mode = b.dataset.mode;
    setModeButtons();
    S.setMode(st.mode);
    save();
  }));
  $('#fromViewBtn').addEventListener('click', selectFromView);
  $('#zoomToSelBtn').addEventListener('click', zoomToSel);
  $('#clearSelBtn').addEventListener('click', () => { S.clear(); save(); });

  function visibleRect() {
    const mr = map.getContainer().getBoundingClientRect();
    const pr = $('#panel').getBoundingClientRect();
    const tb = $('.topbar').getBoundingClientRect();
    return { x0: mr.left + 20, x1: Math.min(mr.right, pr.left) - 20, y0: tb.bottom + 20, y1: mr.bottom - 60 };
  }
  function selectFromView() {
    const r = visibleRect();
    const w = r.x1 - r.x0, h = r.y1 - r.y0;
    const ix = w * 0.18, iy = h * 0.18;
    const pts = [[r.x0 + ix, r.y0 + iy], [r.x1 - ix, r.y0 + iy], [r.x1 - ix, r.y1 - iy], [r.x0 + ix, r.y1 - iy]]
      .map(([x, y]) => map.containerPointToLatLng([x, y]));
    S.set(pts, 'rect');
    S.onHint('تم التحديد من العرض الحالي ✓');
    save();
  }
  function zoomToSel() {
    if (!S.pts.length) return;
    const r = visibleRect(), mr = map.getContainer().getBoundingClientRect();
    map.flyToBounds(L.latLngBounds(S.pts), {
      paddingTopLeft: [r.x0 - mr.left + 30, r.y0 - mr.top + 30],
      paddingBottomRight: [mr.right - r.x1 + 30, mr.bottom - r.y1 + 30],
      duration: 0.8,
    });
  }

  function updateSelectionUI() {
    const list = $('#pointsList');
    const n = S.pts.length;
    if (!n) {
      list.innerHTML = '<div class="empty">لا يوجد تحديد بعد</div>';
      $('#selStats').innerHTML = '';
      return;
    }
    list.innerHTML = S.pts.map((p, i) =>
      '<div class="pt"><i>' + (i + 1) + '</i><input dir="ltr" data-i="' + i + '" value="' + p.lat.toFixed(6) + ', ' + p.lng.toFixed(6) + '" spellcheck="false"><button class="mini" data-copy="' + i + '" title="نسخ">⧉</button></div>').join('');
    if (n === 4) {
      const kindName = { quad: 'شكل حر', rect: 'مستطيل', square: 'مربع' }[S.kind] || '';
      $('#selStats').innerHTML =
        '<div><span>النوع</span><b>' + kindName + '</b></div>' +
        '<div><span>المساحة</span><b>' + G.fmtArea(G.area(S.pts)) + '</b></div>' +
        '<div><span>المحيط</span><b>' + G.fmtLen(G.perimeter(S.pts)) + '</b></div>';
    } else $('#selStats').innerHTML = '';
  }
  $('#pointsList').addEventListener('change', (e) => {
    const i = +e.target.dataset.i;
    const m = e.target.value.match(/(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)/);
    if (!m || S.pts.length !== 4) { updateSelectionUI(); return; }
    const pts = S.pts.slice();
    pts[i] = L.latLng(+m[1], +m[2]);
    S.set(pts, 'quad');
    save();
  });
  $('#pointsList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-copy]');
    if (!b) return;
    const p = S.pts[+b.dataset.copy];
    navigator.clipboard.writeText(p.lat.toFixed(7) + ', ' + p.lng.toFixed(7)).then(() => MC.toast('نُسخت الإحداثيات'));
  });

  // ---- UI: resolution ------------------------------------------------------
  function fillNative() {
    const sel = $('#nativeSel');
    sel.innerHTML = '';
    for (let z = 15; z <= 23; z++) { const o = document.createElement('option'); o.value = z; o.textContent = 'z' + z; sel.appendChild(o); }
    sel.value = st.native;
  }
  $('#nativeSel').addEventListener('change', (e) => { st.native = +e.target.value; setBase(); updateResolution(); Lp.update(); save(); });

  function buildLadder() {
    const el = $('#ladder');
    el.innerHTML = '';
    for (let z = 12; z <= 22; z++) {
      const b = document.createElement('button');
      b.dataset.z = z;
      b.innerHTML = '<b dir="ltr">z' + z + '</b><small></small><i></i>';
      b.addEventListener('click', () => setZoom(z));
      el.appendChild(b);
    }
  }
  function setZoom(z) {
    st.zoom = Math.max(12, Math.min(22, z));
    updateResolution();
    Lp.update();
    save();
  }
  function updateResolution() {
    const c = S.center() || map.getCenter();
    const prov = T.find(st.providerId);
    const native = Math.min(st.native, prov.maxNativeZoom + 4);
    const has = S.pts.length === 4;
    $$('#ladder button').forEach((b) => {
      const z = +b.dataset.z;
      b.classList.toggle('on', z === st.zoom);
      b.classList.toggle('up', z > native);
      b.querySelector('small').textContent = G.fmtGsd(G.gsd(c.lat, z));
      let state = '';
      if (has) {
        const p = E.plan(S.pts, z, st);
        state = p.huge ? 'huge' : p.big ? 'big' : '';
        b.title = G.fmtPx(p.outW, p.outH) + ' بكسل';
      }
      b.querySelector('i').className = state;
    });
    $('#zVal').textContent = 'z' + st.zoom;
    const rs = $('#resStats');
    const gsd = G.gsd(c.lat, st.zoom);
    let html = '<div><span>الدقة الأرضية</span><b>' + G.fmtGsd(gsd) + ' / بكسل</b></div>';
    if (st.zoom > native) html += '<div class="warn"><span>تنبيه</span><b>أعلى من الدقة الأصلية (z' + native + ') — سيُكبَّر رقمياً ×' + Math.pow(2, st.zoom - native) + '</b></div>';
    if (has) {
      const p = E.plan(S.pts, st.zoom, st);
      html += '<div><span>أبعاد الصورة</span><b dir="ltr">' + G.fmtPx(p.outW, p.outH) + ' px</b></div>';
      html += '<div><span>ميغابكسل</span><b dir="ltr">' + G.nf((p.outW * p.outH) / 1e6, 1) + ' MP</b></div>';
      html += '<div><span>البلاطات</span><b>' + G.nf(p.tiles) + '</b></div>';
      html += '<div><span>الحجم التقريبي</span><b>~' + G.fmtBytes(E.estimateBytes(p.outW, p.outH, st.fmt, st.quality)) + '</b></div>';
      if (p.huge) html += '<div class="err"><span>الحد</span><b>أكبر من 12 غيغابكسل — اختر تكبيراً أقل</b></div>';
      else if (p.big) html += '<div class="info"><span>وضع كبير</span><b>ستُقسَّم تلقائياً إلى كتل وتُكتب على القرص مباشرة — بلا حد للمتصفح</b></div>';
      $('#exportBtn').disabled = p.huge;
      $('#exportBtn').classList.toggle('bigmode', p.big && !p.huge);
      $('#exportBtn').querySelector('span').textContent = p.big ? 'استخراج كبير (مقسّم)' : 'استخراج الصورة';
      $('#exportBtn').querySelector('small').textContent = G.fmtPx(p.outW, p.outH) + ' · ' + st.fmt.toUpperCase();
    } else {
      $('#exportBtn').disabled = true;
      $('#exportBtn').querySelector('small').textContent = 'حدّد منطقة أولاً';
    }
    rs.innerHTML = html;
  }

  // ---- UI: filters ---------------------------------------------------------
  function allPresets() { return F.PRESETS.concat(st.userPresets); }
  function buildPresets() {
    const el = $('#presetGrid');
    el.innerHTML = '';
    allPresets().forEach((p) => {
      const b = document.createElement('button');
      b.className = 'preset' + (st.presetId === p.id ? ' on' : '');
      b.dataset.id = p.id;
      b.innerHTML = '<canvas width="72" height="54"></canvas><span>' + escapeHtml(p.name) + '</span>' + (p.user ? '<em data-del="' + p.id + '" title="حذف">×</em>' : '');
      b.addEventListener('click', (e) => {
        if (e.target.dataset.del) { removePreset(e.target.dataset.del); return; }
        choosePreset(p);
      });
      el.appendChild(b);
    });
    thumbsDirty = true;
    drawThumbs();
  }
  function choosePreset(p) {
    st.presetId = p.id;
    st.filter = { name: p.name, steps: JSON.parse(JSON.stringify(p.steps)) };
    $$('#presetGrid .preset').forEach((b) => b.classList.toggle('on', b.dataset.id === p.id));
    filterChanged();
  }
  function removePreset(id) {
    st.userPresets = st.userPresets.filter((p) => p.id !== id);
    if (st.presetId === id) { st.presetId = 'none'; st.filter = { name: 'أصلي', steps: [] }; filterChanged(); }
    buildPresets();
    save();
  }
  function addUserPreset(name, steps) {
    const p = { id: 'u.' + Date.now().toString(36), name, steps, user: true };
    st.userPresets.push(p);
    buildPresets();
    choosePreset(p);
    MC.toast('أُضيف الفلتر: ' + name);
  }
  function filterChanged() {
    $('#filterJson').value = JSON.stringify(st.filter, null, 2);
    applyMapCss();
    Lp.update();
    save();
  }
  function applyMapCss() {
    const pane = map.getPane('tilePane');
    const r = F.toCss(MC.pipeline(), { cssScale: Math.pow(2, st.zoom - map.getZoom()) });
    pane.style.filter = st.mapPreview ? r.css : '';
    const b = $('#approxBadge');
    b.hidden = !(st.mapPreview && MC.pipeline().length && !r.exact);
  }
  map.on('zoomend', applyMapCss);

  // thumbnails from the loupe's raw pixels
  let thumbsDirty = true, thumbT = 0;
  Lp.onRaw = () => { thumbsDirty = true; clearTimeout(thumbT); thumbT = setTimeout(drawThumbs, 350); };
  function drawThumbs() {
    if (!thumbsDirty || !Lp.raw) return;
    thumbsDirty = false;
    const raw = Lp.raw.img;
    const tmp = document.createElement('canvas');
    tmp.width = raw.width; tmp.height = raw.height;
    tmp.getContext('2d').putImageData(raw, 0, 0);
    const presets = allPresets();
    $$('#presetGrid .preset').forEach((b) => {
      const p = presets.find((x) => x.id === b.dataset.id);
      if (!p) return;
      const cv = b.querySelector('canvas'), c = cv.getContext('2d', { willReadFrequently: true });
      const s = Math.max(cv.width / raw.width, cv.height / raw.height);
      const w = raw.width * s, h = raw.height * s;
      c.drawImage(tmp, (cv.width - w) / 2, (cv.height - h) / 2, w, h);
      if (p.steps.length) {
        try { c.putImageData(F.apply(c.getImageData(0, 0, cv.width, cv.height), p.steps, { preview: true, ox: 0, oy: 0 }), 0, 0); } catch (e) { /* ignore */ }
      }
    });
  }

  function buildQuick() {
    const el = $('#quickSliders');
    el.innerHTML = '';
    F.QUICK.forEach((q) => {
      const row = document.createElement('label');
      row.className = 'slider';
      row.innerHTML = '<span>' + q.label + '</span><input type="range" min="' + q.min + '" max="' + q.max + '" step="' + q.step + '"><b dir="ltr"></b>';
      const inp = row.querySelector('input'), out = row.querySelector('b');
      inp.value = st.quick[q.key];
      out.textContent = (+inp.value).toFixed(2);
      inp.addEventListener('input', () => { st.quick[q.key] = +inp.value; out.textContent = (+inp.value).toFixed(2); applyMapCss(); Lp.update(); save(); });
      inp.addEventListener('dblclick', () => { inp.value = q.def; inp.dispatchEvent(new Event('input')); });
      el.appendChild(row);
    });
  }
  $('#resetQuick').addEventListener('click', () => {
    F.QUICK.forEach((q) => (st.quick[q.key] = q.def));
    buildQuick(); applyMapCss(); Lp.update(); save();
  });

  $('#applyJsonBtn').addEventListener('click', () => {
    try {
      const o = JSON.parse($('#filterJson').value);
      const steps = F.validate(Array.isArray(o) ? o : o.steps);
      st.filter = { name: (o && o.name) || 'مخصص', steps };
      st.presetId = 'custom';
      $$('#presetGrid .preset').forEach((b) => b.classList.remove('on'));
      filterChanged();
      MC.toast('طُبّق الفلتر');
    } catch (e) { MC.toast('JSON غير صالح: ' + e.message, 'err', 5000); }
  });
  $('#savePresetBtn').addEventListener('click', () => {
    try {
      const o = JSON.parse($('#filterJson').value);
      const steps = F.validate(Array.isArray(o) ? o : o.steps);
      const name = prompt('اسم الفلتر:', (o && o.name) || 'فلتري') || 'فلتري';
      addUserPreset(name, steps);
    } catch (e) { MC.toast('JSON غير صالح: ' + e.message, 'err', 5000); }
  });
  $('#downloadFilterBtn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(st.filter, null, 2)], { type: 'application/json' });
    download(blob, slug(st.filter.name || 'filter') + '.filter.json');
  });
  $('#addJsBtn').addEventListener('click', () => {
    const code = $('#filterJs').value;
    try {
      F.compile(code);
      const name = F.nameFromJs(code);
      st.filter = { name: st.filter.name, steps: (st.filter.steps || []).concat([{ type: 'js', name, code }]) };
      st.presetId = 'custom';
      $$('#presetGrid .preset').forEach((b) => b.classList.remove('on'));
      filterChanged();
      MC.toast('أُضيفت خطوة JavaScript: ' + name);
    } catch (e) { MC.toast('خطأ في الكود: ' + e.message, 'err', 5000); }
  });
  $('#saveJsBtn').addEventListener('click', () => {
    const code = $('#filterJs').value;
    try { F.compile(code); addUserPreset(F.nameFromJs(code), [{ type: 'js', name: F.nameFromJs(code), code }]); }
    catch (e) { MC.toast('خطأ في الكود: ' + e.message, 'err', 5000); }
  });
  $('#mapPreviewToggle').checked = st.mapPreview;
  $('#mapPreviewToggle').addEventListener('change', (e) => { st.mapPreview = e.target.checked; applyMapCss(); save(); });

  // ---- imports (.json / .js) ----------------------------------------------
  $('#importBtn').addEventListener('click', () => $('#fileInput').click());
  $('#fileInput').setAttribute('accept', '.json,.js,.geojson,.kml,.gpx,.csv');
  $('#fileInput').addEventListener('change', (e) => { [...e.target.files].forEach(importFile); e.target.value = ''; });

  async function importFile(file) {
    try {
      const text = await file.text();
      const base = file.name.replace(/\.(filter\.)?(json|js)$/i, '');
      if (/\.(kml|gpx|csv|tsv|geojson)$/i.test(file.name)) { MC.FxUI.importFile(file); return; }
      if (/\.js$/i.test(file.name)) {
        if (/L\.tileLayer/.test(text)) { addProvider(T.parseLeafletSnippet(text)); return; }
        F.compile(text);
        addUserPreset(F.nameFromJs(text, base), [{ type: 'js', name: F.nameFromJs(text, base), code: text }]);
        return;
      }
      const o = JSON.parse(text);
      if (MC.FxUI.importJson(o, file.name)) return;
      importJson(o, base);
    } catch (e) { MC.toast('تعذّر استيراد ' + file.name + ': ' + e.message, 'err', 6000); }
  }
  function importJson(o, base) {
    if (Array.isArray(o)) {
      if (o.length && o[0].url) { o.forEach((p) => addProvider(T.normalize(p, base), true)); MC.toast('أُضيفت ' + o.length + ' مزوّدات'); return; }
      addUserPreset(base, F.validate(o)); return;
    }
    if (o.providers || o.filters) {
      (o.providers || []).forEach((p) => addProvider(T.normalize(p, base), true));
      (o.filters || []).forEach((f) => addUserPreset(f.name || base, F.validate(f.steps)));
      MC.toast('اكتمل الاستيراد');
      return;
    }
    if (o.url) { addProvider(T.normalize(o, base)); return; }
    if (o.steps) { addUserPreset(o.name || base, F.validate(o.steps)); return; }
    if (o.selection && o.selection.pts) { S.set(o.selection.pts.map((p) => L.latLng(p[0], p[1])), o.selection.kind); zoomToSel(); return; }
    if (o.type === 'FeatureCollection' || o.type === 'Feature' || o.type === 'Polygon') {
      const geom = o.type === 'FeatureCollection' ? o.features[0].geometry : o.type === 'Feature' ? o.geometry : o;
      const ring = geom.coordinates[0].slice(0, 4).map((c) => L.latLng(c[1], c[0]));
      if (ring.length === 4) { S.set(ring, 'quad'); zoomToSel(); MC.toast('استُورد التحديد من GeoJSON'); return; }
    }
    throw new Error('لم يُتعرّف على محتوى الملف (فلتر / مزوّد / GeoJSON)');
  }

  // drag & drop
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => { if (e.dataTransfer.types.includes('Files')) { dragDepth++; $('#dropzone').classList.add('on'); } });
  window.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('#dropzone').classList.remove('on'); } });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    $('#dropzone').classList.remove('on');
    [...e.dataTransfer.files].forEach(importFile);
  });

  // ---- UI: export options --------------------------------------------------
  function segBind(sel, key, cb) {
    $$(sel + ' button').forEach((b) => {
      b.classList.toggle('on', b.dataset.v === st[key]);
      b.addEventListener('click', () => {
        st[key] = b.dataset.v;
        $$(sel + ' button').forEach((x) => x.classList.toggle('on', x === b));
        cb && cb();
        updateResolution();
        save();
      });
    });
  }
  segBind('#cropSeg', 'crop', syncExportOpts);
  segBind('#fmtSeg', 'fmt', syncExportOpts);
  function syncExportOpts() {
    $('#qualityRow').hidden = st.fmt === 'png';
    $('#transparentRow').hidden = !(st.crop === 'mask' && st.fmt === 'png');
    $('#bgRow').hidden = !(st.crop === 'mask' && !(st.fmt === 'png' && st.transparent));
    const tips = {
      warp: 'يحوّل الشكل الرباعي الحر إلى صورة مستطيلة مستقيمة (تصحيح منظور)',
      mask: 'يقص الصورة على حدود الشكل تماماً — الخارج شفاف أو بلون خلفية',
      bbox: 'يأخذ المستطيل المحيط بالشكل كاملاً دون قص',
    };
    $('#cropTip').textContent = tips[st.crop];
  }
  $('#qRange').value = st.quality;
  $('#qVal').textContent = st.quality;
  $('#qRange').addEventListener('input', (e) => { st.quality = +e.target.value; $('#qVal').textContent = st.quality; updateResolution(); save(); });
  [['#incLabels', 'incLabels'], ['#stampAttr', 'stamp'], ['#transparentChk', 'transparent']].forEach(([id, k]) => {
    $(id).checked = !!st[k];
    $(id).addEventListener('change', (e) => { st[k] = e.target.checked; syncExportOpts(); updateResolution(); save(); });
  });
  $('#bgColor').value = st.bg;
  $('#bgColor').addEventListener('input', (e) => { st.bg = e.target.value; save(); });

  // ---- export flow ---------------------------------------------------------
  let abort = null, result = null;
  $('#exportBtn').addEventListener('click', runExport);
  async function runExport() {
    if (S.pts.length !== 4) { MC.toast('حدّد منطقة أولاً', 'err'); return; }
    if (E.plan(S.pts, st.zoom, st).big) { MC.BigUI.open(); return; }
    openModal('#exportModal');
    const m = $('#exportModal');
    m.classList.add('busy');
    m.classList.remove('done');
    $('#progFill').style.width = '0%';
    $('#progText').textContent = 'جارٍ التحضير…';
    abort = new AbortController();
    const t0 = performance.now();
    try {
      const opts = Object.assign({}, st);
      result = await E.run(S.pts.slice(), opts, (p) => {
        if (p.phase === 'tiles') {
          $('#progFill').style.width = ((p.done / Math.max(1, p.total)) * 100).toFixed(1) + '%';
          $('#progText').textContent = 'تحميل البلاطات ' + G.nf(p.done) + ' / ' + G.nf(p.total) + (p.failed ? ' (فشل ' + p.failed + ')' : '');
        } else if (p.phase === 'shape') $('#progText').textContent = st.crop === 'warp' ? 'تقويم المنظور…' : 'تجهيز الشكل…';
        else if (p.phase === 'filters') $('#progText').textContent = 'تطبيق الفلاتر…';
        else if (p.phase === 'annotate') $('#progText').textContent = 'رسم المعالم والمسارات…';
      }, abort.signal);
      m.classList.remove('busy');
      result.opts = opts;
      result.pts = S.pts.slice();
      result.raw = { canvas: result.canvas, before: result.before };
      showResult(result, (performance.now() - t0) / 1000);
    } catch (e) {
      if (e.name === 'AbortError') { MC.toast('أُلغي الاستخراج'); closeModal('#exportModal'); }
      else { MC.toast('فشل الاستخراج: ' + e.message, 'err', 6000); closeModal('#exportModal'); }
    } finally {
      m.classList.remove('busy');
      abort = null;
    }
  }
  $('#cancelExport').addEventListener('click', () => { if (abort) abort.abort(); });

  // ---- map layout elements (title, north arrow, scale, legend, grid, frame, inset, metadata) ----
  const LAYDEF = { title: false, titleText: '', subText: '', north: false, scale: false, legend: false, grid: false, frame: false, inset: false, meta: false, paper: 'light' };
  st.layout = Object.assign({}, LAYDEF, st.layout || {});
  let layData = null;
  function syncLayoutUI() {
    $$('#layBox [data-lay]').forEach((c) => (c.checked = !!st.layout[c.dataset.lay]));
    $('#layTitle').value = st.layout.titleText;
    $('#laySub').value = st.layout.subText;
    $('#layTitleRow').hidden = !st.layout.title;
    $$('#layPaper button').forEach((b) => b.classList.toggle('on', b.dataset.paper === st.layout.paper));
    const noFx = result && result.opts && !result.opts.drawFx;
    $('#layLegendTip').hidden = !noFx;
    $('#layCount').textContent = MC.Lay.KEYS.filter((k) => st.layout[k]).length || '';
  }
  function layoutRefresh() {
    if (!result || !result.raw) return;
    const L = st.layout;
    result.canvas = result.raw.canvas;
    result.before = result.raw.before;
    result.offset = null;
    if (MC.Lay.any(L) && layData) {
      try {
        const a = MC.Lay.compose(result.raw.canvas, layData, L);
        result.canvas = a.canvas;
        result.offset = { ox: a.ox, oy: a.oy };
        result.before = result.raw.before ? MC.Lay.compose(result.raw.before, layData, L).canvas : null;
      } catch (e) {
        console.error(e);
        MC.toast('تعذّر رسم عناصر الخريطة: ' + e.message, 'err');
      }
    }
    renderStage(result);
  }
  $('#layBox').addEventListener('change', (e) => {
    const k = e.target.dataset.lay;
    if (!k) return;
    st.layout[k] = e.target.checked;
    syncLayoutUI(); layoutRefresh(); save();
  });
  let layT;
  ['#layTitle', '#laySub'].forEach((id) => $(id).addEventListener('input', () => {
    st.layout.titleText = $('#layTitle').value;
    st.layout.subText = $('#laySub').value;
    clearTimeout(layT);
    layT = setTimeout(() => { layoutRefresh(); save(); }, 250);
  }));
  $('#layPaper').addEventListener('click', (e) => {
    const b = e.target.closest('[data-paper]');
    if (!b) return;
    st.layout.paper = b.dataset.paper;
    syncLayoutUI(); layoutRefresh(); save();
  });
  $('#layAll').addEventListener('click', () => { MC.Lay.KEYS.forEach((k) => (st.layout[k] = true)); syncLayoutUI(); layoutRefresh(); save(); });
  $('#layNone').addEventListener('click', () => { MC.Lay.KEYS.forEach((k) => (st.layout[k] = false)); syncLayoutUI(); layoutRefresh(); save(); });
  syncLayoutUI();

  function showResult(r, secs) {
    const m = $('#exportModal');
    m.classList.add('done');
    layData = null;
    if (r.toPx && r.raw) {
      layData = MC.Lay.prepare(r, r.pts, r.opts, (what) => {
        if (result !== r) return;
        const L = st.layout;
        if ((what === 'inset' && L.inset) || (what === 'elev' && L.meta) || (what === 'font' && MC.Lay.any(L))) layoutRefresh();
      });
    }
    syncLayoutUI();
    r.secs = secs;
    if (MC.Lay.any(st.layout) && layData) layoutRefresh(); else renderStage(r);
  }
  function renderStage(r) {
    const secs = r.secs || 0;
    const stage = $('#stage');
    stage.innerHTML = '';
    stage.classList.remove('actual');
    const wrap = document.createElement('div');
    wrap.className = 'cmp';
    r.canvas.className = 'after';
    if (r.before) { r.before.className = 'before'; wrap.appendChild(r.before); }
    wrap.appendChild(r.canvas);
    stage.appendChild(wrap);
    const fitW = () => {
      if (stage.classList.contains('actual')) { wrap.style.width = r.canvas.width + 'px'; wrap.style.height = r.canvas.height + 'px'; return; }
      const sw = stage.clientWidth - 24, sh = stage.clientHeight - 24;
      const k = Math.min(sw / r.canvas.width, sh / r.canvas.height, 1);
      wrap.style.width = Math.round(r.canvas.width * k) + 'px';
      wrap.style.height = Math.round(r.canvas.height * k) + 'px';
    };
    fitW();
    requestAnimationFrame(fitW);
    MC._fit = fitW;
    const cmp = $('#cmpRange');
    $('#cmpBox').hidden = !r.before;
    cmp.value = 50;
    const setCmp = () => { r.canvas.style.clipPath = r.before ? 'inset(0 0 0 ' + cmp.value + '%)' : ''; wrap.style.setProperty('--cmp', cmp.value + '%'); };
    cmp.oninput = setCmp;
    setCmp();
    wrap.classList.toggle('has-before', !!r.before);
    const p = r.plan;
    $('#resultInfo').innerHTML =
      '<div><span>الأبعاد</span><b dir="ltr">' + G.fmtPx(r.canvas.width, r.canvas.height) + ' px</b></div>' +
      '<div><span>الدقة الأرضية</span><b>' + G.fmtGsd(p.gsd) + ' / بكسل</b></div>' +
      '<div><span>التكبير</span><b dir="ltr">z' + p.z + (p.s > 1 ? ' (×' + p.s + ')' : '') + '</b></div>' +
      '<div><span>البلاطات</span><b>' + G.nf(p.tiles) + (r.failed ? ' — فشل ' + r.failed : '') + '</b></div>' +
      '<div><span>الوقت</span><b>' + G.nf(secs, 1) + ' ث</b></div>' +
      '<div><span>الفلتر</span><b>' + escapeHtml(MC.pipeline().length ? (st.filter.name || 'مخصص') : 'بدون') + '</b></div>';
    $('#dlFmt').textContent = st.fmt.toUpperCase();
    $('#dlWorld').hidden = st.crop === 'warp' && !p.axis;
  }
  $('#stage').addEventListener('dblclick', () => { $('#stage').classList.toggle('actual'); MC._fit && MC._fit(); });
  window.addEventListener('resize', () => MC._fit && MC._fit());

  function baseName() {
    const c = S.center();
    return 'mapcreator_z' + st.zoom + '_' + c.lat.toFixed(5) + '_' + c.lng.toFixed(5);
  }
  $('#dlImage').addEventListener('click', () => {
    if (!result) return;
    const type = 'image/' + st.fmt;
    const btn = $('#dlImage');
    btn.disabled = true;
    btn.classList.add('loading');
    let cv = result.canvas;
    if (st.fmt !== 'png' && st.crop === 'mask') {
      const f = document.createElement('canvas');
      f.width = cv.width; f.height = cv.height;
      const c = f.getContext('2d');
      c.fillStyle = st.bg; c.fillRect(0, 0, f.width, f.height); c.drawImage(cv, 0, 0);
      cv = f;
    }
    cv.toBlob((blob) => {
      btn.disabled = false;
      btn.classList.remove('loading');
      if (!blob) { MC.toast('تعذّر ترميز الصورة (كبيرة جداً؟)', 'err'); return; }
      download(blob, baseName() + '.' + (st.fmt === 'jpeg' ? 'jpg' : st.fmt));
      MC.toast('تم الحفظ · ' + G.fmtBytes(blob.size));
    }, type, st.quality / 100);
  });
  $('#dlGeo').addEventListener('click', () => {
    if (!result) return;
    download(new Blob([E.geojson(S.pts, result.plan, st, { w: result.canvas.width, h: result.canvas.height })], { type: 'application/geo+json' }), baseName() + '.geojson');
  });
  $('#dlWorld').addEventListener('click', () => {
    if (!result) return;
    const ext = st.fmt === 'png' ? 'pgw' : st.fmt === 'jpeg' ? 'jgw' : 'wld';
    download(new Blob([E.worldFile(result.plan, result.offset)], { type: 'text/plain' }), baseName() + '.' + ext);
    MC.toast('ملف الإسناد الجغرافي (EPSG:3857) — ضعه بجانب الصورة بنفس الاسم');
  });
  $('#copyImg').addEventListener('click', () => {
    if (!result || !navigator.clipboard || !window.ClipboardItem) { MC.toast('النسخ غير مدعوم', 'err'); return; }
    result.canvas.toBlob((b) => navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]).then(() => MC.toast('نُسخت الصورة إلى الحافظة'), (e) => MC.toast('تعذّر النسخ: ' + e.message, 'err')), 'image/png');
  });

  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }

  // ---- modals --------------------------------------------------------------
  function openModal(id) { $(id).classList.add('open'); }
  function closeModal(id) { $(id).classList.remove('open'); }
  $$('[data-close]').forEach((b) => b.addEventListener('click', () => {
    const m = b.closest('.modal');
    if (m.id === 'exportModal' && abort) abort.abort();
    m.classList.remove('open');
  }));
  $('#helpBtn').addEventListener('click', () => openModal('#helpModal'));

  // ---- loupe controls ------------------------------------------------------
  $$('#loupe [data-mag]').forEach((b) => {
    b.classList.toggle('on', +b.dataset.mag === Lp.mag);
    b.addEventListener('click', () => {
      Lp.setMag(+b.dataset.mag);
      $$('#loupe [data-mag]').forEach((x) => x.classList.toggle('on', x === b));
    });
  });
  $('#loupePin').addEventListener('click', () => $('#loupePin').classList.toggle('on', Lp.togglePin()));
  $('#loupe').addEventListener('wheel', (e) => { e.preventDefault(); setZoom(st.zoom + (e.deltaY < 0 ? 1 : -1)); }, { passive: false });
  // loupe: collapsed (title bar) · small (half) · large
  function setLoupeSize(size) {
    st.loupeSize = size;
    const el = $('#loupe'), px = size === 'small' ? 144 : 288;
    el.classList.toggle('collapsed', size === 'collapsed');
    el.classList.toggle('small', size === 'small');
    const cv = $('#loupeCanvas');
    if (cv.width !== px) { cv.width = px; cv.height = px; }
    $('#loupeCollapse').textContent = size === 'collapsed' ? '+' : '–';
    $('#loupeCollapse').title = size === 'collapsed' ? 'إظهار العدسة' : 'طي العدسة';
    $('#loupeSize').title = size === 'small' ? 'حجم أكبر' : 'حجم أصغر';
    $('#loupeSize').classList.toggle('on', size === 'small');
    if (size !== 'collapsed') { st.loupeOpen = size; Lp.update && Lp.update(); }
    save();
  }
  $('#loupeCollapse').addEventListener('click', () => setLoupeSize(st.loupeSize === 'collapsed' ? st.loupeOpen || 'large' : 'collapsed'));
  $('#loupeSize').addEventListener('click', () => setLoupeSize(st.loupeSize === 'small' ? 'large' : 'small'));
  setLoupeSize(st.loupeSize || 'large');
  map.on('click', (e) => {
    if (Lp.pinned && !S.drawing) { Lp.pinAt = e.latlng; Lp.update(); }
  });

  // ---- status bar ----------------------------------------------------------
  map.on('mousemove', (e) => {
    $('#coords').textContent = G.fmtCoord(e.latlng.lat, e.latlng.lng, MC.Fx.coordFmt);
  });
  const zoomInfo = () => { $('#mapZoom').textContent = 'z' + map.getZoom(); };
  map.on('zoomend', zoomInfo);
  map.on('moveend', () => { if (!S.pts.length) updateResolution(); save(); });
  $('#coords').addEventListener('click', () => navigator.clipboard.writeText($('#coords').textContent).then(() => MC.toast('نُسخت الإحداثيات')));

  // ---- search --------------------------------------------------------------
  let searchAbort = null;
  $('#searchForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = $('#searchInput').value.trim();
    const box = $('#searchResults');
    if (!q) return;
    const m = q.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (m) { map.flyTo([+m[1], +m[2]], 18, { duration: 1.2 }); box.hidden = true; return; }
    if (searchAbort) searchAbort.abort();
    searchAbort = new AbortController();
    box.hidden = false;
    box.innerHTML = '<div class="muted">جارٍ البحث…</div>';
    try {
      const list = await MC.OSM.search(q, searchAbort.signal);
      if (!list.length) { box.innerHTML = '<div class="muted">لا نتائج</div>'; return; }
      box.innerHTML = '';
      list.forEach((it) => {
        const b = document.createElement('div');
        b.className = 'res';
        b.innerHTML = '<i class="res-kind" style="--c:' + it.kind.color + '"></i><span><b></b><small></small></span><button class="mini add" title="' + MC.t('إضافة إلى المشروع بشكله الحقيقي') + '">＋ ' + MC.t('أضف') + '</button>';
        b.querySelector('b').textContent = it.name;
        b.querySelector('small').textContent = MC.t(it.kind.label) + (it.pieces > 1 ? ' · ' + it.pieces + ' ' + MC.t('أجزاء') : '') + ' — ' + it.display.split(',').slice(1, 3).join('،');
        b.querySelector('.add').addEventListener('click', (ev) => {
          ev.stopPropagation();
          box.hidden = true;
          MC.OSM.show(it, { complete: false });
          MC.OSM.add(it);
        });
        b.addEventListener('click', () => { box.hidden = true; MC.OSM.show(it); });
        box.appendChild(b);
      });
    } catch (err) { if (err.name !== 'AbortError') box.innerHTML = '<div class="muted">تعذّر البحث</div>'; }
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('.search')) $('#searchResults').hidden = true; });

  // ---- keyboard ------------------------------------------------------------
  document.addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input, textarea, select')) return;
    if (MC.FxUI && MC.FxUI.onKey(e)) return;
    const k = e.key.toLowerCase();
    if (k === 'escape') {
      const open = $$('.modal.open');
      if (open.length) { open.forEach((m) => { if (m.querySelector('#bigProg:not([hidden])')) return; if (m.id === 'exportModal' && abort) abort.abort(); m.classList.remove('open'); }); return; }
      if (S.drawing) S.cancel();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const modeKey = { q: 'quad', r: 'rect', s: 'square' }[k];
    if (modeKey) { $('#modeSeg [data-mode="' + modeKey + '"]').click(); return; }
    if (k === 'backspace') { S.undoPoint(); return; }
    if (k === 'delete') { S.clear(); save(); return; }
    if (k === 'f') { selectFromView(); return; }
    if (k === 'z') { zoomToSel(); return; }
    if (k === 'e' && !$('#exportBtn').disabled) { runExport(); return; }
    if (k === ']' || k === '=') { setZoom(st.zoom + 1); return; }
    if (k === '[' || k === '-') { setZoom(st.zoom - 1); return; }
    if (k === 'p') { $('#loupePin').click(); return; }
    if (k === 'h') { MC.togglePanel(); return; }
    if (k === 'n') { MC.rotateTo(0); return; }
    if (['1', '2', '4', '8'].includes(k)) { $('#loupe [data-mag="' + k + '"]').click(); }
  });

  // ---- helpers -------------------------------------------------------------
  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function slug(s) { return String(s).replace(/[^\w؀-ۿ-]+/g, '_').slice(0, 40) || 'file'; }

  MC.util = { download, escapeHtml, slug, openModal, closeModal, zoomToSel, save, setZoom, refreshExportInfo: updateResolution };

  // ---- boot ----------------------------------------------------------------
  fillProviders();
  fillNative();
  setBase();
  setLabels();
  syncWayback();
  buildLadder();
  buildQuick();
  buildPresets();
  setModeButtons();
  syncExportOpts();
  $('#filterJson').value = JSON.stringify(st.filter, null, 2);
  $('#filterJs').value = $('#filterJs').value.trim() ? $('#filterJs').value : DEFAULT_JS;
  zoomInfo();
  if (st.selection && st.selection.pts && st.selection.pts.length === 4) {
    S.set(st.selection.pts.map((p) => L.latLng(p[0], p[1])), st.selection.kind);
    S.onHint('استُعيد آخر تحديد — اسحب الزوايا للتعديل');
  } else {
    S.redraw();
    updateSelectionUI();
    S.onHint('اختر أداة (4 نقاط / مستطيل / مربع) ثم حدّد المنطقة — أو اضغط F للتحديد من العرض الحالي');
  }
  updateResolution();
  Lp.update();
})(window.MC);

