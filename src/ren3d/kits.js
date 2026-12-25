// Ren 3D kits: parametric building blocks that make detail cheap to write.
// One line of a spec ({"shape":"chip","size":[15,15],"pins":64,"lid":true})
// becomes many correct small parts. Each kit returns pieces
//   { geometry, material, color, name?, matrix?, instances?, colors?, map?, … }
// for the engine to turn into meshes (instanced where repeated), plus
// optional sub-nodes ("nodes"), drivers (animatable values such as a
// connector's latch) and anchors. General building blocks only: no finished
// objects. Browser: window.RenKits. Node (tests): require(...)(THREE, RenGeo).
(function initRenKits(root, factory) {
  "use strict";
  if (typeof module === "object" && module.exports) module.exports = factory;
  else root.RenKits = factory(root.THREE, root.RenGeo);
})(typeof globalThis !== "undefined" ? globalThis : this, (THREE, G) => {
  "use strict";
  const DEG = Math.PI / 180;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const num = (value, fallback) => (typeof value === "number" && Number.isFinite(value) ? value : fallback);
  const M = G.mat4;
  // (metals are written a step lighter than they look: upright metal mirrors the dark half of the studio)
  const C = { tin: "#c6ccd3", gold: "#e0b84e", chip: "#1d1e21", plastic: "#232427", beige: "#e7e0cd", steel: "#c8cfd7", darkSteel: "#8d959f", alu: "#dde2e7", rubber: "#1f2022", copper: "#c27a43", pcb: "#19783f", glass: "#9cc7e8", white: "#eceef0" };
  const piece = (geometry, material, color, extra = {}) => ({ geometry, material, color, ...extra });
  // A shade of a part's own colour: below 0 darker, above lighter.
  const shade = (env, color, amount) => { try { return `#${new THREE.Color(env?.css ? env.css(color) : color).lerp(new THREE.Color(amount < 0 ? "#000000" : "#ffffff"), Math.abs(amount)).getHexString()}`; } catch { return color; } };
  // The first size that was given, each times its usual ratio; else the fallback.
  // (A kit given one size takes the others from it, never a fixed default.)
  const from = (fallback, ...pairs) => { for (const [value, ratio] of pairs) if (typeof value === "number" && Number.isFinite(value) && value > 0) return value * ratio; return fallback; };
  // A kit given no size at all: its real size where the figure says its units, else the plain default.
  const real = (env, plain, mm) => (env?.units && env.mm > 0 ? mm * env.mm : plain);
  // size given as [w, d], [w, h, d] or one number → [w, h, d].
  const size3 = (value, fallback, flat = false) => {
    if (typeof value === "number") return flat ? [value, fallback[1], value] : [value, value, value];
    if (Array.isArray(value) && value.length === 2) return flat ? [num(value[0], fallback[0]), fallback[1], num(value[1], fallback[2])] : [num(value[0], fallback[0]), num(value[1], fallback[1]), fallback[2]];
    if (Array.isArray(value) && value.length >= 3) return [num(value[0], fallback[0]), num(value[1], fallback[1]), num(value[2], fallback[2])];
    return fallback.slice();
  };
  const FACES = { "+x": 0, right: 0, east: 0, x: 0, "-x": 180, left: 180, west: 180, "+z": -90, front: -90, south: -90, z: -90, "-z": 90, back: 90, north: 90, rear: 90 };
  const faceAngle = (p, env) => { const key = Array.isArray(p.face) ? (Math.abs(p.face[0]) >= Math.abs(p.face[2]) ? (p.face[0] >= 0 ? "+x" : "-x") : (p.face[2] >= 0 ? "+z" : "-z")) : String(p.face || env.autoFace || "+x").toLowerCase(); return FACES[key] ?? 0; };
  const textPlane = (env, text, w, h, options = {}) => {
    if (!env.doc || !text) return null;
    const made = G.textCanvas(env.doc, text, options);
    const texture = new THREE.CanvasTexture(made.canvas);
    texture.encoding = THREE.sRGBEncoding;
    texture.anisotropy = 8;
    let pw = w; let ph = w / made.aspect;
    if (ph > h) { ph = h; pw = h * made.aspect; }
    return { geometry: new THREE.PlaneGeometry(pw, ph), map: texture, width: pw, height: ph };
  };
  // A caption on a face of a box: "front" (+z) or "top" (+y).
  const faceText = (env, text, box, face, options = {}) => {
    const [w, h, d] = box;
    const onTop = face === "top";
    const made = textPlane(env, text, w * 0.86, (onTop ? d : h) * 0.78, options);
    if (!made) return null;
    const lift = Math.max(w, h, d) * 0.004 + 1e-4;
    const matrix = onTop ? M(0, h / 2 + lift, 0, -90, 0, 0) : M(0, 0, d / 2 + lift);
    return piece(made.geometry, "decal", "#ffffff", { map: made.map, matrix, decal: true });
  };

  // Faint copper traces and vias under the solder mask of a board.
  function traceTexture(env, w, d, seed) {
    if (!env.doc) return null;
    const canvas = env.doc.createElement("canvas");
    const scale = clamp(1024 / Math.max(w, d), 2, 1024);
    canvas.width = Math.max(64, Math.round(w * scale)); canvas.height = Math.max(64, Math.round(d * scale));
    const ctx = canvas.getContext("2d");
    const rand = G.random(seed);
    const u = Math.min(canvas.width, canvas.height) / 56;
    ctx.fillStyle = "#cfcfcf"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (let i = 0; i < 70; i += 1) {
      let x = rand() * canvas.width; let y = rand() * canvas.height;
      ctx.strokeStyle = `rgba(255,255,255,${0.5 + rand() * 0.4})`;
      ctx.lineWidth = u * (0.22 + rand() * 0.3);
      ctx.beginPath(); ctx.moveTo(x, y);
      const steps = 2 + Math.floor(rand() * 4);
      for (let k = 0; k < steps; k += 1) {
        const len = u * (3 + rand() * 12) * (rand() < 0.5 ? -1 : 1);
        const mode = Math.floor(rand() * 3);
        if (mode === 0) x += len; else if (mode === 1) y += len; else { x += len * 0.5; y += len * 0.5; }
        ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.beginPath(); ctx.arc(x, y, u * 0.42, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(120,120,120,1)";
      ctx.beginPath(); ctx.arc(x, y, u * 0.16, 0, Math.PI * 2); ctx.fill();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.encoding = THREE.sRGBEncoding;
    texture.anisotropy = 8;
    return texture;
  }

  const kits = {};

  // ================================================================ electronics
  kits.pcb = (p, env) => {
    const mm = env.mm;
    const raw = Array.isArray(p.size) ? p.size : [85, 56];
    const w = num(raw[0], 85 * mm); const d = num(raw.length >= 3 ? raw[2] : raw[1], 56 * mm);
    const t = num(p.thickness, raw.length >= 3 ? num(raw[1], 1.6 * mm) : Math.max(1.6 * mm, Math.min(w, d) * 0.02));
    const round = clamp(num(p.round, 3 * mm), 0, Math.min(w, d) / 4);
    let holes = [];
    if (Array.isArray(p.holes)) holes = p.holes.filter((h) => Array.isArray(h)).map((h) => [num(h[0], 0), num(h[1], 0), num(h[2], 1.35 * mm)]);
    else if (p.holes === true && Math.min(w, d) > 18 * mm) { const inset = 3.5 * mm; const r = 1.35 * mm; holes = [[-w / 2 + inset, -d / 2 + inset, r], [w / 2 - inset, -d / 2 + inset, r], [-w / 2 + inset, d / 2 - inset, r], [w / 2 - inset, d / 2 - inset, r]]; }
    const pieces = [piece(G.plate(w, d, t, { round, holes, bevel: Math.min(t * 0.12, 0.2 * mm) }), "pcb", p.color || C.pcb, { map: p.traces === true && !p.tracks?.length ? traceTexture(env, w, d, Math.round(w * 7 + d * 13)) : null })];
    if (holes.length) {
      const ring = G.pipe(holes[0][2] * 1.9, holes[0][2], t * 0.06, "y", 28);
      const instances = [];
      for (const h of holes) { const s = h[2] / holes[0][2]; instances.push(M(h[0], t / 2 + t * 0.02, h[1], 0, 0, 0, s, 1, s), M(h[0], -t / 2 - t * 0.02, h[1], 0, 0, 0, s, 1, s)); }
      pieces.push(piece(ring, "gold", C.gold, { instances }));
    }
    const anchors = {};
    for (const pad of p.pads || []) {
      const [x, z] = pad.at;
      const radius = pad.radius || 0.65 * mm;
      const y = t / 2 + 0.04 * mm;
      pieces.push(piece(G.cylinder(radius, 0.08 * mm, "y", 24), "gold", C.gold, { matrix: M(x, y, z) }));
      anchors[pad.id] = { at: [x, y + 0.04 * mm, z] };
    }
    for (const track of p.tracks || []) {
      const points = track.path.map(([x, z]) => [x, t / 2 + 0.015 * mm, z]);
      pieces.push(piece(G.tube(points, { radius: (track.width || 0.25 * mm) / 2, smooth: false, sides: 8 }), "copper", C.copper));
    }
    return { pieces, anchors };
  };

  kits.chip = (p, env) => {
    const mm = env.mm;
    const s = Array.isArray(p.size) && p.size.length >= 3 ? [p.size[0], p.size[1], p.size[2]] : size3(p.size, [10 * mm, 0, 10 * mm], true);
    const [w, , d] = s;
    const h = num(p.height, s[1] > 0 ? s[1] : clamp(Math.min(w, d) * 0.1, 0.8 * mm, 2.2 * mm));
    const pins = Math.max(0, Math.round(num(p.pins, 0)));
    const pkg = String(p.package || (pins ? (Math.max(w, d) / Math.min(w, d) > 1.4 ? "soic" : "qfp") : "bga")).toLowerCase();
    const leaded = pins && pkg !== "bga" && pkg !== "qfn" && pkg !== "lga";
    // Leads lift the body a little; a lid sits on a thin board of its own.
    const lift = leaded ? h * 0.1 : 0;
    const pieces = [piece(G.box(w, h - lift, d, Math.min(h * 0.16, Math.min(w, d) * 0.03)), "chip", p.color || (p.lid ? "#2c5442" : C.chip), { matrix: M(0, lift / 2, 0) })];
    if (leaded) {
      const two = pkg === "soic" || pkg === "dip" || pkg === "sop" || pkg === "tsop";
      const longX = w >= d;
      const out = clamp(Math.min(w, d) * 0.07, 0.35 * mm, 1.1 * mm);
      // A gull wing: out of the side, down, and flat on the board.
      const th = Math.min(h * 0.13, out * 0.3); const a = h * 0.06; const b = -h / 2 + th;
      const wing = G.prism([[-out * 0.1, a - th], [out * 0.22, a - th], [out * 0.4, b - th], [out * 0.9, b - th], [out * 0.9, b], [out * 0.5, b], [out * 0.32, a], [-out * 0.1, a]], { depth: 1, axis: "x" });
      wing.rotateY(Math.PI); // outwards is +z, its width runs along x
      const instances = [];
      const side = (count, length, place) => {
        const pitch = (length * 0.86) / Math.max(1, count);
        for (let i = 0; i < count; i += 1) place((i - (count - 1) / 2) * pitch, pitch * 0.5);
      };
      const perX = two ? (longX ? Math.ceil(pins / 2) : 0) : Math.max(1, Math.round((pins / 2) * (w / (w + d))));
      const perZ = two ? (longX ? 0 : Math.ceil(pins / 2)) : Math.max(1, Math.round(pins / 2) - perX);
      // Leads along the two x-running edges (they stick out along ±z)…
      if (perX) side(perX, w, (x, lw) => { for (const sgn of [-1, 1]) instances.push(M(x, 0, sgn * (d / 2), 0, sgn > 0 ? 0 : 180, 0, lw, 1, 1)); });
      // …and along the two z-running edges.
      if (perZ) side(perZ, d, (z, lw) => { for (const sgn of [-1, 1]) instances.push(M(sgn * (w / 2), 0, z, 0, sgn * 90, 0, lw, 1, 1)); });
      pieces.push(piece(wing, "metal", C.tin, { instances }));
    }
    let top = h / 2;
    if (p.lid) {
      // A heat spreader: a flange and the raised plate on it.
      const lw = w * 0.8; const ld = d * 0.8; const lt = Math.max(h * 0.5, 0.5 * mm); const round = Math.min(lt * 0.25, lw * 0.04);
      pieces.push(piece(G.merge([{ geometry: G.box(lw, lt * 0.5, ld, round), matrix: M(0, h / 2 + lt * 0.2, 0) }, { geometry: G.box(lw * 0.86, lt * 0.8, ld * 0.86, round), matrix: M(0, h / 2 + lt * 0.55, 0) }]), "metal", C.alu));
      top = h / 2 + lt * 0.95;
    } else {
      const r = Math.min(w, d) * 0.045;
      pieces.push(piece(G.cylinder(r, h * 0.04, "y", 24), "matte", "#55585e", { matrix: M(-w / 2 + r * 3, h / 2 + h * 0.01, d / 2 - r * 3) }));
    }
    if (p.text) {
      const made = textPlane(env, p.text, w * (p.lid ? 0.6 : 0.72), d * (p.lid ? 0.5 : 0.6), { color: p.lid ? "#3d4248" : "#b9bcc2", weight: 600 });
      if (made) pieces.push(piece(made.geometry, "decal", "#ffffff", { map: made.map, decal: true, matrix: M(0, top + h * 0.02 + 1e-4, 0, -90, 0, 0) }));
    }
    return { pieces };
  };

  kits.header = (p, env) => {
    const mm = env.mm;
    let cols = 20; let rows = Math.max(1, Math.round(num(p.rows, 2)));
    if (Array.isArray(p.pins)) { cols = Math.max(1, Math.round(num(p.pins[0], 20))); rows = Math.max(1, Math.round(num(p.pins[1], rows))); }
    else if (typeof p.pins === "number") cols = Math.max(1, Math.round(p.pins / rows));
    const pitch = num(p.pitch, p.length ? p.length / cols : 2.54 * mm);
    const baseH = pitch;
    const pinH = num(p.height, pitch * 3.4);
    const pw = pitch * 0.25;
    // One moulded block a position, its corners cut, so the strip shows its notches.
    const cut = pitch * 0.17; const bw = pitch / 2; const bd = (rows * pitch) / 2;
    const base = G.prism([[-bw + cut, -bd], [bw - cut, -bd], [bw, -bd + cut], [bw, bd - cut], [bw - cut, bd], [-bw + cut, bd], [-bw, bd - cut], [-bw, -bd + cut]], { depth: baseH, bevel: pitch * 0.04, axis: "y", crease: 10 });
    const pieces = [piece(base, "plastic", p.color || C.plastic, { matrix: M(0, -pinH / 2 + baseH / 2, 0), instances: G.linearMatrices(cols, [pitch, 0, 0], M(-((cols - 1) / 2) * pitch, 0, 0)) })];
    const instances = [];
    for (let i = 0; i < cols; i += 1) for (let j = 0; j < rows; j += 1) instances.push(M((i - (cols - 1) / 2) * pitch, 0, (j - (rows - 1) / 2) * pitch));
    pieces.push(piece(G.prism(G.rectangle(pw, pw), { depth: pinH, bevel: pw * 0.3, axis: "y" }), "gold", C.gold, { instances }));
    return axial({ pieces }, p.axis === "z" ? M(0, 0, 0, 0, 90, 0) : null);
  };

  // Rotates or moves every piece of a kit (its sub-nodes too).
  function axial(result, matrix) {
    if (!matrix) return result;
    for (const item of result.pieces) {
      if (item.name) continue;
      item.matrix = item.matrix ? matrix.clone().multiply(item.matrix) : matrix.clone();
    }
    if (result.nodes) for (const node of Object.values(result.nodes)) node.matrix = node.matrix ? matrix.clone().multiply(node.matrix) : matrix.clone();
    if (result.anchors) for (const anchor of Object.values(result.anchors)) { const v = G.V3(...anchor.at).applyMatrix4(matrix); anchor.at = [v.x, v.y, v.z]; if (anchor.dir) { const dv = G.V3(...anchor.dir).transformDirection(matrix); anchor.dir = [dv.x, dv.y, dv.z]; } }
    return result;
  }

  // Sizes in mm: [depth along the opening, height, width].
  const PORTS = {
    usb_a: { size: [14, 7, 13.2], insert: "#2a2b2e", tongue: true, contacts: 4 }, usb3: { size: [14, 7, 13.2], insert: "#2f6fd0", tongue: true, contacts: 4 }, usb2: { size: [14, 7, 13.2], insert: "#2a2b2e", tongue: true, contacts: 4 },
    usb_c: { size: [7.4, 3.2, 8.9], insert: "#2a2b2e", tongue: true, outline: "round", contacts: 12 }, micro_usb: { size: [5.6, 2.6, 7.6], insert: "#2a2b2e", tongue: true, outline: "keyed", contacts: 5 },
    rj45: { size: [21, 13.5, 16], insert: "#1b1c1f", clip: true, contacts: 8, leds: true }, hdmi: { size: [11.5, 6.2, 15], insert: "#2a2b2e", tongue: true, outline: "keyed", contacts: 10 }, micro_hdmi: { size: [7.5, 3.1, 6.6], insert: "#2a2b2e", tongue: true, outline: "keyed", contacts: 8 },
    audio: { size: [12, 6, 6], round_hole: true, color: "#232427", material: "plastic" }, barrel: { size: [13, 10.5, 9], round_hole: true, pin: true, color: "#232427", material: "plastic" },
    sd: { size: [14, 1.7, 12], insert: "#101113", tongue: true, floor: true, contacts: 8 }, generic: { size: [10, 6, 10], insert: "#2a2b2e", tongue: true, contacts: 5 },
  };
  kits.connector = (p, env) => {
    const mm = env.mm;
    let kind = String(p.kind || "generic").toLowerCase().replace(/[\s-]+/g, "_").replace(/^usb_?a?_?3(\.0)?$|^usb_3.*/, "usb3").replace(/^usb_?2.*/, "usb2").replace(/^usb$|^usb_a.*/, "usb_a").replace(/^type_?c$|^usbc$|^usb_c.*|^power$/, "usb_c").replace(/^ethernet$|^lan$|^rj_45$/, "rj45").replace(/^micro_?hdmi.*|^hdmi_micro$|^mini_hdmi$/, "micro_hdmi").replace(/^jack$|^headphone$|^3\.5mm$|^audio.*/, "audio").replace(/^dc$|^dc_jack$|^barrel.*/, "barrel").replace(/^micro_?sd.*|^sd.*|^card.*/, "sd");
    const preset = PORTS[kind] || PORTS.generic;
    const stack = clamp(Math.round(num(p.stack, 1)), 1, 4);
    let [depth, h, w] = preset.size.map((v) => v * mm);
    if (Array.isArray(p.size) && p.size.length >= 3) { w = num(p.size[0], w); h = num(p.size[1], h); depth = num(p.size[2], depth); }
    else if (stack > 1) h = h * stack + (stack - 1) * 1.2 * mm;
    const color = p.color || preset.color || C.tin;
    const material = preset.material || "metal";
    const pieces = [];
    // The opening faces +x; its outline is drawn in the zy plane.
    const front = depth / 2;
    const along = (outline, length, middle, options = {}) => { const g = G.prism(outline, { depth: length, axis: "x", ...options }); g.translate(middle, 0, 0); return g; };
    if (preset.round_hole) {
      // A moulded block with a round mouth: a sleeve in front, a socket behind.
      const r = Math.min(h / stack, w) * 0.5; const nose = depth * 0.07;
      const cells = Array.from({ length: stack }, (_, i) => -h / 2 + (h / stack) * (i + 0.5));
      pieces.push(piece(along(G.rectangle(w, h), depth - nose, -nose / 2, { bevel: Math.min(w, h) * 0.04, holes: cells.map((y) => G.circle(r * 0.66, 32, 0, y)) }), material, color));
      for (const y of cells) {
        pieces.push(piece(G.lathe([[r * 0.56, front - depth * 0.1], [r * 0.655, front - depth * 0.1], [r * 0.655, front - nose], [r * 0.86, front - nose], [r * 0.86, front - nose * 0.3], [r * 0.8, front], [r * 0.6, front], [r * 0.56, front - nose * 0.3], [r * 0.56, front - depth * 0.1]], { sides: 48, axis: "x" }), "metal", C.tin, { matrix: M(0, y, 0) }));
        pieces.push(piece(G.pipe(r * 0.655, r * 0.56, depth * 0.7, "x", 32), "matte", "#15161a", { matrix: M(depth * 0.04, y, 0) }), piece(G.cylinder(r * 0.64, depth * 0.06, "x", 32), "matte", "#0d0e10", { matrix: M(-depth * 0.3, y, 0) }));
        if (preset.pin) pieces.push(piece(G.capsule(r * 0.15, depth * 0.5, "x", 16), "metal", C.tin, { matrix: M(depth * 0.12, y, 0) }));
      }
      return axial({ pieces }, M(0, 0, 0, 0, faceAngle(p, env), 0));
    }
    const cell = h / stack;
    const wall = Math.min(w, cell) * 0.055;
    // Pressed sheet metal: a thin shell with a lip round the mouth ("size" is
    // the lip's), in the port's own outline.
    const lip = preset.outline === "round" ? 0 : wall * 0.8;
    const outlineOf = (inset) => {
      const [a, b] = [w / 2 - inset, h / 2 - inset];
      if (preset.outline === "round") return G.fillet(G.rectangle(a * 2, b * 2), Math.min(b * 0.98, cell / 2), { steps: 8 });
      if (preset.outline === "keyed" && stack === 1) { const k = inset * 0.42; return G.fillet([[-a, b], [-a, -h * 0.1 + k], [-w * 0.36 + k, -b], [w * 0.36 - k, -b], [a, -h * 0.1 + k], [a, b]], h * 0.07, { steps: 3 }); }
      return G.fillet(G.rectangle(a * 2, b * 2), Math.min(w, h) * 0.06, { steps: 3 });
    };
    const inner = outlineOf(lip + wall);
    pieces.push(piece(G.merge([along(outlineOf(lip), depth - wall, wall / 2, { holes: [inner] }), along(outlineOf(lip), wall, -depth / 2 + wall / 2), ...(lip ? [along(outlineOf(0), wall * 1.3, front - wall * 0.65, { bevel: wall * 0.3, holes: [inner] })] : [])]), material, color));
    // Spring tabs cut out of the top: a dark slit round three sides of each.
    if (!preset.outline || preset.outline === "keyed") {
      const y = h / 2 - lip; const tabs = w > depth * 0.7 ? [-0.24, 0.24] : [0];
      const l = depth * 0.4; const tw = w * 0.17; const slit = Math.min(l, tw) * 0.16;
      pieces.push(piece(new THREE.BoxGeometry(l, wall * 0.12, tw), "matte", "#26282c", { noShadow: true, instances: tabs.map((z) => M(front - depth * 0.36, y, z * w)) }));
      pieces.push(piece(new THREE.BoxGeometry(l - slit, wall * 0.3, tw - slit * 2), material, color, { noShadow: true, instances: tabs.map((z) => M(front - depth * 0.36 - slit / 2, y + wall * 0.05, z * w)) }));
    }
    if (preset.clip) {
      // A plug with a clip: a moulded block with a stepped mouth, its contacts
      // hanging from the roof.
      const [a, b] = [w / 2 - lip - wall * 1.1, h / 2 - lip - wall * 1.1]; const m = w * 0.36; const roof = h * 0.3; const floor = -h * 0.2;
      const mouth = [[-m, roof], [-m, floor], [-w * 0.2, floor], [-w * 0.2, floor - h * 0.1], [-w * 0.11, floor - h * 0.1], [-w * 0.11, floor - h * 0.19], [w * 0.11, floor - h * 0.19], [w * 0.11, floor - h * 0.1], [w * 0.2, floor - h * 0.1], [w * 0.2, floor], [m, floor], [m, roof]];
      pieces.push(piece(along(G.rectangle(a * 2, b * 2), depth * 0.72, front - depth * 0.36 - wall * 1.2, { holes: [mouth] }), "plastic", p.insert || preset.insert));
      pieces.push(piece(G.box(depth * 0.04, b * 1.9, a * 1.9), "matte", "#0b0c0d", { matrix: M(front - depth * 0.7, 0, 0) }));
      const instances = []; for (let k = 0; k < preset.contacts; k += 1) instances.push(M(front - depth * 0.3, roof - h * 0.1, (k - (preset.contacts - 1) / 2) * ((m * 1.7) / preset.contacts), 0, 0, 24));
      pieces.push(piece(new THREE.BoxGeometry(depth * 0.42, h * 0.018, (m * 0.8) / preset.contacts), "gold", C.gold, { instances }));
      if (preset.leds) for (const [sgn, c] of [[-1, "#63c78a"], [1, "#e5c07b"]]) pieces.push(piece(G.box(wall * 0.8, h * 0.11, w * 0.13, wall * 0.15), "glow", c, { matrix: M(front - wall * 1.1, -h * 0.34, sgn * w * 0.33) }));
      return axial({ pieces }, M(0, 0, 0, 0, faceAngle(p, env), 0));
    }
    // The dark inside, set back from the opening, and the tongue with its contacts.
    pieces.push(piece(along(outlineOf(lip + wall * 1.15), depth * 0.3, -depth / 2 + wall + depth * 0.15), "matte", "#0d0e10"));
    for (let i = 1; i < stack; i += 1) pieces.push(piece(G.box(depth * 0.98, wall * 2.4, w - (lip + wall) * 2, wall * 0.3), material, color, { matrix: M(-depth * 0.005, -h / 2 + cell * i, 0) }));
    for (let i = 0; i < stack; i += 1) {
      const cy = -h / 2 + cell * (i + 0.5);
      if (!preset.tongue) continue;
      const tw = (w - (lip + wall) * 2) * (preset.outline === "round" ? 0.72 : preset.outline === "keyed" ? 0.7 : 0.86); const tt = cell * (preset.floor ? 0.3 : 0.2); const ty = cy - cell * (preset.floor ? 0.2 : preset.outline === "round" ? 0 : preset.outline === "keyed" ? 0.02 : 0.1); const reach = depth * 0.72;
      pieces.push(piece(G.box(reach, tt, tw, tt * 0.18), "plastic", p.insert || preset.insert, { matrix: M(front - depth * 0.1 - reach / 2, ty, 0) }));
      if (preset.contacts) pieces.push(piece(new THREE.BoxGeometry(reach * 0.5, tt * 0.14, (tw * 0.52) / preset.contacts), "gold", C.gold, { noShadow: true, instances: Array.from({ length: preset.contacts }, (_, k) => M(front - depth * 0.14 - reach * 0.25, ty + tt / 2, (k - (preset.contacts - 1) / 2) * ((tw * 0.9) / preset.contacts))) }));
    }
    return axial({ pieces }, M(0, 0, 0, 0, faceAngle(p, env), 0));
  };

  // A flat-cable socket: the cable drops in from above and a latch bar
  // locks it. Driver "latch": 0 closed … 1 lifted.
  kits.fpc = (p, env) => {
    const mm = env.mm;
    const pins = clamp(Math.round(num(p.pins, 22)), 2, 80);
    const s = Array.isArray(p.size) && p.size.length >= 3 ? p.size : null;
    const len = s ? s[0] : pins * 0.5 * mm + 3.5 * mm;
    const h = s ? s[1] : 2.7 * mm;
    const d = s ? s[2] : 3.4 * mm;
    const travel = h * 0.55;
    // The latch is a bar on two legs that stay in their slots when it is up.
    const pieces = [
      piece(G.box(len, h, d, h * 0.06), "plastic", p.color || C.beige),
      piece(G.box(len * 0.88, h * 0.5, d * 0.2), "matte", "#101113", { matrix: M(0, h / 2 - h * 0.24, d * 0.08) }),
      piece(G.merge([G.box(len * 1.04, h * 0.4, d * 0.42, h * 0.05), ...[-1, 1].map((sgn) => ({ geometry: G.box(len * 0.035, h * 0.9, d * 0.3, h * 0.04), matrix: M(sgn * len * 0.5025, -h * 0.36, 0) }))]), "plastic", "#2b2c30", { name: "latch" }),
      piece(G.box(len * 0.06, h * 0.12, d * 0.5, h * 0.02), "metal", C.tin, { instances: [M(-len * 0.49, -h * 0.44, d * 0.28), M(len * 0.49, -h * 0.44, d * 0.28)] }),
    ];
    const instances = [];
    const shown = Math.min(pins, 30);
    for (let i = 0; i < shown; i += 1) instances.push(M((i - (shown - 1) / 2) * ((len * 0.84) / shown), h / 2 - h * 0.04, d * 0.3));
    pieces.push(piece(new THREE.BoxGeometry((len * 0.4) / shown, h * 0.1, d * 0.22), "gold", C.gold, { instances }));
    const start = clamp(num(p.latch, 0), 0, 1);
    const result = {
      pieces,
      nodes: { latch: { matrix: M(0, h / 2 - h * 0.12 + start * travel, -d * 0.3) } },
      drivers: { latch: { value: start, apply: (value, sub) => { if (sub.latch) sub.latch.position.y = h / 2 - h * 0.12 + clamp(value, 0, 1) * travel; } } },
      anchors: { slot: { at: [0, h / 2, d * 0.08], dir: [0, -1, 0] } },
    };
    return axial(result, p.axis === "z" ? M(0, 0, 0, 0, 90, 0) : null);
  };

  kits.ribbon = (p, env) => {
    const mm = env.mm;
    let path = Array.isArray(p.path) && p.path.length >= 2 ? p.path : null;
    if (!path && Array.isArray(p.from) && Array.isArray(p.to)) path = [p.from, p.to];
    if (!path) path = [[0, 0, 0], [0, num(p.length, 30 * mm), 0]];
    const width = num(p.width, 11.5 * mm);
    const t = num(p.thickness, Math.max(0.22 * mm, width * 0.018));
    const across = Array.isArray(p.across) ? p.across : null;
    const hubs = Array.isArray(p.hubs) ? p.hubs : [];
    const pieces = [piece(G.ribbon(path, { width, thickness: t, across, ...(p.loop && path.length > 8 ? { smooth: false, segments: 300 } : {}) }), "plastic", p.color || "#d9dce1")];
    for (const hub of hubs) {
      const [a, b] = [G.V3(...hub.from), G.V3(...hub.to)]; const along = b.clone().sub(a); const length = along.length() || 1; along.divideScalar(length);
      const lie = new THREE.Quaternion().setFromUnitVectors(G.V3(0, 1, 0), along);
      const bar = (r, l, at) => { const g = new THREE.CylinderGeometry(r, r, l, 40); g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(lie)); g.translate(at.x, at.y, at.z); return g; };
      pieces.push(piece(bar(hub.shaft, length, a.clone().add(b).multiplyScalar(0.5)), "metal", "#9aa1a8"), piece(bar(hub.radius, hub.width, b), "metal", "#7c848c"));
    }
    const ends = p.ends === false || p.ends === "none" ? null : (typeof p.ends === "string" ? p.ends : "#2b6cd4");
    if (ends) {
      const tab = Math.min(width * 0.42, 5 * mm);
      const total = path.length;
      for (const [a, b, back] of [[path[0], path[1], false], [path[total - 1], path[total - 2], true]]) {
        const dir = G.V3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
        const q = [a[0] + dir.x * tab, a[1] + dir.y * tab, a[2] + dir.z * tab];
        const tip = [a[0] + dir.x * tab * 0.3, a[1] + dir.y * tab * 0.3, a[2] + dir.z * tab * 0.3];
        pieces.push(piece(G.ribbon(back ? [q, a] : [a, q], { width: width * 1.02, thickness: t * 2.2, across, smooth: false }), "plastic", ends));
        // Gold fingers, side by side on both faces.
        const wide = across ? G.V3(...across) : Math.abs(dir.x) < 0.9 ? G.V3(1, 0, 0) : G.V3(0, 0, 1);
        wide.sub(dir.clone().multiplyScalar(wide.dot(dir))); if (wide.lengthSq() < 1e-8) wide.set(0, 0, 1); wide.normalize();
        const fingers = clamp(Math.round(width / (1 * mm)), 5, 16); const pitch = (width * 0.92) / fingers;
        pieces.push(piece(G.ribbon(back ? [tip, a] : [a, tip], { width: pitch * 0.62, thickness: t * 2.6, across, smooth: false }), "gold", C.gold, { instances: Array.from({ length: fingers }, (_, k) => { const off = (k - (fingers - 1) / 2) * pitch; return M(wide.x * off, wide.y * off, wide.z * off); }) }));
      }
    }
    const first = path[0]; const last = path[path.length - 1];
    return { pieces, anchors: { start: { at: first.slice(0, 3) }, end: { at: last.slice(0, 3) } } };
  };

  kits.capacitor = (p, env) => {
    const mm = env.mm;
    const kind = String(p.kind || (p.size ? "ceramic" : "electrolytic")).toLowerCase();
    if (kind.startsWith("elec") || kind === "can" || kind === "polymer") {
      const r = num(p.radius, 3.2 * mm); const h = num(p.height, r * 2.4);
      // A can in its sleeve: the crimp near the foot, a rolled shoulder, the
      // scored vent on top and the stripe that marks the minus lead.
      const top = h / 2; const e = Math.min(r * 0.16, h * 0.06); const crimp = -top + Math.min(h * 0.14, r * 0.5);
      const sleeve = G.lathe([[0, -top], ...G.fillet([[0, -top], [r * 0.94, -top, e], [r, crimp - e * 1.6, e], [r * 0.93, crimp, e], [r, crimp + e * 1.6, e], [r, top, e * 1.2], [r * 0.84, top, e * 0.3], [r * 0.84, top - e * 0.5]], 0, { closed: false, steps: 5 }).slice(1), [0, top - e * 0.5]], { sides: 56 });
      const face = top - e * 0.5; const low = crimp + e * 2.4; const high = top - e * 1.5;
      return { pieces: [
        piece(sleeve, "plastic", p.color || "#26282c"),
        piece(G.cylinder(r * 0.835, e * 0.3, "y", 56), "metal", C.alu, { matrix: M(0, face, 0) }),
        piece(G.box(r * 1.2, e * 0.1, r * 0.05), "matte", "#6d747d", { noShadow: true, instances: [M(0, face + e * 0.17, 0, 0, 45, 0), M(0, face + e * 0.17, 0, 0, -45, 0)] }),
        piece(G.pipe(r * 1.006, r * 0.985, high - low, "y", 16, 54, -27), "matte", "#d7dade", { matrix: M(0, (high + low) / 2, 0) }),
        piece(G.box(r * 0.3, Math.min(h * 0.03, r * 0.1), r * 0.02), "matte", "#3a3d42", { noShadow: true, instances: [-0.28, 0, 0.28].map((k) => M(0, (high + low) / 2 + k * (high - low), r * 1.004)) }),
        // Cut open: the wound foil and paper.
        ...[[0.84, "#b99a72"], [0.6, "#d9c9a6"], [0.4, "#b99a72"], [0.18, "#d9c9a6"]].map(([k, c]) => piece(G.cylinder(r * k, h * (0.7 + k * 0.02), "y", 28), "matte", c, { matrix: M(0, h * 0.02, 0), noShadow: true })),
      ] };
    }
    const [l, h, w] = size3(p.size, [2 * mm, 1.2 * mm, 1.25 * mm]);
    const body = kind.startsWith("tant") ? "#d9a521" : "#b99b76";
    return { pieces: [piece(G.box(l * 0.62, h, w, h * 0.08), "plastic", p.color || body), piece(G.merge([{ geometry: G.box(l * 0.22, h * 1.02, w * 1.02, h * 0.08), matrix: M(-l * 0.39, 0, 0) }, { geometry: G.box(l * 0.22, h * 1.02, w * 1.02, h * 0.08), matrix: M(l * 0.39, 0, 0) }]), "metal", C.tin)] };
  };

  kits.resistor = (p, env) => {
    const mm = env.mm;
    const kind = String(p.kind || "smd").toLowerCase();
    if (kind === "axial" || kind === "through_hole" || kind === "diode") {
      const len = num(p.length, 6.5 * mm); const r = len * 0.17;
      // A resistor is a waisted body with thicker ends, a diode a plain barrel.
      const waist = kind === "diode" ? r : r * 0.84; const half = len / 2;
      const outline = kind === "diode" ? [[0, -half], [r, -half, r * 0.22], [r, half, r * 0.22], [0, half]] : [[0, -half], [r, -half, r * 0.7], [r, -len * 0.27, r * 0.5], [waist, -len * 0.2, r * 0.6], [waist, len * 0.2, r * 0.6], [r, len * 0.27, r * 0.5], [r, half, r * 0.7], [0, half]];
      const pieces = [piece(G.lathe(G.fillet(outline, 0, { closed: false, steps: 6 }), { sides: 40, axis: "x" }), "plastic", p.color || (kind === "diode" ? "#1d1e21" : "#d8c49a")), piece(G.cylinder(r * 0.16, len * 2.2, "x", 14), "metal", C.tin)];
      const bands = kind === "diode" ? [["#d7dade", 0.32, 1]] : [["#8a4b1c", -0.335, 1], ["#1d1e21", -0.13, 0.84], ["#c0392b", 0.02, 0.84], ["#d8b04a", 0.335, 1]];
      for (const [c, x, k] of bands) pieces.push(piece(G.pipe(r * k * 1.015, r * k * 0.96, len * 0.075, "x", 40), "matte", c, { matrix: M(len * x, 0, 0), noShadow: true }));
      return { pieces };
    }
    const [l, h, w] = size3(p.size, [1.6 * mm, 0.5 * mm, 0.8 * mm]);
    return { pieces: [piece(G.box(l * 0.66, h, w), "matte", p.color || "#17181a"), piece(G.merge([{ geometry: G.box(l * 0.2, h * 1.04, w * 1.02), matrix: M(-l * 0.4, 0, 0) }, { geometry: G.box(l * 0.2, h * 1.04, w * 1.02), matrix: M(l * 0.4, 0, 0) }]), "metal", C.tin)] };
  };

  kits.led = (p, env) => {
    const mm = env.mm;
    const kind = String(p.kind || "smd").toLowerCase();
    const color = p.color || "#63c78a";
    if (kind === "dome" || kind === "5mm" || kind === "through_hole") {
      const r = num(p.size, 5 * mm) / 2;
      // A round dome on a collar with one flat side's worth of metal inside.
      const dome = G.lathe([[0, -r * 1.65], ...G.fillet([[0, -r * 1.65], [r * 1.15, -r * 1.65, r * 0.05], [r * 1.15, -r * 1.35, r * 0.05], [r, -r * 1.35], [r, r * 0.65]], 0, { closed: false, steps: 2 }).slice(1), ...G.arcPoints(0, r * 0.65, r, 0, 90, 12).slice(1)], { sides: 48 });
      const pieces = [
        piece(dome, "glow", color, { opacity: 0.72 }),
        piece(G.merge([{ geometry: G.cylinder(r * 0.2, r * 1.2, "y", 16), matrix: M(-r * 0.22, -r * 0.95, 0) }, { geometry: G.lathe([[0, -r * 0.4], [r * 0.2, -r * 0.4], [r * 0.46, r * 0.05], [r * 0.36, r * 0.05], [r * 0.16, -r * 0.15], [0, -r * 0.15]], { sides: 24 }), matrix: M(-r * 0.22, 0, 0) }, { geometry: G.box(r * 0.3, r * 1.5, r * 0.22), matrix: M(r * 0.42, -r * 0.8, 0) }]), "metal", C.tin),
      ];
      // On its own (not set into a board) it stands on its two leads.
      if (kind !== "dome") pieces.push(piece(G.merge([{ geometry: G.box(r * 0.16, r * 3, r * 0.16), matrix: M(r * 0.42, -r * 3.1, 0) }, { geometry: G.box(r * 0.16, r * 2.5, r * 0.16), matrix: M(-r * 0.42, -r * 2.85, 0) }]), "metal", C.tin));
      return { pieces };
    }
    const l = num(p.size, 1.6 * mm);
    return { pieces: [piece(G.box(l, l * 0.4, l * 0.55), "plastic", "#e9eaec", { matrix: M(0, -l * 0.05, 0) }), piece(G.box(l * 0.6, l * 0.36, l * 0.5, l * 0.08), "glow", color, { matrix: M(0, l * 0.06, 0) })] };
  };

  kits.oscillator = (p, env) => {
    // A crystal in its drawn can: round ends, a rounded roof, a foot all round.
    const [l, h, w] = size3(p.size, [11 * env.mm, 3.5 * env.mm, 4.6 * env.mm]); const foot = h * 0.12;
    const shape = (k) => G.fillet(G.rectangle(l - k, w - k), Math.min(l, w) / 2 - k / 2 - 1e-6, { steps: 10 }); const gap = Math.min(l, w) * 0.12;
    const can = G.prism(shape(gap), { depth: h - foot * 0.5, bevel: Math.min(h, w) * 0.1, axis: "y" });
    return { pieces: [piece(can, "metal", p.color || C.alu, { matrix: M(0, foot * 0.25, 0) }), piece(G.prism(shape(0), { depth: foot, bevel: foot * 0.3, axis: "y" }), "metal", p.color || C.alu, { matrix: M(0, -h / 2 + foot / 2, 0) })] };
  };
  kits.button = (p, env) => {
    // A tact switch: moulded base, steel cover held by four rivets, the plunger.
    const s = num(p.size, 6 * env.mm); const top = s * 0.275;
    return { pieces: [
      piece(G.box(s, s * 0.4, s, s * 0.03), "plastic", "#26282c", { matrix: M(0, -s * 0.075, 0) }),
      piece(G.box(s, s * 0.15, s, s * 0.03), "metal", C.tin, { matrix: M(0, top - s * 0.075, 0) }),
      piece(G.cylinder(s * 0.055, s * 0.03, "y", 20), "plastic", "#26282c", { instances: [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([x, z]) => M(x * s * 0.37, top + s * 0.005, z * s * 0.37)) }),
      piece(G.lathe(G.fillet([[0, top - s * 0.02], [s * 0.29, top - s * 0.02], [s * 0.29, s * 0.55, s * 0.035], [0, s * 0.55]], 0, { closed: false }), { sides: 48 }), "plastic", p.color || "#1d1e21"),
      piece(G.box(s * 0.1, s * 0.05, s * 0.12), "metal", C.tin, { instances: [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([x, z]) => M(x * s * 0.52, -s * 0.25, z * s * 0.3)) }),
    ] };
  };
  kits.inductor = (p, env) => {
    // A shielded coil: the copper winding shows in the gap round the core.
    const [l, h, w] = size3(p.size, [4 * env.mm, 3 * env.mm, 4 * env.mm]); const m = Math.min(l, w); const cut = m * 0.16; const [a, b] = [l / 2, w / 2]; const r = m * 0.4;
    const shield = G.prism([[-a + cut, -b], [a - cut, -b], [a, -b + cut], [a, b - cut], [a - cut, b], [-a + cut, b], [-a, b - cut], [-a, -b + cut]], { depth: h * 0.94, bevel: m * 0.02, axis: "y", crease: 10, holes: [G.circle(r, 44)] });
    return { pieces: [
      piece(shield, "matte", p.color || "#4a4d52", { matrix: M(0, h * 0.03, 0) }),
      piece(G.lathe(G.fillet([[0, -h * 0.4], [r * 0.74, -h * 0.4], [r * 0.74, h * 0.49, m * 0.015], [0, h * 0.49]], 0, { closed: false, steps: 2 }), { sides: 44 }), "matte", shade(env, p.color || "#4a4d52", 0.16)),
      piece(G.pipe(r * 0.985, r * 0.72, h * 0.8, "y", 44), "copper", C.copper, { matrix: M(0, h * 0.02, 0) }),
      piece(G.box(l * 0.2, h * 0.1, w * 0.5, h * 0.02), "metal", C.tin, { instances: [M(-l * 0.4, -h * 0.45, 0), M(l * 0.4, -h * 0.45, 0)] }),
    ] };
  };

  // A scatter of tiny surface-mount passives over an area of a board.
  kits.smd = (p, env) => {
    const mm = env.mm;
    const count = clamp(Math.round(num(p.count, 18)), 1, 300);
    const area = Array.isArray(p.area) ? p.area : (Array.isArray(p.size) ? p.size : [20 * mm, 12 * mm]);
    const aw = num(area[0], 20 * mm); const ad = num(area.length >= 3 ? area[2] : area[1], 12 * mm);
    const rand = G.random(num(p.seed, 5) + count);
    const l = 1.7 * mm; const h = 0.6 * mm; const w = 0.85 * mm;
    const dark = []; const tan = []; const ends = [];
    const cols = Math.max(1, Math.round(Math.sqrt((count * aw) / Math.max(1e-6, ad))));
    const rows = Math.max(1, Math.ceil(count / cols));
    for (let i = 0; i < count; i += 1) {
      const gx = ((i % cols) + 0.5) / cols - 0.5 + (rand() - 0.5) * 0.5 / cols;
      const gz = (Math.floor(i / cols) + 0.5) / rows - 0.5 + (rand() - 0.5) * 0.5 / rows;
      const turn = rand() < 0.5 ? 0 : 90; const sc = 0.8 + rand() * 0.7;
      const base = M(gx * aw, 0, gz * ad, 0, turn, 0, sc);
      (rand() < 0.55 ? dark : tan).push(base);
      ends.push(base.clone().multiply(M(-l * 0.4, 0, 0)), base.clone().multiply(M(l * 0.4, 0, 0)));
    }
    const pieces = [];
    if (dark.length) pieces.push(piece(new THREE.BoxGeometry(l * 0.64, h, w), "matte", "#17181a", { instances: dark }));
    if (tan.length) pieces.push(piece(new THREE.BoxGeometry(l * 0.64, h, w), "plastic", "#b99b76", { instances: tan }));
    pieces.push(piece(new THREE.BoxGeometry(l * 0.2, h * 1.04, w * 1.03), "metal", C.tin, { instances: ends }));
    return { pieces };
  };

  // A V thread cut into a bar, as rings of a lathe outline from y = a to y = b.
  const thread = (major, minor, a, b, pitch) => { const n = clamp(Math.round(Math.abs(b - a) / pitch), 3, 46); const step = (b - a) / n; const out = []; for (let i = 0; i < n; i += 1) out.push([minor, a + step * (i + 0.06)], [major, a + step * (i + 0.46)], [major, a + step * (i + 0.6)]); out.push([minor, b]); return out; };
  kits.screw = (p, env) => {
    const d = num(p.d, 2.5 * env.mm); const len = num(p.length, d * 3);
    const head = String(p.head || "pan").toLowerCase(); const color = p.color || C.steel; const r = d / 2;
    const hh = d * (head === "socket" ? 0.8 : 0.62); const pieces = [];
    const tip = Math.min(d * 0.12, len * 0.1);
    pieces.push(piece(G.lathe([[0, -len], [r * 0.7, -len], [r * 0.82, -len + tip], ...thread(r, r * 0.8, -len + tip, -d * 0.12, d * 0.21), [r * 0.82, d * 0.05], [0, d * 0.05]], { sides: 32 }), "metal", color));
    if (head === "hex") {
      pieces.push(piece(G.merge([{ geometry: G.hexPrism(d * 0.95, hh * 0.93, "y", { bevel: hh * 0.12 }), matrix: M(0, hh * 0.535, 0) }, { geometry: G.cylinder(d * 0.8, hh * 0.1, "y", 40), matrix: M(0, hh * 0.05, 0) }]), "metal", color));
    } else if (head === "socket") {
      // A cap screw: a real hexagon socket, its floor in shadow.
      pieces.push(piece(G.merge([{ geometry: G.prism(G.circle(d * 0.8, 48), { depth: hh * 0.6, bevel: hh * 0.07, axis: "y", holes: [G.circle(d * 0.42, 6)] }), matrix: M(0, hh * 0.7, 0) }, { geometry: G.cylinder(d * 0.8005, hh * 0.5, "y", 48), matrix: M(0, hh * 0.25, 0) }]), "metal", color));
      pieces.push(piece(G.hexPrism(d * 0.42, hh * 0.06, "y"), "matte", "#2b2d31", { matrix: M(0, hh * 0.5, 0), noShadow: true }));
    } else if (/^(flat|countersunk|csk)$/.test(head)) {
      pieces.push(piece(G.lathe([[0, 0], [r * 0.9, 0], [d * 0.95, hh * 0.9], [d * 0.95, hh], [0, hh]], { sides: 48 }), "metal", color));
    } else pieces.push(piece(G.lathe([[0, 0], [d * 0.92, 0], ...G.arcPoints(d * 0.48, hh * 0.28, 1, 0, 90, 8).map(([x, y]) => [d * 0.48 + (x - d * 0.48) * d * 0.44, hh * 0.28 + (y - hh * 0.28) * hh * 0.72]), [0, hh]], { sides: 48 }), "metal", color));
    if (head !== "hex" && head !== "socket") pieces.push(piece(G.prism(G.fillet([[-0.1, -0.44], [0.1, -0.44], [0.1, -0.1, 0.06], [0.44, -0.1], [0.44, 0.1], [0.1, 0.1, 0.06], [0.1, 0.44], [-0.1, 0.44], [-0.1, 0.1, 0.06], [-0.44, 0.1], [-0.44, -0.1], [-0.1, -0.1, 0.06]].map(([x, y, q]) => [x * d, y * d, (q || 0) * d]), 0, { steps: 3 }), { depth: hh * 0.04, axis: "y" }), "matte", "#2b2d31", { matrix: M(0, hh * 0.99, 0), noShadow: true }));
    return { pieces };
  };
  kits.standoff = (p, env) => { const d = num(p.d, 5 * env.mm); const h = num(p.height, 8 * env.mm); return { pieces: [piece(G.hexPrism(d / 2, h, "y", { bevel: d * 0.04, bore: d * 0.25 }), "metal", p.color || "#dcc268")] }; };

  // A fitted spectacle front in the XY plane, with a swept bridge and two
  // curved temples extending toward +Z. Dimensions use the scene's units.
  kits.eyewear = (p, env) => {
    const w = p.width || 140 * env.mm;
    const lensW = p.lensWidth || w * 0.365, lensH = p.lensHeight || w * 0.27;
    const temple = p.templeLength || w, rim = p.rim || w * 0.012;
    const cx = w / 2 - lensW / 2 - rim * 2;
    const pieces = [];
    const frame = p.color || "#36383d";
    const rod = (path, radius = rim) => piece(G.tube(path, { radius, sides: 14 }), "plastic", frame);
    for (const side of [-1, 1]) {
      const outline = [];
      for (let i = 0; i < 64; i++) {
        const angle = 2 * Math.PI * i / 64, x = Math.cos(angle), y = Math.sin(angle);
        outline.push([side * cx + Math.sign(x) * Math.pow(Math.abs(x), 0.76) * lensW / 2,
          Math.sign(y) * Math.pow(Math.abs(y), 0.80) * lensH / 2 + side * x * rim * 0.8]);
      }
      const frontZ = x => w * 0.035 * (2 * x / w) ** 2;
      const edge = outline.map(([x, y]) => [x, y, frontZ(x)]);
      pieces.push(piece(G.tube(edge, { radius: rim, closed: true, sides: 12, segments: 128 }), "plastic", frame));
      const lens = G.extrude(outline, { depth: rim * 0.42, axis: "z" });
      const pos = lens.getAttribute("position");
      for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) + frontZ(pos.getX(i)));
      lens.computeVertexNormals();
      pieces.push(piece(lens, "glass", "#c5dce8", { opacity: 0.25, double: true }));
      const x = side * (w / 2 - rim), y = lensH * 0.23, z = frontZ(x);
      pieces.push(rod([[x-side*rim*2,y,z], [x,y,z+2*rim], [x+side*rim,y,z+temple*.55], [x,y-rim*2,z+temple*.79], [x-side*rim*3,y-rim*8,z+temple]], rim*.91));
      pieces.push(piece(G.cylinder(rim*.84, rim*3, "y", 18), "metal", C.tin, { matrix: M(x,y,z+rim*2) }));
    }
    const bridge = cx-lensW/2+rim*.28;
    pieces.push(rod([[-bridge,lensH*.06,0], [-bridge*.57,lensH*.15,-rim], [0,lensH*.19,-rim*1.3], [bridge*.57,lensH*.15,-rim], [bridge,lensH*.06,0]]));
    return { pieces };
  };

  kits.lens = (p, env) => {
    const r = num(p.radius, 3.6 * env.mm); const h = num(p.height, r * 1.3);
    // A camera module: the sensor on its floor, a barrel with grip rings, two
    // elements and the stop between them.
    const barrel = G.lathe(G.fillet([[r * 0.56, -h * 0.1], [r, -h * 0.1], [r, h * 0.02], [r * 0.95, h * 0.03], [r * 0.95, h * 0.07], [r, h * 0.08], [r, h * 0.12], [r * 0.95, h * 0.13], [r * 0.95, h * 0.17], [r, h * 0.18], [r, h * 0.22], [r * 0.95, h * 0.23], [r * 0.95, h * 0.27], [r, h * 0.28], [r, h * 0.5, r * 0.07], [r * 0.8, h * 0.5, r * 0.03], [r * 0.7, h * 0.4], [r * 0.7, h * 0.12], [r * 0.56, h * 0.12], [r * 0.56, -h * 0.1]], 0, { closed: false }), { sides: 64 });
    const element = (radius, rim, bulge) => G.lathe([...Array.from({ length: 9 }, (_, i) => { const q = i / 8; return [radius * q, -rim / 2 - bulge * 0.5 * (1 - q * q)]; }), ...Array.from({ length: 9 }, (_, i) => { const q = 1 - i / 8; return [radius * q, rim / 2 + bulge * (1 - q * q)]; })], { sides: 48 });
    return { pieces: [
      piece(G.box(r * 2.5, h * 0.42, r * 2.5, r * 0.1), "plastic", "#25272b", { matrix: M(0, -h * 0.29, 0) }),
      piece(barrel, "plastic", p.color || "#17181a"),
      piece(G.box(r * 0.8, h * 0.03, r * 0.64), "glow", "#4a6ea8", { matrix: M(0, -h * 0.065, 0), noShadow: true }),
      piece(G.pipe(r * 0.69, r * 0.34, h * 0.025, "y", 48), "matte", "#0c0d0f", { matrix: M(0, h * 0.17, 0) }),
      piece(element(r * 0.5, h * 0.03, h * 0.04), "glass", "#7fa6d6", { matrix: M(0, h * 0.04, 0), opacity: 0.8 }),
      piece(element(r * 0.69, h * 0.04, h * 0.12), "glass", "#3f5f9a", { matrix: M(0, h * 0.27, 0), opacity: 0.85 }),
    ] };
  };

  kits.heatsink = (p, env) => {
    const [w, h, d] = size3(p.size, [14 * env.mm, 8 * env.mm, 14 * env.mm]);
    const fins = clamp(Math.round(num(p.fins, 8)), 2, 40);
    const base = h * 0.18;
    const instances = [];
    const thick = (w / fins) * 0.4;
    for (let i = 0; i < fins; i += 1) instances.push(M((i - (fins - 1) / 2) * ((w - thick) / (fins - 1)), base / 2, 0));
    return { pieces: [piece(G.box(w, base, d), "metal", p.color || C.alu, { matrix: M(0, -h / 2 + base / 2, 0) }), piece(G.prism(G.rectangle(thick, h - base), { depth: d, bevel: thick * 0.2 }), "metal", p.color || C.alu, { instances })] };
  };

  kits.battery = (p, env) => {
    const mm = env.mm;
    const kind = String(p.kind || "cylinder").toLowerCase();
    if (kind === "coin") {
      // A button cell: the can, the dark seal and the smaller cap above it.
      const r = num(p.radius, 10 * mm); const t = r * 0.32; const e = r * 0.05;
      const pieces = [
        piece(G.lathe(G.fillet([[0, -t / 2], [r, -t / 2, e], [r, t / 2 - e, e], [r * 0.92, t / 2 - e, e * 0.3], [0, t / 2 - e]], 0, { closed: false }), { sides: 64 }), "metal", C.alu),
        piece(G.pipe(r * 0.92, r * 0.86, t * 0.12, "y", 64), "matte", "#3a3d42", { matrix: M(0, t / 2 - e * 0.8, 0) }),
        piece(G.lathe(G.fillet([[0, t * 0.2], [r * 0.86, t * 0.2], [r * 0.86, t * 0.68, e], [0, t * 0.68]], 0, { closed: false }), { sides: 64 }), "metal", "#c9ced5"),
      ];
      pieces.push(piece(new THREE.BoxGeometry(r * 0.5, t * 0.03, r * 0.1), "matte", "#6d747d", { noShadow: true, instances: [M(0, t * 0.685, 0), M(0, t * 0.685, 0, 0, 90, 0)] }));
      return { pieces };
    }
    const r = num(p.radius, from(7 * mm, [p.length, 0.14])); const len = num(p.length, from(50 * mm, [p.radius, 7.14])); const color = p.color || "#3d7fc4"; const e = r * 0.1;
    const can = G.fillet([[0, -len / 2], [r * 0.55, -len / 2, e * 0.4], [r * 0.6, -len / 2 + e * 0.5, e * 0.4], [r * 0.96, -len / 2 + e * 0.5, e], [r * 0.96, len * 0.49, e], [r * 0.5, len * 0.49]], 0, { closed: false });
    const pieces = [
      piece(G.lathe([...can, [0, len * 0.49]], { sides: 56 }), "metal", C.alu),
      piece(G.lathe(G.fillet([[0, len * 0.48], [r * 0.36, len * 0.48], [r * 0.36, len * 0.535, e * 0.5], [0, len * 0.535]], 0, { closed: false }), { sides: 40 }), "metal", C.alu),
      piece(G.pipe(r * 0.9, r * 0.42, e * 0.25, "y", 48), "matte", "#3a3d42", { matrix: M(0, len * 0.491, 0), noShadow: true }),
      // The printed sleeve: a band at the plus end.
      piece(G.lathe([[r * 0.95, -len * 0.46], [r, -len * 0.46], [r, len * 0.3], [r * 0.95, len * 0.3], [r * 0.95, -len * 0.46]], { sides: 56 }), "plastic", color),
      piece(G.lathe([[r * 0.95, len * 0.3], [r, len * 0.3], [r, len * 0.465], [r * 0.95, len * 0.465], [r * 0.95, len * 0.3]], { sides: 56 }), "plastic", shade(env, color, 0.55)),
      // Cut open: the layers round the collecting pin.
      piece(G.cylinder(r * 0.88, len * 0.86, "y", 40), "matte", "#3f4348", { noShadow: true }), piece(G.cylinder(r * 0.6, len * 0.84, "y", 32), "matte", "#e4ddca", { noShadow: true }),
      piece(G.cylinder(r * 0.54, len * 0.82, "y", 32), "matte", "#8f99a6", { noShadow: true }), piece(G.cylinder(r * 0.08, len * 0.7, "y", 16), "metal", C.gold, { matrix: M(0, -len * 0.12, 0), noShadow: true }),
    ];
    // Plus and minus as raised marks on the side toward the viewer.
    const bar = r * 0.42; const plus = [M(0, len * 0.383, r * 0.985), M(0, len * 0.383, r * 0.985, 0, 0, 90)];
    pieces.push(piece(G.box(bar, r * 0.1, r * 0.06), "matte", shade(env, color, -0.35), { noShadow: true, instances: plus }), piece(G.box(bar, r * 0.1, r * 0.06), "matte", "#f2f3f5", { noShadow: true, instances: [M(0, -len * 0.4, r * 0.985)] }));
    return axial({ pieces }, p.axis && p.axis !== "y" ? G.axisMatrix(p.axis, "y") : null);
  };

  kits.display = (p, env) => {
    const s = Array.isArray(p.size) ? p.size : [60 * env.mm, 36 * env.mm];
    const w = num(s[0], 60); const h = num(s[1], 36); const t = num(s[2], Math.min(w, h) * 0.05);
    const pieces = [piece(G.box(w, h, t, t * 0.3), "plastic", "#17181a"), piece(G.box(w * 0.93, h * 0.9, t * 0.1), "glow", p.color || "#274a78", { matrix: M(0, 0, t / 2) })];
    if (p.text) { const made = textPlane(env, p.text, w * 0.8, h * 0.6, { color: "#eaf2ff" }); if (made) pieces.push(piece(made.geometry, "decal", "#ffffff", { map: made.map, decal: true, matrix: M(0, 0, t / 2 + t * 0.07) })); }
    return { pieces };
  };

  kits.wire = (p, env) => ({ pieces: [piece(G.tube(p.from && p.to ? [p.from, ...(p.path || []), p.to] : Array.isArray(p.path) && p.path.length >= 2 ? p.path : [[0, 0, 0], [10 * env.mm, 0, 0]], { radius: num(p.radius, 0.6 * env.mm), sides: 16, smooth: true }), "plastic", p.color || "#c0392b")] });

  kits.magnet = (p, env) => {
    const [w, h, d] = size3(p.size, [4, 1, 1]);
    const pieces = [piece(G.box(w / 2, h, d, h * 0.05), "plastic", "#d0453f", { matrix: M(-w / 4, 0, 0) }), piece(G.box(w / 2, h, d, h * 0.05), "plastic", "#3f6fd0", { matrix: M(w / 4, 0, 0) })];
    for (const [text, x] of [["N", -w / 4], ["S", w / 4]]) { const made = textPlane(env, text, w * 0.3, h * 0.7, { color: "#ffffff", weight: 700 }); if (made) pieces.push(piece(made.geometry, "decal", "#ffffff", { map: made.map, decal: true, matrix: M(x, 0, d / 2 + h * 0.01) })); }
    return { pieces };
  };

  // A small motor: a drawn can with the front bearing's boss, a moulded rear
  // cap with two terminals; inside, two magnets round a wound rotor.
  kits.motor = (p, env) => {
    const r = num(p.radius, from(real(env, 1, 18), [p.length, 1 / 2.6])); const len = num(p.length, r * 2.6); const shaft = num(p.shaft, len * 0.45);
    const L = (k) => len * k; const w = r * 0.06; const front = L(0.5) - Math.min(L(0.06), r * 0.12); const boss = Math.min(L(0.06), r * 0.12);
    const can = G.lathe(G.fillet([[r * 0.26, front], [r, front, r * 0.09], [r, L(-0.4)], [r - w, L(-0.4)], [r - w, front - w], [r * 0.26, front - w], [r * 0.26, front]], 0, { closed: false }), { sides: 64, axis: "x" });
    const color = p.color || C.darkSteel;
    const coil = G.lathe(G.fillet([[r * 0.16, 0], [r * 0.5, 0, r * 0.1], [r * 0.56, L(0.1), r * 0.12], [r * 0.2, L(0.1), r * 0.05], [r * 0.16, 0]], 0, { closed: false }), { sides: 40, axis: "x" });
    return axial({ pieces: [
      piece(can, "metal", color),
      piece(G.lathe(G.fillet([[r * 0.15, front - w * 1.5], [r * 0.3, front - w * 1.5], [r * 0.3, front + boss, r * 0.04], [r * 0.15, front + boss], [r * 0.15, front - w * 1.5]], 0, { closed: false }), { sides: 40, axis: "x" }), "metal", C.alu),
      piece(G.cylinder(r * 0.08, r * 0.03, "x", 24), "matte", "#24262a", { noShadow: true, instances: [90, 270].map((a) => M(front + r * 0.005, Math.cos(a * DEG) * r * 0.62, Math.sin(a * DEG) * r * 0.62)) }),
      piece(G.lathe(G.fillet([[0, L(-0.47)], [r * 0.3, L(-0.47)], [r * 0.3, L(-0.45)], [r * 0.96, L(-0.45), r * 0.05], [r * 0.96, L(-0.39)], [0, L(-0.39)]], 0, { closed: false }), { sides: 56, axis: "x" }), "plastic", "#2a2c30"),
      piece(G.box(L(0.09), r * 0.2, r * 0.05), "metal", C.gold, { instances: [M(L(-0.455), 0, r * 0.62), M(L(-0.455), 0, -r * 0.62)] }),
      piece(G.pipe(r * 0.92, r * 0.74, L(0.66), "x", 28, 130, -65), "matte", "#b5524b", { matrix: M(L(0.03), 0, 0, 0, 0, 0), noShadow: true }),
      piece(G.pipe(r * 0.92, r * 0.74, L(0.66), "x", 28, 130, 115), "matte", "#4a66a8", { matrix: M(L(0.03), 0, 0), noShadow: true }),
      piece(G.lathe([[0, L(-0.2)], ...Array.from({ length: 9 }, (_, i) => { const x = L(-0.2) + (L(0.46) * i) / 9; const s = L(0.46) / 9; return [[r * 0.66, x], [r * 0.66, x + s * 0.8], [r * 0.62, x + s * 0.8], [r * 0.62, x + s]]; }).flat(), [0, L(0.26)]], { sides: 40, axis: "x" }), "metal", "#9aa2ac", { noShadow: true }),
      piece(coil, "copper", C.copper, { noShadow: true, instances: [M(L(0.25), 0, 0), M(L(-0.19), 0, 0, 0, 180, 0)] }),
      piece(G.cylinder(r * 0.24, L(0.08), "x", 32), "copper", C.copper, { matrix: M(L(-0.335), 0, 0), noShadow: true }),
      piece(G.lathe(G.fillet([[0, L(-0.44)], [r * 0.13, L(-0.44)], [r * 0.13, L(0.5) + shaft, r * 0.03], [0, L(0.5) + shaft]], 0, { closed: false, steps: 2 }), { sides: 28, axis: "x" }), "chrome", C.white, { name: "shaft" }),
    ], nodes: { shaft: { matrix: M() } } }, G.axisMatrix(p.axis || "x", "x"));
  };

  // ================================================================ mechanical
  kits.shaft = (p) => {
    const radius = num(p.radius, from(0.1, [p.length, 0.05])); const length = num(p.length, from(2, [p.radius, 20]));
    // Turned bar: chamfered ends with the lathe's centre hole in each.
    const end = (r, t, way) => [[0, t - way * r * 0.2], [r * 0.2, t], [r * 0.9, t], [r, t - way * r * 0.1]];
    let profile;
    if (Array.isArray(p.steps) && p.steps.length) {
      const steps = p.steps.map((step) => [Math.abs(num(step[0], 0)), Math.max(1e-4, num(step[1], radius))]).filter((step) => step[0] > 0);
      let t = -steps.reduce((sum, step) => sum + step[0], 0) / 2;
      profile = steps.length ? end(steps[0][1], t, -1) : [];
      steps.forEach(([len, r], i) => { if (i) profile.push([r, t]); t += len; profile.push(...(i === steps.length - 1 ? end(r, t, 1).reverse() : [[r, t]])); });
    } else profile = [...end(radius, -length / 2, -1), ...end(radius, length / 2, 1).reverse()];
    return { pieces: [piece(G.lathe(profile, { sides: 48, axis: p.axis || "y" }), "metal", p.color || C.steel)] };
  };

  // A deep-groove ball bearing: two races with the groove the balls run in,
  // and a cage that keeps the balls apart.
  kits.bearing = (p) => {
    const outer = num(p.outer, from(1, [p.inner, 2], [p.width, 2.22])); const inner = Math.min(outer * 0.9, num(p.inner, outer * 0.5)); const width = num(p.width, (outer - inner) * 0.9);
    const gap = outer - inner; const mid = (outer + inner) / 2; const ball = Math.min(gap * 0.3, width * 0.42);
    const balls = clamp(Math.min(Math.round(num(p.balls, 9)), Math.floor((Math.PI * 2) / (2 * Math.asin(Math.min(1, (ball * 1.06) / mid))))), 3, 40);
    const groove = (side, shoulder) => { // the arc of the race, from below to above
      const run = ball * 1.04; const half = Math.acos(clamp(Math.abs(shoulder - mid) / run, -1, 1)) / DEG;
      return G.arcPoints(mid, 0, run, side > 0 ? -half : 180 + half, side > 0 ? half : 180 - half, 10);
    };
    const c = gap * 0.04; const [so, si] = [mid + ball * 0.62, mid - ball * 0.62]; const y = width / 2;
    const pieces = [
      piece(G.merge([
        G.lathe([[outer - c, -y], [outer, -y + c], [outer, y - c], [outer - c, y], [so + c, y], [so, y - c], ...groove(1, so).reverse(), [so, -y + c], [so + c, -y], [outer - c, -y]], { sides: 72 }),
        G.lathe([[inner + c, -y], [inner, -y + c], [inner, y - c], [inner + c, y], [si - c, y], [si, y - c], ...groove(-1, si).reverse(), [si, -y + c], [si - c, -y], [inner + c, -y]], { sides: 72 }),
      ]), "metal", p.color || C.steel),
      piece(new THREE.SphereGeometry(ball, 24, 16), "chrome", C.white, { instances: G.radialMatrices(balls, "y").map((m) => m.multiply(M(mid, 0, 0))) }),
    ];
    // The cage: a bridge between each pair of balls.
    const open = (2 * Math.asin(Math.min(1, (ball * 1.02) / (2 * mid))) * 2) / DEG; const bridge = 360 / balls - open;
    if (bridge > 1.5) pieces.push(piece(G.pipe(mid + ball * 0.3, mid - ball * 0.3, ball * 1.1, "y", 6, bridge, 90 + open / 2), "metal", "#d0a655", { instances: G.radialMatrices(balls, "y") }));
    return axial({ pieces }, G.axisMatrix(p.axis || "y", "y"));
  };

  // The wall of a round skirt with a round hole through it at the front and at
  // the back (a pin bore): outer and inner skin and the bore between them.
  // Its columns line up with a lathe of as many sides, so the two close up.
  function boredSkirt(outer, inner, bottom, top, innerTop, hole, at, sides = 72) {
    const step = (Math.PI * 2) / sides; const n = Math.max(2, Math.ceil((Math.asin(Math.min(0.95, hole / inner)) * 1.35) / step)); // columns on each side of the hole
    const rise = (m) => Math.min((m - at) * 0.96, (at - bottom) * 0.96, hole * 1.3);
    const skin = (R, t1, out) => {
      const positions = []; const normals = []; const index = []; const up = rise(Math.min(top, innerTop)); const rows = 4;
      const put = (a, y) => { const [sn, cs] = [Math.sin(a), Math.cos(a)]; positions.push(R * sn, y, R * cs); normals.push(out * sn, 0, out * cs); return positions.length / 3 - 1; };
      const quad = (a, b, c, d) => { if (out > 0) index.push(a, b, d, a, d, c); else index.push(a, d, b, a, c, d); };
      const levels = [bottom, ...Array.from({ length: rows + 1 }, (_, i) => at - up + (2 * up * i) / rows), t1];
      for (let s = 0; s < sides; s += 1) {
        const inPatch = (s + n) % (sides / 2) < 2 * n;
        for (let r = 0; r < levels.length - 1; r += 1) {
          if (inPatch && r > 0 && r < levels.length - 2) continue;
          const [a, b] = [put(s * step, levels[r]), put((s + 1) * step, levels[r])]; const [c, d] = [put(s * step, levels[r + 1]), put((s + 1) * step, levels[r + 1])];
          quad(a, b, c, d);
        }
      }
      const rims = [];
      for (const turn of [0, Math.PI]) {
        const edge = []; // counter-clockwise seen from outside
        for (let k = -n; k < n; k += 1) edge.push([k * step, at - up]);
        for (let k = 0; k < rows; k += 1) edge.push([n * step, at - up + (2 * up * k) / rows]);
        for (let k = n; k > -n; k -= 1) edge.push([k * step, at + up]);
        for (let k = rows; k > 0; k -= 1) edge.push([-n * step, at - up + (2 * up * k) / rows]);
        const ring = edge.map(([a, y]) => { const q = Math.atan2(y - at, R * Math.sin(a)); return [Math.asin((hole * Math.cos(q)) / R), at + hole * Math.sin(q), q]; });
        edge.forEach(([a, y], i) => { const j = (i + 1) % edge.length; quad(put(turn + a, y), put(turn + edge[j][0], edge[j][1]), put(turn + ring[i][0], ring[i][1]), put(turn + ring[j][0], ring[j][1])); });
        rims.push(ring.map(([a, y, q]) => [R * Math.sin(turn + a), y, R * Math.cos(turn + a), q, turn]));
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3)); geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3)); geometry.setIndex(index);
      return { geometry, rims };
    };
    const a = skin(outer, top, 1); const b = skin(inner, innerTop, -1);
    const bores = a.rims.map((rim, k) => {
      const positions = []; const normals = []; const index = []; const other = b.rims[k]; const m = rim.length;
      rim.forEach((v, i) => { for (const w of [v, other[i]]) { const side = Math.cos(w[4]); positions.push(w[0], w[1], w[2]); normals.push(-Math.cos(w[3]) * side, -Math.sin(w[3]), 0); } });
      for (let i = 0; i < m; i += 1) { const [p0, q0, p1, q1] = [i * 2, i * 2 + 1, ((i + 1) % m) * 2, ((i + 1) % m) * 2 + 1]; index.push(p0, p1, q1, p0, q1, q0); }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3)); geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3)); geometry.setIndex(index);
      return geometry;
    });
    return [a.geometry, b.geometry, ...bores];
  }

  // A piston: a dished crown, rings sprung into their grooves, and a hollow
  // skirt with the pin through its two bosses.
  kits.piston = (p, env) => {
    const r = num(p.radius, from(real(env, 0.5, 43), [p.height, 1 / 1.5])); const h = num(p.height, r * 1.5); const top = h / 2;
    const rings = clamp(Math.round(num(p.rings, 3)), 0, 5); const tall = h * 0.022;
    const outline = []; const grooves = [];
    for (let i = rings - 1; i >= 0; i -= 1) { const y = top - h * (0.1 + i * 0.1); outline.push([r, y - tall], [r * 0.92, y - tall], [r * 0.92, y + tall], [r, y + tall]); grooves.push(M(0, y, 0)); }
    const low = rings ? outline[0][1] : top - r * 0.2;
    const skirtTop = low - h * 0.02; const under = h * 0.1; const inner = r * 0.84; const yPin = -h * 0.15;
    const pin = Math.min(r * 0.2, (Math.min(skirtTop, under) - yPin) * 0.8, (yPin + top) * 0.7);
    const body = G.merge([
      G.lathe([[r, skirtTop], ...outline, [r, top - r * 0.04], [r * 0.96, top], [r * 0.74, top], [r * 0.715, top - r * 0.014], [0, top - r * 0.014]], { sides: 72, open: true }),
      G.lathe([[0, under], [inner, under]], { sides: 72, open: true }),
      G.lathe([[inner, -top + r * 0.03], [inner, -top], [r * 0.97, -top], [r, -top + r * 0.03]], { sides: 72, open: true }),
      ...boredSkirt(r, inner, -top + r * 0.03, skirtTop, under, pin, yPin),
    ]);
    const bosses = [1, -1].map((side) => ({ geometry: G.lathe([[pin, r * 0.42], [pin * 1.7, r * 0.42], [pin * 1.7, r * 0.8], [pin, r * 0.8], [pin, r * 0.42]], { sides: 36, axis: "z" }), matrix: M(0, yPin, 0, side > 0 ? 0 : 180, 0, 0) }));
    const pieces = [piece(G.merge([body, ...bosses]), "metal", p.color || C.alu)];
    if (grooves.length) pieces.push(piece(G.lathe([[r * 0.935, -tall * 0.8], [r, -tall * 0.8], [r, tall * 0.8], [r * 0.935, tall * 0.8], [r * 0.935, -tall * 0.8]], { sides: 72 }), "metal", "#5b6068", { instances: grooves }));
    pieces.push(piece(G.lathe([[pin * 0.5, -r * 0.95], [pin * 0.9, -r * 0.95], [pin * 0.985, -r * 0.93], [pin * 0.985, r * 0.93], [pin * 0.9, r * 0.95], [pin * 0.5, r * 0.95], [pin * 0.5, -r * 0.95]], { sides: 36, axis: "z" }), "chrome", C.white, { matrix: M(0, yPin, 0) }));
    return axial({ pieces }, G.axisMatrix(p.axis || "y", "y"));
  };

  // A crankshaft: main journals on the axis, and per throw two webs, each
  // reaching up to the crank pin and down to its counterweight; the pins are
  // offset by "throw" (one per cylinder).
  // Built along x; "angle" (degrees) turns the first pin from straight up.
  const THROWS = { 3: [0, 240, 120], 5: [0, 144, 216, 288, 72], 6: [0, 120, 240, 240, 120, 0] };
  kits.crank = (p, env) => {
    // Proportions follow the throw (half the stroke): a "radius" given as
    // the whole crank's size still makes slim journals.
    const throwR = num(p.throw, num(p.radius, real(env, 0.12, 17)) * 2.6);
    const r = Math.min(num(p.radius, throwR * 0.38), throwR * 0.5);
    const throws = clamp(Math.round(num(p.throws, 1)), 1, 8);
    const pitch = num(p.length, throws * r * 5.2) / throws;
    const web = Math.max(Math.min(r * 0.35, pitch * 0.2), pitch * 0.16);
    const total = pitch * throws; const start = -total / 2;
    const lobe = r * 1.12; const heavy = throwR * 1.12; const waist = Math.min(heavy * 0.62, r * 1.45);
    const outline = G.fillet([...G.arcPoints(0, 0, heavy, 205, 335, 20).map((q, i, all) => (i === 0 || i === all.length - 1 ? [...q, heavy * 0.14] : q)), [waist, throwR * 0.1, r], ...G.arcPoints(0, throwR, lobe, -8, 188, 18), [-waist, throwR * 0.1, r]], 0, { steps: 5 });
    const webs = []; const pins = []; const middles = [];
    for (let i = 0; i < throws; i += 1) {
      const turn = THROWS[throws] ? THROWS[throws][i] : throws > 1 ? [0, 180, 180, 0, 90, 270, 270, 90][i % 8] : 0; const a = num(p.angle, 0) + turn;
      const x0 = start + i * pitch;
      for (const side of [0.3, 0.7]) webs.push(M(x0 + pitch * side, 0, 0, a, 0, 0));
      pins.push(M(x0 + pitch * 0.5, Math.cos(a * DEG) * throwR, Math.sin(a * DEG) * throwR));
      if (i) middles.push(M(x0, 0, 0));
    }
    const reach = pitch * 0.3 - web * 0.502; // a journal ends against its web
    const half = G.lathe(G.fillet([[0, 0], [r, 0], [r, reach, r * 0.08], [r * 0.2, reach], [0, reach - r * 0.2]], 0, { closed: false, steps: 2 }), { sides: 40, axis: "x" });
    const pieces = [
      piece(half, "metal", p.color || C.steel, { instances: [M(-start - reach, 0, 0), M(start + reach, 0, 0, 0, 180, 0)] }),
      piece(G.prism(outline, { depth: web, bevel: Math.min(web, r) * 0.12, axis: "x" }), "metal", p.color || C.darkSteel, { instances: webs }),
      piece(G.cylinder(r * 0.9, pitch * 0.4 - web * 1.004, "x", 40), "chrome", C.white, { instances: pins }),
    ];
    if (middles.length) pieces.push(piece(G.cylinder(r, reach * 2, "x", 40), "metal", p.color || C.steel, { instances: middles }));
    const anchors = {};
    pins.forEach((m, i) => { const v = new THREE.Vector3().setFromMatrixPosition(m); anchors[`pin${i + 1}`] = { at: [v.x, v.y, v.z] }; });
    return axial({ pieces, anchors }, G.axisMatrix(p.axis || "x", "x"));
  };

  // A camshaft: a shaft with egg-shaped lobes (one per valve), lift "lift":
  // each a round heel and a smaller round nose joined by straight flanks.
  kits.cam = (p, env) => {
    const lobes = clamp(Math.round(num(p.lobes, 2)), 1, 16);
    // (known only by its lift, it stays a slim, short shaft: what is round it
    // was laid out for that)
    const bare = !(num(p.radius, 0) > 0) && num(p.lift, 0) > 0; const r = num(p.radius, from(real(env, 0.08, 12), [p.lift, 0.5], [p.length, 1 / (lobes * 4)]));
    const length = num(p.length, lobes * r * (bare ? 2.6 : 4));
    const lift = num(p.lift, r * 0.9); const heel = r * 1.4; const nose = heel * 0.48; const out = heel + lift - nose;
    const turn = Math.acos(clamp((heel - nose) / Math.max(1e-9, out), -1, 1)) / DEG;
    const outline = out > heel - nose + 1e-9 ? [...G.arcPoints(out, 0, nose, -turn, turn, 14), ...G.arcPoints(0, 0, heel, turn, 360 - turn, 36)] : G.circle(heel, 48);
    const pitch = length / lobes; const thick = Math.min(r * 1.6, pitch * 0.5);
    const instances = [];
    for (let i = 0; i < lobes; i += 1) instances.push(M(-length / 2 + (i + 0.5) * pitch, 0, 0, (i * 137 + num(p.angle, 0)) % 360, 0, 0));
    const pieces = [
      piece(G.lathe(G.fillet([[0, -length / 2], [r, -length / 2, r * 0.1], [r, length / 2, r * 0.1], [0, length / 2]], 0, { closed: false, steps: 2 }), { sides: 44, axis: "x" }), "metal", p.color || C.steel),
      piece(G.prism(outline, { depth: thick, bevel: Math.min(r * 0.08, thick * 0.1), axis: "x", holes: [G.circle(r * 1.016, 44)] }), "metal", p.color || C.darkSteel, { instances }),
    ];
    // Bearing journals between the lobes.
    const bands = []; for (let i = 1; i < lobes; i += 1) bands.push(M(-length / 2 + i * pitch, 0, 0));
    if (bands.length && pitch - thick > r * 0.5) pieces.push(piece(G.prism(G.circle(r * 1.16, 44), { depth: (pitch - thick) * 0.5, bevel: r * 0.05, axis: "x", holes: [G.circle(r * 1.016, 44)] }), "metal", p.color || C.alu, { instances: bands }));
    return axial({ pieces }, G.axisMatrix(p.axis || "x", "x"));
  };

  // A spark plug: terminal, ribbed insulator, hexagon, thread, and at the tip
  // the gap between the centre electrode and the bent one (pointing down -y,
  // or along "axis").
  kits.sparkplug = (p, env) => {
    const h = num(p.length, num(p.height, from(real(env, 0.6, 80), [p.radius, 1 / 0.09])));
    const r = num(p.radius, h * 0.09); const y = (k) => h * k;
    const ribs = []; for (let i = 0; i <= 40; i += 1) { const k = i / 40; ribs.push([r * (0.8 - 0.1 * k + 0.07 * Math.cos(k * 5 * Math.PI * 2 + Math.PI)), y(0.15 + 0.18 * k)]); }
    const insulator = [[0, y(-0.42)], [r * 0.26, y(-0.42)], [r * 0.34, y(-0.4)], [r * 0.5, y(-0.2)], [r * 0.6, y(-0.16)], [r * 0.6, y(0)], [r * 0.86, y(0.03)], [r * 0.86, y(0.14)], ...ribs, [r * 0.56, y(0.37)], [r * 0.5, y(0.385)], [0, y(0.385)]];
    return axial({ pieces: [
      piece(G.lathe([[0, y(0.36)], [r * 0.26, y(0.36)], [r * 0.26, y(0.4)], [r * 0.42, y(0.405)], [r * 0.42, y(0.435)], [r * 0.3, y(0.445)], [r * 0.3, y(0.46)], [r * 0.42, y(0.468)], [r * 0.42, y(0.488)], [r * 0.34, y(0.5)], [0, y(0.5)]], { sides: 32 }), "metal", C.steel),
      piece(G.lathe(insulator, { sides: 48, crease: 50 }), "ceramic", "#f2f0ea"),
      piece(G.lathe([[r * 0.9, y(-0.02)], [r * 1.02, y(-0.02)], [r * 1.02, y(0.028)], [r * 0.94, y(0.045)], [r * 0.88, y(0.045)], [r * 0.9, y(-0.02)]], { sides: 48 }), "metal", C.alu),
      piece(G.hexPrism(r * 1.25, y(0.12), "y", { bevel: r * 0.1 }), "metal", C.alu, { matrix: M(0, y(-0.08), 0) }),
      piece(G.lathe([[r * 0.66, y(-0.4)], [r * 0.7, y(-0.4)], ...thread(r * 0.8, r * 0.7, y(-0.395), y(-0.175), y(0.02)), [r * 0.98, y(-0.172)], [r * 0.98, y(-0.15)], [r * 0.82, y(-0.14)], [r * 0.82, y(-0.13)], [r * 0.6, y(-0.13)], [r * 0.6, y(-0.19)], [r * 0.66, y(-0.21)], [r * 0.66, y(-0.4)]], { sides: 40 }), "metal", C.steel),
      piece(G.cylinder(r * 0.14, y(0.86), "y", 20), "metal", "#d9dde2", { matrix: M(0, y(-0.012), 0) }),
      piece(G.band([[r * 0.68, y(-0.385), 0], [r * 0.68, y(-0.445), 0], [r * 0.5, y(-0.471), 0], [r * 0.2, y(-0.4725), 0], [-r * 0.16, y(-0.4725), 0]], { width: r * 0.36, thickness: y(0.014), segments: 24, edge: 3 }), "metal", C.tin),
    ] }, G.axisMatrix(p.axis || "y", "y"));
  };

  // A bladed disc: fan, compressor or turbine stage, propeller, lift fan.
  kits.rotor = (p, env) => {
    const blades = clamp(Math.round(num(p.blades, 14)), 2, 80); const few = blades <= 4;
    const radius = num(p.radius, from(1, [p.hub, few ? 1 / 0.14 : 1 / 0.34]));
    const hub = clamp(num(p.hub, radius * (few ? 0.14 : 0.34)), radius * 0.04, radius * 0.92); const room = (2 * Math.PI * hub) / blades;
    const length = num(p.length, few ? hub * 1.6 : Math.min(radius * 0.36, room * 2.6 + radius * 0.06));
    const chord = num(p.chord, few ? radius * 0.2 : Math.min(length * 1.05, room * 1.7));
    const pitch = num(p.pitch, few ? 55 : 38);
    const twist = num(p.twist, (few ? -30 : -16) * (pitch < 0 ? -1 : 1));
    // A propeller's blade is slim at the root, widest at a third and runs out
    // to a narrow round tip; a fan's fills its ring: wider where the ring is.
    const wide = clamp(1.5 - (hub / radius) * 1.25, 0.85, 1.3);
    const plan = few ? (s) => (s < 0.28 ? 0.5 + 0.5 * Math.sin((s / 0.28) * Math.PI / 2) ** 1.4 : 1 - 0.6 * ((s - 0.28) / 0.72) ** 1.15) : (s) => 1 + (wide - 1) * s;
    const many = blades > 40; const bow = pitch < 0 ? -1 : 1;
    const geometry = G.blade({ hub, radius, chord, plan, pitch, twist, camber: (few ? 0.03 : 0.07) * bow, thickness: num(p.thickness, few ? 0.13 : 0.09), sections: few ? 14 : many ? 4 : 6, points: many ? 6 : 8, round: few ? 0.07 : 0.035 });
    const l = length / 2; const e = Math.min(hub * 0.05, length * 0.08); const dip = Math.min(length * 0.16, hub * 0.2);
    // The disc: a rim the blades stand on, a thinner web, a boss on the shaft.
    const flat = [[0, l], [hub - e, l], [hub, l - e]]; const dished = [[0, l], [hub * 0.3, l], [hub * 0.34, l - dip], [hub * 0.74, l - dip], [hub * 0.8, l], [hub - e, l], [hub, l - e]];
    const back = p.spinner === -1 || p.spinner === "-" || p.spinner === "back";
    const faceOf = (side) => (few || hub / radius < 0.16 || (p.spinner && side === (back ? -1 : 1)) ? flat : dished);
    const color = p.color || "#cfd5dd"; const hubColor = p.color ? shade(env, p.color, -0.22) : "#a3abb5";
    const pieces = [
      piece(geometry, "metal", color, { instances: G.radialMatrices(blades, "x") }),
      piece(G.lathe([...faceOf(-1).map(([a, b]) => [a, -b]), ...faceOf(1).slice().reverse()], { sides: 56, axis: "x" }), "metal", hubColor),
    ];
    if (p.spinner) {
      // A nose cone; it points along +axis, or the other way for -1 / "back".
      const sl = hub * 1.5; const profile = [];
      for (let i = 0; i <= 16; i += 1) { const a = (i / 16) * Math.PI / 2; profile.push([hub * 0.975 * Math.cos(a), sl * Math.sin(a)]); }
      pieces.push(piece(G.lathe([[0, 0], ...profile], { sides: 56, axis: "x" }), "metal", p.color ? shade(env, p.color, -0.12) : "#b4bbc5", { matrix: back ? M(-l - hub * 0.002, 0, 0, 0, 180, 0) : M(l + hub * 0.002, 0, 0) }));
    }
    if (p.ring) { const rw = Math.max(length, chord) * 0.45; pieces.push(piece(G.lathe(G.fillet([[radius * 1.004, -rw], [radius * 1.045, -rw], [radius * 1.045, rw], [radius * 1.004, rw], [radius * 1.004, -rw]].map((q, i) => (i === 0 || i === 4 ? q : [...q, radius * 0.012])), 0, { closed: false, steps: 3 }), { sides: 80, axis: "x" }), "metal", hubColor)); }
    return axial({ pieces }, G.axisMatrix(p.axis || "y", "x"));
  };

  // A casing: an outline of [position along the axis, radius] with a wall.
  // arc < 360 leaves a wedge open toward the viewer (a cutaway).
  kits.shell = (p) => {
    // Along x by default, like a rotor: a casing, duct or nozzle lies along
    // the flow through it, so rotors placed at [x,0,0] sit inside it.
    const axis = p.axis || "x";
    let profile = Array.isArray(p.profile) && p.profile.length >= 2 ? p.profile.map((q) => [num(q[0], 0), Math.abs(num(q[1], 1))]) : null;
    if (!profile) { const r = num(p.radius, from(1, [p.length, 1 / 3])); const len = num(p.length, r * 3); profile = [[-len / 2, r], [len / 2, r]]; }
    profile.sort((a, b) => a[0] - b[0]);
    const maxR = Math.max(...profile.map((q) => q[1]));
    const thickness = clamp(num(p.thickness, maxR * 0.05), maxR * 0.004, maxR * 0.9);
    const arc = clamp(num(p.arc, 360), 20, 360);
    const centre = axis === "x" ? -45 : axis === "z" ? 135 : 45;
    const start = p.start != null ? num(p.start, 0) : centre + (360 - arc) / 2;
    return { pieces: [piece(G.shell(profile, { thickness, arc, start, axis, sides: 72 }), "metal", p.color || "#b3bbc6")] };
  };

  // A wheel: a hollow tyre with its tread grooves on a rim with flanges,
  // spokes (0 = a solid disc) and the hub with its nuts.
  kits.wheel = (p, env) => {
    const r = num(p.radius, from(real(env, 1, 310), [p.width, 2], [p.hub, 1 / 0.6])); const w = num(p.width, r * 0.5); const hub = Math.min(r * 0.92, num(p.hub, r * 0.6));
    const spokes = clamp(Math.round(num(p.spokes, 5)), 0, 24); const S = r - hub; const deep = Math.min(S * 0.14, r * 0.035); const wall = Math.min(S * 0.24, w * 0.12);
    const half = [];
    for (const g of [0, 0.15, 0.28]) { const q = w * 0.018; if (g) half.push([r, (g * w) - q], [r - deep, (g * w) - q]); if (g === 0) half.push([r - deep, 0]); half.push([r - deep, g * w + q], [r, g * w + q]); }
    const outside = [...half, [r, w * 0.37, S * 0.12], [hub + S * 0.62, w * 0.5, S * 0.3], [hub + S * 0.2, w * 0.47, S * 0.2], [hub, w * 0.4]];
    const inside = [[hub, w * 0.4 - wall], [hub + S * 0.4, w * 0.5 - wall, S * 0.2], [r - Math.max(deep * 1.8, S * 0.28), w * 0.33, S * 0.15], [r - Math.max(deep * 1.8, S * 0.28), 0]];
    const flip = (line) => line.slice().reverse().map(([a, b, q]) => (q != null ? [a, -b, q] : [a, -b]));
    const tyre = [...flip(outside).slice(0, -1), ...outside, ...inside, ...flip(inside).slice(1)]; tyre.push(tyre[0]);
    const t = hub * 0.045; const rim = [[hub * 1.05, w * 0.43], [hub * 1.05, w * 0.405], [hub * 0.985, w * 0.39], [hub * 0.97, w * 0.22], [hub * 0.9, w * 0.14]]; const rimIn = [[hub * 0.9 - t, w * 0.14 + t * 0.4], [hub * 0.97 - t, w * 0.22 + t * 0.4], [hub * 0.985 - t, w * 0.39], [hub * 1.0, w * 0.43]];
    const rimLine = [...flip(rim).reverse(), ...rim.slice().reverse(), ...rimIn.slice().reverse(), ...flip(rimIn).reverse()]; rimLine.push(rimLine[0]);
    const metal = C.alu; const boss = hub * (spokes ? 0.24 : 0.3);
    const pieces = [
      piece(G.lathe(G.fillet(tyre, 0, { closed: false, steps: 5 }), { sides: 80 }), "rubber", p.color || C.rubber),
      piece(G.lathe(rimLine, { sides: 72, crease: 50 }), "metal", metal),
      piece(G.lathe(G.fillet([[0, -w * 0.2], [boss * 0.5, -w * 0.2, boss * 0.1], [boss * 0.5, -w * 0.15], [boss, -w * 0.15, boss * 0.12], [boss, w * 0.15, boss * 0.12], [boss * 0.5, w * 0.15], [boss * 0.5, w * 0.2, boss * 0.1], [0, w * 0.2]], 0, { closed: false, steps: 3 }), { sides: 48 }), "metal", shade(env, metal, -0.12)),
      piece(G.hexPrism(boss * 0.12, w * 0.04, "y", { bevel: boss * 0.02 }), "metal", C.darkSteel, { instances: [1, -1].flatMap((side) => G.radialMatrices(5, "y").map((m) => m.multiply(M(boss * 0.74, side * w * 0.171, 0)))) }),
    ];
    if (spokes) {
      // Spokes flare where they meet the hub and the rim.
      const [a, b] = [boss * 0.9, hub * 0.9 - t * 0.5]; const foot = Math.min(boss * 0.62, (Math.PI * boss) / spokes); const slim = Math.min(hub * 0.1, foot * 0.8); const flare = Math.min(hub * 0.19, (Math.PI * hub * 0.8) / spokes);
      const edge = [[a, foot], [a + (b - a) * 0.28, slim * 1.05], [a + (b - a) * 0.68, slim], [b, flare]]; const curve = G.smoothRows(edge.map((q) => q[0]), [edge.map((q) => q[1])], 4);
      pieces.push(piece(G.prism([...curve.map(([x, y]) => [x, -y]), ...curve.slice().reverse()], { depth: w * 0.22, bevel: Math.min(w * 0.03, slim * 0.3), axis: "y" }), "metal", metal, { instances: G.radialMatrices(spokes, "y") }));
    } else pieces.push(piece(G.lathe(G.fillet([[0, -w * 0.06], [hub * 0.45, -w * 0.06, hub * 0.1], [hub * 0.7, -w * 0.12, hub * 0.1], [hub * 0.9 - t * 0.5, -w * 0.12], [hub * 0.9 - t * 0.5, -w * 0.04], [hub * 0.7, -w * 0.04, hub * 0.1], [hub * 0.45, w * 0.06, hub * 0.1], [0, w * 0.06]], 0, { closed: false }), { sides: 64 }), "metal", metal));
    return axial({ pieces }, G.axisMatrix(p.axis || "z", "y"));
  };

  // ================================================================ vehicles and aircraft
  // "wall": a hollow shell of that thickness (a hull, a casing): cut open, it
  // shows a thin hatched rim and the inner wall instead of a solid slab.
  kits.loft = (p, env = {}) => {
    const stations = Array.isArray(p.stations) && p.stations.length >= 2 ? p.stations.filter((s) => Array.isArray(s)) : [[-2, 0, 0], [-1, 1, 1], [1, 1, 1], [2, 0.4, 0.4]];
    const opts = { power: num(p.power, 2.4), axis: p.axis || "x", chine: clamp(num(p.chine, 0), 0, 1), flat: clamp(num(p.flat, 0), 0, 1) };
    const color = p.color || "#aeb5bd";
    const pieces = [piece(G.loft(stations, opts), p.material || "plastic", color)];
    const wall = num(p.wall, 0);
    if (wall > 0) {
      const xs = stations.map((s) => Number(s[0]) || 0);
      const x0 = Math.min(...xs) + wall * 1.5; const x1 = Math.max(...xs) - wall * 1.5;
      const inner = stations.map((s) => [clamp(Number(s[0]) || 0, x0, x1), Math.max(1e-3, (Number(s[1]) || 0) - wall * 2), Math.max(1e-3, (Number(s[2] ?? s[1]) || 0) - wall * 2), Number(s[3]) || 0, Number(s[4]) || 0]);
      // The inner skin a shade lighter ("inside" sets it), so a dark hull opened
      // up reads as a lit hold with the machinery standing out against it.
      let inside = p.inside;
      if (!inside) { try { inside = `#${new THREE.Color(env.css ? env.css(color) : color).lerp(new THREE.Color("#ffffff"), 0.42).getHexString()}`; } catch { inside = "#8d8f94"; } }
      if (x1 > x0) pieces.push(piece(inward(G.loft(inner, opts)), "matte", inside));
    }
    return { pieces };
  };
  // Faces turned inside out (the inner skin of a shell).
  function inward(geometry) {
    if (!geometry.index) return geometry;
    const index = geometry.index.array;
    for (let i = 0; i < index.length; i += 3) { const b = index[i + 1]; index[i + 1] = index[i + 2]; index[i + 2] = b; }
    geometry.index.needsUpdate = true;
    const normal = geometry.getAttribute("normal");
    if (normal) { for (let i = 0; i < normal.array.length; i += 1) normal.array[i] = -normal.array[i]; normal.needsUpdate = true; }
    return geometry;
  }

  // An aircraft body from its overall size: a pointed nose (toward -x), a
  // blended mid body, a tapered tail; optional side chines, intakes beside
  // the cockpit and a glass canopy. Any aircraft, missile or airship.
  kits.fuselage = (p, env) => {
    const L = num(p.length, 10); const W = num(p.width, L * 0.14); const H = num(p.height, L * 0.12);
    const nose = clamp(num(p.nose, 0.3), 0.05, 0.6); const tail = clamp(num(p.tail, 0.2), 0, 0.5);
    const x0 = -L / 2; const x1 = L / 2;
    const stations = [
      [x0, 0, 0, -H * 0.05], [x0 + L * nose * 0.18, W * 0.26, H * 0.24, -H * 0.04], [x0 + L * nose * 0.5, W * 0.56, H * 0.5, -H * 0.02], [x0 + L * nose, W * 0.86, H * 0.82, 0],
      [x0 + L * (nose + (1 - nose - tail) * 0.5), W, H, 0], [x1 - L * tail, W * 0.92, H * 0.86, 0], [x1, W * (tail > 0.01 ? 0.5 : 0.85), H * (tail > 0.01 ? 0.5 : 0.8), H * 0.04],
    ];
    const color = p.color || "#8b939e";
    const rows = G.smoothRows(stations.map((q) => q[0]), [1, 2, 3].map((k) => stations.map((q) => q[k] || 0)), 6);
    // The body's width, height and middle at x (read off the same smooth lines).
    const bodyAt = (x) => { let i = 0; while (i < rows.length - 2 && rows[i + 1][0] < x) i += 1; const f = clamp((x - rows[i][0]) / Math.max(1e-9, rows[i + 1][0] - rows[i][0]), 0, 1); return [1, 2, 3].map((k) => rows[i][k] + (rows[i + 1][k] - rows[i][k]) * f); };
    const pieces = [piece(G.loft(stations, { power: num(p.power, 2.6), axis: "x", chine: clamp(num(p.chine, 0.4), 0, 1), flat: clamp(num(p.flat, 0.25), 0, 1) }), p.material || "plastic", color)];
    if (p.canopy !== false) {
      // Tinted glass set into the spine: it follows the body's own top line.
      const cx = x0 + L * nose * 0.72; const tall = Math.min(H * 0.5, L * 0.07); const wide = Math.min(W * 0.4, tall * 1.5);
      const glass = [0, 0.08, 0.22, 0.42, 0.64, 0.84, 1].map((k, i) => { const f = [0, 0.48, 0.86, 1, 0.86, 0.48, 0][i]; const x = cx - L * 0.09 + L * 0.22 * k; const [, high, middle] = bodyAt(x); return [x, wide * Math.sqrt(f), tall * f, middle + high / 2 - tall * 0.04]; });
      pieces.push(piece(G.loft(glass, { power: 2.1, axis: "x" }), "paint", "#3f5f7a"));
      const hoop = glass.slice(2, 4).map(([x, a, b, c], i, all) => (i ? [all[0][0] + L * 0.006, all[0][1] * 1.04, all[0][2] * 1.06, all[0][3]] : [x, a * 1.04, b * 1.06, c]));
      pieces.push(piece(G.loft(hoop, { power: 2.1, axis: "x", sub: 1 }), "plastic", shade(env, color, -0.2)));
    }
    const intakes = clamp(Math.round(num(p.intakes, p.intakes === false ? 0 : 2)), 0, 2);
    if (intakes) {
      const ix = x0 + L * (nose + 0.04);
      for (const side of intakes === 2 ? [-1, 1] : [1]) {
        const z = side * W * 0.5;
        const duct = (x, k) => [x, W * 0.24 * k, H * 0.46 * k, -H * 0.03, z];
        pieces.push(piece(G.loft([duct(ix, 1), [ix + L * 0.05, W * 0.27, H * 0.5, -H * 0.035, z * 0.98], [ix + L * 0.16, W * 0.24, H * 0.46, -H * 0.05, z * 0.9], [ix + L * 0.34, W * 0.1, H * 0.3, -H * 0.06, z * 0.72]], { power: 3.4, axis: "x" }), p.material || "plastic", color));
        pieces.push(piece(G.loft([duct(ix - L * 0.0025, 0.8), duct(ix + L * 0.01, 0.8)], { power: 3.4, axis: "x" }), "matte", "#16181b", { noShadow: true }));
      }
    }
    // The open tail: a dark mouth inside the skin's edge.
    { const [a, b, c] = bodyAt(x1); pieces.push(piece(G.loft([[x1 - L * 0.01, a * 0.82, b * 0.82, c], [x1 + L * 0.0015, a * 0.82, b * 0.82, c]], { power: 2.6, axis: "x", chine: clamp(num(p.chine, 0.4), 0, 1) * 0.6 }), "matte", "#1d1f23", { noShadow: true })); }
    return { pieces, anchors: { nose: { at: [x0, 0, 0] }, tail: { at: [x1, 0, 0] }, cockpit: { at: [x0 + L * nose * 0.72, H * 0.55, 0] } } };
  };

  // A jet exhaust nozzle: a round duct on its mounting flange, and a ring of
  // curved flaps that draw in toward the exit, sealed by narrower plates
  // beneath; inside, the passage narrows to a throat and opens again, with the
  // burner's rings deep in it. Driver "vector" (0 … 1) turns it down by up to
  // 95° about its front ring (a vectoring or swivel nozzle). Exhaust leaves +x.
  kits.nozzle = (p, env) => {
    const r = num(p.radius, from(0.5, [p.length, 1 / 2.2])); const len = num(p.length, r * 2.2); const X = (k) => len * k;
    const petals = clamp(Math.round(num(p.petals, 16)), 0, 40);
    const color = p.color || "#8f969f"; const own = { name: "turn" };
    const outer = [[X(0.42), r * 0.985], [X(0.6), r * 0.965], [X(0.8), r * 0.885], [X(1), r * 0.775]];
    const passage = [[X(0.6), r * 0.6], [X(0.78), r * 0.66], [X(0.96), r * 0.725]];
    const pieces = [
      piece(G.lathe([[r * 0.95, 0], [r, 0], [r, X(0.44)], [r * 0.95, X(0.44)], [r * 0.95, 0]], { sides: 72, axis: "x" }), "metal", color, own),
      piece(G.lathe(G.fillet([[r * 0.97, X(0.36)], [r * 1.035, X(0.36), r * 0.015], [r * 1.035, X(0.43), r * 0.015], [r * 0.97, X(0.43)], [r * 0.97, X(0.36)]], 0, { closed: false, steps: 3 }), { sides: 72, axis: "x" }), "metal", shade(env, color, 0.18), own),
      // The narrowing passage down to the throat.
      piece(G.lathe([[r * 0.93, X(0.22)], [r * 0.945, X(0.22)], [r * 0.66, X(0.615)], [r * 0.6, X(0.615)], [r * 0.64, X(0.54)], [r * 0.93, X(0.22)]], { sides: 64, axis: "x", crease: 40 }), "metal", "#6b625c", own),
      // Burner rings on their struts.
      piece(G.merge([0.34, 0.62].map((k) => G.lathe([[r * (k - 0.035), X(0.25)], [r * k, X(0.22)], [r * (k + 0.035), X(0.25)], [r * (k - 0.035), X(0.25)]], { sides: 48, axis: "x" }))), "glow", "#f0a35e", { ...own, noShadow: true }),
      piece(new THREE.BoxGeometry(X(0.02), r * 0.86, r * 0.035), "metal", "#55504c", { ...own, instances: G.radialMatrices(8, "x").map((m) => m.multiply(M(X(0.215), r * 0.51, 0))) }),
      // The flange at its front.
      piece(G.lathe(G.fillet([[r * 0.96, 0], [r * 1.05, 0, r * 0.01], [r * 1.05, X(0.04), r * 0.01], [r * 0.96, X(0.04)], [r * 0.96, 0]], 0, { closed: false, steps: 2 }), { sides: 72, axis: "x" }), "metal", shade(env, color, 0.18), own),
      // Swung out, a ball joint closes the elbow (it hides inside the duct).
      piece(G.lathe([...G.arcPoints(0, 0, r * 0.94, -40, 90, 20), ...G.arcPoints(0, 0, r * 0.9, 90, -40, 20), [r * 0.94 * Math.cos(40 * DEG), -r * 0.94 * Math.sin(40 * DEG)]], { sides: 56, axis: "x" }), "metal", shade(env, color, -0.1), { name: "elbow" }),
    ];
    if (petals) {
      const pitch = 360 / petals; const turned = (offset) => G.radialMatrices(petals, "x", { phase: offset });
      const opts = { across: Math.max(2, Math.round(pitch / 5)), sub: 2 };
      pieces.push(
        piece(G.flap(outer, { half: pitch * 0.455, thickness: r * 0.03, round: 0.42, ...opts }), "metal", shade(env, color, -0.06), { ...own, instances: turned(0) }),
        piece(G.flap(outer.map(([x, R], i) => [i === 3 ? X(0.975) : x, R - r * 0.032]), { half: pitch * 0.2, thickness: r * 0.018, round: 0.3, ...opts }), "metal", shade(env, color, -0.5), { ...own, instances: turned(pitch / 2) }),
        piece(G.flap(passage, { half: pitch * 0.47, thickness: r * 0.02, round: 0.2, ...opts }), "metal", "#877a70", { ...own, instances: turned(pitch / 2) }),
        piece(G.flap(passage.map(([x, R], i) => [i === 2 ? X(0.95) : x, R + r * 0.012]), { half: pitch * 0.12, thickness: r * 0.01, round: 0, ...opts }), "metal", "#4d4540", { ...own, instances: turned(0) }),
      );
    } else {
      // No flaps: one fixed cone, inside and out.
      pieces.push(piece(G.shell(outer, { thickness: r * 0.03, sides: 72, axis: "x" }), "metal", shade(env, color, -0.06), own), piece(G.shell(passage, { thickness: r * 0.02, sides: 72, axis: "x" }), "metal", "#877a70", own));
    }
    const start = clamp(num(p.vector, 0), 0, 1);
    const apply = (value, sub) => { if (sub.turn) sub.turn.rotation.set(0, 0, -clamp(value, 0, 1) * 95 * DEG); if (sub.elbow) { const shown = value > 0.02; sub.elbow.visible = shown; sub.elbow.scale.setScalar(shown ? 1 : 1e-3); } };
    return axial({ pieces, nodes: { turn: { matrix: M(0, 0, 0, 0, 0, -start * 95) }, elbow: { matrix: start > 0.02 ? M() : M(0, 0, 0, 0, 0, 0, 1e-3) } }, drivers: { vector: { value: start, apply } }, anchors: { exit: { at: [len, 0, 0] } } }, G.axisMatrix(p.axis || "x", "x"));
  };

  kits.wing = (p, env) => {
    const dihedral = num(p.dihedral, 0);
    const span = num(p.span, from(4, [p.root, 2]));
    const root = num(p.root, span * 0.5); const mirror = p.mirror != null ? Boolean(p.mirror) : Math.abs(dihedral) < 80; const color = p.color || "#99a1ab";
    const opts = { span, root, tip: num(p.tip, root * 0.4), sweep: num(p.sweep, 25), dihedral, thickness: num(p.thickness, 0.07), twist: num(p.twist, 0), gap: num(p.gap, 0) };
    // The gaps round its moving surfaces (flap and aileron, or one rudder), on both faces.
    const line = span * 0.0032; const gaps = [];
    const draw = (a, b, top) => { const pts = []; for (let i = 0; i <= 8; i += 1) pts.push(G.wingPoint(opts, a[0] + ((b[0] - a[0]) * i) / 8, a[1] + ((b[1] - a[1]) * i) / 8, top)); gaps.push(G.tube(pts, { radius: line, sides: 5, smooth: false, segments: 8 })); };
    for (const [a, b] of mirror ? [[0.08, 0.5], [0.54, 0.92]] : [[0.08, 0.92]]) for (const top of [true, false]) { draw([a, 0.73], [b, 0.73], top); draw([a, 0.73], [a, 0.985], top); draw([b, 0.73], [b, 0.985], top); }
    const lines = G.merge(gaps);
    return { pieces: [piece(G.wing({ ...opts, mirror }), "plastic", color), piece(mirror ? G.merge([lines, G.mirrored(lines, "z")]) : lines, "matte", shade(env, color, -0.5), { noShadow: true })] };
  };

  // ================================================================ anatomy and biology
  kits.blob = (p) => {
    let balls = Array.isArray(p.balls) ? p.balls.filter((b) => Array.isArray(b) && b.length >= 3) : [];
    const sticks = Array.isArray(p.sticks) ? p.sticks.filter((s) => Array.isArray(s) && s.length >= 6) : [];
    if (!balls.length && !sticks.length) balls = [[0, 0, 0, num(p.radius, 1)]];
    const count = balls.length + sticks.length;
    const holes = Array.isArray(p.holes) ? p.holes.filter((h) => Array.isArray(h) && h.length >= 4) : [];
    const detail = clamp(Math.round(num(p.detail, p.hollow || holes.length ? 50 : count > 6 ? 48 : 44)), 16, 80);
    return { pieces: [piece(G.blob({ balls, sticks, holes, blend: num(p.blend, 0.5), hollow: Math.max(0, num(p.hollow, 0)), bumps: num(p.bumps, 0), detail, seed: num(p.seed, 7) }), "tissue", p.color || "#c9605c")] };
  };

  // A soft organ from its overall size: a smooth body that narrows to an
  // apex, extra lobes (atria, a fundus), flat ear-like flaps (auricles),
  // chambers carved inside and a septum wall left between chambers on
  // either side. Lobes, ears and chambers are [x, y, z, r] from -1 to 1
  // across the organ. Heart, stomach, kidney, bladder, liver, brain lobe…
  kits.organ = (p) => {
    const size = Array.isArray(p.size) ? p.size : [num(p.size, 1), num(p.size, 1), num(p.size, 1)];
    const w = num(size[0], 1); const h = num(size[1], w * 1.1); const d = num(size[2] ?? size[1], w * 0.85);
    const hx = w / 2; const hy = h / 2; const hz = d / 2;
    const apex = clamp(num(p.apex, 0.65), 0, 1);
    const tilt = num(p.tilt, 0) * DEG;
    const list = (value) => (Array.isArray(value) ? value.filter((item) => Array.isArray(item) && item.length >= 3) : []);
    const at = (q) => [num(q[0], 0) * hx, num(q[1], 0) * hy, num(q[2], 0) * hz];
    const rad = (q, fallback) => num(q[3], fallback) * Math.min(hx, hy, hz);
    const balls = [];
    for (const q of list(p.lobes)) { const [x, y, z] = at(q); balls.push([x, y, z, rad(q, 0.45)]); }
    for (const q of list(p.ears)) { const [x, y, z] = at(q); const r = rad(q, 0.25); balls.push([x, y, z, r, 1.25, 0.55, 0.7]); }
    const septum = p.septum === false ? 0 : num(p.septum, 0.08) * w;
    const holes = list(p.chambers).map((q) => {
      let [x, y, z] = at(q); let r = rad(q, 0.35);
      // A septum: chambers on either side of x = 0 stop short of it.
      if (septum > 0 && Math.abs(x) > septum / 2 && r > Math.abs(x) - septum / 2) r = Math.max(r * 0.4, Math.abs(x) - septum / 2);
      return [x, y, z, r];
    });
    const geometry = G.blob({ balls, eggs: [{ size: [w, h, d], apex, lean: Math.sin(tilt) * hy * 0.9 }], holes, blend: num(p.blend, 0.55), hollow: Math.max(0, num(p.wall, 0)), bumps: num(p.bumps, 0.08), detail: clamp(Math.round(num(p.detail, holes.length ? 56 : 44)), 24, 80), seed: num(p.seed, 11) });
    return { pieces: [piece(geometry, "tissue", p.color || "#b84a46")], anchors: { apex: { at: [Math.sin(tilt) * hy * 0.9, -hy * 0.96, 0] } } };
  };

  kits.vessel = (p) => {
    const path = Array.isArray(p.path) && p.path.length >= 2 ? p.path : [[0, 0, 0], [0, 1, 0]];
    const radii = Array.isArray(p.radii) && p.radii.length ? p.radii.map((r) => Math.max(1e-4, num(r, 0.1))) : null;
    const radius = num(p.radius, radii ? radii[0] : 0.12);
    const wall = p.wall === "auto" || p.wall === true ? radius * 0.2 : Math.max(0, num(p.wall, 0));
    const pieces = [piece(G.tube(path, { radius, radii, wall, sides: 28 }), "tissue", p.color || "#c8423f")];
    // Branches (an aortic arch's arteries, a bronchial tree): each a path,
    // or {path, radius}, thinner than the trunk by default.
    for (const branch of (Array.isArray(p.branches) ? p.branches : []).slice(0, 24)) {
      const points = Array.isArray(branch) ? branch : Array.isArray(branch?.path) ? branch.path : null;
      if (!points || points.length < 2 || !points.every((q) => Array.isArray(q) && q.length >= 2)) continue;
      const r = num(branch?.radius, radius * 0.5);
      pieces.push(piece(G.tube(points.map((q) => [num(q[0], 0), num(q[1], 0), num(q[2], 0)]), { radius: r, radii: [r, r * 0.8], sides: 24 }), "tissue", p.color || "#c8423f"));
    }
    return { pieces, anchors: { start: { at: path[0].slice(0, 3) }, end: { at: path[path.length - 1].slice(0, 3) } } };
  };

  // A ring with leaflets that swing open along the axis. Driver "open" 0…1.
  kits.valve = (p, env) => {
    // An engine or pump valve ("poppet"): a stem and a tulip head that seals
    // its port; driver "open" (0 … 1) lifts it off the seat along -y and
    // squeezes the spring under its retainer.
    if (/^(poppet|engine|intake|exhaust|mushroom)$/.test(String(p.kind || ""))) {
      const r = num(p.radius, from(real(env, 0.5, 17), [p.length, 0.2]));
      const stem = num(p.length, r * 5); const rod = r * 0.16; const travel = r * 0.6;
      const [low, high] = [stem * 0.56, stem * 0.88]; const wire = Math.min(r * 0.075, (high - low) * 0.05); const coil = r * 0.55; const reach = Math.min(stem * 0.5, r * 1.3);
      // Head, 45° seat, tulip and stem in one turned piece, with the groove
      // the keepers grip near its tip.
      const tulip = []; for (let i = 0; i <= 12; i += 1) { const k = i / 12; tulip.push([rod + (r * 0.84 - rod) * Math.pow(1 - k, 2.6), r * 0.24 + (reach - r * 0.24) * k]); }
      const groove = high + (stem - high) * 0.35;
      const body = G.lathe([[0, r * 0.05], [r * 0.6, r * 0.05], [r * 0.66, 0], [r * 0.97, 0], [r, r * 0.03], [r, r * 0.1], [r * 0.86, r * 0.24], ...tulip, [rod, groove - rod * 0.4], [rod * 0.72, groove - rod * 0.2], [rod * 0.72, groove + rod * 0.2], [rod, groove + rod * 0.4], [rod, stem - rod * 0.3], [rod * 0.7, stem], [0, stem]], { sides: 56 });
      const plate = high + wire; const cup = Math.min((stem - high) * 0.5, r * 0.2);
      const retainer = G.lathe(G.fillet([[rod * 1.02, plate], [coil + wire * 2, plate, wire], [coil + wire * 2, plate + cup * 0.45, wire], [coil * 0.62, plate + cup * 0.5, wire], [coil * 0.5, plate + cup, wire], [rod * 1.02, plate + cup], [rod * 1.02, plate]], 0, { closed: false, steps: 3 }), { sides: 48 });
      const pieces = [
        piece(body, "metal", p.color || C.steel, { name: "stem" }),
        piece(retainer, "metal", shade(env, p.color || C.steel, -0.15), { name: "stem" }),
        piece(G.moved(G.spring(coil, high - low, 6, wire, "y", { closed: 0.8 }), 0, (high - low) / 2, 0), "metal", C.darkSteel, { name: "spring" }),
      ];
      const squeeze = (value) => 1 - (travel * clamp(value, 0, 1)) / (high - low);
      const start = clamp(num(p.open, 0), 0, 1);
      const apply = (value, sub) => { if (sub.stem) sub.stem.position.y = -clamp(value, 0, 1) * travel; if (sub.spring) sub.spring.scale.y = squeeze(value); };
      return axial({ pieces, nodes: { stem: { matrix: M(0, -start * travel, 0) }, spring: { matrix: M(0, low, 0, 0, 0, 0, 1, squeeze(start), 1) } }, drivers: { open: { value: start, apply } } }, G.axisMatrix(p.axis || "y", "y"));
    }
    // A valve of the heart or of a vein: thin cusps grown into a ring. Shut,
    // they sag a little and meet edge to edge; open, they fold up against the
    // wall. They bend (their skins are worked out again), they do not hinge.
    const r = num(p.radius, real(env, 0.5, 12));
    const n = clamp(Math.round(num(p.leaflets, 3)), 2, 4); const half = Math.PI / n; const t = r * 0.035; const R = r * 0.96;
    const [nu, nv] = [24, 9]; const meet = r * 0.003; // half the line between two cusps
    const a = G.V3(); const b = G.V3(); const tall = r * (n === 2 ? 0.95 : 0.85);
    const skinAt = (u, v, open, out) => { // u -1…1 from one end of its root to the other, v 0 root … 1 free edge
      const q = u * half; const hinge = [R * Math.cos(q), 0, R * Math.sin(q)];
      // Shut: the free edge runs from the root's end to the middle and on to the other end.
      const side = u < 0 ? -1 : 1; const k = 1 - Math.abs(u); const e = side * half; const full = Math.sin((Math.abs(u) * Math.PI) / 2);
      let ex = R * Math.cos(e) * (1 - k); let ez = R * Math.sin(e) * (1 - k); ex += Math.sin(Math.abs(e)) * meet; ez -= side * Math.cos(e) * meet;
      a.set(ex - hinge[0], 0, ez - hinge[2]); const reach = a.length();
      const sag = -Math.sin(Math.PI * Math.min(1, v * 1.04)) * reach * 0.075 + v * v * reach * 0.17; // (the belly stays above the ring's underside)
      a.multiplyScalar(v); a.y += sag;
      // Open: up the wall, tallest in the middle, the edge leaning in a little.
      const up = tall * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 2.4)), 0.6); const inR = R - r * (0.05 + 0.1 * v * v) * Math.min(1, (1 - Math.abs(u)) * 4) * v;
      b.set(inR * Math.cos(q) - hinge[0], up * v, inR * Math.sin(q) - hinge[2]);
      const [la, lb] = [a.length(), b.length()]; const o = open * open * (3 - 2 * open); // swing from one to the other, keeping the length
      if (la > 1e-9 && lb > 1e-9) { a.lerp(b, o); const l = a.length(); if (l > 1e-9) a.multiplyScalar((la + (lb - la) * o) / l); } else a.lerp(b, o);
      return out.set(hinge[0] + a.x, a.y + t * 0.5 * (1 - full), hinge[2] + a.z);
    };
    const count = (nu + 1) * (nv + 1); const index = [];
    const id = (i, j, under) => i * (nv + 1) + j + (under ? count : 0);
    for (let i = 0; i < nu; i += 1) for (let j = 0; j < nv; j += 1) { index.push(id(i, j), id(i, j + 1), id(i + 1, j), id(i + 1, j), id(i, j + 1), id(i + 1, j + 1)); index.push(id(i, j, 1), id(i + 1, j, 1), id(i, j + 1, 1), id(i + 1, j, 1), id(i + 1, j + 1, 1), id(i, j + 1, 1)); }
    const rim = []; for (let i = 0; i < nu; i += 1) rim.push([i, 0]); for (let j = 0; j < nv; j += 1) rim.push([nu, j]); for (let i = nu; i > 0; i -= 1) rim.push([i, nv]); for (let j = nv; j > 0; j -= 1) rim.push([0, j]);
    rim.forEach(([i, j], k) => { const [x, y] = rim[(k + 1) % rim.length]; index.push(id(i, j), id(x, y), id(i, j, 1), id(x, y), id(x, y, 1), id(i, j, 1)); });
    const cusp = new THREE.BufferGeometry();
    cusp.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(count * 6), 3)); cusp.setIndex(index);
    const point = G.V3(); const du = G.V3(); const dv = G.V3(); const skin = Array.from({ length: count }, () => G.V3());
    const bend = (open) => {
      const at = cusp.getAttribute("position");
      for (let i = 0; i <= nu; i += 1) for (let j = 0; j <= nv; j += 1) skinAt((i / nu) * 2 - 1, j / nv, open, skin[id(i, j)]);
      for (let i = 0; i <= nu; i += 1) for (let j = 0; j <= nv; j += 1) {
        du.subVectors(skin[id(Math.min(nu, i + 1), j)], skin[id(Math.max(0, i - 1), j)]); dv.subVectors(skin[id(i, Math.min(nv, j + 1))], skin[id(i, Math.max(0, j - 1))]);
        const normal = dv.cross(du); if (normal.lengthSq() < 1e-16) normal.set(0, 1, 0); normal.normalize();
        const thick = t * (1 - 0.4 * (j / nv)); point.copy(skin[id(i, j)]).addScaledVector(normal, thick / 2); at.setXYZ(id(i, j), point.x, point.y, point.z);
        point.addScaledVector(normal, -thick); at.setXYZ(id(i, j, 1), point.x, point.y, point.z);
      }
      at.needsUpdate = true; cusp.computeVertexNormals(); cusp.getAttribute("normal").needsUpdate = true; cusp.computeBoundingBox(); cusp.computeBoundingSphere();
    };
    const start = clamp(num(p.open, 0), 0, 1); bend(start);
    const pieces = [piece(G.orient(new THREE.TorusGeometry(r, r * 0.09, 18, 72), "y", "z"), "tissue", p.ringColor || "#cf9f88")];
    const nodes = {};
    for (let k = 0; k < n; k += 1) { const name = `leaf${k + 1}`; pieces.push(piece(cusp, "tissue", k % 2 ? shade(env, p.color || "#efb9a0", -0.06) : p.color || "#efb9a0", { name })); nodes[name] = { matrix: M(0, 0, 0, 0, (k / n) * 360, 0), hinge: true }; }
    return axial({ pieces, nodes, drivers: { open: { value: start, apply: (value) => bend(clamp(value, 0, 1)) } } }, G.axisMatrix(p.axis || "y", "y"));
  };

  kits.membrane = (p, env) => {
    const s = Array.isArray(p.size) ? p.size : [6, 4];
    const w = num(s[0], 6); const d = num(s.length >= 3 ? s[2] : s[1], 4);
    const pitch = Math.max(w, d) / 14;
    const nx = Math.max(2, Math.round(w / pitch)); const nz = Math.max(2, Math.round(d / pitch));
    const headR = pitch * 0.47; const tail = pitch * 1.5; const top = tail + headR * 1.55;
    const proteins = clamp(Math.round(num(p.proteins, 0)), 0, 12); const plugs = [];
    if (proteins) {
      // Each takes the place of four lipids a side; the first stands in the
      // front edge and the second in the right one, where both ends show.
      const rand = G.random(11 + proteins); const inner = (n) => 2 + Math.floor(rand() * Math.max(1, n - 3)); const seats = [[Math.round(nx * 0.36), nz - 1], [nx - 1, Math.max(1, Math.round(nz * 0.4))]];
      for (let k = 0, tries = 0; k < proteins && tries < 200; tries += 1) {
        const [i, j] = k < 2 && seats[k] && tries < 2 ? seats[k] : [inner(nx), inner(nz)]; const [x, z] = [(i - nx / 2) * pitch, (j - nz / 2) * pitch];
        if (plugs.some(([a, b]) => Math.hypot(a - x, b - z) < pitch * 2.9)) continue;
        plugs.push([x, z, 0]); k += 1;
      }
    }
    // Two sheets of lipids, heads out and tails in, parted round each protein.
    const heads = []; const tails = [];
    for (let i = 0; i < nx; i += 1) for (let j = 0; j < nz; j += 1) {
      const x = (i - (nx - 1) / 2) * pitch; const z = (j - (nz - 1) / 2) * pitch;
      if (plugs.some(([a, b]) => Math.hypot(x - a, z - b) < pitch)) continue;
      for (const sgn of [-1, 1]) { heads.push(M(x, sgn * (tail + headR * 0.6), z)); tails.push(M(x - headR * 0.34, sgn * tail * 0.52, z, 0, 0, sgn * 4), M(x + headR * 0.34, sgn * tail * 0.52, z, 0, 0, -sgn * 5)); }
    }
    const pieces = [
      piece(new THREE.SphereGeometry(headR, 9, 6), "tissue", p.color || "#e5a04c", { instances: heads }),
      piece(new THREE.CylinderGeometry(headR * 0.2, headR * 0.2, tail, 4, 1, true), "matte", "#efe6bd", { instances: tails }),
      // The oily middle behind the outer tails, so the sheet is not see-through.
      piece(new THREE.BoxGeometry(Math.max(pitch * 0.2, (nx - 1) * pitch - headR * 0.9), tail * 1.9, Math.max(pitch * 0.2, (nz - 1) * pitch - headR * 0.9)), "matte", "#c9b981", { noShadow: true }),
    ];
    // A protein through both sheets: a waisted barrel with a channel down it.
    if (plugs.length) pieces.push(piece(G.lathe(G.fillet([[pitch * 0.28, -top * 1.08], [pitch * 1.02, -top * 1.1, pitch * 0.45], [pitch * 0.92, 0, pitch * 2], [pitch * 1.08, top * 1.16, pitch * 0.5], [pitch * 0.42, top * 1.16, pitch * 0.3], [pitch * 0.28, top * 0.5], [pitch * 0.28, -top * 1.08]], 0, { closed: false, steps: 6 }), { sides: 28 }), "tissue", "#7d8fd6", { instances: plugs.map(([x, z, turn]) => M(x, 0, z, 0, turn, 0)) }));
    return { pieces };
  };

  kits.organelle = (p, env) => {
    const kind = String(p.kind || "vesicle").toLowerCase();
    const s = num(p.size, 1);
    const open = p.open !== false;
    const pieces = [];
    const ball = (radius, wide = 48, high = 32) => new THREE.SphereGeometry(radius, wide, high);
    // A round-ended bar of skin along x, open toward the viewer.
    const pod = (half, radius, wall) => { const cap = G.arcPoints(0, 0, radius, 0, 90, 10).map(([x, y]) => [half - radius + x, Math.max(1e-4, y)]); return G.shell([...cap.map(([x, y]) => [-x, y]), ...cap.slice().reverse()], { thickness: wall, arc: open ? 250 : 360, start: open ? 10 : 0, axis: "x", sides: 48 }); };
    if (kind.startsWith("mito")) {
      // Two membranes; the inner one is folded into shelves from either side.
      const r = s * 0.42; const half = s * 0.97;
      pieces.push(piece(pod(half, r, r * 0.07), "tissue", p.color || "#d9824a"));
      pieces.push(piece(pod(half - r * 0.12, r * 0.88, r * 0.07), "tissue", shade(env, p.color || "#d9824a", 0.42)));
      const folds = 8; const inst = []; const shelf = r * 0.62; const thick = r * 0.15;
      for (let i = 0; i < folds; i += 1) { const x = (i - (folds - 1) / 2) * ((half * 2 - r * 0.95) / folds); const room = Math.sqrt(Math.max(0.05, 1 - Math.max(0, (Math.abs(x) - (half - r)) / r) ** 2)); inst.push(M(x, (i % 2 ? 1 : -1) * r * 0.15 * room, 0, 0, 0, 0, 1, room, room)); }
      pieces.push(piece(G.lathe(G.fillet([[0, -thick / 2], [shelf, -thick / 2, thick * 0.48], [shelf, thick / 2, thick * 0.48], [0, thick / 2]], 0, { closed: false, steps: 5 }), { sides: 36, axis: "x" }), "tissue", shade(env, p.color || "#d9824a", 0.55), { instances: inst }));
    } else if (kind === "nucleus") {
      const r = s * 0.5; const color = p.color || "#8a78c9";
      const sphere = (R) => Array.from({ length: 21 }, (_, i) => { const a = -Math.PI / 2 + (i / 20) * Math.PI; return [R * Math.sin(a), Math.max(1e-4, R * Math.cos(a))]; });
      // (the open quarter faces +x +z, toward the viewer)
      pieces.push(piece(G.shell(sphere(r), { thickness: r * 0.045, arc: open ? 270 : 360, start: 90, axis: "y", sides: 64 }), "tissue", color));
      pieces.push(piece(G.shell(sphere(r * 0.925), { thickness: r * 0.04, arc: open ? 270 : 360, start: 90, axis: "y", sides: 64 }), "tissue", shade(env, color, 0.4)));
      pieces.push(piece(ball(r * 0.3, 32, 22), "tissue", "#5b4a99", { matrix: M(r * 0.1, r * 0.02, r * 0.1) }));
      // Chromatin: loose threads round the nucleolus.
      const rand = G.random(3); const threads = [];
      for (let k = 0; k < 7; k += 1) { const pts = []; const tilt = rand() * Math.PI; const turn = rand() * Math.PI * 2; for (let i = 0; i <= 20; i += 1) { const a = turn + (i / 20) * Math.PI * 1.6; const R = r * (0.58 + 0.13 * Math.sin(a * 3 + k)); pts.push(G.V3(Math.cos(a) * R, Math.sin(a * 2.5 + k) * r * 0.15, Math.sin(a) * R).applyAxisAngle(G.V3(1, 0, 0), tilt)); } threads.push(G.tube(pts, { radius: r * 0.03, sides: 8, segments: 44 })); }
      pieces.push(piece(G.merge(threads), "tissue", "#c9bdf0"));
      const pores = [];
      for (let i = 0; i < 60; i += 1) { const u = 1 - (2 * (i + 0.5)) / 60; const a = i * 2.39996; const q = Math.sqrt(1 - u * u); const v = G.V3(q * Math.sin(a), u, q * Math.cos(a)); if (open && v.x > -0.09 && v.z > -0.09) continue; pores.push(new THREE.Matrix4().compose(v.clone().multiplyScalar(r * 0.998), new THREE.Quaternion().setFromUnitVectors(G.V3(0, 0, 1), v), G.V3(1, 1, 1))); }
      pieces.push(piece(new THREE.TorusGeometry(r * 0.04, r * 0.017, 5, 12), "tissue", shade(env, color, 0.5), { instances: pores }));
      pieces.push(piece(new THREE.CircleGeometry(r * 0.034, 14), "matte", shade(env, color, -0.5), { noShadow: true, instances: pores.map((m) => m.clone().multiply(M(0, 0, r * 0.006))) }));
    } else if (kind === "golgi") {
      // A pile of curved sacs, swollen at their rims, budding vesicles.
      const list = [];
      for (let i = 0; i < 5; i += 1) {
        const y = (i - 2) * s * 0.115; const bend = s * (0.2 - Math.abs(i - 2) * 0.012); const half = s * (0.52 - Math.abs(i - 1.8) * 0.045);
        const pts = Array.from({ length: 9 }, (_, k) => { const q = (k / 8) * 2 - 1; return [q * half, y + bend * q * q, 0]; });
        const closing = (u) => Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(u * 2 - 1), 6)));
        list.push(G.band(pts, { width: (u) => s * 0.56 * Math.max(0.05, closing(u)), thickness: (u) => s * (0.05 + 0.04 * Math.pow(Math.abs(u * 2 - 1), 5)) * Math.max(0.05, closing(u)), segments: 40 }));
      }
      list.forEach((sac, i) => pieces.push(piece(sac, "tissue", i % 2 ? shade(env, p.color || "#e3b35b", 0.14) : p.color || "#e3b35b")));
      pieces.push(piece(ball(s * 0.055, 24, 16), "tissue", "#f0cf8a", { instances: [M(s * 0.64, s * 0.3, s * 0.1), M(-s * 0.66, s * 0.24, -s * 0.1), M(s * 0.6, -s * 0.02, s * 0.2), M(-s * 0.58, -s * 0.12, s * 0.12), M(s * 0.5, s * 0.46, -s * 0.12, 0, 0, 0, 0.8), M(-s * 0.46, s * 0.44, s * 0.16, 0, 0, 0, 0.75)] }));
    } else if (kind === "er" || kind.startsWith("endoplasmic")) {
      // One flat sac folded back and forth, studded with ribosomes.
      const runs = 4; const step = s * 0.17; const half = s * 0.46; const turnR = step / 2; const path = [];
      for (let i = 0; i < runs; i += 1) {
        const y = (i - (runs - 1) / 2) * step; const way = i % 2 ? -1 : 1;
        for (let k = 0; k <= 10; k += 1) { const x = way * (k / 10 * 2 - 1) * half; path.push([x, y + Math.sin((x / half) * 4.2) * s * 0.022, 0]); }
        if (i < runs - 1) for (const a of [-45, 0, 45]) path.push([way * (half + Math.cos(a * DEG) * turnR), y + turnR + Math.sin(a * DEG) * turnR + Math.sin(way * 4.2) * s * 0.022, 0]);
      }
      const thick = s * 0.055; const wide = s * 0.72;
      pieces.push(piece(G.band(path, { width: wide, thickness: thick, segments: 190, edge: 4 }), "tissue", p.color || "#6fa8c9"));
      const rand = G.random(9); const dots = [];
      for (let i = 0; i < 160; i += 1) { const run = Math.floor(rand() * runs); const x = (rand() * 2 - 1) * half * 0.98; const side = rand() < 0.6 ? 1 : -1; dots.push(M(x, (run - (runs - 1) / 2) * step + Math.sin((x / half) * 4.2) * s * 0.022 + side * (thick / 2 + s * 0.007), (rand() - 0.5) * wide * 0.88)); }
      pieces.push(piece(ball(s * 0.0165, 10, 7), "matte", "#2f4a63", { instances: dots }));
    } else if (kind.startsWith("ribosome")) {
      // Each a small cap on a larger body.
      const rand = G.random(5); const dots = [];
      for (let i = 0; i < 40; i += 1) dots.push(M((rand() - 0.5) * s, (rand() - 0.5) * s, (rand() - 0.5) * s, rand() * 360, rand() * 360, 0));
      pieces.push(piece(ball(s * 0.036, 16, 12), "tissue", p.color || "#4a6a8a", { instances: dots }));
      pieces.push(piece(ball(s * 0.026, 14, 10), "tissue", shade(env, p.color || "#4a6a8a", 0.4), { instances: dots.map((m) => m.clone().multiply(M(0, s * 0.03, 0, 0, 0, 0, 1.15, 0.8, 1.15))) }));
    } else if (kind.startsWith("chloro")) {
      // Two membranes round stacks of green discs, joined by thin sheets.
      const r = s * 0.38; const len = s * 0.9; const color = p.color || "#5aa95c";
      const hull = (k, wall) => G.shell(Array.from({ length: 21 }, (_, i) => { const a = -Math.PI / 2 + (i / 20) * Math.PI; return [(len / 2 + r * 0.4) * k * Math.sin(a), Math.max(1e-4, r * k * Math.cos(a))]; }), { thickness: wall, arc: open ? 250 : 360, start: open ? 10 : 0, axis: "x", sides: 56 });
      pieces.push(piece(hull(1, r * 0.06), "tissue", color), piece(hull(0.9, r * 0.05), "tissue", shade(env, color, 0.35)));
      const inst = []; const sheets = []; const tall = r * 0.125;
      for (let g = 0; g < 4; g += 1) { const x = (g - 1.5) * len * 0.265; const z = (g % 2 ? 1 : -1) * r * 0.15; const n = g === 0 || g === 3 ? 4 : 6; for (let k = 0; k < n; k += 1) inst.push(M(x, (k - (n - 1) / 2) * tall * 1.25 - r * 0.08, z)); if (g < 3) for (const k of [-0.6, 0.65]) sheets.push(M(x + len * 0.1325, k * tall * 1.25 * 1.5 - r * 0.08, 0, 0, (z > 0 ? 1 : -1) * 28, 0)); }
      pieces.push(piece(G.lathe(G.fillet([[0, -tall / 2], [r * 0.25, -tall / 2, tall * 0.45], [r * 0.25, tall / 2, tall * 0.45], [0, tall / 2]], 0, { closed: false, steps: 4 }), { sides: 28 }), "tissue", "#2f7d3a", { instances: inst }));
      pieces.push(piece(G.box(len * 0.24, tall * 0.3, r * 0.22), "tissue", "#3f9149", { instances: sheets }));
    } else if (kind === "centriole") {
      // Nine triplets of tubes, each leaning like a vane of a pinwheel.
      const inst = []; const q = s * 0.034;
      for (const m of G.radialMatrices(9, "y")) for (let k = 0; k < 3; k += 1) inst.push(m.clone().multiply(M(s * (0.165 + k * 0.041), 0, -s * k * 0.04)));
      pieces.push(piece(G.pipe(q, q * 0.5, s * 0.6, "y", 14), "tissue", p.color || "#9bc46a", { instances: inst }));
    } else {
      pieces.push(piece(ball(s * 0.5), "tissue", p.color || (kind === "lysosome" ? "#c96a8f" : kind === "vacuole" ? "#8fc4d9" : "#e8c36a"), kind === "vacuole" ? { opacity: 0.55 } : {}));
    }
    return { pieces };
  };

  // ================================================================ structures
  kits.beam = (p) => {
    const profile = String(p.profile || "I").toUpperCase();
    const length = num(p.length, 4);
    const s = Array.isArray(p.size) ? p.size : [length * 0.075, length * 0.125];
    const w = num(s[0], 0.3); const h = num(s[1], 0.5);
    const t = num(p.thickness, Math.min(w, h) * 0.14); const bend = t * 0.7; // the rolled fillet in each inner corner
    let outline;
    if (profile === "I" || profile === "H") outline = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, -h / 2 + t], [t / 2, -h / 2 + t, bend], [t / 2, h / 2 - t, bend], [w / 2, h / 2 - t], [w / 2, h / 2], [-w / 2, h / 2], [-w / 2, h / 2 - t], [-t / 2, h / 2 - t, bend], [-t / 2, -h / 2 + t, bend], [-w / 2, -h / 2 + t]];
    else if (profile === "L") outline = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, -h / 2 + t], [-w / 2 + t, -h / 2 + t, bend], [-w / 2 + t, h / 2], [-w / 2, h / 2]];
    else if (profile === "T") outline = [[-t / 2, -h / 2], [t / 2, -h / 2], [t / 2, h / 2 - t, bend], [w / 2, h / 2 - t], [w / 2, h / 2], [-w / 2, h / 2], [-w / 2, h / 2 - t], [-t / 2, h / 2 - t, bend]];
    else if (profile === "C" || profile === "U") outline = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, -h / 2 + t], [-w / 2 + t, -h / 2 + t, bend], [-w / 2 + t, h / 2 - t, bend], [w / 2, h / 2 - t], [w / 2, h / 2], [-w / 2, h / 2]];
    else if (profile === "ROUND") return { pieces: [piece(G.cylinder(w / 2, length, p.axis || "x", 48), "metal", p.color || C.steel)] };
    else outline = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
    const holes = profile === "BOX" || profile === "TUBE" ? [[[-w / 2 + t, -h / 2 + t], [-w / 2 + t, h / 2 - t], [w / 2 - t, h / 2 - t], [w / 2 - t, -h / 2 + t]]] : [];
    const geometry = G.prism(G.fillet(outline, 0, { steps: 4 }), { holes, depth: length, axis: "z" });
    const axis = p.axis || "x";
    if (axis === "x") geometry.rotateY(Math.PI / 2); else if (axis === "y") geometry.rotateX(-Math.PI / 2);
    return { pieces: [piece(geometry, "metal", p.color || "#ccd3db")] };
  };

  kits.truss = (p, env) => {
    const span = num(p.span, 10); const height = num(p.height, span * 0.14);
    const bays = clamp(Math.round(num(p.bays, 8)), 2, 40);
    const depth = Math.max(0, num(p.depth, 0));
    const r = num(p.radius, Math.min(span * 0.0075, height * 0.06));
    const members = []; const joints = [];
    const add = (a, b, k = 1) => { const va = G.V3(...a); const vb = G.V3(...b); const len = va.distanceTo(vb); if (len < 1e-6) return; const m = new THREE.Matrix4(); const q = new THREE.Quaternion().setFromUnitVectors(G.V3(0, 1, 0), vb.clone().sub(va).normalize()); m.compose(va.clone().add(vb).multiplyScalar(0.5), q, G.V3(k, len, k)); members.push(m); };
    const planes = depth > 0 ? [-depth / 2, depth / 2] : [0];
    const bay = span / bays; const main = 1.35; // the chords are heavier than the webs between them
    for (const z of planes) {
      add([-span / 2, 0, z], [span / 2, 0, z], main); add([-span / 2, height, z], [span / 2, height, z], main);
      for (let i = 0; i < bays; i += 1) {
        const x0 = -span / 2 + i * bay; const x1 = x0 + bay;
        add([x0, 0, z], [x0, height, z], i ? 0.9 : main);
        if (i < bays / 2) add([x0, height, z], [x1, 0, z], 0.9); else add([x0, 0, z], [x1, height, z], 0.9);
      }
      add([span / 2, 0, z], [span / 2, height, z], main);
      for (let i = 0; i <= bays; i += 1) for (const y of [0, height]) joints.push(M(-span / 2 + i * bay, y, z));
    }
    if (depth > 0) for (let i = 0; i <= bays; i += 1) { const x = -span / 2 + i * bay; add([x, 0, -depth / 2], [x, 0, depth / 2]); add([x, height, -depth / 2], [x, height, depth / 2]); }
    const color = p.color || "#a3abb6"; const plate = Math.min(r * 3.2, bay * 0.2);
    return { pieces: [
      piece(new THREE.CylinderGeometry(r, r, 1, 12), "metal", color, { instances: members }),
      piece(G.prism(G.circle(plate, 8).map(([x, y]) => [x * Math.cos(DEG * 22.5) - y * Math.sin(DEG * 22.5), x * Math.sin(DEG * 22.5) + y * Math.cos(DEG * 22.5)]), { depth: r * 2 * main * 1.12, bevel: r * 0.2, axis: "z" }), "metal", shade(env, color, 0.12), { instances: joints }),
    ] };
  };

  kits.cable = (p) => {
    const a = Array.isArray(p.from) ? p.from : [-2, 1, 0]; const b = Array.isArray(p.to) ? p.to : [2, 1, 0];
    const span = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const sag = num(p.sag, span * 0.12);
    const pts = [];
    for (let i = 0; i <= 16; i += 1) { const s = i / 16; pts.push([a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s - sag * 4 * s * (1 - s), a[2] + (b[2] - a[2]) * s]); }
    return { pieces: [piece(G.tube(pts, { radius: num(p.radius, span * 0.008), sides: 14, segments: 64 }), "metal", p.color || "#8d959f")] };
  };

  kits.arch = (p, env) => {
    const span = num(p.span, 6); const rise = num(p.rise, span * 0.35); const t = num(p.thickness, span * 0.07); const depth = num(p.depth, span * 0.2);
    const at = (a, out) => [-(span / 2 + out) * Math.cos(a), (rise + out) * Math.sin(a)];
    const wedge = (a0, a1, steps, extra = 0) => [...Array.from({ length: steps + 1 }, (_, i) => at(a1 + ((a0 - a1) * i) / steps, t + extra)), ...Array.from({ length: steps + 1 }, (_, i) => at(a0 + ((a1 - a0) * i) / steps, 0))];
    // In steel, timber or concrete it is one bow; in stone (no material, or
    // matte) it is laid in wedges, with a keystone at the crown.
    if (p.material && !/^(matte|ceramic)$/.test(p.material)) return { pieces: [piece(G.prism(wedge(0, Math.PI, 64), { depth, bevel: t * 0.04, axis: "z" }), "plastic", p.color || "#b9b2a6")] };
    const color = p.color || "#c2bbae"; const n = clamp(Math.round((Math.PI * (span / 2 + rise) * 0.5) / (t * 1.15) / 2) * 2 + 1, 7, 25); const stones = [[], []]; let key = null;
    for (let i = 0; i < n; i += 1) { const crown = i === (n - 1) / 2; const g = G.prism(wedge((Math.PI * i) / n, (Math.PI * (i + 1)) / n, Math.max(3, Math.round(48 / n)), 0), { depth: crown ? depth * 1.04 : depth, bevel: t * 0.05, axis: "z" }); if (crown) key = g; else stones[i % 2].push(g); }
    return { pieces: [piece(G.merge(stones[0]), "matte", color), piece(G.merge(stones[1]), "matte", shade(env, color, -0.07)), piece(key, "matte", shade(env, color, 0.18))] };
  };

  // ================================================================ concept scenes
  // White or black lettering, whichever stands out more on the colour.
  const luminance = (env, color) => { const c = new THREE.Color(); try { c.setStyle(env.css ? env.css(color) : color); } catch { c.set("#888888"); } c.convertSRGBToLinear(); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; };
  const inkFor = (env, color) => (luminance(env, color) > 0.2 ? "#17181a" : "#f4f4f5");
  // Words that float beside a figure carry their own dark plate: what is
  // behind them may be light or dark.
  const PLATE = "rgba(28,30,34,0.86)";

  kits.block = (p, env) => {
    const text = p.text != null ? String(p.text) : "";
    const s = size3(p.size, [Math.max(1.4, Math.min(5, text.length * 0.26 + 0.8)), 0.8, 0.5]);
    const [w, h, d] = s;
    const color = p.color || "#3d5a80";
    const pieces = [piece(G.box(w, h, d, num(p.round, Math.min(w, h, d) * 0.12)), "plastic", color)];
    if (text) {
      const faces = String(p.face || (d > h * 1.6 ? "top" : "front")).toLowerCase();
      for (const face of faces === "both" ? ["front", "top"] : [faces]) { const label = faceText(env, text, s, face, { color: inkFor(env, color), sub: p.sub ? String(p.sub) : "" }); if (label) pieces.push(label); }
    }
    return { pieces };
  };

  kits.tokens = (p, env) => {
    const texts = (Array.isArray(p.texts) ? p.texts : []).map((text) => String(text)).slice(0, 40);
    const base = size3(p.size, [0, 0.7, 0.4]);
    const gap = num(p.gap, 0.14);
    const widths = texts.map((text) => (base[0] > 0 ? base[0] : Math.max(0.8, Math.min(3.2, text.length * 0.2 + 0.55))));
    const total = widths.reduce((sum, v) => sum + v, 0) + gap * Math.max(0, texts.length - 1);
    const palette = Array.isArray(p.colors) ? p.colors : null;
    const pieces = [];
    const anchors = {};
    let x = -total / 2;
    texts.forEach((text, i) => {
      const w = widths[i];
      const color = (palette && palette[i % palette.length]) || (p.highlight === i ? "#f0a35e" : p.color || "#3d5a80");
      const cx = x + w / 2;
      pieces.push(piece(G.box(w, base[1], base[2], Math.min(base[1], base[2]) * 0.14), "plastic", color, { matrix: M(cx, 0, 0) }));
      const label = faceText(env, text, [w, base[1], base[2]], "front", { color: inkFor(env, color) });
      if (label) { label.matrix = M(cx, 0, 0).multiply(label.matrix); pieces.push(label); }
      anchors[`t${i + 1}`] = { at: [cx, 0, 0] };
      x += w + gap;
    });
    return { pieces, anchors };
  };

  kits.stack = (p, env) => {
    // No layers given: three plain slabs still show a stack.
    const layers = (Array.isArray(p.layers) && p.layers.length ? p.layers : [{}, {}, {}]).slice(0, 24).map((layer) => (layer && typeof layer === "object" ? layer : { text: String(layer) }));
    const s = Array.isArray(p.size) ? p.size : [3.2, 2];
    const w = num(s[0], 3.2); const d = num(s.length >= 3 ? s[2] : s[1], 2);
    const gap = num(p.gap, 0.12);
    const palette = ["#3d5a80", "#4f7a6a", "#8a6a3f", "#6a558f", "#3f7f8a", "#8a4f5f"];
    const heights = layers.map((layer) => num(layer.h ?? layer.height, 0.45));
    const total = heights.reduce((sum, v) => sum + v, 0) + gap * Math.max(0, layers.length - 1);
    const pieces = []; const anchors = {};
    let y = -total / 2;
    layers.forEach((layer, i) => {
      const h = heights[i];
      const color = layer.color || palette[i % palette.length];
      pieces.push(piece(G.box(w, h, d, Math.min(h, d) * 0.1), "plastic", color, { matrix: M(0, y + h / 2, 0) }));
      const label = faceText(env, layer.text ?? layer.name ?? "", [w, h, d], "front", { color: inkFor(env, color) });
      if (label) { label.matrix = M(0, y + h / 2, 0).multiply(label.matrix); pieces.push(label); }
      anchors[`l${i + 1}`] = { at: [0, y + h / 2, 0] };
      y += h + gap;
    });
    return { pieces, anchors };
  };

  // A grid of small cubes coloured by value: a vector, a matrix, a volume.
  kits.tensor = (p, env) => {
    const rows = clamp(Math.round(num(p.rows, 1)), 1, 48); const cols = clamp(Math.round(num(p.cols, 8)), 1, 64); const layers = clamp(Math.round(num(p.layers, 1)), 1, 16);
    const cell = num(p.cell, 0.3); const gap = num(p.gap, cell * 0.16);
    const total = rows * cols * layers;
    let values = Array.isArray(p.values) && p.values.length ? p.values.map((v) => num(v, 0)) : null;
    if (!values) { const rand = G.random(num(p.seed, 3)); values = Array.from({ length: total }, () => rand()); }
    const lo = Math.min(...values); const hi = Math.max(...values);
    const flat = String(p.plane || "xy").toLowerCase() === "xz";
    const instances = []; const colors = [];
    const step = cell + gap;
    for (let l = 0; l < layers; l += 1) for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) {
      const index = (l * rows + r) * cols + c;
      const x = (c - (cols - 1) / 2) * step; const a = ((rows - 1) / 2 - r) * step; const b = -(l - (layers - 1) / 2) * step;
      instances.push(flat ? M(x, b, -a) : M(x, a, b));
      const v = values[index % values.length];
      colors.push(env.ramp ? env.ramp(p.colormap || null, p.color || "#6ea8fe", hi > lo ? (v - lo) / (hi - lo) : 0.5) : new THREE.Color(0.5, 0.6, 0.9));
    }
    return { pieces: [piece(G.box(cell, cell, cell, cell * 0.12), "plastic", "#ffffff", { instances, colors })] };
  };

  kits.bars = (p, env) => {
    const values = (Array.isArray(p.values) ? p.values : [0.5, 0.3, 0.2]).map((v) => Math.max(0, num(v, 0))).slice(0, 24);
    const labels = Array.isArray(p.labels) ? p.labels.map((label) => String(label)) : [];
    const s = Array.isArray(p.size) ? p.size : [values.length * 0.9, 2.2, 0.6];
    const w = num(s[0], values.length * 0.9); const h = num(s[1], 2.2); const d = num(s[2], 0.6);
    const max = Math.max(1e-9, ...values);
    const slot = w / values.length; const bw = slot * 0.66;
    const sum = values.reduce((a, b) => a + b, 0);
    const percent = max <= 1.0001 && sum <= 1.05;
    let hot = typeof p.highlight === "number" ? p.highlight : labels.indexOf(String(p.highlight ?? "\u0000"));
    if (p.highlight === true || p.highlight === "max") hot = values.indexOf(max);
    const pieces = [];
    const anchors = {};
    values.forEach((v, i) => {
      const bh = Math.max(h * 0.012, (v / max) * h);
      const x = (i - (values.length - 1) / 2) * slot;
      const color = i === hot ? "#f0a35e" : p.color || "#5b8fd9";
      pieces.push(piece(G.box(bw, bh, d, Math.min(bw, bh, d) * 0.08), "plastic", color, { matrix: M(x, bh / 2, 0) }));
      anchors[`b${i + 1}`] = { at: [x, bh, 0] };
      const th = Math.min(slot * 0.42, h * 0.2);
      const value = textPlane(env, percent ? `${Math.round(v * 100)}%` : String(Math.round(v * 100) / 100), slot * 0.9, th, { color: "#f2f3f5", weight: 600, plate: PLATE });
      if (value) pieces.push(piece(value.geometry, "decal", "#ffffff", { map: value.map, decal: true, matrix: M(x, bh + th * 0.62, 0) }));
      if (labels[i]) { const label = textPlane(env, labels[i], slot * 0.94, th, { color: i === hot ? "#f5c08f" : "#e4e5e8", weight: 600, plate: PLATE }); if (label) pieces.push(piece(label.geometry, "decal", "#ffffff", { map: label.map, decal: true, matrix: M(x, -th * 0.7, d / 2) })); }
    });
    pieces.push(piece(G.box(w * 1.04, h * 0.02, d * 1.3), "matte", "#3a3d42", { matrix: M(0, -h * 0.01, 0) }));
    return { pieces, anchors };
  };

  kits.network = (p) => {
    const layers = (Array.isArray(p.layers) && p.layers.length >= 2 ? p.layers : [3, 5, 5, 2]).map((n) => clamp(Math.round(num(n, 3)), 1, 16)).slice(0, 10);
    const s = Array.isArray(p.size) ? p.size : [(layers.length - 1) * 2, Math.max(...layers) * 0.75];
    const w = num(s[0], 6); const h = num(s[1], 3.5);
    const r = num(p.radius, Math.min(0.22, (h / Math.max(...layers)) * 0.3));
    const rand = G.random(num(p.seed, 2));
    const pos = layers.map((n, i) => Array.from({ length: n }, (_, k) => G.V3(-w / 2 + (w * i) / (layers.length - 1), (k - (n - 1) / 2) * (h / Math.max(...layers)), 0)));
    const nodes = pos.flat().map((v) => M(v.x, v.y, v.z));
    const links = [];
    for (let i = 0; i < layers.length - 1; i += 1) for (const a of pos[i]) for (const b of pos[i + 1]) {
      const len = a.distanceTo(b); const weight = 0.35 + rand() * 0.9;
      const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(G.V3(0, 1, 0), b.clone().sub(a).normalize()), G.V3(weight, len, weight));
      links.push(m);
    }
    const anchors = {};
    pos.forEach((list, i) => { anchors[`layer${i + 1}`] = { at: [list[0].x, h / 2 + r * 2, 0] }; });
    return { pieces: [piece(new THREE.CylinderGeometry(r * 0.09, r * 0.09, 1, 6), "matte", "#5d6674", { instances: links, opacity: 0.48, noShadow: true }), piece(new THREE.SphereGeometry(r, 28, 18), "plastic", p.color || "#6ea8fe", { instances: nodes })], anchors };
  };

  // The ends of an installed wire stay in the local frame of each terminal.
  // Reuse its mesh and GPU buffers so picking, clipping and highlighting follow it.
  function bindWire(part, wireNode, endpointNodes, geometry, mm) {
    const ends = [part.from, part.to].map((point, index) => {
      const local = new THREE.Vector3().fromArray(point);
      const owner = endpointNodes[index];
      return { owner, local: owner.worldToLocal(wireNode.localToWorld(local.clone())), previous: local, current: new THREE.Vector3() };
    });
    return () => {
      for (const end of ends) {
        end.current.copy(end.local).applyMatrix4(end.owner.matrixWorld);
        wireNode.worldToLocal(end.current);
      }
      if (ends.every(end => end.current.distanceToSquared(end.previous) < 1e-12)) return;
      for (const end of ends) end.previous.copy(end.current);
      const updated = kits.wire({ ...part, from: ends[0].current.toArray(), to: ends[1].current.toArray() }, { mm }).pieces[0].geometry;
      for (const key of ["position", "normal"]) {
        const attribute = geometry.getAttribute(key);
        attribute.array.set(updated.getAttribute(key).array);
        attribute.needsUpdate = true;
      }
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
      updated.dispose();
    };
  }

  function build(part, env) {
    const kit = kits[part.shape];
    if (!kit) return null;
    const safeEnv = { mm: 1, doc: null, css: null, ramp: null, autoFace: null, ...env };
    if (!(safeEnv.mm > 0)) safeEnv.mm = 1;
    return kit(part, safeEnv);
  }

  return { build, bindWire, has: (shape) => Object.prototype.hasOwnProperty.call(kits, shape), names: Object.keys(kits) };
});
