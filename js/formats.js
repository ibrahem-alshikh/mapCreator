/* mapCreator — research data formats: GeoJSON, KML, GPX, CSV (import + export) */
(function (MC) {
  'use strict';
  const Fmt = {};
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
  const catName = (p, id) => (p.categories.find((c) => c.id === id) || {}).name || id;

  function flatProps(p, f) {
    const d = f.properties.folder && (p.folders || []).find((x) => x.id === f.properties.folder);
    const o = { name: f.properties.name, category: catName(p, f.properties.cat), folder: d ? d.name : '', description: f.properties.desc || '' };
    (f.properties.fields || []).forEach((kv) => { if (kv.k) o[kv.k] = kv.v; });
    const m = MC.Fx.measure(f);
    if (m.kind === 'line') o.length_m = +m.length.toFixed(2);
    if (m.kind === 'area') { o.area_m2 = +m.area.toFixed(2); o.perimeter_m = +m.perimeter.toFixed(2); }
    return o;
  }

  // ---- export --------------------------------------------------------------
  Fmt.geojson = function (p, features) {
    return JSON.stringify({
      type: 'FeatureCollection',
      name: p.name,
      features: features.map((f) => ({
        type: 'Feature', id: f.id, geometry: f.geometry,
        properties: Object.assign(flatProps(p, f), {
          _cat: f.properties.cat, _color: MC.Fx.color(f), _icon: MC.Fx.cat(f.properties.cat).icon,
          _fields: f.properties.fields, created: new Date(f.properties.created).toISOString(),
        }),
      })),
    }, null, 2);
  };

  function kmlColor(hex, a) {
    const h = hex.replace('#', '');
    return (a || 'ff') + h.slice(4, 6) + h.slice(2, 4) + h.slice(0, 2);
  }
  Fmt.kml = function (p, features) {
    const styles = p.categories.map((c) =>
      `<Style id="c_${esc(c.id)}"><IconStyle><color>${kmlColor(c.color)}</color><scale>1.1</scale><Icon><href>http://maps.google.com/mapfiles/kml/paddle/wht-blank.png</href></Icon></IconStyle>` +
      `<LineStyle><color>${kmlColor(c.color)}</color><width>3</width></LineStyle><PolyStyle><color>${kmlColor(c.color, '55')}</color></PolyStyle></Style>`).join('\n');
    const coords = (arr) => arr.map((c) => c[0] + ',' + c[1] + ',0').join(' ');
    const pm = features.map((f) => {
      const fp = flatProps(p, f);
      const ext = Object.entries(fp).map(([k, v]) => `<Data name="${esc(k)}"><value>${esc(v)}</value></Data>`).join('');
      const g = f.geometry;
      const geom = g.type === 'Point' ? `<Point><coordinates>${g.coordinates[0]},${g.coordinates[1]},0</coordinates></Point>`
        : g.type === 'LineString' ? `<LineString><tessellate>1</tessellate><coordinates>${coords(g.coordinates)}</coordinates></LineString>`
          : `<Polygon><outerBoundaryIs><LinearRing><coordinates>${coords(g.coordinates[0])}</coordinates></LinearRing></outerBoundaryIs></Polygon>`;
      return `<Placemark><name>${esc(f.properties.name)}</name><description>${esc(f.properties.desc)}</description><styleUrl>#c_${esc(f.properties.cat)}</styleUrl><ExtendedData>${ext}</ExtendedData>${geom}</Placemark>`;
    });
    let folders;
    if ((p.folders || []).length) {
      // the project's own folders (layers); loose items stay at document level
      folders = p.folders.map((d) => {
        const items = features.map((f, i) => (f.properties.folder === d.id ? pm[i] : null)).filter(Boolean);
        return items.length ? `<Folder><name>${esc(d.name)}</name>\n${items.join('\n')}\n</Folder>` : '';
      }).join('\n') + '\n' + features.map((f, i) => (!f.properties.folder || !p.folders.some((d) => d.id === f.properties.folder) ? pm[i] : '')).filter(Boolean).join('\n');
    } else {
      folders = p.categories.map((c) => {
        const items = features.map((f, i) => (f.properties.cat === c.id ? pm[i] : null)).filter(Boolean);
        return items.length ? `<Folder><name>${esc(c.icon + ' ' + c.name)}</name>\n${items.join('\n')}\n</Folder>` : '';
      }).join('\n');
    }
    return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${esc(p.name)}</name>\n${styles}\n${folders}\n</Document></kml>\n`;
  };

  Fmt.gpx = function (p, features) {
    const wpt = features.filter((f) => f.geometry.type === 'Point').map((f) =>
      `<wpt lat="${f.geometry.coordinates[1]}" lon="${f.geometry.coordinates[0]}"><name>${esc(f.properties.name)}</name><desc>${esc(f.properties.desc)}</desc><type>${esc(catName(p, f.properties.cat))}</type></wpt>`);
    const trk = features.filter((f) => f.geometry.type !== 'Point').map((f) => {
      const c = f.geometry.type === 'LineString' ? f.geometry.coordinates : f.geometry.coordinates[0];
      return `<trk><name>${esc(f.properties.name)}</name><desc>${esc(f.properties.desc)}</desc><type>${esc(catName(p, f.properties.cat))}</type><trkseg>${c.map((x) => `<trkpt lat="${x[1]}" lon="${x[0]}"/>`).join('')}</trkseg></trk>`;
    });
    return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="mapCreator" xmlns="http://www.topografix.com/GPX/1/1"><metadata><name>${esc(p.name)}</name></metadata>\n${wpt.join('\n')}\n${trk.join('\n')}\n</gpx>\n`;
  };

  Fmt.csv = function (p, features) {
    const rows = features.map((f) => {
      const o = flatProps(p, f);
      const m = MC.Fx.measure(f);
      const c = m.kind === 'point' ? m : m.kind === 'area' ? m.centroid : MC.Fx.coords(f)[0];
      return Object.assign({ type: MC.Fx.TYPE[f.geometry.type].label, lat: +c.lat.toFixed(7), lng: +c.lng.toFixed(7) }, o, { wkt: wkt(f.geometry) });
    });
    const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
    const cell = (v) => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    return '﻿' + [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n');
  };
  function wkt(g) {
    const s = (c) => c.map((x) => x[0] + ' ' + x[1]).join(', ');
    if (g.type === 'Point') return 'POINT (' + g.coordinates[0] + ' ' + g.coordinates[1] + ')';
    if (g.type === 'LineString') return 'LINESTRING (' + s(g.coordinates) + ')';
    return 'POLYGON ((' + s(g.coordinates[0]) + '))';
  }

  // Full project with photos (base64) — for backup / sharing between devices
  Fmt.projectFile = async function (p) {
    const photos = {};
    for (const f of p.features) for (const id of f.properties.photos || []) {
      const b = await MC.DB.get('photos', id);
      if (b) photos[id] = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); });
    }
    return JSON.stringify({ app: 'mapcreator-project', version: 1, project: p, photos });
  };

  // ---- import --------------------------------------------------------------
  function normGeom(g) {
    if (!g) return [];
    if (g.type === 'Point' || g.type === 'LineString') return [{ type: g.type, coordinates: g.type === 'Point' ? g.coordinates.slice(0, 2) : g.coordinates.map((c) => c.slice(0, 2)) }];
    if (g.type === 'Polygon') {
      const r = g.coordinates[0].map((c) => c.slice(0, 2));
      if (r.length && (r[0][0] !== r[r.length - 1][0] || r[0][1] !== r[r.length - 1][1])) r.push(r[0]);
      return [{ type: 'Polygon', coordinates: [r] }];
    }
    if (g.type === 'MultiPoint') return g.coordinates.map((c) => ({ type: 'Point', coordinates: c.slice(0, 2) }));
    if (g.type === 'MultiLineString') return g.coordinates.map((c) => normGeom({ type: 'LineString', coordinates: c })[0]);
    if (g.type === 'MultiPolygon') return g.coordinates.map((c) => normGeom({ type: 'Polygon', coordinates: c })[0]);
    if (g.type === 'GeometryCollection') return g.geometries.flatMap(normGeom);
    return [];
  }
  function matchCat(p, name, id) {
    if (id && p.categories.some((c) => c.id === id)) return id;
    const c = name && p.categories.find((x) => x.name === name || x.id === name);
    return c ? c.id : null;
  }
  const RESERVED = new Set(['name', 'Name', 'title', 'description', 'desc', 'category', 'folder', 'layer', '_cat', '_color', '_icon', '_fields', 'created', 'length_m', 'area_m2', 'perimeter_m', 'stroke', 'fill', 'marker-color']);
  Fmt.fromGeoJSON = function (o, p) {
    const feats = o.type === 'FeatureCollection' ? o.features : o.type === 'Feature' ? [o] : [{ type: 'Feature', geometry: o, properties: {} }];
    const out = [];
    feats.forEach((f) => {
      const pr = f.properties || {};
      normGeom(f.geometry).forEach((g) => {
        const fields = Array.isArray(pr._fields) ? pr._fields : Object.entries(pr).filter(([k, v]) => !RESERVED.has(k) && typeof v !== 'object').map(([k, v]) => ({ k, v: String(v) }));
        out.push({ type: 'Feature', geometry: g, properties: { name: pr.name || pr.Name || pr.title || 'بدون اسم', desc: pr.description || pr.desc || '', cat: matchCat(p, pr.category, pr._cat), folderName: pr.folder || pr.layer || null, fields } });
      });
    });
    return out;
  };

  const txt = (el, sel) => { const n = el.getElementsByTagName(sel)[0]; return n ? n.textContent.trim() : ''; };
  const parseCoords = (s) => s.trim().split(/\s+/).map((t) => t.split(',').map(Number)).filter((c) => c.length >= 2 && !isNaN(c[0])).map((c) => [c[0], c[1]]);
  Fmt.fromKML = function (text, p) {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    const out = [];
    Array.from(doc.getElementsByTagName('Placemark')).forEach((pm) => {
      const name = txt(pm, 'name') || 'بدون اسم';
      const desc = txt(pm, 'description').replace(/<[^>]+>/g, ' ').trim();
      const fields = Array.from(pm.getElementsByTagName('Data')).map((d) => ({ k: d.getAttribute('name'), v: txt(d, 'value') })).filter((kv) => !RESERVED.has(kv.k));
      const catField = Array.from(pm.getElementsByTagName('Data')).find((d) => d.getAttribute('name') === 'category');
      const cat = matchCat(p, catField ? txt(catField, 'value') : null);
      const parent = pm.parentNode && pm.parentNode.nodeName === 'Folder' ? txt(pm.parentNode, 'name') : null;
      const fd = Array.from(pm.getElementsByTagName('Data')).find((d) => d.getAttribute('name') === 'folder');
      const props = { name, desc, cat, fields, folderName: (fd && txt(fd, 'value')) || (parent && !p.categories.some((c) => parent.endsWith(c.name)) ? parent : null) };
      Array.from(pm.getElementsByTagName('Point')).forEach((g) => { const c = parseCoords(txt(g, 'coordinates')); if (c.length) out.push({ type: 'Feature', geometry: { type: 'Point', coordinates: c[0] }, properties: Object.assign({}, props) }); });
      Array.from(pm.getElementsByTagName('LineString')).forEach((g) => { const c = parseCoords(txt(g, 'coordinates')); if (c.length > 1) out.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: c }, properties: Object.assign({}, props) }); });
      Array.from(pm.getElementsByTagName('Polygon')).forEach((g) => {
        const ob = g.getElementsByTagName('outerBoundaryIs')[0] || g;
        const c = parseCoords(txt(ob, 'coordinates'));
        if (c.length > 2) out.push({ type: 'Feature', geometry: normGeom({ type: 'Polygon', coordinates: [c] })[0], properties: Object.assign({}, props) });
      });
    });
    return out;
  };
  Fmt.fromGPX = function (text, p) {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    const out = [];
    const pt = (n) => [+n.getAttribute('lon'), +n.getAttribute('lat')];
    Array.from(doc.getElementsByTagName('wpt')).forEach((w) => out.push({ type: 'Feature', geometry: { type: 'Point', coordinates: pt(w) }, properties: { name: txt(w, 'name') || 'نقطة', desc: txt(w, 'desc'), cat: matchCat(p, txt(w, 'type')) } }));
    ['trk', 'rte'].forEach((tag) => Array.from(doc.getElementsByTagName(tag)).forEach((t) => {
      const pts = Array.from(t.getElementsByTagName(tag === 'trk' ? 'trkpt' : 'rtept')).map(pt);
      if (pts.length > 1) out.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: pts }, properties: { name: txt(t, 'name') || 'مسار', desc: txt(t, 'desc'), cat: matchCat(p, txt(t, 'type')) || 'route' } });
    }));
    return out;
  };
  Fmt.fromCSV = function (text, p) {
    text = text.replace(/^﻿/, '');
    const rows = [];
    let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === ',' || ch === ';' || ch === '\t') { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    const head = rows.shift().map((h) => h.trim());
    const find = (...names) => head.findIndex((h) => names.includes(h.toLowerCase()));
    const iLat = find('lat', 'latitude', 'y', 'خط العرض'), iLng = find('lng', 'lon', 'long', 'longitude', 'x', 'خط الطول');
    const iName = find('name', 'الاسم', 'title'), iDesc = find('description', 'desc', 'الوصف'), iCat = find('category', 'التصنيف', 'type');
    const iWkt = find('wkt');
    const iFolder = find('folder', 'المجلد', 'layer', 'الطبقة');
    if ((iLat < 0 || iLng < 0) && iWkt < 0) throw new Error('لم أجد أعمدة lat / lng في ملف CSV');
    const skip = new Set([iLat, iLng, iName, iDesc, iCat, iWkt, iFolder]);
    return rows.filter((r) => r.length > 1 && r.some((c) => c.trim())).map((r) => {
      let geom = null;
      if (iWkt >= 0 && r[iWkt]) geom = fromWkt(r[iWkt]);
      if (!geom) geom = { type: 'Point', coordinates: [+r[iLng], +r[iLat]] };
      return {
        type: 'Feature', geometry: geom,
        properties: { name: r[iName] || 'بدون اسم', desc: iDesc >= 0 ? r[iDesc] : '', cat: matchCat(p, iCat >= 0 ? r[iCat] : null), folderName: iFolder >= 0 && r[iFolder] ? r[iFolder] : null, fields: head.map((h, i) => (skip.has(i) || /^(length_m|area_m2|perimeter_m)$/.test(h) ? null : { k: h, v: r[i] })).filter((x) => x && x.v) },
      };
    }).filter((f) => f.geometry.coordinates.flat(3).every((v) => !isNaN(v)));
  };
  function fromWkt(s) {
    const m = s.match(/^\s*(POINT|LINESTRING|POLYGON)\s*\(+([^)]*)\)+/i);
    if (!m) return null;
    const c = m[2].split(',').map((t) => t.trim().split(/\s+/).map(Number).slice(0, 2));
    const t = m[1].toUpperCase();
    if (t === 'POINT') return { type: 'Point', coordinates: c[0] };
    if (t === 'LINESTRING') return { type: 'LineString', coordinates: c };
    return normGeom({ type: 'Polygon', coordinates: [c] })[0];
  }

  // ---- upload templates ----------------------------------------------------
  Fmt.templateCSV = function (p) {
    const cat = (i) => (p.categories[i] || p.categories[0]).name;
    const rows = [
      ['name', 'category', 'folder', 'lat', 'lng', 'description', 'wkt', 'الحقبة', 'الحالة', 'المصدر'],
      ['جبل أحد', cat(6), 'الجبال', '24.5070', '39.6150', 'مثال: معلم نقطي — يكفي lat و lng', '', '', 'جيدة', 'زيارة ميدانية'],
      ['بئر عروة', cat(4), 'الآبار', '24.4893', '39.5683', 'مثال ثانٍ لمعلم نقطي', '', 'العصر الأموي', 'مندثرة', ''],
      ['درب قديم', cat(7), 'المسارات', '', '', 'مثال: مسار — ضع الإحداثيات في عمود wkt (خط طول ثم عرض)', 'LINESTRING (39.60 24.47, 39.61 24.48, 39.62 24.48)', '', '', ''],
      ['منطقة الدراسة', cat(8), '', '', '', 'مثال: مساحة — مضلع مغلق (أول نقطة = آخر نقطة)', 'POLYGON ((39.60 24.46, 39.62 24.46, 39.62 24.47, 39.60 24.47, 39.60 24.46))', '', '', ''],
    ];
    const cell = (v) => (/[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v);
    return '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
  };
  Fmt.templateGeoJSON = function (p) {
    const cat = (i) => (p.categories[i] || p.categories[0]).name;
    return JSON.stringify({
      type: 'FeatureCollection',
      _help: 'name / category / folder / description + any extra property becomes a research field. category must match a project category name.',
      _categories: p.categories.map((c) => c.name),
      features: [
        { type: 'Feature', properties: { name: 'جبل أحد', category: cat(6), folder: 'الجبال', description: 'معلم نقطي', 'الحالة': 'جيدة' }, geometry: { type: 'Point', coordinates: [39.615, 24.507] } },
        { type: 'Feature', properties: { name: 'درب قديم', category: cat(7), folder: 'المسارات', description: 'مسار' }, geometry: { type: 'LineString', coordinates: [[39.60, 24.47], [39.61, 24.48], [39.62, 24.48]] } },
        { type: 'Feature', properties: { name: 'منطقة الدراسة', category: cat(8), folder: '', description: 'مساحة' }, geometry: { type: 'Polygon', coordinates: [[[39.60, 24.46], [39.62, 24.46], [39.62, 24.47], [39.60, 24.47], [39.60, 24.46]]] } },
      ],
    }, null, 2);
  };

  // Detect & parse any supported text → {kind:'features'|'project', data}
  Fmt.parseAny = function (name, text, p) {
    const ext = (name.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase();
    if (ext === 'kml') return { kind: 'features', data: Fmt.fromKML(text, p) };
    if (ext === 'gpx') return { kind: 'features', data: Fmt.fromGPX(text, p) };
    if (ext === 'csv' || ext === 'tsv' || ext === 'txt') return { kind: 'features', data: Fmt.fromCSV(text, p) };
    return null;
  };

  MC.Fmt = Fmt;
})((window.MC = window.MC || {}));
