// The 3D engine's parametric kits and the model timeline: every kit builds
// real geometry from its defaults, odd values fall back with a warning, and
// steps (build, assemble, set a driver) normalize the way lessons use them.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const RENDERER = path.join(__dirname, "..", "src");
const THREE = require(path.join(RENDERER, "vendor/three/three.min.js"));
global.THREE = THREE;
vm.runInThisContext(fs.readFileSync(path.join(RENDERER, "vendor/three/RoundedBoxGeometry.js"), "utf8"));
const KitSchema = require(path.join(RENDERER, "ren3d/kit-schema.js"));
const Geo = require(path.join(RENDERER, "ren3d/geo.js"))(THREE);
const Kits = require(path.join(RENDERER, "ren3d/kits.js"))(THREE, Geo);
const Spec = require(path.join(RENDERER, "model3d-spec.js"));

function geometryStats(pieces) {
  let vertices = 0;
  const box = new THREE.Box3();
  for (const piece of pieces) {
    const position = piece.geometry?.getAttribute?.("position");
    assert.ok(position, `a piece without positions (${piece.name || piece.material})`);
    for (let i = 0; i < position.array.length; i += 1) assert.ok(Number.isFinite(position.array[i]), "a NaN vertex");
    vertices += position.count;
    piece.geometry.computeBoundingBox();
    if (piece.geometry.boundingBox && !piece.geometry.boundingBox.isEmpty()) box.union(piece.geometry.boundingBox);
  }
  return { vertices, size: box.getSize(new THREE.Vector3()) };
}

test("every part kit builds visible geometry from its defaults", () => {
  const built = [];
  for (const name of KitSchema.names) {
    if (KitSchema.ENGINE_KITS.includes(name)) continue; // link and flow are made by the engine from other parts
    // Names shared with plain solids are kits when their own field is given.
    const own = { block: { text: "A" }, shaft: { length: 2 }, wire: { path: [[0, 0, 0], [1, 0, 0]] }, beam: { profile: "I" }, tokens: { texts: ["The", "cat"] } }[name] || {};
    const normalized = Spec.normalizeModelSpec({ parts: [{ id: "p", shape: name, ...own }] });
    assert.deepEqual(normalized.errors, [], name);
    const part = normalized.spec.parts[0];
    assert.equal(part.shape, name);
    const result = Kits.build(part, {});
    assert.ok(result && Array.isArray(result.pieces) && result.pieces.length, `${name} built no pieces`);
    const stats = geometryStats(result.pieces);
    assert.ok(stats.vertices >= 8, `${name} has ${stats.vertices} vertices`);
    assert.ok(stats.size.length() > 0, `${name} has no extent`);
    built.push(name);
  }
  assert.ok(built.length >= 40, `only ${built.length} kits`);
});

test("kits take their typed fields, aliases and hints, and bad values fall back with a warning", () => {
  const result = Spec.normalizeModelSpec({ units: "mm", parts: [
    { id: "board", shape: "motherboard", size: [85, 56] },
    { id: "eth", shape: "ethernet", on: "board", at: [33, 18] },
    { id: "cpu", shape: "soc", size: [15, 15], pins: "lots", on: "board" },
    { id: "fan", shape: "propeller", radius: -3 },
    { id: "vein", shape: "vein", path: [[0, 0, 0], [1, 1, 0], [2, 1, 1]] },
  ] });
  const byId = Object.fromEntries(result.spec.parts.map((part) => [part.id, part]));
  assert.equal(byId.board.shape, "pcb");
  assert.deepEqual(byId.board.size, [85, 56]);
  assert.equal(byId.eth.shape, "connector");
  assert.equal(byId.eth.kind, "rj45");
  assert.equal(byId.cpu.shape, "chip");
  assert.equal(byId.cpu.lid, true);
  assert.equal(byId.cpu.pins, undefined);
  assert.equal(byId.fan.shape, "rotor");
  assert.equal(byId.fan.blades, 3);
  assert.equal(byId.fan.radius, undefined);
  assert.equal(byId.vein.shape, "vessel");
  assert.equal(byId.vein.path.length, 3);
  const warnings = result.warnings.join(" ");
  assert.match(warnings, /part "cpu"\.pins "lots" is not a number/);
  assert.match(warnings, /part "fan"\.radius -3 is not a number above 0/);
  // A kit with a driver and an anchor (the flat-cable socket) and a cable
  // laid into it build without a scene.
  const socket = Kits.build(Spec.normalizeModelSpec({ parts: [{ id: "csi", shape: "fpc", pins: 22, latch: 1 }] }).spec.parts[0], {});
  assert.ok(socket.drivers?.latch, "fpc has a latch driver");
  assert.ok(socket.anchors?.slot, "fpc has a slot anchor");
  const blob = Kits.build(Spec.normalizeModelSpec({ parts: [{ id: "h", shape: "organ", balls: [[0, 0, 0, 1], [1.2, 0.3, 0, 0.8]], holes: [[0.2, 0, 0, 0.4]] }] }).spec.parts[0], {});
  assert.ok(geometryStats(blob.pieces).vertices > 200, "an organ is a real surface");
});

