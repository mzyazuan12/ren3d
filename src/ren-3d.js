// Ren 3D: the engine. Runs in the browser on three.js r128 (src/index.js loads it all). A
// declarative spec (model3d-spec.js) becomes a lit, framed, labelled scene:
// parts and accurate generators (molecules, lattices, Bohr atoms, orbitals,
// DNA, planets, surfaces, fields, gears, real 3D scans), with explode, cut
// (inner view), x-ray, focus, animations, slider params and named states that
// lesson cues switch between. It renders only when something changes.
(function initRenThreeD(global) {
  "use strict";
  const doc = global.document;

  // ================================================================ data
  // Muted colours of the app's graphite theme (labels, plots and parts).
  const THEME = Object.freeze({ ink: "#ececec", muted: "#a1a1aa", faint: "rgba(236,236,236,.6)", pill: "rgba(23,23,23,.86)", pillLine: "rgba(255,255,255,.12)", leader: "rgba(236,236,236,.5)", axis: "#ffffff", accent: "#6ea8fe" });
  const PALETTE = ["#6ea8fe", "#f0a35e", "#63c78a", "#b392f0", "#4fc4cf", "#e5c07b", "#f28fb1", "#f2777a", "#a1a1aa"];
  const NAMED_COLORS = {
    blue: "#6ea8fe", green: "#63c78a", orange: "#f0a35e", red: "#f2777a", purple: "#b392f0", teal: "#4fc4cf", cyan: "#4fc4cf", yellow: "#e5c07b",
    pink: "#f28fb1", indigo: "#8d99f0", brown: "#b08a64", gray: "#a1a1aa", grey: "#a1a1aa", white: "#ececec", black: "#2c2c2e", dark: "#3a3a3c", light: "#d4d4d8",
    accent: "#6ea8fe", ink: "#ececec", muted: "#a1a1aa", violet: "#b392f0", magenta: "#d38bd8", lime: "#9ccc65", navy: "#3b5b92", gold: "#d4af37",
    steel: "#a4acb6", silver: "#c8ccd2", aluminium: "#c0c6cc", aluminum: "#c0c6cc", iron: "#7a7a80", copper: "#c27a43", brass: "#c9b05a", bronze: "#cd7f32", chrome: "#e8e8ec",
    glass: "#bfe3ff", water: "#3a9ad9", ice: "#dff3ff", snow: "#ffffff", skin: "#e0ac69", bone: "#ece2cf", blood: "#b3001b", muscle: "#c0392b", fat: "#f5d76e", nerve: "#ffe14d",
    wood: "#a0703c", rubber: "#2b2b2e", plastic: "#f2f2f2", stone: "#8d8d8d", rock: "#7a6a5a", clay: "#b5651d", sand: "#e2c290", grass: "#4caf50", leaf: "#5aa95c", sky: "#7cc6ff",
  };
  // symbol mass covalentÅ vdwÅ jmol-colour, Z = position + 1.
  const ELEMENT_DATA = "H 1.008 0.31 1.20 FFFFFF|He 4.0026 0.28 1.40 D9FFFF|Li 6.94 1.28 1.82 CC80FF|Be 9.0122 0.96 1.53 C2FF00|B 10.81 0.84 1.92 FFB5B5|C 12.011 0.76 1.70 909090|N 14.007 0.71 1.55 3050F8|O 15.999 0.66 1.52 FF0D0D|F 18.998 0.57 1.47 90E050|Ne 20.180 0.58 1.54 B3E3F5|Na 22.990 1.66 2.27 AB5CF2|Mg 24.305 1.41 1.73 8AFF00|Al 26.982 1.21 1.84 BFA6A6|Si 28.085 1.11 2.10 F0C8A0|P 30.974 1.07 1.80 FF8000|S 32.06 1.05 1.80 FFFF30|Cl 35.45 1.02 1.75 1FF01F|Ar 39.948 1.06 1.88 80D1E3|K 39.098 2.03 2.75 8F40D4|Ca 40.078 1.76 2.31 3DFF00|Sc 44.956 1.70 2.15 E6E6E6|Ti 47.867 1.60 2.11 BFC2C7|V 50.942 1.53 2.07 A6A6AB|Cr 51.996 1.39 2.06 8A99C7|Mn 54.938 1.39 2.05 9C7AC7|Fe 55.845 1.32 2.04 E06633|Co 58.933 1.26 2.00 F090A0|Ni 58.693 1.24 1.97 50D050|Cu 63.546 1.32 1.96 C88033|Zn 65.38 1.22 2.01 7D80B0|Ga 69.723 1.22 1.87 C28F8F|Ge 72.630 1.20 2.11 668F8F|As 74.922 1.19 1.85 BD80E3|Se 78.971 1.20 1.90 FFA100|Br 79.904 1.20 1.85 A62929|Kr 83.798 1.16 2.02 5CB8D1|Rb 85.468 2.20 3.03 702EB0|Sr 87.62 1.95 2.49 00FF00|Y 88.906 1.90 2.32 94FFFF|Zr 91.224 1.75 2.23 94E0E0|Nb 92.906 1.64 2.18 73C2C9|Mo 95.95 1.54 2.17 54B5B5|Tc 98 1.47 2.16 3B9E9E|Ru 101.07 1.46 2.13 248F8F|Rh 102.91 1.42 2.10 0A7D8C|Pd 106.42 1.39 2.10 006985|Ag 107.87 1.45 2.11 C0C0C0|Cd 112.41 1.44 2.18 FFD98F|In 114.82 1.42 1.93 A67573|Sn 118.71 1.39 2.17 668080|Sb 121.76 1.39 2.06 9E63B5|Te 127.60 1.38 2.06 D47A00|I 126.90 1.39 1.98 940094|Xe 131.29 1.40 2.16 429EB0|Cs 132.91 2.44 3.43 57178F|Ba 137.33 2.15 2.68 00C900|La 138.91 2.07 2.43 70D4FF|Ce 140.12 2.04 2.42 FFFFC7|Pr 140.91 2.03 2.40 D9FFC7|Nd 144.24 2.01 2.39 C7FFC7|Pm 145 1.99 2.38 A3FFC7|Sm 150.36 1.98 2.36 8FFFC7|Eu 151.96 1.98 2.35 61FFC7|Gd 157.25 1.96 2.34 45FFC7|Tb 158.93 1.94 2.33 30FFC7|Dy 162.50 1.92 2.31 1FFFC7|Ho 164.93 1.92 2.30 00FF9C|Er 167.26 1.89 2.29 00E675|Tm 168.93 1.90 2.27 00D452|Yb 173.05 1.87 2.26 00BF38|Lu 174.97 1.87 2.24 00AB24|Hf 178.49 1.75 2.23 4DC2FF|Ta 180.95 1.70 2.22 4DA6FF|W 183.84 1.62 2.18 2194D6|Re 186.21 1.51 2.16 267DAB|Os 190.23 1.44 2.16 266696|Ir 192.22 1.41 2.13 175487|Pt 195.08 1.36 2.13 D0D0E0|Au 196.97 1.36 2.14 FFD123|Hg 200.59 1.32 2.23 B8B8D0|Tl 204.38 1.45 1.96 A6544D|Pb 207.2 1.46 2.02 575961|Bi 208.98 1.48 2.07 9E4FB5|Po 209 1.40 1.97 AB5C00|At 210 1.50 2.02 754F45|Rn 222 1.50 2.20 428296|Fr 223 2.60 3.48 420066|Ra 226 2.21 2.83 007D00|Ac 227 2.15 2.47 70ABFA|Th 232.04 2.06 2.45 00BAFF|Pa 231.04 2.00 2.43 00A1FF|U 238.03 1.96 2.41 008FFF|Np 237 1.90 2.39 0080FF|Pu 244 1.87 2.43 006BFF|Am 243 1.80 2.44 545CF2|Cm 247 1.69 2.45 785CE3|Bk 247 1.68 2.44 8A4FE3|Cf 251 1.68 2.45 A136D4|Es 252 1.65 2.45 B31FD4|Fm 257 1.67 2.45 B31FBA|Md 258 1.73 2.46 B30DA6|No 259 1.76 2.46 BD0D87|Lr 266 1.61 2.46 C70066|Rf 267 1.57 2.40 CC0059|Db 268 1.49 2.40 D1004F|Sg 269 1.43 2.40 D90045|Bh 270 1.41 2.40 E00038|Hs 269 1.34 2.40 E6002E|Mt 278 1.29 2.40 EB0026|Ds 281 1.28 2.40 EB0026|Rg 282 1.21 2.40 EB0026|Cn 285 1.22 2.40 EB0026|Nh 286 1.36 2.40 EB0026|Fl 289 1.43 2.40 EB0026|Mc 290 1.62 2.40 EB0026|Lv 293 1.75 2.40 EB0026|Ts 294 1.65 2.40 EB0026|Og 294 1.57 2.40 EB0026";
  const ELEMENTS = new Map();
  const ELEMENT_LIST = [];
  ELEMENT_DATA.split("|").forEach((row, index) => {
    const [symbol, mass, cov, vdw, color] = row.split(" ");
    const entry = { z: index + 1, symbol, mass: Number(mass), cov: Number(cov), vdw: Number(vdw), color: `#${color}` };
    ELEMENTS.set(symbol, entry);
    ELEMENT_LIST.push(entry);
  });
  const element = (symbol) => ELEMENTS.get(symbol) || ELEMENTS.get("C");
  // Shannon ionic radii (Å) for ionic lattices.
  const IONIC = { Na: 1.02, Cl: 1.81, Cs: 1.74, K: 1.38, Li: 0.76, Mg: 0.72, Ca: 1.12, F: 1.31, O: 1.40, Zn: 0.60, S: 1.84, Ti: 0.605, Br: 1.96, I: 2.20, Sr: 1.18, Ba: 1.35, Ag: 1.15, Rb: 1.52 };
  const ION_CHARGE = { Na: "+", K: "+", Li: "+", Cs: "+", Rb: "+", Ag: "+", Mg: "2+", Ca: "2+", Zn: "2+", Sr: "2+", Ba: "2+", Ti: "4+", Cl: "−", F: "−", Br: "−", I: "−", O: "2−", S: "2−" };
  // Ground-state shells that break the simple filling order.
  const SHELL_EXCEPTIONS = { Cr: [2, 8, 13, 1], Cu: [2, 8, 18, 1], Nb: [2, 8, 18, 12, 1], Mo: [2, 8, 18, 13, 1], Ru: [2, 8, 18, 15, 1], Rh: [2, 8, 18, 16, 1], Pd: [2, 8, 18, 18], Ag: [2, 8, 18, 18, 1], Pt: [2, 8, 18, 32, 17, 1], Au: [2, 8, 18, 32, 18, 1], La: [2, 8, 18, 18, 9, 2], Ce: [2, 8, 18, 19, 9, 2], Gd: [2, 8, 18, 25, 9, 2], Ac: [2, 8, 18, 32, 18, 9, 2], Th: [2, 8, 18, 32, 18, 10, 2], Pa: [2, 8, 18, 32, 20, 9, 2], U: [2, 8, 18, 32, 21, 9, 2], Np: [2, 8, 18, 32, 22, 9, 2], Cm: [2, 8, 18, 32, 25, 9, 2], Lr: [2, 8, 18, 32, 32, 8, 3] };
  const AUFBAU = [[1, 2], [2, 2], [2, 6], [3, 2], [3, 6], [4, 2], [3, 10], [4, 6], [5, 2], [4, 10], [5, 6], [6, 2], [4, 14], [5, 10], [6, 6], [7, 2], [5, 14], [6, 10], [7, 6]];
  const SHELL_NAMES = ["K", "L", "M", "N", "O", "P", "Q"];

  function shellsFor(symbol, electrons) {
    if (SHELL_EXCEPTIONS[symbol] && electrons === element(symbol).z) return SHELL_EXCEPTIONS[symbol].slice();
    const shells = [];
    let left = electrons;
    for (const [n, capacity] of AUFBAU) {
      if (left <= 0) break;
      const put = Math.min(capacity, left);
      shells[n - 1] = (shells[n - 1] || 0) + put;
      left -= put;
    }
    return Array.from(shells, (value) => value || 0).filter((value, index, list) => value > 0 || index < list.length - 1);
  }

  const COLORMAPS = {
    viridis: ["#440154", "#414487", "#2a788e", "#22a884", "#7ad151", "#fde725"],
    plasma: ["#0d0887", "#6a00a8", "#b12a90", "#e16462", "#fca636", "#f0f921"],
    cool: ["#4fc4cf", "#6ea8fe", "#8d99f0", "#b392f0"],
    heat: ["#2c2c2e", "#ff453a", "#ff9f0a", "#ffd60a", "#fff8dc"],
    terrain: ["#1d4e89", "#2a9d8f", "#8ab17d", "#e9c46a", "#a0522d", "#f5f5f7"],
    ocean: ["#03045e", "#0077b6", "#00b4d8", "#90e0ef"],
    mono: ["#48484a", "#f5f5f7"],
    diverging: ["#6ea8fe", "#e4e4e7", "#f2777a"],
  };

  const PLANETS = {
    earth: { name: "Earth", radiusKm: 6371, surface: "earth", atmosphere: true, tilt: 23.4, layers: [
      { name: "Inner core", r: 1220, color: "#fff1a8" }, { name: "Outer core", r: 3480, color: "#ffb340" },
      { name: "Lower mantle", r: 5701, color: "#f0633a" }, { name: "Upper mantle", r: 6336, color: "#b8442a" }, { name: "Crust", r: 6371, color: "#8b6f47" }] },
    mars: { name: "Mars", radiusKm: 3390, surface: "mars", layers: [{ name: "Core", r: 1830, color: "#ffb340" }, { name: "Mantle", r: 3340, color: "#d9573b" }, { name: "Crust", r: 3390, color: "#9a5b3c" }] },
    moon: { name: "Moon", radiusKm: 1737, surface: "moon", layers: [{ name: "Inner core", r: 240, color: "#fff1a8" }, { name: "Outer core", r: 330, color: "#ffb340" }, { name: "Partial melt", r: 480, color: "#f0633a" }, { name: "Mantle", r: 1700, color: "#9a7b62" }, { name: "Crust", r: 1737, color: "#8e8e93" }] },
    mercury: { name: "Mercury", radiusKm: 2440, surface: "moon", layers: [{ name: "Core", r: 2020, color: "#ffb340" }, { name: "Mantle", r: 2410, color: "#b8442a" }, { name: "Crust", r: 2440, color: "#8e8e93" }] },
    venus: { name: "Venus", radiusKm: 6052, surface: "venus", layers: [{ name: "Core", r: 3200, color: "#ffb340" }, { name: "Mantle", r: 6000, color: "#d9573b" }, { name: "Crust", r: 6052, color: "#c9a26b" }] },
    jupiter: { name: "Jupiter", radiusKm: 69911, surface: "jupiter", layers: [{ name: "Rocky core", r: 10000, color: "#a0703c" }, { name: "Metallic hydrogen", r: 55000, color: "#c7b299" }, { name: "Molecular hydrogen", r: 69911, color: "#e8d5b5" }] },
    saturn: { name: "Saturn", radiusKm: 58232, surface: "saturn", rings: true, layers: [{ name: "Rocky core", r: 14000, color: "#a0703c" }, { name: "Metallic hydrogen", r: 35000, color: "#c7b299" }, { name: "Molecular hydrogen", r: 58232, color: "#ead7a4" }] },
    uranus: { name: "Uranus", radiusKm: 25362, surface: "ice", layers: [{ name: "Rocky core", r: 5000, color: "#a0703c" }, { name: "Icy mantle", r: 17750, color: "#5ec4d6" }, { name: "Atmosphere", r: 25362, color: "#a8e3ea" }] },
    neptune: { name: "Neptune", radiusKm: 24622, surface: "neptune", layers: [{ name: "Rocky core", r: 5000, color: "#a0703c" }, { name: "Icy mantle", r: 17000, color: "#2f6fd6" }, { name: "Atmosphere", r: 24622, color: "#5b8def" }] },
    sun: { name: "Sun", radiusKm: 696340, surface: "sun", glow: true, layers: [{ name: "Core", r: 174000, color: "#fff8dc" }, { name: "Radiative zone", r: 487000, color: "#ffd60a" }, { name: "Convective zone", r: 696340, color: "#ff9f0a" }] },
  };

  const LATTICE_DEFAULTS = {
    sc: { elements: ["Po"], a: 3.359 }, bcc: { elements: ["Fe"], a: 2.8665 }, fcc: { elements: ["Cu"], a: 3.615 }, hcp: { elements: ["Mg"], a: 3.209, c: 5.211 },
    nacl: { elements: ["Na", "Cl"], a: 5.640 }, cscl: { elements: ["Cs", "Cl"], a: 4.123 }, diamond: { elements: ["C"], a: 3.567 },
    zincblende: { elements: ["Zn", "S"], a: 5.409 }, perovskite: { elements: ["Ca", "Ti", "O"], a: 3.84 }, fluorite: { elements: ["Ca", "F"], a: 5.463 },
  };
  const FCC = [[0, 0, 0], [0.5, 0.5, 0], [0.5, 0, 0.5], [0, 0.5, 0.5]];
  function latticeBasis(type) {
    switch (type) {
      case "sc": return [[0, 0, 0, 0]];
      case "bcc": return [[0, 0, 0, 0], [0.5, 0.5, 0.5, 0]];
      case "fcc": return FCC.map((p) => [...p, 0]);
      case "nacl": return [...FCC.map((p) => [...p, 0]), ...FCC.map((p) => [(p[0] + 0.5) % 1, p[1], p[2], 1])];
      case "cscl": return [[0, 0, 0, 0], [0.5, 0.5, 0.5, 1]];
      case "diamond": return [...FCC.map((p) => [...p, 0]), ...FCC.map((p) => [p[0] + 0.25, p[1] + 0.25, p[2] + 0.25, 0])];
      case "zincblende": return [...FCC.map((p) => [...p, 0]), ...FCC.map((p) => [p[0] + 0.25, p[1] + 0.25, p[2] + 0.25, 1])];
      case "perovskite": return [[0, 0, 0, 0], [0.5, 0.5, 0.5, 1], [0.5, 0.5, 0, 2], [0.5, 0, 0.5, 2], [0, 0.5, 0.5, 2]];
      case "fluorite": {
        const out = FCC.map((p) => [...p, 0]);
        for (const x of [0.25, 0.75]) for (const y of [0.25, 0.75]) for (const z of [0.25, 0.75]) out.push([x, y, z, 1]);
        return out;
      }
      default: return [[0, 0, 0, 0]];
    }
  }
  // Nearest-neighbour bond length in units of a, and which species pairs bond.
  const LATTICE_BONDS = { nacl: [0.5, "mixed"], cscl: [Math.sqrt(3) / 2, "mixed"], diamond: [Math.sqrt(3) / 4, "any"], zincblende: [Math.sqrt(3) / 4, "mixed"], perovskite: [0.5, "B-O"], fluorite: [Math.sqrt(3) / 4, "mixed"], sc: [1, "any"], bcc: [Math.sqrt(3) / 2, "any"], fcc: [Math.SQRT1_2, "any"] };

  // ================================================================ helpers
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const DEG = Math.PI / 180;
  const nowMs = () => (global.performance ? global.performance.now() : Date.now());
  const EASE = {
    linear: (t) => t,
    in: (t) => t * t * t,
    out: (t) => 1 - Math.pow(1 - t, 3),
    inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  };
  const esc = (value) => String(value == null ? "" : value).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]));
  const formatNumber = (value) => {
    if (!Number.isFinite(value)) return "";
    const abs = Math.abs(value);
    if (abs !== 0 && (abs >= 1e5 || abs < 1e-3)) return value.toExponential(1).replace("e+", "e");
    const fixed = abs >= 100 ? value.toFixed(0) : abs >= 10 ? value.toFixed(1) : value.toFixed(2);
    return fixed.replace(/\.0+$|(\.\d*?)0+$/, "$1").replace(/^-/, "−");
  };
  const groupThousands = (value) => String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

  function cssColor(value, fallback = "#d1d1d6") {
    if (value == null || value === "") return fallback;
    const text = String(value).trim();
    const named = NAMED_COLORS[text.toLowerCase()];
    if (named) return named;
    return text;
  }

  function linearColor(value, fallback) {
    const THREE = global.THREE;
    const color = new THREE.Color();
    try { color.setStyle(cssColor(value, fallback)); } catch { color.setStyle(fallback || "#d1d1d6"); }
    return color.convertSRGBToLinear();
  }

  function mixCss(a, b, t) {
    const THREE = global.THREE;
    const ca = new THREE.Color().setStyle(cssColor(a));
    const cb = new THREE.Color().setStyle(cssColor(b));
    return `#${ca.lerp(cb, t).getHexString()}`;
  }

  function colormapAt(name, t) {
    const THREE = global.THREE;
    const stops = COLORMAPS[name] || COLORMAPS.viridis;
    const x = clamp(t, 0, 1) * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(x));
    const color = new THREE.Color().setStyle(stops[i]).lerp(new THREE.Color().setStyle(stops[i + 1]), x - i);
    return color.convertSRGBToLinear();
  }

  // Formulas: a number, or a string compiled by the diagram engine's safe
  // expression compiler (never eval). Returns (scope) => number.
  function compileNumber(value, vars, fallback = 0) {
    if (typeof value === "number") return () => value;
    if (typeof value !== "string" || !value.trim()) return () => fallback;
    const constant = Number(value);
    if (Number.isFinite(constant)) return () => constant;
    const engine = global.RenExpr;
    if (!engine?.compileExpression) throw new Error(`the formula "${value}" needs the expression engine.`);
    // The compiler reads names in lower case; scopes carry lower-case keys.
    const fn = engine.compileExpression(value, vars.map((name) => String(name).toLowerCase()));
    return (scope) => {
      const result = fn(scope);
      return Number.isFinite(result) ? result : fallback;
    };
  }
  const usesName = (value, name) => typeof value === "string" && new RegExp(`(^|[^A-Za-z0-9_])${name}([^A-Za-z0-9_(]|$)`, "i").test(value);

  // ================================================================ styles
  const STYLE = `
.r3-stage{position:absolute;inset:0;overflow:hidden;font:400 15px/1.3 system-ui,-apple-system,BlinkMacSystemFont,"Hiragino Sans",sans-serif;color:#ececec;-webkit-font-smoothing:antialiased;user-select:none;-webkit-user-select:none}
.r3-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none}
.r3-lines{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible}
.r3-labels{position:absolute;inset:0;pointer-events:none}
.r3-label{position:absolute;left:0;top:0;white-space:nowrap;font:500 14.5px/1.25 system-ui,-apple-system,BlinkMacSystemFont,"Hiragino Sans",sans-serif;color:#ececec;transition:opacity .18s ease;will-change:transform;display:flex;align-items:center;gap:7px}
.r3-label.is-pin,.r3-label.is-readout{padding:4px 9px;border-radius:8px;background:rgba(23,23,23,.86);box-shadow:inset 0 0 0 1px rgba(255,255,255,.12)}
.r3-label.is-callout{max-width:200px;white-space:normal;line-height:1.22;padding:5px 11px 5px 15px;border-radius:7px;background:#2a2a2c;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1),0 4px 14px rgba(0,0,0,.3);overflow:hidden;font-weight:550;letter-spacing:.005em}
.r3-label i{flex:none;width:8px;height:8px;border-radius:50%}
.r3-label.is-callout i{position:absolute;left:0;top:0;bottom:0;width:5px;height:auto;border-radius:0}
.r3-label.is-callout b{font-weight:650;opacity:.72;margin-right:1px}
.r3-stage.is-overlay .r3-label.is-callout{background:var(--r3-tag,#e9f1ff);color:#17181a;box-shadow:0 2px 10px rgba(0,0,0,.28),inset 0 0 0 1px rgba(0,0,0,.06)}
.r3-stage.is-overlay .r3-label.is-pin{background:rgba(250,250,250,.94);color:#17181a;box-shadow:0 2px 10px rgba(0,0,0,.25)}
.r3-stage.is-overlay .r3-label.is-callout{font-weight:600;padding:6px 12px 6px 16px;border-radius:8px}
.r3-stage.is-overlay .r3-label.is-callout.is-dim{opacity:.62}
.r3-stage.is-overlay .r3-lines{filter:drop-shadow(0 0 1px rgba(0,0,0,.75)) drop-shadow(0 1px 2px rgba(0,0,0,.3))}
.r3-stage.is-overlay .r3-hint{display:none}
.r3-timeline{position:absolute;left:50%;bottom:54px;transform:translateX(-50%);display:flex;align-items:center;gap:8px;padding:5px 10px 5px 6px;border-radius:10px;background:rgba(23,23,23,.6);box-shadow:inset 0 0 0 1px rgba(255,255,255,.08);max-width:calc(100% - 24px)}
.r3-timeline[hidden]{display:none!important}
.r3-timeline button{display:grid;place-items:center;width:26px;height:26px;padding:0;border:0;border-radius:7px;background:transparent;color:rgba(236,236,236,.8);cursor:pointer}
.r3-timeline button:hover{background:rgba(255,255,255,.08);color:#fff}
.r3-timeline svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.r3-track{position:relative;display:flex;align-items:center;gap:0;height:26px}
.r3-track i{position:relative;width:26px;height:26px;cursor:pointer;flex:none}
.r3-track i::before{content:"";position:absolute;left:0;right:0;top:12px;height:2px;background:rgba(255,255,255,.16)}
.r3-track i:first-child::before{left:50%}
.r3-track i:last-child::before{right:50%}
.r3-track i::after{content:"";position:absolute;left:9px;top:9px;width:8px;height:8px;border-radius:50%;background:#55555a;box-shadow:0 0 0 2px #232325;transition:background-color .15s ease,transform .15s ease}
.r3-track i.is-done::before{background:rgba(110,168,254,.6)}
.r3-track i.is-done::after{background:#6ea8fe}
.r3-track i.is-now::after{background:#fff;transform:scale(1.35)}
.r3-track i:hover::after{background:#cfe0ff}
.r3-timeline output{font:500 13px/1 system-ui,-apple-system,BlinkMacSystemFont,sans-serif;font-variant-numeric:tabular-nums;color:rgba(236,236,236,.72);min-width:30px;text-align:right}
.r3-label[hidden],.r3-legend[hidden],.r3-params[hidden],.r3-toolbar[hidden]{display:none!important}
.r3-label.is-dim{opacity:.4}
.r3-label.is-readout{font:500 14px/1.25 system-ui,-apple-system,BlinkMacSystemFont,sans-serif;font-variant-numeric:tabular-nums;color:#ececec}
.r3-label.is-tick{font:400 13.5px/1.2 system-ui,-apple-system,BlinkMacSystemFont,sans-serif;color:rgba(236,236,236,.6);text-shadow:0 1px 2px rgba(0,0,0,.5)}
.r3-label.is-axis{font:italic 600 15px/1.2 system-ui,-apple-system,BlinkMacSystemFont,sans-serif;color:#ececec;text-shadow:0 1px 2px rgba(0,0,0,.5)}
.r3-label.is-sign{width:22px;height:22px;justify-content:center;border-radius:50%;font:700 15px/1 system-ui,-apple-system,sans-serif;color:#fff}
.r3-label.is-num{width:22px;height:22px;justify-content:center;border-radius:50%;background:#3a3a3c;box-shadow:inset 0 0 0 1px rgba(255,255,255,.18);font:600 12.5px/1 system-ui,-apple-system,sans-serif;color:#ececec}
.r3-legend{position:absolute;left:12px;right:12px;display:flex;flex-wrap:wrap;gap:6px 14px;pointer-events:none;font:500 14.5px/1.3 system-ui,-apple-system,BlinkMacSystemFont,sans-serif;color:#ececec}
.r3-legend.is-light{color:#17181a}
.r3-legend span{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.r3-legend b{display:inline-grid;place-items:center;width:20px;height:20px;border-radius:50%;background:#3a3a3c;box-shadow:inset 0 0 0 1px rgba(255,255,255,.18);color:#ececec;font:600 12px/1 system-ui,-apple-system,sans-serif}
.r3-toolbar{position:absolute;left:50%;bottom:10px;transform:translateX(-50%);display:flex;align-items:center;gap:2px;padding:3px;border-radius:10px;background:rgba(23,23,23,.6);box-shadow:inset 0 0 0 1px rgba(255,255,255,.08);opacity:.8;transition:opacity .2s ease}
.r3-stage:hover .r3-toolbar,.r3-toolbar:focus-within{opacity:1}
.r3-toolbar button{display:grid;place-items:center;width:30px;height:30px;padding:0;border:0;border-radius:7px;background:transparent;color:rgba(236,236,236,.72);cursor:pointer;transition:background-color .12s ease,color .12s ease}
.r3-toolbar button:hover{background:rgba(255,255,255,.08);color:#ececec}
.r3-toolbar button[aria-pressed="true"]{background:rgba(255,255,255,.14);color:#fff}
.r3-toolbar button:focus-visible{outline:2px solid rgba(110,168,254,.7);outline-offset:1px}
.r3-toolbar svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.r3-toolbar .r3-sep{width:1px;height:18px;margin:0 3px;background:rgba(255,255,255,.1)}
.r3-toolbar input[type=range]{width:86px;margin:0 6px 0 2px;accent-color:#6ea8fe}
.r3-toolbar input[hidden]{display:none}
.r3-params{position:absolute;left:12px;top:12px;display:grid;gap:8px;min-width:196px;max-width:min(270px,46%);padding:10px 12px 12px;border-radius:10px;background:rgba(23,23,23,.86);box-shadow:inset 0 0 0 1px rgba(255,255,255,.12)}
.r3-param{display:grid;grid-template-columns:1fr auto;gap:2px 8px;align-items:center;font:500 14px/1.25 system-ui,-apple-system,BlinkMacSystemFont,sans-serif;color:rgba(236,236,236,.86)}
.r3-param output{font-variant-numeric:tabular-nums;color:#ececec}
.r3-param input{grid-column:1/-1;width:100%;margin:2px 0 0;accent-color:#6ea8fe}
.r3-tip{position:absolute;left:0;top:0;max-width:260px;padding:6px 10px;border-radius:8px;background:rgba(23,23,23,.92);box-shadow:inset 0 0 0 1px rgba(255,255,255,.12),0 6px 18px rgba(0,0,0,.3);font:500 14px/1.35 system-ui,-apple-system,BlinkMacSystemFont,sans-serif;color:#ececec;pointer-events:none;opacity:0;transition:opacity .12s ease;white-space:normal}
.r3-tip.is-on{opacity:1}
.r3-tip small{display:block;margin-top:2px;color:rgba(236,236,236,.68);font-weight:400}
.r3-hint{position:absolute;left:50%;top:12px;transform:translateX(-50%);padding:6px 12px;border-radius:8px;background:rgba(23,23,23,.9);box-shadow:inset 0 0 0 1px rgba(255,255,255,.12);font:500 13.5px/1.2 system-ui,-apple-system,sans-serif;color:#ececec;opacity:0;transition:opacity .2s ease;pointer-events:none;white-space:nowrap}
.r3-hint.is-on{opacity:1}
.r3-error{position:absolute;inset:auto 12px 56px 12px;padding:8px 12px;border-radius:8px;background:rgba(242,119,122,.14);color:#f6a3a5;font:500 13.5px/1.35 system-ui,-apple-system,sans-serif}
.r3-flag{position:absolute;left:0;top:0;will-change:transform;pointer-events:none}
.r3-flag>div{position:relative;white-space:nowrap;padding:1px 10px 3px 13px;border-radius:3px;background:var(--flag-paper,#f7f5ef);color:#25262a;font:400 19px/1.25 "Ren Hand","Patrick Hand","Segoe Print","Bradley Hand",system-ui,sans-serif;letter-spacing:.012em;box-shadow:0 0 0 .5px rgba(0,0,0,.1),0 1px 1.5px rgba(0,0,0,.18),0 4px 12px rgba(0,0,0,.14);transform-origin:50% 100%;overflow:hidden}
.r3-flag>div::before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--flag,#4fae6a)}
.r3-flag b{font-weight:400;opacity:.6;margin-right:1px}
.r3-flag[hidden]{display:none!important}
.r3-flag.is-writing>div{animation:r3-flag-in .18s cubic-bezier(.2,.8,.3,1) both}
.r3-flag.is-writing span{display:inline-block;animation:r3-flag-write var(--write,.3s) ease-out both}
.r3-flag.is-dim>div{opacity:.6}
.r3-flag.is-back>div{animation:r3-flag-back .2s ease-out both}
@keyframes r3-flag-back{from{opacity:0}to{opacity:1}}
.r3-lead{fill:none;stroke-linecap:round}
.r3-lead.is-drawing{animation:r3-lead-draw .26s ease-out both}
@keyframes r3-flag-in{from{opacity:0;transform:var(--from,none) scale(.9)}to{opacity:1}}
@keyframes r3-flag-write{from{opacity:0;transform:translateX(-4px)}to{opacity:1;transform:none}}
.r3-flag.is-side>div{white-space:normal;max-width:124px;line-height:1.12;padding-top:3px;padding-bottom:4px}
@keyframes r3-lead-draw{from{stroke-dashoffset:var(--len,60)}to{stroke-dashoffset:0}}
`;
  // The handwriting face for labels ships with the app (Patrick Hand, OFL).
  const HAND_FONT_URL = (() => {
    try { return new URL("assets/fonts/PatrickHand-Regular.ttf", doc.currentScript?.src || global.location?.href).href; } catch { return "assets/fonts/PatrickHand-Regular.ttf"; }
  })();
  function ensureStyle() {
    if (doc.getElementById("r3-style")) return;
    const style = doc.createElement("style");
    style.id = "r3-style";
    style.textContent = `@font-face{font-family:"Ren Hand";src:url("${HAND_FONT_URL}") format("truetype");font-display:swap}\n${STYLE}`;
    doc.head.appendChild(style);
    try { doc.fonts?.load?.('19px "Ren Hand"'); } catch { /* fonts API missing */ }
  }

  const ICONS = {
    reset: '<svg viewBox="0 0 20 20"><path d="M4 7.5V5.5A1.5 1.5 0 0 1 5.5 4h2M12.5 4h2A1.5 1.5 0 0 1 16 5.5v2M16 12.5v2a1.5 1.5 0 0 1-1.5 1.5h-2M7.5 16h-2A1.5 1.5 0 0 1 4 14.5v-2"/><circle cx="10" cy="10" r="2"/></svg>',
    explode: '<svg viewBox="0 0 20 20"><rect x="7.6" y="7.6" width="4.8" height="4.8" rx="1"/><path d="M10 5.6V2.8M8.6 4.2 10 2.8l1.4 1.4M10 14.4v2.8M8.6 15.8 10 17.2l1.4-1.4M5.6 10H2.8M4.2 8.6 2.8 10l1.4 1.4M14.4 10h2.8M15.8 8.6l1.4 1.4-1.4 1.4"/></svg>',
    section: '<svg viewBox="0 0 20 20"><path d="M3.5 6.5 10 3.2l6.5 3.3v7L10 16.8l-6.5-3.3z"/><path d="M10 3.2v13.6" stroke-dasharray="1.8 1.8"/><path d="M10 10l6.5-3.5" opacity=".55"/></svg>',
    xray: '<svg viewBox="0 0 20 20"><path d="M2.5 10s2.8-5.2 7.5-5.2 7.5 5.2 7.5 5.2-2.8 5.2-7.5 5.2S2.5 10 2.5 10Z"/><circle cx="10" cy="10" r="2.4" stroke-dasharray="1.6 1.4"/></svg>',
    labels: '<svg viewBox="0 0 20 20"><path d="M3.5 10.2V4.5a1 1 0 0 1 1-1h5.7l6.3 6.3-7 7-6-6.6Z"/><circle cx="7" cy="7" r="1.1"/></svg>',
    play: '<svg viewBox="0 0 20 20"><path d="M7 5.2v9.6l7.6-4.8L7 5.2Z" fill="currentColor" stroke="none"/></svg>',
    pause: '<svg viewBox="0 0 20 20"><path d="M7 5.5v9M13 5.5v9" stroke-width="2.2"/></svg>',
    rotate: '<svg viewBox="0 0 20 20"><path d="M16 10a6 6 0 1 1-1.8-4.3"/><path d="M14.6 3.4v2.6H12"/></svg>',
    replay: '<svg viewBox="0 0 20 20"><path d="M4.4 10a5.6 5.6 0 1 0 1.7-4"/><path d="M5.6 2.9v3.4H9"/><path d="M8.6 7.6v4.8l3.8-2.4-3.8-2.4Z" fill="currentColor" stroke="none"/></svg>',
  };

  // ================================================================ geometry kit
  function orientToAxis(geometry, axis, from = "y") {
    if (axis === from) return geometry;
    const THREE = global.THREE;
    const m = new THREE.Matrix4();
    if (from === "y") {
      if (axis === "x") m.makeRotationZ(-Math.PI / 2);
      else if (axis === "z") m.makeRotationX(Math.PI / 2);
    } else if (from === "z") {
      if (axis === "y") m.makeRotationX(-Math.PI / 2);
      else if (axis === "x") m.makeRotationY(Math.PI / 2);
    }
    geometry.applyMatrix4(m);
    return geometry;
  }

  // Merge indexed/non-indexed BufferGeometries that share position+normal (+color).
  function mergeGeometries(list) {
    const THREE = global.THREE;
    const geometries = list.filter(Boolean).map((g) => (g.index ? g : g));
    let vertexCount = 0;
    let indexCount = 0;
    const hasColor = geometries.every((g) => g.getAttribute("color"));
    for (const g of geometries) {
      vertexCount += g.getAttribute("position").count;
      indexCount += g.index ? g.index.count : g.getAttribute("position").count;
    }
    const positions = new Float32Array(vertexCount * 3);
    const normals = new Float32Array(vertexCount * 3);
    const colors = hasColor ? new Float32Array(vertexCount * 3) : null;
    const index = vertexCount > 65535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount);
    let vOffset = 0;
    let iOffset = 0;
    for (const g of geometries) {
      const pos = g.getAttribute("position");
      if (!g.getAttribute("normal")) g.computeVertexNormals();
      const nor = g.getAttribute("normal");
      positions.set(pos.array.subarray(0, pos.count * 3), vOffset * 3);
      normals.set(nor.array.subarray(0, nor.count * 3), vOffset * 3);
      if (colors) colors.set(g.getAttribute("color").array.subarray(0, pos.count * 3), vOffset * 3);
      if (g.index) {
        const src = g.index.array;
        for (let i = 0; i < g.index.count; i += 1) index[iOffset + i] = src[i] + vOffset;
        iOffset += g.index.count;
      } else {
        for (let i = 0; i < pos.count; i += 1) index[iOffset + i] = vOffset + i;
        iOffset += pos.count;
      }
      vOffset += pos.count;
      g.dispose();
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    if (colors) merged.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    merged.setIndex(new THREE.BufferAttribute(index, 1));
    return merged;
  }

  function makeHelixCurve(radius, length, turns, axis = "y") {
    const THREE = global.THREE;
    class Helix extends THREE.Curve {
      getPoint(t, target = new THREE.Vector3()) {
        const angle = t * turns * Math.PI * 2;
        const along = (t - 0.5) * length;
        const a = Math.cos(angle) * radius;
        const b = Math.sin(angle) * radius;
        if (axis === "x") return target.set(along, a, b);
        if (axis === "z") return target.set(a, b, along);
        return target.set(a, along, b);
      }
    }
    return new Helix();
  }

  function capsuleGeometry(radius, length, axis) {
    const THREE = global.THREE;
    const points = [];
    const steps = 12;
    for (let i = 0; i <= steps; i += 1) {
      const a = -Math.PI / 2 + (i / steps) * (Math.PI / 2);
      points.push(new THREE.Vector2(Math.cos(a) * radius, Math.sin(a) * radius - length / 2));
    }
    for (let i = 0; i <= steps; i += 1) {
      const a = (i / steps) * (Math.PI / 2);
      points.push(new THREE.Vector2(Math.cos(a) * radius, Math.sin(a) * radius + length / 2));
    }
    points[0].x = 0;
    points[points.length - 1].x = 0;
    return orientToAxis(new THREE.LatheGeometry(points, 40), axis);
  }

  function pipeGeometry(outer, inner, height, segments, axis) {
    const THREE = global.THREE;
    const h = height / 2;
    const profile = [new THREE.Vector2(inner, -h), new THREE.Vector2(outer, -h), new THREE.Vector2(outer, h), new THREE.Vector2(inner, h), new THREE.Vector2(inner, -h)];
    const geometry = new THREE.LatheGeometry(profile, segments);
    geometry.computeVertexNormals();
    return orientToAxis(geometry, axis);
  }

  // Involute spur gear outline (pressure angle 20°), extruded and centred.
  function gearGeometry({ teeth, module, radius, thickness, hole = 0, axis = "z" }) {
    const THREE = global.THREE;
    const N = Math.max(6, Math.round(teeth));
    const m = module || (2 * radius) / N;
    const rp = (m * N) / 2;
    const alpha = 20 * DEG;
    const rb = rp * Math.cos(alpha);
    const ra = rp + m;
    const rf = Math.max(rp - 1.25 * m, m * 0.5);
    const inv = (a) => Math.tan(a) - a;
    const invP = inv(alpha);
    const halfAt = (r) => {
      const ar = r <= rb ? 0 : Math.acos(rb / r);
      return Math.PI / (2 * N) + invP - inv(ar);
    };
    const shape = new THREE.Shape();
    const steps = 6;
    const startR = Math.max(rb, rf);
    let first = true;
    const pt = (r, a) => {
      const x = r * Math.cos(a);
      const y = r * Math.sin(a);
      if (first) { shape.moveTo(x, y); first = false; } else shape.lineTo(x, y);
    };
    for (let k = 0; k < N; k += 1) {
      const c = (k / N) * Math.PI * 2;
      const pitch = (Math.PI * 2) / N;
      // root arc from the previous tooth to this one
      const rootStart = c - pitch / 2;
      const rootEnd = c - halfAt(startR);
      for (let i = 0; i <= 3; i += 1) pt(rf, rootStart + ((rootEnd - rootStart) * i) / 3);
      if (rf < rb) pt(rb, c - halfAt(rb));
      for (let i = 0; i <= steps; i += 1) { const r = startR + ((ra - startR) * i) / steps; pt(r, c - halfAt(r)); }
      const tipHalf = halfAt(ra);
      for (let i = 1; i < 3; i += 1) pt(ra, c - tipHalf + (2 * tipHalf * i) / 3);
      for (let i = steps; i >= 0; i -= 1) { const r = startR + ((ra - startR) * i) / steps; pt(r, c + halfAt(r)); }
      if (rf < rb) pt(rf, c + halfAt(startR));
      const rootNext = c + pitch / 2;
      for (let i = 1; i <= 3; i += 1) pt(rf, c + halfAt(startR) + ((rootNext - c - halfAt(startR)) * i) / 3);
    }
    if (hole > 0) {
      const path = new THREE.Path();
      path.absarc(0, 0, Math.min(hole, rf * 0.8), 0, Math.PI * 2, true);
      shape.holes.push(path);
    }
    const bevel = Math.min(thickness * 0.08, m * 0.12);
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 12 });
    geometry.translate(0, 0, -thickness / 2);
    geometry.computeVertexNormals();
    return orientToAxis(geometry, axis, "z");
  }

  // A shared soft round shadow texture.
  let shadowTexture = null;
  function contactShadowTexture() {
    if (shadowTexture) return shadowTexture;
    const THREE = global.THREE;
    const canvas = doc.createElement("canvas");
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d");
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, "rgba(0,0,0,0.55)");
    gradient.addColorStop(0.45, "rgba(0,0,0,0.28)");
    gradient.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
    shadowTexture = new THREE.CanvasTexture(canvas);
    return shadowTexture;
  }

  // Cheap value noise for planet surfaces.
  function makeNoise(seed = 1) {
    const perm = new Uint8Array(512);
    let s = seed * 9301 + 49297;
    const rand = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    const p = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i -= 1) { const j = Math.floor(rand() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    for (let i = 0; i < 512; i += 1) perm[i] = p[i & 255];
    const grad = (h, x, y, z) => { const u = h < 8 ? x : y; const v = h < 4 ? y : h === 12 || h === 14 ? x : z; return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); };
    const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    const lerp = (a, b, t) => a + (b - a) * t;
    function noise(x, y, z) {
      const X = Math.floor(x) & 255; const Y = Math.floor(y) & 255; const Z = Math.floor(z) & 255;
      x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
      const u = fade(x); const v = fade(y); const w = fade(z);
      const A = perm[X] + Y; const AA = perm[A] + Z; const AB = perm[A + 1] + Z; const B = perm[X + 1] + Y; const BA = perm[B] + Z; const BB = perm[B + 1] + Z;
      return lerp(lerp(lerp(grad(perm[AA] & 15, x, y, z), grad(perm[BA] & 15, x - 1, y, z), u), lerp(grad(perm[AB] & 15, x, y - 1, z), grad(perm[BB] & 15, x - 1, y - 1, z), u), v),
        lerp(lerp(grad(perm[AA + 1] & 15, x, y, z - 1), grad(perm[BA + 1] & 15, x - 1, y, z - 1), u), lerp(grad(perm[AB + 1] & 15, x, y - 1, z - 1), grad(perm[BB + 1] & 15, x - 1, y - 1, z - 1), u), v), w);
    }
    return (x, y, z, octaves = 4) => {
      let total = 0; let amp = 1; let freq = 1; let norm = 0;
      for (let o = 0; o < octaves; o += 1) { total += noise(x * freq, y * freq, z * freq) * amp; norm += amp; amp *= 0.5; freq *= 2; }
      return total / norm;
    };
  }

  function planetTexture(kind) {
    const THREE = global.THREE;
    const W = 512; const H = 256;
    const canvas = doc.createElement("canvas");
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d");
    const image = ctx.createImageData(W, H);
    const noise = makeNoise(kind === "mars" ? 7 : kind === "moon" ? 3 : kind === "jupiter" ? 11 : 5);
    const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    for (let y = 0; y < H; y += 1) {
      const lat = (0.5 - y / H) * Math.PI;
      for (let x = 0; x < W; x += 1) {
        const lon = (x / W) * Math.PI * 2;
        const px = Math.cos(lat) * Math.cos(lon); const py = Math.sin(lat); const pz = Math.cos(lat) * Math.sin(lon);
        let c;
        if (kind === "earth") {
          const n = noise(px * 1.6 + 3, py * 1.6, pz * 1.6, 5);
          const polar = Math.abs(py) > 0.88 + noise(px * 4, py * 4, pz * 4, 2) * 0.08;
          if (polar) c = hex("#f2f6fa");
          else if (n > 0.06) c = mix(hex("#4f8f45"), hex("#a88b5c"), clamp((n - 0.06) * 3.2 + Math.abs(py) * 0.3, 0, 1));
          else c = mix(hex("#123e74"), hex("#1f63a8"), clamp(1 + n * 4, 0, 1));
        } else if (kind === "mars") {
          const n = noise(px * 2.2, py * 2.2, pz * 2.2, 5);
          c = mix(hex("#7a2e12"), hex("#d0703a"), clamp(0.55 + n * 1.6, 0, 1));
          if (Math.abs(py) > 0.93) c = hex("#f1ece6");
        } else if (kind === "moon") {
          const n = noise(px * 3, py * 3, pz * 3, 5);
          c = mix(hex("#5c5c62"), hex("#c9c9cf"), clamp(0.55 + n * 1.7, 0, 1));
        } else if (kind === "venus") {
          const n = noise(px * 2, py * 6, pz * 2, 4);
          c = mix(hex("#b88a4a"), hex("#ecd3a0"), clamp(0.5 + n * 1.5, 0, 1));
        } else if (kind === "jupiter" || kind === "saturn") {
          const band = Math.sin(py * (kind === "jupiter" ? 22 : 16) + noise(px * 3, py * 3, pz * 3, 3) * 2.4);
          c = kind === "jupiter" ? mix(hex("#8a5a3c"), hex("#efe1c8"), clamp(0.5 + band * 0.5, 0, 1)) : mix(hex("#b89a62"), hex("#f0e2b8"), clamp(0.5 + band * 0.45, 0, 1));
        } else if (kind === "neptune") {
          const band = Math.sin(py * 10 + noise(px * 2, py * 2, pz * 2, 3) * 2);
          c = mix(hex("#1e4fb8"), hex("#5b8def"), clamp(0.5 + band * 0.4, 0, 1));
        } else if (kind === "ice") {
          c = mix(hex("#7fd4df"), hex("#c6f0f4"), clamp(0.5 + noise(px * 2, py * 5, pz * 2, 3), 0, 1));
        } else if (kind === "sun") {
          const n = noise(px * 6, py * 6, pz * 6, 4);
          c = mix(hex("#ff8a00"), hex("#fff3a0"), clamp(0.55 + n * 1.4, 0, 1));
        } else c = hex("#8e8e93");
        const i = (y * W + x) * 4;
        image.data[i] = c[0]; image.data[i + 1] = c[1]; image.data[i + 2] = c[2]; image.data[i + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.encoding = THREE.sRGBEncoding;
    texture.anisotropy = 4;
    return texture;
  }

  // ================================================================ the model
  function create(container, rawSpec, options = {}) {
    const THREE = global.THREE;
    const createdAt = (global.performance?.now?.() ?? Date.now());
    if (!THREE) throw new Error("three.js is not loaded.");
    if (!THREE.OrbitControls) throw new Error("OrbitControls is not loaded.");
    ensureStyle();
    // The handwriting face may arrive after the first layout: measure flags again.
    try { Promise.resolve(doc.fonts?.load?.('19px "Ren Hand"')).then(() => { if (!destroyed) { measured = new Map(); invalidate(60); } }); } catch { /* fonts API missing */ }
    const Spec = global.RenModelSpec;
    const normalized = Spec?.normalizeModelSpec ? Spec.normalizeModelSpec(rawSpec || {}) : { spec: rawSpec || {}, errors: [], warnings: [] };
    if (normalized.errors?.length) throw new Error(`3D model: ${normalized.errors.slice(0, 4).join(" ")}`);
    const spec = normalized.spec;
    const assets = options.assets || {};
    const report = typeof options.onError === "function" ? options.onError : () => {};
    // A part that could not be built is left out and noted (the rest shows).
    const note = typeof options.onNote === "function" ? options.onNote : report;

    // ------------------------------------------------------------ DOM
    const stage = doc.createElement("div");
    stage.className = "r3-stage";
    container.appendChild(stage);
    let width = Math.max(1, Math.round(options.width || container.clientWidth || 640));
    let height = Math.max(1, Math.round(options.height || container.clientHeight || 420));
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "default" });
    renderer.setClearColor(0x000000, 0);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.92;
    renderer.physicallyCorrectLights = false;
    renderer.localClippingEnabled = true;
    stage.appendChild(renderer.domElement);
    renderer.domElement.setAttribute("tabindex", "0");
    renderer.domElement.setAttribute("aria-label", "3D model: drag to rotate, scroll to zoom");
    const lines = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
    lines.setAttribute("class", "r3-lines");
    stage.appendChild(lines);
    const labelLayer = doc.createElement("div");
    labelLayer.className = "r3-labels";
    stage.appendChild(labelLayer);
    const legend = doc.createElement("div");
    legend.className = "r3-legend";
    legend.hidden = true;
    stage.appendChild(legend);
    const tip = doc.createElement("div");
    tip.className = "r3-tip";
    stage.appendChild(tip);
    const hint = doc.createElement("div");
    hint.className = "r3-hint";
    stage.appendChild(hint);

    // ------------------------------------------------------------ scene
    const scene = new THREE.Scene();
    if (spec.background && spec.background !== "none" && spec.background !== "transparent") scene.background = linearColor(spec.background, "#1e1e20");
    const camera = new THREE.PerspectiveCamera(30, width / height, 0.01, 1000);
    camera.position.set(4, 3, 6);
    const controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.09;
    controls.rotateSpeed = 0.85;
    controls.zoomSpeed = 0.9;
    controls.panSpeed = 0.8;
    controls.screenSpacePanning = true;
    controls.enableZoom = false; // enabled while the view is active (see wheel handling)
    controls.autoRotateSpeed = 1.1;
    // Object scenes (kits, solids, assemblies) get a studio environment, a
    // shadow-casting key light and a soft fill; maths plots keep the three
    // cheap lights (no reflections, no shadow pass).
    const Kits = global.RenKits || null;
    const KitSchema = global.RenKitSchema || null;
    const Geo = global.RenGeo || null;
    const Assembly = global.RenAssembly || null;
    const MATH_SHAPES = new Set(["surface", "parametric", "field_lines", "curve", "axes", "grid"]);
    const SCIENCE_SHAPES = new Set(["molecule", "lattice", "atom", "orbital", "dna", "planet", "surface", "parametric", "axes", "field_lines", "protein", "text", "grid", "curve"]);
    const isObjectScene = (list) => !(list || []).some((part) => MATH_SHAPES.has(part.shape)) && (list || []).some((part) => !SCIENCE_SHAPES.has(part.shape));
    let objectScene = isObjectScene(spec.parts);
    // On top of the user's screen (transparent background): pastel tags with
    // dark leader lines that read on any page, and no toolbar or step bar
    // unless the spec asks for controls. Inside the app: graphite tags.
    const transparentBackground = /^(transparent|none|clear)$/i.test(String(spec.background || options.background || ""));
    const overlay = options.theme === "overlay" || spec.theme === "overlay" || spec.theme === "light" || (transparentBackground && options.theme !== "board" && spec.theme !== "board");
    // On a light page the legend's names are dark (the pale ones are for the dark board).
    legend.classList.toggle("is-light", overlay && spec.backdrop !== "dark");
    if (overlay) stage.classList.add("is-overlay");
    if (overlay && spec.controls === undefined) spec.controls = [];
    let pmremTarget = null;
    const Studio = global.RenStudio || null;
    // The studio's reflections turn with the camera (see studio.js).
    const envTurn = { value: new THREE.Matrix3() };
    const envRotation = Boolean(Studio?.patchEnvRotation?.(THREE));
    function ensureEnvironment() {
      if (pmremTarget) return;
      try {
        if (Studio) {
          pmremTarget = Studio.environment(THREE, renderer);
          if (pmremTarget) { scene.environment = pmremTarget.texture; return; }
        }
        if (!THREE.RoomEnvironment) return;
        const pmrem = new THREE.PMREMGenerator(renderer);
        const room = new THREE.RoomEnvironment();
        pmremTarget = pmrem.fromScene(room, 0.04);
        scene.environment = pmremTarget.texture;
        room.traverse((object) => { object.geometry?.dispose?.(); object.material?.dispose?.(); });
        pmrem.dispose();
      } catch (error) { report(`environment lighting failed: ${error?.message || error}`); }
    }
    if (objectScene || (spec.parts || []).some((part) => ["metal", "chrome", "glass", "ceramic"].includes(part.material) || part.shape === "gear" || part.shape === "model")) ensureEnvironment();
    const hemi = new THREE.HemisphereLight(0xffffff, 0x3a3a40, pmremTarget ? 0.2 : 0.55);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff6ea, pmremTarget ? 1.25 : 0.82);
    const KEY_DIR = new THREE.Vector3(-0.42, 1, 0.56).normalize();
    key.position.copy(KEY_DIR).multiplyScalar(10);
    // Key and rim in the viewer's frame (front left above, back right),
    // turned with the camera's azimuth like the studio environment.
    const KEY_VIEW = new THREE.Vector3(-0.62, 1, 0.72).normalize();
    const RIM_VIEW = new THREE.Vector3(0.75, 0.42, -0.8).normalize();
    const keyDirNow = KEY_DIR.clone();
    let studioAzimuth = null;
    const studioTurn = new THREE.Matrix4();
    function studioFollow(force = false) {
      const dir = camera.position.clone().sub(controls.target);
      const azimuth = Math.atan2(dir.x, dir.z);
      if (!force && studioAzimuth != null && Math.abs(azimuth - studioAzimuth) < 0.004) return false;
      studioAzimuth = azimuth;
      studioTurn.makeRotationY(azimuth);
      keyDirNow.copy(KEY_VIEW).applyMatrix4(studioTurn).normalize();
      rim.position.copy(RIM_VIEW).applyMatrix4(studioTurn).multiplyScalar(10).add(controls.target);
      envTurn.value.setFromMatrix4(new THREE.Matrix4().makeRotationY(-azimuth));
      if (lastShadowBox) placeShadow(lastShadowBox);
      return true;
    }
    scene.add(key);
    scene.add(key.target);
    const rim = new THREE.DirectionalLight(0xc8dcff, pmremTarget ? 0.42 : 0.24);
    rim.position.set(6, 3, -5);
    scene.add(rim);
    let shadowsOn = false;
    let ground = null;
    const shadowLight = new THREE.DirectionalLight(0xffffff, 0);
    const SHADOW_DIR = new THREE.Vector3(-0.16, 1, 0.2).normalize();
    scene.add(shadowLight);
    scene.add(shadowLight.target);
    // A soft contact shadow rendered from under the floor (studio.js) when
    // available; else the key light's shadow map on a ground plane.
    let contact = null;
    function ensureShadows() {
      if (shadowsOn || contact || spec.shadow === false) return;
      if (Studio?.createContactShadow) {
        try {
          contact = Studio.createContactShadow(THREE, renderer, { opacity: overlay ? 0.6 : 0.66 });
          contact.plane.material.side = THREE.DoubleSide;
          scene.add(contact.plane);
          return;
        } catch (error) { report(`contact shadow failed: ${error?.message || error}`); contact = null; }
      }
      shadowsOn = true;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      // The shadow comes from an overhead light that adds no light of its
      // own: a short soft shadow under the figure, never a long hard one.
      shadowLight.castShadow = true;
      shadowLight.shadow.mapSize.set(overlay ? 1024 : 2048, overlay ? 1024 : 2048);
      shadowLight.shadow.bias = -0.0005;
      ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: overlay ? 0.15 : 0.2, transparent: true, depthWrite: false }));
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = true;
      ground.userData.noFit = true;
      ground.raycast = () => {};
      ground.renderOrder = -1;
      scene.add(ground);
    }
    if (objectScene) ensureShadows();
    // Object scenes are lit to keep their colours true (no filmic roll-off).
    function lightForObjects() {
      renderer.toneMapping = THREE.LinearToneMapping;
      renderer.toneMappingExposure = 1;
      hemi.intensity = 0.24; key.intensity = 0.8; rim.intensity = 0.26;
    }
    if (objectScene) lightForObjects();
    const world = new THREE.Group();
    world.name = "model";
    if (spec.up === "z") world.rotation.x = -Math.PI / 2;
    // The figure turns on a turntable (the camera and the studio stay put).
    const turntable = new THREE.Group();
    turntable.name = "turntable";
    turntable.add(world);
    scene.add(turntable);
    // Ink outline and seams over object scenes (ink.js); spec.ink overrides.
    let ink = null;
    function inkWanted() { return spec.ink === true || (spec.ink !== false && objectScene && Boolean(global.RenInk3D)); }
    function ensureInk() {
      if (ink || !inkWanted() || !global.RenInk3D) return ink;
      try { ink = global.RenInk3D.create(THREE, renderer, overlay ? {} : { ink: "#141416" }); } catch (error) { report(`ink outline failed: ${error?.message || error}`); ink = null; }
      return ink;
    }
    const inkPerf = { frames: 0, ms: 0 };
    // One frame: the lit scene, then the pen over it.
    const litInfo = { triangles: 0, calls: 0 };
    function drawFrame() {
      if (contact && contactShown) {
        try { contact.update(scene, standingBox(), [shadow, ground]); } catch (error) { report(`contact shadow: ${error?.message || error}`); contactShown = false; }
      }
      renderer.render(scene, camera);
      litInfo.triangles = renderer.info.render.triangles;
      litInfo.calls = renderer.info.render.calls;
      if (!ensureInk()) return;
      const started = nowMs();
      // (the wide shading's reach on screen follows how big the figure is drawn)
      const reach = contentRadius * 0.2;
      const pixelsPer = camera.isOrthographicCamera ? (height * camera.zoom) / Math.max(1e-6, camera.top - camera.bottom) : height / (2 * Math.tan((camera.fov * DEG) / 2) * Math.max(1e-6, camera.position.distanceTo(controls.target)));
      ink.render(scene, camera, { aoRange: Math.max(1e-4, contentRadius * 0.07), wideRange: Math.max(1e-4, reach), wideRadius: clamp(reach * pixelsPer, 8, 72), ...shotInk() });
      // Ghosts of parts still to come: a light pencil outline over the
      // frame, hidden where a solid part stands in front of them.
      if (anyPreview()) {
        if (!ghostInk) { try { ghostInk = global.RenInk3D.create(THREE, renderer, { ink: overlay ? "#3a3d44" : "#55585e", inkStrength: 0.55, halfWidth: 0.9, seamStrength: 0.16, ao: 0, wide: 0 }); } catch { ghostInk = null; } }
        ghostInk?.render(scene, camera, { classify: ghostClass, soft: film.soft.some((v) => v > 0.002) ? film.soft : null });
      }
      inkPerf.frames += 1;
      inkPerf.ms += nowMs() - started;
    }
    let ghostInk = null;
    function ghostClass(mesh) {
      if (mesh.userData.isCap || mesh.userData.noInk) return "hide";
      const record = parts.get(mesh.userData.partId);
      if (record?.preview) return mesh.userData.noFit ? "hide" : "ink";
      return ink?.inkable?.(mesh) ? "occlude" : "hide";
    }
    const sectionPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 1e6);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: contactShadowTexture(), transparent: true, depthWrite: false, opacity: 0.85 }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.userData.noFit = true;
    shadow.renderOrder = -1;
    scene.add(shadow);

    // ------------------------------------------------------------ state
    const params = {};
    for (const [name, def] of Object.entries(spec.params || {})) params[name] = def.value;
    // Formulas read names in lower case: the scope carries both spellings.
    const scope = { t: 0, ...params };
    for (const [name, value] of Object.entries(params)) scope[name.toLowerCase()] = value;
    const exprVars = ["t", ...Object.keys(params)];
    const parts = new Map(); // id → record
    const labels = []; // label entries
    const disposables = new Set();
    const animations = [];
    const importedClips = [];
    let clock = 0;
    let playing = false;
    let explodeAmount = 0;
    let explodeTarget = 0;
    let sectionOn = false;
    let sectionWanted = false;
    let cameraTween = null;
    let sectionAxis = new THREE.Vector3(1, 0, 0);
    let sectionOnly = null;
    let sectionAt = null;
    let xrayKeep = null; // null = off, Set = parts kept solid
    let highlightSet = new Set();
    let highlightStart = 0;
    let labelsOn = spec.labels !== "off";
    let labelFilter = null;
    // While she narrates, tags follow her words: the parts a step builds,
    // moves or focuses keep their tags, the others rest (the Labels button
    // shows them all). At first every tag shows.
    let recentOn = options.narrated === true && spec.labels !== "all";
    let recentLabels = null;
    let isolateSet = null;
    const hiddenSet = new Set();
    let autoRotate = Boolean(spec.autoRotate);
    let destroyed = false;
    let visible = true;
    let frameHandle = 0;
    let lastFrame = nowMs();
    let busyUntil = 0;
    let userMovedCamera = false;
    let viewDirection = null;
    let reserve = { left: 0, right: 0, top: 0, bottom: 0 };
    let contentRadius = 1;
    let paletteIndex = 0;
    const tweens = new Set();
    const nextColor = () => PALETTE[paletteIndex++ % PALETTE.length];
    const geometryCache = new Map();

    function track(object) {
      if (object) disposables.add(object);
      return object;
    }

    // ------------------------------------------------------------ materials
    // Colour words on physical objects become the tones of real materials
    // (painted steel, rubber, timber); concept scenes keep the UI palette.
    function toneOf(value, fallback) {
      if (objectScene && Studio && value != null && typeof value === "string" && !value.trim().startsWith("#")) {
        const real = Studio.realTone(value);
        if (real) return real;
      }
      return cssColor(value, fallback);
    }
    function studioReady(mat) {
      if (!envRotation || !("envMap" in mat) || mat.isMeshBasicMaterial || mat.isMeshLambertMaterial) return mat;
      mat.defines = { ...(mat.defines || {}), REN_ENV_ROT: "" };
      const previous = mat.onBeforeCompile;
      mat.onBeforeCompile = (shader, r) => {
        shader.uniforms.renEnvRot = envTurn;
        if (typeof previous === "function" && previous !== THREE.Material.prototype.onBeforeCompile) previous(shader, r);
      };
      return mat;
    }

    // ------------------------------------------------------------ materials
    function material(part, overrides = {}) {
      const preset = overrides.material || part.material || "plastic";
      const css = toneOf(overrides.color || part.color || (preset === "metal" ? "steel" : preset === "chrome" ? "chrome" : preset === "glass" ? "glass" : preset === "skin" ? "skin" : preset === "wood" ? "wood" : preset === "rubber" && objectScene ? "rubber" : null) || nextColor());
      const color = linearColor(css);
      let mat;
      const base = { color };
      // Cheap shading where it looks the same (matte is Lambert); painted
      // and rubber surfaces get the physical extras (clearcoat, sheen).
      switch (preset) {
        case "matte": mat = new THREE.MeshLambertMaterial({ ...base }); break;
        case "metal": mat = new THREE.MeshStandardMaterial({ ...base, roughness: objectScene ? 0.34 : 0.3, metalness: objectScene ? 0.92 : 1, envMapIntensity: objectScene ? 1 : 1.15 }); break;
        case "chrome": mat = new THREE.MeshStandardMaterial({ ...base, roughness: 0.08, metalness: 1, envMapIntensity: 1.3 }); break;
        case "glass": mat = new THREE.MeshStandardMaterial({ ...base, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.22, envMapIntensity: 1.6, depthWrite: false, side: THREE.DoubleSide }); if (Studio?.GLASS_EDGE) { mat.onBeforeCompile = Studio.GLASS_EDGE; mat.customProgramCacheKey = () => "ren-glass"; } break;
        case "glow": mat = new THREE.MeshStandardMaterial({ ...base, emissive: color.clone(), emissiveIntensity: objectScene ? 0.42 : 0.55, roughness: 0.5, metalness: 0 }); if (objectScene) mat.color.multiplyScalar(0.6); break;
        case "ghost": mat = new THREE.MeshLambertMaterial({ ...base, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }); break;
        case "wire": mat = new THREE.MeshBasicMaterial({ ...base, wireframe: true, transparent: true, opacity: 0.75 }); break;
        case "skin": mat = new THREE.MeshStandardMaterial({ ...base, roughness: 0.6, metalness: 0 }); break;
        case "rubber": mat = objectScene ? new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.82, metalness: 0, sheen: linearColor(mixCss(css, "#ffffff", 0.35)) }) : new THREE.MeshLambertMaterial({ ...base }); break;
        case "paint": mat = new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.5, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.14 }); break;
        case "wood": mat = new THREE.MeshStandardMaterial({ ...base, roughness: 0.72, metalness: 0 }); break;
        case "ceramic": mat = new THREE.MeshStandardMaterial({ ...base, roughness: 0.24, metalness: 0 }); break;
        case "copper":
        case "gold": mat = new THREE.MeshStandardMaterial({ ...base, roughness: 0.26, metalness: 1, envMapIntensity: 1.2 }); break;
        case "pcb": mat = new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.42, metalness: 0.05, clearcoat: objectScene ? 0.55 : 0, clearcoatRoughness: 0.3 }); break;
        case "chip": mat = new THREE.MeshStandardMaterial({ ...base, roughness: 0.48, metalness: 0.05 }); break;
        case "tissue": mat = new THREE.MeshStandardMaterial({ ...base, roughness: 0.42, metalness: 0 }); break;
        case "decal": mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false }); break;
        default: mat = new THREE.MeshStandardMaterial({ ...base, roughness: 0.42, metalness: 0 }); break;
      }
      // Diffuse surfaces take less of the bright studio environment, so colours stay saturated.
      if ("envMapIntensity" in mat && !["metal", "chrome", "glass", "gold", "copper"].includes(preset)) mat.envMapIntensity = objectScene ? (preset === "matte" || preset === "rubber" ? 0.34 : preset === "pcb" || preset === "tissue" ? 0.62 : preset === "paint" ? 0.55 : 0.46) : (preset === "matte" || preset === "rubber" ? 0.45 : 0.6);
      if (overrides.map) { mat.map = overrides.map; track(overrides.map); }
      const opacity = typeof part.opacity === "number" ? part.opacity : overrides.opacity;
      if (typeof opacity === "number" && opacity < 1) { mat.transparent = true; mat.opacity = opacity; mat.depthWrite = false; }
      if (part.flat || overrides.flat) mat.flatShading = true;
      if (part.emissive) { mat.emissive = part.emissive === true ? color.clone() : linearColor(part.emissive); mat.emissiveIntensity = 0.6; }
      if (overrides.double || overrides.side === "double") mat.side = THREE.DoubleSide;
      if (overrides.vertexColors) mat.vertexColors = true;
      mat.userData.preset = preset;
      if (part.cut !== false && overrides.cut !== false) mat.clippingPlanes = [sectionPlane];
      else mat.clippingPlanes = [];
      if (part.cutaway && overrides.cut !== false) {
        const record = parts.get(part.id);
        if (record) { if (!record.cutPlane) record.cutPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e6); mat.clippingPlanes = [...mat.clippingPlanes, record.cutPlane]; }
      }
      mat.userData.base = { opacity: mat.opacity, transparent: mat.transparent, depthWrite: mat.depthWrite, emissive: mat.emissive ? mat.emissive.clone() : null, emissiveIntensity: mat.emissiveIntensity ?? 0 };
      mat.userData.css = css;
      if (preset !== "glass") studioReady(mat);
      track(mat);
      return mat;
    }

    // Fused solids (shape:"solid", ren3d/solid.js and solid-view.js): their
    // named regions ("heart.aorta") stand beside the parts wherever a part id works.
    const solidView = global.RenSolidView && global.RenSolid && global.RenSolidSpec ? global.RenSolidView.create(THREE, global.RenSolid, global.RenSolidSpec, {
      material, track, wake: () => invalidate(400), tone: (css) => toneOf(css), mix: mixCss, linear: (css) => linearColor(css),
      addMesh: (record, mesh) => { mesh.userData.partId = record.id; record.meshes.push(mesh); if (!mesh.material.transparent) record.solids.push(mesh); castShadows(mesh, record); },
    }) : null;
    // What stands on the floor: the solid parts drawn now. (With the ghosts of
    // parts to come, dots on their way and hidden parts counted in, the floor
    // lay far below and the shadow hung there as a loose smudge.)
    function standingBox() {
      const box = new THREE.Box3(); const own = new THREE.Box3(); let low = Infinity; let dip = Infinity; const budget = sampleBudget();
      for (const record of parts.values()) {
        if (!record.visible || record.preview || TRAVELLERS.has(record.spec.shape)) continue;
        // (the lowest point of its own surface: the box of a leaning tube hangs well below it)
        const samples = record.solids.length ? silhouetteSamples(record, budget) : [];
        const m = record.node.matrixWorld.elements; const cut = record.cutPlane;
        for (const p of samples) {
          const y = m[1] * p.x + m[5] * p.y + m[9] * p.z + m[13];
          if (y < low && !(cut && cut.distanceToPoint(probe.copy(p).applyMatrix4(record.node.matrixWorld)) < 0)) low = y;
        }
        // (what swells may reach lower than it does now)
        if (record.book) for (const region of record.book.values()) {
          const swell = Math.max(0, ...(region.beats || []).map((beat) => (beat.type === "fill" || beat.type === "pulse" || beat.type === "wave" ? beat.amount : 0)));
          if (!swell || region.absent || !region.region.centre) continue;
          const [x, y, z] = region.region.centre; dip = Math.min(dip, m[1] * x + m[5] * y + m[9] * z + m[13] - (region.region.radius || 0) * (1 + swell) * Math.hypot(m[1], m[5], m[9]));
        }
        for (const mesh of record.meshes) {
          const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
          if (!mesh.isMesh || !mesh.visible || mesh.userData.noFit || (mat?.transparent && (mat.opacity ?? 1) < 0.5)) continue;
          if (mesh.isInstancedMesh || !mesh.geometry) { box.union(objectBox(mesh)); continue; }
          if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
          box.union(own.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld));
        }
      }
      if (box.isEmpty()) return objectBox(world);
      if (low > box.min.y && low < box.max.y) box.min.y = low;
      if (dip < box.min.y) box.min.y = dip;
      return box;
    }
    const probe = new THREE.Vector3();
    const recordOf = (id) => parts.get(id) || solidView?.regions.get(id) || null;
    const baseId = (id) => { const text = String(id); return parts.has(text) ? text : text.split(".")[0]; };
    const inSet = (set, id) => set.has(id) || set.has(baseId(id));
    const owns = (object, id) => object.userData.partId === id || object.userData.regionRef === id || onGroup(object.userData.partId, id);
    // A group draws nothing itself: what hangs on it stands for it.
    function onGroup(partId, id) {
      const group = parts.get(id);
      if (!group || group.meshes.length || !group.children.length) return false;
      for (let cursor = parts.get(partId)?.parent; cursor; cursor = cursor.parent) if (cursor === group) return true;
      return false;
    }
    function standIn(record) {
      if (record.region || record.meshes.length || !record.children?.length) return record;
      for (const child of record.children) { if (!child.visible || child.preview) continue; const own = standIn(child); if (own.meshes.length) return own; }
      return record;
    }
    // A part's box where it is drawn (a region's is its own skin's, not its whole solid's).
    function drawnBox(record, box = new THREE.Box3()) {
      if (!record.region) return subtreeBox(record, box);
      const own = ownBox(record);
      return own.isEmpty() ? box : box.union(own.applyMatrix4(record.node.matrixWorld));
    }

    function meshOf(geometry, mat, record, { solid = true, edges = false } = {}) {
      track(geometry);
      const mesh = new THREE.Mesh(geometry, mat);
      mesh.userData.partId = record.id;
      record.meshes.push(mesh);
      if (solid && !mat.transparent) record.solids.push(mesh);
      if (edges || record.spec.edges) addEdges(mesh, record);
      castShadows(mesh, record);
      return mesh;
    }

    // Solid parts throw and take the key light's shadow (plots and see-through parts do not).
    function castShadows(mesh, record) {
      const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const seeThrough = !mat || mat.transparent || mat.wireframe || mat.isMeshBasicMaterial;
      const science = SCIENCE_SHAPES.has(record.spec.shape) && record.spec.shape !== "text";
      mesh.castShadow = !seeThrough && !science && record.spec.shadow !== false;
      // Only the ground takes the key's shadow: a hard self-shadow on a small
      // figure reads as dirt (contact darkening comes from the ink pass).
      mesh.receiveShadow = !seeThrough && !science && !objectScene;
    }

    // ------------------------------------------------------------ kits
    // Units: how many scene units make a millimetre (kits size their small
    // details from it). Given by "units", else read off the model's size.
    function unitsPerMm() {
      const units = String(spec.units || "").toLowerCase();
      if (units === "mm") return 1;
      if (units === "cm") return 0.1;
      if (units === "m") return 0.001;
      if (units === "in" || units === "inch" || units === "inches") return 1 / 25.4;
      const board = (spec.parts || []).find((part) => part.shape === "pcb" && Array.isArray(part.size));
      if (board) return Math.max(1e-4, Number(board.size[0]) / 85) > 0.5 ? 1 : Math.max(1e-4, Number(board.size[0]) / 85);
      let span = 0;
      const visit = (value, depth) => { if (typeof value === "number" && Number.isFinite(value)) span = Math.max(span, Math.abs(value)); else if (Array.isArray(value) && depth < 3) for (const item of value.slice(0, 40)) visit(item, depth + 1); };
      for (const part of spec.parts || []) for (const field of ["size", "at", "radius", "path", "stations", "balls", "span", "length"]) visit(part[field], 0);
      return span > 0 ? span / 60 : 1;
    }
    let mmScale = null;

    function rampColor(colormap, css, t) {
      if (colormap && COLORMAPS[colormap]) return colormapAt(colormap, t);
      const low = linearColor("#2a3040");
      return low.lerp(linearColor(css || "#6ea8fe"), 0.12 + 0.88 * clamp(t, 0, 1));
    }

    // The side of its parent a part at "at" is nearest: connectors open outward.
    function outwardFace(part) {
      const target = part.on ? parts.get(part.on) : part.parent ? parts.get(part.parent) : null;
      if (!target || !Array.isArray(part.at)) return null;
      const box = ownBox(target);
      if (box.isEmpty()) return null;
      const size = box.getSize(new THREE.Vector3());
      const x = Number(part.at[0]) || 0;
      const z = part.on ? Number(part.at[1]) || 0 : Number(part.at[2]) || 0;
      const rx = x / Math.max(1e-6, size.x / 2); const rz = z / Math.max(1e-6, size.z / 2);
      if (Math.max(Math.abs(rx), Math.abs(rz)) < 0.45) return null;
      return Math.abs(rx) >= Math.abs(rz) ? (rx >= 0 ? "+x" : "-x") : (rz >= 0 ? "+z" : "-z");
    }

    function buildKit(part, record) {
      if (!Kits || !Geo) throw new Error("the kit library is not loaded.");
      if (mmScale == null) mmScale = unitsPerMm();
      const built = Kits.build(part, { mm: mmScale, doc, css: toneOf, ramp: rampColor, autoFace: outwardFace(part) });
      if (!built || !built.pieces?.length) throw new Error("nothing could be built from these values.");
      const cache = new Map();
      record.sub = {};
      for (const [name, def] of Object.entries(built.nodes || {})) {
        const group = new THREE.Group();
        group.name = `${record.id}.${name}`;
        if (def.matrix) def.matrix.decompose(group.position, group.quaternion, group.scale);
        record.node.add(group);
        record.sub[name] = group;
      }
      for (const item of built.pieces) {
        // The part's own material wins over a kit's plain surfaces (plastic,
        // tissue), and a see-through one (ghost, glass, wire) over any piece.
        const preset = part.material && !item.decal && ((["plastic", "tissue"].includes(item.material) && !item.name) || ["ghost", "glass", "wire"].includes(part.material)) ? part.material : item.material;
        const keyOfMat = `${preset}|${item.color}|${item.opacity ?? ""}|${item.map ? item.map.uuid : ""}|${item.double ? 1 : 0}`;
        let mat = cache.get(keyOfMat);
        if (!mat) { mat = material(part, { material: preset, color: item.color, opacity: item.opacity, map: item.map || null, double: item.double }); cache.set(keyOfMat, mat); }
        track(item.geometry);
        let mesh;
        if (item.instances) {
          mesh = new THREE.InstancedMesh(item.geometry, mat, item.instances.length);
          item.instances.forEach((matrix, i) => mesh.setMatrixAt(i, item.matrix ? item.matrix.clone().multiply(matrix) : matrix));
          mesh.instanceMatrix.needsUpdate = true;
          if (item.colors) {
            item.colors.forEach((color, i) => mesh.setColorAt(i, color));
            if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
          }
        } else {
          mesh = new THREE.Mesh(item.geometry, mat);
          if (item.matrix) item.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
        }
        mesh.userData.partId = record.id;
        record.meshes.push(mesh);
        if (!mat.transparent && !item.decal) record.solids.push(mesh);
        if (item.decal) { mesh.raycast = () => {}; mesh.userData.noFit = true; mesh.renderOrder = 3; }
        else if (!item.noShadow) castShadows(mesh, record);
        (item.name && record.sub[item.name] ? record.sub[item.name] : record.node).add(mesh);
      }
      record.drivers = {};
      for (const [name, driver] of Object.entries(built.drivers || {})) {
        record.drivers[name] = { value: Number(driver.value) || 0, home: Number(driver.value) || 0, apply: driver.apply };
        try { driver.apply(record.drivers[name].value, record.sub); } catch { /* a kit without that node */ }
      }
      record.anchors = built.anchors || {};
    }

    // A thin part (a coating, a plate, a road, a board, a label sheet) is
    // drawn over a surface it lies flush on instead of flickering through
    // it; of two thin parts on one another the later one wins.
    let thinParts = 0;
    function settleThin(record) {
      if (!record.meshes.length || SCIENCE_SHAPES.has(record.spec.shape)) return;
      const size = ownBox(record).getSize(new THREE.Vector3());
      const dims = [size.x, size.y, size.z].sort((a, b) => a - b);
      if (!(dims[2] > 0) || dims[0] / dims[2] > 0.06) return;
      const level = Math.min(8, (thinParts += 1));
      for (const mesh of record.meshes) {
        for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          if (!mat || mat.polygonOffset || mat.transparent) continue;
          mat.polygonOffset = true;
          mat.polygonOffsetFactor = -1;
          mat.polygonOffsetUnits = -2 * level;
        }
      }
    }

    // The box of a part's own geometry in its own frame (child parts left out).
    function ownBox(record, box = new THREE.Box3()) {
      const tmp = new THREE.Box3();
      const m = new THREE.Matrix4();
      const rel = new THREE.Matrix4();
      record.node.updateMatrixWorld(true);
      const inverse = new THREE.Matrix4().copy(record.node.matrixWorld).invert();
      for (const mesh of record.meshes) {
        if (mesh.userData.noFit || !mesh.geometry) continue;
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        mesh.updateMatrixWorld(true);
        rel.multiplyMatrices(inverse, mesh.matrixWorld);
        if (mesh.isInstancedMesh) {
          for (let i = 0; i < mesh.count; i += 1) { mesh.getMatrixAt(i, m); tmp.copy(mesh.geometry.boundingBox).applyMatrix4(m).applyMatrix4(rel); box.union(tmp); }
        } else { tmp.copy(mesh.geometry.boundingBox).applyMatrix4(rel); box.union(tmp); }
      }
      return box;
    }

    // Where a part rests in the model's frame: the place the model gave it
    // (with the assembly's fixes), along its parents. Not where a pop-in
    // (shrunk, dropping from above), an animation, a timeline step or the
    // explode has it this frame: what sits inside or touches what is judged
    // here, never on a pose in passing.
    const restScratch = new THREE.Matrix4();
    const steadyPos = new THREE.Vector3();
    const steadyQuat = new THREE.Quaternion();
    const steadyEuler = new THREE.Euler();
    // staged: with the explode and the lesson's step moves (a part slid out,
    // a lid turned open) but still without motion of its own (bob, rock, a
    // driven slider), which is what flags are laid out from.
    function restMatrix(record, out = new THREE.Matrix4(), staged = false) {
      out.identity();
      for (let node = record.node; node && node !== world; node = node.parent) {
        const owner = parts.get(node.userData.partId);
        if (owner && owner.node === node) {
          if (staged) {
            steadyPos.copy(owner.basePosition).addScaledVector(owner.explodeVector, explodeAmount).add(owner.offPos);
            steadyQuat.copy(owner.baseQuaternion);
            if (owner.offRot.lengthSq() > 0) steadyQuat.multiply(new THREE.Quaternion().setFromEuler(steadyEuler.set(owner.offRot.x * DEG, owner.offRot.y * DEG, owner.offRot.z * DEG, "XYZ")));
            restScratch.compose(steadyPos, steadyQuat, owner.baseScale);
          } else restScratch.compose(owner.basePosition, owner.baseQuaternion, owner.baseScale);
        } else { node.updateMatrix(); restScratch.copy(node.matrix); }
        out.premultiply(restScratch);
      }
      return out;
    }
    function restBox(record) {
      const box = ownBox(record);
      return box.isEmpty() ? box : box.applyMatrix4(restMatrix(record));
    }

    function addEdges(mesh, record) {
      const geometry = mesh.geometry;
      const count = geometry.index ? geometry.index.count / 3 : geometry.getAttribute("position").count / 3;
      if (count > 60000) return;
      const edges = new THREE.LineSegments(track(new THREE.EdgesGeometry(geometry, 28)), track(new THREE.LineBasicMaterial({ color: 0x101012, transparent: true, opacity: 0.55, clippingPlanes: record.spec.cut !== false ? [sectionPlane] : null })));
      edges.userData.partId = record.id;
      edges.raycast = () => {};
      mesh.add(edges);
      record.lines.push(edges);
    }

    // ------------------------------------------------------------ part builders
    function addSubLabel(record, text, local, options = {}) {
      labels.push({ id: `${record.id}:${labels.length}`, partId: record.id, text, kind: options.kind || "callout", color: options.color || null, local: local.clone(), object: options.object || record.node, sub: true, order: labels.length });
    }

    function buildPrimitive(part, record) {
      const node = record.node;
      const dims = (key, fallback) => {
        const value = part[key];
        if (typeof value === "number") return value;
        if (typeof value === "string") return compileNumber(value, Object.keys(params), fallback)(scope);
        return fallback;
      };
      const vec = (value, fallback) => (Array.isArray(value) ? value.map((item, i) => (typeof item === "number" ? item : compileNumber(item, Object.keys(params), fallback[i])(scope))) : fallback);
      let geometry = null;
      let options = {};
      switch (part.shape) {
        case "box": {
          const [w, h, d] = vec(part.size, [1, 1, 1]).map((v) => Math.max(1e-4, v));
          const r = Math.min(dims("round", 0), Math.min(w, h, d) / 2 - 1e-4);
          geometry = r > 0 && THREE.RoundedBoxGeometry ? new THREE.RoundedBoxGeometry(w, h, d, 4, r) : new THREE.BoxGeometry(w, h, d);
          break;
        }
        case "sphere": geometry = new THREE.SphereGeometry(Math.max(1e-4, dims("radius", 0.5)), 48, 32); break;
        case "cylinder": {
          const r = dims("radius", 0.5);
          const top = part.radiusTop != null ? dims("radiusTop", r) : r;
          const bottom = part.radiusBottom != null ? dims("radiusBottom", r) : r;
          const h = dims("height", 1);
          const segments = part.segments || 48;
          const hollow = part.hollow === "auto" ? Math.max(top, bottom) * 0.78 : part.hollow != null ? dims("hollow", 0) : 0;
          if (hollow > 0 && hollow < Math.max(top, bottom)) { geometry = pipeGeometry(Math.max(top, bottom), hollow, h, segments, part.axis || "y"); options = { double: false }; }
          else geometry = orientToAxis(new THREE.CylinderGeometry(top, bottom, h, segments, 1, Boolean(part.open)), part.axis || "y");
          if (part.open) options.double = true;
          break;
        }
        case "cone": geometry = orientToAxis(new THREE.ConeGeometry(Math.max(1e-4, dims("radius", 0.5)), dims("height", 1), part.segments || 48), part.axis || "y"); break;
        case "capsule": geometry = capsuleGeometry(Math.max(1e-4, dims("radius", 0.3)), Math.max(0, dims("length", 1)), part.axis || "y"); break;
        case "torus": geometry = orientToAxis(new THREE.TorusGeometry(dims("radius", 1), dims("tube", 0.25), 24, 96, dims("arc", 360) * DEG), part.axis || "y", "z"); break;
        case "ring": geometry = orientToAxis(new THREE.RingGeometry(dims("inner", 0.5), dims("outer", 1), 96, 1, 0, dims("arc", 360) * DEG), part.axis || "y", "z"); options.double = true; break;
        case "disc": geometry = orientToAxis(new THREE.CircleGeometry(dims("radius", 1), 96), part.axis || "y", "z"); options.double = true; break;
        case "plane": { const [w, d] = vec(part.size, [2, 2]); geometry = orientToAxis(new THREE.PlaneGeometry(w, d), part.axis || "y", "z"); options.double = true; break; }
        case "polyhedron": {
          const r = dims("radius", 1);
          const detail = part.detail || 0;
          geometry = part.kind === "tetra" ? new THREE.TetrahedronGeometry(r, detail) : part.kind === "octa" ? new THREE.OctahedronGeometry(r, detail) : part.kind === "dodeca" ? new THREE.DodecahedronGeometry(r, detail) : part.kind === "cube" ? new THREE.BoxGeometry((2 * r) / Math.sqrt(3), (2 * r) / Math.sqrt(3), (2 * r) / Math.sqrt(3)) : new THREE.IcosahedronGeometry(r, detail);
          options.edges = part.edges !== false;
          break;
        }
        case "helix": {
          const turns = dims("turns", 6);
          const length = part.pitch != null ? dims("pitch", 0.2) * turns : dims("length", 2);
          geometry = new THREE.TubeGeometry(makeHelixCurve(dims("radius", 0.5), length, turns, part.axis || "y"), Math.max(48, Math.round(turns * 28)), dims("wire", 0.05), 10, false);
          break;
        }
        case "gear": geometry = gearGeometry({ teeth: dims("teeth", 20), module: part.module != null ? dims("module", 0.1) : 0, radius: dims("radius", 1), thickness: dims("thickness", 0.25), hole: dims("hole", 0), axis: part.axis || "z" }); if (part.material == null) options.material = "metal"; break;
        default: break;
      }
      if (!geometry) return;
      const mat = material(part, options);
      const mesh = meshOf(geometry, mat, record, { edges: options.edges });
      node.add(mesh);
      // Sizes that follow slider params: rebuild just this geometry (same colour).
      record.rebuildSelf = part.dynamic ? () => {
        node.remove(mesh);
        mesh.geometry.dispose();
        for (const list of [record.meshes, record.solids]) { const i = list.indexOf(mesh); if (i >= 0) list.splice(i, 1); }
        for (const cap of mesh.children.filter((child) => record.caps.includes(child))) record.caps.splice(record.caps.indexOf(cap), 1);
        record.capsBuilt = false;
        buildPrimitive({ ...part, color: mat.userData.css }, record);
        if (sectionOn) ensureCaps();
      } : null;
    }

    function buildTube(part, record) {
      const points = part.path.map((p) => new THREE.Vector3(Number(p[0]) || 0, Number(p[1]) || 0, Number(p[2]) || 0));
      if (points.length < 2) return;
      const curve = part.smooth === false && points.length > 2
        ? new THREE.CurvePath() : new THREE.CatmullRomCurve3(points, Boolean(part.closed), "centripetal", 0.5);
      if (curve.curves) for (let i = 1; i < points.length; i += 1) curve.add(new THREE.LineCurve3(points[i - 1], points[i]));
      const geometry = new THREE.TubeGeometry(curve, Math.min(800, Math.max(24, points.length * 12)), part.radius || 0.05, 12, Boolean(part.closed));
      record.node.add(meshOf(geometry, material(part), record));
    }

    function buildLathe(part, record) {
      const points = part.profile.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y));
      const geometry = new THREE.LatheGeometry(points, part.segments || 72, 0, (part.arc || 360) * DEG);
      if (!part.arc || part.arc >= 360) Geo?.outward?.(geometry);
      geometry.computeVertexNormals();
      record.node.add(meshOf(geometry, material(part, { double: true }), record));
    }

    function buildExtrude(part, record) {
      const shape = new THREE.Shape(part.outline.map(([x, y]) => new THREE.Vector2(x, y)));
      for (const hole of part.holes || []) if (hole.length >= 3) shape.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y))));
      const bevel = part.bevel || 0;
      const geometry = new THREE.ExtrudeGeometry(shape, { depth: part.depth || 0.2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 16 });
      geometry.translate(0, 0, -(part.depth || 0.2) / 2);
      geometry.computeVertexNormals();
      orientToAxis(geometry, part.axis || "z", "z");
      record.node.add(meshOf(geometry, material(part), record));
    }

    function arrowParts(from, to, radius, head, color, record, part, double = false) {
      const dir = new THREE.Vector3().subVectors(to, from);
      const length = dir.length();
      if (length < 1e-6) return;
      dir.normalize();
      const r = radius || (objectScene ? length * 0.045 : clamp(length * 0.022, 0.006, 0.08 * Math.max(1, length)));
      const headLength = Math.min(length * 0.42, head || Math.max(r * 5.5, length * 0.16));
      const headRadius = r * 2.6;
      const shaftLength = Math.max(1e-4, length - headLength * (double ? 2 : 1));
      const mat = material(part, { color });
      const group = new THREE.Group();
      const shaft = meshOf(new THREE.CylinderGeometry(r, r, shaftLength, 20), mat, record);
      shaft.position.y = (double ? headLength : 0) + shaftLength / 2;
      group.add(shaft);
      const tipGeo = new THREE.ConeGeometry(headRadius, headLength, 28);
      const tip = meshOf(tipGeo, mat, record);
      tip.position.y = length - headLength / 2;
      group.add(tip);
      if (double) {
        const back = meshOf(new THREE.ConeGeometry(headRadius, headLength, 28), mat, record);
        back.rotation.x = Math.PI;
        back.position.y = headLength / 2;
        group.add(back);
      }
      group.position.copy(from);
      group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      record.node.add(group);
      record.anchor = to.clone();
    }

    function buildArrow(part, record) {
      const vars = Object.keys(params);
      const from = new THREE.Vector3(...part.from.map((v, i) => compileNumber(v, exprVars, 0)(scope)));
      const to = new THREE.Vector3(...part.to.map((v, i) => compileNumber(v, exprVars, 0)(scope)));
      arrowParts(from, to, part.radius, part.head, part.color || nextColor(), record, part, part.double);
      const dynamic = [...part.from, ...part.to].some((v) => typeof v === "string");
      if (dynamic) {
        record.update = () => {
          // Re-aim the arrow when its ends follow t or params.
          const a = new THREE.Vector3(...part.from.map((v) => compileNumber(v, exprVars, 0)(scope)));
          const b = new THREE.Vector3(...part.to.map((v) => compileNumber(v, exprVars, 0)(scope)));
          const group = record.node.children[record.node.children.length - 1];
          if (!group) return;
          const dir = new THREE.Vector3().subVectors(b, a);
          const length = dir.length();
          if (length < 1e-6) { group.visible = false; return; }
          group.visible = true;
          group.position.copy(a);
          group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
          const scale = length / (record.baseLength || length);
          record.baseLength = record.baseLength || length;
          group.scale.set(1, scale, 1);
          record.anchor = b.clone();
        };
        record.dependsOnT = [...part.from, ...part.to].some((v) => usesName(v, "t"));
      }
    }

    function buildLine(part, record, pointsOverride = null) {
      const points = (pointsOverride || part.points).map((p) => (p.isVector3 ? p : new THREE.Vector3(Number(p[0]) || 0, Number(p[1]) || 0, Number(p[2]) || 0)));
      if (points.length < 2) return;
      let total = 0;
      for (let i = 1; i < points.length; i += 1) total += points[i].distanceTo(points[i - 1]);
      const color = part.color || "#f5f5f7";
      if (part.dashed) {
        const geometry = track(new THREE.BufferGeometry().setFromPoints(part.closed ? [...points, points[0]] : points));
        const line = new THREE.Line(geometry, track(new THREE.LineDashedMaterial({ color: linearColor(color), dashSize: total / 60, gapSize: total / 90, clippingPlanes: part.cut !== false ? [sectionPlane] : null })));
        line.computeLineDistances();
        line.userData.partId = record.id;
        record.node.add(line);
        record.lines.push(line);
        return;
      }
      const radius = part.width || Math.max(0.006, total * 0.0035);
      const curve = new THREE.CurvePath();
      for (let i = 1; i < points.length; i += 1) curve.add(new THREE.LineCurve3(points[i - 1], points[i]));
      if (part.closed) curve.add(new THREE.LineCurve3(points[points.length - 1], points[0]));
      const geometry = new THREE.TubeGeometry(curve, Math.min(1600, Math.max(8, points.length * 4)), radius, 8, false);
      record.node.add(meshOf(geometry, material(part, { color, material: part.material || "matte" }), record, { solid: false }));
      if (part.arrow) arrowParts(points[points.length - 2], points[points.length - 1].clone().add(points[points.length - 1].clone().sub(points[points.length - 2]).setLength(radius * 8)), radius, radius * 9, color, record, part);
    }

    function buildCurve(part, record) {
      const vars = ["u", ...Object.keys(params)];
      const fns = part.xyz.map((source) => compileNumber(source, vars, 0));
      const samples = part.samples || 240;
      const [u0, u1] = part.u;
      const points = [];
      for (let i = 0; i <= samples; i += 1) {
        const u = u0 + ((u1 - u0) * i) / samples;
        const s = { ...scope, u };
        const [x, y, z] = fns.map((fn) => fn(s));
        if (![x, y, z].every(Number.isFinite)) continue;
        points.push(part.up === "z" ? new THREE.Vector3(x, z, -y) : new THREE.Vector3(x, y, z));
      }
      if (points.length < 2) throw new Error(`part "${part.id}": the curve has no finite points over u ${u0}…${u1}.`);
      const curve = new THREE.CatmullRomCurve3(points, false, "centripetal", 0.5);
      const geometry = new THREE.TubeGeometry(curve, Math.min(1600, points.length * 2), part.width || 0.025, 10, false);
      record.node.add(meshOf(geometry, material(part, { material: part.material || "plastic" }), record, { solid: false }));
      if (part.arrow) {
        const a = points[points.length - 2];
        const b = points[points.length - 1];
        const r = part.width || 0.025;
        arrowParts(a, b.clone().add(b.clone().sub(a).setLength(r * 9)), r, r * 9, part.color || "#f5f5f7", record, part);
      }
      record.anchor = points[Math.floor(points.length * 0.62)].clone();
      if (Object.keys(params).some((name) => part.xyz.some((src) => usesName(src, name)))) record.rebuildOnParams = true;
    }

    // ---------------------------------------------------- molecule
    function buildMolecule(part, record) {
      let atoms = (part.atoms || []).map((atom) => ({ ...atom, info: element(atom.el) }));
      if (!atoms.length) throw new Error(`part "${part.id}": the molecule has no atoms (was "${part.compound || part.cid}" found?).`);
      const style = part.style || "ball_and_stick";
      const scale = part.atomScale || 1;
      // Centre the molecule on its own origin.
      const center = atoms.reduce((acc, atom) => acc.add(new THREE.Vector3(...atom.at)), new THREE.Vector3()).multiplyScalar(1 / atoms.length);
      let bonds = part.bonds && part.bonds.length ? part.bonds.slice() : inferBonds(atoms);
      if (part.hydrogens === false) {
        const keep = atoms.map((atom) => atom.el !== "H");
        const remap = [];
        let next = 0;
        keep.forEach((k, i) => { remap[i] = k ? next++ : -1; });
        bonds = bonds.filter(([a, b]) => keep[a] && keep[b]).map(([a, b, o]) => [remap[a], remap[b], o]);
        atoms = atoms.filter((_, i) => keep[i]);
      }
      const positions = atoms.map((atom) => new THREE.Vector3(...atom.at).sub(center));
      const radiusOf = (atom) => (style === "space_filling" ? atom.info.vdw : style === "stick" || style === "wireframe" ? 0.16 : Math.max(0.2, atom.info.vdw * 0.24)) * scale;
      const bondRadius = (style === "stick" ? 0.16 : style === "wireframe" ? 0.05 : 0.105) * scale;
      // Atoms: one instanced mesh per element.
      const byElement = new Map();
      atoms.forEach((atom, index) => {
        if (!byElement.has(atom.el)) byElement.set(atom.el, []);
        byElement.get(atom.el).push(index);
      });
      const detail = atoms.length > 600 ? [16, 12] : atoms.length > 120 ? [24, 16] : [36, 24];
      const sphere = track(new THREE.SphereGeometry(1, detail[0], detail[1]));
      const matrix = new THREE.Matrix4();
      record.instances = [];
      for (const [el, indexes] of byElement) {
        const mat = material(part, { color: element(el).color, material: part.material || (style === "space_filling" ? "plastic" : "plastic") });
        const mesh = new THREE.InstancedMesh(sphere, mat, indexes.length);
        indexes.forEach((atomIndex, i) => {
          const r = radiusOf(atoms[atomIndex]);
          matrix.makeScale(r, r, r).setPosition(positions[atomIndex]);
          mesh.setMatrixAt(i, matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
        mesh.userData.partId = record.id;
        mesh.userData.atomIndexes = indexes;
        record.meshes.push(mesh);
        record.solids.push(mesh);
        record.node.add(mesh);
        record.instances.push(mesh);
      }
      // Bonds: half-coloured cylinders, instanced; double/triple bonds offset.
      if (style !== "space_filling" && bonds.length) {
        const cylinder = track(new THREE.CylinderGeometry(1, 1, 1, style === "wireframe" ? 6 : 14, 1, true));
        const segments = [];
        const neighbor = new Map();
        for (const [a, b] of bonds) {
          if (!neighbor.has(a)) neighbor.set(a, []);
          if (!neighbor.has(b)) neighbor.set(b, []);
          neighbor.get(a).push(b);
          neighbor.get(b).push(a);
        }
        for (const [a, b, order] of bonds) {
          const pa = positions[a];
          const pb = positions[b];
          if (!pa || !pb) continue;
          const axis = new THREE.Vector3().subVectors(pb, pa);
          const lines = order >= 3 ? 3 : order >= 2 ? 2 : order === 1.5 ? 2 : 1;
          let offsetDir = new THREE.Vector3();
          if (lines > 1) {
            const other = (neighbor.get(a) || []).find((n) => n !== b) ?? (neighbor.get(b) || []).find((n) => n !== a);
            const ref = other != null ? new THREE.Vector3().subVectors(positions[other], pa) : new THREE.Vector3(0, 0, 1);
            offsetDir = new THREE.Vector3().crossVectors(axis, ref).cross(axis).normalize();
            if (offsetDir.lengthSq() < 1e-6) offsetDir = new THREE.Vector3(1, 0, 0).cross(axis).normalize();
          }
          const spread = bondRadius * 2.3;
          const offsets = lines === 1 ? [0] : lines === 2 ? [-spread / 2, spread / 2] : [-spread, 0, spread];
          offsets.forEach((offset, i) => {
            const shift = offsetDir.clone().multiplyScalar(offset);
            const thin = lines > 1 ? 0.62 : 1;
            const aromaticSecond = order === 1.5 && i === 1;
            const mid = new THREE.Vector3().addVectors(pa, pb).multiplyScalar(0.5);
            segments.push({ from: pa.clone().add(shift), to: mid.clone().add(shift), color: atoms[a].info.color, r: bondRadius * thin * (aromaticSecond ? 0.7 : 1) });
            segments.push({ from: mid.clone().add(shift), to: pb.clone().add(shift), color: atoms[b].info.color, r: bondRadius * thin * (aromaticSecond ? 0.7 : 1) });
          });
        }
        const mat = material(part, { color: "#ffffff", material: "plastic" });
        const mesh = new THREE.InstancedMesh(cylinder, mat, segments.length);
        const up = new THREE.Vector3(0, 1, 0);
        const q = new THREE.Quaternion();
        segments.forEach((segment, i) => {
          const dir = new THREE.Vector3().subVectors(segment.to, segment.from);
          const length = dir.length();
          q.setFromUnitVectors(up, dir.normalize());
          matrix.compose(new THREE.Vector3().addVectors(segment.from, segment.to).multiplyScalar(0.5), q, new THREE.Vector3(segment.r, length, segment.r));
          mesh.setMatrixAt(i, matrix);
          mesh.setColorAt(i, linearColor(segment.color));
        });
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.userData.partId = record.id;
        record.meshes.push(mesh);
        record.node.add(mesh);
      }
      // Element badges / atom labels.
      const labelAtoms = part.elements === true || (part.elements !== false && atoms.length <= 14 && !atoms.some((atom) => atom.label));
      atoms.forEach((atom, index) => {
        if (atom.label) addSubLabel(record, atom.label, positions[index], { kind: "callout" });
        else if (labelAtoms && part.features !== false && atom.el !== "H") addSubLabel(record, atom.el, positions[index], { kind: "pin" });
      });
      record.anchor = positions.reduce((best, p) => (p.y > best.y ? p : best), positions[0]).clone();
    }

    function inferBonds(atoms) {
      const bonds = [];
      const n = atoms.length;
      const cell = 2.2;
      const grid = new Map();
      const keyOf = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
      atoms.forEach((atom, i) => {
        const k = keyOf(...atom.at);
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(i);
      });
      for (let i = 0; i < n; i += 1) {
        const [x, y, z] = atoms[i].at;
        const cx = Math.floor(x / cell); const cy = Math.floor(y / cell); const cz = Math.floor(z / cell);
        for (let dx = -1; dx <= 1; dx += 1) for (let dy = -1; dy <= 1; dy += 1) for (let dz = -1; dz <= 1; dz += 1) {
          for (const j of grid.get(`${cx + dx},${cy + dy},${cz + dz}`) || []) {
            if (j <= i) continue;
            const d = Math.hypot(atoms[j].at[0] - x, atoms[j].at[1] - y, atoms[j].at[2] - z);
            const limit = (atoms[i].info.cov + atoms[j].info.cov) * 1.15;
            if (d > 0.4 && d < limit) bonds.push([i, j, 1]);
          }
        }
      }
      return bonds;
    }

    // ---------------------------------------------------- lattice
    function buildLattice(part, record) {
      const type = part.lattice || "fcc";
      const defaults = LATTICE_DEFAULTS[type] || LATTICE_DEFAULTS.fcc;
      const elements = (part.elements && part.elements.length ? part.elements : defaults.elements).slice();
      while (elements.length < defaults.elements.length) elements.push(defaults.elements[elements.length]);
      const a = part.a || defaults.a;
      const [nx, ny, nz] = part.cells || [1, 1, 1];
      const atoms = [];
      if (type === "hcp") {
        const c = part.c || defaults.c || a * 1.633;
        for (let layer = 0; layer <= nz; layer += 1) {
          const y0 = layer * c;
          atoms.push({ p: new THREE.Vector3(0, y0, 0), s: 0 });
          for (let k = 0; k < 6; k += 1) atoms.push({ p: new THREE.Vector3(a * Math.cos(k * Math.PI / 3), y0, a * Math.sin(k * Math.PI / 3)), s: 0 });
          if (layer < nz) for (const ang of [30, 150, 270]) atoms.push({ p: new THREE.Vector3((a / Math.sqrt(3)) * Math.cos(ang * DEG), y0 + c / 2, (a / Math.sqrt(3)) * Math.sin(ang * DEG)), s: 0 });
        }
      } else {
        const basis = latticeBasis(type);
        const eps = 1e-6;
        const seen = new Set();
        for (let i = 0; i <= nx; i += 1) for (let j = 0; j <= ny; j += 1) for (let k = 0; k <= nz; k += 1) {
          for (const [bx, by, bz, s] of basis) {
            const x = i + bx; const y = j + by; const z = k + bz;
            if (x > nx + eps || y > ny + eps || z > nz + eps) continue;
            const key = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
            if (seen.has(key)) continue;
            seen.add(key);
            atoms.push({ p: new THREE.Vector3(x * a, z * a, y * a), s });
          }
        }
      }
      const center = new THREE.Box3().setFromPoints(atoms.map((atom) => atom.p)).getCenter(new THREE.Vector3());
      for (const atom of atoms) atom.p.sub(center);
      const style = part.style || "ball_and_stick";
      const [nnFactor, rule] = LATTICE_BONDS[type] || [0.5, "any"];
      const nn = type === "hcp" ? a : nnFactor * a;
      const ionic = elements.every((el) => IONIC[el]) && elements.length > 1;
      const radiusOf = (s) => {
        const el = elements[s] || elements[0];
        const touching = nn / 2;
        if (style === "space_filling") return ionic ? IONIC[el] * (nn / (IONIC[elements[0]] + IONIC[elements[1] || elements[0]])) : touching;
        if (style === "points") return nn * 0.09;
        return ionic ? IONIC[el] * 0.3 : Math.min(touching * 0.42, element(el).cov * 0.5 + 0.05);
      };
      const sphere = track(atoms.length > 400 ? new THREE.SphereGeometry(1, 16, 12) : atoms.length > 120 ? new THREE.SphereGeometry(1, 22, 16) : new THREE.SphereGeometry(1, 28, 20));
      const matrix = new THREE.Matrix4();
      elements.forEach((el, s) => {
        const list = atoms.filter((atom) => atom.s === s);
        if (!list.length) return;
        const color = ({ Na: "#a675f2", Cl: "#30d158", Cs: "#8f56c9", Ca: "#ffb340", F: "#90e050", Zn: "#7d80b0", S: "#ffd60a", O: "#ff453a", Ti: "#bfc2c7" })[el] || element(el).color;
        const mesh = new THREE.InstancedMesh(sphere, material(part, { color, material: part.material || "plastic" }), list.length);
        const r = radiusOf(s);
        list.forEach((atom, i) => { matrix.makeScale(r, r, r).setPosition(atom.p); mesh.setMatrixAt(i, matrix); });
        mesh.instanceMatrix.needsUpdate = true;
        mesh.userData.partId = record.id;
        record.meshes.push(mesh);
        record.solids.push(mesh);
        record.node.add(mesh);
        if (part.features !== false) {
          const sample = list.reduce((best, atom) => (atom.p.y + atom.p.z * 0.3 > best.p.y + best.p.z * 0.3 ? atom : best), list[0]);
          const charge = ionic || type === "perovskite" || type === "fluorite" || type === "zincblende" ? ION_CHARGE[el] || "" : "";
          addSubLabel(record, `${el}${charge ? charge.replace("+", "⁺").replace("2⁺", "²⁺").replace("4⁺", "⁴⁺").replace("−", "⁻").replace("2⁻", "²⁻") : ""}`, sample.p.clone(), { color });
        }
      });
      // Bonds between nearest neighbours.
      const wantBonds = part.bonds != null ? part.bonds : ["nacl", "cscl", "diamond", "zincblende", "perovskite", "fluorite"].includes(type) && style === "ball_and_stick";
      if (wantBonds) {
        const pairs = [];
        const tol = nn * 0.04;
        for (let i = 0; i < atoms.length; i += 1) for (let j = i + 1; j < atoms.length; j += 1) {
          const d = atoms[i].p.distanceTo(atoms[j].p);
          if (Math.abs(d - nn) > tol) continue;
          if (rule === "mixed" && atoms[i].s === atoms[j].s) continue;
          if (rule === "B-O" && !((atoms[i].s === 1 && atoms[j].s === 2) || (atoms[i].s === 2 && atoms[j].s === 1))) continue;
          pairs.push([atoms[i].p, atoms[j].p]);
        }
        if (pairs.length) {
          const cylinder = track(new THREE.CylinderGeometry(1, 1, 1, 10, 1, true));
          const mesh = new THREE.InstancedMesh(cylinder, material(part, { color: "#c7c7cc", material: "matte" }), pairs.length);
          const up = new THREE.Vector3(0, 1, 0);
          const q = new THREE.Quaternion();
          const r = nn * 0.035;
          pairs.forEach(([p, q2], i) => {
            const dir = new THREE.Vector3().subVectors(q2, p);
            const length = dir.length();
            q.setFromUnitVectors(up, dir.normalize());
            matrix.compose(new THREE.Vector3().addVectors(p, q2).multiplyScalar(0.5), q, new THREE.Vector3(r, length, r));
            mesh.setMatrixAt(i, matrix);
          });
          mesh.instanceMatrix.needsUpdate = true;
          mesh.userData.partId = record.id;
          record.meshes.push(mesh);
          record.node.add(mesh);
        }
      }
      // Unit-cell edges.
      if (part.cellEdges !== false && type !== "hcp") {
        const positions = [];
        for (let i = 0; i <= nx; i += 1) for (let j = 0; j <= ny; j += 1) for (let k = 0; k <= nz; k += 1) {
          const p = new THREE.Vector3(i * a, k * a, j * a).sub(center);
          if (i < nx) positions.push(p.x, p.y, p.z, p.x + a, p.y, p.z);
          if (k < nz) positions.push(p.x, p.y, p.z, p.x, p.y + a, p.z);
          if (j < ny) positions.push(p.x, p.y, p.z, p.x, p.y, p.z + a);
        }
        const geometry = track(new THREE.BufferGeometry());
        geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
        const edges = new THREE.LineSegments(geometry, track(new THREE.LineBasicMaterial({ color: linearColor("#d1d1d6"), transparent: true, opacity: 0.55, clippingPlanes: [sectionPlane] })));
        edges.userData.partId = record.id;
        record.node.add(edges);
        record.lines.push(edges);
        if (part.features !== false) addSubLabel(record, `Unit cell · a = ${formatNumber(a)} Å`, new THREE.Vector3(a * nx, 0, 0).sub(center).add(new THREE.Vector3(-a / 2, -a * 0.02, 0)), { color: "#d1d1d6" });
      }
    }

    // ---------------------------------------------------- Bohr atom
    function buildAtom(part, record) {
      const info = element(part.element);
      const charge = part.charge || 0;
      const electrons = Math.max(0, info.z - charge);
      const shells = part.shells && part.shells.length ? part.shells : shellsFor(info.symbol, electrons);
      const neutrons = part.neutrons != null ? part.neutrons : Math.max(0, Math.round(info.mass) - info.z);
      const nucleons = info.z + neutrons;
      const nucleonR = 0.07;
      const nucleusR = nucleonR * 1.25 * Math.cbrt(Math.max(1, nucleons)) + 0.02;
      const node = record.node;
      if (nucleons <= 80 && part.nucleus !== "sphere") {
        // Packed protons and neutrons: points of a Fibonacci ball, closest first.
        const pts = [];
        const total = nucleons;
        for (let i = 0; i < total; i += 1) {
          const r = nucleusR * 0.9 * Math.cbrt((i + 0.5) / total);
          const phi = Math.acos(1 - (2 * (i + 0.5)) / total);
          const theta = Math.PI * (1 + Math.sqrt(5)) * i;
          pts.push(new THREE.Vector3(r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta)));
        }
        const sphere = track(new THREE.SphereGeometry(nucleonR, 20, 14));
        const protons = new THREE.InstancedMesh(sphere, material(part, { color: "#ff453a", material: "plastic" }), info.z);
        const neutronMesh = neutrons > 0 ? new THREE.InstancedMesh(sphere, material(part, { color: "#a8adb5", material: "plastic" }), neutrons) : null;
        const matrix = new THREE.Matrix4();
        let pi = 0; let ni = 0;
        // Protons spread evenly through the nucleus (Bresenham interleave).
        pts.forEach((p, i) => {
          matrix.makeTranslation(p.x, p.y, p.z);
          const proton = Math.floor(((i + 1) * info.z) / nucleons) > Math.floor((i * info.z) / nucleons);
          if (proton && pi < info.z) protons.setMatrixAt(pi++, matrix);
          else if (neutronMesh && ni < neutrons) neutronMesh.setMatrixAt(ni++, matrix);
        });
        for (const mesh of [protons, neutronMesh].filter(Boolean)) {
          mesh.instanceMatrix.needsUpdate = true;
          mesh.userData.partId = record.id;
          record.meshes.push(mesh);
          record.solids.push(mesh);
          node.add(mesh);
        }
      } else {
        node.add(meshOf(new THREE.SphereGeometry(nucleusR, 40, 28), material(part, { color: "#ff6b5e" }), record));
      }
      // Shells lie in a plane facing the viewer, tipped back a little so they read as orbits.
      const tilt = new THREE.Group();
      tilt.rotation.x = Math.PI / 2 - 0.42;
      tilt.rotation.z = 0.08;
      node.add(tilt);
      record.shellGroups = [];
      const ringMat = track(new THREE.MeshBasicMaterial({ color: linearColor("#aeb4bd"), transparent: true, opacity: 0.55, clippingPlanes: [sectionPlane] }));
      const electronMat = material(part, { color: "#2f8cff", material: "plastic" });
      electronMat.emissive = linearColor("#0a84ff");
      electronMat.emissiveIntensity = 0.35;
      electronMat.userData.base.emissive = electronMat.emissive.clone();
      electronMat.userData.base.emissiveIntensity = 0.35;
      const electronGeo = track(new THREE.SphereGeometry(0.062, 18, 12));
      shells.forEach((count, index) => {
        const r = nucleusR + 0.5 + index * 0.48;
        const ring = new THREE.Mesh(track(new THREE.TorusGeometry(r, 0.006, 6, 160)), ringMat);
        ring.rotation.x = Math.PI / 2;
        ring.raycast = () => {};
        tilt.add(ring);
        const holder = new THREE.Group();
        tilt.add(holder);
        for (let e = 0; e < count; e += 1) {
          const angle = (e / count) * Math.PI * 2 + index * 0.6;
          const electron = new THREE.Mesh(electronGeo, electronMat);
          electron.position.set(Math.cos(angle) * r, 0, Math.sin(angle) * r);
          electron.userData.partId = record.id;
          holder.add(electron);
          record.meshes.push(electron);
        }
        record.shellGroups.push({ holder, speed: 0.55 / (index + 1) });
        if (part.features !== false && count) addSubLabel(record, `Shell ${index + 1} (${SHELL_NAMES[index]}) · ${count} e⁻`, new THREE.Vector3(r * Math.cos(-0.9), 0, r * Math.sin(-0.9)), { object: tilt, color: "#64d2ff" });
      });
      if (part.features !== false) addSubLabel(record, `Nucleus · ${info.z} p⁺, ${neutrons} n⁰`, new THREE.Vector3(0, nucleusR * 0.8, 0), { color: "#ff6b5e" });
      record.anchor = new THREE.Vector3(0, nucleusR, 0);
      if (part.spin !== false) {
        record.dependsOnT = true;
        record.update = (t) => { for (const shell of record.shellGroups) shell.holder.rotation.y = -t * shell.speed * Math.PI * 2 * 0.35; };
      }
      record.info = `${info.symbol} · Z = ${info.z} · ${formatNumber(info.mass)} u`;
    }

    // ---------------------------------------------------- orbital
    const ANGULAR = {
      s: () => 1,
      px: (x) => x, py: (x, y) => y, pz: (x, y, z) => z,
      dxy: (x, y) => x * y, dxz: (x, y, z) => x * z, dyz: (x, y, z) => y * z,
      dx2y2: (x, y) => (x * x - y * y) / 2, dz2: (x, y, z) => (3 * z * z - 1) / (2 * Math.sqrt(3)),
      fz3: (x, y, z) => z * (5 * z * z - 3), fxz2: (x, y, z) => x * (5 * z * z - 1), fyz2: (x, y, z) => y * (5 * z * z - 1),
      fxyz: (x, y, z) => x * y * z, fzx2y2: (x, y, z) => z * (x * x - y * y), fxx23y2: (x, y) => x * (x * x - 3 * y * y), fy3x2y2: (x, y) => y * (3 * x * x - y * y),
    };
    function buildOrbital(part, record) {
      const fn = ANGULAR[part.orbital] || ANGULAR.pz;
      const size = part.size || 1;
      const geometry = new THREE.SphereGeometry(1, 160, 96);
      const pos = geometry.getAttribute("position");
      const colors = new Float32Array(pos.count * 3);
      const [pc, nc] = (part.colors && part.colors.length === 2 ? part.colors : ["#0a84ff", "#ff9f0a"]).map((c) => linearColor(c));
      let max = 0;
      const values = new Float32Array(pos.count);
      for (let i = 0; i < pos.count; i += 1) {
        // three (x, y, z) → chemistry (x, -z, y): chemistry z is up.
        const tx = pos.getX(i); const ty = pos.getY(i); const tz = pos.getZ(i);
        const value = fn(tx, -tz, ty);
        values[i] = value;
        max = Math.max(max, Math.abs(value));
      }
      for (let i = 0; i < pos.count; i += 1) {
        const r = part.orbital === "s" ? size : (Math.abs(values[i]) / (max || 1)) * size * 1.25;
        pos.setXYZ(i, pos.getX(i) * r, pos.getY(i) * r, pos.getZ(i) * r);
        const c = values[i] >= 0 ? pc : nc;
        colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
      }
      geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      geometry.computeVertexNormals();
      const mat = material(part, { color: "#ffffff", vertexColors: true, opacity: 0.92, double: true });
      mat.depthWrite = true;
      mat.userData.base.depthWrite = true;
      const mesh = meshOf(geometry, mat, record, { solid: false });
      record.node.add(mesh);
      // Radial nodes (2s, 3p…) as faint inner shells.
      const l = { s: 0, p: 1, d: 2, f: 3 }[part.orbital[0]];
      const radialNodes = Math.max(0, (part.n || l + 1) - l - 1);
      for (let k = 1; k <= Math.min(2, radialNodes); k += 1) {
        const shell = meshOf(new THREE.SphereGeometry(size * (0.28 + 0.2 * k), 48, 32), material(part, { color: "#e5e5ea", material: "ghost", opacity: 0.16, double: true }), record, { solid: false });
        record.node.add(shell);
      }
      const nucleus = meshOf(new THREE.SphereGeometry(size * 0.035, 20, 14), material(part, { color: "#ffffff", material: "glow" }), record);
      record.node.add(nucleus);
      if (part.axes !== false) {
        const L = size * 1.55;
        const axisMat = track(new THREE.LineBasicMaterial({ color: linearColor("#8e8e93"), transparent: true, opacity: 0.7 }));
        const geo = track(new THREE.BufferGeometry());
        geo.setAttribute("position", new THREE.Float32BufferAttribute([-L, 0, 0, L, 0, 0, 0, -L, 0, 0, L, 0, 0, 0, -L, 0, 0, L], 3));
        const axes = new THREE.LineSegments(geo, axisMat);
        axes.raycast = () => {};
        record.node.add(axes);
        addSubLabel(record, "x", new THREE.Vector3(L * 1.04, 0, 0), { kind: "axis" });
        addSubLabel(record, "y", new THREE.Vector3(0, 0, -L * 1.04), { kind: "axis" });
        addSubLabel(record, "z", new THREE.Vector3(0, L * 1.04, 0), { kind: "axis" });
      }
      if (part.features !== false && part.orbital !== "s") {
        // Phase signs on the biggest lobes.
        let bestPos = null; let bestNeg = null;
        for (let i = 0; i < pos.count; i += 1) {
          if (values[i] > 0 && (!bestPos || values[i] > bestPos.v)) bestPos = { v: values[i], i };
          if (values[i] < 0 && (!bestNeg || values[i] < bestNeg.v)) bestNeg = { v: values[i], i };
        }
        const at = (i, k) => new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).multiplyScalar(k);
        if (bestPos) addSubLabel(record, "+", at(bestPos.i, 0.55), { kind: "sign", color: "#0a84ff" });
        if (bestNeg) addSubLabel(record, "−", at(bestNeg.i, 0.55), { kind: "sign", color: "#ff9f0a" });
      }
      // The label points at the tip of the biggest lobe.
      let tip = 0;
      for (let i = 0; i < pos.count; i += 1) if (values[i] > values[tip]) tip = i;
      record.anchor = part.orbital === "s" ? new THREE.Vector3(0, size, 0) : new THREE.Vector3(pos.getX(tip), pos.getY(tip), pos.getZ(tip)).multiplyScalar(0.96);
    }

    // ---------------------------------------------------- DNA
    function buildDna(part, record) {
      const pairs = part.pairs || 21;
      const bases = "ATGC";
      const sequence = part.sequence || Array.from({ length: pairs }, (_, i) => bases[(i * 7 + (i >> 1) * 3 + 1) % 4]).join("");
      const complement = { A: "T", T: "A", G: "C", C: "G" };
      const R = 10; const rise = 3.38; const twist = 34.3 * DEG; const phase = 140 * DEG;
      const length = (pairs - 1) * rise;
      const node = new THREE.Group();
      // Turned by the model, or one part of a bigger figure: the helix stands
      // along y as built, so "rotate" means what it says. Alone, it lies
      // along the view's longer side.
      const placed = (Array.isArray(part.rotate) && part.rotate.some((v) => Number(v))) || (spec.parts || []).some((other) => other !== part && !SCIENCE_SHAPES.has(other.shape) && !["flow", "link", "arrow", "group"].includes(other.shape));
      const vertical = part.orientation ? part.orientation === "vertical" : placed || height > width * 1.1;
      if (!vertical) node.rotation.z = -Math.PI / 2;
      record.node.add(node);
      const total = (pairs - 1) * twist;
      class Strand extends THREE.Curve {
        constructor(offset) { super(); this.offset = offset; }
        getPoint(t, target = new THREE.Vector3()) {
          const angle = t * total + this.offset;
          return target.set(R * Math.cos(angle), t * length - length / 2, R * Math.sin(angle));
        }
      }
      const strandColors = ["#5e5ce6", "#bf5af2"];
      [0, phase].forEach((offset, s) => {
        const geometry = new THREE.TubeGeometry(new Strand(offset), Math.max(60, pairs * 10), 1.15, 10, false);
        node.add(meshOf(geometry, material(part, { color: strandColors[s], material: "plastic" }), record));
      });
      const BASE_COLORS = { A: "#30d158", T: "#ff453a", G: "#ffd60a", C: "#64d2ff" };
      const slab = track(new THREE.BoxGeometry(1, 0.7, 2.4));
      const byBase = { A: [], T: [], G: [], C: [] };
      const matrix = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const up = new THREE.Vector3(1, 0, 0);
      for (let i = 0; i < pairs; i += 1) {
        const y = i * rise - length / 2;
        const a1 = i * twist;
        const a2 = a1 + phase;
        const p1 = new THREE.Vector3(R * 0.9 * Math.cos(a1), y, R * 0.9 * Math.sin(a1));
        const p2 = new THREE.Vector3(R * 0.9 * Math.cos(a2), y, R * 0.9 * Math.sin(a2));
        const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
        const base1 = sequence[i] || "A";
        const base2 = complement[base1] || "T";
        for (const [from, base] of [[p1, base1], [p2, base2]]) {
          const dir = new THREE.Vector3().subVectors(mid, from);
          const len = Math.max(0.5, dir.length() - 0.45);
          q.setFromUnitVectors(up, dir.normalize());
          matrix.compose(from.clone().add(dir.clone().multiplyScalar(len / 2)), q, new THREE.Vector3(len, 1, 1));
          byBase[base].push(matrix.clone());
        }
      }
      for (const [base, list] of Object.entries(byBase)) {
        if (!list.length) continue;
        const mesh = new THREE.InstancedMesh(slab, material(part, { color: BASE_COLORS[base], material: "plastic" }), list.length);
        list.forEach((m, i) => mesh.setMatrixAt(i, m));
        mesh.instanceMatrix.needsUpdate = true;
        mesh.userData.partId = record.id;
        record.meshes.push(mesh);
        record.solids.push(mesh);
        node.add(mesh);
      }
      if (part.phosphates) {
        const sphere = track(new THREE.SphereGeometry(1.4, 16, 12));
        const mesh = new THREE.InstancedMesh(sphere, material(part, { color: "#ff9f0a" }), pairs * 2);
        let k = 0;
        for (let i = 0; i < pairs; i += 1) for (const offset of [0, phase]) {
          const angle = i * twist + offset;
          matrix.makeTranslation(R * Math.cos(angle), i * rise - length / 2, R * Math.sin(angle));
          mesh.setMatrixAt(k++, matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
        mesh.userData.partId = record.id;
        record.meshes.push(mesh);
        node.add(mesh);
      }
      if (part.features !== false) {
        const mid = Math.floor(pairs / 2);
        const y = mid * rise - length / 2;
        const a1 = mid * twist;
        const pairIndex = (() => { for (let d = 0; d < pairs; d += 1) for (const i of [mid + d, mid - d]) if (i >= 0 && i < pairs && "AT".includes(sequence[i])) return i; return mid; })();
        const ya = pairIndex * rise - length / 2;
        const aa = pairIndex * twist;
        const pairMid = new THREE.Vector3(R * 0.9 * (Math.cos(aa) + Math.cos(aa + phase)) / 2, ya, R * 0.9 * (Math.sin(aa) + Math.sin(aa + phase)) / 2);
        addSubLabel(record, "Sugar–phosphate backbone", new THREE.Vector3(R * Math.cos(a1 + 0.35 * twist), y + 0.35 * rise, R * Math.sin(a1 + 0.35 * twist)), { object: node, color: strandColors[0] });
        addSubLabel(record, `Base pair (${sequence[pairIndex]}–${complement[sequence[pairIndex]]})`, pairMid, { object: node, color: BASE_COLORS[sequence[pairIndex]] });
        const minorAngle = a1 + phase / 2;
        const majorAngle = a1 + phase + (Math.PI * 2 - phase) / 2;
        addSubLabel(record, "Minor groove", new THREE.Vector3(R * 1.02 * Math.cos(minorAngle), y + rise * 2, R * 1.02 * Math.sin(minorAngle)), { object: node });
        addSubLabel(record, "Major groove", new THREE.Vector3(R * 1.02 * Math.cos(majorAngle), y - rise * 2, R * 1.02 * Math.sin(majorAngle)), { object: node });
      }
      record.anchor = new THREE.Vector3(0, 0, R);
      record.info = `B-DNA · ${pairs} base pairs · 3.4 Å rise · 10.5 bp per turn`;
    }

    // ---------------------------------------------------- planet
    function buildPlanet(part, record) {
      const preset = PLANETS[part.preset] || PLANETS.earth;
      const layers = (part.layers && part.layers.length ? part.layers : preset.layers).map((layer, i, list) => ({ ...layer, color: layer.color || PALETTE[i % PALETTE.length] }));
      const outerKm = layers[layers.length - 1].r;
      const R = part.radius || 1;
      const scale = R / outerKm;
      // Very thin outer layers (Earth's crust is 0.5 % of its radius) are drawn
      // at a readable thickness unless true scale is asked for.
      const radii = layers.map((layer) => layer.r * scale);
      if (!part.trueScale) {
        const minThick = R * 0.018;
        for (let i = radii.length - 1; i > 0; i -= 1) if (radii[i] - radii[i - 1] < minThick) radii[i - 1] = radii[i] - minThick;
      }
      const cut = part.cutaway === false ? null : part.cutaway || "octant";
      const planes = cut === "octant" ? [new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0), new THREE.Plane(new THREE.Vector3(0, -1, 0), 0), new THREE.Plane(new THREE.Vector3(0, 0, -1), 0)]
        : cut === "wedge" ? [new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0), new THREE.Plane(new THREE.Vector3(0, 0, -1), 0)]
          : cut === "half" ? [new THREE.Plane(new THREE.Vector3(0, 0, -1), 0)] : null;
      const node = new THREE.Group();
      if (part.tilt) node.rotation.z = -part.tilt * DEG;
      record.node.add(node);
      const surfaceKind = part.surface || preset.surface;
      const texture = planetTexture(surfaceKind);
      track(texture);
      const surfaceMat = new THREE.MeshStandardMaterial({ map: texture, roughness: surfaceKind === "earth" ? 0.62 : 0.85, metalness: 0, side: THREE.FrontSide, envMapIntensity: 0.5 });
      if (preset.glow || surfaceKind === "sun") { surfaceMat.emissive = new THREE.Color(1, 0.55, 0.12); surfaceMat.emissiveMap = texture; surfaceMat.emissiveIntensity = 1.1; }
      if (planes) { surfaceMat.clippingPlanes = planes; surfaceMat.clipIntersection = true; }
      surfaceMat.userData.base = { opacity: 1, transparent: false, depthWrite: true, emissive: surfaceMat.emissive.clone(), emissiveIntensity: surfaceMat.emissiveIntensity };
      track(surfaceMat);
      node.add(meshOf(new THREE.SphereGeometry(R, 96, 64), surfaceMat, record));
      // Inner layer spheres show where the cut reveals them; caps fill the cut faces.
      if (planes) {
        layers.forEach((layer, i) => {
          const inner = i ? radii[i - 1] : 0;
          const outer = radii[i];
          const color = cssColor(layer.color);
          const capMat = material(part, { color, material: "matte", double: true, cut: false });
          capMat.side = THREE.DoubleSide;
          const quarter = (rotate) => {
            const geometry = cut === "half" ? new THREE.RingGeometry(inner, outer, 96, 1, 0, Math.PI * 2) : new THREE.RingGeometry(Math.max(inner, 1e-4), outer, 48, 1, 0, cut === "wedge" ? Math.PI : Math.PI / 2);
            const mesh = meshOf(geometry, capMat, record);
            rotate(mesh);
            node.add(mesh);
          };
          if (cut === "octant") {
            quarter(() => {}); // z = 0 plane: the x>0, y>0 quarter
            quarter((mesh) => { mesh.rotation.y = -Math.PI / 2; }); // x = 0 plane: y>0, z>0
            quarter((mesh) => { mesh.rotation.x = Math.PI / 2; }); // y = 0 plane: x>0, z>0
          } else if (cut === "wedge") {
            quarter((mesh) => { mesh.rotation.z = -Math.PI / 2; }); // z = 0 plane, x > 0 half
            quarter((mesh) => { mesh.rotation.y = -Math.PI / 2; mesh.rotation.z = -Math.PI / 2; }); // x = 0 plane, z > 0 half
          } else quarter(() => {});
        });
        // Labels on the cut face, from the centre out; the outermost on the surface.
        if (part.features !== false) {
          layers.forEach((layer, i) => {
            const inner = i ? radii[i - 1] : 0;
            const mid = (inner + radii[i]) / 2;
            const km = layer.r;
            const text = `${layer.name}${part.layers ? "" : ` · ${groupThousands(km)} km`}`;
            let local;
            if (i === layers.length - 1) local = new THREE.Vector3(-0.42, 0.58, 0.7).normalize().multiplyScalar(R * 1.0);
            else if (cut === "octant") local = new THREE.Vector3(Math.cos((25 + i * 9) * DEG) * mid, Math.sin((25 + i * 9) * DEG) * mid, 0.001);
            else if (cut === "wedge") local = new THREE.Vector3(mid * 0.8, mid * 0.55 * (i % 2 ? -1 : 1), 0.001);
            else local = new THREE.Vector3(mid * Math.cos(i * 0.7), mid * Math.sin(i * 0.7), 0.001);
            addSubLabel(record, text, local, { object: node, color: cssColor(layer.color) });
          });
        }
      }
      if (preset.atmosphere && part.atmosphere !== false) {
        const atmo = new THREE.MeshBasicMaterial({ color: linearColor("#6fb7ff"), transparent: true, opacity: 0.14, side: THREE.BackSide, depthWrite: false });
        track(atmo);
        const shell = new THREE.Mesh(track(new THREE.SphereGeometry(R * 1.035, 64, 48)), atmo);
        shell.raycast = () => {};
        shell.userData.noFit = true;
        node.add(shell);
      }
      if (preset.rings) {
        const ringMat = material(part, { color: "#d9c6a0", material: "matte", opacity: 0.75, double: true, cut: false });
        const ring = meshOf(new THREE.RingGeometry(R * 1.25, R * 2.2, 128), ringMat, record, { solid: false });
        ring.rotation.x = -Math.PI / 2 + 0.1;
        node.add(ring);
      }
      record.anchor = new THREE.Vector3(0, R, 0);
      record.info = `${preset.name}${part.trueScale ? "" : " · thin outer layers drawn thicker"}`;
    }

    // ---------------------------------------------------- math surfaces
    function niceTicks(min, max, count = 4) {
      const span = max - min;
      const raw = span / Math.max(1, count);
      const mag = Math.pow(10, Math.floor(Math.log10(raw)));
      const norm = raw / mag;
      const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
      const ticks = [];
      for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-6; v += step) ticks.push(Math.abs(v) < step * 1e-9 ? 0 : v);
      return ticks;
    }

    // Math coordinates (z up) → this node's frame (y up), unless the scene is z-up.
    function mathGroup(record) {
      const group = new THREE.Group();
      if (spec.up !== "z") group.rotation.x = -Math.PI / 2;
      record.node.add(group);
      return group;
    }

    function addMathAxes(record, group, box, ranges, names) {
      const [[x0, x1], [y0, y1], [z0, z1]] = ranges;
      const map = (x, y, z) => new THREE.Vector3(
        box.min.x + ((x - x0) / (x1 - x0)) * (box.max.x - box.min.x),
        box.min.y + ((y - y0) / (y1 - y0)) * (box.max.y - box.min.y),
        box.min.z + ((z - z0) / (z1 - z0)) * (box.max.z - box.min.z),
      );
      const positions = [];
      const push = (a, b) => positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
      // Floor frame and the three axes along its edges.
      const o = map(x0, y0, z0);
      push(o, map(x1, y0, z0));
      push(o, map(x0, y1, z0));
      push(o, map(x0, y0, z1));
      push(map(x1, y0, z0), map(x1, y1, z0));
      push(map(x0, y1, z0), map(x1, y1, z0));
      const geometry = track(new THREE.BufferGeometry());
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      const lines = new THREE.LineSegments(geometry, track(new THREE.LineBasicMaterial({ color: linearColor(THEME.axis), transparent: true, opacity: 0.35, depthWrite: false })));
      lines.raycast = () => {};
      group.add(lines);
      const tickOut = (box.max.x - box.min.x) * 0.06;
      for (const v of niceTicks(x0, x1, 4)) addSubLabel(record, formatNumber(v), map(v, y0, z0).add(new THREE.Vector3(0, -tickOut, 0)), { object: group, kind: "tick" });
      for (const v of niceTicks(y0, y1, 4)) addSubLabel(record, formatNumber(v), map(x0, v, z0).add(new THREE.Vector3(-tickOut, 0, 0)), { object: group, kind: "tick" });
      for (const v of niceTicks(z0, z1, 4)) addSubLabel(record, formatNumber(v), map(x0, y0, v).add(new THREE.Vector3(-tickOut, -tickOut * 0.4, 0)), { object: group, kind: "tick" });
      const [nxName, nyName, nzName] = names;
      addSubLabel(record, nxName, map(x1, y0, z0).add(new THREE.Vector3(tickOut * 1.4, -tickOut * 0.3, 0)), { object: group, kind: "axis" });
      addSubLabel(record, nyName, map(x0, y1, z0).add(new THREE.Vector3(-tickOut * 0.3, tickOut * 1.4, 0)), { object: group, kind: "axis" });
      addSubLabel(record, nzName, map(x0, y0, z1).add(new THREE.Vector3(0, 0, tickOut * 1.1)), { object: group, kind: "axis" });
    }

    function buildSurface(part, record) {
      const vars = ["x", "y", ...Object.keys(params)];
      const fn = compileNumber(part.fn, vars, NaN);
      const n = part.resolution || 72;
      const [x0, x1] = part.x; const [y0, y1] = part.y;
      const values = new Float32Array((n + 1) * (n + 1));
      let zmin = Infinity; let zmax = -Infinity;
      const s = { ...scope };
      for (let j = 0; j <= n; j += 1) for (let i = 0; i <= n; i += 1) {
        s.x = x0 + ((x1 - x0) * i) / n;
        s.y = y0 + ((y1 - y0) * j) / n;
        let z = fn(s);
        if (part.zRange) z = clamp(z, part.zRange[0], part.zRange[1]);
        values[j * (n + 1) + i] = z;
        if (Number.isFinite(z)) { zmin = Math.min(zmin, z); zmax = Math.max(zmax, z); }
      }
      if (!Number.isFinite(zmin)) throw new Error(`part "${part.id}": ${part.fn} has no finite values over x ${x0}…${x1}, y ${y0}…${y1}.`);
      if (zmax - zmin < 1e-9) { zmax += 0.5; zmin -= 0.5; }
      const W = 2; const D = 2 * ((y1 - y0) / (x1 - x0));
      const equal = part.aspect === "equal";
      const H = equal ? (zmax - zmin) * (W / (x1 - x0)) : Math.min(1.4, Math.max(0.5, W * 0.6));
      const box = { min: new THREE.Vector3(-W / 2, -D / 2, 0), max: new THREE.Vector3(W / 2, D / 2, H) };
      const positions = new Float32Array((n + 1) * (n + 1) * 3);
      const colors = new Float32Array((n + 1) * (n + 1) * 3);
      for (let j = 0; j <= n; j += 1) for (let i = 0; i <= n; i += 1) {
        const k = j * (n + 1) + i;
        const z = Number.isFinite(values[k]) ? values[k] : zmin;
        const t = (z - zmin) / (zmax - zmin);
        positions[k * 3] = -W / 2 + (W * i) / n;
        positions[k * 3 + 1] = -D / 2 + (D * j) / n;
        positions[k * 3 + 2] = t * H;
        const c = part.color ? linearColor(part.color) : colormapAt(part.colormap || "viridis", t);
        colors[k * 3] = c.r; colors[k * 3 + 1] = c.g; colors[k * 3 + 2] = c.b;
      }
      const index = [];
      for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) {
        const a = j * (n + 1) + i; const b = a + 1; const c = a + n + 1; const d = c + 1;
        if (![a, b, c, d].every((v) => Number.isFinite(values[v]))) continue;
        index.push(a, b, d, a, d, c);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      geometry.setIndex(index);
      geometry.computeVertexNormals();
      const group = mathGroup(record);
      const mat = material(part, { color: "#ffffff", vertexColors: true, double: true, material: part.material || "matte" });
      mat.polygonOffset = true; mat.polygonOffsetFactor = 1; mat.polygonOffsetUnits = 1;
      group.add(meshOf(geometry, mat, record, { solid: false }));
      // Its maths coordinates → this group's frame, for parts and paths "on" it.
      const plotScope = { ...s };
      record.plot = {
        group, x0, x1, y0, y1, zmin, zmax, W, D, H,
        f: (x, y) => { plotScope.x = x; plotScope.y = y; for (const name of Object.keys(params)) { plotScope[name] = scope[name]; plotScope[name.toLowerCase()] = scope[name]; } let z = fn(plotScope); if (part.zRange) z = clamp(z, part.zRange[0], part.zRange[1]); return z; },
        local: (x, y, z, out = new THREE.Vector3()) => out.set(-W / 2 + (W * (x - x0)) / (x1 - x0), -D / 2 + (D * (y - y0)) / (y1 - y0), ((z - zmin) / (zmax - zmin)) * H),
      };
      if (part.wire !== false) {
        const wire = [];
        const every = Math.max(1, Math.round(n / 12));
        for (let j = 0; j <= n; j += every) for (let i = 0; i < n; i += 1) {
          const a = j * (n + 1) + i; const b = a + 1;
          if (!Number.isFinite(values[a]) || !Number.isFinite(values[b])) continue;
          wire.push(positions[a * 3], positions[a * 3 + 1], positions[a * 3 + 2], positions[b * 3], positions[b * 3 + 1], positions[b * 3 + 2]);
        }
        for (let i = 0; i <= n; i += every) for (let j = 0; j < n; j += 1) {
          const a = j * (n + 1) + i; const b = a + n + 1;
          if (!Number.isFinite(values[a]) || !Number.isFinite(values[b])) continue;
          wire.push(positions[a * 3], positions[a * 3 + 1], positions[a * 3 + 2], positions[b * 3], positions[b * 3 + 1], positions[b * 3 + 2]);
        }
        const geo = track(new THREE.BufferGeometry());
        geo.setAttribute("position", new THREE.Float32BufferAttribute(wire, 3));
        const lines = new THREE.LineSegments(geo, track(new THREE.LineBasicMaterial({ color: 0x0b0b0d, transparent: true, opacity: 0.32, clippingPlanes: [sectionPlane] })));
        lines.raycast = () => {};
        group.add(lines);
      }
      if (part.axes !== false) addMathAxes(record, group, box, [[x0, x1], [y0, y1], [zmin, zmax]], part.axisLabels && part.axisLabels.length === 3 ? part.axisLabels : ["x", "y", "z"]);
      const peak = values.reduce((best, v, k) => (v > values[best] ? k : best), 0);
      record.anchor = new THREE.Vector3(positions[peak * 3], positions[peak * 3 + 1], positions[peak * 3 + 2]);
      record.anchorObject = group;
      if (Object.keys(params).some((name) => usesName(part.fn, name))) record.rebuildOnParams = true;
    }

    function buildParametric(part, record) {
      const vars = ["u", "v", ...Object.keys(params)];
      const fns = part.xyz.map((source) => compileNumber(source, vars, NaN));
      const n = part.resolution || 64;
      const [u0, u1] = part.u; const [v0, v1] = part.v;
      const pts = [];
      const s = { ...scope };
      for (let j = 0; j <= n; j += 1) for (let i = 0; i <= n; i += 1) {
        s.u = u0 + ((u1 - u0) * i) / n;
        s.v = v0 + ((v1 - v0) * j) / n;
        pts.push(fns.map((fn) => fn(s)));
      }
      const finite = pts.filter((p) => p.every(Number.isFinite));
      if (!finite.length) throw new Error(`part "${part.id}": the parametric surface has no finite points.`);
      const mins = [0, 1, 2].map((k) => Math.min(...finite.map((p) => p[k])));
      const maxs = [0, 1, 2].map((k) => Math.max(...finite.map((p) => p[k])));
      const span = Math.max(...[0, 1, 2].map((k) => maxs[k] - mins[k])) || 1;
      const k = 2 / span;
      const positions = new Float32Array(pts.length * 3);
      const colors = new Float32Array(pts.length * 3);
      pts.forEach((p, i) => {
        positions[i * 3] = ((p[0] ?? 0) - (mins[0] + maxs[0]) / 2) * k;
        positions[i * 3 + 1] = ((p[1] ?? 0) - (mins[1] + maxs[1]) / 2) * k;
        positions[i * 3 + 2] = ((p[2] ?? 0) - (mins[2] + maxs[2]) / 2) * k;
        const c = part.color ? linearColor(part.color) : colormapAt(part.colormap || "plasma", (Math.floor(i / (n + 1)) / n));
        colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
      });
      const index = [];
      for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) {
        const a = j * (n + 1) + i; const b = a + 1; const c = a + n + 1; const d = c + 1;
        if (![a, b, c, d].every((v) => pts[v].every(Number.isFinite))) continue;
        index.push(a, b, d, a, d, c);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      geometry.setIndex(index);
      geometry.computeVertexNormals();
      const group = mathGroup(record);
      group.add(meshOf(geometry, material(part, { color: "#ffffff", vertexColors: true, double: true }), record, { solid: false }));
      if (part.axes) {
        const box = { min: new THREE.Vector3(...mins.map((v, i) => (v - (mins[i] + maxs[i]) / 2) * k)), max: new THREE.Vector3(...maxs.map((v, i) => (v - (mins[i] + maxs[i]) / 2) * k)) };
        addMathAxes(record, group, box, [[mins[0], maxs[0]], [mins[1], maxs[1]], [mins[2], maxs[2]]], ["x", "y", "z"]);
      }
      if (Object.keys(params).some((name) => part.xyz.some((src) => usesName(src, name)))) record.rebuildOnParams = true;
    }

    function buildAxes(part, record) {
      const group = part.up === "y" ? record.node : mathGroup(record);
      const ranges = part.range || [[0, part.length || 1.5], [0, part.length || 1.5], [0, part.length || 1.5]];
      const names = part.names && part.names.length === 3 ? part.names : ["x", "y", "z"];
      const colors = [NAMED_COLORS.red, NAMED_COLORS.green, NAMED_COLORS.blue];
      const span = Math.max(...ranges.map(([a, b]) => b - a));
      const r = span * 0.008;
      ranges.forEach(([a, b], i) => {
        const from = new THREE.Vector3(); const to = new THREE.Vector3();
        from.setComponent(i, a); to.setComponent(i, b);
        const holder = { node: group, meshes: record.meshes, solids: record.solids, lines: record.lines, spec: part, id: record.id };
        arrowParts(from, to, r, span * 0.06, part.color || colors[i], holder, { ...part, cut: false });
        const tickCount = part.ticks ?? 4;
        if (tickCount > 0) {
          for (const v of niceTicks(a, b - span * 0.08, tickCount)) {
            if (Math.abs(v) < 1e-9 && a < 0) continue;
            const p = new THREE.Vector3(); p.setComponent(i, v);
            const offset = new THREE.Vector3(i === 0 ? 0 : -span * 0.04, i === 0 ? -span * 0.04 : 0, i === 2 ? 0 : -span * 0.02);
            addSubLabel(record, formatNumber(v), p.add(offset), { object: group, kind: "tick" });
          }
        }
        const tipLabel = new THREE.Vector3(); tipLabel.setComponent(i, b + span * 0.05);
        addSubLabel(record, names[i], tipLabel, { object: group, kind: "axis", color: colors[i] });
      });
    }

    function buildGrid(part, record) {
      const grid = new THREE.GridHelper(part.size || 4, part.divisions || 8, 0xffffff, 0xffffff);
      grid.material.transparent = true;
      grid.material.opacity = 0.1;
      grid.material.depthWrite = false;
      track(grid.geometry); track(grid.material);
      if (part.axis === "x") grid.rotation.z = Math.PI / 2;
      if (part.axis === "z") grid.rotation.x = Math.PI / 2;
      grid.raycast = () => {};
      record.node.add(grid);
    }

    // Electric field lines of point charges (RK4 along E, from + to −).
    function buildFieldLines(part, record) {
      const charges = part.charges.map((c) => ({ q: Number(c.q) || 1, p: new THREE.Vector3(...c.at.map((v) => Number(v) || 0)), label: c.label }));
      if (!charges.length) return;
      const box = new THREE.Box3().setFromPoints(charges.map((c) => c.p));
      const extent = Math.max(1, box.getSize(new THREE.Vector3()).length());
      const bound = extent * 1.4 + 1.6;
      const center = box.getCenter(new THREE.Vector3());
      const field = (p, out) => {
        out.set(0, 0, 0);
        for (const c of charges) {
          const d = new THREE.Vector3().subVectors(p, c.p);
          const r2 = Math.max(1e-6, d.lengthSq());
          out.addScaledVector(d, c.q / (r2 * Math.sqrt(r2)));
        }
        return out;
      };
      const plane = part.plane;
      const seeds = [];
      const positives = charges.filter((c) => c.q > 0);
      const sources = positives.length ? positives : charges;
      const direction = positives.length ? 1 : -1;
      const seedR = extent * 0.035 + 0.05;
      for (const c of sources) {
        const count = Math.min(48, Math.round(part.lines * Math.abs(c.q)));
        for (let i = 0; i < count; i += 1) {
          let dir;
          if (plane) {
            const a = (i / count) * Math.PI * 2 + 0.01;
            dir = plane === "xy" ? new THREE.Vector3(Math.cos(a), Math.sin(a), 0) : plane === "xz" ? new THREE.Vector3(Math.cos(a), 0, Math.sin(a)) : new THREE.Vector3(0, Math.cos(a), Math.sin(a));
          } else {
            const phi = Math.acos(1 - (2 * (i + 0.5)) / count);
            const theta = Math.PI * (1 + Math.sqrt(5)) * i;
            dir = new THREE.Vector3(Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta));
          }
          seeds.push(c.p.clone().addScaledVector(dir, seedR));
        }
      }
      const tubes = [];
      const arrows = [];
      const k1 = new THREE.Vector3(); const k2 = new THREE.Vector3(); const k3 = new THREE.Vector3(); const k4 = new THREE.Vector3(); const tmp = new THREE.Vector3();
      const h = extent * 0.012 + 0.012;
      const lineR = extent * 0.0035 + 0.004;
      for (const seed of seeds) {
        const pts = [seed.clone()];
        const p = seed.clone();
        for (let step = 0; step < 900; step += 1) {
          const f = (q, out) => { field(q, out); const len = out.length(); return len > 1e-12 ? out.multiplyScalar(direction / len) : out.set(0, 0, 0); };
          f(p, k1);
          f(tmp.copy(p).addScaledVector(k1, h / 2), k2);
          f(tmp.copy(p).addScaledVector(k2, h / 2), k3);
          f(tmp.copy(p).addScaledVector(k3, h), k4);
          p.addScaledVector(k1, h / 6).addScaledVector(k2, h / 3).addScaledVector(k3, h / 3).addScaledVector(k4, h / 6);
          if (plane === "xy") p.z = 0; else if (plane === "xz") p.y = 0; else if (plane === "yz") p.x = 0;
          if (step % 3 === 0) pts.push(p.clone());
          if (p.distanceTo(center) > bound) break;
          if (charges.some((c) => Math.sign(c.q) === -direction && p.distanceTo(c.p) < seedR * 0.9)) { pts.push(p.clone()); break; }
        }
        if (pts.length < 3) continue;
        const curve = new THREE.CatmullRomCurve3(pts);
        tubes.push(new THREE.TubeGeometry(curve, Math.min(400, pts.length * 2), lineR, 5, false));
        const mid = curve.getPointAt(0.45);
        const tangent = curve.getTangentAt(0.45).multiplyScalar(direction);
        arrows.push({ p: mid, d: tangent });
      }
      if (tubes.length) {
        const merged = mergeGeometries(tubes);
        record.node.add(meshOf(merged, material(part, { color: part.color || "#e5e5ea", material: "matte", cut: false }), record, { solid: false }));
      }
      if (part.arrows !== false && arrows.length) {
        const cone = track(new THREE.ConeGeometry(lineR * 3.4, lineR * 9, 12));
        const mesh = new THREE.InstancedMesh(cone, material(part, { color: part.color || "#e5e5ea", material: "matte", cut: false }), arrows.length);
        const matrix = new THREE.Matrix4();
        const q = new THREE.Quaternion();
        arrows.forEach((a, i) => { q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.d.normalize()); matrix.compose(a.p, q, new THREE.Vector3(1, 1, 1)); mesh.setMatrixAt(i, matrix); });
        mesh.instanceMatrix.needsUpdate = true;
        mesh.userData.partId = record.id;
        record.meshes.push(mesh);
        record.node.add(mesh);
      }
      const chargeR = seedR * 0.8;
      for (const c of charges) {
        const color = c.q > 0 ? "#ff453a" : "#0a84ff";
        const ball = meshOf(new THREE.SphereGeometry(chargeR, 32, 24), material(part, { color, material: "glow", cut: false }), record);
        ball.position.copy(c.p);
        record.node.add(ball);
        addSubLabel(record, c.q > 0 ? "+" : "−", c.p.clone(), { kind: "sign", color });
        if (c.label) addSubLabel(record, c.label, c.p.clone().add(new THREE.Vector3(0, chargeR, 0)), {});
      }
      record.anchor = charges[0].p.clone();
    }

    // Protein backbone (CA trace from RCSB), tube coloured by secondary structure.
    function buildProtein(part, record) {
      const trace = Array.isArray(part.trace) ? part.trace : [];
      if (trace.length < 4) throw new Error(`part "${part.id}": no backbone trace for PDB ${part.pdb} (was it found?).`);
      const chains = new Map();
      for (const residue of trace) {
        const key = residue.chain || "A";
        if (!chains.has(key)) chains.set(key, []);
        chains.get(key).push(residue);
      }
      const all = trace.map((r) => new THREE.Vector3(r.x, r.y, r.z));
      const center = new THREE.Box3().setFromPoints(all).getCenter(new THREE.Vector3());
      const SS = { H: "#ff375f", E: "#ffd60a", C: "#c7c7cc" };
      for (const residues of chains.values()) {
        if (residues.length < 4) continue;
        const pts = residues.map((r) => new THREE.Vector3(r.x, r.y, r.z).sub(center));
        const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal", 0.5);
        const segments = pts.length * 6;
        const geometry = new THREE.TubeGeometry(curve, segments, 0.55, 8, false);
        const colors = new Float32Array(geometry.getAttribute("position").count * 3);
        const perRing = 9;
        for (let s = 0; s <= segments; s += 1) {
          const residue = residues[Math.min(residues.length - 1, Math.round((s / segments) * (residues.length - 1)))];
          const c = linearColor(SS[residue.ss] || SS.C);
          for (let k = 0; k < perRing; k += 1) {
            const i = s * perRing + k;
            if (i * 3 + 2 < colors.length) { colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b; }
          }
        }
        geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
        record.node.add(meshOf(geometry, material(part, { color: "#ffffff", vertexColors: true }), record));
      }
      if (part.features !== false) {
        // Point at the middle of the longest helix and the longest strand.
        const longestRun = (kind) => {
          let best = null; let start = -1;
          for (let i = 0; i <= trace.length; i += 1) {
            const inRun = i < trace.length && trace[i].ss === kind && (start < 0 || trace[i].chain === trace[start].chain);
            if (inRun && start < 0) start = i;
            if (!inRun && start >= 0) { if (!best || i - start > best.length) best = { start, length: i - start }; start = trace[i]?.ss === kind ? i : -1; }
          }
          return best ? best.start + Math.floor(best.length / 2) : -1;
        };
        const helix = longestRun("H");
        const sheet = longestRun("E");
        if (helix >= 0) addSubLabel(record, "α-helix", all[helix].clone().sub(center), { color: SS.H });
        if (sheet >= 0) addSubLabel(record, "β-sheet", all[sheet].clone().sub(center), { color: SS.E });
      }
      record.info = `PDB ${part.pdb} · ${trace.length} residues`;
    }

    // External 3D files (STL / GLB / OBJ) passed in as ArrayBuffers.
    async function buildModel(part, record) {
      const asset = (spec.assets || []).find((item) => item.id === part.asset);
      const buffer = asset ? assets[asset.id] : null;
      if (!buffer) throw new Error(`part "${part.id}": the 3D file ${part.query ? `for "${part.query}"` : part.src || part.asset || ""} did not load.`);
      const format = asset.format || part.format || "stl";
      let object;
      if (format === "glb") {
        if (!THREE.GLTFLoader) throw new Error("GLTFLoader is not loaded.");
        const gltf = await new Promise((resolve, reject) => new THREE.GLTFLoader().parse(buffer, "", resolve, reject));
        object = gltf.scene;
        const clip = part.clip === false ? null : part.clip
          ? THREE.AnimationClip.findByName(gltf.animations, part.clip) : gltf.animations[0];
        if (part.clip && !clip) report(`No embedded animation named "${part.clip}" in ${part.id}.`);
        if (clip) {
          const mixer = new THREE.AnimationMixer(object);
          mixer.clipAction(clip).play();
          importedClips.push(mixer);
        }
        object.traverse((child) => {
          if (!child.isMesh) return;
          child.userData.partId = record.id;
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          for (const mat of mats) {
            if (part.cut !== false) mat.clippingPlanes = [sectionPlane];
            mat.userData.base = { opacity: mat.opacity, transparent: mat.transparent, depthWrite: mat.depthWrite, emissive: mat.emissive ? mat.emissive.clone() : null, emissiveIntensity: mat.emissiveIntensity ?? 0 };
            track(mat);
          }
          track(child.geometry);
          record.meshes.push(child);
          if (!mats.some((m) => m.transparent)) record.solids.push(child);
        });
      } else {
        let geometry;
        if (format === "obj") {
          if (!THREE.OBJLoader) throw new Error("OBJLoader is not loaded.");
          const group = new THREE.OBJLoader().parse(new TextDecoder().decode(buffer));
          const list = [];
          group.traverse((child) => { if (child.isMesh) list.push(child.geometry.index ? child.geometry.toNonIndexed() : child.geometry); });
          geometry = list.length === 1 ? list[0] : mergeGeometries(list.map((g) => { if (!g.getAttribute("normal")) g.computeVertexNormals(); return g; }));
        } else {
          if (!THREE.STLLoader) throw new Error("STLLoader is not loaded.");
          geometry = new THREE.STLLoader().parse(buffer);
        }
        if (!geometry.getAttribute("normal")) geometry.computeVertexNormals();
        const mat = material(part, { color: part.color || (geometry.hasColors ? "#ffffff" : "#e9d5c1"), material: part.material || "ceramic", vertexColors: Boolean(geometry.hasColors) });
        object = meshOf(geometry, mat, record);
      }
      // Centre, scale to "size", and stand Z-up files upright.
      const holder = new THREE.Group();
      holder.add(object);
      const up = part.up || (format === "glb" ? "y" : "z");
      if (up === "z") object.rotation.x = -Math.PI / 2;
      holder.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(holder);
      const size = box.getSize(new THREE.Vector3());
      const k = (part.size || 2) / Math.max(1e-6, Math.max(size.x, size.y, size.z));
      const centerV = box.getCenter(new THREE.Vector3());
      object.position.sub(centerV);
      holder.scale.setScalar(k);
      record.node.add(holder);
      const triangles = record.meshes.reduce((total, mesh) => total + (mesh.geometry.index ? mesh.geometry.index.count / 3 : mesh.geometry.getAttribute("position").count / 3), 0);
      record.heavy = triangles > 120000;
      record.info = asset.credit || "";
    }

    function buildText(part, record) {
      labels.push({ id: `${record.id}:text`, partId: record.id, text: part.text, kind: "pin", color: part.color ? cssColor(part.color) : null, local: new THREE.Vector3(), object: record.node, sub: false, order: labels.length });
    }

    // ------------------------------------------------------------ links and flows
    // A point given as [x, y, z], a part id, or "part.anchor" → model space.
    function refPoint(ref, toward = null) {
      if (Array.isArray(ref)) return new THREE.Vector3(Number(ref[0]) || 0, Number(ref[1]) || 0, Number(ref[2]) || 0);
      const [id, anchorName] = String(ref || "").split(".");
      const target = parts.get(id);
      if (!target) return null;
      world.updateMatrixWorld(true);
      const anchor = anchorName && target.anchors?.[anchorName];
      if (anchor) return world.worldToLocal(target.node.localToWorld(new THREE.Vector3(...anchor.at)));
      const box = subtreeBox(target);
      if (box.isEmpty()) return world.worldToLocal(target.node.getWorldPosition(new THREE.Vector3()));
      const centre = box.getCenter(new THREE.Vector3());
      if (toward) {
        // Leave from the face of the box that looks at the other end.
        const half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
        const dir = toward.clone().sub(world.localToWorld(centre.clone()));
        const scale = Math.min(...["x", "y", "z"].map((k) => (Math.abs(dir[k]) > 1e-9 ? half[k] / Math.abs(dir[k]) : Infinity)));
        if (Number.isFinite(scale) && scale < 1) centre.addScaledVector(dir, scale);
      }
      return world.worldToLocal(centre);
    }

    function refCentre(ref) {
      if (Array.isArray(ref)) return world.localToWorld(new THREE.Vector3(Number(ref[0]) || 0, Number(ref[1]) || 0, Number(ref[2]) || 0));
      const target = parts.get(String(ref || "").split(".")[0]);
      if (!target) return null;
      world.updateMatrixWorld(true);
      const box = subtreeBox(target);
      return box.isEmpty() ? target.node.getWorldPosition(new THREE.Vector3()) : box.getCenter(new THREE.Vector3());
    }

    // Through the regions of a solid (and parts, and points) in order.
    function routeOf(part) {
      const toModel = { point: (owner, point) => world.worldToLocal(owner.node.localToWorld(point)), centre: (ref) => { const at = refCentre(ref); return at ? world.worldToLocal(at) : null; } };
      world.updateMatrixWorld(true);
      return solidView ? solidView.route(part.along.map((ref) => (Array.isArray(ref) ? ref : solidView.find(String(ref))?.id || String(ref))), toModel) : [];
    }
    function pathBetween(part, where) {
      if (Array.isArray(part.along) && part.along.length) { const points = routeOf(part); if (points.length >= 2) return points; }
      if (Array.isArray(part.path) && part.path.length >= 2) return part.path.map((p) => new THREE.Vector3(Number(p[0]) || 0, Number(p[1]) || 0, Number(p[2]) || 0));
      const ca = refCentre(part.from); const cb = refCentre(part.to);
      if (!ca || !cb) throw new Error(`${where} needs "path": [[x,y,z]…] or "from" and "to" (part ids or points); "${!ca ? part.from : part.to}" is not a part.`);
      const a = refPoint(part.from, cb); const b = refPoint(part.to, ca);
      const curve = Number(part.curve) || 0;
      if (!curve) return [a, b];
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const dir = b.clone().sub(a);
      const side = Math.abs(dir.y) > Math.hypot(dir.x, dir.z) ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
      mid.addScaledVector(side, dir.length() * 0.5 * curve);
      return [a, mid, b];
    }

    function buildLink(part, record) {
      record.later = () => {
        const points = pathBetween(part, `part "${part.id}" (link)`);
        let length = 0;
        for (let i = 1; i < points.length; i += 1) length += points[i].distanceTo(points[i - 1]);
        const span = visibleBox().getSize(new THREE.Vector3()).length();
        const radius = Number(part.radius) || clamp(length * (part.shape === "arrow" ? 0.03 : 0.012), 1e-4, span * (part.shape === "arrow" ? 0.012 : 0.0045));
        const arrow = part.arrow !== false;
        const head = arrow ? Math.min(length * 0.3, radius * 7) : 0;
        const curve = Geo.curveOf(points, false, true);
        const cut = length > 0 ? 1 - head / length : 1;
        const body = [];
        const n = Math.max(8, points.length * 10);
        for (let i = 0; i <= n; i += 1) body.push(curve.getPoint((i / n) * cut));
        const mat = material(part, { color: part.color || "#9aa3af", material: part.material || "matte" });
        if (part.dashed) {
          for (let i = 0; i < n; i += 2) record.node.add(meshOf(Geo.tube([body[i], body[i + 1]], { radius, sides: 8, smooth: false }), mat, record, { solid: false }));
        } else record.node.add(meshOf(Geo.tube(body, { radius, sides: 10 }), mat, record, { solid: false }));
        if (arrow) {
          const tipAt = curve.getPoint(1); const from = curve.getPoint(cut);
          const cone = meshOf(new THREE.ConeGeometry(radius * 2.8, head, 20), mat, record, { solid: false });
          cone.position.copy(from).add(tipAt).multiplyScalar(0.5);
          cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipAt.clone().sub(from).normalize());
          record.node.add(cone);
        }
        record.anchor = curve.getPoint(0.5);
        if (part.flow) attachFlow(record, points, { count: typeof part.flow === "number" ? part.flow : 5, size: radius * 2.4, color: part.flowColor || part.color || "#f0a35e", speed: 0.45 });
      };
    }

    // Particles that run along a path for as long as the model plays: air,
    // blood, current, data.
    const flows = [];
    function attachFlow(record, points, { count = 12, size = null, color = "#6ea8fe", speed = 0.35, kind = "dot", spread = 0 } = {}) {
      const curve = Geo.curveOf(points, false, true);
      let length = 0;
      for (let i = 1; i < points.length; i += 1) length += points[i].distanceTo(points[i - 1]);
      const n = clamp(Math.round(count), 1, 400);
      // Particles stay smaller than the vessels they run through and never
      // crowd each other: the path's length, their spacing and the thinnest
      // vessel or link in the model set their size.
      const vessels = (spec.parts || []).filter((item) => (item.shape === "vessel" || item.shape === "tube") && typeof item.radius === "number" && item.radius > 0).map((item) => item.radius);
      const vesselCap = vessels.length ? Math.min(...vessels) * 0.45 : Infinity;
      const r = size || clamp(Math.min(length * 0.013, (length / n) * 0.22, vesselCap), 1e-4, Infinity);
      const shape = String(kind || "dot").toLowerCase();
      const geometry = shape === "arrow" ? new THREE.ConeGeometry(r * 0.8, r * 2.6, 12) : shape === "dash" ? Geo.capsule(r * 0.5, r * 2.6, "y", 8) : new THREE.SphereGeometry(r, 12, 8);
      const css = cssColor(color);
      const mat = track(new THREE.MeshStandardMaterial({ color: linearColor(css).multiplyScalar(0.55), emissive: linearColor(css), emissiveIntensity: 0.5, roughness: 0.5, metalness: 0, envMapIntensity: 0.2 }));
      mat.userData.base = { opacity: 1, transparent: false, depthWrite: true, emissive: mat.emissive.clone(), emissiveIntensity: 0.5 };
      mat.userData.css = css;
      mat.clippingPlanes = [];
      track(geometry);
      const mesh = new THREE.InstancedMesh(geometry, mat, n);
      mesh.userData.partId = record.id;
      mesh.userData.noFit = true;
      mesh.raycast = () => {};
      mesh.frustumCulled = false;
      record.node.add(mesh);
      record.meshes.push(mesh);
      const rand = Geo.random(n * 7 + 1);
      const jitter = Array.from({ length: n }, () => [rand() * Math.PI * 2, Math.sqrt(rand()) * spread, rand() * 0.6 / n]);
      const entry = { record, mesh, curve, n, speed: Number(speed) || 0.35, jitter, oriented: shape !== "dot", phase: 0 };
      flows.push(entry);
      placeFlow(entry, 0);
      return entry;
    }

    const flowM = new THREE.Matrix4();
    const flowQ = new THREE.Quaternion();
    const flowUp = new THREE.Vector3(0, 1, 0);
    const flowS = new THREE.Vector3(1, 1, 1);
    function placeFlow(entry, time) {
      for (let i = 0; i < entry.n; i += 1) {
        const [angle, radius, shift] = entry.jitter[i];
        const u = (((i / entry.n + shift + time * entry.speed) % 1) + 1) % 1;
        const point = entry.curve.getPoint(u);
        const tangent = entry.curve.getTangent(u);
        if (radius > 0) {
          const side = Math.abs(tangent.y) < 0.9 ? new THREE.Vector3(0, 1, 0).cross(tangent).normalize() : new THREE.Vector3(1, 0, 0).cross(tangent).normalize();
          const other = new THREE.Vector3().crossVectors(tangent, side);
          point.addScaledVector(side, Math.cos(angle) * radius).addScaledVector(other, Math.sin(angle) * radius);
        }
        // Particles fade in and out at the ends by size.
        const edge = Math.min(1, Math.min(u, 1 - u) * 12);
        flowS.setScalar(0.25 + 0.75 * edge);
        if (entry.oriented) flowQ.setFromUnitVectors(flowUp, tangent); else flowQ.identity();
        flowM.compose(point, flowQ, flowS);
        entry.mesh.setMatrixAt(i, flowM);
      }
      entry.mesh.instanceMatrix.needsUpdate = true;
    }

    function updateFlows(time) {
      for (const entry of flows) if (entry.record.visible && entry.mesh.visible) placeFlow(entry, time);
    }
    const flowsRunning = () => flows.some((entry) => entry.record.visible);

    function buildFlow(part, record) {
      record.later = () => {
        const points = pathBetween(part, `part "${part.id}" (flow)`);
        const tubes = Array.isArray(part.along) ? part.along.map((ref) => solidView?.find(String(ref))?.region).filter((region) => region?.lines.length && region.radius > 0).map((region) => region.radius) : [];
        attachFlow(record, points, { count: part.count ?? 14, size: part.size ?? (tubes.length ? Math.min(...tubes) * 0.3 : null), color: part.color || "#6ea8fe", speed: part.speed ?? 0.35, kind: part.kind, spread: Number(part.spread) || 0 });
        record.anchor = Geo.curveOf(points, false, true).getPoint(0.5);
        record.spec.explode = false;
      };
    }

    // ------------------------------------------------------------ build all parts
    function partRecord(part) {
      const node = new THREE.Group();
      node.name = part.id;
      node.userData.partId = part.id;
      return {
        id: part.id, spec: part, node, meshes: [], solids: [], lines: [], caps: [],
        basePosition: new THREE.Vector3(), baseQuaternion: new THREE.Quaternion(), baseScale: new THREE.Vector3(1, 1, 1),
        explodeVector: new THREE.Vector3(), anchor: null, anchorObject: null, update: null, dependsOnT: false,
        animPos: new THREE.Vector3(), animQuat: new THREE.Quaternion(), spinQuat: new THREE.Quaternion(), animScale: new THREE.Vector3(1, 1, 1), animOpacity: 1, orbitPos: null,
        transform: null, children: [], parent: null, materialsOriginal: null, highlighted: false, visible: !part.hidden,
        offPos: new THREE.Vector3(), offRot: new THREE.Vector3(), offScale: new THREE.Vector3(1, 1, 1), appear: 1, bornAt: -1, sub: {}, drivers: {}, anchors: {}, later: null,
      };
    }

    function compileTransform(record) {
      const part = record.spec;
      const vars = exprVars;
      const at = (part.at || [0, 0, 0]).map((v) => compileNumber(v, vars, 0));
      const rot = (part.rotate || [0, 0, 0]).map((v) => compileNumber(v, vars, 0));
      const scl = (part.scale || [1, 1, 1]).map((v) => compileNumber(v, vars, 1));
      const all = [...(part.at || []), ...(part.rotate || []), ...(part.scale || [])];
      record.dependsOnT = record.dependsOnT || all.some((v) => usesName(v, "t"));
      const surfaceFn = part.on ? parts.get(part.on)?.spec.fn : null;
      record.dependsOnParams = all.some((v) => Object.keys(params).some((name) => usesName(v, name))) || Boolean(surfaceFn && Object.keys(params).some((name) => usesName(surfaceFn, name)));
      record.transform = () => {
        // On a surface: "at" is [x, y, lift] in its maths coordinates.
        const surface = part.on ? parts.get(part.on) : null;
        if (surface?.plot) {
          const x = at[0](scope); const y = at[1](scope); const lift = at[2](scope);
          plotToScene(surface, x, y, null, record.basePosition);
          if (!record.basePosition.toArray().every(Number.isFinite)) record.basePosition.set(0, 0, 0);
          record.basePosition.addScaledVector(plotUp(surface), restLift(record) + (Number.isFinite(lift) ? lift : 0));
        } else record.basePosition.set(at[0](scope), at[1](scope), at[2](scope));
        record.baseQuaternion.setFromEuler(new THREE.Euler(rot[0](scope) * DEG, rot[1](scope) * DEG, rot[2](scope) * DEG, "XYZ"));
        record.baseScale.set(scl[0](scope), scl[1](scope), scl[2](scope));
        if (surface && !surface.plot) {
          // On another part: "at" is [x, z, lift] across its top face (from
          // the middle); the part rests there on its own lowest point.
          const top = ownBox(surface);
          if (!top.isEmpty()) {
            const own = ownBox(record);
            let low = 0;
            if (!own.isEmpty()) {
              low = Infinity;
              const corner = new THREE.Vector3();
              for (let i = 0; i < 8; i += 1) {
                corner.set(i & 1 ? own.max.x : own.min.x, i & 2 ? own.max.y : own.min.y, i & 4 ? own.max.z : own.min.z).multiply(record.baseScale).applyQuaternion(record.baseQuaternion);
                low = Math.min(low, corner.y);
              }
            }
            const centre = top.getCenter(new THREE.Vector3());
            const under = part.side === "bottom";
            record.basePosition.set(centre.x + at[0](scope), under ? top.min.y + low - at[2](scope) : top.max.y - low + at[2](scope), centre.z + at[1](scope));
            if (under) record.baseQuaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI));
          } else {
            // On a group (nothing to rest on): "at" [x, z, lift] is its place in the group.
            record.basePosition.set(at[0](scope), at[2](scope), at[1](scope));
          }
        }
        // Assembly fixes (settleAssembly): a floating part moved to touch,
        // a part too small to read grown about its own middle.
        if (record.fitOffset) record.basePosition.add(record.fitOffset);
        if (record.fitScale) record.baseScale.multiplyScalar(record.fitScale);
      };
      record.transform();
    }

    // Copies of a part in a row, a ring or a grid. Plain meshes become one
    // instanced mesh (one draw call); kits with moving sub-parts are cloned.
    function applyRepeat(record) {
      const repeat = record.spec.repeat;
      if (repeat) {
        const matrices = [];
        // Offsets and pitches are in the parent's axes, whatever the part's own turn.
        const rot = Array.isArray(record.spec.rotate) && record.spec.rotate.every((v) => typeof v === "number") ? new THREE.Quaternion().setFromEuler(new THREE.Euler(record.spec.rotate[0] * DEG, record.spec.rotate[1] * DEG, record.spec.rotate[2] * DEG, "XYZ")).invert() : null;
        const local = (v) => (rot ? v.applyQuaternion(rot) : v);
        if (repeat.radial) {
          const n = repeat.radial;
          const axis = repeat.axis === "x" ? new THREE.Vector3(1, 0, 0) : repeat.axis === "z" ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
          const out = repeat.radius ? (repeat.axis === "x" ? new THREE.Vector3(0, repeat.radius, 0) : new THREE.Vector3(repeat.radius, 0, 0)) : null;
          for (let i = 0; i < n; i += 1) { const m = new THREE.Matrix4().makeRotationAxis(axis, (i / n) * Math.PI * 2); if (out) m.multiply(new THREE.Matrix4().makeTranslation(out.x, out.y, out.z)); matrices.push(m); }
        } else if (repeat.grid) {
          const [nx, ny, nz] = repeat.grid; const [px, py, pz] = repeat.pitch;
          for (let a = 0; a < nx; a += 1) for (let b = 0; b < ny; b += 1) for (let c = 0; c < nz; c += 1) { const v = local(new THREE.Vector3((a - (nx - 1) / 2) * px, (b - (ny - 1) / 2) * py, (c - (nz - 1) / 2) * pz)); matrices.push(new THREE.Matrix4().makeTranslation(v.x, v.y, v.z)); }
        } else {
          const offset = local(new THREE.Vector3(...repeat.offset.map(Number)));
          const rotate = repeat.rotate ? repeat.rotate.map((v) => Number(v) * DEG) : null;
          for (let i = 0; i < repeat.count; i += 1) {
            const m = new THREE.Matrix4().compose(offset.clone().multiplyScalar(i), new THREE.Quaternion().setFromEuler(new THREE.Euler(rotate ? rotate[0] * i : 0, rotate ? rotate[1] * i : 0, rotate ? rotate[2] * i : 0)), new THREE.Vector3().setScalar(repeat.scale ? Math.pow(repeat.scale, i) : 1));
            matrices.push(m);
          }
        }
        const source = record.node.children.slice();
        const simple = source.every((child) => child.isMesh && !child.children.length) && !Object.keys(record.sub || {}).length;
        if (simple && matrices.length > 1) {
          for (const child of source) {
            child.updateMatrix();
            const base = child.isInstancedMesh ? Array.from({ length: child.count }, (_, i) => { const m = new THREE.Matrix4(); child.getMatrixAt(i, m); return child.matrix.clone().multiply(m); }) : [child.matrix.clone()];
            const mesh = new THREE.InstancedMesh(child.geometry, child.material, matrices.length * base.length);
            let k = 0;
            for (const m of matrices) for (const b of base) mesh.setMatrixAt(k++, m.clone().multiply(b));
            mesh.instanceMatrix.needsUpdate = true;
            mesh.userData.partId = record.id;
            mesh.castShadow = child.castShadow; mesh.receiveShadow = child.receiveShadow;
            if (child.userData.noFit) mesh.userData.noFit = true;
            record.node.remove(child);
            record.node.add(mesh);
            for (const list of [record.meshes, record.solids]) { const at = list.indexOf(child); if (at >= 0) list[at] = mesh; }
          }
        } else {
          for (const m of matrices.slice(1)) {
            const holder = new THREE.Group();
            m.decompose(holder.position, holder.quaternion, holder.scale);
            for (const child of source) holder.add(cloneShared(child, record));
            record.node.add(holder);
          }
        }
      }
      // A twin on the other side of the model's middle plane.
      const mirror = record.spec.mirror;
      if (mirror && !record.twin) {
        const holder = new THREE.Group();
        holder.scale.set(mirror === "x" ? -1 : 1, mirror === "y" ? -1 : 1, mirror === "z" ? -1 : 1);
        const twin = new THREE.Group();
        for (const child of record.node.children.slice()) if (![...parts.values()].some((other) => other.node === child)) twin.add(cloneShared(child, record));
        holder.add(twin);
        (record.node.parent || world).add(holder);
        record.twin = twin;
        record.twinHolder = holder;
      }
    }

    function cloneShared(object, record) {
      const copy = object.clone(true);
      copy.traverse((child) => {
        if (child.isMesh) {
          child.userData.partId = record.id;
          record.meshes.push(child);
          if (!child.material.transparent) record.solids.push(child);
        }
        if (child.isLineSegments || child.isLine) record.lines.push(child);
      });
      return copy;
    }

    // Generators built in ångström (a helix 20 Å across, atoms from
    // PubChem) are drawn at the lesson's atomic units, so a DNA helix in a
    // model written in nm is 2 nm across, not 20, and the enzymes drawn
    // beside it keep their size against it.
    const ANGSTROM_SHAPES = new Set(["dna", "molecule", "protein", "lattice"]);
    function angstromScale() {
      const units = String(spec.units || "").trim().toLowerCase();
      if (units === "nm" || units === "nanometre" || units === "nanometer" || units === "nanometres" || units === "nanometers") return 0.1;
      if (units === "pm" || units === "picometre" || units === "picometer") return 100;
      return 1;
    }
    function toUnits(record) {
      // (The normalizer sets unitScale when no units were given but the parts around say nm.)
      const s = typeof record.spec.unitScale === "number" && record.spec.unitScale > 0 ? record.spec.unitScale : angstromScale();
      if (s === 1 || !ANGSTROM_SHAPES.has(record.spec.shape)) return;
      const holder = new THREE.Group();
      holder.scale.setScalar(s);
      for (const child of record.node.children.slice()) if (!record.children.some((other) => other.node === child)) holder.add(child);
      record.node.add(holder);
      for (const entry of labels) if (entry.partId === record.id && entry.object === record.node && entry.local) entry.local.multiplyScalar(s);
      if (record.anchor) record.anchor.multiplyScalar(s);
    }

    async function buildOne(record) {
      const part = record.spec;
      switch (part.shape) {
        case "tube": buildTube(part, record); break;
        case "lathe": buildLathe(part, record); break;
        case "extrude": buildExtrude(part, record); break;
        case "arrow": if (part.path) buildLink({ ...part, arrow: true, radius: part.radius, material: part.material || "plastic", color: part.color || "#6ea8fe" }, record); else buildArrow(part, record); break;
        case "line": buildLine(part, record); break;
        case "curve": buildCurve(part, record); break;
        case "molecule": buildMolecule(part, record); break;
        case "lattice": buildLattice(part, record); break;
        case "atom": buildAtom(part, record); break;
        case "orbital": buildOrbital(part, record); break;
        case "dna": buildDna(part, record); break;
        case "planet": buildPlanet(part, record); break;
        case "surface": buildSurface(part, record); break;
        case "parametric": buildParametric(part, record); break;
        case "axes": buildAxes(part, record); break;
        case "grid": buildGrid(part, record); break;
        case "field_lines": buildFieldLines(part, record); break;
        case "protein": buildProtein(part, record); break;
        case "model": await buildModel(part, record); break;
        case "text": buildText(part, record); break;
        case "link": buildLink(part, record); break;
        case "flow": buildFlow(part, record); break;
        case "group": break;
        case "solid": {
          if (!solidView) throw new Error("the solid kernel is not loaded.");
          const solid = solidView.build(part, record);
          for (const text of solid.made.notes || []) note(`part "${part.id}": ${text}.`);
          labelRegions(record);
          break;
        }
        default:
          if (Kits?.has(part.shape)) {
            // A cable or ribbon that joins two parts is laid once both are in place.
            if (typeof part.from === "string" || typeof part.to === "string") {
              record.later = () => {
                const installed = joined(part, record);
                buildKit(installed, record);
                if (part.shape === "wire") {
                  const owners = [part.from, part.to].map(ref => typeof ref === "string" ? parts.get(ref.split(".")[0]).node : world);
                  record.updateWire = Kits.bindWire(installed, record.node, owners, record.meshes[0].geometry, mmScale);
                }
              };
            } else buildKit(part, record);
          } else buildPrimitive(part, record);
          break;
      }
    }

    // A flag for every region of a solid that has a label (new ones only, when it grew).
    function labelRegions(record, from = null, only = null) {
      const fresh = [];
      for (const region of record.book.values()) {
        const label = region.spec.label;
        if (!label || (only && !only.has(region.region.key)) || labels.some((entry) => entry.id === `${region.id}:label`)) continue;
        const entry = { id: `${region.id}:label`, partId: region.id, from, text: label.text, kind: "callout", color: label.color ? cssColor(label.color) : null, local: null, object: record.node, sub: false, order: labels.length, side: label.side || null };
        labels.push(entry);
        fresh.push(entry);
      }
      return fresh;
    }

    // More operations for a solid already standing ("into"). An empty holder
    // part stands for them in the steps and the reveal; the solid itself is
    // always fused from exactly the operations shown now (dress), so a step
    // back or forth gives its true skin, not a hidden lump in it.
    const opsOf = (part) => (Spec?.placedOps ? Spec.placedOps(part) : part.ops);
    const joinTargets = new Set();
    function fuseInto(target, given) {
      target.joined = [...(target.joined || []), ...given.map((part) => ({ holder: parts.get(part.id), ops: opsOf(part) }))];
      target.joinBase ||= target.spec.ops;
      target.dressed ??= "";
      joinTargets.add(target);
      solidView.expect(target, { ...target.spec, ops: [...target.joinBase, ...target.joined.flatMap((item) => item.ops)] });
      for (const part of given) {
        const holder = parts.get(part.id); holder.host = target;
        const names = new Set(global.RenSolidSpec.regions(part).map((region) => region.key));
        holder.sprouts = [...target.book.values()].filter((region) => names.has(region.region.key) && region.absent && !region.region.cavity);
        labelRegions(target, holder.id, names);
      }
    }
    const joinShown = (item) => item.holder.visible && !item.holder.preview && !item.holder.revealPending;
    function dressSolids() { for (const target of joinTargets) if (target.joined.filter(joinShown).map((item) => item.holder.id).join() !== (target.dressing ?? target.dressed)) dress(target); }
    async function dress(target) {
      const now = target.joined.filter(joinShown); const key = now.map((item) => item.holder.id).join();
      target.dressing = key;
      const ops = [...target.joinBase, ...now.flatMap((item) => item.ops)];
      await global.RenSolid.prepare({ ...target.spec, ops });
      if (destroyed || target.dressing !== key || !parts.has(target.id)) return;
      target.dressing = null; target.dressed = key;
      const before = { ops: target.spec.ops, meshes: target.meshes, solids: target.solids, solid: target.solid };
      target.spec.ops = ops; target.meshes = []; target.solids = [];
      try { solidView.build(target.spec, target); } catch (error) {
        Object.assign(target, { meshes: before.meshes, solids: before.solids, solid: before.solid }); target.spec.ops = before.ops;
        note(`what joins "${target.id}" was left out: ${error?.message || error}`);
        return;
      }
      solidView.drop(before.solid);
      for (const mesh of before.meshes) { mesh.parent?.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); }
      target.caps = []; target.capsBuilt = false;
      target.cutBox = null; target.silSamples = null; target.ownScreenBox = null;
      if (target.cutPlane) cutCaps(target);
      if (sectionOn) ensureCaps();
      setOwnVisible(target, target.visible);
      // New regions grow out of the body from where they join it.
      const fresh = now.flatMap((item) => (item.grown ? [] : (item.grown = true, item.holder.sprouts))).filter((region) => !region.absent);
      for (const item of target.joined) if (!now.includes(item)) item.grown = false;
      if (fresh.length && booted) {
        for (const region of fresh) region.grow = 0;
        tween(950, (k) => { for (const region of fresh) region.grow = k; }, () => { for (const region of fresh) region.grow = undefined; forgetAnchors(); }, EASE.out);
      }
      for (const entry of labels) if (baseId(entry.partId) === target.id) entry.skin = null;
      refreshLook();
      forgetAnchors();
      invalidate(500);
    }

    // A belt round two turning parts: a loop square to their axis. Where other
    // parts stand between them it runs outside, behind everything in its way,
    // on pulleys at the ends of both shafts (as a timing belt does), never
    // through the parts.
    function beltPath(part, ends, record) {
      const wheels = [part.from, part.to].map((ref) => parts.get(ref.split(".")[0]));
      const axis = wheels[0].spec.axis || wheels[1].spec.axis || "z";
      const k = { x: 0, y: 1, z: 2 }[axis]; if (k === undefined) return null;
      const [u, v] = [0, 1, 2].filter((i) => i !== k);
      const [a, b] = ends.map((point) => point.toArray());
      const gap = Math.hypot(b[u] - a[u], b[v] - a[v]);
      if (!(gap > 1e-6)) return null;
      const boxOfPart = (item) => { const box = new THREE.Box3(); const own = ownBox(item); if (!own.isEmpty()) box.copy(own.applyMatrix4(restMatrix(item))); return box; };
      const radii = wheels.map((item) => {
        const size = boxOfPart(item).getSize(new THREE.Vector3()).toArray();
        return clamp(Number(item.spec.radius) || Math.min(size[u], size[v]) / 2 || gap * 0.08, gap * 0.04, gap * 0.3);
      });
      const width = Number(part.width) || clamp(Math.min(...radii) * 0.8, gap * 0.03, gap * 0.1);
      const lo = [u, v].map((i, n) => Math.min(a[i], b[i]) - Math.max(...radii)); const hi = [u, v].map((i) => Math.max(a[i], b[i]) + Math.max(...radii));
      const near = [...parts.values()].filter((item) => item !== record && item.visible && !["flow", "text", "arrow", "line", "curve", "link", "group"].includes(item.spec.shape)).map((item) => ({ item, box: boxOfPart(item) }))
        .filter(({ box }) => !box.isEmpty() && box.max.getComponent(u) > lo[0] && box.min.getComponent(u) < hi[0] && box.max.getComponent(v) > lo[1] && box.min.getComponent(v) < hi[1]);
      let at = (a[k] + b[k]) / 2;
      const blocked = near.some(({ item, box }) => !wheels.includes(item) && box.max.getComponent(k) > at - width / 2 && box.min.getComponent(k) < at + width / 2);
      const hubs = [];
      if (blocked) {
        const from = Array.isArray(spec.view?.from) ? Number(spec.view.from[k]) || 0 : 1;
        const side = from < 0 ? 1 : -1;
        at = side < 0 ? Math.min(...near.map(({ box }) => box.min.getComponent(k))) - width * 0.9 : Math.max(...near.map(({ box }) => box.max.getComponent(k))) + width * 0.9;
        radii.forEach((r, i) => { radii[i] = Math.min(r, gap * 0.13); });
      }
      const point = (x, y, z = at) => { const out = [0, 0, 0]; out[u] = x; out[v] = y; out[k] = z; return record.node.worldToLocal(world.localToWorld(new THREE.Vector3(...out))).toArray(); };
      if (blocked) [a, b].forEach((end, i) => hubs.push({ from: point(end[u], end[v], end[k]), to: point(end[u], end[v], at), radius: radii[i] * 0.94, shaft: radii[i] * 0.3, width: width * 1.15 }));
      // Two half circles, the outer tangents between them.
      const turn = Math.atan2(b[v] - a[v], b[u] - a[u]); const lean = Math.acos(clamp((radii[0] - radii[1]) / gap, -1, 1));
      const path = [];
      for (const [end, r, start, stop] of [[a, radii[0], turn + lean, turn + Math.PI * 2 - lean], [b, radii[1], turn - lean, turn + lean]]) for (let i = 0; i <= 14; i += 1) { const t = start + ((stop - start) * i) / 14; path.push(point(end[u] + Math.cos(t) * r, end[v] + Math.sin(t) * r)); }
      path.push(path[0].slice());
      const across = [0, 0, 0]; across[k] = 1;
      return { path, across, width, thickness: Number(part.thickness) || width * 0.14, hubs };
    }

    // "from"/"to" given as part ids (or "part.anchor") become points in the part's own frame.
    function joined(part, record) {
      const where = `part "${part.id}" (${part.shape})`;
      const ca = refCentre(part.from); const cb = refCentre(part.to);
      if (!ca || !cb) throw new Error(`${where}: "${!ca ? part.from : part.to}" is not a part id (or a point [x, y, z]).`);
      if (part.shape === "wire") {
        for (const ref of [part.from, part.to]) {
          if (typeof ref !== "string" || !ref.includes(".")) continue;
          const [id, anchor] = ref.split(".");
          if (!Object.hasOwn(parts.get(id)?.anchors || {}, anchor)) throw new Error(`${where}: unknown terminal "${ref}".`);
        }
      }
      const ends = [refPoint(part.from, cb), refPoint(part.to, ca)];
      // Into a socket: a little way along the direction its opening faces.
      [part.from, part.to].forEach((ref, i) => {
        if (typeof ref !== "string") return;
        const [id, name] = ref.split(".");
        const target = parts.get(id);
        const anchor = name && target?.anchors?.[name];
        if (!anchor?.dir || part.shape === "wire") return;
        const size = subtreeBox(target).getSize(new THREE.Vector3());
        const dir = new THREE.Vector3(...anchor.dir).transformDirection(target.node.matrixWorld);
        world.updateMatrixWorld(true);
        const inWorld = world.localToWorld(ends[i].clone()).addScaledVector(dir, Math.min(size.x, size.y, size.z) * 0.45);
        ends[i] = world.worldToLocal(inWorld);
      });
      record.node.updateMatrixWorld(true);
      const local = ends.map((point) => record.node.worldToLocal(world.localToWorld(point.clone())).toArray());
      const out = { ...part, from: local[0], to: local[1] };
      if (part.loop && typeof part.from === "string" && typeof part.to === "string") { const belt = beltPath(part, ends, record); if (belt) return { ...out, ...belt }; }
      if (part.shape === "ribbon" && !part.across) {
        // Lie flat against the socket: across its long side.
        const socket = [part.to, part.from].map((ref) => (typeof ref === "string" ? parts.get(ref.split(".")[0]) : null)).find((target) => target?.spec.shape === "fpc");
        if (socket) { const v = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), socket.spec.axis === "z" ? Math.PI / 2 : 0).transformDirection(socket.node.matrixWorld); out.across = record.node.worldToLocal(record.node.getWorldPosition(new THREE.Vector3()).add(v)).toArray(); }
      }
      if (part.shape !== "wire") delete out.path;
      return out;
    }

    // Builds the given parts into the scene (the first ones at start, more
    // while a lesson adds them). A part that cannot be built is left out and
    // reported; the rest of the model still appears.
    async function addParts(list, { first = false, animated = null, ghosts = null } = {}) {
      const added = [];
      const fusing = new Map(); // solid record → the parts that join it
      // Solids are meshed in a worker first: the figure keeps moving meanwhile.
      const heavy = solidView ? list.filter((part) => part?.shape === "solid" && !parts.has(part.id)) : [];
      if (heavy.length) {
        const joining = new Map();
        for (const part of heavy) { const target = part.into && !ghosts?.has(part.id) && parts.get(part.into); if (target?.solid && booted) joining.set(target, [...(joining.get(target) || target.spec.ops), ...opsOf(part)]); }
        await Promise.all([...heavy.filter((part) => !(part.into && !ghosts?.has(part.id) && parts.get(part.into)?.solid)).map((part) => global.RenSolid.prepare(part)), ...[...joining].map(([target, ops]) => global.RenSolid.prepare({ ...target.spec, ops }))]);
        if (destroyed) return added;
      }
      for (const given of list) {
        let part = given;
        if (!part || parts.has(part.id)) continue;
        // Operations for a solid already here: an empty holder stands for them.
        const joins = part.shape === "solid" && part.into && parts.get(part.into)?.solid ? parts.get(part.into) : null;
        if (joins && !ghosts?.has(part.id)) { part = { id: given.id, shape: "group", parent: joins.id, explode: false, ...(given.label ? { label: given.label } : {}), ...(given.hidden ? { hidden: true } : {}) }; fusing.set(joins, [...(fusing.get(joins) || []), given]); } else if (joins) part = { ...given, parent: joins.id };
        const record = partRecord(part);
        parts.set(part.id, record);
        added.push(record);
      }
      if (!added.length) return added;
      if (!objectScene && isObjectScene([...parts.values()].map((record) => record.spec))) {
        objectScene = true; ensureEnvironment(); ensureShadows(); lightForObjects();
        // (a figure that began as a helix or molecule and got parts later turns like any other)
        if (booted && !turnState.enabled) startTurntable();
      }
      // Hierarchy first: a part "on" another rides on it.
      for (const record of added) {
        const part = record.spec;
        const onPart = part.on && parts.get(part.on) && parts.get(part.on).spec.shape !== "surface" ? parts.get(part.on) : null;
        const parent = part.parent ? parts.get(part.parent) : onPart;
        if (parent && parent !== record) { parent.node.add(record.node); parent.children.push(record); record.parent = parent; }
        else world.add(record.node);
      }
      const failed = [];
      for (const record of added) {
        const part = record.spec;
        try {
          await buildOne(record);
          toUnits(record);
          applyRepeat(record);
          settleThin(record);
          compileTransform(record);
          if (record.cutPlane && !record.later) cutCaps(record);
        } catch (error) {
          const message = String(error?.message || error);
          failed.push(record);
          note(message.startsWith("part ") ? `${message} It was left out.` : `part "${part.id}" (${part.shape}) was left out: ${message}`);
          continue;
        }
        if (part.label && part.shape !== "text") {
          labels.push({ id: `${record.id}:label`, partId: record.id, text: part.label.text, kind: "callout", color: part.label.color ? cssColor(part.label.color) : null, local: part.label.at ? new THREE.Vector3(...part.label.at.map(Number)) : null, object: record.node, sub: false, order: labels.length, side: part.label.side || null });
        }
      }
      for (const [target, given] of fusing) { try { fuseInto(target, given); } catch (error) { note(`part "${given.map((part) => part.id).join(", ")}" could not join "${target.id}": ${error?.message || error}`); } }
      if (fusing.size) forgetAnchors();
      for (const record of failed) {
        record.node.parent?.remove(record.node);
        if (record.parent) record.parent.children.splice(record.parent.children.indexOf(record), 1);
        parts.delete(record.id);
        added.splice(added.indexOf(record), 1);
      }
      // (known as hidden too: a step's "show" brings back only what is)
      for (const record of added) if (record.spec.hidden) { hiddenSet.add(record.id); setOwnVisible(record, false); }
      applyTransforms();
      // Parts that sit on something are placed once everything exists.
      let onSomething = false;
      for (const record of added) if (record.spec.on) { record.transform(); onSomething = true; }
      if (onSomething) applyTransforms();
      for (const record of added) if (record.later) { try { record.later(); if (record.cutPlane) cutCaps(record); } catch (error) { note(`part "${record.id}" was left out: ${error?.message || error}`); } }
      // Meshes the late builders just made (a flow's particles, a cable) are
      // hidden with their part: a hidden flow left its dots frozen on screen.
      for (const record of added) if (!record.visible) setOwnVisible(record, false);
      settleAssembly(added, animated, first);
      computeExplodeVectors();
      if (!first && sectionOn) ensureCaps();
      return added;
    }

    async function buildAll() {
      const ghosts = previewParts();
      const ids = new Set(ghosts.map((part) => part.id));
      const added = await addParts([...(spec.parts || []), ...ghosts], { first: true, ghosts: ids });
      for (const record of added) if (ids.has(record.id)) { record.preview = true; record.wasPreview = true; }
    }

    // The parts a lesson's later steps build ("preview", listed by the
    // board): built at the start with the rest, so the camera frames the
    // finished figure and the assembly is settled knowing every part, and
    // drawn as ghosts until their step builds them (buildMore lands them).
    // Parts a step reveals (hidden) and the ones on or in them, flows and
    // texts are left to appear when they come.
    const PREVIEW_SKIP = new Set(["flow", "text", "arrow", "line", "curve", "link"]);
    function previewParts() {
      if (!Array.isArray(spec.preview) || !spec.preview.length || !Spec?.normalizeModelSpec || !objectSceneFor([...(spec.parts || []), ...spec.preview])) return [];
      const own = new Set((spec.parts || []).map((part) => part.id));
      let list = [];
      try {
        const probe = Spec.normalizeModelSpec({ parts: spec.preview, known: [...own], context: spec.parts, units: spec.units, axis: spec.axis });
        list = (probe.spec?.parts || []).filter((part) => part?.id && !own.has(part.id));
      } catch { return []; }
      const byId = new Map([...(spec.parts || []), ...list].map((part) => [part.id, part]));
      const hostOf = (part) => part.parent || part.on || (typeof part.from === "string" ? part.from.split(".")[0] : null);
      const hidden = (part) => { for (let cursor = part, n = 0; cursor && n < 40; cursor = byId.get(hostOf(cursor)), n += 1) if (cursor.hidden) return true; return false; };
      let kept = list.filter((part) => !hidden(part) && !PREVIEW_SKIP.has(part.shape));
      // (a part on or joined to one left out waits for it)
      for (let pass = 0; pass < 8; pass += 1) {
        const ok = new Set([...own, ...kept.map((part) => part.id)]);
        const next = kept.filter((part) => [part.parent, part.on, typeof part.from === "string" ? part.from.split(".")[0] : null, typeof part.to === "string" ? part.to.split(".")[0] : null].every((ref) => !ref || ok.has(ref)));
        if (next.length === kept.length) break;
        kept = next;
      }
      return kept;
    }
    // (not for plots and graphs: their steps draw on axes)
    function objectSceneFor(list) {
      return !list.some((part) => MATH_SHAPES.has(part?.shape));
    }

    // The cut face of a part opened by "cutaway": its inside drawn flat, so
    // a solid looks cut through and a shell shows a plain inner wall.
    function cutCaps(record) {
      if (record.solid) {
        const base = record.solids[0];
        if (!base || base.userData.cutCap) return;
        const cap = solidView.capFor(record, (Array.isArray(base.material) ? base.material[0] : base.material).clippingPlanes, record.cutPlane, capMaterial);
        base.userData.cutCap = cap;
        base.add(cap);
        return;
      }
      for (const mesh of record.solids.slice()) {
        const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        if (!mat || mat.side === THREE.DoubleSide || mesh.userData.cutCap) continue;
        const css = mat.userData.css || "#d1d1d6";
        const capMat = capMaterial(css, mat.clippingPlanes, record.cutPlane);
        const cap = mesh.isInstancedMesh ? new THREE.InstancedMesh(mesh.geometry, capMat, mesh.count) : new THREE.Mesh(mesh.geometry, capMat);
        if (mesh.isInstancedMesh) cap.instanceMatrix = mesh.instanceMatrix;
        cap.raycast = () => {};
        cap.userData.noFit = true;
        cap.userData.isCap = true;
        cap.userData.partId = record.id;
        mesh.userData.cutCap = cap;
        mesh.add(cap);
      }
    }

    // The face a cut leaves: flat, a little lighter than the part, with fine
    // diagonal hatching laid where the eye ray meets the cut plane (fixed to
    // the model, so it turns with it), like a textbook's sectioned metal.
    // (MeshBasicMaterial gets no cameraPosition from three: the cut faces carry their own.)
    const hatchShared = { modelInv: { value: new THREE.Matrix4() }, spacing: { value: 0.05 }, eye: { value: new THREE.Vector3() } };
    const capMats = new Set();
    // flesh (a solid's section, solid-view.js): its colours come from a picture of the true section.
    function capMaterial(css, clippingPlanes, plane, { hatch = true, flesh = null } = {}) {
      // 22% lighter than the part; a dark part's cut face a little more, so it reads.
      let lum = 0.5;
      try { const c = new THREE.Color().setStyle(css); lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; } catch { lum = 0.5; }
      const capMat = track(new THREE.MeshBasicMaterial({ color: linearColor(mixCss(css, "#ffffff", lum < 0.25 ? 0.34 : 0.22)), side: THREE.BackSide, clippingPlanes }));
      // The inner back wall that stands in for the cut face may lie right on
      // another part (a cylinder head on its block): the cut face wins there, or
      // the two flicker through each other and the pen inks every speck. Flat
      // walls only: a round one would come through its own outline.
      const lift = !flesh && renderer?.capabilities?.isWebGL2;
      if (lift) capMat.userData.capLift = true;
      const capPlane = { value: new THREE.Vector4(0, 0, 1, 1e6) };
      capMat.userData.capPlane = capPlane;
      if (flesh) capMat.userData.capUniforms = { capPlane, renEye: hatchShared.eye, fleshMap: flesh.map, fleshO: flesh.o, fleshU: flesh.u, fleshV: flesh.v, fleshInv: flesh.inv, fleshExact: flesh.exact };
      capMat.userData.plane = plane;
      capMats.add(capMat);
      capMat.onBeforeCompile = (shader) => {
        if (flesh) { shader.uniforms.fleshMap = flesh.map; shader.uniforms.fleshO = flesh.o; shader.uniforms.fleshU = flesh.u; shader.uniforms.fleshV = flesh.v; shader.uniforms.fleshInv = flesh.inv; shader.uniforms.fleshExact = flesh.exact; }
        shader.uniforms.capPlane = capPlane;
        shader.uniforms.renModelInv = hatchShared.modelInv;
        shader.uniforms.renHatch = hatchShared.spacing;
        shader.uniforms.renEye = hatchShared.eye;
        if (lift) shader.vertexShader = `varying vec3 vCapNormal;\n${shader.vertexShader}`.replace("#include <begin_vertex>", "#include <begin_vertex>\n  vCapNormal = normal;");
        shader.fragmentShader = `${lift ? "varying vec3 vCapNormal;\n" : ""}uniform vec4 capPlane;\nuniform mat4 renModelInv;\nuniform float renHatch;\nuniform vec3 renEye;\n${flesh ? "uniform sampler2D fleshMap;\nuniform vec3 fleshO;\nuniform vec3 fleshU;\nuniform vec3 fleshV;\nuniform mat4 fleshInv;\nuniform float fleshExact;\nuniform mat4 projectionMatrix;\n" : ""}${shader.fragmentShader.replace(
          "gl_FragColor = vec4( outgoingLight, diffuseColor.a );",
          `#if NUM_CLIPPING_PLANES > 0
          vec3 pView = -vClipPosition;
          mat3 rv = mat3( viewMatrix );
          vec3 pWorld = transpose( rv ) * ( pView - viewMatrix[ 3 ].xyz );
          vec3 rayDir = normalize( pWorld - renEye );
          float denom = dot( capPlane.xyz, rayDir );
          vec3 onPlane = pWorld;
          if ( abs( denom ) > 1e-4 ) onPlane = renEye + rayDir * ( -( dot( capPlane.xyz, renEye ) + capPlane.w ) / denom );
          vec3 lp = ( renModelInv * vec4( onPlane, 1.0 ) ).xyz;
${flesh ? `          vec3 fp = ( fleshInv * vec4( onPlane, 1.0 ) ).xyz - fleshO;
          vec2 cutUv = vec2( dot( fp, fleshU ), dot( fp, fleshV ) );
          vec4 cut = texture2D( fleshMap, cutUv );
          outgoingLight = sRGBToLinear( vec4( cut.rgb, 1.0 ) ).rgb;
          #if __VERSION__ >= 300
          // (while its regions move the picture is the resting one: then the back faces alone say where the cut is)
          gl_FragDepth = gl_FragCoord.z;
          if ( fleshExact > 0.5 ) {
            if ( cut.a < 0.5 || cutUv.x < 0.0 || cutUv.x > 1.0 || cutUv.y < 0.0 || cutUv.y > 1.0 ) discard;
            vec4 cp = projectionMatrix * viewMatrix * vec4( onPlane, 1.0 );
            gl_FragDepth = clamp( cp.z / cp.w * 0.5 + 0.5, 0.0, 1.0 );
          }
          #endif
` : ""}${lift ? `          vec3 turn = fwidth( vCapNormal );
          gl_FragDepth = gl_FragCoord.z - ( turn.x + turn.y + turn.z < 1e-4 ? 1.5e-5 : 0.0 );
` : ""}${hatch ? `          float hu = dot( lp, vec3( 0.7071, 0.7071, 0.31 ) ) / renHatch;
          float hd = abs( fract( hu ) - 0.5 );
          float hw = max( fwidth( hu ), 1e-4 );
          float hatch = 1.0 - smoothstep( 0.9 * hw, 1.9 * hw, hd );
          outgoingLight *= 1.0 - 0.3 * hatch;
` : ""}          #endif
          gl_FragColor = vec4( outgoingLight, diffuseColor.a );`)}`;
      };
      capMat.customProgramCacheKey = () => `ren-cut-face${flesh ? "-flesh" : ""}${lift ? "-lift" : ""}${hatch ? "" : "-plain"}`;
      return capMat;
    }
    // Per frame: each cut face's plane and the model frame for its hatching.
    function updateCutFaces() {
      world.updateMatrixWorld();
      hatchShared.modelInv.value.copy(world.matrixWorld).invert();
      camera.updateMatrixWorld();
      hatchShared.eye.value.setFromMatrixPosition(camera.matrixWorld);
      hatchShared.spacing.value = Math.max(1e-4, contentRadius * 0.026);
      for (const mat of capMats) {
        const plane = mat.userData.plane;
        if (plane) mat.userData.capPlane.value.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      }
      if (solidView?.solids.size && solidView.updateCaps(nowMs())) invalidate(140);
    }

    // A part opened by its own "cutaway": the half toward the axis is removed
    // (through the middle of the part, or "at" along the axis), wherever the part goes.
    const cutNormal = new THREE.Vector3();
    const cutPoint = new THREE.Vector3();
    const viewLocal = new THREE.Vector3();
    const VIEW_AXES = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];
    function placeCutPlane(record) {
      const cut = record.spec.cutaway;
      if (!record.cutBox) { const box = ownBox(record); if (box.isEmpty()) return; record.cutBox = box; }
      let axisValue = cut.axis;
      if (cut.view) {
        // Facing the viewer: the half of the part toward the camera is taken
        // away, through the side of the part that faces the camera most (a
        // ship is cut along its keel line). It is chosen for the figure at
        // its resting angle, so the cut stays put while the figure orbits
        // and swings (the orbit only turns as far as the opening stays in view).
        const centreWorld = record.node.localToWorld(record.cutBox.getCenter(cutPoint).clone());
        const eye = wholeEye() || camera.position.clone();
        if (turnState.enabled) turnPoint(eye, turnState.yaw - turnState.rest);
        // (picked in the model's frame, where the plane is laid below: in the
        // part's own frame a housing a step has turned half round, a hub shell
        // driven 160°, got its cut on the far side and closed up)
        viewLocal.copy(eye).sub(centreWorld).transformDirection(new THREE.Matrix4().copy(world.matrixWorld).invert());
        const score = (a) => viewLocal.x * a[0] + viewLocal.y * a[1] + viewLocal.z * a[2];
        let best = record.viewAxis || VIEW_AXES[2];
        for (const candidate of VIEW_AXES) if (score(candidate) > score(best) + 0.18) best = candidate;
        record.viewAxis = best;
        axisValue = best;
      }
      const axis = cutNormal.set(axisValue[0], axisValue[1], axisValue[2]).normalize();
      const centre = record.cutBox.getCenter(cutPoint);
      const at = typeof cut.at === "number" ? cut.at : centre.dot(axis);
      // In the model's frame the axis is fixed (toward the viewer stays toward the viewer).
      cutPoint.copy(centre).addScaledVector(axis, at - centre.dot(axis));
      record.node.localToWorld(cutPoint);
      const normalWorld = axis.clone().transformDirection(world.matrixWorld).negate();
      record.cutPlane.setFromNormalAndCoplanarPoint(normalWorld, cutPoint);
    }

    // ------------------------------------------------------------ transforms & explode
    const offEuler = new THREE.Euler();
    const offQuat = new THREE.Quaternion();
    const offPivot = new THREE.Vector3();
    const offTurned = new THREE.Vector3();
    let appearDrop = 0;
    function applyTransforms() {
      for (const record of parts.values()) {
        const node = record.node;
        if (record.orbitPos) node.position.copy(record.orbitPos);
        else node.position.copy(record.basePosition).add(record.animPos);
        node.position.addScaledVector(record.explodeVector, explodeAmount);
        node.quaternion.copy(record.baseQuaternion);
        // Timeline pose: an offset from where the part belongs (and a turn about its pivot).
        if (record.offPos.lengthSq() > 0) node.position.add(record.offPos);
        if (record.offRot.lengthSq() > 0) {
          offEuler.set(record.offRot.x * DEG, record.offRot.y * DEG, record.offRot.z * DEG, "XYZ");
          offQuat.setFromEuler(offEuler);
          if (record.spec.pivot) {
            offPivot.set(record.spec.pivot[0], record.spec.pivot[1], record.spec.pivot[2]).multiply(record.baseScale);
            offTurned.copy(offPivot).applyQuaternion(offQuat);
            node.position.add(offPivot.sub(offTurned).applyQuaternion(record.baseQuaternion));
          }
          node.quaternion.multiply(offQuat);
        }
        node.quaternion.multiply(record.animQuat);
        node.scale.copy(record.baseScale).multiply(record.animScale).multiply(record.offScale);
        if (record.appear !== 1) {
          const from = record.appearSoft ? 0.86 : 0.55;
          node.scale.multiplyScalar(from + (1 - from) * record.appear);
          if (record.appear < 1 && !record.appearSoft) node.position.y += (1 - record.appear) * appearDrop;
        }
        if (record.twin) { record.twin.position.copy(node.position); record.twin.quaternion.copy(node.quaternion); record.twin.scale.copy(node.scale); }
      }
      world.updateMatrixWorld(true);
      solveLinks();
      for (const record of parts.values()) {
        if (record.updateWire && record.visible) record.updateWire();
        if (record.cutPlane) placeCutPlane(record);
      }
    }

    // ------------------------------------------------------------ linked motion
    // spec.links (model3d-spec): a crank drives a piston through a rod (the
    // piston slides on the line from the crank to where it was placed; the
    // rod joins the crank pin to the piston), and a part rides a point of
    // another part. Solved after the frame's own motion, in the model's
    // frame (the world group); gears and belts are spins set by the spec.
    const linkQ = new THREE.Quaternion();
    function modelQuat(node, out) {
      node.getWorldQuaternion(out);
      world.getWorldQuaternion(linkQ);
      return out.premultiply(linkQ.invert());
    }
    function restPose(record) {
      const parent = record.node.parent || world;
      const p = record.basePosition.clone();
      parent.localToWorld(p);
      world.worldToLocal(p);
      const q = record.baseQuaternion.clone().premultiply(modelQuat(parent, new THREE.Quaternion()));
      return { p, q, m: new THREE.Matrix4().compose(p, q, record.baseScale) };
    }
    function setModelPose(record, position, quaternion = null) {
      const parent = record.node.parent || world;
      const p = position.clone();
      world.localToWorld(p);
      parent.worldToLocal(p);
      record.node.position.copy(p);
      if (quaternion) record.node.quaternion.copy(modelQuat(parent, new THREE.Quaternion()).invert().multiply(quaternion));
      record.node.updateMatrixWorld(true);
    }
    function crankRest(link, driver, follower) {
      if (!driver.spinAxis) return null;
      const pose = restPose(driver);
      let C = pose.p;
      const a = new THREE.Vector3(...driver.spinAxis).normalize().applyQuaternion(pose.q).normalize();
      const P0 = restPose(follower).p;
      // A crank kit's pins (pin1, pin2, …): the piston follows the pin
      // nearest it along the shaft, with that pin's throw and angle.
      const pins = Object.entries(driver.anchors || {}).filter(([name]) => /^pin\d*$/.test(name)).map(([, anchor]) => new THREE.Vector3(...anchor.at).applyMatrix4(pose.m));
      const pin = link.pin && driver.anchors?.[link.pin] ? new THREE.Vector3(...driver.anchors[link.pin].at).applyMatrix4(pose.m) : pins.sort((p, q) => Math.abs(a.dot(p.clone().sub(P0))) - Math.abs(a.dot(q.clone().sub(P0))))[0];
      if (pin) C = C.clone().addScaledVector(a, a.dot(pin.clone().sub(C)));
      const v = P0.clone().sub(C);
      const s = v.clone().addScaledVector(a, -a.dot(v));
      if (s.lengthSq() < 1e-10) s.set(0, 1, 0).addScaledVector(a, -a.y);
      if (s.lengthSq() < 1e-10) s.set(1, 0, 0).addScaledVector(a, -a.x);
      s.normalize();
      const w = new THREE.Vector3().crossVectors(a, s).normalize();
      const along = v.dot(s);
      const radial = pin ? pin.clone().sub(C) : null;
      const r = Math.max(1e-4, Number(link.throw) || (radial ? radial.length() : 0) || Number(driver.spec.throw) || along * 0.3);
      const phi = Number.isFinite(Number(link.phase)) && link.phase != null ? Number(link.phase) * DEG : radial ? Math.atan2(radial.dot(w), radial.dot(s)) : 0;
      // The piston as placed is at the top of its stroke (pin toward it): it
      // travels down from there by twice the throw, whatever the pin's angle.
      const L = Number(link.length) || along - r;
      const rest = { C, a, s, w, P0, r, phi, L: Math.max(L, r * 1.05) };
      // The rod: its long axis (as placed) turns to run from the pin to the
      // piston, its middle on the middle between them.
      const rod = link.rod ? parts.get(link.rod) : null;
      if (rod) {
        const pose = restPose(rod);
        const box = ownBox(rod);
        const size = box.isEmpty() ? new THREE.Vector3(0, 1, 0) : box.getSize(new THREE.Vector3());
        const axisLocal = size.x >= size.y && size.x >= size.z ? new THREE.Vector3(1, 0, 0) : size.z >= size.y ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
        const dir0 = axisLocal.applyQuaternion(pose.q).normalize();
        if (dir0.dot(P0.clone().sub(crankPin(rest, phi))) < 0) dir0.negate();
        const middle = box.isEmpty() ? pose.p.clone() : box.getCenter(new THREE.Vector3()).applyMatrix4(pose.m);
        rest.rod = { Rq0: pose.q, dir0, offset: pose.p.clone().sub(middle) };
      }
      return rest;
    }
    function crankPin(rest, alpha) {
      return rest.C.clone().addScaledVector(rest.s, rest.r * Math.cos(alpha)).addScaledVector(rest.w, rest.r * Math.sin(alpha));
    }
    function crankReach(rest, alpha) {
      const sin = rest.r * Math.sin(alpha);
      return rest.r * Math.cos(alpha) + Math.sqrt(Math.max(0, rest.L * rest.L - sin * sin));
    }
    function solveLinks() {
      if (!Array.isArray(spec.links) || !spec.links.length || explodeAmount > 1e-3) return;
      for (const link of spec.links) {
        const driver = parts.get(link.driver);
        const follower = parts.get(link.follower);
        if (!driver || !follower) continue;
        if (link.kind === "crank") {
          if (!link.rest) link.rest = crankRest(link, driver, follower);
          const rest = link.rest;
          if (!rest) continue;
          const alpha = (driver.spinAngle || 0) + rest.phi;
          const piston = rest.P0.clone().addScaledVector(rest.s, crankReach(rest, alpha) - (rest.r + rest.L));
          setModelPose(follower, piston);
          const rod = link.rod ? parts.get(link.rod) : null;
          if (rod && rest.rod) {
            const pin = crankPin(rest, alpha);
            const turn = new THREE.Quaternion().setFromUnitVectors(rest.rod.dir0, piston.clone().sub(pin).normalize());
            const mid = pin.clone().add(piston).multiplyScalar(0.5);
            setModelPose(rod, mid.add(rest.rod.offset.clone().applyQuaternion(turn)), turn.multiply(rest.rod.Rq0));
          }
        } else if (link.kind === "follow") {
          if (!link.local) {
            const point = link.at ? new THREE.Vector3(...link.at) : restPose(follower).p.applyMatrix4(restPose(driver).m.clone().invert());
            link.local = point;
          }
          const p = link.local.clone();
          driver.node.localToWorld(p);
          world.worldToLocal(p);
          setModelPose(follower, p);
        }
      }
    }

    function subtreeBox(record, box = new THREE.Box3()) {
      record.node.updateMatrixWorld(true);
      return objectBox(record.node, box);
    }

    // Box3 that understands instanced meshes and skips helpers.
    function objectBox(root, box = new THREE.Box3()) {
      const tmp = new THREE.Box3();
      const m = new THREE.Matrix4();
      root.traverseVisible((object) => {
        if (object.userData.noFit) return;
        const geometry = object.geometry;
        if (!geometry || object.isSprite) return;
        if (!geometry.boundingBox) geometry.computeBoundingBox();
        if (object.isInstancedMesh) {
          if (!object.userData.instanceBox) {
            const local = new THREE.Box3();
            for (let i = 0; i < object.count; i += 1) {
              object.getMatrixAt(i, m);
              tmp.copy(geometry.boundingBox).applyMatrix4(m);
              local.union(tmp);
            }
            object.userData.instanceBox = local;
          }
          tmp.copy(object.userData.instanceBox).applyMatrix4(object.matrixWorld);
        } else tmp.copy(geometry.boundingBox).applyMatrix4(object.matrixWorld);
        if (!tmp.isEmpty()) box.union(tmp);
      });
      return box;
    }

    // Automatic explode: along the main axis when the parts stack, otherwise
    // outward from the assembly's centre.
    function computeExplodeVectors() {
      const tops = [...parts.values()].filter((record) => !record.parent);
      let level = tops;
      if (level.length === 1 && level[0].children.length >= 2) level = level[0].children;
      const movable = level.filter((record) => record.spec.explode !== false && !Array.isArray(record.spec.explode));
      for (const record of parts.values()) {
        if (Array.isArray(record.spec.explode)) record.explodeVector.set(...record.spec.explode.map((v) => Number(v) || 0));
        else record.explodeVector.set(0, 0, 0);
      }
      if (movable.length < 2) return;
      const prev = explodeAmount;
      explodeAmount = 0;
      applyTransforms();
      // A part that is hidden now (it appears in a later step) still has a
      // place: measured from its own meshes, never an empty box (whose
      // infinite corners made every part's position NaN).
      const boxOf = (record) => {
        const box = subtreeBox(record);
        if (!box.isEmpty()) return box;
        const own = ownBox(record);
        if (!own.isEmpty()) return own.applyMatrix4(record.node.matrixWorld);
        const at = record.node.getWorldPosition(new THREE.Vector3());
        return box.set(at, at.clone());
      };
      const centers = movable.map((record) => boxOf(record).getCenter(new THREE.Vector3()));
      const all = objectBox(world);
      const assemblyCenter = all.getCenter(new THREE.Vector3());
      const radius = Math.max(1e-3, all.getSize(new THREE.Vector3()).length() / 2);
      // Principal axis of the part centres.
      const cov = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
      for (const c of centers) {
        const d = [c.x - assemblyCenter.x, c.y - assemblyCenter.y, c.z - assemblyCenter.z];
        for (let i = 0; i < 3; i += 1) for (let j = 0; j < 3; j += 1) cov[i][j] += d[i] * d[j];
      }
      let v = [0.3, 1, 0.2];
      for (let k = 0; k < 24; k += 1) {
        const next = [0, 1, 2].map((i) => cov[i][0] * v[0] + cov[i][1] * v[1] + cov[i][2] * v[2]);
        const len = Math.hypot(...next) || 1;
        v = next.map((x) => x / len);
      }
      const main = new THREE.Vector3(...v);
      const trace = cov[0][0] + cov[1][1] + cov[2][2];
      const along = centers.reduce((total, c) => total + Math.pow(new THREE.Vector3().subVectors(c, assemblyCenter).dot(main), 2), 0);
      const stacked = trace > 1e-9 && along / trace > 0.82;
      const scale = (spec.explode?.scale || 1);
      const toLocal = (record, worldVector) => {
        const parentInverse = record.node.parent ? new THREE.Matrix4().copy(record.node.parent.matrixWorld).invert() : new THREE.Matrix4();
        const length = worldVector.length();
        return length < 1e-9 ? new THREE.Vector3() : worldVector.clone().transformDirection(parentInverse).multiplyScalar(length);
      };
      if (stacked) {
        // A stack (engine, lamp, sandwich of layers): parts move apart along
        // the axis in order, so nested parts (a piston in its cylinder) come
        // fully out and nothing overlaps.
        if (main.y < -0.2 || (Math.abs(main.y) <= 0.2 && main.x + main.z < 0)) main.negate();
        const items = movable.map((record, i) => {
          const box = boxOf(record);
          let lo = Infinity; let hi = -Infinity;
          for (let k = 0; k < 8; k += 1) {
            const value = new THREE.Vector3(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z).dot(main);
            lo = Math.min(lo, value); hi = Math.max(hi, value);
          }
          const size = box.getSize(new THREE.Vector3());
          return { record, lo, hi, s: centers[i].dot(main), volume: size.x * size.y * size.z, shift: 0 };
        }).sort((a, b) => a.s - b.s);
        const length = items[items.length - 1].hi - items[0].lo;
        const gap = Math.max(length * 0.1, radius * 0.08) * scale;
        let anchor = 0;
        items.forEach((item, i) => { if (item.volume > items[anchor].volume) anchor = i; });
        let cursor = items[anchor].hi;
        for (let i = anchor + 1; i < items.length; i += 1) {
          items[i].shift = Math.max(0, cursor + gap - items[i].lo);
          cursor = items[i].hi + items[i].shift;
        }
        cursor = items[anchor].lo;
        for (let i = anchor - 1; i >= 0; i -= 1) {
          items[i].shift = Math.min(0, cursor - gap - items[i].hi);
          cursor = items[i].lo + items[i].shift;
        }
        for (const item of items) item.record.explodeVector.copy(toLocal(item.record, main.clone().multiplyScalar(item.shift)));
      } else {
        movable.forEach((record, i) => {
          const offset = new THREE.Vector3().subVectors(centers[i], assemblyCenter);
          const dir = offset.lengthSq() > (radius * 0.02) ** 2 ? offset.clone().multiplyScalar(1 / radius) : new THREE.Vector3(0, i % 2 ? -0.4 : 0.4, 0);
          record.explodeVector.copy(toLocal(record, dir.multiplyScalar(radius * 0.9 * scale)));
        });
      }
      for (const record of movable) if (![record.explodeVector.x, record.explodeVector.y, record.explodeVector.z].every(Number.isFinite)) record.explodeVector.set(0, 0, 0);
      explodeAmount = prev;
      applyTransforms();
    }

    // ------------------------------------------------------------ visibility, x-ray, highlight
    function setOwnVisible(record, on) {
      // A part waiting for its moment in her sentence stays hidden until then
      // (a ghost waiting to turn solid stays a ghost).
      if (on && record.revealPending && !record.preview) on = false;
      record.visible = on;
      for (const mesh of record.meshes) mesh.visible = on;
      for (const line of record.lines) line.visible = on;
      for (const cap of record.caps) cap.visible = on && sectionOn;
    }

    function partMaterials(record) {
      const set = new Set();
      for (const mesh of record.meshes) for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) if (mat) set.add(mat);
      return [...set];
    }

    // Highlight = a crisp accent outline (a back-face hull pushed out along
    // the normals), so the part keeps its own colour.
    let haloShared = null;
    // (cut where its part is cut: by the section, and by its own cutaway, which may come later)
    const haloPlanes = (record) => [...(record.spec.cut !== false ? [sectionPlane] : []), ...(record.cutPlane ? [record.cutPlane] : [])];
    // How thick a mesh is: twice its volume over its surface (a rod's radius).
    function girthOf(mesh) {
      const geometry = mesh.geometry;
      if (geometry.userData.girth != null) return geometry.userData.girth;
      const pos = geometry.getAttribute("position"); const index = geometry.index?.array || null;
      const range = geometry.drawRange; const count = Math.min(index ? index.length : pos.count, Number.isFinite(range.count) ? range.start + range.count : Infinity);
      const P = pos.array; const step = pos.itemSize || 3;
      let volume = 0; let area = 0;
      for (let i = range.start || 0; i + 2 < count; i += 3) {
        const a = (index ? index[i] : i) * step; const b = (index ? index[i + 1] : i + 1) * step; const c = (index ? index[i + 2] : i + 2) * step;
        const ux = P[b] - P[a]; const uy = P[b + 1] - P[a + 1]; const uz = P[b + 2] - P[a + 2]; const vx = P[c] - P[a]; const vy = P[c + 1] - P[a + 1]; const vz = P[c + 2] - P[a + 2];
        const nx = uy * vz - uz * vy; const ny = uz * vx - ux * vz; const nz = ux * vy - uy * vx;
        area += Math.sqrt(nx * nx + ny * ny + nz * nz) / 2; volume += (P[a] * nx + P[a + 1] * ny + P[a + 2] * nz) / 6;
      }
      geometry.userData.girth = area > 0 && Number.isFinite(volume) ? (2 * Math.abs(volume)) / area : 0;
      return geometry.userData.girth;
    }
    function haloFor(mesh, record) {
      if (mesh.userData.halo) {
        const planes = haloPlanes(record); const mat = mesh.userData.halo.material;
        if (planes.length !== (mat.clippingPlanes || []).length || planes.some((plane, i) => plane !== mat.clippingPlanes[i])) { mat.clippingPlanes = planes; mat.needsUpdate = true; const mask = mesh.userData.halo.userData.mask.material; mask.clippingPlanes = planes; mask.needsUpdate = true; }
        return mesh.userData.halo;
      }
      const count = mesh.geometry.index ? mesh.geometry.index.count / 3 : mesh.geometry.getAttribute("position").count / 3;
      if (count > 120000 || !mesh.geometry.getAttribute("normal")) return null;
      if (!haloShared) haloShared = { opacity: { value: 0.9 } };
      const box = subtreeBox(record);
      const worldScale = new THREE.Vector3();
      mesh.getWorldScale(worldScale);
      const instanceScale = mesh.isInstancedMesh ? (() => { const m = new THREE.Matrix4(); mesh.getMatrixAt(0, m); return new THREE.Vector3().setFromMatrixScale(m).x || 1; })() : 1;
      // As wide as a pen line on a big part, and never thicker than a thin one
      // itself (a ray, a strand, a wire drowned in its own glow).
      const reach = Math.min(box.getSize(new THREE.Vector3()).length() * 0.0085, Math.max(contentRadius * 0.0045, girthOf(mesh) * Math.max(worldScale.x, worldScale.y, worldScale.z) * instanceScale * 0.55), contentRadius * 0.016);
      const width = Math.max(1e-4, reach / Math.max(1e-6, Math.max(worldScale.x, worldScale.y, worldScale.z) * instanceScale));
      const mat = track(new THREE.MeshBasicMaterial({ color: linearColor(THEME.accent), side: THREE.BackSide, transparent: true, depthWrite: true, clippingPlanes: haloPlanes(record) }));
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.haloWidth = { value: width };
        shader.uniforms.haloOpacity = haloShared.opacity;
        shader.vertexShader = `uniform float haloWidth;\n${shader.vertexShader.replace("#include <begin_vertex>", "vec3 transformed = vec3( position ) + normalize( normal ) * haloWidth;")}`;
        shader.fragmentShader = `uniform float haloOpacity;\n${shader.fragmentShader.replace("vec4 diffuseColor = vec4( diffuse, opacity );", "vec4 diffuseColor = vec4( diffuse, opacity * haloOpacity );")}`;
      };
      mat.customProgramCacheKey = () => "ren-halo";
      const halo = mesh.isInstancedMesh ? new THREE.InstancedMesh(mesh.geometry, mat, mesh.count) : new THREE.Mesh(mesh.geometry, mat);
      if (mesh.isInstancedMesh) halo.instanceMatrix = mesh.instanceMatrix;
      halo.raycast = () => {};
      halo.userData.noFit = true;
      halo.visible = false;
      mesh.add(halo);
      mesh.userData.halo = halo;
      // Through a see-through part the glow's far side would show and paint the
      // whole part blue: its own outline is kept free of glow (stencil).
      mat.stencilRef = 1; mat.stencilFunc = THREE.NotEqualStencilFunc;
      const maskMat = track(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, colorWrite: false, depthWrite: false, depthTest: false, clippingPlanes: mat.clippingPlanes, stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp }));
      const mask = mesh.isInstancedMesh ? new THREE.InstancedMesh(mesh.geometry, maskMat, mesh.count) : new THREE.Mesh(mesh.geometry, maskMat);
      if (mesh.isInstancedMesh) mask.instanceMatrix = mesh.instanceMatrix;
      mask.raycast = () => {}; mask.userData.noFit = true; mask.visible = false; mask.renderOrder = -2; halo.renderOrder = -1;
      mesh.add(mask); halo.userData.mask = mask;
      return halo;
    }

    // ---- A part that changes state wears another colour (a step's tint):
    // over its own, eased in, and kept when the part is corrected meanwhile.
    let tints = new Map();
    function tintables(ref) {
      const record = recordOf(ref);
      if (!record) return [];
      const below = record.region ? [record] : [...parts.values()].filter((item) => item === record || isAncestorOf(record, item.id));
      return below.flatMap((item) => partMaterials(item)).filter((mat) => mat.color && !mat.userData.tintSkip);
    }
    function tintTarget(mat, css) {
      const look = mat.userData.ownLook ||= { color: mat.color.clone(), emissive: mat.emissive ? (mat.userData.base?.emissive || mat.emissive).clone() : null, glow: mat.userData.base?.emissiveIntensity ?? mat.emissiveIntensity ?? 0 };
      if (!css) return { color: look.color, emissive: look.emissive, glow: look.glow };
      // (a glowing or a cut face carries half its colour as light: the same share of the new one)
      const tone = linearColor(toneOf(css));
      const lit = look.glow > 0.2;
      return { color: lit ? tone.clone().multiplyScalar(0.55) : tone, emissive: look.emissive ? tone.clone() : null, glow: lit ? look.glow : 0.16 };
    }
    function wear(mat, css, from, k) {
      const to = tintTarget(mat, css);
      mat.color.lerpColors(from.color, to.color, k);
      if (to.emissive && mat.emissive) { mat.emissive.lerpColors(from.emissive, to.emissive, k); mat.emissiveIntensity = from.glow + (to.glow - from.glow) * k; }
      if (mat.userData.base && mat.emissive) { (mat.userData.base.emissive ||= new THREE.Color()).copy(mat.emissive); mat.userData.base.emissiveIntensity = mat.emissiveIntensity; }
      mat.userData.worn = css || null;
    }
    const lookNow = (mat) => ({ color: mat.color.clone(), emissive: mat.emissive ? mat.emissive.clone() : null, glow: mat.emissiveIntensity ?? 0 });
    function tintTo(next, ms) {
      const refs = new Set([...tints.keys(), ...next.keys()]);
      tints = new Map(next);
      if (!refs.size) return;
      const changes = [];
      for (const ref of refs) {
        const css = next.get(ref) || null;
        for (const mat of tintables(ref)) if ((mat.userData.worn || null) !== css && (css || ![...next.keys()].some((other) => other !== ref && tintables(other).includes(mat)))) changes.push({ mat, css, from: lookNow(mat) });
        const record = recordOf(ref);
        const solid = record?.region ? record.owner : record;
        if (solid?.solid) solidView.tint(solid, record.region ? record.region.key : "", css);
      }
      if (!changes.length) return;
      const paint = (k) => { for (const { mat, css, from } of changes) wear(mat, css, from, k); };
      if (ms > 0) tween(ms, paint); else paint(1);
    }
    function refreshLook() {
      for (const [ref, css] of tints) for (const mat of tintables(ref)) if ((mat.userData.worn || null) !== css) wear(mat, css, lookNow(mat), 1);
      const elapsed = nowMs() - highlightStart;
      if (haloShared) haloShared.opacity.value = elapsed < 2600 ? 0.5 + 0.45 * (0.5 + 0.5 * Math.cos(elapsed / 190)) : 0.72;
      for (const record of parts.values()) {
        // A part a later step builds (preview) is a faint ghost until then:
        // the finished figure reads from the first frame.
        const preview = Boolean(record.preview);
        const ghost = preview || (xrayKeep && !xrayKeep.has(record.id));
        const lit = !preview && (highlightSet.has(record.id) || [...highlightSet].some((id) => isAncestorOf(parts.get(id), record.id)));
        for (const mat of partMaterials(record)) {
          const base = mat.userData.base || { opacity: 1, transparent: false, depthWrite: true };
          // On the user's screen (often a light page) see-through parts keep
          // more body, or they vanish.
          const opacity = (preview ? Math.min(base.opacity, PREVIEW_OPACITY) : ghost ? Math.min(base.opacity, overlay ? 0.3 : 0.2) : base.opacity) * record.animOpacity;
          const transparent = ghost || base.transparent || opacity < 0.999;
          if (mat.transparent !== transparent) { mat.transparent = transparent; mat.needsUpdate = true; }
          mat.opacity = opacity;
          mat.depthWrite = ghost ? false : base.depthWrite;
        }
        for (const mesh of record.meshes) {
          // A see-through part casts no shadow.
          if (mesh.userData.castShadow == null) mesh.userData.castShadow = mesh.castShadow;
          mesh.castShadow = ghost ? false : mesh.userData.castShadow;
          if (lit && mesh.visible && !ghost) { const halo = haloFor(mesh, record); if (halo) { halo.visible = true; const clear = [].concat(mesh.material).some((mat) => mat.transparent && mat.opacity < 0.999); halo.material.stencilWrite = clear; halo.userData.mask.visible = clear; } }
          else if (mesh.userData.halo) { mesh.userData.halo.visible = false; mesh.userData.halo.userData.mask.visible = false; }
        }
        if (record.solid) lookOfRegions(record, preview, elapsed);
        for (const cap of record.caps) cap.visible = record.visible && sectionOn && !ghost;
        // (a ghost's cut face, hatched, waits for the solid part)
        for (const mesh of record.meshes) if (mesh.userData.cutCap) mesh.userData.cutCap.visible = !preview;
        for (const line of record.lines) if (line.material && "opacity" in line.material) {
          if (line.material.userData.baseOpacity == null) line.material.userData.baseOpacity = line.material.opacity;
          line.material.opacity = line.material.userData.baseOpacity * (ghost ? 0.3 : 1);
          line.material.transparent = true;
        }
      }
    }
    // A region pointed at glows in its own colour; one kept solid in an x-ray
    // stays solid in a see-through skin.
    function lookOfRegions(record, preview, elapsed) {
      const named = xrayKeep && !xrayKeep.has(record.id) && [...record.book.values()].some((region) => xrayKeep.has(region.id));
      for (const mesh of record.meshes) {
        const ref = mesh.userData.regionRef; const mat = mesh.material; const base = mat.userData.base;
        if (!base) continue;
        if (named && ref && xrayKeep.has(ref)) { if (mat.transparent !== base.transparent) { mat.transparent = base.transparent; mat.needsUpdate = true; } mat.opacity = base.opacity * record.animOpacity; mat.depthWrite = base.depthWrite; }
        if (!mat.emissive) continue;
        const lit = !preview && ref && highlightSet.has(ref);
        if (lit) { mat.emissive.copy(linearColor(mixCss(mat.userData.worn ? toneOf(mat.userData.worn) : mat.userData.css, "#ffffff", 0.3))); mat.emissiveIntensity = elapsed < 2600 ? 0.34 + 0.2 * Math.cos(elapsed / 190) : 0.3; } else if (mat.userData.litRegion) { mat.emissive.copy(base.emissive || new THREE.Color(0)); mat.emissiveIntensity = base.emissiveIntensity; }
        mat.userData.litRegion = lit;
      }
    }
    // The ghost of a part still to be built: a faint fill, a pencil outline
    // (drawFrame), no shadow, no flag, not hit by the anchor rays.
    const PREVIEW_OPACITY = 0.16;
    function anyPreview() {
      for (const record of parts.values()) if (record.preview && record.visible) return true;
      return false;
    }

    // ------------------------------------------------------------ section (inner view)
    function ensureCaps() {
      for (const record of parts.values()) {
        if (record.capsBuilt || record.spec.cut === false || record.heavy || record.noSection) continue;
        record.capsBuilt = true;
        if (record.solid) {
          if (!record.solids.length) continue;
          const cap = solidView.capFor(record, [sectionPlane], sectionPlane, capMaterial);
          cap.visible = sectionOn && record.visible;
          record.solids[0].add(cap);
          record.caps.push(cap);
          continue;
        }
        for (const mesh of record.solids) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          if (mats.some((mat) => mat.transparent || mat.side === THREE.DoubleSide || !mat.clippingPlanes)) continue;
          const css = mats[0].userData.css || "#d1d1d6";
          const capMat = capMaterial(css, [sectionPlane], sectionPlane);
          const cap = mesh.isInstancedMesh ? new THREE.InstancedMesh(mesh.geometry, capMat, mesh.count) : new THREE.Mesh(mesh.geometry, capMat);
          if (mesh.isInstancedMesh) { cap.instanceMatrix = mesh.instanceMatrix; }
          cap.raycast = () => {};
          cap.userData.partId = record.id;
          cap.userData.isCap = true;
          cap.visible = sectionOn && record.visible;
          mesh.add(cap);
          record.caps.push(cap);
        }
      }
    }

    function sectionDefaults() {
      const box = objectBox(world);
      // The cut goes through the middle of the main body, not of everything
      // drawn: a flow of air passing to one side (or a stray marker) pulled
      // the middle off, and the cut took away a whole tower and its nacelle.
      const core = objectScene ? coreBox() : null;
      const center = (core && !core.isEmpty() ? core : box).getCenter(new THREE.Vector3());
      return { center, box };
    }

    function setSection(state, { duration = 850, fly = true } = {}) {
      if (state === false || (state && state.enabled === false)) {
        if (!sectionOn) return null;
        const from = sectionPlane.constant;
        const { box } = sectionDefaults();
        const far = Math.abs(box.max.dot(sectionAxis)) + box.getSize(new THREE.Vector3()).length() + 1;
        sectionWanted = false;
        tween(duration, (k) => { sectionPlane.constant = from + (far - from) * k; }, () => { if (!sectionWanted) { sectionOn = false; sectionPlane.constant = 1e6; refreshLook(); } });
        syncToolbar();
        return null;
      }
      sectionWanted = true;
      const opts = state && typeof state === "object" ? state : {};
      // "parts": only these are cut (a skin opened over whole insides).
      const only = Array.isArray(opts.parts) && opts.parts.length ? new Set(opts.parts) : (!sectionOn && Array.isArray(spec.section?.parts) && spec.section.parts.length ? new Set(spec.section.parts) : sectionOnly);
      if (only !== sectionOnly) {
        sectionOnly = only;
        for (const record of parts.values()) {
          const cutThis = record.spec.cut !== false && (!sectionOnly || sectionOnly.has(record.id));
          for (const mat of partMaterials(record)) {
            const has = (mat.clippingPlanes || []).includes(sectionPlane);
            if (has === cutThis) continue;
            mat.clippingPlanes = cutThis ? [sectionPlane, ...(mat.clippingPlanes || [])] : (mat.clippingPlanes || []).filter((plane) => plane !== sectionPlane);
            mat.needsUpdate = true;
          }
          record.noSection = !cutThis;
        }
      }
      if (Array.isArray(opts.axis)) sectionAxis = new THREE.Vector3(...opts.axis).normalize();
      else if (!sectionOn && spec.section?.axis) sectionAxis = new THREE.Vector3(...spec.section.axis).normalize();
      ensureCaps();
      const { center, box } = sectionDefaults();
      // World axis from the model frame (the world may be z-up).
      const axisWorld = sectionAxis.clone().transformDirection(world.matrixWorld);
      const at = typeof opts.at === "number" ? opts.at : typeof spec.section?.at === "number" && !sectionOn ? spec.section.at : center.dot(axisWorld);
      sectionAt = at;
      sectionPlane.normal.copy(axisWorld).negate();
      const far = box.max.clone().sub(box.min).length() + Math.abs(at) + 1;
      const from = sectionOn ? sectionPlane.constant : at + far;
      sectionOn = true;
      refreshLook();
      tween(duration, (k) => { sectionPlane.constant = from + (at - from) * k; });
      if (sliders.section) {
        const lo = Math.min(box.min.dot(axisWorld), box.max.dot(axisWorld));
        const hi = Math.max(box.min.dot(axisWorld), box.max.dot(axisWorld));
        sliders.section.value = String(clamp((at - lo) / Math.max(1e-6, hi - lo), 0, 1));
      }
      syncToolbar();
      // Look at the cut face, not at the uncut back.
      const dir = camera.position.clone().sub(controls.target).normalize();
      if (dir.dot(axisWorld) < 0.35) {
        const next = dir.clone().addScaledVector(axisWorld, 0.9 - dir.dot(axisWorld)).normalize();
        if (fly) flyTo(next, { duration });
        return next;
      }
      return null;
    }

    // ------------------------------------------------------------ animations
    // Motion is computed here, never hand-written: paths from points,
    // formulas or an update rule run step by step (on a surface: with its
    // slope), keyframes, spin and orbit. Animations wait for Ren's sentence
    // (a "narration" message) and are paced to it unless given a time.
    const MIN_STEP_MS = Spec?.MIN_STEP_MS || 220;
    const CYCLES = new Set(["spin", "orbit", "bob", "rock", "pulse", "squeeze", "fill", "bend", "wave"]);
    const AMBIENT_IDLE_MS = 25000;
    const sceneUp = new THREE.Vector3(0, 1, 0);
    let narr = null; // { ms, step, at }
    let armTimer = 0;
    let lastActivity = nowMs();
    let booted = false;
    let bootedAt = nowMs();
    let pathsTimer = 0;
    const narrated = options.narrated === true;
    if (options.narration && Number(options.narration.ms) > 0) narr = { ms: Number(options.narration.ms), step: Number(options.narration.step), at: Number(options.narration.at) || nowMs(), text: String(options.narration.text || ""), words: Array.isArray(options.narration.words) ? options.narration.words : null, last: options.narration.last === true };

    const touch = () => { lastActivity = nowMs(); };

    // Maths coordinates of a surface part → scene coordinates (the model group's frame).
    function plotToScene(record, x, y, z = null, out = new THREE.Vector3()) {
      const plot = record.plot;
      plot.local(x, y, z == null ? plot.f(x, y) : z, out);
      plot.group.localToWorld(out);
      return world.worldToLocal(out);
    }

    function plotUp(record) {
      const a = record.plot.group.localToWorld(new THREE.Vector3(0, 0, 0));
      const b = record.plot.group.localToWorld(new THREE.Vector3(0, 0, 1));
      world.worldToLocal(a); world.worldToLocal(b);
      const up = b.sub(a);
      return up.lengthSq() > 1e-12 ? up.normalize() : sceneUp.clone();
    }

    // How far a part's centre sits above what it rests on.
    function restLift(record) {
      if (record.lift != null) return record.lift;
      const box = new THREE.Box3();
      for (const mesh of record.meshes) {
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        box.union(mesh.geometry.boundingBox);
      }
      record.lift = box.isEmpty() ? 0 : Math.max(0, -box.min.y) * Math.abs(record.baseScale.y || 1);
      return record.lift;
    }

    // Animations of parts built later (a spin or a mesh on a built gear):
    // started at once when the figure is already moving.
    function addAnimations(list) {
      const known = new Set(animations.map((entry) => entry.id));
      const fresh = list.filter((anim) => !known.has(anim.id));
      if (!fresh.length) return;
      spec.animations = [...(spec.animations || []), ...fresh];
      const before = animations.length;
      setupAnimations(fresh);
      for (const entry of animations.slice(before)) if (entry.autoplay !== false && booted) startAnim(entry, narr);
      invalidate(200);
    }

    function setupAnimations(list = spec.animations || []) {
      for (const anim of list) {
        const targets = anim.parts.map((id) => recordOf(id) || solidView?.find(id)).filter(Boolean);
        if (!targets.length) continue;
        // fx holds what a path draws (trail, dots, arrow); anim's own flags stay as written.
        const entry = { ...anim, targets, start: 0, active: false, started: false, durationSec: 0, delaySec: (Number(anim.delayMs) || 0) / 1000, path: null, fx: {}, readoutLabel: null, current: null };
        if (anim.type === "path") { computeEntryPath(entry); for (const record of targets) record.pathDriven = true; }
        if (anim.type === "orbit" && objectScene !== null) orbitRing(entry);
        animations.push(entry);
      }
      // A spinning or orbiting part, or a part moving with t, counts as motion.
      playing = true;
    }

    // An orbit shows its path: a thin ring the part travels on.
    function orbitRing(entry) {
      if (spec.orbits === false || !(Number(entry.radius) > 0)) return;
      const axis = new THREE.Vector3(...entry.axis).normalize();
      const ref = Math.abs(axis.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
      const u = new THREE.Vector3().crossVectors(axis, ref).normalize();
      const v = new THREE.Vector3().crossVectors(axis, u).normalize();
      const centre = new THREE.Vector3(...entry.center.map(Number));
      const points = [];
      for (let i = 0; i <= 128; i += 1) {
        const a = (i / 128) * Math.PI * 2;
        points.push(centre.clone().addScaledVector(u, Math.cos(a) * entry.radius).addScaledVector(v, Math.sin(a) * entry.radius));
      }
      const line = new THREE.Line(track(new THREE.BufferGeometry().setFromPoints(points)), track(new THREE.LineBasicMaterial({ color: overlay ? 0x55585e : 0x9a9ca2, transparent: true, opacity: overlay ? 0.55 : 0.45 })));
      line.userData.noInk = true;
      line.raycast = () => {};
      const host = entry.targets[0]?.parent?.node || world;
      host.add(line);
      entry.fx.ring = line;
    }

    function pathDependsOnParams(entry) {
      const names = Object.keys(params);
      if (!names.length) return false;
      const texts = [JSON.stringify(entry.iterate || ""), JSON.stringify(entry.xyz || "")];
      const surface = entry.on ? parts.get(entry.on) : null;
      if (surface?.spec.fn) texts.push(surface.spec.fn);
      return names.some((name) => texts.some((text) => usesName(text, name)));
    }

    function computeEntryPath(entry) {
      const values = { ...params };
      let result;
      try { result = Spec?.computePath ? Spec.computePath(entry, spec, values) : { error: "the spec module is missing" }; } catch (error) { result = { error: String(error?.message || error) }; }
      if (result.error) { report(`animation "${entry.id}" ${result.error}`); entry.path = null; disposePathVisuals(entry); return; }
      const surface = entry.on ? parts.get(entry.on) : null;
      const onPlot = Boolean(surface?.plot);
      const stepped = entry.source !== "xyz";
      const sub = onPlot && stepped ? 10 : 1;
      const pts = result.points;
      const dense = [];
      const keyIndex = [];
      const mathDense = [];
      world.updateMatrixWorld(true);
      for (let k = 0; k < pts.length; k += 1) {
        keyIndex.push(dense.length);
        const [x, y, z] = pts[k];
        dense.push(onPlot ? plotToScene(surface, x, y) : new THREE.Vector3(x, y, z));
        mathDense.push([x, y]);
        if (k < pts.length - 1 && sub > 1) {
          for (let j = 1; j < sub; j += 1) {
            const u = j / sub;
            const mx = x + (pts[k + 1][0] - x) * u;
            const my = y + (pts[k + 1][1] - y) * u;
            dense.push(plotToScene(surface, mx, my));
            mathDense.push([mx, my]);
          }
        }
      }
      const cum = [0];
      for (let i = 1; i < dense.length; i += 1) cum.push(cum[i - 1] + dense[i].distanceTo(dense[i - 1]));
      const up = onPlot ? plotUp(surface) : sceneUp.clone();
      const g0 = onPlot ? Math.hypot(...(result.samples[0] ? [result.samples[0].dfdx || 0, result.samples[0].dfdy || 0] : [0, 0])) : 0;
      entry.path = { result, dense, mathDense, keyIndex, cum, total: cum[cum.length - 1] || 0, surface: onPlot ? surface : null, stepped, up, g0 };
      buildPathVisuals(entry);
    }

    function disposePathVisuals(entry) {
      for (const key of ["trail", "markers", "arrow"]) {
        const item = entry.fx?.[key];
        if (!item) continue;
        const object = item.mesh || item.group;
        world.remove(object);
        object.traverse?.((child) => { child.geometry?.dispose?.(); child.material?.dispose?.(); });
        entry.fx[key] = null;
      }
    }

    function pathColor(entry) {
      if (entry.color) return cssColor(entry.color);
      const css = partMaterials(entry.targets[0])[0]?.userData?.css;
      return css || NAMED_COLORS.orange;
    }

    function buildPathVisuals(entry) {
      disposePathVisuals(entry);
      const path = entry.path;
      if (!path || path.dense.length < 2) return;
      const box = new THREE.Box3().setFromPoints(path.dense);
      const span = path.surface ? 2 : Math.max(0.5, box.getSize(new THREE.Vector3()).length());
      const radius = clamp(span * 0.0055, 0.004, 0.06);
      path.radius = radius;
      const color = linearColor(pathColor(entry));
      const lift = path.surface ? radius * 1.8 : 0;
      if (entry.trail !== false) {
        const lifted = path.dense.map((point) => point.clone().addScaledVector(path.up, lift));
        const curve = new THREE.CurvePath();
        for (let i = 1; i < lifted.length; i += 1) if (lifted[i].distanceToSquared(lifted[i - 1]) > 1e-14) curve.add(new THREE.LineCurve3(lifted[i - 1], lifted[i]));
        if (curve.curves.length) {
          const segs = Math.min(1400, Math.max(24, lifted.length * 2));
          const geometry = new THREE.TubeGeometry(curve, segs, radius, 6, false);
          const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92, depthWrite: false }));
          mesh.raycast = () => {};
          mesh.userData.noFit = true;
          mesh.renderOrder = 2;
          geometry.setDrawRange(0, 0);
          world.add(mesh);
          entry.fx.trail = { mesh, segs, radial: 6 };
        }
      }
      if (entry.markers) {
        const keys = path.keyIndex.length;
        const geometry = new THREE.SphereGeometry(radius * 2.3, 12, 8);
        const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial({ color: color.clone().lerp(new THREE.Color(1, 1, 1), 0.35) }), keys);
        const m = new THREE.Matrix4();
        path.keyIndex.forEach((index, k) => { m.makeTranslation(...path.dense[index].clone().addScaledVector(path.up, lift).toArray()); mesh.setMatrixAt(k, m); });
        mesh.instanceMatrix.needsUpdate = true;
        mesh.count = 1;
        mesh.raycast = () => {};
        mesh.userData.noFit = true;
        world.add(mesh);
        entry.fx.markers = { mesh };
      }
      if (entry.arrow) {
        const group = new THREE.Group();
        const mat = new THREE.MeshBasicMaterial({ color: linearColor(entry.arrow === "gradient" ? NAMED_COLORS.teal : NAMED_COLORS.white) });
        const shaftGeo = new THREE.CylinderGeometry(radius * 1.1, radius * 1.1, 1, 10);
        shaftGeo.translate(0, 0.5, 0);
        const headGeo = new THREE.ConeGeometry(radius * 3.2, 1, 16);
        headGeo.translate(0, 0.5, 0);
        const shaft = new THREE.Mesh(shaftGeo, mat);
        const head = new THREE.Mesh(headGeo, mat);
        group.add(shaft, head);
        group.visible = false;
        group.userData.noFit = true;
        group.traverse((child) => { child.raycast = () => {}; child.userData.noFit = true; });
        world.add(group);
        entry.fx.arrow = { group, shaft, head, kind: entry.arrow, headLength: radius * 9 };
      }
      if (entry.readout && !entry.readoutLabel) {
        const target = entry.targets[0];
        entry.readoutLabel = { id: `${entry.id}:readout`, partId: target.id, text: "", kind: "readout", local: new THREE.Vector3(), object: target.node, sub: true, order: labels.length };
        labels.push(entry.readoutLabel);
      }
    }

    // Where along the path (a fractional index into its dense points) at progress p.
    function pathCursor(entry, p) {
      const path = entry.path;
      const keys = path.keyIndex.length;
      const last = path.dense.length - 1;
      if (keys < 2) return { d: 0, reached: 0, g: 1, k: 0 };
      if (path.stepped) {
        const s = clamp(p, 0, 1) * (keys - 1);
        let k = Math.min(keys - 2, Math.floor(s));
        let frac = s - k;
        if (p >= 1) { k = keys - 2; frac = 1; }
        const hold = 0.16;
        const g = frac <= hold ? 0 : EASE.inOut(Math.min(1, (frac - hold) / (1 - hold)));
        const d = path.keyIndex[k] + g * (path.keyIndex[k + 1] - path.keyIndex[k]);
        return { d: Math.min(last, d), reached: g >= 1 ? k + 1 : k, g, k };
      }
      const ease = EASE[entry.ease || "inOut"] || EASE.inOut;
      const target = ease(clamp(p, 0, 1)) * path.total;
      let lo = 0; let hi = last;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (path.cum[mid] <= target) lo = mid; else hi = mid; }
      const segment = path.cum[hi] - path.cum[lo];
      const d = lo + (segment > 1e-12 ? (target - path.cum[lo]) / segment : 0);
      const reached = Math.round((d / Math.max(1, last)) * (keys - 1));
      return { d: Math.min(last, d), reached, g: 1, k: reached };
    }

    function densePoint(path, d, out) {
      const i = Math.floor(d);
      const f = d - i;
      const a = path.dense[Math.min(i, path.dense.length - 1)];
      const b = path.dense[Math.min(i + 1, path.dense.length - 1)];
      return out.copy(a).lerp(b, f);
    }

    function denseMath(path, d) {
      const i = Math.floor(d);
      const f = d - i;
      const a = path.mathDense[Math.min(i, path.mathDense.length - 1)];
      const b = path.mathDense[Math.min(i + 1, path.mathDense.length - 1)];
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    }

    const tmpA = new THREE.Vector3();
    const tmpB = new THREE.Vector3();
    function placeArrow(entry, from, direction, length) {
      const arrow = entry.fx.arrow;
      if (!arrow || !(length > 1e-5)) { if (arrow) arrow.group.visible = false; return; }
      const head = Math.min(arrow.headLength, length * 0.45);
      arrow.group.visible = true;
      arrow.group.position.copy(from);
      arrow.group.quaternion.setFromUnitVectors(sceneUp, direction);
      arrow.shaft.scale.set(1, Math.max(1e-4, length - head), 1);
      arrow.head.scale.set(1, head, 1);
      arrow.head.position.y = length - head;
    }

    function readoutText(entry, sample, extra) {
      const values = { ...lowerKeysOf(params), ...extra };
      for (const [key, value] of Object.entries(sample || {})) if (Number.isFinite(value)) values[key.toLowerCase()] = value;
      return String(entry.readout || "").replace(/\{([A-Za-z_][A-Za-z0-9_]*)(?::(\d))?\}/g, (match, name, digits) => {
        const value = values[name.toLowerCase()];
        if (!Number.isFinite(value)) return match;
        if (name.toLowerCase() === "n") return String(Math.round(value));
        return digits ? value.toFixed(Number(digits)).replace(/^-/, "−") : formatNumber(value);
      });
    }

    function lowerKeysOf(object) {
      const out = {};
      for (const [key, value] of Object.entries(object)) out[key.toLowerCase()] = value;
      return out;
    }

    function progressOf(entry, time) {
      const local = time - entry.start - entry.delaySec;
      if (local < 0) return 0;
      const raw = local / Math.max(0.001, entry.durationSec);
      if (entry.loop === "pingpong") { const cycle = raw % 2; return cycle <= 1 ? cycle : 2 - cycle; }
      if (entry.loop) return raw % 1;
      return Math.min(1, raw);
    }

    function updateAnimations(time) {
      for (const record of parts.values()) {
        record.animPos.set(0, 0, 0);
        record.animQuat.identity();
        record.spinQuat.identity();
        record.spinAngle = 0;
        record.animScale.set(1, 1, 1);
        record.animOpacity = 1;
        record.orbitPos = null;
      }
      solidView?.resetMotion();
      const q = new THREE.Quaternion();
      for (const anim of animations) {
        // A path waits at its start until it plays.
        if (!anim.started && !(anim.type === "path" && anim.path)) continue;
        if (anim.started && !anim.active) continue;
        const local = anim.started ? Math.max(0, time - anim.start - anim.delaySec) : 0;
        const linear = anim.started ? progressOf(anim, time) : 0;
        const ease = EASE[anim.ease || "inOut"] || EASE.inOut;
        const p = anim.type === "path" ? linear : ease(linear);
        for (const record of anim.targets) {
          // A region of a solid: its skin moves (solid-view.js), not a part.
          if (record.region && solidView.REGION_BEATS.has(anim.type)) { if (anim.started) solidView.beat(record, anim, local); continue; }
          switch (anim.type) {
            case "spin": {
              if (!anim.started) break;
              const rpm = typeof anim.rpm === "number" ? anim.rpm : compileNumber(anim.rpm, exprVars, 10)(scope);
              const turned = (local * rpm * Math.PI * 2) / 60 + (anim.phase || 0) * DEG;
              q.setFromAxisAngle(new THREE.Vector3(...anim.axis), turned);
              record.animQuat.multiply(q);
              record.spinQuat.multiply(q);
              // What a linked part reads: how far its driver has turned.
              record.spinAngle += turned;
              record.spinAxis = anim.axis;
              break;
            }
            case "orbit": {
              if (!anim.started) break;
              const axis = new THREE.Vector3(...anim.axis).normalize();
              const ref = Math.abs(axis.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
              const perp = new THREE.Vector3().crossVectors(axis, ref).normalize().multiplyScalar(anim.radius);
              const angle = (local / anim.period) * Math.PI * 2 + (anim.phase || 0) * DEG;
              perp.applyAxisAngle(axis, angle);
              record.orbitPos = new THREE.Vector3(...anim.center.map(Number)).add(perp);
              break;
            }
            case "bob":
            case "rock":
            case "pulse": {
              if (!anim.started) break;
              const wave = Math.sin((local * anim.rpm * Math.PI * 2) / 60 + (anim.phase || 0) * DEG);
              if (anim.type === "bob") record.animPos.addScaledVector(new THREE.Vector3(...anim.axis).normalize(), wave * anim.amount);
              else if (anim.type === "rock") { q.setFromAxisAngle(new THREE.Vector3(...anim.axis).normalize(), wave * anim.angle * DEG); record.animQuat.multiply(q); }
              // A beat: a quick squeeze, a slower refill.
              else record.animScale.multiplyScalar(1 - anim.amount * Math.pow(Math.max(0, wave), 2));
              break;
            }
            case "move":
              record.animPos.add(new THREE.Vector3(...anim.from.map(Number)).lerp(new THREE.Vector3(...anim.to.map(Number)), p));
              break;
            case "rotate": {
              const r = anim.from.map((v, i) => (Number(v) + (Number(anim.to[i]) - Number(v)) * p) * DEG);
              q.setFromEuler(new THREE.Euler(r[0], r[1], r[2], "XYZ"));
              record.animQuat.multiply(q);
              break;
            }
            case "scale":
              record.animScale.multiply(new THREE.Vector3(...anim.from.map(Number)).lerp(new THREE.Vector3(...anim.to.map(Number)), p));
              break;
            case "keyframes": applyKeyframes(anim, record, p, q); break;
            case "path": if (anim.path && record === anim.targets[0]) applyPath(anim, p); else if (anim.path) record.orbitPos = anim.targets[0].orbitPos?.clone() || null; break;
            case "opacity":
              record.animOpacity *= Number(anim.from) + (Number(anim.to) - Number(anim.from)) * p;
              break;
            default: break;
          }
        }
      }
    }

    function applyKeyframes(anim, record, p, q) {
      const keys = anim.keys || [];
      const value = (prop) => {
        const list = keys.filter((key) => key[prop] != null);
        if (!list.length) return null;
        if (p <= list[0].time) return list[0][prop];
        if (p >= list[list.length - 1].time) return list[list.length - 1][prop];
        for (let i = 0; i < list.length - 1; i += 1) {
          const a = list[i]; const b = list[i + 1];
          if (p >= a.time && p <= b.time) {
            const u = b.time > a.time ? EASE.inOut((p - a.time) / (b.time - a.time)) : 1;
            return Array.isArray(a[prop]) ? a[prop].map((v, j) => Number(v) + (Number(b[prop][j]) - Number(v)) * u) : Number(a[prop]) + (Number(b[prop]) - Number(a[prop])) * u;
          }
        }
        return null;
      };
      const at = value("at");
      if (at) record.orbitPos = new THREE.Vector3(...at.map(Number));
      const rot = value("rotate");
      if (rot) { q.setFromEuler(new THREE.Euler(rot[0] * DEG, rot[1] * DEG, rot[2] * DEG, "XYZ")); record.animQuat.multiply(q); }
      const scl = value("scale");
      if (scl) record.animScale.multiply(new THREE.Vector3(...scl.map(Number)));
      const opacity = value("opacity");
      if (opacity != null) record.animOpacity *= opacity;
    }

    function applyPath(anim, p) {
      const path = anim.path;
      const target = anim.targets[0];
      const cursor = pathCursor(anim, p);
      anim.current = cursor;
      const position = densePoint(path, cursor.d, new THREE.Vector3());
      if (path.surface) position.addScaledVector(path.up, restLift(target));
      if (anim.face && path.dense.length > 1) {
        const ahead = densePoint(path, Math.min(path.dense.length - 1, cursor.d + 0.5), tmpA);
        const dir = ahead.sub(densePoint(path, Math.max(0, cursor.d - 0.5), tmpB));
        if (dir.lengthSq() > 1e-12) target.animQuat.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.normalize());
      }
      // Into the part's parent frame (top-level parts live in the model frame).
      if (target.parent) { world.localToWorld(position); target.parent.node.worldToLocal(position); }
      target.orbitPos = position;
      // Trail and step dots so far.
      if (anim.fx.trail) {
        const fraction = path.total > 0 ? (path.cum[Math.floor(cursor.d)] + (path.cum[Math.min(path.cum.length - 1, Math.floor(cursor.d) + 1)] - path.cum[Math.floor(cursor.d)]) * (cursor.d - Math.floor(cursor.d))) / path.total : 0;
        anim.fx.trail.mesh.geometry.setDrawRange(0, Math.floor(clamp(fraction, 0, 1) * anim.fx.trail.segs) * anim.fx.trail.radial * 6);
      }
      if (anim.fx.markers) anim.fx.markers.mesh.count = Math.max(1, Math.min(path.keyIndex.length, cursor.reached + 1));
      // Arrow: the step about to be taken, or downhill (−gradient) on a surface.
      if (anim.fx.arrow) {
        const from = densePoint(path, cursor.d, new THREE.Vector3());
        if (path.surface) from.addScaledVector(path.up, restLift(target));
        if (anim.fx.arrow.kind === "gradient" && path.surface) {
          const [mx, my] = denseMath(path, cursor.d);
          const plot = path.surface.plot;
          const h = Math.max(1e-6, (plot.x1 - plot.x0) * 1e-4);
          const gx = (plot.f(mx + h, my) - plot.f(mx - h, my)) / (2 * h);
          const gy = (plot.f(mx, my + h) - plot.f(mx, my - h)) / (2 * h);
          const g = Math.hypot(gx, gy);
          if (g > 1e-9 && cursor.reached < path.keyIndex.length - 1) {
            const eps = (plot.x1 - plot.x0) * 1e-3;
            const a = plotToScene(path.surface, mx, my, null, tmpA);
            const b = plotToScene(path.surface, mx - (eps * gx) / g, my - (eps * gy) / g, null, tmpB);
            const dir = b.sub(a).normalize();
            const length = clamp((g / Math.max(1e-9, path.g0 || g)) * 0.42, 0.07, 0.6) * (path.surface ? 1 : 1);
            placeArrow(anim, from, dir, length);
          } else placeArrow(anim, from, sceneUp, 0);
        } else {
          const next = path.keyIndex[Math.min(path.keyIndex.length - 1, cursor.reached + (cursor.g >= 1 ? 0 : 1))];
          const to = path.dense[next].clone();
          if (path.surface) to.addScaledVector(path.up, restLift(target));
          const dir = to.sub(from);
          const length = dir.length();
          placeArrow(anim, from, length > 1e-9 ? dir.normalize() : sceneUp, cursor.reached >= path.keyIndex.length - 1 ? 0 : length);
        }
      }
      if (anim.readoutLabel) {
        const sample = path.result.samples[Math.min(path.result.samples.length - 1, cursor.reached)];
        const text = readoutText(anim, sample, { t: clock });
        if (text !== anim.readoutLabel.text) {
          anim.readoutLabel.text = text;
          const el = labelEls.get(anim.readoutLabel.id);
          if (el) el.textContent = text;
          measured.delete(anim.readoutLabel.id);
        }
      }
    }

    function motionState() {
      let finite = false;
      let ambient = importedClips.length > 0;
      let opacity = false;
      for (const anim of animations) {
        if (!anim.started || !anim.active) continue;
        if (anim.loop || CYCLES.has(anim.type)) ambient = true;
        else if (clock - anim.start - anim.delaySec < anim.durationSec + 0.05) finite = true;
        if (anim.type === "opacity" || (anim.type === "keyframes" && anim.keys?.some((key) => key.opacity != null))) opacity = true;
      }
      for (const record of parts.values()) if (record.dependsOnT && record.tStart != null && !record.pathDriven) ambient = true;
      if (flowsRunning()) ambient = true;
      return { finite, ambient, opacity };
    }

    function anyAnimationRunning() {
      if (!playing) return false;
      const motion = motionState();
      if (motion.finite) return true;
      if (!motion.ambient) return false;
      // Endless motion rests when nobody has looked or talked about it for a while.
      if (nowMs() - lastActivity > AMBIENT_IDLE_MS && !interacting) {
        playing = false;
        syncToolbar();
        return false;
      }
      return true;
    }

    function minMsFor(entry) {
      if (entry.type === "path" && entry.path) return entry.path.stepped ? MIN_STEP_MS * Math.max(1, entry.path.keyIndex.length - 1) : 1500;
      if (CYCLES.has(entry.type)) return 0;
      return 300;
    }

    function resolveDurationSec(entry, nar) {
      const min = minMsFor(entry);
      let ms = entry.ms;
      if (ms == null) {
        if (nar) {
          ms = Math.max(1200, (nar.ms - (nowMs() - nar.at)) * 0.92);
          // A long sentence does not make the steps crawl.
          if (entry.type === "path" && entry.path?.stepped) ms = Math.min(ms, Math.max(min, 900 * (entry.path.keyIndex.length - 1)));
        } else ms = entry.type === "path" ? Math.max(5200, min) : entry.type === "keyframes" ? 3000 : 1600;
      }
      return Math.max(ms, min) / 1000;
    }

    function startAnim(entry, nar = null, { keepDuration = false } = {}) {
      if (!keepDuration || !(entry.durationSec > 0)) entry.durationSec = resolveDurationSec(entry, nar);
      if (booted && !(entry.loop || entry.type === "spin" || entry.type === "orbit")) bumpOrbit(clamp((entry.durationSec || 2) * 1000 + 800, 1500, 12000));
      entry.start = clock;
      entry.active = true;
      entry.started = true;
      if (entry.fx?.trail) entry.fx.trail.mesh.geometry.setDrawRange(0, 0);
      if (entry.fx?.markers) entry.fx.markers.mesh.count = 1;
      playing = true;
      lastFrame = nowMs();
      touch();
      invalidate();
    }

    function currentNarration(step = null) {
      if (!narr) return null;
      const age = nowMs() - narr.at;
      if (step != null && Number.isFinite(Number(step)) && Number.isFinite(narr.step) && Number(step) === narr.step && age < narr.ms) return narr;
      return age < 1600 ? narr : null;
    }

    // Autoplay: with her sentence when there is one, else shortly after showing.
    function startPending(nar) {
      clearTimeout(armTimer);
      armTimer = 0;
      for (const entry of animations) if (entry.autoplay !== false && !entry.started) startAnim(entry, nar);
      for (const record of parts.values()) if (record.dependsOnT && record.tStart == null) record.tStart = clock;
      playing = true;
      touch();
      syncToolbar();
      invalidate(200);
    }

    function armAutoplay() {
      const waiting = animations.some((entry) => entry.autoplay !== false && !entry.started) || [...parts.values()].some((record) => record.dependsOnT && record.tStart == null);
      if (!waiting) return;
      if (narr && nowMs() - narr.at < Math.max(2500, narr.ms)) { startPending(narr); return; }
      armTimer = setTimeout(() => startPending(null), narrated ? 12000 : 1200);
    }

    function narration(message = {}) {
      const ms = Number(message.ms);
      narr = { ms: Number.isFinite(ms) && ms > 0 ? Math.min(120000, ms) : 6000, step: Number(message.step), at: nowMs() - Math.max(0, Number(message.elapsed) || 0), text: typeof message.text === "string" ? message.text.slice(0, 2000) : "", words: Array.isArray(message.words) ? message.words.slice(0, 400) : null, last: message.last === true };
      touch();
      if (reveal.items.some((item) => !item.done)) schedule(narr);
      heatNamed(narr);
      afterSentence();
      film.count += 1;
      if (film.on) filmLine();
      if (!booted) return;
      if (!playing) { playing = true; lastFrame = nowMs(); }
      if (animations.some((entry) => entry.autoplay !== false && !entry.started) || [...parts.values()].some((record) => record.dependsOnT && record.tStart == null)) startPending(narr);
      else invalidate(200);
    }

    // The learner skipped this step: running animations jump to their end.
    function finish() {
      releaseAll();
      let changed = false;
      for (const record of parts.values()) if (record.dependsOnT && record.tStart == null) { record.tStart = clock; changed = true; }
      for (const entry of animations) {
        if (!entry.started) startAnim(entry, null);
        if (entry.loop || entry.type === "spin" || entry.type === "orbit") continue;
        entry.start = clock - entry.delaySec - entry.durationSec - 0.01;
        changed = true;
      }
      if (changed) { updateAnimations(clock); applyTransforms(); invalidate(300); }
    }

    function replay(ids = null) {
      const list = ids ? animations.filter((entry) => ids.includes(entry.id)) : animations;
      for (const entry of list) startAnim(entry, currentNarration(), { keepDuration: entry.started });
      if (!ids) {
        for (const mixer of importedClips) mixer.setTime(0);
        for (const record of parts.values()) if (record.dependsOnT) record.tStart = clock;
      }
      syncToolbar();
    }

    // Params moved: paths that read them are worked out again and replayed.
    function schedulePathRefresh(name) {
      const dependents = animations.filter((entry) => entry.type === "path" && pathDependsOnParams(entry));
      for (const record of parts.values()) if (record.dependsOnT && record.dependsOnParams) record.tStart = clock;
      if (!dependents.length) return;
      clearTimeout(pathsTimer);
      pathsTimer = setTimeout(() => {
        for (const entry of dependents) {
          computeEntryPath(entry);
          if (entry.path) startAnim(entry, null, { keepDuration: entry.started });
        }
        syncToolbar();
        invalidate(200);
      }, 240);
    }

    // ------------------------------------------------------------ tweens & loop
    function tween(duration, update, done, ease = EASE.inOut) {
      const entry = { start: nowMs(), duration: Math.max(1, duration), update, done, ease };
      tweens.add(entry);
      invalidate();
      return entry;
    }

    function runTweens(time) {
      for (const entry of [...tweens]) {
        // (a frame's time can lie a little before the tween was asked for)
        const k = clamp((time - entry.start) / entry.duration, 0, 1);
        try { entry.update(entry.ease(k)); } catch (error) { report(error?.message || error); }
        if (k >= 1) {
          tweens.delete(entry);
          try { entry.done?.(); } catch (error) { report(error?.message || error); }
          if (!tweens.size) { clearTimeout(restTimer); restTimer = setTimeout(onRest, 120); }
        }
      }
      return tweens.size > 0;
    }

    function invalidate(holdMs = 0) {
      if (holdMs) busyUntil = Math.max(busyUntil, nowMs() + holdMs);
      if (!frameHandle && visible && !destroyed) frameHandle = global.requestAnimationFrame(tick);
    }

    let lastRender = 0;
    let restTimer = 0;
    let interacting = false;
    // Frame cost, for the GPU budget: average gap between rendered frames
    // while rendering continuously, and the JS time of a frame.
    const perf = { frames: 0, cpuMs: 0, gaps: 0, gapMs: 0, ema: 0, emaCount: 0, dropped: false, maxGap: 0 };
    let toolbarState = "";
    function tick(time) {
      frameHandle = 0;
      if (destroyed || !visible) return;
      const animating = anyAnimationRunning();
      const motion = animating ? motionState() : { finite: false, ambient: false, opacity: false };
      // Endless motion (spinning electrons, orbits) runs at 30 fps; a path
      // she is narrating, dragging, zooming and transitions run at full rate.
      const ambientOnly = animating && !motion.finite;
      // 120 Hz screens: never more than 60 frames a second.
      // A figure only swinging on its turntable is drawn at 30 fps too.
      const flying = shotMoving(nowMs());
      // (a camera move is drawn at full rate; what it follows after it, slowly, is not)
      const rushing = flying && film.rig.moving(nowMs());
      const swingOnly = !animating && turnState.enabled && turnState.swinging && !tweens.size && !interacting && !flying;
      if (((ambientOnly || swingOnly) && !interacting && !tweens.size && !rushing && time >= busyUntil && time - lastRender < 31) || time - lastRender < 15.5) {
        frameHandle = global.requestAnimationFrame(tick);
        return;
      }
      const gap = time - lastRender;
      lastRender = time;
      const started = nowMs();
      const dt = Math.min(0.1, Math.max(0, (time - lastFrame) / 1000));
      lastFrame = time;
      if (animating) { clock += dt; for (const mixer of importedClips) mixer.update(dt); }
      const tweening = runTweens(time);
      if (animating || tweening) {
        for (const record of parts.values()) {
          if (record.dependsOnT) scope.t = record.tStart == null ? 0 : Math.max(0, clock - record.tStart);
          if (record.dependsOnT || record.dependsOnParams) record.transform();
          if (record.update && (record.dependsOnT || tweening)) record.update(clock);
        }
        scope.t = clock;
        updateAnimations(clock);
        if (flows.length) updateFlows(clock);
        if (motion.opacity) refreshLook();
      }
      if (animating || tweening || explodeAmount !== explodeTarget) applyTransforms();
      if (highlightSet.size && time - highlightStart < 2600) refreshLook();
      const swinging = updateTurntable(time);
      const flown = flyCamera(nowMs());
      // (the camera on its path is not the learner's hand on it)
      const moved = controls.update() && !flown;
      if (moved || swinging || flown) studioFollow();
      // (at full rate on a move the shadows are drawn anew every other frame only)
      if (renderer.shadowMap.enabled && renderer.shadowMap.autoUpdate === rushing) renderer.shadowMap.autoUpdate = !rushing;
      if (rushing && perf.frames % 2 === 0) renderer.shadowMap.needsUpdate = true;
      updateClipFar();
      updateCutFaces();
      if (solidView?.solids.size) { if (joinTargets.size) dressSolids(); solidView.deform(); }
      drawFrame();
      layoutLabels(animating || swinging);
      perf.frames += 1;
      perf.cpuMs += nowMs() - started;
      // Too slow at this resolution (the GPU is shared with her avatar): drop to 1×.
      const continuous = !ambientOnly && !swingOnly && (animating || tweening || moved || interacting || flying);
      // A stall (a page capture, a busy main thread) is not steady slowness.
      if (continuous && gap > 0 && gap < 60) {
        perf.gaps += 1; perf.gapMs += gap; perf.maxGap = Math.max(perf.maxGap, gap);
        perf.ema = perf.emaCount ? perf.ema * 0.9 + gap * 0.1 : gap;
        perf.emaCount += 1;
        if (!perf.dropped && perf.emaCount > 90 && perf.ema > 26 && nowMs() - bootedAt > 2500 && renderer.getPixelRatio() > 1.01) {
          perf.dropped = true;
          renderer.setPixelRatio(1);
          renderer.setSize(width, height, false);
        }
      }
      const highlightPulse = highlightSet.size && time - highlightStart < 2600;
      if ((animating || swinging) && !moved && !tweening && time - lastRestCheck > (swinging && !animating ? 1100 : 1500)) onRest();
      const state = toolbarStateNow();
      if (state !== toolbarState) syncToolbar();
      if (animating || tweening || moved || flying || highlightPulse || time < busyUntil || controls.autoRotate || swinging || turnState.swinging || reveal.growing > 0) {
        frameHandle = global.requestAnimationFrame(tick);
        if (moved) { clearTimeout(restTimer); restTimer = setTimeout(onRest, 160); }
      } else {
        clearTimeout(restTimer);
        restTimer = setTimeout(onRest, 120);
      }
    }

    function updateClipFar() {
      const distance = camera.position.distanceTo(controls.target);
      const near = Math.max(distance * 0.01, distance - contentRadius * 4);
      const far = distance + contentRadius * 6;
      if (Math.abs(camera.near - near) / near > 0.2 || Math.abs(camera.far - far) / far > 0.2) {
        camera.near = near;
        camera.far = far;
        camera.updateProjectionMatrix();
      }
    }

    // ------------------------------------------------------------ turntable
    // A figure on her screen or in a lesson never stands still. While parts
    // arrive (and while a step moves something) it orbits: a slow continuous
    // turn back and forth across a window of about ±19° (less for a long
    // figure), so every new part is seen from a new side. When the build
    // rests it eases back to its resting angle and swings slowly about it
    // (30 fps, still once nothing has happened for a while). A cut part's
    // opening keeps facing the viewer: the window only turns as far as its
    // cut face stays in view. A step's camera {turn, tilt, zoom} moves the
    // rest. Dragging the view hands the camera to the user for good.
    const turnState = { enabled: false, yaw: 0, rest: 0, start: 0, amp: 0, period: 17000, swinging: false, fade: 1, orbitUntil: 0, orbitW: 0, orbitPhase: -Math.PI / 2, orbitAmp: 0, orbitLo: 0, orbitHi: 0, orbitSpeed: 0.27, lastAt: 0, settledFit: true };
    const Y_AXIS = new THREE.Vector3(0, 1, 0);
    let zoomNow = 1;
    function turntableWanted() { return spec.turntable !== false && objectScene && (overlay || narrated) && !spec.autoRotate && !(spec.spin === 0); }
    // The figure turns about its own middle (not the scene's origin).
    function placePivot() {
      const saved = turntable.rotation.y;
      turntable.rotation.y = 0;
      turntable.position.set(0, 0, 0);
      world.position.set(0, 0, 0);
      turntable.updateMatrixWorld(true);
      const box = visibleBoxNow();
      const c = box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3());
      turntable.position.set(c.x, 0, c.z);
      world.position.set(-c.x, 0, -c.z);
      turntable.rotation.y = saved;
      turntable.updateMatrixWorld(true);
    }
    // Turn a point of the scene about the pivot by `delta` (radians).
    function turnPoint(point, delta, out = point) {
      return out.copy(point).sub(turntable.position).applyAxisAngle(Y_AXIS, delta).add(turntable.position);
    }
    // The yaw window of the orbit, relative to the rest: ±orbitAmp, narrowed
    // so that every cut part's opening stays within 55° of the viewer.
    function orbitWindow() {
      let lo = -turnState.orbitAmp; let hi = turnState.orbitAmp;
      const camDir = camera.position.clone().sub(controls.target);
      const camAz = Math.atan2(camDir.x, camDir.z);
      const delta = turnState.rest - turnState.yaw;
      const m = new THREE.Matrix4();
      const axis = new THREE.Vector3();
      const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
      const LIMIT = 55 * DEG;
      for (const record of parts.values()) {
        const cut = record.spec.cutaway;
        if (!record.cutPlane || !cut || (!record.visible && !record.revealPending)) continue;
        const value = cut.view ? record.viewAxis || VIEW_AXES[2] : cut.axis;
        if (!Array.isArray(value)) continue;
        axis.set(value[0], value[1], value[2]);
        if (axis.lengthSq() < 1e-9) continue;
        // The cut's direction (in the model's frame, as placeCutPlane uses it)
        // in the scene with the figure at its rest angle.
        axis.transformDirection(m.copy(world.matrixWorld)).applyAxisAngle(Y_AXIS, delta);
        if (Math.hypot(axis.x, axis.z) < 0.5) continue;
        const phi = wrap(Math.atan2(axis.x, axis.z) - camAz);
        lo = Math.max(lo, -LIMIT - phi);
        hi = Math.min(hi, LIMIT - phi);
      }
      if (hi - lo < turnState.orbitAmp * 0.5) { const mid = clamp((lo + hi) / 2, -turnState.orbitAmp, turnState.orbitAmp); lo = mid - turnState.orbitAmp * 0.25; hi = mid + turnState.orbitAmp * 0.25; }
      turnState.orbitLo = lo;
      turnState.orbitHi = hi;
    }
    function startTurntable() {
      turnState.enabled = turntableWanted();
      if (!turnState.enabled) return;
      placePivot();
      const spin = clamp(Number(spec.spin ?? 0.7) / 0.7, 0.3, 2.5);
      // A long figure (a ship, a train) turns less: its ends sweep far.
      const size = visibleBox().getSize(new THREE.Vector3());
      const long = Math.max(size.x, size.z) / Math.max(1e-6, Math.min(size.x, size.z)) > 3.5;
      turnState.amp = 8 * DEG * Math.min(1.6, spin) * (long ? 0.6 : 1);
      turnState.period = 17000 / Math.min(1.6, Math.max(0.6, spin));
      turnState.orbitAmp = (long ? 12 : 19) * DEG * Math.min(1.3, spin);
      // About 7° a second at its fastest (a long figure a little more).
      turnState.orbitSpeed = Math.min(0.45, (7 * DEG * Math.min(1.6, spin)) / turnState.orbitAmp);
      turnState.start = nowMs();
      turnState.lastAt = turnState.start;
      turnState.swinging = true;
      turnState.orbitW = 1;
      turnState.orbitPhase = -Math.PI / 2;
      turnState.orbitUntil = Math.max(turnState.orbitUntil, nowMs() + 4000);
      turnState.settledFit = false;
      startFilming();
      setYaw(turnState.rest);
      orbitWindow();
      if (!film.on || !calmMotion) setYaw(orbitYaw(turnState.rest));
    }
    // Something is being built or moves: keep orbiting a while longer.
    function bumpOrbit(ms = 2600) {
      if (!turnState.enabled || userMovedCamera) return;
      const was = turnState.orbitUntil > nowMs() || turnState.orbitW > 0.01;
      turnState.orbitUntil = Math.max(turnState.orbitUntil, nowMs() + ms);
      if (!was) {
        orbitWindow();
        // Settled and framed tight: the orbit's wider sweep is framed again.
        if (turnState.settledFit && booted && !tweens.size && !userMovedCamera) fit({ duration: 900 });
      }
      turnState.settledFit = false;
      invalidate();
    }
    function orbitYaw(rest) {
      const mid = (turnState.orbitLo + turnState.orbitHi) / 2;
      const half = (turnState.orbitHi - turnState.orbitLo) / 2;
      return rest + mid + half * Math.sin(turnState.orbitPhase);
    }
    function setYaw(yaw) {
      turnState.yaw = yaw;
      turntable.rotation.y = yaw;
      turntable.updateMatrixWorld(true);
      for (const record of parts.values()) if (record.cutPlane) placeCutPlane(record);
    }
    function updateTurntable(time) {
      if (!turnState.enabled || userMovedCamera || handedOver) { turnState.swinging = false; return false; }
      const now = nowMs();
      const dt = Math.min(0.1, Math.max(0, (now - turnState.lastAt) / 1000));
      turnState.lastAt = now;
      const t = now - turnState.start;
      // The slow swing about the rest; it fades out once nothing has happened for a while.
      const idle = now - lastActivity - AMBIENT_IDLE_MS;
      turnState.fade = idle > 0 ? Math.max(0, 1 - idle / 3000) : Math.min(1, turnState.fade + 0.02);
      const swing = turnState.rest + turnState.amp * turnState.fade * Math.sin((t / turnState.period) * Math.PI * 2);
      // The orbit blends in while parts arrive or move, and out (eased) after.
      // (and while a mechanism runs and she is still talking about it).
      const orbiting = now < turnState.orbitUntil || reveal.growing > 0 || reveal.items.some((item) => !item.done && item.record) || (now - lastActivity < 9000 && animations.some((entry) => entry.active));
      // An orbit starting again after the figure settled: its window is framed again.
      if (orbiting && turnState.orbitW === 0 && turnState.settledFit) {
        turnState.settledFit = false;
        orbitWindow();
        if (!tweens.size) fit({ duration: 900 });
      }
      turnState.orbitW = orbiting ? Math.min(1, turnState.orbitW + dt / 1.2) : Math.max(0, turnState.orbitW - dt / 2.4);
      if (turnState.orbitW > 0) turnState.orbitPhase += dt * turnState.orbitSpeed * (0.35 + 0.65 * turnState.orbitW);
      const w = turnState.orbitW * turnState.orbitW * (3 - 2 * turnState.orbitW);
      // (in a close shot most of the turn is left out: the figure is held still to be looked at)
      let yaw = turnState.rest + swingShare(now) * (swing + w * (orbitYaw(turnState.rest) - swing) - turnState.rest);
      // (after the learner let go of it, it turns on from where it stood)
      if (film.join) { const k = clamp((now - film.join.at) / 1200, 0, 1); yaw = film.join.from + (yaw - film.join.from) * k * k * (3 - 2 * k); if (k >= 1) film.join = null; }
      // Once the orbit has settled, the frame tightens to the swing's own envelope.
      if (!orbiting && turnState.orbitW === 0 && !turnState.settledFit) {
        turnState.settledFit = true;
        if (!tweens.size) fit({ duration: 1100 });
      }
      turnState.swinging = (turnState.orbitW > 0 || turnState.fade > 0) && !(film.on && calmMotion);
      if (Math.abs(yaw - turnState.yaw) < 1e-6) return false;
      setYaw(yaw);
      return true;
    }
    // The yaw offsets (from the rest) the figure may show while framed now.
    function turnDeltas() {
      if (!turnState.enabled) return [];
      const out = [-turnState.amp, turnState.amp];
      if (turnState.orbitUntil > nowMs() || turnState.orbitW > 0.01) out.push(turnState.orbitLo, turnState.orbitHi, (turnState.orbitLo + turnState.orbitHi) / 2);
      return out;
    }
    // The box as it will be anywhere in the swing (so framing stays still).
    function turnEnvelope(box) {
      if (!turnState.enabled || box.isEmpty()) return box;
      const out = box.clone();
      const corner = new THREE.Vector3();
      // The box is taken at the resting angle; the swing (and the orbit) turn it.
      for (const delta of turnDeltas()) {
        for (let i = 0; i < 8; i += 1) out.expandByPoint(turnPoint(corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z), delta));
      }
      return out;
    }
    // A step's camera: turn (degrees about the figure's up axis), tilt
    // (degrees above the horizon), zoom (0.5…3).
    function applyCamera(value, duration) {
      if (!value || typeof value !== "object") return null;
      if (Number.isFinite(Number(value.turn))) {
        const from = turnState.rest;
        const to = clamp(Number(value.turn), -180, 180) * DEG;
        if (turnState.enabled) tween(Math.max(300, duration), (k) => { turnState.rest = from + (to - from) * k; });
        else { turnState.rest = to; setYaw(to); }
      }
      if (Number.isFinite(Number(value.zoom))) zoomNow = clamp(Number(value.zoom), 0.5, 3);
      const dir = camera.position.clone().sub(controls.target).normalize();
      const azimuth = Math.atan2(dir.x, dir.z);
      const tilt = Number.isFinite(Number(value.tilt)) ? clamp(Number(value.tilt), -80, 80) * DEG : Math.asin(clamp(dir.y, -1, 1));
      return new THREE.Vector3(Math.sin(azimuth) * Math.cos(tilt), Math.sin(tilt), Math.cos(azimuth) * Math.cos(tilt));
    }

    // ------------------------------------------------------------ speech-paced reveal
    // Narrated figures build in time with her voice: the parts a line adds
    // (and their flags) are held hidden and released across that line
    // (pacer.js): a part grows in 0.65 s, its flag writes itself in after,
    // and a part whose name she says appears as she says it. Word times
    // from the voice (handle.speech) re-pace what is still to come.
    const Pacer = global.RenPacer || null;
    const reveal = { items: [], timers: new Set(), growing: 0, waitTimer: 0, released: 0, started: false, firstAt: 0 };
    function paceWanted() { return narrated && Boolean(Pacer) && spec.pace !== false; }
    function lineNow() {
      if (!narr) return null;
      const age = nowMs() - narr.at;
      return age < narr.ms - 150 ? narr : null;
    }
    function queueReveal(records) {
      const fresh = records.filter((record) => record && !record.revealPending && record.visible);
      if (!fresh.length) return;
      bumpOrbit(3200);
      for (const record of fresh) {
        record.revealPending = true;
        // A part waiting for its word stands as a ghost meanwhile (its flag
        // waits): the figure reads whole from the first frame. Flows,
        // arrows and text wait hidden.
        if (!record.preview && !PREVIEW_SKIP.has(record.spec.shape)) record.preview = true;
        if (!record.preview) setOwnVisible(record, false);
        const copies = record.spec.repeat ? (record.spec.repeat.count || record.spec.repeat.radial || 1) : 1;
        reveal.items.push({ key: `p:${record.id}`, kind: copies > 6 ? "copy" : "part", record, part: record.id });
        for (const entry of labels) {
          if ((entry.from || baseId(entry.partId)) !== record.id || entry.kind !== "callout") continue;
          entry.pending = true;
          // Laid out once already to measure the figure: it writes itself in
          // fresh at its beat (no fade-out now, no "back" fade later).
          entry.written = false; entry.flagPos = null; entry.lastSpot = null; entry.layout = null; entry.flagRow = null;
          shownFlagIds.delete(entry.id); fadingFlags.delete(entry.id);
          reveal.items.push({ key: `l:${entry.id}`, kind: "label", entry, part: record.id, text: entry.text });
        }
      }
      refreshLook();
      // A new figure is never empty while she starts talking: its main body
      // (the biggest solid part) shows at once, before her line and before
      // the word that names it; its flag still waits for her words.
      if (!reveal.started) {
        reveal.started = true;
        const solid = (record) => record.spec.material !== "ghost" && record.spec.material !== "glass" && !(typeof record.spec.opacity === "number" && record.spec.opacity < 0.9) && !TRAVELLERS.has(record.spec.shape);
        const sizeOf = (record) => { const box = ownBox(record); return box.isEmpty() ? 0 : box.getSize(new THREE.Vector3()).length(); };
        const pool = fresh.filter(solid).length ? fresh.filter(solid) : fresh;
        const body = pool.reduce((best, record) => (!best || sizeOf(record) > sizeOf(best) ? record : best), null);
        const item = body && reveal.items.find((entry) => entry.record === body);
        if (item) releaseItem(item);
      }
      const line = lineNow();
      if (line) schedule(line);
      else waitForLine();
    }
    // No sentence yet: wait for hers, and never longer than a few seconds.
    function waitForLine() {
      clearTimeout(reveal.waitTimer);
      reveal.waitTimer = setTimeout(() => {
        if (destroyed || !reveal.items.some((item) => !item.done)) return;
        schedule({ ms: Math.min(9000, 900 + reveal.items.length * 420), at: nowMs(), text: "", words: null });
      }, spec.pace === "live" ? 500 : narrated ? 7000 : 300);
    }
    function clearRevealTimers() {
      for (const timer of reveal.timers) clearTimeout(timer);
      reveal.timers.clear();
    }
    function schedule(line) {
      clearTimeout(reveal.waitTimer);
      clearRevealTimers();
      const waiting = reveal.items.filter((item) => !item.done);
      if (!waiting.length) return;
      const elapsed = Math.max(0, nowMs() - line.at);
      let plan;
      try {
        plan = Pacer.plan({ items: waiting.map((item) => ({ key: item.key, kind: item.kind, part: item.part, text: item.text })), durationMs: line.ms, text: line.text || "", words: line.words || null });
      } catch { plan = waiting.map((item, i) => ({ key: item.key, at: i * 300 })); }
      const late = [];
      plan.forEach((entry, i) => {
        const item = waiting[i];
        // (a figure its author is still drawing: each part has waited long
        // enough by the time it lands, so it is held for its word only briefly)
        item.at = spec.pace === "live" ? Math.min(entry.at, elapsed + (item.entry ? 1500 : 900) + i * 160) : entry.at;
        const wait = item.at - elapsed;
        if (wait <= 30) late.push(item);
        else { const timer = setTimeout(() => { reveal.timers.delete(timer); releaseItem(item); }, wait); reveal.timers.add(timer); }
      });
      // Anything already due comes in quickly, in order.
      late.forEach((item, i) => { if (!i) releaseItem(item); else { const timer = setTimeout(() => { reveal.timers.delete(timer); releaseItem(item); }, i * 90); reveal.timers.add(timer); } });
    }
    function releaseItem(item) {
      if (item.done || destroyed) return;
      item.done = true;
      reveal.released += 1;
      if (item.record) {
        const record = item.record;
        record.revealPending = false;
        if (!reveal.firstAt) reveal.firstAt = nowMs();
        bumpOrbit(2800);
        const wanted = !hiddenSet.has(record.id) && (!isolateSet || isolateSet.has(record.id));
        // A ghost becomes the solid part where it stood.
        if (record.preview) solidifyGhost(record);
        setOwnVisible(record, wanted);
        if (wanted) {
          reveal.growing += 1;
          growIn(record, item.kind === "copy" ? 420 : 650);
          setTimeout(() => { reveal.growing = Math.max(0, reveal.growing - 1); }, 760);
        }
        forgetAnchors();
      } else if (item.entry) {
        item.entry.pending = false;
        item.entry.writeAt = nowMs();
        item.entry.heat = item.entry.writeAt;
        measured.delete(item.entry.id);
      }
      reveal.items = reveal.items.filter((other) => !other.done);
      touch();
      invalidate(900);
    }
    function releaseAll() {
      clearTimeout(reveal.waitTimer);
      clearRevealTimers();
      reveal.items.slice().forEach((item, i) => setTimeout(() => releaseItem(item), Math.min(i * 40, 600)));
    }
    // Real word times for the line being spoken ({text, start, end}).
    function speech(message = {}) {
      if (!narr || !Array.isArray(message.words) || !message.words.length) return;
      if (message.step != null && Number.isFinite(narr.step) && Number(message.step) !== narr.step) return;
      narr.words = message.words.slice(0, 400);
      // When the words cover the whole line, its real length replaces the estimate.
      const heard = message.words.map((word) => String(word.text || "")).join(" ").replace(/\s+/g, "").length;
      const said = String(narr.text || message.text || "").replace(/\s+/g, "").length;
      const last = message.words[message.words.length - 1];
      const end = Number(last.end ?? last.start);
      if (said && heard >= said * 0.85 && Number.isFinite(end) && end > 0) narr.ms = Math.max(narr.ms * 0.5, (end < 120 ? end * 1000 : end) + 200);
      if (reveal.items.some((item) => !item.done)) schedule(narr);
      heatNamed(narr);
      if (film.on) { afterSentence(); filmLine(true); }
    }

    // ------------------------------------------------------------ camera fitting
    const VIEW_DIRS = { iso: [0.62, 0.48, 0.82], front: [0, 0.18, 1], back: [0, 0.18, -1], left: [-1, 0.18, 0], right: [1, 0.18, 0], top: [0.0001, 1, 0.08], bottom: [0.0001, -1, 0.08] };
    // A single scientific generator has a natural way to be looked at.
    function defaultView() {
      if (spec.view && !(spec.view === "iso" && motionView())) return spec.view;
      const motion = motionView();
      if (motion) return motion;
      const shapes = [...parts.values()].filter((record) => !record.parent).map((record) => record.spec.shape);
      if (shapes.length && shapes.every((shape) => ["atom", "field_lines", "dna"].includes(shape))) return "front";
      if (shapes.length === 1 && shapes[0] === "molecule") return { from: [0.18, 0.32, 1] };
      if (shapes.length && shapes.every((shape) => shape === "gear")) return "front";
      // Scenes of labelled blocks are read from the front, turned a little.
      const concept = shapes.filter((shape) => ["block", "tokens", "stack", "tensor", "bars", "network", "link", "text", "flow"].includes(shape)).length;
      if (shapes.length && concept >= shapes.length * 0.7) return { from: [0.36, 0.22, 1] };
      return "iso";
    }

    // Motion decides the angle: from higher up into a surface with something
    // moving on it (else the near rim hides the bottom), and side-on to a
    // path that stays in one vertical plane (a throw, a swing).
    function motionView() {
      const paths = animations.filter((entry) => entry.path);
      const onSurface = paths.some((entry) => entry.path.surface) || [...parts.values()].some((record) => record.spec.on);
      if (onSurface) return { from: [0.62, 1.2, 0.82] };
      const flat = paths.find((entry) => {
        const box = new THREE.Box3().setFromPoints(entry.path.dense);
        const size = box.getSize(new THREE.Vector3());
        return size.z < 0.05 * Math.max(size.x, size.y) && Math.max(size.x, size.y) > 1e-6;
      });
      if (flat) return { from: [0.16, 0.3, 1] };
      return null;
    }

    function viewDirection3(view) {
      if (view && typeof view === "object") {
        if (Array.isArray(view.from)) {
          const to = Array.isArray(view.to) ? new THREE.Vector3(...view.to.map(Number)) : new THREE.Vector3();
          const v = new THREE.Vector3(...view.from.map(Number)).sub(to);
          if (spec.up === "z") v.set(v.x, v.z, -v.y);
          return v.lengthSq() > 1e-9 ? v.normalize() : new THREE.Vector3(...VIEW_DIRS.iso).normalize();
        }
      }
      return new THREE.Vector3(...(VIEW_DIRS[view] || VIEW_DIRS.iso)).normalize();
    }

    function visibleBox() {
      // A figure on its turntable is framed at its resting angle.
      const turned = turnState.enabled && Math.abs(turntable.rotation.y - turnState.rest) > 1e-6 ? turntable.rotation.y : null;
      if (turned != null) { turntable.rotation.y = turnState.rest; turntable.updateMatrixWorld(true); }
      try { return visibleBoxNow(); } finally { if (turned != null) { turntable.rotation.y = turned; turntable.updateMatrixWorld(true); } }
    }
    function visibleBoxNow() {
      world.updateMatrixWorld(true);
      const box = new THREE.Box3();
      for (const record of parts.values()) {
        if (record.parent) continue;
        objectBox(record.node, box);
      }
      // Parts still to come in her sentence are framed already, so the
      // camera does not breathe in and out as they appear.
      for (const record of parts.values()) {
        if (!record.revealPending || hiddenSet.has(record.id)) continue;
        const own = ownBox(record);
        if (!own.isEmpty()) box.union(own.applyMatrix4(record.node.matrixWorld));
      }
      // Where moving parts will go stays in view too.
      const point = new THREE.Vector3();
      for (const entry of animations) {
        if (!entry.path || !entry.targets[0]?.visible) continue;
        const step = Math.max(1, Math.floor(entry.path.dense.length / 60));
        for (let i = 0; i < entry.path.dense.length; i += step) box.expandByPoint(world.localToWorld(point.copy(entry.path.dense[i])));
      }
      if (box.isEmpty()) box.set(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
      return box;
    }

    // The box at a target explode amount, without moving anything on screen.
    function boxAtExplode(amount) {
      const saved = explodeAmount;
      explodeAmount = amount;
      applyTransforms();
      const box = visibleBox();
      explodeAmount = saved;
      applyTransforms();
      return box;
    }

    // Height taken at the bottom by the toolbar and the step bar above it:
    // the legend and the model start above both (at board and card sizes).
    function controlsHeight() {
      const toolbarH = toolbar && !toolbar.hidden ? 58 : 10;
      if (timelineBar && !timelineBar.hidden) return (toolbar && !toolbar.hidden ? 54 : 10) + (timelineBar.offsetHeight || 36) + 8;
      return toolbarH;
    }

    // Positioned elements of the page that lie over the figure's top or
    // bottom edge (a widget's status bar): flag rows and the frame stay
    // clear of them. Measured at most once a second.
    let insetCache = { at: -1e9, top: 0, bottom: 0 };
    function overlayInsets() {
      const now = nowMs();
      if (now - insetCache.at < 1000) return insetCache;
      const out = { at: now, top: 0, bottom: 0 };
      try {
        const box = stage.getBoundingClientRect();
        const view = doc.defaultView;
        const all = box.width > 0 && doc.body ? doc.body.getElementsByTagName("*") : [];
        for (let i = 0; i < all.length && i < 400; i += 1) {
          const el = all[i];
          if (stage.contains(el) || el.contains(stage)) continue;
          const style = view.getComputedStyle(el);
          if ((style.position !== "absolute" && style.position !== "fixed") || style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) continue;
          const r = el.getBoundingClientRect();
          if (r.width < 4 || r.height < 4 || r.height > box.height * 0.5 || r.right <= box.left || r.left >= box.right || r.bottom <= box.top || r.top >= box.bottom) continue;
          if (r.top - box.top < box.height * 0.35) out.top = Math.max(out.top, r.bottom - box.top + 6);
          else if (box.bottom - r.bottom < box.height * 0.35) out.bottom = Math.max(out.bottom, box.bottom - r.top + 6);
        }
      } catch { /* no layout yet */ }
      insetCache = out;
      return out;
    }

    // Flags beside the figure or in rows above and below it: a figure taller
    // than its frame leaves room at its sides, so its flags go there (in a
    // column each side, leaders across) and it gets the frame's full height;
    // a wide one keeps the rows. Decided when the figure is framed, with a
    // margin so it does not flip between fits.
    let flagSides = false;
    function projectedAspect(points, direction) {
      if (!points?.length) return null;
      const up0 = Math.abs(direction.y) > 0.98 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
      const right = new THREE.Vector3().crossVectors(up0, direction).normalize();
      const up = new THREE.Vector3().crossVectors(direction, right).normalize();
      let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity;
      for (const point of points) { const x = point.dot(right); const y = point.dot(up); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      return y1 - y0 > 1e-9 ? (x1 - x0) / (y1 - y0) : null;
    }
    // In a column a long flag wraps onto two lines (at most ~150 px of words).
    const SIDE_FLAG_W = 150;
    function sideFlagWidth(entry) { return Math.min(SIDE_FLAG_W, measured.get(`${entry.id}#f`)?.w || entry.text.length * 9 + 34); }
    function chooseFlagSides(rows, direction, side) {
      if (!overlay || !rows.length || !direction || userAllFlags || spec.flagLayout === "rows") return false;
      const points = modelPoints();
      const aspect = projectedAspect(points, direction);
      if (!aspect) return flagSides;
      // The columns are the figure's side margins.
      const column = Math.max(side, Math.max(...rows.map(sideFlagWidth)) + FLAG_LIFT + 10);
      const roomAspect = (width - column * 2) / Math.max(1, height - 24);
      // Columns only while the figure stays height-bound beside them (the
      // explainer sized a tall figure's frame for columns: kept unless far off).
      const slack = spec.flagLayout === "sides" ? 1.3 : flagSides ? 1.08 : 0.92;
      return aspect < roomAspect * slack;
    }
    function computeReserve(direction = null) {
      // Space kept free for label columns, the legend, the toolbar and sliders.
      const mode = labelMode();
      const shown = labelsOn ? labels.filter((entry) => entry.kind === "callout" && labelAllowed(entry)) : [];
      // Over the screen the figure keeps a margin inside its rectangle.
      const side = overlay ? Math.max(10, Math.round(width * 0.05)) : 10;
      const res = { left: side, right: side, top: 10, bottom: Math.max(12, controlsHeight()) };
      if (paramsPanel) res.top = Math.max(res.top, paramsPanel.offsetHeight + 18);
      if (mode === "callouts" && shown.length) {
        // Same room on both sides keeps the model centred; labels sit close to it.
        const widest = Math.max(...shown.map(measureLabel));
        const gutter = Math.min(width * 0.3, widest + 44);
        res.left = Math.max(res.left, gutter);
        res.right = Math.max(res.right, gutter);
      } else if (mode === "legend" && shown.length) {
        res.bottom += legendHeight(shown) + 8;
      } else if (mode === "flags" && labelsOn) {
        // Rows above and below are kept free from the start (flags still to
        // be written included), so the figure does not shift as they arrive.
        // The flags that will show (those still to be written included), at
        // most the cap: hidden ones would only shrink the figure.
        // (ghosts of parts still to come count: their flags will show, and the
        // figure is framed whole from the first frame)
        const callouts = labels.filter((entry) => entry.kind === "callout" && recordOf(entry.partId) && !hiddenSet.has(baseId(entry.partId)) && (entry.pending || labelEligible(entry) || (recordOf(entry.partId).preview && labelsOn && !entry.local))).slice(-flagBudget());
        const rows = callouts.filter((entry) => entry.side !== "left" && entry.side !== "right");
        flagSides = chooseFlagSides(rows, direction || camera.position.clone().sub(controls.target).normalize(), side);
        if (flagSides) {
          const column = Math.min(width * 0.3, Math.max(...callouts.map(sideFlagWidth)) + FLAG_LIFT + 10);
          const insets = overlayInsets();
          res.left = Math.max(res.left, column); res.right = Math.max(res.right, column);
          res.top = Math.max(res.top, insets.top + 14); res.bottom = Math.max(res.bottom, insets.bottom + 14 + Math.max(0, controlsHeight() - 12));
          return res;
        }
        // As many lines as each side's flags will need (the row a flag took
        // last time, else half on each side), so a crowded row does not land
        // on the figure.
        const usable = Math.max(120, width - 16);
        const sideWidth = { top: 0, bottom: 0 };
        for (const entry of rows) {
          const w = entry.text.length * 9 + 34;
          if (entry.flagRow === "top" || entry.flagRow === "bottom") sideWidth[entry.flagRow] += w;
          else { sideWidth.top += w / 2; sideWidth.bottom += w / 2; }
        }
        // While she builds it, room for the cap's worth of flags from the
        // start: the figure keeps its size as they arrive.
        if (recentOn && rows.length) { const capped = (flagBudget() * 124) / 2; sideWidth.top = Math.max(sideWidth.top, capped); sideWidth.bottom = Math.max(sideWidth.bottom, capped); }
        const rowsH = (w) => { const n = Math.max(1, Math.min(3, Math.ceil(w / usable))); return n * FLAG_H + (n - 1) * 6 + FLAG_LIFT + 10; };
        // A bar of the page over the figure (a widget's own status line) is kept clear.
        const insets = overlayInsets();
        if (rows.length) { res.top = Math.max(res.top, insets.top + rowsH(sideWidth.top)); res.bottom = Math.max(res.bottom, insets.bottom + rowsH(sideWidth.bottom) + Math.max(0, controlsHeight() - 12)); }
        for (const side of ["left", "right"]) {
          const list = callouts.filter((entry) => entry.side === side);
          if (list.length) res[side] = Math.max(res[side], Math.min(width * 0.3, Math.max(...list.map((entry) => entry.text.length * 9 + 30)) + FLAG_LIFT + 10));
        }
      }
      return res;
    }

    // Corners of every shown part's own box (at the resting angle, through
    // the swing): a far tighter frame than one box round everything.
    // Parts far from the rest (an arrow parked off to the side, a stray
    // marker): a centre more than four typical distances from the parts'
    // median centre. They do not set the framing or the flag rows unless
    // they carry a label or move (then they stay in view, see fit()).
    function outlierParts() {
      const items = [];
      const v = new THREE.Vector3();
      for (const record of parts.values()) {
        if ((!record.visible && !record.revealPending) || hiddenSet.has(record.id) || (isolateSet && !isolateSet.has(record.id))) continue;
        if (!record.ownScreenBox) record.ownScreenBox = ownBox(record);
        const box = record.ownScreenBox;
        if (box.isEmpty()) continue;
        items.push({ record, c: box.getCenter(new THREE.Vector3()).applyMatrix4(record.node.matrixWorld), size: box.getSize(v).length() });
      }
      const out = new Set();
      if (items.length < 5) return out;
      const median = (values) => values.slice().sort((a, b) => a - b)[Math.floor(values.length / 2)];
      const centre = new THREE.Vector3(median(items.map((item) => item.c.x)), median(items.map((item) => item.c.y)), median(items.map((item) => item.c.z)));
      const distances = items.map((item) => item.c.distanceTo(centre));
      const typical = Math.max(median(distances), median(items.map((item) => item.size)) * 0.5, 1e-6);
      items.forEach((item, k) => { if (distances[k] > typical * 4 && item.size < distances[k]) out.add(item.record.id); });
      return out;
    }
    // The matrix a part's flag and flag rows are laid out with: where it
    // rests when it moves on its own (restMatrix), else where it is drawn.
    function steadyMatrix(record, out = new THREE.Matrix4()) {
      if (!movingPart(record)) return out.copy(record.node.matrixWorld);
      world.updateMatrixWorld(true);
      return restMatrix(record, out, true).premultiply(world.matrixWorld);
    }
    // A part carried about by its own motion or a link (or riding on one that is).
    function movingPart(record) {
      for (let cursor = record; cursor; cursor = cursor.parent) {
        if (animations.some((entry) => entry.active && entry.type !== "spin" && entry.targets.includes(cursor))) return true;
        if (spec.links?.some((link) => link.follower === cursor.id || link.rod === cursor.id)) return true;
      }
      return false;
    }
    function carriesCue(record) {
      return Boolean(record.spec.label) || record.spec.shape === "flow" || animations.some((entry) => entry.targets.includes(record));
    }

    const TRAVELLERS = new Set(["flow"]);
    // The box of the main cluster's solid parts (no flows, no far strays).
    function coreBox() {
      const points = modelPoints({ mainOnly: true });
      return points?.length ? new THREE.Box3().setFromPoints(points) : new THREE.Box3();
    }
    // still: where the parts rest, without the turntable's swing.
    function modelPoints({ mainOnly = false, only = null, still = false } = {}) {
      if (!objectScene) return null;
      // only: these parts (and what rides on them).
      const within = (record) => { for (let cursor = record; cursor; cursor = cursor.parent) if (only.has(cursor.id)) return true; return false; };
      const outliers = outlierParts();
      const hasSolids = [...parts.values()].some((record) => record.visible && !TRAVELLERS.has(record.spec.shape) && record.meshes.length);
      const turned = turnState.enabled && Math.abs(turntable.rotation.y - turnState.rest) > 1e-6 ? turntable.rotation.y : null;
      // Framed at the rest angle, with the cut planes placed for that pose too
      // (left where the orbit put them, a long cut part's far end counted as
      // the removed half and the frame zoomed in past it).
      if (turned != null) setYaw(turnState.rest);
      // (parts still growing in are framed at their full size)
      const arriving = [...parts.values()].filter((record) => record.appear !== 1).map((record) => [record, record.appear]);
      if (arriving.length) { for (const [record] of arriving) record.appear = 1; applyTransforms(); }
      const points = [];
      try {
        world.updateMatrixWorld(true);
        const corner = new THREE.Vector3();
        const budget = sampleBudget();
        for (const record of parts.values()) {
          if ((!record.visible && !record.revealPending) || hiddenSet.has(record.id) || (isolateSet && !isolateSet.has(record.id))) continue;
          if (only && !within(record)) continue;
          if (outliers.has(record.id) && !only && (mainOnly || !carriesCue(record))) continue;
          // What travels (air, blood, current) may run past the frame; the
          // solid parts set it.
          if (TRAVELLERS.has(record.spec.shape) && hasSolids) continue;
          // Points on the part's own surface (a round part's box corners would
          // frame it a third too small); its box corners when it has none.
          const samples = silhouetteSamples(record, budget);
          if (samples.length >= 8) {
            for (const sample of samples) {
              const point = sample.clone().applyMatrix4(record.node.matrixWorld);
              // A point on the cut-away side counts where the cut face shows
              // it (on the plane): a box has only its corners as samples, and
              // dropping the removed ones framed a cut slab by its back face.
              if (record.cutPlane) { const d = record.cutPlane.distanceToPoint(point); if (d < 0) point.addScaledVector(record.cutPlane.normal, -d); }
              points.push(point);
            }
            continue;
          }
          if (!record.ownScreenBox) record.ownScreenBox = ownBox(record);
          const own = record.ownScreenBox;
          if (own.isEmpty()) continue;
          for (let i = 0; i < 8; i += 1) points.push(corner.set(i & 1 ? own.max.x : own.min.x, i & 2 ? own.max.y : own.min.y, i & 4 ? own.max.z : own.min.z).applyMatrix4(record.node.matrixWorld).clone());
          if (record.twin) for (const mesh of record.twin.children) { const box = objectBox(mesh); if (!box.isEmpty()) for (let i = 0; i < 8; i += 1) points.push(new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z)); }
        }
        // What orbits is framed along its whole path, not only where it is now.
        for (const entry of mainOnly || only ? [] : animations) {
          const ring = entry.fx?.ring;
          const target = entry.targets?.[0];
          if (entry.type !== "orbit" || !ring || !target?.visible || hiddenSet.has(target.id)) continue;
          const pos = ring.geometry.getAttribute("position");
          ring.updateMatrixWorld(true);
          for (let i = 0; i < pos.count; i += 8) points.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(ring.matrixWorld));
        }
      } finally {
        if (arriving.length) { for (const [record, appear] of arriving) record.appear = appear; applyTransforms(); }
        if (turned != null) setYaw(turned);
      }
      if (!points.length || points.length > 12000) return null;
      if (turnState.enabled && turnState.amp > 0 && !still) {
        const extra = [];
        for (const delta of turnDeltas()) for (const point of points) extra.push(turnPoint(point, delta, new THREE.Vector3()));
        points.push(...extra);
      }
      return points;
    }

    function fitDistance(box, direction, res, points = null, lens = film.on && !byHand ? Shots.BASE_LENS : camera.fov) {
      if (points?.length) box = new THREE.Box3().setFromPoints(points);
      const center = box.getCenter(new THREE.Vector3());
      const up0 = Math.abs(direction.y) > 0.98 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
      const right = new THREE.Vector3().crossVectors(up0, direction).normalize();
      const up = new THREE.Vector3().crossVectors(direction, right).normalize();
      const fx = Math.max(0.2, (width - res.left - res.right) / width);
      const fy = Math.max(0.2, (height - res.top - res.bottom) / height);
      const tanV = Math.tan((lens * DEG) / 2);
      const tanH = tanV * (width / height);
      let d = 0;
      const corner = new THREE.Vector3();
      const list = points?.length ? points : Array.from({ length: 8 }, (_, i) => new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z));
      // Centre the frame on the points' extent as seen from the camera.
      let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity;
      for (const point of list) { corner.copy(point).sub(center); const x = corner.dot(right); const y = corner.dot(up); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      if (points?.length && Number.isFinite(x0)) center.addScaledVector(right, (x0 + x1) / 2).addScaledVector(up, (y0 + y1) / 2);
      for (const point of list) {
        corner.copy(point).sub(center);
        const x = corner.dot(right); const y = corner.dot(up); const z = corner.dot(direction);
        d = Math.max(d, z + Math.abs(x) / (tanH * fx), z + Math.abs(y) / (tanV * fy));
      }
      return { center, distance: Math.max(d * 1.06, box.getSize(new THREE.Vector3()).length() * 0.05 + 1e-3) };
    }

    function applyViewOffset(res) {
      const shiftX = (res.left - res.right) / 2;
      const shiftY = (res.top - res.bottom) / 2;
      camera.setViewOffset(width, height, -shiftX, -shiftY, width, height);
      camera.updateProjectionMatrix();
    }

    let lastFit = null;
    // The learner dragged the view: in a narrated figure it stays theirs, and
    // nothing the lesson does moves it again (their own reset, zoom to a part
    // or a new size do). wide: the lesson changes the whole figure (takes it
    // apart, shows a few parts alone), so the shot goes back to the whole.
    let handedOver = false;
    function fit({ direction = null, box = null, duration = 0, margin = 1, tight = true, points: given = null, asked = false, wide = false } = {}) {
      if (handedOver && !asked && !byHand) {
        const all = turnEnvelope(boxAtExplode(explodeTarget));
        if (!all.isEmpty()) { contentRadius = Math.max(1e-3, all.getSize(new THREE.Vector3()).length() / 2); placeShadow(all); }
        invalidate(200);
        return;
      }
      // In on a detail (see updateDetail): framings that ask for the whole frame the detail instead.
      if (detailBox && !box && !given) { box = detailBox; tight = false; }
      // A lesson's first one or two parts are not framed edge to edge: the
      // main body alone fills about two thirds of the frame, so it reads as
      // the start of a figure, not a close-up of a slab. (A solid is a whole
      // figure in one part, unless more is on its way into it.)
      if (narrated && !given && !detailBox && ![...parts.values()].some((record) => record.solid && record.visible && !record.joined) && [...parts.values()].filter((record) => (record.visible || record.revealPending) && !hiddenSet.has(record.id) && record.meshes.length && !TRAVELLERS.has(record.spec.shape)).length <= 2) margin *= 1.3;
      const dir = (direction || wholeDirection() || camera.position.clone().sub(controls.target)).clone().normalize();
      const targetBox = turnEnvelope(box || boxAtExplode(explodeTarget));
      margin /= zoomNow;
      reserve = computeReserve(dir);
      // The whole figure at rest (not a focus, not mid-explode): framed by its parts.
      const resting = Math.abs(explodeAmount - explodeTarget) < 1e-3 && explodeTarget < 1e-3;
      const points = given?.length && resting ? given : tight && resting ? modelPoints() : null;
      let { center, distance } = fitDistance(targetBox, dir, reserve, points);
      // Framed on the main cluster: far parts that carry a label or move
      // may widen the frame by a little, not shrink the whole figure.
      if (points && !given) {
        const main = modelPoints({ mainOnly: true });
        if (main?.length && main.length < points.length) {
          const core = fitDistance(targetBox, dir, reserve, main);
          if (distance > core.distance * 1.18) { distance = core.distance * 1.18; center = core.center.clone().lerp(center, 0.35); }
        }
      }
      contentRadius = Math.max(1e-3, targetBox.getSize(new THREE.Vector3()).length() / 2);
      const position = center.clone().addScaledVector(dir, distance * margin);
      lastFit = { at: Math.round(nowMs() - createdAt), points: points?.length || 0, box: (() => { const b = points?.length ? new THREE.Box3().setFromPoints(points) : targetBox; return [...b.min.toArray(), ...b.max.toArray()].map((v) => Math.round(v * 100) / 100); })(), distance: Math.round(distance * 100) / 100, margin, reserve: { ...reserve }, size: [width, height], duration };
      controls.minDistance = distance * 0.12;
      controls.maxDistance = distance * 5;
      placeShadow(targetBox);
      if (film.on) { filmWhole(poseFrom(center, dir, distance * margin, reserve, byHand ? camera.fov : Shots.BASE_LENS), duration, Boolean(direction) || asked || wide); viewDirection = dir; userMovedCamera = false; invalidate(200); return; }
      applyViewOffset(reserve);
      if (cameraTween) { tweens.delete(cameraTween); cameraTween = null; }
      if (duration > 0) {
        const fromPos = camera.position.clone();
        const fromTarget = controls.target.clone();
        // Orbit around rather than cutting through the model: interpolate the
        // direction and the distance separately.
        const fromDir = fromPos.clone().sub(fromTarget);
        const fromDistance = fromDir.length();
        fromDir.normalize();
        const toDistance = position.distanceTo(center);
        cameraTween = tween(duration, (k) => {
          controls.target.lerpVectors(fromTarget, center, k);
          const d = fromDir.clone().lerp(dir, k);
          if (d.lengthSq() < 1e-6) d.copy(dir);
          d.normalize();
          camera.position.copy(controls.target).addScaledVector(d, fromDistance + (toDistance - fromDistance) * k);
          camera.lookAt(controls.target);
        }, () => { cameraTween = null; });
      } else {
        camera.position.copy(position);
        controls.target.copy(center);
        camera.lookAt(center);
      }
      viewDirection = dir;
      userMovedCamera = false;
      invalidate(200);
    }

    function flyTo(direction, { duration = 850 } = {}) { fit({ direction, duration }); }

    // ------------------------------------------------------------ camera shots
    // A narrated figure is filmed: ren3d/shots.js decides for each sentence
    // what to show and how (a push in on what she names, a look through the
    // cut, along a flow, back to the whole), and its path carries the camera
    // there. The view of the whole that fit() works out is the wide shot, and
    // what depends on the view for good (which side a cut faces) goes by it,
    // not by a passing shot. The learner's hand on the view ends the filming.
    const Shots = global.RenShots || null;
    const calmMotion = (() => { try { return Boolean(global.matchMedia?.("(prefers-reduced-motion: reduce)").matches); } catch { return false; } })();
    const film = {
      held: [], named: new Set(), recap: false, passing: new Set(), counted: null, counting: false, countedAt: 0,
      company: new Set(), spots: new Map(), spotsAt: 0, spotsFor: "", trail: new Map(), gone: new Set(),
      on: false, rig: null, flying: false, whole: null, kind: "wide", ids: [], close: false, ctx: null, liveUntil: 0, wasMoving: false,
      queue: new Set(), next: 0, wish: 0, beat: null, count: 0, history: [], used: [], freeAt: 0, landedAt: 0, asked: null, cued: { at: -1e9, ids: new Set(), flows: new Set() }, steps: new Map(), visited: new Set([""]), step: "", jump: false, heldLine: -1,
      keeps: [], veil: 0, veilTo: 0, veilAt: 0, crop: 0, cropped: false, soft: [0, 0, 0, 0], join: null, log: [], shot: null, lastDir: null, lastAt: 0, scoutMs: 0, view: null, fade: null,
    };
    let byHand = false;
    const CONCEPT_SHAPES = new Set(["block", "tokens", "stack", "tensor", "bars", "network", "text"]);
    // (the camera of a filmed figure is on its path; directing: nobody has taken it over)
    const directing = () => film.on && !handedOver && !byHand;
    const shotMoving = (now) => film.on && film.flying && Boolean(film.rig) && (film.rig.moving(now) || now < film.liveUntil);
    function startFilming() {
      film.on = Boolean(Shots) && narrated && turnState.enabled && spec.shots !== false;
      if (!film.on) return;
      const flat = [...parts.values()].filter((record) => record.meshes.length);
      // (a figure is looked at whole for a few seconds before anything else)
      film.freeAt = nowMs() + 4500;
      film.flat = flat.length > 0 && flat.filter((record) => CONCEPT_SHAPES.has(record.spec.shape)).length > flat.length / 2;
    }
    // Everything planned is dropped, the picture stays as it stands.
    function stopFilming() {
      for (const timer of film.queue) clearTimeout(timer);
      film.turn = (film.turn || 0) + 1;
      film.queue.clear(); clearTimeout(film.next); clearTimeout(film.wish); film.next = 0; film.wish = 0;
      film.flying = false; film.liveUntil = 0; film.veilTo = 0; film.veilAt = nowMs(); film.beat = null;
    }
    // The learner took the view (see the controls' "start"), or gave it back.
    function handOver() { if (handedOver) return; handedOver = true; stopFilming(); }
    // Something the learner asks for while the view is theirs: framed from where they look.
    function ownLook(act) {
      if (!film.on || !handedOver) { act(); return; }
      byHand = true;
      try { act(); } finally { byHand = false; userMovedCamera = true; }
    }
    const poseDirection = (pose) => new THREE.Vector3(...Shots.direction(pose.az, pose.el));
    function wholeEye() { return directing() && film.whole ? new THREE.Vector3(film.whole.x, film.whole.y, film.whole.z).addScaledVector(poseDirection(film.whole), Shots.distanceOf(film.whole)) : null; }
    function wholeDirection() { return directing() && film.whole ? poseDirection(film.whole) : null; }
    // A framing worked out by fit() as a pose of the path.
    function poseFrom(centre, dir, distance, res, lens = Shots.BASE_LENS) {
      const { az, el } = Shots.anglesOf(dir.toArray());
      return { az, el, h: 2 * distance * Math.tan((lens * DEG) / 2), x: centre.x, y: centre.y, z: centre.z, lens, ox: (res.left - res.right) / 2 / width, oy: (res.top - res.bottom) / 2 / height, follow: 0, swing: 1 };
    }
    // The camera as it stands (after the learner moved it).
    function poseNow() {
      const dir = camera.position.clone().sub(controls.target);
      const { az, el } = Shots.anglesOf(dir.toArray());
      const view = camera.view?.enabled ? camera.view : { offsetX: 0, offsetY: 0 };
      return { az, el, h: 2 * dir.length() * Math.tan((camera.fov * DEG) / 2), x: controls.target.x, y: controls.target.y, z: controls.target.z, lens: camera.fov, ox: -view.offsetX / width, oy: -view.offsetY / height, follow: 0, swing: 1 };
    }
    function takeRig() { film.rig = Shots.createRig(poseNow()); film.flying = true; film.join = { from: turnState.yaw, at: nowMs() }; }
    // What fit() found: the wide shot. It is flown to when the whole is on
    // screen (or asked for); a close shot stands while the whole changes.
    function filmWhole(pose, duration, directed) {
      const now = nowMs();
      if (byHand) { takeRig(); film.rig.go(pose, { now, ms: Math.max(500, duration) }); film.close = false; invalidate(duration + 200); return; }
      const old = film.whole;
      film.whole = pose;
      if (!film.rig || !film.flying) takeRig();
      if (film.close && !directed) return;
      if (directed) {
        clearTimeout(film.next); film.next = 0; film.turn = (film.turn || 0) + 1; film.close = false; film.kind = "wide"; film.ids = []; film.remake = null; film.liveUntil = 0; film.veilTo = 0; film.veilAt = now;
        if (booted && duration > 0 && narr) film.heldLine = narr.at;
      } else if (old && duration > 0 && !Shots.differs(old, pose, { turn: 1, size: 1.025, shift: 0.02 }) && Math.abs(old.ox - pose.ox) + Math.abs(old.oy - pose.oy) < 0.02) return;
      const goal = film.remake ? film.remake() || pose : pose;
      if (!(duration > 0)) film.rig.cut(goal, now);
      else if (calmMotion) { if (Shots.differs(film.rig.goal(), goal, { turn: 3, size: 1.06, shift: 0.05 })) crossfade(); film.rig.cut(goal, now); }
      else film.rig.go(goal, { now, ms: Math.max(700, duration, film.rig.moving(now) ? film.rig.endsAt() - now : 0) });
    }
    // Reduced motion: no travelling camera, the new shot fades in over the old.
    function crossfade() {
      try {
        drawFrame();
        const canvas = renderer.domElement;
        const still = film.fade || (film.fade = doc.createElement("canvas"));
        still.width = canvas.width; still.height = canvas.height;
        still.getContext("2d").drawImage(canvas, 0, 0);
        still.style.cssText = `position:absolute;left:0;top:0;width:${width}px;height:${height}px;pointer-events:none;opacity:1;transition:none`;
        if (!still.parentNode) canvas.after(still);
        void still.offsetWidth;
        still.style.transition = "opacity 0.3s ease"; still.style.opacity = "0";
      } catch { /* a cut, then */ }
    }

    const shotTarget = new THREE.Vector3();
    const shotDir = new THREE.Vector3();
    // How much of the turntable's swing a shot leaves.
    function swingShare(now) { return !film.on ? 1 : calmMotion ? 0 : film.flying && film.rig ? film.rig.at(now).swing : 1; }
    // One frame of the camera's path; true while it moves the picture.
    function flyCamera(now) {
      if (!film.on) return false;
      easeVeil(now);
      if (!film.flying || !film.rig) return false;
      const pose = film.rig.at(now);
      const yaw = turnState.yaw - turnState.rest;
      shotTarget.set(pose.x, pose.y, pose.z);
      // (close by, the camera goes along with its subject as the figure turns:
      // the turn becomes a slow look round it)
      if (pose.follow > 1e-4 && Math.abs(yaw) > 1e-6) turnPoint(shotTarget, yaw * pose.follow);
      shotDir.set(...Shots.direction(pose.az, pose.el));
      const was = film.view;
      const view = film.view = [shotTarget.x, shotTarget.y, shotTarget.z, pose.az, pose.el, pose.h, pose.lens, pose.ox, pose.oy];
      const moving = shotMoving(now);
      const same = was && was.every((v, i) => Math.abs(v - view[i]) < 1e-6);
      if (!same) {
        camera.fov = pose.lens;
        controls.target.copy(shotTarget);
        camera.position.copy(shotTarget).addScaledVector(shotDir, Shots.distanceOf(pose));
        camera.lookAt(shotTarget);
        camera.setViewOffset(width, height, -pose.ox * width, -pose.oy * height, width, height);
        camera.updateMatrixWorld();
      }
      if (film.shot && moving) {
        // (the speed as the viewer sees it, the figure's own turn included)
        const seen = { az: pose.az - yaw, el: pose.el };
        if (!film.lastDir || now - film.lastAt > 200) { film.lastDir = seen; film.lastAt = now; }
        else if (now - film.lastAt > 70) { film.shot.peak = Math.max(film.shot.peak, Shots.angleBetween(film.lastDir, seen) / DEG / ((now - film.lastAt) / 1000)); film.lastDir = seen; film.lastAt = now; }
      } else film.lastDir = null;
      if (!settingOff() && now - film.countedAt > (film.close ? 650 : 1800) && (film.close || labels.some((entry) => shownFlagIds.has(entry.id) && onSkin(entry)))) countPicture(moving ? aheadCamera() : null);
      if (film.wasMoving && !moving) landed();
      film.wasMoving = moving;
      if (handedOver && !moving) film.flying = false;
      return !same;
    }
    // A shot stands: flags find points of their parts that this view sees.
    function landed() {
      film.landedAt = nowMs();
      if (film.shot && !film.shot.landed) film.shot.landed = Math.round(film.landedAt - createdAt);
      forgetAnchors();
      clearTimeout(restTimer);
      restTimer = setTimeout(onRest, 60);
      if (film.close) countPicture();
      invalidate(500);
    }

    // What a close shot is not about fades back a little; its subject never does.
    function easeVeil(now) {
      const dt = film.veilStep ? Math.min(100, now - film.veilStep) : 16;
      film.veilStep = now;
      const k = 1 - Math.exp(-dt / 260);
      film.veil += (film.veilTo - film.veil) * k;
      if (film.veilTo === 0 && film.veil < 0.004) { film.veil = 0; film.keeps.length = 0; }
      for (const keep of film.keeps) keep.w += (keep.to - keep.w) * k;
      film.keeps = film.keeps.filter((keep) => keep.to > 0 || keep.w > 0.01);
      if (Math.abs(film.veil - film.veilTo) > 0.004 || film.keeps.some((keep) => Math.abs(keep.to - keep.w) > 0.01)) invalidate(80);
    }
    function onShot(mesh, ids) {
      if (ids.has(mesh.userData.regionRef)) return true;
      const id = mesh.userData.partId;
      if (id == null) return false;
      if (ids.has(id)) return true;
      // (what hangs on a part, and what a group holds, goes with it)
      for (let cursor = parts.get(id)?.parent; cursor; cursor = cursor.parent) if (ids.has(cursor.id) && !cursor.meshes.length) return true;
      return false;
    }
    const keepOf = (mesh) => { let w = 0; for (const keep of film.keeps) if (keep.w > w && onShot(mesh, keep.ids)) w = keep.w; return highlightSet.size && w < 1 && onShot(mesh, highlightSet) ? Math.max(w, 0.7) : w; };
    function shotInk() {
      if (!film.on) return null;
      const soft = film.soft.some((v) => v > 0.002) ? film.soft : null;
      const page = !overlay ? "#1e1e20" : spec.backdrop === "dark" ? "#1c1d20" : "#ffffff";
      return { ...(film.veil > 0.004 ? { veil: film.veil, keep: keepOf, page } : {}), ...(soft && !anyPreview() ? { soft } : {}) };
    }
    // How far the figure runs out of the picture on each side: it ends in a
    // soft edge there (the picture has no frame of its own on her screen).
    function noteCrop(x0, y0, x1, y1) {
      if (!film.on) return;
      const over = [-x0 / width, -y0 / height, (x1 - width) / width, (y1 - height) / height];
      film.crop = Math.max(0, ...over);
      film.cropped = film.crop > (film.cropped ? 0.015 : 0.04);
      film.soft = over.map((v, i) => { const k = clamp((v + 0.01) / 0.1, 0, 1); return k * k * (3 - 2 * k) * (i % 2 ? 0.1 : 0.075); });
    }

    // ---- what the sentence is about
    // Points of these parts, the figure at its resting angle (a part that runs
    // back and forth: everywhere it goes; one on its way: where it goes to).
    function shotPoints(ids) {
      const turned = turntable.rotation.y; const back = Math.abs(turned - turnState.rest) > 1e-6;
      if (back) setYaw(turnState.rest);
      const arriving = [...parts.values()].filter((record) => record.appear !== 1).map((record) => [record, record.appear]);
      for (const [record] of arriving) record.appear = 1;
      const pose = timelineTween && timelineIndex >= 0 ? poseAt(timelineIndex) : null;
      const saved = pose ? [...parts.values()].map((record) => [record, record.offPos.clone(), record.offRot.clone()]) : [];
      const out = new Map([...ids].map((id) => [id, []]));
      const budget = Math.min(90, sampleBudget());
      const add = (record, list, running) => {
        const flow = flows.find((entry) => entry.record === record);
        if (flow?.curve) { for (let i = 0; i <= 14; i += 1) list.push(record.node.localToWorld(flow.curve.getPoint(i / 14).clone())); return; }
        if (record.meshes.length) {
          const samples = silhouetteSamples(record, sampleBudget());
          const step = Math.max(1, Math.floor(samples.length / budget));
          const at = steadyMatrix(record, new THREE.Matrix4());
          for (let i = 0; i < samples.length; i += step) {
            const point = samples[i].clone().applyMatrix4(at);
            if (record.cutPlane) { const d = record.cutPlane.distanceToPoint(point); if (d < 0) point.addScaledVector(record.cutPlane.normal, -d); }
            list.push(point);
          }
          if (running && movingPart(record)) { const box = envelopeBox(new Set([record.id])); if (!box.isEmpty()) for (let i = 0; i < 8; i += 1) list.push(new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z)); }
          return;
        }
        for (const child of record.children || []) if (child.visible || child.revealPending) add(child, list, running);
      };
      const all = (running) => { applyTransforms(); world.updateMatrixWorld(true); for (const [id, list] of out) { const record = recordOf(id); if (record) add(record, list, running); } };
      try {
        all(true);
        if (pose) { for (const [record] of saved) { const pos = pose.pos.get(record.id); if (pos) { record.offPos.copy(pos); record.offRot.copy(pose.rot.get(record.id)); } } all(false); }
      } finally {
        for (const [record, pos, rot] of saved) { record.offPos.copy(pos); record.offRot.copy(rot); }
        for (const [record, appear] of arriving) record.appear = appear;
        applyTransforms(); world.updateMatrixWorld(true);
        if (back) setYaw(turned);
      }
      return out;
    }
    function filmBody() {
      const points = modelPoints({ still: true, mainOnly: true });
      const box = points?.length ? new THREE.Box3().setFromPoints(points) : boxAtExplode(explodeTarget);
      const centre = box.getCenter(new THREE.Vector3());
      return { box, centre: centre.toArray(), size: Math.max(1e-6, box.getSize(new THREE.Vector3()).length()), radius: points?.length ? Math.sqrt(points.reduce((most, p) => Math.max(most, p.distanceToSquared(centre)), 0)) : box.getSize(new THREE.Vector3()).length() / 2 };
    }
    const BLADED = /fan|blade|propell|rotor|turbine|impell|sail/i;
    function shotSubject(id, points, body, said) {
      const record = recordOf(id);
      if (!record || !points.length) return null;
      const box = new THREE.Box3().setFromPoints(points);
      const size = box.getSize(new THREE.Vector3());
      const centre = box.getCenter(new THREE.Vector3());
      const flow = record.spec.shape === "flow";
      const dims = [size.x, size.y, size.z];
      const order = [0, 1, 2].sort((a, b) => dims[b] - dims[a]);
      const axisOf = (k) => [0, 1, 2].map((i) => (i === k ? 1 : 0));
      const turn = turnState.rest - turnState.yaw; // (axes read off the scene now, given at rest)
      const spinning = animations.find((entry) => entry.type === "spin" && entry.targets?.includes(record));
      let spin = null;
      if (spinning && Array.isArray(spinning.axis)) spin = new THREE.Vector3(...spinning.axis).normalize().transformDirection(record.node.matrixWorld).applyAxisAngle(Y_AXIS, turn).toArray();
      let flatPart = false;
      if (spin) { const along = extentAlong(points, spin); flatPart = along < Math.max(...dims) * 0.62; }
      // Which opening it lies in (its own solid's, a cut housing round it, the section).
      let cut = null;
      const middle = turnPoint(centre.clone(), turnState.yaw - turnState.rest);
      const planes = [...parts.values()].filter((other) => other.cutPlane && other.visible && !hiddenSet.has(other.id));
      for (const other of planes) {
        if (other !== (record.owner || record) && !drawnBox(other).expandByScalar(body.size * 0.01).containsPoint(middle)) continue;
        const depth = other.cutPlane.distanceToPoint(middle);
        if (other === record && !record.region) continue; // (the cut body itself)
        if (depth > -body.size * 0.02) cut = other.cutPlane.normal.clone().negate().applyAxisAngle(Y_AXIS, turn).toArray();
      }
      if (!cut && sectionOn && Math.abs(sectionPlane.distanceToPoint(middle)) < body.size * 0.3) cut = sectionPlane.normal.clone().negate().applyAxisAngle(Y_AXIS, turn).toArray();
      // (the way the figure stands open at all: a cut body is read from there too)
      const open = (record.cutPlane && record.visible ? record : planes[0])?.cutPlane || (sectionOn ? sectionPlane : null);
      const front = cut || (open ? open.normal.clone().negate().applyAxisAngle(Y_AXIS, turn).toArray() : null);
      return {
        id, said, flow, spin, flatPart, cut, front, travels: animations.some((entry) => entry.active && (entry.type === "orbit" || entry.type === "path") && entry.targets?.includes(record)), points: points.map((p) => p.toArray()), centre: centre.toArray(), ratio: size.length() / body.size,
        blades: BLADED.test(id) || BLADED.test(record.spec.label?.text || "") || record.spec.shape === "fan" || record.spec.shape === "propeller",
        long: dims[order[0]] > dims[order[1]] * 2.2 ? axisOf(order[0]) : null, cavity: Boolean(record.region?.cavity), pending: Boolean(record.revealPending || record.appear < 0.6 || (record.preview && record.landing)),
      };
    }
    const extentAlong = (points, axis) => { let lo = Infinity; let hi = -Infinity; for (const p of points) { const v = p.x * axis[0] + p.y * axis[1] + p.z * axis[2]; if (v < lo) lo = v; if (v > hi) hi = v; } return hi - lo; };
    const filmable = (id) => { const record = recordOf(id); return Boolean(record && !record.absent && (record.visible || record.revealPending) && !hiddenSet.has(baseId(id)) && (!record.preview || record.revealPending || record.landing) && (!isolateSet || inSet(isolateSet, id))); };
    // The parts this sentence is about: what she names, of what the lesson
    // points at; else what it points at; else what it builds or sets going.
    function subjectsOf(beat, body) {
      const said = new Map();
      if (beat.text && Pacer) {
        let times = []; try { times = Pacer.wordTimes(beat.line.text, beat.line.ms, beat.line.words || null); } catch { times = []; }
        const mine = times.cjk ? times : times.filter((word) => word.at >= beat.from - 1 && word.at < beat.to);
        const hear = (text) => { const keys = Pacer.keyWords(text); if (!keys.length) return null; const at = times.cjk ? Pacer.findWord(keys, times, beat.from - 1) : namedAt(keys, mine); return at == null || at >= beat.to ? null : at - beat.from; };
        for (const entry of labels) { if (entry.kind !== "callout" || said.has(entry.partId)) continue; const at = hear(entry.text); if (at != null) said.set(entry.partId, at); }
        // (the last word of a name says it when no other part shares it: "the
        // sprockets" are the cassette sprockets; for its flag, and for what moves)
        beat.also = new Set();
        const heads = labels.filter((entry) => entry.kind === "callout").map((entry) => [entry.partId, Pacer.keyWords(entry.text.replace(/\(.*?\)/g, "")).pop()]);
        for (const [id, head] of times.cjk ? [] : heads) if (head?.length >= 3 && !said.has(id) && heads.filter(([, other]) => other === head).length === 1 && Pacer.findWord([head], mine, beat.from - 1) != null) beat.also.add(id);
        // (of what the lesson points at, one word of its name will do: "the nozzle" is the exhaust nozzle)
        for (const id of highlightSet) {
          if (said.has(id)) continue;
          const own = recordOf(id)?.spec;
          const keys = Pacer.keyWords(own?.label?.text || own?.label || own?.name || String(id).split(".").pop().replace(/[_-]+/g, " "));
          const at = Pacer.findWord(keys, times.cjk ? times : mine, beat.from - 1);
          if (at != null && at < beat.to) said.set(id, at - beat.from);
        }
      }
      for (const id of said.keys()) (beat.also ||= new Set()).add(id);
      const since = beat.line ? beat.line.at - 500 : beat.at - 500;
      const lit = new Set(highlightStart >= since ? [...highlightSet] : []);
      const cued = film.cued.at >= since ? film.cued : { ids: new Set(), flows: new Set() };
      const named = [...said.keys()].filter(filmable);
      const pointed = [...new Set([...lit, ...cued.flows])].filter(filmable);
      const both = named.filter((id) => inSet(lit, id) || cued.flows.has(id) || [...lit].some((other) => baseId(id) === other));
      let ids = both.length ? both : named.length ? named : beat.index ? [] : pointed;
      if (!ids.length && !beat.index) ids = [...cued.ids].filter(filmable);
      // (the parts an authored shot is on count whether or not she names them)
      const on = beat.on?.length ? [...idsToSet(beat.on)].filter(filmable) : [];
      ids = [...new Set(on.length && !beat.named ? on : [...on, ...ids])].slice(0, 9);
      if (!ids.length) return [];
      const points = shotPoints(ids);
      return ids.map((id) => shotSubject(id, points.get(id) || [], body, said.has(id) ? said.get(id) : null)).filter(Boolean);
    }

    // What flows or moves in this sentence, when that is what it is about: the
    // way of the flow it names, or what its step moves with what that acts on.
    const PATHS = /\b(rays?|light|beam|current|electrons?|flow|stream|signal|waves?)\b/i;
    function castOf(beat, infos, body) {
      const since = beat.line ? beat.line.at - 500 : beat.at - 500;
      const cued = film.cued.at >= since ? film.cued : null;
      const about = infos.filter((info) => info.said != null).length ? infos.filter((info) => info.said != null) : infos;
      const out = new Set();
      for (const info of about) {
        const record = recordOf(info.id);
        if (info.flow) { if (info.ratio > 0.3) out.add(info.id); continue; }
        // (light drawn as a solid: what runs along it says where from and where to)
        if (info.ratio < 0.3 || !PATHS.test(`${String(info.id).replace(/[_.-]/g, " ")} ${record?.spec?.label?.text || record?.spec?.label || ""}`)) continue;
        out.add(info.id);
        const box = new THREE.Box3(); for (const p of info.points) box.expandByPoint(new THREE.Vector3(...p)); box.expandByScalar(body.size * 0.03);
        for (const flow of flows) if (flow.curve && filmable(flow.record.id) && pathPoints(flow).filter((p) => box.containsPoint(p)).length >= 5) out.add(flow.record.id);
        // (drawn in pieces, rays and raysFar: all of its way)
        for (const other of parts.values()) if (other.id !== info.id && other.id.startsWith(info.id) && !other.parent && other.meshes.length && filmable(other.id)) out.add(other.id);
      }
      // (with what it runs through, as far as the sentence speaks of that)
      if (out.size) for (const id of [...highlightSet, ...infos.map((info) => info.id), ...(beat.also || [])]) if (filmable(id)) out.add(id);
      if (cued?.moved?.size) {
        const moved = [...cued.moved].filter(([id, step]) => filmable(id) && (step.by > body.size * 0.035 || step.turn > 20)).map(([id]) => id);
        // (a later sentence of the line only if it still speaks of what moved)
        const rides = (id) => { for (let cursor = recordOf(baseId(id)); cursor; cursor = cursor.parent) if (moved.includes(cursor.id)) return true; return false; };
        if (moved.length && (!beat.index || about.some((info) => rides(info.id)))) {
          for (const id of moved) out.add(id);
          for (const id of new Set([...highlightSet, ...infos.map((info) => info.id), ...(beat.also || [])])) if (filmable(id)) out.add(id);
        }
      }
      if (!out.size) return null;
      const missing = [...out].filter((id) => !infos.some((info) => info.id === id));
      const points = missing.length ? shotPoints(missing) : new Map();
      const more = missing.map((id) => shotSubject(id, points.get(id) || [], body, null)).filter(Boolean);
      // (a part as big as the figure is only where it happens)
      const all = [...infos, ...more].filter((info) => out.has(info.id) && (info.flow || cued?.moved?.has(info.id) || info.ratio < (beat.also?.has(info.id) ? 0.72 : 0.6) || PATHS.test(info.id.replace(/(?<=[a-z])(?=[A-Z])|[_.-]/g, " "))));
      if (!all.length || (all.length === 1 && !all[0].flow && infos.some((info) => info === all[0]) && all[0].ratio < 0.3)) return null;
      infos.push(...more);
      const ids = all.map((info) => info.id);
      const core = all.filter((info) => info.ratio < 0.55 && (cued?.moved?.has(info.id) || info.said != null));
      ids.core = core.some((info) => cued?.moved?.has(info.id)) ? core.map((info) => info.id) : [];
      return ids;
    }
    // A flow's way, the figure at its resting angle.
    const pathPoints = (flow) => Array.from({ length: 15 }, (_, i) => turnPoint(flow.record.node.localToWorld(flow.curve.getPoint(i / 14).clone()), turnState.rest - turnState.yaw));
    // The parts a flow of this sentence passes through: they are named with it.
    function passedBy(ids) {
      const out = new Set();
      for (const flow of flows) {
        if (!flow.curve || !(ids.has(flow.record.id) || film.cued.flows.has(flow.record.id))) continue;
        const way = Array.from({ length: 15 }, (_, i) => flow.record.node.localToWorld(flow.curve.getPoint(i / 14).clone()));
        for (const entry of labels) {
          if (entry.kind !== "callout" || out.has(entry.partId) || !labelEligible(entry)) continue;
          const box = drawnBox(recordOf(entry.partId)); if (box.isEmpty()) continue;
          if (way.filter((p) => box.containsPoint(p)).length >= 2) out.add(entry.partId);
        }
      }
      return out;
    }

    // ---- the shot
    // Room in the frame that flags leave, and where its middle lies.
    function shotRoom() {
      const insets = overlayInsets();
      const row = labelsOn ? FLAG_H + 18 : 8;
      const top = insets.top + row; const bottom = insets.bottom + row + Math.max(0, controlsHeight() - 12);
      return { free: { w: overlay ? 0.88 : 0.92, h: clamp((height - top - bottom) / height, 0.4, 0.95) }, oy: (top - bottom) / 2 / height };
    }
    // What each angle would show, drawn small by the pen's own pass (ink.js).
    async function scoutShots(list, ids) {
      const pen = ensureInk();
      if (!pen?.scout || !list.length) return list;
      const wanted = new Set(ids);
      const cams = list.map((pose) => {
        const cam = new THREE.PerspectiveCamera(pose.lens, width / height, 0.01, 1000);
        const d = Shots.distanceOf(pose);
        cam.near = Math.max(d * 0.01, d - contentRadius * 4); cam.far = d + contentRadius * 6;
        const target = new THREE.Vector3(pose.x, pose.y, pose.z);
        cam.position.copy(target).addScaledVector(poseDirection(pose), d);
        cam.lookAt(target); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
        return cam;
      });
      const began = nowMs();
      try {
        const see = await pen.scout(scene, cams, {
          // (the figure at its resting angle, as the poses are given)
          staged: (draw) => {
            const started = nowMs();
            const turned = turntable.rotation.y; const back = Math.abs(turned - turnState.rest) > 1e-6;
            const eye = hatchShared.eye.value.clone();
            if (back) setYaw(turnState.rest);
            try { draw(); } finally { hatchShared.eye.value.copy(eye); if (back) setYaw(turned); }
            film.scoutMs = Math.max(film.scoutMs, nowMs() - started);
          },
          onView: (cam) => hatchShared.eye.value.setFromMatrixPosition(cam.matrixWorld),
          code: (mesh) => {
            const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
            if (!mat || mat.visible === false || mat.colorWrite === false || !mesh.userData.partId) return 0;
            if (onShot(mesh, wanted)) return mesh.userData.noFit && !mesh.isInstancedMesh ? 0 : 2;
            if (mesh.userData.noFit && !mesh.userData.isCap) return 0;
            if (mat.wireframe || (mat.transparent && (mat.opacity ?? 1) < 0.6) || parts.get(mesh.userData.partId)?.preview) return 0;
            return 1;
          },
        });
        if (see.length && see.some((view) => view.area > 0)) list = list.map((pose, i) => ({ ...pose, ...see[i] }));
      } catch (error) { report(`camera scout: ${error?.message || error}`); }
      film.scoutWait = Math.max(film.scoutWait || 0, nowMs() - began);
      return list;
    }
    // The whole figure from another side.
    function wholeShot(kind) {
      const wide = film.whole; if (!wide) return null;
      const shape = Shots.KINDS[kind] || Shots.KINDS.hero;
      const body = filmBody();
      const cut = [...parts.values()].find((record) => record.cutPlane && record.visible);
      const open = cut ? Shots.anglesOf(cut.cutPlane.normal.clone().negate().applyAxisAngle(Y_AXIS, turnState.rest - turnState.yaw).toArray()).az : null;
      // (toward the cut's own front when there is one; else on past where it stands)
      const step = kind === "plan" ? 0 : (open != null && Math.sin(open - wide.az) < -0.05 ? -32 : 32) * DEG;
      const dir = new THREE.Vector3(...Shots.direction(wide.az + step, shape.tilt != null ? shape.tilt * DEG : wide.el));
      const res = computeReserve(dir);
      const { center, distance } = fitDistance(body.box, dir, res, modelPoints(), shape.lens);
      return { ...poseFrom(center, dir, distance, res, shape.lens), swing: 0.6 };
    }
    // What the figure turns by as a shot takes some of its swing away (or gives it back).
    const turnGiven = (from, to) => (from.swing > 0.05 ? (turnState.yaw - turnState.rest) * (to.swing / from.swing - 1) : 0);
    // A shot of this kind on these parts: its pose, its path, its time.
    async function planShot(choice, infos, body) {
      const kind = choice.kind;
      const now = nowMs();
      const from = film.rig.at(now);
      if (Shots.KINDS[kind].whole || choice.whole) {
        const remake = kind === "hero" || choice.whole ? () => wholeShot(kind) : null;
        const pose = remake ? remake() : film.whole;
        return pose && { kind, ids: [], pose, remake, close: false, ...Shots.moveOf(from, pose, { wide: film.whole.h, spin: turnGiven(from, pose) }) };
      }
      // (in the order she says them: a travel goes that way)
      const mine = choice.ids.map((id) => infos.find((info) => info.id === id)).filter(Boolean);
      if (!mine.length) return null;
      const room = shotRoom();
      const one = mine[0];
      // (what goes round or along a way by itself is framed as it is now, and gone along with)
      const live = kind === "follow" && mine.length === 1 && !one.flow && !calmMotion ? liveCentre(one.id) : null;
      const points = live ? live.points() : mine.flatMap((info) => info.points);
      // (a flow this sentence sets going comes along when that costs the picture little)
      const along = [];
      if (!live && !choice.asked && kind !== "travel") for (const id of film.cued.started || []) {
        const flow = flows.find((entry) => entry.record.id === id); if (!flow?.curve || !filmable(id) || mine.some((info) => info.id === id)) continue;
        const way = pathPoints(flow).map((p) => p.toArray()); const lens = { wide: film.whole, free: room.free, aspect: width / height };
        const zoom = Shots.groupZoom(points, lens); const both = Shots.groupZoom([...points, ...way], lens);
        if (both >= 1.3 && Math.min(zoom, Shots.KINDS[kind].zoom || 2.4) / both < 1.3) { points.push(...way); along.push(...way); }
      }
      const ctx = {
        wide: film.whole, prev: film.rig.goal(), centre: body.centre, radius: body.radius, aspect: width / height, free: room.free, oy: room.oy, points, way: along, many: mine.length > 1, group: Boolean(choice.group), held: film.held, used: film.used.slice(-4), flat: film.flat,
        subject: { spin: mine.length === 1 ? one.spin : null, blades: one.blades, cut: mine.find((info) => info.cut)?.cut || null, front: one.front, long: mine.length === 1 ? one.long : null },
      };
      // Along a line: the flow's own path, or from part to part in the order she names them.
      let rail = null;
      if (choice.group) rail = null; // (all of it at once)
      else if (kind === "follow" && one.flow) rail = one.points;
      else if (kind === "travel" || kind === "follow") rail = mine.map((info) => info.centre);
      if (rail && rail.length > 1 && !calmMotion) {
        const span = Shots.anglesOf([0, 1, 2].map((k) => rail[rail.length - 1][k] - rail[0][k]));
        ctx.rail = Shots.smoothed(rail);
        // (where on the way each part lies, and when she says it)
        const whole = Shots.lengthOf(rail);
        if (kind === "travel" && whole > 0) ctx.stops = mine.map((info, i) => ({ k: Shots.lengthOf(rail.slice(0, i + 1)) / whole, said: info.said }));
        ctx.girth = one.flow ? 0 : Math.max(...mine.map((info) => { const e = Shots.extentOf(info.points, Shots.direction(film.whole.az, film.whole.el)); return Math.max(e.h, e.w * 0.6); }));
        ctx.subject = { ...ctx.subject, spin: null, long: Shots.direction(span.az, span.el) };
      }
      let list = Shots.candidates(kind, ctx).slice(0, ctx.rail ? 6 : 10);
      if (ctx.rail) {
        // (tried out near both ends of its way, not only halfway)
        const ends = list.flatMap((pose) => [0.12, 0.88].map((k) => { const [x, y, z] = Shots.along(railOf(ctx, pose), k); return { ...pose, x, y, z }; }));
        const seen = await scoutShots(ends, choice.ids);
        list = list.map((pose, i) => { const two = [seen[i * 2], seen[i * 2 + 1]]; return two.every((view) => view.seen != null) ? { ...pose, seen: (two[0].seen + two[1].seen) / 2, area: (two[0].area + two[1].area) / 2, body: Math.min(two[0].body, two[1].body), edge: false } : pose; });
      } else list = await scoutShots(list, choice.ids);
      if (!directing()) return null;
      const best = Shots.choose(list);
      if (!best) return null;
      // (hardly closer than the whole: a picture that only cuts the figure off)
      if (!choice.asked && film.whole.h / best.h < (choice.group || kind === "medium" ? 1.16 : 1.28)) return film.close ? { kind: "pull", ids: [], pose: film.whole, remake: null, close: false, ...Shots.moveOf(from, film.whole, { wide: film.whole.h, spin: turnGiven(from, film.whole) }) } : { small: true };
      const move = Shots.moveOf(from, best, { wide: film.whole.h, spin: turnGiven(from, best) });
      return { kind, ids: choice.ids, pose: best, ctx, close: true, pending: mine.some((info) => info.pending), rail: ctx.rail || null, live, ...move };
    }
    // The pose over time from the moment the camera sets off (a rail, a look
    // round); a shot that stands is one pose.
    // Where a part is at this moment, the figure turned back to its resting angle.
    function liveCentre(id) {
      const record = recordOf(id); if (!record) return null;
      const own = ownBox(record); if (own.isEmpty()) return null;
      const middle = own.getCenter(new THREE.Vector3());
      const back = (point) => turnPoint(record.node.localToWorld(point), turnState.rest - turnState.yaw);
      return {
        at: () => back(middle.clone()),
        points: () => Array.from({ length: 8 }, (_, i) => back(new THREE.Vector3(i & 1 ? own.max.x : own.min.x, i & 2 ? own.max.y : own.min.y, i & 4 ? own.max.z : own.min.z)).toArray()),
      };
    }
    // (its ends stand inside the frame, not in the middle of it, and whole:
    // clear of the edge by their own size and the room the flags take)
    function railOf(ctx, pose) {
      const across = Shots.extentOf(ctx.rail, Shots.direction(pose.az, pose.el));
      const lies = across.w > across.h;
      const spare = Math.max(0, (lies ? pose.h * ctx.aspect * ctx.free.w : pose.h * ctx.free.h) / 2 - (ctx.girth || 0) / 2);
      return Shots.trimmed(ctx.rail, Math.min(Math.max(across.w * 0.3, across.h * 0.3), lies ? pose.h * ctx.aspect * 0.27 : pose.h * 0.27, spare));
    }
    function pathOf(plan, left) {
      const { pose } = plan;
      if (calmMotion) return { goal: pose, live: 0 };
      if (plan.rail) {
        const rail = railOf(plan.ctx, pose);
        const way = Shots.lengthOf(rail) / pose.h;
        const wait = plan.ms * 0.55;
        const stops = plan.ctx.stops;
        if (stops?.length > 1 && stops.every((stop, i) => stop.said != null && (!i || stop.said > stops[i - 1].said))) {
          // From part to part as she says them: it stands on each meanwhile.
          const cut = (1 - way / Math.max(1e-6, Shots.lengthOf(plan.ctx.rail) / pose.h)) / 2;
          const at = (k) => clamp((k - cut) / Math.max(1e-6, 1 - 2 * cut), 0, 1);
          const gone = nowMs() - (film.beat?.at ?? nowMs());
          let last = null;
          const path = Shots.paced(stops.map((stop) => { const k = at(stop.k); const far = last == null ? 0 : Math.abs(k - last) * way; last = k; return { k, at: Math.max(plan.ms, stop.said - gone), ms: clamp((far / 0.5) * 1000, 900, 3200) }; }));
          return { goal: (t) => { const p = Shots.along(rail, path.at(t)); return { ...pose, x: p[0], y: p[1], z: p[2] }; }, live: Math.max(plan.ms, path.ends) };
        }
        const ms = clamp(left - wait - 500, Math.max(1600, (way / 0.55) * 1000), Math.max(6500, (way / 0.4) * 1000));
        return { goal: (t) => { const p = Shots.along(rail, Shots.glide((t - wait) / ms)); return { ...pose, x: p[0], y: p[1], z: p[2] }; }, live: wait + ms };
      }
      if (plan.live) return { goal: (t) => { const p = plan.live.at(); return { ...pose, x: p.x, y: p.y, z: p.z }; }, live: Math.max(plan.ms, left - 300) };
      if (plan.kind === "arc") {
        const ms = clamp(left - plan.ms * 0.5 - 300, 2600, 5200);
        const sweep = Math.min(30, (ms / 1000) * 8) * DEG;
        const from = film.rig.at(nowMs());
        // (round toward the front of a cut, so the look ends into it, not behind it)
        const cut = plan.ctx?.subject.cut || plan.ctx?.subject.front;
        const side = Math.sin((cut ? Shots.anglesOf(cut).az : pose.az) - (cut ? pose.az : from.az)) >= 0 ? 1 : -1;
        // (it sets in at the far end of its sweep: time for that way too)
        const first = { ...pose, az: pose.az - side * sweep * 0.5 };
        plan.ms = Math.max(plan.ms, Shots.moveOf(from, first, { wide: film.whole.h, spin: turnGiven(from, first) }).ms);
        const wait = plan.ms * 0.5;
        return { goal: (t) => ({ ...pose, az: pose.az + side * sweep * (Shots.glide((t - wait) / ms) - 0.5) }), live: wait + ms };
      }
      return { goal: pose, live: 0 };
    }
    function launch(plan, beat, { cut = false } = {}) {
      film.next = 0;
      if (!directing() || !film.rig || interacting) return;
      if (!film.flying) takeRig();
      const now = nowMs();
      if (!plan.close && !plan.remake) plan.pose = film.whole;
      const { goal, live } = pathOf(plan, beat ? beat.at + beat.ms - now : 4000);
      if (cut) film.rig.cut(typeof goal === "function" ? goal(1e6) : goal, now);
      else if (calmMotion) { crossfade(); film.rig.cut(goal, now); }
      else film.rig.go(goal, { now, ms: plan.ms, open: plan.open });
      film.liveUntil = cut || !live ? 0 : now + live;
      film.kind = plan.kind; film.ids = plan.ids; film.close = plan.close; film.ctx = plan.ctx || null; film.remake = plan.remake || null;
      film.company = plan.company || new Set(plan.ids); film.named = plan.named || new Set(); film.trail.clear(); film.gone.clear(); film.spotsAt = 0;
      film.freeAt = now + Math.max(cut ? 0 : plan.ms, live) + (live ? 1200 : 2500); // (each picture stands long enough to be looked at)
       film.landedAt = now + (cut ? 0 : plan.ms);
      if (plan.close) film.used.push({ az: plan.pose.az, el: plan.pose.el });
      { const end = film.rig.goal(now + 1e7); film.held.push({ az: end.az, el: end.el, h: end.h }); if (film.held.length > 12) film.held.shift(); }
      film.history.push(plan.kind);
      if (beat) beat.shot = true;
      // Its subject stands out a little: the rest fades back toward the page.
      film.veilTo = !plan.close || film.flat ? 0 : plan.rail ? 0.08 : plan.kind === "inside" ? 0.14 : 0.2;
      if (plan.close) { for (const keep of film.keeps) keep.to = 0; film.keeps.push({ ids: new Set(plan.ids), w: film.veil > 0.02 ? 0 : 1, to: 1 }); }
      const id = beat && !beat.known && timeline[timelineIndex]?.id; if (id) film.steps.set(id, { kind: plan.kind, ids: plan.ids, whole: Boolean(plan.remake) && plan.kind !== "hero" });
      film.shot = { at: Math.round(now - createdAt), kind: plan.kind, on: plan.ids.slice(0, 5), why: plan.why || "", ms: cut || calmMotion ? 0 : plan.ms, turn: Math.round(plan.turn), zoom: Math.round((film.whole.h / plan.pose.h) * 100) / 100, lens: Math.round(plan.pose.lens), seen: plan.pose.seen ?? null, share: plan.close && !plan.rail ? shareOf(plan) : null, peak: 0 };
      if (film.log.length < 80) film.log.push(film.shot);
      // (a wheel hidden in its cage stays without a flag until the new picture shows it)
      for (const entry of labels) entry.unseen = !plan.close && entry.unseen && onSkin(entry) ? 1 : 0;
      if (plan.close || labels.some((entry) => entry.kind === "callout" && onSkin(entry))) { film.counting = false; countPicture(cut || calmMotion ? null : aheadCamera()); }
      // The parts she is on keep their flags in the new picture.
      if (plan.ids.length) heatLabels(new Set(plan.ids), now + 1);
      bumpFlags();
      invalidate(plan.ms + 300);
    }
    const shareOf = (plan) => { const e = Shots.extentOf(plan.ctx.points, Shots.direction(plan.pose.az, plan.pose.el)); return Math.round(Math.max(e.h / plan.pose.h, e.w / (plan.pose.h * plan.ctx.aspect)) * 100) / 100; };
    function bumpFlags() { clearTimeout(restTimer); restTimer = setTimeout(onRest, 180); }

    // ---- when
    // One sentence (or a step reached without her voice): choose, and set off in time.
    async function directBeat(beat, { cut = false } = {}) {
      if (!directing() || destroyed || !booted || !film.whole) return;
      if (interacting) return;
      clearTimeout(film.next); film.next = 0;
      film.beat = beat;
      if (beat.line && film.heldLine === beat.line.at && !beat.index) return; // (the lesson set the view itself)
      if (explodeTarget > 0.05) return;
      const now = nowMs();
      const body = filmBody();
      const asked = film.asked && film.asked.at >= (beat.line ? beat.line.at - 500 : beat.at - 500) ? film.asked : null;
      beat.on = asked && !asked.used ? asked.on : null; beat.named = Boolean(asked?.shot);
      const infos = subjectsOf(beat, body);
      const own = infos.slice();
      film.recap = Boolean(beat.home); // (the closing picture names everything, as after her last word)
      const cast = beat.home || asked?.shot ? null : castOf(beat, infos, body);
      const room = shotRoom();
      const zoomOf = (ids) => Shots.groupZoom(infos.filter((info) => ids.includes(info.id)).flatMap((info) => info.points), { wide: film.whole, free: room.free, aspect: width / height });
      // What this sentence is about, for its flags: what she names or points at in it.
      const since = beat.line ? beat.line.at - 500 : beat.at - 500;
      film.passing = passedBy(new Set(own.map((info) => info.id)));
      const company = new Set([...own.map((info) => info.id), ...(cast || []), ...(beat.also || []), ...(highlightStart >= since ? highlightSet : []), ...(film.cued.at >= since ? film.cued.ids : [])]);
      const boxOf = (ids) => { const box = new THREE.Box3(); for (const info of infos) if (ids.includes(info.id)) for (const p of info.points) box.expandByPoint(new THREE.Vector3(...p)); return box; };
      const choice = beat.known || Shots.decide({ first: beat.first, home: beat.home, last: beat.last, cast, core: cast?.core, zoomOf, ms: beat.at + beat.ms - now, shot: asked && !asked.used ? asked.shot : null, on: beat.on ? [...idsToSet(beat.on)] : null, subjects: own, groupRatio: (ids) => boxOf(ids).getSize(new THREE.Vector3()).length() / body.size }, {
        parts: [...parts.values()].filter((record) => record.visible && record.meshes.length && !hiddenSet.has(record.id)).length + (solidView?.regions.size || 0), kind: film.kind, age: now - film.landedAt,
        ids: film.kind === "travel" ? film.ids.slice(-1) : film.ids, // (a travel has left the parts it began with)
        history: film.history, flat: film.flat, run: Shots.runOf(film.held),
      });
      // (the picture stands for another sentence: held once more)
      const again = () => { if (beat.line && beat.ms >= 2500 && !beat.stood && !shotMoving(now)) { beat.stood = true; film.held.push(film.held[film.held.length - 1] || { ...film.rig.goal(now + 1e7) }); } };
      const pass = (why) => { again(); if (company.size) { film.company = company; film.named = beat.also || new Set(); } if (film.log.length < 80 && film.log[film.log.length - 1]?.why !== why) film.log.push({ at: Math.round(now - createdAt), kind: "stay", on: choice.ids.slice(0, 5), why }); };
      if (choice.kind === "stay") { pass(choice.why); return; }
      const turn = (film.turn = (film.turn || 0) + 1);
      { const missing = choice.ids.filter((id) => !infos.some((info) => info.id === id) && filmable(id)); if (missing.length) { const points = shotPoints(missing); infos.push(...missing.map((id) => shotSubject(id, points.get(id) || [], body, null)).filter(Boolean)); } }
      let plan = await planShot(choice, infos, body);
      // (no closer picture of it, and the whole has been seen like this twice: its other side)
      if (plan?.small && !film.close && Shots.runOf(film.held) > 1 && beat.ms >= 3400 && !beat.last && !film.flat && !film.remake) { Object.assign(choice, { kind: "arc", whole: true, why: "seen twice from here: the whole from its other side" }); plan = await planShot(choice, infos, body); }
      if (turn !== film.turn || destroyed || !directing()) return; // (something newer is being planned)
      if (!plan) { pass("nothing to frame"); return; }
      if (plan.small) { pass("it fills the whole picture already"); return; }
      plan.why = choice.why; plan.company = company; plan.named = beat.also || new Set();
      if (plan.close && !choice.asked && plan.pose.seen != null && plan.pose.seen < 0.12 && !plan.pending) { pass(`${choice.kind}: hidden from every side`); return; }
      if (!Shots.differs(film.rig.goal(), plan.pose) && !plan.rail && plan.kind !== "arc" && plan.close) { pass(`${choice.kind}: the same picture`); return; }
      if (asked) asked.used = true;
      if (cut) { launch(plan, null, { cut: true }); return; }
      const heard = infos.filter((info) => choice.ids.includes(info.id) && info.said != null).map((info) => info.said);
      const ready = nowMs();
      const at = beat.home ? Math.max(ready - beat.at, Math.min(film.freeAt - beat.at, beat.ms * 0.3), 60) : Shots.startAt({ said: heard.length && !choice.group ? Math.min(...heard) : null, lineMs: beat.ms, moveMs: plan.ms, elapsed: ready - beat.at, freeAt: film.freeAt - beat.at });
      if (at == null) { pass(`${choice.kind}: no time left for it`); return; }
      film.next = setTimeout(async () => {
        film.next = 0;
        // (parts that were still on their way are looked at again now that they stand)
        const fresh = plan.pending ? await planShot(choice, subjectsOf(beat, body), body) : null;
        if (turn === film.turn && !fresh?.small) launch(fresh ? { ...fresh, why: choice.why, company, named: plan.named } : plan, beat);
      }, Math.max(0, beat.at + at - ready));
    }
    // Her line starts (or its word times came in): its sentences, one by one.
    function filmLine(again = false) {
      if (!film.on || !narr) return;
      for (const timer of film.queue) clearTimeout(timer);
      film.queue.clear();
      const line = narr;
      let times = []; try { times = Pacer ? Pacer.wordTimes(line.text, line.ms, line.words || null) : []; } catch { times = []; }
      const list = Shots.sentences(line.text, times, line.ms);
      if (!list.length) list.push({ from: 0, to: line.ms, text: "" });
      // (the last thing she says ends on the whole figure, with time to look at it)
      if (line.last) list.splice(0, list.length, ...Shots.closing(list, line.ms));
      // (the line it opens with; a figure that took a whole line to be made has been seen by the next)
      const first = film.count <= 1 && (!booted || line.at < bootedAt + 4000);
      const now = nowMs();
      list.forEach((piece, index) => {
        const beat = { line, index, at: line.at + piece.from, from: piece.from, to: piece.to, ms: piece.to - piece.from, text: piece.text, first: first && index === 0, home: Boolean(piece.home), last: Boolean(piece.last) };
        if (again && film.beat?.line === line && index <= film.beat.index) { if (index === film.beat.index) Object.assign(film.beat, { at: beat.at, from: beat.from, to: beat.to, ms: beat.ms }); return; }
        if (beat.at + beat.ms < now + 400) return;
        // (looked at a little before it is said, so the move can lead the word;
        // the first one once the cues sent with the line are in)
        const wait = Math.max(index ? 0 : 90, beat.at - (index ? 800 : 0) - now);
        const timer = setTimeout(() => { film.queue.delete(timer); directBeat(beat); }, wait);
        film.queue.add(timer);
      });
    }
    // A cue came in: with her voice it may change what this sentence is about
    // (as long as its move has not begun). Without it only a jump moves the
    // camera (the scrubber, a step played again): that step's own shot. What is
    // built between two lines does not.
    function filmCue(jump = false) {
      if (!film.on || !booted) return;
      const id = timeline[timelineIndex]?.id ?? "";
      const again = film.step !== id && film.visited.has(id);
      film.step = id; film.visited.add(id);
      if (handedOver) return;
      film.jump = film.jump || jump || again;
      clearTimeout(film.wish);
      film.wish = setTimeout(() => {
        const now = nowMs(); const jumped = film.jump; film.jump = false;
        const line = narr && now < narr.at + narr.ms - 300 ? narr : null;
        if (line) { if (film.beat?.line === line && !film.beat.shot && now < film.beat.at + film.beat.ms) directBeat(film.beat); return; }
        // (a figure being put up, all its steps at once, opens whole: nobody has seen it yet)
        if (jumped || (now > burstUntil + 400 && film.asked?.at > now - 400)) landStep(now);
      }, 70);
    }
    // A step reached with nobody talking (the scrubber, a replay): the shot it had, else the one it asks for itself.
    function landStep(now = nowMs()) {
      if (!directing()) return;
      let known = null;
      for (let i = timelineIndex; i >= 0 && !known; i -= 1) known = film.steps.get(timeline[i]?.id) || null;
      const quick = now < burstUntil + 400;
      if (known && film.asked?.at < now - 400) film.asked = null;
      const beat = { line: null, index: 0, at: now, from: 0, to: 5000, ms: 5000, text: "", first: false };
      const asked = film.asked && film.asked.at >= now - 500;
      if (known && !asked) { beat.known = { ...known, why: "back at this step" }; if (known.ids.length) beat.on = known.ids; film.asked = known.ids.length ? { shot: null, on: known.ids, at: now, used: false } : null; }
      else if (!asked && !(highlightStart >= now - 500 && highlightSet.size) && timelineIndex < 0) beat.known = { kind: "pull", ids: [], why: "the start: the whole figure" };
      film.freeAt = 0;
      directBeat(beat, { cut: quick });
    }
    // What a step says about the camera itself.
    function noteShot(state) {
      if (!film.on || !state) return;
      const now = nowMs();
      if (state.shot || state.on?.length) film.asked = { shot: state.shot || null, on: (Array.isArray(state.on) ? state.on : state.on ? [state.on] : []).map(String), at: now, used: false };
    }
    // She has finished and nothing followed: back to the whole figure.
    function closeWide() {
      if (!directing() || !(film.close || film.remake) || !film.whole || film.next) return;
      const pose = film.whole;
      launch({ kind: "pull", ids: [], pose, remake: null, close: false, why: "the end of what she says: the whole figure", ...Shots.moveOf(film.rig.at(nowMs()), pose, { wide: pose.h, spin: turnGiven(film.rig.at(nowMs()), pose) }) }, null);
    }
    // The figure changed under a standing shot (a corrected part, a link that
    // sets the piston going): the same picture opens as far as its subject now
    // needs. It never closes in for that.
    function restageSoon() {
      if (!film.on) return;
      buildChain.then(() => { clearTimeout(film.restage); film.restage = setTimeout(restage, 500); }).catch(() => {});
    }
    function restage() {
      if (destroyed || !directing() || !film.close || !film.ctx || film.ctx.rail || !film.rig || calmMotion) return;
      const now = nowMs();
      if (shotMoving(now) || tweens.size) { film.restage = setTimeout(restage, 400); return; }
      const points = [...[...shotPoints(film.ids).values()].flat().map((p) => p.toArray()), ...(film.ctx.way || [])];
      if (points.length < 2) return;
      const room = shotRoom(); const goal = film.rig.goal(now + 1e7);
      const pose = Shots.framed(film.kind, { ...film.ctx, points, wide: film.whole, aspect: width / height, free: room.free, oy: room.oy, az: goal.az, el: goal.el });
      if (!pose || !(pose.h > goal.h * 1.06 || (pose.h > goal.h * 0.97 && Math.hypot(pose.x - goal.x, pose.y - goal.y, pose.z - goal.z) > goal.h * 0.1))) return;
      film.ctx.points = points;
      film.rig.go(pose, { now, ms: Math.max(900, Shots.moveOf(film.rig.at(now), pose, { wide: film.whole.h }).ms) });
      film.landedAt = now;
      invalidate(1600);
    }
    // A new size: the same shot in the new frame.
    function reframeShot() {
      const kept = film.close && directing() ? { kind: film.kind, ids: film.ids, ctx: film.ctx, veilTo: film.veilTo, pose: film.rig.goal() } : null;
      fit({ asked: true });
      if (!kept?.ctx || !film.rig) return;
      const room = shotRoom();
      const pose = Shots.framed(kept.kind, { ...kept.ctx, wide: film.whole, aspect: width / height, free: room.free, oy: room.oy, az: kept.pose.az, el: kept.pose.el });
      if (pose) { Object.assign(film, { kind: kept.kind, ids: kept.ids, ctx: kept.ctx, veilTo: kept.veilTo, close: true, liveUntil: 0 }); film.rig.cut(kept.ctx.rail ? { ...pose, x: kept.pose.x, y: kept.pose.y, z: kept.pose.z } : pose, nowMs()); }
    }

    let lastShadowBox = null;
    let contactShown = false;
    function placeShadow(box) {
      lastShadowBox = box.clone();
      const show = spec.shadow != null ? spec.shadow : ![...parts.values()].every((record) => SCIENCE_SHAPES.has(record.spec.shape));
      if (contact) { contactShown = show && !box.isEmpty(); contact.plane.visible = contactShown; shadow.visible = false; return; }
      shadow.visible = show && !box.isEmpty();
      if (ground) ground.visible = shadow.visible;
      if (!shadow.visible) return;
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const floor = box.min.y - size.y * 0.004;
      shadow.position.set(center.x, floor, center.z);
      // A soft contact shadow just past the footprint (a floating figure's
      // stage edge must never cut it).
      shadow.scale.set(Math.max(size.x, size.y * 0.3) * 1.3 + size.length() * 0.02, Math.max(size.z, size.y * 0.3) * 1.3 + size.length() * 0.02, 1);
      shadow.material.opacity = shadowsOn ? (overlay ? 0.36 : 0.42) : 0.85;
      if (!shadowsOn) return;
      const radius = Math.max(1e-3, size.length() / 2);
      ground.position.set(center.x, floor, center.z);
      ground.scale.set(radius * 8, radius * 8, 1);
      key.target.position.copy(center);
      key.target.updateMatrixWorld();
      key.position.copy(center).addScaledVector(keyDirNow, radius * 3.2);
      shadowLight.target.position.copy(center);
      shadowLight.target.updateMatrixWorld();
      shadowLight.position.copy(center).addScaledVector(SHADOW_DIR, radius * 3.2);
      const cam = shadowLight.shadow.camera;
      cam.left = -radius * 1.2; cam.right = radius * 1.2; cam.top = radius * 1.2; cam.bottom = -radius * 1.2;
      cam.near = radius * 0.4; cam.far = radius * 7;
      cam.updateProjectionMatrix();
      shadowLight.shadow.normalBias = radius * 0.006;
    }

    // ------------------------------------------------------------ labels
    let labelEls = new Map();
    let svgEls = new Map();
    let measured = new Map();
    // Callouts need room on both sides; a narrow view numbers the parts and
    // lists them underneath instead, so the model stays big.
    // Flags (paper labels in rows above and below the figure) are the
    // default; "columns" keeps the older side columns of tags.
    function labelMode() {
      const raw = spec.labels || "callouts";
      if (raw === "callouts" || raw === "all" || raw === "flags") return width < 300 ? "legend" : "flags";
      const mode = raw === "columns" ? "callouts" : raw;
      if (mode !== "callouts") return mode;
      if (width < 520) return "legend";
      const shown = labels.filter((entry) => entry.kind === "callout" && labelAllowed(entry));
      if (!shown.length) return mode;
      const widest = Math.max(...shown.map(measureLabel));
      const gutter = Math.min(width * 0.3, widest + 44);
      return width - gutter * 2 < Math.max(300, width * 0.46) ? "legend" : mode;
    }

    // The parts a step is about (and what rides on them) get the tags.
    function noteRecent(list) {
      if (!recentOn && !narrated) return;
      const ids = new Set();
      const add = (record) => { if (!record || ids.has(record.id)) return; ids.add(record.id); for (const child of record.children) add(child); };
      for (const id of list || []) { const region = solidView?.regions.get(id); if (region) ids.add(region.id); else add(parts.get(String(id).split(".")[0])); }
      if (!ids.size) return;
      heatLabels(ids);
      recentLabels = ids;
      measured = new Map();
    }
    function stepParts(step) {
      if (!step) return [];
      const list = [...(step.built || []), ...["show", "assemble", "apart", "focus", "highlight"].flatMap((key) => (Array.isArray(step[key]) ? step[key] : [])), ...Object.keys(step.move || {}), ...Object.keys(step.turn || {}), ...Object.keys(step.set || {})];
      return list;
    }

    function labelAllowed(entry) {
      if (!labelShowable(entry)) return false;
      // One flag per name: a second part with the same label (a copy, a
      // figure joined later) leaves the name with the first one shown.
      if (entry.kind === "callout") {
        const key = entry.text.trim().toLowerCase();
        for (const other of labels) {
          if (other === entry) break;
          if (other.kind === "callout" && other.text.trim().toLowerCase() === key && labelShowable(other)) return false;
        }
      }
      return true;
    }

    function labelShowable(entry) {
      if (!labelEligible(entry)) return false;
      if (entry.kind !== "callout") return true;
      // Flags: only the few picked for now (see pickFlags).
      if (flagPick) return flagPick.has(entry.id);
      // Other label modes: the parts she is on keep theirs.
      if (recentOn && recentLabels && !labelFilter && !inSet(recentLabels, entry.partId)) return false;
      return true;
    }
    // Could this label show at all (its part drawn, labels on, not filtered)?
    function labelEligible(entry) {
      if (entry.pending) return false;
      if (!labelsOn && entry.kind === "callout") return false;
      if (labelFilter && entry.kind === "callout" && !inSet(labelFilter, entry.partId)) return false;
      const record = recordOf(entry.partId);
      if (!record?.visible) return false;
      // Flags only on parts built: a ghost waits for its step.
      if (record.preview) return false;
      if (record.absent) return false; // (a region not fused yet)
      if (!record.region && !record.meshes.length && record.children?.length && !standIn(record).meshes.length) return false; // (a group with nothing in it yet)
      if (isolateSet && !inSet(isolateSet, entry.partId)) return false;
      return true;
    }

    function measureLabel(entry) {
      if (measured.has(entry.id)) return measured.get(entry.id);
      const el = labelElement(entry);
      const w = el.offsetWidth || entry.text.length * 8 + 16;
      measured.set(entry.id, w);
      entry.h = el.offsetHeight || 30;
      return w;
    }

    function labelElement(entry) {
      let el = labelEls.get(entry.id);
      if (!el) {
        el = doc.createElement("div");
        el.className = `r3-label is-${entry.kind}`;
        if (entry.kind === "sign") { el.textContent = entry.text; el.style.background = entry.color || THEME.accent; }
        else if (entry.kind === "callout") {
          const tone = tagColor(entry);
          const numbered = /^\s*(\d{1,2})\s*[·.:)\-]\s*(.+)$/.exec(entry.text);
          el.innerHTML = `<i style="background:${esc(tone)}"></i><span>${numbered ? `<b>${esc(numbered[1])}</b> · ${esc(numbered[2])}` : esc(entry.text)}</span>`;
          el.style.setProperty("--r3-tag", mixCss(tone, "#ffffff", 0.74));
        }
        else { el.textContent = entry.text; if (entry.color && entry.kind !== "tick" && entry.kind !== "num") el.style.color = entry.color; }
        labelLayer.appendChild(el);
        labelEls.set(entry.id, el);
      }
      return el;
    }

    // A tag's colour bar: the label's own colour, the part's colour when it
    // has one worth showing, else the next colour of the palette.
    const TAG_PALETTE = ["#63c78a", "#f28fb1", "#e5c07b", "#6ea8fe", "#f0a35e", "#b392f0", "#4fc4cf", "#f2777a"];
    let tagIndex = 0;
    function tagColor(entry) {
      if (entry.color) return entry.color;
      if (entry.tag) return entry.tag;
      const css = partColor(entry.partId);
      let vivid = false;
      try { const hsl = { h: 0, s: 0, l: 0 }; new THREE.Color().setStyle(css).getHSL(hsl); vivid = hsl.s > 0.3 && hsl.l > 0.3 && hsl.l < 0.82; } catch { vivid = false; }
      entry.tag = vivid && recordOf(entry.partId)?.spec.color ? css : TAG_PALETTE[tagIndex++ % TAG_PALETTE.length];
      return entry.tag;
    }

    function partColor(id) {
      const record = recordOf(id);
      const mat = record ? partMaterials(record)[0] : null;
      return mat?.userData?.css || "#f5f5f7";
    }

    function legendHeight(shown) {
      const perRow = Math.max(1, Math.floor((width - 24) / 170));
      return Math.ceil(shown.length / perRow) * 24;
    }

    const projected = new THREE.Vector3();
    const unspin = new THREE.Quaternion();
    function anchorWorld(entry, out) {
      const record = recordOf(entry.partId);
      // A part riding on a moving one (chips on a board sliding in): its
      // world matrix follows its parents before the tag is placed.
      (entry.object || record.node).updateWorldMatrix(true, false);
      if (entry.local) {
        out.copy(entry.local);
        (entry.object || record.node).localToWorld(out);
        return out;
      }
      if (entry.skin) {
        // On a region that moves: carried by the skin under it.
        solidView.vertexNow(entry.skin.solid, entry.skin.vertex, out).add(entry.skin.offset);
        record.node.localToWorld(out);
        return out;
      }
      if (entry.cachedLocal) {
        // Kept off the spin: a tag on a spinning platter or rotor stays put.
        out.copy(entry.cachedLocal).applyQuaternion(unspin.copy(record.spinQuat).invert());
        record.node.localToWorld(out);
        return out;
      }
      if (record.anchor) {
        out.copy(record.anchor);
        (record.anchorObject || record.node).localToWorld(out);
        return out;
      }
      const box = drawnBox(record);
      if (box.isEmpty() && record.region) return record.node.localToWorld(out.set(...record.region.centre));
      return box.isEmpty() ? record.node.getWorldPosition(out) : box.getCenter(out);
    }

    function toScreen(point, eye = camera) {
      projected.copy(point).project(eye);
      return { x: (projected.x * 0.5 + 0.5) * width, y: (-projected.y * 0.5 + 0.5) * height, behind: projected.z > 1 };
    }

    function svgNode(key, tag) {
      let el = svgEls.get(key);
      if (!el) {
        el = doc.createElementNS("http://www.w3.org/2000/svg", tag);
        lines.appendChild(el);
        svgEls.set(key, el);
      }
      return el;
    }

    // One sampling density for framing and for the flag rows (the cache keys on it).
    function sampleBudget() { return parts.size > 80 ? 40 : parts.size > 30 ? 80 : 160; }
    // Up to `budget` points of a part's own surface, in its own frame (cached).
    function silhouetteSamples(record, budget = 240) {
      if (record.silSamples && record.silBudget === budget) return record.silSamples;
      const out = [];
      if (record.solid) { record.silBudget = budget; record.silSamples = solidView.samples(record, budget); return record.silSamples; }
      record.node.updateMatrixWorld(true);
      const inverse = new THREE.Matrix4().copy(record.node.matrixWorld).invert();
      const rel = new THREE.Matrix4();
      const m = new THREE.Matrix4();
      const meshes = record.meshes.filter((mesh) => !mesh.userData.noFit && mesh.geometry?.getAttribute?.("position"));
      let total = 0;
      for (const mesh of meshes) total += mesh.geometry.getAttribute("position").count * (mesh.isInstancedMesh ? mesh.count : 1);
      const stride = Math.max(1, Math.ceil(total / budget));
      for (const mesh of meshes) {
        const pos = mesh.geometry.getAttribute("position");
        mesh.updateMatrixWorld(true);
        rel.multiplyMatrices(inverse, mesh.matrixWorld);
        const copies = mesh.isInstancedMesh ? mesh.count : 1;
        for (let k = 0; k < copies; k += 1) {
          if (mesh.isInstancedMesh) mesh.getMatrixAt(k, m);
          for (let i = (k * 7) % stride; i < pos.count; i += stride) {
            const v = new THREE.Vector3().fromBufferAttribute(pos, i);
            if (mesh.isInstancedMesh) v.applyMatrix4(m);
            out.push(v.applyMatrix4(rel));
          }
        }
      }
      record.silSamples = out;
      record.silBudget = budget;
      return out;
    }

    // ------------------------------------------------------------ flags
    const Flags = global.RenFlags || null;
    const FLAG_H = 29;
    const FLAG_LIFT = 16;
    // When the learner asks for every label (the toolbar's labels button):
    // at most ten flags at once (eight on a narrow figure).
    function flagCap() { return width >= 560 ? 10 : 8; }
    // Otherwise a good explainer shows only a few flags at once: about five
    // (fewer on a narrow figure). The parts she is building or naming now
    // get them; older flags fade out as new ones come, so across the lesson
    // every part is still named (and hovering a part shows its name).
    let userAllFlags = spec.everyFlag === true;
    let flagPick = null;
    // She has finished talking and the figure stands: what stays on screen is
    // the labelled figure, every main part named, not the last sentence's few.
    const RECAP_MS = 900;
    let recapTimer = 0;
    function recapping() {
      if (!narrated || !narr) return false;
      const left = narr.at + narr.ms + RECAP_MS - nowMs();
      if (left > 0) { if (!recapTimer) recapTimer = setTimeout(() => { recapTimer = 0; invalidate(900); }, left + 30); return false; }
      return !reveal.items.some((item) => !item.done);
    }
    function flagBudget() {
      if (userAllFlags) return flagCap();
      if (recapping() || (film.on && film.recap && !film.close)) return width < 420 ? 4 : width < 600 ? 6 : 8;
      const base = narrated ? 5 : 6;
      if (width < 420) return Math.min(base, 3);
      if (width < 600) return Math.min(base, 4);
      return base;
    }
    // A flag's heat is when it last became current: written in by the pacer,
    // its part built, pointed at or cued, or its name said in her sentence.
    // The hottest flags show; never-current ones follow the spec's order.
    function heatLabels(ids, at = nowMs()) {
      let changed = false;
      // What is pointed at while no line of hers paces the flags (the figure
      // is still being drawn) need not wait for its word.
      if (!lineNow()) for (const item of reveal.items.slice()) if (item.entry?.pending && !item.done && inSet(ids, item.entry.partId) && !recordOf(item.entry.partId)?.revealPending) releaseItem(item);
      for (const entry of labels) if (entry.kind === "callout" && !entry.pending && (inSet(ids, entry.partId) || (entry.from && ids.has(entry.from)))) { entry.heat = at; changed = true; }
      return changed;
    }
    function pickFlags() {
      const names = new Set();
      const list = [];
      for (const entry of labels) {
        if (entry.kind !== "callout" || entry.clipped || !labelEligible(entry)) continue;
        if (entry.unseen && onSkin(entry)) continue;
        // One flag per name (a copy, a figure joined later): the first one.
        const key = entry.text.trim().toLowerCase();
        if (names.has(key)) continue;
        names.add(key);
        list.push(entry);
      }
      // In a close shot: the parts the shot is on, then what else this sentence
      // names or points at, or its flow passes, then what clearly stands beside
      // them, four at most, and only what the picture shows
      // (now, and where the camera is going): the picture stays the subject.
      const tight = closeFlags();
      const ranks = new Map(); const leaving = tight && settingOff();
      const onShotNow = (entry) => { let rank = ranks.get(entry); if (rank == null) { rank = closeRank(entry); ranks.set(entry, rank); } return rank; };
      // (of what only stands beside it: the bigger the better, but a body that is most of the picture last)
      const worth = (entry) => { const share = standsAt(entry)?.share || 0; return (share > 0.2 ? Math.max(0.005, 0.2 - share) : share) * (shownFlagIds.has(entry.id) ? 1.4 : 1); };
      const standsAt = (entry) => (film.counted?.shot === film.shot ? film.counted.of.get(entry.partId) : null);
      if (tight) {
        const spot = new THREE.Vector3();
        const insets = overlayInsets();
        const ahead = aheadCamera();
        const inside = (s, edge) => !s.behind && s.x >= edge && s.x <= width - edge && s.y >= edge + insets.top && s.y <= height - edge - insets.bottom;
        // (a part that runs out of the picture and back in, stroke after stroke,
        // gives its flag up for this shot: a flag never blinks)
        // (unless it is still there to be seen: its dot is about to be put on what shows of it)
        const atEdge = (entry) => (!shownFlagIds.has(entry.id) ? 30 : standsAt(entry)?.cells >= 12 ? -24 : 12);
        if (film.close && !film.rig?.moving(nowMs())) for (const entry of list) if (shownFlagIds.has(entry.id) && !inside(toScreen(anchorWorld(entry, spot)), atEdge(entry))) film.gone.add(entry.id);
        const seen = list.filter((entry) => {
          // (the picture it leaves keeps its flags, and the coming one's wait, until it is half there)
          if (leaving) return shownFlagIds.has(entry.id) && inside(toScreen(anchorWorld(entry, spot)), 4);
          if (film.gone.has(entry.id) || (film.close && entry.unseen >= (shownFlagIds.has(entry.id) ? 2 : 1))) return false;
          anchorWorld(entry, spot); const edge = atEdge(entry); return inside(toScreen(spot), ahead ? Math.min(12, edge) : edge) && (!ahead || inside(toScreen(spot, ahead), edge)); });
        // (on the way back to the whole figure nothing new is named)
        const kept = film.close && !leaving ? seen.filter(onShotNow) : seen.filter((entry) => shownFlagIds.has(entry.id));
        // (a subject without a name of its own: the part nearest the middle says where we are)
        const middle = (entry) => { const s = toScreen(anchorWorld(entry, spot), ahead || camera); return Math.hypot(s.x - width / 2, s.y - height / 2); };
        const unnamed = !labels.some((entry) => entry.kind === "callout" && onShotNow(entry) === 4);
        const named = kept.length || !film.close || !seen.length || !unnamed ? kept : [seen.reduce((a, b) => (middle(b) < middle(a) ? b : a))];
        list.splice(0, list.length, ...named);
      }
      const budget = leaving ? 9 : tight ? Math.min(4, flagBudget()) : flagBudget();
      const now = nowMs();
      const recap = recapping() || userAllFlags;
      const held = (entry) => !recap && shownFlagIds.has(entry.id) && entry.shownAt != null && now - entry.shownAt < FLAG_HOLD_MS;
      if (recap) list.sort((a, b) => a.order - b.order);
      else list.sort((a, b) => onShotNow(b) - onShotNow(a) || (held(b) - held(a)) || (onShotNow(a) === 1 ? worth(b) - worth(a) : 0) || (b.heat ?? -Infinity) - (a.heat ?? -Infinity) || a.order - b.order);
      // Leaders never bunch (excentric labelling: a dense spot gets only a
      // few labels at a time). Past the hottest flag, one whose anchor sits
      // within CROWD_R of two already picked waits for its turn (it comes back
      // when its part is built, pointed at or named), however few flags
      // there are. Kept flags get a little slack so the choice does not
      // flicker as the figure turns.
      const picked = [];
      const spots = [];
      const tmp = new THREE.Vector3();
      const crowdR = Math.max(34, Math.min(56, Math.min(width, height) * 0.09)) * (recap ? 0.6 : 1);
      for (const entry of list) {
        if (picked.length >= budget) break;
        const s = toScreen(anchorWorld(entry, tmp));
        if (picked.length && !s.behind) {
          const kept = shownFlagIds.has(entry.id);
          const radius = kept ? crowdR * 0.8 : crowdR;
          const near = spots.reduce((count, [x, y]) => count + (Math.hypot(x - s.x, y - s.y) < radius ? 1 : 0), 0);
          // (and a wider spot takes three at most: four leaders converging on one valve read as a knot)
          const around = spots.reduce((count, [x, y]) => count + (Math.hypot(x - s.x, y - s.y) < radius * 1.6 ? 1 : 0), 0);
          if (near >= (kept ? 3 : 2) || around >= (kept ? 4 : 3)) continue;
        }
        picked.push(entry.id);
        if (!s.behind) spots.push([s.x, s.y]);
      }
      return new Set(picked);
    }
    // Her sentence names parts already built: each one's flag comes back as
    // she says it (word times estimated from the text, exact once the voice
    // reports them). A label's words are matched as a phrase ("left
    // ventricle", not every "left").
    let nameTimers = [];
    function namedAt(keys, times) {
      if (!keys.length || !times.length) return null;
      if (times.cjk) return Pacer.findWord(keys, times, -1);
      const words = times.map((entry) => Pacer.stem(entry.word));
      const same = (word, key) => word === key || (key.length >= 4 && word.length >= 4 && (word.startsWith(key) || key.startsWith(word)));
      const need = Math.min(keys.length, 2);
      for (let i = 0; i < words.length; i += 1) {
        if (!same(words[i], keys[0])) continue;
        let j = i; let found = 1;
        for (let k = 1; k < need; k += 1) {
          let next = -1;
          for (let m = j + 1; m <= j + 3 && m < words.length; m += 1) if (same(words[m], keys[k])) { next = m; break; }
          if (next < 0) break;
          j = next; found += 1;
        }
        if (found >= need) return times[i].at;
      }
      return null;
    }
    function heatNamed(line) {
      for (const timer of nameTimers) clearTimeout(timer);
      nameTimers = [];
      if (!Pacer || !line?.text || !flagsMode()) return;
      let times;
      try { times = Pacer.wordTimes(line.text, line.ms, line.words || null); } catch { return; }
      const elapsed = nowMs() - line.at;
      for (const entry of labels) {
        if (entry.kind !== "callout" || entry.pending) continue;
        const at = namedAt(Pacer.keyWords(entry.text), times);
        if (at == null || at > line.ms) continue;
        const timer = setTimeout(() => { entry.heat = nowMs(); invalidate(700); }, Math.max(0, at - elapsed - 120));
        nameTimers.push(timer);
      }
    }
    let flagIndex = 0;
    let lastFlagLayout = 0;
    function flagsMode() { return Boolean(Flags) && labelMode() === "flags"; }
    function flagTone(entry) {
      if (entry.flagTone) return entry.flagTone;
      const stripes = Flags?.STRIPES || TAG_PALETTE;
      entry.flagTone = entry.color || stripes[flagIndex++ % stripes.length];
      return entry.flagTone;
    }
    function flagElement(entry) {
      const key = `${entry.id}#f`;
      let el = labelEls.get(key);
      if (!el) {
        el = doc.createElement("div");
        el.className = "r3-flag";
        const tone = flagTone(entry);
        el.style.setProperty("--flag", tone);
        el.style.setProperty("--flag-paper", mixCss(tone, "#ffffff", 0.84));
        const numbered = /^\s*(\d{1,2})\s*(?:[·.:)]|\s[-–]\s)\s*(.+)$/.exec(entry.text);
        el.innerHTML = `<div><span>${numbered ? `<b>${esc(numbered[1])} ·</b> ${esc(numbered[2])}` : esc(entry.text)}</span></div>`;
        el.hidden = true;
        labelLayer.appendChild(el);
        labelEls.set(key, el);
      }
      return el;
    }
    // Leaders read on the page under the figure: dark ink with a pale halo on
    // light pages and the board's paper, pale ink on dark ones.
    function leaderInk() {
      const dark = spec.backdrop === "dark" || (!overlay && spec.backdrop !== "light");
      return dark ? { line: "rgba(240,240,240,0.92)", halo: "rgba(10,10,12,0.55)", dot: "#f4f4f4", ring: "rgba(20,20,22,0.95)" } : { line: "rgba(36,37,41,0.95)", halo: "rgba(255,255,255,0.7)", dot: "#ffffff", ring: "rgba(36,37,41,0.95)" };
    }
    let lastFlagItems = [];
    // Leaders as drawn: pairs that cross, and the narrowest angle between two
    // leaders whose anchors sit close together (a fan reads as a starburst).
    let leaderStats = { crossings: 0, minAngle: 180, tight: 0, leaders: 0 };
    function leaderSegments(entry) {
      const pts = entry.layout.points || [[entry.layout.line[0], entry.layout.line[1]], [entry.layout.line[2], entry.layout.line[3]]];
      const out = [];
      for (let i = 0; i + 1 < pts.length; i += 1) out.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]);
      return out;
    }
    function measureLeaders(list) {
      let crossings = 0; let minAngle = 180; let tight = 0;
      const segs = list.map(leaderSegments);
      for (let i = 0; i < list.length; i += 1) {
        for (let j = i + 1; j < list.length; j += 1) {
          if (segs[i].some((a) => segs[j].some((b) => Flags.crosses(a, b)))) crossings += 1;
          // Two leaders leaving (nearly) the same spot: a fan into one point.
          const a = segs[i][0]; const b = segs[j][0];
          if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 14) continue;
          const da = Math.atan2(a[3] - a[1], a[2] - a[0]); const db = Math.atan2(b[3] - b[1], b[2] - b[0]);
          let angle = Math.abs(da - db) * 180 / Math.PI; if (angle > 180) angle = 360 - angle;
          minAngle = Math.min(minAngle, angle);
          tight += 1;
        }
      }
      return { crossings, minAngle: Math.round(minAngle), tight, leaders: list.length };
    }
    let flagJumps = 0;
    const flagJumpLog = [];
    // Pairs of flags overlapping: where the layout puts them, and where they
    // are drawn now (mid-glide).
    function flagOverlaps() {
      const hit = (a, b) => a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;
      let target = 0; let shown = 0;
      for (let i = 0; i < lastFlagItems.length; i += 1) {
        for (let j = i + 1; j < lastFlagItems.length; j += 1) {
          const a = lastFlagItems[i]; const b = lastFlagItems[j];
          if (a.spot && b.spot && hit({ ...a.spot, w: a.w, h: a.h }, { ...b.spot, w: b.w, h: b.h })) target += 1;
          if (a.entry.flagPos && b.entry.flagPos && hit({ ...a.entry.flagPos, w: a.w, h: a.h }, { ...b.entry.flagPos, w: b.w, h: b.h })) shown += 1;
        }
      }
      return { target, shown };
    }
    // Flags leaving the few shown fade out where they were drawn (a new
    // flag writes itself in meanwhile); a flag coming back fades in.
    // Short fades (a frame rarely catches a flag half there), and a flag just
    // written keeps its place a while before another takes it (FLAG_HOLD_MS).
    const FLAG_FADE_MS = 220;
    const FLAG_HOLD_MS = 2000;
    const ROW_SETTLE_MS = 1100;
    let shownFlagIds = new Set();
    const fadingFlags = new Map();
    function fadeFlags(liveIds, now, used, usedSvg) {
      for (const id of shownFlagIds) {
        if (liveIds.has(id) || fadingFlags.has(id)) continue;
        const entry = labels.find((item) => item.id === id);
        if (entry?.layout?.flag && labelsOn) fadingFlags.set(id, { entry, since: now });
      }
      for (const [id, fade] of fadingFlags) {
        const k = (now - fade.since) / FLAG_FADE_MS;
        if (liveIds.has(id) || k >= 1 || !labelsOn) { fadingFlags.delete(id); continue; }
        const { entry } = fade;
        const opacity = (1 - k * k).toFixed(3);
        const el = flagElement(entry);
        used.add(`${id}#f`);
        el.style.opacity = opacity;
        entry.fadeOn = true;
        for (const key of [`${id}:fhalo2`, `${id}:flead2`, `${id}:fdot`]) { usedSvg.add(key); svgNode(key, key.endsWith("fdot") ? "circle" : "polyline").style.opacity = opacity; }
      }
      if (fadingFlags.size) invalidate(80);
    }
    function fadeBackIn(entry, el) {
      entry.flagPos = null;
      entry.backAt = nowMs();
      el.classList.remove("is-back");
      void el.offsetWidth;
      el.classList.add("is-back");
      setTimeout(() => el.classList.remove("is-back"), 280);
    }
    // ---- the flags of a close shot
    const settingOff = () => { const now = nowMs(); return Boolean(film.flying && film.rig?.moving(now)) && film.rig.progress(now) < 0.55; };
    const closeFlags = () => film.on && (film.close || film.cropped) && !userAllFlags;
    // The view the camera is on its way to (null: it stands): flags go straight
    // to their places in the coming picture instead of being dragged along.
    const aheadEye = new THREE.PerspectiveCamera();
    function aheadCamera() {
      const now = nowMs();
      if (!film.flying || !film.rig || !shotMoving(now)) return null;
      const pose = film.rig.goal(film.rig.moving(now) ? undefined : now + 500);
      const target = new THREE.Vector3(pose.x, pose.y, pose.z);
      const yaw = turnState.yaw - turnState.rest;
      if (pose.follow > 1e-4 && Math.abs(yaw) > 1e-6) turnPoint(target, yaw * pose.follow);
      aheadEye.fov = pose.lens; aheadEye.near = camera.near; aheadEye.far = camera.far; aheadEye.aspect = width / height;
      aheadEye.position.copy(target).addScaledVector(poseDirection(pose), Shots.distanceOf(pose));
      aheadEye.lookAt(target);
      aheadEye.setViewOffset(width, height, -pose.ox * width, -pose.oy * height, width, height);
      aheadEye.updateMatrixWorld();
      return aheadEye;
    }
    // What the close picture shows: drawn once more, very small, every named
    // part in a number of its own, and read back. A flag goes to a part that can
    // be seen, its dot on a spot of it that is seen, never on what hides it.
    const COUNT_W = 144;
    async function countPicture(ahead = null) {
      if (film.counting || !film.on || destroyed) return;
      const pen = ensureInk(); if (!pen?.census) return;
      film.counting = true; film.countedAt = nowMs();
      const shot = film.shot;
      const from = ahead || camera;
      const eye = new THREE.PerspectiveCamera().copy(from); eye.matrixAutoUpdate = true;
      const nums = new Map(); const ids = [null]; const known = new Set();
      for (const entry of labels) if (entry.kind === "callout" && !nums.has(entry.partId) && ids.length < 250 && labelEligible(entry)) { nums.set(entry.partId, ids.length); ids.push(entry.partId); }
      const numberOf = (mesh) => { const region = mesh.userData.regionRef; if (region && nums.has(region)) return nums.get(region); for (let cursor = parts.get(mesh.userData.partId); cursor; cursor = cursor.parent) if (nums.has(cursor.id)) return nums.get(cursor.id); return 0; };
      const w = COUNT_W; const h = clamp(Math.round((w * height) / Math.max(1, width)), 24, 240);
      try {
        const data = await pen.census(scene, eye, {
          width: w, height: h,
          staged: (draw) => { const was = hatchShared.eye.value.clone(); try { draw(); } finally { hatchShared.eye.value.copy(was); } },
          onView: (cam) => hatchShared.eye.value.setFromMatrixPosition(cam.matrixWorld),
          code: (mesh) => {
            const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
            if (!mat || mat.visible === false || mat.colorWrite === false || !mesh.userData.partId) return 0;
            if (mesh.userData.noFit && !mesh.userData.isCap && !mesh.isInstancedMesh) return 0;
            if (mat.wireframe || (mat.transparent && (mat.opacity ?? 1) < 0.6) || parts.get(mesh.userData.partId)?.preview) return 0; // (see-through: it hides nothing, and is not counted)
            const n = numberOf(mesh);
            if (n) known.add(ids[n]);
            return n || 255;
          },
        });
        if (!data || destroyed || film.shot !== shot) return;
        // How deep inside its part each point lies (a dot sits well inside).
        const deep = new Uint8Array(w * h); const sums = new Map();
        for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const i = y * w + x; const n = data[i]; if (!n || n === 255) continue; deep[i] = Math.min(9, 1 + Math.min(x && data[i - 1] === n ? deep[i - 1] : 0, y && data[i - w] === n ? deep[i - w] : 0)); const sum = sums.get(n) || [0, 0, 0]; sum[0] += 1; sum[1] += x; sum[2] += y; sums.set(n, sum); }
        // (not where the picture fades out)
        const fade = film.soft.map((v, i) => 2 + (v > 0.02 ? Math.round(v * 0.7 * (i % 2 ? h : w)) : 0));
        const inFrame = (x, y) => x >= fade[0] && y >= fade[1] && x < w - fade[2] && y < h - fade[3];
        const best = new Map();
        for (let y = h - 1; y >= 0; y -= 1) for (let x = w - 1; x >= 0; x -= 1) {
          const i = y * w + x; const n = data[i]; if (!n || n === 255) continue;
          deep[i] = Math.min(deep[i], 1 + Math.min(x < w - 1 && data[i + 1] === n ? deep[i + 1] : 0, y < h - 1 && data[i + w] === n ? deep[i + w] : 0));
          // (what runs back and forth: where it stays in the picture longest)
          const sum = sums.get(n); const moves = movingPart(recordOf(ids[n]));
          const cx = moves ? w / 2 : sum[1] / sum[0]; const cy = moves ? h / 2 : sum[2] / sum[0];
          const score = Math.min(5, deep[i]) * 5 - (Math.hypot(x - cx, y - cy) / w) * 40 - (inFrame(x, y) ? 0 : 60);
          const old = best.get(n); if (!old || score > old.score) best.set(n, { score, x, y, core: deep[i] });
        }
        const of = new Map();
        for (const [n, sum] of sums) { const spot = best.get(n); of.set(ids[n], { n, cells: sum[0], share: sum[0] / (w * h), core: spot.core, x: ((spot.x + 0.5) / w) * width, y: ((spot.y + 0.5) / h) * height }); }
        film.counted = { shot, w, h, data, deep, of, known, eye, inFrame };
        for (const entry of labels) if (entry.kind === "callout" && known.has(entry.partId)) entry.unseen = (of.get(entry.partId)?.cells || 0) < (!film.close ? (entry.unseen ? 6 : 2) : closeRank(entry) >= 3 ? 1 : 4) ? (entry.unseen || 0) + 1 : 0;
        clearTimeout(film.seating);
        seatFlags(labels.filter((entry) => entry.kind === "callout" && !entry.unseen && of.has(entry.partId) && (film.close ? closeRank(entry) > 0 : onSkin(entry)) && labelEligible(entry)));
        invalidate(200);
      } catch (error) { report(`picture count: ${error?.message || error}`); } finally { film.counting = false; }
    }
    // (a piece of a solid that stands out from it, a wheel in a cage: hidden
    // behind the rest it has no flag; a hollow inside is pointed at through its wall)
    const onSkin = (entry) => { const region = recordOf(entry.partId)?.region; return Boolean(region) && !region.cavity; };
    // Dots that are not on their part (as it is seen) are put there, one a turn.
    function seatFlags(entries) {
      const seen = film.counted; const spot = new THREE.Vector3();
      if (!seen || film.shot !== seen.shot || destroyed) return;
      while (entries.length) {
        const entry = entries.shift(); const own = seen.of.get(entry.partId); const record = recordOf(entry.partId);
        if (!own || !record || entry.local || TRAVELLERS.has(record.spec.shape)) continue;
        // (its dot does not go round with what spins, so it is off a blade at
        // times: seated once a picture, not after every blade)
        if (record.spinQuat.w < 1 - 1e-9) { if (entry.seated === seen.shot) continue; entry.seated = seen.shot; }
        if (entry.cachedLocal || record.anchor) {
          const s = toScreen(anchorWorld(entry, spot), seen.eye); const x = Math.floor((s.x / width) * seen.w); const y = Math.floor((s.y / height) * seen.h);
          let on = false;
          // (well inside it where there is room for that, not on its edge)
          if (own.core >= 4 && own.share < 0.2) on = seen.inFrame(x, y) && seen.data[y * seen.w + x] === own.n && seen.deep[y * seen.w + x] >= 2;
          else if (seen.inFrame(x, y) || !seen.inFrame(Math.floor((own.x / width) * seen.w), Math.floor((own.y / height) * seen.h))) for (let dy = -1; dy <= 1 && !on; dy += 1) for (let dx = -1; dx <= 1 && !on; dx += 1) on = x + dx > 0 && y + dy > 0 && x + dx < seen.w - 1 && y + dy < seen.h - 1 && seen.data[(y + dy) * seen.w + x + dx] === own.n;
          if (on) { entry.clipped = false; continue; }
        }
        raycaster.setFromCamera({ x: (own.x / width) * 2 - 1, y: 1 - (own.y / height) * 2 }, seen.eye);
        raycaster.far = Infinity;
        const hit = firstRealHit(raycaster.intersectObjects(pickableMeshes(), false));
        if (hit?.object && owns(hit.object, entry.partId)) {
          moveAnchor(entry, record.node.worldToLocal(hit.point.clone()).applyQuaternion(record.spinQuat));
          entry.anchorEpoch = anchorEpoch; entry.anchorFree = true; entry.over = false; entry.clipped = false; entry.occluded = false;
          invalidate(300);
        }
        if (entries.length) { film.seating = setTimeout(() => seatFlags(entries), 30); return; }
      }
    }
    // Whose flag a close shot carries first: the parts it is on, what the
    // sentence names or points at, what its flow passes through, then what
    // clearly stands in the picture beside them.
    function closeRank(entry) {
      const among = (set) => Boolean(set) && (inSet(set, entry.partId) || (Boolean(entry.from) && set.has(entry.from)));
      if (!film.close) return 0;
      if (among(new Set(film.ids))) return 4;
      if (among(film.named)) return 3.5;
      if (among(highlightSet)) return 3;
      if (among(film.company)) return 2.5;
      const own = film.counted?.shot === film.shot ? film.counted.of.get(entry.partId) : null;
      if (!own) return 0;
      const more = shownFlagIds.has(entry.id) ? 0.65 : 1;
      if (film.passing.has(entry.partId) && own.share > 0.004 * more) return 2;
      return own.share > 0.018 * more && own.core >= 2 ? 1 : 0;
    }

    // What flags must not cover, on screen: the parts the shot is on, the ones
    // the sentence brings in (a piston wherever it has just been), and lightly
    // the rest of the figure, so the empty page is taken first.
    const THIN_SHAPES = new Set(["tube", "cable", "wire", "helix", "spring", "flow", "arrow", "curve"]);
    function closeKeeps(items, eye) {
      const out = []; const at = new THREE.Matrix4(); const p = new THREE.Vector3(); const mine = new Set();
      const pointsOf = (record, most, list) => {
        const flow = flows.find((entry) => entry.record === record);
        if (flow?.curve) { for (let i = 0; i <= 24; i += 1) list.push(record.node.localToWorld(flow.curve.getPoint(i / 24).clone())); return list; }
        if (record.meshes.length) {
          const samples = silhouetteSamples(record, sampleBudget());
          const step = Math.max(1, Math.floor(samples.length / most));
          at.copy(record.node.matrixWorld);
          for (let i = 0; i < samples.length; i += step) {
            const point = samples[i].clone().applyMatrix4(at);
            if (record.cutPlane) { const d = record.cutPlane.distanceToPoint(point); if (d < 0) point.addScaledVector(record.cutPlane.normal, -d); }
            list.push(point);
          }
        } else for (const child of record.children || []) if (child.visible) pointsOf(child, most, list);
        return list;
      };
      const shown = (list) => list.map((point) => { p.copy(point).project(eye); return p.z > 1 ? null : [(p.x * 0.5 + 0.5) * width, (-p.y * 0.5 + 0.5) * height]; }).filter(Boolean);
      const add = (id, weight) => {
        const record = recordOf(id);
        if (!record || mine.has(record.id) || record.visible === false || hiddenSet.has(record.id)) return;
        mine.add(record.id);
        const points = shown(pointsOf(record, 90, []));
        if (points.length < 3) return;
        if (flows.some((entry) => entry.record === record) || THIN_SHAPES.has(record.spec?.shape)) { out.push({ id, points, weight }); return; }
        const xs = points.map((s) => clamp(s[0], 0, width)); const ys = points.map((s) => clamp(s[1], 0, height));
        const size = ((Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys))) / (width * height);
        // (what fills the picture is where the rest is shown, not something a flag can stay off)
        const ring = Flags.hull(points);
        if (size > 0.55) { out.push({ id, hull: ring, weight: 0.4 }); return; }
        weight *= clamp(1.12 - size, 0.55, 1);
        out.push({ id, hull: ring, weight });
        if (anyAnimationRunning()) {
          const trail = film.trail.get(record.id) || []; film.trail.set(record.id, trail);
          for (const old of trail) out.push({ id, hull: old, weight: weight * 0.8 });
          trail.push(ring); if (trail.length > 16) trail.shift();
        }
      };
      for (const id of film.ids) add(id, 1);
      for (const item of items) add(item.entry.partId, 0.8);
      for (const id of film.company) add(id, 0.8);
      for (const record of parts.values()) {
        if (mine.has(record.id) || !record.visible || !record.meshes.length || hiddenSet.has(record.id)) continue;
        const points = shown(pointsOf(record, 60, []));
        if (points.length) out.push({ id: record.id, points, hull: THIN_SHAPES.has(record.spec.shape) || flows.some((entry) => entry.record === record) ? null : Flags.hull(points), weight: 0.4 });
      }
      return out;
    }
    function closeSpots(items, frame, now) {
      const who = items.map((item) => item.id).join("|");
      const same = who === film.spotsFor;
      // (while the camera sets off, the flags that go along stay where they are)
      if (settingOff()) return new Map(items.filter((item) => item.entry.lastSpot).map((item) => [item.id, { ...item.entry.lastSpot, row: item.entry.flagLast || "top" }]));
      if (same && now - film.spotsAt < 170) return film.spots;
      const ahead = aheadCamera(); const eye = ahead || camera; const spot = new THREE.Vector3();
      const about = new Set(film.ids);
      const list = items.map((item) => {
        // (a part that runs back and forth is placed by where it rests: only
        // its leader follows it, and a flag that has just moved stays put)
        const s = ahead ? toScreen(anchorWorld(item.entry, spot), ahead) : { x: item.sx, y: item.sy };
        const last = film.spots.get(item.id);
        return { id: item.id, part: item.entry.partId, sx: s.x, sy: s.y, w: item.w, h: item.h, last: last || null, stick: last && now - last.since < 3000 ? 110 : 60, first: inSet(about, item.entry.partId) ? 0 : 1 };
      }).sort((a, b) => a.first - b.first);
      const places = Flags.close(list, closeKeeps(items, eye), frame);
      for (const [id, place] of places) { const last = film.spots.get(id); place.since = last && Math.hypot(last.x - place.x, last.y - place.y) < 12 ? last.since : now; }
      film.spots = places; film.spotsAt = now; film.spotsFor = who;
      return places;
    }
    function layoutFlags(callouts, object, used, usedSvg) {
      if (!Flags) return;
      // (a figure that fills the picture has no side columns: rows at its edges)
      const tight = closeFlags();
      if (!tight && film.spots.size) film.spots = new Map();
      const columns = flagSides && !film.cropped && !tight;
      const now = nowMs();
      const dt = lastFlagLayout ? Math.min(250, now - lastFlagLayout) : 1000;
      lastFlagLayout = now;
      const liveIds = new Set(callouts.map((entry) => entry.id));
      fadeFlags(liveIds, now, used, usedSvg);
      const items = [];
      for (const entry of callouts) {
        const key = `${entry.id}#f`;
        const el = flagElement(entry);
        used.add(key);
        if (el.hidden) el.hidden = false;
        const sideClass = columns && !entry.side;
        if (el.classList.contains("is-side") !== sideClass) { el.classList.toggle("is-side", sideClass); measured.delete(key); }
        // (read off the flag itself: a corrected part brings a new entry for the same flag)
        if (entry.fadeOn || el.style.opacity !== "") {
          entry.fadeOn = false;
          el.style.opacity = "";
          for (const svgKey of [`${entry.id}:fhalo2`, `${entry.id}:flead2`, `${entry.id}:fdot`]) if (svgEls.has(svgKey)) svgEls.get(svgKey).style.opacity = "";
        }
        // Back after a while away: it fades in at its new place (no glide
        // from where it once was). A first showing writes itself in instead.
        if (!shownFlagIds.has(entry.id) && entry.written) fadeBackIn(entry, el);
        let size = measured.get(key);
        if (!size || !size.w) { size = { w: el.offsetWidth || entry.text.length * 9 + 26, h: el.offsetHeight || FLAG_H }; measured.set(key, size); }
        let side = entry.side;
        if (!side && columns) {
          // The column on its anchor's side of the figure, kept unless the
          // anchor is clearly past the middle (the figure orbits).
          const mid = (object.x0 + object.x1) / 2;
          const half = Math.max(1, (object.x1 - object.x0) / 2);
          const ax = entry.lx ?? entry.sx;
          side = ax < mid ? "left" : "right";
          if ((entry.flagSide === "left" || entry.flagSide === "right") && entry.flagSide !== side && Math.abs(ax - mid) < half * 0.25) side = entry.flagSide;
          entry.flagSide = side;
        }
        items.push({ id: entry.id, sx: entry.lx ?? entry.sx, sy: entry.ly ?? entry.sy, w: size.w, h: size.h, side, row: entry.flagRow, last: entry.flagLast, rank: entry.flagRank, moving: movingPart(recordOf(entry.partId)), entry, el });
      }
      // Flags just picked find a visible point of their part soon.
      for (const id of liveIds) if (!shownFlagIds.has(id)) { clearTimeout(restTimer); restTimer = setTimeout(onRest, 90); break; }
      const shownBefore = shownFlagIds;
      for (const item of items) if (!shownBefore.has(item.id)) item.entry.shownAt = now;
      shownFlagIds = liveIds;
      if (!items.length) { leaderStats = { crossings: 0, minAngle: 180, tight: 0, leaders: 0 }; return; }
      const bottomFree = Math.max(0, controlsHeight() - 12);
      const insets = overlayInsets();
      const frameBox = { w: width, h: height - bottomFree, pad: 8, top: 8 + insets.top, bottom: 8 + insets.bottom };
      let placed = tight ? closeSpots(items, frameBox, now) : Flags.layout(items, object, frameBox, { lift: FLAG_LIFT, gap: 8 });
      // A flag changes row (above / below the figure) only once the new row
      // has been wanted for ROW_SETTLE_MS: anchors near a row's border (a
      // part turning with the figure, a neighbour coming and going) made
      // flags jump across the figure and back.
      let unsettled = false;
      if (!tight) for (const item of items) {
        const spot = placed.get(item.id);
        const last = item.entry.flagLast;
        if (!spot || (last !== "top" && last !== "bottom") || (spot.row !== "top" && spot.row !== "bottom") || spot.row === last || !item.entry.written) { item.entry.rowWish = null; continue; }
        if (item.entry.rowWish !== spot.row) { item.entry.rowWish = spot.row; item.entry.rowWishAt = now; }
        if (now - item.entry.rowWishAt < ROW_SETTLE_MS) { item.keep = last; unsettled = true; }
      }
      if (unsettled) { placed = Flags.layout(items, object, frameBox, { lift: FLAG_LIFT, gap: 8 }); invalidate(ROW_SETTLE_MS); }
      lastFlagItems = items.map((item) => ({ id: item.id, w: item.w, h: item.h, spot: placed.get(item.id), entry: item.entry }));
      // A fading flag where a new one is going goes at once (no stacked flags).
      for (const fade of fadingFlags.values()) {
        const p = fade.entry.flagPos; const lay = fade.entry.layout;
        if (!p || !lay) continue;
        if (items.some((item) => { const spot = placed.get(item.id); return spot && spot.x < p.x + lay.w && p.x < spot.x + item.w && spot.y < p.y + lay.h && p.y < spot.y + item.h; })) fade.since = Math.min(fade.since, now - FLAG_FADE_MS * 0.85);
      }
      const ink = leaderInk();
      let gliding = false;
      for (const item of items) {
        const { entry } = item;
        const spot = placed.get(item.id);
        if (!spot) continue;
        entry.flagRow = spot.want || spot.row;
        entry.flagLast = spot.row;
        entry.flagRank = spot.rank;
        if (entry.lastSpot && (Math.abs(entry.lastSpot.x - spot.x) > 20 || Math.abs(entry.lastSpot.y - spot.y) > 10)) { flagJumps += 1; if (flagJumpLog.length < 40) flagJumpLog.push(`${entry.text}:${Math.round(entry.lastSpot.x)},${Math.round(entry.lastSpot.y)}>${Math.round(spot.x)},${Math.round(spot.y)}@${Math.round(now)}`); }
        entry.lastSpot = { x: spot.x, y: spot.y };
        // A flag moving to another row or column (its anchor crossed the
        // middle) never glides across the figure: it fades in at its new place.
        // (nor does one in a close shot that has far to go)
        if (entry.flagPos && entry.layout?.flag && entry.layout.side && (entry.layout.side !== spot.row || (tight && Math.hypot(entry.flagPos.x - spot.x, entry.flagPos.y - spot.y) > 90)) && entry.written) fadeBackIn(entry, item.el);
        // Flags glide to their new places as the figure turns.
        if (!entry.flagPos && flagArrivals.length < 40) flagArrivals.push([entry.text, Math.round(now - createdAt), spot.row, Math.round(spot.x), Math.round(spot.y), Math.round(entry.sx), Math.round(entry.sy), Math.round(item.w), Math.round(item.h), flagSides, [object.x0, object.y0, object.x1, object.y1].map(Math.round), entry.written, shownBefore.has(entry.id)]);
        if (!entry.flagPos) entry.flagPos = { x: spot.x, y: spot.y };
        const k = 1 - Math.exp(-dt / 110);
        entry.flagPos.x += (spot.x - entry.flagPos.x) * k;
        entry.flagPos.y += (spot.y - entry.flagPos.y) * k;
        if (Math.abs(spot.x - entry.flagPos.x) > 0.4 || Math.abs(spot.y - entry.flagPos.y) > 0.4) gliding = true;
      }
      // Mid-glide (parts that rock or bob carry their anchors about) a flag
      // never sits on its neighbour: one overlapping the flag to its left on
      // its line is pushed clear. Two flags trading places (the layout wants
      // them the other way round) pass each other freely.
      const drawn = items.filter((item) => placed.get(item.id) && item.entry.flagPos).sort((a, b) => a.entry.flagPos.x - b.entry.flagPos.x);
      for (let i = 0; i < drawn.length; i += 1) {
        const b = drawn[i];
        for (let j = i - 1; j >= 0; j -= 1) {
          const a = drawn[j];
          if (Math.abs(a.entry.flagPos.y - b.entry.flagPos.y) >= Math.max(a.h, b.h)) continue;
          // Flags in a side column are stacked by the layout, never pushed sideways.
          const rowA = placed.get(a.id).row; const rowB = placed.get(b.id).row;
          if (rowA === "left" || rowA === "right" || rowB === "left" || rowB === "right") continue;
          if (placed.get(a.id).x >= placed.get(b.id).x) continue;
          // Never past the frame's edge: there it may overlap for a moment.
          const clear = Math.min(a.entry.flagPos.x + a.w + 4, width - 8 - b.w);
          if (b.entry.flagPos.x < clear) b.entry.flagPos.x = clear;
        }
      }
      // A flag held at the frame's edge (a new one written in at its place
      // while its neighbour still slides over) pushes the neighbour on its
      // left away instead, right to left along the line.
      for (let i = drawn.length - 1; i > 0; i -= 1) {
        const b = drawn[i];
        for (let j = i - 1; j >= 0; j -= 1) {
          const a = drawn[j];
          if (Math.abs(a.entry.flagPos.y - b.entry.flagPos.y) >= Math.max(a.h, b.h)) continue;
          const rowA = placed.get(a.id).row; const rowB = placed.get(b.id).row;
          if (rowA === "left" || rowA === "right" || rowB === "left" || rowB === "right") continue;
          if (placed.get(a.id).x >= placed.get(b.id).x) continue;
          const room = b.entry.flagPos.x - a.w - 4;
          if (a.entry.flagPos.x > room) a.entry.flagPos.x = Math.max(8, room);
        }
      }
      // The same in a side column, up and down.
      for (const name of ["left", "right"]) {
        const column = drawn.filter((item) => placed.get(item.id).row === name).sort((a, b) => placed.get(a.id).y - placed.get(b.id).y);
        for (let i = 1; i < column.length; i += 1) {
          const a = column[i - 1]; const b = column[i];
          const clear = Math.min(a.entry.flagPos.y + a.h + 3, Math.max(placed.get(b.id).y, height - 8 - b.h));
          if (b.entry.flagPos.y < clear) b.entry.flagPos.y = clear;
        }
        for (let i = column.length - 2; i >= 0; i -= 1) {
          const room = column[i + 1].entry.flagPos.y - column[i].h - 3;
          if (column[i].entry.flagPos.y > room) column[i].entry.flagPos.y = Math.max(8, room);
        }
      }
      for (const item of items) {
        const { entry, el } = item;
        const spot = placed.get(item.id);
        if (!spot) continue;
        const x = entry.flagPos.x;
        const y = entry.flagPos.y;
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        // A flag always reads; only its leader shows the anchor is behind something.
        el.classList.remove("is-dim");
        let ex; let ey;
        if (spot.row === "left" || spot.row === "right") {
          ex = spot.row === "left" ? x + item.w : x;
          ey = clamp(entry.ly ?? entry.sy, y + 7, y + item.h - 7);
        } else {
          const inset = Math.min(12, item.w / 2);
          ex = clamp(entry.lx ?? entry.sx, x + inset, x + item.w - inset);
          ey = spot.row === "top" ? y + item.h - 0.5 : y + 0.5;
        }
        // Anchor → (an elbow the layout asked for, under the flag) → flag.
        const knee = spot.points && spot.points.length === 3 && spot.row !== "left" && spot.row !== "right" ? [ex, spot.points[1][1]] : null;
        const path = knee ? [[entry.sx, entry.sy], knee, [ex, ey]] : [[entry.sx, entry.sy], [ex, ey]];
        const pointsAttr = path.map((point) => `${point[0].toFixed(1)},${point[1].toFixed(1)}`).join(" ");
        const halo = svgNode(`${entry.id}:fhalo2`, "polyline");
        const line = svgNode(`${entry.id}:flead2`, "polyline");
        const dot = svgNode(`${entry.id}:fdot`, "circle");
        entry.drawnAt = now;
        // (its leader and dot come in with it, never ahead of it)
        if (entry.backAt) {
          const k = clamp((now - entry.backAt) / 200, 0, 1);
          for (const node of [halo, line, dot]) node.style.opacity = k < 1 ? k.toFixed(2) : "";
          if (k < 1) invalidate(120); else entry.backAt = 0;
        }
        for (const node of [halo, line]) {
          node.setAttribute("points", pointsAttr);
          node.setAttribute("class", "r3-lead");
        }
        halo.setAttribute("stroke", ink.halo); halo.setAttribute("stroke-width", "3.4");
        line.setAttribute("stroke", entry.occluded ? ink.line.replace(/[\d.]+\)$/, "0.5)") : ink.line); line.setAttribute("stroke-width", "1.45");
        dot.setAttribute("cx", entry.sx.toFixed(1)); dot.setAttribute("cy", entry.sy.toFixed(1)); dot.setAttribute("r", "3.6");
        dot.setAttribute("fill", entry.occluded ? "rgba(255,255,255,0.6)" : ink.dot); dot.setAttribute("stroke", ink.ring); dot.setAttribute("stroke-width", "1.7");
        usedSvg.add(`${entry.id}:fhalo2`); usedSvg.add(`${entry.id}:flead2`); usedSvg.add(`${entry.id}:fdot`);
        entry.layout = { x, y, w: item.w, h: item.h, side: spot.row, line: [entry.sx, entry.sy, ex, ey, ex, ey], points: path, flag: true };
        // Written in at its beat: the leader draws out from the part, then the words.
        if (!entry.written) {
          entry.written = true;
          if (entry.writeAt && now - entry.writeAt < 1200) {
            const chars = Math.max(3, Math.min(40, entry.text.length));
            // Quick: a flag caught half-written reads as a cut-off word.
            const seconds = Math.min(0.28, 0.14 + 0.005 * chars);
            el.style.setProperty("--chars", String(chars));
            el.style.setProperty("--write", `${seconds.toFixed(2)}s`);
            el.classList.add("is-writing");
            let length = 0;
            for (let i = 0; i + 1 < path.length; i += 1) length += Math.hypot(path[i + 1][0] - path[i][0], path[i + 1][1] - path[i][1]);
            entry.backAt = nowMs(); for (const node of [halo, line, dot]) node.style.opacity = "0"; // (not there before its paper is)
            for (const node of [halo, line]) { node.style.setProperty("--len", length.toFixed(1)); node.style.strokeDasharray = `${length.toFixed(1)}`; node.classList.add("is-drawing"); }
            setTimeout(() => { el.classList.remove("is-writing"); for (const node of [halo, line]) { node.classList.remove("is-drawing"); node.style.strokeDasharray = ""; } }, seconds * 1000 + 400);
          }
        }
      }
      if (gliding) invalidate(140);
      leaderStats = measureLeaders(items.map((item) => item.entry).filter((entry) => entry.layout?.flag));
    }

    // The model's box is re-measured every few frames while things move.
    let labelBoxCache = null;
    let labelBoxAge = 0;
    let lastFlagObject = null;
    const flagArrivals = [];
    function layoutLabels(animating = false) {
      flagPick = null;
      flagPick = flagsMode() ? pickFlags() : null;
      if (flagPick) updateDetail();
      // A flag about to show for the first time finds a point of its part
      // the camera can see before it is placed, not a moment later (a move
      // then could carry it to the other side of the figure).
      if (flagPick) {
        const arriving = labels.filter((entry) => entry.kind === "callout" && flagPick.has(entry.id) && !shownFlagIds.has(entry.id) && (!entry.cachedLocal || entry.anchorEpoch !== anchorEpoch));
        const pickable = arriving.length ? pickableMeshes() : [];
        // (one a frame in a filmed figure: the others follow at once after it)
        if (film.on && arriving.length > 1) { for (const entry of arriving.splice(1)) flagPick.delete(entry.id); invalidate(120); }
        if (pickable.length) { const camPos = camera.position.clone(); for (const entry of arriving) checkAnchor(entry, camPos, pickable); }
      }
      const mode = labelMode();
      const used = new Set();
      const usedSvg = new Set();
      const tmp = new THREE.Vector3();
      // Screen rect of the model.
      // On screen, the object is the box of its parts' sampled surface
      // points that are really drawn (a cut part's removed half left out),
      // so flag rows hug the silhouette.
      let mx0 = Infinity; let my0 = Infinity; let mx1 = -Infinity; let my1 = -Infinity;
      let vx0 = Infinity; let vy0 = Infinity; let vx1 = -Infinity; let vy1 = -Infinity;
      const inView = (s) => { if (s.x < -8 || s.y < -8 || s.x > width + 8 || s.y > height + 8) return; vx0 = Math.min(vx0, s.x); vx1 = Math.max(vx1, s.x); vy0 = Math.min(vy0, s.y); vy1 = Math.max(vy1, s.y); };
      const budget = sampleBudget();
      const strays = objectScene ? outlierParts() : new Set();
      const steady = new THREE.Matrix4();
      for (const record of parts.values()) {
        if ((!record.visible && !record.revealPending) || hiddenSet.has(record.id)) continue;
        if ((strays.has(record.id) && !carriesCue(record)) || (TRAVELLERS.has(record.spec.shape) && parts.size > 1)) continue;
        // (a part moving on its own counts where it rests: flag rows hold still)
        steadyMatrix(record, steady);
        // A generated figure (a helix, a molecule, a plot) counts by its box,
        // so flag rows stand clear of it too.
        if (SCIENCE_SHAPES.has(record.spec.shape) && record.spec.shape !== "text") {
          if (!record.ownScreenBox) record.ownScreenBox = ownBox(record);
          const own = record.ownScreenBox;
          if (own.isEmpty()) continue;
          for (let i = 0; i < 8; i += 1) {
            const s = toScreen(tmp.set(i & 1 ? own.max.x : own.min.x, i & 2 ? own.max.y : own.min.y, i & 4 ? own.max.z : own.min.z).applyMatrix4(steady));
            if (s.behind) continue;
            mx0 = Math.min(mx0, s.x); mx1 = Math.max(mx1, s.x); my0 = Math.min(my0, s.y); my1 = Math.max(my1, s.y);
          }
          continue;
        }
        const samples = silhouetteSamples(record, budget);
        for (const sample of samples) {
          tmp.copy(sample).applyMatrix4(steady);
          // (on the cut-away side: where the cut face shows it)
          if (record.cutPlane) { const d = record.cutPlane.distanceToPoint(tmp); if (d < 0) tmp.addScaledVector(record.cutPlane.normal, -d); }
          if (sectionOn && record.spec.cut !== false && sectionPlane.distanceToPoint(tmp) < 0) continue;
          const s = toScreen(tmp);
          if (s.behind) continue;
          mx0 = Math.min(mx0, s.x); mx1 = Math.max(mx1, s.x); my0 = Math.min(my0, s.y); my1 = Math.max(my1, s.y);
          if (film.cropped) inView(s);
        }
      }
      if (film.on) {
        noteCrop(mx0, my0, mx1, my1);
        // (what is in the picture, for the flag rows)
        if (film.cropped && Number.isFinite(vx0)) { mx0 = Math.max(0, vx0); my0 = Math.max(0, vy0); mx1 = Math.min(width, vx1); my1 = Math.min(height, vy1); }
      }
      if (Number.isFinite(mx0)) { mx0 -= 4; my0 -= 4; mx1 += 4; my1 += 4; }
      if (!Number.isFinite(mx0)) {
        labelBoxAge += 1;
        if (!labelBoxCache || !animating || labelBoxAge > 6) { labelBoxCache = visibleBox(); labelBoxAge = 0; }
        const box = labelBoxCache;
        for (let i = 0; i < 8; i += 1) {
          const s = toScreen(tmp.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z));
          mx0 = Math.min(mx0, s.x); mx1 = Math.max(mx1, s.x); my0 = Math.min(my0, s.y); my1 = Math.max(my1, s.y);
        }
      }
      const cx = (mx0 + mx1) / 2;
      const callouts = [];
      const pins = [];
      for (const entry of labels) {
        if (!labelAllowed(entry) || entry.clipped) continue;
        const world = anchorWorld(entry, tmp);
        if (sectionOn && recordOf(entry.partId)?.spec.cut !== false && sectionPlane.distanceToPoint(world) < -1e-6 && entry.kind !== "axis" && entry.kind !== "tick") continue;
        const s = toScreen(world);
        if (s.behind) continue;
        if (entry.anchorFrom) {
          const k = (nowMs() - entry.anchorFrom.at) / ANCHOR_SLIDE_MS;
          if (k >= 1) entry.anchorFrom = null;
          // (to a far spot it does not slide through the air: it fades in there)
          else if (Math.hypot(entry.anchorFrom.x - s.x, entry.anchorFrom.y - s.y) > 48) { entry.anchorFrom = null; entry.backAt = nowMs(); }
          else { const e = k * k * (3 - 2 * k); s.x = entry.anchorFrom.x + (s.x - entry.anchorFrom.x) * e; s.y = entry.anchorFrom.y + (s.y - entry.anchorFrom.y) * e; }
        }
        entry.sx = s.x; entry.sy = s.y;
        // A flag of a part that moves on its own (bobs, rocks, slides, is
        // driven) is laid out from where its anchor rests: the flag holds
        // still and only its leader's end follows the part.
        entry.lx = s.x; entry.ly = s.y;
        const record = recordOf(entry.partId);
        if (entry.kind === "callout" && record && movingPart(record)) {
          const rest = toScreen(world.clone().applyMatrix4(steadyMatrix(record, new THREE.Matrix4()).multiply(new THREE.Matrix4().copy(record.node.matrixWorld).invert())));
          if (!rest.behind) { entry.lx = rest.x; entry.ly = rest.y; }
        }
        if (entry.kind === "callout") callouts.push(entry);
        else pins.push(entry);
      }
      // Ticks, axis names, signs and pins sit at their anchors. In a flag
      // figure the model's own small text tags (3′, 5′, +, −) are thinned
      // like flags: at most four, none within CROWD of a flag's anchor or of
      // another tag (the latest built first); the rest wait.
      if (film.cropped) for (let i = pins.length - 1; i >= 0; i -= 1) { const { sx, sy } = pins[i]; if (sx < 24 || sy < 20 || sx > width - 24 || sy > height - 14) pins.splice(i, 1); }
      if (mode === "flags") {
        const flagSpots = callouts.filter((entry) => flagPick?.has?.(entry.id)).map((entry) => [entry.sx, entry.sy]);
        const kept = [];
        const tags = pins.filter((entry) => entry.kind === "pin" && !entry.sub).sort((a, b) => (recordOf(b.partId)?.bornAt ?? 0) - (recordOf(a.partId)?.bornAt ?? 0) || b.order - a.order);
        const near = (entry, list, r) => list.some(([x, y]) => Math.hypot(x - entry.sx, y - entry.sy) < r);
        for (const entry of tags) {
          if (kept.length < 4 && !near(entry, flagSpots, 30) && !near(entry, kept.map((item) => [item.sx, item.sy]), 34)) { kept.push(entry); continue; }
          pins.splice(pins.indexOf(entry), 1);
        }
      }
      const placedPins = [];
      for (const entry of pins) {
        const el = labelElement(entry);
        used.add(entry.id);
        const w = measureLabel(entry);
        const h = entry.kind === "tick" ? 18 : entry.kind === "readout" ? 27 : 22;
        let x = entry.sx - w / 2;
        let y = entry.sy - h / 2;
        if (entry.kind === "readout") {
          // Up and to the right of what it follows, kept inside the frame.
          if (!entry.text) { used.delete(entry.id); continue; }
          x = clamp(entry.sx + 18, 6, width - w - 6);
          y = clamp(entry.sy - h - 16, Math.max(6, reserve.top - 6), height - h - Math.max(6, reserve.bottom));
          placedPins.push({ x, y, w, h });
        } else if (entry.kind === "pin") {
          y = entry.sy - h - 8;
          for (let tries = 0; tries < 8; tries += 1) {
            const hit = placedPins.find((p) => x < p.x + p.w + 4 && x + w + 4 > p.x && y < p.y + p.h + 3 && y + h + 3 > p.y);
            if (!hit) break;
            y = hit.y - h - 4;
          }
          placedPins.push({ x, y, w, h });
        }
        el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
        el.classList.toggle("is-dim", Boolean(entry.occluded) && entry.kind !== "tick" && entry.kind !== "pin");
        el.style.opacity = "";
      }
      if (mode === "flags") {
        legend.hidden = true;
        lastFlagObject = [mx0, my0, mx1, my1].map(Math.round);
        layoutFlags(callouts, { x0: mx0, y0: my0, x1: mx1, y1: my1 }, used, usedSvg);
      } else if (mode === "legend") {
        legend.hidden = !callouts.length;
        const sorted = callouts.slice().sort((a, b) => a.order - b.order);
        legend.style.bottom = `${controlsHeight()}px`;
        const html = sorted.map((entry, i) => `<span><b>${i + 1}</b>${esc(entry.text)}</span>`).join("");
        if (legend.dataset.html !== html) { legend.innerHTML = html; legend.dataset.html = html; }
        const marks = [];
        sorted.forEach((entry, i) => {
          const el = labelElement({ ...entry, id: `${entry.id}#n`, kind: "num", text: String(i + 1) });
          used.add(`${entry.id}#n`);
          // Markers that would sit on each other move to the nearest free spot
          // around their part (a short line keeps them pointing at it).
          const RING = [[0, 0], [24, 0], [-24, 0], [0, -24], [0, 24], [24, -24], [-24, -24], [24, 24], [-24, 24], [48, 0], [-48, 0], [0, -48]];
          const spot = RING.find(([dx, dy]) => !marks.some((m) => Math.hypot(m.x - (entry.sx + dx), m.y - (entry.sy + dy)) < 23)) || RING[RING.length - 1];
          const x = entry.sx + spot[0]; const y = entry.sy + spot[1];
          marks.push({ x, y });
          el.style.transform = `translate(${Math.round(x - 11)}px, ${Math.round(y - 11)}px)`;
          el.classList.toggle("is-dim", Boolean(entry.occluded));
          if (spot[0] || spot[1]) {
            const tick = svgNode(`${entry.id}:nline`, "line");
            usedSvg.add(`${entry.id}:nline`);
            tick.setAttribute("x1", entry.sx.toFixed(1)); tick.setAttribute("y1", entry.sy.toFixed(1));
            tick.setAttribute("x2", (x - (spot[0] ? Math.sign(spot[0]) * 10 : 0)).toFixed(1)); tick.setAttribute("y2", (y - (spot[1] ? Math.sign(spot[1]) * 10 : 0)).toFixed(1));
            tick.setAttribute("stroke", overlay ? "rgba(250,250,250,0.9)" : "rgba(236,236,236,0.6)");
            tick.setAttribute("stroke-width", "1.3");
          }
        });
      } else {
        legend.hidden = true;
        if (mode === "pins") {
          for (const entry of callouts) {
            const el = labelElement(entry);
            el.classList.add("is-pin");
            used.add(entry.id);
            const w = measureLabel(entry);
            el.style.transform = `translate(${Math.round(entry.sx - w / 2)}px, ${Math.round(entry.sy - 34)}px)`;
          }
        } else if (callouts.length) {
          // Textbook callouts: two columns beside the model, leader lines in.
          const left = []; const right = [];
          for (const entry of callouts) (entry.sx < cx ? left : right).push(entry);
          if (callouts.length === 1) { right.push(...left.splice(0)); }
          const top = Math.max(8, reserve.top - 4);
          const bottom = height - Math.max(8, reserve.bottom);
          // Columns are evened out with tags near the middle; a tag whose
          // part is far to one side only crosses over the model when its
          // own column has no room left.
          const room = Math.max(1, Math.floor((bottom - top) / 40));
          const balance = () => {
            while (Math.abs(left.length - right.length) > Math.max(1, Math.round(callouts.length * 0.25))) {
              const [from, to] = left.length > right.length ? [left, right] : [right, left];
              from.sort((a, b) => Math.abs(a.sx - cx) - Math.abs(b.sx - cx));
              if (Math.abs(from[0].sx - cx) > width * 0.12 && from.length <= room) break;
              to.push(from.shift());
            }
          };
          if (callouts.length > 1) balance();
          const place = (list, side) => {
            list.sort((a, b) => a.sy - b.sy);
            const gap = 7;
            for (const entry of list) measureLabel(entry);
            const hs = list.map((entry) => entry.h || 30);
            const ys = list.map((entry) => entry.sy);
            for (let i = 0; i < ys.length; i += 1) ys[i] = Math.max(ys[i], top + hs[i] / 2, i ? ys[i - 1] + (hs[i - 1] + hs[i]) / 2 + gap : -Infinity);
            for (let i = ys.length - 1; i >= 0; i -= 1) ys[i] = Math.min(ys[i], bottom - hs[i] / 2, i < ys.length - 1 ? ys[i + 1] - (hs[i + 1] + hs[i]) / 2 - gap : Infinity);
            for (let i = 0; i < ys.length; i += 1) ys[i] = Math.max(ys[i], top + hs[i] / 2);
            const widest = Math.max(0, ...list.map(measureLabel));
            const edge = side === "left" ? Math.max(mx0 - 30, widest + 14) : Math.min(mx1 + 30, width - widest - 14);
            list.forEach((entry, i) => {
              const el = labelElement(entry);
              el.classList.toggle("is-left", side === "left");
              used.add(entry.id);
              const w = measureLabel(entry);
              const y = ys[i];
              const h = hs[i];
              let x = side === "left" ? edge - w : edge;
              x = clamp(x, 6, width - w - 6);
              el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y - h / 2)}px)`;
              el.classList.toggle("is-dim", Boolean(entry.occluded));
              const lineEnd = side === "left" ? x + w + 6 : x - 6;
              const elbow = side === "left" ? lineEnd + 14 : lineEnd - 14;
              const path = svgNode(`${entry.id}:line`, "polyline");
              usedSvg.add(`${entry.id}:line`);
              const elbowX = side === "left" ? Math.min(elbow, entry.sx) : Math.max(elbow, entry.sx);
              path.setAttribute("points", `${entry.sx.toFixed(1)},${entry.sy.toFixed(1)} ${elbowX.toFixed(1)},${y.toFixed(1)} ${lineEnd.toFixed(1)},${y.toFixed(1)}`);
              path.setAttribute("fill", "none");
              // Over the screen the page behind can be light or dark (or the
              // overlay's graphite card): a light line with a dark halo reads on all.
              path.setAttribute("stroke", overlay ? (entry.occluded ? "rgba(250,250,250,0.45)" : "rgba(250,250,250,0.95)") : entry.occluded ? "rgba(236,236,236,0.24)" : "rgba(236,236,236,0.62)");
              path.setAttribute("stroke-width", overlay ? "1.6" : "1.3");
              path.setAttribute("stroke-linejoin", "round");
              const dot = svgNode(`${entry.id}:dot`, "circle");
              usedSvg.add(`${entry.id}:dot`);
              dot.setAttribute("cx", entry.sx.toFixed(1));
              dot.setAttribute("cy", entry.sy.toFixed(1));
              dot.setAttribute("r", "4.2");
              dot.setAttribute("fill", entry.occluded ? "rgba(236,236,236,0.5)" : "#ffffff");
              dot.setAttribute("stroke", "rgba(23,24,26,0.92)");
              dot.setAttribute("stroke-width", "2.2");
              entry.layout = { x, y: y - h / 2, w, h, side, line: [entry.sx, entry.sy, elbowX, y, lineEnd, y] };
            });
          };
          place(left, "left");
          place(right, "right");
        }
      }
      for (const [id, el] of labelEls) {
        const show = used.has(id);
        el.hidden = !show;
      }
      for (const [id, el] of svgEls) el.style.display = usedSvg.has(id) ? "" : "none";
    }

    // At rest: decide which anchors are hidden behind other parts, and pull
    // automatic anchors onto the visible surface of their part.
    const raycaster = new THREE.Raycaster();
    // Hits on geometry the cut has removed, or on ghosted (x-ray) parts, don't count.
    function firstRealHit(hits) {
      for (const hit of hits) {
        const partId = hit.object.userData.partId;
        const record = parts.get(partId);
        if (sectionOn && record?.spec.cut !== false && sectionPlane.distanceToPoint(hit.point) < 0) continue;
        // The half a cutaway has taken away hides nothing.
        if (record?.cutPlane && record.cutPlane.distanceToPoint(hit.point) < 0) continue;
        if (hit.object.userData.isCap) continue;
        if (xrayKeep && !xrayKeep.has(partId)) continue;
        return cutFaceBefore(hit.distance) || hit;
      }
      return cutFaceBefore(raycaster.far);
    }
    // A solid's cut face is a picture on a plane, which no ray meets: asked of
    // the solid itself, or a flag pointed through one part's cut at another.
    function cutFaceBefore(distance) {
      let first = null;
      if (!solidView?.solids.size) return null;
      for (const solid of solidView.solids) {
        const { record } = solid;
        if (!record.visible || record.preview || record.heavy || parts.get(record.id) !== record || (xrayKeep && !xrayKeep.has(record.id))) continue;
        for (const plane of [record.cutPlane, sectionOn && record.spec.cut !== false ? sectionPlane : null]) {
          if (!plane || plane.normal.dot(raycaster.ray.direction) < 1e-4 || plane.distanceToPoint(raycaster.ray.origin) > 0) continue;
          const at = raycaster.ray.distanceToPlane(plane);
          if (at == null || at > Math.min(distance, first?.distance ?? Infinity) - 1e-4) continue;
          const point = raycaster.ray.at(at, new THREE.Vector3());
          if ([record.cutPlane, sectionOn && record.spec.cut !== false ? sectionPlane : null].some((other) => other && other !== plane && other.distanceToPoint(point) < 0)) continue;
          if (solidView.fills(solid, point)) first = { distance: at, point, object: { userData: { partId: record.id, cutFace: true } } };
        }
      }
      return first;
    }

    // A point on the part's own surface that the camera can see, preferring
    // ones near the middle of the part: rays to sampled vertices, nearest
    // first. Parts the cut has removed report clipped.
    // prev: where the anchor was (a point near it is kept, so a flag's leader
    // does not hop across a big part as the figure turns).
    // avoid: screen points of other parts' anchors; a point of this part
    // away from them is taken, so leaders do not fan into one spot.
    // On a fused solid a flag stands well inside the largest patch of its
    // region that can be seen (a hollow's wall before the body's skin), not
    // on the border where two colours meet.
    function patchPoint(record, camPos, pickable, drawn, crowded, prev, size) {
      const seen = [];
      let sliver = null;
      const point = new THREE.Vector3(); const normal = new THREE.Vector3();
      // Where a cutaway shows its section: on the cut face, like the drawing in a textbook.
      const spot = record.region && !record.region.cavity ? solidView.cutSpot(record) : null;
      if (spot) {
        const away = spot.point.clone().sub(camPos); const distance = away.length();
        raycaster.set(camPos, away.normalize());
        const hit = spot.normal.dot(away) < -0.1 ? firstRealHit(raycaster.intersectObjects(pickable, false)) : { distance: 0 };
        const centre = toScreen(spot.point); const rim = toScreen(spot.rim);
        if ((!hit || hit.distance > distance - size * 0.01) && Math.hypot(centre.x - rim.x, centre.y - rim.y) > 5) {
          // (a sliver of it on the cut, the root of a vessel whose arch stands whole behind, is not where to point)
          const box = drawnBox(record); const low = toScreen(box.min); const high = toScreen(box.max);
          if (Math.hypot(centre.x - rim.x, centre.y - rim.y) > Math.hypot(high.x - low.x, high.y - low.y) * 0.055) return spot.point;
          sliver = spot.point;
        }
      }
      const total = record.meshes.reduce((sum, mesh) => sum + (mesh.visible ? mesh.geometry.index.count : 0), 0);
      const stride = Math.max(3, Math.floor(total / 90 / 3) * 3 + 3);
      let at = stride >> 1;
      for (const mesh of record.meshes) {
        if (!mesh.visible || !pickable.includes(mesh)) continue;
        const index = mesh.geometry.index; const pos = mesh.geometry.getAttribute("position"); const nor = mesh.geometry.getAttribute("normal");
        for (; at < index.count; at += stride) {
          const i = index.getX(at);
          point.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
          normal.fromBufferAttribute(nor, i).transformDirection(mesh.matrixWorld);
          const away = point.clone().sub(camPos).normalize();
          if (normal.dot(away) > -0.12 || !drawn(point)) continue;
          raycaster.set(camPos, away);
          const hit = firstRealHit(raycaster.intersectObjects(pickable, false));
          if (hit && owns(hit.object, record.id) && hit.point.distanceTo(point) < size * 0.05) seen.push({ point: point.clone(), s: toScreen(point), kind: mesh.userData.solidKind, weight: -normal.dot(away) });
        }
        at -= index.count;
      }
      if (!seen.length) return sliver;
      // One kind of surface only: between a hollow and its cut wall lies their border.
      const counts = { inside: 0, skin: 0, body: 0, section: 0 };
      for (const item of seen) counts[item.kind] += item.weight * (item.kind === "inside" ? 2.2 : item.kind === "section" ? 0.6 : 1);
      const kind = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
      seen.splice(0, seen.length, ...seen.filter((item) => item.kind === kind));
      const gap = Math.max(10, Math.min(26, Math.min(width, height) * 0.035));
      const was = prev ? toScreen(prev) : null;
      for (const a of seen) {
        a.score = 0;
        for (const b of seen) a.score += b.weight * Math.exp(-(((a.s.x - b.s.x) ** 2 + (a.s.y - b.s.y) ** 2) / (gap * gap * 4)));
        if (was) a.score *= 1 + 0.5 * Math.exp(-(((a.s.x - was.x) ** 2 + (a.s.y - was.y) ** 2) / (gap * gap)));
        a.score /= 1 + crowded(a.point) * 0.03;
      }
      seen.sort((a, b) => b.score - a.score);
      // Of the best few, the one with the most of its own surface round it.
      const picks = []; for (const a of seen) { if (picks.length >= 7) break; if (!picks.some((b) => Math.hypot(a.s.x - b.s.x, a.s.y - b.s.y) < gap * 0.6)) picks.push(a); }
      let best = null; let most = -Infinity;
      const ndc = new THREE.Vector2();
      for (const [order, a] of picks.entries()) {
        let round = 0;
        for (let k = 0; k < 12; k += 1) {
          const r = k < 6 ? gap * 0.6 : gap * 1.3; const t = ((k % 6) + (k < 6 ? 0 : 0.5)) * (Math.PI / 3);
          ndc.set(((a.s.x + Math.cos(t) * r) / width) * 2 - 1, 1 - ((a.s.y + Math.sin(t) * r) / height) * 2);
          raycaster.setFromCamera(ndc, camera);
          const hit = firstRealHit(raycaster.intersectObjects(pickable, false));
          if (hit && owns(hit.object, record.id) && hit.object.userData.solidKind === kind) round += k < 6 ? 1.5 : 1;
        }
        const score = round + (a.score / (seen[0].score || 1)) * 4 - order * 0.05;
        if (score > most) { most = score; best = a; }
      }
      return best.point;
    }

    function visiblePointOn(record, camPos, pickable, prev = null, avoid = null) {
      record = standIn(record);
      const box = drawnBox(record);
      if (box.isEmpty() && record.region) box.expandByPoint(record.node.localToWorld(new THREE.Vector3(...record.region.centre)));
      const center = box.getCenter(new THREE.Vector3());
      const size = Math.max(1e-6, box.getSize(new THREE.Vector3()).length());
      const candidates = [center.clone()];
      const v = new THREE.Vector3();
      const m = new THREE.Matrix4();
      for (const mesh of record.meshes) {
        if (!mesh.visible || candidates.length > 90) continue;
        const pos = mesh.geometry?.getAttribute?.("position");
        if (!pos) continue;
        if (mesh.userData.rayData) {
          // A solid's regions share their vertices: only this one's are its own.
          const index = mesh.geometry.index; const stride = Math.max(3, Math.floor(index.count / (record.region ? 60 : 24)));
          for (let i = 0; i < index.count && candidates.length <= 90; i += stride) candidates.push(new THREE.Vector3().fromBufferAttribute(pos, index.getX(i)).applyMatrix4(mesh.matrixWorld));
          continue;
        }
        const step = Math.max(1, Math.floor(pos.count / 28));
        for (let i = 0; i < pos.count && candidates.length <= 90; i += step) {
          v.fromBufferAttribute(pos, i);
          if (mesh.isInstancedMesh) { mesh.getMatrixAt(i % Math.max(1, mesh.count), m); v.applyMatrix4(m); }
          candidates.push(v.clone().applyMatrix4(mesh.matrixWorld));
        }
      }
      // A see-through part (glass, ghost, low opacity) is never hit by the
      // rays: its anchor is a point of its own drawn surface that no solid
      // part covers, never its middle (empty air inside a shell).
      const seeThrough = !record.solids.some((mesh) => pickable.includes(mesh));
      const drawn = (point) => !(sectionOn && record.spec.cut !== false && sectionPlane.distanceToPoint(point) < 0) && !(record.cutPlane && record.cutPlane.distanceToPoint(point) < 0);
      // Points on the half a cutaway or the section removed are not drawn.
      const kept = candidates.filter((point, i) => drawn(point) && !(seeThrough && i === 0 && candidates.length > 1));
      if (!kept.length) return { point: center, clipped: true };
      const crowded = (point) => {
        if (!avoid?.length) return 0;
        const s = toScreen(point);
        let near = 0;
        for (const [x, y] of avoid) { const d = Math.hypot(s.x - x, s.y - y); if (d < ANCHOR_GAP) near += ANCHOR_GAP - d; }
        return near;
      };
      const cost = (point) => point.distanceTo(camPos) + point.distanceTo(center) * 0.9 + (prev ? point.distanceTo(prev) * 1.5 : 0) + crowded(point) * size * 0.08;
      if (record.solid) { const point = patchPoint(record, camPos, pickable, drawn, crowded, prev, size); if (point) return { point, clipped: false }; }
      kept.sort((a, b) => cost(a) - cost(b));
      const blockers = new Map();
      for (const candidate of kept.slice(0, 18)) {
        raycaster.set(camPos, candidate.clone().sub(camPos).normalize());
        const hit = firstRealHit(raycaster.intersectObjects(pickable, false));
        if (hit && owns(hit.object, record.id) && hit.point.distanceTo(candidate) < size * 0.08) return { point: hit.point.clone(), clipped: false };
        if (hit && owns(hit.object, record.id) && candidate === kept[0]) return { point: hit.point.clone(), clipped: false };
        if (seeThrough && (!hit || hit.distance > candidate.distanceTo(camPos) - size * 0.02)) return { point: candidate.clone(), clipped: false };
        if (hit && !owns(hit.object, record.id)) blockers.set(hit.object.userData.partId, (blockers.get(hit.object.userData.partId) || 0) + 1);
      }
      // Nothing of it can be seen: another part hides all of it (a gear in a
      // closed shell). Its flag must not land on that part.
      const blocker = [...blockers.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
      // A cavity in a closed solid, or a patch on its far side: the flag
      // points at the solid's skin in front of it, as on a drawing.
      if (record.region && (!blocker || blocker === record.owner.id)) {
        const middle = record.node.localToWorld(new THREE.Vector3(...record.region.centre));
        if (drawn(middle) || record.region.cavity === false) {
          raycaster.set(camPos, middle.sub(camPos).normalize());
          const hit = firstRealHit(raycaster.intersectObjects(pickable, false));
          if (hit && hit.object.userData.partId === record.owner.id) return { point: hit.point.clone(), clipped: false, over: true };
        }
        return { point: kept[0], clipped: false, hidden: true, blocker: null };
      }
      return { point: kept[0], clipped: false, hidden: true, blocker };
    }

    // Anchors found for one camera, cut or explode are found again after a change.
    // Each label remembers the epoch its anchor was found in.
    let anchorEpoch = 0;
    function forgetAnchors() {
      anchorEpoch += 1;
    }

    // An anchor that moves to another point of its part (the figure turned,
    // another leader was too close) slides there on screen rather than jumping.
    const ANCHOR_SLIDE_MS = 320;
    function moveAnchor(entry, local) {
      // (from where it was a moment ago, not from where it stood in an earlier picture)
      if (entry.cachedLocal && entry.layout?.flag && Number.isFinite(entry.sx) && nowMs() - (entry.drawnAt || 0) < 150) { entry.anchorFrom = { x: entry.sx, y: entry.sy, at: nowMs() }; invalidate(ANCHOR_SLIDE_MS + 60); }
      entry.cachedLocal = local;
      holdToSkin(entry);
    }
    // An anchor on a solid is remembered by the skin under it, so it rides
    // along when a region beats or bends.
    function holdToSkin(entry) {
      entry.skin = null;
      const record = recordOf(entry.partId);
      if (!record?.solid || !entry.cachedLocal || record.spinQuat.w < 1 - 1e-9) return;
      const solid = record.solid; const P = solid.positions; const { x, y, z } = entry.cachedLocal;
      let best = Infinity; let vertex = -1;
      for (const mesh of record.meshes) { const index = mesh.geometry.index?.array; if (!index) continue; for (let i = 0; i < index.length; i += 2) { const o = index[i] * 3; const d = (P[o] - x) ** 2 + (P[o + 1] - y) ** 2 + (P[o + 2] - z) ** 2; if (d < best) { best = d; vertex = index[i]; } } }
      if (vertex >= 0) entry.skin = { solid, vertex, offset: new THREE.Vector3(x - P[vertex * 3], y - P[vertex * 3 + 1], z - P[vertex * 3 + 2]) };
    }
    let lastRestCheck = 0;
    function onRest(from = 0) {
      if (destroyed) return;
      // Mid-transition answers would be wrong (the cut is still sweeping in).
      if (tweens.size || shotMoving(nowMs())) { clearTimeout(restTimer); restTimer = setTimeout(onRest, 180); return; }
      lastRestCheck = nowMs();
      const camPos = camera.position.clone();
      const pickable = pickableMeshes();
      if (!pickable.length) return;
      const tmp = new THREE.Vector3();
      let changed = false;
      for (let i = from; i < labels.length; i += 1) {
        const entry = labels[i];
        // (while a figure is filmed something always moves: a few flags a turn,
        // so looking for their points holds up no frame)
        if (film.on && i > from && nowMs() - lastRestCheck > 8) { if (changed) layoutLabels(); clearTimeout(restTimer); restTimer = setTimeout(() => onRest(i), 24); return; }
        if (entry.kind === "tick" || entry.kind === "axis") continue;
        // A flag held back because its part was hidden or cut away is never
        // picked, so it is looked at again here after a change (the part had
        // not landed yet, the cut or the camera moved): it may show now.
        const recheck = entry.clipped && entry.kind === "callout" && entry.anchorEpoch !== anchorEpoch && labelEligible(entry);
        if (!recheck && !labelAllowed(entry)) continue;
        if (checkAnchor(entry, camPos, pickable, tmp)) changed = true;
      }
      if (spreadAnchors(camPos, pickable)) changed = true;
      if (changed) layoutLabels();
    }
    function pickableMeshes() {
      const pickable = [];
      for (const record of parts.values()) if (record.visible && !record.heavy && !record.preview) for (const mesh of record.solids) if (mesh.visible) pickable.push(mesh);
      return pickable;
    }
    // A label's anchor: a point of its part the camera can see (found again
    // after a change, near where it was), and whether something covers it.
    function checkAnchor(entry, camPos, pickable, tmp = new THREE.Vector3()) {
      let changed = false;
      const record = recordOf(entry.partId);
      // (a built-in anchor, an arrow's tip, hidden behind another part gives
      // way to a point of the part the camera sees: anchorFree)
      const auto = !entry.local && (!record.anchor || entry.anchorFree) && entry.kind === "callout";
      if (auto && (!entry.cachedLocal || entry.anchorEpoch !== anchorEpoch)) {
        // Found again after a change: near where it was, sliding there.
        const prev = entry.cachedLocal ? anchorWorld(entry, tmp).clone() : null;
        const found = visiblePointOn(record, camPos, pickable, prev);
        const local = record.node.worldToLocal(found.point.clone()).applyQuaternion(record.spinQuat);
        entry.over = Boolean(found.over);
        if (!entry.cachedLocal) { entry.cachedLocal = local; holdToSkin(entry); } else if (local.distanceTo(entry.cachedLocal) > 1e-6) moveAnchor(entry, local);
        entry.anchorEpoch = anchorEpoch;
        // Hidden whole: its flag waits (never on the part that hides it); a
        // closed housing round it is opened and the anchor found again.
        if (found.hidden && !film.close) openBlocker(found.blocker, record); // (in a close shot it may only be hidden from that side)
        entry.clipped = found.clipped || Boolean(found.hidden);
        changed = true;
      }
      let point = anchorWorld(entry, tmp).clone();
      let dir = point.clone().sub(camPos);
      let distance = dir.length();
      raycaster.set(camPos, dir.normalize());
      raycaster.far = distance + 1e-3;
      let hit = firstRealHit(raycaster.intersectObjects(pickable, false));
      raycaster.far = Infinity;
      const eps = Math.max(0.02, distance * 0.012);
      const covers = (found) => Boolean(found && found.distance < distance - eps && !owns(found.object, entry.partId) && !(entry.over && found.object.userData.partId === baseId(entry.partId)));
      let occluded = covers(hit);
      const backside = Boolean(hit && owns(hit.object, entry.partId) && hit.distance < distance - eps * 2);
      if (auto && (occluded || backside)) {
        // The camera moved round: find a point of the part it can see now.
        const found = visiblePointOn(record, camPos, pickable, point);
        const local = record.node.worldToLocal(found.point.clone()).applyQuaternion(record.spinQuat);
        if (!entry.cachedLocal || local.distanceTo(entry.cachedLocal) > 1e-6) {
          moveAnchor(entry, local);
          if (found.hidden && !film.close) openBlocker(found.blocker, record); // (in a close shot it may only be hidden from that side)
          entry.clipped = found.clipped || Boolean(found.hidden);
          changed = true;
          point = anchorWorld(entry, tmp).clone();
          dir = point.clone().sub(camPos);
          distance = dir.length();
          raycaster.set(camPos, dir.normalize());
          raycaster.far = distance + 1e-3;
          hit = firstRealHit(raycaster.intersectObjects(pickable, false));
          raycaster.far = Infinity;
          entry.over = Boolean(found.over);
          occluded = covers(hit);
        }
      }
      if (occluded && !auto && !entry.local && record.anchor && entry.kind === "callout" && !entry.anchorFree && !TRAVELLERS.has(record.spec.shape)) {
        entry.anchorFree = true;
        entry.cachedLocal = null;
        checkAnchor(entry, camPos, pickable, tmp);
        return true;
      }
      if (occluded !== Boolean(entry.occluded)) { entry.occluded = occluded; changed = true; }
      return changed;
    }

    // Anchors of different parts that land within a few pixels of one
    // another (leaders fanning into one spot): the bigger part's anchor
    // moves to another visible point of it, away from the rest. Small parts
    // keep theirs (they have nowhere else to go).
    const ANCHOR_GAP = 26;
    function spreadAnchors(camPos, pickable) {
      const tmp = new THREE.Vector3();
      const shown = labels.filter((entry) => entry.kind === "callout" && labelAllowed(entry) && !entry.clipped && recordOf(entry.partId));
      const sizeOf = (entry) => { const record = recordOf(entry.partId); if (!record.ownScreenBox) record.ownScreenBox = ownBox(record); return record.ownScreenBox.isEmpty() ? 0 : record.ownScreenBox.getSize(tmp).length(); };
      const movable = (entry) => !entry.local && !recordOf(entry.partId).anchor;
      const order = shown.slice().sort((a, b) => (movable(a) - movable(b)) || sizeOf(a) - sizeOf(b));
      const placed = [];
      let changed = false;
      for (const entry of order) {
        let s = toScreen(anchorWorld(entry, tmp));
        if (!s.behind && movable(entry) && placed.some(([x, y]) => Math.hypot(x - s.x, y - s.y) < ANCHOR_GAP)) {
          const record = recordOf(entry.partId);
          const found = visiblePointOn(record, camPos, pickable, null, placed);
          if (!found.clipped) {
            const local = record.node.worldToLocal(found.point.clone()).applyQuaternion(record.spinQuat);
            if (!entry.cachedLocal || local.distanceTo(entry.cachedLocal) > 1e-6) { moveAnchor(entry, local); changed = true; }
            s = toScreen(anchorWorld(entry, tmp));
          }
        }
        if (!s.behind) placed.push([s.x, s.y]);
      }
      return changed;
    }

    // ------------------------------------------------------------ toolbar & params
    let toolbar = null;
    let paramsPanel = null;
    const buttons = {};
    const sliders = {};
    function buildToolbar() {
      const partCount = [...parts.values()].filter((record) => !record.parent).length;
      const movable = [...parts.values()].filter((record) => record.explodeVector.lengthSq() > 1e-9).length;
      const hasSolids = [...parts.values()].some((record) => record.solids.length && record.spec.cut !== false);
      const hasLabels = labels.some((entry) => entry.kind === "callout");
      const hasAnim = animations.length > 0 || importedClips.length > 0 || [...parts.values()].some((record) => record.dependsOnT);
      const wanted = spec.controls || ["reset", movable >= 2 ? "explode" : null, hasSolids ? "section" : null, partCount >= 2 ? "xray" : null, hasLabels ? "labels" : null, hasAnim ? "play" : null].filter(Boolean);
      if (!wanted.length) return;
      toolbar = doc.createElement("div");
      toolbar.className = "r3-toolbar";
      toolbar.setAttribute("role", "toolbar");
      toolbar.setAttribute("aria-label", "3D view controls");
      const titles = { reset: "Reset view", explode: "Exploded view", section: "Cut away (inner view)", xray: "X-ray view", labels: "Labels", play: "Pause", rotate: "Auto-rotate" };
      wanted.forEach((name, index) => {
        if (index === 1 && wanted[0] === "reset") { const sep = doc.createElement("span"); sep.className = "r3-sep"; toolbar.appendChild(sep); }
        const button = doc.createElement("button");
        button.type = "button";
        button.dataset.act = name;
        button.title = titles[name] || name;
        button.setAttribute("aria-label", titles[name] || name);
        button.innerHTML = name === "play" ? ICONS.pause : ICONS[name];
        toolbar.appendChild(button);
        buttons[name] = button;
        if (name === "explode" || name === "section") {
          const slider = doc.createElement("input");
          slider.type = "range";
          slider.min = "0"; slider.max = "1"; slider.step = "0.01";
          slider.hidden = true;
          slider.setAttribute("aria-label", name === "explode" ? "Explode amount" : "Cut position");
          toolbar.appendChild(slider);
          sliders[name] = slider;
          slider.addEventListener("input", () => {
            const value = Number(slider.value);
            if (name === "explode") { explodeTarget = value; explodeAmount = value; applyTransforms(); invalidate(120); }
            else {
              const box = sectionDefaults().box;
              const axisWorld = sectionAxis.clone().transformDirection(world.matrixWorld);
              const lo = Math.min(box.min.dot(axisWorld), box.max.dot(axisWorld));
              const hi = Math.max(box.min.dot(axisWorld), box.max.dot(axisWorld));
              sectionAt = lo + (hi - lo) * value;
              sectionPlane.constant = sectionAt;
              invalidate(120);
            }
          });
        }
      });
      toolbar.addEventListener("click", (event) => {
        const act = event.target.closest?.("button")?.dataset.act;
        if (!act) return;
        if (act === "reset") reset();
        else if (act === "explode") ownLook(() => applyState({ explode: explodeTarget > 0.01 ? 0 : 1 }));
        else if (act === "section") ownLook(() => applyState({ section: sectionWanted ? false : { enabled: true } }));
        else if (act === "xray") applyState({ xray: xrayKeep ? false : true });
        else if (act === "labels") { if (flagsMode() && labelsOn && !userAllFlags && labels.filter((entry) => entry.kind === "callout").length > flagBudget()) { userAllFlags = true; applyState({ labels: true }); } else if (recentOn && recentLabels) { recentOn = false; applyState({ labels: true }); } else { userAllFlags = false; applyState({ labels: !labelsOn }); } }
        else if (act === "play") {
          // Pause, play on, or (once everything has finished) play it again.
          const state = toolbarStateNow();
          if (state === "replay") replay();
          else { playing = state !== "pause"; if (playing) { lastFrame = nowMs(); touch(); } invalidate(); }
        }
        else if (act === "rotate") { autoRotate = !autoRotate; controls.autoRotate = autoRotate; invalidate(); }
        syncToolbar();
      });
      stage.appendChild(toolbar);
      syncToolbar();
    }

    // The play button: pause while something moves, play when paused,
    // replay when every timed animation has finished.
    function toolbarStateNow() {
      if (!importedClips.length && !animations.length && ![...parts.values()].some((record) => record.dependsOnT)) return "none";
      const motion = motionState();
      if (playing && (motion.finite || motion.ambient)) return "pause";
      const finished = animations.some((entry) => entry.started && !entry.loop && entry.type !== "spin" && entry.type !== "orbit");
      if (playing && finished && !motion.ambient) return "replay";
      return "play";
    }

    function syncToolbar() {
      if (!toolbar) return;
      const set = (name, on) => buttons[name]?.setAttribute("aria-pressed", String(Boolean(on)));
      set("explode", explodeTarget > 0.01);
      set("section", sectionWanted);
      set("xray", Boolean(xrayKeep));
      set("labels", labelsOn);
      set("rotate", autoRotate);
      toolbarState = toolbarStateNow();
      if (buttons.play) {
        const state = toolbarState === "none" ? "play" : toolbarState;
        if (buttons.play.dataset.state !== state) {
          buttons.play.dataset.state = state;
          buttons.play.innerHTML = ICONS[state];
          const title = { pause: "Pause", play: "Play", replay: "Play again" }[state];
          buttons.play.title = title;
          buttons.play.setAttribute("aria-label", title);
        }
      }
      if (sliders.explode) { sliders.explode.hidden = !(explodeTarget > 0.01) || width < 420; sliders.explode.value = String(clamp(explodeTarget, 0, 1)); }
      if (sliders.section) { sliders.section.hidden = !sectionWanted || width < 420; }
    }

    function buildParams() {
      const entries = Object.entries(spec.params || {});
      if (!entries.length) return;
      paramsPanel = doc.createElement("div");
      paramsPanel.className = "r3-params";
      for (const [name, def] of entries) {
        const row = doc.createElement("label");
        row.className = "r3-param";
        row.innerHTML = `<span>${esc(def.label || name)}</span><output></output><input type="range">`;
        const input = row.querySelector("input");
        const output = row.querySelector("output");
        input.min = String(def.min); input.max = String(def.max); input.step = String(def.step); input.value = String(params[name]);
        const show = () => { output.textContent = `${formatNumber(params[name])}${def.unit ? ` ${def.unit}` : ""}`; };
        show();
        input.addEventListener("input", () => { setParam(name, Number(input.value)); show(); });
        row.dataset.param = name;
        paramsPanel.appendChild(row);
      }
      stage.appendChild(paramsPanel);
    }

    let paramTimer = 0;
    function setParam(name, value) {
      if (!(name in params)) return;
      const def = spec.params[name];
      params[name] = clamp(Number(value), def.min, def.max);
      scope[name] = params[name];
      scope[name.toLowerCase()] = params[name];
      touch();
      const row = paramsPanel?.querySelector(`[data-param="${name}"]`);
      if (row) { row.querySelector("input").value = String(params[name]); row.querySelector("output").textContent = `${formatNumber(params[name])}${def.unit ? ` ${def.unit}` : ""}`; }
      // Motion that reads this param starts over with the new value.
      schedulePathRefresh(name);
      for (const record of parts.values()) {
        if (record.dependsOnT) scope.t = record.tStart == null ? 0 : Math.max(0, clock - record.tStart);
        if (record.dependsOnParams) record.transform();
        if (record.update) record.update(clock);
      }
      scope.t = clock;
      if (!playing && [...parts.values()].some((record) => record.dependsOnT && record.dependsOnParams)) { playing = true; lastFrame = nowMs(); }
      applyTransforms();
      // Geometry that depends on params is rebuilt after the slider settles.
      clearTimeout(paramTimer);
      paramTimer = setTimeout(() => {
        let rebuilt = false;
        for (const record of parts.values()) {
          if (record.rebuildSelf) { record.rebuildSelf(); rebuilt = true; }
          else if (record.rebuildOnParams) { rebuildGenerator(record); rebuilt = true; }
        }
        if (rebuilt) { refreshLook(); invalidate(150); }
      }, 40);
      invalidate(150);
    }

    function rebuildGenerator(record) {
      // Clear this part's own geometry and build it again with the new params.
      for (const child of [...record.node.children]) {
        if ([...parts.values()].some((other) => other.node === child)) continue;
        record.node.remove(child);
        child.traverse((object) => { object.geometry?.dispose?.(); });
      }
      record.meshes.length = 0; record.solids.length = 0; record.lines.length = 0; record.caps.length = 0; record.capsBuilt = false;
      for (let i = labels.length - 1; i >= 0; i -= 1) if (labels[i].partId === record.id && labels[i].sub) { labelEls.get(labels[i].id)?.remove(); labelEls.delete(labels[i].id); labels.splice(i, 1); }
      const part = record.spec;
      if (part.shape === "surface") buildSurface(part, record);
      else if (part.shape === "parametric") buildParametric(part, record);
      else if (part.shape === "curve") buildCurve(part, record);
      if (sectionOn) ensureCaps();
      if (part.shape === "surface") {
        world.updateMatrixWorld(true);
        for (const other of parts.values()) if (other.spec.on === record.id) other.transform();
        applyTransforms();
      }
    }

    // ------------------------------------------------------------ states & cues
    // (a region of a solid may be written in any spelling: "heart.Left ventricle", or "aorta" alone)
    function idsToSet(list) { return new Set((Array.isArray(list) ? list : [list]).map((id) => (parts.has(id) ? id : solidView?.find(String(id))?.id || null)).filter(Boolean)); }

    // A closed solid that holds two or more labelled parts (an engine block
    // around its piston, a fuselage around its fan, a heart around its
    // chambers) turns translucent, so what she names inside can be seen. A
    // part already cut open, a see-through one or an open shell is left alone.
    const HOUSING_SHAPES = new Set(["box", "cylinder", "sphere", "capsule", "lathe", "extrude", "shell", "loft", "blob", "vessel", "solid"]);
    // ------------------------------------------------------------ detail framing
    // An illustrator's enlarged detail view: while she names parts that are
    // small and close together inside a big figure (the gearbox and
    // generator in a nacelle on a tall tower, enzymes at a fork), the camera
    // moves in on them; when the sentence ends, or she names something big,
    // it goes back to the whole figure. Narrated figures only, never after
    // the learner took the camera.
    let detailBox = null;
    let detailCheckAt = 0;
    let detailTimer = 0;
    function detailTarget() {
      // The parts she is on now: flags shown, or named or built in this
      // sentence (a part hidden deep inside has no flag yet but is the subject).
      const since = narr ? narr.at - 400 : Infinity;
      const picked = labels.filter((entry) => {
        if (entry.kind !== "callout" || hiddenSet.has(baseId(entry.partId))) return false;
        const record = recordOf(entry.partId);
        if (!record || (!record.visible && !record.revealPending)) return false;
        return flagPick?.has?.(entry.id) || (entry.heat ?? -Infinity) >= since || Boolean(entry.pending && record.revealPending);
      });
      if (picked.length < 2) return null;
      const whole = visibleBox();
      if (whole.isEmpty()) return null;
      const wholeDiag = whole.getSize(new THREE.Vector3()).length();
      const small = new THREE.Box3();
      let count = 0;
      for (const entry of picked) {
        const record = recordOf(entry.partId);
        const box = ownBox(record);
        if (box.isEmpty()) continue;
        box.applyMatrix4(record.node.matrixWorld);
        if (box.getSize(new THREE.Vector3()).length() > wholeDiag * 0.5) continue;
        small.union(box);
        count += 1;
      }
      if (count < 2 || count < picked.length * 0.6 || small.isEmpty()) return null;
      return { box: small, ratio: small.getSize(new THREE.Vector3()).length() / wholeDiag, wholeDiag };
    }
    function updateDetail(force = false) {
      // (a filmed figure goes in on what she names shot by shot: see camera shots)
      if (film.on) return;
      if (!narrated || !objectScene || !booted || userMovedCamera || explodeTarget > 1e-3) return;
      const now = nowMs();
      if (!force && now < detailCheckAt) return;
      detailCheckAt = now + 600;
      const speaking = Boolean(narr) && now < narr.at + narr.ms + 250;
      const target = speaking ? detailTarget() : null;
      const keep = target && (target.ratio < 0.2 || (detailBox && target.ratio < 0.32));
      if (keep) {
        const centre = target.box.getCenter(new THREE.Vector3());
        const size = Math.max(target.ratio * target.wholeDiag * 2, target.wholeDiag * 0.28);
        if (detailBox && detailBox.getCenter(new THREE.Vector3()).distanceTo(centre) < size * 0.25) return;
        detailBox = new THREE.Box3().setFromCenterAndSize(centre, new THREE.Vector3(size, size, size));
        diagDetail.ins += 1;
        fit({ box: detailBox, tight: false, duration: 1000 });
      } else if (detailBox) {
        detailBox = null;
        diagDetail.outs += 1;
        fit({ duration: 1000 });
      }
    }
    const diagDetail = { ins: 0, outs: 0 };
    // When her sentence ends: the detail view goes back to the whole, and a
    // figure with nothing moving turns round a while (it never stands still).
    function afterSentence() {
      clearTimeout(detailTimer);
      if (!narr) return;
      const at = narr.at;
      detailTimer = setTimeout(() => {
        if (destroyed || !narr || narr.at !== at) return;
        updateDetail(true);
        if (turnState.enabled && !userMovedCamera && !film.close) bumpOrbit(9000);
        // (time for a next line to follow; then the whole figure, all its flags on it)
        if (film.on) detailTimer = setTimeout(() => { if (!destroyed && narr && narr.at === at) closeWide(); }, 650);
      }, Math.max(0, narr.at + narr.ms + 300 - nowMs()));
    }

    // ------------------------------------------------------------ assembly
    // The figure's parts as boxes in the model's own frame (the turntable's
    // turn left out), for the assembly checks (ren3d/assembly.js): what
    // touches the main body, what floats, what is too small to read. Paths,
    // flows, words, maths and concept scenes are not assemblies; parts that
    // orbit or wait at their "start" are apart on purpose.
    const ASSEMBLY_SKIP = new Set(["flow", "link", "arrow", "line", "curve", "text", "group", "axes", "grid", "field_lines", "surface", "parametric", "molecule", "lattice", "atom", "orbital", "planet", "protein", "block", "tokens", "stack", "tensor", "bars", "network"]);
    // Boxes in the model's frame, where the parts rest (a part popping in or
    // a step's move is not where it touches anything).
    function assemblyBoxes({ shownOnly = true } = {}) {
      world.updateMatrixWorld(true);
      const rel = new THREE.Matrix4();
      const out = [];
      for (const record of parts.values()) {
        const part = record.spec;
        if (ASSEMBLY_SKIP.has(part.shape) || !record.meshes.length || part.start) continue;
        if (shownOnly && (!record.visible || record.preview || hiddenSet.has(record.id))) continue;
        if (animations.some((entry) => entry.type === "orbit" && entry.targets.includes(record))) continue;
        const box = ownBox(record);
        if (box.isEmpty()) continue;
        box.applyMatrix4(restMatrix(record, rel));
        if (![box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z].every(Number.isFinite)) continue;
        out.push({ id: record.id, min: box.min.toArray(), max: box.max.toArray() });
      }
      return out;
    }
    function assemblyReport() {
      if (!Assembly || !objectScene) return null;
      const boxes = assemblyBoxes();
      const labelled = new Set([...parts.values()].filter((record) => record.spec.label).map((record) => record.id));
      const result = Assembly.report(boxes, { labelled });
      return { parts: result.parts, touching: result.touching, floating: result.floating.length, floatingIds: result.floating.slice(0, 12), clusters: result.clusters, tinyLabelled: result.tiny.length, tinyIds: result.tiny.slice(0, 12), fixes: assemblyFixes.slice(0, 24) };
    }
    const assemblyFixes = [];
    // Parts that move on their own (not just spin) are apart on purpose.
    function travellingIds(extra) {
      const out = new Set();
      for (const anim of [...(spec.animations || []), ...(extra || [])]) {
        if (!anim || anim.type === "spin") continue;
        for (const id of anim.parts || (anim.part ? [anim.part] : [])) out.add(id);
      }
      return out;
    }
    // Round, unit-less shapes (a protein, a cell, a particle, a bead) may be
    // drawn bigger to be read; measured hardware keeps its size.
    const GROWABLE = new Set(["sphere", "blob", "organelle", "capsule", "polyhedron", "torus"]);
    // The assembly checks applied to parts just built: a labelled round part
    // too small to read grows to 3% of the figure (2.5x at most), and a
    // cluster of new parts floating apart from the main assembly moves until
    // it touches it, unless floating is the figure's idea (planets, an
    // exploded view, a second object beside) — see ren3d/assembly.js.
    // At the start every part of the spec is known; a part a lesson builds
    // later may be joined by parts still to come, so then only a slip (a gap
    // under 6% of the figure) is closed.
    function settleAssembly(added, animated = null, first = false) {
      if (!Assembly || !objectScene || spec.assemble === false || !added.length) return;
      const fresh = new Set(added.map((record) => record.id));
      const travelling = travellingIds(animated);
      const boxes = assemblyBoxes({ shownOnly: false }).filter((box) => !travelling.has(box.id));
      if (boxes.length < 3) return;
      const whole = Assembly.diagonal(Assembly.union(boxes));
      let changed = false;
      for (const box of boxes) {
        const record = parts.get(box.id);
        if (!fresh.has(box.id) || !record?.spec.label || !GROWABLE.has(record.spec.shape) || record.spec.repeat || record.spec.on) continue;
        const scale = Assembly.readableScale(Assembly.diagonal(box), whole);
        if (scale <= 1.05) continue;
        record.fitScale = scale;
        record.transform();
        assemblyFixes.push(`grow:${record.id}:${scale.toFixed(2)}`);
        changed = true;
      }
      if (changed) applyTransforms();
      let settled = changed ? assemblyBoxes({ shownOnly: false }).filter((box) => !travelling.has(box.id)) : boxes;
      // A part the model put under a named parent that touches nothing at
      // all lands on that parent (it said what holds it); parts with no
      // parent keep the cluster rules below (an optics bench's subject and
      // sensor stand apart on purpose).
      let parented = false;
      for (const record of added) {
        if (!record.spec.parent || record.spec.on || !record.parent) continue;
        const box = settled.find((item) => item.id === record.id);
        const host = settled.find((item) => item.id === record.parent.id);
        if (!box || !host) continue;
        if (settled.some((other) => other.id !== box.id && Assembly.gap(box, other) <= 0.012 * whole)) continue;
        const g = Assembly.gap(box, host);
        if (g > 0.35 * whole) continue;
        const delta = Assembly.separation(box, host);
        const n = Math.hypot(...delta) || 1;
        for (let k = 0; k < 3; k += 1) if (delta[k]) delta[k] += Math.sign(delta[k]) * Math.min(box.max[k] - box.min[k], host.max[k] - host.min[k]) * 0.12 * Math.abs(delta[k]) / n;
        world.updateMatrixWorld(true);
        const hostNode = record.node.parent || world;
        const origin = hostNode.worldToLocal(world.localToWorld(new THREE.Vector3()));
        const local = hostNode.worldToLocal(world.localToWorld(new THREE.Vector3(...delta))).sub(origin);
        record.fitOffset = (record.fitOffset || new THREE.Vector3()).add(local);
        record.transform();
        assemblyFixes.push(`onto:${record.id}>${record.parent.id}`);
        parented = true;
      }
      if (parented) { applyTransforms(); changed = true; settled = assemblyBoxes({ shownOnly: false }).filter((box) => !travelling.has(box.id)); }
      for (const move of Assembly.snapPlan(settled, { maxGap: first ? 0.2 : 0.06 })) {
        if (!move.ids.every((id) => fresh.has(id))) continue;
        const group = new Set(move.ids);
        world.updateMatrixWorld(true);
        for (const id of move.ids) {
          const record = parts.get(id);
          // The top of the cluster moves; parts riding on it follow.
          if (!record || record.spec.on || (record.parent && group.has(record.parent.id))) continue;
          const host = record.node.parent || world;
          const origin = host.worldToLocal(world.localToWorld(new THREE.Vector3()));
          const local = host.worldToLocal(world.localToWorld(new THREE.Vector3(...move.delta))).sub(origin);
          record.fitOffset = (record.fitOffset || new THREE.Vector3()).add(local);
          record.transform();
        }
        assemblyFixes.push(`snap:${move.ids.join("+")}>${move.to}`);
        changed = true;
      }
      if (changed) applyTransforms();
    }

    // Is a point closed in by a part: do most ways in to it meet the part first?
    const WAYS_IN = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], ...[1, -1].flatMap((x) => [1, -1].flatMap((y) => [1, -1].map((z) => [x, y, z])))].map((way) => new THREE.Vector3(...way).normalize());
    // (inner: that part's own size. A wall stands outside it: a rung or a shaft
    // that runs through its middle is no wall, whichever way one looks.)
    function walledIn(record, centre, size, inner = 0) {
      const meshes = record.meshes.filter((mesh) => mesh.geometry && !mesh.userData.noFit);
      const ray = new THREE.Raycaster(); let walls = 0;
      for (const way of WAYS_IN) {
        ray.set(centre.clone().addScaledVector(way, size * 2), way.clone().negate()); ray.far = Math.max(size * 0.5, size * 2 - inner * 0.4);
        if (ray.intersectObjects(meshes, false).length) walls += 1;
      }
      return walls >= WAYS_IN.length * 0.8;
    }

    function autoHousings() {
      if (!objectScene) return;
      const built = (record) => !record.preview || record.landing;
      const labelled = [...parts.values()].filter((record) => record.spec.label && record.visible && built(record));
      if (labelled.length < 2) return;
      const centres = labelled.map((record) => ({ record, box: subtreeBox(record) })).filter((item) => !item.box.isEmpty()).map((item) => ({ ...item, centre: item.box.getCenter(new THREE.Vector3()), size: item.box.getSize(new THREE.Vector3()).length() }));
      for (const record of parts.values()) {
        // A see-through housing (ghost, faint) drawn first reads as an empty
        // grey block: in an object scene it is made solid and opened instead.
        const faint = record.spec.material === "ghost" || (typeof record.spec.opacity === "number" && record.spec.opacity < 0.9);
        if (record.housing || !record.visible || !built(record) || !HOUSING_SHAPES.has(record.spec.shape) || record.spec.cutaway || record.spec.material === "glass" || record.spec.material === "wire" || (faint && spec.housings === "glass")) continue;
        if (record.spec.shape === "shell" && (record.spec.arc ?? 360) < 360) continue;
        if (!record.solids.length && !faint) continue;
        const own = ownBox(record);
        if (own.isEmpty()) continue;
        own.applyMatrix4(record.node.matrixWorld);
        const ownSize = own.getSize(new THREE.Vector3()).length();
        const inside = centres.filter((item) => item.record !== record && !isAncestorOf(item.record, record.id) && own.containsPoint(item.centre) && item.size < ownSize * 0.6);
        // A hollow part (a cylinder bore, a duct) hides even one part inside it.
        const hollow = Boolean(record.spec.hollow) || record.spec.shape === "shell" || record.spec.shape === "vessel";
        if (inside.length < (hollow || faint ? 1 : 2)) continue;
        // The box of a branching or coiled body holds its neighbours without
        // closing round them (a helix and its fork were sliced open): walls
        // must stand round what is said to be inside.
        if (record.spec.shape === "solid" && inside.filter((item) => walledIn(record, item.centre, ownSize, item.size)).length < 1) continue;
        if (faint && !solidify(record)) continue;
        record.housing = true;
        // An object scene opens the housing toward the viewer (a cutaway with
        // hatched rims) instead of turning it to glass: the inside reads.
        if (openHousing(record)) continue;
        for (const mesh of record.meshes) {
          const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const made = list.map((mat) => {
            if (!mat || !mat.userData?.base) return mat;
            const copy = mat.clone();
            copy.userData = { ...mat.userData, base: { ...mat.userData.base, opacity: 0.32, transparent: true, depthWrite: false } };
            copy.side = THREE.DoubleSide;
            track(copy);
            return copy;
          });
          mesh.material = Array.isArray(mesh.material) ? made : made[0];
          mesh.userData.castShadow = false;
          mesh.castShadow = false;
        }
        record.solids = [];
      }
      refreshLook();
    }

    // A see-through part made solid: ghost surfaces become the studio's
    // metal in their colour, faint ones opaque.
    function solidify(record) {
      const made = new Map();
      for (const mesh of record.meshes) {
        const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const next = list.map((mat) => {
          if (!mat) return mat;
          if (made.has(mat)) return made.get(mat);
          let copy;
          if (mat.userData?.preset === "ghost") copy = material({ ...record.spec, material: "metal", opacity: undefined, color: mat.userData.css || record.spec.color });
          else {
            copy = mat.clone();
            copy.userData = { ...mat.userData, base: { ...(mat.userData?.base || {}), opacity: 1, transparent: false, depthWrite: true } };
            copy.transparent = false; copy.opacity = 1; copy.depthWrite = true;
            // (clone() copies the clipping planes; the section plane must stay the shared one)
            copy.clippingPlanes = (mat.clippingPlanes || []).slice();
            track(copy);
          }
          made.set(mat, copy);
          return copy;
        });
        mesh.material = Array.isArray(mesh.material) ? next : next[0];
        mesh.castShadow = true;
        mesh.userData.castShadow = true;
      }
      if (!made.size) return false;
      record.solids = record.meshes.slice();
      if (record.spec.material === "ghost") record.spec.material = "metal";
      delete record.spec.opacity;
      assemblyFixes.push(`solid:${record.id}`);
      return true;
    }

    // A closed part that hides a labelled part entirely is opened toward the
    // viewer (cutaway with hatched rims), when it really contains it; else
    // the flag waits (false). Returns true once it is open.
    // Parts that are shown now and cannot be seen: every sampled point of them
    // lies behind or inside another part (a channel that lights up deep in its
    // block). [[id, the part that hides it]], for the author's checks.
    function unseenParts() {
      world.updateMatrixWorld(true);
      const eye = camera.position; const pickable = pickableMeshes(); const out = [];
      const p = new THREE.Vector3(); const m = new THREE.Matrix4(); const ray = new THREE.Raycaster();
      for (const record of parts.values()) {
        if (!record.visible || record.preview || hiddenSet.has(record.id) || ["group", "text", "link"].includes(record.spec.shape)) continue;
        const spots = []; let low = 0;
        record.node.traverse((mesh) => {
          const pos = mesh.geometry?.getAttribute?.("position");
          if (!mesh.visible || !pos || (!mesh.isMesh && !mesh.isInstancedMesh) || (mesh.userData.partId && mesh.userData.partId !== record.id)) return;
          const step = Math.max(1, Math.floor(pos.count / 28));
          if (mesh.isInstancedMesh && TRAVELLERS.has(record.spec.shape)) { for (let i = 0; i < mesh.count; i += 1) { mesh.getMatrixAt(i, m); spots.push(p.setFromMatrixPosition(m).applyMatrix4(mesh.matrixWorld).clone()); } return; }
          for (let i = 0; i < pos.count; i += step) { p.fromBufferAttribute(pos, i); if (mesh.isInstancedMesh) { mesh.getMatrixAt(i % Math.max(1, mesh.count), m); p.applyMatrix4(m); } spots.push(p.applyMatrix4(mesh.matrixWorld).clone()); }
        });
        if (spots.length < 3) continue;
        const behind = new Map(); const reach = restBox(record).getSize(new THREE.Vector3()).length();
        for (const spot of spots.slice(0, 90)) {
          const away = spot.clone().sub(eye); const distance = away.length();
          ray.set(eye, away.normalize()); ray.far = distance - Math.max(distance * 0.002, (Number.isFinite(reach) ? reach : 0) * 0.004);
          const hit = firstRealHit(ray.intersectObjects(pickable, false).filter((item) => !owns(item.object, record.id)));
          if (hit) { low += 1; const id = hit.object.userData.partId; behind.set(id, (behind.get(id) || 0) + 1); }
        }
        if (low >= Math.min(spots.length, 90) * 0.95) out.push([record.id, [...behind].sort((a, b) => b[1] - a[1])[0]?.[0] || ""]);
      }
      return out.slice(0, 12);
    }

    function openBlocker(blockerId, inner) {
      const record = blockerId ? parts.get(blockerId) : null;
      if (!record || record === inner || !objectScene || spec.housings === "glass") return false;
      // A swarm (repeated small parts: electrons, nucleotides) moves through things like a flow;
      // nothing is cut open for it.
      if ((Number(inner.spec?.repeat?.count) || 0) >= 3) return false;
      if (record.housing && record.cutPlane) return true;
      if (record.cutPlane || record.spec.cutaway || !HOUSING_SHAPES.has(record.spec.shape) || record.spec.material === "glass" || !record.solids.length) return false;
      // Judged where both parts rest: the flag search may run while the part
      // is still popping in (shrunk, dropping from above into the part over it).
      const outer = restBox(record); const box = restBox(inner);
      if (outer.isEmpty() || box.isEmpty()) return false;
      // Sealed inside: the whole inner part lies within it (a gear in a gearbox), not
      // just its centre (electrons along a gate's edge, a primer sticking out of an enzyme).
      const grown = outer.clone().expandByVector(outer.getSize(new THREE.Vector3()).multiplyScalar(0.02));
      if (!grown.containsBox(box) || outer.getSize(new THREE.Vector3()).length() < box.getSize(new THREE.Vector3()).length() * 1.2) return false;
      // Walls all round it: a coil, a frame or a branching body only passes in front of it.
      if (record.spec.shape === "solid" && !walledIn(record, box.getCenter(new THREE.Vector3()), outer.getSize(new THREE.Vector3()).length(), box.getSize(new THREE.Vector3()).length())) return false;
      record.housing = true;
      if (!openHousing(record)) return false;
      assemblyFixes.push(`open:${record.id}<${inner.id}`);
      refreshLook();
      return true;
    }

    function openHousing(record) {
      if (record.cutPlane || spec.housings === "glass") return false;
      const mats = partMaterials(record);
      if (!mats.length || mats.some((mat) => !mat.clippingPlanes)) return false;
      record.spec.cutaway = { axis: [0, 0, 1], view: true };
      record.cutPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e6);
      for (const mat of mats) { mat.clippingPlanes = [...mat.clippingPlanes, record.cutPlane]; mat.needsUpdate = true; }
      cutCaps(record);
      applyTransforms();
      forgetAnchors();
      return true;
    }

    // A part she points at inside another (a fan in a fuselage, a valve in
    // the heart) is seen through the parts around it: x-ray keeps it solid
    // and the parts it sits in turn see-through, until a step looks elsewhere.
    let autoXray = false;
    const enclosureRay = new THREE.Raycaster();
    function enclosedBy(ids) {
      // Already cut open: the inside shows without seeing through anything.
      if (sectionOn) return null;
      const box = envelopeBox(ids);
      if (box.isEmpty()) return null;
      const centre = box.getCenter(new THREE.Vector3());
      // Hidden from the camera by a part that also contains it (a fan in a
      // fuselage), not merely next to one (a vessel on top of the heart).
      const related = (record) => ids.has(record.id) || [...ids].some((id) => baseId(id) === record.id) || [...ids].some((id) => isAncestorOf(record, id) || isAncestorOf(parts.get(id), record.id));
      const solids = [];
      for (const record of parts.values()) if (record.visible && !record.preview && !related(record)) solids.push(...record.solids);
      if (!solids.length) return null;
      const eye = wholeEye() || camera.position;
      const distance = eye.distanceTo(centre);
      enclosureRay.set(eye, centre.clone().sub(eye).normalize());
      enclosureRay.far = distance;
      // The parts that hide it and also contain it (only these turn see-through).
      const hiding = new Set();
      for (const hit of enclosureRay.intersectObjects(solids, false)) {
        const record = parts.get(hit.object.userData.partId);
        if (!record || record.spec.cutaway) continue;
        const outer = subtreeBox(record);
        if (!outer.isEmpty() && outer.containsPoint(centre) && outer.getSize(new THREE.Vector3()).length() > box.getSize(new THREE.Vector3()).length() * 1.2) hiding.add(record.id);
      }
      return hiding.size ? hiding : null;
    }

    function applyState(state = {}, { duration = 850 } = {}) {
      if (!state || typeof state !== "object") return;
      let refit = false;
      // The lesson points at parts, or names a shot: the director's to film.
      noteShot(state);
      if (directing() && Array.isArray(state.focus) && state.focus.length) { const { focus, ...rest } = state; state = { ...rest, highlight: rest.highlight ?? focus }; }
      // (a lasting look said again with every step is no change)
      const cutAlready = sectionWanted;
      const alone = Array.isArray(state.isolate) ? state.isolate.length > 0 : Boolean(state.isolate);
      const apart = (state.explode !== undefined && Math.abs(clamp(Number(state.explode) || 0, 0, 1.5) - explodeTarget) > 1e-3) || (state.isolate !== undefined && alone !== Boolean(isolateSet));
      const looking = Array.isArray(state.focus) && state.focus.length ? state.focus : Array.isArray(state.highlight) && state.highlight.length ? state.highlight : null;
      if (looking && state.xray === undefined && (autoXray || !xrayKeep)) {
        const ids = idsToSet(looking);
        const hiding = enclosedBy(ids);
        if (hiding) { state = { ...state, xray: [...parts.keys()].filter((id) => !hiding.has(id)) }; autoXray = true; }
        else if (autoXray) { state = { ...state, xray: false }; autoXray = false; }
      } else if (state.xray !== undefined) autoXray = false;
      // Cutting it open shows the inside: the see-through view is not needed.
      if (autoXray && state.section && state.xray === undefined) { state = { ...state, xray: false }; autoXray = false; }
      if (["explode", "section", "xray", "isolate", "hide", "show", "focus", "view"].some((key) => state[key] !== undefined)) forgetAnchors();
      if (state.params) for (const [name, value] of Object.entries(state.params)) {
        if (!(name in params)) continue;
        const from = params[name];
        const to = Number(value);
        tween(duration, (k) => setParam(name, from + (to - from) * k));
      }
      if (state.isolate !== undefined) {
        isolateSet = state.isolate === false || (Array.isArray(state.isolate) && !state.isolate.length) ? null : idsToSet(state.isolate);
        for (const record of parts.values()) setOwnVisible(record, !hiddenSet.has(record.id) && (!isolateSet || isolateSet.has(record.id) || [...isolateSet].some((id) => isAncestorOf(record, id) || isAncestorOf(parts.get(id), record.id))));
        refit = true;
      }
      if (state.hide) { for (const id of state.hide) { hiddenSet.add(id); const record = parts.get(id); if (record) setOwnVisible(record, false); } refit = true; }
      if (state.show) {
        const list = state.show === "all" ? [...parts.keys()] : state.show;
        for (const id of list) { hiddenSet.delete(id); const record = parts.get(id); if (record && (!isolateSet || isolateSet.has(id))) setOwnVisible(record, true); }
        refit = true;
      }
      if (state.explode !== undefined) {
        const to = clamp(Number(state.explode) || 0, 0, 1.5);
        const from = explodeAmount;
        explodeTarget = to;
        if (Math.abs(to - from) > 1e-3) {
          tween(duration, (k) => { explodeAmount = from + (to - from) * k; applyTransforms(); }, () => { explodeAmount = to; applyTransforms(); onRest(); });
          refit = true;
        }
      }
      if (state.xray !== undefined) {
        xrayKeep = state.xray === false ? null : state.xray === true ? new Set() : idsToSet(state.xray);
        refreshLook();
      }
      if (Array.isArray(state.focus) || Array.isArray(state.highlight)) noteRecent([...(Array.isArray(state.focus) ? state.focus : []), ...(Array.isArray(state.highlight) ? state.highlight : [])]);
      if (state.highlight !== undefined) {
        highlightSet = state.highlight === false ? new Set() : idsToSet(state.highlight);
        highlightStart = nowMs();
        refreshLook();
      }
      if (state.labels !== undefined) {
        if (typeof state.labels === "boolean") { labelsOn = state.labels; labelFilter = null; }
        else { labelsOn = true; labelFilter = idsToSet(state.labels); }
        refit = true;
      }
      if (state.play) {
        const list = state.play === "all" ? animations : animations.filter((anim) => state.play.includes(anim.id));
        for (const anim of list) startAnim(anim, currentNarration(cueStep));
        if (state.play === "all") for (const record of parts.values()) if (record.dependsOnT) record.tStart = clock;
        playing = true;
      }
      if (state.stop) { const list = state.stop === "all" ? animations : animations.filter((anim) => state.stop.includes(anim.id)); for (const anim of list) anim.active = false; }
      if (state.autoRotate !== undefined) { autoRotate = state.autoRotate; controls.autoRotate = autoRotate; }
      let direction = null;
      if (state.view !== undefined) { direction = viewDirection3(state.view); refit = true; }
      if (state.camera) { const turned = applyCamera(state.camera, duration); if (turned) { direction = turned; refit = true; } }
      if (state.section !== undefined) {
        const wanted = setSection(state.section, { duration, fly: false });
        if (wanted && !direction && !(film.on && cutAlready)) { direction = wanted; refit = true; }
      }
      if (state.focus !== undefined) {
        if (state.focus === false || (Array.isArray(state.focus) && !state.focus.length)) { refit = true; }
        else {
          const ids = idsToSet(state.focus);
          const box = envelopeBox(ids);
          if (!box.isEmpty()) {
            highlightSet = ids;
            highlightStart = nowMs();
            refreshLook();
            // Close enough to see it, never so close the model leaves the
            // frame: a small part is framed with half the model around it.
            // The model is its solid main cluster: a flow running past it or
            // a part parked far off does not make "the whole" bigger, and a
            // focused flow is framed where it runs through the model.
            const core = coreBox();
            const whole = core.isEmpty() ? visibleBox() : core;
            const wholeSize = whole.getSize(new THREE.Vector3()).length();
            if (!core.isEmpty() && box.intersectsBox(core)) box.intersect(core.clone().expandByScalar(wholeSize * 0.08));
            const share = box.getSize(new THREE.Vector3()).length() / Math.max(1e-6, wholeSize);
            const framed = box.clone();
            // The room around it is taken from the model, not from empty
            // space past its edge (a stage built at the front stays big).
            if (share < 0.5 && !whole.isEmpty()) { framed.expandByScalar((wholeSize * 0.5 - box.getSize(new THREE.Vector3()).length()) / 2); framed.intersect(whole); framed.union(box); }
            // A focus on most of the model is framed by its surface, as the
            // whole is (box corners of a long tilted body frame it far too small).
            const surface = share >= 0.5 ? modelPoints({ only: ids }) : null;
            fit({ direction, box: framed, duration, margin: surface?.length ? 1.04 : 1.15, tight: false, points: surface });
            syncToolbar();
            invalidate(duration + 200);
            return;
          }
        }
      }
      if (refit) fit({ direction, duration, wide: apart });
      syncToolbar();
      invalidate(duration + 200);
    }

    // Where these parts are (at the target explode), and for moving parts
    // everywhere they will go over the next few seconds.
    function envelopeBox(ids) {
      const box = new THREE.Box3();
      const savedExplode = explodeAmount;
      const savedT = scope.t;
      explodeAmount = explodeTarget;
      const moving = [...ids].some((id) => { const record = recordOf(id); let cursor = record; if (record && movingPart(record)) return true; // (a piston on its rod too)
        while (cursor) { if (cursor.dependsOnT || animations.some((anim) => anim.active && anim.targets.includes(cursor))) return true; cursor = cursor.parent; } return false; });
      const samples = moving && playing ? 16 : 1;
      for (let i = 0; i < samples; i += 1) {
        scope.t = clock + (i * 3.2) / samples;
        if (samples > 1) { for (const record of parts.values()) if (record.dependsOnT) record.transform(); updateAnimations(scope.t); }
        applyTransforms();
        for (const id of ids) { const record = recordOf(id); if (record) drawnBox(record, box); }
      }
      scope.t = savedT;
      if (samples > 1) { for (const record of parts.values()) if (record.dependsOnT) record.transform(); updateAnimations(clock); }
      explodeAmount = savedExplode;
      applyTransforms();
      return box;
    }

    function isAncestorOf(record, id) {
      let cursor = parts.get(id)?.parent;
      while (cursor) { if (cursor === record) return true; cursor = cursor.parent; }
      return false;
    }

    let cueStep = null;
    function cue(name, data, step = null) {
      const key = String(name || "").trim();
      touch();
      cueStep = step;
      if (!playing) { playing = true; lastFrame = nowMs(); }
      const verb = key.toLowerCase().replace(/[\s-]+/g, "_");
      if (verb === "build" || verb === "add_parts") { buildMore(data); restageSoon(); return; }
      if (verb === "revise" || verb === "fix") { reviseParts(data); restageSoon(); return; }
      const at = stepIndexOf(key);
      if (at >= 0 && !(data && typeof data === "object")) { stopAuto(); gotoStep(at > timelineIndex ? playNext(at) : at < timelineIndex ? replayStep(at) : at); return; }
      if (data && typeof data === "object" && !Array.isArray(data)) {
        // Inline step data: it joins the timeline, so the scrubber can return to it.
        if (TIMELINE_KEYS.some((name) => data[name] !== undefined)) {
          const stepSpec = normalizeCueStep(data);
          if (stepSpec.build) { const { build, ...rest } = stepSpec; buildMore({ parts: build, ...rest }); return; }
          const index = insertNext({ id: key && stepIndexOf(key) < 0 ? key : `step${timeline.length + 1}`, spec: stepSpec, auto: true });
          buildTimelineBar();
          gotoStep(index);
          return;
        }
        applyState(normalizeCueState(data));
        return;
      }
      if (spec.states && spec.states[key]) { applyState(spec.states[key]); return; }
      if (verb === "next" || verb === "next_step") { stopAuto(); gotoStep(timelineIndex + 1); return; }
      if (verb === "back" || verb === "previous" || verb === "prev") { stopAuto(); gotoStep(timelineIndex - 1); return; }
      if (verb === "start" && timeline.length) { stopAuto(); gotoStep(-1); return; }
      if ((verb === "play_steps" || verb === "steps" || verb === "assemble_steps") && timeline.length) { playSteps(-1); return; }
      const verbs = {
        explode: { explode: 1 }, exploded: { explode: 1 }, assemble: { explode: 0 }, collapse: { explode: 0 },
        cut: { section: { enabled: true } }, section: { section: { enabled: true } }, cutaway: { section: { enabled: true } }, inside: { section: { enabled: true } }, uncut: { section: false }, close: { section: false },
        xray: { xray: true }, x_ray: { xray: true }, solid: { xray: false },
        labels: { labels: true }, show_labels: { labels: true }, nolabels: { labels: false }, hide_labels: { labels: false },
        play: { play: "all" }, start: { play: "all" }, replay: { play: "all" }, again: { play: "all" }, restart: { play: "all" }, stop: { stop: "all" }, pause: { stop: "all" },
        rotate: { autoRotate: true }, spin: { autoRotate: true },
        reset: null,
      };
      if (verb === "reset") { reset(); return; }
      if (verbs[verb]) { applyState(verbs[verb]); return; }
      if (["front", "back", "left", "right", "top", "bottom", "iso"].includes(verb)) { applyState({ view: verb }); return; }
      if (parts.has(key)) { applyState({ focus: [key] }); return; }
      const region = solidView?.find(key);
      if (region) { applyState({ focus: [region.id] }); return; }
    }

    function normalizeCueStep(data) {
      if (!Spec?.normalizeModelSpec) return data;
      const probe = Spec.normalizeModelSpec({ parts: spec.parts, params: spec.params, animations: spec.animations, steps: [{ id: "cue", ...data }] });
      const step = probe.spec.steps?.[0];
      if (!step) return data;
      const { id, ...rest } = step;
      if (data.build) rest.build = data.build;
      return rest;
    }

    function normalizeCueState(data) {
      if (!Spec?.normalizeModelSpec) return data;
      const probe = Spec.normalizeModelSpec({ parts: spec.parts, params: spec.params, animations: spec.animations, states: { cue: data } });
      return probe.spec.states?.cue || data;
    }

    function reset() {
      if (film.on) { stopFilming(); handedOver = false; userMovedCamera = false; film.close = false; film.remake = null; }
      applyState({ explode: spec.explode?.amount || 0, xray: false, highlight: false, isolate: false, show: "all", labels: spec.labels !== "off" }, { duration: 600 });
      if (sectionOn && !spec.section?.enabled) setSection(false, { duration: 600 });
      fit({ direction: viewDirection3(defaultView()), duration: 700 });
    }

    // ------------------------------------------------------------ timeline
    // Ordered steps that build and assemble the model: parts appear, slide
    // home from where they wait ("start"), move, turn, and kit drivers change
    // (a latch lifts). Every step holds absolute targets, so any step can be
    // reached from any other: lessons cue them in order, the scrubber jumps.
    const timeline = [];
    let timelineIndex = -1;
    let timelineTween = null;
    let timelineBar = null;
    let autoTimer = 0;
    let autoPlaying = false;
    const ONE = new THREE.Vector3(1, 1, 1);
    const STICKY = ["explode", "section", "xray", "isolate", "labels"];
    const TIMELINE_KEYS = ["build", "show", "hide", "assemble", "apart", "move", "turn", "scale", "set", "flow", "tint"];

    function driverRef(ref) {
      const [id, name] = String(ref).split(".");
      const record = parts.get(id);
      if (!record) return null;
      const key = name && record.drivers[name] ? name : Object.keys(record.drivers)[0];
      return key ? { record, key, id: `${id}.${key}` } : null;
    }

    // Where everything is once steps 0…index have happened.
    function poseAt(index) {
      const pose = { pos: new Map(), rot: new Map(), scale: new Map(), drivers: new Map(), visible: new Map(), tint: new Map(), sticky: {}, last: {} };
      for (const record of parts.values()) {
        // A ghost (a part still to be built) shows where it will rest.
        const ghost = ghostAt(record, index);
        pose.pos.set(record.id, record.spec.start && !ghost ? new THREE.Vector3(...record.spec.start) : new THREE.Vector3());
        pose.rot.set(record.id, new THREE.Vector3());
        pose.visible.set(record.id, !record.spec.hidden && (ghost || record.bornAt <= index));
        for (const [name, driver] of Object.entries(record.drivers)) pose.drivers.set(`${record.id}.${name}`, driver.home);
      }
      const ids = (value) => (value === true || value === "all" ? [...parts.keys()] : (Array.isArray(value) ? value : [value]).map(String).filter((id) => parts.has(id)));
      for (let i = 0; i <= index && i < timeline.length; i += 1) {
        const step = timeline[i].spec;
        for (const id of ids(step.show || [])) pose.visible.set(id, parts.get(id).bornAt <= index || ghostAt(parts.get(id), index));
        for (const id of ids(step.hide || [])) pose.visible.set(id, false);
        for (const id of ids(step.assemble || [])) { pose.pos.get(id).set(0, 0, 0); pose.rot.get(id).set(0, 0, 0); }
        for (const id of ids(step.apart || [])) { const start = parts.get(id).spec.start; if (start) pose.pos.get(id).set(...start); }
        for (const [id, value] of Object.entries(step.move || {})) if (parts.has(id) && Array.isArray(value)) pose.pos.get(id).set(Number(value[0]) || 0, Number(value[1]) || 0, Number(value[2]) || 0);
        for (const [id, value] of Object.entries(step.turn || {})) if (parts.has(id) && Array.isArray(value)) pose.rot.get(id).set(Number(value[0]) || 0, Number(value[1]) || 0, Number(value[2]) || 0);
        for (const [id, value] of Object.entries(step.scale || {})) if (parts.has(id) && Array.isArray(value)) pose.scale.set(id, new THREE.Vector3(...value));
        for (const [ref, value] of Object.entries(step.set || {})) { const driver = driverRef(ref); if (driver) pose.drivers.set(driver.id, Number(value) || 0); }
        for (const [ref, css] of Object.entries(step.tint || {})) if (css) pose.tint.set(ref, css); else pose.tint.delete(ref);
        for (const key of STICKY) if (step[key] !== undefined) pose.sticky[key] = step[key];
        if (i === index) pose.last = step;
      }
      return pose;
    }

    // A part the lesson builds later is a ghost before its build step
    // (stepping back past it turns it back into one).
    function ghostAt(record, index) {
      if (!record.wasPreview) return false;
      return record.bornAt < 0 ? Boolean(record.preview) : record.bornAt > index;
    }

    function stepDuration(step) {
      if (step?.ms) return clamp(Number(step.ms), 200, 20000);
      const nar = currentNarration(cueStep);
      if (nar) return clamp((nar.ms - (nowMs() - nar.at)) * 0.7, 800, 2600);
      return 1150;
    }

    function gotoStep(index, { duration = null, quiet = false } = {}) {
      const target = clamp(Math.round(index), -1, timeline.length - 1);
      const backwards = target < timelineIndex;
      timelineIndex = target;
      const pose = poseAt(target);
      if (!quiet) { noteRecent(stepParts(pose.last)); film.cued = { at: nowMs(), ids: idsToSet(stepParts(pose.last)), flows: new Set(), started: new Set(), moved: new Map() }; }
      const ms = duration == null ? stepDuration(pose.last) : duration;
      if (!quiet && booted) bumpOrbit(clamp(ms + 900, 1800, 9000));
      if (timelineTween) { tweens.delete(timelineTween); timelineTween = null; }
      const moves = [];
      const sizes = [];
      let regh = false;
      for (const record of parts.values()) {
        if (record.wasPreview && record.bornAt >= 0 && !record.revealPending) {
          const ghost = record.bornAt > target;
          if (ghost !== Boolean(record.preview)) { record.preview = ghost; regh = true; }
        }
        const pos = pose.pos.get(record.id); const rot = pose.rot.get(record.id);
        if (pos && (record.offPos.distanceToSquared(pos) > 1e-12 || record.offRot.distanceToSquared(rot) > 1e-12)) moves.push({ record, fromPos: record.offPos.clone(), toPos: pos, fromRot: record.offRot.clone(), toRot: rot });
        if (!quiet && moves[moves.length - 1]?.record === record) film.cued.moved.set(record.id, { by: record.offPos.distanceTo(pos), turn: new THREE.Vector3(rot.x - record.offRot.x, rot.y - record.offRot.y, rot.z - record.offRot.z).length() });
        const size = pose.scale.get(record.id) || ONE;
        if (record.offScale.distanceToSquared(size) > 1e-12) sizes.push({ record, from: record.offScale.clone(), to: size });
        const wanted = pose.visible.get(record.id);
        const shown = !hiddenSet.has(record.id);
        if (wanted && !shown) { hiddenSet.delete(record.id); setOwnVisible(record, !isolateSet || isolateSet.has(record.id)); if (ms > 0) popIn(record, ms); }
        else if (!wanted && shown) { hiddenSet.add(record.id); setOwnVisible(record, false); }
      }
      if (regh) { refreshLook(); forgetAnchors(); }
      const drives = [];
      for (const [id, value] of pose.drivers) {
        const driver = driverRef(id);
        if (driver && Math.abs(driver.record.drivers[driver.key].value - value) > 1e-6) drives.push({ driver: driver.record.drivers[driver.key], sub: driver.record.sub, from: driver.record.drivers[driver.key].value, to: value });
      }
      tintTo(pose.tint, ms > 0 ? Math.min(ms, 900) : 0);
      const apply = (k) => {
        for (const move of moves) { move.record.offPos.lerpVectors(move.fromPos, move.toPos, k); move.record.offRot.lerpVectors(move.fromRot, move.toRot, k); }
        for (const change of sizes) change.record.offScale.lerpVectors(change.from, change.to, k);
        for (const drive of drives) { drive.driver.value = drive.from + (drive.to - drive.from) * k; try { drive.driver.apply(drive.driver.value, drive.sub); } catch { /* node gone */ } }
        applyTransforms();
      };
      if (ms > 0 && (moves.length || drives.length || sizes.length)) timelineTween = tween(ms, apply, () => { timelineTween = null; forgetAnchors(); });
      else apply(1);
      // Looks: lasting ones as they stand after this step, momentary ones from this step only.
      const state = {};
      const base = { explode: spec.explode?.amount || 0, section: spec.section?.enabled ? { enabled: true } : false, xray: false, isolate: false, labels: spec.labels !== "off" };
      for (const key of STICKY) { if (pose.sticky[key] !== undefined) state[key] = pose.sticky[key]; else if (backwards) state[key] = base[key]; }
      for (const key of ["view", "camera", "focus", "highlight", "shot", "on", "play", "stop", "params"]) if (pose.last[key] !== undefined) state[key] = pose.last[key];
      if (state.focus === undefined && state.highlight === undefined && highlightSet.size) state.highlight = false;
      if (pose.last.flow !== undefined) for (const [id, on] of Object.entries(pose.last.flow && typeof pose.last.flow === "object" && !Array.isArray(pose.last.flow) ? pose.last.flow : Object.fromEntries((Array.isArray(pose.last.flow) ? pose.last.flow : [pose.last.flow]).map((id) => [id, true])))) {
        const record = parts.get(id);
        if (record) { if (on) { if (hiddenSet.has(id) || !record.visible) film.cued.started?.add(id); hiddenSet.delete(id); film.cued.flows.add(id); } else hiddenSet.add(id); setOwnVisible(record, Boolean(on)); }
      }
      forgetAnchors();
      if (Object.keys(state).length) applyState(state, { duration: Math.max(ms, quiet ? 0 : 500) });
      else if (!userMovedCamera && !quiet && (moves.length || [...pose.visible].some(([id, on]) => on !== undefined))) fit({ duration: ms > 0 ? Math.max(500, ms) : 0, box: fullEnvelope(pose) });
      playing = true;
      syncTimeline();
      invalidate(ms + 300);
    }

    // The box of everything shown, at rest and where the pose puts it (so a
    // part waiting above the model is in view before it slides home).
    function fullEnvelope(pose) {
      const saved = [...parts.values()].map((record) => [record, record.offPos.clone(), record.offRot.clone()]);
      const box = new THREE.Box3();
      const savedExplode = explodeAmount;
      explodeAmount = explodeTarget;
      for (const record of parts.values()) { const pos = pose.pos.get(record.id); if (pos) { record.offPos.copy(pos); record.offRot.copy(pose.rot.get(record.id)); } }
      applyTransforms();
      box.union(visibleBox());
      explodeAmount = savedExplode;
      for (const [record, pos, rot] of saved) { record.offPos.copy(pos); record.offRot.copy(rot); }
      applyTransforms();
      return box;
    }

    // A part that has just been added or shown settles into place.
    // A part released by her sentence grows into place with a little overshoot.
    const easeOutBack = (t) => { const c = 1.45; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
    function growIn(record, ms = 650) {
      if (record.host) { invalidate(1200); return; } // (its operations grow out of the solid they joined: dress)
      record.appear = 0;
      // (a ghost turning solid grows a little in place, no drop)
      record.appearSoft = Boolean(record.softNext);
      record.softNext = false;
      tween(ms, (k) => { record.appear = k; applyTransforms(); }, () => appeared(record), easeOutBack);
    }
    function popIn(record, ms = 500, delay = 0) {
      if (record.host) { invalidate(1200); return; }
      record.appear = 0;
      record.appearSoft = Boolean(record.softNext);
      record.softNext = false;
      const run = () => tween(clamp(ms * 0.55, 260, 620), (k) => { record.appear = k; applyTransforms(); }, () => appeared(record), EASE.out);
      if (delay > 0) setTimeout(() => { if (!destroyed) run(); }, delay); else run();
    }

    // The first framing of a figure shown whole as ghosts keeps a little room
    // round it: it is the framing the lesson keeps, flags and all.
    function bootMargin() {
      return [...parts.values()].some((record) => record.preview && record.visible) ? 1.08 : 1;
    }

    // A ghost of a part still to come turns solid (its step built it).
    function solidifyGhost(record) {
      if (!record.preview) return;
      record.preview = false;
      record.landing = false;
      // (it grows a little in place, no drop: growIn / popIn)
      record.softNext = true;
      refreshLook();
      forgetAnchors();
      invalidate(300);
    }

    // In place. Flag anchors found while parts were still popping in (and
    // whether something hid them then) are found again once all have landed.
    function appeared(record) {
      record.appear = 1;
      record.appearSoft = false;
      applyTransforms();
      for (const other of parts.values()) if (other.appear !== 1) return;
      forgetAnchors();
    }

    // Parts a lesson step adds while the model is on the board.
    let buildSerial = 0;
    // What is sent before the figure stands waits for it: a piece that joins a
    // solid still being meshed found no host and stood beside it, uncut.
    let standing = null;
    let buildChain = new Promise((resolve) => { standing = resolve; });
    function buildMore(data, { instant = false } = {}) {
      const raw = Array.isArray(data) ? data : Array.isArray(data?.parts) ? data.parts : data ? [data] : [];
      if (!raw.length) return addMotion(data);
      buildChain = buildChain.then(async () => {
        if (destroyed) return;
        let list = raw;
        let builtAnims = null;
        // Parts shown as ghosts from the start (the lesson's preview) are
        // landed, not built again: they turn solid where they stand.
        const ghostIds = new Set(raw.map((part) => String(part?.id ?? "")).filter((id) => parts.get(id)?.preview));
        if (Spec?.normalizeModelSpec) {
          const probe = Spec.normalizeModelSpec({ parts: raw, known: [...parts.keys()].filter((id) => !ghostIds.has(id)), context: spec.parts, units: spec.units, axis: spec.axis, ...(data && !Array.isArray(data) && data.links ? { links: data.links } : {}), ...(data && !Array.isArray(data) && Array.isArray(data.animations) ? { animations: data.animations } : {}) });
          for (const problem of probe.errors || []) note(problem);
          list = probe.spec.parts || [];
          // Linked motion that came with these parts.
          if (probe.spec.links?.length) spec.links = [...(spec.links || []), ...probe.spec.links.filter((link) => !(spec.links || []).some((other) => other.follower === link.follower && other.driver === link.driver))];
          // Built parts' own animations (a spin, a gear in mesh) join the model's.
          if (probe.spec.animations?.length) builtAnims = probe.spec.animations;
        }
        // (the ghost of operations that join a solid gives way to the solid fused with them)
        for (const part of list) { const ghost = part && part.into && parts.get(part.id); if (ghost?.preview && ghost.solid) dropRecord(ghost); }
        const landed = list.filter((part) => part && parts.get(part.id)?.preview).map((part) => parts.get(part.id));
        const fresh = list.filter((part) => part && !parts.has(part.id));
        if (!fresh.length && !landed.length) return;
        spec.parts.push(...fresh, ...landed.map((record) => record.spec));
        const stepIndex = insertNext({ id: `build${(buildSerial += 1)}`, spec: { built: [...landed, ...fresh].map((part) => part.id), ...(data && !Array.isArray(data) ? Object.fromEntries(Object.entries(data).filter(([key]) => key !== "parts")) : {}) }, auto: true });
        const added = fresh.length ? await addParts(fresh, { animated: builtAnims }) : [];
        for (const record of landed) record.landing = true;
        const arrived = [...landed, ...added];
        for (const record of arrived) { record.bornAt = stepIndex; if (record.spec.start) record.offPos.set(...record.spec.start); }
        if (builtAnims) addAnimations(ownIds(builtAnims.filter((anim) => anim.parts.some((id) => recordOf(id) || solidView?.find(id)))));
        noteRecent(arrived.map((record) => record.id));
        autoHousings();
        // While parts around are seen through, the parts just built stay solid.
        if (xrayKeep) { for (const record of arrived) xrayKeep.add(record.id); refreshLook(); }
        measured = new Map();
        timelineIndex = stepIndex;
        const quick = instant || !booted || nowMs() < burstUntil;
        applyTransforms();
        if (quick) for (const record of landed) solidifyGhost(record);
        if (!quick && paceWanted()) queueReveal(arrived);
        else if (!quick) { bumpOrbit(3000); arrived.forEach((record, i) => { if (record.preview) solidifyGhost(record); popIn(record, 600, Math.min(i * 90, 900)); }); }
        refreshLook();
        forgetAnchors();
        const state = timeline[stepIndex].spec;
        const extra = {};
        for (const key of [...STICKY, "view", "camera", "focus", "highlight", "shot", "on"]) if (state[key] !== undefined) extra[key] = state[key];
        if (Object.keys(extra).length) applyState(extra, { duration: quick ? 0 : 850 });
        // (ghosts landing change nothing in the frame: no reframe)
        else if (!userMovedCamera && (fresh.length || landed.some((record) => record.spec.start))) fit({ duration: quick ? 0 : 700, box: fullEnvelope(poseAt(stepIndex)) });
        buildTimelineBar();
        syncToolbar();
        invalidate(1200);
      }).catch((error) => note(`build: ${error?.message || error}`));
      return buildChain;
    }
    // Motion that comes after its parts ({"parts": [], "animations": […], "links": […]}).
    function addMotion(data) {
      const list = (key) => (Array.isArray(data?.[key]) && data[key].length ? { [key]: data[key] } : {});
      const given = { ...list("animations"), ...list("links") };
      if (!Object.keys(given).length || !Spec?.normalizeModelSpec) return buildChain;
      buildChain = buildChain.then(() => {
        if (destroyed) return;
        const probe = Spec.normalizeModelSpec({ parts: [], known: [...parts.keys()], context: spec.parts, units: spec.units, axis: spec.axis, ...given });
        for (const problem of probe.errors || []) note(problem);
        if (probe.spec.links?.length) spec.links = [...(spec.links || []).filter((link) => !probe.spec.links.some((other) => other.follower === link.follower)), ...probe.spec.links];
        if (probe.spec.animations?.length) addAnimations(ownIds(probe.spec.animations));
        forgetAnchors();
        invalidate(600);
      }).catch((error) => note(`motion: ${error?.message || error}`));
      return buildChain;
    }
    // Motion without an id of its own is "anim1", "anim2" in every message:
    // numbered on, so the second message's is not taken for the first's. The
    // same motion sent again is left as it runs.
    let motionSerial = 0;
    function ownIds(list) {
      const same = (a, b) => a.type === b.type && a.parts.join() === (b.parts || []).join();
      return list.filter((anim) => !animations.some((entry) => entry.id === anim.id && same(anim, entry) && JSON.stringify({ ...anim }) === JSON.stringify(Object.fromEntries(Object.keys(anim).map((key) => [key, entry[key]])))))
        .map((anim) => (animations.some((entry) => entry.id === anim.id) ? { ...anim, id: `${anim.id}_${(motionSerial += 1)}` } : anim));
    }
    function dropRecord(record) {
      for (let i = labels.length - 1; i >= 0; i -= 1) if (baseId(labels[i].partId) === record.id) { for (const key of [labels[i].id, `${labels[i].id}#f`]) { labelEls.get(key)?.remove(); labelEls.delete(key); } labels.splice(i, 1); }
      record.node.parent?.remove(record.node);
      if (record.parent) record.parent.children.splice(record.parent.children.indexOf(record), 1);
      solidView?.forget(record);
      for (const mesh of record.meshes) mesh.geometry?.dispose?.();
      parts.delete(record.id);
    }
    // A repair the model sent for parts already built ("fix"): each part is
    // rebuilt from its corrected spec where it was, its children kept on it,
    // its motion replaced. A part not built yet is simply built.
    function reviseParts(data) {
      const raw = Array.isArray(data) ? data : Array.isArray(data?.parts) ? data.parts : [];
      if (!raw.length) return addMotion(data);
      buildChain = buildChain.then(async () => {
        if (destroyed) return;
        const ids = new Set(raw.map((part) => part?.id).filter(Boolean));
        let list = raw; let anims = null;
        if (Spec?.normalizeModelSpec) {
          const others = (spec.parts || []).filter((part) => !ids.has(part.id) && !(part.into && ids.has(part.into)));
          const probe = Spec.normalizeModelSpec({ parts: raw, known: [...parts.keys()].filter((id) => !ids.has(id)), context: others, units: spec.units, axis: spec.axis, ...(data?.links ? { links: data.links } : {}), ...(Array.isArray(data?.animations) ? { animations: data.animations } : {}) });
          for (const problem of probe.errors || []) note(problem);
          list = probe.spec.parts || [];
          anims = probe.spec.animations || null;
          if (probe.spec.links?.length) spec.links = [...(spec.links || []).filter((link) => !ids.has(link.follower)), ...probe.spec.links];
        }
        // Solids are meshed before anything is touched; the old part stays in
        // the picture until the new one stands.
        if (solidView) await Promise.all(list.filter((part) => part?.shape === "solid" && !part.into).map((part) => global.RenSolid.prepare(part)));
        if (destroyed) return;
        const before = worldBox();
        const gone = [];
        for (const part of list) {
          const old = parts.get(part.id);
          if (!old) continue;
          const kept = { old, flags: [], motion: (spec.animations || []).filter((anim) => (anim.parts || []).some((id) => baseId(id) === part.id)), running: animations.filter((entry) => entry.targets?.some((target) => target === old || target.owner === old)), holders: [] };
          // What was fused into a solid since is among its new operations.
          if (old.joined) { for (const { holder } of old.joined) { if (parts.get(holder.id) !== holder) continue; kept.holders.push(holder); parts.delete(holder.id); old.children.splice(old.children.indexOf(holder), 1); } spec.parts = spec.parts.filter((item) => item.into !== part.id); joinTargets.delete(old); }
          if (old.parent) { const at = old.parent.children.indexOf(old); if (at >= 0) old.parent.children.splice(at, 1); }
          for (let i = labels.length - 1; i >= 0; i -= 1) if (baseId(labels[i].partId) === part.id) kept.flags.push(...labels.splice(i, 1));
          for (const entry of kept.running) animations.splice(animations.indexOf(entry), 1);
          spec.animations = (spec.animations || []).filter((anim) => !kept.motion.includes(anim));
          parts.delete(part.id);
          kept.spec = spec.parts.find((item) => item.id === part.id);
          spec.parts = spec.parts.filter((item) => item.id !== part.id);
          gone.push(kept);
        }
        spec.parts.push(...list);
        const added = await addParts(list);
        const carried = [];
        for (const { old, flags, holders, motion, spec: was } of gone) {
          const record = parts.get(old.id);
          if (!record || !added.includes(record)) {
            // It could not be built: the part as it was is better than a gap.
            spec.parts = spec.parts.filter((item) => item.id !== old.id); if (was) spec.parts.push(was);
            parts.set(old.id, old); old.parent?.children.push(old); labels.push(...flags);
            for (const region of old.book?.values() || []) solidView.regions.set(region.id, region);
            if (motion.length) addAnimations(motion);
            continue;
          }
          old.node.parent?.remove(old.node);
          // (a child corrected in the same message stands on it already)
          for (const child of old.children) if (parts.get(child.id) === child) { record.node.add(child.node); child.parent = record; record.children.push(child); }
          solidView?.forget(old);
          if (old.solid) for (const mesh of old.meshes) mesh.geometry.dispose();
          for (const holder of holders) holder.node.parent?.remove(holder.node);
          // It stands where the old one stood in the lesson: a ghost stays a
          // ghost, a part waiting for its word waits on, a hidden one is hidden.
          record.bornAt = old.bornAt; record.preview = old.preview; record.landing = old.landing;
          if (old.revealPending) { record.revealPending = true; for (const item of reveal.items) if (item.record === old) item.record = record; }
          if (!old.visible) setOwnVisible(record, false);
          // Its flags go on (no second entrance); those it lost go out.
          for (const flag of flags) {
            const next = labels.find((entry) => entry.id === flag.id && entry.partId === flag.partId);
            const key = (end) => `${flag.id}${end}`;
            if (next) { for (const field of ["pending", "written", "writeAt", "heat", "tag", "flagPos", "flagRow", "flagLast", "flagRank", "lastSpot", "lx", "ly", "sx", "sy"]) if (flag[field] !== undefined) next[field] = flag[field]; if (flag.cachedLocal && !next.local) { next.cachedLocal = flag.cachedLocal.clone(); next.layout = flag.layout; carried.push(next); } for (const item of reveal.items) if (item.entry === flag) item.entry = next; }
            if (!next || next.text !== flag.text) for (const end of ["", "#f"]) { labelEls.get(key(end))?.remove(); labelEls.delete(key(end)); }
          }
        }
        // Its motion is replaced by what came with it; without any, it moves as it did.
        const told = new Set((anims || []).flatMap((anim) => anim.parts || []).map(baseId));
        if (anims?.length) addAnimations(ownIds(anims));
        const on = gone.filter(({ old }) => !told.has(old.id)).flatMap((kept) => kept.motion).filter((anim, i, all) => all.indexOf(anim) === i);
        if (on.length) {
          addAnimations(on);
          for (const entry of animations) { const ran = gone.flatMap((kept) => kept.running).find((other) => other.id === entry.id); if (ran && on.some((anim) => anim.id === entry.id)) { entry.start = ran.start; entry.active = ran.active; entry.started = ran.started; } }
        }
        autoHousings();
        measured = new Map();
        applyTransforms();
        refreshLook();
        forgetAnchors();
        // A flag that went on points at the new surface at once: left for the
        // next rest, it stood on a spot that may have been cut away.
        world.updateMatrixWorld(true);
        const eye = camera.position.clone(); const pickable = pickableMeshes();
        for (const entry of carried) if (recordOf(entry.partId) && !entry.pending) { checkAnchor(entry, eye, pickable); entry.anchorFrom = null; }
        // (a correction that keeps the figure's size does not move the camera)
        const after = worldBox();
        const moved = before.isEmpty() || after.isEmpty() || Math.max(before.min.distanceTo(after.min), before.max.distanceTo(after.max)) > before.getSize(new THREE.Vector3()).length() * 0.04;
        if (!userMovedCamera && moved) fit({ duration: 700 });
        assemblyFixes.push(`revise:${[...ids].join("+")}`);
        invalidate(1200);
      }).catch((error) => note(`revise: ${error?.message || error}`));
      return buildChain;
    }
    // The figure as it stands, without the turntable's turn.
    function worldBox() { const box = new THREE.Box3(); for (const record of parts.values()) if (record.visible && !record.preview && !TRAVELLERS.has(record.spec.shape)) { const own = ownBox(record); if (!own.isEmpty()) box.union(own.applyMatrix4(restMatrix(record))); } return box; }
    // Cues replayed in a burst (a resumed or restored model) apply at once.
    let burstUntil = 0;

    const stepIndexOf = (name) => timeline.findIndex((entry) => entry.id === name || entry.id.toLowerCase() === String(name).toLowerCase());

    // The timeline keeps what has played first, in the order it played, and
    // the steps still to come after it: parts a lesson builds and steps it
    // cues out of order go right after the current step, so a step written in
    // the model at the start (insert the camera) plays on the parts built
    // since, and steps not cued yet never act early.
    function reorderTimeline(order) {
      const moved = new Map(order.map((oldIndex, newIndex) => [oldIndex, newIndex]));
      const entries = order.map((oldIndex) => timeline[oldIndex]);
      timeline.splice(0, timeline.length, ...entries);
      for (const record of parts.values()) if (record.bornAt >= 0 && moved.has(record.bornAt)) record.bornAt = moved.get(record.bornAt);
    }
    function insertNext(entry) {
      const index = timelineIndex + 1;
      timeline.push(entry);
      if (index < timeline.length - 1) {
        const order = timeline.map((_, i) => i);
        order.splice(order.length - 1, 1);
        order.splice(index, 0, timeline.length - 1);
        reorderTimeline(order);
      }
      return index;
    }
    // A step her lesson cues again later plays again where the lesson is
    // now: going back to its old place in the timeline undid every part
    // built since (they vanished, a network's later layers gone at the end).
    function replayStep(at) {
      if (at < 0 || at >= timelineIndex) return at;
      const order = timeline.map((_, i) => i);
      order.splice(at, 1);
      order.splice(timelineIndex, 0, at);
      reorderTimeline(order);
      return timelineIndex;
    }
    function playNext(at) {
      const index = timelineIndex + 1;
      if (at > index) {
        const order = timeline.map((_, i) => i);
        order.splice(at, 1);
        order.splice(index, 0, at);
        reorderTimeline(order);
      }
      return index;
    }

    function buildTimelineBar() {
      const shown = timeline.length >= 2 && spec.controls?.length !== 0 && width >= 360;
      if (!shown) { if (timelineBar) timelineBar.hidden = true; return; }
      if (!timelineBar) {
        timelineBar = doc.createElement("div");
        timelineBar.className = "r3-timeline";
        timelineBar.innerHTML = `<button type="button" data-act="play" title="Play the steps" aria-label="Play the steps">${ICONS.play}</button><div class="r3-track" role="slider" aria-label="Steps"></div><output></output>`;
        stage.appendChild(timelineBar);
        timelineBar.addEventListener("click", (event) => {
          const dot = event.target.closest?.("i[data-step]");
          touch();
          if (dot) { stopAuto(); gotoStep(Number(dot.dataset.step)); filmCue(true); return; }
          if (event.target.closest?.("button")) { if (autoPlaying) stopAuto(); else playSteps(timelineIndex >= timeline.length - 1 ? -1 : timelineIndex); }
        });
      }
      timelineBar.hidden = false;
      const track = timelineBar.querySelector(".r3-track");
      if (track.children.length !== timeline.length + 1) {
        track.innerHTML = Array.from({ length: timeline.length + 1 }, (_, i) => `<i data-step="${i - 1}" title="${i === 0 ? "Start" : `Step ${i}`}"></i>`).join("");
      }
      syncTimeline();
    }

    function syncTimeline() {
      if (!timelineBar || timelineBar.hidden) return;
      const dots = timelineBar.querySelectorAll(".r3-track i");
      dots.forEach((dot, i) => { dot.classList.toggle("is-done", i - 1 <= timelineIndex); dot.classList.toggle("is-now", i - 1 === timelineIndex); });
      timelineBar.querySelector("output").textContent = `${timelineIndex + 1}/${timeline.length}`;
      const button = timelineBar.querySelector("button");
      const state = autoPlaying ? "pause" : timelineIndex >= timeline.length - 1 ? "replay" : "play";
      if (button.dataset.state !== state) { button.dataset.state = state; button.innerHTML = ICONS[state]; }
      timelineBar.style.bottom = `${toolbar && !toolbar.hidden ? 54 : 10}px`;
    }

    function stopAuto() { autoPlaying = false; clearTimeout(autoTimer); syncTimeline(); }
    // Plays the steps one after another from the one given.
    function playSteps(from = -1) {
      stopAuto();
      if (!timeline.length) return;
      autoPlaying = true;
      if (from < timelineIndex) gotoStep(from, { duration: 0, quiet: true });
      const next = () => {
        if (destroyed || !autoPlaying) return;
        if (timelineIndex >= timeline.length - 1) { stopAuto(); return; }
        gotoStep(timelineIndex + 1);
        filmCue(true);
        autoTimer = setTimeout(next, stepDuration(timeline[timelineIndex]?.spec) + 900);
      };
      autoTimer = setTimeout(next, from < 0 ? 500 : 60);
      syncTimeline();
    }

    // ------------------------------------------------------------ pointer
    let pointerActive = false;
    let hoverTimer = 0;
    let hintTimer = 0;
    const canvas = renderer.domElement;
    canvas.addEventListener("wheel", (event) => {
      const zoom = pointerActive || event.ctrlKey || event.metaKey;
      controls.enableZoom = zoom;
      if (!zoom) {
        hint.textContent = "Click the model, then scroll to zoom";
        hint.classList.add("is-on");
        clearTimeout(hintTimer);
        hintTimer = setTimeout(() => hint.classList.remove("is-on"), 1300);
      }
    }, { capture: true, passive: true });
    canvas.addEventListener("pointerdown", () => { pointerActive = true; controls.enableZoom = true; tip.classList.remove("is-on"); });
    canvas.addEventListener("pointerleave", () => { pointerActive = false; controls.enableZoom = false; tip.classList.remove("is-on"); });
    controls.addEventListener("change", () => invalidate());
    // (in a filmed figure a click that moves nothing is not a hand on the view)
    let heldFrom = null;
    controls.addEventListener("change", () => { if (interacting && heldFrom && !handedOver && camera.position.distanceTo(heldFrom) > controls.target.distanceTo(heldFrom) * 0.004) handOver(); });
    controls.addEventListener("start", () => { userMovedCamera = true; if (film.on && !handedOver) { heldFrom = camera.position.clone(); film.flying = false; } interacting = true; touch(); if (cameraTween) { tweens.delete(cameraTween); cameraTween = null; } invalidate(1200); });
    controls.addEventListener("end", () => {
      interacting = false;
      if (film.on && heldFrom && !handedOver) {
        userMovedCamera = false;
        const goal = film.close || film.remake ? film.rig.goal(1e12) : film.whole;
        takeRig();
        if (goal) film.rig.go(goal, { now: nowMs(), ms: 700 });
      }
      heldFrom = null;
      invalidate(900);
    });
    const pointer = new THREE.Vector2();
    function pick(event) {
      const rect = canvas.getBoundingClientRect();
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      const pickable = [];
      for (const record of parts.values()) if (record.visible && !record.heavy) for (const mesh of record.meshes) if (mesh.visible) pickable.push(mesh);
      const hit = firstRealHit(raycaster.intersectObjects(pickable, false));
      return hit ? { record: recordOf(hit.object.userData.regionRef) || parts.get(hit.object.userData.partId), point: hit.point } : null;
    }
    canvas.addEventListener("pointermove", (event) => {
      if (event.buttons) return;
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(() => {
        const hit = pick(event);
        const record = hit?.record;
        const text = record ? (record.spec.label?.text || record.spec.name || "") : "";
        if (!text && !record?.info && !record?.spec.info) { tip.classList.remove("is-on"); canvas.style.cursor = ""; return; }
        canvas.style.cursor = "pointer";
        tip.innerHTML = `${esc(text || record.id)}${record.spec.info || record.info ? `<small>${esc(record.spec.info || record.info)}</small>` : ""}`;
        const rect = stage.getBoundingClientRect();
        const x = clamp(event.clientX - rect.left + 14, 6, width - tip.offsetWidth - 6);
        const y = clamp(event.clientY - rect.top + 16, 6, height - tip.offsetHeight - 6);
        tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
        tip.classList.add("is-on");
      }, 60);
    });
    canvas.addEventListener("dblclick", (event) => {
      const hit = pick(event);
      if (!hit?.record) { reset(); return; }
      // (their own look at a part: theirs from then on, like a drag)
      if (film.on) handOver();
      ownLook(() => applyState({ focus: [hit.record.parent && !hit.record.spec.label ? hit.record.parent.id : hit.record.id] }));
    });

    // ------------------------------------------------------------ size & lifecycle
    // At most 1.5× and about 1.6 million pixels a frame (less when it was
    // too slow once), so a big view never outweighs her avatar on the GPU.
    function setPixelRatio() {
      let ratio = perf.dropped ? 1 : Math.min(global.devicePixelRatio || 1, objectScene ? 2 : 1.5);
      const budget = objectScene ? 2.3e6 : 1.6e6;
      if (width * height * ratio * ratio > budget) ratio = Math.max(1, Math.sqrt(budget / (width * height)));
      renderer.setPixelRatio(ratio);
    }

    function resize(nextWidth, nextHeight) {
      const w = Math.max(1, Math.round(nextWidth));
      const h = Math.max(1, Math.round(nextHeight));
      if (w === width && h === height) return;
      width = w; height = h;
      setPixelRatio();
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      measured = new Map();
      syncToolbar();
      if (film.on && !handedOver) { reframeShot(); return; }
      fit({ direction: camera.position.clone().sub(controls.target), asked: true });
    }

    // Off screen (scrolled away, or the window hidden): no frames at all.
    let shownByHost = true;
    function setVisible(on) {
      shownByHost = Boolean(on);
      applyVisibility();
    }
    function applyVisibility() {
      const next = shownByHost && !doc.hidden;
      if (next === visible) return;
      visible = next;
      if (visible) { lastFrame = nowMs(); touch(); invalidate(200); }
      else if (frameHandle) { global.cancelAnimationFrame(frameHandle); frameHandle = 0; }
    }
    doc.addEventListener("visibilitychange", applyVisibility);

    // A still of the view with its labels, for a paused widget.
    function snapshot({ type = "image/webp", quality = 0.86 } = {}) {
      updateCutFaces();
      drawFrame();
      const ratio = Math.min(1.5, renderer.getPixelRatio());
      const out = doc.createElement("canvas");
      out.width = Math.round(width * ratio);
      out.height = Math.round(height * ratio);
      const ctx = out.getContext("2d");
      ctx.drawImage(renderer.domElement, 0, 0, out.width, out.height);
      ctx.scale(ratio, ratio);
      ctx.font = '500 14.5px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textBaseline = "middle";
      const pill = (x, y, w, h) => {
        ctx.fillStyle = THEME.pill;
        ctx.strokeStyle = THEME.pillLine;
        ctx.lineWidth = 1;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x, y, w, h, 8); else ctx.rect(x, y, w, h);
        ctx.fill(); ctx.stroke();
      };
      // Paper flags and their leaders, as on screen (a polaroid of the figure keeps its labels).
      if (labelMode() === "flags") {
        const ink = leaderInk();
        for (const entry of labels) {
          const layout = entry.layout;
          const el = labelEls.get(`${entry.id}#f`);
          if (!layout?.flag || !el || el.hidden) continue;
          const [ax, ay] = layout.line;
          const path = layout.points || [[layout.line[0], layout.line[1]], [layout.line[2], layout.line[3]]];
          const trace = () => { ctx.beginPath(); ctx.moveTo(path[0][0], path[0][1]); for (const point of path.slice(1)) ctx.lineTo(point[0], point[1]); ctx.stroke(); };
          ctx.lineCap = "round"; ctx.lineJoin = "round";
          ctx.strokeStyle = ink.halo; ctx.lineWidth = 3.4; trace();
          ctx.strokeStyle = ink.line; ctx.lineWidth = 1.45; trace();
          ctx.fillStyle = ink.dot; ctx.strokeStyle = ink.ring; ctx.lineWidth = 1.7; ctx.beginPath(); ctx.arc(ax, ay, 3.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          const tone = flagTone(entry);
          ctx.save();
          ctx.shadowColor = "rgba(0,0,0,0.18)"; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
          ctx.fillStyle = mixCss(tone, "#ffffff", 0.84);
          ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(layout.x, layout.y, layout.w, layout.h, 3); else ctx.rect(layout.x, layout.y, layout.w, layout.h); ctx.fill();
          ctx.restore();
          ctx.fillStyle = tone; ctx.fillRect(layout.x, layout.y, 4, layout.h);
          ctx.fillStyle = "#25262a";
          ctx.font = '19px "Ren Hand", "Patrick Hand", system-ui, sans-serif';
          ctx.textAlign = "left";
          ctx.fillText(entry.text, layout.x + 13, layout.y + layout.h / 2 + 1);
        }
      }
      for (const entry of labels) {
        const layout = entry.layout;
        const el = labelEls.get(entry.id);
        if (!el || el.hidden) continue;
        if (layout && entry.kind === "callout" && labelMode() === "callouts") {
          const [x0, y0, x1, y1, x2, y2] = layout.line;
          ctx.strokeStyle = THEME.leader;
          ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
          ctx.fillStyle = THEME.ink;
          ctx.beginPath(); ctx.arc(x0, y0, 3.4, 0, Math.PI * 2); ctx.fill();
          pill(layout.x, layout.y, layout.w, layout.h);
          ctx.fillStyle = THEME.ink;
          ctx.textAlign = layout.side === "left" ? "right" : "left";
          ctx.fillText(entry.text, layout.side === "left" ? layout.x + layout.w - 25 : layout.x + 25, layout.y + layout.h / 2);
        } else if (entry.kind === "readout" && entry.text) {
          const match = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(el.style.transform || "");
          if (!match) continue;
          const w = measureLabel(entry); const h = 27;
          pill(Number(match[1]), Number(match[2]), w, h);
          ctx.fillStyle = THEME.ink;
          ctx.textAlign = "left";
          ctx.fillText(entry.text, Number(match[1]) + 9, Number(match[2]) + h / 2);
        } else if (entry.kind === "pin" && entry.text && !entry.sub) {
          const match = /translate(?:3d)?\((-?[\d.]+)px, (-?[\d.]+)px/.exec(el.style.transform || "");
          if (!match) continue;
          const w = measureLabel(entry); const h = 22;
          pill(Number(match[1]), Number(match[2]), w, h);
          ctx.fillStyle = THEME.ink;
          ctx.textAlign = "center";
          ctx.fillText(entry.text, Number(match[1]) + w / 2, Number(match[2]) + h / 2);
        }
      }
      try { return out.toDataURL(type, quality); } catch { return null; }
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      if (frameHandle) global.cancelAnimationFrame(frameHandle);
      clearTimeout(restTimer); clearTimeout(paramTimer); clearTimeout(hoverTimer); clearTimeout(hintTimer); clearTimeout(armTimer); clearTimeout(pathsTimer); clearTimeout(autoTimer);
      if (ground) { ground.geometry.dispose(); ground.material.dispose(); }
      clearRevealTimers();
      clearTimeout(reveal.waitTimer);
      stopFilming();
      ink?.dispose?.();
      ghostInk?.dispose?.();
      contact?.dispose?.();
      solidView?.dispose();
      doc.removeEventListener("visibilitychange", applyVisibility);
      for (const mixer of importedClips) { mixer.stopAllAction(); mixer.uncacheRoot(mixer.getRoot()); }
      for (const entry of animations) disposePathVisuals(entry);
      controls.dispose();
      scene.traverse((object) => { object.geometry?.dispose?.(); });
      for (const item of disposables) item.dispose?.();
      pmremTarget?.dispose?.();
      renderer.dispose();
      try { renderer.forceContextLoss(); } catch { /* already gone */ }
      stage.remove();
    }

    // ------------------------------------------------------------ boot
    setPixelRatio();
    renderer.setSize(width, height, false);
    const ready = (async () => {
      await buildAll();
      for (const step of spec.steps || []) {
        if (Array.isArray(step.build) && step.build.length) {
          // Parts a step builds exist from the start, hidden until that step.
          const added = await addParts(step.build);
          for (const record of added) record.bornAt = timeline.length;
        }
        timeline.push({ id: step.id || `step${timeline.length + 1}`, spec: step });
      }
      setupAnimations();
      buildParams();
      buildToolbar();
      explodeAmount = explodeTarget = spec.explode?.amount || 0;
      if (spec.labels === "off") labelsOn = false;
      updateAnimations(0);
      applyTransforms();
      {
        // Parts wait where their "start" puts them; parts of later steps are hidden.
        const pose = poseAt(-1);
        for (const record of parts.values()) {
          const pos = pose.pos.get(record.id);
          if (pos) record.offPos.copy(pos);
          if (!pose.visible.get(record.id) && !record.spec.hidden) { hiddenSet.add(record.id); setOwnVisible(record, false); }
        }
        applyTransforms();
      }
      autoHousings();
      buildTimelineBar();
      controls.autoRotate = autoRotate;
      if (solidView?.solids.size) solidView.deform();
      fit({ direction: viewDirection3(defaultView()), box: timeline.length ? fullEnvelope(poseAt(-1)) : null, margin: bootMargin() });
      if (spec.section?.enabled) setSection({ enabled: true, ...(typeof spec.section.at === "number" ? { at: spec.section.at } : {}) }, { duration: 1 });
      refreshLook();
      studioFollow(true);
      updateCutFaces();
      drawFrame();
      layoutLabels();
      // It turns from the first frame: framed for the turn too (framed at rest,
      // a wide figure's near end swung out of the picture).
      startTurntable();
      // Labels measured now that they are in the page: fit again with their real widths.
      fit({ direction: viewDirection3(defaultView()), box: timeline.length ? fullEnvelope(poseAt(-1)) : null, margin: bootMargin() });
      appearDrop = contentRadius * 0.1;
      // The model draws itself part by part (not when it is being restored).
      const staged = objectScene && spec.build !== false && parts.size > 1 && parts.size <= 160 && !options.instant;
      if (staged) {
        // (ghosts of parts still to come are there already, faint)
        const shownNow = [...parts.values()].filter((record) => record.visible && !record.preview);
        if (paceWanted()) queueReveal(shownNow);
        else {
          const gap = Math.min(70, 1300 / shownNow.length);
          shownNow.forEach((record, i) => popIn(record, 520, i * gap));
        }
      }
      burstUntil = nowMs() + 700;
      drawFrame();
      layoutLabels();
      setTimeout(onRest, 60);
      booted = true;
      bootedAt = nowMs();
      // Motion waits for her sentence about it (or starts shortly after showing).
      armAutoplay();
      // In a chat the steps play by themselves once; a lesson cues them.
      if (timeline.length && !narrated && spec.autoplay !== false) setTimeout(() => { if (!destroyed && timelineIndex < 0 && !autoPlaying) playSteps(-1); }, 2200);
      syncToolbar();
      invalidate(400);
      return handle;
    })();
    ready.then(standing, standing);

    // Render QA (the bench, round 5): how much of the finished figure's
    // outline the first frame showed. The first diagnostics call notes the
    // camera, the turntable and the parts drawn then; each later call draws
    // the parts shown now (the figure as it ends) through that first view
    // into a small offscreen mask, flat and unlit, with a frustum 1.6x wider
    // so outline outside the frame counts too. share = mask pixels of the
    // parts drawn at first, inside that frame / mask pixels of the whole
    // figure. (A measuring hook only: nothing on screen changes.)
    let probeView = null;
    let probeTarget = null;
    let probeMaterial = null;
    const PROBE_SKIP = new Set(["flow", "link", "arrow", "line", "curve", "text", "axes", "grid", "field_lines", "group"]);
    function silhouetteProbe() {
      if (!parts.size) return null;
      world.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);
      const drawnNow = (record) => record.visible && (Boolean(record.preview) || record.meshes.some((mesh) => mesh.visible));
      if (!probeView) probeView = { proj: camera.projectionMatrix.clone(), view: camera.matrixWorldInverse.clone(), world: world.matrixWorld.clone(), drawn: new Set([...parts.values()].filter(drawnNow).map((record) => record.id)) };
      const W = 240; const H = 160; const SPAN = 1.6;
      if (!probeTarget) { probeTarget = new THREE.WebGLRenderTarget(W, H, { depthBuffer: true }); probeMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }); }
      // The first view, for the model where it is now (the turntable may have turned since).
      const cam = new THREE.PerspectiveCamera();
      cam.matrixAutoUpdate = false;
      const viewNow = probeView.view.clone().multiply(probeView.world).multiply(new THREE.Matrix4().copy(world.matrixWorld).invert());
      cam.matrix.copy(viewNow).invert();
      cam.matrixWorldNeedsUpdate = true;
      cam.projectionMatrix.copy(probeView.proj).premultiply(new THREE.Matrix4().makeScale(1 / SPAN, 1 / SPAN, 1));
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      const shown = [...parts.values()].filter((record) => record.visible && !PROBE_SKIP.has(record.spec.shape));
      const saved = [];
      scene.traverse((object) => { saved.push([object, object.visible]); });
      const pixels = new Uint8Array(W * H * 4);
      const draw = (records) => {
        for (const [object] of saved) if (object !== scene) object.visible = false;
        for (const record of records) for (const mesh of record.meshes) {
          if (!mesh.geometry) continue;
          for (let node = mesh; node && node !== scene; node = node.parent) node.visible = true;
        }
        const prevTarget = renderer.getRenderTarget(); const prevOverride = scene.overrideMaterial; const prevBackground = scene.background;
        const prevColor = renderer.getClearColor(new THREE.Color()); const prevAlpha = renderer.getClearAlpha(); const prevShadow = renderer.shadowMap.autoUpdate;
        scene.overrideMaterial = probeMaterial; scene.background = null; renderer.shadowMap.autoUpdate = false;
        renderer.setRenderTarget(probeTarget); renderer.setClearColor(0x000000, 0); renderer.clear(true, true, false);
        renderer.render(scene, cam);
        renderer.readRenderTargetPixels(probeTarget, 0, 0, W, H, pixels);
        renderer.setRenderTarget(prevTarget); renderer.setClearColor(prevColor, prevAlpha); renderer.shadowMap.autoUpdate = prevShadow;
        scene.overrideMaterial = prevOverride; scene.background = prevBackground;
        return pixels.slice();
      };
      let total = 0; let seen = 0;
      try {
        const whole = draw(shown);
        const first = draw(shown.filter((record) => probeView.drawn.has(record.id)));
        const x0 = Math.floor(W * (0.5 - 0.5 / SPAN)); const x1 = Math.ceil(W * (0.5 + 0.5 / SPAN)); const y0 = Math.floor(H * (0.5 - 0.5 / SPAN)); const y1 = Math.ceil(H * (0.5 + 0.5 / SPAN));
        for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
          const i = (y * W + x) * 4;
          if (!whole[i]) continue;
          total += 1;
          if (first[i] && x >= x0 && x < x1 && y >= y0 && y < y1) seen += 1;
        }
      } finally {
        for (const [object, visible] of saved) object.visible = visible;
      }
      return { share: total ? Number((seen / total).toFixed(3)) : 0, firstParts: probeView.drawn.size, parts: shown.length, pixels: total };
    }

    const handle = {
      THREE, scene, camera, renderer, controls, root: world, spec, ready,
      part: (id) => parts.get(id)?.node || null,
      parts: () => [...parts.keys()],
      state: (value, options) => { if (typeof value === "string") cue(value); else applyState(value, options); filmCue(); },
      explode: (amount = 1) => applyState({ explode: amount }),
      section: (value = { enabled: true }) => applyState({ section: value }),
      xray: (value = true) => applyState({ xray: value }),
      isolate: (ids) => applyState({ isolate: ids || false }),
      highlight: (ids) => applyState({ highlight: ids || false }),
      focus: (ids) => applyState({ focus: ids || false }),
      view: (name) => applyState({ view: name }),
      labels: (value = true) => applyState({ labels: value }),
      setParam: (name, value) => setParam(name, value),
      play: (id) => applyState({ play: id ? [id] : "all" }),
      stop: (id) => applyState({ stop: id ? [id] : "all" }),
      fit: () => fit({}),
      reset,
      cue: (name, data, step) => { cue(name, data, step); filmCue(); },
      narration,
      speech,
      finish,
      replay: () => replay(),
      addParts: (list, options) => buildMore(list, options),
      step: (which) => { gotoStep(typeof which === "number" ? which : stepIndexOf(which)); filmCue(true); },
      playSteps: () => playSteps(-1),
      timeline: () => ({ index: timelineIndex, steps: timeline.map((entry) => entry.id) }),
      resize,
      setVisible,
      snapshot,
      invalidate: () => invalidate(),
      destroy,
      labelState: () => labels.filter((entry) => entry.kind === "callout").map((entry) => {
        const world = anchorWorld(entry, new THREE.Vector3());
        return { text: entry.text, part: entry.partId, allowed: labelAllowed(entry), clipped: Boolean(entry.clipped), occluded: Boolean(entry.occluded), cached: Boolean(entry.cachedLocal), planeDistance: sectionOn ? Number(sectionPlane.distanceToPoint(world).toFixed(4)) : null, shown: labelEls.get(entry.id) ? !labelEls.get(entry.id).hidden : false };
      }),
      diagnostics: () => ({
        parts: parts.size, labels: labels.length, triangles: litInfo.triangles, calls: litInfo.calls, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures,
        pixelRatio: renderer.getPixelRatio(), canvas: [renderer.domElement.width, renderer.domElement.height], environment: Boolean(pmremTarget), shadows: shadowsOn,
        contactShadow: Boolean(contact && contactShown),
        ink: Boolean(ink), inkFrames: inkPerf.frames, inkAvgMs: inkPerf.frames ? inkPerf.ms / inkPerf.frames : 0, turntable: turnState.enabled, yaw: Math.round((turnState.yaw / DEG) * 10) / 10, revealWaiting: reveal.items.length, lineLeft: narr ? Math.round(narr.at + narr.ms - nowMs()) : null, revealed: reveal.released, firstPartMs: reveal.firstAt ? Math.round(reveal.firstAt - createdAt) : null, orbit: Math.round(turnState.orbitW * 100) / 100, flagBudget: flagBudget(), flows: flows.length, explode: explodeAmount, section: sectionOn, xray: Boolean(xrayKeep), playing, clock,
        frames: perf.frames, avgCpuMs: perf.frames ? perf.cpuMs / perf.frames : 0, avgGapMs: perf.gaps ? perf.gapMs / perf.gaps : 0, maxGapMs: perf.maxGap, droppedTo1x: perf.dropped,
        animations: animations.map((entry) => ({ id: entry.id, type: entry.type, started: entry.started, active: entry.active, seconds: entry.durationSec, points: entry.path?.keyIndex.length || 0, reached: entry.current?.reached ?? null, progress: entry.started ? progressOf(entry, clock) : 0 })),
        assembly: assemblyReport(),
        lastFit, detail: { ...diagDetail, on: Boolean(detailBox) },
        shots: film.on ? { kind: film.kind, on: film.ids, close: film.close, handedOver, calm: calmMotion, cropped: film.cropped, veil: Math.round(film.veil * 100) / 100, scoutMs: Math.round(film.scoutMs * 10) / 10, scoutWait: Math.round(film.scoutWait || 0), log: film.log } : null,
        unseen: (() => { try { return unseenParts(); } catch { return []; } })(),
        flagState: labels.filter((entry) => entry.kind === "callout").slice(0, 40).map((entry) => [entry.text, labelEligible(entry) ? 1 : 0, entry.clipped ? 1 : 0, flagPick?.has?.(entry.id) ? 1 : 0, entry.occluded ? 1 : 0, hiddenSet.has(baseId(entry.partId)) ? 1 : 0, isolateSet ? (isolateSet.has(entry.partId) ? 1 : 0) : -1]),
        readouts: labels.filter((entry) => entry.kind === "readout").map((entry) => entry.text), callouts: labels.filter((entry) => entry.kind === "callout").map((entry) => `${entry.text}@${entry.partId}`), flagOverlaps: flagOverlaps(), leaders: leaderStats, flagObject: lastFlagObject, flagArrivals, flagJumps, flagJumpLog, flagBoxes: { width, height, flags: lastFlagItems.map((item) => [item.entry.text, item.spot?.row, Math.round(item.spot?.x ?? -1), Math.round(item.spot?.y ?? -1), Math.round(item.entry.flagPos?.x ?? -1), Math.round(item.w), labelEls.get(`${item.entry.id}#f`)?.offsetWidth ?? -1]) }, timeline: { index: timelineIndex, steps: timeline.map((entry) => entry.id) },
        ball: (() => { const record = animations.find((entry) => entry.type === "path")?.targets?.[0] || [...parts.values()].find((item) => item.spec.on || item.dependsOnT); if (!record) return null; const p = record.node.getWorldPosition(new THREE.Vector3()); return [p.x, p.y, p.z].map((v) => Math.round(v * 1000) / 1000); })(),
        fx: animations.filter((entry) => entry.fx).map((entry) => ({ id: entry.id, trail: Boolean(entry.fx.trail), trailDrawn: entry.fx.trail ? entry.fx.trail.mesh.geometry.drawRange.count : 0, dots: entry.fx.markers ? entry.fx.markers.mesh.count : 0, arrow: entry.fx.arrow ? entry.fx.arrow.group.visible : null })),
        silhouette: silhouetteProbe(),
      }),
      resetPerf: () => { Object.assign(perf, { frames: 0, cpuMs: 0, gaps: 0, gapMs: 0, ema: 0, emaCount: 0, maxGap: 0 }); },
    };
    return handle;
  }

  global.RenThreeD = { create, shellsFor, ELEMENTS: ELEMENT_LIST, PLANETS };
})(typeof globalThis !== "undefined" ? globalThis : window);
