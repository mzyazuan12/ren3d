"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Spec = require("../src/model3d-spec");

test("model3d: parts are normalized, aliases repaired and errors name the part", () => {
  const result = Spec.normalizeModelSpec({
    parts: [
      { id: "base", shape: "cube", size: 2, label: "Base", material: "steel" },
      { id: "arm", shape: "rod", radius: 0.1, height: 2, at: [0, "1 + 0.2*sin(t)", 0], parent: "base" },
      { id: "oops", shape: "pistn" },
    ],
  });
  assert.equal(result.spec.parts[0].shape, "box");
  assert.deepEqual(result.spec.parts[0].size, [2, 2, 2]);
  assert.equal(result.spec.parts[0].material, "metal");
  assert.equal(result.spec.parts[0].color, "steel");
  assert.deepEqual(result.spec.parts[0].label, { text: "Base" });
  assert.equal(result.spec.parts[1].shape, "cylinder");
  assert.equal(result.spec.parts[1].at[1], "1 + 0.2*sin(t)");
  assert.match(result.repairs.join(" "), /"cube" read as "box"/);
  // A misspelt shape is read as the nearest one; an unknown word becomes a
  // stand-in solid with a note, so one slip never loses the whole model.
  assert.equal(result.spec.parts[2].shape, "piston");
  assert.match(result.repairs.join(" "), /part "oops": shape "pistn" read as "piston"/);
  assert.deepEqual(result.errors, []);
  const unknown = Spec.normalizeModelSpec({ parts: [{ id: "x", shape: "flux_capacitor", size: [1, 2, 3] }] });
  assert.equal(unknown.spec.parts[0].shape, "box");
  assert.match(unknown.warnings.join(" "), /"flux_capacitor" is not a shape; drawn as a box/);
});

test("model3d: formulas are checked, sizes may not use t, constants fold", () => {
  const bad = Spec.normalizeModelSpec({ parts: [{ id: "a", shape: "sphere", radius: "0.5 + 0.1*sin(t)" }, { id: "b", shape: "box", at: [0, "foo(t)", 0] }] });
  assert.match(bad.errors.join(" "), /uses t \(time\)/);
  assert.match(bad.errors.join(" "), /foo/);
  const good = Spec.normalizeModelSpec({ params: { k: { min: 0, max: 2, value: 1 } }, parts: [{ id: "a", shape: "sphere", radius: "k/2" }, { id: "b", shape: "box", rotate: [0, "2*pi", 0] }] });
  assert.deepEqual(good.errors, []);
  assert.equal(good.spec.parts[0].radius, "k/2");
  assert.equal(good.spec.parts[0].dynamic, true);
  assert.ok(Math.abs(good.spec.parts[1].rotate[1] - 2 * Math.PI) < 1e-9);
});

test("model3d: normalizing twice gives the same spec", () => {
  const raw = {
    params: { k: { min: 0, max: 5, value: 2, label: "Spring constant" } },
    parts: [
      { id: "m", shape: "molecule", atoms: [{ el: "O", at: [0, 0, 0] }, { el: "H", at: [0.96, 0, 0] }, { el: "H", at: [-0.24, 0.93, 0] }], bonds: [[0, 1], [0, 2]], style: "ball" },
      { id: "o", shape: "orbital", orbital: "4pz" },
      { id: "l", shape: "crystal", lattice: "rock salt", cells: 2, cell_edges: false },
      { id: "e", shape: "earth", cutaway: "wedge" },
      { id: "s", shape: "surface", fn: "sin(x)*cos(k*y)", z_range: [-1, 1], axis_labels: ["x", "y", "z"] },
      { id: "g", shape: "gear", teeth: 18, module: 0.1, repeat: { radial: 3 } },
      { id: "spring", shape: "coil", radius: 0.3, turns: 8, length: 2 },
      { id: "c", shape: "pipe", radius: 1, height: 2, hollow: true },
    ],
    animations: [{ part: "g", spin: { axis: "z", rpm: 20 } }, { part: "spring", scale: [1, 0.6, 1], loop: "pingpong" }],
    states: { open: { explode: 1, focus: "g", xray: ["g"], section: { axis: "x", at: 0 } } },
    labels: "legend",
    view: "front",
  };
  const once = Spec.normalizeModelSpec(raw);
  assert.deepEqual(once.errors, []);
  const twice = Spec.normalizeModelSpec(once.spec);
  assert.deepEqual(twice.errors, []);
  assert.deepEqual(twice.spec, once.spec);
  assert.equal(once.spec.parts.find((part) => part.id === "o").n, 4);
  assert.equal(once.spec.parts.find((part) => part.id === "l").lattice, "nacl");
  assert.equal(once.spec.parts.find((part) => part.id === "e").cutaway, "wedge");
});

