// Camera shots for ren-3d figures: a director that films a narrated figure
// the way a good science film is shot, and the camera path that carries it
// from one shot to the next. Pure (numbers in, numbers out): ren-3d.js gives
// it what her sentence is about and what each angle would show, and draws
// what it answers.
//
// The craft, as rules:
//   - open wide, close wide; in between go to what she is talking about;
//   - one motivated move for a sentence, begun just before the word that names
//     its subject, then a hold (the moving parts go on moving);
//   - the next shot is clearly another one (about 30° round, or a clearly
//     different size) or the camera stays where it is;
//   - the lens is chosen after the distance: a close shot is made with a
//     longer lens from outside the figure, never by driving into it;
//   - an angle is kept only if its subject can be seen from there: candidates
//     are tried out (see scout in ink.js) and scored;
//   - the cut face stays open to the viewer, the camera stays on one side of
//     the figure, and anything that would swing far round goes by way of a wide;
//   - never three pictures running that are nearly the same: the third is a
//     step back, a look round, or the other side;
//   - what flows or moves, when the sentence is about it, stays in the frame
//     from end to end; the last sentence belongs to the whole figure;
//   - every move starts and stops softly, never rolls, and its turn, zoom and
//     travel stay below speeds the eye follows easily.
(function attachShots(global) {
  "use strict";

  const DEG = Math.PI / 180;
  const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  // How fast the eye is led at the most: the turn in degrees a second, the
  // size of things in e-folds a second, the travel in frames a second.
  const PACE = Object.freeze({ turn: 40, zoom: 1.05, pan: 0.95, min: 0.85, max: 1.7, long: 2.4 });
  const BASE_LENS = 30; // degrees, the lens of the whole figure

  // Each kind of shot: size of the subject in the frame, lens, height of the
  // camera (degrees above the horizon; null = as the whole figure is seen).
  const KINDS = Object.freeze({
    wide: { whole: true, lens: BASE_LENS, tilt: null },
    pull: { whole: true, lens: BASE_LENS, tilt: null },
    hero: { whole: true, lens: 40, tilt: 5, fill: 1.06 },
    plan: { fill: 0.6, lens: 20, tilt: 60 },
    side: { fill: 0.6, lens: 17, tilt: 5 },
    push: { fill: 0.5, lens: 25, tilt: null, zoom: 2.9 },
    macro: { fill: 0.42, lens: 16, tilt: null, zoom: 4 },
    medium: { fill: 0.36, lens: 27, tilt: null, zoom: 1.62 },
    inside: { fill: 0.56, lens: 21, tilt: 12, zoom: 2.8 },
    arc: { fill: 0.5, lens: 25, tilt: null, zoom: 2.4, sweep: 34, ms: 3400 },
    follow: { fill: 0.42, lens: 24, tilt: null, zoom: 2.4 },
    travel: { fill: 0.46, lens: 24, tilt: null, zoom: 2.4 },
  });
  // What a lesson may write on a step ("shot"), in any of these words.
  const WORDS = Object.freeze({
    wide: "wide", establish: "wide", establishing: "wide", whole: "wide", full: "wide", overview: "wide",
    pull: "pull", pull_back: "pull", pullback: "pull", back: "pull", out: "pull",
    hero: "hero", low: "hero", three_quarter: "hero",
    plan: "plan", top: "plan", above: "plan", overhead: "plan",
    side: "side", elevation: "side", profile: "side",
    push: "push", push_in: "push", zoom: "push", close: "push", closeup: "push", close_up: "push",
    macro: "macro", detail: "macro", insert: "macro",
    medium: "medium", mid: "medium", step_back: "medium",
    inside: "inside", cut: "inside", interior: "inside", look_inside: "inside",
    arc: "arc", orbit: "arc", around: "arc",
    follow: "follow", track: "follow", tracking: "follow",
    travel: "travel", dolly: "travel", pan: "travel",
  });
  function shotName(raw) {
    const key = String(raw || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
    return WORDS[key] || null;
  }

  // ------------------------------------------------------------ small vector help
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const unit = (a) => { const n = len(a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
  // From the figure to the camera: az round the up axis (0 = +z), el above the horizon.
  const direction = (az, el) => [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
  const anglesOf = (dir) => { const d = unit(dir); return { az: Math.atan2(d[0], d[2]), el: Math.asin(clamp(d[1], -1, 1)) }; };
  const angleBetween = (a, b) => Math.acos(clamp(dot(direction(a.az, a.el), direction(b.az, b.el)), -1, 1));
  // The picture's own axes for a direction of view.
  function axesOf(dir) {
    const flat = Math.abs(dir[1]) > 0.995;
    const up0 = flat ? [0, 0, -1] : [0, 1, 0];
    const right = unit([up0[1] * dir[2] - up0[2] * dir[1], up0[2] * dir[0] - up0[0] * dir[2], up0[0] * dir[1] - up0[1] * dir[0]]);
    const up = [dir[1] * right[2] - dir[2] * right[1], dir[2] * right[0] - dir[0] * right[2], dir[0] * right[1] - dir[1] * right[0]];
    return { right, up };
  }
  // How wide and high these points stand in the picture from there, and their middle.
  function extentOf(points, dir) {
    const { right, up } = axesOf(dir);
    let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity; let z0 = Infinity; let z1 = -Infinity;
    for (const p of points) {
      const x = dot(p, right); const y = dot(p, up); const z = dot(p, dir);
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    const cx = (x0 + x1) / 2; const cy = (y0 + y1) / 2; const cz = (z0 + z1) / 2;
    return { w: x1 - x0, h: y1 - y0, centre: [0, 1, 2].map((k) => right[k] * cx + up[k] * cy + dir[k] * cz) };
  }

  // ------------------------------------------------------------ the move
  // Time through a move, 0 → 1: a short soft start, an even middle, a longer
  // soft landing; no jump in speed or in acceleration anywhere.
  const RISE = 0.3; const FALL = 0.45;
  const CRUISE = 1 / (1 - RISE / 2 - FALL / 2); // (its fastest: 1.6 times the average)
  function glide(t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    if (t < RISE) { const x = t / RISE; return CRUISE * RISE * (x * x * x - (x * x * x * x) / 2); }
    if (t > 1 - FALL) { const y = (1 - t) / FALL; return 1 - CRUISE * FALL * (y * y * y - (y * y * y * y) / 2); }
    return CRUISE * (RISE / 2 + t - RISE);
  }

  // A pose of the camera: where it looks from (az, el), what it looks at (x,
  // y, z in the figure's resting frame), how high the picture is there (h),
  // the lens (degrees), the shift of the picture (ox, oy, shares of the frame),
  // how far it goes along with the turning figure (follow 0…1) and how much
  // of the turntable's swing is left (swing 0…1).
  const FIELDS = ["az", "el", "h", "x", "y", "z", "lens", "ox", "oy", "follow", "swing"];
  const LOG = new Set(["h", "lens"]);
  const pack = (pose) => FIELDS.map((key) => { const v = Number(pose[key]) || 0; return LOG.has(key) ? Math.log(Math.max(1e-6, key === "lens" ? Math.tan((v * DEG) / 2) : v)) : v; });
  const unpack = (v) => Object.fromEntries(FIELDS.map((key, i) => [key, LOG.has(key) ? (key === "lens" ? (Math.atan(Math.exp(v[i])) * 2) / DEG : Math.exp(v[i])) : v[i]]));
  const distanceOf = (pose) => pose.h / (2 * Math.tan((pose.lens * DEG) / 2));

  // How long a move between two poses takes to be easy on the eye, and how far
  // the picture opens on the way (a long travel between two close shots, or a
  // swing far round, goes by way of a wider picture).
  // spin: how far the figure itself turns meanwhile (radians, the same way as az grows).
  function moveOf(a, b, { wide = 0, pace = PACE, quick = false, spin = 0 } = {}) {
    const turn = angleBetween(a, { az: b.az - spin, el: b.el }) / DEG;
    const zoom = Math.abs(Math.log(b.h / a.h));
    const travel = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    const mid = Math.sqrt(a.h * b.h);
    let open = 0;
    if (travel > mid * 0.9) open = Math.log(travel / (mid * 0.9));
    const across = Math.abs(wrap(b.az - a.az)) > 62 * DEG;
    if (across && wide > mid) open = Math.max(open, Math.log((wide * 0.95) / mid));
    if (wide > mid) open = Math.min(open, Math.log((wide * 1.02) / mid));
    open = Math.max(0, open);
    const pan = travel / (mid * Math.exp(open * 0.7));
    const ms = Math.max(turn / pace.turn, (zoom + open * 1.6) / pace.zoom, pan / pace.pan) * CRUISE * 1000;
    return { ms: Math.round(clamp(ms * (quick ? 0.8 : 1), pace.min * 1000, (open > 0.25 || across || turn > 42 ? pace.long : pace.max) * 1000)), open, turn, zoom, travel: travel / mid };
  }

  // The camera's path. go() sets off for a pose (or a pose that itself moves
  // with time) from wherever the camera is, at the speed it has then, so an
  // interrupted move bends into the next one.
  function createRig(start) {
    let seg = { t0: 0, ms: 0, from: pack(start), v0: null, goal: () => pack(start), open: 0, tail: 0 };
    const asGoal = (pose, near) => {
      const turnTo = (v) => { v[0] = near[0] + wrap(v[0] - near[0]); return v; };
      if (typeof pose === "function") return (t) => turnTo(pack(pose(t)));
      const fixed = turnTo(pack(pose));
      return () => fixed;
    };
    function raw(now) {
      const t = now - seg.t0;
      const goal = seg.goal(Math.max(0, t));
      if (t >= seg.ms || seg.ms <= 0) return goal;
      const k = glide(t / seg.ms);
      const drift = seg.v0 ? seg.tail * (1 - Math.exp(-Math.max(0, t) / seg.tail)) : 0;
      const bump = seg.open ? 16 * k * k * (1 - k) * (1 - k) * seg.open : 0;
      return goal.map((g, i) => { const from = seg.from[i] + (seg.v0 ? seg.v0[i] * drift : 0); return from + (g - from) * k + (i === 2 ? bump : 0); });
    }
    return {
      at: (now) => unpack(raw(now)),
      go(pose, { now, ms, open = 0 }) {
        const from = raw(now);
        const before = raw(now - 8);
        const v0 = from.map((v, i) => (v - before[i]) / 8);
        const still = v0.every((v) => Math.abs(v) < 1e-7);
        seg = { t0: now, ms, from, v0: still ? null : v0, goal: asGoal(pose, from), open, tail: Math.min(260, Math.max(60, ms * 0.22)) };
      },
      cut(pose, now) { const from = raw(now); seg = { t0: now, ms: 0, from, v0: null, goal: asGoal(pose, from), open: 0, tail: 0 }; },
      goal: (now = seg.t0 + seg.ms) => unpack(seg.goal(Math.max(0, now - seg.t0))),
      moving: (now) => now - seg.t0 < seg.ms,
      progress: (now) => (seg.ms > 0 ? clamp((now - seg.t0) / seg.ms, 0, 1) : 1),
      endsAt: () => seg.t0 + seg.ms,
    };
  }

  // ------------------------------------------------------------ what to film
  // Her line cut into sentences, each with its time in the line (from the
  // word times: [{word, at}], ms). A sentence too short for a picture of its
  // own goes with its neighbour.
  function sentences(text, times, ms, least = 2500) {
    const line = String(text || "");
    const letters = (piece) => (piece.match(/[\p{L}\p{N}]/gu) || []).length;
    const pieces = (line.match(/[^.!?;。！？；…]+(?:[.!?;。！？；…]+["'”’)\]]*(?=\s|$|[^\x00-\x7f])|$|[.!?;](?=\S))/gu) || []).filter((piece) => piece.length);
    // (a point inside a number or a name is not the end of a sentence)
    const whole = [];
    for (const piece of pieces) { const last = whole[whole.length - 1]; if (last != null && !/\s$|[。！？；…]["'”’)\]]*$/.test(last) && !/^\s/.test(piece)) whole[whole.length - 1] += piece; else whole.push(piece); }
    const starts = []; let seen = 0; let at = 0; let k = 0;
    for (const piece of whole) {
      while (k < (times || []).length && seen > at) { at += letters(times[k].word || ""); k += 1; }
      starts.push(k < (times || []).length ? times[k].at : ms);
      seen += letters(piece);
    }
    const out = [];
    whole.forEach((piece, i) => {
      const from = i ? starts[i] : 0; const to = i + 1 < whole.length ? starts[i + 1] : ms;
      if (!letters(piece)) return;
      const last = out[out.length - 1];
      if (last && (last.to - last.from < least || to - from < least * 0.8)) { last.to = to; last.text += piece; } else out.push({ from, to, text: piece });
    });
    return out;
  }

  // When the whole figure takes over in the last line she says (ms into it):
  // with its last sentence, or early enough in it to be looked at for a while.
  function homeAt(list, ms) {
    const last = list[list.length - 1];
    if (!last) return 0;
    return Math.max(0, list.length > 1 ? Math.min(last.from, ms - 4400) : Math.min(ms * 0.5, ms - 5200));
  }
  // Its sentences as beats: what is left before the whole takes over is a beat
  // of its own only if a picture has time to be looked at in it.
  function closing(list, ms, least = 4200) {
    const home = homeAt(list, ms); const out = [];
    for (const piece of list) {
      if (piece.from >= home - 1) { out.push({ ...piece, home: true }); continue; }
      const room = Math.min(piece.to, home) - piece.from;
      if (piece.to <= home + 1) { out.push({ ...piece, last: true }); continue; }
      if (room < least) { out.push({ ...piece, home: true }); continue; }
      out.push({ ...piece, to: home, last: true }, { ...piece, from: home, home: true });
    }
    return out;
  }

  // Two pictures a viewer takes for the same one, and how many of the last
  // held ones are that (a shot kept for another sentence counts again).
  function alike(a, b, { size = 1.35, turn = 12 } = {}) {
    return Math.max(a.h / b.h, b.h / a.h) < size && angleBetween(a, b) / DEG < turn;
  }
  function runOf(held) {
    let n = 0;
    for (let i = held.length - 1; i >= 0 && alike(held[i], held[held.length - 1]); i -= 1) n += 1;
    return n;
  }

  // beat: { first, home (the last sentence: the whole), last (the line she ends
  //   with), ms (from now to its end), shot?, on?, subjects: [subject],
  //   groupRatio(ids), zoomOf(ids) (how much closer than the whole a picture
  //   with all of these in it would be), cast: [ids]|null (what flows or moves
  //   and what it acts on, when the sentence is about that), core: [ids] (the
  //   moving and named ones of these that are clearly smaller than the figure) }
  //   subject: { id, ratio (its size against the figure's), said (ms into the
  //   sentence, or null), flow?, travels? (it goes round or along a way),
  //   spin? (axis), flatPart?, blades?, cut?, cavity? }
  // state: { parts (how many the figure has), kind, ids, age (ms the shot has
  //   stood), history: [kinds], run (pictures alike running, runOf), flat (a
  //   scene of blocks and words) }
  // → { kind, ids, why } ; kind "stay" keeps the camera where it is.
  function decide(beat, state = {}) {
    const choice = pickShot(beat, state);
    // The same picture for a third sentence: round it, a step back, or the
    // whole from its other side.
    if (choice.kind !== "stay" || choice.keep || (state.run || 0) < 2 || beat.first || beat.home || beat.last || state.flat || (state.parts || 0) < 2 || (beat.ms != null && beat.ms < 3400)) return choice;
    const close = Boolean(state.kind) && !KINDS[state.kind]?.whole && state.ids?.length;
    const before = (state.history || [])[(state.history || []).length - 1];
    if (!close) return { kind: "arc", ids: [], whole: true, why: "seen twice from here: the whole from its other side" };
    const ids = choice.ids.length ? choice.ids : state.ids;
    return before === "arc" ? { kind: "medium", ids, why: "seen twice like this: a step back" } : { kind: "arc", ids, why: "seen twice like this: round it" };
  }
  function pickShot(beat, state) {
    const history = state.history || [];
    const close = Boolean(state.kind) && !KINDS[state.kind]?.whole;
    const last = (kind, n = 1) => history.slice(-n).includes(kind);
    const stay = (why, ids = []) => ({ kind: "stay", ids, why });
    const wideOr = (why, ids = []) => (close ? { kind: "pull", ids, why } : stay(why, ids));
    if (beat.home) return { ...wideOr("the last sentence belongs to the whole figure"), keep: true };
    const asked = beat.shot ? shotName(beat.shot) : null;
    let list = (beat.subjects || []).filter((item) => item && item.ratio > 0);
    if (asked) {
      const on = beat.on?.length ? list.filter((item) => beat.on.includes(item.id)) : list;
      const why = "written on the step";
      if (KINDS[asked].whole) return { kind: asked, ids: [], why, asked: true };
      if (beat.on?.length ? on.length : on.length && on.some((item) => item.ratio < 0.7)) return { kind: asked, ids: on.map((item) => item.id), why, asked: true };
      // (the whole figure from that side)
      if (["plan", "side", "arc"].includes(asked)) return { kind: asked, ids: [], whole: true, why, asked: true };
      if (!list.length) return stay(why);
    }
    if (beat.first) return wideOr("a figure opens whole");
    if ((state.parts || 0) < 2) return wideOr("one part: the figure is its own subject");
    if (beat.last && beat.ms < 4200) return stay("no time for another picture before the end");
    if (beat.last && !list.length) return wideOr("nothing named any more: the whole figure");
    const near = (ids) => (beat.zoomOf ? beat.zoomOf(ids) : 0);
    // What flows, or moves in this step, and what it acts on: all of it, from
    // end to end, as close as that allows.
    if (beat.cast?.length && !state.flat && (beat.ms == null || beat.ms >= 2000)) {
      const ids = beat.cast; const zoom = near(ids);
      if (zoom >= 1.25) {
        const same = close && ids.every((id) => (state.ids || []).includes(id));
        if (same) return (beat.ms || 0) >= 4200 && !last("arc") ? { kind: "arc", ids, group: true, why: "still going: round it while she talks" } : stay("still going", ids);
        return { kind: last("follow") ? "push" : "follow", ids, group: true, why: "all of what moves, from end to end" };
      }
      // (too long for that, a chain round the whole of it: what moves, with
      // enough round it to see what it moves against)
      const core = beat.core || [];
      if (core.length && near(core) >= 1.65 && (beat.ms == null || beat.ms >= 3000)) {
        const same = close && core.every((id) => (state.ids || []).includes(id));
        if (same) return (beat.ms || 0) >= 4200 && !last("arc") ? { kind: "arc", ids: core, why: "still moving: round it while she talks" } : stay("still moving", core);
        return { kind: last("follow") ? "push" : "follow", ids: core, why: "what moves, and what is round it" };
      }
      if (close) return { kind: "pull", ids, why: "it goes through the whole figure" };
      if ((beat.ms || 0) >= 5000 && !last("arc") && history.length) return { kind: "arc", ids: [], whole: true, why: "it goes through the whole figure: round it meanwhile" };
      return stay("it goes through the whole figure", ids);
    }
    if (!list.length) return close && (state.age ?? 9999) < 4500 ? stay("nothing new named: the shot stands") : wideOr("nothing named: the whole figure");
    // What she says aloud is the subject; the rest of what glows is its company.
    const said = list.filter((item) => item.said != null);
    if (said.length) list = said.sort((a, b) => a.said - b.said);
    // Beside small subjects a part as big as the figure is only where they are.
    const small = list.filter((item) => item.ratio < 0.6);
    if (small.length) list = small;
    const ids = list.map((item) => item.id);
    const group = beat.groupRatio ? beat.groupRatio(ids) : Math.max(...list.map((item) => item.ratio));
    if (beat.ms != null && beat.ms < 2000) return stay("too short a sentence to move", ids);
    // (all of them in one picture when that is still a close one: only what is
    // too far apart for it is travelled along)
    const together = list.length > 1 ? near(ids) : 0;
    const spread = together < 1.36 && list.length > 1 && group > 0.36 && list.every((item) => item.ratio < group * 0.72);
    if (group > 0.66 && list.length > 3 && !spread && together < 1.32) return wideOr("everything at once: the whole figure", ids);
    // One subject as big as the figure: another side of the whole.
    if (list.length === 1 && list[0].ratio > 0.62 && !list[0].flow && !list[0].travels) {
      if (close) return { kind: "pull", ids, why: "the main body: the whole figure" };
      if (state.flat || !history.length || last("hero", 4)) return stay("the main body, already in the picture", ids);
      return { kind: "hero", ids, why: "the main body, from low in front" };
    }
    if (group > 0.62 && !spread && together < 1.32 && !list.some((item) => item.flow || item.travels)) return wideOr("most of the figure: the whole", ids);
    const same = close && ids.every((id) => (state.ids || []).includes(id));
    const long = (beat.ms || 0) >= 4200;
    if (state.flat) return same ? stay("still on it", ids) : { kind: "push", ids, why: "blocks and words are read from the front" };
    if (same) return long && !last("arc") && ((!last("travel") && !last("follow")) || state.age > 6000) ? { kind: "arc", ids, why: "still on it: round it while she talks" } : stay("still on it", ids);
    if (list.length === 1 && list[0].flow && list[0].ratio > 0.3) return { kind: "follow", ids, why: "along what flows" };
    if (list.length === 1 && list[0].travels) return { kind: "follow", ids, why: "along with it as it goes" };
    if (spread) return { kind: "travel", ids, why: "from one part to the next, the way it works" };
    const one = list[0];
    const options = [];
    if (group < 0.13) options.push(["macro", "a small part: a longer lens"]);
    if (list.some((item) => item.cut)) options.push(["inside", "through the cut face"]);
    if (one.spin && Math.abs(one.spin[1]) > 0.8 && one.flatPart) options.push(["plan", "it turns about an upright axis: from above"]);
    if (one.spin && Math.abs(one.spin[1]) < 0.5 && one.flatPart && !one.blades) options.push(["side", "it turns in this plane: square on"]);
    options.push(["push", "in on what she names"]);
    if ((beat.ms || 0) >= 5200) options.push(["arc", "round it while she talks"]);
    // Two of a kind in a row look like one shot: the first that was not just used.
    const pick = options.find(([kind]) => !last(kind)) || options[0];
    return { kind: pick[0], ids, why: pick[1] };
  }

  // ------------------------------------------------------------ where from
  // ctx: { wide: pose, prev: pose|null, centre, radius (the figure's bounding
  //   ball), aspect, free: {w, h} (share of the frame not kept for flags),
  //   points (the subject), subject: {spin, cut, front, blades, long: axis|null}, used: [pose], flat }
  // Poses a shot of this kind could take, best guess first (what they show is
  // still to be tried out).
  function candidates(kind, ctx) {
    const shape = KINDS[kind] || KINDS.push;
    const { wide, prev } = ctx;
    const subject = ctx.subject || {};
    const middle = extentOf(ctx.points, direction(wide.az, wide.el)).centre;
    // On which side of the figure it stands, as the whole is seen: a part at
    // the left end is filmed from the left, clear of the rest.
    const { right } = axesOf(direction(wide.az, 0));
    const side = clamp(dot(sub(middle, ctx.centre), right) / Math.max(1e-6, ctx.radius * 0.7), -1, 1);
    const spans = ctx.flat ? [0, -14, 14] : shape.tilt === 60 ? [0, -16, 16] : [0, -20, 20, -36, 36, -52, 52];
    const el0 = clamp(wide.el / DEG, 4, 40);
    const tilts = ctx.flat ? [el0] : shape.tilt != null ? [shape.tilt, clamp(shape.tilt + (shape.tilt > 40 ? -10 : 10), 3, 68)] : [el0, clamp(el0 + 16, 8, 46), clamp(el0 - 10, 4, 30)];
    const held = ctx.held || [];
    const twice = runOf(held) > 1 ? held[held.length - 1] : null;
    const out = [];
    for (const tilt of tilts) for (const span of spans) {
      const pose = framed(kind, { ...ctx, az: wide.az + span * DEG, el: tilt * DEG });
      if (!pose) continue;
      let score = 0;
      // Seen from its own side, and not far from the view the figure was drawn for.
      score += 0.42 * side * (span / 36) - 0.55 * Math.max(0, side ? 0 : Math.abs(span) / 60) - 0.4 * (span / 60) ** 2;
      score -= 0.3 * Math.abs(tilt - (shape.tilt ?? clamp(el0 + 4, 8, 30))) / 20;
      if (prev) {
        const turn = angleBetween(prev, pose) / DEG;
        const size = Math.max(pose.h / prev.h, prev.h / pose.h);
        // Clearly another picture: a new size may keep its angle, the same size may not.
        if (size < 1.35) score += turn < 28 ? -0.9 * (1 - turn / 28) : 0.25;
        else score += 0.3 * Math.exp(-(((turn - 26) / 20) ** 2));
        if (turn > 46) score -= (turn - 46) / 40;
        // Not over to the other side in one go.
        if (Math.sign(wrap(prev.az - wide.az)) * Math.sign(span) < 0 && Math.abs(wrap(prev.az - wide.az)) > 20 * DEG && Math.abs(span) > 20) score -= 0.5;
      }
      for (const old of ctx.used || []) if (angleBetween(old, pose) < 10 * DEG) score -= 0.14;
      // (a third picture like the last two is no new picture at all)
      if (twice && alike(twice, pose, { size: 1.42, turn: 17 })) score -= 3;
      const dir = direction(pose.az, pose.el);
      // The opening of a cut part looks at the viewer (all the way round it, in an arc).
      if (subject.cut) { const open = Math.acos(clamp(dot(unit(subject.cut), dir), -1, 1)) / DEG + (kind === "arc" ? 14 : 0); score -= open > 55 ? 1.6 + (open - 55) / 20 : 0.7 * (open / 55) ** 2; }
      // (a cut figure's own shells: from behind, or end on, half of them is missing)
      else if (subject.front) { const open = Math.acos(clamp(dot(unit(subject.front), dir), -1, 1)) / DEG + (kind === "arc" ? 14 : 0); score -= open > 58 ? 1 + (open - 58) / 22 : 0.3 * (open / 58) ** 2; }
      // What turns: a wheel is read nearly along its axle, a rotor's blades from three quarters.
      if (subject.spin) { const face = Math.acos(clamp(Math.abs(dot(unit(subject.spin), dir)), 0, 1)) / DEG; score += 0.4 * (1 - Math.abs(face - (subject.blades ? 48 : 24)) / 45); }
      // A long part lies across the picture, not end on.
      if (subject.long) score += 0.5 * Math.sqrt(Math.max(0, 1 - dot(unit(subject.long), dir) ** 2));
      out.push({ ...pose, score, span, tilt });
    }
    return out.sort((a, b) => b.score - a.score);
  }

  // The pose that frames the subject from a direction: big enough, clear of
  // the flags, the lens long enough for the camera to stay outside the figure.
  function framed(kind, ctx) {
    const shape = KINDS[kind] || KINDS.push;
    const dir = direction(ctx.az, ctx.el);
    const seen = extentOf(ctx.points, dir);
    if (!(seen.w >= 0) || !Number.isFinite(seen.w + seen.h)) return null;
    const free = ctx.free || { w: 0.8, h: 0.75 };
    // (several parts together are the picture; one part keeps its surroundings)
    // (what must all be in it takes what is free)
    const fill = ctx.group ? 0.86 : ctx.many && kind !== "medium" ? Math.max(0.68, shape.fill || 0.5) : shape.fill || 0.5;
    let h; let at = seen.centre;
    if (ctx.rail) {
      // Along a line of points: a window on it, wide enough for what stands
      // beside it, clearly closer than the whole.
      const across = extentOf(ctx.rail, dir);
      h = clamp(Math.max((ctx.girth || 0) / 0.5, (across.w / ctx.aspect) * 0.62, across.h * 0.62), ctx.wide.h / 2.3, ctx.wide.h / 1.45);
      at = along(ctx.rail, 0.5);
    } else {
      // (the subject takes its share of the frame, and never more than is free)
      h = Math.max(seen.h / Math.min(fill, free.h), seen.w / (Math.min(fill, free.w) * ctx.aspect));
      h = clamp(h, ctx.wide.h / (shape.zoom || 2.4), ctx.wide.h * 0.92);
    }
    return lensed({ az: ctx.az, el: ctx.el, h, x: at[0], y: at[1], z: at[2], lens: shape.lens, ox: ctx.ox || 0, oy: ctx.oy || 0, follow: 1, swing: ctx.swing ?? 0.4 }, ctx);
  }
  function lensed(pose, ctx) {
    if (!ctx.centre || !(ctx.radius > 0)) return pose;
    const dir = direction(pose.az, pose.el);
    const off = sub([pose.x, pose.y, pose.z], ctx.centre);
    const ball = ctx.radius * 1.14;
    const b = dot(dir, off); const c = dot(off, off) - ball * ball;
    const root = b * b - c;
    const need = root > 0 ? -b + Math.sqrt(root) : 0;
    if (need > distanceOf(pose)) pose.lens = Math.max(7, (Math.atan(pose.h / (2 * need)) * 2) / DEG);
    return pose;
  }

  // How much closer than the whole a picture with all of these points in it is.
  function groupZoom(points, ctx) {
    const seen = extentOf(points, direction(ctx.wide.az, ctx.wide.el));
    const h = Math.max(seen.h / Math.min(0.86, ctx.free.h), seen.w / (Math.min(0.86, ctx.free.w) * ctx.aspect));
    return h > 0 ? ctx.wide.h / h : 0;
  }

  // The best of the angles tried out: seen = share of the subject no other
  // part covers there, area = how much of the frame it takes, body = how much
  // of the frame the whole figure fills.
  function choose(list) {
    let best = null;
    const most = Math.max(1e-6, ...list.map((item) => item.area || 0));
    const full = Math.max(1e-6, ...list.map((item) => item.body || 0));
    for (const item of list) {
      const seen = clamp(item.seen ?? 0.6, 0, 1);
      const score = item.score + 2.2 * Math.min(1, seen / 0.85) - (seen < 0.3 ? 2 : 0) + 0.35 * ((item.area || 0) / most) - (item.edge ? 0.6 : 0)
        // (a picture half of nothing, when another angle fills it)
        - (item.body != null ? 0.8 * (1 - item.body / full) + 1.5 * Math.max(0, 0.3 - item.body) : 0);
      if (!best || score > best.total) best = { ...item, seen, total: score };
    }
    return best;
  }

  // Is this clearly another picture than that one?
  function differs(a, b, { turn = 28, size = 1.35, shift = 0.3 } = {}) {
    if (!a || !b) return true;
    return angleBetween(a, b) / DEG >= turn || Math.max(a.h / b.h, b.h / a.h) >= size || Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) / Math.min(a.h, b.h) >= shift;
  }

  // When the move begins: so that it lands as the word is said, not before the
  // last shot has been looked at, and with time left to look at the new one.
  // null = there is no room for it in this sentence.
  function startAt({ said = null, lineMs = 5000, moveMs = 1200, elapsed = 0, freeAt = 0 } = {}) {
    const latest = lineMs - moveMs - 700;
    const wish = said == null ? 320 : Math.max(220, said - moveMs * 0.72);
    const at = Math.max(elapsed, freeAt, Math.min(wish, Math.max(220, latest)));
    return at > latest + 350 && at > elapsed + 1200 ? null : at;
  }

  // From part to part as she names them: where along the way (0…1) the camera
  // is t ms after it set off. stops: [{k, at (ms: it should be there), ms (how
  // long the stretch to it takes)}]; between stretches it stands.
  function paced(stops) {
    const legs = []; let free = 0;
    for (let i = 1; i < stops.length; i += 1) {
      const from = Math.max(free, stops[i].at - stops[i].ms * 0.75);
      legs.push({ from, ms: stops[i].ms, a: stops[i - 1].k, b: stops[i].k });
      free = from + stops[i].ms;
    }
    const at = (t) => legs.reduce((k, leg) => (t > leg.from ? leg.a + (leg.b - leg.a) * glide((t - leg.from) / leg.ms) : k), stops[0]?.k ?? 0);
    return { at, ends: free };
  }

  // Along a line of points at an even, unhurried pace: a point for 0…1.
  function along(points, k) {
    if (points.length < 2) return points[0];
    const steps = points.slice(1).map((p, i) => len(sub(p, points[i])));
    let left = clamp(k, 0, 1) * steps.reduce((sum, d) => sum + d, 0);
    for (let i = 0; i < steps.length; i += 1) { if (left <= steps[i] || i === steps.length - 1) return add(points[i], sub(points[i + 1], points[i]), steps[i] > 0 ? Math.min(1, left / steps[i]) : 0); left -= steps[i]; }
    return points[points.length - 1];
  }
  // A line of points without its first and last stretch (each at most a third).
  function trimmed(points, by) {
    const whole = lengthOf(points);
    if (!(whole > 0)) return points;
    const cut = Math.min(0.33, Math.max(0, by) / whole);
    const n = 14;
    return Array.from({ length: n + 1 }, (_, i) => along(points, cut + ((1 - 2 * cut) * i) / n));
  }
  const lengthOf = (points) => points.slice(1).reduce((sum, p, i) => sum + len(sub(p, points[i])), 0);

  // The corners of a line of points rounded off, so the camera never turns
  // sharply along it: every point the mean of its neighbourhood.
  function smoothed(points, samples = 40, reach = 0.16) {
    if (points.length < 3) return points;
    const out = [];
    for (let i = 0; i <= samples; i += 1) {
      const u = i / samples; const w = Math.min(reach, u, 1 - u);
      let sum = [0, 0, 0]; const n = 9;
      for (let k = 0; k < n; k += 1) sum = add(sum, along(points, u + w * ((k / (n - 1)) * 2 - 1)));
      out.push(sum.map((v) => v / n));
    }
    return out;
  }

  const api = { KINDS, PACE, BASE_LENS, shotName, glide, CRUISE, direction, anglesOf, angleBetween, axesOf, extentOf, distanceOf, moveOf, createRig, sentences, homeAt, closing, alike, runOf, decide, candidates, framed, groupZoom, lensed, choose, differs, startAt, paced, along, trimmed, lengthOf, smoothed };
  global.RenShots = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
