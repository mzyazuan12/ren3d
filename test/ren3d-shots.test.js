"use strict";
// The shot director (src/renderer/ren3d/shots.js): what it chooses to film,
// from where, and how the camera gets there.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Shots = require("../src/ren3d/shots.js");
const Pacer = require("../src/ren3d/pacer.js");
const Spec = require("../src/model3d-spec.js");

const DEG = Math.PI / 180;
const wide = { az: 0.3, el: 0.23, h: 9.6, x: 0, y: 0, z: 0, lens: 30, ox: 0, oy: 0, follow: 0, swing: 1 };
const close = { az: -0.25, el: 0.3, h: 4, x: -2, y: 0.4, z: 0.2, lens: 25, ox: 0, oy: 0.01, follow: 1, swing: 0.4 };
const box = (x, y, z, r) => [-1, 1].flatMap((i) => [-1, 1].flatMap((j) => [-1, 1].map((k) => [x + i * r, y + j * r, z + k * r])));
const part = (id, ratio, more = {}) => ({ id, ratio, said: null, ...more });
const ctx = (more = {}) => ({ wide, prev: wide, centre: [0, 0, 0], radius: 5, aspect: 1.4, free: { w: 0.88, h: 0.8 }, points: box(-3, 0, 0, 0.6), subject: {}, used: [], ...more });

test("a move starts and lands softly: no jump in speed, never past its goal", () => {
  let last = 0; let speed = 0; let top = 0;
  for (let i = 1; i <= 2000; i += 1) {
    const k = Shots.glide(i / 2000); const v = (k - last) * 2000;
    assert.ok(k >= last && k <= 1 + 1e-12);
    assert.ok(Math.abs(v - speed) < 0.02, `a jerk at ${i / 2000}`);
    top = Math.max(top, v); last = k; speed = v;
  }
  assert.equal(Shots.glide(0), 0); assert.equal(Shots.glide(1), 1);
  assert.ok(speed < 0.02 && Math.abs(top - Shots.CRUISE) < 0.01);
});

test("a move broken off bends into the next one at the speed it has", () => {
  const rig = Shots.createRig(wide);
  rig.go(close, { now: 0, ms: 1200 });
  const other = { ...close, x: 3, az: 0.5, h: 5 };
  const before = [540, 548, 556].map((t) => rig.at(t));
  rig.go(other, { now: 556, ms: 1300 });
  const after = [556, 564, 572].map((t) => rig.at(t));
  for (const key of ["az", "x", "h"]) {
    assert.ok(Math.abs(after[0][key] - before[2][key]) < 1e-9, `${key} jumped`);
    const v0 = before[2][key] - before[1][key]; const v1 = after[1][key] - after[0][key];
    assert.ok(Math.abs(v1 - v0) < Math.abs(v0) * 0.12 + 1e-6, `${key} changed speed at once: ${v0} → ${v1}`);
  }
  const end = rig.at(556 + 1300);
  for (const key of ["az", "x", "h", "lens"]) assert.ok(Math.abs(end[key] - other[key]) < 1e-6);
  assert.equal(rig.moving(556 + 1300), false);
});

test("the camera turns the short way round", () => {
  const rig = Shots.createRig({ ...wide, az: 3 });
  rig.go({ ...wide, az: -3 }, { now: 0, ms: 1000 });
  const mid = rig.at(500).az;
  assert.ok(mid > 3 && mid < 3.4, String(mid));
});

test("moves take 0.8 to 1.7 s at a comfortable speed; far ones go by way of a wider picture", () => {
  const near = Shots.moveOf(wide, close, { wide: wide.h });
  assert.ok(near.ms >= 850 && near.ms <= 1700, String(near.ms));
  assert.equal(near.open, 0);
  const turn = Shots.moveOf(wide, { ...wide, az: wide.az + 40 * DEG }, { wide: wide.h });
  assert.ok((turn.turn / (turn.ms / 1000)) * Shots.CRUISE <= Shots.PACE.turn * 1.03);
  const far = Shots.moveOf(close, { ...close, x: 5 }, { wide: wide.h });
  assert.ok(far.open > 0.2 && far.ms <= 2400);
  const rig = Shots.createRig(close); rig.go({ ...close, x: 5 }, { now: 0, ms: far.ms, open: far.open });
  assert.ok(rig.at(far.ms / 2).h > close.h * 1.2, "it opens on the way");
  const round = Shots.moveOf(close, { ...close, az: close.az + 90 * DEG }, { wide: wide.h });
  const over = Shots.createRig(close); over.go({ ...close, az: close.az + 90 * DEG }, { now: 0, ms: round.ms, open: round.open });
  assert.ok(over.at(round.ms / 2).h > wide.h * 0.85, "to the other side only through a wide");
});