test("model3d: compounds, 3D scans and proteins become needs; animations and states are checked", () => {
  const result = Spec.normalizeModelSpec({
    parts: [{ id: "caf", shape: "molecule", name: "caffeine" }, { id: "heart", shape: "model", query: "human heart" }, { id: "hb", shape: "protein", pdb: "4hhb" }],
    animations: [{ part: "ghost", spin: true }],
    states: { look: { focus: ["nobody"], view: "sideways" } },
  });
  assert.deepEqual(result.needs, [
    { part: "caf", kind: "molecule", name: "caffeine" },
    { part: "heart", kind: "model", query: "human heart" },
    { part: "hb", kind: "protein", pdb: "4HHB" },
  ]);
  assert.match(result.errors.join(" "), /animation "anim1" moves "ghost"/);
  assert.match(result.warnings.join(" "), /unknown part "nobody"/);
  assert.match(result.warnings.join(" "), /view "sideways" is unknown/);
  // The kit vocabulary plus three worked examples and the gradient-descent one
  // (about 2.2k tokens; it rides in every board and show_visual prompt).
  assert.ok(Spec.MODEL_GUIDE.length <= 9000, `MODEL_GUIDE is ${Spec.MODEL_GUIDE.length} chars`);
  assert.ok(Spec.THREE_GUIDE.length <= 1000);
});

// ---------------------------------------------------------------- motion

test("model3d: times are ms (under 60 means seconds) and a path too fast to follow is paced to her sentence", () => {
  const result = Spec.normalizeModelSpec({
    parts: [{ id: "a", shape: "box" }, { id: "s", shape: "surface", fn: "x^2+y^2" }, { id: "b", shape: "sphere", on: "s", at: [2, 1] }],
    animations: [
      { part: "a", move: { to: [0, 1, 0] }, duration: 2 },
      { part: "a", rotate: [0, 90, 0], duration: "800ms" },
      { part: "a", scale: 2, duration: 1500 },
      { part: "a", opacity: 0.2, duration: 0.1 },
      { id: "walk", part: "b", type: "path", points: [[2, 1], [1, 0.5], [0.5, 0.25], [0.2, 0.1]], duration: 300 },
    ],
  });
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.spec.animations.slice(0, 4).map((anim) => anim.ms), [2000, 800, 1500, 300]);
  const walk = result.spec.animations.find((anim) => anim.id === "walk");
  assert.equal(walk.ms, undefined, "a path faster than 220 ms a step plays over the sentence instead");
  assert.equal(walk.loop, false, "paths play once unless asked to loop");
  assert.match(result.repairs.join(" "), /animation "walk" lasted 300 ms for 4 points/);
  const again = Spec.normalizeModelSpec(result.spec);
  assert.deepEqual(again.errors, []);
  assert.deepEqual(again.spec, result.spec, "normalizing twice gives the same spec");
});

test("model3d: an iterate rule on a surface is worked out by the engine (gradient descent)", () => {
  const spec = Spec.normalizeModelSpec({
    params: { eta: { min: 0.02, max: 0.6, value: 0.1, label: "Learning rate" } },
    parts: [{ id: "loss", shape: "surface", fn: "x^2 + y^2", x: [-3, 3], y: [-3, 3] }, { id: "ball", shape: "sphere", radius: 0.07, on: "loss", at: [2.5, 1.5] }],
    animations: [{ id: "descend", part: "ball", type: "iterate", start: { x: 2.5, y: 1.5 }, update: { x: "x - eta*dfdx", y: "y - eta*dfdy" }, steps: 18, arrow: "gradient", readout: "step {n} · f = {f}" }],
  });
  assert.deepEqual(spec.errors, []);
  assert.deepEqual(spec.warnings, []);
  const anim = spec.spec.animations[0];
  assert.equal(anim.on, "loss", "the path follows its part's surface");
  assert.equal(anim.trail, true);
  assert.equal(anim.markers, true);
  assert.equal(anim.arrow, "gradient");
  const path = Spec.computePath(anim, spec.spec);
  assert.equal(path.error, null);
  assert.equal(path.points.length, 19);
  // x ← x − 0.1·2x = 0.8x: exact geometric decay, f decreasing every step.
  path.points.forEach(([x, y, f], k) => {
    assert.ok(Math.abs(x - 2.5 * 0.8 ** k) < 1e-6, `x at step ${k}`);
    assert.ok(Math.abs(y - 1.5 * 0.8 ** k) < 1e-6, `y at step ${k}`);
    assert.ok(Math.abs(f - (x * x + y * y)) < 1e-9);
  });
  assert.ok(path.samples.every((sample, k) => k === 0 || sample.f < path.samples[k - 1].f));
  assert.ok(Math.abs(path.samples[0].dfdx - 5) < 1e-6 && Math.abs(path.samples[0].dfdy - 3) < 1e-6, "numeric slope of the surface");
  // A bigger step size from the slider: the same rule, recomputed.
  const fast = Spec.computePath(anim, spec.spec, { eta: 0.45 });
  assert.ok(Math.abs(fast.points[1][0] - 2.5 * 0.1) < 1e-6);
  const diverging = Spec.computePath(anim, spec.spec, { eta: 1.2 });
  assert.equal(diverging.diverged, true, "a step size that overshoots leaves the surface and stops");
});

