// Ren 3D solids: turns the ordered ops of a shape:"solid" part (read by
// solid-spec.js) into one fused, watertight mesh with named regions. Plain
// JavaScript, no three.js: typed arrays in, typed arrays out, so the widget
// sandbox and the Node tests run the same code.
//
// How it works:
//   1. compile(): every op copy becomes a signed-distance primitive with its
//      own matrix, blend and box; adds, cuts and keeps combine in order.
//   2. The space is halved down to blocks of 8 cells. A block the surface
//      cannot reach is skipped, and each block keeps only the ops that matter
//      in it, so a 15-op figure costs little more than a 3-op one.
//   3. Dual contouring: one vertex per surface sheet per cell. Where the
//      planes through a cell's crossings meet on the surface itself, the vertex
//      goes to that corner (a machined edge stays crisp); elsewhere it is
//      projected onto the surface and takes its exact normal.
//   4. Every triangle belongs to the op that made its skin; triangles across a
//      border are split along it, so colours and regions end in clean lines.
(function initSolid(root, factory) {
  "use strict";
  const spec = (typeof module === "object" && module.exports) ? require("./solid-spec.js") : root.RenSolidSpec;
  const api = factory(spec);
  api.worker.source = () => `const Spec = (${spec.source})(); const Kernel = (${factory.toString()})(Spec); (${api.worker.serve.toString()})(Kernel);`;
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.RenSolid = api;
})(typeof globalThis !== "undefined" ? globalThis : this, (Spec) => {
  "use strict";
  const DEG = Math.PI / 180;
  const FAR = 1e9;
  const clamp = (value, min, max) => (value < min ? min : value > max ? max : value);
  const now = () => (typeof performance !== "undefined" && performance.now ? performance.now() : Date.now());

  // ------------------------------------------------------------ affine maps
  // Row-major 3 x 4: [m00 m01 m02 tx, m10 …]. Copies, turns, mirrors.
  const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  function mul(a, b) {
    const out = new Array(12);
    for (let r = 0; r < 3; r += 1) {
      for (let c = 0; c < 4; c += 1) out[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0);
    }
    return out;
  }
  const translation = (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];
  const scaling = (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0];
  function turn(axis, angle) {
    const c = Math.cos(angle); const s = Math.sin(angle);
    if (axis === "x") return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0];
    if (axis === "z") return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0];
    return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0];
  }
  // Degrees about x, y, z in three.js' "XYZ" order (the order parts use).
  const euler = ([x, y, z]) => mul(mul(turn("x", x * DEG), turn("y", y * DEG)), turn("z", z * DEG));
  function invert(m) {
    const [a, b, c, tx, d, e, f, ty, g, h, i, tz] = m;
    const A = e * i - f * h; const B = f * g - d * i; const C = d * h - e * g;
    const det = a * A + b * B + c * C || 1e-12;
    const k = 1 / det;
    const r = [A * k, (c * h - b * i) * k, (b * f - c * e) * k, 0, B * k, (a * i - c * g) * k, (c * d - a * f) * k, 0, C * k, (b * g - a * h) * k, (a * e - b * d) * k, 0];
    r[3] = -(r[0] * tx + r[1] * ty + r[2] * tz);
    r[7] = -(r[4] * tx + r[5] * ty + r[6] * tz);
    r[11] = -(r[8] * tx + r[9] * ty + r[10] * tz);
    return r;
  }
  const apply = (m, x, y, z) => [m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]];
  // A primitive is built along `from`; this lays it along `axis` (as geo.js orient).
  function axisMap(axis, from) {
    if (!axis || axis === from) return null;
    if (from === "y") return axis === "x" ? turn("z", -Math.PI / 2) : turn("x", Math.PI / 2);
    return axis === "y" ? turn("x", -Math.PI / 2) : turn("y", Math.PI / 2);
  }

  // ------------------------------------------------------------ boxes
  const emptyBox = () => [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  function grow(box, x, y, z, r = 0) {
    if (x - r < box[0]) box[0] = x - r; if (y - r < box[1]) box[1] = y - r; if (z - r < box[2]) box[2] = z - r;
    if (x + r > box[3]) box[3] = x + r; if (y + r > box[4]) box[4] = y + r; if (z + r > box[5]) box[5] = z + r;
    return box;
  }
  const pad = (box, r) => [box[0] - r, box[1] - r, box[2] - r, box[3] + r, box[4] + r, box[5] + r];
  const joinBox = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[3], b[3]), Math.max(a[4], b[4]), Math.max(a[5], b[5])];
  const meetBox = (a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2]), Math.min(a[3], b[3]), Math.min(a[4], b[4]), Math.min(a[5], b[5])];
  const hasRoom = (box) => box[3] > box[0] && box[4] > box[1] && box[5] > box[2];
  function moveBox(box, m) {
    const out = emptyBox();
    for (let i = 0; i < 8; i += 1) grow(out, ...apply(m, box[i & 1 ? 3 : 0], box[i & 2 ? 4 : 1], box[i & 4 ? 5 : 2]));
    return out;
  }
  function boxDistance(box, x, y, z) {
    const dx = x < box[0] ? box[0] - x : x > box[3] ? x - box[3] : 0;
    const dy = y < box[1] ? box[1] - y : y > box[4] ? y - box[4] : 0;
    const dz = z < box[2] ? box[2] - z : z > box[5] ? z - box[5] : 0;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  // ------------------------------------------------------------ noise (bumps)
  function hash3(x, y, z) {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295 * 2 - 1;
  }
  function noise3(x, y, z) {
    const ix = Math.floor(x); const iy = Math.floor(y); const iz = Math.floor(z);
    const fx = x - ix; const fy = y - iy; const fz = z - iz;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10); const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10); const w = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
    const a = hash3(ix, iy, iz) + (hash3(ix + 1, iy, iz) - hash3(ix, iy, iz)) * u;
    const b = hash3(ix, iy + 1, iz) + (hash3(ix + 1, iy + 1, iz) - hash3(ix, iy + 1, iz)) * u;
    const c = hash3(ix, iy, iz + 1) + (hash3(ix + 1, iy, iz + 1) - hash3(ix, iy, iz + 1)) * u;
    const d = hash3(ix, iy + 1, iz + 1) + (hash3(ix + 1, iy + 1, iz + 1) - hash3(ix, iy + 1, iz + 1)) * u;
    const p = a + (b - a) * v; const q = c + (d - c) * v;
    return p + (q - p) * w;
  }
  const bumpAt = (x, y, z, f, s) => 0.68 * noise3(x * f + s, y * f + s * 1.7, z * f - s) + 0.32 * noise3(x * f * 2.1 - s, y * f * 2.1 + 5.3, z * f * 2.1 + s);

  // ------------------------------------------------------------ primitives
  // Each returns { fill(X, Y, Z, n, out, cx, cy, cz, cr), box, size, exact }:
  // the signed distance at n points of its own frame. (cx, cy, cz, cr) is a
  // ball holding those points: long shapes (paths, outlines) look only at
  // their pieces near it. size = the thinnest solid thickness worth keeping.
  function ellipsoid([w, h, d]) {
    const a = w / 2; const b = h / 2; const c = d / 2;
    const box = [-a, -b, -c, a, b, c];
    const low = Math.min(a, b, c);
    if (Math.abs(a - b) < 1e-9 * a && Math.abs(a - c) < 1e-9 * a) {
      return { box, size: 2 * a, exact: true, lip: 1, fill(X, Y, Z, n, out) { for (let i = 0; i < n; i += 1) out[i] = Math.sqrt(X[i] * X[i] + Y[i] * Y[i] + Z[i] * Z[i]) - a; } };
    }
    const ia = 1 / a; const ib = 1 / b; const ic = 1 / c;
    return {
      box, size: 2 * low, exact: false, lip: 1.25,
      fill(X, Y, Z, n, out) {
        for (let i = 0; i < n; i += 1) {
          const x = X[i] * ia; const y = Y[i] * ib; const z = Z[i] * ic;
          const k0 = Math.sqrt(x * x + y * y + z * z);
          const gx = x * ia; const gy = y * ib; const gz = z * ic;
          const k1 = Math.sqrt(gx * gx + gy * gy + gz * gz);
          const v = k1 > 1e-12 ? (k0 * (k0 - 1)) / k1 : -low;
          out[i] = v > -low ? v : -low;
        }
      },
    };
  }

  function boxShape(box, round = 0) {
    const cx = (box[0] + box[3]) / 2; const cy = (box[1] + box[4]) / 2; const cz = (box[2] + box[5]) / 2;
    const a = (box[3] - box[0]) / 2 - round; const b = (box[4] - box[1]) / 2 - round; const c = (box[5] - box[2]) / 2 - round;
    return {
      box: box.slice(), size: 2 * Math.min(a, b, c) + 2 * round, exact: true, lip: 1,
      fill(X, Y, Z, n, out) {
        for (let i = 0; i < n; i += 1) {
          const x = Math.abs(X[i] - cx) - a; const y = Math.abs(Y[i] - cy) - b; const z = Math.abs(Z[i] - cz) - c;
          const px = x > 0 ? x : 0; const py = y > 0 ? y : 0; const pz = z > 0 ? z : 0;
          const m = x > y ? (x > z ? x : z) : (y > z ? y : z);
          out[i] = Math.sqrt(px * px + py * py + pz * pz) + (m < 0 ? m : 0) - round;
        }
      },
    };
  }

  // A cylinder or cone frustum along y from y0 to y1 (radii r0, r1).
  function frustum(r0, r1, y0, y1, round = 0) {
    const a0 = Math.max(0, r0 - round); const a1 = Math.max(0, r1 - round);
    const lo = y0 + round; const hi = y1 - round;
    const mid = (lo + hi) / 2; const h = Math.max(1e-6, (hi - lo) / 2);
    const big = Math.max(r0, r1);
    const k2x = a1 - a0; const k2y = 2 * h; const kk = k2x * k2x + k2y * k2y;
    const straight = Math.abs(r0 - r1) < 1e-9;
    return {
      box: [-big, y0, -big, big, y1, big], size: Math.min(2 * Math.max(Math.min(r0, r1), big * 0.5), y1 - y0), exact: true, lip: 1,
      fill(X, Y, Z, n, out) {
        for (let i = 0; i < n; i += 1) {
          const q = Math.sqrt(X[i] * X[i] + Z[i] * Z[i]); const y = Y[i] - mid;
          if (straight) {
            const u = q - a0; const v = Math.abs(y) - h;
            out[i] = (u > 0 && v > 0 ? Math.sqrt(u * u + v * v) : u > v ? u : v) - round;
            continue;
          }
          const cax = q - Math.min(q, y < 0 ? a0 : a1); const cay = Math.abs(y) - h;
          const t = clamp(((a1 - q) * k2x + (h - y) * k2y) / kk, 0, 1);
          const cbx = q - a1 + k2x * t; const cby = y - h + k2y * t;
          const s = cbx < 0 && cay < 0 ? -1 : 1;
          out[i] = s * Math.sqrt(Math.min(cax * cax + cay * cay, cbx * cbx + cby * cby)) - round;
        }
      },
    };
  }

  // A limb from a to b with a radius at each end.
  function limb(a, b, r1, r2) {
    const bx = b[0] - a[0]; const by = b[1] - a[1]; const bz = b[2] - a[2];
    const l2 = bx * bx + by * by + bz * bz;
    const box = grow(grow(emptyBox(), a[0], a[1], a[2], r1), b[0], b[1], b[2], r2);
    const rr = r1 - r2;
    if (l2 - rr * rr <= 1e-12) {
      const [c, r] = r1 > r2 ? [a, r1] : [b, r2];
      return { box, size: 2 * r, exact: true, lip: 1, fill(X, Y, Z, n, out) { for (let i = 0; i < n; i += 1) out[i] = Math.hypot(X[i] - c[0], Y[i] - c[1], Z[i] - c[2]) - r; } };
    }
    const a2 = l2 - rr * rr; const il2 = 1 / l2;
    const sign = Math.sign(rr);
    return {
      box, size: 2 * Math.max(Math.min(r1, r2), Math.max(r1, r2) * 0.5), exact: true, lip: 1,
      fill(X, Y, Z, n, out) {
        for (let i = 0; i < n; i += 1) {
          const px = X[i] - a[0]; const py = Y[i] - a[1]; const pz = Z[i] - a[2];
          const y = px * bx + py * by + pz * bz;
          const z = y - l2;
          const vx = px * l2 - bx * y; const vy = py * l2 - by * y; const vz = pz * l2 - bz * y;
          const x2 = vx * vx + vy * vy + vz * vz;
          const y2 = y * y * l2; const z2 = z * z * l2;
          const k = sign * rr * rr * x2;
          if (Math.sign(z) * a2 * z2 > k) out[i] = Math.sqrt(x2 + z2) * il2 - r2;
          else if (Math.sign(y) * a2 * y2 < k) out[i] = Math.sqrt(x2 + y2) * il2 - r1;
          else out[i] = (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
        }
      },
    };
  }

  // A ring round y; arc (degrees) leaves it open, with round ends. Starts at +x toward -z... as three's torus.
  function torus(R, r, arc = 360) {
    const box = [-R - r, -r, -R - r, R + r, r, R + r];
    const half = (arc * DEG) / 2; const open = arc < 359.5;
    const mid = half; const cm = Math.cos(mid); const sm = Math.sin(mid);
    const sc = Math.sin(half); const cc = Math.cos(half);
    return {
      box, size: 2 * r, exact: true, lip: 1,
      fill(X, Y, Z, n, out) {
        for (let i = 0; i < n; i += 1) {
          const x = X[i]; const y = Y[i]; const z = Z[i];
          if (open) {
            // In the ring's plane, with the arc's middle on +u.
            const px = x; const pz = -z;
            const u = px * cm + pz * sm; const w = Math.abs(-px * sm + pz * cm);
            if (u * sc < w * cc) { const ex = u - R * cc; const ew = w - R * sc; out[i] = Math.sqrt(ex * ex + ew * ew + y * y) - r; continue; }
          }
          const q = Math.sqrt(x * x + z * z) - R;
          out[i] = Math.sqrt(q * q + y * y) - r;
        }
      },
    };
  }

  // Convex bodies as planes: the farthest one out decides. round softens
  // their edges. planes = [nx, ny, nz, d, …] with the inside where n·p < d.
  function planesShape(planes, box, round, size) {
    const m = planes.length / 4;
    const k = round > 0 ? round * 1.2 : 0;
    return {
      box, size, exact: true, lip: 1,
      fill(X, Y, Z, n, out) {
        for (let i = 0; i < n; i += 1) {
          const x = X[i]; const y = Y[i]; const z = Z[i];
          let v = -FAR;
          for (let j = 0; j < m; j += 1) {
            const o = j * 4;
            const e = planes[o] * x + planes[o + 1] * y + planes[o + 2] * z - planes[o + 3];
            if (k > 0) { const h = k - Math.abs(v - e); v = (v > e ? v : e) + (h > 0 ? (h * h) / (4 * k) : 0); } else if (e > v) v = e;
          }
          out[i] = v;
        }
      },
    };
  }

  function hullShape(points, round = 0) {
    const box = emptyBox();
    let cx = 0; let cy = 0; let cz = 0;
    for (const p of points) { grow(box, p[0], p[1], p[2]); cx += p[0]; cy += p[1]; cz += p[2]; }
    cx /= points.length; cy /= points.length; cz /= points.length;
    const span = Math.hypot(box[3] - box[0], box[4] - box[1], box[5] - box[2]) || 1;
    const eps = span * 1e-6;
    const planes = [];
    const n = points.length;
    for (let i = 0; i < n; i += 1) for (let j = i + 1; j < n; j += 1) for (let k = j + 1; k < n; k += 1) {
      const a = points[i]; const b = points[j]; const c = points[k];
      const ux = b[0] - a[0]; const uy = b[1] - a[1]; const uz = b[2] - a[2];
      const vx = c[0] - a[0]; const vy = c[1] - a[1]; const vz = c[2] - a[2];
      let nx = uy * vz - uz * vy; let ny = uz * vx - ux * vz; let nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz);
      if (l < eps * span) continue;
      nx /= l; ny /= l; nz /= l;
      let d = nx * a[0] + ny * a[1] + nz * a[2];
      let over = 0; let under = 0;
      for (const p of points) { const s = nx * p[0] + ny * p[1] + nz * p[2] - d; if (s > eps) over += 1; else if (s < -eps) under += 1; }
      if (over && under) continue;
      if (!over && !under) continue;
      if (over) { nx = -nx; ny = -ny; nz = -nz; d = -d; }
      let known = false;
      for (let o = 0; o < planes.length; o += 4) if (planes[o] * nx + planes[o + 1] * ny + planes[o + 2] * nz > 1 - 1e-9 && Math.abs(planes[o + 3] - d) < eps * 4) { known = true; break; }
      if (!known) planes.push(nx, ny, nz, d);
    }
    if (planes.length < 16) return null;
    return planesShape(Float64Array.from(planes), box, round, Math.min(box[3] - box[0], box[4] - box[1], box[5] - box[2]) * 0.6);
  }

  // A prism or pyramid: n sides, a radius at each end (measured to the corners).
  function prism(sides, r0, r1, h, round) {
    const points = [];
    for (const [r, y] of [[r0, -h / 2], [r1, h / 2]]) {
      if (r < 1e-6) { points.push([0, y, 0]); continue; }
      for (let i = 0; i < sides; i += 1) { const a = ((i + 0.5) / sides) * Math.PI * 2; points.push([Math.sin(a) * r, y, Math.cos(a) * r]); }
    }
    return hullShape(points, round);
  }

  // ---- flat outlines (extrude, lathe, gear): signed distance in 2D, with
  // the edges near a batch of points picked once for the whole batch.
  function outline2(loops, skipAxis = false) {
    const list = [];
    for (const loop of loops) {
      for (let i = 0; i < loop.length; i += 1) {
        const a = loop[i]; const b = loop[(i + 1) % loop.length];
        if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-9) continue;
        // (an edge on the axis of a lathe closes the shape but is no surface)
        list.push([a[0], a[1], b[0], b[1], skipAxis && Math.abs(a[0]) < 1e-7 && Math.abs(b[0]) < 1e-7 ? 1 : 0]);
      }
    }
    const m = list.length;
    const E = new Float64Array(m * 4); const ghost = new Uint8Array(m);
    list.forEach((edge, i) => { E.set(edge.slice(0, 4), i * 4); ghost[i] = edge[4]; });
    const near = new Int32Array(m); const cross = new Int32Array(m);
    const low = new Float64Array(m);
    return function distance2(U, V, n, out, cu, cv, cr) {
      // Candidates: the nearest edge of any point in the ball is among these.
      let best = Infinity;
      for (let j = 0; j < m; j += 1) {
        if (ghost[j]) { low[j] = Infinity; continue; }
        const o = j * 4; const ax = E[o]; const ay = E[o + 1]; const bx = E[o + 2] - ax; const by = E[o + 3] - ay;
        const t = clamp(((cu - ax) * bx + (cv - ay) * by) / (bx * bx + by * by), 0, 1);
        const d = Math.hypot(cu - ax - bx * t, cv - ay - by * t);
        low[j] = d;
        if (d < best) best = d;
      }
      let count = 0; const reach = best + 2 * cr;
      for (let j = 0; j < m; j += 1) if (low[j] <= reach) near[count++] = j;
      // Inside or out: edges crossed by a ray toward +u. Those wholly past the ball count for all points at once.
      let crossCount = 0; let base = 0;
      for (let j = 0; j < m; j += 1) {
        const o = j * 4; const y0 = Math.min(E[o + 1], E[o + 3]); const y1 = Math.max(E[o + 1], E[o + 3]);
        if (y1 < cv - cr || y0 > cv + cr || Math.max(E[o], E[o + 2]) < cu - cr) continue;
        if (Math.min(E[o], E[o + 2]) > cu + cr && y0 <= cv - cr && y1 > cv + cr) { base ^= 1; continue; }
        cross[crossCount++] = j;
      }
      for (let i = 0; i < n; i += 1) {
        const u = U[i]; const v = V[i];
        let d2 = Infinity; let inside = base;
        for (let c = 0; c < count; c += 1) {
          const o = near[c] * 4; const ax = E[o]; const ay = E[o + 1]; const bx = E[o + 2] - ax; const by = E[o + 3] - ay;
          const px = u - ax; const py = v - ay;
          let t = (px * bx + py * by) / (bx * bx + by * by); t = t < 0 ? 0 : t > 1 ? 1 : t;
          const ex = px - bx * t; const ey = py - by * t; const e = ex * ex + ey * ey;
          if (e < d2) d2 = e;
        }
        for (let c = 0; c < crossCount; c += 1) {
          const o = cross[c] * 4; const ay = E[o + 1]; const by = E[o + 3];
          if ((ay > v) !== (by > v) && u < ((E[o + 2] - E[o]) * (v - ay)) / (by - ay) + E[o]) inside ^= 1;
        }
        out[i] = inside ? -Math.sqrt(d2) : Math.sqrt(d2);
      }
    };
  }
  function outlineBox(loops) {
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const loop of loops) for (const [x, y] of loop) { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); }
    return box;
  }
  // A cheap idea of an outline's thickness: area over half its length.
  function outlineThickness(loops) {
    let area = 0; let length = 0;
    loops.forEach((loop) => { let a = 0; for (let i = 0; i < loop.length; i += 1) { const p = loop[i]; const q = loop[(i + 1) % loop.length]; a += p[0] * q[1] - q[0] * p[1]; length += Math.hypot(p[0] - q[0], p[1] - q[1]); } area += loop === loops[0] ? Math.abs(a) / 2 : -Math.abs(a) / 2; });
    return length > 0 ? (2 * Math.max(0, area)) / length : 0;
  }

  let scratchU = new Float64Array(1024); let scratchV = new Float64Array(1024); let scratchD = new Float64Array(1024);
  function needScratch(n) { if (scratchU.length < n) { scratchU = new Float64Array(n * 2); scratchV = new Float64Array(n * 2); scratchD = new Float64Array(n * 2); } }

  // Outline in x, y with depth along z, from z0 to z1. inset grows (+) or shrinks the outline.
  function extrusion(loops, z0, z1, round = 0, inset = 0) {
    const flat = outline2(loops);
    const b = outlineBox(loops);
    const mid = (z0 + z1) / 2; const h = (z1 - z0) / 2 - round;
    const thick = outlineThickness(loops);
    return {
      box: [b[0] - inset, b[1] - inset, z0, b[2] + inset, b[3] + inset, z1], size: Math.min(thick, z1 - z0), exact: true, lip: 1,
      fill(X, Y, Z, n, out, cx, cy, cz, cr) {
        flat(X, Y, n, out, cx, cy, cr);
        for (let i = 0; i < n; i += 1) {
          const u = out[i] - inset + round; const v = Math.abs(Z[i] - mid) - h;
          out[i] = (u > 0 && v > 0 ? Math.sqrt(u * u + v * v) : u > v ? u : v) - round;
        }
      },
    };
  }

  function turned(profile, ring, round = 0) {
    let loop = profile.map((p) => p.slice());
    if (!ring) {
      // Closed along the axis from the last point back to the first.
      const first = loop[0]; const last = loop[loop.length - 1];
      if (last[0] > 1e-7) loop.push([0, last[1]]);
      if (first[0] > 1e-7) loop.push([0, first[1]]);
      else if (last[0] <= 1e-7) { /* both ends on the axis: the closing edge lies on it */ }
    }
    const flat = outline2([loop], true);
    const b = outlineBox([loop]);
    return {
      box: [-b[2] - round, b[1] - round, -b[2] - round, b[2] + round, b[3] + round, b[2] + round], size: outlineThickness([loop]) * (ring ? 1 : 1.4), exact: true, lip: 1,
      fill(X, Y, Z, n, out, cx, cy, cz, cr) {
        needScratch(n);
        for (let i = 0; i < n; i += 1) scratchU[i] = Math.sqrt(X[i] * X[i] + Z[i] * Z[i]);
        flat(scratchU, Y, n, out, Math.sqrt(cx * cx + cz * cz), cy, cr);
        if (round) for (let i = 0; i < n; i += 1) out[i] -= round;
      },
    };
  }

  // A gear's outline: teeth with sloping flanks, straight crests, a root circle.
  function gearOutline(teeth, radius) {
    const module = (2 * radius) / teeth;
    const tip = radius + module * 0.95; const rootR = Math.max(radius * 0.5, radius - module * 1.15);
    const out = [];
    const step = (Math.PI * 2) / teeth;
    for (let i = 0; i < teeth; i += 1) {
      const a = i * step;
      for (const [k, r] of [[-0.3, rootR], [-0.235, radius], [-0.12, tip], [0.12, tip], [0.235, radius], [0.3, rootR]]) out.push([Math.cos(a + k * step) * r, Math.sin(a + k * step) * r]);
    }
    return out;
  }

  // ---- a tube along a smooth path, a radius (or wide × flat) per point.
  function catmull(p0, p1, p2, p3, t) {
    const t2 = t * t; const t3 = t2 * t;
    return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (3 * p1 - p0 - 3 * p2 + p3) * t3);
  }
  // Points along the path, close enough together that the tube looks smooth.
  function pathSamples(path, radius, closed, smooth) {
    const n = path.length;
    const radii = path.map((_, i) => {
      if (Array.isArray(radius)) {
        const u = n > 1 ? (i / (n - 1)) * (radius.length - 1) : 0;
        const a = radius[Math.floor(u)]; const b = radius[Math.min(radius.length - 1, Math.floor(u) + 1)]; const t = u - Math.floor(u);
        const pa = Array.isArray(a) ? a : [a, a]; const pb = Array.isArray(b) ? b : [b, b];
        return [pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t];
      }
      return [radius, radius];
    });
    const at = (i) => (closed ? ((i % n) + n) % n : clamp(i, 0, n - 1));
    // Past an open end the curve goes on straight (no hook at the ends).
    const point = (i, c) => {
      if (closed || (i >= 0 && i < n)) return path[at(i)][c];
      return i < 0 ? 2 * path[0][c] - path[1][c] : 2 * path[n - 1][c] - path[n - 2][c];
    };
    const spans = closed ? n : n - 1;
    const slope = (i, c) => { const u = radii[at(i)][c] - radii[at(i - 1)][c]; const v = radii[at(i + 1)][c] - radii[at(i)][c]; return u * v > 0 ? (2 * u * v) / (u + v) : !closed && (i === 0 || i === n - 1) ? u + v : 0; };
    const radiusAt = (i, t, c) => { const a = radii[i][c]; const b = radii[at(i + 1)][c]; const t2 = t * t; const t3 = t2 * t; return a + (b - a) * (3 * t2 - 2 * t3) + slope(i, c) * (t3 - 2 * t2 + t) + slope(at(i + 1), c) * (t3 - t2); };
    const P = []; const R = [];
    const total = 360;
    for (let i = 0; i < spans; i += 1) {
      const a = path[i]; const b = path[at(i + 1)];
      const ra = radii[i]; const rb = radii[at(i + 1)];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const bent = smooth && (n > 2);
      const steps = bent ? clamp(Math.ceil(length / (0.9 * Math.max(1e-6, (ra[0] + rb[0]) / 2))), 3, Math.max(3, Math.min(12, Math.floor(total / spans)))) : 1;
      for (let k = 0; k < steps; k += 1) {
        const t = k / steps;
        P.push(bent ? [0, 1, 2].map((c) => catmull(point(i - 1, c), a[c], b[c], point(i + 2, c), t)) : [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
        // (monotone cubic through the given radii: no ring at a path point, no bulge between two)
        R.push(bent ? [radiusAt(i, t, 0), radiusAt(i, t, 1)] : [ra[0] + (rb[0] - ra[0]) * t, ra[1] + (rb[1] - ra[1]) * t]);
      }
    }
    if (!closed) { P.push(path[n - 1].slice()); R.push(radii[n - 1].slice()); } else { P.push(P[0].slice()); R.push(R[0].slice()); }
    return { P, R };
  }
  function unit(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // flat0, flat1: that end is cut square. grow0, grow1: how far the path runs on past its ends (a hollow opening).
  function sweep({ P, R }, { closed = false, smooth = true, flat0 = false, flat1 = false, shrink = 0, grow0 = 0, grow1 = 0 } = {}) {
    P = P.map((p) => p.slice());
    R = R.map((r) => [Math.max(1e-4, r[0] - shrink), Math.max(1e-4, r[1] - shrink)]);
    if (grow0 > 0) { const d = unit([P[0][0] - P[1][0], P[0][1] - P[1][1], P[0][2] - P[1][2]]); P.unshift([P[0][0] + d[0] * grow0, P[0][1] + d[1] * grow0, P[0][2] + d[2] * grow0]); R.unshift(R[0].slice()); }
    if (grow1 > 0) { const e = P.length - 1; const d = unit([P[e][0] - P[e - 1][0], P[e][1] - P[e - 1][1], P[e][2] - P[e - 1][2]]); P.push([P[e][0] + d[0] * grow1, P[e][1] + d[1] * grow1, P[e][2] + d[2] * grow1]); R.push(R[e].slice()); }
    const n = P.length; const m = n - 1;
    // Tangents: across the neighbours where the path is smooth, along each piece where it has corners.
    const T = P.map((p, i) => {
      const a = i > 0 ? P[i - 1] : closed ? P[n - 2] : P[0]; const b = i < n - 1 ? P[i + 1] : closed ? P[1] : P[n - 1];
      return unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    });
    const round = R.every((r) => Math.abs(r[0] - r[1]) < 1e-9);
    // The flat side's direction, carried along the path without twisting: up and down,
    // or front and back where the path itself runs upright.
    const N = [];
    if (!round) {
      const along = unit([P[n - 1][0] - P[0][0], P[n - 1][1] - P[0][1], P[n - 1][2] - P[0][2]]);
      const up = Math.abs(along[1]) > 0.75 || Math.abs(T[0][1]) > 0.94 ? [0, 0, 1] : [0, 1, 0];
      for (let i = 0; i < n; i += 1) {
        const seed = i ? N[i - 1] : up;
        const k = dot3(seed, T[i]);
        let v = [seed[0] - T[i][0] * k, seed[1] - T[i][1] * k, seed[2] - T[i][2] * k];
        if (Math.hypot(...v) < 1e-6) v = cross3(T[i], [1, 0.01, 0]);
        N.push(unit(v));
      }
    }
    const G = P.map((p, i) => {
      const a = i > 0 ? i - 1 : closed ? n - 2 : 0; const b = i < n - 1 ? i + 1 : closed ? 1 : n - 1;
      const run = (i === a ? 0 : Math.hypot(p[0] - P[a][0], p[1] - P[a][1], p[2] - P[a][2])) + (i === b ? 0 : Math.hypot(P[b][0] - p[0], P[b][1] - p[1], P[b][2] - p[2]));
      // (no overshoot past a widest or narrowest point)
      return [0, 1].map((c) => { const u = R[i][c] - R[a][c]; const v = R[b][c] - R[i][c]; return run > 0 && (i === a || i === b || u * v > 0) ? (R[b][c] - R[a][c]) / run : 0; });
    });
    const S = new Float64Array(m * 28);
    const box = emptyBox();
    let thick = 0;
    for (let i = 0; i < n; i += 1) { grow(box, P[i][0], P[i][1], P[i][2], Math.max(R[i][0], R[i][1])); thick = Math.max(thick, 2 * Math.min(R[i][0], R[i][1])); }
    for (let j = 0; j < m; j += 1) {
      const a = P[j]; const b = P[j + 1]; const o = j * 28;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      const ta = smooth ? T[j] : d; const tb = smooth ? T[j + 1] : d;
      S.set([a[0], a[1], a[2], b[0] - a[0], b[1] - a[1], b[2] - a[2], 1 / Math.max(1e-18, l * l), R[j][0], R[j + 1][0] - R[j][0], R[j][1], R[j + 1][1] - R[j][1], ta[0] * l, ta[1] * l, ta[2] * l, tb[0] * l, tb[1] * l, tb[2] * l], o);
      if (!round) S.set([N[j][0], N[j][1], N[j][2], N[j + 1][0], N[j + 1][1], N[j + 1][2]], o + 17);
      // How the radius changes at each end, so a thickening tube has no ring where its pieces join.
      if (smooth) for (let c = 0; c < 2; c += 1) { S[o + 23 + c * 2] = G[j][c] * l; S[o + 24 + c * 2] = G[j + 1][c] * l; }
    }
    const near = new Int32Array(m); const low = new Float64Array(m);
    const t0 = T[0]; const t1 = T[n - 1]; const p0 = P[0]; const p1 = P[n - 1];
    const r0 = Math.max(R[0][0], R[0][1]); const r1 = Math.max(R[n - 1][0], R[n - 1][1]);
    return {
      box, size: thick * 0.7, exact: round, lip: round ? 1.05 : 1.4,
      samples: P, radii: R,
      fill(X, Y, Z, count, out, cx, cy, cz, cr) {
        // Pieces that can be nearest to some point of the ball.
        let best = Infinity;
        for (let j = 0; j < m; j += 1) {
          const o = j * 28;
          const px = cx - S[o]; const py = cy - S[o + 1]; const pz = cz - S[o + 2];
          const t = clamp((px * S[o + 3] + py * S[o + 4] + pz * S[o + 5]) * S[o + 6], 0, 1);
          const ex = px - S[o + 3] * t; const ey = py - S[o + 4] * t; const ez = pz - S[o + 5] * t;
          const d = Math.sqrt(ex * ex + ey * ey + ez * ez) - (S[o + 7] + S[o + 8] * t);
          low[j] = d; if (d < best) best = d;
        }
        // (a little room for the curve's bulge past its straight pieces and the radius changing)
        let k = 0; const reach = best + 2.3 * cr + thick * 0.06;
        for (let j = 0; j < m; j += 1) if (low[j] <= reach) near[k++] = j;
        let lead = 0; let won = 0;
        for (let i = 0; i < count; i += 1) {
          const x = X[i]; const y = Y[i]; const z = Z[i];
          let bestD = Infinity; let bj = 0; let bt = 0;
          for (let c = 0; c < k; c += 1) {
            // (the piece that won for the last point first; the rest mostly fall to the cheap test)
            const j = c === 0 ? near[lead] : near[c <= lead ? c - 1 : c]; const o = j * 28;
            const px = x - S[o]; const py = y - S[o + 1]; const pz = z - S[o + 2];
            let t = (px * S[o + 3] + py * S[o + 4] + pz * S[o + 5]) * S[o + 6]; t = t < 0 ? 0 : t > 1 ? 1 : t;
            const ex = px - S[o + 3] * t; const ey = py - S[o + 4] * t; const ez = pz - S[o + 5] * t;
            const r = S[o + 7] + S[o + 8] * t; const q = ex * ex + ey * ey + ez * ez; const room = bestD + r;
            if (c > 0 && (room <= 0 || q >= room * room)) continue;
            bestD = Math.sqrt(q) - r; bj = j; bt = t; won = c;
          }
          if (won > 0) lead = won <= lead ? won - 1 : won;
          won = 0;
          // On the smooth curve itself: one Newton step from the straight piece.
          // (past the end of a piece it goes on along the next, so the distance never jumps at a joint)
          let o = bj * 28;
          let u = bt; let qx; let qy; let qz; let dx; let dy; let dz; let last = 2; let crossed = smooth ? 0 : 9; let going = 0;
          for (let pass = 0; ; pass += 1) {
            const u2 = u * u; const u3 = u2 * u;
            const h10 = u3 - 2 * u2 + u; const h01 = 3 * u2 - 2 * u3; const h11 = u3 - u2;
            qx = x - (S[o] + h01 * S[o + 3] + h10 * S[o + 11] + h11 * S[o + 14]);
            qy = y - (S[o + 1] + h01 * S[o + 4] + h10 * S[o + 12] + h11 * S[o + 15]);
            qz = z - (S[o + 2] + h01 * S[o + 5] + h10 * S[o + 13] + h11 * S[o + 16]);
            const g01 = 6 * u - 6 * u2; const g10 = 3 * u2 - 4 * u + 1; const g11 = 3 * u2 - 2 * u;
            dx = g01 * S[o + 3] + g10 * S[o + 11] + g11 * S[o + 14];
            dy = g01 * S[o + 4] + g10 * S[o + 12] + g11 * S[o + 15];
            dz = g01 * S[o + 5] + g10 * S[o + 13] + g11 * S[o + 16];
            if (pass === last) break;
            // (with the curve's bend in it: outside a tight bend the plain step creeps and stops short)
            const c01 = 6 - 12 * u; const c10 = 6 * u - 4; const c11 = 6 * u - 2; const speed = dx * dx + dy * dy + dz * dz + 1e-18;
            const pull = qx * (c01 * S[o + 3] + c10 * S[o + 11] + c11 * S[o + 14]) + qy * (c01 * S[o + 4] + c10 * S[o + 12] + c11 * S[o + 15]) + qz * (c01 * S[o + 5] + c10 * S[o + 13] + c11 * S[o + 16]);
            const under = speed - pull;
            const next = u + (qx * dx + qy * dy + qz * dz) / (under > speed * 0.25 ? under : speed * 0.25);
            u = next < 0 ? 0 : next > 1 ? 1 : next;
            if (next !== u && crossed < 3 && going !== (next < 0 ? 1 : -1)) {
              going = next < 0 ? -1 : 1;
              const to = bj + going;
              const at = closed ? (to + m) % m : to;
              if (at >= 0 && at < m) {
                // (from where the point stands beside that piece: from the joint one step would fall short)
                bj = at; o = at * 28; u = ((x - S[o]) * S[o + 3] + (y - S[o + 1]) * S[o + 4] + (z - S[o + 2]) * S[o + 5]) * S[o + 6];
                u = u < 0 ? 0 : u > 1 ? 1 : u; crossed += 1; last = pass + 2;
              }
            }
          }
          let d;
          let ru = S[o + 7] + S[o + 8] * u; let rv = S[o + 9] + S[o + 10] * u;
          if (smooth) {
            const u2 = u * u; const u3 = u2 * u; const h01 = 3 * u2 - 2 * u3; const h10 = u3 - 2 * u2 + u; const h11 = u3 - u2;
            ru = S[o + 7] + S[o + 8] * h01 + S[o + 23] * h10 + S[o + 24] * h11;
            if (!round) rv = S[o + 9] + S[o + 10] * h01 + S[o + 25] * h10 + S[o + 26] * h11;
          }
          if (round) d = Math.sqrt(qx * qx + qy * qy + qz * qz) - ru;
          else {
            let nx = S[o + 17] + (S[o + 20] - S[o + 17]) * u; let ny = S[o + 18] + (S[o + 21] - S[o + 18]) * u; let nz = S[o + 19] + (S[o + 22] - S[o + 19]) * u;
            const nl = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz + 1e-18); nx *= nl; ny *= nl; nz *= nl;
            const pv = qx * nx + qy * ny + qz * nz;
            const tl = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz + 1e-18);
            const pt = (qx * dx + qy * dy + qz * dz) * tl;
            const q2 = qx * qx + qy * qy + qz * qz - pv * pv - pt * pt;
            const pu = q2 > 0 ? Math.sqrt(q2) : 0;
            const rt = ru < rv ? ru : rv;
            const a = pu / ru; const b = pv / rv; const c = pt / rt;
            const k0 = Math.sqrt(a * a + b * b + c * c);
            const k1 = Math.sqrt((a / ru) * (a / ru) + (b / rv) * (b / rv) + (c / rt) * (c / rt));
            d = k1 > 1e-12 ? (k0 * (k0 - 1)) / k1 : -rt; if (d < -rt) d = -rt;
          }
          if (flat0 && bj < 6) {
            const w = -((x - p0[0]) * t0[0] + (y - p0[1]) * t0[1] + (z - p0[2]) * t0[2]);
            if (w > -r0 * 1.6) { if (w > 0) { const s = Math.sqrt(Math.max(0, (x - p0[0]) ** 2 + (y - p0[1]) ** 2 + (z - p0[2]) ** 2 - w * w)) - r0; d = s > 0 ? Math.sqrt(s * s + w * w) : w; } else if (w > d) d = w; }
          }
          if (flat1 && bj >= m - 6) {
            const w = (x - p1[0]) * t1[0] + (y - p1[1]) * t1[1] + (z - p1[2]) * t1[2];
            if (w > -r1 * 1.6) { if (w > 0) { const s = Math.sqrt(Math.max(0, (x - p1[0]) ** 2 + (y - p1[1]) ** 2 + (z - p1[2]) ** 2 - w * w)) - r1; d = s > 0 ? Math.sqrt(s * s + w * w) : w; } else if (w > d) d = w; }
          }
          out[i] = d;
        }
      },
    };
  }

  // Another shape's skin moved inward by w (the inside of a hollow).
  function offsetShape(shape, w) {
    return { ...shape, box: pad(shape.box, -Math.min(w, 0.49 * Math.min(shape.box[3] - shape.box[0], shape.box[4] - shape.box[1], shape.box[5] - shape.box[2]))), fill(X, Y, Z, n, out, cx, cy, cz, cr) { shape.fill(X, Y, Z, n, out, cx, cy, cz, cr); for (let i = 0; i < n; i += 1) out[i] += w; } };
  }

  // ------------------------------------------------------------ taper, twist, bend
  // forward(p) puts a point of the plain shape where the deformed one has it;
  // inverse() works on whole batches (the field is read at the plain place).
  function warpOf(def, axis, box) {
    const { taper = 1, twist = 0, bend = 0 } = def;
    if (taper === 1 && !twist && !bend) return null;
    const a = axis === "x" ? 0 : axis === "z" ? 2 : 1;
    // u: the side a bend leans to; v: the one left.
    const u = a === 0 ? 1 : 0; const v = 3 - a - u;
    const lo = box[a]; const hi = box[a + 3]; const length = Math.max(1e-6, hi - lo);
    const cu = (box[u] + box[u + 3]) / 2; const cv = (box[v] + box[v + 3]) / 2;
    const turnBy = twist * DEG; const B = bend * DEG; const k = B / length;
    const forward = (p) => {
      let s = p[a] - lo; let x = p[u] - cu; let y = p[v] - cv;
      const t = clamp(s / length, 0, 1);
      const w = 1 + (taper - 1) * t; x *= w; y *= w;
      if (turnBy) { const c = Math.cos(turnBy * t); const q = Math.sin(turnBy * t); [x, y] = [x * c - y * q, x * q + y * c]; }
      if (B) {
        const R = 1 / k; const th = clamp(s, 0, length) * k; const past = s - clamp(s, 0, length);
        const c = Math.cos(th); const q = Math.sin(th);
        const nx = R - (R - x) * c + past * q; const ns = (R - x) * q + past * c;
        x = nx; s = ns;
      }
      const out = [0, 0, 0]; out[a] = s + lo; out[u] = x + cu; out[v] = y + cv;
      return out;
    };
    const inverse = (X, Y, Z, n, OX, OY, OZ) => {
      const I = [X, Y, Z]; const O = [OX, OY, OZ];
      const Ia = I[a]; const Iu = I[u]; const Iv = I[v]; const Oa = O[a]; const Ou = O[u]; const Ov = O[v];
      for (let i = 0; i < n; i += 1) {
        let s = Ia[i] - lo; let x = Iu[i] - cu; let y = Iv[i] - cv;
        if (B) {
          const R = 1 / k; const sign = k > 0 ? 1 : -1; const full = Math.abs(B);
          const dx = (R - x) * sign; const ds = s;
          let th = Math.atan2(ds * 1, dx); // along the bend, from its start
          if (th < 0 && th < (full - Math.PI * 2) / 2) th += Math.PI * 2;
          if (th <= 0) { /* before the bend: as it is */ } else if (th >= full) {
            const c = Math.cos(B); const q = Math.sin(B);
            const ex = x - (R - R * c); const es = s - R * q;
            x = ex * c - es * q; s = length + ex * q + es * c;
          } else { x = R - Math.hypot(dx, ds) * sign; s = th / Math.abs(k); }
        }
        const t = clamp(s / length, 0, 1);
        if (turnBy) { const c = Math.cos(turnBy * t); const q = Math.sin(turnBy * t); const nx = x * c + y * q; y = -x * q + y * c; x = nx; }
        const w = 1 / (1 + (taper - 1) * t);
        Oa[i] = s + lo; Ou[i] = x * w + cu; Ov[i] = y * w + cv;
      }
    };
    // How much the way back can stretch a step: for the skip tests.
    let lip = 1;
    const A = [new Float64Array(4), new Float64Array(4), new Float64Array(4)]; const Q = [new Float64Array(4), new Float64Array(4), new Float64Array(4)];
    const e = length * 1e-3;
    for (let i = 0; i < 27; i += 1) {
      const p = forward([box[0] + (box[3] - box[0]) * ((i % 3) / 2), box[1] + (box[4] - box[1]) * ((Math.floor(i / 3) % 3) / 2), box[2] + (box[5] - box[2]) * (Math.floor(i / 9) / 2)]);
      for (let j = 0; j < 4; j += 1) for (let c = 0; c < 3; c += 1) A[c][j] = p[c] + (j === c + 1 ? e : 0);
      inverse(A[0], A[1], A[2], 4, Q[0], Q[1], Q[2]);
      let sum = 0;
      for (let j = 1; j < 4; j += 1) { const d = Math.hypot(Q[0][j] - Q[0][0], Q[1][j] - Q[1][0], Q[2][j] - Q[2][0]) / e; sum = Math.max(sum, d); }
      if (Number.isFinite(sum)) lip = Math.max(lip, Math.min(8, sum));
    }
    return { forward, inverse, lip: lip * 1.1 };
  }
  function warpedBox(box, warp) {
    const out = emptyBox();
    for (let i = 0; i < 7; i += 1) for (let j = 0; j < 7; j += 1) for (let k = 0; k < 7; k += 1) {
      const p = warp.forward([box[0] + ((box[3] - box[0]) * i) / 6, box[1] + ((box[4] - box[1]) * j) / 6, box[2] + ((box[5] - box[2]) * k) / 6]);
      grow(out, p[0], p[1], p[2]);
    }
    return pad(out, 0.03 * Math.max(out[3] - out[0], out[4] - out[1], out[5] - out[2]));
  }

  // ------------------------------------------------------------ one op → shapes
  // outer: the primitive. inner: the hollow of a walled one. skins: half-spaces
  // that take the lid off a hollow opened at a side.
  function shapesOf(op, minWall, scale) {
    let outer = null; let inner = null; const lids = [];
    const wall = op.wall == null ? 0 : Math.max(minWall, op.wall === "auto" ? 0 : op.wall);
    const open = new Set(op.open || []);
    const s = scale;
    switch (op.shape) {
      case "ellipsoid": outer = ellipsoid(op.size.map((v, i) => v * s[i])); break;
      case "box": {
        const half = op.size.map((v, i) => (v * s[i]) / 2);
        const box = [-half[0], -half[1], -half[2], half[0], half[1], half[2]];
        outer = boxShape(box, Math.min(op.round || 0, Math.min(...half) * 0.999));
        if (op.wall != null) {
          const w = Math.min(wall || Math.min(...half) * 0.16, Math.min(...half) * 0.8); const run = Math.max(...half);
          const b = box.map((v, i) => (i < 3 ? v + w : v - w));
          ["x", "y", "z"].forEach((axis, i) => { if (open.has(`-${axis}`)) b[i] = box[i] - run; if (open.has(`+${axis}`)) b[i + 3] = box[i + 3] + run; });
          inner = boxShape(b, Math.max(0, Math.min((op.round || 0) - w, Math.min(...half) - w)));
        }
        break;
      }
      case "cylinder": {
        const r0 = op.radius; const r1 = op.radiusTop ?? op.radius; const h = op.height;
        if (op.sides) outer = prism(op.sides, r0, r1, h, op.round || 0);
        else outer = frustum(r0, r1, -h / 2, h / 2, Math.min(op.round || 0, h / 2, Math.max(r0, r1)));
        if (op.wall != null && outer) {
          const big = Math.max(r0, r1);
          const w = Math.min(wall || big * 0.16, big * 0.85);
          if (op.sides) { inner = offsetShape(outer, w); for (const side of open) if (side[1] === "y") lids.push([side, w]); } else {
            const slope = (r1 - r0) / h; const run = Math.max(big, h) * 0.5 + w;
            const lo = -h / 2 + (open.has("-y") ? -run : w); const hi = h / 2 + (open.has("+y") ? run : -w);
            const along = Math.sqrt(1 + slope * slope) * w;
            const at = (y) => Math.max(1e-4, r0 + slope * (clamp(y, -h / 2, h / 2) + h / 2) - along);
            if (hi > lo) inner = frustum(at(lo), at(hi), lo, hi, 0);
            // (a straight wall past the mouth, so the opening keeps the wall's width)
            if (inner && Math.abs(slope) > 1e-6) inner = frustum(Math.max(1e-4, r0 + slope * (lo + h / 2) - along), Math.max(1e-4, r0 + slope * (hi + h / 2) - along), lo, hi, 0);
          }
        }
        break;
      }
      case "capsule": outer = limb(op.from, op.to, op.radius, op.radiusTo ?? op.radius); break;
      case "torus": outer = torus(op.radius, op.tube, op.arc || 360); break;
      case "tube": case "helix": {
        let path = op.path; let radius = op.radius; let closed = Boolean(op.closed); const smooth = op.smooth !== false;
        if (op.shape === "helix") {
          const steps = Math.max(12, Math.round(op.turns * 14)); path = []; radius = op.tube; closed = false;
          for (let i = 0; i <= steps; i += 1) { const a = (i / steps) * op.turns * Math.PI * 2; path.push([Math.cos(a) * op.radius, (i / steps - 0.5) * op.height, -Math.sin(a) * op.radius]); }
        }
        const line = op.shape === "helix" ? { P: path, R: path.map(() => [radius, radius]) } : pathSamples(path, radius, closed, smooth);
        const hollow = op.wall != null;
        const openStart = hollow && !closed && open.has("-y"); const openEnd = hollow && !closed && open.has("+y");
        const square = op.ends === "flat";
        outer = sweep(line, { closed, smooth, flat0: !closed && (square || openStart), flat1: !closed && (square || openEnd) });
        if (hollow) {
          const thin = Math.min(...line.R.map((r) => Math.min(r[0], r[1]))); const r = Math.max(...line.R.map((v) => Math.min(v[0], v[1])));
          const w = Math.min(wall || r * 0.2, Math.max(thin * 0.62, r * 0.3));
          inner = sweep(line, { closed, smooth, flat0: openStart || (square && !closed), flat1: openEnd || (square && !closed), shrink: w, grow0: openStart ? line.R[0][0] * 0.8 : 0, grow1: openEnd ? line.R[line.R.length - 1][0] * 0.8 : 0 });
          outer.size = Math.min(outer.size, w * 1.35);
        }
        outer.line = line;
        break;
      }
      case "extrude": case "gear": {
        const loops = op.shape === "gear" ? [gearOutline(op.teeth, op.radius)] : [op.outline, ...(op.holes || [])];
        if (op.shape === "gear" && op.bore) loops.push(Array.from({ length: 36 }, (_, i) => [Math.cos((i / 36) * Math.PI * 2) * op.bore, Math.sin((i / 36) * Math.PI * 2) * op.bore]));
        const d = op.shape === "gear" ? op.height : op.depth;
        outer = extrusion(loops, -d / 2, d / 2, Math.min(op.round || 0, d / 2));
        if (op.shape === "gear") outer.size = Math.min(((2 * op.radius) / op.teeth) * 1.5, d);
        if (op.wall != null) {
          const w = wall || outlineThickness(loops) * 0.2;
          // (top and bottom of an outline drawn facing you are its front and back)
          const back = open.has("-z") || open.has("-y"); const front = open.has("+z") || open.has("+y");
          inner = extrusion([loops[0]], -d / 2 + (back ? -d : w), d / 2 + (front ? d : -w), 0, -w);
        }
        break;
      }
      case "lathe": outer = turned(op.profile, op.ring, 0); if (op.round) outer = { ...outer, size: outer.size }; break;
      case "hull": outer = hullShape(op.points, op.round || 0); break;
      case "half": {
        const [nx, ny, nz] = op.normal;
        outer = { box: [-FAR, -FAR, -FAR, FAR, FAR, FAR], size: FAR, exact: true, lip: 1, infinite: true, fill(X, Y, Z, n, out) { for (let i = 0; i < n; i += 1) out[i] = -(X[i] * nx + Y[i] * ny + Z[i] * nz); } };
        break;
      }
      default: return null;
    }
    if (!outer) return null;
    if (op.wall != null && !inner) {
      const w = Math.min(wall || outer.size * 0.12, outer.size * 0.42);
      inner = offsetShape(outer, w);
      for (const side of open) lids.push([side, w]);
    }
    if (op.wall != null && op.shape !== "tube" && op.shape !== "helix") outer = { ...outer, size: Math.min(outer.size, (wall || outer.size * 0.12) * 1.35) };
    return { outer, inner, lids };
  }

  const WARP_AXIS = { extrude: "z", gear: "z" };
  const FOLDED = new Set(["ellipsoid", "box"]); // their scale goes into their size

  // ------------------------------------------------------------ compile
  const ADD = 0; const CUT = 1; const KEEP = 2; const PAINT = 3; const SHELL = 4;
  const BLEND = 1.3; // a blend radius to the width of the smooth minimum

  // One placed copy of a shape: local points through the inverse matrix.
  function placed(shape, matrix, factor, warp, bumps) {
    const inverse = invert(matrix);
    // How much a step in the solid's frame can stretch in the shape's.
    const stretch = Math.max(Math.hypot(inverse[0], inverse[4], inverse[8]), Math.hypot(inverse[1], inverse[5], inverse[9]), Math.hypot(inverse[2], inverse[6], inverse[10]));
    let local = shape.box;
    if (warp && !shape.infinite) local = warpedBox(local, warp);
    const box = shape.infinite ? shape.box.slice() : pad(moveBox(local, matrix), bumps ? bumps.amount : 0);
    const lip = Math.min(8, (shape.lip || 1) * stretch * factor * (warp ? warp.lip : 1) + (bumps ? (bumps.amount / bumps.size) * 3 : 0));
    const identity = matrix.every((v, i) => v === IDENTITY[i]) && !warp;
    const f = bumps ? 1 / bumps.size : 0; const seed = bumps ? (bumps.seed || 1) * 17.13 : 0;
    return {
      box, lip, exact: shape.exact && !warp && !bumps && Math.abs(stretch * factor - 1) < 1e-6, slack: bumps ? bumps.amount : 0, shape, matrix, inverse, factor, warp,
      fill(X, Y, Z, n, out, cx, cy, cz, cr) {
        if (identity) shape.fill(X, Y, Z, n, out, cx, cy, cz, cr);
        else {
          const m = inverse;
          const LX = pool.lx; const LY = pool.ly; const LZ = pool.lz;
          for (let i = 0; i < n; i += 1) {
            const x = X[i]; const y = Y[i]; const z = Z[i];
            LX[i] = m[0] * x + m[1] * y + m[2] * z + m[3];
            LY[i] = m[4] * x + m[5] * y + m[6] * z + m[7];
            LZ[i] = m[8] * x + m[9] * y + m[10] * z + m[11];
          }
          let ux = m[0] * cx + m[1] * cy + m[2] * cz + m[3]; let uy = m[4] * cx + m[5] * cy + m[6] * cz + m[7]; let uz = m[8] * cx + m[9] * cy + m[10] * cz + m[11];
          let r = cr * stretch;
          if (warp) {
            warp.inverse(LX, LY, LZ, n, LX, LY, LZ);
            // (the ball round the moved points, measured)
            const b = emptyBox(); for (let i = 0; i < n; i += 1) grow(b, LX[i], LY[i], LZ[i]);
            ux = (b[0] + b[3]) / 2; uy = (b[1] + b[4]) / 2; uz = (b[2] + b[5]) / 2; r = Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 2;
          }
          shape.fill(LX, LY, LZ, n, out, ux, uy, uz, r);
          if (factor !== 1) for (let i = 0; i < n; i += 1) out[i] *= factor;
        }
        if (bumps) for (let i = 0; i < n; i += 1) if (Math.abs(out[i]) < bumps.amount * 4 + cr) out[i] -= bumps.amount * bumpAt(X[i], Y[i], Z[i], f, seed);
      },
    };
  }

  const BATCH = 1024;
  const pool = {
    lx: new Float64Array(BATCH * 4), ly: new Float64Array(BATCH * 4), lz: new Float64Array(BATCH * 4),
    wx: new Float64Array(BATCH * 4), wy: new Float64Array(BATCH * 4), wz: new Float64Array(BATCH * 4),
    c: new Float64Array(BATCH * 4), c2: new Float64Array(BATCH * 4), prev: new Float64Array(BATCH * 4),
  };

  // The copies an op draws: matrices in the solid's frame, as written first.
  function copyMatrices(op) {
    const base = mul(translation(...(op.at || [0, 0, 0])), op.rotate ? euler(op.rotate) : IDENTITY);
    const list = [];
    const repeat = op.repeat;
    if (repeat?.radial) {
      const c = repeat.center || [0, 0, 0];
      const arc = (repeat.arc || 360) * DEG; const full = !repeat.arc;
      for (let i = 0; i < repeat.radial; i += 1) list.push(mul(mul(mul(translation(...c), turn(repeat.axis, (arc * i) / (full ? repeat.radial : Math.max(1, repeat.radial - 1)))), translation(-c[0], -c[1], -c[2])), base));
    } else if (repeat?.count) {
      for (let i = 0; i < repeat.count; i += 1) {
        const step = translation(repeat.offset[0] * i, repeat.offset[1] * i, repeat.offset[2] * i);
        const turned2 = repeat.rotate ? mul(translation(...(op.at || [0, 0, 0])), mul(euler(repeat.rotate.map((v) => v * i)), op.rotate ? euler(op.rotate) : IDENTITY)) : base;
        list.push(mul(step, turned2));
      }
    } else list.push(base);
    if (op.mirror) {
      for (const axis of op.mirror) {
        const flip = scaling(axis === "x" ? -1 : 1, axis === "y" ? -1 : 1, axis === "z" ? -1 : 1);
        for (const m of list.slice()) list.push(mul(flip, m));
      }
    }
    return list;
  }

  // sheets: what a cut must leave standing, and where (see thinSheets).
  function compile(part, { minWall = 0, minBlend = 0, sheets = [] } = {}) {
    const ops = part.ops || [];
    const steps = [];
    const codes = []; // what a piece of skin belongs to: {region, color, kind, op}
    const bodies = new Map(); // region key → its own shapes, for motion and centres
    const notes = [];
    const ownerOf = (def) => { codes.push(def); return codes.length - 1; };
    ownerOf({ region: null, name: null, color: null, kind: "body" });
    let bounds = null; let kMax = 0; let slack = 0; let lip = 1; let feature = Infinity;
    const lumens = [];
    const partBlend = part.blend === "auto" ? "auto" : Number(part.blend) || 0;
    const firstCut = ops.findIndex((op) => op.op === "cut");
    let plan = ops;
    if (part.shell) { const at = firstCut < 0 ? ops.length : firstCut; plan = [...ops.slice(0, at), { op: "shell", wall: part.shell, inside: part.inside, color: part.inside }, ...ops.slice(at)]; }
    const openLid = (side, w, box, code) => {
      // A lid taken off: everything past a plane just inside the top of the box.
      const a = { x: 0, y: 1, z: 2 }[side[1]]; const sign = side[0] === "-" ? -1 : 1;
      const at = sign > 0 ? box[a + 3] - w : box[a] + w;
      const shape = { box: [-FAR, -FAR, -FAR, FAR, FAR, FAR], size: FAR, exact: true, lip: 1, infinite: true, fill(X, Y, Z, n, out) { const P = a === 0 ? X : a === 1 ? Y : Z; for (let i = 0; i < n; i += 1) out[i] = sign * (at - P[i]); } };
      steps.push({ kind: CUT, shapes: [placed(shape, IDENTITY, 1, null, null)], k: 0, code, plain: true, section: false, slot: -1 });
    };
    for (const op of plan) {
      const key = Spec.regionKey(op.name);
      if (op.op === "shell") {
        if (!bounds) continue;
        const w = Math.max(minWall, op.wall);
        const code = ownerOf({ region: key || null, name: op.name || null, color: op.color || op.inside || null, kind: "inside", op });
        steps.push({ kind: SHELL, shapes: [], wall: w, code, plain: false, k: 0, slot: -1 });
        feature = Math.min(feature, w * 1.35);
        for (const side of op.open || []) { const b = bounds.slice(); openLid(side, w, b, code); const a = { x: 0, y: 1, z: 2 }[side[1]]; if (side[0] === "-") bounds[a] += w; else bounds[a + 3] -= w; }
        continue;
      }
      const scale = op.scale || [1, 1, 1];
      const folded = FOLDED.has(op.shape);
      const made = shapesOf(op, minWall / Math.max(1e-6, folded ? 1 : Math.min(...scale)), folded ? scale : [1, 1, 1]);
      if (!made) { notes.push(`a ${op.shape} could not be built from these values`); continue; }
      const { outer, inner, lids } = made;
      const factor = folded ? 1 : Math.min(...scale);
      const natural = WARP_AXIS[op.shape] || "y";
      const tail = mul(op.axis ? axisMap(op.axis, natural) || IDENTITY : IDENTITY, IDENTITY);
      const spread = mul(folded ? IDENTITY : scaling(...scale), tail);
      const warp = outer.infinite ? null : warpOf(op, op.warpAxis || natural, outer.box);
      const size = Math.max(outer.box[3] - outer.box[0], outer.box[4] - outer.box[1], outer.box[5] - outer.box[2]);
      const bumps = op.bumps && !outer.infinite ? { amount: op.bumps.amount, size: op.bumps.size || size * factor * 0.22, seed: op.bumps.seed } : null;
      const thick = outer.size * factor;
      // Blend: the op's own, else the part's; never so wide that a thin vessel drowns in it.
      let blend = op.blend ?? partBlend;
      const auto = blend === "auto" ? 0.09 * (bounds ? Math.max(bounds[3] - bounds[0], bounds[4] - bounds[1], bounds[5] - bounds[2]) : size) : 0;
      blend = blend === "auto" ? auto : Number(blend) || 0;
      const own = op.blend != null && op.blend !== "auto";
      const girth = op.wall != null && made.outer.line ? 2 * Math.max(...made.outer.line.R.map((r) => Math.min(r[0], r[1]))) * factor : op.wall != null ? Math.min(outer.box[3] - outer.box[0], outer.box[4] - outer.box[1], outer.box[5] - outer.box[2]) * factor : thick;
      if (op.op === "add") blend = Math.min(blend, girth * (own ? 0.9 : 0.5));
      else if (op.op === "cut" && !own) blend = op.section ? 0 : Math.min(blend * 0.35, girth * 0.2);
      else blend = outer.infinite ? blend : Math.min(blend, girth * 0.6);
      if (blend < minBlend) blend = 0;
      const k = blend * BLEND;
      const kind = op.op === "add" ? ADD : op.op === "cut" ? CUT : op.op === "keep" ? KEEP : PAINT;
      const matrices = copyMatrices(op);
      const group = [];
      matrices.forEach((matrix, copy) => {
        const name = Spec.nameOfCopy(op, copy);
        const region = Spec.regionKey(name) || null;
        const color = op.colors?.[copy] || op.color || null;
        const full = mul(matrix, spread);
        const shape = placed(outer, full, factor, warp, bumps);
        lip = Math.max(lip, shape.lip); slack = Math.max(slack, shape.slack);
        const tell = { region, name, color, flesh: kind === ADD && !made.inner ? op.inside || null : null, kind: kind === CUT ? "cavity" : "skin", op };
        const code = region || color || op.section || tell.flesh ? ownerOf(tell) : 0;
        if (region && !outer.infinite) {
          if (!bodies.has(region)) bodies.set(region, []);
          bodies.get(region).push({ shape, op, kind, line: outer.line ? outer.line.P.map((p) => apply(full, ...(warp ? warp.forward(p) : p))) : null, radii: outer.line ? outer.line.R.map((r) => Math.min(r[0], r[1]) * factor) : null, middle: apply(full, ...(warp ? warp.forward(middleOf(outer)) : middleOf(outer))) });
        }
        if (kind === KEEP) { group.push({ shape, code }); return; }
        const step = { kind, shapes: [shape], k: kind === PAINT ? 0 : k, code, plain: code === 0 || (op.section && !region && !color), section: Boolean(op.section), slot: -1, relumen: null, op, sheet: kind === CUT ? sheets.find((item) => item.op === ops.indexOf(op)) || null : null };
        if (kind === PAINT) { if (code) { steps.push(step); feature = Math.min(feature, Math.max(thick * 0.5, 0)); } return; }
        steps.push(step);
        if (kind === ADD) {
          if (code === 0) step.code = 0;
          if (!outer.infinite) bounds = bounds ? joinBox(bounds, pad(shape.box, k / 4)) : shape.box.slice();
          feature = Math.min(feature, thick);
          // Hollows opened before this one stay open through it.
          const through = lumens.filter((item) => inner && hasRoom(meetBox(item.box, pad(shape.box, k))));
          if (through.length) step.relumen = through.map((item) => item.slot);
          if (inner) {
            const slot = lumens.length;
            const hole = placed(inner, full, factor, warp, null);
            lip = Math.max(lip, hole.lip);
            const inside = ownerOf({ region, name, color: op.inside || null, kind: "inside", host: code, op });
            steps.push({ kind: CUT, shapes: [hole], k: 0, code: inside, plain: false, section: false, slot, relumen: null, op, sheet: sheets.find((item) => item.op === ops.indexOf(op)) || null });
            lumens.push({ slot, box: hole.box, code: inside });
            for (const [side, w] of lids) openLid(side, w * 1.2 * factor, shape.box, 0);
          }
        } else feature = Math.min(feature, thick * 1.2);
        kMax = Math.max(kMax, k);
      });
      if (kind === KEEP && group.length) {
        steps.push({ kind: KEEP, shapes: group.map((item) => item.shape), k, code: group[0].code, plain: group[0].code === 0, section: false, slot: -1 });
        kMax = Math.max(kMax, k);
        if (bounds && !outer.infinite) { let b = null; for (const item of group) b = b ? joinBox(b, item.shape.box) : item.shape.box; const met = meetBox(bounds, pad(b, 1e-6)); if (hasRoom(met)) bounds = met; }
      }
    }
    const field = { steps, codes, bodies, notes, bounds, rest: bounds, kMax, slack, lip, feature, lumens, lumenCodes: lumens.map((item) => item.code), warp: null, bumps: null, part };
    if (bounds) {
      const warp = warpOf(part, part.axis || "y", bounds);
      const span = Math.max(bounds[3] - bounds[0], bounds[4] - bounds[1], bounds[5] - bounds[2]);
      if (warp) { field.warp = warp; field.bounds = warpedBox(bounds, warp); }
      if (part.bumps) { field.bumps = { amount: part.bumps.amount, f: 1 / (part.bumps.size || span * 0.14), seed: (part.bumps.seed || 1) * 17.13 }; field.slack += part.bumps.amount; field.bounds = pad(field.bounds, part.bumps.amount); }
    }
    return field;
  }
  function middleOf(shape) {
    if (shape.line) { const list = shape.line.P; return list[Math.floor((list.length - 1) / 2)]; }
    const b = shape.box;
    return [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2];
  }

  // ------------------------------------------------------------ evaluating
  // Distances (and, with who, the owner codes) at n points. (cx, cy, cz, cr):
  // a ball that holds them. tape: the steps to run (a block's own short list).
  const slots = [];
  function slotArray(i) { if (!slots[i]) slots[i] = new Float64Array(BATCH * 4); return slots[i]; }
  function evaluate(field, tape, X, Y, Z, n, D, who = null, cx = 0, cy = 0, cz = 0, cr = Infinity) {
    let PX = X; let PY = Y; let PZ = Z;
    if (field.warp) {
      PX = pool.wx; PY = pool.wy; PZ = pool.wz;
      field.warp.inverse(X, Y, Z, n, PX, PY, PZ);
      const b = emptyBox(); for (let i = 0; i < n; i += 1) grow(b, PX[i], PY[i], PZ[i]);
      cx = (b[0] + b[3]) / 2; cy = (b[1] + b[4]) / 2; cz = (b[2] + b[5]) / 2; cr = Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 2 + 1e-9;
    } else if (cr === Infinity) {
      const b = emptyBox(); for (let i = 0; i < n; i += 1) grow(b, X[i], Y[i], Z[i]);
      cx = (b[0] + b[3]) / 2; cy = (b[1] + b[4]) / 2; cz = (b[2] + b[5]) / 2; cr = Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 2 + 1e-9;
    }
    for (let i = 0; i < n; i += 1) D[i] = FAR;
    const own = who ? who.own : null; const mat = who ? who.mat : null; const sec = who ? who.sec : null;
    if (who) for (let i = 0; i < n; i += 1) { own[i] = 0; mat[i] = 0; sec[i] = 0; }
    const ready = who ? who.ready : readySlots; ready.length = 0;
    for (const step of tape) {
      const { kind, k, code } = step;
      if (kind === SHELL) {
        const w = step.wall;
        for (let i = 0; i < n; i += 1) { const a = D[i]; const v = -(a + w); if (v > a) { D[i] = v; if (who) own[i] = code; } }
        continue;
      }
      const C = step.slot >= 0 ? slotArray(step.slot) : pool.c;
      step.shapes[0].fill(PX, PY, PZ, n, C, cx, cy, cz, cr);
      for (let s = 1; s < step.shapes.length; s += 1) { const E = pool.c2; step.shapes[s].fill(PX, PY, PZ, n, E, cx, cy, cz, cr); for (let i = 0; i < n; i += 1) if (E[i] < C[i]) C[i] = E[i]; }
      if (step.slot >= 0) ready[step.slot] = true;
      if (kind === ADD) {
        const through = step.relumen ? step.relumen.filter((slot) => ready[slot]) : null;
        if (through && through.length) {
          for (let i = 0; i < n; i += 1) {
            const a = D[i]; const c = C[i];
            const h = k - Math.abs(a - c); let v = (a < c ? a : c) - (h > 0 ? (h * h) / (4 * k) : 0);
            let holed = -1;
            for (const slot of through) { const e = -slots[slot][i]; if (e > v) { v = e; holed = slot; } }
            if (who && c < 0 && v >= a) mat[i] = code;
            if (v < a) { D[i] = v; if (who) { if (holed >= 0) own[i] = field.lumenCodes[holed]; else if (c < a) { own[i] = code; mat[i] = code; sec[i] = 0; } else if (c < 0) mat[i] = code; } }
          }
        } else {
          for (let i = 0; i < n; i += 1) {
            const a = D[i]; const c = C[i];
            const h = k - Math.abs(a - c);
            // (the skin is the nearest one's; the matter inside is the last one's that fills it: an
            // ore body put into rock shows in a cut though the rock was there first)
            if (who) { if (c < a) { own[i] = code; mat[i] = code; sec[i] = 0; } else if (c < 0) mat[i] = code; }
            D[i] = (a < c ? a : c) - (h > 0 ? (h * h) / (4 * k) : 0);
          }
        }
      } else if (kind === CUT) {
        if (gaps.on && step.op && !step.section && !step.shapes[0].infinite) for (let i = 0; i < n; i += 1) { const t = C[i] - D[i]; if (t > 0 && t < gaps.under && Math.abs(D[i]) < gaps.near) gaps.hit[i] = 1; }
        // t: what the cut leaves between itself and the skin beside it. Where
        // it breaks through (t < 0) the opening stays as it is.
        if (step.sheet) leave(step.sheet, D, C, PX, PY, PZ, n);
        for (let i = 0; i < n; i += 1) {
          const a = D[i]; const v = -C[i];
          const h = k - Math.abs(a - v);
          if (who && v > a) { own[i] = step.plain ? mat[i] : code; sec[i] = step.section ? 1 : 0; }
          D[i] = (a > v ? a : v) + (h > 0 ? (h * h) / (4 * k) : 0);
        }
      } else if (kind === KEEP) {
        for (let i = 0; i < n; i += 1) {
          const a = D[i]; const v = C[i];
          const h = k - Math.abs(a - v);
          if (who && v > a) { own[i] = step.plain ? mat[i] : code; sec[i] = 0; }
          D[i] = (a > v ? a : v) + (h > 0 ? (h * h) / (4 * k) : 0);
        }
      } else if (who) {
        // Paint goes all the way in: a cut through a painted band shows the band
        // (strata, a coat under the skin). A section face with a colour of its own keeps it.
        for (let i = 0; i < n; i += 1) if (C[i] < 0) { if (!sec[i] || own[i] === mat[i]) own[i] = code; mat[i] = code; }
      }
    }
    if (field.bumps) { const { amount, f, seed } = field.bumps; for (let i = 0; i < n; i += 1) if (Math.abs(D[i]) < amount * 4 + cr) D[i] -= amount * bumpAt(PX[i], PY[i], PZ[i], f, seed); }
  }
  const readySlots = [];
  // Asked for by thinSheets: the points where a cut passes close by the skin.
  const gaps = { on: false, under: 0, near: 0, hit: new Uint8Array(32) };
  // A cut that runs along just inside the skin leaves `least` standing, round
  // the spots where it was found to (elsewhere its rims would grow a lip).
  function leave({ least, spots, reach }, D, C, X, Y, Z, n) {
    for (let i = 0; i < n; i += 1) {
      const t = C[i] - D[i];
      if (!(t > 0 && t < least)) continue;
      let near = Infinity;
      for (let s = 0; s < spots.length; s += 3) { const d = (X[i] - spots[s]) ** 2 + (Y[i] - spots[s + 1]) ** 2 + (Z[i] - spots[s + 2]) ** 2; if (d < near) near = d; }
      const share = Math.min(1, 2 - (2 * Math.sqrt(near)) / reach);
      if (share > 0) C[i] += (least - t) * share * Math.min(1, t / (least * 0.06));
    }
  }

  // The steps that can matter within r of a point (in the solid's frame).
  // A step too far away to touch the skin there, its blends included, is left
  // out; the sign and the place of the surface stay exactly the same.
  const oneX = new Float64Array(1); const oneY = new Float64Array(1); const oneZ = new Float64Array(1); const oneC = new Float64Array(1);
  function prune(field, tape, x, y, z, r) {
    let px = x; let py = y; let pz = z; let pr = r;
    if (field.warp) { oneX[0] = x; oneY[0] = y; oneZ[0] = z; field.warp.inverse(oneX, oneY, oneZ, 1, oneX, oneY, oneZ); px = oneX[0]; py = oneY[0]; pz = oneZ[0]; pr = r * field.warp.lip; }
    const out = [];
    const room = field.kMax + field.slack;
    for (const step of tape) {
      if (step.kind === SHELL) { out.push(step); continue; }
      const margin = step.k + room;
      if (step.kind === KEEP) {
        // Nothing to clip where the whole block lies well inside.
        let inside = false;
        for (const shape of step.shapes) { if (!shape.exact) continue; oneX[0] = px; oneY[0] = py; oneZ[0] = pz; shape.fill(oneX, oneY, oneZ, 1, oneC, px, py, pz, 0); if (oneC[0] < -(pr + margin)) { inside = true; break; } }
        if (!inside) out.push(step);
        continue;
      }
      const shape = step.shapes[0];
      if (boxDistance(shape.box, px, py, pz) > pr + margin) continue;
      if (shape.exact) { oneX[0] = px; oneY[0] = py; oneZ[0] = pz; shape.fill(oneX, oneY, oneZ, 1, oneC, px, py, pz, 0); if (oneC[0] > pr + margin) continue; }
      out.push(step);
    }
    return out;
  }

  // ------------------------------------------------------------ cell tables
  // Corner c of a cell sits at (c & 1, c >> 1 & 1, c >> 2 & 1). Edge e: axis
  // e >> 2, and its place among the four edges along that axis e & 3.
  const EDGE_A = new Uint8Array(12); const EDGE_B = new Uint8Array(12);
  for (let axis = 0; axis < 3; axis += 1) for (let j = 0; j < 4; j += 1) {
    const u = (axis + 1) % 3; const v = (axis + 2) % 3;
    const a = ((j & 1) << u) | ((j >> 1) << v);
    EDGE_A[axis * 4 + j] = a; EDGE_B[axis * 4 + j] = a | (1 << axis);
  }
  // For every sign pattern: which of the cell's surface sheets an edge is on.
  // On a face with two separate inside corners each keeps its own sheet (the
  // same rule on both sides of the face, so neighbours always agree).
  const SHEETS = new Int8Array(256 * 12).fill(-1); const SHEET_COUNT = new Uint8Array(256);
  (() => {
    const edgeOf = (a, b) => { for (let e = 0; e < 12; e += 1) if ((EDGE_A[e] === a && EDGE_B[e] === b) || (EDGE_A[e] === b && EDGE_B[e] === a)) return e; return -1; };
    const faces = [];
    for (let axis = 0; axis < 3; axis += 1) for (let side = 0; side < 2; side += 1) {
      const u = (axis + 1) % 3; const v = (axis + 2) % 3; const base = side << axis;
      faces.push([base, base | (1 << u), base | (1 << u) | (1 << v), base | (1 << v)]);
    }
    for (let mask = 1; mask < 255; mask += 1) {
      const up = Array.from({ length: 12 }, (_, i) => i);
      const find = (i) => { while (up[i] !== i) i = up[i]; return i; };
      const cut = (e) => ((mask >> EDGE_A[e]) & 1) !== ((mask >> EDGE_B[e]) & 1);
      for (const face of faces) {
        const edges = face.map((c, i) => edgeOf(c, face[(i + 1) % 4]));
        const on = edges.filter(cut);
        if (on.length === 2) up[find(on[0])] = find(on[1]);
        else if (on.length === 4) for (let i = 0; i < 4; i += 1) if ((mask >> face[i]) & 1) up[find(edges[i])] = find(edges[(i + 3) % 4]);
      }
      const ids = new Map();
      for (let e = 0; e < 12; e += 1) if (cut(e)) { const r = find(e); if (!ids.has(r)) ids.set(r, ids.size); SHEETS[mask * 12 + e] = ids.get(r); }
      SHEET_COUNT[mask] = ids.size;
    }
  })();

  // ------------------------------------------------------------ the corner solve
  // The point nearest to the mass point that lies on all the planes of a
  // cell's crossings (least squares, small directions dropped), kept in its cell.
  const V = new Float64Array(9);
  function eigen3(a00, a01, a02, a11, a12, a22, w) {
    // Jacobi turns of a symmetric 3 x 3; w: the values, V: the vectors (columns).
    V[0] = 1; V[1] = 0; V[2] = 0; V[3] = 0; V[4] = 1; V[5] = 0; V[6] = 0; V[7] = 0; V[8] = 1;
    const A = [a00, a01, a02, a01, a11, a12, a02, a12, a22];
    for (let sweepNo = 0; sweepNo < 8; sweepNo += 1) {
      const off = Math.abs(A[1]) + Math.abs(A[2]) + Math.abs(A[5]);
      if (off < 1e-12) break;
      for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
        const apq = A[p * 3 + q];
        if (Math.abs(apq) < 1e-14) continue;
        const theta = (A[q * 3 + q] - A[p * 3 + p]) / (2 * apq);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1); const s = t * c;
        for (let i = 0; i < 3; i += 1) { const x = A[i * 3 + p]; const y = A[i * 3 + q]; A[i * 3 + p] = c * x - s * y; A[i * 3 + q] = s * x + c * y; }
        for (let i = 0; i < 3; i += 1) { const x = A[p * 3 + i]; const y = A[q * 3 + i]; A[p * 3 + i] = c * x - s * y; A[q * 3 + i] = s * x + c * y; }
        for (let i = 0; i < 3; i += 1) { const x = V[i * 3 + p]; const y = V[i * 3 + q]; V[i * 3 + p] = c * x - s * y; V[i * 3 + q] = s * x + c * y; }
      }
    }
    w[0] = A[0]; w[1] = A[4]; w[2] = A[8];
  }

  // ------------------------------------------------------------ meshing
  // How fine: from the skin's area (so a thin figure is not drawn coarser than
  // a fat one), the thinnest thing in it, and a ceiling on the work.
  function plan(field, detail) {
    const b = field.bounds;
    const span = Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]);
    const c = span / 22; const r = (c * Math.sqrt(3)) / 2;
    const n = [0, 1, 2].map((i) => Math.max(1, Math.ceil((b[i + 3] - b[i]) / c)));
    const X = new Float64Array(n[0]); const Y = new Float64Array(n[0]); const Z = new Float64Array(n[0]); const D = new Float64Array(n[0]);
    const tight = emptyBox(); let cells = 0; const near = [];
    const reach = r * field.lip * 1.15 + field.slack;
    for (let k = 0; k < n[2]; k += 1) for (let j = 0; j < n[1]; j += 1) {
      for (let i = 0; i < n[0]; i += 1) { X[i] = b[0] + (i + 0.5) * c; Y[i] = b[1] + (j + 0.5) * c; Z[i] = b[2] + (k + 0.5) * c; }
      evaluate(field, field.steps, X, Y, Z, n[0], D);
      for (let i = 0; i < n[0]; i += 1) {
        if (Math.abs(D[i]) < c * 0.5) { cells += 1; near.push([X[i], Y[i], Z[i]]); }
        if (D[i] < reach) grow(tight, X[i], Y[i], Z[i], c / 2);
      }
    }
    if (!cells && !(tight[3] > tight[0])) return null;
    const box = meetBox(tight, b);
    const long = Math.max(box[3] - box[0], box[4] - box[1], box[5] - box[2]);
    const area = Math.max(cells, 60) * c * c;
    const target = 21000 * detail * detail;
    let h = Math.sqrt(area / target);
    h = Math.min(h, long / (70 * Math.min(1, detail)));
    if (Number.isFinite(field.feature)) h = Math.min(h, Math.max(field.feature / 3.1, Math.sqrt(area / (target * 1.7))));
    h = Math.max(h, long / 260);
    const volume = (box[3] - box[0]) * (box[4] - box[1]) * (box[5] - box[2]);
    h = Math.max(h, Math.cbrt(volume / 3.4e6));
    return { h, box, near, c };
  }

  // Sheets that no step gave as a wall, thinner than the cells can hold (one
  // body cut out of another just inside it tore there, and so did a vessel's
  // hollow running close under the skin of the body it enters): measured on the field
  // itself, from the skin straight in to the skin behind it. A wedge's edge is
  // no sheet: there the two skins do not face each other. Returns the cuts
  // that leave them: { op: its place in part.ops, least, spots: where, reach }.
  function thinSheets(field, { h, near, c }) {
    const cuts = field.steps.filter((step) => step.kind === CUT && step.op && !step.section && !step.shapes[0].infinite);
    if (!cuts.length) return [];
    const reach = h * 1.5; const STEPS = 10; const e = h * 0.05; let tape = field.steps;
    const X = new Float64Array(16); const Y = X.slice(); const Z = X.slice(); const D = X.slice();
    const slope = (p) => {
      for (let i = 0; i < 7; i += 1) { X[i] = p[0] + (i === 1 ? e : i === 2 ? -e : 0); Y[i] = p[1] + (i === 3 ? e : i === 4 ? -e : 0); Z[i] = p[2] + (i === 5 ? e : i === 6 ? -e : 0); }
      evaluate(field, tape, X, Y, Z, 7, D);
      const g = [D[1] - D[2], D[3] - D[4], D[5] - D[6]]; const l = Math.hypot(...g) || 1;
      return { d: D[0], n: [g[0] / l, g[1] / l, g[2] / l] };
    };
    // Spots by the cut that leaves them.
    const look = (points) => {
      const found = new Map();
      for (let p of points) {
        tape = prune(field, field.steps, p[0], p[1], p[2], c + reach);
        let at = slope(p);
        for (let turn = 0; turn < 4 && Math.abs(at.d) > e; turn += 1) { p = [p[0] - at.n[0] * at.d, p[1] - at.n[1] * at.d, p[2] - at.n[2] * at.d]; at = slope(p); }
        if (Math.abs(at.d) > h * 0.2) continue;
        for (let k = 0; k < STEPS; k += 1) { const t = h * 0.1 + (reach * (k + 1)) / STEPS; X[k] = p[0] - at.n[0] * t; Y[k] = p[1] - at.n[1] * t; Z[k] = p[2] - at.n[2] * t; }
        evaluate(field, tape, X, Y, Z, STEPS, D);
        let k = 0; while (k < STEPS && D[k] < 0) k += 1;
        if (k === STEPS) continue;
        const t = h * 0.1 + (reach * (k + 0.5)) / STEPS;
        const q = [p[0] - at.n[0] * t, p[1] - at.n[1] * t, p[2] - at.n[2] * t];
        const back = slope(q).n;
        if (back[0] * at.n[0] + back[1] * at.n[1] + back[2] * at.n[2] > -0.9) continue;
        // Whose skin is it, on either side?
        [p, q].forEach((v, i) => { X[i] = v[0]; Y[i] = v[1]; Z[i] = v[2]; });
        for (const step of cuts) {
          step.shapes[0].fill(X, Y, Z, 2, D, p[0], p[1], p[2], reach);
          if (Math.min(Math.abs(D[0]), Math.abs(D[1])) < h * 0.3) { if (!found.has(step.op)) found.set(step.op, []); found.get(step.op).push(...p); }
        }
      }
      return found;
    };
    // Looked for closely (a vessel's hollow may graze the skin on a patch of a
    // few cells), but only where a cut passes near the skin.
    const spots = [];
    gaps.on = true; gaps.under = h * 1.6; gaps.near = c * 0.34;
    for (const [x, y, z] of near) {
      tape = prune(field, field.steps, x, y, z, c);
      if (!tape.some((step) => cuts.includes(step))) continue;
      for (let n = 0; n < 27; n += 9) {
        for (let i = 0; i < 9; i += 1) { X[i] = x + ((i % 3) - 1) * (c / 3); Y[i] = y + (((i / 3) | 0) - 1) * (c / 3); Z[i] = z + (n / 9 - 1) * (c / 3); gaps.hit[i] = 0; }
        evaluate(field, tape, X, Y, Z, 9, D);
        for (let i = 0; i < 9; i += 1) if (gaps.hit[i] && Math.abs(D[i]) < gaps.near) spots.push([X[i], Y[i], Z[i]]);
      }
    }
    gaps.on = false;
    if (!spots.length) return [];
    const stride = Math.max(1, Math.floor(spots.length / 1500));
    const out = [];
    for (const [op, all] of look(stride > 1 ? spots.filter((_, i) => i % stride === 0) : spots)) {
      // (one spot to each little box: they are gone through for every point)
      const kept = new Map(); const size = c * 0.6;
      for (let i = 0; i < all.length; i += 3) { const key = `${Math.round(all[i] / size)},${Math.round(all[i + 1] / size)},${Math.round(all[i + 2] / size)}`; if (!kept.has(key)) kept.set(key, [all[i], all[i + 1], all[i + 2]]); }
      out.push({ op: (field.part.ops || []).indexOf(op), least: h * 1.7, reach: c * 2, spots: [...kept.values()].flat() });
    }
    return out.filter((item) => item.op >= 0);
  }

  const LEAF = 8;
  function mesh(field, { detail = 1, h = null, box = null } = {}) {
    const started = now();
    if (!h) { const p = plan(field, detail); if (!p) return null; h = p.h; box = p.box; }
    // Cells in whole blocks, with room round the figure. The origin sits off the
    // round numbers people model with, so flat faces do not lie on cell corners.
    const org = [box[0] - h * 1.637, box[1] - h * 1.571, box[2] - h * 1.713];
    const leaf = [0, 1, 2].map((i) => Math.ceil(((box[i + 3] - org[i]) / h + 1.5) / LEAF));
    const [nx, ny, nz] = leaf.map((v) => v * LEAF);
    const sx = nx + 1; const sxy = sx * (ny + 1);
    const G = new Float32Array(sxy * (nz + 1)).fill(NaN);
    const total = leaf[0] * leaf[1] * leaf[2];
    const tapes = new Array(total).fill(null);
    const active = [];
    const X = new Float64Array(BATCH * 4); const Y = new Float64Array(BATCH * 4); const Z = new Float64Array(BATCH * 4); const D = new Float64Array(BATCH * 4);
    const lipRoom = field.lip * 1.12;

    // Distances at a block's 9 x 9 x 9 corners.
    const R8 = (LEAF * h * Math.sqrt(3)) / 2;
    const need = new Uint8Array(729); const eighth = new Float64Array(8);
    function fillLeaf(li, lj, lk, tape) {
      const id = li + leaf[0] * (lj + leaf[1] * lk);
      tapes[id] = tape; active.push(id);
      const i0 = li * LEAF; const j0 = lj * LEAF; const k0 = lk * LEAF;
      const cx = org[0] + (i0 + 4) * h; const cy = org[1] + (j0 + 4) * h; const cz = org[2] + (k0 + 4) * h;
      // An eighth the skin cannot reach takes its middle's distance throughout.
      for (let c = 0; c < 8; c += 1) { X[c] = cx + (c & 1 ? 2 : -2) * h; Y[c] = cy + (c & 2 ? 2 : -2) * h; Z[c] = cz + (c & 4 ? 2 : -2) * h; }
      evaluate(field, tape, X, Y, Z, 8, D, null, cx, cy, cz, R8 * 0.5);
      need.fill(0);
      for (let c = 0; c < 8; c += 1) {
        eighth[c] = D[c];
        if (Math.abs(D[c]) > R8 * 0.5 * lipRoom * 1.08 + field.slack) continue;
        const a = c & 1 ? 4 : 0; const b = c & 2 ? 4 : 0; const d = c & 4 ? 4 : 0;
        for (let k = d; k <= d + 4; k += 1) for (let j = b; j <= b + 4; j += 1) { const o = a + 9 * j + 81 * k; need[o] = 1; need[o + 1] = 1; need[o + 2] = 1; need[o + 3] = 1; need[o + 4] = 1; }
      }
      let n = 0; let o = 0;
      for (let k = k0; k <= k0 + LEAF; k += 1) for (let j = j0; j <= j0 + LEAF; j += 1) {
        let at = i0 + sx * j + sxy * k;
        // (a corner another block has already read keeps that value: one sign for all of them)
        for (let i = i0; i <= i0 + LEAF; i += 1, at += 1, o += 1) if (need[o] && !(G[at] === G[at])) { X[n] = org[0] + i * h; Y[n] = org[1] + j * h; Z[n] = org[2] + k * h; n += 1; }
      }
      if (n) evaluate(field, tape, X, Y, Z, n, D, null, cx, cy, cz, R8);
      n = 0; o = 0;
      for (let k = k0; k <= k0 + LEAF; k += 1) for (let j = j0; j <= j0 + LEAF; j += 1) {
        let at = i0 + sx * j + sxy * k;
        for (let i = i0; i <= i0 + LEAF; i += 1, at += 1, o += 1) {
          if (G[at] === G[at]) continue;
          let v = need[o] ? D[n++] : eighth[(i - i0 > 4 ? 1 : 0) | (j - j0 > 4 ? 2 : 0) | (k - k0 > 4 ? 4 : 0)];
          if (!(v === v)) v = FAR;
          if (i === 0 || j === 0 || k === 0 || i === nx || j === ny || k === nz) v = v > 0 ? v : 1e-6; // nothing is cut off open at the edge
          G[at] = v;
        }
      }
    }
    // Halve the space: skip what the skin cannot reach, shorten the op list on the way.
    function descend(i, j, k, size, tape) {
      const x = org[0] + (i + size / 2) * LEAF * h; const y = org[1] + (j + size / 2) * LEAF * h; const z = org[2] + (k + size / 2) * LEAF * h;
      const r = (size * LEAF * h * Math.sqrt(3)) / 2;
      const short = prune(field, tape, x, y, z, r);
      if (!short.length) return;
      X[0] = x; Y[0] = y; Z[0] = z;
      evaluate(field, short, X, Y, Z, 1, D, null, x, y, z, 1e-9);
      if (Math.abs(D[0]) > r * lipRoom + field.slack) return;
      if (size === 1) { fillLeaf(i, j, k, short); return; }
      const half = size / 2;
      for (let c = 0; c < 8; c += 1) {
        const a = i + (c & 1 ? half : 0); const b = j + (c & 2 ? half : 0); const d = k + (c & 4 ? half : 0);
        if (a < leaf[0] && b < leaf[1] && d < leaf[2]) descend(a, b, d, half, short);
      }
    }
    const top = 1 << Math.ceil(Math.log2(Math.max(...leaf, 1)));
    descend(0, 0, 0, top, field.steps);
    // Follow the skin out of every block: a neighbour it enters is opened too,
    // so a rough distance (a squashed shape) can never leave a hole.
    for (let a = 0; a < active.length; a += 1) {
      const id = active[a]; const li = id % leaf[0]; const lj = Math.floor(id / leaf[0]) % leaf[1]; const lk = Math.floor(id / (leaf[0] * leaf[1]));
      for (let f = 0; f < 6; f += 1) {
        const axis = f >> 1; const up = f & 1;
        const n = [li, lj, lk]; n[axis] += up ? 1 : -1;
        if (n[axis] < 0 || n[axis] >= leaf[axis]) continue;
        const other = n[0] + leaf[0] * (n[1] + leaf[1] * n[2]);
        if (tapes[other]) continue;
        const start = li * LEAF + sx * lj * LEAF + sxy * lk * LEAF + (up ? LEAF * (axis === 0 ? 1 : axis === 1 ? sx : sxy) : 0);
        const du = axis === 0 ? sx : 1; const dv = axis === 2 ? sx : sxy;
        const sign = G[start] < 0; let mixed = false;
        for (let v = 0; v <= LEAF && !mixed; v += 1) for (let u = 0; u <= LEAF; u += 1) if ((G[start + u * du + v * dv] < 0) !== sign) { mixed = true; break; }
        if (mixed) fillLeaf(n[0], n[1], n[2], prune(field, field.steps, org[0] + (n[0] + 0.5) * LEAF * h, org[1] + (n[1] + 0.5) * LEAF * h, org[2] + (n[2] + 0.5) * LEAF * h, R8 * 1.5));
      }
    }
    const tGrid = now();

    // ---- cells and their vertices (one per sheet), block by block
    const cxy = nx * ny;
    const cellVertex = new Int32Array(cxy * nz); const cellMask = new Uint8Array(cxy * nz);
    const leafStart = new Int32Array(active.length + 1);
    let vertexCount = 0; let edgeCount = 0;
    active.forEach((id, a) => {
      leafStart[a] = vertexCount;
      const li = (id % leaf[0]) * LEAF; const lj = (Math.floor(id / leaf[0]) % leaf[1]) * LEAF; const lk = Math.floor(id / (leaf[0] * leaf[1])) * LEAF;
      for (let k = lk; k < lk + LEAF; k += 1) for (let j = lj; j < lj + LEAF; j += 1) {
        let g = li + sx * j + sxy * k; let cell = li + nx * j + cxy * k;
        for (let i = li; i < li + LEAF; i += 1, g += 1, cell += 1) {
          const mask = (G[g] < 0 ? 1 : 0) | (G[g + 1] < 0 ? 2 : 0) | (G[g + sx] < 0 ? 4 : 0) | (G[g + sx + 1] < 0 ? 8 : 0) | (G[g + sxy] < 0 ? 16 : 0) | (G[g + sxy + 1] < 0 ? 32 : 0) | (G[g + sxy + sx] < 0 ? 64 : 0) | (G[g + sxy + sx + 1] < 0 ? 128 : 0);
          if (mask === 0 || mask === 255) continue;
          cellMask[cell] = mask; cellVertex[cell] = vertexCount; vertexCount += SHEET_COUNT[mask];
          const inside = mask & 1;
          if (inside !== ((mask >> 1) & 1)) edgeCount += 1; if (inside !== ((mask >> 2) & 1)) edgeCount += 1; if (inside !== ((mask >> 4) & 1)) edgeCount += 1;
        }
      }
    });
    leafStart[active.length] = vertexCount;
    if (!vertexCount) return null;

    // ---- crossings: where each cut cell edge meets the skin, and the skin's normal there
    const quads = new Int32Array(edgeCount * 4); const quadAxis = new Uint8Array(edgeCount); const quadFlip = new Uint8Array(edgeCount);
    const SUM = new Float64Array(vertexCount * 13); // count, point, normal, AtA (6)… see below
    const ATB = new Float64Array(vertexCount * 3);
    const vertexCell = new Int32Array(vertexCount);
    const cross = new Float64Array(edgeCount * 3); const edgeStart = new Int32Array(active.length + 1);
    let q = 0;
    const eX = new Float64Array(BATCH); const eY = new Float64Array(BATCH); const eZ = new Float64Array(BATCH); // current point
    const lo = new Float64Array(BATCH); const hi = new Float64Array(BATCH); const gLo = new Float64Array(BATCH); const gHi = new Float64Array(BATCH); const at = new Float64Array(BATCH);
    const aX = new Float64Array(BATCH); const aY = new Float64Array(BATCH); const aZ = new Float64Array(BATCH); const aAxis = new Uint8Array(BATCH); const aCell = new Int32Array(BATCH);
    const NX = new Float64Array(BATCH * 4); const NY = new Float64Array(BATCH * 4); const NZ = new Float64Array(BATCH * 4);
    let eps = h * 0.015;
    // Normals at n points from four nearby distances each.
    const TX = new Float64Array(BATCH * 4); const TY = new Float64Array(BATCH * 4); const TZ = new Float64Array(BATCH * 4); const TD = new Float64Array(BATCH * 4);
    const SLOPE = new Float64Array(BATCH * 4); const LEVEL = new Float64Array(BATCH * 4);
    function normals(tape, PX, PY, PZ, n, cx, cy, cz, cr) {
      for (let s = 0; s < n; s += 256) {
        const m = Math.min(256 * 4, (n - s) * 4) / 4;
        for (let i = 0; i < m; i += 1) {
          const x = PX[s + i]; const y = PY[s + i]; const z = PZ[s + i]; const o = i * 4;
          TX[o] = x + eps; TY[o] = y - eps; TZ[o] = z - eps;
          TX[o + 1] = x - eps; TY[o + 1] = y - eps; TZ[o + 1] = z + eps;
          TX[o + 2] = x - eps; TY[o + 2] = y + eps; TZ[o + 2] = z - eps;
          TX[o + 3] = x + eps; TY[o + 3] = y + eps; TZ[o + 3] = z + eps;
        }
        evaluate(field, tape, TX, TY, TZ, m * 4, TD, null, cx, cy, cz, cr + eps * 2);
        for (let i = 0; i < m; i += 1) {
          const o = i * 4; const a = TD[o]; const b = TD[o + 1]; const c = TD[o + 2]; const d = TD[o + 3];
          const gx = a - b - c + d; const gy = -a - b + c + d; const gz = -a + b - c + d;
          const l = Math.sqrt(gx * gx + gy * gy + gz * gz);
          SLOPE[s + i] = l / (4 * eps); LEVEL[s + i] = (a + b + c + d) / 4;
          if (l > 1e-14) { NX[s + i] = gx / l; NY[s + i] = gy / l; NZ[s + i] = gz / l; } else { NX[s + i] = 0; NY[s + i] = 1; NZ[s + i] = 0; }
        }
      }
    }
    const leafCentre = (id) => [org[0] + ((id % leaf[0]) + 0.5) * LEAF * h, org[1] + ((Math.floor(id / leaf[0]) % leaf[1]) + 0.5) * LEAF * h, org[2] + (Math.floor(id / (leaf[0] * leaf[1])) + 0.5) * LEAF * h];
    const stepOf = [1, sx, sxy]; const cellStep = [1, nx, cxy];
    function flushEdges(tape, count, centre) {
      // Two rounds of regula falsi from the corner values, then the normals.
      for (let round = 0; round < 2; round += 1) {
        for (let i = 0; i < count; i += 1) {
          const t = clamp(lo[i] + (hi[i] - lo[i]) * (gLo[i] / (gLo[i] - gHi[i])), lo[i] + (hi[i] - lo[i]) * 0.02, hi[i] - (hi[i] - lo[i]) * 0.02);
          at[i] = t; eX[i] = aX[i]; eY[i] = aY[i]; eZ[i] = aZ[i];
          if (aAxis[i] === 0) eX[i] += t * h; else if (aAxis[i] === 1) eY[i] += t * h; else eZ[i] += t * h;
        }
        evaluate(field, tape, eX, eY, eZ, count, D, null, centre[0], centre[1], centre[2], R8);
        for (let i = 0; i < count; i += 1) if ((D[i] < 0) === (gLo[i] < 0)) { lo[i] = at[i]; gLo[i] = D[i]; } else { hi[i] = at[i]; gHi[i] = D[i]; }
      }
      for (let i = 0; i < count; i += 1) {
        const t = gLo[i] === gHi[i] ? (lo[i] + hi[i]) / 2 : lo[i] + (hi[i] - lo[i]) * clamp(gLo[i] / (gLo[i] - gHi[i]), 0, 1);
        eX[i] = aX[i]; eY[i] = aY[i]; eZ[i] = aZ[i];
        if (aAxis[i] === 0) eX[i] += t * h; else if (aAxis[i] === 1) eY[i] += t * h; else eZ[i] += t * h;
      }
      for (let i = 0; i < count; i += 1) {
        const axis = aAxis[i]; const cell = aCell[i];
        const du = cellStep[(axis + 1) % 3]; const dv = cellStep[(axis + 2) % 3];
        const x = eX[i]; const y = eY[i]; const z = eZ[i];
        cross[q * 3] = x; cross[q * 3 + 1] = y; cross[q * 3 + 2] = z;
        // The four cells round this edge, in order round it.
        for (let s = 0; s < 4; s += 1) {
          const back = s === 0 ? 0 : s === 1 ? du : s === 2 ? du + dv : dv;
          const other = cell - back;
          const place = s === 0 ? 0 : s === 1 ? 1 : s === 2 ? 3 : 2;
          const v = cellVertex[other] + SHEETS[cellMask[other] * 12 + axis * 4 + place];
          quads[q * 4 + s] = v; vertexCell[v] = other;
          const o = v * 13;
          SUM[o] += 1; SUM[o + 1] += x; SUM[o + 2] += y; SUM[o + 3] += z;
        }
        quadAxis[q] = axis; quadFlip[q] = startInside[i] ? 0 : 1;
        q += 1;
      }
    }
    const startInside = new Uint8Array(BATCH);
    active.forEach((id, order) => {
      edgeStart[order] = q;
      const li = (id % leaf[0]) * LEAF; const lj = (Math.floor(id / leaf[0]) % leaf[1]) * LEAF; const lk = Math.floor(id / (leaf[0] * leaf[1])) * LEAF;
      const centre = leafCentre(id); let count = 0;
      for (let k = lk; k < lk + LEAF; k += 1) for (let j = lj; j < lj + LEAF; j += 1) for (let i = li; i < li + LEAF; i += 1) {
        const cell = i + nx * j + cxy * k; const mask = cellMask[cell];
        if (!mask) continue;
        const inside = mask & 1; const g = i + sx * j + sxy * k;
        for (let axis = 0; axis < 3; axis += 1) {
          if (inside === ((mask >> (1 << axis)) & 1)) continue;
          aX[count] = org[0] + i * h; aY[count] = org[1] + j * h; aZ[count] = org[2] + k * h; aAxis[count] = axis; aCell[count] = cell; startInside[count] = inside;
          lo[count] = 0; hi[count] = 1; gLo[count] = G[g]; gHi[count] = G[g + stepOf[axis]];
          count += 1;
          if (count === BATCH) { flushEdges(tapes[id], count, centre); count = 0; }
        }
      }
      if (count) flushEdges(tapes[id], count, centre);
    });
    edgeStart[active.length] = q;

    // ---- where each vertex goes
    const P = new Float64Array(vertexCount * 3); const N = new Float32Array(vertexCount * 3);
    const sharp = new Uint8Array(vertexCount);
    // Each vertex first at the middle of its crossings, with the skin's normal
    // and distance there. Where neighbours' normals part there may be a crease:
    // only those cells read a normal at every crossing.
    // (read over a quarter of a cell: the small facets of a drawn outline do not show)
    const off = new Float64Array(vertexCount); const bent = new Uint8Array(vertexCount);
    eps = h * 0.2;
    for (let a = 0; a < active.length; a += 1) {
      const centre = leafCentre(active[a]);
      for (let v = leafStart[a]; v < leafStart[a + 1];) {
        let n = 0; const from = v;
        for (; v < leafStart[a + 1] && n < BATCH; v += 1, n += 1) { const o = v * 13; const c = SUM[o] || 1; eX[n] = SUM[o + 1] / c; eY[n] = SUM[o + 2] / c; eZ[n] = SUM[o + 3] / c; }
        normals(tapes[active[a]], eX, eY, eZ, n, centre[0], centre[1], centre[2], R8 * 1.2);
        for (let i = 0; i < n; i += 1) { const u = from + i; N[u * 3] = NX[i]; N[u * 3 + 1] = NY[i]; N[u * 3 + 2] = NZ[i]; off[u] = LEVEL[i] / Math.max(0.35, SLOPE[i]); if (SLOPE[i] < 0.8) bent[u] = 1; }
      }
    }
    const apart = (a, b) => N[a * 3] * N[b * 3] + N[a * 3 + 1] * N[b * 3 + 1] + N[a * 3 + 2] * N[b * 3 + 2] < 0.955;
    for (let i = 0; i < q; i += 1) {
      const a = quads[i * 4]; const b = quads[i * 4 + 1]; const c = quads[i * 4 + 2]; const d = quads[i * 4 + 3];
      if (apart(a, b) || apart(b, c) || apart(c, d) || apart(d, a) || apart(a, c) || apart(b, d)) { bent[a] = 1; bent[b] = 1; bent[c] = 1; bent[d] = 1; }
    }
    eps = h * 0.015;
    for (let a = 0; a < active.length; a += 1) {
      // By a crease the normal is the point's own, not its neighbourhood's.
      const centre = leafCentre(active[a]); let n = 0;
      const exact = () => {
        normals(tapes[active[a]], eX, eY, eZ, n, centre[0], centre[1], centre[2], R8 * 1.2);
        for (let i = 0; i < n; i += 1) { const u = aCell[i]; N[u * 3] = NX[i]; N[u * 3 + 1] = NY[i]; N[u * 3 + 2] = NZ[i]; off[u] = LEVEL[i] / Math.max(0.35, SLOPE[i]); }
        n = 0;
      };
      for (let v = leafStart[a]; v < leafStart[a + 1]; v += 1) {
        if (!bent[v] || !SUM[v * 13]) continue;
        const o = v * 13; const c = SUM[o]; eX[n] = SUM[o + 1] / c; eY[n] = SUM[o + 2] / c; eZ[n] = SUM[o + 3] / c; aCell[n] = v; n += 1;
        if (n === BATCH) exact();
      }
      if (n) exact();
      const read = () => {
        normals(tapes[active[a]], eX, eY, eZ, n, centre[0], centre[1], centre[2], R8);
        for (let i = 0; i < n; i += 1) {
          const x = NX[i]; const y = NY[i]; const z = NZ[i]; const d = x * eX[i] + y * eY[i] + z * eZ[i];
          for (let s = 0; s < 4; s += 1) {
            const v = quads[aCell[i] * 4 + s]; const o = v * 13;
            SUM[o + 4] += x; SUM[o + 5] += y; SUM[o + 6] += z;
            SUM[o + 7] += x * x; SUM[o + 8] += x * y; SUM[o + 9] += x * z; SUM[o + 10] += y * y; SUM[o + 11] += y * z; SUM[o + 12] += z * z;
            ATB[v * 3] += x * d; ATB[v * 3 + 1] += y * d; ATB[v * 3 + 2] += z * d;
          }
        }
        n = 0;
      };
      for (let i = edgeStart[a]; i < edgeStart[a + 1]; i += 1) {
        if (!bent[quads[i * 4]] && !bent[quads[i * 4 + 1]] && !bent[quads[i * 4 + 2]] && !bent[quads[i * 4 + 3]]) continue;
        eX[n] = cross[i * 3]; eY[n] = cross[i * 3 + 1]; eZ[n] = cross[i * 3 + 2]; aCell[n] = i; n += 1;
        if (n === BATCH) read();
      }
      if (n) read();
    }
    const tEdges = now();
    const W = [0, 0, 0];
    const cellBox = (v) => { const cell = vertexCell[v]; const i = cell % nx; const j = Math.floor(cell / nx) % ny; const k = Math.floor(cell / cxy); return [org[0] + i * h, org[1] + j * h, org[2] + k * h]; };
    const pend = new Int32Array(BATCH); const onSkin = new Uint8Array(BATCH); const side = new Float64Array(BATCH * 3); const turns = new Float64Array(BATCH);
    const sX = new Float64Array(BATCH); const sY = new Float64Array(BATCH); const sZ = new Float64Array(BATCH); const turnX = new Float64Array(BATCH); const turnY = new Float64Array(BATCH); const turnZ = new Float64Array(BATCH);
    for (let a = 0; a < active.length; a += 1) {
      const tape = tapes[active[a]]; const centre = leafCentre(active[a]);
      const from = leafStart[a]; const to = leafStart[a + 1];
      // Corners first: the meeting point of the planes, if the skin really goes there.
      let count = 0;
      const tryCorners = () => {
        if (!count) return;
        evaluate(field, tape, eX, eY, eZ, count, D, null, centre[0], centre[1], centre[2], R8 * 1.2);
        // A crease turns all at once: a little to each side of it the skin
        // already faces as the two faces do. A tight rounding turns on the way.
        let most = 0;
        for (let i = 0; i < count; i += 1) { onSkin[i] = Math.abs(D[i]) < h * 0.11 ? 1 : 0; most += onSkin[i]; }
        if (most) {
          for (let i = 0; i < count; i += 1) { sX[i] = eX[i] + turnX[i]; sY[i] = eY[i] + turnY[i]; sZ[i] = eZ[i] + turnZ[i]; }
          normals(tape, sX, sY, sZ, count, centre[0], centre[1], centre[2], R8 * 1.2);
          for (let i = 0; i < count; i += 1) { side[i * 3] = NX[i]; side[i * 3 + 1] = NY[i]; side[i * 3 + 2] = NZ[i]; sX[i] = eX[i] - turnX[i]; sY[i] = eY[i] - turnY[i]; sZ[i] = eZ[i] - turnZ[i]; }
          normals(tape, sX, sY, sZ, count, centre[0], centre[1], centre[2], R8 * 1.2);
          for (let i = 0; i < count; i += 1) if (onSkin[i] && Math.acos(clamp(side[i * 3] * NX[i] + side[i * 3 + 1] * NY[i] + side[i * 3 + 2] * NZ[i], -1, 1)) < turns[i] * 0.45) onSkin[i] = 0;
        }
        for (let i = 0; i < count; i += 1) if (onSkin[i]) { const v = pend[i]; sharp[v] = 1; P[v * 3] = eX[i]; P[v * 3 + 1] = eY[i]; P[v * 3 + 2] = eZ[i]; const o = v * 13; const l = Math.hypot(SUM[o + 4], SUM[o + 5], SUM[o + 6]) || 1; N[v * 3] = SUM[o + 4] / l; N[v * 3 + 1] = SUM[o + 5] / l; N[v * 3 + 2] = SUM[o + 6] / l; }
        count = 0;
      };
      for (let v = from; v < to; v += 1) {
        const o = v * 13; const c = SUM[o];
        if (!c || !bent[v]) continue;
        const mx = SUM[o + 1] / c; const my = SUM[o + 2] / c; const mz = SUM[o + 3] / c;
        P[v * 3] = mx; P[v * 3 + 1] = my; P[v * 3 + 2] = mz;
        if (Math.hypot(SUM[o + 4], SUM[o + 5], SUM[o + 6]) / c > 0.95) continue;
        eigen3(SUM[o + 7], SUM[o + 8], SUM[o + 9], SUM[o + 10], SUM[o + 11], SUM[o + 12], W);
        // b - A m, through the directions the planes pin down.
        const bx = ATB[v * 3] - (SUM[o + 7] * mx + SUM[o + 8] * my + SUM[o + 9] * mz);
        const by = ATB[v * 3 + 1] - (SUM[o + 8] * mx + SUM[o + 10] * my + SUM[o + 11] * mz);
        const bz = ATB[v * 3 + 2] - (SUM[o + 9] * mx + SUM[o + 11] * my + SUM[o + 12] * mz);
        const most = Math.max(W[0], W[1], W[2]);
        let x = mx; let y = my; let z = mz;
        for (let e = 0; e < 3; e += 1) {
          if (W[e] < most * 0.06) continue;
          const s = (V[e] * bx + V[3 + e] * by + V[6 + e] * bz) / W[e];
          x += V[e] * s; y += V[3 + e] * s; z += V[6 + e] * s;
        }
        const b = cellBox(v); const slip = h * 0.3;
        // Far past its own cell a corner belongs to a neighbour (and would fold the
        // mesh over); a little past, it is still this cell's: an edge that grazes
        // a cell's side would otherwise be nicked there.
        x = clamp(x, b[0] - slip, b[0] + h + slip); y = clamp(y, b[1] - slip, b[1] + h + slip); z = clamp(z, b[2] - slip, b[2] + h + slip);
        // (the way the normals part here, and how far)
        const ax = SUM[o + 4] / c; const ay = SUM[o + 5] / c; const az = SUM[o + 6] / c;
        eigen3(SUM[o + 7] / c - ax * ax, SUM[o + 8] / c - ax * ay, SUM[o + 9] / c - ax * az, SUM[o + 10] / c - ay * ay, SUM[o + 11] / c - ay * az, SUM[o + 12] / c - az * az, W);
        const way = W[0] >= W[1] && W[0] >= W[2] ? 0 : W[1] >= W[2] ? 1 : 2;
        turnX[count] = V[way] * h * 0.2; turnY[count] = V[3 + way] * h * 0.2; turnZ[count] = V[6 + way] * h * 0.2; turns[count] = 2 * Math.asin(Math.sqrt(clamp(W[way], 0, 1)));
        eX[count] = x; eY[count] = y; eZ[count] = z; pend[count] = v; count += 1;
        if (count === BATCH) tryCorners();
      }
      tryCorners();
      // The rest onto the skin along their normals.
      for (let v = from; v < to; v += 1) {
        const o = v * 13; const c = SUM[o];
        if (sharp[v] || !c) continue;
        const b = cellBox(v); const x = SUM[o + 1] / c; const y = SUM[o + 2] / c; const z = SUM[o + 3] / c;
        const l = Math.hypot(SUM[o + 4], SUM[o + 5], SUM[o + 6]) || 1;
        // (in a crease that has no corner point the crossings' mean normal is the surer one)
        if (bent[v] && (N[v * 3] * SUM[o + 4] + N[v * 3 + 1] * SUM[o + 5] + N[v * 3 + 2] * SUM[o + 6]) / l <= 0.6) {
          P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z;
          N[v * 3] = SUM[o + 4] / l; N[v * 3 + 1] = SUM[o + 5] / l; N[v * 3 + 2] = SUM[o + 6] / l;
          continue;
        }
        const step = clamp(off[v], -0.6 * h, 0.6 * h);
        P[v * 3] = clamp(x - N[v * 3] * step, b[0], b[0] + h); P[v * 3 + 1] = clamp(y - N[v * 3 + 1] * step, b[1], b[1] + h); P[v * 3 + 2] = clamp(z - N[v * 3 + 2] * step, b[2], b[2] + h);
      }
    }
    const tVertices = now();

    // ---- triangles: each crossing's quad, split so neither half folds over
    const tri = new Int32Array(q * 6); let t = 0;
    const area2 = (a, b, c, u, v) => (P[b * 3 + u] - P[a * 3 + u]) * (P[c * 3 + v] - P[a * 3 + v]) - (P[b * 3 + v] - P[a * 3 + v]) * (P[c * 3 + u] - P[a * 3 + u]);
    const gap2 = (a, b) => (P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2;
    for (let i = 0; i < q; i += 1) {
      let a = quads[i * 4]; let b = quads[i * 4 + 1]; const c = quads[i * 4 + 2]; let d = quads[i * 4 + 3];
      const u = (quadAxis[i] + 1) % 3; const w = (quadAxis[i] + 2) % 3;
      // (seen along the edge the four cells turn counter-clockwise)
      const one = area2(a, b, c, u, w) > 0 && area2(a, c, d, u, w) > 0; const two = area2(a, b, d, u, w) > 0 && area2(b, c, d, u, w) > 0;
      let first = true;
      if (one !== two) first = one;
      else {
        const ac = sharp[a] + sharp[c]; const bd = sharp[b] + sharp[d];
        first = ac === 2 && bd < 2 ? true : bd === 2 && ac < 2 ? false : gap2(a, c) <= gap2(b, d);
      }
      if (quadFlip[i]) { const s = b; b = d; d = s; }
      if (first) { tri[t] = a; tri[t + 1] = b; tri[t + 2] = c; tri[t + 3] = a; tri[t + 4] = c; tri[t + 5] = d; } else { tri[t] = a; tri[t + 1] = b; tri[t + 2] = d; tri[t + 3] = b; tri[t + 4] = c; tri[t + 5] = d; }
      t += 6;
    }

    // ---- who owns the skin
    const leafOf = new Int32Array(vertexCount); for (let a = 0; a < active.length; a += 1) leafOf.fill(a, leafStart[a], leafStart[a + 1]);
    const paint = colourBorders(field, { P, N, sharp, tri, count: t, vertexCount, leafOf, tapes, active, leafCentre, R8 });
    const out = finish(field, { ...paint, leafCentre, tapes, active, R8, normals, NX, NY, NZ });
    const ended = now();
    out.h = h;
    out.stats = { ms: ended - started, grid: tGrid - started, edges: tEdges - tGrid, vertices: tVertices - tEdges, skin: ended - tVertices, blocks: active.length, cells: [nx, ny, nz], vertices0: vertexCount, triangles: out.triangles };
    return out;
  }

  // ------------------------------------------------------------ regions on the skin
  // Every vertex asks the field which op made the skin there. Where a
  // triangle's corners disagree the border is found along its edges and the
  // triangle is split there, so a colour ends in a line, not in a staircase.
  function colourBorders(field, m) {
    const { P, N, sharp, tri, count, vertexCount, leafOf, tapes, active, leafCentre, R8 } = m;
    const groups = []; const memo = new Map();
    const groupOf = (own, mat, sec) => {
      const key = (own * 4096 + mat) * 2 + sec;
      let g = memo.get(key);
      if (g != null) return g;
      const def = field.codes[sec ? mat : own]; const host = field.codes[mat];
      // A cut with a name but no colour of its own takes the colour of what it was cut from.
      const from = def.color ? def : def.kind === "inside" && def.host != null && field.codes[def.host].color ? field.codes[def.host] : def.kind === "body" ? def : host;
      const info = { region: def.region, color: (sec && def.flesh) || def.color || from.color || null, given: sec ? Boolean(def.flesh) : Boolean(def.color), kind: sec ? "section" : def.kind === "skin" ? "skin" : def.kind === "cavity" || def.kind === "inside" ? "inside" : "body" };
      const same = groups.findIndex((item) => item.region === info.region && item.color === info.color && item.given === info.given && item.kind === info.kind);
      g = same >= 0 ? same : groups.push(info) - 1;
      memo.set(key, g);
      return g;
    };
    const X = new Float64Array(BATCH * 4); const Y = new Float64Array(BATCH * 4); const Z = new Float64Array(BATCH * 4); const D = new Float64Array(BATCH * 4);
    const who = { own: new Int32Array(BATCH * 4), mat: new Int32Array(BATCH * 4), sec: new Uint8Array(BATCH * 4), ready: [] };
    const single = field.codes.length === 1;
    const ownerAt = new Int32Array(vertexCount);
    if (!single) {
      let from = 0;
      while (from < vertexCount) {
        const a = leafOf[from]; let n = 0;
        while (from + n < vertexCount && leafOf[from + n] === a && n < BATCH) { const v = from + n; X[n] = P[v * 3]; Y[n] = P[v * 3 + 1]; Z[n] = P[v * 3 + 2]; n += 1; }
        const c = leafCentre(active[a]);
        evaluate(field, tapes[active[a]], X, Y, Z, n, D, who, c[0], c[1], c[2], R8 * 1.2);
        for (let i = 0; i < n; i += 1) ownerAt[from + i] = groupOf(who.own[i], who.mat[i], who.sec[i]);
        from += n;
      }
    } else groupOf(0, 0, 0);

    // Points asked for one by one are gathered per block and read together.
    function askAll(points, leaves, done) {
      const n = leaves.length; const order = byLeaf(leaves);
      let s = 0;
      while (s < n) {
        const a = leaves[order[s]]; let k = 0;
        while (s + k < n && leaves[order[s + k]] === a && k < BATCH) { const o = order[s + k] * 3; X[k] = points[o]; Y[k] = points[o + 1]; Z[k] = points[o + 2]; k += 1; }
        const c = leafCentre(active[a]);
        evaluate(field, tapes[active[a]], X, Y, Z, k, D, who, c[0], c[1], c[2], R8 * 1.3);
        for (let i = 0; i < k; i += 1) done(order[s + i], groupOf(who.own[i], who.mat[i], who.sec[i]));
        s += k;
      }
    }

    const outTri = []; const outGroup = [];
    const px = []; // new points on edges: position, and the block to read them in
    const extraLeaf = [];
    let next = vertexCount;
    if (single) return { P, N, sharp, tri: tri.subarray(0, count), group: null, groups, vertexCount, extra: px, extraLeaf, leafOf };

    // Edges to look at: those whose ends differ, and those that leave a crisp
    // corner (its own owner is a coin toss between the faces that meet there).
    const edges = new Map(); const edgeList = []; const edgeLeaf = [];
    const keyOf = (a, b) => (a < b ? a * vertexCount + b : b * vertexCount + a);
    for (let i = 0; i < count; i += 3) {
      for (let e = 0; e < 3; e += 1) {
        const a = tri[i + e]; const b = tri[i + ((e + 1) % 3)];
        if (sharp[a] && sharp[b]) continue;
        if (!sharp[a] && !sharp[b] && ownerAt[a] === ownerAt[b]) continue;
        const key = keyOf(a, b);
        if (!edges.has(key)) { edges.set(key, edgeList.length / 2); edgeList.push(Math.min(a, b), Math.max(a, b)); edgeLeaf.push(leafOf[sharp[Math.min(a, b)] ? Math.max(a, b) : Math.min(a, b)]); }
      }
    }
    const m2 = edgeLeaf.length;
    const loT = new Float64Array(m2); const hiT = new Float64Array(m2).fill(1); const ga = new Int32Array(m2); const gb = new Int32Array(m2);
    const ends = [];
    for (let i = 0; i < m2; i += 1) { const a = edgeList[i * 2]; const b = edgeList[i * 2 + 1]; loT[i] = sharp[a] ? 0.12 : 0; hiT[i] = sharp[b] ? 0.88 : 1; ga[i] = ownerAt[a]; gb[i] = ownerAt[b]; if (sharp[a]) ends.push([i, 0]); else if (sharp[b]) ends.push([i, 1]); }
    if (ends.length) {
      const pts = new Float64Array(ends.length * 3); const leaves = [];
      ends.forEach(([i, end], n) => { const a = edgeList[i * 2] * 3; const b = edgeList[i * 2 + 1] * 3; const t = end ? hiT[i] : loT[i]; for (let c = 0; c < 3; c += 1) pts[n * 3 + c] = P[a + c] + (P[b + c] - P[a + c]) * t; leaves.push(edgeLeaf[i]); });
      askAll(pts, leaves, (n, g) => { const [i, end] = ends[n]; if (end) gb[i] = g; else ga[i] = g; });
    }
    const split = new Int32Array(m2).fill(-1);
    const live = []; for (let i = 0; i < m2; i += 1) if (ga[i] !== gb[i]) live.push(i);
    const mid = new Float64Array(m2);
    for (let round = 0; round < 6 && live.length; round += 1) {
      const pts = new Float64Array(live.length * 3); const leaves = [];
      live.forEach((i, n) => { mid[i] = (loT[i] + hiT[i]) / 2; const a = edgeList[i * 2] * 3; const b = edgeList[i * 2 + 1] * 3; for (let c = 0; c < 3; c += 1) pts[n * 3 + c] = P[a + c] + (P[b + c] - P[a + c]) * mid[i]; leaves.push(edgeLeaf[i]); });
      askAll(pts, leaves, (n, g) => { const i = live[n]; if (g === ga[i]) loT[i] = mid[i]; else hiT[i] = mid[i]; });
    }
    for (const i of live) {
      const t = (loT[i] + hiT[i]) / 2;
      // (a border right at a corner is the corner: no sliver)
      const a = edgeList[i * 2]; const b = edgeList[i * 2 + 1];
      if (t < 0.06 || t > 0.94) continue;
      split[i] = next; next += 1;
      for (let c = 0; c < 3; c += 1) px.push(P[a * 3 + c] + (P[b * 3 + c] - P[a * 3 + c]) * t);
      extraLeaf.push(edgeLeaf[i]);
    }
    const whole = (v) => (v < vertexCount ? [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]] : [px[(v - vertexCount) * 3], px[(v - vertexCount) * 3 + 1], px[(v - vertexCount) * 3 + 2]]);
    const askPoints = []; const askLeaf = []; const askTo = [];
    const emit = (a, b, c, group, leafId) => {
      outTri.push(a, b, c); outGroup.push(group);
      if (group < 0) { const p = whole(a); const r = whole(b); const s = whole(c); askPoints.push((p[0] + r[0] + s[0]) / 3, (p[1] + r[1] + s[1]) / 3, (p[2] + r[2] + s[2]) / 3); askLeaf.push(leafId); askTo.push(outGroup.length - 1); }
    };
    for (let i = 0; i < count; i += 3) {
      const a = tri[i]; const b = tri[i + 1]; const c = tri[i + 2];
      const at = (u, v) => { const e = edges.get(keyOf(u, v)); return e == null ? -1 : split[e]; };
      const ab = at(a, b); const bc = at(b, c); const ca = at(c, a);
      const cuts = (ab >= 0) + (bc >= 0) + (ca >= 0);
      const leafId = leafOf[sharp[a] ? (sharp[b] ? c : b) : a];
      if (!cuts) {
        const free = !sharp[a] ? a : !sharp[b] ? b : !sharp[c] ? c : -1;
        const sure = free >= 0 && !sharp[a] && !sharp[b] && !sharp[c] && ownerAt[a] === ownerAt[b] && ownerAt[b] === ownerAt[c];
        emit(a, b, c, sure ? ownerAt[a] : -1, leafId);
      } else if (cuts === 1) {
        if (ab >= 0) { emit(a, ab, c, -1, leafId); emit(ab, b, c, -1, leafId); } else if (bc >= 0) { emit(b, bc, a, -1, leafId); emit(bc, c, a, -1, leafId); } else { emit(c, ca, b, -1, leafId); emit(ca, a, b, -1, leafId); }
      } else if (cuts === 2) {
        // One corner stands apart from the other two.
        const [p, r, s, pr, sp] = ab >= 0 && ca >= 0 ? [a, b, c, ab, ca] : ab >= 0 ? [b, c, a, bc, ab] : [c, a, b, ca, bc];
        emit(p, pr, sp, -1, leafId); emit(pr, r, s, -1, leafId); emit(pr, s, sp, -1, leafId);
      } else {
        // Three regions meet here.
        const p = whole(ab); const r = whole(bc); const s = whole(ca);
        px.push((p[0] + r[0] + s[0]) / 3, (p[1] + r[1] + s[1]) / 3, (p[2] + r[2] + s[2]) / 3); extraLeaf.push(leafId);
        const o = next; next += 1;
        emit(a, ab, o, -1, leafId); emit(a, o, ca, -1, leafId); emit(b, bc, o, -1, leafId); emit(b, o, ab, -1, leafId); emit(c, ca, o, -1, leafId); emit(c, o, bc, -1, leafId);
      }
    }
    if (askTo.length) askAll(Float64Array.from(askPoints), askLeaf, (n, g) => { outGroup[askTo[n]] = g; });
    return { P, N, sharp, tri: outTri, group: outGroup, groups, vertexCount, extra: px, extraLeaf, leafOf };
  }

  // ------------------------------------------------------------ the finished arrays
  // Crisp corners get one copy per face that meets there, each with that
  // face's normal; then one index list per group (region + colour).
  function finish(field, m) {
    const { P, N, sharp, tri, group, groups, vertexCount, extra, extraLeaf, leafOf, leafCentre, tapes, active, R8, normals, NX, NY, NZ } = m;
    const baseCount = vertexCount + extraLeaf.length;
    const original = Int32Array.from(tri); const index = Int32Array.from(tri);
    const corners = [];
    for (let i = 0; i < index.length; i += 1) if (index[i] < vertexCount && sharp[index[i]]) corners.push(i);
    let position = new Float32Array((baseCount + corners.length) * 3); let normal = new Float32Array((baseCount + corners.length) * 3);
    for (let i = 0; i < vertexCount * 3; i += 1) { position[i] = P[i]; normal[i] = N[i]; }
    for (let i = 0; i < extra.length; i += 1) position[vertexCount * 3 + i] = extra[i];
    const X = new Float64Array(BATCH); const Y = new Float64Array(BATCH); const Z = new Float64Array(BATCH);
    const readNormals = (points, leaves, done) => {
      const n = leaves.length; const order = byLeaf(leaves);
      let s = 0;
      while (s < n) {
        const a = leaves[order[s]]; let k = 0;
        while (s + k < n && leaves[order[s + k]] === a && k < BATCH) { const o = order[s + k] * 3; X[k] = points[o]; Y[k] = points[o + 1]; Z[k] = points[o + 2]; k += 1; }
        const c = leafCentre(active[a]);
        normals(tapes[active[a]], X, Y, Z, k, c[0], c[1], c[2], R8 * 1.3);
        for (let i = 0; i < k; i += 1) done(order[s + i], NX[i], NY[i], NZ[i]);
        s += k;
      }
    };
    if (extraLeaf.length) readNormals(extra, extraLeaf, (i, x, y, z) => { const o = (vertexCount + i) * 3; normal[o] = x; normal[o + 1] = y; normal[o + 2] = z; });
    // A normal that faces away from its own triangles (in the nick where
    // several skins meet) shows as a dark speck: those take the faces' own.
    const face = new Float32Array(baseCount * 3);
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i] * 3; const b = index[i + 1] * 3; const c = index[i + 2] * 3;
      const ux = position[b] - position[a]; const uy = position[b + 1] - position[a + 1]; const uz = position[b + 2] - position[a + 2]; const vx = position[c] - position[a]; const vy = position[c + 1] - position[a + 1]; const vz = position[c + 2] - position[a + 2];
      const x = uy * vz - uz * vy; const y = uz * vx - ux * vz; const z = ux * vy - uy * vx;
      face[a] += x; face[a + 1] += y; face[a + 2] += z; face[b] += x; face[b + 1] += y; face[b + 2] += z; face[c] += x; face[c + 1] += y; face[c + 2] += z;
    }
    for (let v = 0; v < baseCount; v += 1) {
      if (v < vertexCount && sharp[v]) continue;
      const o = v * 3; const l = Math.hypot(face[o], face[o + 1], face[o + 2]);
      if (l > 1e-16 && (normal[o] * face[o] + normal[o + 1] * face[o + 1] + normal[o + 2] * face[o + 2]) / l < 0.75) { normal[o] = face[o] / l; normal[o + 1] = face[o + 1] / l; normal[o + 2] = face[o + 2] / l; }
    }
    // Nor may a smooth one stand far off a triangle it belongs to (a rim the
    // corner test missed): there it takes the triangle's own, as a corner does.
    const before = corners.length;
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i] * 3; const b = index[i + 1] * 3; const c = index[i + 2] * 3;
      const ux = position[b] - position[a]; const uy = position[b + 1] - position[a + 1]; const uz = position[b + 2] - position[a + 2]; const vx = position[c] - position[a]; const vy = position[c + 1] - position[a + 1]; const vz = position[c + 2] - position[a + 2];
      const x = uy * vz - uz * vy; const y = uz * vx - ux * vz; const z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) * 0.4;
      if (l < 1e-16) continue;
      for (let e = 0; e < 3; e += 1) { const v = index[i + e]; if (v < vertexCount && sharp[v]) continue; if (normal[v * 3] * x + normal[v * 3 + 1] * y + normal[v * 3 + 2] * z < l) corners.push(i + e); }
    }
    if (corners.length > before) {
      const more = (list) => { const out = new Float32Array((baseCount + corners.length) * 3); out.set(list); return out; };
      position = more(position); normal = more(normal);
    }
    let used = baseCount;
    if (corners.length) {
      // A crisp corner's normal in each triangle: read a little way into it.
      const points = new Float64Array(corners.length * 3); const leaves = new Int32Array(corners.length);
      corners.forEach((at, n) => {
        const t = at - (at % 3); const v = index[at] * 3; leaves[n] = index[at] < vertexCount ? leafOf[index[at]] : extraLeaf[index[at] - vertexCount];
        for (let c = 0; c < 3; c += 1) points[n * 3 + c] = position[v + c] * 0.7 + ((position[index[t] * 3 + c] + position[index[t + 1] * 3 + c] + position[index[t + 2] * 3 + c]) / 3) * 0.3;
      });
      const read = new Float32Array(corners.length * 3);
      readNormals(points, leaves, (n, x, y, z) => {
        const t = corners[n] - (corners[n] % 3); const a = original[t] * 3; const b = original[t + 1] * 3; const c = original[t + 2] * 3;
        const ux = position[b] - position[a]; const uy = position[b + 1] - position[a + 1]; const uz = position[b + 2] - position[a + 2];
        const vx = position[c] - position[a]; const vy = position[c + 1] - position[a + 1]; const vz = position[c + 2] - position[a + 2];
        const fx = uy * vz - uz * vy; const fy = uz * vx - ux * vz; const fz = ux * vy - uy * vx;
        const l = Math.hypot(fx, fy, fz);
        // Never against the triangle's own face.
        if (l > 1e-16 && (x * fx + y * fy + z * fz) / l < 0.5) { x = fx / l; y = fy / l; z = fz / l; }
        read[n * 3] = x; read[n * 3 + 1] = y; read[n * 3 + 2] = z;
      });
      // Copies that agree are one vertex, so a flat face still shares its corners.
      const copies = new Map();
      corners.forEach((at, n) => {
        const v = original[at]; const x = read[n * 3]; const y = read[n * 3 + 1]; const z = read[n * 3 + 2];
        let list = copies.get(v);
        if (!list) { list = v < vertexCount && sharp[v] ? [] : [v]; copies.set(v, list); }
        let hit = -1;
        for (const u of list) if (normal[u * 3] * x + normal[u * 3 + 1] * y + normal[u * 3 + 2] * z > 0.985) { hit = u; break; }
        if (hit < 0) {
          hit = list.length ? used++ : v;
          for (let c = 0; c < 3; c += 1) { position[hit * 3 + c] = position[v * 3 + c]; normal[hit * 3 + c] = read[n * 3 + c]; }
          list.push(hit);
        }
        index[at] = hit;
      });
    }
    // One index list per group.
    const triangles = index.length / 3; const sizes = new Int32Array(groups.length);
    for (let i = 0; i < triangles; i += 1) sizes[group ? group[i] : 0] += 3;
    const lists = groups.map((item, g) => ({ ...item, index: new Uint32Array(sizes[g]) }));
    const fill = new Int32Array(groups.length);
    for (let i = 0; i < triangles; i += 1) { const g = group ? group[i] : 0; const to = lists[g].index; to[fill[g]++] = index[i * 3]; to[fill[g]++] = index[i * 3 + 1]; to[fill[g]++] = index[i * 3 + 2]; }
    return { position: position.slice(0, used * 3), normal: normal.slice(0, used * 3), groups: lists.filter((item) => item.index.length), triangles, vertices: used };
  }
  // Indices in block order (few blocks, many points: counted, not compared).
  function byLeaf(leaves) {
    let most = 0; for (let i = 0; i < leaves.length; i += 1) if (leaves[i] > most) most = leaves[i];
    const start = new Int32Array(most + 2); for (let i = 0; i < leaves.length; i += 1) start[leaves[i] + 1] += 1;
    for (let i = 1; i < start.length; i += 1) start[i] += start[i - 1];
    const order = new Int32Array(leaves.length); for (let i = 0; i < leaves.length; i += 1) order[start[leaves[i]]++] = i;
    return order;
  }

  // ------------------------------------------------------------ regions in space
  const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a || 1e-9), 0, 1); return t * t * (3 - 2 * t); };
  const placeOut = (field, p) => (field.warp ? field.warp.forward(p) : p);

  // What each named region is: its middle (a cavity's is in the empty middle
  // of it), its box and area on the skin, the line down the middle of a tube.
  function describe(field, made, part) {
    const out = [];
    for (const region of Spec.regions(part)) {
      const bodies = field.bodies.get(region.key) || [];
      const box = emptyBox(); let area = 0; const c = [0, 0, 0]; let color = null; const P = made.position;
      for (const group of made.groups) {
        if (group.region !== region.key) continue;
        if (!color && group.kind !== "section") color = group.color;
        const I = group.index;
        for (let t = 0; t < I.length; t += 3) {
          const i = I[t] * 3; const j = I[t + 1] * 3; const k = I[t + 2] * 3;
          const ux = P[j] - P[i]; const uy = P[j + 1] - P[i + 1]; const uz = P[j + 2] - P[i + 2]; const vx = P[k] - P[i]; const vy = P[k + 1] - P[i + 1]; const vz = P[k + 2] - P[i + 2];
          const a = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
          area += a; for (let e = 0; e < 3; e += 1) c[e] += (a * (P[i + e] + P[j + e] + P[k + e])) / 3;
          grow(box, P[i], P[i + 1], P[i + 2]); grow(box, P[j], P[j + 1], P[j + 2]); grow(box, P[k], P[k + 1], P[k + 2]);
        }
      }
      const middles = bodies.map((body) => placeOut(field, body.middle));
      const skinCentre = area > 0 ? c.map((v) => v / area) : null;
      let centre = middles.length === 1 ? middles[0] : null;
      if (!centre && middles.length) centre = [0, 1, 2].map((e) => middles.reduce((sum, m) => sum + m[e], 0) / middles.length);
      const lines = bodies.filter((body) => body.line).map((body) => body.line.map((p) => placeOut(field, p)));
      out.push({ ...region, color, area, box: area > 0 ? box : null, centre: centre || skinCentre || [0, 0, 0], skinCentre, lines, radius: Math.max(...bodies.map((body) => (body.radii ? Math.max(...body.radii) : Math.min(body.shape.box[3] - body.shape.box[0], body.shape.box[4] - body.shape.box[1], body.shape.box[5] - body.shape.box[2]) / 2)).filter(Number.isFinite), 0), cavity: bodies.some((body) => body.kind === CUT) });
    }
    return out;
  }

  // How much each vertex goes along when a region moves (1 on it, fading to 0
  // a little way past it), the point each vertex shrinks toward, and how far
  // along the region it lies (0 where it joins the body … 1 at its end).
  function skin(field, made, key) {
    const bodies = field.bodies.get(key) || [];
    if (!bodies.length) return null;
    const P = made.position; const total = made.vertices;
    const rest = { x: new Float64Array(BATCH), y: new Float64Array(BATCH), z: new Float64Array(BATCH) }; const D = new Float64Array(BATCH); const O = new Float64Array(BATCH);
    const reach = bodies.map((body) => 0.5 * Math.min(body.shape.shape.size * body.shape.factor || 0, 1e6));
    const fall = Math.max(made.h * 3, Math.min(...reach) * (bodies[0].kind === CUT ? 0.85 : 0.7));
    const others = field.steps.filter((step) => step.kind === ADD && !bodies.some((body) => body.shape === step.shapes[0]));
    const index = []; const weight = []; const centre = []; const along = []; const apart = [];
    for (let s = 0; s < total; s += BATCH) {
      const n = Math.min(BATCH, total - s);
      for (let i = 0; i < n; i += 1) { rest.x[i] = P[(s + i) * 3]; rest.y[i] = P[(s + i) * 3 + 1]; rest.z[i] = P[(s + i) * 3 + 2]; }
      if (field.warp) field.warp.inverse(rest.x, rest.y, rest.z, n, rest.x, rest.y, rest.z);
      const b = emptyBox(); for (let i = 0; i < n; i += 1) grow(b, rest.x[i], rest.y[i], rest.z[i]);
      const ball = [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2, Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 2 + 1e-9];
      const best = new Float64Array(n).fill(FAR); const which = new Int32Array(n);
      bodies.forEach((body, at) => { body.shape.fill(rest.x, rest.y, rest.z, n, D, ...ball); for (let i = 0; i < n; i += 1) if (D[i] < best[i]) { best[i] = D[i]; which[i] = at; } });
      const other = new Float64Array(n).fill(FAR);
      if (best.some((v) => v < fall)) for (const step of others) { step.shapes[0].fill(rest.x, rest.y, rest.z, n, O, ...ball); for (let i = 0; i < n; i += 1) if (O[i] < other[i]) other[i] = O[i]; }
      for (let i = 0; i < n; i += 1) {
        const w = 1 - smoothstep(fall * 0.04, fall, best[i]);
        if (w < 0.004) continue;
        const body = bodies[which[i]];
        let c = body.middle; let u = 0;
        if (body.line) {
          let near = Infinity; const line = body.line;
          for (let j = 0; j < line.length - 1; j += 1) {
            const a = line[j]; const e = line[j + 1]; const dx = e[0] - a[0]; const dy = e[1] - a[1]; const dz = e[2] - a[2];
            const t = clamp(((rest.x[i] - a[0]) * dx + (rest.y[i] - a[1]) * dy + (rest.z[i] - a[2]) * dz) / (dx * dx + dy * dy + dz * dz + 1e-18), 0, 1);
            const d = (rest.x[i] - a[0] - dx * t) ** 2 + (rest.y[i] - a[1] - dy * t) ** 2 + (rest.z[i] - a[2] - dz * t) ** 2;
            if (d < near) { near = d; u = j; }
          }
          // How far along: between the planes square to the line at its points,
          // so it runs on evenly round the outside of a bend.
          const tan = (body.across ||= line.map((_, j) => { const a = line[Math.max(0, j - 1)]; const b = line[Math.min(line.length - 1, j + 1)]; return unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); }));
          const ahead = (j) => (rest.x[i] - line[j][0]) * tan[j][0] + (rest.y[i] - line[j][1]) * tan[j][1] + (rest.z[i] - line[j][2]) * tan[j][2];
          let j = u; let from = ahead(j); let to = ahead(j + 1);
          for (let hop = 0; hop < 3; hop += 1) {
            if (from < 0 && j > 0) { j -= 1; to = from; from = ahead(j); } else if (to > 0 && j < line.length - 2) { j += 1; from = to; to = ahead(j + 1); } else break;
          }
          const t = clamp(from / (from - to || 1e-9), 0, 1);
          u = (j + t) / (line.length - 1); c = [0, 1, 2].map((e) => line[j][e] + (line[j + 1][e] - line[j][e]) * t);
        }
        if (field.warp) c = field.warp.forward(c);
        index.push(s + i); weight.push(w); centre.push(c[0], c[1], c[2]); along.push(u); apart.push(w > 0.9 ? other[i] : -FAR);
      }
    }
    if (!index.length) return null;
    // Where it joins the body: the middle of its own points deepest in the rest.
    const own = []; for (let i = 0; i < index.length; i += 1) if (apart[i] > -FAR / 2) own.push(i);
    own.sort((i, j) => apart[i] - apart[j]);
    const at = (i) => [P[index[i] * 3], P[index[i] * 3 + 1], P[index[i] * 3 + 2]];
    const some = own.slice(0, Math.max(1, Math.round(own.length * 0.04)));
    const pivot = [0, 1, 2].map((e) => some.reduce((sum, i) => sum + at(i)[e], 0) / Math.max(1, some.length));
    let tip = pivot; let far = 0;
    for (const i of own) { const p = at(i); const d = Math.hypot(p[0] - pivot[0], p[1] - pivot[1], p[2] - pivot[2]); if (d > far) { far = d; tip = p; } }
    const way = new Float32Array(index.length);
    for (let i = 0; i < index.length; i += 1) { const p = at(i); way[i] = far > 0 ? clamp(Math.hypot(p[0] - pivot[0], p[1] - pivot[1], p[2] - pivot[2]) / far, 0, 1) : 0; }
    return { index: Uint32Array.from(index), weight: Float32Array.from(weight), centre: Float32Array.from(centre), along: Float32Array.from(along), way, pivot, tip, length: far };
  }

  // The colours of a flat cut through the solid, as an RGBA picture nx × ny of
  // the rectangle origin + u·U + v·V (u, v from 0 to 1). colors: RGB of each
  // code's cut face, three bytes a code. Where two colours meet runs a fine line.
  // spots: also where each region's patch is widest (for its flag): { region: [u, v, half width in u·U] }.
  function section(field, { origin, U, V: across, nx, ny, colors, line = 0.72, spots = null }) {
    const T = 16; const X = new Float64Array(T * T); const Y = new Float64Array(T * T); const Z = new Float64Array(T * T); const D = new Float64Array(T * T);
    const who = { own: new Int32Array(T * T), mat: new Int32Array(T * T), sec: new Uint8Array(T * T), ready: [] };
    const at = (u, v, e) => origin[e] + U[e] * u + across[e] * v;
    const lu = Math.hypot(...U); const lv = Math.hypot(...across);
    const codes = new Int16Array(nx * ny); const out = new Uint8Array(nx * ny * 4);
    // Alpha is the distance to the skin over a few points' width (half = on it): the cut face ends exactly there.
    const band = 6 * Math.max(lu / nx, lv / ny);
    for (let ty = 0; ty < ny; ty += T) for (let tx = 0; tx < nx; tx += T) {
      const w = Math.min(T, nx - tx); const h = Math.min(T, ny - ty);
      const cu = (tx + w / 2) / nx; const cv = (ty + h / 2) / ny; const r = Math.hypot((w / nx) * lu, (h / ny) * lv) / 2;
      const c = [at(cu, cv, 0), at(cu, cv, 1), at(cu, cv, 2)];
      const tape = prune(field, field.steps, c[0], c[1], c[2], r);
      let n = 0;
      for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) { const u = (tx + i + 0.5) / nx; const v = (ty + j + 0.5) / ny; X[n] = at(u, v, 0); Y[n] = at(u, v, 1); Z[n] = at(u, v, 2); n += 1; }
      evaluate(field, tape.length ? tape : field.steps, X, Y, Z, n, D, who, c[0], c[1], c[2], r + 1e-9);
      n = 0;
      for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1, n += 1) { const p = (ty + j) * nx + tx + i; codes[p] = D[n] < 0 ? who.mat[n] : ~who.mat[n]; out[p * 4 + 3] = Math.round(clamp(0.5 - D[n] / band, 0, 1) * 255); }
    }
    if (spots) {
      // How far each point is from another region, walked over the picture twice.
      const names = field.codes.map((def) => def.region || ""); const far = new Float32Array(nx * ny);
      const name = (p) => (codes[p] < 0 ? null : names[codes[p]]);
      for (let pass = 0; pass < 2; pass += 1) for (let n = 0; n < nx * ny; n += 1) {
        const p = pass ? nx * ny - 1 - n : n; const i = p % nx; const j = (p / nx) | 0;
        if (!name(p)) continue;
        if (!i || !j || i === nx - 1 || j === ny - 1) { far[p] = 1; continue; }
        const s = pass ? -1 : 1; let best = pass ? far[p] : 1e9;
        for (const [q, w] of [[p - s, 1], [p - s * nx, 1], [p - s * nx - s, 1.4], [p - s * nx + s, 1.4]]) { const d = name(q) === name(p) ? far[q] + w : w; if (d < best) best = d; }
        far[p] = best;
      }
      // Of the places wide enough, the one nearest the patch's middle (a side
      // branch is widest where it leaves the trunk, which is not where to point).
      const patch = new Map();
      for (let p = 0; p < nx * ny; p += 1) { const key = name(p); if (!key) continue; let at = patch.get(key); if (!at) { at = { n: 0, x: 0, y: 0, most: 0, best: Infinity }; patch.set(key, at); } at.n += 1; at.x += p % nx; at.y += (p / nx) | 0; if (far[p] > at.most) at.most = far[p]; }
      for (let p = 0; p < nx * ny; p += 1) {
        const key = name(p); if (!key) continue;
        const at = patch.get(key); if (far[p] < at.most * 0.62) continue;
        const i = p % nx; const j = (p / nx) | 0; const d = (i - at.x / at.n) ** 2 + (j - at.y / at.n) ** 2;
        if (d < at.best) { at.best = d; spots[key] = [(i + 0.5) / nx, (j + 0.5) / ny, far[p]]; }
      }
      for (const spot of Object.values(spots)) spot[2] /= nx;
    }
    const differ = (a, b) => { if (a < 0 || b < 0 || a === b) return false; const i = a * 3; const j = b * 3; return Math.abs(colors[i] - colors[j]) + Math.abs(colors[i + 1] - colors[j + 1]) + Math.abs(colors[i + 2] - colors[j + 2]) > 12; };
    for (let j = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1) {
      const p = j * nx + i; const code = codes[p]; const c = (code < 0 ? ~code : code) * 3; const o = p * 4;
      const edge = (i + 1 < nx && differ(code, codes[p + 1])) || (j + 1 < ny && differ(code, codes[p + nx]));
      const k = edge ? line : 1;
      out[o] = colors[c] * k; out[o + 1] = colors[c + 1] * k; out[o + 2] = colors[c + 2] * k;
    }
    return out;
  }

  // ------------------------------------------------------------ the whole job
  const cache = new Map();
  const SHAPE_KEYS = ["ops", "blend", "shell", "inside", "taper", "twist", "bend", "bumps", "axis", "detail"];
  const keyOf = (part) => JSON.stringify(SHAPE_KEYS.map((key) => part[key] ?? null));
  const keep = (key, made) => { cache.set(key, made); if (cache.size > 10) cache.delete(cache.keys().next().value); return made; };
  const cacheKey = (part, detail = part.detail || 1) => `${detail}|${keyOf(part)}`;
  // part: normalized (solid-spec.js). The same solid asked for again is the same object: callers copy what they change.
  // A wall thinner than the cells can hold is drawn as thin as they can; a
  // join rounded by less than a cell is a clean crease (it would come out as teeth).
  function fitted(part, h, field = compile(part), sheets = []) {
    const walls = field.part.shell || (part.ops || []).some((op) => op.wall != null || op.op === "shell");
    const least = h * 0.9;
    const teeth = field.steps.some((step) => step.k > 0 && step.k < least * BLEND);
    return walls || teeth || sheets.length ? compile(part, { minWall: walls ? h * 1.7 : 0, minBlend: teeth ? least : 0, sheets }) : field;
  }
  function build(part, { detail = part.detail || 1 } = {}) {
    const key = cacheKey(part, detail);
    if (cache.has(key)) { const hit = cache.get(key); cache.delete(key); return keep(key, hit); }
    const started = now();
    let field = compile(part);
    if (!field.bounds) return null;
    const sized = plan(field, detail);
    if (!sized) return null;
    const asked = field;
    field = fitted(part, sized.h, field);
    const sheets = field.warp ? [] : thinSheets(field, sized);
    if (sheets.length) field = fitted(part, sized.h, asked, sheets);
    const made = mesh(field, sized);
    if (!made || !made.triangles) return null;
    made.sheets = sheets;
    made.field = field; made.regions = describe(field, made, part); made.notes = field.notes;
    made.stats.ms = now() - started;
    return keep(key, made);
  }

  // ------------------------------------------------------------ off the page
  // A fine solid takes a few hundred milliseconds: in a page it is built in a
  // worker (made from this file's own text, so it needs no address of its
  // own) and the overlay keeps moving. prepare() puts the result in the cache
  // build() reads; with no worker, build() simply does the work itself.
  const worker = {
    source: null, live: null, jobs: new Map(), next: 1, idle: 0, broken: false,
    // Runs inside the worker.
    serve: function serve(Kernel) {
      self.onmessage = ({ data }) => {
        const { id, kind, part, detail, key } = data;
        try {
          const made = Kernel.build(part, { detail });
          if (!made) { self.postMessage({ id, result: null }); return; }
          if (kind === "section") { const picture = Kernel.section(made.field, data.view); self.postMessage({ id, result: picture }, [picture.buffer]); return; }
          if (kind === "skin") {
            const skin = Kernel.skin(made.field, made, key);
            self.postMessage({ id, result: skin }, skin ? [skin.index.buffer, skin.weight.buffer, skin.centre.buffer, skin.along.buffer, skin.way.buffer] : []);
            return;
          }
          const { position, normal, groups, regions, notes, stats, h, triangles, vertices, sheets } = made;
          self.postMessage({ id, result: { position, normal, groups, regions, notes, stats, h, triangles, vertices, sheets } }); // (copied: the worker keeps its own for the skins asked for next)
        } catch (error) { self.postMessage({ id, error: String(error?.message || error) }); }
      };
    },
    ask(job) {
      if (worker.broken || typeof Worker === "undefined" || typeof Blob === "undefined" || typeof URL === "undefined" || !worker.source) return Promise.reject(new Error("no worker here"));
      if (!worker.live) {
        const url = URL.createObjectURL(new Blob([worker.source()], { type: "text/javascript" }));
        try { worker.live = new Worker(url); } catch (error) { worker.broken = true; return Promise.reject(error); }
        const failed = (event) => { worker.broken = true; for (const entry of worker.jobs.values()) entry.reject(new Error(event?.message || "the worker stopped")); worker.jobs.clear(); worker.live?.terminate(); worker.live = null; };
        worker.live.onerror = failed;
        worker.live.onmessage = ({ data }) => { const entry = worker.jobs.get(data.id); worker.jobs.delete(data.id); URL.revokeObjectURL(url); worker.rest(); if (entry) { if (data.error) entry.reject(new Error(data.error)); else entry.resolve(data.result); } };
      }
      clearTimeout(worker.idle);
      const id = worker.next++;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => { if (worker.jobs.has(id)) { worker.jobs.delete(id); reject(new Error("the worker took too long")); } }, 12000);
        const done = (end) => (value) => { clearTimeout(timer); end(value); };
        worker.jobs.set(id, { resolve: done(resolve), reject: done(reject) });
        worker.live.postMessage({ id, ...job });
      });
    },
    // Its memory goes back when nothing has been asked for a while.
    rest() { clearTimeout(worker.idle); if (!worker.jobs.size) worker.idle = setTimeout(() => { if (!worker.jobs.size) { worker.live?.terminate(); worker.live = null; } }, 15000); },
  };
  const plain = (part) => { const out = {}; for (const key of SHAPE_KEYS) if (part[key] !== undefined) out[key] = part[key]; out.id = part.id; return JSON.parse(JSON.stringify(out)); };
  async function prepare(part) {
    const key = cacheKey(part);
    if (cache.has(key)) return true;
    try {
      const made = await worker.ask({ kind: "mesh", part: plain(part), detail: part.detail || 1 });
      if (made) { made.field = fitted(part, made.h, undefined, made.sheets); keep(key, made); }
      return true;
    } catch { return false; } // (build() does it, or says what is wrong)
  }
  async function sectionLater(part, made, view) {
    try { return await worker.ask({ kind: "section", part: plain(part), detail: part.detail || 1, view }); } catch { return section(made.field, view); }
  }
  async function skinLater(part, made, key) {
    try { return await worker.ask({ kind: "skin", part: plain(part), detail: part.detail || 1, key }); } catch { return skin(made.field, made, key); }
  }
  // Its regions without meshing it: their places and lines, no area.
  function outline(part) { const field = compile(part); return field.bounds ? describe(field, { position: [], groups: [] }, part) : []; }
  // A solid's box without meshing it (the checks that run before anything is drawn).
  function roughBox(part) {
    const field = compile(part);
    if (!field.bounds) return null;
    const sized = plan(field, 0.4);
    return sized ? { min: sized.box.slice(0, 3), max: sized.box.slice(3) } : null;
  }

  return { build, prepare, skinLater, sectionLater, worker, outline, roughBox, compile, evaluate, prune, plan, mesh, describe, skin, section, keyOf, euler, apply, mul, invert, BATCH, FAR };
});
