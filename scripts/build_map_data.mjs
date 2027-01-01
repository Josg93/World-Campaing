import fs from 'node:fs';
import { createRequire } from 'node:module';
import * as topojson from 'topojson-client';
import { geoNaturalEarth1, geoPath, geoGraticule10 } from 'd3-geo';

const require = createRequire(import.meta.url);
const world = require('world-atlas/countries-110m.json');
const landObj = topojson.feature(world, world.objects.land);
const countries = topojson.feature(world, world.objects.countries).features;

const WIDTH = 1200;
const HEIGHT = 600;
const GRID_COLS = 60;
const GRID_ROWS = 30;
const CELL_W = WIDTH / GRID_COLS; // 20
const CELL_H = HEIGHT / GRID_ROWS; // 20

// Fit Natural Earth 1 excluding Antarctica (010) & Fr. S. Antarctic Lands (260)
const validFeatures = countries.filter(
  (f) => String(f.id) !== '010' && String(f.id) !== '260',
);

const projection = geoNaturalEarth1().fitExtent(
  [
    [14, 18],
    [WIDTH - 14, HEIGHT - 20],
  ],
  { type: 'FeatureCollection', features: validFeatures },
);

const pathGen = geoPath(projection);

// Region mapping by ISO numeric ID (unsplit countries)
const ISO_TO_REGION = {
  // Greenland & Iceland
  304: 'greenland',
  352: 'greenland',

  // Mexico & Central America / Caribbean
  484: 'mexico',
  320: 'caribbean_ca',
  '084': 'caribbean_ca',
  340: 'caribbean_ca',
  222: 'caribbean_ca',
  558: 'caribbean_ca',
  188: 'caribbean_ca',
  591: 'caribbean_ca',
  192: 'caribbean_ca',
  388: 'caribbean_ca',
  332: 'caribbean_ca',
  214: 'caribbean_ca',
  630: 'caribbean_ca',
  '044': 'caribbean_ca',
  780: 'caribbean_ca',

  // South America
  170: 'gran_colombia',
  862: 'gran_colombia',
  328: 'gran_colombia',
  740: 'gran_colombia',
  218: 'andes_central',
  604: 'andes_central',
  '068': 'andes_central',
  152: 'chile',
  238: 'chile',
  '032': 'rio_plata',
  858: 'rio_plata',
  600: 'rio_plata',

  // Europe
  826: 'uk_ireland',
  372: 'uk_ireland',
  578: 'scandinavia',
  752: 'scandinavia',
  246: 'scandinavia',
  208: 'scandinavia',
  233: 'scandinavia',
  428: 'scandinavia',
  440: 'scandinavia',
  724: 'iberia',
  620: 'iberia',
  250: 'eu_west',
  '056': 'eu_west',
  528: 'eu_west',
  442: 'eu_west',
  276: 'eu_west',
  756: 'eu_west',
  380: 'italy_alps',
  '040': 'italy_alps',
  705: 'italy_alps',
  616: 'eu_central',
  203: 'eu_central',
  703: 'eu_central',
  348: 'eu_central',
  642: 'eu_central',
  100: 'eu_central',
  300: 'balkans_greece',
  '008': 'balkans_greece',
  191: 'balkans_greece',
  '070': 'balkans_greece',
  688: 'balkans_greece',
  499: 'balkans_greece',
  807: 'balkans_greece',
  196: 'balkans_greece',
  804: 'ukraine_belarus',
  112: 'ukraine_belarus',
  498: 'ukraine_belarus',

  // Africa
  504: 'maghreb',
  732: 'maghreb',
  '012': 'maghreb',
  788: 'maghreb',
  434: 'maghreb',
  818: 'egypt',
  478: 'west_africa',
  686: 'west_africa',
  270: 'west_africa',
  624: 'west_africa',
  324: 'west_africa',
  694: 'west_africa',
  430: 'west_africa',
  384: 'west_africa',
  288: 'west_africa',
  768: 'west_africa',
  204: 'west_africa',
  466: 'west_africa',
  854: 'west_africa',
  562: 'west_africa',
  566: 'west_africa',
  148: 'central_africa',
  120: 'central_africa',
  140: 'central_africa',
  226: 'central_africa',
  266: 'central_africa',
  178: 'central_africa',
  180: 'central_africa',
  '024': 'central_africa',
  729: 'sudan_horn',
  728: 'sudan_horn',
  232: 'sudan_horn',
  231: 'sudan_horn',
  262: 'sudan_horn',
  706: 'sudan_horn',
  404: 'east_africa',
  800: 'east_africa',
  646: 'east_africa',
  108: 'east_africa',
  834: 'east_africa',
  454: 'east_africa',
  508: 'east_africa',
  450: 'east_africa',
  516: 'southern_africa',
  '072': 'southern_africa',
  894: 'southern_africa',
  716: 'southern_africa',
  710: 'southern_africa',
  426: 'southern_africa',
  748: 'southern_africa',

  // Middle East & Caucasus
  792: 'anatolia',
  268: 'anatolia',
  '051': 'anatolia',
  '031': 'anatolia',
  376: 'israel_levant',
  275: 'israel_levant',
  422: 'israel_levant',
  400: 'israel_levant',
  760: 'mesopotamia',
  368: 'mesopotamia',
  414: 'mesopotamia',
  682: 'arabia',
  887: 'arabia',
  512: 'arabia',
  784: 'arabia',
  634: 'arabia',
  364: 'iran',

  // Central Asia & Mongolia & AfPak
  398: 'central_asia',
  860: 'central_asia',
  795: 'central_asia',
  417: 'central_asia',
  762: 'central_asia',
  496: 'mongolia',
  '004': 'afpak',
  586: 'afpak',

  // South / East / SE Asia & Oceania
  356: 'india',
  144: 'india',
  524: 'india',
  '064': 'india',
  '050': 'india',
  158: 'china_east',
  408: 'north_korea',
  392: 'japan_korea',
  410: 'japan_korea',
  104: 'indochina',
  764: 'indochina',
  418: 'indochina',
  704: 'indochina',
  116: 'indochina',
  458: 'indochina',
  360: 'maritime_sea',
  608: 'maritime_sea',
  '096': 'maritime_sea',
  626: 'maritime_sea',
  598: 'maritime_sea',
  '036': 'oceania',
  554: 'oceania',
  242: 'oceania',
  '090': 'oceania',
  548: 'oceania',
  540: 'oceania',
};