test("sentences are cut with their times, numbers left whole, short ones joined", () => {
  const text = "The piston drops 3.5 cm and pulls in air. Then the valve shuts and it is squeezed hard. Good.";
  const times = Pacer.wordTimes(text, 9000, null);
  const list = Shots.sentences(text, times, 9000);
  assert.deepEqual(list.map((item) => item.text.trim()), ["The piston drops 3.5 cm and pulls in air.", "Then the valve shuts and it is squeezed hard. Good."]);
  const then = times.find((word) => word.word === "then").at;
  assert.ok(Math.abs(list[1].from - then) < 1 && list[0].to === list[1].from && list[1].to === 9000);
  const jp = "右心房に血液が入ります。次に三尖弁を通って右心室へ流れます。";
  assert.equal(Shots.sentences(jp, Pacer.wordTimes(jp, 9000, null), 9000).length, 2);
  assert.deepEqual(Shots.sentences("", [], 4000), []);
});

test("open wide, and stay wide for a small figure or one part", () => {
  const state = { parts: 8, kind: "wide", history: [], ids: [] };
  assert.equal(Shots.decide({ first: true, ms: 8000, subjects: [part("a", 0.2, { said: 100 })] }, state).kind, "stay");
  assert.equal(Shots.decide({ first: true, ms: 8000, subjects: [part("a", 0.2, { said: 100 })] }, { ...state, kind: "push" }).kind, "pull");
  assert.equal(Shots.decide({ ms: 8000, subjects: [part("a", 0.2, { said: 100 })] }, { ...state, parts: 1 }).kind, "stay");
  assert.equal(Shots.decide({ ms: 8000, subjects: [] }, state).kind, "stay");
});

test("the shot follows from what the sentence is about", () => {
  const state = { parts: 8, kind: "wide", history: ["push"], ids: [] };
  const kind = (subjects, more = {}, beat = {}) => Shots.decide({ ms: 5000, subjects, ...beat }, { ...state, ...more });
  assert.equal(kind([part("a", 0.3)], { history: [] }).kind, "push");
  assert.equal(kind([part("screw", 0.06)]).kind, "macro");
  assert.equal(kind([part("chamber", 0.3, { cut: [0, 0, 1] })]).kind, "inside");
  assert.equal(kind([part("air", 0.9, { flow: true })]).kind, "follow");
  assert.equal(kind([part("moon", 0.1, { travels: true })]).kind, "follow");
  assert.equal(kind([part("wheel", 0.3, { spin: [0, 1, 0], flatPart: true })]).kind, "plan");
  assert.equal(kind([part("wheel", 0.3, { spin: [0, 0, 1], flatPart: true })]).kind, "side");
  const way = kind([part("b", 0.2, { said: 1800 }), part("a", 0.2, { said: 200 })], {}, { groupRatio: () => 0.7 });
  assert.equal(way.kind, "travel"); assert.deepEqual(way.ids, ["a", "b"], "in the order she says them");
  // What she names, not all that glows; not the housing round it.
  assert.deepEqual(kind([part("a", 0.2, { said: 300 }), part("b", 0.2)]).ids, ["a"]);
  assert.deepEqual(kind([part("block", 0.9, { said: 100 }), part("piston", 0.2, { said: 900 })]).ids, ["piston"]);
  // Back out for the whole; from a close shot only.
  assert.equal(kind([part("block", 0.9)], { kind: "push" }).kind, "pull");
  assert.equal(kind([], { kind: "push", age: 9000 }).kind, "pull");
  assert.equal(kind([], { kind: "push", age: 1000 }).kind, "stay");
  // Still on the same part: the camera stays, or looks round it in a long sentence.
  assert.equal(kind([part("a", 0.2)], { kind: "push", ids: ["a"] }, { ms: 3000 }).kind, "stay");
  assert.equal(kind([part("a", 0.2)], { kind: "push", ids: ["a"] }, { ms: 6000 }).kind, "arc");
  // Never the same kind twice running when another fits.
  assert.notEqual(kind([part("chamber", 0.3, { cut: [0, 0, 1] })], { history: ["inside"], kind: "inside", ids: ["x"] }).kind, "inside");
  // Too short to move, and blocks and words are read from the front.
  assert.equal(kind([part("a", 0.2)], {}, { ms: 1500 }).kind, "stay");
  assert.equal(kind([part("a", 0.08)], { flat: true }).kind, "push");
});

