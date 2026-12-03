// IFC vertices already use metres, with Y up. Project the existing mesh onto
// a fixed orthographic view and reuse it while the user changes their selection.
const WIDTH = 760;
const HEIGHT = 494;
const RASTER_SCALE = 0.6;
const RASTER_WIDTH = Math.ceil(WIDTH * RASTER_SCALE);
const RASTER_HEIGHT = Math.ceil(HEIGHT * RASTER_SCALE);
const MARGIN = 42;
const MAX_MESHES = 4000;
const MAX_FACES = 7600;
const MAX_EXTRA_HIGHLIGHTS = 512;
const MAX_PIXEL_VISITS = 18000000;
const MAX_DETAILED_TRIANGLES = 380;
const MAX_SILHOUETTE_POINTS = 192;
const MAX_DETAIL_SAMPLES = 220000;
const SIN_AZIMUTH = Math.sin(Math.PI * 0.19);
const COS_AZIMUTH = Math.cos(Math.PI * 0.19);
const SIN_ELEVATION = Math.sin(Math.PI * 0.145);
const COS_ELEVATION = Math.cos(Math.PI * 0.145);
const NEUTRAL = ["#90948e", "#b0b4ac", "#cdd0c8", "#e4e6df"];
const FLOOR = ["#777e76", "#929990", "#aab1a7", "#d1d6cc"];
const OPENING = ["#555e5d", "#6d7b7a", "#819190", "#a2b1ad"];
const ORANGE = ["#c64112", "#e3561b", "#f6722c", "#ffa164"];
const projectedByModel = new WeakMap();

function project(vertices, index) {
  const offset = index * 3;
  const x = vertices[offset], y = vertices[offset + 1], z = vertices[offset + 2];
  const distance = SIN_AZIMUTH * x + COS_AZIMUTH * z;
  return [
    COS_AZIMUTH * x - SIN_AZIMUTH * z,
    SIN_ELEVATION * distance - COS_ELEVATION * y,
    COS_ELEVATION * distance + SIN_ELEVATION * y,
  ];
}

function turn(a, b, c) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function hull(points) {
  const sorted = [...points].sort(([x, y], [u, v]) => x - u || y - v);
  const chain = order => {
    const out = [];
    for (const point of order) {
      while (out.length >= 2 && turn(out.at(-2), out.at(-1), point) <= 0) out.pop();
      out.push(point);
    }
    return out.slice(0, -1);
  };
  return [...chain(sorted), ...chain(sorted.reverse())];
}

function footprint(mesh) {
  const { positions } = mesh;
  const vertexCount = Math.floor((positions?.length ?? 0) / 3);
  if (vertexCount < 3) return null;
  const points = [];
  const stride = Math.ceil(vertexCount / MAX_SILHOUETTE_POINTS);
  for (let i = 0; i < vertexCount; i += stride) {
    const point = project(positions, i);
    if (point.every(Number.isFinite)) points.push(point);
  }
  const last = project(positions, vertexCount - 1);
  if (last.every(Number.isFinite)) points.push(last);
  if (points.length < 3) return null;
  const outline = hull(points);
  if (outline.length < 3) return null;
  const xs = outline.map(p => p[0]), ys = outline.map(p => p[1]);
  const bounds = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const area = (bounds[2] - bounds[0]) * (bounds[3] - bounds[1]);
  const depth = points.reduce((sum, p) => sum + p[2], 0) / points.length;
  return { id: mesh.expressID, mesh, outline, area, bounds, depth };
}

function faceShade(positions, i, j, k) {
  const ax = positions[j] - positions[i], ay = positions[j + 1] - positions[i + 1];
  const az = positions[j + 2] - positions[i + 2];
  const bx = positions[k] - positions[i], by = positions[k + 1] - positions[i + 1];
  const bz = positions[k + 2] - positions[i + 2];
  const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
  const size = Math.hypot(nx, ny, nz);
  if (!size) return 1;
  const light = Math.abs(nx * 0.48 + ny * 0.84 + nz * 0.25) / size;
  return Math.min(3, Math.floor(light * 4));
}

function facesOf(piece) {
  const { positions, index } = piece.mesh;
  const vertices = Array.from({ length: positions.length / 3 }, (_, i) => project(positions, i));
  const faces = [];
  for (let i = 0; i + 2 < index.length; i += 3) {
    const [a, b, c] = [index[i], index[i + 1], index[i + 2]];
    const points = [vertices[a], vertices[b], vertices[c]];
    if (!points.every(point => point?.every(Number.isFinite))) continue;
    const winding = turn(...points);
    if (Math.abs(winding) < 1e-8) continue;
    if (winding < 0) points.reverse();
    faces.push({
      id: piece.id, points,
      depth: (points[0][2] + points[1][2] + points[2][2]) / 3,
      shade: faceShade(positions, a * 3, b * 3, c * 3),
    });
  }
  return faces;
}

