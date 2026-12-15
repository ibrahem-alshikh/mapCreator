/* mapCreator — filter engine (JSON steps + custom JavaScript) */
(function (MC) {
  'use strict';
  const F = {};
  const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

  function hex(c) {
    c = String(c || '#000').replace('#', '');
    if (c.length === 3) c = c.split('').map((x) => x + x).join('');
    const n = parseInt(c, 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function matrix(d, m) {
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      d[i] = m[0] * r + m[1] * g + m[2] * b;
      d[i + 1] = m[3] * r + m[4] * g + m[5] * b;
      d[i + 2] = m[6] * r + m[7] * g + m[8] * b;
    }
  }
  function lut(d, fn) {
    const t = new Uint8ClampedArray(256);
    for (let i = 0; i < 256; i++) t[i] = fn(i);
    for (let i = 0; i < d.length; i += 4) { d[i] = t[d[i]]; d[i + 1] = t[d[i + 1]]; d[i + 2] = t[d[i + 2]]; }
  }
  function convolve3(img, k) {
    const { width: w, height: h, data: s } = img;
    const o = new Uint8ClampedArray(s.length);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        for (let c = 0; c < 3; c++) {
          let acc = 0, n = 0;
          for (let ky = -1; ky <= 1; ky++) {
            const yy = y + ky < 0 ? 0 : y + ky >= h ? h - 1 : y + ky;
            for (let kx = -1; kx <= 1; kx++) {
              const xx = x + kx < 0 ? 0 : x + kx >= w ? w - 1 : x + kx;
              acc += s[(yy * w + xx) * 4 + c] * k[n++];
            }
          }
          o[i + c] = acc;
        }
        o[i + 3] = s[i + 3];
      }
    }
    s.set(o);
  }
  function boxBlur(img, r) {
    r = Math.max(1, Math.round(r));
    const { width: w, height: h, data: d } = img;
    const tmp = new Float32Array(d.length);
    for (let pass = 0; pass < 2; pass++) {
      // horizontal
      for (let y = 0; y < h; y++) {
        for (let c = 0; c < 3; c++) {
          let acc = 0;
          for (let x = -r; x <= r; x++) acc += d[(y * w + Math.min(w - 1, Math.max(0, x))) * 4 + c];
          for (let x = 0; x < w; x++) {
            tmp[(y * w + x) * 4 + c] = acc / (2 * r + 1);
            acc += d[(y * w + Math.min(w - 1, x + r + 1)) * 4 + c] - d[(y * w + Math.max(0, x - r)) * 4 + c];
          }
        }
      }
      // vertical
      for (let x = 0; x < w; x++) {
        for (let c = 0; c < 3; c++) {
          let acc = 0;
          for (let y = -r; y <= r; y++) acc += tmp[(Math.min(h - 1, Math.max(0, y)) * w + x) * 4 + c];
          for (let y = 0; y < h; y++) {
            d[(y * w + x) * 4 + c] = acc / (2 * r + 1);
            acc += tmp[(Math.min(h - 1, y + r + 1) * w + x) * 4 + c] - tmp[(Math.max(0, y - r) * w + x) * 4 + c];
          }
        }
      }
    }
  }
  function gradient(stops) {
    const cols = stops.map(hex);
    const t = new Uint8ClampedArray(256 * 3);
    for (let i = 0; i < 256; i++) {
      const f = (i / 255) * (cols.length - 1);
      const a = Math.floor(f), b = Math.min(cols.length - 1, a + 1), k = f - a;
      for (let c = 0; c < 3; c++) t[i * 3 + c] = cols[a][c] + (cols[b][c] - cols[a][c]) * k;
    }
    return t;
  }
  const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const hash = (x, y) => {
    let h = (x * 374761393 + y * 668265263) | 0;
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };

  // ---- step definitions ----------------------------------------------------
  // Each: label, css (optional, for approximate live map preview), apply(img, step, ctx)
  const DEF = {
    brightness: { label: 'السطوع', css: (s) => `brightness(${s.value})`, apply: (img, s) => lut(img.data, (c) => c * s.value) },
    contrast: { label: 'التباين', css: (s) => `contrast(${s.value})`, apply: (img, s) => lut(img.data, (c) => (c - 127.5) * s.value + 127.5) },
    saturate: {
      label: 'التشبع', css: (s) => `saturate(${s.value})`,
      apply(img, { value: v }) {
        matrix(img.data, [0.213 + 0.787 * v, 0.715 - 0.715 * v, 0.072 - 0.072 * v, 0.213 - 0.213 * v, 0.715 + 0.285 * v, 0.072 - 0.072 * v, 0.213 - 0.213 * v, 0.715 - 0.715 * v, 0.072 + 0.928 * v]);
      },
    },
    hue: {
      label: 'تدوير اللون', css: (s) => `hue-rotate(${s.value}deg)`,
      apply(img, s) {
        const a = (s.value * Math.PI) / 180, c = Math.cos(a), n = Math.sin(a);
        matrix(img.data, [0.213 + c * 0.787 - n * 0.213, 0.715 - c * 0.715 - n * 0.715, 0.072 - c * 0.072 + n * 0.928, 0.213 - c * 0.213 + n * 0.143, 0.715 + c * 0.285 + n * 0.14, 0.072 - c * 0.072 - n * 0.283, 0.213 - c * 0.213 - n * 0.787, 0.715 - c * 0.715 + n * 0.715, 0.072 + c * 0.928 + n * 0.072]);
      },
    },
    grayscale: {
      label: 'رمادي', css: (s) => `grayscale(${s.value ?? 1})`,
      apply(img, s) {
        const a = 1 - (s.value ?? 1);
        matrix(img.data, [0.2126 + 0.7874 * a, 0.7152 - 0.7152 * a, 0.0722 - 0.0722 * a, 0.2126 - 0.2126 * a, 0.7152 + 0.2848 * a, 0.0722 - 0.0722 * a, 0.2126 - 0.2126 * a, 0.7152 - 0.7152 * a, 0.0722 + 0.9278 * a]);
      },
    },
    sepia: {
      label: 'بني قديم', css: (s) => `sepia(${s.value ?? 1})`,
      apply(img, s) {
        const a = 1 - (s.value ?? 1);
        matrix(img.data, [0.393 + 0.607 * a, 0.769 - 0.769 * a, 0.189 - 0.189 * a, 0.349 - 0.349 * a, 0.686 + 0.314 * a, 0.168 - 0.168 * a, 0.272 - 0.272 * a, 0.534 - 0.534 * a, 0.131 + 0.869 * a]);
      },
    },
    invert: { label: 'عكس', css: (s) => `invert(${s.value ?? 1})`, apply: (img, s) => lut(img.data, (c) => c + (255 - 2 * c) * (s.value ?? 1)) },
    blur: { label: 'تنعيم', css: (s, ctx) => `blur(${(s.radius || 1) / (ctx && ctx.cssScale ? ctx.cssScale : 1)}px)`, apply: (img, s) => boxBlur(img, s.radius || 1) },
    gamma: { label: 'جاما', apply: (img, s) => lut(img.data, (c) => 255 * Math.pow(c / 255, 1 / (s.value || 1))) },
    temperature: {
      label: 'حرارة اللون',
      apply(img, s) {
        const t = (s.value || 0) * 35, d = img.data;
        for (let i = 0; i < d.length; i += 4) { d[i] = clamp(d[i] + t); d[i + 2] = clamp(d[i + 2] - t); }
      },
    },
    vibrance: {
      label: 'الحيوية',
      apply(img, s) {
        const v = s.value || 0, d = img.data;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], g = d[i + 1], b = d[i + 2];
          const mx = Math.max(r, g, b), mn = Math.min(r, g, b), avg = (r + g + b) / 3;
          const f = 1 + v * (1 - (mx - mn) / 255);
          d[i] = avg + (r - avg) * f; d[i + 1] = avg + (g - avg) * f; d[i + 2] = avg + (b - avg) * f;
        }
      },
    },
    sharpen: {
      label: 'الحدة',
      apply(img, s) {
        const a = s.amount ?? 0.5;
        if (a > 0) convolve3(img, [0, -a, 0, -a, 1 + 4 * a, -a, 0, -a, 0]);
      },
    },
    autoLevels: {
      label: 'مستويات تلقائية',
      apply(img, s, ctx) {
        const d = img.data, clip = (s.clip ?? 0.5) / 100, n = d.length / 4;
        let lo = [0, 0, 0], hi = [255, 255, 255];
        // large tiled exports: levels are measured once on the overview and frozen
        if (s._lo && s._hi) { lo = s._lo.slice(); hi = s._hi.slice(); }
        else for (let c = 0; c < 3; c++) {
          const hst = new Uint32Array(256);
          let cnt = 0;
          for (let i = c; i < d.length; i += 4) if (d[i - c + 3] > 0) { hst[d[i]]++; cnt++; }
          if (!cnt) return;
          const cut = cnt * clip;
          let acc = 0, k = 0;
          while (k < 255 && (acc += hst[k]) <= cut) k++;
          lo[c] = k; acc = 0; k = 255;
          while (k > 0 && (acc += hst[k]) <= cut) k--;
          hi[c] = Math.max(k, lo[c] + 1);
        }
        if (s.linked !== false && !s._lo) { // keep colour balance unless linked:false
          const l = Math.min(...lo), h = Math.max(...hi);
          lo.fill(l); hi.fill(h);
        }
        if (ctx && ctx.record && !s._lo) { s._lo = lo.slice(); s._hi = hi.slice(); }
        for (let i = 0; i < d.length; i += 4)
          for (let c = 0; c < 3; c++) d[i + c] = ((d[i + c] - lo[c]) * 255) / (hi[c] - lo[c]);
        void n;
      },
    },
    posterize: {
      label: 'تقليل الألوان',
      apply(img, s) {
        const l = Math.max(2, s.levels || 6), st = 255 / (l - 1);
        lut(img.data, (c) => Math.round(c / st) * st);
      },
    },
    threshold: {
      label: 'عتبة',
      apply(img, s) {
        const t = s.value ?? 128, d = img.data;
        for (let i = 0; i < d.length; i += 4) { const v = lum(d[i], d[i + 1], d[i + 2]) >= t ? 255 : 0; d[i] = d[i + 1] = d[i + 2] = v; }
      },
    },
    edges: {
      label: 'الحواف',
      apply(img, s) {
        const { width: w, height: h, data: d } = img, k = s.strength ?? 1.5;
        const L0 = new Float32Array(w * h);
        for (let i = 0, j = 0; j < L0.length; i += 4, j++) L0[j] = lum(d[i], d[i + 1], d[i + 2]);
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const xm = Math.max(0, x - 1), xp = Math.min(w - 1, x + 1), ym = Math.max(0, y - 1), yp = Math.min(h - 1, y + 1);
            const p = (yy, xx) => L0[yy * w + xx];
            const gx = -p(ym, xm) - 2 * p(y, xm) - p(yp, xm) + p(ym, xp) + 2 * p(y, xp) + p(yp, xp);
            const gy = -p(ym, xm) - 2 * p(ym, x) - p(ym, xp) + p(yp, xm) + 2 * p(yp, x) + p(yp, xp);
            const v = clamp(Math.sqrt(gx * gx + gy * gy) * k * 0.25);
            const i = (y * w + x) * 4;
            d[i] = d[i + 1] = d[i + 2] = v;
          }
        }
      },
    },
    duotone: {
      label: 'لونان',
      apply(img, s) {
        const a = hex(s.dark || '#000000'), b = hex(s.light || '#ffffff'), d = img.data;
        for (let i = 0; i < d.length; i += 4) {
          const t = lum(d[i], d[i + 1], d[i + 2]) / 255;
          d[i] = a[0] + (b[0] - a[0]) * t; d[i + 1] = a[1] + (b[1] - a[1]) * t; d[i + 2] = a[2] + (b[2] - a[2]) * t;
        }
      },
    },
    colormap: {
      label: 'خريطة ألوان',
      apply(img, s) {
        const t = gradient(s.stops || ['#000004', '#51127c', '#b73779', '#fc8961', '#fcfdbf']), d = img.data;
        for (let i = 0; i < d.length; i += 4) {
          const v = Math.round(lum(d[i], d[i + 1], d[i + 2])) * 3;
          d[i] = t[v]; d[i + 1] = t[v + 1]; d[i + 2] = t[v + 2];
        }
      },
    },
    tint: {
      label: 'صبغة',
      apply(img, s) {
        const c = hex(s.color || '#3df5c8'), a = s.amount ?? 0.25, d = img.data;
        for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) d[i + k] = d[i + k] + (c[k] - d[i + k]) * a;
      },
    },
    vegetation: {
      label: 'الغطاء النباتي',
      apply(img, s) {
        const d = img.data, th = s.threshold ?? 0.04, st = s.strength ?? 0.85;
        const col = hex(s.color || '#22ff88');
        const ramp = gradient(['#7a2e0e', '#d9a441', '#f4f1bb', '#7bd389', '#0b7a3e']);
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], g = d[i + 1], b = d[i + 2], sum = r + g + b + 1;
          const exg = (2 * g - r - b) / sum; // Excess-green index (-1..1)
          if (s.mode === 'index') {
            const v = Math.round(clamp((exg + 0.25) * 2 * 255)) * 3;
            d[i] = ramp[v]; d[i + 1] = ramp[v + 1]; d[i + 2] = ramp[v + 2];
          } else {
            const y = lum(r, g, b) * 0.85;
            if (exg > th) {
              const k = Math.min(1, (exg - th) * 6) * st;
              d[i] = y + (col[0] * (y / 160 + 0.35) - y) * k;
              d[i + 1] = y + (col[1] * (y / 160 + 0.35) - y) * k;
              d[i + 2] = y + (col[2] * (y / 160 + 0.35) - y) * k;
            } else { d[i] = d[i + 1] = d[i + 2] = y; }
          }
        }
      },
    },
    water: {
      label: 'المسطحات المائية',
      apply(img, s) {
        const d = img.data, col = hex(s.color || '#00c3ff'), st = s.strength ?? 0.9;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], g = d[i + 1], b = d[i + 2];
          const idx = (b - r) / (b + r + 1); // blue dominance
          const y = lum(r, g, b) * 0.8;
          if (idx > (s.threshold ?? 0.12)) {
            const k = Math.min(1, idx * 3) * st;
            for (let c = 0; c < 3; c++) d[i + c] = y + (col[c] - y) * k;
          } else d[i] = d[i + 1] = d[i + 2] = y;
        }
      },
    },
    noise: {
      label: 'حبيبات',
      apply(img, s, ctx) {
        const { width: w, data: d } = img, a = (s.amount ?? 0.08) * 255, ox = ctx.ox || 0, oy = ctx.oy || 0;
        for (let i = 0, p = 0; i < d.length; i += 4, p++) {
          const n = (hash((p % w) + ox, Math.floor(p / w) + oy) - 0.5) * a;
          d[i] += n; d[i + 1] += n; d[i + 2] += n;
        }
      },
    },
    vignette: {
      label: 'تظليل الأطراف',
      apply(img, s, ctx = {}) {
        const { width: w, height: h, data: d } = img, a = s.amount ?? 0.5;
        // use full-image geometry when rendering in blocks
        const FW = ctx.fullW || w, FH = ctx.fullH || h, ox = ctx.fullW ? ctx.ox || 0 : 0, oy = ctx.fullH ? ctx.oy || 0 : 0;
        const cx = FW / 2, cy = FH / 2, md = Math.sqrt(cx * cx + cy * cy);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const t = Math.sqrt((x + ox - cx) ** 2 + (y + oy - cy) ** 2) / md, f = 1 - a * t * t, i = (y * w + x) * 4;
          d[i] *= f; d[i + 1] *= f; d[i + 2] *= f;
        }
      },
    },
    js: { label: 'JavaScript', apply: runJs },
  };
  F.DEF = DEF;

  // ---- custom JavaScript ---------------------------------------------------
  const compiled = new Map();
  F.helpers = {
    clamp, hex, lum, matrix, lut, convolve3, boxBlur, gradient, hash,
    // h.map(img, (r,g,b,a,x,y) => [r,g,b,a?])
    map(img, fn) {
      const { width: w, data: d } = img;
      for (let i = 0, p = 0; i < d.length; i += 4, p++) {
        const o = fn(d[i], d[i + 1], d[i + 2], d[i + 3], p % w, (p / w) | 0);
        if (o) { d[i] = o[0]; d[i + 1] = o[1]; d[i + 2] = o[2]; if (o.length > 3) d[i + 3] = o[3]; }
      }
      return img;
    },
  };
  F.compile = function (code) {
    if (compiled.has(code)) return compiled.get(code);
    // Accepts either a function body using (img, h, ctx) or an expression returning a function
    let fn = new Function('img', 'h', 'ctx', '"use strict";\n' + code);
    const probe = /^\s*(\(|function\b|async\b|[\w$]+\s*=>)/.test(code.replace(/^(\s*\/\/.*\n|\s*\/\*[\s\S]*?\*\/)*/, ''));
    if (probe) {
      const f2 = new Function('"use strict"; return (' + code + ');')();
      if (typeof f2 === 'function') fn = f2;
    }
    compiled.set(code, fn);
    return fn;
  };
  function runJs(img, s, ctx) {
    const fn = F.compile(s.code || '');
    const out = fn(img, F.helpers, ctx);
    if (out && out.data && out.width) return out;
  }
  F.nameFromJs = function (code, fallback) {
    const m = code.match(/@name\s+(.+)/);
    return (m ? m[1] : fallback || 'فلتر JavaScript').trim();
  };

  // ---- pipeline --------------------------------------------------------------
  F.apply = function (img, steps, ctx = {}) {
    for (const s of steps) {
      if (!s || s.enabled === false) continue;
      const def = DEF[s.type];
      if (!def) { ctx.onError && ctx.onError(new Error('نوع غير معروف: ' + s.type), s); continue; }
      try {
        const out = def.apply(img, s, ctx);
        if (out && out.data) img = out;
      } catch (e) {
        ctx.onError && ctx.onError(e, s);
      }
    }
    return img;
  };
  // Best-effort CSS approximation of a pipeline (for the big map preview)
  F.toCss = function (steps, ctx) {
    let exact = true;
    const parts = [];
    for (const s of steps) {
      if (!s || s.enabled === false) continue;
      const def = DEF[s.type];
      if (def && def.css) parts.push(def.css(s, ctx));
      else exact = false;
    }
    return { css: parts.join(' '), exact };
  };
  F.validate = function (steps) {
    if (!Array.isArray(steps)) throw new Error('يجب أن تكون "steps" مصفوفة');
    steps.forEach((s, i) => {
      if (!s || typeof s !== 'object' || !s.type) throw new Error('الخطوة رقم ' + (i + 1) + ' بدون "type"');
      if (!DEF[s.type]) throw new Error('نوع غير معروف في الخطوة ' + (i + 1) + ': ' + s.type);
      if (s.type === 'js') F.compile(s.code || '');
    });
    return steps;
  };

  // ---- presets -------------------------------------------------------------
  F.PRESETS = [
    { id: 'none', name: 'أصلي', steps: [] },
    { id: 'crisp', name: 'وضوح عالٍ', steps: [{ type: 'sharpen', amount: 0.45 }, { type: 'contrast', value: 1.08 }, { type: 'vibrance', value: 0.3 }] },
    { id: 'dehaze', name: 'إزالة الضباب', steps: [{ type: 'autoLevels', clip: 0.6 }, { type: 'contrast', value: 1.06 }, { type: 'saturate', value: 1.18 }] },
    { id: 'veg', name: 'إبراز النباتات', steps: [{ type: 'vegetation', mode: 'highlight', threshold: 0.03, strength: 0.9 }] },
    { id: 'vegidx', name: 'مؤشر نباتي', steps: [{ type: 'vegetation', mode: 'index' }] },
    { id: 'water', name: 'المياه', steps: [{ type: 'water', threshold: 0.1 }] },
    { id: 'thermal', name: 'حراري', steps: [{ type: 'autoLevels', clip: 1 }, { type: 'colormap', stops: ['#000004', '#320a5e', '#781c6d', '#bc3754', '#ed6925', '#fbb61a', '#fcffa4'] }] },
    { id: 'blueprint', name: 'مخطط هندسي', steps: [{ type: 'edges', strength: 2.4 }, { type: 'duotone', dark: '#062456', light: '#d6ecff' }] },
    { id: 'night', name: 'رؤية ليلية', steps: [{ type: 'autoLevels', clip: 1 }, { type: 'duotone', dark: '#000a02', light: '#9dff7a' }, { type: 'noise', amount: 0.09 }, { type: 'vignette', amount: 0.6 }] },
    { id: 'noir', name: 'أبيض وأسود', steps: [{ type: 'grayscale', value: 1 }, { type: 'contrast', value: 1.35 }, { type: 'gamma', value: 0.95 }] },
    { id: 'vintage', name: 'خريطة قديمة', steps: [{ type: 'sepia', value: 0.75 }, { type: 'contrast', value: 0.95 }, { type: 'noise', amount: 0.05 }, { type: 'vignette', amount: 0.45 }] },
    { id: 'poster', name: 'ملصق', steps: [{ type: 'saturate', value: 1.4 }, { type: 'posterize', levels: 5 }] },
  ];

  F.QUICK = [
    { key: 'brightness', label: 'السطوع', min: 0.5, max: 1.6, step: 0.01, def: 1, toStep: (v) => ({ type: 'brightness', value: v }) },
    { key: 'contrast', label: 'التباين', min: 0.5, max: 1.8, step: 0.01, def: 1, toStep: (v) => ({ type: 'contrast', value: v }) },
    { key: 'saturate', label: 'التشبع', min: 0, max: 2, step: 0.01, def: 1, toStep: (v) => ({ type: 'saturate', value: v }) },
    { key: 'temperature', label: 'الحرارة', min: -1, max: 1, step: 0.01, def: 0, toStep: (v) => ({ type: 'temperature', value: v }) },
    { key: 'sharpen', label: 'الحدة', min: 0, max: 1.5, step: 0.01, def: 0, toStep: (v) => ({ type: 'sharpen', amount: v }) },
  ];

  MC.F = F;
})((window.MC = window.MC || {}));
