"use strict";
// The solid kernel (src/renderer/ren3d/solid-spec.js, solid.js): what a
// written list of operations becomes. Meshes are checked as geometry: closed,
// no NaN, the right volume, regions where they should be.
const test = require("node:test");
const assert = require("node:assert/strict");
const Spec = require("../src/ren3d/solid-spec.js");
const Solid = require("../src/ren3d/solid.js");
const { normalizeModelSpec, refsOf } = require("../src/model3d-spec.js");

function solid(raw, notes = []) { return { id: "s", shape: "solid", ...Spec.normalize(raw, (text) => notes.push(text)) }; }
function facts(made) {
  const P = made.position; const N = made.normal; const edges = new Map(); let volume = 0; let nan = 0; let against = 0; let count = 0;
  for (const v of P) if (!Number.isFinite(v)) nan += 1;
  for (const v of N) if (!Number.isFinite(v)) nan += 1;
  // Crisp corners are stored once per face: the same place is the same point.
  const ids = new Map(); const id = (i) => { const key = `${P[i * 3]},${P[i * 3 + 1]},${P[i * 3 + 2]}`; if (!ids.has(key)) ids.set(key, ids.size); return ids.get(key); };
  for (const group of made.groups) for (let t = 0; t < group.index.length; t += 3) {
    const [a, b, c] = [group.index[t], group.index[t + 1], group.index[t + 2]]; const [i, j, k] = [a * 3, b * 3, c * 3];
    volume += (P[i] * (P[j + 1] * P[k + 2] - P[j + 2] * P[k + 1]) - P[i + 1] * (P[j] * P[k + 2] - P[j + 2] * P[k]) + P[i + 2] * (P[j] * P[k + 1] - P[j + 1] * P[k])) / 6;
    const u = [0, 1, 2].map((e) => P[j + e] - P[i + e]); const v = [0, 1, 2].map((e) => P[k + e] - P[i + e]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (n[0] * (N[i] + N[j] + N[k]) + n[1] * (N[i + 1] + N[j + 1] + N[k + 1]) + n[2] * (N[i + 2] + N[j + 2] + N[k + 2]) < -1e-12) against += 1;
    count += 1;
    const p = [id(a), id(b), id(c)];
    if (p[0] === p[1] || p[1] === p[2] || p[0] === p[2]) continue;
    for (let e = 0; e < 3; e += 1) { const key = p[e] < p[(e + 1) % 3] ? `${p[e]}_${p[(e + 1) % 3]}` : `${p[(e + 1) % 3]}_${p[e]}`; edges.set(key, (edges.get(key) || 0) + (p[e] < p[(e + 1) % 3] ? 1 : -1)); }
  }
  let open = 0; for (const v of edges.values()) if (v !== 0) open += 1;
  return { volume, nan, open, against, count };
}
function sound(made, name) {
  const f = facts(made);
  assert.equal(f.nan, 0, `${name}: NaN`);
  assert.equal(f.open, 0, `${name}: open edges`);
  assert.ok(f.against <= f.count * 0.0015, `${name}: ${f.against} of ${f.count} faces against their normals`);
  return f;
}
const near = (value, want, share, name) => assert.ok(Math.abs(value - want) <= Math.abs(want) * share, `${name}: ${value}, want ${want}`);

test("primitives are closed and have their true volume", () => {
  const shapes = [
    ["sphere", { add: "sphere", radius: 1 }, (4 / 3) * Math.PI, 0.002],
    ["box", { add: "box", size: [2, 1, 1.4] }, 2.8, 0.001],
    ["cylinder", { add: "cylinder", radius: 0.5, height: 2 }, Math.PI * 0.5, 0.003],
    ["cone", { add: "cone", radius: 1, height: 1.5 }, Math.PI * 0.5, 0.01],
    ["torus", { add: "torus", radius: 1, tube: 0.25 }, 2 * Math.PI ** 2 * 0.0625, 0.01],
    ["capsule", { add: "capsule", from: [0, 0, 0], to: [0, 2, 0], radius: 0.5 }, Math.PI * 0.25 * 2 + (4 / 3) * Math.PI * 0.125, 0.005],
    ["hull", { add: "hull", points: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]] }, 1 / 6, 0.02],
    ["lathe", { add: "lathe", profile: [[0, 0], [1, 0], [1, 1], [0, 1]] }, Math.PI, 0.005],
    ["extrude", { add: "extrude", outline: [[0, 0], [2, 0], [2, 1], [0, 1]], height: 0.5 }, 1, 0.005],
  ];
  for (const [name, op, volume, share] of shapes) near(sound(Solid.build(solid({ ops: [op] })), name).volume, volume, share, name);
});