test("model steps normalize: build, assemble from start, drivers, moves and unknown ids", () => {
  const result = Spec.normalizeModelSpec({ units: "mm", parts: [
    { id: "board", shape: "pcb", size: [85, 56] },
    { id: "csi", shape: "fpc", pins: 22, on: "board", at: [7, 19] },
    { id: "cam", shape: "pcb", size: [25, 24], start: [0, 30, 0] },
  ], steps: [
    { id: "open", set: { "csi.latch": "open" } },
    { id: "insert", assemble: ["cam"], ms: 1.5 },
    { id: "lock", set: { "csi.latch": "closed" }, turn: { cam: [0, 90, 0] }, move: { nothing: [0, 1, 0] } },
    { id: "more", build: [{ id: "lens", shape: "lens", on: "cam" }], focus: ["lens"] },
    { id: "ghost", assemble: ["nobody"] },
  ] });
  const steps = Object.fromEntries(result.spec.steps.map((step) => [step.id, step]));
  assert.deepEqual(steps.open.set, { "csi.latch": 1 });
  assert.deepEqual(steps.insert.assemble, ["cam"]);
  assert.equal(steps.insert.ms, 1500);
  assert.deepEqual(steps.lock.set, { "csi.latch": 0 });
  assert.deepEqual(steps.lock.turn, { cam: [0, 90, 0] });
  assert.equal(steps.lock.move, undefined);
  assert.equal(steps.more.build[0].id, "lens");
  assert.equal(steps.more.build[0].shape, "lens");
  assert.equal(steps.ghost.assemble, undefined);
  assert.deepEqual(result.spec.parts.find((part) => part.id === "cam").start, [0, 30, 0]);
  const warnings = result.warnings.join(" ");
  assert.match(warnings, /steps\.lock\.move names "nothing", not a part id/);
  assert.match(warnings, /steps\.ghost\.assemble names "nobody", not part ids/);
  assert.equal(result.deferred, undefined);
});

test("a lesson model may name parts its later steps build (deferred), and built parts may sit on earlier ones", () => {
  const lesson = Spec.normalizeModelSpec({ defer: true, parts: [{ id: "board", shape: "pcb", size: [120, 80] }], steps: [{ id: "open", set: { "slot.latch": 1 } }, { id: "insert", assemble: ["ssd"], focus: ["ssd"] }] });
  assert.deepEqual(lesson.warnings, []);
  assert.deepEqual(lesson.deferred.sort(), ["slot", "ssd"]);
  assert.deepEqual(lesson.spec.steps.find((step) => step.id === "insert").assemble, ["ssd"]);
  // Parts added later: "on" and "parent" may name parts that already exist.
  const later = Spec.normalizeModelSpec({ known: ["board", "cam"], parts: [{ id: "ssd", shape: "pcb", size: [42, 22], on: "board", at: [36, 20] }, { id: "lens", shape: "lens", parent: "cam" }] });
  assert.deepEqual(later.warnings, []);
  assert.equal(later.spec.parts[0].on, "board");
  assert.equal(later.spec.parts[1].parent, "cam");
});

test("the guide's examples render-ready: valid, labelled, physical ones in real units with steps", () => {
  const examples = [...Spec.MODEL_GUIDE.matchAll(/^Example, ([^:]+): (\{.*\})$/gm)].map((match) => [match[1], JSON.parse(match[2])]);
  assert.ok(examples.length >= 3 && examples.length <= 5, `${examples.length} examples`);
  for (const [name, example] of examples) {
    const result = Spec.normalizeModelSpec(example);
    assert.deepEqual([...result.errors, ...result.warnings, ...result.repairs], [], name);
    assert.ok(result.spec.parts.filter((part) => part.label).length >= 3, `${name}: label the parts`);
  }
  const physical = examples.filter(([, example]) => example.units);
  assert.ok(physical.length >= 2);
  assert.ok(physical.filter(([, example]) => example.steps?.length >= 2).length >= 2, "the examples show how things work or go together");
  // It rides in every teaching prompt: keep it compact.
  assert.ok(Spec.MODEL_GUIDE.length <= 9000, `MODEL_GUIDE is ${Spec.MODEL_GUIDE.length} chars`);
});