const NAME_FALLBACK = {
  'N. Cyprus': 'balkans_greece',
  Somaliland: 'sudan_horn',
  Kosovo: 'balkans_greece',
};

/**
 * Extract clean planar [x, y] closed polygon rings using d3-geo's own
 * spherical Natural Earth projection + antimeridian clipping.
 * Zero winding issues, zero ±180° wrap streaks!
 */
function projectFeatureToRings(feature) {
  const d = pathGen(feature);
  if (!d) return [];
  const subpaths = d.split('Z').filter((p) => p.trim().length > 0);
  const out = [];
  for (const sp of subpaths) {
    const pts = [];
    const re = /[ML](-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g;
    let m;
    while ((m = re.exec(sp)) !== null) {
      pts.push([parseFloat(m[1]), parseFloat(m[2])]);
    }
    if (pts.length >= 3) {
      const f = pts[0];
      const l = pts[pts.length - 1];
      if (Math.hypot(f[0] - l[0], f[1] - l[1]) < 0.01) pts.pop();
      if (pts.length >= 3) out.push(pts);
    }
  }
  return out;
}

/** Signed shoelace area & centroid of a planar ring */
function ringAreaAndCentroid(ring) {
  let area2 = 0;
  let cx = 0;
  let cy = 0;
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % n];
    const cross = x1 * y2 - x2 * y1;
    area2 += cross;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
  }
  if (Math.abs(area2) < 1e-6) {
    const sx = ring.reduce((acc, p) => acc + p[0], 0) / n;
    const sy = ring.reduce((acc, p) => acc + p[1], 0) / n;
    return { area: 0, cx: sx, cy: sy };
  }
  return {
    area: Math.abs(area2) / 2,
    cx: cx / (3 * area2),
    cy: cy / (3 * area2),
  };
}