test("model3d: broken rules, unused sliders and still paths are reported in words the model can act on", () => {
  const unknown = Spec.normalizeModelSpec({ params: { k: { min: 0, max: 1, value: 0.5 } }, parts: [{ id: "s", shape: "surface", fn: "x*y" }, { id: "b", shape: "sphere", on: "s", at: [1, 1] }], animations: [{ part: "b", type: "iterate", start: { x: 1, y: 1 }, update: { x: "x - foo*dfdx" }, steps: 5 }] });
  assert.match(unknown.errors.join(" "), /animation "anim1" has the unknown name "foo"/);
  assert.match(unknown.warnings.join(" "), /param "k" is not used by any formula/);
  const nan = Spec.normalizeModelSpec({ parts: [{ id: "s", shape: "surface", fn: "x^2+y^2" }, { id: "b", shape: "sphere", on: "s" }], animations: [{ part: "b", type: "iterate", start: { x: 1, y: 1 }, update: { x: "sqrt(-1)", y: "y" } }] });
  assert.match(nan.errors.join(" "), /stops at step 0: the update for x is not a number/);
  const still = Spec.normalizeModelSpec({ parts: [{ id: "s", shape: "surface", fn: "x^2+y^2" }, { id: "b", shape: "sphere", on: "s" }], animations: [{ part: "b", type: "iterate", start: { x: 0, y: 0 }, update: { x: "x - 0.1*dfdx", y: "y - 0.1*dfdy" } }] });
  assert.match(still.warnings.join(" "), /never moves/);
  const notSurface = Spec.normalizeModelSpec({ parts: [{ id: "box", shape: "box" }, { id: "b", shape: "sphere", on: "box" }] });
  // A part may rest on any other part ("on"); only an unknown id is noted.
  assert.deepEqual(notSurface.errors, []);
  assert.equal(notSurface.spec.parts[1].on, "box");
  const nowhere = Spec.normalizeModelSpec({ parts: [{ id: "b", shape: "sphere", on: "nothing" }] });
  assert.match(nowhere.warnings.join(" "), /part "b" has "on": "nothing", which is not a part id/);
  assert.equal(nowhere.spec.parts[0].on, undefined);
  const short = Spec.normalizeModelSpec({ parts: [{ id: "a", shape: "box" }], animations: [{ part: "a", type: "path", points: [[0, 0, 0]] }] });
  assert.match(short.errors.join(" "), /needs at least 2 points/);
});

test("model3d: keyframes, a descent shortcut and formula paths", () => {
  const kf = Spec.normalizeModelSpec({ parts: [{ id: "a", shape: "box" }], animations: [{ part: "a", type: "keyframes", keys: [{ time: 0, at: [0, 0, 0] }, { time: 2000, at: [0, 2, 0], opacity: 0.5 }, { time: 4000, at: [2, 2, 0] }] }] });
  assert.deepEqual(kf.errors, []);
  assert.deepEqual(kf.spec.animations[0].keys.map((key) => key.time), [0, 0.5, 1]);
  assert.equal(kf.spec.animations[0].ms, 4000);
  const descent = Spec.normalizeModelSpec({ parts: [{ id: "s", shape: "surface", fn: "x^2+y^2" }, { id: "b", shape: "sphere", on: "s" }], animations: [{ part: "b", type: "gradient_descent", rate: 0.2, start: [2, 1], steps: 10 }] });
  assert.deepEqual(descent.errors, []);
  assert.deepEqual(descent.spec.animations[0].iterate.update, { x: "x - (0.2)*dfdx", y: "y - (0.2)*dfdy" });
  const loop = Spec.normalizeModelSpec({ parts: [{ id: "s", shape: "surface", fn: "sin(x)*cos(y)" }, { id: "b", shape: "sphere", on: "s" }], animations: [{ part: "b", type: "path", xy: ["2*cos(u)", "2*sin(u)"], range: [0, 6.283], loop: true }] });
  assert.deepEqual(loop.errors, []);
  const ring = Spec.computePath(loop.spec.animations[0], loop.spec);
  assert.ok(ring.points.length > 100);
  assert.ok(ring.points.every(([x, y]) => Math.abs(Math.hypot(x, y) - 2) < 1e-3));
  // The guide's own examples are valid and move.
  let examples = 0;
  for (const match of Spec.MODEL_GUIDE.matchAll(/Example[^:]*:[^{]*(\{.*\})$/gm)) {
    examples += 1;
    const example = Spec.normalizeModelSpec(JSON.parse(match[1]));
    assert.deepEqual([...example.errors, ...example.warnings, ...example.repairs], [], match[0].slice(0, 40));
    if (!example.spec.animations?.some((anim) => anim.type === "path")) continue;
    const path = Spec.computePath(example.spec.animations.find((anim) => anim.type === "path"), example.spec);
    assert.ok(path.points.length > 10 && !path.error);
  }
  assert.ok(examples >= 3);
});