test("a cut takes exactly its shape, and edges without a blend stay crisp", () => {
  const made = Solid.build(solid({ ops: [{ add: "box", size: [2, 1, 1.4] }, { cut: "cylinder", name: "bore", radius: 0.3, height: 3 }] }));
  near(sound(made, "drilled box").volume, 2.8 - Math.PI * 0.09, 0.001, "drilled box");
  // Every point of a box face lies on it, and the corners are reached.
  let top = 0; let corner = Infinity;
  for (let i = 0; i < made.position.length; i += 3) {
    top = Math.max(top, made.position[i + 1]);
    corner = Math.min(corner, Math.hypot(made.position[i] - 1, made.position[i + 1] - 0.5, made.position[i + 2] - 0.7));
  }
  near(top, 0.5, 0.0005, "top face"); assert.ok(corner < 0.001, `corner missed by ${corner}`);
});

test("adds fuse into one skin: a blend fills the join, none keeps the crease", () => {
  const two = (blend) => Solid.build(solid({ blend, ops: [{ add: "sphere", radius: 1 }, { add: "sphere", radius: 1, at: [1.4, 0, 0] }] }));
  const plain = sound(two(0), "plain").volume; const soft = sound(two(0.4), "soft").volume;
  assert.ok(soft > plain * 1.005, "the blend adds a fillet");
  const lens = (Math.PI * (4 + 1.4) * (2 - 1.4) ** 2) / 12;
  near(plain, (8 / 3) * Math.PI - lens, 0.004, "union");
});

test("a hollow tube opens into the hollow it joins", () => {
  const made = Solid.build(solid({ ops: [
    { add: "sphere", name: "tank", radius: 1, wall: 0.12 },
    { add: "tube", name: "pipe", path: [[0.7, 0, 0], [1.6, 0, 0], [2.4, 0.4, 0]], radius: 0.3, wall: 0.08 },
  ] }));
  sound(made, "tank and pipe");
  // The middle of the mouth is empty on the field: nothing walls the pipe off.
  const at = (x, y, z) => { const D = new Float64Array(1); Solid.evaluate(made.field, made.field.steps, Float64Array.of(x), Float64Array.of(y), Float64Array.of(z), 1, D, null, x, y, z, 0.1); return D[0]; };
  for (const x of [0, 0.6, 0.9, 1.0, 1.3]) assert.ok(at(x, 0, 0) > 0, `closed at x=${x}`);
  assert.ok(at(0, 0.94, 0) < 0, "the tank has a wall");
});

test("open ends take the sides they are given", () => {
  const ends = (open) => Spec.normalize({ ops: [{ add: "tube", path: [[0, 0, 0], [0, 1, 0]], radius: 0.2, wall: 0.05, open }] }).ops[0].open;
  assert.deepEqual(ends("bottom"), ["-y"]);
  assert.deepEqual(ends(["-y"]), ["-y"]);
  assert.deepEqual(ends(undefined), ["+y", "-y"]);
  assert.deepEqual(ends("end"), ["+y"]);
});

test("a tube's distance never jumps along its bends", () => {
  const field = Solid.compile(solid({ ops: [{ add: "tube", path: [[-0.9, 1.2, 1.6], [0.3, 3.6, 1.9], [1.3, 5.3, 1], [1.7, 6, -0.3]], radius: [1.15, 1.05, 0.95, 0.9] }] }));
  let seed = 7; const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const at = (p) => { const D = new Float64Array(1); Solid.evaluate(field, field.steps, Float64Array.of(p[0]), Float64Array.of(p[1]), Float64Array.of(p[2]), 1, D, null, p[0], p[1], p[2], 0.4); return D[0]; };
  const b = field.bounds; let worst = 0;
  for (let i = 0; i < 6000; i += 1) {
    const p = [0, 1, 2].map((e) => b[e] + (b[e + 3] - b[e]) * random()); const d = at(p);
    if (Math.abs(d) > 0.12) continue;
    const q = p.map((v) => v + (random() - 0.5) * 0.003); const step = Math.hypot(...q.map((v, e) => v - p[e]));
    worst = Math.max(worst, Math.abs(at(q) - d) / step);
  }
  assert.ok(worst < 1.2, `the field rises ${worst} per unit`);
});

test("repeat and mirror make the copies, in two planes too", () => {
  const radial = Solid.build(solid({ ops: [{ add: "cylinder", radius: 1, height: 0.3 }, { cut: "cylinder", name: "holes", radius: 0.12, height: 1, at: [0.7, 0, 0], repeat: { count: 6, angle: 360, axis: "y" } }] }));
  near(sound(radial, "flange").volume, 0.3 * Math.PI * (1 - 6 * 0.0144), 0.005, "flange");
  assert.equal(Spec.normalize({ ops: [{ add: "box", at: [1, 0, 1], mirror: ["x", "z"] }] }).ops[0].mirror, "xz");
  assert.equal(Spec.copiesOf({ mirror: "xz" }), 4);
  near(sound(Solid.build(solid({ ops: [{ add: "box", size: 0.5, at: [1, 0, 1], mirror: "xz" }] })), "four boxes").volume, 0.5, 0.005, "four boxes");
});