/** Even-odd point-in-polygon check for planar rings */
function pointInRing(px, py, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInRegion(px, py, rings) {
  let inside = false;
  for (const r of rings) {
    if (pointInRing(px, py, r)) inside = !inside;
  }
  return inside;
}

/** Exact planar half-plane clip using a smooth scalar function f(x, y) >= 0 */
function clipPlanarRing(ring, evalFn) {
  if (ring.length < 3) return [];
  const out = [];
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const curr = ring[i];
    const prev = ring[(i + n - 1) % n];
    const vc = evalFn(curr[0], curr[1]);
    const vp = evalFn(prev[0], prev[1]);
    if (vc >= 0) {
      if (vp < 0) {
        const t = vp / (vp - vc || 1e-12);
        out.push([prev[0] + t * (curr[0] - prev[0]), prev[1] + t * (curr[1] - prev[1])]);
      }
      out.push(curr);
    } else if (vp >= 0) {
      const t = vp / (vp - vc || 1e-12);
      out.push([prev[0] + t * (curr[0] - prev[0]), prev[1] + t * (curr[1] - prev[1])]);
    }
  }
  return out.length >= 3 ? out : [];
}

/**
 * Split a country's ALREADY-PROJECTED planar SVG rings by screen-space lon/lat
 * using exact bisection-free meridian/parallel clipping curves!
 * Because rings are already projected by d3-geo, antimeridian cuts (±180°)
 * NEVER wrap across the planet.
 */
function clipRingByLonLat(ring, minLon, maxLon, minLat, maxLat) {
  // Natural Earth 1 parallels are exact straight horizontal lines (y = const)!
  const yTop = projection([0, maxLat])[1];
  const yBot = projection([0, minLat])[1];

  let r = ring;
  // Filter against parallels first (remember screen y increases southward)
  r = clipPlanarRing(r, (_x, y) => y - yTop);
  if (r.length < 3) return [];
  r = clipPlanarRing(r, (_x, y) => yBot - y);
  if (r.length < 3) return [];

  // For meridians, Natural Earth 1 gives x(lon, y) linearly proportional to lon!
  const xAtLon = (lon, y) => {
    const ref0 = projection([0, 0]);
    const ref90 = projection([90, 0]);
    const center = ref0[0];
    const unitScale = (ref90[0] - center) / 90;
    // Invert approximate lat from y via projection.invert([center, y])
    const ll = projection.invert([center, y]);
    const lat = ll ? ll[1] : 0;
    return projection([lon, lat])[0] ?? (center + lon * unitScale);
  };

  if (minLon > -179.9) {
    r = clipPlanarRing(r, (x, y) => x - xAtLon(minLon, y));
    if (r.length < 3) return [];
  }
  if (maxLon < 179.9) {
    r = clipPlanarRing(r, (x, y) => xAtLon(maxLon, y) - x);
    if (r.length < 3) return [];
  }
  return r;
}

function splitRings(rings, slices) {
  const out = [];
  for (const slice of slices) {
    const kept = [];
    for (const ring of rings) {
      // Quick bbox check to skip tiny disconnected islands on the other side of the antimeridian
      const { cx, cy } = ringAreaAndCentroid(ring);
      if (slice.skipLeftOf !== undefined && cx < slice.skipLeftOf) continue;
      if (slice.skipRightOf !== undefined && cx > slice.skipRightOf) continue;
      if (slice.minLatOnly !== undefined || slice.maxLonOnly !== undefined) {
        const ll = projection.invert([cx, cy]);
        if (ll && slice.requireWest && ll[0] > 0) continue;
        if (ll && slice.requireEast && ll[0] < 0) continue;
      }
      const c = clipRingByLonLat(
        ring,
        slice.minLon,
        slice.maxLon,
        slice.minLat,
        slice.maxLat,
      );
      if (c.length >= 3 && ringAreaAndCentroid(c).area > 0.2) {
        kept.push(c);
      }
    }
    if (kept.length > 0) {
      out.push({ regionId: slice.regionId, rings: kept });
    }
  }
  return out;
}

// Convert rings back to crisp rounded SVG path string
function ringsToPath(rings) {
  return rings
    .map(
      (r) =>
        'M' +
        r.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L') +
        'Z',
    )
    .join('');
}

// Collect planar rings per region
const regionRings = {};
function addRings(regionId, rings) {
  if (!regionRings[regionId]) regionRings[regionId] = [];
  regionRings[regionId].push(...rings);
}

