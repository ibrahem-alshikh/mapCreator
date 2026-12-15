/* mapCreator — research panel UI: projects, layer list, feature editor, tools, context menu */
(function (MC) {
  'use strict';
  const { G, Fx, Fmt, S, DB } = MC;
  const U = MC.util;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = U.escapeHtml;
  const map = MC.map;
  const st = MC.state;
  const UI = {};
  MC.FxUI = UI;

  const FIELD_TEMPLATES = ['الحقبة / العصر', 'الحالة', 'المصدر / المرجع', 'تاريخ الزيارة', 'الباحث', 'رقم التسجيل', 'الارتفاع (م)', 'المادة'];

  // ---- tabs ----------------------------------------------------------------
  UI.setTab = function (t) {
    st.tab = t;
    $$('#panelTabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
    $('#paneFeatures').hidden = t !== 'features';
    $('#paneExtract').hidden = t !== 'extract';
    if (t === 'extract') Fx.cancelTool();
    U.save();
  };
  $$('#panelTabs button').forEach((b) => b.addEventListener('click', () => UI.setTab(b.dataset.tab)));

  // ---- toolbar -------------------------------------------------------------
  $$('#fxToolbar [data-tool]').forEach((b) => b.addEventListener('click', () => {
    const t = b.dataset.tool || null;
    if (!t) { Fx.cancelTool(); return; }
    if (st.tab !== 'features' && t !== 'ruler') UI.setTab('features');
    Fx.setTool(t);
  }));
  Fx.onTool = (t) => {
    $$('#fxToolbar [data-tool]').forEach((b) => b.classList.toggle('on', (b.dataset.tool || null) === t));
    const hints = {
      point: 'انقر على الخريطة لوضع المعلم — Esc للإلغاء',
      line: 'انقر لإضافة نقاط المسار — انقر مرتين للإنهاء',
      area: 'انقر لرسم حدود المساحة — انقر على النقطة الأولى للإغلاق',
      ruler: 'انقر لقياس المسافة — انقر مرتين للإنهاء',
    };
    if (t) $('#hint').textContent = hints[t];
  };
  Fx.onMeasure = (m) => {
    if (m) $('#hint').textContent = '📏 المسافة: ' + G.fmtLen(m.length) + ' · الاتجاه ' + G.nf(m.bearing, 0) + '° · ' + m.pts + ' نقاط (Esc للمسح)';
  };
  $('#fxUndo').addEventListener('click', () => Fx.undo() || MC.toast('لا يوجد ما يُتراجع عنه'));
  $('#fxRedo').addEventListener('click', () => Fx.redo() || MC.toast('لا يوجد ما يُعاد'));
  $('#fxLabelsBtn').addEventListener('click', () => {
    st.fxLabels = !st.fxLabels;
    Fx.setLabels(st.fxLabels);
    $('#fxLabelsBtn').classList.toggle('on', st.fxLabels);
    U.save();
  });

  // ---- projects ------------------------------------------------------------
  async function fillProjects() {
    const list = await Fx.listProjects();
    const sel = $('#projSel');
    if (!list.some((p) => p.id === Fx.project.id)) list.unshift({ id: Fx.project.id });
    sel.innerHTML = list.map((p) => { const cur = p.id === Fx.project.id; return '<option value="' + p.id + '">' + esc(cur ? Fx.project.name : p.name) + ' (' + (cur ? Fx.project.features.length : p.n) + ')</option>'; }).join('');
    sel.value = Fx.project.id;
  }
  $('#projSel').addEventListener('change', (e) => Fx.openProject(e.target.value).then(() => fitAll()));
  $('#projNew').addEventListener('click', async () => {
    const n = prompt('اسم المشروع الجديد:', 'مشروع ' + new Date().toLocaleDateString(MC.lang === 'en' ? 'en-GB' : 'ar-SA'));
    if (n) { await Fx.newProject(n.trim()); MC.toast('أُنشئ المشروع: ' + n); }
  });
  $('#projRename').addEventListener('click', () => {
    const n = prompt('اسم المشروع:', Fx.project.name);
    if (n) { Fx.renameProject(n.trim()); fillProjects(); }
  });
  $('#projDel').addEventListener('click', async () => {
    if (!confirm('حذف المشروع «' + Fx.project.name + '» وكل عناصره (' + Fx.project.features.length + ')؟ لا يمكن التراجع.')) return;
    await Fx.deleteProject();
    MC.toast('حُذف المشروع');
  });

  // ---- export / import -----------------------------------------------------
  $('#fxExportBtn').addEventListener('click', (e) => { e.stopPropagation(); $('#fxExportMenu').classList.toggle('open'); });
  document.addEventListener('click', () => $('#fxExportMenu').classList.remove('open'));
  $$('#fxExportMenu [data-fmt]').forEach((b) => b.addEventListener('click', async () => {
    const p = Fx.project, f = filtered(), name = U.slug(p.name);
    if (!p.features.length) { MC.toast('المشروع فارغ', 'err'); return; }
    const all = b.dataset.scope === 'all' ? p.features : f;
    const fmt = b.dataset.fmt;
    if (fmt === 'geojson') U.download(new Blob([Fmt.geojson(p, all)], { type: 'application/geo+json' }), name + '.geojson');
    if (fmt === 'kml') U.download(new Blob([Fmt.kml(p, all)], { type: 'application/vnd.google-earth.kml+xml' }), name + '.kml');
    if (fmt === 'gpx') U.download(new Blob([Fmt.gpx(p, all)], { type: 'application/gpx+xml' }), name + '.gpx');
    if (fmt === 'csv') U.download(new Blob([Fmt.csv(p, all)], { type: 'text/csv' }), name + '.csv');
    if (fmt === 'project') U.download(new Blob([await Fmt.projectFile(p)], { type: 'application/json' }), name + '.mapcreator.json');
    MC.toast('صُدّر ' + all.length + ' عنصر · ' + fmt.toUpperCase());
  }));
  $('#fxImportBtn').addEventListener('click', () => $('#fxFileInput').click());
  $('#tplBtn').addEventListener('click', (e) => { e.stopPropagation(); $('#tplMenu').classList.toggle('open'); });
  document.addEventListener('click', () => $('#tplMenu').classList.remove('open'));
  $$('#tplMenu [data-tpl]').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.tpl === 'csv') U.download(new Blob([Fmt.templateCSV(Fx.project)], { type: 'text/csv' }), 'mapcreator_template.csv');
    else U.download(new Blob([Fmt.templateGeoJSON(Fx.project)], { type: 'application/geo+json' }), 'mapcreator_template.geojson');
    MC.toast(MC.t('عبّئ القالب ثم ارفعه عبر «استيراد» أو اسحبه إلى النافذة'), 'ok', 5000);
  }));
  $('#fxFileInput').addEventListener('change', (e) => { [...e.target.files].forEach(UI.importFile); e.target.value = ''; });

  UI.importFeatures = function (feats, label) {
    if (!feats.length) { MC.toast('لم يُعثر على عناصر في الملف', 'err'); return; }
    Fx.addMany(feats);
    UI.setTab('features');
    fitAll();
    MC.toast('استُورد ' + feats.length + ' عنصر' + (label ? ' من ' + label : ''));
  };
  UI.importProject = async function (o) {
    for (const [id, data] of Object.entries(o.photos || {})) {
      const blob = await (await fetch(data)).blob();
      await DB.put('photos', id, blob);
    }
    await Fx.importProject(o.project);
    UI.setTab('features');
    fitAll();
    MC.toast('استُورد المشروع: ' + o.project.name);
  };
  // returns true if handled
  UI.importFile = async function (file) {
    try {
      const text = await file.text();
      const r = Fmt.parseAny(file.name, text, Fx.project);
      if (r) { UI.importFeatures(r.data, file.name); return true; }
      const o = JSON.parse(text);
      return UI.importJson(o, file.name);
    } catch (e) { MC.toast('تعذّر استيراد ' + file.name + ': ' + e.message, 'err', 6000); return true; }
  };
  UI.importJson = function (o, label) {
    if (o && (o.app === 'mapcreator-project' || o.app === 'earthlens-project')) { UI.importProject(o); return true; }
    if (o && /^(FeatureCollection|Feature|Point|LineString|Polygon|Multi\w+|GeometryCollection)$/.test(o.type)) {
      UI.importFeatures(Fmt.fromGeoJSON(o, Fx.project), label);
      return true;
    }
    return false;
  };

  function fitAll() {
    const fs = Fx.project.features;
    if (!fs.length) return;
    const b = L.latLngBounds([]);
    fs.forEach((f) => b.extend(Fx.bounds(f)));
    map.flyToBounds(b, { paddingTopLeft: [40, 130], paddingBottomRight: [400, 60], maxZoom: 18, duration: 0.9 });
  }
  UI.fitAll = fitAll;
  $('#fxFitAll').addEventListener('click', fitAll);

  // ---- categories ----------------------------------------------------------
  function buildChips() {
    const counts = {};
    Fx.project.features.forEach((f) => (counts[f.properties.cat] = (counts[f.properties.cat] || 0) + 1));
    $('#catChips').innerHTML = Fx.project.categories.filter((c) => counts[c.id]).map((c) =>
      '<button class="chip' + (Fx.hiddenCats.has(c.id) ? ' off' : '') + (UI.catFilter === c.id ? ' on' : '') + '" data-cat="' + c.id + '" style="--c:' + c.color + '" title="انقر للتصفية · انقر مرتين للإخفاء/الإظهار على الخريطة">' +
      '<span>' + c.icon + '</span>' + esc(c.name) + '<b>' + counts[c.id] + '</b></button>').join('');
  }
  let chipT = 0;
  $('#catChips').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    clearTimeout(chipT);
    chipT = setTimeout(() => { UI.catFilter = UI.catFilter === b.dataset.cat ? null : b.dataset.cat; buildChips(); buildList(); }, 220);
  });
  $('#catChips').addEventListener('dblclick', (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    clearTimeout(chipT);
    Fx.toggleCat(b.dataset.cat);
  });

  $('#catManageBtn').addEventListener('click', openCats);
  function openCats() {
    const box = $('#catRows');
    const row = (c) => '<div class="cat-row" data-id="' + c.id + '"><input class="ic" value="' + esc(c.icon) + '" maxlength="4"><input class="nm" value="' + esc(c.name) + '"><input type="color" class="cl" value="' + c.color + '"><button class="mini del" title="حذف">×</button></div>';
    box.innerHTML = Fx.project.categories.map(row).join('');
    box.onclick = (e) => { if (e.target.classList.contains('del')) e.target.closest('.cat-row').remove(); };
    $('#catAdd').onclick = () => box.insertAdjacentHTML('beforeend', row({ id: 'c.' + Fx.uid(), icon: '⭐', name: 'تصنيف جديد', color: '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0') }));
    $('#catSave').onclick = () => {
      const cats = $$('.cat-row', box).map((r) => ({ id: r.dataset.id, icon: $('.ic', r).value.trim() || '📍', name: $('.nm', r).value.trim() || 'بدون اسم', color: $('.cl', r).value }));
      if (!cats.length) { MC.toast('يجب إبقاء تصنيف واحد على الأقل', 'err'); return; }
      const ids = new Set(cats.map((c) => c.id));
      Fx.project.features.forEach((f) => { if (!ids.has(f.properties.cat)) f.properties.cat = cats[cats.length - 1].id; });
      Fx.setCategories(cats);
      U.closeModal('#catModal');
      MC.toast('حُفظت التصنيفات');
    };
    U.openModal('#catModal');
  }

  // ---- list ----------------------------------------------------------------
  UI.catFilter = null;
  function filtered() {
    const q = $('#fxSearch').value.trim().toLowerCase();
    const t = $('#fxTypeFilter').value;
    return Fx.project.features.filter((f) => {
      if (t && f.geometry.type !== t) return false;
      if (UI.catFilter && f.properties.cat !== UI.catFilter) return false;
      if (!q) return true;
      const hay = [f.properties.name, f.properties.desc, Fx.cat(f.properties.cat).name, ...(f.properties.fields || []).map((kv) => kv.k + ' ' + kv.v)].join(' ').toLowerCase();
      return hay.includes(q);
    });
  }
  function buildStats() {
    const fs = Fx.project.features;
    const by = (t) => fs.filter((f) => f.geometry.type === t);
    const len = by('LineString').reduce((s, f) => s + Fx.measure(f).length, 0);
    const area = by('Polygon').reduce((s, f) => s + Fx.measure(f).area, 0);
    $('#fxStats').innerHTML =
      '<div style="--c:#3df5c8"><b>' + by('Point').length + '</b><span>معالم</span></div>' +
      '<div style="--c:#ffd166"><b>' + by('LineString').length + '</b><span>مسارات</span><small>' + (len ? G.fmtLen(len) : '') + '</small></div>' +
      '<div style="--c:#ff5d73"><b>' + by('Polygon').length + '</b><span>مساحات</span><small>' + (area ? G.fmtArea(area) : '') + '</small></div>';
  }
  function buildList() {
    const list = filtered().slice().sort((a, b) => b.properties.updated - a.properties.updated);
    const el = $('#fxList');
    if (!Fx.project.features.length) {
      el.innerHTML = '<div class="empty-state"><div class="big">🗺️</div><b>ابدأ مشروعك البحثي</b><p>استخدم الأدوات أعلى يسار الخريطة لإضافة <b>معلم</b> أو رسم <b>مسار</b> أو تحديد <b>مساحة</b>، أو استورد ملف KML / GPX / GeoJSON / CSV.</p></div>';
      return;
    }
    const searching = !!($('#fxSearch').value.trim() || $('#fxTypeFilter').value || UI.catFilter);
    if (!list.length && !Fx.project.folders.length) { el.innerHTML = '<div class="empty">لا نتائج مطابقة</div>'; return; }
    const item = (f) => {
      const c = Fx.cat(f.properties.cat), T = Fx.TYPE[f.geometry.type];
      return '<div class="fx-item' + (f.id === Fx.selectedId ? ' on' : '') + (Fx.isVisible(f) ? '' : ' hid') + '" data-id="' + f.id + '" draggable="true">' +
        '<i style="--c:' + Fx.color(f) + '">' + c.icon + '</i>' +
        '<div><b>' + esc(f.properties.name) + '</b><small dir="auto">' + T.label + ' · ' + esc(Fx.summary(f)) + '</small></div>' +
        (f.properties.photos && f.properties.photos.length ? '<em title="صور">📷' + f.properties.photos.length + '</em>' : '') +
        '<span class="t">' + T.glyph + '</span></div>';
    };
    let html = '';
    const folders = Fx.project.folders || [];
    folders.forEach((d) => {
      const items = list.filter((f) => f.properties.folder === d.id);
      const total = Fx.project.features.filter((f) => f.properties.folder === d.id).length;
      if (searching && !items.length) return;
      const open = d.open !== false || searching;
      html += '<div class="folder' + (open ? ' open' : '') + (d.visible === false ? ' off' : '') + (Fx.activeFolder === d.id ? ' active' : '') + '" data-folder="' + d.id + '">' +
        '<div class="folder-head" data-drop="' + d.id + '">' +
        '<button class="fold" data-act="toggle" title="فتح / إغلاق">' + (open ? '▾' : '◂') + '</button>' +
        '<span class="fname" data-act="toggle">📁 ' + esc(d.name) + '</span><b class="cnt">' + total + '</b>' +
        '<button class="mini xs" data-act="active" title="اجعله المجلد النشط: العناصر الجديدة تُضاف إليه">' + (Fx.activeFolder === d.id ? '★' : '☆') + '</button>' +
        '<button class="mini xs" data-act="eye" title="إظهار / إخفاء على الخريطة">' + (d.visible === false ? '🚫' : '👁') + '</button>' +
        '<button class="mini xs" data-act="zoom" title="عرض المجلد على الخريطة">⌖</button>' +
        '<button class="mini xs" data-act="rename" title="إعادة تسمية">✎</button>' +
        '<button class="mini xs danger" data-act="delete" title="حذف المجلد">×</button></div>' +
        (open ? '<div class="folder-body">' + (items.length ? items.slice(0, 600).map(item).join('') : '<div class="drop-hint">اسحب العناصر إلى هنا</div>') + '</div>' : '') +
        '</div>';
    });
    const loose = list.filter((f) => !f.properties.folder || !Fx.folder(f.properties.folder));
    if (folders.length) html += '<div class="loose-head" data-drop="">بدون مجلد <b class="cnt">' + loose.length + '</b></div>';
    html += loose.slice(0, 600).map(item).join('');
    el.innerHTML = html || '<div class="empty">لا نتائج مطابقة</div>';
  }
  // folder actions
  $('#fxList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    const fd = e.target.closest('[data-folder]');
    if (!b || !fd) return;
    e.stopPropagation();
    const id = fd.dataset.folder, d = Fx.folder(id), act = b.dataset.act;
    if (act === 'toggle') Fx.updateFolder(id, { open: d.open === false }, true);
    if (act === 'eye') Fx.updateFolder(id, { visible: d.visible === false }, true);
    if (act === 'active') { Fx.activeFolder = Fx.activeFolder === id ? null : id; buildList(); MC.toast(Fx.activeFolder ? MC.t('العناصر الجديدة ستُضاف إلى') + ' «' + d.name + '»' : MC.t('أُلغي المجلد النشط')); }
    if (act === 'zoom') {
      const fs = Fx.project.features.filter((f) => f.properties.folder === id);
      if (fs.length) { const bb = L.latLngBounds([]); fs.forEach((f) => bb.extend(Fx.bounds(f))); map.flyToBounds(bb, { paddingTopLeft: [40, 130], paddingBottomRight: [400, 60], maxZoom: 18 }); }
    }
    if (act === 'rename') { const n = prompt(MC.t('اسم المجلد:'), d.name); if (n && n.trim()) Fx.updateFolder(id, { name: n.trim() }); }
    if (act === 'delete') {
      const n = Fx.project.features.filter((f) => f.properties.folder === id).length;
      if (!n) { Fx.deleteFolder(id); return; }
      const all = confirm(MC.t('المجلد يحتوي') + ' ' + n + ' ' + MC.t('عنصر.') + '\n\n' + MC.t('موافق = حذف المجلد مع عناصره') + '\n' + MC.t('إلغاء = حذف المجلد فقط ونقل عناصره خارجه'));
      Fx.deleteFolder(id, all);
      MC.toast(all ? MC.t('حُذف المجلد وعناصره (Ctrl+Z للتراجع)') : MC.t('حُذف المجلد ونُقلت عناصره'));
    }
  }, true);
  // drag & drop items into folders
  $('#fxList').addEventListener('dragstart', (e) => {
    const it = e.target.closest('.fx-item');
    if (!it) return;
    e.dataTransfer.setData('text/x-mc-feature', it.dataset.id);
    e.dataTransfer.effectAllowed = 'move';
    it.classList.add('dragging');
  });
  $('#fxList').addEventListener('dragend', () => $$('#fxList .dragging, #fxList .drop-on').forEach((x) => x.classList.remove('dragging', 'drop-on')));
  $('#fxList').addEventListener('dragover', (e) => {
    if (!e.dataTransfer.types.includes('text/x-mc-feature')) return;
    const t = e.target.closest('[data-folder], .loose-head');
    if (!t) return;
    e.preventDefault();
    e.stopPropagation();
    $$('#fxList .drop-on').forEach((x) => x !== t && x.classList.remove('drop-on'));
    t.classList.add('drop-on');
  });
  $('#fxList').addEventListener('drop', (e) => {
    const id = e.dataTransfer.getData('text/x-mc-feature');
    const t = e.target.closest('[data-folder], .loose-head');
    if (!id || !t) return;
    e.preventDefault();
    e.stopPropagation();
    Fx.moveToFolder([id], t.dataset.folder || null);
  });
  $('#fxNewFolder').addEventListener('click', () => {
    const n = prompt(MC.t('اسم المجلد الجديد (مثل: الجبال):'), '');
    if (n && n.trim()) { const d = Fx.addFolder(n.trim()); MC.toast(MC.t('أُنشئ المجلد') + ' «' + d.name + '»'); }
  });
  // bulk move of the current (filtered) results
  $('#bulkMoveBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    const m = $('#bulkMoveMenu');
    const n = filtered().length;
    m.innerHTML = '<div class="dd-title">' + MC.t('نقل') + ' ' + n + ' ' + MC.t('عنصر (نتائج البحث/التصفية الحالية) إلى:') + '</div>' +
      (Fx.project.folders || []).map((d) => '<button data-to="' + d.id + '">📁 ' + esc(d.name) + '</button>').join('') +
      '<button data-to="__new">＋ ' + MC.t('مجلد جديد…') + '</button><button data-to="">↩ ' + MC.t('بدون مجلد') + '</button>';
    m.classList.toggle('open');
  });
  $('#bulkMoveMenu').addEventListener('click', (e) => {
    const b = e.target.closest('[data-to]');
    if (!b) return;
    let to = b.dataset.to;
    const ids = filtered().map((f) => f.id);
    if (!ids.length) { MC.toast(MC.t('لا توجد عناصر لنقلها'), 'err'); return; }
    if (to === '__new') {
      const sug = UI.catFilter ? Fx.cat(UI.catFilter).name : '';
      const n = prompt(MC.t('اسم المجلد الجديد:'), sug);
      if (!n || !n.trim()) return;
      to = Fx.addFolder(n.trim()).id;
    }
    Fx.moveToFolder(ids, to || null);
    $('#bulkMoveMenu').classList.remove('open');
    MC.toast(MC.t('نُقل') + ' ' + ids.length + ' ' + MC.t('عنصر'));
  });
  document.addEventListener('click', () => $('#bulkMoveMenu').classList.remove('open'));
  $('#fxList').addEventListener('click', (e) => {
    const it = e.target.closest('.fx-item');
    if (it) Fx.select(it.dataset.id, { fly: true });
  });
  $('#fxSearch').addEventListener('input', buildList);
  $('#fxTypeFilter').addEventListener('change', buildList);

  // ---- editor --------------------------------------------------------------
  let edFeature = null, profileAbort = null;
  function renderEditor(f) {
    edFeature = f;
    const ed = $('#fxEditor');
    $('#fxListCard').hidden = !!f;
    ed.hidden = !f;
    if (!f) return;
    const T = Fx.TYPE[f.geometry.type], p = f.properties;
    const cats = Fx.project.categories.map((c) => '<option value="' + c.id + '"' + (c.id === p.cat ? ' selected' : '') + '>' + c.icon + ' ' + esc(c.name) + '</option>').join('');
    ed.innerHTML =
      '<div class="ed-head"><button class="mini" id="edBack" title="رجوع للقائمة">→</button><span class="type-badge" style="--c:' + Fx.color(f) + '">' + T.glyph + ' ' + T.label + '</span><span class="grow"></span>' +
      '<button class="mini" id="edZoom" title="تقريب">⌖</button><button class="mini" id="edDup" title="نسخ العنصر">⧉</button><button class="mini danger" id="edDel" title="حذف">🗑</button></div>' +
      '<input class="ed-name" id="edName" value="' + esc(p.name) + '" placeholder="اسم العنصر">' +
      '<div class="ed-grid"><label>التصنيف<select id="edCat">' + cats + '</select></label>' +
      '<label>اللون<span class="row"><input type="color" id="edColor" value="' + Fx.color(f) + '"><button class="link" id="edColorReset"' + (p.color ? '' : ' hidden') + '>افتراضي</button></span></label></div>' +
      '<label class="ed-folder">المجلد<select id="edFolder"><option value="">— بدون مجلد —</option>' + (Fx.project.folders || []).map((d) => '<option value="' + d.id + '"' + (d.id === p.folder ? ' selected' : '') + '>📁 ' + esc(d.name) + '</option>').join('') + '<option value="__new">＋ مجلد جديد…</option></select></label>' +
      (f.geometry.type !== 'Point' ? '<label class="check"><input type="checkbox" id="edDashed"' + (p.dashed ? ' checked' : '') + '> خط متقطع</label>' : '') +
      '<textarea id="edDesc" rows="3" placeholder="الوصف والملاحظات البحثية…" dir="auto">' + esc(p.desc || '') + '</textarea>' +
      '<div class="ed-sec"><h4>القياسات</h4><div class="kv" id="edMeasure"></div><div id="edProfile"></div></div>' +
      '<div class="ed-sec"><h4>الحقول <select id="edFieldTpl"><option value="">+ إضافة حقل…</option>' + FIELD_TEMPLATES.map((t) => '<option>' + t + '</option>').join('') + '<option value="__custom">حقل مخصص…</option></select></h4><div id="edFields"></div></div>' +
      '<div class="ed-sec"><h4>الصور <label class="link">+ إضافة<input type="file" id="edPhotoIn" accept="image/*" multiple hidden></label></h4><div class="photos" id="edPhotos"></div></div>' +
      '<button class="btn primary big" id="edExtract"><span>استخراج صورة فضائية لهذا العنصر</span><small>ينقلك لأداة الاستخراج مع تحديد جاهز</small></button>' +
      '<p class="tip">أُنشئ ' + new Date(p.created).toLocaleString(MC.lang === 'en' ? 'en-GB' : 'ar-SA') + ' · آخر تعديل ' + new Date(p.updated).toLocaleString(MC.lang === 'en' ? 'en-GB' : 'ar-SA') + '</p>';

    const id = f.id;
    const live = (props) => Fx.update(id, { properties: props }, { noUndo: true, keepLayer: true });
    $('#edBack').onclick = () => Fx.select(null);
    $('#edZoom').onclick = () => Fx.zoomTo(id);
    $('#edDup').onclick = () => Fx.duplicate(id);
    $('#edDel').onclick = () => { if (confirm('حذف «' + Fx.get(id).properties.name + '»؟ (يمكن التراجع Ctrl+Z)')) Fx.remove(id); };
    [['#edName', 'name'], ['#edDesc', 'desc']].forEach(([s, k]) => {
      $(s).addEventListener('focus', () => Fx.snapshot());
      $(s).addEventListener('input', (e) => live({ [k]: e.target.value }));
    });
    $('#edFolder').onchange = (e) => {
      let to = e.target.value;
      if (to === '__new') {
        const n = prompt(MC.t('اسم المجلد الجديد:'), '');
        if (!n || !n.trim()) { e.target.value = Fx.get(id).properties.folder || ''; return; }
        to = Fx.addFolder(n.trim()).id;
      }
      Fx.moveToFolder([id], to || null);
      renderEditor(Fx.get(id));
    };
    $('#edCat').onchange = (e) => { Fx.update(id, { properties: { cat: e.target.value } }, { keepLayer: true }); renderEditor(Fx.get(id)); };
    $('#edColor').onfocus = () => Fx.snapshot();
    $('#edColor').oninput = (e) => { live({ color: e.target.value }); $('#edColorReset').hidden = false; };
    $('#edColorReset').onclick = () => { Fx.update(id, { properties: { color: null } }, { keepLayer: true }); renderEditor(Fx.get(id)); };
    if ($('#edDashed')) $('#edDashed').onchange = (e) => Fx.update(id, { properties: { dashed: e.target.checked } }, { keepLayer: true });
    $('#edFieldTpl').onchange = (e) => {
      let k = e.target.value;
      e.target.value = '';
      if (k === '__custom') k = prompt('اسم الحقل:') || '';
      if (!k) return;
      const fields = (Fx.get(id).properties.fields || []).concat([{ k, v: '' }]);
      Fx.update(id, { properties: { fields } }, { keepLayer: true });
      renderFields();
      const ins = $$('#edFields .fv');
      ins[ins.length - 1].focus();
    };
    $('#edPhotoIn').onchange = async (e) => {
      for (const file of e.target.files) { try { await Fx.addPhoto(id, file); } catch (err) { MC.toast('تعذّرت إضافة الصورة: ' + err.message, 'err'); } }
      e.target.value = '';
      renderPhotos();
    };
    $('#edExtract').onclick = () => extractFor(Fx.get(id));
    renderMeasure();
    renderFields();
    renderPhotos();
  }

  function row(label, value, copy) {
    return '<div><span>' + label + '</span><b dir="ltr">' + value + (copy ? ' <button class="mini xs" data-copy="' + esc(copy) + '" title="نسخ">⧉</button>' : '') + '</b></div>';
  }
  function renderMeasure() {
    const f = edFeature && Fx.get(edFeature.id);
    if (!f) return;
    const m = Fx.measure(f);
    let h = '';
    if (m.kind === 'point') {
      const dd = m.lat.toFixed(6) + ', ' + m.lng.toFixed(6);
      h += row('عشري', dd, dd) + row('DMS', G.toDMS(m.lat, m.lng), G.toDMS(m.lat, m.lng)) + row('UTM', G.toUTM(m.lat, m.lng).str, G.toUTM(m.lat, m.lng).str);
      const ef = (f.properties.fields || []).find((kv) => kv.k === 'الارتفاع (م)');
      h += '<div><span>الارتفاع</span><b id="edElev">' + (ef ? esc(ef.v) + ' م ' : '') + '<button class="link" id="edElevBtn">' + (ef ? 'تحديث' : 'جلب الارتفاع ⛰') + '</button></b></div>';
    } else if (m.kind === 'line') {
      h += row('الطول', G.fmtLen(m.length)) + row('المسافة المستقيمة', G.fmtLen(m.straight)) +
        row('معامل التعرّج', m.straight ? (m.length / m.straight).toFixed(2) : '—') + row('الاتجاه العام', G.nf(m.bearing, 0) + '°') + row('عدد النقاط', m.vertices);
      h += '<div><span>مقطع الارتفاع</span><b><button class="link" id="edProfileBtn">رسم المقطع 📈</button></b></div>';
    } else {
      h += row('المساحة', G.fmtArea(m.area)) + row('بالمتر المربع', G.nf(m.area, 0) + ' م²') + row('بالهكتار', G.nf(m.area / 1e4, 3)) +
        row('المحيط', G.fmtLen(m.perimeter)) + row('عدد الرؤوس', m.vertices) + row('المركز', m.centroid.lat.toFixed(6) + ', ' + m.centroid.lng.toFixed(6), m.centroid.lat.toFixed(6) + ', ' + m.centroid.lng.toFixed(6));
    }
    $('#edMeasure').innerHTML = h;
    if ($('#edElevBtn')) $('#edElevBtn').onclick = async () => {
      $('#edElev').textContent = '…';
      try {
        const [e] = await Fx.elevation([{ lat: m.lat, lng: m.lng }]);
        $('#edElev').textContent = G.nf(e, 0) + ' م';
        const fields = (f.properties.fields || []).filter((kv) => kv.k !== 'الارتفاع (م)').concat([{ k: 'الارتفاع (م)', v: String(Math.round(e)) }]);
        Fx.update(f.id, { properties: { fields } }, { keepLayer: true });
        renderFields();
      } catch (err) { $('#edElev').textContent = 'تعذّر'; MC.toast('تعذّر جلب الارتفاع: ' + err.message, 'err'); }
    };
    if ($('#edProfileBtn')) $('#edProfileBtn').onclick = () => drawProfile(f);
    $('#edMeasure').onclick = (e) => {
      const b = e.target.closest('[data-copy]');
      if (b) navigator.clipboard.writeText(b.dataset.copy).then(() => MC.toast('نُسخ'));
    };
  }

  async function drawProfile(f) {
    const box = $('#edProfile');
    box.innerHTML = '<div class="muted">جارٍ جلب الارتفاعات…</div>';
    const pts = G.sampleLine(Fx.coords(f), 100);
    try {
      const el = await Fx.elevation(pts);
      const W = 290, H = 120, P = 6;
      const mn = Math.min(...el), mx = Math.max(...el), span = Math.max(1, mx - mn);
      const total = pts[pts.length - 1].d;
      let gain = 0, loss = 0;
      for (let i = 1; i < el.length; i++) { const d = el[i] - el[i - 1]; if (d > 0) gain += d; else loss -= d; }
      const X = (d) => P + (d / total) * (W - 2 * P), Y = (e) => H - 18 - ((e - mn) / span) * (H - 34);
      const line = pts.map((p, i) => (i ? 'L' : 'M') + X(p.d).toFixed(1) + ' ' + Y(el[i]).toFixed(1)).join(' ');
      box.innerHTML =
        '<svg viewBox="0 0 ' + W + ' ' + H + '" class="profile"><defs><linearGradient id="pg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3df5c8" stop-opacity=".45"/><stop offset="1" stop-color="#3df5c8" stop-opacity="0"/></linearGradient></defs>' +
        '<path d="' + line + ' L' + X(total) + ' ' + (H - 18) + ' L' + X(0) + ' ' + (H - 18) + 'Z" fill="url(#pg)"/><path d="' + line + '" fill="none" stroke="#3df5c8" stroke-width="2"/>' +
        '<text x="' + (W - P) + '" y="12" text-anchor="end">' + Math.round(mx) + ' م</text><text x="' + (W - P) + '" y="' + (H - 22) + '" text-anchor="end">' + Math.round(mn) + ' م</text>' +
        '<text x="' + P + '" y="' + (H - 4) + '">0</text><text x="' + (W - P) + '" y="' + (H - 4) + '" text-anchor="end">' + G.fmtLen(total) + '</text></svg>' +
        '<div class="kv">' + row('أدنى / أعلى', Math.round(mn) + ' / ' + Math.round(mx) + ' م') + row('صعود تراكمي', '+' + Math.round(gain) + ' م') + row('نزول تراكمي', '−' + Math.round(loss) + ' م') + row('متوسط الميل', ((Math.abs(el[el.length - 1] - el[0]) / total) * 100).toFixed(1) + '%') + '</div>' +
        '<p class="tip">المصدر: Open-Meteo (نموذج Copernicus DEM بدقة ~90 م)</p>';
    } catch (err) { box.innerHTML = '<div class="muted">تعذّر جلب الارتفاعات: ' + esc(err.message) + '</div>'; }
  }

  function renderFields() {
    const f = Fx.get(edFeature.id);
    const fields = f.properties.fields || [];
    const box = $('#edFields');
    box.innerHTML = fields.length ? fields.map((kv, i) =>
      '<div class="field" data-i="' + i + '"><input class="fk" value="' + esc(kv.k) + '" dir="auto"><input class="fv" value="' + esc(kv.v) + '" dir="auto" placeholder="القيمة"><button class="mini del" title="حذف">×</button></div>').join('')
      : '<div class="empty">أضف حقولاً مثل الحقبة والحالة والمصدر</div>';
    const read = () => $$('.field', box).map((r) => ({ k: $('.fk', r).value, v: $('.fv', r).value }));
    box.onfocusin = () => Fx.snapshot();
    box.oninput = () => Fx.update(f.id, { properties: { fields: read() } }, { noUndo: true, keepLayer: true });
    box.onclick = (e) => {
      if (!e.target.classList.contains('del')) return;
      e.target.closest('.field').remove();
      Fx.update(f.id, { properties: { fields: read() } }, { keepLayer: true });
      renderFields();
    };
  }

  async function renderPhotos() {
    const f = Fx.get(edFeature.id);
    const box = $('#edPhotos');
    const ids = f.properties.photos || [];
    if (!ids.length) { box.innerHTML = '<div class="empty">لا توجد صور ميدانية</div>'; return; }
    box.innerHTML = ids.map((pid) => '<div class="ph" data-pid="' + pid + '"><img alt=""><button class="mini del" title="حذف">×</button></div>').join('');
    for (const el of $$('.ph', box)) {
      const url = await Fx.photoURL(el.dataset.pid);
      if (url) $('img', el).src = url; else el.classList.add('missing');
    }
    box.onclick = (e) => {
      const ph = e.target.closest('.ph');
      if (!ph) return;
      if (e.target.classList.contains('del')) {
        Fx.update(f.id, { properties: { photos: ids.filter((x) => x !== ph.dataset.pid) } }, { keepLayer: true });
        DB.del('photos', ph.dataset.pid);
        renderPhotos();
        return;
      }
      $('#photoView').src = $('img', ph).src;
      $('#photoCaption').textContent = f.properties.name;
      U.openModal('#photoModal');
    };
  }

  // ---- extraction bridge ---------------------------------------------------
  function extractFor(f) {
    const c = Fx.coords(f);
    if (f.geometry.type === 'Polygon' && c.length === 4) S.set(c.map((p) => L.latLng(p.lat, p.lng)), 'quad');
    else {
      const z = 22;
      const P = c.map((p) => G.project(p.lat, p.lng, z));
      let x0 = Math.min(...P.map((p) => p.x)), x1 = Math.max(...P.map((p) => p.x));
      let y0 = Math.min(...P.map((p) => p.y)), y1 = Math.max(...P.map((p) => p.y));
      const minPx = 150 / G.gsd(c[0].lat, z); // at least ~150 m
      const pad = Math.max((x1 - x0) * 0.12, (y1 - y0) * 0.12, minPx / 2);
      x0 -= pad; x1 += pad; y0 -= pad; y1 += pad;
      const pts = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => { const u = G.unproject(x, y, z); return L.latLng(u.lat, u.lng); });
      S.set(pts, 'rect');
    }
    st.drawFx = true;
    $('#drawFx').checked = true;
    UI.setTab('extract');
    U.zoomToSel();
    MC.toast('جاهز للاستخراج — اختر الدقة ثم اضغط «استخراج الصورة»');
  }
  UI.extractFor = extractFor;

  // ---- context menu --------------------------------------------------------
  const menu = $('#ctxMenu');
  let ctxLL = null;
  map.on('contextmenu', (e) => {
    if (Fx.tool) return;
    ctxLL = e.latlng;
    $('#ctxCoord').textContent = G.fmtCoord(ctxLL.lat, ctxLL.lng, Fx.coordFmt);
    const pt = e.containerPoint;
    menu.style.left = Math.min(pt.x, window.innerWidth - 230) + 'px';
    menu.style.top = Math.min(pt.y, window.innerHeight - 200) + 'px';
    menu.classList.add('open');
  });
  ['click', 'movestart', 'zoomstart'].forEach((ev) => map.on(ev, () => menu.classList.remove('open')));
  document.addEventListener('click', (e) => { if (!e.target.closest('#ctxMenu')) menu.classList.remove('open'); });
  menu.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || !ctxLL) return;
    menu.classList.remove('open');
    const a = b.dataset.act;
    if (a === 'point') { UI.setTab('features'); Fx.addPointAt(ctxLL.lat, ctxLL.lng); }
    if (a === 'copy') navigator.clipboard.writeText(G.fmtCoord(ctxLL.lat, ctxLL.lng, Fx.coordFmt)).then(() => MC.toast('نُسخت الإحداثيات'));
    if (a === 'elev') {
      try { const [el] = await Fx.elevation([ctxLL]); MC.toast('الارتفاع هنا: ' + G.nf(el, 0) + ' م فوق سطح البحر', 'ok', 5000); }
      catch (err) { MC.toast('تعذّر جلب الارتفاع', 'err'); }
    }
    if (a === 'extract') { Fx.select(null); extractFor({ geometry: { type: 'Point', coordinates: [ctxLL.lng, ctxLL.lat] }, properties: {} }); }
  });

  // ---- coordinate format ---------------------------------------------------
  const FMTS = ['dd', 'dms', 'utm'], FMT_L = { dd: 'DD', dms: 'DMS', utm: 'UTM' };
  Fx.coordFmt = st.coordFmt || 'dd';
  $('#coordFmtBtn').textContent = FMT_L[Fx.coordFmt];
  $('#coordFmtBtn').addEventListener('click', () => {
    Fx.coordFmt = st.coordFmt = FMTS[(FMTS.indexOf(Fx.coordFmt) + 1) % 3];
    $('#coordFmtBtn').textContent = FMT_L[Fx.coordFmt];
    buildList();
    if (edFeature) renderMeasure();
    U.save();
  });

  // ---- search results → landmark ----------------------------------------
  UI.addFromSearch = (lat, lng, name) => { UI.setTab('features'); Fx.addPointAt(lat, lng, { name }); };

  // ---- keyboard ------------------------------------------------------------
  UI.onKey = function (e) {
    if (document.querySelector('.modal.open')) return false;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? Fx.redo() : Fx.undo(); return true; }
    if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); Fx.redo(); return true; }
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    if (k === 'escape') { if (Fx.cancelTool()) return true; if (Fx.selectedId) { Fx.select(null); return true; } return false; }
    const tools = { m: 'point', l: 'line', a: 'area', d: 'ruler' };
    if (tools[k]) { $('#fxToolbar [data-tool="' + tools[k] + '"]').click(); return true; }
    if (k === 'v') { Fx.cancelTool(); return true; }
    if (k === 'delete' && Fx.selectedId) { $('#edDel') && $('#edDel').click(); return true; }
    return false;
  };

  // ---- wiring --------------------------------------------------------------
  Fx.onSelect = (f) => {
    if (f && st.tab !== 'features') UI.setTab('features');
    renderEditor(f);
    buildList();
  };
  Fx.onChange = (why) => {
    buildStats();
    buildChips();
    buildList();
    $('#fxUndo').disabled = !Fx.canUndo();
    $('#fxRedo').disabled = !Fx.canRedo();
    if (why === 'project' || why === 'import' || why === 'remove' || why === 'add') fillProjects();
    if (why === 'folders' && edFeature && Fx.get(edFeature.id) && $('#edFolder')) $('#edFolder').value = Fx.get(edFeature.id).properties.folder || '';
    if (edFeature && (why === 'update' || why === 'undo')) {
      if (!Fx.get(edFeature.id)) renderEditor(null);
      else if (why === 'undo' || why === 'cats') renderEditor(Fx.get(edFeature.id));
      else renderMeasure();
    }
    if (why === 'cats' && edFeature) renderEditor(Fx.get(edFeature.id));
    if (st.drawFx) U.refreshExportInfo && U.refreshExportInfo();
  };

  // boot
  st.fxLabels = st.fxLabels !== false;
  Fx.labels = st.fxLabels;
  $('#fxLabelsBtn').classList.toggle('on', st.fxLabels);
  $('#drawFx').checked = !!st.drawFx;
  $('#drawFxLabels').checked = st.drawFxLabels !== false;
  $('#drawFx').addEventListener('change', (e) => { st.drawFx = e.target.checked; U.save(); });
  $('#drawFxLabels').addEventListener('change', (e) => { st.drawFxLabels = e.target.checked; U.save(); });
  UI.setTab(st.tab || 'features');
  Fx.boot().then(() => {
    fillProjects();
    if (!st.selection && Fx.project.features.length) fitAll();
  });
})(window.MC);