test("regions: names become ids, colours end at the border, a cut's wall carries the cut's name", () => {
  const part = solid({ color: "#aa3333", ops: [
    { add: "box", name: "Left ventricle", color: "#aa3333", size: 2 },
    { add: "box", name: "right-ventricle", color: "#3333aa", size: 2, at: [2, 0, 0] },
    { cut: "sphere", name: "chamber", color: "#550000", radius: 0.5, at: [0, 0, 1] },
  ] });
  const ids = Spec.regions(part).map((region) => region.id);
  assert.deepEqual(ids, ["Left_ventricle", "right-ventricle", "chamber"].map((name) => Spec.regionId(name)));
  const made = Solid.build(part); sound(made, "two chambers");
  const chamber = made.groups.find((group) => group.region === Spec.regionKey("chamber"));
  assert.equal(chamber.kind, "inside"); assert.equal(chamber.color, "#550000");
  // The colours part exactly at x = 1.
  for (const [name, side] of [["Left ventricle", -1], ["right-ventricle", 1]]) for (const group of made.groups.filter((item) => item.region === Spec.regionKey(name))) for (const i of group.index) assert.ok((made.position[i * 3] - 1) * side > -0.02, `${name} past the border`);
  const parts = new Map([[part.id, part]]);
  for (const spelling of ["s.Left ventricle", "s.left_ventricle", "s.LEFT-VENTRICLE", "left ventricle"]) assert.equal(Spec.resolve(spelling, parts)?.id, `s.${ids[0]}`, spelling);
  assert.equal(Spec.resolve("s.nothing", parts), null);
});

test("matter inside belongs to the last op that fills it, so a cut shows what is buried", () => {
  const made = Solid.build(solid({ ops: [{ add: "box", name: "rock", color: "#888888", size: 4 }, { add: "sphere", name: "ore", color: "#ff8800", radius: 0.8 }] }));
  const colors = new Uint8Array(made.field.codes.length * 3); made.field.codes.forEach((code, i) => { if (code.name === "ore") colors.set([255, 136, 0], i * 3); else colors.set([136, 136, 136], i * 3); });
  const spots = {}; const n = 64;
  const picture = Solid.section(made.field, { origin: [-2, -2, 0], U: [4, 0, 0], V: [0, 4, 0], nx: n, ny: n, colors, spots });
  const at = (i, j) => [...picture.slice((j * n + i) * 4, (j * n + i) * 4 + 4)];
  assert.deepEqual(at(32, 32).slice(0, 3), [255, 136, 0]); assert.equal(at(32, 32)[3], 255);
  assert.deepEqual(at(8, 8).slice(0, 3), [136, 136, 136]);
  assert.ok(Math.abs(spots.ore[0] - 0.5) < 0.05 && Math.abs(spots.ore[1] - 0.5) < 0.05, "the ore's flag stands in its middle");
});

test("a window cut with section:true shows flat faces in the regions' own colours", () => {
  const made = Solid.build(solid({ ops: [{ add: "sphere", name: "rind", color: "#44aa44", inside: "#ffffff", radius: 1 }, { cut: "box", section: true, size: 2, at: [1, 1, 1] }] }));
  sound(made, "melon");
  const face = made.groups.find((group) => group.kind === "section");
  assert.ok(face, "a section group"); assert.equal(face.color, "#ffffff");
});

test("bad operations are dropped or mended with a note; nothing throws", () => {
  const notes = [];
  const part = solid({ ops: [
    { add: "sphere", radius: 1 }, { add: "banana" }, null, 7, { cut: "cylinder", radius: "x", height: -2 }, { add: "tube", path: [[0, 0, 0]] },
    { add: "hull", points: [[0, 0, 0], [1, 0, 0]] }, { add: "box", size: [0, 0, 0] }, { add: "extrude", outline: [[0, 0]] }, { nothing: true }, { add: "ball", size: "2" },
    { add: "sphere", radius: Infinity }, { add: "sphere", radius: 1e9, at: ["a", null, {}] }, { add: "box", repeat: { count: 1e7, step: [1, 0, 0] } },
  ] }, notes);
  assert.ok(notes.length >= 3, "the author is told");
  const made = Solid.build({ ...part, ops: part.ops.slice(0, 3) });
  if (made) sound(made, "what is left");
  for (const raw of [{}, { ops: null }, { ops: "[" }, { ops: [] }, { ops: {} }, { ops: [{ cut: "sphere" }] }]) { const empty = solid(raw); assert.doesNotThrow(() => Solid.build(empty)); }
  assert.equal(Solid.build(solid({ ops: [{ cut: "sphere", radius: 1 }] })), null);
});