test("a shot written on the step is taken, in any of its words; an unknown one is not", () => {
  const state = { parts: 8, kind: "wide", history: [], ids: [] };
  const beat = { ms: 5000, subjects: [part("piston", 0.2), part("crank", 0.3, { said: 50 })] };
  assert.deepEqual([Shots.shotName("push-in"), Shots.shotName("Close up"), Shots.shotName("top"), Shots.shotName("whoosh")], ["push", "push", "plan", null]);
  const asked = Shots.decide({ ...beat, shot: "macro", on: ["piston"] }, state);
  assert.deepEqual([asked.kind, asked.ids], ["macro", ["piston"]]);
  assert.equal(Shots.decide({ ...beat, shot: "wide" }, state).kind, "wide");
  assert.equal(Shots.decide({ ms: 5000, subjects: [], shot: "plan" }, state).whole, true);
  assert.equal(Shots.decide({ ...beat, shot: "whoosh" }, state).kind, Shots.decide(beat, state).kind);
  const made = Spec.normalizeModelSpec({ parts: [{ id: "a", shape: "box" }, { id: "b", shape: "box" }], steps: [{ id: "s", shot: "push-in", on: "b" }, { id: "t", shot: "whoosh" }] });
  assert.deepEqual([made.spec.steps[0].shot, made.spec.steps[0].on, made.spec.steps[1].shot], ["push", ["b"], undefined]);
  assert.ok(made.warnings.some((line) => line.includes("whoosh")));
  assert.equal(made.errors.length, 0);
});

test("the subject takes a third to two thirds of the frame, seen by a camera outside the figure", () => {
  for (const kind of ["push", "inside", "macro", "side"]) for (const r of [0.5, 0.8, 1.2]) for (const x of [-3, 0, 3]) {
    const c = ctx({ points: box(x, 0, 0, r) });
    for (const pose of Shots.candidates(kind, c)) {
      const seen = Shots.extentOf(c.points, Shots.direction(pose.az, pose.el));
      const share = Math.max(seen.h / pose.h, seen.w / (pose.h * c.aspect));
      assert.ok(share < 0.68, `${kind} ${r}: ${share}`);
      if (r > 0.6) assert.ok(share > 0.3, `${kind} ${r}: ${share}`);
      const d = Shots.distanceOf(pose); const dir = Shots.direction(pose.az, pose.el);
      const eye = [pose.x + dir[0] * d, pose.y + dir[1] * d, pose.z + dir[2] * d];
      assert.ok(Math.hypot(...eye) > c.radius * 1.1, "the lens is longer, the camera is not inside the figure");
      assert.ok(pose.h < wide.h && pose.lens >= 7 && pose.lens <= 40);
    }
  }
});

test("angles: the cut face stays open, a wheel is seen along its axle, a long part lies across", () => {
  const best = (kind, more) => Shots.candidates(kind, ctx(more))[0];
  const angle = (axis, pose) => Math.acos(Math.abs(axis.reduce((sum, v, i) => sum + v * Shots.direction(pose.az, pose.el)[i], 0))) / DEG;
  assert.ok(angle([0, 0, 1], best("inside", { subject: { cut: [0, 0, 1] } })) < 45);
  assert.ok(angle([1, 0, 0], best("push", { subject: { long: [1, 0, 0] } })) > 50);
  const left = best("push", { points: box(-4, 0, 0, 0.6) }); const right = best("push", { points: box(4, 0, 0, 0.6) });
  assert.ok(left.az < right.az, "a part at an end is filmed from its own side");
});

test("an angle its subject cannot be seen from loses to one it can", () => {
  const list = [{ score: 1, seen: 0.1, area: 0.1, body: 0.6 }, { score: 0.4, seen: 0.9, area: 0.1, body: 0.6 }, { score: 0.5, seen: 0.9, area: 0.1, body: 0.1 }];
  assert.equal(Shots.choose(list).score, 0.4);
  assert.equal(Shots.choose([]), null);
});

