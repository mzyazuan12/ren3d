// Ren 3D geometry toolkit (three.js r128): the solids every kit is made of.
// Bevelled boxes, plates with holes, swept tubes and flat ribbons, lofts of
// superellipse sections (fuselages, hulls), airfoil wings and blades, shells
// of revolution with a wall and an open wedge, and smooth-blended implicit
// surfaces (organs, cells) meshed with surface nets. Pure geometry: no scene,
// no materials. Browser: window.RenGeo. Node (tests): require(...)(THREE).
(function initRenGeo(root, factory) {
  "use strict";
  if (typeof module === "object" && module.exports) module.exports = factory;
  else root.RenGeo = factory(root.THREE);
})(typeof globalThis !== "undefined" ? globalThis : this, (THREE) => {
  "use strict";
  const DEG = Math.PI / 180;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

  // ------------------------------------------------------------ basics
  // Turns a geometry built along one axis to lie along another.
  function orient(geometry, axis, from = "y") {
    if (!axis || axis === from) return geometry;
    const m = new THREE.Matrix4();
    if (from === "y") {
      if (axis === "x") m.makeRotationZ(-Math.PI / 2);
      else if (axis === "z") m.makeRotationX(Math.PI / 2);
    } else if (from === "z") {
      if (axis === "y") m.makeRotationX(-Math.PI / 2);
      else if (axis === "x") m.makeRotationY(Math.PI / 2);
    } else if (from === "x") {
      if (axis === "y") m.makeRotationZ(Math.PI / 2);
      else if (axis === "z") m.makeRotationY(-Math.PI / 2);
    }
    geometry.applyMatrix4(m);
    return geometry;
  }

  // The rotation that takes a kit built along `from` to `axis`.
  function axisMatrix(axis, from = "y") {
    const m = new THREE.Matrix4();
    if (!axis || axis === from) return m;
    if (from === "y") { if (axis === "x") m.makeRotationZ(-Math.PI / 2); else if (axis === "z") m.makeRotationX(Math.PI / 2); }
    else if (from === "x") { if (axis === "y") m.makeRotationZ(Math.PI / 2); else if (axis === "z") m.makeRotationY(-Math.PI / 2); }
    else if (from === "z") { if (axis === "y") m.makeRotationX(-Math.PI / 2); else if (axis === "x") m.makeRotationY(Math.PI / 2); }
    return m;
  }

  // One geometry from many (each optionally moved by a matrix). Keeps
  // positions, normals and, when every piece has them, uvs.
  function merge(list) {
    const items = list.filter(Boolean).map((item) => (item.isBufferGeometry ? { geometry: item, matrix: null } : item)).filter((item) => item.geometry);
    let vertexCount = 0;
    let indexCount = 0;
    const hasUv = items.length > 0 && items.every((item) => item.geometry.getAttribute("uv"));
    for (const { geometry } of items) {
      if (!geometry.getAttribute("normal")) geometry.computeVertexNormals();
      const count = geometry.getAttribute("position").count;
      vertexCount += count;
      indexCount += geometry.index ? geometry.index.count : count;
    }
    const positions = new Float32Array(vertexCount * 3);
    const normals = new Float32Array(vertexCount * 3);
    const uvs = hasUv ? new Float32Array(vertexCount * 2) : null;
    const index = vertexCount > 65535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount);
    let vOffset = 0;
    let iOffset = 0;
    const v = V3();
    const normalMatrix = new THREE.Matrix3();
    for (const { geometry, matrix } of items) {
      const pos = geometry.getAttribute("position");
      const nor = geometry.getAttribute("normal");
      const flip = matrix ? matrix.determinant() < 0 : false;
      if (matrix) normalMatrix.getNormalMatrix(matrix);
      for (let i = 0; i < pos.count; i += 1) {
        v.fromBufferAttribute(pos, i);
        if (matrix) v.applyMatrix4(matrix);
        positions[(vOffset + i) * 3] = v.x; positions[(vOffset + i) * 3 + 1] = v.y; positions[(vOffset + i) * 3 + 2] = v.z;
        v.fromBufferAttribute(nor, i);
        if (matrix) v.applyMatrix3(normalMatrix).normalize();
        normals[(vOffset + i) * 3] = v.x; normals[(vOffset + i) * 3 + 1] = v.y; normals[(vOffset + i) * 3 + 2] = v.z;
      }
      if (uvs) uvs.set(geometry.getAttribute("uv").array.subarray(0, pos.count * 2), vOffset * 2);
      const count = geometry.index ? geometry.index.count : pos.count;
      for (let i = 0; i < count; i += 3) {
        const a = (geometry.index ? geometry.index.array[i] : i) + vOffset;
        const b = (geometry.index ? geometry.index.array[i + 1] : i + 1) + vOffset;
        const c = (geometry.index ? geometry.index.array[i + 2] : i + 2) + vOffset;
        index[iOffset + i] = a; index[iOffset + i + 1] = flip ? c : b; index[iOffset + i + 2] = flip ? b : c;
      }
      iOffset += count;
      vOffset += pos.count;
      geometry.dispose();
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    if (uvs) merged.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    merged.setIndex(new THREE.BufferAttribute(index, 1));
    return merged;
  }

  // A copy mirrored across the plane normal to `axis` (winding kept outward).
  function mirrored(geometry, axis = "z") {
    const m = new THREE.Matrix4().makeScale(axis === "x" ? -1 : 1, axis === "y" ? -1 : 1, axis === "z" ? -1 : 1);
    return merge([{ geometry: geometry.clone(), matrix: m }]);
  }

  function moved(geometry, x = 0, y = 0, z = 0) { geometry.translate(x, y, z); return geometry; }

  // From a grid of ring × row vertices (closed rings) to a smooth indexed mesh.
  function gridMesh(rows, ring, closedRing, positions) {
    const index = [];
    const cols = closedRing ? ring : ring - 1;
    for (let r = 0; r < rows - 1; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const a = r * ring + c;
        const b = r * ring + ((c + 1) % ring);
        const d = (r + 1) * ring + c;
        const e = (r + 1) * ring + ((c + 1) % ring);
        index.push(a, d, b, b, d, e);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  }

  // A flat cap over a ring of points (fan around their centre).
  function capFan(points, reverse = false) {
    const center = V3();
    for (const p of points) center.add(p);
    center.multiplyScalar(1 / points.length);
    const positions = [center.x, center.y, center.z];
    for (const p of points) positions.push(p.x, p.y, p.z);
    const index = [];
    for (let i = 0; i < points.length; i += 1) {
      const a = 1 + i; const b = 1 + ((i + 1) % points.length);
      if (reverse) index.push(0, b, a); else index.push(0, a, b);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  }

  // ------------------------------------------------------------ boxes and plates
  function box(w, h, d, round = 0) {
    const r = Math.min(round, Math.min(w, h, d) / 2 - 1e-5);
    if (r > 1e-6 && THREE.RoundedBoxGeometry) return new THREE.RoundedBoxGeometry(w, h, d, 2, r);
    return new THREE.BoxGeometry(w, h, d);
  }

  // ------------------------------------------------------------ contours
  // Outlines as [[x, y]…], for prisms and lathes.
  function circle(radius, n = 48, cx = 0, cy = 0) {
    return Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [cx + Math.cos(a) * radius, cy + Math.sin(a) * radius]; });
  }
  function arcPoints(cx, cy, radius, from, to, n = 8) {
    return Array.from({ length: n + 1 }, (_, i) => { const a = (from + ((to - from) * i) / n) * DEG; return [cx + Math.cos(a) * radius, cy + Math.sin(a) * radius]; });
  }
  function rectangle(w, h, cx = 0, cy = 0) {
    return [[cx - w / 2, cy - h / 2], [cx + w / 2, cy - h / 2], [cx + w / 2, cy + h / 2], [cx - w / 2, cy + h / 2]];
  }
  // Rounds the corners of an outline (or of an open line, closed: false). A
  // point may carry its own radius: [x, y, radius].
  function fillet(points, radius = 0, { closed = true, steps = 4 } = {}) {
    const out = []; const n = points.length;
    for (let i = 0; i < n; i += 1) {
      const p = points[i]; const own = p[2] != null ? p[2] : radius;
      if ((!closed && (i === 0 || i === n - 1)) || !(own > 0)) { out.push([p[0], p[1]]); continue; }
      const a = points[(i + n - 1) % n]; const b = points[(i + 1) % n];
      const la = Math.hypot(a[0] - p[0], a[1] - p[1]); const lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
      if (la < 1e-9 || lb < 1e-9) { out.push([p[0], p[1]]); continue; }
      const u = [(a[0] - p[0]) / la, (a[1] - p[1]) / la]; const v = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb];
      const half = Math.acos(clamp(u[0] * v[0] + u[1] * v[1], -1, 1)) / 2;
      if (half > 1.55 || half < 0.02) { out.push([p[0], p[1]]); continue; }
      const t = Math.min(own / Math.tan(half), la * 0.49, lb * 0.49); const r = t * Math.tan(half);
      const m = [u[0] + v[0], u[1] + v[1]]; const ml = Math.hypot(m[0], m[1]);
      const c = [p[0] + (m[0] / ml) * (r / Math.sin(half)), p[1] + (m[1] / ml) * (r / Math.sin(half))];
      const a0 = Math.atan2(p[1] + u[1] * t - c[1], p[0] + u[0] * t - c[0]); let da = Math.atan2(p[1] + v[1] * t - c[1], p[0] + v[0] * t - c[0]) - a0;
      if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2;
      for (let k = 0; k <= steps; k += 1) { const q = a0 + (da * k) / steps; out.push([c[0] + Math.cos(q) * r, c[1] + Math.sin(q) * r]); }
    }
    return out;
  }
  const areaOf = (ring) => { let sum = 0; for (let i = 0; i < ring.length; i += 1) { const [a, b] = [ring[i], ring[(i + 1) % ring.length]]; sum += a[0] * b[1] - b[0] * a[1]; } return sum / 2; };

  // An outline [[x, y]…] with holes pushed out along `axis`, centred on it.
  // "depth" is the whole depth and the outline the whole size: the chamfer
  // ("bevel") is taken off the edges, not added. Rounds shade smoothly and
  // corners sharper than "crease" degrees stay crisp.
  function prism(outline, { holes = [], depth = 0.2, bevel = 0, axis = "z", crease = 32, uv = false } = {}) {
    const clean = (ring, positive) => {
      const list = ring.map(([x, y]) => [Number(x) || 0, Number(y) || 0]).filter((p, i, all) => { const q = all[(i + all.length - 1) % all.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-9; });
      return areaOf(list) > 0 === positive ? list : list.reverse();
    };
    const rings = [clean(outline, true), ...holes.filter((hole) => hole.length >= 3).map((hole) => clean(hole, false))].filter((ring) => ring.length >= 3);
    const b = clamp(bevel, 0, depth * 0.49); const z1 = depth / 2; const z0 = z1 - b;
    const cos = Math.cos(crease * DEG);
    const positions = []; const normals = []; const index = []; const capRings = [];
    const put = (x, y, z, nx, ny, nz) => { positions.push(x, y, z); normals.push(nx, ny, nz); return positions.length / 3 - 1; };
    for (const ring of rings) {
      const n = ring.length;
      // The outward normal of each side (the solid is always on the left).
      const side = ring.map((p, i) => { const q = ring[(i + 1) % n]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; });
      const inset = ring.map((p, i) => { const [s, t] = [side[(i + n - 1) % n], side[i]]; const k = Math.max(0.3, 1 + s[0] * t[0] + s[1] * t[1]); return [p[0] - ((s[0] + t[0]) / k) * b, p[1] - ((s[1] + t[1]) / k) * b]; });
      const at = (i, j) => { // the normal of side i where it meets side j
        const [s, t] = [side[i], side[j]];
        if (s[0] * t[0] + s[1] * t[1] < cos) return s;
        const l = Math.hypot(s[0] + t[0], s[1] + t[1]); return [(s[0] + t[0]) / l, (s[1] + t[1]) / l];
      };
      for (let i = 0; i < n; i += 1) {
        const j = (i + 1) % n; const p = ring[i]; const q = ring[j];
        const a = at(i, (i + n - 1) % n); const c = at(i, j);
        const wall = (p0, q0, za, p1, q1, zb, up) => {
          const f = up ? Math.SQRT1_2 : 1; const nz = up ? Math.SQRT1_2 * up : 0;
          const k = put(p0[0], p0[1], za, a[0] * f, a[1] * f, nz); put(q0[0], q0[1], za, c[0] * f, c[1] * f, nz); put(p1[0], p1[1], zb, a[0] * f, a[1] * f, nz); put(q1[0], q1[1], zb, c[0] * f, c[1] * f, nz);
          index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
        };
        wall(p, q, -z0, p, q, z0, 0);
        if (b > 0) { wall(p, q, z0, inset[i], inset[j], z1, 1); wall(inset[i], inset[j], -z1, p, q, -z0, -1); }
      }
      capRings.push(inset.map(([x, y]) => new THREE.Vector2(x, y)));
    }
    const faces = THREE.ShapeUtils.triangulateShape(capRings[0], capRings.slice(1)); const flat = capRings.flat();
    for (const [z, up] of [[z1, 1], [-z1, -1]]) {
      const base = positions.length / 3;
      for (const p of flat) put(p.x, p.y, z, 0, 0, up);
      for (const [i, j, k] of faces) { if (up > 0) index.push(base + i, base + j, base + k); else index.push(base + i, base + k, base + j); }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    if (uv) geometry.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((positions.length / 3) * 2), 2));
    geometry.setIndex(index);
    return orient(geometry, axis, "z");
  }

  // A flat plate in the xz plane (thickness along y, centred), with rounded
  // corners and round holes [[x, z, r]…]. uv spans the plate from above.
  function plate(w, d, t, { round = 0, holes = [], bevel = 0 } = {}) {
    const outline = round > 1e-6 ? fillet(rectangle(w, d), Math.min(round, Math.min(w, d) / 2 - 1e-6), { steps: 8 }) : rectangle(w, d);
    const geometry = prism(outline, { holes: holes.filter((hole) => hole[2] > 0).map(([x, z, r]) => circle(r, 28, x, -z)), depth: t, bevel, uv: true });
    geometry.rotateX(-Math.PI / 2);
    const pos = geometry.getAttribute("position"); const uv = geometry.getAttribute("uv");
    for (let i = 0; i < pos.count; i += 1) uv.setXY(i, pos.getX(i) / w + 0.5, -pos.getZ(i) / d + 0.5);
    return geometry;
  }

  // (the older name: the chamfer, if any, is inside the size here too)
  const extrude = (outline, options = {}) => prism(outline, options);

  // Six flat sides, corners at `radius`, with an optional chamfer and bore.
  function hexPrism(radius, height, axis = "y", { bevel = 0, bore = 0 } = {}) {
    return prism(circle(radius, 6), { depth: height, bevel, axis, holes: bore > 0 ? [circle(bore, 32)] : [] });
  }

  function cylinder(radius, height, axis = "y", segments = 40, radiusTop = null) {
    return orient(new THREE.CylinderGeometry(radiusTop == null ? radius : radiusTop, radius, height, segments), axis);
  }

  function capsule(radius, length, axis = "y", segments = 32) {
    const points = [];
    const steps = 8;
    for (let i = 0; i <= steps; i += 1) { const a = -Math.PI / 2 + (i / steps) * (Math.PI / 2); points.push(new THREE.Vector2(Math.cos(a) * radius, Math.sin(a) * radius - length / 2)); }
    for (let i = 0; i <= steps; i += 1) { const a = (i / steps) * (Math.PI / 2); points.push(new THREE.Vector2(Math.cos(a) * radius, Math.sin(a) * radius + length / 2)); }
    points[0].x = 0; points[points.length - 1].x = 0;
    return orient(new THREE.LatheGeometry(points, segments), axis);
  }

  // ------------------------------------------------------------ sweeps
  function curveOf(points, closed = false, smooth = true) {
    const list = points.map((p) => (p.isVector3 ? p : V3(Number(p[0]) || 0, Number(p[1]) || 0, Number(p[2]) || 0)));
    if (!smooth || list.length < 3) {
      const path = new THREE.CurvePath();
      for (let i = 1; i < list.length; i += 1) path.add(new THREE.LineCurve3(list[i - 1], list[i]));
      if (closed) path.add(new THREE.LineCurve3(list[list.length - 1], list[0]));
      return path;
    }
    return new THREE.CatmullRomCurve3(list, closed, "centripetal", 0.5);
  }

  // Frames carried along a curve without twisting (parallel transport).
  function frames(curve, segments, closed, up = null) {
    const out = [];
    let normal = null;
    let prevTangent = null;
    for (let i = 0; i <= segments; i += 1) {
      const u = i / segments;
      const point = curve.getPointAt ? curve.getPointAt(u) : curve.getPoint(u);
      const tangent = (curve.getTangentAt ? curve.getTangentAt(u) : curve.getTangent(u)).normalize();
      if (!normal) {
        const ref = up ? V3(up[0], up[1], up[2]) : Math.abs(tangent.y) < 0.9 ? V3(0, 1, 0) : V3(1, 0, 0);
        normal = ref.sub(tangent.clone().multiplyScalar(ref.dot(tangent)));
        if (normal.lengthSq() < 1e-10) normal = Math.abs(tangent.x) < 0.9 ? V3(1, 0, 0) : V3(0, 0, 1);
        normal.normalize();
      } else {
        const axis = V3().crossVectors(prevTangent, tangent);
        if (axis.lengthSq() > 1e-14) {
          const angle = Math.acos(clamp(prevTangent.dot(tangent), -1, 1));
          normal.applyAxisAngle(axis.normalize(), angle);
        }
        normal.sub(tangent.clone().multiplyScalar(normal.dot(tangent))).normalize();
      }
      prevTangent = tangent.clone();
      out.push({ point, tangent, normal: normal.clone(), binormal: V3().crossVectors(tangent, normal).normalize(), u });
    }
    if (closed) {
      // What twist is left where the loop closes is spread along it.
      const [a, b] = [out[0], out[out.length - 1]]; const twist = Math.atan2(V3().crossVectors(b.normal, a.normal).dot(b.tangent), b.normal.dot(a.normal));
      for (const f of out) { f.normal.applyAxisAngle(f.tangent, twist * f.u); f.binormal.crossVectors(f.tangent, f.normal).normalize(); }
    }
    return out;
  }

  // A round tube along points; radius may vary ("radii", one per point).
  // wall > 0 makes it hollow with open ends (a vessel, a pipe).
  function tube(points, { radius = 0.05, radii = null, sides = 18, closed = false, wall = 0, smooth = true, segments = null } = {}) {
    const curve = curveOf(points, closed, smooth);
    const segs = segments || clamp(Math.round(points.length * 12), 16, 400);
    const fr = frames(curve, segs, closed);
    const radiusAt = (u) => {
      if (!radii || !radii.length) return radius;
      const x = u * (radii.length - 1);
      const i = Math.min(radii.length - 2, Math.floor(x));
      if (radii.length === 1) return radii[0];
      return radii[i] + (radii[i + 1] - radii[i]) * (x - i);
    };
    const surface = (scale, inward) => {
      const positions = [];
      for (const f of fr) {
        const r = Math.max(1e-5, inward ? radiusAt(f.u) - wall : radiusAt(f.u)) * scale;
        for (let s = 0; s < sides; s += 1) {
          const a = (s / sides) * Math.PI * 2 * (inward ? 1 : -1);
          const p = f.point.clone().addScaledVector(f.normal, Math.cos(a) * r).addScaledVector(f.binormal, Math.sin(a) * r);
          positions.push(p.x, p.y, p.z);
        }
      }
      return gridMesh(fr.length, sides, true, positions);
    };
    const ringAt = (f, r) => Array.from({ length: sides }, (_, s) => { const a = (s / sides) * Math.PI * 2; return f.point.clone().addScaledVector(f.normal, Math.cos(a) * r).addScaledVector(f.binormal, Math.sin(a) * r); });
    const pieces = [surface(1, false)];
    const first = fr[0]; const last = fr[fr.length - 1];
    if (wall > 0) {
      pieces.push(surface(1, true));
      if (!closed) {
        for (const [f, flip] of [[first, true], [last, false]]) {
          const outer = ringAt(f, radiusAt(f.u)); const inner = ringAt(f, Math.max(1e-5, radiusAt(f.u) - wall));
          const positions = []; const index = [];
          for (let s = 0; s < sides; s += 1) { positions.push(outer[s].x, outer[s].y, outer[s].z, inner[s].x, inner[s].y, inner[s].z); }
          for (let s = 0; s < sides; s += 1) {
            const a = s * 2; const b = ((s + 1) % sides) * 2;
            if (flip) index.push(a, a + 1, b, b, a + 1, b + 1); else index.push(a, b, a + 1, b, b + 1, a + 1);
          }
          const ring = new THREE.BufferGeometry();
          ring.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
          ring.setIndex(index);
          ring.computeVertexNormals();
          pieces.push(ring);
        }
      }
    } else if (!closed) {
      pieces.push(capFan(ringAt(first, radiusAt(0)), true), capFan(ringAt(last, radiusAt(1)), false));
    }
    return merge(pieces);
  }

  // A flat cable: a rectangle of width × thickness swept along points, its
  // width kept along `across` ([x, y, z]) wherever the path allows.
  function ribbon(points, { width = 1, thickness = 0.05, across = null, segments = null, smooth = true } = {}) {
    const curve = curveOf(points, false, smooth);
    const segs = segments || clamp(Math.round(points.length * 12), 2, 300);
    const stations = [];
    let wide = null;
    for (let i = 0; i <= segs; i += 1) {
      const u = i / segs;
      const point = curve.getPointAt ? curve.getPointAt(u) : curve.getPoint(u);
      const tangent = (curve.getTangentAt ? curve.getTangentAt(u) : curve.getTangent(u)).normalize();
      let w = across ? V3(across[0], across[1], across[2]) : (wide ? wide.clone() : (Math.abs(tangent.x) < 0.9 ? V3(1, 0, 0) : V3(0, 0, 1)));
      w.sub(tangent.clone().multiplyScalar(w.dot(tangent)));
      if (w.lengthSq() < 1e-8) w = wide ? wide.clone() : V3(0, 0, 1);
      w.normalize();
      wide = w;
      stations.push({ point, w, n: V3().crossVectors(tangent, w).normalize() });
    }
    const positions = []; const index = [];
    // Four faces with their own vertices, so the edges stay crisp.
    const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
    for (let face = 0; face < 4; face += 1) {
      const [a, b] = [corners[face], corners[(face + 1) % 4]];
      const base = positions.length / 3;
      for (const s of stations) {
        for (const c of [a, b]) {
          const p = s.point.clone().addScaledVector(s.w, c[0] * width / 2).addScaledVector(s.n, c[1] * thickness / 2);
          positions.push(p.x, p.y, p.z);
        }
      }
      for (let i = 0; i < stations.length - 1; i += 1) {
        const k = base + i * 2;
        index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    const endRing = (s) => corners.map((c) => s.point.clone().addScaledVector(s.w, c[0] * width / 2).addScaledVector(s.n, c[1] * thickness / 2));
    return merge([geometry, capFan(endRing(stations[0]), true), capFan(endRing(stations[stations.length - 1]), false)]);
  }

  // A flat sac or sheet with round edges swept along points: width (kept along
  // `across`) and thickness are numbers or functions of 0…1 along it. Where
  // both run out at an end it closes there.
  function band(points, { width = 1, thickness = 0.1, across = [0, 0, 1], segments = null, smooth = true, edge = 5 } = {}) {
    const curve = curveOf(points, false, smooth); const segs = segments || clamp(Math.round(points.length * 8), 8, 300);
    const read = (value, u) => Math.max(1e-5, typeof value === "function" ? value(u) : value);
    const ring = []; // [side of the flat (-1, 1), cos, sin]
    for (const side of [1, -1]) for (let i = 0; i <= edge; i += 1) { const a = (-90 + (180 * i) / edge) * DEG; ring.push([side, Math.cos(a) * side, Math.sin(a) * side]); }
    const rows = []; let wide = null;
    for (let i = 0; i <= segs; i += 1) {
      const u = i / segs; const p = curve.getPointAt ? curve.getPointAt(u) : curve.getPoint(u); const t = (curve.getTangentAt ? curve.getTangentAt(u) : curve.getTangent(u)).normalize();
      let w = V3(...across); w.sub(t.clone().multiplyScalar(w.dot(t)));
      if (w.lengthSq() < 1e-8) w = wide ? wide.clone() : V3(0, 0, 1);
      wide = w.normalize(); const n = V3().crossVectors(t, w).normalize();
      const h = read(thickness, u) / 2; const half = Math.max(h, read(width, u) / 2) - h;
      rows.push(ring.map(([side, c, sn]) => p.clone().addScaledVector(w, side * half + c * h).addScaledVector(n, sn * h)));
    }
    const positions = []; for (const row of rows) for (const p of row) positions.push(p.x, p.y, p.z);
    return outward(merge([gridMesh(rows.length, ring.length, true, positions), capFan(rows[0], false), capFan(rows[rows.length - 1], true)]));
  }

  // ------------------------------------------------------------ lofts
  // A smooth line through (x, y) points that never swings past them (monotone
  // cubic): no kinks at the points, no bulges between them. Points at the same
  // x are a step: the line breaks there. Returns the sampled rows of columns.
  function smoothRows(xs, columns, sub) {
    const rows = [[xs[0], ...columns.map((c) => c[0])]];
    let from = 0;
    while (from < xs.length - 1) {
      let to = from + 1;
      if (xs[to] - xs[from] < 1e-9) { rows.push([xs[to], ...columns.map((c) => c[to])]); from = to; continue; }
      while (to < xs.length - 1 && xs[to + 1] - xs[to] > 1e-9) to += 1;
      const h = []; for (let i = from; i < to; i += 1) h.push(xs[i + 1] - xs[i]);
      const slopes = columns.map((c) => {
        const d = h.map((step, i) => (c[from + i + 1] - c[from + i]) / step); const n = d.length; const m = new Array(n + 1).fill(0);
        if (n === 1) { m[0] = d[0]; m[1] = d[0]; return m; }
        for (let i = 1; i < n; i += 1) if (d[i - 1] * d[i] > 0) { const a = 2 * h[i] + h[i - 1]; const b = h[i] + 2 * h[i - 1]; m[i] = (a + b) / (a / d[i - 1] + b / d[i]); }
        const end = (h0, h1, d0, d1) => { const v = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1); return v * d0 <= 0 ? 0 : d0 * d1 <= 0 && Math.abs(v) > 3 * Math.abs(d0) ? 3 * d0 : v; };
        m[0] = end(h[0], h[1], d[0], d[1]); m[n] = end(h[n - 1], h[n - 2], d[n - 1], d[n - 2]);
        return m;
      });
      for (let i = from; i < to; i += 1) for (let k = 1; k <= sub; k += 1) {
        const t = k / sub; const step = h[i - from]; const t2 = t * t; const t3 = t2 * t;
        rows.push([xs[i] + step * t, ...columns.map((c, j) => {
          const v = (2 * t3 - 3 * t2 + 1) * c[i] + (t3 - 2 * t2 + t) * step * slopes[j][i - from] + (-2 * t3 + 3 * t2) * c[i + 1] + (t3 - t2) * step * slopes[j][i - from + 1];
          return clamp(v, Math.min(c[i], c[i + 1]), Math.max(c[i], c[i + 1]));
        })]);
      }
      from = to;
    }
    return rows;
  }
  // A body through cross-sections along x: stations [[x, width, height, y?, z?]…]
  // (width across z, height along y). power 2 = ellipse, 4+ = boxy.
  // chine 0…1 pulls a sharp edge along each side (a stealth fuselage);
  // flat 0…1 flattens the top and belly toward a blended body.
  function loft(stationsIn, { power = 2.4, sides = 48, axis = "x", sub = 6, chine = 0, flat = 0 } = {}) {
    const stations = stationsIn.map((s) => ({ x: Number(s[0]) || 0, w: Math.max(0, Number(s[1]) || 0), h: Math.max(0, Number(s[2] ?? s[1]) || 0), y: Number(s[3]) || 0, z: Number(s[4]) || 0 })).sort((a, b) => a.x - b.x);
    if (stations.length < 2) return new THREE.BufferGeometry();
    const rows = smoothRows(stations.map((s) => s.x), ["w", "h", "y", "z"].map((key) => stations.map((s) => s[key])), sub).map(([x, w, h, y, z]) => ({ x, w, h, y, z }));
    const e = 2 / Math.max(1, power);
    const positions = [];
    const ringOf = (row) => {
      const ring = [];
      for (let s = 0; s < sides; s += 1) {
        const a = (s / sides) * Math.PI * 2;
        const c = Math.cos(a); const sn = Math.sin(a);
        let py = (row.h / 2) * Math.sign(sn) * Math.pow(Math.abs(sn), e);
        let pz = (row.w / 2) * Math.sign(c) * Math.pow(Math.abs(c), e);
        if (chine > 0) { const edge = Math.pow(Math.abs(c), 10); pz *= 1 + chine * 0.22 * edge; py *= 1 - chine * 0.45 * Math.pow(Math.abs(c), 3); }
        if (flat > 0) py *= 1 - flat * 0.35 * Math.pow(Math.abs(c), 1.5);
        ring.push(V3(row.x, row.y + py, row.z + pz));
      }
      return ring;
    };
    for (const row of rows) for (const p of ringOf(row)) positions.push(p.x, p.y, p.z);
    const pieces = [gridMesh(rows.length, sides, true, positions)];
    const first = rows[0]; const last = rows[rows.length - 1];
    if (first.w > 1e-6 && first.h > 1e-6) pieces.push(capFan(ringOf(first), false));
    if (last.w > 1e-6 && last.h > 1e-6) pieces.push(capFan(ringOf(last), true));
    return orient(merge(pieces), axis, "x");
  }

  // Half-thickness of a symmetric airfoil at chord fraction x (NACA 00tt).
  function airfoilHalf(x, t) {
    return 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x * x * x - 0.1036 * x * x * x * x);
  }

  // The outline of an airfoil as (chordwise, thickness) pairs, trailing edge → over the top → leading edge → under → back.
  // camber bows it (a fraction of the chord): the top side is the hollow's back.
  function airfoilRing(t, n = 12, camber = 0) {
    const ring = [];
    const bow = (x) => camber * 4 * x * (1 - x);
    for (let i = 0; i <= n; i += 1) { const x = 1 - (1 - Math.cos((i / n) * Math.PI)) / 2; ring.push([x, airfoilHalf(x, t) + bow(x)]); }
    for (let i = 1; i < n; i += 1) { const x = (1 - Math.cos((i / n) * Math.PI)) / 2; ring.push([x, -airfoilHalf(x, t) + bow(x)]); }
    return ring;
  }

  // A wing: nose toward +x, spanning +z from its root (and −z too when
  // mirrored), its leading edge at the origin. span is one side's length.
  // The tip is rounded off in its last few per cent.
  function wing({ span = 4, root = 2, tip = 0.8, sweep = 25, dihedral = 0, thickness = 0.09, twist = 0, gap = 0, mirror = true, sections = 6 } = {}) {
    const ring = airfoilRing(thickness, 12);
    const positions = [];
    const rings = [];
    const dih = dihedral * DEG;
    const spanDir = V3(0, Math.sin(dih), Math.cos(dih));
    const up = V3(0, Math.cos(dih), -Math.sin(dih));
    const round = clamp((tip / Math.max(1e-6, span)) * 0.16, 0.004, 0.06);
    const stops = Array.from({ length: sections + 1 }, (_, k) => [(k / sections) * (1 - round), 1]);
    for (let k = 1; k <= 4; k += 1) { const a = (k / 4) * Math.PI / 2; stops.push([1 - round + round * Math.sin(a), Math.max(0.06, Math.cos(a))]); }
    for (const [s, full] of stops) {
      const whole = root + (tip - root) * s; const chord = whole * (0.8 + 0.2 * full);
      const le = V3(-Math.tan(sweep * DEG) * span * s - (whole - chord) * 0.62, 0, gap).addScaledVector(spanDir, span * s);
      const tw = twist * DEG * s;
      const points = ring.map(([cx, cy]) => {
        // Twist about the quarter chord.
        const dx = (cx - 0.25) * chord; const dy = cy * chord * full;
        const rx = dx * Math.cos(tw) - dy * Math.sin(tw); const ry = dx * Math.sin(tw) + dy * Math.cos(tw);
        return le.clone().add(V3(-(rx + 0.25 * chord), 0, 0)).addScaledVector(up, ry);
      });
      rings.push(points);
      for (const p of points) positions.push(p.x, p.y, p.z);
    }
    const side = merge([gridMesh(rings.length, ring.length, true, positions), capFan(rings[0], false), capFan(rings[rings.length - 1], true)]);
    if (!mirror) return side;
    return merge([side, mirrored(side, "z")]);
  }

  // A point on such a wing's skin: s along the span, cx along the chord, top or under.
  function wingPoint({ span = 4, root = 2, tip = 0.8, sweep = 25, dihedral = 0, thickness = 0.09, twist = 0, gap = 0 } = {}, s, cx, top = true) {
    const chord = root + (tip - root) * s; const dih = dihedral * DEG; const tw = twist * DEG * s;
    const dx = (cx - 0.25) * chord; const dy = airfoilHalf(cx, thickness) * chord * (top ? 1 : -1);
    const rx = dx * Math.cos(tw) - dy * Math.sin(tw); const ry = dx * Math.sin(tw) + dy * Math.cos(tw);
    return [-Math.tan(sweep * DEG) * span * s - rx - 0.25 * chord, Math.sin(dih) * span * s + Math.cos(dih) * ry, gap + Math.cos(dih) * span * s - Math.sin(dih) * ry];
  }

  // One blade of a rotor that turns about x: it stands along +y from the hub
  // radius to the tip, its chord pitched between the turning plane and x.
  // camber bows the section; plan(s) scales the chord along the blade (0 root,
  // 1 tip; default an even run from chord to tipChord); round = the share of
  // the blade over which the tip is rounded off. The root runs into a round hub.
  function blade({ hub = 0.3, radius = 1, chord = 0.25, tipChord = null, pitch = 35, twist = -20, thickness = 0.1, sections = 6, lean = 0, camber = 0, plan = null, round = 0.05, points = 8 } = {}) {
    const ring = airfoilRing(thickness, points, camber);
    const flat = airfoilRing(thickness, points, 0);
    const tip = tipChord == null ? chord * 0.8 : tipChord;
    const chordAt = (s) => (plan ? chord * plan(s) : chord + (tip - chord) * s);
    const reach = (chordAt(0) * Math.cos(pitch * DEG)) / 2; // how far round the hub the root goes
    const base = Math.max(hub * 0.6, hub - (reach * reach) / (2 * hub) - hub * 0.02);
    const positions = [];
    const rings = [];
    const stops = Array.from({ length: sections + 1 }, (_, k) => [(k / sections) * (1 - round), 1]);
    if (round > 0) for (let k = 1; k <= 4; k += 1) { const a = (k / 4) * Math.PI / 2; stops.push([1 - round + round * Math.sin(a), Math.cos(a)]); }
    for (const [s, full] of stops) {
      const r = base + (radius - base) * s;
      const c = chordAt(s) * (0.45 + 0.55 * full);
      const angle = (pitch + twist * s) * DEG;
      // Chord direction: from the turning direction (z) toward the axis (x).
      const cd = V3(Math.sin(angle), 0, Math.cos(angle));
      const nd = V3(-Math.cos(angle), 0, Math.sin(angle));
      const row = ring.map(([cx], i) => V3(0, r, lean * s * chord).addScaledVector(cd, (cx - 0.5) * c).addScaledVector(nd, (flat[i][1] * Math.max(0.25, full) + ring[i][1] - flat[i][1]) * c));
      rings.push(row);
      for (const p of row) positions.push(p.x, p.y, p.z);
    }
    return merge([gridMesh(rings.length, ring.length, true, positions), capFan(rings[rings.length - 1], true), capFan(rings[0], false)]);
  }

  // One curved plate of a ring of plates about x, standing at +y: it follows a
  // profile [[x, outer radius]…] over ±half degrees; round (0…1) takes its
  // corners back at the far end, and skew slants its sides inward there.
  function flap(profile, { half = 10, thickness = 0.02, round = 0.3, narrow = 0, across = 4, sub = 4 } = {}) {
    const line = profile.length > 2 ? smoothRows(profile.map((p) => p[0]), [profile.map((p) => p[1])], sub) : smoothRows(profile.map((p) => p[0]), [profile.map((p) => p[1])], 2);
    const x0 = line[0][0]; const x1 = line[line.length - 1][0]; const reach = x1 - x0;
    const cornerOf = Math.min(reach * 0.3, half * DEG * line[line.length - 1][1]) * round;
    const radiusAt = (x) => { let i = 0; while (i < line.length - 2 && line[i + 1][0] < x) i += 1; const t = clamp((x - line[i][0]) / Math.max(1e-9, line[i + 1][0] - line[i][0]), 0, 1); return line[i][1] + (line[i + 1][1] - line[i][1]) * t; };
    const grid = (inset) => line.map(([x], r) => Array.from({ length: across + 1 }, (_, c) => {
      const u = (c / across) * 2 - 1; const v = r / (line.length - 1);
      const px = x - (1 - Math.sqrt(Math.max(0, 1 - u * u * 0.96))) * cornerOf * v * v; const R = Math.max(1e-5, radiusAt(px) - inset);
      const a = u * half * (1 - narrow * v) * DEG; return V3(px, R * Math.cos(a), R * Math.sin(a));
    }));
    const top = grid(0); const under = grid(thickness);
    const sheet = (rows) => { const out = []; for (const row of rows) for (const p of row) out.push(p.x, p.y, p.z); return gridMesh(rows.length, rows[0].length, false, out); };
    const edge = (a, b) => sheet([a, b]);
    const last = top.length - 1; const col = (rows, c) => rows.map((row) => row[c]);
    return outward(merge([
      sheet(top.map((row) => row.slice().reverse())), sheet(under),
      edge(top[0], under[0]), edge(under[last], top[last]),
      edge(col(under, 0), col(top, 0)), edge(col(top, across), col(under, across)),
    ]));
  }

  // ------------------------------------------------------------ revolution
  // A polyline of [t, r] (t along the axis) turned about y. Open surface.
  function revolve(profile, { sides = 64, start = 0, arc = 360, flip = false } = {}) {
    const full = arc >= 359.999;
    const cols = full ? sides : sides + 1;
    const positions = [];
    for (const [t, r] of profile) {
      for (let s = 0; s < cols; s += 1) {
        const a = (start + (arc * s) / sides) * DEG;
        positions.push(Math.sin(a) * r, t, Math.cos(a) * r);
      }
    }
    const index = [];
    const quads = full ? sides : sides;
    for (let p = 0; p < profile.length - 1; p += 1) {
      for (let s = 0; s < quads; s += 1) {
        const a = p * cols + s;
        const b = p * cols + (full ? (s + 1) % cols : s + 1);
        const c = (p + 1) * cols + s;
        const d = (p + 1) * cols + (full ? (s + 1) % cols : s + 1);
        if (flip) index.push(a, c, b, b, c, d); else index.push(a, b, c, b, d, c);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  }

  // A closed surface faces out whichever way its outline was written: one wound
  // the other way shows its far inner wall, and its highlight fills it in.
  function outward(geometry) {
    const index = geometry.index; const p = geometry.getAttribute("position").array;
    if (!index) return geometry;
    let volume = 0; const list = index.array;
    for (let i = 0; i < list.length; i += 3) {
      const [a, b, c] = [list[i] * 3, list[i + 1] * 3, list[i + 2] * 3];
      volume += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) + p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
    }
    if (volume >= 0) return geometry;
    for (let i = 0; i < list.length; i += 3) { const swap = list[i + 1]; list[i + 1] = list[i + 2]; list[i + 2] = swap; }
    const normal = geometry.getAttribute("normal");
    if (normal) for (let i = 0; i < normal.array.length; i += 1) normal.array[i] *= -1;
    return geometry;
  }

  // A solid of revolution from a [r, t] outline: either closed, or starting and
  // ending on the axis. Rounds shade smoothly; corners sharper than "crease"
  // degrees stay crisp. Faces out whichever way the outline was written (one
  // piece of a larger skin, open: true, faces right of the way it is written:
  // an outer wall goes up, an inner one down).
  function lathe(profile, { sides = 64, start = 0, arc = 360, axis = "y", crease = 34, open = false } = {}) {
    const points = profile.map(([r, t]) => [Math.max(0, Number(r) || 0), Number(t) || 0]).filter((p, i, all) => i === 0 || Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) > 1e-9);
    const segments = []; for (let i = 0; i < points.length - 1; i += 1) { const [p, q] = [points[i], points[i + 1]]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]); segments.push({ p, q, n: [(q[1] - p[1]) / l, -(q[0] - p[0]) / l] }); }
    const looped = points.length > 3 && Math.hypot(points[0][0] - points[points.length - 1][0], points[0][1] - points[points.length - 1][1]) < 1e-9;
    const cos = Math.cos(crease * DEG);
    const between = (i, j, at) => {
      const a = segments[i].n; let n = a; const other = segments[j];
      if (other && a[0] * other.n[0] + a[1] * other.n[1] >= cos) { const l = Math.hypot(a[0] + other.n[0], a[1] + other.n[1]); n = [(a[0] + other.n[0]) / l, (a[1] + other.n[1]) / l]; }
      return at[0] < 1e-9 && Math.abs(n[1]) > 0.75 ? [0, Math.sign(n[1])] : n;
    };
    const full = arc >= 359.999; const cols = full ? sides : sides + 1; const count = segments.length;
    const trig = Array.from({ length: cols }, (_, s) => { const a = (start + (arc * s) / sides) * DEG; return [Math.sin(a), Math.cos(a)]; });
    const positions = []; const normals = []; const index = [];
    segments.forEach(({ p, q }, i) => {
      const base = positions.length / 3;
      for (const [at, n] of [[p, between(i, i > 0 ? i - 1 : looped ? count - 1 : -1, p)], [q, between(i, i < count - 1 ? i + 1 : looped ? 0 : -1, q)]]) for (const [sn, cs] of trig) { positions.push(sn * at[0], at[1], cs * at[0]); normals.push(sn * n[0], n[1], cs * n[0]); }
      for (let s = 0; s < sides; s += 1) {
        const e = full ? (s + 1) % cols : s + 1; const a = base + s; const b = base + e; const c = a + cols; const d = b + cols;
        if (p[0] > 1e-9) index.push(a, b, c);
        if (q[0] > 1e-9) index.push(b, d, c);
      }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    geometry.setIndex(index);
    return orient(full && !open ? outward(geometry) : geometry, axis);
  }

  // A casing: the outer profile [[t, r]…] with a wall thickness, optionally
  // only `arc` degrees of it (the rest is open, showing what is inside).
  function shell(profile, { thickness = 0.05, sides = 64, start = 0, arc = 360, axis = "y" } = {}) {
    const outer = profile.map(([t, r]) => [Number(t) || 0, Math.max(1e-5, Number(r) || 0)]);
    const inner = outer.map(([t, r]) => [t, Math.max(1e-5, r - thickness)]);
    const smoothOf = (line) => (line.length < 3 ? line : smoothRows(line.map((p) => p[0]), [line.map((p) => p[1])], clamp(Math.round(26 / line.length), 1, 6)));
    const o = smoothOf(outer); const n = smoothOf(inner);
    const pieces = [revolve(o, { sides, start, arc, flip: false }), revolve(n, { sides, start, arc, flip: true })];
    // Rims at both ends.
    pieces.push(revolve([n[0], o[0]], { sides, start, arc, flip: false }), revolve([o[o.length - 1], n[n.length - 1]], { sides, start, arc, flip: false }));
    if (arc < 359.999) {
      // The two cut faces of the wall.
      const outline = [...o, ...n.slice().reverse()];
      const contour = outline.map(([t, r]) => new THREE.Vector2(r, t));
      const triangles = THREE.ShapeUtils.triangulateShape(contour, []);
      for (const [angle, flip] of [[start, true], [start + arc, false]]) {
        const a = angle * DEG;
        const positions = [];
        for (const [t, r] of outline) positions.push(Math.sin(a) * r, t, Math.cos(a) * r);
        const index = [];
        for (const tri of triangles) { if (flip) index.push(tri[0], tri[2], tri[1]); else index.push(tri[0], tri[1], tri[2]); }
        const face = new THREE.BufferGeometry();
        face.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
        face.setIndex(index);
        face.computeVertexNormals();
        // Make sure the face looks out of the wall, whatever the outline's winding.
        const nrm = face.getAttribute("normal");
        const want = flip ? V3(-Math.cos(a), 0, Math.sin(a)) : V3(Math.cos(a), 0, -Math.sin(a));
        if (nrm.count && V3(nrm.getX(0), nrm.getY(0), nrm.getZ(0)).dot(want) < 0) { const idx = face.index.array; for (let i = 0; i < idx.length; i += 3) { const tmp = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = tmp; } face.computeVertexNormals(); }
        pieces.push(face);
      }
    }
    return orient(merge(pieces), axis);
  }

  // A hollow cylinder (pipe section, ring, bearing race).
  function pipe(outer, inner, height, axis = "y", sides = 48, arc = 360, start = 0) {
    return shell([[-height / 2, outer], [height / 2, outer]], { thickness: Math.max(1e-5, outer - inner), sides, axis, arc, start });
  }

  // A coil spring: "length" from the middle of the first wire to the middle of
  // the last. closed = turns at each end wound tight, so it sits flat.
  function spring(radius, length, turns, wire, axis = "y", { closed = 0, sides = 10 } = {}) {
    const dead = clamp(closed, 0, turns * 0.3); const tight = Math.min(wire * 2.1, length / turns);
    const heightAt = (k) => { const rise = dead * tight; if (k <= dead) return k * tight; if (k >= turns - dead) return length - (turns - k) * tight; return rise + ((k - dead) / (turns - 2 * dead)) * (length - 2 * rise); };
    const steps = clamp(Math.round(turns * 28), 24, 900);
    const positions = []; let first = null; let last = null;
    for (let i = 0; i <= steps; i += 1) {
      const k = (i / steps) * turns; const a = k * Math.PI * 2; const y = heightAt(k) - length / 2;
      const out = V3(Math.cos(a), 0, Math.sin(a));
      const e = 1e-3; const slope = (heightAt(Math.min(turns, k + e)) - heightAt(Math.max(0, k - e))) / (Math.min(turns, k + e) - Math.max(0, k - e)) / (Math.PI * 2);
      const t = V3(-Math.sin(a) * radius, slope, Math.cos(a) * radius).normalize(); const n = V3().crossVectors(t, out);
      const row = Array.from({ length: sides }, (_, s) => { const q = (s / sides) * Math.PI * 2; return V3(out.x * radius, y, out.z * radius).addScaledVector(out, Math.cos(q) * wire).addScaledVector(n, Math.sin(q) * wire); });
      if (!first) first = row; last = row;
      for (const p of row) positions.push(p.x, p.y, p.z);
    }
    return orient(outward(merge([gridMesh(steps + 1, sides, true, positions), capFan(first, false), capFan(last, true)])), axis);
  }

  // ------------------------------------------------------------ implicit surfaces
  function hashNoise(seed) {
    const p = new Uint8Array(512);
    let s = (seed * 9301 + 49297) % 233280;
    const rand = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    const perm = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i -= 1) { const j = Math.floor(rand() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
    for (let i = 0; i < 512; i += 1) p[i] = perm[i & 255];
    const fade = (t) => t * t * (3 - 2 * t);
    const lerp = (a, b, t) => a + (b - a) * t;
    return (x, y, z) => {
      const xi = Math.floor(x); const yi = Math.floor(y); const zi = Math.floor(z);
      const xf = fade(x - xi); const yf = fade(y - yi); const zf = fade(z - zi);
      const h = (i, j, k) => p[p[p[(xi + i) & 255] + ((yi + j) & 255)] + ((zi + k) & 255)] / 255;
      return lerp(lerp(lerp(h(0, 0, 0), h(1, 0, 0), xf), lerp(h(0, 1, 0), h(1, 1, 0), xf), yf), lerp(lerp(h(0, 0, 1), h(1, 0, 1), xf), lerp(h(0, 1, 1), h(1, 1, 1), xf), yf), zf) * 2 - 1;
    };
  }

  // Balls [[x, y, z, r]…] and sticks [[x1, y1, z1, x2, y2, z2, r, r2?]…]
  // blended into one smooth skin (a heart, a cell, a cloud). hollow = wall
  // thickness (a chamber); bumps = organic unevenness (0…1). eggs are whole
  // bodies { size: [w, h, d], apex 0…1, lean } about the origin that narrow
  // downwards to their apex and keep exactly to their size.
  function blob({ balls = [], sticks = [], eggs = [], holes = [], blend = 0.5, hollow = 0, bumps = 0, detail = 44, seed = 7 } = {}) {
    const prims = [];
    const min = V3(Infinity, Infinity, Infinity); const max = V3(-Infinity, -Infinity, -Infinity);
    let meanR = 0;
    for (const b of balls) {
      const r = Math.max(1e-4, Number(b[3]) || 0.5);
      const sx = Number(b[4]) || 1; const sy = Number(b[5]) || 1; const sz = Number(b[6]) || 1;
      prims.push({ type: 0, x: Number(b[0]) || 0, y: Number(b[1]) || 0, z: Number(b[2]) || 0, r, sx, sy, sz });
      const rm = r * Math.max(sx, sy, sz);
      min.min(V3(b[0] - rm, b[1] - rm, b[2] - rm)); max.max(V3(+b[0] + rm, +b[1] + rm, +b[2] + rm));
      meanR += r;
    }
    for (const s of sticks) {
      const r = Math.max(1e-4, Number(s[6]) || 0.2);
      const r2 = s[7] != null ? Math.max(1e-4, Number(s[7])) : r;
      const ax = Number(s[0]) || 0; const ay = Number(s[1]) || 0; const az = Number(s[2]) || 0;
      const bx = Number(s[3]) || 0; const by = Number(s[4]) || 0; const bz = Number(s[5]) || 0;
      prims.push({ type: 1, ax, ay, az, bx, by, bz, r, r2, dx: bx - ax, dy: by - ay, dz: bz - az, len2: Math.max(1e-12, (bx - ax) ** 2 + (by - ay) ** 2 + (bz - az) ** 2) });
      const rm = Math.max(r, r2);
      min.min(V3(Math.min(ax, bx) - rm, Math.min(ay, by) - rm, Math.min(az, bz) - rm)); max.max(V3(Math.max(ax, bx) + rm, Math.max(ay, by) + rm, Math.max(az, bz) + rm));
      meanR += rm;
    }
    for (const egg of eggs) {
      const [hx, hy, hz] = egg.size.map((v) => Math.max(1e-4, v / 2)); const apex = clamp(egg.apex, 0, 1); const lean = egg.lean || 0;
      const narrow = (y) => 1 - 0.62 * apex * Math.pow((1 - clamp(y, -1, 1)) / 2, 1.25);
      let widest = 0; for (let i = 0; i <= 80; i += 1) { const y = -1 + i / 40; widest = Math.max(widest, Math.sqrt(1 - y * y) * narrow(y)); }
      prims.push({ type: 2, hx, hy, hz });
      const table = Float64Array.from({ length: 257 }, (_, i) => narrow(-1 + i / 128) / widest);
      const tableLean = Float64Array.from({ length: 257 }, (_, i) => lean * Math.pow((2 - i / 128) / 2, 1.6));
      const read = (list, y) => { const k = clamp((y + 1) * 128, 0, 255.999); const i = Math.floor(k); return list[i] + (list[i + 1] - list[i]) * (k - i); };
      Object.assign(prims[prims.length - 1], { width: (y) => read(table, y), shift: (y) => read(tableLean, y) });
      min.min(V3(-hx - Math.abs(lean), -hy, -hz)); max.max(V3(hx + Math.abs(lean), hy, hz));
      meanR += Math.min(hx, hz);
    }
    if (!prims.length) return new THREE.BufferGeometry();
    meanR /= prims.length;
    const cavities = (holes || []).filter((h) => Array.isArray(h) && h.length >= 4).map((h) => ({ x: Number(h[0]) || 0, y: Number(h[1]) || 0, z: Number(h[2]) || 0, r: Math.max(1e-4, Number(h[3]) || 0.3), sx: Number(h[4]) || 1, sy: Number(h[5]) || 1, sz: Number(h[6]) || 1 }));
    const k = Math.max(1e-4, clamp(blend, 0, 2) * meanR * 0.9);
    const amp = clamp(bumps, 0, 1) * meanR * 0.16;
    const noise = amp > 0 ? hashNoise(seed) : null;
    const freq = 1.9 / meanR;
    const field = (x, y, z) => {
      let d = Infinity;
      for (const p of prims) {
        let v;
        if (p.type === 0) {
          const qx = (x - p.x) / p.sx; const qy = (y - p.y) / p.sy; const qz = (z - p.z) / p.sz;
          v = (Math.sqrt(qx * qx + qy * qy + qz * qz) - p.r) * Math.min(p.sx, p.sy, p.sz);
        } else if (p.type === 2) {
          const qy = y / p.hy; const w = p.width(qy);
          const qx = (x - p.shift(qy)) / (p.hx * w); const qz = z / (p.hz * w);
          const q = Math.sqrt(qx * qx + qy * qy + qz * qz);
          v = q < 1e-6 ? -Math.min(p.hx, p.hy, p.hz) : ((q - 1) * q) / Math.sqrt((qx / (p.hx * w)) ** 2 + (qy / p.hy) ** 2 + (qz / (p.hz * w)) ** 2);
        } else {
          const t = clamp(((x - p.ax) * p.dx + (y - p.ay) * p.dy + (z - p.az) * p.dz) / p.len2, 0, 1);
          const cx = p.ax + p.dx * t; const cy = p.ay + p.dy * t; const cz = p.az + p.dz * t;
          v = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) - (p.r + (p.r2 - p.r) * t);
        }
        if (d === Infinity) d = v;
        else { const h = Math.max(k - Math.abs(d - v), 0) / k; d = Math.min(d, v) - h * h * k * 0.25; }
      }
      if (noise) d += amp * (noise(x * freq, y * freq, z * freq) + 0.5 * noise(x * freq * 2.1 + 9, y * freq * 2.1 + 3, z * freq * 2.1 + 5));
      if (hollow > 0) d = Math.max(d, -d - hollow);
      // Chambers carved out of the solid (each stays its own cavity).
      for (const h of cavities) {
        const qx = (x - h.x) / h.sx; const qy = (y - h.y) / h.sy; const qz = (z - h.z) / h.sz;
        const v = -(Math.sqrt(qx * qx + qy * qy + qz * qz) - h.r) * Math.min(h.sx, h.sy, h.sz);
        const kk = h.r * 0.12;
        const hh = Math.max(kk - Math.abs(d - v), 0) / kk;
        d = Math.max(d, v) + hh * hh * kk * 0.25;
      }
      return d;
    };
    const pad = k * 0.3 + amp + 1e-3;
    min.addScalar(-pad); max.addScalar(pad);
    const size = V3().subVectors(max, min);
    const cell = Math.max(size.x, size.y, size.z) / clamp(Math.round(detail), 12, 96);
    min.addScalar(-cell); max.addScalar(cell);
    const nx = Math.max(2, Math.ceil((max.x - min.x) / cell) + 1);
    const ny = Math.max(2, Math.ceil((max.y - min.y) / cell) + 1);
    const nz = Math.max(2, Math.ceil((max.z - min.z) / cell) + 1);
    const values = new Float32Array(nx * ny * nz);
    // Block by block: one look at the middle of a block far from the skin
    // settles all of it (the field changes by at most "steep" per unit).
    const B = 5; const steep = (eggs.length ? 1.5 : 1) + 3 * clamp(bumps, 0, 1); const far = ((Math.sqrt(3) * (B - 1)) / 2 + 1.8) * cell * steep;
    for (let bz = 0; bz < nz; bz += B) for (let by = 0; by < ny; by += B) for (let bx = 0; bx < nx; bx += B) {
      const mid = (B - 1) / 2; const d = field(min.x + (bx + mid) * cell, min.y + (by + mid) * cell, min.z + (bz + mid) * cell); const skip = Math.abs(d) > far;
      for (let kz = bz; kz < Math.min(nz, bz + B); kz += 1) for (let jy = by; jy < Math.min(ny, by + B); jy += 1) for (let ix = bx; ix < Math.min(nx, bx + B); ix += 1) values[ix + nx * (jy + ny * kz)] = skip ? d : field(min.x + ix * cell, min.y + jy * cell, min.z + kz * cell);
    }
    return surfaceNets(values, nx, ny, nz, min, cell, field);
  }

  // Naive surface nets: one vertex per grid cell the surface crosses (the
  // mean of its edge crossings), quads between neighbouring cells.
  function surfaceNets(values, nx, ny, nz, origin, cell, field = null) {
    const at = (i, j, k) => values[i + nx * (j + ny * k)];
    const cellIndex = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
    const ci = (i, j, k) => i + (nx - 1) * (j + (ny - 1) * k);
    const positions = [];
    const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    const corner = new Float32Array(8);
    for (let k = 0; k < nz - 1; k += 1) for (let j = 0; j < ny - 1; j += 1) for (let i = 0; i < nx - 1; i += 1) {
      let mask = 0;
      for (let c = 0; c < 8; c += 1) { const v = at(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1)); corner[c] = v; if (v < 0) mask |= 1 << c; }
      if (mask === 0 || mask === 255) continue;
      let x = 0; let y = 0; let z = 0; let count = 0;
      for (const [a, b] of EDGES) {
        const va = corner[a]; const vb = corner[b];
        if ((va < 0) === (vb < 0)) continue;
        const t = va / (va - vb);
        x += (a & 1) + ((b & 1) - (a & 1)) * t;
        y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
        z += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t;
        count += 1;
      }
      cellIndex[ci(i, j, k)] = positions.length / 3;
      positions.push(origin.x + (i + x / count) * cell, origin.y + (j + y / count) * cell, origin.z + (k + z / count) * cell);
    }
    const index = [];
    const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) index.push(a, c, b, a, d, c); else index.push(a, b, c, a, c, d); };
    for (let k = 1; k < nz - 1; k += 1) for (let j = 1; j < ny - 1; j += 1) for (let i = 1; i < nx - 1; i += 1) {
      const v0 = at(i, j, k) < 0;
      // The edge from this grid point along +x, +y and +z.
      if (i < nx - 1 && v0 !== (at(i + 1, j, k) < 0)) quad(cellIndex[ci(i, j - 1, k - 1)], cellIndex[ci(i, j, k - 1)], cellIndex[ci(i, j, k)], cellIndex[ci(i, j - 1, k)], !v0);
      if (j < ny - 1 && v0 !== (at(i, j + 1, k) < 0)) quad(cellIndex[ci(i - 1, j, k - 1)], cellIndex[ci(i - 1, j, k)], cellIndex[ci(i, j, k)], cellIndex[ci(i, j, k - 1)], !v0);
      if (k < nz - 1 && v0 !== (at(i, j, k + 1) < 0)) quad(cellIndex[ci(i - 1, j - 1, k)], cellIndex[ci(i, j - 1, k)], cellIndex[ci(i, j, k)], cellIndex[ci(i - 1, j, k)], !v0);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(index);
    if (!field) { geometry.computeVertexNormals(); return geometry; }
    // Each vertex steps onto the true surface and takes its slope as normal:
    // a coarse grid then still draws a clean outline and even shading.
    const normals = new Float32Array(positions.length); const at3 = geometry.getAttribute("position").array; const e = cell * 0.2;
    for (let i = 0; i < at3.length; i += 3) {
      const [x, y, z] = [at3[i], at3[i + 1], at3[i + 2]]; const d = field(x, y, z);
      const gx = (field(x + e, y, z) - d) / e; const gy = (field(x, y + e, z) - d) / e; const gz = (field(x, y, z + e) - d) / e;
      const g2 = gx * gx + gy * gy + gz * gz; if (g2 < 1e-9) { normals[i + 1] = 1; continue; }
      const g = Math.sqrt(g2); const step = clamp(d / g, -cell * 0.35, cell * 0.35);
      at3[i] = x - (gx / g) * step; at3[i + 1] = y - (gy / g) * step; at3[i + 2] = z - (gz / g) * step;
      normals[i] = gx / g; normals[i + 1] = gy / g; normals[i + 2] = gz / g;
    }
    geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    return geometry;
  }

  // ------------------------------------------------------------ text
  // Words drawn to a canvas (crisp at the size they are shown), for the
  // faces of blocks and chips. Returns { canvas, aspect }.
  function textCanvas(doc, text, { color = "#f4f4f5", background = null, plate: pill = null, weight = 600, sub = "", subColor = null, px = 96, pad = 0.28, maxChars = 22 } = {}) {
    const lines = String(text == null ? "" : text).split(/\n/).slice(0, 3).map((line) => (line.length > maxChars ? `${line.slice(0, maxChars - 1)}…` : line));
    const canvas = doc.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const font = `${weight} ${px}px system-ui, -apple-system, "Segoe UI", "Hiragino Sans", "Noto Sans CJK JP", "Noto Sans", sans-serif`;
    const subPx = Math.round(px * 0.56);
    const subFont = `500 ${subPx}px system-ui, -apple-system, "Segoe UI", "Hiragino Sans", "Noto Sans CJK JP", "Noto Sans", sans-serif`;
    ctx.font = font;
    let w = Math.max(...lines.map((line) => ctx.measureText(line).width), 1);
    if (sub) { ctx.font = subFont; w = Math.max(w, ctx.measureText(sub).width); }
    const lineH = px * 1.16;
    const h = lines.length * lineH + (sub ? subPx * 1.4 : 0);
    const padPx = px * pad;
    canvas.width = Math.min(2048, Math.ceil(w + padPx * 2));
    canvas.height = Math.min(1024, Math.ceil(h + padPx * 2));
    const scale = Math.min(1, (canvas.width - padPx * 2) / w);
    if (pill) {
      const r = Math.min(canvas.width, canvas.height) * 0.32; const [w0, h0] = [canvas.width, canvas.height];
      ctx.fillStyle = pill; ctx.beginPath(); ctx.moveTo(r, 0); ctx.arcTo(w0, 0, w0, h0, r); ctx.arcTo(w0, h0, 0, h0, r); ctx.arcTo(0, h0, 0, 0, r); ctx.arcTo(0, 0, w0, 0, r); ctx.closePath(); ctx.fill();
    }
    if (background) { ctx.fillStyle = background; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = color;
    ctx.font = font;
    lines.forEach((line, i) => {
      ctx.save();
      ctx.translate(canvas.width / 2, padPx + lineH * (i + 0.5));
      ctx.scale(scale, 1);
      ctx.fillText(line, 0, 0);
      ctx.restore();
    });
    if (sub) {
      ctx.font = subFont;
      ctx.fillStyle = subColor || color;
      ctx.globalAlpha = subColor ? 1 : 0.72;
      ctx.fillText(sub, canvas.width / 2, padPx + lines.length * lineH + subPx * 0.7);
      ctx.globalAlpha = 1;
    }
    return { canvas, aspect: canvas.width / canvas.height };
  }

  // ------------------------------------------------------------ instances
  function linearMatrices(count, offset, base = null) {
    const out = [];
    for (let i = 0; i < count; i += 1) {
      const m = new THREE.Matrix4().makeTranslation(offset[0] * i, offset[1] * i, offset[2] * i);
      out.push(base ? m.multiply(base) : m);
    }
    return out;
  }

  function radialMatrices(count, axis = "y", { phase = 0 } = {}) {
    const out = [];
    const v = axis === "x" ? V3(1, 0, 0) : axis === "z" ? V3(0, 0, 1) : V3(0, 1, 0);
    for (let i = 0; i < count; i += 1) out.push(new THREE.Matrix4().makeRotationAxis(v, phase * DEG + (i / count) * Math.PI * 2));
    return out;
  }

  function gridMatrices(nx, nz, px, pz, y = 0) {
    const out = [];
    for (let i = 0; i < nx; i += 1) for (let j = 0; j < nz; j += 1) out.push(new THREE.Matrix4().makeTranslation((i - (nx - 1) / 2) * px, y, (j - (nz - 1) / 2) * pz));
    return out;
  }

  const mat4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx * DEG, ry * DEG, rz * DEG, "XYZ")), V3(sx, sy, sz));

  // A seeded random stream (kits scatter small parts the same way every time).
  function random(seed = 1) {
    let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
    return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  }

  return {
    DEG, V3, orient, axisMatrix, merge, mirrored, moved, gridMesh, capFan,
    box, circle, arcPoints, rectangle, fillet, prism, plate, extrude, hexPrism, cylinder, capsule,
    curveOf, frames, tube, ribbon, band, smoothRows, loft, airfoilRing, wing, wingPoint, blade, flap,
    revolve, lathe, outward, shell, pipe, spring, blob, surfaceNets, hashNoise,
    textCanvas, linearMatrices, radialMatrices, gridMatrices, mat4, random,
  };
});