test("random figures are always closed", () => {
  let seed = 4242; const random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  const r = (a, b) => a + (b - a) * random(); const pick = (list) => list[Math.floor(random() * list.length)];
  for (let round = 0; round < 24; round += 1) {
    const ops = [{ add: "ellipsoid", size: [r(1, 3), r(1, 3), r(1, 3)], name: "core" }];
    for (let i = 0; i < 7; i += 1) {
      const verb = pick(["add", "add", "add", "cut", "cut", "keep", "paint"]); const shape = pick(["sphere", "box", "cylinder", "cone", "capsule", "torus", "tube"]);
      const op = { [verb]: shape, name: `r${i}`, at: [r(-1, 1), r(-1, 1), r(-1, 1)], rotate: [r(0, 360), r(0, 360), r(0, 360)], blend: pick([0, 0, 0.1, 0.4]) };
      if (shape === "box") op.size = verb === "keep" ? [4, 4, 4] : [r(0.3, 1.5), r(0.3, 1.5), r(0.3, 1.5)]; else if (shape === "tube") { op.path = [[0, 0, 0], [r(0.3, 1), r(0, 1), 0], [r(1, 2), 0, r(-1, 1)]]; op.radius = [r(0.1, 0.3), r(0.1, 0.3), r(0.1, 0.3)]; if (random() < 0.5) op.wall = 0.05; } else { op.radius = verb === "keep" ? 3 : r(0.2, 0.8); op.height = verb === "keep" ? 6 : r(0.4, 2); if (shape === "torus") op.tube = r(0.08, 0.2); }
      if (random() < 0.2) op.mirror = pick(["x", "y", "z", "xz"]);
      ops.push(op);
    }
    const part = solid({ blend: pick([0, 0.2]), twist: random() < 0.15 ? 40 : undefined, taper: random() < 0.15 ? 0.6 : undefined, ops });
    const made = Solid.build(part, { detail: 0.6 });
    if (made) { const f = facts(made); assert.equal(f.nan, 0, `round ${round}: NaN`); assert.equal(f.open, 0, `round ${round}: ${f.open} open edges in ${JSON.stringify(ops)}`); }
  }
});

test("the same solid is built once", () => {
  const raw = { ops: [{ add: "sphere", radius: 1.234 }, { cut: "box", size: 1 }] };
  assert.equal(Solid.build(solid(raw)), Solid.build({ ...solid(raw), id: "other", color: "#123456" }));
});

test("a moving region takes its own skin with it and leaves the rest", () => {
  const part = solid({ blend: 0.2, ops: [{ add: "sphere", name: "body", radius: 1 }, { add: "tube", name: "tail", path: [[0.8, 0, 0], [2, 0, 0], [3, 0, 0]], radius: 0.25 }] });
  const made = Solid.build(part); const skin = Solid.skin(made.field, made, "tail");
  assert.ok(skin.pivot[0] < 1.3, "it turns where it joins"); assert.ok(skin.tip[0] > 2.9, "its tip is its far end");
  const weight = new Float32Array(made.vertices); skin.index.forEach((v, i) => { weight[v] = skin.weight[i]; });
  for (let v = 0; v < made.vertices; v += 1) { const x = made.position[v * 3]; if (x < 0) assert.equal(weight[v], 0); if (x > 1.6) assert.ok(weight[v] > 0.95); }
});

test("model spec: solids, region targets and joins", () => {
  const spec = normalizeModelSpec({ title: "t", parts: [
    { id: "heart", shape: "solid", blend: 0.2, ops: [{ add: "sphere", name: "Left ventricle", label: "Left ventricle" }, { add: "tube", name: "aorta", path: [[0, 0.4, 0], [0, 2, 0]], radius: 0.3, wall: 0.08, label: "Aorta" }] },
    { id: "blood", shape: "flow", along: ["heart.left ventricle", "heart.aorta"] },
    { id: "more", shape: "solid", into: "heart", ops: [{ add: "sphere", name: "atrium", radius: 0.5, at: [1, 0.6, 0] }] },
  ], animations: [{ part: "heart.left ventricle", squeeze: { amount: 0.2, rpm: 60 } }, { part: "heart.aorta", type: "spin" }], steps: [{ id: "a", focus: ["heart.aorta"] }] });
  assert.deepEqual(spec.errors, []);
  const heart = spec.spec.parts.find((part) => part.id === "heart");
  assert.equal(heart.ops.length, 3, "a join in the same model is merged");
  assert.ok(refsOf(spec.spec.parts).includes("heart.atrium"));
  assert.deepEqual(spec.spec.parts.find((part) => part.id === "blood").along, ["heart.Left_ventricle", "heart.aorta"]);
  const squeeze = spec.spec.animations.find((anim) => anim.type === "squeeze"); assert.deepEqual(squeeze.parts, ["heart.Left_ventricle"]);
  assert.ok(!spec.spec.animations.some((anim) => anim.type === "spin"), "a region cannot spin inside its skin");
  assert.ok(spec.warnings.some((text) => /spin/i.test(text)));
  assert.deepEqual(spec.spec.steps[0].focus, ["heart.aorta"]);
});