test("neighbouring shots differ clearly or are one", () => {
  assert.equal(Shots.differs(close, { ...close, az: close.az + 12 * DEG }), false);
  assert.equal(Shots.differs(close, { ...close, az: close.az + 34 * DEG }), true);
  assert.equal(Shots.differs(close, { ...close, h: close.h * 1.5 }), true);
});

test("the move lands as the word is said, after the last shot was looked at, or not at all", () => {
  assert.ok(Math.abs(Shots.startAt({ said: 3000, lineMs: 8000, moveMs: 1200 }) - (3000 - 864)) < 1);
  assert.equal(Shots.startAt({ said: 100, lineMs: 8000, moveMs: 1200 }), 220);
  assert.equal(Shots.startAt({ said: 1000, lineMs: 8000, moveMs: 1200, freeAt: 2500 }), 2500);
  assert.equal(Shots.startAt({ said: 1000, lineMs: 4000, moveMs: 1200, freeAt: 3500 }), null);
});

test("along a way: even, rounded, its ends left out", () => {
  const way = [[0, 0, 0], [4, 0, 0], [4, 4, 0]];
  assert.deepEqual(Shots.along(way, 0.5), [4, 0, 0]);
  const soft = Shots.smoothed(way);
  const turns = soft.slice(1, -1).map((p, i) => { const a = p.map((v, k) => v - soft[i][k]); const b = soft[i + 2].map((v, k) => v - p[k]); return Math.acos(Math.min(1, (a[0] * b[0] + a[1] * b[1]) / (Math.hypot(...a) * Math.hypot(...b) || 1))) / DEG; });
  assert.ok(Math.max(...turns) < 25, `a corner of ${Math.max(...turns)}°`);
  const cut = Shots.trimmed(way, 1);
  assert.ok(Math.abs(cut[0][0] - 1) < 1e-9 && Math.abs(cut[cut.length - 1][1] - 3) < 1e-9);
});

test("the engine loads the director, and the author's guide offers its shots", () => {
  const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
  assert.match(read("src/index.js"), /ren3d\/shots\.js/);
  const guide = read("src/guide.js");
  const named = /"shot":"([a-z|]+)"/.exec(guide)[1].split("|");
  for (const name of named) assert.equal(Shots.shotName(name), name);
});

test("flags of a close shot stay off what the shot is about", () => {
  const Flags = require("../src/ren3d/flags.js");
  const frame = { w: 640, h: 460, pad: 8, top: 8, bottom: 8 };
  const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  // Three valves side by side at the top of the picture, their heads at its edge.
  const keep = [{ id: "a", hull: box(180, 0, 230, 200), weight: 1 }, { id: "b", hull: box(290, 0, 340, 200), weight: 0.8 }, { id: "c", hull: box(400, 0, 450, 200), weight: 0.8 }, { id: "wall", points: Array.from({ length: 40 }, (_, i) => [150 + (i % 8) * 45, 230 + Math.floor(i / 8) * 40]), weight: 0.16 }];
  const items = [{ id: "a", sx: 205, sy: 90, w: 96, h: 24, last: null }, { id: "b", sx: 315, sy: 90, w: 90, h: 24, last: null }, { id: "c", sx: 425, sy: 90, w: 104, h: 24, last: null }];
  const placed = Flags.close(items, keep, frame);
  assert.equal(placed.size, 3);
  const spots = items.map((item) => ({ ...item, ...placed.get(item.id) }));
  for (const spot of spots) {
    assert.ok(spot.cover < 0.1, `${spot.id} covers ${spot.cover}`);
    assert.ok(spot.x >= 8 && spot.y >= 8 && spot.x + spot.w <= 632 && spot.y + spot.h <= 452);
    for (const other of spots) if (other !== spot) assert.ok(spot.x >= other.x + other.w || other.x >= spot.x + spot.w || spot.y >= other.y + other.h || other.y >= spot.y + spot.h, "flags apart");
  }
  // A small drift of the parts moves no flag; something coming under one does.
  const last = items.map((item) => ({ ...item, sx: item.sx + 5, last: placed.get(item.id) }));
  const again = Flags.close(last, keep, frame);
  for (const item of items) assert.deepEqual([again.get(item.id).x, again.get(item.id).y], [placed.get(item.id).x, placed.get(item.id).y]);
  const under = placed.get("a");
  const moved = Flags.close(last, [...keep, { id: "rod", hull: box(under.x - 6, under.y - 6, under.x + 102, under.y + 30), weight: 1 }], frame);
  assert.ok(moved.get("a").cover < 0.3 && (moved.get("a").x !== under.x || moved.get("a").y !== under.y));
});

