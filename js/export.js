/* mapCreator — high-resolution extraction (tile stitching, crop / mask / perspective warp) */
(function (MC) {
  'use strict';
  const G = MC.G, T = MC.T, F = MC.F;
  const E = {};
  E.MAX_SIDE = 16384;
  E.MAX_AREA = 200e6;
  E.BIG_AREA = 64e6;     // above this → tiled 'large export' engine
  E.HUGE = 12e9;         // practical ceiling (≈ 24 GB PNG)

  // Plan an export for the current selection at zoom z
  E.plan = function (pts, z, opts) {
    const prov = T.find(opts.providerId);
    const native = Math.min(opts.native, prov.maxNativeZoom + 4);
    const nz = Math.min(z, native);
    const s = Math.pow(2, z - nz);
    const P = pts.map((q) => G.project(q.lat, q.lng, z));
    const minX = Math.floor(Math.min(...P.map((p) => p.x)));
    const minY = Math.floor(Math.min(...P.map((p) => p.y)));
    const maxX = Math.ceil(Math.max(...P.map((p) => p.x)));
    const maxY = Math.ceil(Math.max(...P.map((p) => p.y)));
    const W = maxX - minX, H = maxY - minY;
    const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    let outW = W, outH = H;
    const axis = MC.S.isAxisRect();
    if (opts.crop === 'warp' && !axis) {
      outW = Math.round((d(P[0], P[1]) + d(P[3], P[2])) / 2);
      outH = Math.round((d(P[0], P[3]) + d(P[1], P[2])) / 2);
    }
    const ts = 256 * s;
    const tiles = (Math.floor((maxX - 1) / ts) - Math.floor(minX / ts) + 1) * (Math.floor((maxY - 1) / ts) - Math.floor(minY / ts) + 1);
    const c = MC.S.center();
    const gsd = G.gsd(c.lat, z);
    const tooBig = Math.max(W, H, outW, outH) > E.MAX_SIDE || W * H > E.MAX_AREA || outW * outH > E.MAX_AREA;
    const big = tooBig || outW * outH > E.BIG_AREA || W * H > E.BIG_AREA;
    const huge = outW * outH > E.HUGE;
    return { z, nz, s, ts, P, minX, minY, maxX, maxY, W, H, outW, outH, tiles: tiles * (1 + (opts.incLabels ? T.activeOverlays(opts.overlays).length : 0)), gsd, tooBig, big, huge, axis, prov };
  };

  E.estimateBytes = (w, h, fmt, q) => w * h * (fmt === 'png' ? 1.9 : fmt === 'webp' ? 0.12 + (q / 100) ** 3 * 0.35 : 0.15 + (q / 100) ** 3 * 0.45);

  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  // Run the export. onProgress({phase, done, total})
  E.run = async function (pts, opts, onProgress, signal) {
    const plan = E.plan(pts, opts.zoom, opts);
    if (plan.tooBig) throw new Error('الصورة أكبر من حدود المتصفح — قلّل مستوى التكبير أو المساحة');
    const { minX, minY, W, H, ts, nz, prov } = plan;
    const src = canvas(W, H);
    const sctx = src.getContext('2d', { willReadFrequently: true });
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = 'high';

    // tile jobs
    const jobs = [];
    const maxT = Math.pow(2, nz);
    for (let ty = Math.floor(minY / ts); ty <= Math.floor((plan.maxY - 1) / ts); ty++) {
      if (ty < 0 || ty >= maxT) continue;
      for (let tx = Math.floor(minX / ts); tx <= Math.floor((plan.maxX - 1) / ts); tx++) jobs.push({ tx, ty });
    }
    const layers = [prov];
    if (opts.incLabels) layers.push(...T.activeOverlays(opts.overlays));
    let done = 0, failed = 0;
    const total = jobs.length;
    onProgress({ phase: 'tiles', done, total, failed });

    let next = 0;
    async function worker() {
      while (next < jobs.length) {
        if (signal.aborted) throw new DOMException('aborted', 'AbortError');
        const j = jobs[next++];
        const srcs = layers.map((p) => T.src(p, nz, j.tx, j.ty));
        const res = await Promise.all(srcs.map((s) => T.fetchOnce(s.url, signal)));
        res.forEach((r, li) => {
          if (r.bmp) {
            T.draw(sctx, r.bmp, srcs[li], layers[li], j.tx * ts - minX, j.ty * ts - minY, ts);
            if (!r.cached && r.bmp.close) r.bmp.close();
          } else failed++;
        });
        done++;
        onProgress({ phase: 'tiles', done, total, failed });
      }
    }
    await Promise.all(Array.from({ length: Math.min(10, jobs.length) }, worker));
    if (signal.aborted) throw new DOMException('aborted', 'AbortError');

    // crop mode
    onProgress({ phase: 'shape' });
    await frame();
    const Q = plan.P.map((p) => ({ x: p.x - minX, y: p.y - minY }));
    let out = src;
    if (opts.crop === 'mask' && !plan.axis) {
      const m = canvas(W, H), mc = m.getContext('2d');
      const transparent = opts.fmt === 'png' && opts.transparent;
      if (!transparent) { mc.fillStyle = opts.bg || '#ffffff'; mc.fillRect(0, 0, W, H); }
      mc.save();
      mc.beginPath();
      Q.forEach((p, i) => (i ? mc.lineTo(p.x, p.y) : mc.moveTo(p.x, p.y)));
      mc.closePath();
      mc.clip();
      mc.drawImage(src, 0, 0);
      mc.restore();
      out = m;
    } else if (opts.crop === 'warp' && !plan.axis) {
      out = warp(src, Q, plan.outW, plan.outH);
    }

    // filters
    const steps = MC.pipeline();
    let before = null;
    if (steps.length) {
      onProgress({ phase: 'filters' });
      await frame();
      if (out.width * out.height <= 60e6) {
        before = canvas(out.width, out.height);
        before.getContext('2d').drawImage(out, 0, 0);
      }
      if (out === src) { out = canvas(W, H); out.getContext('2d').drawImage(src, 0, 0); }
      const octx = out.getContext('2d', { willReadFrequently: true });
      let img = octx.getImageData(0, 0, out.width, out.height);
      const errs = [];
      img = F.apply(img, steps, { preview: false, zoom: opts.zoom, gsd: plan.gsd, ox: 0, oy: 0, onError: (e, s) => errs.push((s.name || s.type) + ': ' + e.message) });
      octx.putImageData(img, 0, 0);
      if (errs.length) MC.toast('تحذير الفلاتر: ' + errs[0], 'err');
    }

    // geo → output-pixel mapping (annotations, map layout elements)
    const z = opts.zoom;
    let toPx;
    if (opts.crop === 'warp' && !plan.axis) {
      const inv = G.invertH(G.squareToQuad(Q)), ow = out.width, oh = out.height;
      toPx = (lat, lng) => {
        const p = G.project(lat, lng, z), uv = inv(p.x - minX, p.y - minY);
        return { x: uv.u * ow, y: uv.v * oh };
      };
    } else toPx = (lat, lng) => { const p = G.project(lat, lng, z); return { x: p.x - minX, y: p.y - minY }; };

    // research annotations (landmarks, paths, areas) drawn crisp on top of the filtered image
    if (opts.drawFx && MC.Fx && MC.Fx.project && MC.Fx.project.features.length) {
      onProgress({ phase: 'annotate' });
      const actx = out.getContext('2d');
      if (opts.crop === 'mask' && !plan.axis) {
        actx.save();
        actx.beginPath();
        Q.forEach((p, i) => (i ? actx.lineTo(p.x, p.y) : actx.moveTo(p.x, p.y)));
        actx.closePath();
        actx.clip();
      }
      MC.Fx.drawOnCanvas(actx, toPx, out.width, out.height, { labels: opts.drawFxLabels !== false });
      if (opts.crop === 'mask' && !plan.axis) actx.restore();
    }

    if (opts.stamp) stamp(out, prov);
    return { canvas: out, before, plan, failed, toPx };
  };

  function frame() { return new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); }

  // Perspective-correct a quad (TL,TR,BR,BL) into an upright W×H rectangle (bilinear)
  function warp(src, Q, ow, oh) {
    const sw = src.width, sh = src.height;
    const sd = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, sw, sh).data;
    const dst = canvas(ow, oh);
    const dctx = dst.getContext('2d');
    const out = dctx.createImageData(ow, oh);
    const od = out.data;
    const h = G.squareToQuad(Q);
    for (let j = 0; j < oh; j++) {
      const v = (j + 0.5) / oh;
      for (let i = 0; i < ow; i++) {
        const u = (i + 0.5) / ow;
        const den = h.g * u + h.h * v + 1;
        const X = (h.a * u + h.b * v + h.c) / den - 0.5;
        const Y = (h.d * u + h.e * v + h.f) / den - 0.5;
        let x0 = Math.floor(X), y0 = Math.floor(Y);
        const fx = X - x0, fy = Y - y0;
        if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0;
        const x1 = x0 + 1 < sw ? x0 + 1 : sw - 1, y1 = y0 + 1 < sh ? y0 + 1 : sh - 1;
        if (x0 >= sw) x0 = sw - 1; if (y0 >= sh) y0 = sh - 1;
        const a = (y0 * sw + x0) * 4, b = (y0 * sw + x1) * 4, c = (y1 * sw + x0) * 4, d = (y1 * sw + x1) * 4;
        const o = (j * ow + i) * 4;
        for (let k = 0; k < 4; k++) {
          const top = sd[a + k] + (sd[b + k] - sd[a + k]) * fx;
          const bot = sd[c + k] + (sd[d + k] - sd[c + k]) * fx;
          od[o + k] = top + (bot - top) * fy;
        }
      }
    }
    dctx.putImageData(out, 0, 0);
    return dst;
  }

  function stamp(cv, prov) {
    const c = cv.getContext('2d');
    const txt = (prov.attribution || '').replace(/<[^>]+>/g, '').replace(/&copy;/g, '©').replace(/&mdash;/g, '—');
    if (!txt) return;
    const fs = Math.max(11, Math.round(cv.width / 140));
    c.font = fs + 'px sans-serif';
    const w = Math.min(cv.width - 8, c.measureText(txt).width + fs);
    c.fillStyle = 'rgba(255,255,255,.72)';
    c.fillRect(cv.width - w - 4, cv.height - fs * 1.7 - 4, w, fs * 1.7);
    c.fillStyle = '#222';
    c.textBaseline = 'middle';
    c.fillText(txt, cv.width - w - 4 + fs / 2, cv.height - fs * 0.85 - 4, w - fs);
  }

  // Georeferencing side-cars
  // off: {ox, oy} pixels the map sits inside a layout frame (title band / margins)
  E.worldFile = function (plan, off) {
    const r = G.projRes(plan.z);
    const X = (plan.minX - (off ? off.ox : 0)) * r - G.HALF, Y = G.HALF - (plan.minY - (off ? off.oy : 0)) * r;
    return [r, 0, 0, -r, X + r / 2, Y - r / 2].map((v) => v.toFixed(10)).join('\n') + '\n';
  };
  E.geojson = function (pts, plan, opts, size) {
    const ring = pts.map((p) => [+p.lng.toFixed(8), +p.lat.toFixed(8)]);
    ring.push(ring[0]);
    return JSON.stringify({
      type: 'FeatureCollection',
      features: [{
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: [ring] },
        properties: {
          app: 'mapCreator', provider: plan.prov.name, zoom: plan.z, crop: opts.crop,
          ground_m_per_px: +plan.gsd.toFixed(5), width: size.w, height: size.h,
          corners_note: 'pts order = image corners TL, TR, BR, BL (for warp mode)',
          crs_of_worldfile: 'EPSG:3857', created: new Date().toISOString(),
        },
      }],
    }, null, 2);
  };

  MC.E = E;
})((window.MC = window.MC || {}));