test("a wall too thin for the mesh is drawn as thin as it can be, not torn", () => {
  const made = Solid.build(solid({ ops: [{ add: "sphere", radius: 5, wall: 0.004 }, { cut: "box", size: 10, at: [5, 5, 5] }] }));
  sound(made, "eggshell");
});

test("a roughly typical figure builds fast enough", () => {
  const ops = [{ add: "capsule", name: "torso", from: [0, 0, 0], to: [3, 0.3, 0], radius: 1 }, { add: "sphere", name: "head", radius: 0.7, at: [-1.4, 0.9, 0] }];
  for (let i = 0; i < 6; i += 1) ops.push({ add: "tube", name: `limb ${i}`, path: [[i * 0.5, -0.6, 0.6], [i * 0.5, -1.4, 0.9], [i * 0.5, -2, 0.8]], radius: [0.28, 0.2, 0.15], mirror: "z" });
  for (let i = 0; i < 7; i += 1) ops.push({ cut: "cylinder", name: `pore ${i}`, radius: 0.1, height: 1, at: [i * 0.4, 1.1, 0] });
  const part = solid({ blend: 0.25, ops });
  Solid.build(part, { detail: 0.999 });
  const made = Solid.build(part);
  // (about 250 ms on an M1 Pro once warm; a loaded test machine gets room)
  assert.ok(made.stats.ms < 1500, `${made.stats.ms} ms`);
});