for (const feat of validFeatures) {
  const id = String(feat.id ?? '');
  const name = feat.properties?.name || '';
  const rings = projectFeatureToRings(feat);

  if (id === '840') {
    // USA: Alaska (only north-west hemisphere), West, Central, East
    const parts = splitRings(rings, [
      { regionId: 'alaska', minLon: -180, maxLon: -129, minLat: 51, maxLat: 75, skipRightOf: 360 },
      { regionId: 'usa_west', minLon: -180, maxLon: -103, minLat: 15, maxLat: 50, skipRightOf: 420 },
      { regionId: 'usa_central', minLon: -103, maxLon: -84, minLat: 20, maxLat: 50, skipRightOf: 480 },
      { regionId: 'usa_east', minLon: -84, maxLon: -60, minLat: 20, maxLat: 50, skipRightOf: 540 },
    ]);
    for (const p of parts) addRings(p.regionId, p.rings);
  } else if (id === '124') {
    // Canada: West / East (keep out of eastern Siberia!)
    const parts = splitRings(rings, [
      { regionId: 'canada_west', minLon: -145, maxLon: -96, minLat: 41, maxLat: 86, skipRightOf: 480 },
      { regionId: 'canada_east', minLon: -96, maxLon: -50, minLat: 41, maxLat: 86, skipRightOf: 600 },
    ]);
    for (const p of parts) addRings(p.regionId, p.rings);
  } else if (id === '076') {
    // Brazil: Amazonia (North) / Brasil Atlántico y Sur (South)
    const parts = splitRings(rings, [
      { regionId: 'amazonia', minLon: -80, maxLon: -30, minLat: -11, maxLat: 10 },
      { regionId: 'brazil_south', minLon: -80, maxLon: -30, minLat: -36, maxLat: -11 },
    ]);
    for (const p of parts) addRings(p.regionId, p.rings);
  } else if (id === '643') {
    // Russia: 4 geographic zones (keep every piece strictly inside Eastern Hemisphere except tiny Chukotka tip)
    const parts = splitRings(rings, [
      { regionId: 'russia_west', minLon: 18, maxLon: 60, minLat: 40, maxLat: 85, skipLeftOf: 550 },
      { regionId: 'russia_urals', minLon: 60, maxLon: 95, minLat: 40, maxLat: 85, skipLeftOf: 650 },
      { regionId: 'russia_east', minLon: 95, maxLon: 132, minLat: 40, maxLat: 85, skipLeftOf: 760 },
      { regionId: 'russia_fareast', minLon: 132, maxLon: 180, minLat: 40, maxLat: 85, skipLeftOf: 860 },
      // Tiny Chukotka eastern tip past +180° (appears at far left edge x < 120)
      { regionId: 'russia_fareast', minLon: -180, maxLon: -165, minLat: 62, maxLat: 75, skipRightOf: 140 },
    ]);
    for (const p of parts) addRings(p.regionId, p.rings);
  } else if (id === '156') {
    // China: West (Tibet/Xinjiang) / East (Coastal & Heartland)
    const parts = splitRings(rings, [
      { regionId: 'china_west', minLon: 70, maxLon: 106, minLat: 15, maxLat: 56 },
      { regionId: 'china_east', minLon: 106, maxLon: 136, minLat: 15, maxLat: 56 },
    ]);
    for (const p of parts) addRings(p.regionId, p.rings);
  } else if (ISO_TO_REGION[id]) {
    addRings(ISO_TO_REGION[id], rings);
  } else if (NAME_FALLBACK[name]) {
    addRings(NAME_FALLBACK[name], rings);
  } else {
    console.warn('UNMAPPED FEATURE:', id, name);
  }
}

const regionIds = Object.keys(regionRings).sort();
console.log('TOTAL REGIONS BUILT:', regionIds.length);
if (regionIds.length !== 50) {
  console.error('Expected 50 regions, got', regionIds.length, regionIds);
  process.exit(1);
}

// Compute SVG paths and MAINLAND centroids (from the LARGEST polygon ring per region!)
const regionPaths = {};
const regionCentroids = {};
const regionCells = {};

for (const rid of regionIds) {
  const rings = regionRings[rid];
  regionPaths[rid] = ringsToPath(rings);

  // Pick largest polygon ring as mainland anchor (so NZ/Madagascar/Iceland/Chukotka don't hijack centroids!)
  let best = { area: -1, cx: 0, cy: 0 };
  for (const r of rings) {
    const info = ringAreaAndCentroid(r);
    if (info.area > best.area) best = info;
  }
  regionCentroids[rid] = [Number(best.cx.toFixed(1)), Number(best.cy.toFixed(1))];
  regionCells[rid] = [];
}