test("the shell of a cut figure is not filmed from where half of it is missing", () => {
  const front = [0, 0, 1];
  const best = Shots.candidates("arc", ctx({ wide: { ...wide, az: 0.6 }, prev: { ...wide, az: 0.6, h: 4 }, points: box(3, 0, 0, 0.8), subject: { front } }))[0];
  assert.ok(Shots.angleBetween(best, { az: 0, el: 0 }) / DEG < 50, `${Shots.angleBetween(best, { az: 0, el: 0 }) / DEG}`);
});

test("her last line ends on the whole figure, for four seconds or more", () => {
  const list = (...ends) => ends.map((to, i) => ({ from: i ? ends[i - 1] : 0, to, text: "x" }));
  // Its last sentence; earlier when that one is short; half of a line that is one sentence.
  assert.equal(Shots.homeAt(list(5000, 11000), 11000), 5000);
  assert.equal(Shots.homeAt(list(8000, 10000), 10000), 5600);
  assert.equal(Shots.homeAt(list(12000), 12000), 6000);
  assert.equal(Shots.homeAt(list(3000), 3000), 0);
  for (const cuts of [[5000, 11000], [8000, 10000], [12000], [3000], [4000, 8000, 9000]]) {
    const ms = cuts[cuts.length - 1]; const out = Shots.closing(list(...cuts), ms);
    const home = out.filter((piece) => piece.home); const rest = out.filter((piece) => !piece.home);
    assert.ok(ms - home[0].from >= Math.min(ms, 4400) - 1, `${cuts}: whole for ${ms - home[0].from} ms`);
    for (const piece of rest) assert.ok(piece.last && piece.to <= home[0].from + 1, `${cuts}: ${JSON.stringify(piece)}`);
  }
  // Whatever is lit or named then: back out, or stay there.
  const beat = { home: true, ms: 5000, subjects: [part("a", 0.2, { said: 100 })], cast: ["a", "b"], zoomOf: () => 3 };
  assert.equal(Shots.decide(beat, { parts: 8, kind: "push", ids: ["a"], history: ["push"], run: 3 }).kind, "pull");
  assert.equal(Shots.decide(beat, { parts: 8, kind: "wide", ids: [], history: ["pull"], run: 3 }).kind, "stay");
  // No new close picture that has no time to be looked at before it.
  assert.equal(Shots.decide({ last: true, ms: 3000, subjects: [part("a", 0.2)] }, { parts: 8, kind: "wide", ids: [], history: ["push"] }).kind, "stay");
});

test("never a third picture like the last two", () => {
  const near = { ...close, h: close.h * 1.2, az: close.az + 8 * DEG };
  assert.ok(Shots.alike(close, near));
  assert.ok(!Shots.alike(close, { ...close, h: close.h * 1.5 }) && !Shots.alike(close, { ...close, az: close.az + 20 * DEG }));
  assert.equal(Shots.runOf([]), 0); assert.equal(Shots.runOf([wide, close, near]), 2); assert.equal(Shots.runOf([close, near, wide]), 1);
  const beat = { ms: 3600, subjects: [part("a", 0.2)] };
  const state = { parts: 8, kind: "push", ids: ["a"], history: ["push"], age: 2000 };
  assert.equal(Shots.decide(beat, { ...state, run: 1 }).kind, "stay");
  const third = Shots.decide(beat, { ...state, run: 2 });
  assert.equal(third.kind, "arc"); assert.deepEqual(third.ids, ["a"], "still on its subject");
  assert.equal(Shots.decide(beat, { ...state, history: ["push", "arc"], run: 2 }).kind, "medium");
  const whole = Shots.decide({ ms: 5000, subjects: [] }, { ...state, kind: "wide", ids: [], run: 2 });
  assert.ok(whole.kind === "arc" && whole.whole);
  // A step back shows clearly more than a close shot of the same part.
  const pose = (kind) => Shots.framed(kind, ctx({ az: 0.2, el: 0.25 }));
  assert.ok(pose("medium").h > pose("push").h * 1.35, `${pose("medium").h} against ${pose("push").h}`);
});