// How far each vertex normal stands off the triangles it is used in (1 = along them, worst of all).
function worstNormal(made) {
  const P = made.position; const N = made.normal; let worst = 1;
  for (const group of made.groups) for (let i = 0; i < group.index.length; i += 3) {
    const [a, b, c] = [group.index[i] * 3, group.index[i + 1] * 3, group.index[i + 2] * 3];
    const u = [0, 1, 2].map((k) => P[b + k] - P[a + k]); const v = [0, 1, 2].map((k) => P[c + k] - P[a + k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n);
    if (l < 1e-9) continue;
    for (const q of [a, b, c]) worst = Math.min(worst, (n[0] * N[q] + n[1] * N[q + 1] + n[2] * N[q + 2]) / l);
  }
  return worst;
}

test("no vertex shades against its own triangles, on rims, small holes and tight joins", () => {
  const made = Solid.build(solid({ ops: [
    { add: "box", size: [8, 2, 4], round: 0.12 },
    { cut: "cylinder", radius: 0.12, height: 4, at: [2, 0, 1], axis: "y" },
    { cut: "cylinder", radius: 1, height: 4, at: [-1, 0, 0], axis: "y" },
    { add: "cylinder", radius: 1.4, height: 1, at: [4, 0, 0], axis: "x", blend: 0.03 },
  ] }));
  assert.ok(made && made.triangles > 1000);
  assert.ok(worstNormal(made) > 0.3, `worst ${worstNormal(made)}`);
});

test("a tube's distance never jumps where its pieces join", () => {
  const field = Solid.compile(solid({ ops: [{ add: "tube", path: [[-6, 0, 0], [-3, 0.3, 0], [0, 0.3, 0], [4, 0.4, 0], [6, 0.8, 0]], radius: [[0.5, 0.4], [1.6, 1.4], [1.7, 1.5], [0.8, 0.9], [0.2, 0.3]] }] }));
  const n = 60; const X = new Float64Array(n); const Y = new Float64Array(n).fill(1.2); const Z = new Float64Array(n).fill(1.15); const D = new Float64Array(n);
  for (let from = -5; from < 5; from += n * 0.01) {
    for (let i = 0; i < n; i += 1) X[i] = from + i * 0.01;
    Solid.evaluate(field, field.steps, X, Y, Z, n, D);
    for (let i = 1; i < n - 1; i += 1) assert.ok(Math.abs(D[i + 1] - 2 * D[i] + D[i - 1]) < 2e-3, `jump at x ${X[i].toFixed(2)}`);
  }
});

test("a side branch's flag spot lies on the branch, not where it leaves the trunk", () => {
  const part = solid({ ops: [{ add: "cylinder", radius: 0.5, height: 6, name: "trunk", axis: "y" }, { add: "tube", name: "branch", path: [[0, 0, 0], [1.5, 1, 0], [3, 2, 0]], radius: 0.35 }] });
  const field = Solid.compile(part); const spots = {};
  Solid.section(field, { origin: [-4, -4, 0], U: [8, 0, 0], V: [0, 8, 0], nx: 160, ny: 160, colors: new Uint8Array(64 * 3).fill(128), spots });
  const spot = spots.branch; assert.ok(spot, Object.keys(spots).join());
  assert.ok(-4 + spot[0] * 8 > 1, `x ${-4 + spot[0] * 8}`);
});

test("the regions of joined operations are known before they are drawn", () => {
  const names = Solid.outline(solid({ ops: [{ add: "sphere", radius: 1, name: "body" }, { add: "tube", name: "aorta", path: [[0, 0, 0], [0, 3, 0]], radius: 0.3 }] })).map((region) => region.key);
  assert.deepEqual(names.sort(), ["aorta", "body"]);
});

test("a sheet left between a body and its cut is drawn whole, and a real opening stays open", () => {
  const dome = (extra = []) => solid({ ops: [{ add: "ellipsoid", size: [9.6, 3.2, 4.2], at: [0, -5.6, 0] }, { cut: "ellipsoid", size: [9, 2.2, 3.8], at: [0, -5.3, 0] }, { cut: "box", size: [11, 2, 6], at: [0, -6.2, 0] }, ...extra] });
  // Straight down through the sheet near its ends: how much solid is there? (in cells)
  const thinnest = (made) => {
    const k = 400; const X = new Float64Array(k); const Y = X.slice(); const Z = X.slice(); const D = X.slice(); let least = Infinity;
    for (const x of [-4.3, -4.2, -4.1, -4, -3.8, 3.8, 4, 4.1, 4.2, 4.3]) for (const z of [-0.5, -0.2, 0, 0.2, 0.5]) {
      for (let i = 0; i < k; i += 1) { X[i] = x; Y[i] = -4 - i * 0.003; Z[i] = z; }
      Solid.evaluate(made.field, made.field.steps, X, Y, Z, k, D);
      const top = D.findIndex((d) => d < 0); if (top < 0) return 0;
      let end = top; while (end < k && D[end] < 0) end += 1;
      least = Math.min(least, ((end - top) * 0.003) / made.h);
    }
    return least;
  };
  const made = Solid.build(dome());
  assert.deepEqual(made.sheets.map((item) => item.op), [1]);
  assert.ok(thinnest(made) > 1, `${thinnest(made)} cells at its thinnest`);
  // So is the skin a vessel's open end stops just short of.
  const vessel = Solid.build(solid({ blend: 0.7, ops: [{ add: "ellipsoid", size: [7.6, 8, 5.4], at: [-0.4, -1.4, 0], rotate: [0, 0, -25] }, { add: "ellipsoid", size: [7.4, 3.8, 4.6], at: [0.4, 2, -0.3] }, { add: "tube", path: [[2.8, 1.8, 0.2], [3.1, 4, 0.1], [3.2, 6.2, 0]], radius: 0.85, wall: 0.15, blend: 0.4 }, { add: "tube", path: [[2.6, 0.5, 0.2], [3, -1.5, -0.3], [3.1, -3.2, -0.6]], radius: 0.85, wall: 0.15, blend: 0.4 }] }));
  assert.ok(vessel.sheets.length > 0);
  // A hole drilled through a plate grows no lip and is no sheet.
  const plate = Solid.build(solid({ ops: [{ add: "box", size: [6, 1, 6] }, { cut: "cylinder", radius: 1, height: 3 }] }));
  assert.deepEqual(plate.sheets, []);
});

test("a bore cut through a block stays clear to its wall", () => {
  const made = Solid.build(solid({ blend: 0, ops: [{ add: "box", size: [4.6, 6.4, 4.2], at: [0, 1.6, 0], round: 0.2 }, { add: "box", size: [5.2, 1.6, 4.6], at: [0, 5.6, 0], round: 0.2 }, { cut: "cylinder", name: "bore", radius: 1.6, height: 6.6, at: [0, 1.9, 0] }, { cut: "ellipsoid", size: [3.2, 1, 3.2], at: [0, 5.2, 0] }] }));
  assert.deepEqual(made.sheets, []);
  const X = new Float64Array(1); const Y = X.slice(); const Z = X.slice(); const D = X.slice();
  for (let y = -1.3; y < 5.1; y += 0.2) for (let r = 0; r < 1.56; r += 0.15) for (let a = 0; a < 6.28; a += 0.4) {
    X[0] = r * Math.cos(a); Y[0] = y; Z[0] = r * Math.sin(a);
    Solid.evaluate(made.field, made.field.steps, X, Y, Z, 1, D);
    assert.ok(D[0] > 0, `matter in the bore at ${X[0].toFixed(2)}, ${y.toFixed(2)}, ${Z[0].toFixed(2)}`);
  }
});

// ---- the three.js side (solid-view.js), with the app's own three and no page
const THREE = require("../src/vendor/three/three.min.js");
const View = require("../src/ren3d/solid-view.js");
function stage() {
  const view = View.create(THREE, Solid, Spec, {
    material: (part, { color } = {}) => { const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(color || "#888888") }); mat.userData.base = {}; mat.userData.css = color; return mat; },
    track: (item) => item, wake() {}, tone: (css) => css, mix: (a) => a, linear: (css) => new THREE.Color(css),
    addMesh: (record, mesh) => { record.meshes.push(mesh); record.solids.push(mesh); },
  });
  const put = (id, raw) => {
    const part = { ...solid(raw), id }; const record = { id, spec: part, node: new THREE.Group(), meshes: [], solids: [], caps: [], anchors: {}, visible: true, animPos: new THREE.Vector3(), animQuat: new THREE.Quaternion(), animScale: new THREE.Vector3(1, 1, 1) };
    view.build(part, record);
    return record;
  };
  return { view, put };
}

