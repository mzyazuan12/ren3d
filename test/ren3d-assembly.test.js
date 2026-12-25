"use strict";

// Assembly checks (src/renderer/ren3d/assembly.js), the stricter label
// shortening in the spec normalizer: pure logic, any subject.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const A = require("../src/ren3d/assembly.js");
const Spec = require("../src/model3d-spec.js");

test("assembly: discs and rotors take the axis of the casing or shaft they sit on", () => {
  const parts = [
    { id: "case", shape: "shell", profile: [[-100, 40], [100, 40]] },
    { id: "fan", shape: "rotor", radius: 30, at: [-60, 0, 0] },
    { id: "lpc", shape: "rotor", radius: 20, at: [-20, 2, 0] },
    { id: "own", shape: "rotor", radius: 20, at: [0, 0, 0], axis: "z" },
    { id: "turned", shape: "rotor", radius: 20, at: [10, 0, 0], rotate: [0, 0, 90] },
    { id: "far", shape: "rotor", radius: 5, at: [0, 80, 0] },
    { id: "axle", shape: "shaft", length: 10, radius: 0.2, at: [300, 0, 0] },
    { id: "gear", shape: "gear", radius: 2, at: [303, 0, 0] },
    { id: "wheel", shape: "wheel", radius: 1, at: [300, 0, 0] },
  ];
  const fixes = A.alignAxes(parts);
  const axis = (id) => parts.find((part) => part.id === id).axis;
  assert.equal(axis("fan"), "x");
  assert.equal(axis("lpc"), "x");
  assert.equal(axis("own"), "z", "an axis the model gave is kept");
  assert.equal(axis("turned"), undefined, "a part the model turned is left alone");
  assert.equal(axis("far"), undefined, "off the axis line: not on that casing");
  assert.equal(axis("gear"), undefined, "a gear beside an axle (off its line) keeps its own axis");
  assert.equal(axis("wheel"), "y", "a wheel on a vertical shaft turns to it");
  assert.deepEqual(fixes.map((fix) => fix.id).sort(), ["fan", "lpc", "wheel"]);
  // Different frames never pair: a rotor inside a group is not on a top-level shaft.
  const framed = [{ id: "s", shape: "shell", profile: [[-5, 2], [5, 2]] }, { id: "r", shape: "rotor", radius: 1, parent: "g" }];
  assert.equal(A.alignAxes(framed).length, 0);
});

test("assembly: a cut-open part is drawn solid; a crank-driven piston gets a bore once", () => {
  const parts = [
    { id: "block", shape: "box", size: [4, 2, 2], cutaway: { axis: [0, 0, 1], view: true }, opacity: 0.35 },
    { id: "cover", shape: "box", size: [4, 2, 2], cutaway: true, material: "ghost" },
    { id: "lamp", shape: "sphere", radius: 1, cutaway: true, material: "glass", opacity: 0.4 },
    { id: "plain", shape: "box", opacity: 0.4 },
  ];
  assert.deepEqual(A.solidCutaways(parts), ["block", "cover"]);
  assert.equal(parts[0].opacity, undefined);
  assert.equal(parts[1].material, undefined);
  assert.equal(parts[2].opacity, 0.4, "glass stays glass");
  assert.equal(parts[3].opacity, 0.4, "not cut open: left alone");

  const engine = [
    { id: "crank", shape: "crank", throw: 43, at: [0, 0, 0] },
    { id: "p1", shape: "piston", radius: 40, height: 55, at: [-135, 170, 0] },
    { id: "p2", shape: "piston", radius: 40, height: 55, at: [135, 170, 0] },
    { id: "sleeve", shape: "cylinder", radius: 45, hollow: 41, height: 200, at: [135, 120, 0] },
  ];
  const links = [{ kind: "crank", driver: "crank", follower: "p1" }, { kind: "crank", driver: "crank", follower: "p2" }];
  const bores = A.sliderBores(engine, links);
  assert.equal(bores.length, 1, "p2 already runs in a hollow sleeve");
  const bore = bores[0];
  assert.equal(bore.id, "p1_bore");
  assert.equal(bore.axis, "y");
  assert.ok(bore.radius > 40 && bore.hollow > 40 && bore.hollow < bore.radius);
  // From just above the piston (top of stroke) to below it by the stroke (2 × throw).
  assert.ok(bore.at[1] + bore.height / 2 > 170 + 27.5 && bore.at[1] - bore.height / 2 < 170 - 27.5 - 86);
  assert.ok(bore.cutaway);
  assert.equal(A.sliderBores([...engine, bore], links).length, 0, "idempotent");
  // A slider pushed sideways gets a sideways bore.
  const side = A.sliderBores([{ id: "c", shape: "crank", at: [0, 0, 0] }, { id: "s", shape: "piston", radius: 1, height: 1, at: [5, 0.2, 0] }], [{ kind: "crank", driver: "c", follower: "s" }]);
  assert.equal(side[0].axis, "x");
});