test("a plain cylinder named for a detailed part becomes that kit; unnamed and hollow ones stay", () => {
  const result = Spec.normalizeModelSpec({ units: "mm", parts: [
    { id: "piston", shape: "cylinder", radius: 25, height: 22, axis: "y", label: "Piston" },
    { id: "rear_wheel", shape: "cylinder", radius: 30, height: 20, axis: "z" },
    { id: "bore", shape: "cylinder", radius: 26, height: 110 },
    { id: "motor_pipe", shape: "cylinder", radius: 2, height: 5, hollow: true },
  ] });
  const byId = Object.fromEntries(result.spec.parts.map((part) => [part.id, part]));
  assert.deepEqual([byId.piston.shape, byId.piston.radius, byId.piston.height, byId.piston.axis], ["piston", 25, 22, "y"]);
  assert.deepEqual([byId.rear_wheel.shape, byId.rear_wheel.radius, byId.rear_wheel.width], ["wheel", 30, 20]);
  assert.equal(byId.bore.shape, "cylinder");
  assert.equal(byId.motor_pipe.shape, "cylinder");
  assert.match(result.repairs.join(" "), /plain cylinder named "piston" is drawn with the piston kit/);
  assert.ok(Kits.build(byId.piston, {}).pieces.length > 1);
});

test("a step can only set a driver the part has; anything else is moved or turned", () => {
  const result = Spec.normalizeModelSpec({ parts: [{ id: "v", shape: "cylinder" }, { id: "csi", shape: "fpc" }], steps: [{ id: "a", set: { "v.driver": 1, "csi.latch": "open", "csi.lid": 1 } }] });
  assert.deepEqual(result.spec.steps[0].set, { "csi.latch": 1 });
  assert.match(result.warnings.join(" "), /a cylinder has no driver "driver"; move or turn the part instead/);
  assert.match(result.warnings.join(" "), /a fpc has no driver "lid" \(it has "csi\.latch"\)/);
});

test("aero and organic building blocks: a few numbers give the whole shape", () => {
  const build = (part) => Kits.build(Spec.normalizeModelSpec({ parts: [part] }).spec.parts[0], {});
  const body = build({ id: "f", shape: "fuselage", length: 15, width: 2.4, height: 2, chine: 0.6 });
  assert.ok(body.pieces.length >= 4, "body, canopy and two intakes");
  assert.ok(body.anchors.cockpit && body.anchors.nose);
  const nozzle = build({ id: "n", shape: "exhaust_nozzle", radius: 0.5, vector: 1 });
  assert.ok(nozzle.drivers.vector, "the nozzle turns down");
  const heart = build({ id: "h", shape: "organ", size: [9, 12, 7], apex: 0.7, lobes: [[-0.45, 0.55, 0, 0.45]], ears: [[-0.7, 0.5, 0.4, 0.25]], chambers: [[-0.3, -0.15, 0, 0.42], [0.32, -0.15, 0, 0.45]] });
  assert.ok(geometryStats(heart.pieces).vertices > 500);
  const tree = build({ id: "a", shape: "vessel", path: [[0, 0, 0], [0, 3, 0], [-2, 4, 0]], radius: 0.8, branches: [[[0, 3, 0], [0, 5, 0]], { path: [[-1, 3.8, 0], [-1, 5.5, 0]], radius: 0.3 }] });
  assert.equal(tree.pieces.length, 3, "trunk and two branches");
  const tails = Spec.normalizeModelSpec({ parts: [{ id: "t", shape: "wing", span: 2.4, dihedral: 62, gap: 1.2 }] }).spec.parts[0];
  assert.ok(geometryStats(build(tails).pieces).size.z > 2, "canted tails come as a pair");
});