test("a solid whose operations have no names is drawn, moves and grows like any other", () => {
  const { view, put } = stage();
  const record = put("heart", { ops: [{ add: "sphere", radius: 1 }, { add: "sphere", radius: 0.6, at: [0, 1, 0] }] });
  assert.ok(record.meshes.length >= 1);
  assert.equal(record.book.size, 0);
  assert.doesNotThrow(() => view.deform());
  const more = solid({ ops: [{ add: "sphere", radius: 1 }, { add: "tube", name: "aorta", path: [[0, 0, 0], [0, 3, 0]], radius: 0.3 }] });
  assert.doesNotThrow(() => view.expect(record, { ...more, id: "heart" }));
  assert.ok(view.regions.get("heart.aorta")?.absent);
  assert.doesNotThrow(() => view.forget(record));
});

test("a corrected solid keeps its regions when the old one is let go after it", () => {
  const { view, put } = stage();
  const ops = [{ add: "sphere", name: "body", radius: 1 }];
  const old = put("heart", { ops }); const now = put("heart", { ops: [...ops, { add: "sphere", name: "lobe", radius: 0.5, at: [1, 0, 0] }] });
  view.forget(old);
  assert.equal(view.regions.get("heart.body").owner, now);
  assert.ok(view.regions.get("heart.lobe"));
  assert.ok(!view.solids.has(old.solid) && view.solids.has(now.solid));
});

test("the sharp section picture comes though the plane trembles in its last digits", async () => {
  const { view, put } = stage();
  const record = put("s", { ops: [{ add: "sphere", radius: 1, name: "body" }] });
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
  const uniforms = []; const cap = view.capFor(record, [plane], plane, (css, planes, at, { flesh }) => { uniforms.push(flesh); return new THREE.MeshBasicMaterial(); });
  record.node.add(cap);
  for (let frame = 0; frame < 24; frame += 1) {
    record.node.rotation.y = frame % 2 ? 1e-9 : -1e-9; record.node.updateMatrixWorld(true);
    plane.normal.set(0, frame % 2 ? 1e-17 : -1e-17, -1); view.updateCaps(frame * 16);
  }
  for (let i = 0; i < 20 && uniforms[0].map.value.image.width < 300; i += 1) await new Promise((done) => setTimeout(done, 25));
  assert.ok(uniforms[0].map.value.image.width >= 300, `${uniforms[0].map.value.image.width} points wide`);
});

test("a solid says where it has matter, for rays that meet its cut face", () => {
  const { view, put } = stage();
  const record = put("pipe", { ops: [{ add: "tube", path: [[0, -2, 0], [0, 2, 0]], radius: 1, wall: 0.3 }] });
  record.node.position.set(5, 0, 0); record.node.updateMatrixWorld(true);
  assert.equal(view.fills(record.solid, new THREE.Vector3(5.85, 0, 0)), true);
  assert.equal(view.fills(record.solid, new THREE.Vector3(5, 0, 0)), false);
  assert.equal(view.fills(record.solid, new THREE.Vector3(0.85, 0, 0)), false);
});

test("motion for parts that stand already needs no parts of its own", () => {
  const parts = [{ id: "heart", shape: "solid", ops: [{ add: "sphere", radius: 1, name: "body" }] }, { id: "grow", shape: "solid", into: "heart", ops: [{ add: "tube", name: "aorta", path: [[0, 0, 0], [0, 3, 0]], radius: 0.3 }] }, { id: "a", shape: "gear", teeth: 24, spin: 10 }, { id: "b", shape: "gear", teeth: 12 }];
  const late = normalizeModelSpec({ parts: [], known: ["heart", "grow", "a", "b"], context: parts, animations: [{ part: "heart.aorta", squeeze: { amount: 0.2, rpm: 60 } }], links: [{ kind: "gear-mesh", driver: "a", follower: "b" }] });
  assert.deepEqual(late.errors, []);
  assert.deepEqual(late.spec.animations.map((anim) => [anim.type, anim.parts.join()]), [["squeeze", "heart.aorta"], ["spin", "b"]]);
  assert.equal(late.spec.animations[1].rpm, -20);
  assert.ok(normalizeModelSpec({ parts: [] }).errors.length, "an empty model is still an error");
});