test("assembly: the normalizer applies the rules and repeats nothing on a second pass", () => {
  const raw = { units: "mm", parts: [
    { id: "crank", shape: "crank", radius: 22, throw: 43, at: [0, 0, 0], spin: 40 },
    { id: "piston1", shape: "piston", radius: 40, height: 55, at: [-135, 170, 0] },
    { id: "block", shape: "box", size: [420, 230, 130], at: [0, 140, 0], cutaway: true, opacity: 0.35 },
    { id: "case", shape: "shell", profile: [[-100, 40], [100, 40]], at: [0, 500, 0] },
    { id: "fan", shape: "rotor", radius: 30, at: [-50, 500, 0] },
  ], links: [{ kind: "crank-slider", driver: "crank", follower: "piston1" }] };
  const first = Spec.normalizeModelSpec(raw);
  assert.deepEqual(first.errors, []);
  const ids = first.spec.parts.map((part) => part.id);
  assert.ok(ids.includes("piston1_bore"));
  assert.equal(first.spec.parts.find((part) => part.id === "fan").axis, "x");
  assert.equal(first.spec.parts.find((part) => part.id === "block").opacity, undefined);
  assert.equal(first.repairs.filter((note) => /bore|axis|drawn solid/.test(note)).length, 3);
  const second = Spec.normalizeModelSpec(first.spec);
  assert.deepEqual(second.spec.parts.map((part) => part.id), ids);
  assert.equal(second.repairs.filter((note) => /bore|axis|drawn solid/.test(note)).length, 0);
});

test("assembly: an ångström helix among parts written in nm is drawn in nm (no units given)", () => {
  const parts = [
    { id: "helix", shape: "dna", pairs: 21, at: [0, -7, 0] },
    { id: "strand", shape: "tube", path: [[-0.7, -3, 0], [-5, 7, 0]], radius: 0.13 },
    { id: "enzyme", shape: "torus", radius: 1.1, at: [0, 0, 0] },
  ];
  assert.deepEqual(A.generatorScales(parts, ""), [{ id: "helix", scale: 0.1 }]);
  assert.equal(parts[0].unitScale, 0.1);
  assert.deepEqual(A.generatorScales([{ ...parts[0], unitScale: undefined }, ...parts.slice(1)], "nm"), [], "units given: the engine converts them");
  // A helix with nothing else around it, or parts already at its scale, keeps ångström.
  assert.deepEqual(A.generatorScales([{ id: "h", shape: "dna", pairs: 21 }], ""), []);
  assert.deepEqual(A.generatorScales([{ id: "h", shape: "dna", pairs: 21 }, { id: "a", shape: "sphere", radius: 8, at: [20, 0, 0] }, { id: "b", shape: "sphere", radius: 8, at: [-20, 0, 0] }], ""), []);
});