test("eyewear, explicit PCB pads and wire waypoints survive normalization and build finite geometry", () => {
  const parts = [
    { id: "frame", shape: "glasses", width: 140, lensWidth: 51, lensHeight: 38 },
    { id: "board", shape: "pcb", size: [18, 12], pads: [{ id: "P1", at: [-5, 2] }, { id: "P2", at: [5, 2] }],
      tracks: [{ path: [[-5, 2], [0, 4], [5, 2]], width: 0.3 }] },
    { id: "wire", shape: "wire", from: "board.P1", to: "board.P2", path: [[0, 6, 2]] },
    { id: "direct", shape: "wire", from: "board.P1", to: "board.P2" },
  ];
  const model = Spec.normalizeModelSpec({ units: "mm", parts });
  assert.deepEqual(model.errors, []);
  const [frame, board, wire, direct] = model.spec.parts;
  assert.equal(frame.shape, "eyewear"); assert.equal(frame.lensWidth, 51);
  const glasses = Kits.build(frame, { mm: 1 });
  assert.equal(glasses.pieces.filter(piece => piece.material === "glass").length, 2);
  assert.ok(geometryStats(glasses.pieces).size.z > 100);
  const pcb = Kits.build(board, { mm: 1 });
  assert.equal(Kits.build({ shape: "pcb", size: [85, 56] }, { mm: 1 }).pieces.length, 1, "an unspecified board has no invented mounting holes or traces");
  assert.equal(pcb.anchors.P1.at[0], -5); assert.equal(pcb.anchors.P2.at[2], 2);
  assert.ok(geometryStats(pcb.pieces).vertices > 0);
  assert.equal(direct.shape, "wire"); assert.deepEqual(wire.path, [[0, 6, 2]]);
  assert.ok(geometryStats(Kits.build({ ...wire, from: pcb.anchors.P1.at, to: pcb.anchors.P2.at }, { mm: 1 }).pieces).size.y > 4);
  assert.match(Spec.normalizeModelSpec({ parts: [...parts, { id: "bad", shape: "wire", from: "board.P3", to: "board.P1" }] }).errors.join(" "), /unknown pad/);
  assert.match(Spec.normalizeModelSpec({ parts: [{ ...parts[1], pads: [{ id: "P", at: [500, 0] }] }] }).errors.join(" "), /board-local/);
});

test("an animated board carries its wire end through translation and rotation", () => {
  const world = new THREE.Group(), wireNode = new THREE.Group(), board = new THREE.Group();
  world.add(wireNode, board);
  const part = { shape: "wire", from: [0, 0, 0], to: [4, 0, 0], radius: 0.1 };
  const geometry = Kits.build(part, { mm: 1 }).pieces[0].geometry;
  const update = Kits.bindWire(part, wireNode, [world, board], geometry, 1);
  const positions = geometry.getAttribute("position");
  update(); assert.equal(positions.version, 0);
  board.position.set(2, 8, 0); board.rotation.z = Math.PI / 2; world.updateMatrixWorld(true);
  update(); assert.ok(positions.version > 0);
  assert.ok(geometry.boundingBox.max.y >= 11.99 && geometry.boundingBox.max.y < 12.11);
  assert.ok(geometry.boundingBox.max.x >= 1.99 && geometry.boundingBox.max.x < 2.11);
  const version = positions.version; update(); assert.equal(positions.version, version);
});

test("closed surfaces face out, whichever way their outline is written", () => {
  const volume = (geometry) => { const p = geometry.getAttribute("position"); const ix = geometry.index; let sum = 0; const at = (i) => new THREE.Vector3().fromBufferAttribute(p, ix.getX(i)); for (let i = 0; i < ix.count; i += 3) sum += at(i).dot(at(i + 1).cross(at(i + 2))) / 6; return sum; };
  for (const profile of [[[0, 1], [1, 1], [1, -1], [0, -1]], [[0, -1], [1, -1], [1, 1], [0, 1]]]) assert.ok(volume(Geo.lathe(profile)) > 5);
  assert.ok(volume(Kits.build({ id: "p", shape: "piston" }, { mm: 0.1, css: (c) => c }).pieces[0].geometry) > 0);
});

