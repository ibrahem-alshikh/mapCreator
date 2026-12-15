/* mapCreator — geo helpers (Web Mercator, homography, measurements) */
(function (MC) {
  'use strict';
  const R = 6378137;
  const WORLD = 2 * Math.PI * R;
  const HALF = Math.PI * R;
  const D2R = Math.PI / 180;
  const G = {};

  // World pixel coordinates at zoom z (256 px tiles), identical to Leaflet's EPSG:3857
  G.project = function (lat, lng, z) {
    const s = 256 * Math.pow(2, z);
    const siny = Math.min(Math.max(Math.sin(lat * D2R), -0.9999999), 0.9999999);
    return {
      x: s * (0.5 + lng / 360),
      y: s * (0.5 - Math.log((1 + siny) / (1 - siny)) / (4 * Math.PI)),
    };
  };
  G.unproject = function (x, y, z) {
    const s = 256 * Math.pow(2, z);
    const lng = (x / s) * 360 - 180;
    const n = Math.PI - (2 * Math.PI * y) / s;
    return { lat: (180 / Math.PI) * Math.atan(Math.sinh(n)), lng };
  };
  // Ground sample distance (real meters per pixel) at latitude
  G.gsd = (lat, z) => (WORLD * Math.cos(lat * D2R)) / (256 * Math.pow(2, z));
  // Projected (EPSG:3857) meters per pixel
  G.projRes = (z) => WORLD / (256 * Math.pow(2, z));
  G.HALF = HALF;

  // Order 4 points clockwise on screen starting at top-left: TL, TR, BR, BL
  G.orderQuad = function (pts) {
    const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length;
    const cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
    const s = pts
      .map((p) => ({ p, a: Math.atan2(p.y - cy, p.x - cx) }))
      .sort((a, b) => a.a - b.a)
      .map((o) => o.p);
    let start = 0, best = Infinity;
    s.forEach((p, i) => {
      const v = p.x + p.y;
      if (v < best) { best = v; start = i; }
    });
    return s.slice(start).concat(s.slice(0, start));
  };

  // Homography mapping unit square (0,0)(1,0)(1,1)(0,1) -> quad q[0..3]
  G.squareToQuad = function (q) {
    const [p0, p1, p2, p3] = q;
    const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x;
    const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y;
    let g = 0, h = 0;
    const det = dx1 * dy2 - dx2 * dy1;
    if (Math.abs(det) > 1e-12) {
      g = (dx3 * dy2 - dx2 * dy3) / det;
      h = (dx1 * dy3 - dx3 * dy1) / det;
    }
    return {
      a: p1.x - p0.x + g * p1.x, b: p3.x - p0.x + h * p3.x, c: p0.x,
      d: p1.y - p0.y + g * p1.y, e: p3.y - p0.y + h * p3.y, f: p0.y,
      g, h,
    };
  };

  G.distance = function (a, b) {
    const dLat = (b.lat - a.lat) * D2R, dLng = (b.lng - a.lng) * D2R;
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * D2R) * Math.cos(b.lat * D2R) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
  };
  G.area = function (ll) {
    if (ll.length < 3) return 0;
    let a = 0;
    for (let i = 0; i < ll.length; i++) {
      const p1 = ll[i], p2 = ll[(i + 1) % ll.length];
      a += (p2.lng - p1.lng) * D2R * (2 + Math.sin(p1.lat * D2R) + Math.sin(p2.lat * D2R));
    }
    return Math.abs((a * R * R) / 2);
  };
  G.perimeter = (ll) => ll.reduce((s, p, i) => s + G.distance(p, ll[(i + 1) % ll.length]), 0);

  // Formatting
  const nf = (v, d = 0) => v.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
  G.nf = nf;
  G.fmtLen = (m) => (m >= 1000 ? nf(m / 1000, 2) + ' كم' : nf(m, m < 10 ? 1 : 0) + ' م');
  G.fmtArea = (m2) => (m2 >= 1e6 ? nf(m2 / 1e6, 3) + ' كم²' : m2 >= 1e4 ? nf(m2 / 1e4, 2) + ' هكتار' : nf(m2, 0) + ' م²');
  G.fmtGsd = (m) => (m < 1 ? nf(m * 100, m < 0.1 ? 1 : 0) + ' سم' : nf(m, 2) + ' م');
  G.fmtBytes = (b) => (b >= 1e9 ? nf(b / 1e9, 2) + ' GB' : b >= 1e6 ? nf(b / 1e6, 1) + ' MB' : nf(b / 1e3, 0) + ' KB');
  G.fmtPx = (w, h) => nf(w) + ' × ' + nf(h);
  G.niceNumber = function (v) {
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / p;
    return (n >= 5 ? 5 : n >= 2 ? 2 : 1) * p;
  };

  // ---- research helpers ----------------------------------------------------
  G.lineLength = (ll) => ll.reduce((s, p, i) => (i ? s + G.distance(ll[i - 1], p) : 0), 0);
  G.bearing = function (a, b) {
    const f1 = a.lat * D2R, f2 = b.lat * D2R, dl = (b.lng - a.lng) * D2R;
    const y = Math.sin(dl) * Math.cos(f2);
    const x = Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl);
    return ((Math.atan2(y, x) / D2R) + 360) % 360;
  };
  G.centroid = function (ll) {
    const P = ll.map((p) => G.project(p.lat, p.lng, 0));
    let a = 0, cx = 0, cy = 0;
    for (let i = 0; i < P.length; i++) {
      const p = P[i], q = P[(i + 1) % P.length], k = p.x * q.y - q.x * p.y;
      a += k; cx += (p.x + q.x) * k; cy += (p.y + q.y) * k;
    }
    if (Math.abs(a) < 1e-14) {
      cx = P.reduce((s, p) => s + p.x, 0) / P.length; cy = P.reduce((s, p) => s + p.y, 0) / P.length;
    } else { cx /= 3 * a; cy /= 3 * a; }
    return G.unproject(cx, cy, 0);
  };
  // n evenly spaced samples along a polyline → [{lat,lng,d}]
  G.sampleLine = function (ll, n) {
    const cum = [0];
    for (let i = 1; i < ll.length; i++) cum.push(cum[i - 1] + G.distance(ll[i - 1], ll[i]));
    const total = cum[cum.length - 1], out = [];
    let seg = 1;
    for (let k = 0; k < n; k++) {
      const d = (total * k) / (n - 1);
      while (seg < ll.length - 1 && cum[seg] < d) seg++;
      const d0 = cum[seg - 1], d1 = cum[seg], t = d1 > d0 ? (d - d0) / (d1 - d0) : 0;
      const a = ll[seg - 1], b = ll[seg];
      out.push({ lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t, d });
    }
    return out;
  };
  G.toDMS = function (lat, lng) {
    const f = (v, pos, neg) => {
      const s = v < 0 ? neg : pos; v = Math.abs(v);
      const d = Math.floor(v), mf = (v - d) * 60, m = Math.floor(mf), sec = (mf - m) * 60;
      return d + '°' + String(m).padStart(2, '0') + "'" + sec.toFixed(2).padStart(5, '0') + '"' + s;
    };
    return f(lat, 'N', 'S') + ' ' + f(lng, 'E', 'W');
  };
  G.toUTM = function (lat, lng) {
    const a = 6378137, f = 1 / 298.257223563, k0 = 0.9996, e2 = f * (2 - f), ep2 = e2 / (1 - e2);
    const zone = Math.min(60, Math.floor((lng + 180) / 6) + 1);
    const lon0 = (zone - 1) * 6 - 180 + 3;
    const phi = lat * D2R, lam = (lng - lon0) * D2R;
    const sin = Math.sin(phi), cos = Math.cos(phi), tan = Math.tan(phi);
    const N = a / Math.sqrt(1 - e2 * sin * sin), T = tan * tan, C = ep2 * cos * cos, A = cos * lam;
    const M = a * ((1 - e2 / 4 - (3 * e2 * e2) / 64 - (5 * e2 ** 3) / 256) * phi
      - ((3 * e2) / 8 + (3 * e2 * e2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * phi)
      + ((15 * e2 * e2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * phi)
      - ((35 * e2 ** 3) / 3072) * Math.sin(6 * phi));
    const x = k0 * N * (A + ((1 - T + C) * A ** 3) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5) / 120) + 500000;
    let y = k0 * (M + N * tan * ((A * A) / 2 + ((5 - T + 9 * C + 4 * C * C) * A ** 4) / 24 + ((61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6) / 720));
    if (lat < 0) y += 10000000;
    const band = 'CDEFGHJKLMNPQRSTUVWXX'[Math.max(0, Math.min(20, Math.floor((lat + 80) / 8)))];
    return { zone, band, x, y, str: zone + band + ' ' + Math.round(x) + 'E ' + Math.round(y) + 'N' };
  };
  G.fmtCoord = function (lat, lng, mode) {
    if (mode === 'dms') return G.toDMS(lat, lng);
    if (mode === 'utm') return G.toUTM(lat, lng).str;
    return lat.toFixed(6) + ', ' + lng.toFixed(6);
  };
  // Inverse of squareToQuad: source pixel → (u,v) in unit square
  G.invertH = function (h) {
    const m = [h.a, h.b, h.c, h.d, h.e, h.f, h.g, h.h, 1];
    const [a, b, c, d, e, f, g, hh, i] = m;
    const A = e * i - f * hh, B = -(d * i - f * g), C = d * hh - e * g;
    const det = a * A + b * B + c * C;
    const inv = [A, -(b * i - c * hh), b * f - c * e, B, a * i - c * g, -(a * f - c * d), C, -(a * hh - b * g), a * e - b * d].map((v) => v / det);
    return (x, y) => {
      const w = inv[6] * x + inv[7] * y + inv[8];
      return { u: (inv[0] * x + inv[1] * y + inv[2]) / w, v: (inv[3] * x + inv[4] * y + inv[5]) / w };
    };
  };

  MC.G = G;
})((window.MC = window.MC || {}));
