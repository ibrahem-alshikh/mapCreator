/* mapCreator — large export dialog: overview, 1:1 quality inspector, streaming / parts output */
(function (MC) {
  'use strict';
  const { G, BX, S, E } = MC;
  const U = MC.util, st = MC.state;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const UI = {};
  MC.BigUI = UI;

  let full = null, ov = null, base = null, buildAbort = null, inspAbort = null, runAbort = null, lastInspect = null;
  let mode = 'png', inspK = 1, worldFile = null, laid = null;

  // ---- map layout elements (compass, scale, legend, grid, frame…) ----------
  const Lay = MC.Lay, LO = () => MC.LayUI.state();
  const layOn = () => !!(laid && Lay.any(LO()));
  // the job as it will be written: the map alone, or the whole page with its layout
  const eff = () => (layOn() ? BX.withLayout(full, laid, Object.assign({}, LO())) : full);
  function prepLayout() {
    laid = Lay.prepare({ toPx: BX.toPx(full), outW: full.outW, outH: full.outH, plan: full.plan }, S.pts, optsFor(),
      (what) => { if (what !== 'font' || layOn()) refreshLayout(); });
  }
  function composeOverview() {
    if (!ov) return null;
    if (!layOn()) return ov.canvas;
    const d2 = Object.assign({}, laid, { toPx: BX.toPx(ov.job), mpp: laid.mpp * ov.ratio });
    return Lay.compose(ov.canvas, d2, LO()).canvas;
  }
  function refreshLayout() {
    if (!full) return;
    lastInspect = null;
    base = composeOverview();
    info();
    drawOverview();
    if (ov) { const J = eff(); inspect(J.outW / 2, J.outH / 2); }
  }
  MC.LayUI.mount($('#bigLay'), refreshLayout, () => !(st.drawFx && MC.Fx && MC.Fx.project && MC.Fx.project.features.length));

  const fmtTime = (s) => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return (h ? h + ' س ' : '') + m + ' د ' + (s % 60) + ' ث'; };

  UI.open = function () {
    if (S.pts.length !== 4) return;
    U.openModal('#bigModal');
    MC.LayUI.sync();
    fillZoom();
    setRunning(false);
    $('#bigDone').hidden = true;
    build();
  };

  function fillZoom() {
    const sel = $('#bigZoom');
    sel.innerHTML = '';
    for (let z = 12; z <= 22; z++) {
      const p = E.plan(S.pts, z, st);
      const o = document.createElement('option');
      o.value = z;
      o.textContent = 'z' + z + ' · ' + G.fmtGsd(p.gsd) + ' · ' + G.fmtPx(p.outW, p.outH) + (p.huge ? ' (يتجاوز الحد)' : '');
      sel.appendChild(o);
    }
    sel.value = st.zoom;
  }
  $('#bigZoom').addEventListener('change', (e) => { U.setZoom(+e.target.value); build(); });

  function optsFor() {
    return Object.assign({}, st, { fmt: mode === 'png' ? 'png' : $('#partFmt').value });
  }

  async function build() {
    if (buildAbort) buildAbort.abort();
    buildAbort = new AbortController();
    const signal = buildAbort.signal;
    full = BX.prepare(S.pts, optsFor(), st.zoom);
    ov = null;
    prepLayout();
    info();
    $('#ovWrap').classList.add('loading');
    $('#ovTip').textContent = 'جارٍ تجهيز المعاينة العامة…';
    try {
      ov = await BX.overview(full, S.pts, optsFor(), 1400, signal);
      base = composeOverview();
      drawOverview();
      $('#ovTip').textContent = 'انقر في أي مكان على المعاينة لرؤية الجودة الحقيقية 1:1 في تلك النقطة';
      const J = eff();
      inspect(J.outW / 2, J.outH / 2);
    } catch (e) {
      if (e.name !== 'AbortError') { $('#ovTip').textContent = 'تعذّرت المعاينة: ' + e.message; }
    } finally {
      $('#ovWrap').classList.remove('loading');
    }
  }

  function drawOverview() {
    if (!base) return;
    const cv = $('#ovCanvas');
    cv.width = base.width; cv.height = base.height;
    const c = cv.getContext('2d');
    c.clearRect(0, 0, cv.width, cv.height);
    c.drawImage(base, 0, 0);
    const r = 1 / ov.ratio;
    if (mode === 'parts') {
      const P = +$('#partSize').value * r;
      c.strokeStyle = 'rgba(255,209,102,.9)'; c.lineWidth = 1.5; c.setLineDash([6, 4]);
      c.font = '600 12px "IBM Plex Sans Arabic", sans-serif'; c.fillStyle = '#ffd166';
      let n = 0;
      for (let y = 0; y < cv.height; y += P) for (let x = 0; x < cv.width; x += P) {
        c.strokeRect(x, y, Math.min(P, cv.width - x), Math.min(P, cv.height - y));
        if (P > 34) c.fillText(String(++n), x + 5, y + 15);
      }
      c.setLineDash([]);
    }
    if (lastInspect) {
      const s = 320 / inspK;
      c.strokeStyle = '#3df5c8'; c.lineWidth = 2;
      c.strokeRect(lastInspect.ox * r, lastInspect.oy * r, Math.max(4, s * r), Math.max(4, s * r));
    }
  }

  function info() {
    const p = full.plan, J = eff(), est = BX.estimate(J);
    const P = +$('#partSize').value, parts = Math.ceil(J.outW / P) * Math.ceil(J.outH / P);
    const ram = J.outW * J.outH * 4;
    $('#bigInfo').innerHTML =
      '<div><span>الأبعاد</span><b dir="ltr">' + G.fmtPx(J.outW, J.outH) + ' px</b></div>' +
      '<div><span>الحجم</span><b dir="ltr">' + G.nf((J.outW * J.outH) / 1e6, 0) + ' MP</b></div>' +
      '<div><span>الدقة الأرضية</span><b>' + G.fmtGsd(p.gsd) + ' / بكسل</b></div>' +
      '<div><span>البلاطات</span><b>' + G.nf(p.tiles) + '</b></div>' +
      '<div><span>يحتاج كصورة واحدة بالذاكرة</span><b class="bad">' + G.fmtBytes(ram) + '</b></div>' +
      '<div><span>يحتاج بالتقسيم</span><b class="good">≈ ' + G.fmtBytes(BLOCK_MEM) + ' فقط</b></div>' +
      (mode === 'png'
        ? '<div><span>حجم الملف التقريبي</span><b>~' + G.fmtBytes(est.png) + '</b></div>'
        : '<div><span>عدد الأجزاء</span><b>' + G.nf(parts) + ' × ' + P + 'px</b></div><div><span>الحجم التقريبي</span><b>~' + G.fmtBytes($('#partFmt').value === 'png' ? est.png : est.jpg) + '</b></div>') +
      (p.s > 1 ? '<div class="warn"><span>تنبيه</span><b>مكبّر رقمياً ×' + p.s + ' (أعلى من الدقة الأصلية)</b></div>' : '') +
      (p.huge ? '<div class="err"><span>الحد</span><b>أكبر من 12 غيغابكسل — اختر دقة أقل</b></div>' : '');
    $('#bigStart').disabled = p.huge;
    $('#bigStartSub').textContent = mode === 'png' ? 'PNG · ' + G.fmtPx(J.outW, J.outH) : G.nf(parts) + ' جزء · ' + $('#partFmt').selectedOptions[0].text;
    const canDisk = mode === 'png' ? !!window.showSaveFilePicker : !!window.showDirectoryPicker;
    $('#bigModeTip').innerHTML = mode === 'png'
      ? 'تُكتب الصورة على القرص مباشرةً شريطاً بعد شريط، فلا يمتلئ الذاكرة مهما كبرت. تُفتح في QGIS و Photoshop و GIMP؛ بعض عارضات الصور البسيطة لا تفتح الصور الضخمة جداً.'
        + (canDisk ? '' : '<br><b class="bad">متصفحك لا يدعم الكتابة المباشرة على القرص — استخدم Chrome أو Edge، أو اختر «أجزاء».</b>')
      : 'تُحفظ الأجزاء مرقّمة داخل مجلد تختاره، مع ملف <b dir="ltr">_mosaic.vrt</b> يجمعها كصورة واحدة متصلة في QGIS/GDAL، وملفات إسناد جغرافي لكل جزء.'
        + (canDisk ? '' : '<br><b class="bad">متصفحك لا يدعم اختيار مجلد — ستُنزَّل الأجزاء واحداً تلو الآخر.</b>');
  }
  const BLOCK_MEM = 1024 * 512 * 4 * 6 + 520 * 256 * 256 * 4;

  // ---- inspector -----------------------------------------------------------
  $('#ovCanvas').addEventListener('click', (e) => {
    if (!ov) return;
    const r = e.target.getBoundingClientRect();
    const J = eff();
    inspect(((e.clientX - r.left) / r.width) * J.outW, ((e.clientY - r.top) / r.height) * J.outH);
  });
  $$('#inspZoom button').forEach((b) => b.addEventListener('click', () => {
    inspK = +b.dataset.k;
    $$('#inspZoom button').forEach((x) => x.classList.toggle('on', x === b));
    if (lastInspect) inspect(lastInspect.cx, lastInspect.cy);
  }));
  async function inspect(cx, cy) {
    if (inspAbort) inspAbort.abort();
    inspAbort = new AbortController();
    const size = Math.round(320 / inspK);
    $('#inspLabel').textContent = 'جارٍ التحميل…';
    try {
      const r = await BX.inspect(eff(), cx, cy, size, inspAbort.signal);
      lastInspect = { cx, cy, ox: r.ox, oy: r.oy };
      const c = $('#inspCanvas').getContext('2d');
      c.imageSmoothingEnabled = false;
      c.fillStyle = '#0b1220'; c.fillRect(0, 0, 320, 320);
      c.drawImage(r.canvas, 0, 0, r.canvas.width * inspK, r.canvas.height * inspK);
      const m = G.gsd(S.center().lat, full.z) * size;
      $('#inspLabel').textContent = 'الجودة الحقيقية ' + (inspK === 1 ? '1:1' : '×' + inspK) + ' · المربع ≈ ' + G.fmtLen(m);
      drawOverview();
    } catch (e) { if (e.name !== 'AbortError') $('#inspLabel').textContent = 'تعذّر: ' + e.message; }
  }

  // ---- mode ----------------------------------------------------------------
  $$('#bigMode button').forEach((b) => b.addEventListener('click', () => {
    mode = b.dataset.v;
    $$('#bigMode button').forEach((x) => x.classList.toggle('on', x === b));
    $('#partsOpts').hidden = mode !== 'parts';
    full = BX.prepare(S.pts, optsFor(), st.zoom, full);
    info();
    drawOverview();
  }));
  ['#partSize', '#partFmt'].forEach((s) => $(s).addEventListener('change', () => { info(); drawOverview(); }));

  // ---- run -----------------------------------------------------------------
  function setRunning(on) {
    $('#bigProg').hidden = !on;
    $('#bigStart').hidden = on;
    $$('#bigMode button, #bigZoom, #partSize, #partFmt, #bigLay input, #bigLay button').forEach((el) => (el.disabled = on));
    window.onbeforeunload = on ? () => 'الاستخراج جارٍ' : null;
  }
  function baseName() {
    const c = S.center();
    return 'mapcreator_z' + st.zoom + '_' + c.lat.toFixed(5) + '_' + c.lng.toFixed(5);
  }

  $('#bigStart').addEventListener('click', async () => {
    const name = baseName();
    let sink;
    // the save/folder picker must open directly from the click
    try {
      sink = mode === 'png' ? await BX.fileSink(name + '.png', 'image/png', 'png') : await BX.dirSink(name);
    } catch (e) { if (e.name !== 'AbortError') MC.toast('تعذّر فتح مكان الحفظ: ' + e.message, 'err'); return; }
    if (mode === 'png' && !sink.disk && eff().outW * eff().outH > 150e6) {
      if (!confirm('متصفحك لا يكتب على القرص مباشرة؛ سيُجمَّع الملف (~' + G.fmtBytes(BX.estimate(eff()).png) + ') في الذاكرة وقد يتوقف. متابعة؟')) return;
    }
    if (buildAbort) buildAbort.abort();
    if (inspAbort) inspAbort.abort();
    let job = BX.prepare(S.pts, optsFor(), st.zoom, full);
    runAbort = new AbortController();
    setRunning(true);
    if (layOn()) {
      $('#bigText').textContent = 'جارٍ تجهيز عناصر الخريطة…';
      await laid.ready;
      job = BX.withLayout(job, laid, Object.assign({}, LO()));
    }
    $('#bigDone').hidden = true;
    const t0 = performance.now();
    const totalBlocks = mode === 'png' ? BX.estimate(job).blocks
      : (() => { const P = +$('#partSize').value; let n = 0; for (let y = 0; y < job.outH; y += P) for (let x = 0; x < job.outW; x += P) n += Math.ceil(Math.min(P, job.outW - x) / 1024) * Math.ceil(Math.min(P, job.outH - y) / 1024); return n; })();
    const onProg = (p) => {
      const s = p.stats, el = (performance.now() - t0) / 1000, frac = s.blocks / totalBlocks;
      $('#bigFill').style.width = (frac * 100).toFixed(2) + '%';
      $('#bigText').innerHTML =
        '<b>' + (frac * 100).toFixed(1) + '%</b> · ' + (p.phase === 'parts' ? 'الجزء ' + p.part + ' / ' + p.parts + ' · ' : '') +
        'البلاطات ' + G.nf(s.loaded) + (s.failed ? ' <span class="bad">(فشل ' + s.failed + ')</span>' : '') +
        ' · كُتب ' + G.fmtBytes(s.bytes) + '<br>مضى ' + fmtTime(el) + (frac > 0.01 ? ' · المتبقي ≈ ' + fmtTime((el / frac) * (1 - frac)) : '');
    };
    try {
      let r;
      if (mode === 'png') r = await BX.writePNG(job, sink, onProg, runAbort.signal);
      else r = await BX.writeParts(job, sink, name, { partSize: +$('#partSize').value, partFmt: $('#partFmt').value, quality: st.quality, crop: st.crop }, onProg, runAbort.signal);
      const secs = (performance.now() - t0) / 1000;
      worldFile = (!job.warp && mode === 'png') ? { name: name + '.pgw', text: E.worldFile(job.plan, { ox: job.offX || 0, oy: job.offY || 0 }) } : null;
      $('#bigDone').hidden = false;
      $('#bigDoneText').innerHTML = '✓ اكتمل خلال ' + fmtTime(secs) + ' — ' + (mode === 'png' ? 'حُفظ <b dir="ltr">' + (sink.name || name + '.png') + '</b>' : 'حُفظ ' + r.parts + ' جزء في <b dir="ltr">' + sink.name + '</b>') +
        (r.stats.failed ? '<br><span class="bad">تعذّر تحميل ' + r.stats.failed + ' بلاطة (مناطق سوداء محتملة)</span>' : '') + (r.errs.length ? '<br><span class="bad">تحذير الفلاتر: ' + r.errs[0] + '</span>' : '');
      $('#bigWorld').hidden = !worldFile;
      MC.toast('اكتمل الاستخراج الكبير ✓', 'ok', 5000);
    } catch (e) {
      if (e.name === 'AbortError') MC.toast('أُلغي الاستخراج');
      else MC.toast('فشل الاستخراج: ' + e.message, 'err', 7000);
    } finally {
      setRunning(false);
      runAbort = null;
    }
  });
  $('#bigCancel').addEventListener('click', () => runAbort && runAbort.abort());
  $('#bigWorld').addEventListener('click', () => worldFile && U.download(new Blob([worldFile.text]), worldFile.name));
  $('#bigModal [data-close]').addEventListener('click', () => {
    if (runAbort) runAbort.abort();
    if (buildAbort) buildAbort.abort();
    if (inspAbort) inspAbort.abort();
  });
})(window.MC);