// A surface's faults: edges not shared by two triangles that run opposite
// ways (a hole, a flipped or doubled face), its signed volume, bad numbers.
function surfaceFaults(geometry) {
  const p = geometry.getAttribute("position"); const n = geometry.getAttribute("normal"); const ix = geometry.index ? geometry.index.array : Array.from({ length: p.count }, (_, i) => i);
  for (const attribute of [p, n]) for (let i = 0; i < attribute.array.length; i += 1) assert.ok(Number.isFinite(attribute.array[i]), "a number that is not finite");
  geometry.computeBoundingBox();
  const cell = geometry.boundingBox.getSize(new THREE.Vector3()).length() / 12000; const bins = new Map(); const id = []; let next = 0;
  for (let i = 0; i < p.count; i += 1) { // points closer than half a cell are one, also across a cell's border
    const at = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v / cell); let found = null;
    for (let k = 0; k < 8 && found == null; k += 1) found = bins.get(at.map((v, a) => Math.floor(v + (k >> a & 1 ? 0.25 : -0.25))).join()) ?? null;
    if (found == null) { found = next; next += 1; }
    for (let k = 0; k < 8; k += 1) { const key = at.map((v, a) => Math.floor(v + (k >> a & 1 ? 0.25 : -0.25))).join(); if (!bins.has(key)) bins.set(key, found); }
    id.push(found);
  }
  const edges = new Map(); let volume = 0; const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < ix.length; i += 3) {
    a.fromBufferAttribute(p, ix[i]); b.fromBufferAttribute(p, ix[i + 1]); c.fromBufferAttribute(p, ix[i + 2]); volume += a.dot(b.clone().cross(c)) / 6;
    const w = [id[ix[i]], id[ix[i + 1]], id[ix[i + 2]]]; if (w[0] === w[1] || w[1] === w[2] || w[0] === w[2]) continue;
    for (let k = 0; k < 3; k += 1) { const key = `${w[k]}_${w[(k + 1) % 3]}`; edges.set(key, (edges.get(key) || 0) + 1); }
  }
  let open = 0; for (const [key, count] of edges) { const [from, to] = key.split("_"); if ((edges.get(`${to}_${from}`) || 0) !== count) open += 1; }
  return { open, volume, triangles: ix.length / 3 };
}
// The kit's box as it is first drawn (its moving pieces at their start).
function kitBox(built) {
  const box = new THREE.Box3();
  for (const item of built.pieces) {
    if (item.decal) continue;
    const node = built.nodes?.[item.name]?.matrix || new THREE.Matrix4(); const p = item.geometry.getAttribute("position"); const v = new THREE.Vector3();
    for (const m of item.instances || [new THREE.Matrix4()]) { const whole = node.clone().multiply(item.matrix || new THREE.Matrix4()).multiply(m); for (let i = 0; i < p.count; i += 1) box.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(whole)); }
  }
  return box;
}
const VARIETIES = [
  ...KitSchema.names.filter((name) => !KitSchema.ENGINE_KITS.includes(name)).map((name) => ({ shape: name, ...({ vessel: { path: [[0, 0, 0], [0, 1, 0], [1, 1.4, 0]], wall: "auto", branches: [[[0, 1, 0], [0, 1.6, 0]]] }, wire: { path: [[0, 0, 0], [4, 3, 0], [8, 0, 2]] }, ribbon: { path: [[0, 0, 0], [6, 14, 0], [0, 30, 0]] }, membrane: { proteins: 3 }, tokens: { texts: ["The", "cat"] }, block: { text: "A" }, stack: { layers: ["a", "b"] }, bars: { values: [1, 3, 2] }, shell: { profile: [[-1.6, 0.9], [-0.8, 1.05], [0.6, 0.9], [1.6, 0.62]] } }[name] || {}) })),
  ...["usb_a", "usb_c", "usb3", "micro_usb", "rj45", "hdmi", "micro_hdmi", "audio", "barrel", "sd"].flatMap((kind) => [{ shape: "connector", kind }, { shape: "connector", kind, stack: 2 }]),
  { shape: "chip", lid: true, size: [17, 17] }, { shape: "chip", pins: 16, size: [10, 4] }, { shape: "chip", pins: 48 }, { shape: "fpc", latch: 1 }, { shape: "capacitor", kind: "ceramic" }, { shape: "resistor", kind: "axial" }, { shape: "resistor", kind: "diode" },
  { shape: "led", kind: "dome" }, { shape: "led", kind: "through_hole" }, ...["pan", "hex", "socket", "countersunk"].map((head) => ({ shape: "screw", head })), { shape: "battery", kind: "coin" },
  { shape: "shaft", steps: [[0.6, 0.12], [1, 0.2], [0.4, 0.14]], axis: "x" }, ...[1, 2, 3, 4, 5, 6, 8].map((throws) => ({ shape: "crank", throws, throw: 0.5 })), ...[1, 4, 8].map((lobes) => ({ shape: "cam", lobes })), { shape: "cam", lobes: 2, lift: 9 },
  { shape: "piston", rings: 0 }, { shape: "piston", radius: 40, height: 45, rings: 5 }, { shape: "rotor", blades: 3, spinner: 1 }, { shape: "rotor", blades: 22, hub: 0.3, spinner: -1, ring: true }, { shape: "rotor", blades: 60, hub: 0.7 },
  ...[0, 8, 16, 32].map((petals) => ({ shape: "nozzle", petals })), { shape: "nozzle", vector: 1 }, { shape: "wheel", spokes: 0 }, { shape: "wheel", spokes: 10 }, { shape: "wing", dihedral: 90, mirror: false },
  ...[2, 3, 4].flatMap((leaflets) => [0, 0.5, 1].map((open) => ({ shape: "valve", leaflets, open }))), { shape: "valve", kind: "poppet" }, { shape: "valve", kind: "poppet", open: 1 },
  ...["mitochondrion", "nucleus", "golgi", "er", "ribosomes", "chloroplast", "lysosome", "centriole", "vacuole"].map((kind) => ({ shape: "organelle", kind })), ...["T", "L", "C", "box", "round"].map((profile) => ({ shape: "beam", profile })), { shape: "truss", depth: 1.6 }, { shape: "arch", material: "metal" },
  { shape: "organ", tilt: -30, lobes: [[0.4, 0.6, 0, 0.5]], chambers: [[-0.35, 0, 0, 0.4], [0.35, 0, 0, 0.4]] },
];