test("what flows or moves is filmed from end to end, with what it acts on", () => {
  const beat = { ms: 5000, subjects: [part("gate", 0.15, { said: 200 })], cast: ["electrons", "source", "drain"] };
  const state = { parts: 9, kind: "wide", ids: [], history: ["push"] };
  const film = Shots.decide({ ...beat, zoomOf: () => 1.8 }, state);
  assert.equal(film.kind, "follow"); assert.ok(film.group); assert.deepEqual(film.ids, beat.cast);
  // It fills the figure: the whole is its picture.
  assert.equal(Shots.decide({ ...beat, zoomOf: () => 1.1 }, { ...state, kind: "push", ids: ["gate"] }).kind, "pull");
  assert.notEqual(Shots.decide({ ...beat, zoomOf: () => 1.1 }, state).kind, "follow");
  // A chain round the whole of it: what moves, with room round it.
  const shift = { ms: 5000, subjects: [part("chain", 0.9, { said: 200 })], cast: ["chain", "cage", "linkage"], core: ["cage", "linkage"], zoomOf: (ids) => (ids.includes("chain") ? 1 : 2) };
  assert.deepEqual([Shots.decide(shift, state).kind, Shots.decide(shift, state).ids], ["follow", ["cage", "linkage"]]);
  assert.equal(Shots.decide(shift, { ...state, kind: "follow", ids: ["cage", "linkage"], history: ["follow"] }).kind, "arc");
  assert.equal(Shots.decide({ ...shift, zoomOf: () => 1.1 }, { ...state, kind: "push", ids: ["gate"] }).kind, "pull");
  const some = box(-2, 0, 0, 0.5); const all = [...some, ...box(3, 0, 0, 0.5)];
  assert.ok(Shots.groupZoom(some, ctx()) > Shots.groupZoom(all, ctx()) && Shots.groupZoom(all, ctx()) > 1);
  // Parts that fit one close picture are one; only those too far apart are travelled along.
  const two = { ms: 5000, subjects: [part("a", 0.2, { said: 200 }), part("b", 0.2, { said: 1800 })], groupRatio: () => 0.6 };
  assert.equal(Shots.decide({ ...two, zoomOf: () => 1.2 }, state).kind, "travel");
  assert.notEqual(Shots.decide({ ...two, zoomOf: () => 1.8 }, state).kind, "travel");
});

test("from part to part in time with her words", () => {
  const way = Shots.paced([{ k: 0, at: 0, ms: 0 }, { k: 0.5, at: 2000, ms: 1000 }, { k: 1, at: 4500, ms: 1000 }]);
  assert.equal(way.at(0), 0);
  assert.ok(way.at(2000) > 0.4 && way.at(2300) === 0.5 && way.at(3600) === 0.5, "it stands on the second part");
  assert.equal(way.at(way.ends), 1);
  let last = 0; for (let t = 0; t <= way.ends; t += 20) { assert.ok(way.at(t) >= last); last = way.at(t); }
  // Named close together: one stretch after the other, none skipped.
  const quick = Shots.paced([{ k: 0, at: 0, ms: 0 }, { k: 0.5, at: 100, ms: 900 }, { k: 1, at: 300, ms: 900 }]);
  assert.ok(quick.ends >= 1800 && quick.at(quick.ends) === 1);
});

test("a leader of a close shot is short and crosses no other part", () => {
  const Flags = require("../src/ren3d/flags.js");
  const frame = { w: 640, h: 460, pad: 8, top: 8, bottom: 8 };
  const grid = (x0, y0, x1, y1) => { const out = []; for (let x = x0; x <= x1; x += 12) for (let y = y0; y <= y1; y += 12) out.push([x, y]); return out; };
  // An atrium over a ventricle, with free paper at the left of both.
  const keep = [{ id: "atrium", points: grid(200, 60, 330, 170), weight: 0.6 }, { id: "ventricle", points: grid(180, 200, 420, 440), weight: 0.6 }];
  const placed = Flags.close([{ id: "f1", part: "atrium", sx: 250, sy: 120, w: 100, h: 24, last: null }], keep, frame).get("f1");
  const dx = Math.max(placed.x - 250, 250 - placed.x - 100, 0); const dy = Math.max(placed.y - 120, 120 - placed.y - 24, 0);
  assert.ok(Math.hypot(dx, dy) < 0.3 * 460, `a leader of ${Math.hypot(dx, dy)} px`);
  assert.ok(placed.y < 190, "not down through the ventricle");
});
