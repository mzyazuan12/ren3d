// Ren 3D solids on the stage: turns the mesh solid.js builds into three.js
// objects for ren-3d.js. One draw call per region and colour over one shared
// set of vertices; a region behaves like a small part of its own (it can be
// flagged, pointed at, lit and moved), a cutaway shows the true section in
// each region's colour, and region motion bends the one skin smoothly.
(function initSolidView(root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.RenSolidView = api;
})(typeof globalThis !== "undefined" ? globalThis : this, () => {
  "use strict";
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const DEG = Math.PI / 180;
  const DIRS = []; for (let x = -1; x < 2; x += 1) for (let y = -1; y < 2; y += 1) for (let z = -1; z < 2; z += 1) if (x || y || z) DIRS.push([x, y, z]);
  const CHUNK = 96; // triangles per ray-test box

  // host: what ren-3d.js lends — { material(part, overrides), track, addMesh(record, mesh), tone(css), mix(a, b, t), linear(css), world }.
  function create(THREE, Kernel, Spec, host) {
    const regions = new Map(); // "heart.aorta" → region record
    const solids = new Set();

    // ---------------------------------------------------------- rays
    // A ray is tested against small boxes of neighbouring triangles first, so
    // flag anchors (dozens of rays at once) stay cheap on a fine mesh.
    function chunksOf(position, index) {
      const count = Math.ceil(index.length / 3 / CHUNK); const boxes = new Float32Array(count * 6);
      for (let c = 0; c < count; c += 1) {
        let x0 = Infinity; let y0 = Infinity; let z0 = Infinity; let x1 = -Infinity; let y1 = -Infinity; let z1 = -Infinity;
        for (let i = c * CHUNK * 3; i < Math.min(index.length, (c + 1) * CHUNK * 3); i += 1) {
          const o = index[i] * 3; const x = position[o]; const y = position[o + 1]; const z = position[o + 2];
          if (x < x0) x0 = x; if (y < y0) y0 = y; if (z < z0) z0 = z; if (x > x1) x1 = x; if (y > y1) y1 = y; if (z > z1) z1 = z;
        }
        boxes.set([x0, y0, z0, x1, y1, z1], c * 6);
      }
      return boxes;
    }
    const inverse = new THREE.Matrix4(); const ray = new THREE.Ray(); const hitPoint = new THREE.Vector3();
    function raycast(mesh, solid, raycaster, hits) {
      const material = mesh.material;
      if (!material) return;
      const { boxes } = mesh.userData.rayData; const index = mesh.geometry.index.array; const P = solid.positions;
      inverse.copy(mesh.matrixWorld).invert(); ray.copy(raycaster.ray).applyMatrix4(inverse);
      const ox = ray.origin.x; const oy = ray.origin.y; const oz = ray.origin.z; const dx = ray.direction.x; const dy = ray.direction.y; const dz = ray.direction.z;
      const ix = 1 / (dx || 1e-12); const iy = 1 / (dy || 1e-12); const iz = 1 / (dz || 1e-12); const slack = solid.slack;
      for (let c = 0; c < boxes.length / 6; c += 1) {
        const o = c * 6;
        const ax = (boxes[o] - slack - ox) * ix; const bx = (boxes[o + 3] + slack - ox) * ix; const ay = (boxes[o + 1] - slack - oy) * iy; const by = (boxes[o + 4] + slack - oy) * iy; const az = (boxes[o + 2] - slack - oz) * iz; const bz = (boxes[o + 5] + slack - oz) * iz;
        const near = Math.max(Math.min(ax, bx), Math.min(ay, by), Math.min(az, bz)); const far = Math.min(Math.max(ax, bx), Math.max(ay, by), Math.max(az, bz));
        if (far < Math.max(0, near)) continue;
        for (let i = c * CHUNK * 3; i < Math.min(index.length, (c + 1) * CHUNK * 3); i += 3) {
          const a = index[i] * 3; const b = index[i + 1] * 3; const d = index[i + 2] * 3;
          const e1x = P[b] - P[a]; const e1y = P[b + 1] - P[a + 1]; const e1z = P[b + 2] - P[a + 2]; const e2x = P[d] - P[a]; const e2y = P[d + 1] - P[a + 1]; const e2z = P[d + 2] - P[a + 2];
          const px = dy * e2z - dz * e2y; const py = dz * e2x - dx * e2z; const pz = dx * e2y - dy * e2x;
          const det = e1x * px + e1y * py + e1z * pz;
          if (det < 1e-18) continue; // (from behind: not seen)
          const tx = ox - P[a]; const ty = oy - P[a + 1]; const tz = oz - P[a + 2];
          const u = tx * px + ty * py + tz * pz; if (u < 0 || u > det) continue;
          const qx = ty * e1z - tz * e1y; const qy = tz * e1x - tx * e1z; const qz = tx * e1y - ty * e1x;
          const v = dx * qx + dy * qy + dz * qz; if (v < 0 || u + v > det) continue;
          const t = (e2x * qx + e2y * qy + e2z * qz) / det; if (t < 0) continue;
          hitPoint.set(ox + dx * t, oy + dy * t, oz + dz * t).applyMatrix4(mesh.matrixWorld);
          const distance = raycaster.ray.origin.distanceTo(hitPoint);
          if (distance < raycaster.near || distance > raycaster.far) continue;
          hits.push({ distance, point: hitPoint.clone(), object: mesh, faceIndex: i / 3, vertex: index[i] });
        }
      }
    }

    // ---------------------------------------------------------- colours
    const DARK = "#2b0d12";
    const metalLike = (preset) => preset === "metal" || preset === "chrome";
    const presetOf = (part) => part.material || (Number(part.blend) > 0 || part.blend === "auto" || part.ops.some((op) => Number(op.blend) > 0) ? "tissue" : "plastic");
    const partColour = (part) => host.tone(part.color || (metalLike(part.material) ? "steel" : "#b9bec6"));
    // The wall of a cavity with no colour of its own: the body's, in shade.
    const insideColour = (css) => host.mix(css, DARK, 0.2);
    // Cut flesh: paler than the skin round it.
    function fleshColour(css) {
      const c = new THREE.Color(); try { c.setStyle(css); } catch { /* keeps white */ }
      const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
      return host.mix(css, "#fff4ee", lum < 0.2 ? 0.42 : lum > 0.75 ? 0.14 : 0.36);
    }
    const hatched = (part) => (part.cutFace ? part.cutFace === "hatch" : metalLike(part.material));
    function groupColour(part, group) {
      const base = group.color ? host.tone(group.color) : partColour(part);
      if (group.kind === "section" && group.given) return base; // (the op's own "inside" colour)
      if (group.kind === "section") return hatched(part) ? host.mix(base, "#ffffff", 0.22) : fleshColour(base);
      return group.kind === "inside" && !group.given ? insideColour(base) : base;
    }
    // Every material's colour on a cut face, three bytes each (solid.js section()).
    function sectionColours(part, field, tints = null) {
      const out = new Uint8Array(field.codes.length * 3); const c = new THREE.Color();
      field.codes.forEach((def, code) => {
        const worn = tints && (tints.get(def.region || "") || tints.get(""));
        if (worn) { try { c.setStyle(host.mix(host.tone(worn), "#ffffff", 0.12)); } catch { c.setRGB(1, 1, 1); } out.set([c.r * 255, c.g * 255, c.b * 255], code * 3); return; }
        const css = def.flesh ? host.tone(def.flesh) : def.color ? host.tone(def.color) : partColour(part);
        try { c.setStyle(def.flesh ? css : hatched(part) ? host.mix(css, "#ffffff", 0.22) : fleshColour(css)); } catch { c.setRGB(1, 1, 1); }
        out.set([c.r * 255, c.g * 255, c.b * 255], code * 3);
      });
      return out;
    }

    // ---------------------------------------------------------- building
    function boxOf(position, index) {
      const box = new THREE.Box3(); const v = new THREE.Vector3();
      for (let i = 0; i < index.length; i += 1) { const o = index[i] * 3; box.expandByPoint(v.set(position[o], position[o + 1], position[o + 2])); }
      return box;
    }

    // Fills a part record with the solid's meshes and regions. Throws when nothing can be built.
    function build(part, record) {
      const made = Kernel.build(part);
      if (!made) throw new Error("the operations leave nothing to draw (check that the cuts and keeps do not remove all of it).");
      const solid = { record, part, made, field: made.field, positions: made.position.slice(), moved: false, slack: 0, position: null, whole: null, cap: null, capKeys: new Map() };
      solid.position = new THREE.BufferAttribute(solid.positions, 3);
      solid.normals = made.normal.slice();
      solid.normal = new THREE.BufferAttribute(solid.normals, 3);
      record.solid = solid;
      solids.add(solid);
      const preset = presetOf(part);
      const geometryOf = (index) => {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", solid.position); geometry.setAttribute("normal", solid.normal);
        geometry.setIndex(new THREE.BufferAttribute(index, 1));
        geometry.boundingBox = boxOf(solid.positions, index);
        geometry.boundingSphere = geometry.boundingBox.getBoundingSphere(new THREE.Sphere());
        return host.track(geometry);
      };
      const byRegion = new Map();
      for (const group of made.groups) {
        const css = groupColour(part, group);
        const flat = group.kind === "section";
        const mat = host.material(part, { color: css, material: flat ? "matte" : preset });
        if (flat) { mat.emissive = host.linear(css); mat.emissiveIntensity = 0.55; mat.color.multiplyScalar(0.5); mat.userData.base.emissive = mat.emissive.clone(); mat.userData.base.emissiveIntensity = 0.55; if (hatched(part)) host.hatch?.(mat); }
        const mesh = new THREE.Mesh(geometryOf(group.index), mat);
        mesh.userData.rayData = { boxes: chunksOf(solid.positions, group.index) };
        mesh.raycast = (raycaster, hits) => raycast(mesh, solid, raycaster, hits);
        // The pen draws one line round each colour, not round each op (ink.js).
        mesh.userData.inkKey = `${part.id}|${flat ? "section" : css}`;
        mesh.userData.solidKind = group.kind;
        if (flat) mesh.userData.inkEdge = true;
        if (group.region) { mesh.userData.regionKey = group.region; if (!byRegion.has(group.region)) byRegion.set(group.region, []); byRegion.get(group.region).push(mesh); }
        host.addMesh(record, mesh);
        record.node.add(mesh);
      }
      // All of it as one closed mesh, for the cut faces.
      solid.wholeIndex = () => { let total = 0; for (const group of made.groups) total += group.index.length; const all = new Uint32Array(total); let at = 0; for (const group of made.groups) { all.set(group.index, at); at += group.index.length; } return all; };
      solid.geometryOf = geometryOf;
      record.anchors = record.anchors || {};
      record.book ||= new Map(); // (operations without a name have no region: an empty book)
      for (const region of record.book.values()) Object.assign(region, { absent: true, meshes: [], solids: [] });
      for (const info of made.regions) enter(record, info, byRegion.get(info.key) || []);
      return solid;
    }
    // A region keeps its record when its solid is fused again (more operations
    // joined it, or were taken back), so flags and motion on it go on.
    function enter(record, info, meshes, absent = false) {
      const ref = `${record.id}.${info.id}`;
      let region = record.book.get(info.key);
      if (!region) { region = regionRecord(record, info, meshes, ref); record.book.set(info.key, region); regions.set(ref, region); }
      else Object.assign(region, { region: info, meshes, solids: meshes, skin: null, ownScreenBox: null, silSamples: null });
      region.absent = absent;
      for (const mesh of meshes) mesh.userData.regionRef = ref;
      // Cables, wires and links end at a region as at a kit's anchor.
      const line = info.lines[0];
      const end = info.cavity || !line ? info.centre : line[line.length - 1];
      record.anchors = record.anchors || {};
      record.anchors[info.id] = { at: end };
    }
    // The regions a solid will have once more operations join it: known at
    // once (a flag, a flow's way, a motion may name them), drawn when they are.
    function expect(record, part) { for (const info of Kernel.outline(part)) if (!record.book.has(info.key)) enter(record, info, [], true); }

    // A region looks like a part to the labels, the camera and the animations:
    // it shares its solid's place and state and has its own meshes and motion.
    function regionRecord(owner, info, meshes, ref) {
      const region = Object.create(owner);
      const spec = Object.create(owner.spec);
      Object.assign(spec, { id: ref, shape: "region", label: info.label || undefined, name: info.name, repeat: undefined, info: undefined });
      return Object.assign(region, {
        id: ref, region: info, owner, spec, meshes, solids: meshes, parent: owner, caps: [], lines: [], children: [], drivers: {}, anchors: {}, anchor: null,
        ownScreenBox: null, silSamples: null, silBudget: null, silhouette: null,
        animPos: new THREE.Vector3(), animQuat: new THREE.Quaternion(), animScale: new THREE.Vector3(1, 1, 1), animOpacity: 1, orbitPos: null, beats: [],
        skin: null,
      });
    }

    // Points spread over the resting skin (of a region: its own), with its outermost ones.
    function samples(record, budget) {
      const P = record.solid.made.position; const out = []; const far = new Map();
      const step = Math.max(1, Math.floor(record.meshes.reduce((sum, mesh) => sum + mesh.geometry.index.count, 0) / budget));
      let at = 0;
      for (const mesh of record.meshes) {
        const index = mesh.geometry.index.array;
        for (let i = 0; i < index.length; i += 1, at += 1) {
          const o = index[i] * 3;
          for (let d = 0; d < DIRS.length; d += 1) { const s = DIRS[d][0] * P[o] + DIRS[d][1] * P[o + 1] + DIRS[d][2] * P[o + 2]; const best = far.get(d); if (!best || s > best[0]) far.set(d, [s, o]); }
          if (at % step === 0) out.push(new THREE.Vector3(P[o], P[o + 1], P[o + 2]));
        }
      }
      for (const [, o] of far.values()) out.push(new THREE.Vector3(P[o], P[o + 1], P[o + 2]));
      return out;
    }

    function drop(solid) {
      for (const entry of solid.capKeys.values()) entry.texture?.dispose();
      solids.delete(solid);
    }
    function forget(record) {
      // (a corrected part under the same id may have its own regions there by now)
      for (const region of record.book?.values() || []) if (regions.get(region.id) === region) regions.delete(region.id);
      if (record.solid) drop(record.solid);
    }

    // ---------------------------------------------------------- region motion
    // (how far each vertex goes along comes from the worker: the motion starts when it is there)
    function skinOf(region) {
      if (region.skin === null) {
        region.skin = false;
        const { solid } = region.owner;
        Kernel.skinLater(solid.part, solid.made, region.region.key).then((skin) => { if (skin) { region.skin = skin; host.wake?.(); } }, () => {});
      }
      return region.skin;
    }
    function resetMotion() {
      for (const region of regions.values()) { region.animPos.set(0, 0, 0); region.animQuat.identity(); region.animScale.set(1, 1, 1); region.animOpacity = 1; region.orbitPos = null; region.beats.length = 0; }
    }
    // One cyclic motion of a region this frame (from updateAnimations).
    const REGION_BEATS = new Set(["squeeze", "fill", "wave", "bend", "pulse", "rock"]);
    function beat(region, anim, seconds) {
      const turn = (seconds * anim.rpm) / 60 + (anim.phase || 0) / 360;
      region.beats.push({ type: anim.type, turn, amount: Number(anim.amount) || 0, angle: Number(anim.angle) || 0, axis: anim.axis || [0, 0, 1] });
    }
    const q = new THREE.Quaternion(); const qi = new THREE.Quaternion(); const v = new THREE.Vector3(); const n = new THREE.Vector3(); const axis = new THREE.Vector3();
    const still = (region) => !region.beats.length && region.animPos.lengthSq() === 0 && Math.abs(region.animQuat.w) > 1 - 1e-9 && region.animScale.x === 1 && region.animScale.y === 1 && region.animScale.z === 1 && region.grow === undefined;
    // Moves the skin of every solid whose regions move. Returns true when a mesh changed.
    function deform() {
      let changed = false;
      for (const solid of solids) {
        const moving = [...solid.record.book.values()].filter((region) => !region.absent && !still(region) && skinOf(region));
        if (!moving.length && !solid.moved) continue;
        const P = solid.positions; const N = solid.normals; const P0 = solid.made.position; const N0 = solid.made.normal;
        P.set(P0); N.set(N0);
        let reach = 0;
        for (const region of moving) {
          const { index, weight, centre, along, way, pivot, length } = region.skin;
          let sx = region.animScale.x - 1; let sy = region.animScale.y - 1; let sz = region.animScale.z - 1;
          const waves = []; const bends = [];
          for (const b of region.beats) {
            // Out and back once a turn, at rest at phase 0.
            const swell = 0.5 - 0.5 * Math.cos(b.turn * Math.PI * 2);
            if (b.type === "squeeze") { sx -= b.amount * swell; sy -= b.amount * swell; sz -= b.amount * swell; }
            else if (b.type === "fill") { sx += b.amount * swell; sy += b.amount * swell; sz += b.amount * swell; }
            else if (b.type === "pulse") { const k = b.amount * Math.sin(b.turn * Math.PI * 2); sx += k; sy += k; sz += k; }
            else if (b.type === "wave") waves.push(b);
            else bends.push({ angle: b.angle * DEG * Math.sin(b.turn * Math.PI * 2), axis: b.axis });
          }
          const turned = Math.abs(region.animQuat.w) < 1 - 1e-9;
          const mx = region.animPos.x; const my = region.animPos.y; const mz = region.animPos.z;
          const grow = region.grow;
          for (let i = 0; i < index.length; i += 1) {
            const o = index[i] * 3; const w = weight[i];
            let x = P[o]; let y = P[o + 1]; let z = P[o + 2];
            if (grow !== undefined && grow < 1) {
              // Growing out of the body: its far end comes out of where it joins, which stays in place.
              const t = clamp((way[i] - 0.04) / 0.3, 0, 1); const k = (w > 0.6 ? (w - 0.6) / 0.4 : 0) * (1 - grow) * t * t * (3 - 2 * t); x += (pivot[0] - x) * k; y += (pivot[1] - y) * k; z += (pivot[2] - z) * k;
            }
            let ax = sx; let ay = sy; let az = sz;
            for (const b of waves) { const d = ((along[i] - b.turn) % 1 + 1) % 1; const bump = Math.exp(-((d - 0.5) ** 2) * 60) * b.amount; ax += bump; ay += bump; az += bump; }
            if (ax || ay || az) { const c = i * 3; x += (x - centre[c]) * ax * w; y += (y - centre[c + 1]) * ay * w; z += (z - centre[c + 2]) * az * w; }
            for (const b of bends) {
              // More the farther out: a tail bends, it does not swing like a door.
              axis.set(b.axis[0], b.axis[1], b.axis[2]).normalize();
              q.setFromAxisAngle(axis, b.angle * w * (0.25 + 0.75 * way[i]) * Math.min(1, way[i] * 3));
              v.set(x - pivot[0], y - pivot[1], z - pivot[2]).applyQuaternion(q); x = v.x + pivot[0]; y = v.y + pivot[1]; z = v.z + pivot[2];
              n.set(N[o], N[o + 1], N[o + 2]).applyQuaternion(q); N[o] = n.x; N[o + 1] = n.y; N[o + 2] = n.z;
            }
            if (turned) {
              q.copy(qi).slerp(region.animQuat, w);
              v.set(x - pivot[0], y - pivot[1], z - pivot[2]).applyQuaternion(q); x = v.x + pivot[0]; y = v.y + pivot[1]; z = v.z + pivot[2];
              n.set(N[o], N[o + 1], N[o + 2]).applyQuaternion(q); N[o] = n.x; N[o + 1] = n.y; N[o + 2] = n.z;
            }
            P[o] = x + mx * w; P[o + 1] = y + my * w; P[o + 2] = z + mz * w;
          }
          const swing = Math.max(0, ...bends.map((b) => Math.abs(b.angle)), turned ? 2 * Math.acos(clamp(Math.abs(region.animQuat.w), 0, 1)) : 0);
          reach = Math.max(reach, length * Math.min(1, swing) + Math.max(Math.abs(sx), Math.abs(sy), Math.abs(sz), ...waves.map((b) => b.amount)) * (region.region.radius || length) + region.animPos.length() + (grow !== undefined ? length : 0));
        }
        solid.moved = moving.length > 0;
        solid.slack = reach;
        solid.position.needsUpdate = true; solid.normal.needsUpdate = true;
        changed = true;
      }
      return changed;
    }
    // Where a point of the resting skin is now: carried by its nearest vertex.
    function vertexNow(solid, vertex, out) { const o = vertex * 3; return out.set(solid.positions[o], solid.positions[o + 1], solid.positions[o + 2]); }

    // ---------------------------------------------------------- the cut face
    // The back faces of a cut solid stand in for its cut face (as for other
    // parts), but coloured from a picture of the true section: each region in
    // its own flesh colour, with its skin as a fine rim.
    const capUniforms = () => ({ map: { value: null }, o: { value: new THREE.Vector3() }, u: { value: new THREE.Vector3(1, 0, 0) }, v: { value: new THREE.Vector3(0, 1, 0) }, inv: { value: new THREE.Matrix4() }, exact: { value: 1 } });
    function capFor(record, clippingPlanes, plane, makeMaterial) {
      const solid = record.solid;
      if (!solid.whole) solid.whole = solid.geometryOf(solid.wholeIndex());
      const hatch = hatched(solid.part);
      const uniforms = capUniforms();
      const mat = makeMaterial(partColour(solid.part), clippingPlanes, plane, { hatch, flesh: uniforms });
      const cap = new THREE.Mesh(solid.whole, mat);
      cap.raycast = () => {};
      cap.userData.capUniforms = mat.userData.capUniforms;
      cap.userData.noFit = true; cap.userData.isCap = true; cap.userData.partId = record.id;
      const entry = { cap, plane, uniforms, solid, key: 0, texture: null, at: 0, constant: 0, sharp: false };
      solid.capKeys.set(plane, entry);
      return cap;
    }
    // A region (or, with no key, the whole solid) changes colour: so does its cut face.
    function tint(record, key, css) {
      const solid = record.solid; if (!solid) return;
      record.tints ||= new Map();
      if ((record.tints.get(key) || null) === (css || null)) return;
      if (css) record.tints.set(key, css); else record.tints.delete(key);
      solid.colors = null;
      for (const entry of solid.capKeys.values()) { entry.constant = NaN; entry.at = 0; }
      host.wake?.();
    }
    const local = new THREE.Plane(); const nodeInverse = new THREE.Matrix4();
    // Per frame: the section pictures follow their planes. A small picture is
    // drawn at once, so a sweeping cut always shows its colours; the sharp one
    // comes from the worker when the plane has stopped.
    const QUICK = 112; const SHARP = 720;
    function updateCaps(now) {
      let waiting = false;
      for (const solid of solids) {
        for (const entry of solid.capKeys.values()) {
          if (!entry.cap.visible || !solid.record.visible || !Number.isFinite(entry.plane.constant) || Math.abs(entry.plane.constant) > 1e5) continue;
          nodeInverse.copy(solid.record.node.matrixWorld).invert();
          entry.uniforms.inv.value.copy(nodeInverse);
          entry.uniforms.exact.value = solid.moved ? 0 : 1;
          local.copy(entry.plane).applyMatrix4(nodeInverse);
          // (compared as numbers: on a turning figure the plane trembles in its last digits)
          const still = entry.key && entry.normal.distanceToSquared(local.normal) < 4e-6 && Math.abs(entry.constant - local.constant) < solid.made.h * 0.12;
          if (still) {
            if (!entry.sharp) { if (now - entry.at > 130) { entry.sharp = true; sharpen(solid, entry); } else waiting = true; }
            continue;
          }
          if (entry.key && now - entry.at < 60) { waiting = true; continue; }
          entry.at = now; entry.key = (entry.key || 0) + 1; entry.constant = local.constant; entry.sharp = false; waiting = true;
          const view = viewOf(solid, QUICK); view.spots = {};
          show(entry, view, Kernel.section(solid.field, view));
          entry.view = view; entry.normal = local.normal.clone();
        }
      }
      return waiting;
    }
    // The middle of a region's widest patch on the cut face shown now (in the world), and a point on its rim.
    // Is there matter of it at a point of the scene?
    const one = [0, 1, 2, 3].map(() => new Float64Array(1)); const spot3 = new THREE.Vector3();
    function fills(solid, point) {
      solid.record.node.worldToLocal(spot3.copy(point));
      const b = solid.made.field.bounds; if (spot3.x < b[0] || spot3.y < b[1] || spot3.z < b[2] || spot3.x > b[3] || spot3.y > b[4] || spot3.z > b[5]) return false;
      one[0][0] = spot3.x; one[1][0] = spot3.y; one[2][0] = spot3.z;
      Kernel.evaluate(solid.made.field, solid.made.field.steps, one[0], one[1], one[2], 1, one[3]);
      return one[3][0] < 0;
    }
    function cutSpot(region) {
      const { solid } = region.owner; const key = region.region.key;
      for (const entry of solid.capKeys.values()) {
        const spot = entry.cap.visible && entry.view && Math.abs(entry.plane.constant) < 1e5 ? entry.view.spots[key] : null;
        if (!spot) continue;
        const at = (u, v) => new THREE.Vector3().fromArray(entry.view.origin).addScaledVector(new THREE.Vector3().fromArray(entry.view.U), u).addScaledVector(new THREE.Vector3().fromArray(entry.view.V), v).addScaledVector(entry.normal, solid.made.h * 0.02);
        const place = (p) => solid.record.node.localToWorld(p);
        return { point: place(at(spot[0], spot[1])), rim: place(at(spot[0] + spot[2], spot[1])), normal: entry.normal.clone().negate().transformDirection(solid.record.node.matrixWorld) };
      }
      return null;
    }
    function sharpen(solid, entry) {
      const { key } = entry; const view = viewOf(solid, SHARP);
      Kernel.sectionLater(solid.part, solid.made, view).then((data) => { if (data && entry.key === key && solids.has(solid)) { show(entry, view, data); host.wake?.(); } }, () => {});
    }
    // The rectangle of the local cut plane that covers the solid.
    function viewOf(solid, size) {
      const b = solid.field.bounds; const normal = local.normal;
      const u = Math.abs(normal.y) < 0.9 ? new THREE.Vector3(0, 1, 0).cross(normal).normalize() : new THREE.Vector3(1, 0, 0).cross(normal).normalize();
      const w = new THREE.Vector3().crossVectors(normal, u).normalize();
      let u0 = Infinity; let u1 = -Infinity; let w0 = Infinity; let w1 = -Infinity; const p = new THREE.Vector3();
      for (let i = 0; i < 8; i += 1) { p.set(b[i & 1 ? 3 : 0], b[i & 2 ? 4 : 1], b[i & 4 ? 5 : 2]); const a = p.dot(u); const c = p.dot(w); u0 = Math.min(u0, a); u1 = Math.max(u1, a); w0 = Math.min(w0, c); w1 = Math.max(w1, c); }
      const long = Math.max(u1 - u0, w1 - w0);
      solid.colors ||= sectionColours(solid.part, solid.field, solid.record.tints?.size ? solid.record.tints : null);
      return {
        origin: normal.clone().multiplyScalar(-local.constant).addScaledVector(u, u0).addScaledVector(w, w0).toArray(),
        U: u.multiplyScalar(u1 - u0).toArray(), V: w.multiplyScalar(w1 - w0).toArray(),
        nx: Math.max(16, Math.round((size * (u1 - u0)) / long)), ny: Math.max(16, Math.round((size * (w1 - w0)) / long)), colors: solid.colors,
      };
    }
    function show(entry, view, data) {
      const texture = new THREE.DataTexture(data, view.nx, view.ny, THREE.RGBAFormat, THREE.UnsignedByteType);
      texture.magFilter = THREE.LinearFilter; texture.minFilter = THREE.LinearFilter; texture.needsUpdate = true;
      entry.texture?.dispose();
      entry.texture = texture;
      entry.uniforms.map.value = texture;
      entry.uniforms.o.value.fromArray(view.origin);
      for (const [name, axis] of [["u", view.U], ["v", view.V]]) { const length = Math.hypot(...axis); entry.uniforms[name].value.fromArray(axis).divideScalar(length * length); }
    }
    function dispose() { for (const solid of solids) for (const entry of solid.capKeys.values()) entry.texture?.dispose(); }

    // ---------------------------------------------------------- routes
    // A path through regions in order, in the solid's own frame: a tube is
    // followed along its middle, a chamber passed through its centre.
    function route(refs, toWorld) {
      const pieces = [];
      for (const ref of refs) {
        if (Array.isArray(ref)) { pieces.push([new THREE.Vector3(Number(ref[0]) || 0, Number(ref[1]) || 0, Number(ref[2]) || 0)]); continue; }
        const region = regions.get(ref);
        if (!region) { const at = toWorld.centre(ref); if (at) pieces.push([at]); continue; }
        const info = region.region; const place = (p) => toWorld.point(region.owner, new THREE.Vector3(...p));
        // (a branching vessel is followed along its longest run)
        const run = (line) => { let sum = 0; for (let i = 1; i < line.length; i += 1) sum += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1], line[i][2] - line[i - 1][2]); return sum; };
        const line = info.lines.slice().sort((a, b) => run(b) - run(a))[0];
        if (line) { const step = Math.max(1, Math.floor(line.length / 9)); const points = line.filter((_, i) => i % step === 0 || i === line.length - 1).map(place); pieces.push(points); } else pieces.push([place(info.centre)]);
      }
      // Each tube turned so it starts near the piece before it (the first by the one after).
      const ends = (piece) => [piece[0], piece[piece.length - 1]];
      for (let i = 0; i < pieces.length; i += 1) {
        if (pieces[i].length < 2) continue;
        const [a, z] = ends(pieces[i]);
        if (i > 0) { const from = pieces[i - 1][pieces[i - 1].length - 1]; if (from.distanceTo(z) < from.distanceTo(a)) pieces[i].reverse(); } else if (pieces[1]) { const near = (p) => Math.min(...ends(pieces[1]).map((other) => other.distanceTo(p))); if (near(a) < near(z)) pieces[0].reverse(); }
      }
      const out = []; for (const piece of pieces) for (const p of piece) if (!out.length || out[out.length - 1].distanceTo(p) > 1e-6) out.push(p);
      return out;
    }

    function find(name) {
      if (regions.has(name)) return regions.get(name);
      const specs = new Map([...solids].map((solid) => [solid.part.id, solid.part]));
      const hit = Spec.resolve(name, specs);
      return hit ? regions.get(hit.id) || null : null;
    }

    return { build, tint, forget, drop, expect, samples, regions, solids, find, route, beat, deform, resetMotion, REGION_BEATS, capFor, updateCaps, vertexNow, skinOf, hatched, presetOf, dispose, cutSpot, fills };
  }

  return { create };
});