test("every kit is made of closed surfaces that face out, and stays light", () => {
  // Not skins of a solid: the lipids' tails (open rods hidden in the heads)
  // and the dark spots in a nucleus's pores.
  const sheet = (part, item) => item.decal || ["CylinderGeometry", "CircleGeometry"].includes(item.geometry.type) && (part.shape === "membrane" || part.kind === "nucleus");
  for (const part of VARIETIES) {
    const name = JSON.stringify(part); const built = Kits.build({ id: "k", ...part }, { mm: 1, css: (c) => c }); let triangles = 0;
    built.pieces.forEach((item, i) => {
      const faults = surfaceFaults(item.geometry); triangles += faults.triangles * (item.instances?.length || 1);
      if (sheet(part, item)) return;
      assert.equal(faults.open, 0, `${name} piece ${i} (${item.color}) has ${faults.open} open edges`);
      assert.ok(faults.volume > 0, `${name} piece ${i} (${item.color}) is inside out`);
    });
    assert.ok(triangles > 0 && triangles <= 30000, `${name} draws ${triangles} triangles`);
  }
});

test("a kit fills the size it was given", () => {
  const cases = [ // [part, its box as [x, y, z] (null: not set by the numbers given)]
    [{ shape: "chip", size: [10, 1.2, 10] }, [10, 1.2, 10]], [{ shape: "connector", kind: "usb_a" }, [14, 7, 13.2]], [{ shape: "connector", kind: "rj45" }, [21, 13.5, 16]], [{ shape: "connector", kind: "audio" }, [12, 6, 6]],
    [{ shape: "connector", kind: "usb_c" }, [7.4, 3.2, 8.9]], [{ shape: "oscillator", size: [11, 3.5, 4.6] }, [11, 3.5, 4.6]], [{ shape: "inductor", size: [6, 3, 6] }, [6, 3, 6]], [{ shape: "standoff", d: 6, height: 10 }, [6, 10, null]], [{ shape: "heatsink", size: [30, 12, 20] }, [30, 12, 20]],
    [{ shape: "shaft", radius: 0.3, length: 4, axis: "x" }, [4, 0.6, 0.6]], [{ shape: "bearing", outer: 20, inner: 10, width: 8 }, [40, 8, 40]], [{ shape: "piston", radius: 40, height: 50 }, [80, 50, 80]], [{ shape: "crank", radius: 10, throw: 20, throws: 4, length: 200 }, [200, null, null]],
    [{ shape: "cam", radius: 5, lobes: 4, length: 90 }, [90, null, null]], [{ shape: "rotor", radius: 3, blades: 20, hub: 1 }, [6, null, 6]], [{ shape: "rotor", radius: 3, blades: 3, axis: "x" }, [null, null, null]], [{ shape: "wheel", radius: 4, width: 2 }, [8, 8, 2]],
    [{ shape: "nozzle", radius: 2, length: 5 }, [5, 4, 4]], [{ shape: "nozzle", radius: 2, length: 5, petals: 0 }, [5, 4, 4]], [{ shape: "organ", size: [12, 14, 9], apex: 0.7 }, [12, 14, 9]], [{ shape: "valve", kind: "poppet", radius: 2, length: 12 }, [4, 12, 4]], [{ shape: "valve", radius: 5 }, [10, null, 10]],
    [{ shape: "beam", profile: "I", length: 10, size: [1, 2] }, [10, 2, 1]], [{ shape: "wing", span: 8, root: 3, sweep: 0, tip: 3 }, [3, null, 16]],
  ];
  for (const [part, want] of cases) {
    const size = kitBox(Kits.build({ id: "k", ...part }, { mm: 1 })).getSize(new THREE.Vector3()).toArray();
    want.forEach((value, axis) => { if (value != null) assert.ok(Math.abs(size[axis] - value) <= value * 0.11, `${JSON.stringify(part)} is ${size.map((v) => v.toFixed(2)).join(" × ")}, not ${want.join(" × ")}`); });
  }
  // One number is enough: the rest keeps the part's proportions.
  for (const [shape, field] of [["bearing", "outer"], ["piston", "radius"], ["wheel", "radius"], ["nozzle", "radius"], ["motor", "radius"], ["sparkplug", "length"], ["rotor", "radius"], ["cam", "lift"], ["crank", "throw"], ["beam", "length"]]) {
    const [a, b] = [1, 50].map((value) => kitBox(Kits.build({ id: "k", shape, ...(shape === "beam" ? { profile: "I" } : {}), [field]: value }, {})).getSize(new THREE.Vector3()));
    for (const axis of ["x", "y", "z"]) assert.ok(Math.abs(b[axis] / a[axis] - 50) < 0.5, `${shape} from its ${field} alone: ${axis} grows ${(b[axis] / a[axis]).toFixed(1)} times, not 50`);
  }
});