test("paint goes all the way in: a cut through a painted band shows the band", () => {
  const part = solid({ color: "#808080", ops: [{ add: "box", size: [4, 4, 4], name: "body" }, { paint: "box", size: [6, 1, 6], name: "band", color: "#ff0000" }, { cut: "sphere", radius: 0.6, name: "hole", color: "#0000ff" }] });
  const made = Solid.build(part);
  const codes = made.field.codes;
  const colors = new Uint8Array(codes.length * 3);
  codes.forEach((def, i) => { if (def.region === "band") colors[i * 3] = 255; });
  const n = 64;
  const picture = Solid.section(made.field, { origin: [-2, -2, 0], U: [4, 0, 0], V: [0, 4, 0], nx: n, ny: n, colors });
  const red = (x, y) => { const p = (Math.floor(((y + 2) / 4) * n) * n + Math.floor(((x + 2) / 4) * n)) * 4; return picture[p] > 100 && picture[p + 3] > 127; };
  assert.equal(red(1.5, 0), true, "inside the band, on the cut face");
  assert.equal(red(-1.5, 0.2), true);
  assert.equal(red(1.5, 1.5), false, "outside the band");
});

test("a step's tint names parts and regions, and false gives the colour back", () => {
  const { spec, warnings } = normalizeModelSpec({ parts: [{ id: "chip", shape: "solid", ops: [{ add: "box", size: [4, 1, 2], name: "base" }, { paint: "box", size: [1, 1, 3], name: "channel", color: "blue" }] }, { id: "gate", shape: "box" }], steps: [{ id: "on", tint: { "chip.channel": "#2060ff", gate: "red", ghost: "green" } }, { id: "off", tint: { gate: false } }] });
  assert.deepEqual(spec.steps[0].tint, { "chip.channel": "#2060ff", gate: "red" });
  assert.deepEqual(spec.steps[1].tint, { gate: false });
  assert.ok(warnings.some((line) => line.includes("ghost")));
});

test("a solid with no axis of its own spins about the line its round operations lie on", () => {
  const drum = { id: "drum", shape: "solid", ops: [{ add: "lathe", axis: "x", profile: [[0, -2], [1, -2], [1, 2], [0, 2]] }, { add: "cylinder", axis: "x", radius: 1.4, height: 0.2 }] };
  const axisOf = (raw) => normalizeModelSpec(raw).spec.animations[0].axis;
  assert.deepEqual(axisOf({ parts: [{ ...drum, spin: 30 }] }), [1, 0, 0]);
  assert.deepEqual(axisOf({ parts: [drum], animations: [{ part: "drum", spin: { rpm: 30 } }] }), [1, 0, 0]);
  assert.deepEqual(axisOf({ parts: [{ ...drum, axis: "z", spin: 30 }] }), [0, 0, 1]);
  assert.deepEqual(axisOf({ parts: [{ id: "top", shape: "solid", spin: 30, ops: [{ add: "cylinder", radius: 1, height: 2 }] }] }), [0, 1, 0]);
});

test("a step can say how big a part is from then on", () => {
  const { spec, warnings } = normalizeModelSpec({ parts: [{ id: "pupil", shape: "sphere" }], steps: [{ id: "bright", scale: { pupil: 0.5, ghost: 2, } }, { id: "odd", scale: { pupil: [1, 0, 1] } }] });
  assert.deepEqual(spec.steps[0].scale, { pupil: [0.5, 0.5, 0.5] });
  assert.ok(!spec.steps[1]?.scale, "a size of nothing is left out");
  assert.ok(warnings.some((line) => line.includes("ghost")));
});

test("a solid opened twice on one plane is opened once", () => {
  const ops = [{ add: "ellipsoid", size: [7, 8, 5] }, { cut: "box", section: true, size: [16, 10, 6], at: [0, 0, 3.1] }];
  const cuts = (raw) => normalizeModelSpec({ parts: [raw] }).spec.parts[0].ops.filter((op) => op.op === "cut").length;
  assert.equal(cuts({ id: "a", shape: "solid", ops, cutaway: { axis: "z", at: 0.1 } }), 0);
  assert.equal(cuts({ id: "a", shape: "solid", ops, cutaway: { axis: "x", at: 0.1 } }), 1, "another plane is another cut");
  assert.equal(cuts({ id: "a", shape: "solid", ops }), 1);
});
