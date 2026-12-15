/* mapCreator — the live resolution loupe (exact export pixels + live filters) */
(function (MC) {
  'use strict';
  const G = MC.G, T = MC.T, F = MC.F;

  const Lp = { mag: 2, pinned: false, pinAt: null, hover: null, raw: null, onRaw: () => {} };
  let canvas, ctx, off, offCtx, info, badge, scaleBar, scaleLabel, map;
  let queued = false;
  let errShown = false;

  Lp.init = function (m) {
    map = m;
    canvas = document.getElementById('loupeCanvas');
    ctx = canvas.getContext('2d');
    off = document.createElement('canvas');
    offCtx = off.getContext('2d', { willReadFrequently: true });
    info = document.getElementById('loupeInfo');
    badge = document.getElementById('loupeBadge');
    scaleBar = document.getElementById('scaleBar');
    scaleLabel = document.getElementById('scaleLabel');

    map.on('mousemove', (e) => { Lp.hover = e.latlng; Lp.update(); });
    map.on('mouseout', () => { Lp.hover = null; Lp.update(); });
    map.on('moveend zoomend', () => Lp.update());
  };

  Lp.center = function () {
    if (Lp.pinned && Lp.pinAt) return Lp.pinAt;
    if (Lp.hover) return Lp.hover;
    return MC.S.center() || map.getCenter();
  };

  Lp.update = function () {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; render(); });
  };

  function render() {
    const st = MC.state;
    const prov = T.find(st.providerId);
    const z = st.zoom;
    const native = Math.min(st.native, prov.maxNativeZoom + 4);
    const nz = Math.min(z, native);
    const s = Math.pow(2, z - nz);
    const ts = 256 * s;
    const mag = Lp.mag;
    const W = Math.round(canvas.width / mag), H = Math.round(canvas.height / mag);
    const c = Lp.center();
    const cp = G.project(c.lat, c.lng, z);
    const x0 = Math.round(cp.x - W / 2), y0 = Math.round(cp.y - H / 2);

    off.width = W; off.height = H;
    offCtx.fillStyle = '#0b1220';
    offCtx.fillRect(0, 0, W, H);
    offCtx.imageSmoothingEnabled = true;
    offCtx.imageSmoothingQuality = 'high';

    let missing = 0;
    const layers = [prov];
    layers.push(...T.activeOverlays(st.overlays));
    const tx0 = Math.floor(x0 / ts), tx1 = Math.floor((x0 + W - 1) / ts);
    const ty0 = Math.floor(y0 / ts), ty1 = Math.floor((y0 + H - 1) / ts);
    const maxT = Math.pow(2, nz);
    for (const p of layers) {
      for (let ty = ty0; ty <= ty1; ty++) {
        if (ty < 0 || ty >= maxT) continue;
        for (let tx = tx0; tx <= tx1; tx++) {
          const s = T.src(p, nz, tx, ty), url = s.url;
          const bmp = T.peek(url);
          if (bmp) T.draw(offCtx, bmp, s, p, tx * ts - x0, ty * ts - y0, ts);
          else if (bmp === undefined) { missing++; T.get(url).then(() => Lp.update()); }
        }
      }
    }

    // raw pixels (for preset thumbnails) then live filters
    let img = offCtx.getImageData(0, 0, W, H);
    Lp.raw = { img: new ImageData(new Uint8ClampedArray(img.data), W, H), ox: x0, oy: y0 };
    const steps = MC.pipeline();
    if (steps.length) {
      img = F.apply(img, steps, {
        preview: true, zoom: z, gsd: G.gsd(c.lat, z), ox: x0, oy: y0,
        onError: (e) => { if (!errShown) { errShown = true; MC.toast('خطأ في الفلتر: ' + e.message, 'err'); setTimeout(() => (errShown = false), 4000); } },
      });
      offCtx.putImageData(img, 0, 0);
    }

    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(off, 0, 0, W * mag, H * mag);

    // selection outline inside loupe
    const S = MC.S;
    if (S.pts.length >= 2) {
      ctx.save();
      ctx.beginPath();
      S.pts.forEach((q, i) => {
        const p = G.project(q.lat, q.lng, z);
        const X = (p.x - x0) * mag, Y = (p.y - y0) * mag;
        i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
      });
      if (S.pts.length === 4) ctx.closePath();
      ctx.strokeStyle = '#3df5c8';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.shadowColor = 'rgba(0,0,0,.7)';
      ctx.shadowBlur = 3;
      ctx.stroke();
      ctx.restore();
    }

    // readouts
    const gsd = G.gsd(c.lat, z);
    info.innerHTML = '<b dir="ltr">z' + z + '</b> · ' + G.fmtGsd(gsd) + '/بكسل · <span dir="ltr">×' + mag + '</span>';
    const notes = [];
    if (s > 1) notes.push('تكبير رقمي ×' + s);
    if (missing) notes.push('تحميل…');
    if (Lp.pinned) notes.push('مثبّتة');
    badge.textContent = notes.join(' · ');
    badge.hidden = !notes.length;

    // scale bar (max ~110 css px)
    const mPerCss = gsd / mag;
    const len = G.niceNumber(110 * mPerCss);
    scaleBar.style.width = Math.round(len / mPerCss) + 'px';
    scaleLabel.textContent = G.fmtLen(len);

    Lp.onRaw();
  }

  Lp.setMag = function (m) { Lp.mag = m; Lp.update(); };
  Lp.togglePin = function () {
    Lp.pinned = !Lp.pinned;
    Lp.pinAt = Lp.pinned ? Lp.hover || MC.S.center() || map.getCenter() : null;
    Lp.update();
    return Lp.pinned;
  };

  MC.Lp = Lp;
})((window.MC = window.MC || {}));