test("round parts are round: no flat petals, coarse drums or sharp-cornered tubes", () => {
  const angles = (geometry, instances, axis) => { const set = new Set(); const p = geometry.getAttribute("position"); const v = new THREE.Vector3(); for (const m of instances || [new THREE.Matrix4()]) for (let i = 0; i < p.count; i += 1) { v.fromBufferAttribute(p, i).applyMatrix4(m); const [a, b] = axis === "x" ? [v.y, v.z] : [v.x, v.z]; if (Math.hypot(a, b) > 1e-6) set.add(Math.round(Math.atan2(a, b) * 400)); } return set.size; };
  for (const petals of [6, 16]) {
    const flaps = Kits.build({ id: "k", shape: "nozzle", petals, radius: 1 }, {}).pieces.filter((item) => item.instances?.length === petals);
    assert.ok(flaps.length >= 2, "flaps and the seals beneath them");
    assert.ok(angles(flaps[0].geometry, flaps[0].instances, "x") >= 48, `the ${petals} flaps are flat plates`);
    // Each flap follows the nozzle's round: its outer skin lies on one circle where the flaps start.
    const p = flaps[0].geometry.getAttribute("position"); const x0 = Math.min(...Array.from({ length: p.count }, (_, i) => p.getX(i))); const radii = [];
    for (let i = 0; i < p.count; i += 1) if (p.getX(i) < x0 + 1e-6) radii.push(Math.hypot(p.getY(i), p.getZ(i)));
    const outer = Math.max(...radii); assert.ok(radii.every((r) => r > outer - 1e-5 || r < outer * 0.98), "a flap's front edge leaves its circle");
  }
  for (const [part, index, axis] of [[{ shape: "bearing" }, 0, "y"], [{ shape: "piston" }, 0, "y"], [{ shape: "motor" }, 0, "x"], [{ shape: "capacitor" }, 0, "y"], [{ shape: "shaft", length: 2 }, 0, "y"]]) assert.ok(angles(Kits.build({ id: "k", ...part }, {}).pieces[index].geometry, null, axis) >= 40, part.shape);
});