// Assign every fine grid cell (60 x 30) using EXACT planar point-in-polygon
// matching the exact SVG paths we just generated!
for (let row = 0; row < GRID_ROWS; row++) {
  for (let col = 0; col < GRID_COLS; col++) {
    const px = col * CELL_W + CELL_W / 2;
    const py = row * CELL_H + CELL_H / 2;
    for (const rid of regionIds) {
      if (pointInRegion(px, py, regionRings[rid])) {
        regionCells[rid].push([col, row]);
        break;
      }
    }
  }
}

// Guarantee every region has at least 1 grid cell, anchor centroid inside mainland,
// AND sort cells by distance from the mainland centroid so initial flags/pieces sit
// right in the heart of each region instead of on outer islands!
for (const rid of regionIds) {
  const [mcx, mcy] = regionCentroids[rid];
  if (regionCells[rid].length === 0) {
    const col = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(mcx / CELL_W)));
    const row = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(mcy / CELL_H)));
    regionCells[rid].push([col, row]);
  }
  regionCells[rid].sort((a, b) => {
    const da = Math.hypot(a[0] * CELL_W + CELL_W / 2 - mcx, a[1] * CELL_H + CELL_H / 2 - mcy);
    const db = Math.hypot(b[0] * CELL_W + CELL_W / 2 - mcx, b[1] * CELL_H + CELL_H / 2 - mcy);
    return da - db;
  });
  const best = regionCells[rid][0];
  regionCentroids[rid] = [
    Number((best[0] * CELL_W + CELL_W / 2).toFixed(1)),
    Number((best[1] * CELL_H + CELL_H / 2).toFixed(1)),
  ];
}

// Sanity check: Alaska must stay strictly on the left side of the map (col < 20)
const badAlaska = regionCells.alaska.filter(([c]) => c >= 20);
if (badAlaska.length > 0) {
  console.error('ERROR: Alaska leaked outside western North America!', badAlaska);
  process.exit(1);
}
console.log('Alaska cells (all clean):', regionCells.alaska);
console.log('Russia Far East cells sample:', regionCells.russia_fareast.slice(0, 6));
console.log('Oceania first 5 cells (should be Australia):', regionCells.oceania.slice(0, 5));

function roundPath(d) {
  if (!d) return '';
  return d.replace(/-?\d+\.\d+/g, (m) => Number(m).toFixed(1));
}

const coastlinePath = roundPath(pathGen(landObj));
const graticulePath = roundPath(pathGen(geoGraticule10()));

const output = `// Auto-generated from Natural Earth 110m (world-atlas) via scripts/build_map_data.mjs
export const MAP_WIDTH = ${WIDTH};
export const MAP_HEIGHT = ${HEIGHT};
export const GRID_COLS = ${GRID_COLS};
export const GRID_ROWS = ${GRID_ROWS};
export const CELL_W = ${CELL_W};
export const CELL_H = ${CELL_H};

export const GRATICULE_PATH = ${JSON.stringify(graticulePath)};
export const COASTLINE_PATH = ${JSON.stringify(coastlinePath)};

export const REGION_PATHS: Record<string, string> = ${JSON.stringify(regionPaths, null, 2)};

export const REGION_CENTROIDS: Record<string, [number, number]> = ${JSON.stringify(regionCentroids)};

export const REGION_CELLS: Record<string, Array<[number, number]>> = ${JSON.stringify(regionCells)};
`;

fs.writeFileSync('src/game/mapGeometry.ts', output, 'utf8');
console.log('Wrote src/game/mapGeometry.ts (' + Math.round(output.length / 1024) + ' KB)');
console.log(
  'Cells per region min/max:',
  Math.min(...regionIds.map((r) => regionCells[r].length)),
  '/',
  Math.max(...regionIds.map((r) => regionCells[r].length)),
);
console.log(
  'Small regions (<=2 cells):',
  regionIds
    .filter((r) => regionCells[r].length <= 2)
    .map((r) => `${r}:${regionCells[r].length}`),
);
