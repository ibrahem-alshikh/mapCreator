/* mapCreator — cartographic layout for exported images:
   title & subtitle, north arrow, scale bar, legend, frame, coordinate grid,
   locator (inset) map and source / metadata block.  Every element is optional.
   Composition is synchronous over the already-rendered image, so toggling an
   element in the result dialog re-draws instantly (only the inset tiles and the
   centre elevation are fetched once, in the background). */
(function (MC) {
  'use strict';
  const G = MC.G, T = MC.T;
  const Lay = {};
  const FONT = "'IBM Plex Sans Arabic', 'Segoe UI', Tahoma, sans-serif";
  const t = (s) => (MC.t ? MC.t(s) : s);
  const rtl = () => MC.lang !== 'en';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

  Lay.KEYS = ['title', 'north', 'scale', 'legend', 'grid', 'frame', 'inset', 'meta'];
  Lay.any = (o) => !!o && Lay.KEYS.some((k) => o[k]);

  // ---- geometry shared by every element ---------------------------------------
  // r: export result {canvas, toPx, plan}; pts: selection corners; opts: export options
  Lay.prepare = function (r, pts, opts, onReady) {
    const lats = pts.map((p) => p.lat), lngs = pts.map((p) => p.lng);
    const b = { s: Math.min(...lats), n: Math.max(...lats), w: Math.min(...lngs), e: Math.max(...lngs) };
    const c = { lat: (b.s + b.n) / 2, lng: (b.w + b.e) / 2 };
    const span = Math.max(b.n - b.s, (b.e - b.w) * Math.cos((c.lat * Math.PI) / 180), 1e-6);
    const toPx = r.toPx;
    const p0 = toPx(c.lat, c.lng);
    const dl = span / 20;
    const pN = toPx(c.lat + dl, c.lng), pE = toPx(c.lat, c.lng + dl);
    const north = Math.atan2(pN.x - p0.x, -(pN.y - p0.y)); // 0 = north is straight up
    const mpp = G.distance(c, { lat: c.lat, lng: c.lng + dl }) / Math.hypot(pE.x - p0.x, pE.y - p0.y);
    const d = { pts, b, c, span, toPx, north, mpp, plan: r.plan, opts, elev: null, inset: null };

    // legend items: categories × geometry types of visible features inside the area
    d.legend = [];
    if (opts.drawFx && MC.Fx && MC.Fx.project) {
      const seen = new Map();
      MC.Fx.project.features.forEach((f) => {
        if (MC.Fx.isVisible && !MC.Fx.isVisible(f)) return;
        const fb = MC.Fx.bounds(f);
        if (fb.getSouth() > b.n || fb.getNorth() < b.s || fb.getWest() > b.e || fb.getEast() < b.w) return;
        const cat = MC.Fx.cat(f.properties.cat), key = cat.id + '|' + f.geometry.type;
        if (!seen.has(key)) seen.set(key, { type: f.geometry.type, color: cat.color, icon: cat.icon, name: cat.name });
      });
      d.legend = Array.from(seen.values());
      const perCat = {};
      d.legend.forEach((i) => (perCat[i.name] = (perCat[i.name] || 0) + 1));
      d.legend.forEach((i) => { if (perCat[i.name] > 1) i.name += ' — ' + MC.Fx.TYPE[i.type].label; });
    }

    // background: fonts, centre elevation, locator map
    (async () => { try { await document.fonts.load('600 20px "IBM Plex Sans Arabic"'); onReady && onReady('font'); } catch (e) {} })();
    MC.Fx.elevation([c]).then((e) => { d.elev = e[0]; onReady && onReady('elev'); }).catch(() => {});
    buildInset(d, 512).then((ins) => { d.inset = ins; onReady && onReady('inset'); }).catch(() => {});
    return d;
  };

  async function buildInset(d, size) {
    const prov = T.find('Esri.WorldStreetMap');
    const P = d.pts.map((p) => G.project(p.lat, p.lng, 0));
    const ext = Math.max(Math.max(...P.map((p) => p.x)) - Math.min(...P.map((p) => p.x)), Math.max(...P.map((p) => p.y)) - Math.min(...P.map((p) => p.y)), 1e-9);
    const zi = clamp(Math.floor(Math.log2(size / 8 / ext)), 1, 15);
    const cp = G.project(d.c.lat, d.c.lng, zi), n = Math.pow(2, zi);
    const x0 = cp.x - size / 2, y0 = cp.y - size / 2;
    const cv = canvas(size, size), ctx = cv.getContext('2d');
    ctx.fillStyle = '#dfe6ee';
    ctx.fillRect(0, 0, size, size);
    const jobs = [];
    for (let ty = Math.floor(y0 / 256); ty <= Math.floor((y0 + size - 1) / 256); ty++) {
      if (ty < 0 || ty >= n) continue;
      for (let tx = Math.floor(x0 / 256); tx <= Math.floor((x0 + size - 1) / 256); tx++) {
        const wx = ((tx % n) + n) % n;
        jobs.push(T.fetchOnce(T.url(prov, zi, wx, ty)).then((r) => { if (r && r.bmp) ctx.drawImage(r.bmp, tx * 256 - x0, ty * 256 - y0, 256, 256); }));
      }
    }
    await Promise.all(jobs);
    return { canvas: cv, zi, x0, y0, size };
  }

  // ---- composition --------------------------------------------------------------
  Lay.compose = function (img, d, o) {
    const W = img.width, H = img.height;
    const u = clamp(Math.max(W, H) / 1400, 0.6, 5);
    const dark = o.paper === 'dark';
    const C = {
      paper: dark ? '#0f1724' : '#ffffff', ink: dark ? '#e8eef7' : '#17202c', muted: dark ? '#93a3b8' : '#5b6b80',
      box: dark ? 'rgba(15,23,36,.86)' : 'rgba(255,255,255,.88)', line: dark ? 'rgba(232,238,247,.35)' : 'rgba(23,32,44,.25)',
    };
    const pad = Math.round(14 * u);
    const title = (o.titleText || '').trim() || (MC.Fx && MC.Fx.project ? MC.Fx.project.name : 'mapCreator');
    const sub = (o.subText || '').trim();
    const meta = o.meta ? metaItems(d, W, H) : [];

    // measure meta lines (wrapped) on a scratch context
    const sc = canvas(4, 4).getContext('2d');
    const metaFs = Math.round(12.5 * u);
    let metaLines = [];
    if (o.meta) {
      sc.font = metaFs + 'px ' + FONT;
      metaLines = wrap(sc, meta.items, W - 2 * pad, '   ·   ');
      metaLines.push({ small: true, text: meta.attr });
    }
    const gridM = o.grid && o.frame ? Math.round(34 * u) : 0;
    const m = o.frame ? Math.max(gridM, Math.round(16 * u)) : 0;
    const titleH = o.title ? Math.round((sub ? 78 : 54) * u) : 0;
    const metaH = o.meta ? Math.round(14 * u + metaLines.length * metaFs * 1.75 + 6 * u) : 0;
    const left = m, top = titleH + m;
    const CW = W + 2 * m, CH = top + H + m + metaH;
    const cv = canvas(CW, CH), ctx = cv.getContext('2d');
    if (CW !== W || CH !== H) { ctx.fillStyle = C.paper; ctx.fillRect(0, 0, CW, CH); }
    ctx.drawImage(img, left, top);
    const dir = rtl() ? 'rtl' : 'ltr';
    ctx.direction = dir;

    // image-space helpers
    const toImg = (lat, lng) => { const p = d.toPx(lat, lng); return { x: p.x + left, y: p.y + top }; };

    if (o.grid) drawGrid(ctx, d, { left, top, W, H, u, C, framed: !!o.frame, toImg });
    if (o.frame) {
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = Math.max(1.5, 2 * u);
      ctx.strokeRect(left - ctx.lineWidth / 2, top - ctx.lineWidth / 2, W + ctx.lineWidth, H + ctx.lineWidth);
      ctx.lineWidth = Math.max(1, 0.8 * u);
      const o2 = Math.round(5 * u);
      ctx.strokeRect(o2, o2, CW - 2 * o2, CH - 2 * o2);
    }

    // elements inside the image: legend (top-left), north (top-right), scale (bottom-left), inset (bottom-right)
    const box = { x: left, y: top, w: W, h: H };
    if (o.north) drawNorth(ctx, d.north, box.x + W - pad - 36 * u, box.y + pad + 36 * u, 34 * u, C);
    if (o.scale) drawScale(ctx, d.mpp, box, u, pad, C);
    if (o.inset && d.inset) drawInset(ctx, d, box, u, pad, C);
    if (o.legend && d.legend.length) drawLegend(ctx, d.legend, box, u, pad, C);

    if (o.title) {
      ctx.fillStyle = C.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.font = '700 ' + Math.round(26 * u) + 'px ' + FONT;
      ctx.fillText(title, CW / 2, Math.round((sub ? 38 : 36) * u) + (o.frame ? 4 * u : 0), CW - 4 * pad);
      if (sub) {
        ctx.fillStyle = C.muted;
        ctx.font = Math.round(15 * u) + 'px ' + FONT;
        ctx.fillText(sub, CW / 2, Math.round(64 * u) + (o.frame ? 4 * u : 0), CW - 4 * pad);
      }
    }
    if (o.meta) {
      let y = top + H + m + Math.round(10 * u) + metaFs;
      ctx.textBaseline = 'alphabetic';
      metaLines.forEach((l) => {
        ctx.fillStyle = l.small ? C.muted : C.ink;
        ctx.font = (l.small ? Math.round(10.5 * u) : metaFs) + 'px ' + FONT;
        ctx.textAlign = rtl() ? 'right' : 'left';
        ctx.fillText(l.text, rtl() ? CW - left - pad * 0.6 : left + pad * 0.6, y, W - pad);
        y += metaFs * 1.75;
      });
      ctx.textAlign = rtl() ? 'left' : 'right';
      ctx.font = '600 ' + Math.round(11 * u) + 'px ' + FONT;
      ctx.fillStyle = C.muted;
      ctx.fillText('mapCreator', rtl() ? left + pad * 0.6 : CW - left - pad * 0.6, y - metaFs * 1.75);
    }
    return { canvas: cv, ox: left, oy: top };
  };

  // ---- elements ---------------------------------------------------------------
  function drawNorth(ctx, ang, cx, cy, R, C) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fillStyle = C.box; ctx.fill();
    ctx.lineWidth = Math.max(1, R / 24); ctx.strokeStyle = C.line; ctx.stroke();
    ctx.rotate(ang);
    const w = R * 0.26, tip = -R * 0.5, tail = R * 0.62;
    const tri = (pts, fill) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); };
    tri([[0, tip], [-w, 0], [0, 0]], '#e03131');
    tri([[0, tip], [w, 0], [0, 0]], '#a61e1e');
    tri([[0, tail], [-w, 0], [0, 0]], '#cfd6df');
    tri([[0, tail], [w, 0], [0, 0]], '#8592a3');
    ctx.fillStyle = C.ink;
    ctx.font = '700 ' + Math.round(R * 0.36) + 'px ' + FONT;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('N', 0, -R * 0.76);
    ctx.restore();
  }

  function drawScale(ctx, mpp, box, u, pad, C) {
    const target = box.w * 0.22 * mpp;
    const meters = G.niceNumber(target);
    const len = meters / mpp;
    const fmt = (v) => (meters >= 1000 ? +(v / 1000).toFixed(2) + ' ' + t('كم') : +v.toFixed(v < 10 ? 1 : 0) + ' ' + t('م'));
    const fs = Math.round(11.5 * u), bh = Math.round(7 * u);
    const bw = len + 2 * pad + fs * 2, h = bh + fs * 2.6 + pad * 0.6;
    const x = box.x + pad, y = box.y + box.h - pad - h;
    ctx.save();
    ctx.fillStyle = C.box; roundRect(ctx, x, y, bw, h, 6 * u); ctx.fill();
    const bx = x + pad + fs * 0.6, by = y + h - pad * 0.5 - bh;
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? C.paper : C.ink;
      ctx.fillRect(bx + (len / 4) * i, by, len / 4, bh);
    }
    ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(1, u * 0.8); ctx.strokeRect(bx, by, len, bh);
    ctx.fillStyle = C.ink; ctx.font = '600 ' + fs + 'px ' + FONT; ctx.textBaseline = 'bottom';
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.fillText('0', bx, by - 3 * u);
    ctx.fillText(fmt(meters / 2).replace(/ .*/, ''), bx + len / 2, by - 3 * u);
    ctx.fillText(fmt(meters), bx + len, by - 3 * u);
    ctx.restore();
  }

  function drawInset(ctx, d, box, u, pad, C) {
    const S = Math.round(clamp(Math.min(box.w, box.h) * 0.24, 110, 520));
    const x = box.x + box.w - pad - S, y = box.y + box.h - pad - S;
    const ins = d.inset, k = S / ins.size;
    ctx.save();
    ctx.fillStyle = C.paper; ctx.fillRect(x - 3 * u, y - 3 * u, S + 6 * u, S + 6 * u);
    ctx.drawImage(ins.canvas, x, y, S, S);
    const P = d.pts.map((p) => { const q = G.project(p.lat, p.lng, ins.zi); return { x: x + (q.x - ins.x0) * k, y: y + (q.y - ins.y0) * k }; });
    const ext = Math.max(...P.map((p) => p.x)) - Math.min(...P.map((p) => p.x));
    ctx.strokeStyle = '#e03131'; ctx.lineWidth = Math.max(1.5, 2.2 * u);
    ctx.beginPath(); P.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath();
    ctx.fillStyle = 'rgba(224,49,49,.25)'; ctx.fill(); ctx.stroke();
    if (ext < 8 * u) { // area too small to see: mark it
      const cx = x + S / 2, cy = y + S / 2;
      ctx.beginPath(); ctx.arc(cx, cy, 7 * u, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(1, u); ctx.strokeRect(x, y, S, S);
    ctx.restore();
  }

  function drawLegend(ctx, items, box, u, pad, C) {
    const fs = Math.round(12.5 * u), row = Math.round(fs * 1.75), sw = Math.round(20 * u);
    const shown = items.slice(0, 14);
    ctx.save();
    ctx.font = fs + 'px ' + FONT;
    const head = t('مفتاح الخريطة');
    const tw = Math.max(ctx.measureText(head).width * 1.1, ...shown.map((i) => ctx.measureText(i.icon + ' ' + t(i.name)).width));
    const w = Math.min(box.w * 0.45, tw + sw + pad * 2.4), h = pad * 1.2 + row * (shown.length + 1);
    const R = rtl();
    const y = box.y + pad, lx = box.x + pad; // top-left (the north arrow sits top-right)
    ctx.fillStyle = C.box; roundRect(ctx, lx, y, w, h, 6 * u); ctx.fill();
    ctx.strokeStyle = C.line; ctx.lineWidth = Math.max(1, 0.8 * u); ctx.stroke();
    ctx.textBaseline = 'middle';
    ctx.textAlign = R ? 'right' : 'left';
    ctx.fillStyle = C.ink; ctx.font = '700 ' + fs + 'px ' + FONT;
    ctx.fillText(head, R ? lx + w - pad * 0.8 : lx + pad * 0.8, y + pad * 0.6 + row / 2);
    ctx.font = fs + 'px ' + FONT;
    shown.forEach((it, i) => {
      const cy = y + pad * 0.6 + row * (i + 1.5);
      const sx = R ? lx + w - pad * 0.8 - sw : lx + pad * 0.8;
      ctx.strokeStyle = it.color; ctx.fillStyle = it.color;
      if (it.type === 'Point') { ctx.beginPath(); ctx.arc(sx + sw / 2, cy, sw * 0.32, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = Math.max(1, 1.5 * u); ctx.strokeStyle = '#fff'; ctx.stroke(); }
      else if (it.type === 'LineString') { ctx.lineWidth = Math.max(2, 3 * u); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(sx + 1, cy + sw * 0.2); ctx.lineTo(sx + sw - 1, cy - sw * 0.2); ctx.stroke(); }
      else { ctx.globalAlpha = 0.35; ctx.fillRect(sx, cy - sw * 0.32, sw, sw * 0.64); ctx.globalAlpha = 1; ctx.lineWidth = Math.max(1, 1.6 * u); ctx.strokeRect(sx, cy - sw * 0.32, sw, sw * 0.64); }
      ctx.fillStyle = C.ink;
      ctx.fillText(it.icon + ' ' + t(it.name), R ? sx - pad * 0.5 : sx + sw + pad * 0.5, cy, w - sw - pad * 2);
    });
    if (items.length > shown.length) { ctx.fillStyle = C.muted; ctx.fillText('…', R ? lx + pad : lx + w - pad, y + h - row / 2); }
    ctx.restore();
  }

  // graticule: lines inside the image, labels in the frame margin (or inside the edges)
  const STEPS = [1, 2, 5, 10, 15, 30].map((s) => s / 3600).concat([1, 2, 5, 10, 15, 30].map((s) => s / 60), [1, 2, 5, 10, 15, 30]);
  function fmtDeg(v, lat, step) {
    const h = lat ? (v >= 0 ? 'N' : 'S') : (v >= 0 ? 'E' : 'W');
    const a = Math.abs(v);
    if (step >= 1) return Math.round(a) + '°' + h;
    let deg = Math.floor(a), min = Math.floor((a - deg) * 60 + 1e-9), sec = Math.round(((a - deg) * 60 - min) * 3600 / 60);
    if (sec === 60) { sec = 0; min++; }
    if (min === 60) { min = 0; deg++; }
    if (step >= 1 / 60) return deg + '°' + String(Math.round((a - deg) * 60)).padStart(2, '0') + "'" + h;
    return deg + '°' + String(min).padStart(2, '0') + "'" + String(sec).padStart(2, '0') + '"' + h;
  }
  function drawGrid(ctx, d, g) {
    const { left, top, W, H, u, C, framed, toImg } = g;
    const latSpan = d.b.n - d.b.s, lngSpan = d.b.e - d.b.w;
    const step = STEPS.find((s) => s >= Math.max(latSpan, lngSpan) / 5) || 30;
    const ext = Math.max(latSpan, lngSpan) * 0.6 + step;
    const lines = [];
    for (let v = Math.ceil((d.b.w - ext) / step) * step; v <= d.b.e + ext; v += step) {
      const pts = [];
      for (let i = 0; i <= 48; i++) pts.push(toImg(d.b.s - ext + ((d.b.n - d.b.s + 2 * ext) * i) / 48, v));
      lines.push({ v, lat: false, pts });
    }
    for (let v = Math.ceil((d.b.s - ext) / step) * step; v <= d.b.n + ext; v += step) {
      const pts = [];
      for (let i = 0; i <= 48; i++) pts.push(toImg(v, d.b.w - ext + ((d.b.e - d.b.w + 2 * ext) * i) / 48));
      lines.push({ v, lat: true, pts });
    }
    ctx.save();
    ctx.beginPath(); ctx.rect(left, top, W, H); ctx.clip();
    lines.forEach((l) => {
      ctx.beginPath(); l.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = Math.max(1.6, 2.2 * u); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = Math.max(0.8, 1 * u); ctx.stroke();
    });
    ctx.restore();

    // labels where each line crosses the image edges
    const fs = Math.round(11 * u), tick = Math.round(6 * u);
    ctx.save();
    ctx.font = '600 ' + fs + 'px ' + FONT;
    ctx.direction = 'ltr';
    const edges = [
      { k: 'y', at: top, side: 'top' }, { k: 'y', at: top + H, side: 'bottom' },
      { k: 'x', at: left, side: 'left' }, { k: 'x', at: left + W, side: 'right' },
    ];
    lines.forEach((l) => {
      edges.forEach((e) => {
        if ((e.k === 'y') === l.lat) return; // meridians cross top/bottom, parallels cross left/right
        for (let i = 1; i < l.pts.length; i++) {
          const a = l.pts[i - 1], b = l.pts[i], av = a[e.k] - e.at, bv = b[e.k] - e.at;
          if (av * bv > 0 || av === bv) continue;
          const f = av / (av - bv), x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
          if (e.k === 'y' && (x < left + fs || x > left + W - fs)) break;
          if (e.k === 'x' && (y < top + fs || y > top + H - fs)) break;
          const label = fmtDeg(l.v, l.lat, step);
          ctx.save();
          ctx.translate(x, y);
          if (e.side === 'left') ctx.rotate(-Math.PI / 2);
          if (e.side === 'right') ctx.rotate(Math.PI / 2);
          const out = framed ? -1 : 1; // framed: outside the image; else just inside
          const dy = e.side === 'bottom' ? -out : out; // direction pointing away from the edge into the label area
          ctx.textAlign = 'center';
          ctx.textBaseline = dy > 0 ? 'top' : 'bottom';
          const ty = dy * (tick + 2 * u);
          if (framed) {
            ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(1, u);
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, dy * tick); ctx.stroke();
            ctx.fillStyle = C.ink;
          } else {
            const w = ctx.measureText(label).width + 6 * u;
            ctx.fillStyle = C.box; ctx.fillRect(-w / 2, dy > 0 ? 2 * u : -fs * 1.3 - 2 * u, w, fs * 1.3);
            ctx.fillStyle = C.ink;
          }
          ctx.fillText(label, 0, framed ? ty : dy * 3 * u);
          ctx.restore();
          break;
        }
      });
    });
    ctx.restore();
  }

  // ---- metadata -----------------------------------------------------------------
  function metaItems(d, W, H) {
    const p = d.plan, o = d.opts;
    let src = p.prov.name;
    if (p.prov.id === 'Esri.Wayback') {
      const sel = document.getElementById('waybackSel');
      if (sel && sel.selectedOptions[0]) src += ' — ' + sel.selectedOptions[0].textContent;
    }
    const deg = (d.north * 180) / Math.PI;
    const items = [
      t('المصدر') + ': ' + t(src),
      t('الدقة') + ': ' + t(G.fmtGsd(d.mpp)) + ' ' + t('لكل بكسل') + ' (z' + o.zoom + ')',
      t('الأبعاد الأرضية') + ': ' + t(G.fmtLen(W * d.mpp)) + ' × ' + t(G.fmtLen(H * d.mpp)),
      t('المساحة') + ': ' + t(G.fmtArea(G.area(d.pts))),
      t('المركز') + ': ' + G.fmtCoord(d.c.lat, d.c.lng, (MC.state && MC.state.coordFmt) || 'dd'),
    ];
    if (d.elev != null && isFinite(d.elev)) items.push(t('ارتفاع المركز') + ': ' + G.nf(d.elev) + ' ' + t('م فوق سطح البحر'));
    items.push(t('اتجاه الشمال') + ': ' + (Math.abs(deg) < 0.5 ? t('للأعلى') : (deg > 0 ? '+' : '') + G.nf(deg, 1) + '°'));
    items.push(t('نظام الإحداثيات') + ': WGS 84 / Web Mercator (EPSG:3857)');
    items.push(t('تاريخ الإخراج') + ': ' + new Date().toLocaleDateString(MC.lang === 'en' ? 'en-GB' : 'ar-SA-u-ca-gregory-nu-latn'));
    const attr = (p.prov.attribution || '').replace(/<[^>]+>/g, '').replace(/&copy;/g, '©').replace(/&mdash;/g, '—').replace(/&amp;/g, '&');
    return { items, attr };
  }
  function wrap(ctx, items, maxW, sep) {
    const lines = [];
    let cur = '';
    items.forEach((it) => {
      const next = cur ? cur + sep + it : it;
      if (cur && ctx.measureText(next).width > maxW) { lines.push({ text: cur }); cur = it; } else cur = next;
    });
    if (cur) lines.push({ text: cur });
    return lines;
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  MC.Lay = Lay;
})((window.MC = window.MC || {}));