test("a valve's cusps bend open and shut, and a poppet lifts and squeezes its spring", () => {
  for (const leaflets of [2, 3, 4]) {
    const valve = Kits.build({ id: "v", shape: "valve", radius: 1, leaflets }, {}); const cusp = valve.pieces[1].geometry; const p = cusp.getAttribute("position"); const count = p.count;
    assert.deepEqual(Object.keys(valve.nodes), Array.from({ length: leaflets }, (_, i) => `leaf${i + 1}`)); assert.equal(valve.drivers.open.value, 0);
    const reach = () => { let inner = Infinity; let top = -Infinity; for (let i = 0; i < p.count; i += 1) { inner = Math.min(inner, Math.hypot(p.getX(i), p.getZ(i))); top = Math.max(top, p.getY(i)); } return { inner, top }; };
    const shut = reach(); assert.ok(shut.inner < 0.03, `shut, the cusps leave a hole of ${shut.inner}`);
    for (const open of [0.25, 0.5, 1]) { valve.drivers.open.apply(open, {}); assert.equal(surfaceFaults(cusp).open, 0); }
    const wide = reach(); assert.ok(wide.inner > 0.5, `open, they still reach in to ${wide.inner}`); assert.ok(wide.top > 0.6); assert.equal(p.count, count);
    valve.drivers.open.apply(0, {}); assert.ok(reach().inner < 0.03);
  }
  const poppet = Kits.build({ id: "v", shape: "valve", kind: "poppet", radius: 1 }, {}); const sub = { stem: new THREE.Group(), spring: new THREE.Group() };
  poppet.nodes.spring.matrix.decompose(sub.spring.position, sub.spring.quaternion, sub.spring.scale);
  poppet.drivers.open.apply(1, sub); assert.ok(Math.abs(sub.stem.position.y + 0.6) < 1e-9); assert.ok(sub.spring.scale.y < 0.75 && sub.spring.scale.y > 0.4);
  // The spring's top follows its retainer down: they never part.
  const spring = poppet.pieces.find((item) => item.name === "spring").geometry; spring.computeBoundingBox(); const top = (scale) => sub.spring.position.y + spring.boundingBox.max.y * scale;
  assert.ok(Math.abs(top(1) - 0.6 - top(sub.spring.scale.y)) < 0.05);
});

test("a nozzle swings about its front ring, and a crank's throws are evenly spaced", () => {
  const nozzle = Kits.build({ id: "n", shape: "nozzle" }, {}); const sub = { turn: new THREE.Group(), elbow: new THREE.Group() };
  nozzle.drivers.vector.apply(1, sub); assert.ok(Math.abs(sub.turn.rotation.z + 95 * Math.PI / 180) < 1e-9); assert.ok(sub.elbow.visible && sub.elbow.scale.x === 1);
  nozzle.drivers.vector.apply(0, sub); assert.equal(sub.elbow.visible, false);
  assert.ok(kitBox(nozzle).min.x > -0.01, "straight, nothing stands before its front ring");
  for (const throws of [3, 4, 5, 6]) {
    const crank = Kits.build({ id: "c", shape: "crank", throws, throw: 1, radius: 0.3 }, {}); const turns = Array.from({ length: throws }, (_, i) => { const [, y, z] = crank.anchors[`pin${i + 1}`].at; assert.ok(Math.abs(Math.hypot(y, z) - 1) < 1e-6); return (Math.round(Math.atan2(z, y) * 180 / Math.PI) + 360) % 360; });
    const distinct = [...new Set(turns)].sort((a, b) => a - b); const step = 360 / distinct.length; distinct.forEach((turn, i) => assert.ok(Math.abs(turn - i * step) <= 1, `${throws} throws at ${turns}`));
  }
});

test("a bearing's radius is its outer one, and a missile has no cockpit", () => {
  const made = Spec.normalizeModelSpec({ parts: [{ id: "b", shape: "bearing", radius: 7, bore: 3 }, { id: "m", shape: "missile", length: 5 }] });
  const [bearing, missile] = made.spec.parts; assert.equal(bearing.outer, 7); assert.equal(bearing.inner, 3);
  assert.ok(Math.abs(kitBox(Kits.build(bearing, {})).max.x - 7) < 0.05);
  assert.equal(missile.shape, "fuselage"); assert.equal(missile.canopy, false); assert.ok(!Kits.build(missile, {}).pieces.some((item) => item.material === "paint"));
});

test("chamfered prisms and turned parts keep to their size", () => {
  const prism = Geo.prism(Geo.rectangle(2, 1), { depth: 3, bevel: 0.1, holes: [Geo.circle(0.2, 24)], axis: "z" }); const faults = surfaceFaults(prism);
  assert.equal(faults.open, 0); assert.ok(Math.abs(faults.volume - 3 * (2 - Math.PI * 0.04)) < 0.2);
  assert.deepEqual(prism.boundingBox.getSize(new THREE.Vector3()).toArray().map((v) => Number(v.toFixed(6))), [2, 1, 3]);
  const ring = Geo.lathe([[1, 0], [2, 0], [2, 1], [1, 1], [1, 0]], { sides: 64 }); const turned = surfaceFaults(ring); assert.equal(turned.open, 0); assert.ok(Math.abs(turned.volume - Math.PI * 3) < 0.05);
});