test("assembly: a child written in figure coordinates under a parent moves into the parent's frame", () => {
  const parts = [
    { id: "base", shape: "cylinder", radius: 8, height: 3, at: [0, 0, 0] },
    { id: "tower", shape: "cone", radius: 3, height: 80, parent: "base", at: [0, 41.5, 0] },
    { id: "head", shape: "box", size: [12, 5, 5], parent: "tower", at: [1, 83, 0] },
    { id: "hub", shape: "sphere", radius: 2, parent: "head", at: [-7, 0, 0] },
    { id: "inside", shape: "box", size: [1, 2, 1], parent: "tower", at: [0, -36, 0] },
    { id: "cable", shape: "wire", parent: "tower", path: [[2, 79, 0], [0, 76, 0], [0, 6, 0]] },
    { id: "turned", shape: "box", size: [1, 1, 1], parent: "tower", rotate: [0, 0, 30], at: [0, 83, 0] },
  ];
  const fixes = A.parentFrames(parts);
  const at = (id) => parts.find((part) => part.id === id).at;
  assert.deepEqual(at("head"), [1, 41.5, 0], "now relative to the tower: on its top at y 83");
  assert.deepEqual(at("hub"), [-7, 0, 0], "already relative to the head: kept");
  assert.deepEqual(at("inside"), [0, -36, 0], "inside the tower in its frame: kept");
  assert.deepEqual(parts.find((part) => part.id === "cable").path, [[2, 37.5, 0], [0, 34.5, 0], [0, -35.5, 0]]);
  assert.deepEqual(at("turned"), [0, 83, 0], "a turned part is not guessed at");
  assert.deepEqual(fixes.map((fix) => fix.id).sort(), ["cable", "head"]);
  assert.equal(A.parentFrames(parts).length, 0, "idempotent");
  // Thin layers: a contact laid on a doped region, a gate on a thin oxide (judged by boxes).
  const chip = [
    { id: "body", shape: "box", size: [12, 2, 8], at: [0, 0, 0] },
    { id: "source", shape: "box", size: [3, 0.5, 6], at: [-4.5, 0.75, 0], parent: "body" },
    { id: "contact", shape: "box", size: [2, 0.2, 5], at: [-4.5, 1.1, 0], parent: "source" },
    { id: "oxide", shape: "box", size: [6, 0.06, 6], at: [0, 1.03, 0], parent: "body" },
    { id: "gate", shape: "box", size: [6, 0.4, 6], at: [0, 1.26, 0], parent: "oxide" },
    { id: "ok", shape: "box", size: [1, 0.2, 1], at: [0, 0.35, 0], parent: "source" },
  ];
  assert.deepEqual(A.parentFrames(chip).map((fix) => fix.id).sort(), ["contact", "gate"]);
  assert.deepEqual(chip.find((part) => part.id === "contact").at, [0, 0.35, 0]);
  assert.deepEqual(chip.find((part) => part.id === "gate").at, [0, 0.23, 0]);
  assert.deepEqual(chip.find((part) => part.id === "ok").at, [0, 0.35, 0]);
});

test("assembly: contact report, snapping floating clusters, readable sizes", () => {
  const box = (id, min, max) => ({ id, min, max });
  const boxes = [
    box("body", [0, 0, 0], [10, 4, 4]),
    box("lid", [0, 4, 0], [10, 5, 4]),
    box("knob", [4, 5.05, 1], [5, 6, 2]),
    box("foot", [0, -1, 0], [2, 0, 2]),
    box("foot2", [8, -1, 0], [10, 0, 2]),
    box("bolt", [12, 1, 1], [12.2, 1.2, 1.2]),
    box("nut", [12.2, 1, 1], [12.7, 1.5, 1.5]),
  ];
  const report = A.report(boxes, { labelled: new Set(["bolt", "knob"]) });
  assert.equal(report.parts, 7);
  assert.equal(report.touching, 5, "knob is within tolerance of the lid");
  assert.deepEqual(report.floating.sort(), ["bolt", "nut"]);
  assert.equal(report.clusters, 1);
  assert.deepEqual(report.tiny, ["bolt"]);
  const plan = A.snapPlan(boxes);
  assert.equal(plan.length, 1);
  assert.deepEqual(plan[0].ids.sort(), ["bolt", "nut"]);
  assert.equal(plan[0].to, "body");
  assert.ok(plan[0].delta[0] < -2 && plan[0].delta[0] > -2.2, "moves left by the gap plus a small bite");
  assert.equal(plan[0].delta[1], 0);
  // Moved, the cluster touches.
  const moved = boxes.map((b) => (plan[0].ids.includes(b.id) ? box(b.id, b.min.map((v, k) => v + plan[0].delta[k]), b.max.map((v, k) => v + plan[0].delta[k])) : b));
  assert.equal(A.report(moved).floating.length, 0);
  // Floating on purpose: a third or more apart (planets), or a wide gap (a second object beside).
  const planets = [box("sun", [0, 0, 0], [2, 2, 2]), box("p1", [5, 0, 0], [5.5, 0.5, 0.5]), box("p2", [9, 0, 0], [9.5, 0.5, 0.5]), box("p3", [-6, 0, 0], [-5.5, 0.5, 0.5])];
  assert.equal(A.snapPlan(planets).length, 0);
  // A small figure whose strays sit just off it (contacts beside a chip) is closed up, even at 3 of 7.
  const chip = [box("body", [0, 0, 0], [10, 1, 4]), box("gate", [3, 1, 1], [7, 1.3, 3]), box("ox", [3, 1, 0], [7, 1.05, 4]), box("src", [0, 1, 0], [3, 1.2, 4]),
    box("c1", [-2.4, 1, 1], [-0.3, 1.1, 3]), box("c2", [10.3, 1, 1], [12.4, 1.1, 3]), box("c3", [4, 1.6, 1], [5, 1.7, 2])];
  assert.equal(A.report(chip).floating.length, 3);
  assert.equal(A.snapPlan(chip).length, 3);
  const beside = [...boxes.slice(0, 3), box("other", [40, 0, 0], [41, 1, 1])];
  assert.equal(A.snapPlan(beside).length, 0);
  assert.equal(A.readableScale(1, 100), 2.5);
  assert.equal(A.readableScale(2, 100), 1.5);
  assert.equal(A.readableScale(5, 100), 1);
});