function getRecent(cache, key) {
  if (!cache.has(key)) return null;
  const value = cache.get(key);
  cache.delete(key);
  cache.set(key, value);
  return value;
}

function saveRecent(cache, key, value, limit) {
  cache.set(key, value);
  if (cache.size > limit) cache.delete(cache.keys().next().value);
}

function prepare(model, visibleIds) {
  let scopes = projectedByModel.get(model);
  if (!scopes) {
    scopes = new Map();
    projectedByModel.set(model, scopes);
  }
  const scope = visibleIds ? [...visibleIds].sort((a, b) => a - b).join(",") : "*";
  const cached = getRecent(scopes, scope);
  if (cached) return cached;
  const pieces = [];
  for (const mesh of model.meshes ?? []) {
    if (visibleIds && !visibleIds.has(mesh.expressID)) continue;
    const piece = footprint(mesh);
    if (piece) pieces.push(piece);
  }
  pieces.sort((a, b) => b.area - a.area);
  const smallerMeshes = new Map();
  const bounds = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [index, piece] of pieces.entries()) {
    bounds[0] = Math.min(bounds[0], piece.bounds[0]);
    bounds[1] = Math.min(bounds[1], piece.bounds[1]);
    bounds[2] = Math.max(bounds[2], piece.bounds[2]);
    bounds[3] = Math.max(bounds[3], piece.bounds[3]);
    if (index >= MAX_MESHES) {
      const entries = smallerMeshes.get(piece.id) ?? [];
      entries.push(piece.mesh);
      smallerMeshes.set(piece.id, entries);
    }
  }
  pieces.length = Math.min(pieces.length, MAX_MESHES);
  const faces = [];
  let remaining = MAX_FACES - pieces.length;
  for (const piece of pieces) {
    const triangles = (piece.mesh.index?.length ?? 0) / 3;
    if (triangles > 0 && triangles <= MAX_DETAILED_TRIANGLES && triangles <= remaining
      && piece.mesh.positions.length <= triangles * 9) {
      const detail = facesOf(piece);
      if (detail.length) {
        faces.push(...detail);
        remaining -= detail.length - 1;
        continue;
      }
    }
    faces.push({ id: piece.id, points: piece.outline, depth: piece.depth, shade: 1 });
  }
  faces.sort((a, b) => a.depth - b.depth);
  const result = { pieces, faces, bounds, smallerMeshes, images: new Map(), details: new Map() };
  saveRecent(scopes, scope, result, 3);
  return result;
}

function selectedOutlines(pieces, smallerMeshes, highlightedIds) {
  const outlines = pieces.filter(({ id }) => highlightedIds?.has(id)).map(piece => piece.outline);
  let remaining = MAX_EXTRA_HIGHLIGHTS;
  for (const id of highlightedIds ?? []) {
    for (const mesh of smallerMeshes.get(id) ?? []) {
      const piece = footprint(mesh);
      if (piece) outlines.push(piece.outline);
      if (--remaining === 0) return outlines;
    }
  }
  return outlines;
}

function geometricEdges(piece, horizontalOnly) {
  const { positions, index } = piece.mesh;
  const isLevel = ([, y, depth], [, v, z]) =>
    !horizontalOnly || Math.abs((depth - z) * SIN_ELEVATION - (y - v) * COS_ELEVATION) < .002;
  if (!index?.length || index.length > MAX_DETAILED_TRIANGLES * 3
    || positions.length > MAX_DETAILED_TRIANGLES * 9) {
    return piece.outline.map((point, i) => [point, piece.outline[(i + 1) % piece.outline.length]])
      .filter(([a, b]) => isLevel(a, b));
  }
  const points = Array.from({ length: positions.length / 3 }, (_, i) => project(positions, i));
  // IFC tessellation can duplicate a vertex for every face normal. Merge those
  // positions before identifying creases, so a flat window has no diagonal.
  const keys = points.map(point => point.map(value => Math.round(value * 100000)).join(","));
  const edges = new Map();
  for (let i = 0; i + 2 < index.length; i += 3) {
    const ia = index[i], ib = index[i + 1], ic = index[i + 2];
    const a = points[ia], b = points[ib], c = points[ic];
    if (![a, b, c].every(point => point?.every(Number.isFinite))) continue;
    const u = b.map((value, axis) => value - a[axis]), v = c.map((value, axis) => value - a[axis]);
    const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const length = Math.hypot(...normal);
    if (length < 1e-9) continue;
    const unit = normal.map(n => n / length);
    for (const [from, to] of [[ia, ib], [ib, ic], [ic, ia]]) {
      if (keys[from] === keys[to] || !isLevel(points[from], points[to])) continue;
      const key = keys[from] < keys[to] ? keys[from] + "|" + keys[to] : keys[to] + "|" + keys[from];
      const edge = edges.get(key);
      if (!edge) {
        edges.set(key, { points: [points[from], points[to]], normal: unit, count: 1, crease: false });
      } else {
        edge.count++;
        edge.crease ||= Math.abs(unit.reduce((sum, n, axis) => sum + n * edge.normal[axis], 0)) < .97;
      }
    }
  }
  return [...edges.values()].filter(edge => edge.count === 1 || edge.crease).map(edge => edge.points);
}

