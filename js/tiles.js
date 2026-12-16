/* mapCreator — tile providers, URL building and a bitmap cache */
(function (MC) {
  'use strict';

  const ESRI_ATTR = 'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community';

  const OSM_ATTR = '&copy; OpenStreetMap contributors';
  const esri = (id, name, path, group, native, attr) => ({
    id: 'Esri.' + id, name, group, maxNativeZoom: native, maxZoom: 22, attribution: attr || 'Tiles &copy; Esri',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/' + path + '/MapServer/tile/{z}/{y}/{x}',
  });
  // Free basemaps only (no API key). group: imagery | streets | terrain | canvas
  const BUILTIN = [
    esri('WorldImagery', 'Esri · صور الأقمار الصناعية', 'World_Imagery', 'imagery', 19, ESRI_ATTR),
    {
      id: 'Esri.Clarity', name: 'Esri · Clarity (صور أوضح أحياناً)', group: 'imagery', maxNativeZoom: 19, maxZoom: 22, attribution: ESRI_ATTR,
      url: 'https://clarity.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    },
    {
      id: 'Esri.Wayback', name: 'Esri Wayback · صور تاريخية بالتاريخ', group: 'imagery', maxNativeZoom: 17, maxZoom: 22, attribution: ESRI_ATTR + ' (World Imagery Wayback)',
      rel: '3692', // release id, set from the date picker
      url: 'https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/{rel}/{z}/{y}/{x}',
    },
    {
      // one entry, the year is picked next to the map list (T.setS2Year)
      id: 'EOX.S2', name: 'Sentinel-2 · فسيفساء بلا غيوم (10 م)', group: 'imagery', maxNativeZoom: 14, maxZoom: 22,
      years: ['2024', '2023', '2022', '2021', '2020', '2019', '2018', '2016'],
      url: 'https://tiles.maps.eox.at/wmts/1.0.0/{layer}/default/g/{z}/{y}/{x}.jpg',
    },
    {
      id: 'Esri.Firefly', name: 'Esri · Firefly (ألوان هادئة تُبرز الطبقات)', group: 'imagery', maxNativeZoom: 19, maxZoom: 22, attribution: ESRI_ATTR,
      url: 'https://fly.maptiles.arcgis.com/arcgis/rest/services/World_Imagery_Firefly/MapServer/tile/{z}/{y}/{x}',
    },
    {
      id: 'NASA.Daily', name: 'NASA · صورة يومية لأحدث يوم (~300 م)', group: 'imagery', maxNativeZoom: 9, maxZoom: 22,
      attribution: 'Imagery: NASA EOSDIS GIBS / Worldview — VIIRS NOAA-20 Corrected Reflectance',
      url: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/default/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg',
    },
    {
      id: 'NASA.Night', name: 'NASA · أضواء المدن ليلاً', group: 'imagery', maxNativeZoom: 8, maxZoom: 22,
      attribution: 'Imagery: NASA Earth Observatory / GIBS — VIIRS Black Marble 2016',
      url: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png',
    },
    esri('WorldStreetMap', 'Esri · شوارع', 'World_Street_Map', 'streets', 19),
    esri('NatGeoWorldMap', 'Esri · ناشيونال جيوغرافيك', 'NatGeo_World_Map', 'streets', 12, 'Tiles &copy; Esri &mdash; National Geographic, Esri, DeLorme, NAVTEQ'),
    { id: 'OpenStreetMap.Mapnik', name: 'OpenStreetMap', group: 'streets', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', maxNativeZoom: 19, maxZoom: 22, attribution: OSM_ATTR },
    { id: 'OpenStreetMap.HOT', name: 'OpenStreetMap · إنساني (HOT)', group: 'streets', url: 'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png', subdomains: 'abc', maxNativeZoom: 19, maxZoom: 22, attribution: OSM_ATTR + ', Humanitarian OSM Team' },
    { id: 'CyclOSM', name: 'CyclOSM · طرق ومسارات', group: 'streets', url: 'https://{s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png', subdomains: 'abc', maxNativeZoom: 19, maxZoom: 22, attribution: OSM_ATTR + ', CyclOSM' },
    esri('WorldTopoMap', 'Esri · طبوغرافية', 'World_Topo_Map', 'terrain', 19),
    { id: 'OpenTopoMap', name: 'OpenTopoMap · خطوط كنتور', group: 'terrain', url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', subdomains: 'abc', maxNativeZoom: 17, maxZoom: 22, attribution: OSM_ATTR + ', SRTM | &copy; OpenTopoMap (CC-BY-SA)' },
    esri('WorldHillshade', 'Esri · تظليل تضاريس مفصّل', 'Elevation/World_Hillshade', 'terrain', 16, 'Tiles &copy; Esri &mdash; Source: Esri, Airbus DS, USGS, NGA, NASA, CGIAR, NLS, OS, NMA, Geodatastyrelsen, GSA, GSI and the GIS User Community'),
    esri('WorldHillshadeDark', 'Esri · تظليل تضاريس داكن', 'Elevation/World_Hillshade_Dark', 'terrain', 16, 'Tiles &copy; Esri &mdash; Source: Esri, Airbus DS, USGS, NGA, NASA, CGIAR, NLS, OS, NMA, Geodatastyrelsen, GSA, GSI and the GIS User Community'),
    {
      id: 'EOX.Terrain', name: 'EOX · تضاريس فاتحة', group: 'terrain', maxNativeZoom: 12, maxZoom: 22,
      attribution: 'Terrain Light { Data &copy; OpenStreetMap contributors and others, Rendering &copy; EOX }',
      url: 'https://tiles.maps.eox.at/wmts/1.0.0/terrain-light_3857/default/g/{z}/{y}/{x}.jpg',
    },
    {
      id: 'NASA.BlueMarble', name: 'NASA · الرخام الأزرق (تضاريس وأعماق)', group: 'terrain', maxNativeZoom: 8, maxZoom: 22,
      attribution: 'Imagery: NASA Earth Observatory / GIBS — Blue Marble Shaded Relief and Bathymetry',
      url: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg',
    },
    esri('WorldShadedRelief', 'Esri · تظليل التضاريس', 'World_Shaded_Relief', 'terrain', 13, 'Tiles &copy; Esri &mdash; Source: Esri'),
    esri('WorldTerrain', 'Esri · التضاريس', 'World_Terrain_Base', 'terrain', 9, 'Tiles &copy; Esri &mdash; Source: USGS, Esri, TANA, DeLorme, NPS'),
    esri('WorldPhysical', 'Esri · جغرافية طبيعية', 'World_Physical_Map', 'terrain', 8, 'Tiles &copy; Esri &mdash; Source: US National Park Service'),
    esri('OceanBasemap', 'Esri · المحيطات والأعماق', 'Ocean/World_Ocean_Base', 'terrain', 10, 'Tiles &copy; Esri &mdash; Sources: GEBCO, NOAA, CHS, OSU, UNH, CSUMB, National Geographic, DeLorme, NAVTEQ, Esri'),
    esri('WorldGrayCanvas', 'Esri · رمادية فاتحة', 'Canvas/World_Light_Gray_Base', 'canvas', 16),
    esri('WorldDarkGray', 'Esri · رمادية داكنة', 'Canvas/World_Dark_Gray_Base', 'canvas', 16),
  ];
  const GROUPS = { imagery: 'صور فضائية وجوية', streets: 'خرائط الشوارع', terrain: 'التضاريس والطبيعة', canvas: 'خرائط فاتحة وداكنة', custom: 'مزوّدات مضافة' };

  // transparent overlay layers (the "Labels" menu) — all free, CORS-enabled, exportable
  const REF = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
  const OVERLAYS = [
    { id: 'places', name: 'المدن والقرى والحدود', sub: 'مع أسماء الجبال والمعالم البارزة', url: REF + 'Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', maxNativeZoom: 19, maxZoom: 22, attribution: 'Esri' },
    { id: 'roads', name: 'الطرق وأسماء الشوارع', sub: 'الطرق السريعة والشوارع وأرقامها', url: REF + 'Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}', maxNativeZoom: 19, maxZoom: 22, attribution: 'Esri' },
    { id: 'relief', name: 'تضاريس الجبال (تظليل)', sub: 'يُبرز الجبال والأودية فوق أي خريطة', url: REF + 'Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}', maxNativeZoom: 16, maxZoom: 22, opacity: 0.55, blend: 'multiply', attribution: 'Esri, USGS, NGA, NASA' },
    { id: 'ocean', name: 'أسماء البحار والمحيطات', sub: 'البحار والخلجان والتضاريس البحرية', url: REF + 'Ocean/World_Ocean_Reference/MapServer/tile/{z}/{y}/{x}', maxNativeZoom: 13, maxZoom: 22, attribution: 'Esri, GEBCO, NOAA' },
  ];
  const LABELS = OVERLAYS[0];

  const T = { BUILTIN, LABELS, OVERLAYS, GROUPS, list: BUILTIN.slice() };
  // Sentinel-2 cloudless: 2016 is CC BY 4.0 (commercial use allowed), later years CC BY-NC-SA 4.0
  T.setS2Year = function (y) {
    const p = BUILTIN.find((q) => q.id === 'EOX.S2');
    if (!p.years.includes(y)) y = p.years[0];
    p.year = y;
    p.layer = y === '2016' ? 's2cloudless_3857' : 's2cloudless-' + y + '_3857';
    p.attribution = 'Sentinel-2 cloudless – https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data ' + y + ') — ' + (y === '2016' ? 'CC BY 4.0' : 'CC BY-NC-SA 4.0');
    return p;
  };
  T.setS2Year('2024');
  // raster overlays currently switched on (array of ids in state)
  // where to read tile (tx,ty) at zoom nz from: a parent tile when the layer has no tiles that deep
  T.src = function (p, nz, tx, ty) {
    const d = Math.max(0, nz - (p.maxNativeZoom || nz));
    if (!d) return { url: T.url(p, nz, tx, ty), f: 1, ox: 0, oy: 0 };
    const k = 1 << d;
    return { url: T.url(p, nz - d, Math.floor(tx / k), Math.floor(ty / k)), f: k, ox: ((tx % k) + k) % k, oy: ty % k };
  };
  // draw one tile (or the right piece of a parent tile) honouring layer opacity / blend
  T.draw = function (ctx, bmp, s, p, dx, dy, ts) {
    const a = ctx.globalAlpha, op = ctx.globalCompositeOperation;
    if (p.opacity != null) ctx.globalAlpha = p.opacity;
    if (p.blend) ctx.globalCompositeOperation = p.blend;
    if (s.f === 1) ctx.drawImage(bmp, dx, dy, ts, ts);
    else { const w = bmp.width / s.f; ctx.drawImage(bmp, s.ox * w, s.oy * w, w, w, dx, dy, ts, ts); }
    ctx.globalAlpha = a; ctx.globalCompositeOperation = op;
  };
  T.activeOverlays = (ids) => OVERLAYS.filter((o) => (ids || []).includes(o.id));

  T.find = (id) => T.list.find((p) => p.id === id) || BUILTIN[0];

  T.url = function (p, z, x, y) {
    const n = Math.pow(2, z);
    x = ((x % n) + n) % n;
    const opts = Object.assign({}, p.options || {}, p);
    const subs = p.subdomains || 'abc';
    return p.url.replace(/\{(\w+)\}/g, (m, k) => {
      if (k === 'z') return z;
      if (k === 'x') return x;
      if (k === 'y') return p.tms ? n - 1 - y : y;
      if (k === '-y') return n - 1 - y;
      if (k === 's') return subs[Math.abs(x + y) % subs.length];
      if (k === 'r') return '';
      return opts[k] != null ? opts[k] : '';
    });
  };

  // Normalise any provider-ish object (JSON or parsed Leaflet snippet)
  T.normalize = function (o, fallbackName) {
    if (!o || typeof o.url !== 'string' || !/\{z\}/.test(o.url)) throw new Error('رابط البلاطات يجب أن يحتوي على {z} و {x} و {y}');
    const p = Object.assign({}, o);
    p.id = p.id || 'custom.' + (p.name || fallbackName || 'provider').replace(/\s+/g, '_') + '.' + Date.now().toString(36);
    p.name = p.name || fallbackName || 'مزوّد مخصص';
    p.maxNativeZoom = +(p.maxNativeZoom || p.maxZoom || 19);
    p.maxZoom = Math.max(+(p.maxZoom || 22), p.maxNativeZoom);
    p.custom = true;
    return p;
  };

  // Parse a Leaflet snippet like the one on leaflet-providers preview:
  // var X = L.tileLayer('https://...{z}/{y}/{x}', { attribution: '...', maxZoom: 20 });
  T.parseLeafletSnippet = function (text) {
    const m = text.match(/L\.tileLayer\s*\(\s*(['"`])([^'"`]+)\1\s*(?:,\s*(\{[\s\S]*?\}))?\s*\)/);
    if (!m) return null;
    let opts = {};
    if (m[3]) {
      try { opts = new Function('return (' + m[3] + ');')(); } catch (e) { opts = {}; }
    }
    const nameM = text.match(/var\s+([\w$]+)\s*=/);
    const name = nameM ? nameM[1].replace(/_/g, '.') : 'Leaflet';
    return T.normalize(Object.assign({ name, url: m[2] }, opts, { options: opts }), name);
  };

  // ---- bitmap cache --------------------------------------------------------
  const cache = new Map(); // url -> {p: Promise, v: ImageBitmap|null|undefined}
  const MAX = 700;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function load(url, signal, tries = 3) {
    for (let i = 0; i < tries; i++) {
      try {
        const r = await fetch(url, { mode: 'cors', signal });
        if (r.status === 404 || r.status === 204) return null;
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const b = await r.blob();
        if (!b.size) return null;
        return await createImageBitmap(b);
      } catch (e) {
        if (signal && signal.aborted) throw e;
        if (i < tries - 1) await sleep(250 * (i + 1));
      }
    }
    return null;
  }

  // Cached (used for the live loupe)
  T.get = function (url) {
    let e = cache.get(url);
    if (e) { cache.delete(url); cache.set(url, e); return e.p; }
    e = { v: undefined };
    e.p = load(url).then((v) => {
      e.v = v;
      if (!v) setTimeout(() => cache.get(url) === e && cache.delete(url), 8000);
      return v;
    });
    cache.set(url, e);
    while (cache.size > MAX) {
      const k = cache.keys().next().value;
      const old = cache.get(k);
      if (old.v && old.v.close) old.v.close();
      cache.delete(k);
    }
    return e.p;
  };
  // Synchronous peek: bitmap | null (failed) | undefined (not loaded yet)
  T.peek = function (url) {
    const e = cache.get(url);
    return e ? e.v : undefined;
  };
  // Uncached fetch for exports (caller closes the bitmap)
  T.fetchOnce = function (url, signal) {
    const v = T.peek(url);
    if (v) return Promise.resolve({ bmp: v, cached: true });
    return load(url, signal, 4).then((bmp) => ({ bmp, cached: false }));
  };

  T.leafletLayer = function (p, native) {
    // fill provider-specific variables (e.g. {rel} for Wayback) so Leaflet only sees its own
    const url = p.url.replace(/\{(\w+)\}/g, (m, k) => {
      if (['s', 'x', 'y', 'z', 'r'].includes(k)) return m;
      const v = p[k] != null && typeof p[k] !== 'object' ? p[k] : p.options && p.options[k];
      return v != null ? v : m;
    });
    return L.tileLayer(url, Object.assign({}, p.options || {}, {
      maxNativeZoom: native || p.maxNativeZoom,
      maxZoom: 22,
      subdomains: p.subdomains || 'abc',
      tms: !!p.tms,
      attribution: p.attribution || '',
      crossOrigin: 'anonymous',
      opacity: p.opacity == null ? 1 : p.opacity,
      className: p.blend ? 'blend-' + p.blend : '',
    }));
  };

  MC.T = T;
})((window.MC = window.MC || {}));