test("labels: flags name the part in at most 3 words / 24 characters, by plain rules", () => {
  const shown = (text, id = "x") => Spec.normalizeModelSpec({ parts: [{ id, shape: "box", label: text }] }).spec.parts[0].label;
  const cases = [
    ["Heart (cut open)", "body", "Heart"],
    ["Camera port (CSI)", "port", "Camera port"],
    ["Loss f(x,y)", "loss", "Loss f(x,y)"],
    ["Left atrium → left ventricle", "flow", "To left ventricle"],
    ["Pulmonary artery (→ lungs)", "pa", "Pulmonary artery"],
    ["Superior vena cava: from upper body", "svc", "Superior vena cava"],
    ["Right pump: lungs", "rp", "Right pump"],
    ["Gas pushes engine forward: thrust", "t", "Thrust"],
    ["Outer casing, cut open", "casing", "Outer casing"],
    ["Large sprocket — easy", "s1", "Large sprocket"],
    ["Signal flows forward", "signal", "Signal"],
    ["Fork moves this way", "forkdir", "Fork"],
    ["Cooling air around the liner", "coolingAir", "Cooling air"],
    ["Air gains pressure and temperature", "compressedAir", "Compressed air"],
    ["Single-strand binding proteins", "ssb", "Binding proteins"],
    ["2 · The sensor's resistance changes", "h2", "2 · Sensor's resistance"],
    ["Hard drive", "hdd", "Hard drive"],
    ["Heat pumps", "hp", "Heat pumps"],
    ["High-pressure compressor", "hpc", "High-pressure compressor"],
    ["Spark plug", "plug", "Spark plug"],
  ];
  for (const [text, id, want] of cases) assert.equal(shown(text, id).text, want, text);
  const label = shown("Cooling air around the liner", "coolingAir");
  assert.equal(label.full, "Cooling air around the liner", "the words she says stay with the part");
  // Normalized twice: the same flag and the same words.
  const again = Spec.normalizeModelSpec({ parts: [{ id: "c", shape: "box", label }] }).spec.parts[0].label;
  assert.deepEqual(again, label);
  // Text without spaces (Japanese) is left whole.
  assert.equal(shown("電子が流れる通り道のチャネル").text, "電子が流れる通り道のチャネル");
});

test("engine: assembly checks are wired (diagnostics, settle on build, units for ångström generators, solid housings)", () => {
  const engine = fs.readFileSync(path.join(__dirname, "../src/ren-3d.js"), "utf8");
  for (const name of ["function assemblyBoxes", "function assemblyReport", "function settleAssembly", "function toUnits", "function solidify", "assembly: assemblyReport()"]) assert.ok(engine.includes(name), name);
  const runtime = fs.readFileSync(path.join(__dirname, "../src/index.js"), "utf8");
  assert.ok(runtime.includes('"ren3d/assembly.js"'));
  assert.ok(Spec.MODEL_GUIDE.includes("ASSEMBLE it like the real thing"));
});

test("flags: a lopsided pair of rows sends flags whose anchors sit mid-figure to the other row", () => {
  const Flags = require("../src/ren3d/flags.js");
  const object = { x0: 100, y0: 100, x1: 600, y1: 300 };
  const frame = { w: 760, h: 520, pad: 8 };
  // Five anchors just above the middle of a long, thin figure (a jet seen from above the side).
  const entries = [0, 1, 2, 3, 4].map((i) => ({ id: `f${i}`, sx: 150 + i * 30, sy: 185 + i, w: 90, h: 28 }));
  const out = Flags.layout(entries, object, frame);
  const rows = { top: 0, bottom: 0 };
  for (const entry of entries) rows[out.get(entry.id).row] += 1;
  assert.ok(Math.abs(rows.top - rows.bottom) <= 2, JSON.stringify(rows));
  // Anchors near the top edge stay on top (a long leader across the body would be worse).
  const high = [0, 1, 2, 3].map((i) => ({ id: `h${i}`, sx: 200 + i * 40, sy: 120, w: 90, h: 28 }));
  const kept = Flags.layout(high, object, frame);
  assert.ok(high.every((entry) => kept.get(entry.id).row === "top"));
});