function detailPath(scope, roles, scale, x0, y0, key) {
  const cached = getRecent(scope.details, key);
  if (cached) return cached;
  const layers = { floor: [], opening: [] };
  let budget = MAX_DETAIL_SAMPLES;
  for (const piece of scope.pieces) {
    const isOpening = roles.openingIds?.has(piece.id);
    const isFloor = roles.floorEdgeIds?.has(piece.id);
    if (!isOpening && !isFloor) continue;
    const layer = isOpening ? layers.opening : layers.floor;
    const tolerance = Math.max(isOpening ? .23 : .075, 1.4 / scale);
    for (const [a, b] of geometricEdges(piece, !isOpening)) {
      const startX = x0 + a[0] * scale, startY = y0 + a[1] * scale;
      const dx = (b[0] - a[0]) * scale, dy = (b[1] - a[1]) * scale;
      const length = Math.hypot(dx, dy);
      if (length < 1.4) continue;
      const steps = scope.pixelDepths ? Math.ceil(length / 1.65) : 1;
      budget -= steps + 1;
      if (budget < 0) break;
      const coord = t => (startX + dx * t).toFixed(1) + " " + (startY + dy * t).toFixed(1);
      let first = null;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = Math.floor((startX + dx * t) * RASTER_SCALE);
        const y = Math.floor((startY + dy * t) * RASTER_SCALE);
        const front = scope.pixelDepths?.[y * RASTER_WIDTH + x] ?? -Infinity;
        const visible = a[2] + (b[2] - a[2]) * t >= front - tolerance;
        if (visible && first === null) first = t;
        if (first !== null && (!visible || i === steps)) {
          const last = visible ? t : (i - 1) / steps;
          if ((last - first) * length >= 1.1) layer.push("M" + coord(first) + "L" + coord(last));
          first = null;
        }
      }
    }
    if (budget < 0) break;
  }
  const path = (segments, tag, color, width) => segments.length
    ? `<path data-layer="${tag}" d="${segments.join("")}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`
    : "";
  const markup = path(layers.floor, "floor-edges", "#505951", "1.65")
    + path(layers.opening, "openings", "#394542", "1.35");
  saveRecent(scope.details, key, { markup }, 2);
  return { markup };
}

function drawTriangle([a, b, c], face, depths, indices, budget) {
  const area = turn(a, b, c);
  if (area <= 0) return budget;
  const minX = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
  const maxX = Math.min(RASTER_WIDTH - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
  const minY = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
  const maxY = Math.min(RASTER_HEIGHT - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
  const remaining = budget - (maxX - minX + 1) * (maxY - minY + 1);
  if (remaining < 0) return remaining;
  for (let y = minY; y <= maxY; y++) {
    const start = [minX + .5, y + .5];
    let u = turn(b, c, start), v = turn(c, a, start), w = turn(a, b, start);
    for (let x = minX, pixel = y * RASTER_WIDTH + minX; x <= maxX; x++, pixel++) {
      if (u >= -1e-6 && v >= -1e-6 && w >= -1e-6) {
        const depth = (u * a[2] + v * b[2] + w * c[2]) / area;
        if (depth > depths[pixel]) {
          depths[pixel] = depth;
          indices[pixel] = face;
        }
      }
      u += b[1] - c[1];
      v += c[1] - a[1];
      w += a[1] - b[1];
    }
  }
  return remaining;
}

function rasterSurface(scope, scale, x0, y0, roles) {
  if (!globalThis.document || scope.pixelFaces === false) return null;
  const { faces } = scope;
  // A small CPU depth buffer is built once per scope. Clicking a new floor
  // recolors the cached visible pixels, with no WebGL context or scene redraw.
  if (!scope.pixelFaces) {
    const depths = new Float32Array(RASTER_WIDTH * RASTER_HEIGHT).fill(-Infinity);
    const indices = new Int16Array(RASTER_WIDTH * RASTER_HEIGHT).fill(-1);
    let budget = MAX_PIXEL_VISITS;
    for (const [index, face] of faces.entries()) {
      const points = face.points.map(([x, y, z]) => [(x0 + scale * x) * RASTER_SCALE, (y0 + scale * y) * RASTER_SCALE, z]);
      for (let i = 1; i < points.length - 1; i++) {
        budget = drawTriangle([points[0], points[i], points[i + 1]], index, depths, indices, budget);
        if (budget < 0) {
          scope.pixelFaces = false;
          return null;
        }
      }
    }
    scope.pixelFaces = indices;
    scope.pixelDepths = depths;
  }
  const canvas = document.createElement("canvas");
  canvas.width = RASTER_WIDTH;
  canvas.height = RASTER_HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) return null;
  const image = context.createImageData(RASTER_WIDTH, RASTER_HEIGHT);
  const colors = faces.map(({ id, shade }) => {
    const hex = (roles.highlightedIds?.has(id) ? ORANGE
      : roles.openingIds?.has(id) ? OPENING
        : roles.floorEdgeIds?.has(id) ? FLOOR : NEUTRAL)[shade];
    return Number.parseInt(hex.slice(1), 16);
  });
  const { data } = image;
  for (const [pixel, face] of scope.pixelFaces.entries()) {
    if (face < 0) continue;
    const out = pixel * 4, color = colors[face];
    data[out] = (color >> 16) & 255;
    data[out + 1] = (color >> 8) & 255;
    data[out + 2] = color & 255;
    data[out + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  return `<image width="${WIDTH}" height="${HEIGHT}" preserveAspectRatio="none" href="${canvas.toDataURL("image/png")}"/>`;
}

export function createIfcPreview(model, { visibleIds, highlightedIds, floorEdgeIds, openingIds } = {}) {
  if (!model) return null;
  const scope = prepare(model, visibleIds);
  const { pieces, faces, bounds, smallerMeshes, images } = scope;
  if (!pieces.length) return null;
  const idsKey = ids => ids ? [...ids].sort((a, b) => a - b).join(",") : "";
  const detailKey = idsKey(floorEdgeIds) + "|" + idsKey(openingIds);
  const cacheKey = idsKey(highlightedIds) + "|" + detailKey;
  const cached = getRecent(images, cacheKey);
  if (cached) return cached;

  const [minX, minY, maxX, maxY] = bounds;
  const scale = Math.min((WIDTH - 2 * MARGIN) / (maxX - minX), (HEIGHT - 2 * MARGIN) / (maxY - minY));
  if (!Number.isFinite(scale) || scale <= 0) return null;
  const x0 = (WIDTH - scale * (minX + maxX)) / 2;
  const y0 = (HEIGHT - scale * (minY + maxY)) / 2;
  const pointsPath = points => points.map(([x, y], i) =>
    `${i ? "L" : "M"}${Math.round(x0 + scale * x)} ${Math.round(y0 + scale * y)}`).join("") + "Z";

  const roles = { highlightedIds, floorEdgeIds, openingIds };
  let surface = rasterSurface(scope, scale, x0, y0, roles);
  if (!surface) {
    // Keep a static vector fallback where a 2D rendering context is unavailable.
    const paths = [];
    for (const face of faces) {
      const fill = (highlightedIds?.has(face.id) ? ORANGE
        : openingIds?.has(face.id) ? OPENING
          : floorEdgeIds?.has(face.id) ? FLOOR : NEUTRAL)[face.shade];
      const path = pointsPath(face.points);
      if (paths.at(-1)?.fill === fill) paths.at(-1).path += path;
      else paths.push({ fill, path });
    }
    surface = paths.map(({ fill, path }) =>
      `<path fill="${fill}" stroke="${fill}" stroke-width=".7" stroke-linejoin="round" d="${path}"/>`).join("");
  }
  const details = detailPath(scope, roles, scale, x0, y0, detailKey);
  // Keep a selected internal slab readable where the exterior shell covers it.
  const selected = selectedOutlines(pieces, smallerMeshes, highlightedIds);
  const accents = selected.length
    ? `<path data-layer="selection" fill="#ff6e28" fill-opacity=".24" stroke="#e85212" stroke-width="2.35" stroke-dasharray="5 3" stroke-linejoin="round" d="${selected.map(pointsPath).join("")}"/>`
    : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}">${surface}${details.markup}${accents}</svg>`;
  const url = "data:image/svg+xml," + encodeURIComponent(svg);
  saveRecent(images, cacheKey, url, 5);
  return url;
}
