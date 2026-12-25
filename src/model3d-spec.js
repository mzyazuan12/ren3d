// Ren 3D model specs: the declarative JSON a language model (or you) writes
// for one figure. normalizeModelSpec() validates and repairs it,
// with errors worded so the model can fix its call, and lists what the page
// must fetch first (Commons 3D files, PubChem molecules, RCSB proteins). Pure and
// deterministic: use it in Node to check a spec, and the browser runs it
// again before ren-3d.js builds the scene (normalizing is idempotent).
(function initModelSpec(root, factory) {
  "use strict";
  const engine = (typeof module === "object" && module.exports)
    ? (() => { try { return require("./ren3d/expr.js"); } catch { return null; } })()
    : null;
  const kitSchema = (typeof module === "object" && module.exports)
    ? (() => { try { return require("./ren3d/kit-schema.js"); } catch { return null; } })()
    : null;
  const assembly = (typeof module === "object" && module.exports)
    ? (() => { try { return require("./ren3d/assembly.js"); } catch { return null; } })()
    : null;
  const solidSpec = (typeof module === "object" && module.exports)
    ? (() => { try { return require("./ren3d/solid-spec.js"); } catch { return null; } })()
    : null;
  const shots = (typeof module === "object" && module.exports)
    ? (() => { try { return require("./ren3d/shots.js"); } catch { return null; } })()
    : null;
  const api = factory(() => engine || root.RenExpr || null, () => kitSchema || root.RenKitSchema || null, () => assembly || root.RenAssembly || null, () => solidSpec || root.RenSolidSpec || null, () => shots || root.RenShots || null);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.RenModelSpec = api;
})(typeof globalThis !== "undefined" ? globalThis : this, (getEngine, getKits, getAssembly, getSolid, getShots) => {
  "use strict";

  const LIMITS = Object.freeze({ parts: 300, atoms: 4000, bonds: 6000, animations: 60, states: 30, params: 12, points: 2000, labels: 60, cells: 6, resolution: 160, surface: 64, charges: 12, steps: 200 });

  const SHAPES = [
    "box", "sphere", "cylinder", "cone", "capsule", "torus", "ring", "disc", "plane", "polyhedron",
    "tube", "lathe", "extrude", "arrow", "line", "curve", "helix", "gear", "text", "group",
    "molecule", "lattice", "atom", "orbital", "dna", "planet", "surface", "parametric", "axes", "grid", "field_lines", "model", "protein", "solid",
  ];
  const GENERATORS = new Set(["molecule", "lattice", "atom", "orbital", "dna", "planet", "surface", "parametric", "axes", "grid", "field_lines", "protein"]);

  const SHAPE_ALIASES = {
    cube: "box", cuboid: "box", block: "box", brick: "box", slab: "box", rect: "box", rectangle: "box", beam: "box", plate: "box",
    ball: "sphere", orb: "sphere", bead: "sphere", dot: "sphere", point: "sphere", ellipsoid: "sphere",
    rod: "cylinder", shaft: "cylinder", pipe: "cylinder", pillar: "cylinder", column: "cylinder", can: "cylinder", wire: "cylinder", axle: "cylinder", prism: "cylinder", tank: "cylinder",
    pyramid: "cone", funnel: "cone", pill: "capsule",
    donut: "torus", doughnut: "torus", loop: "torus",
    annulus: "ring", washer: "ring", disk: "disc", circle: "disc", coin: "disc",
    floor: "plane", ground: "plane", sheet: "plane", quad: "plane", square: "plane",
    tetrahedron: "polyhedron", octahedron: "polyhedron", dodecahedron: "polyhedron", icosahedron: "polyhedron", polyhedra: "polyhedron", platonic: "polyhedron",
    path: "tube", hose: "tube", cable: "tube", pipe_path: "tube",
    revolve: "lathe", revolution: "lathe", vase: "lathe", profile: "lathe",
    extrusion: "extrude", shape2d: "extrude", polygon: "extrude",
    vector: "arrow", pointer: "arrow", force: "arrow",
    polyline: "line", segment: "line", lines: "line",
    parametric_curve: "curve", trajectory: "curve", orbit_path: "curve",
    spring: "helix", coil: "helix", spiral: "helix", solenoid: "helix",
    cog: "gear", gearwheel: "gear", sprocket: "gear",
    label: "text", annotation: "text", note: "text",
    empty: "group", node: "group", pivot: "group", assembly: "group",
    compound: "molecule", mol: "molecule", chemical: "molecule",
    crystal: "lattice", unit_cell: "lattice", crystal_lattice: "lattice",
    bohr: "atom", bohr_model: "atom", element: "atom",
    atomic_orbital: "orbital", electron_cloud: "orbital",
    double_helix: "dna", helix_dna: "dna",
    globe: "planet", earth: "planet", world: "planet", star: "planet", moon: "planet",
    plot3d: "surface", graph3d: "surface", function: "surface", heightmap: "surface", surface_plot: "surface",
    parametric_surface: "parametric",
    axis: "axes", coordinate_axes: "axes", frame: "axes",
    grid_plane: "grid",
    field: "field_lines", efield: "field_lines", electric_field: "field_lines", fieldlines: "field_lines",
    mesh: "model", stl: "model", glb: "model", gltf: "model", obj: "model", asset: "model", file: "model", object3d: "model",
    pdb: "protein", macromolecule: "protein",
    csg: "solid", sdf: "solid", sculpt: "solid", sculpture: "solid", boolean: "solid", implicit: "solid", fused: "solid", solid_ops: "solid",
  };

  const MATERIALS = ["matte", "plastic", "metal", "paint", "glass", "glow", "ghost", "wire", "skin", "rubber", "ceramic", "chrome", "wood"];
  const MATERIAL_ALIASES = { shiny: "plastic", glossy: "paint", gloss: "paint", painted: "paint", lacquer: "paint", enamel: "paint", car_paint: "paint", timber: "wood", teak: "wood", oak: "wood", plank: "wood", metallic: "metal", steel: "metal", iron: "metal", aluminium: "metal", aluminum: "metal", gold: "metal", copper: "metal", silver: "chrome", mirror: "chrome", transparent: "glass", translucent: "glass", crystal: "glass", water: "glass", emissive: "glow", light: "glow", neon: "glow", lamp: "glow", hologram: "ghost", xray: "ghost", wireframe: "wire", flesh: "skin", organic: "skin", tissue: "skin", soft: "rubber", porcelain: "ceramic", bone: "ceramic", flat: "matte", paper: "matte", stone: "matte", rock: "matte", clay: "matte" };

  const VIEWS = ["iso", "front", "back", "left", "right", "top", "bottom"];
  // Driver names models use for "make it move" on parts without that driver.
  const MOTION_VERBS = new Set(["spin", "rotate", "turn", "run", "running", "start", "on", "go", "play", "motor", "drive", "spinning", "speed", "rpm"]);
  // Kits a plain cylinder turns into when its id names one (radius, height →
  // the kit's own size fields).
  const radiusLength = (r, h) => ({ radius: r, ...(h ? { length: h } : {}) });
  const SOLID_KITS = {
    piston: { kit: "piston", size: (r, h) => ({ radius: r, ...(h ? { height: h } : {}) }) },
    shaft: { kit: "shaft", size: radiusLength },
    crankshaft: { kit: "crank", size: (r, h) => ({ radius: r * 0.45, throw: r, ...(h ? { length: h } : {}) }) },
    crank: { kit: "crank", size: (r, h) => ({ radius: r * 0.45, throw: r, ...(h ? { length: h } : {}) }) },
    camshaft: { kit: "cam", size: radiusLength },
    valve: { kit: "valve", size: (r, h) => ({ radius: r, kind: "poppet", ...(h ? { length: h } : {}) }) },
    sparkplug: { kit: "sparkplug", size: radiusLength },
    spark: { kit: "sparkplug", size: radiusLength },
    motor: { kit: "motor", size: radiusLength },
    wheel: { kit: "wheel", size: (r, h) => ({ radius: r, ...(h ? { width: h } : {}) }) },
    lens: { kit: "lens", size: (r, h) => ({ radius: r, ...(h ? { height: h } : {}) }) },
    battery: { kit: "battery", size: radiusLength },
    bearing: { kit: "bearing", size: (r, h) => ({ outer: r, inner: r * 0.5, ...(h ? { width: h } : {}) }) },
  };
  // Kit parts with a moving piece a step can set (0 … 1).
  const KIT_DRIVERS = { fpc: ["latch"], valve: ["open"] };
  const LABEL_MODES = ["callouts", "flags", "columns", "pins", "legend", "off"];
  const CONTROL_ITEMS = ["reset", "explode", "section", "xray", "labels", "play", "rotate"];
  const POLYHEDRA = { tetra: "tetra", tetrahedron: "tetra", cube: "cube", hexahedron: "cube", octa: "octa", octahedron: "octa", dodeca: "dodeca", dodecahedron: "dodeca", icosa: "icosa", icosahedron: "icosa" };
  const LATTICES = ["sc", "bcc", "fcc", "hcp", "nacl", "cscl", "diamond", "zincblende", "perovskite", "fluorite"];
  const LATTICE_ALIASES = { simple_cubic: "sc", cubic: "sc", primitive: "sc", body_centered: "bcc", body_centred: "bcc", body_centered_cubic: "bcc", face_centered: "fcc", face_centred: "fcc", face_centered_cubic: "fcc", ccp: "fcc", hexagonal: "hcp", hexagonal_close_packed: "hcp", rock_salt: "nacl", rocksalt: "nacl", halite: "nacl", sodium_chloride: "nacl", caesium_chloride: "cscl", cesium_chloride: "cscl", zinc_blende: "zincblende", sphalerite: "zincblende", zns: "zincblende", catio3: "perovskite", caf2: "fluorite" };
  const MOLECULE_STYLES = ["ball_and_stick", "space_filling", "stick", "wireframe"];
  const COLORMAPS = ["viridis", "plasma", "cool", "heat", "terrain", "ocean", "mono", "diverging"];
  const ORBITAL_SHAPES = ["s", "px", "py", "pz", "dxy", "dxz", "dyz", "dx2y2", "dz2", "fz3", "fxz2", "fyz2", "fxyz", "fzx2y2", "fxx23y2", "fy3x2y2"];
  const PLANET_PRESETS = ["earth", "mars", "moon", "mercury", "venus", "jupiter", "saturn", "sun", "neptune", "uranus"];
  const ELEMENT_SYMBOLS = "H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og".split(" ");
  const ELEMENT_NAMES = "hydrogen helium lithium beryllium boron carbon nitrogen oxygen fluorine neon sodium magnesium aluminium silicon phosphorus sulfur chlorine argon potassium calcium scandium titanium vanadium chromium manganese iron cobalt nickel copper zinc gallium germanium arsenic selenium bromine krypton rubidium strontium yttrium zirconium niobium molybdenum technetium ruthenium rhodium palladium silver cadmium indium tin antimony tellurium iodine xenon caesium barium lanthanum cerium praseodymium neodymium promethium samarium europium gadolinium terbium dysprosium holmium erbium thulium ytterbium lutetium hafnium tantalum tungsten rhenium osmium iridium platinum gold mercury thallium lead bismuth polonium astatine radon francium radium actinium thorium protactinium uranium neptunium plutonium americium curium berkelium californium einsteinium fermium mendelevium nobelium lawrencium rutherfordium dubnium seaborgium bohrium hassium meitnerium darmstadtium roentgenium copernicium nihonium flerovium moscovium livermorium tennessine oganesson".split(" ");

  // ------------------------------------------------------------ helpers
  // A set of part ids that, when deferring, accepts ids not built yet and
  // remembers them.
  class DeferringSet extends Set {
    constructor(items, defer = false) { super(items); this.defer = defer; this.deferred = new Set(); }
    has(id) {
      if (super.has(id)) return true;
      if (!this.defer || !id || typeof id !== "string" || !/^[A-Za-z0-9_\-]{1,48}$/.test(id)) return false;
      this.deferred.add(id);
      return true;
    }
  }
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const isNum = (value) => typeof value === "number" && Number.isFinite(value);
  const numeric = (value) => (isNum(value) ? true : typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value)));
  const oneLine = (value, max = 160) => String(value == null ? "" : value).replace(/\s+/g, " ").trim().slice(0, max);
  const cleanId = (value) => String(value == null ? "" : value).trim().replace(/[^A-Za-z0-9_\-]/g, "").slice(0, 48);
  const asArray = (value) => (value == null || value === "" ? [] : Array.isArray(value) ? value : [value]);
  const keyOf = (value) => String(value == null ? "" : value).trim().toLowerCase().replace(/[\s-]+/g, "_");
  const copy = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));

  // A reference to a part, or to a named region of a solid: "heart.Left
  // ventricle" and a bare "left ventricle" become "heart.Left_ventricle".
  // (ctx.solids: the solids known so far.) A region the solid does not have
  // falls back to the solid itself.
  function refOf(raw, ids, ctx) {
    const text = String(raw == null ? "" : raw).trim();
    const id = cleanId(text);
    const Solid = getSolid();
    if (!Solid || !ctx) return id;
    const dot = text.indexOf(".");
    if (dot < 0 && Set.prototype.has.call(ids, id)) return id;
    const hit = ctx.solids?.size ? Solid.resolve(text, ctx.solids) : null;
    if (hit) return hit.id;
    if (dot <= 0) return id;
    const owner = cleanId(text.slice(0, dot));
    if (ctx.solids?.has(owner) || Set.prototype.has.call(ids, owner)) return owner;
    return Solid.regionKey(text.slice(dot + 1)) ? `${owner}.${Solid.regionId(text.slice(dot + 1))}` : owner;
  }
  const baseOf = (ref) => String(ref).split(".")[0];
  // A solid another part adds to ("into"): the target as it will be, for its region names.
  function knowSolid(part, ctx) {
    if (!part || part.shape !== "solid" || !Array.isArray(part.ops)) return;
    if (!ctx.solids) ctx.solids = new Map();
    const target = part.into && ctx.solids.get(part.into);
    if (part.into) ctx.solids.set(part.into, { id: part.into, shape: "solid", ops: [...(target?.ops || []), ...part.ops] });
    else ctx.solids.set(part.id, part);
  }

  function maybeJson(value) {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    if (!/^[[{]/.test(trimmed)) return value;
    try { return JSON.parse(trimmed.replace(/,\s*([\]}])/g, "$1")); } catch { return value; }
  }

  function elementSymbol(value) {
    if (value == null || value === "") return "";
    if (isNum(value) || /^\d+$/.test(String(value).trim())) {
      const z = Math.round(Number(value));
      return ELEMENT_SYMBOLS[z - 1] || "";
    }
    const raw = String(value).trim();
    const exact = ELEMENT_SYMBOLS.find((symbol) => symbol === raw);
    if (exact) return exact;
    const folded = ELEMENT_SYMBOLS.find((symbol) => symbol.toLowerCase() === raw.toLowerCase());
    if (folded) return folded;
    const name = raw.toLowerCase().replace(/[^a-z]/g, "").replace(/^aluminum$/, "aluminium").replace(/^cesium$/, "caesium").replace(/^sulphur$/, "sulfur");
    const index = ELEMENT_NAMES.indexOf(name);
    return index >= 0 ? ELEMENT_SYMBOLS[index] : "";
  }

  // An expression context: the names a number may use.
  function makeExprContext(paramNames = []) {
    return { params: paramNames, cache: new Map() };
  }

  // value → number | "expression" (validated); null when unusable.
  function checkExpr(source, ctx, { allowT = true } = {}) {
    const text = String(source).trim().replace(/π/g, "pi").replace(/×/g, "*").replace(/−/g, "-").replace(/·/g, "*").replace(/÷/g, "/");
    if (!text) return { error: "is empty" };
    if (text.length > 600) return { error: "is longer than 600 characters" };
    if (Number.isFinite(Number(text))) return { value: Number(text) };
    const engine = getEngine();
    const vars = allowT ? ["t", ...ctx.params] : [...ctx.params];
    if (engine?.compileExpression) {
      try {
        const fn = engine.compileExpression(text, vars);
        // A constant expression ("2*pi") becomes its number.
        const usesVar = vars.some((name) => new RegExp(`(^|[^A-Za-z0-9_])${name}([^A-Za-z0-9_(]|$)`).test(text));
        if (!usesVar) {
          const value = fn({});
          if (Number.isFinite(value)) return { value: Math.round(value * 1e9) / 1e9 };
        }
      } catch (error) {
        const message = String(error?.message || error);
        if (!allowT && /Unknown name "t"/.test(message)) return { error: `uses t (time), which only positions, rotations and scales may use; animate sizes with "scale" or an animation instead` };
        return { error: message.replace(/^Unknown name/, "has the unknown name") };
      }
    }
    return { value: text };
  }

  // A number or expression field; pushes an error and returns fallback when bad.
  function num(raw, fallback, where, ctx, issues, { min = -Infinity, max = Infinity, allowT = false, integer = false } = {}) {
    if (raw == null || raw === "") return fallback;
    if (isNum(raw)) return integer ? Math.round(clamp(raw, min, max)) : clamp(raw, min, max);
    if (typeof raw === "string") {
      const checked = checkExpr(raw, ctx, { allowT });
      if (checked.error) { issues.errors.push(`${where} ${String(checked.error).replace(/\.+$/, "")}.`); return fallback; }
      if (isNum(checked.value)) return integer ? Math.round(clamp(checked.value, min, max)) : clamp(checked.value, min, max);
      return checked.value;
    }
    issues.errors.push(`${where} must be a number (or an expression string), not ${JSON.stringify(raw).slice(0, 40)}.`);
    return fallback;
  }

  function vec3(raw, fallback, where, ctx, issues, { allowT = true } = {}) {
    if (raw == null || raw === "") return fallback == null ? null : fallback.slice();
    let list = raw;
    if (typeof raw === "string" && /^\s*\[/.test(raw)) list = maybeJson(raw);
    else if (raw && typeof raw === "object" && !Array.isArray(raw)) list = [raw.x ?? 0, raw.y ?? 0, raw.z ?? 0];
    else if (numeric(raw)) list = [Number(raw), Number(raw), Number(raw)];
    if (!Array.isArray(list)) { issues.errors.push(`${where} must be [x, y, z].`); return fallback == null ? null : fallback.slice(); }
    if (list.length === 2) list = [list[0], list[1], 0];
    if (list.length !== 3) { issues.errors.push(`${where} must have 3 numbers [x, y, z]; it has ${list.length}.`); return fallback == null ? null : fallback.slice(); }
    return list.map((value, index) => num(value, fallback ? fallback[index] : 0, `${where}[${index}]`, ctx, issues, { allowT }));
  }

  function points3(raw, where, ctx, issues, { min = 2, max = LIMITS.points } = {}) {
    const list = asArray(maybeJson(raw));
    if (list.length < min) { issues.errors.push(`${where} needs at least ${min} points like [[0,0,0],[1,0,0]].`); return []; }
    if (list.length > max) issues.warnings.push(`${where}: only the first ${max} points are used.`);
    return list.slice(0, max).map((point, index) => vec3(point, [0, 0, 0], `${where}[${index}]`, ctx, issues, { allowT: false }));
  }

  function points2(raw, where, issues, { min = 3, max = LIMITS.points } = {}) {
    const list = asArray(maybeJson(raw));
    if (list.length < min) { issues.errors.push(`${where} needs at least ${min} points like [[0,0],[1,0],[0,1]].`); return []; }
    if (list.length > max) issues.warnings.push(`${where}: only the first ${max} points are used.`);
    const out = [];
    list.slice(0, max).forEach((point, index) => {
      const pair = Array.isArray(point) ? point : (point && typeof point === "object" ? [point.x, point.y] : null);
      if (!pair || !numeric(pair[0]) || !numeric(pair[1])) { issues.errors.push(`${where}[${index}] must be [x, y] numbers.`); return; }
      out.push([Number(pair[0]), Number(pair[1])]);
    });
    return out;
  }

  function range2(raw, fallback, where, issues) {
    const list = maybeJson(raw);
    if (list == null || list === "") return fallback.slice();
    if (!Array.isArray(list) || list.length !== 2) { issues.errors.push(`${where} must be [min, max].`); return fallback.slice(); }
    const pair = list.map((value) => {
      if (isNum(value)) return value;
      const checked = checkExpr(String(value), makeExprContext([]), { allowT: false });
      return isNum(checked.value) ? checked.value : NaN;
    });
    if (!pair.every(Number.isFinite) || pair[0] === pair[1]) { issues.errors.push(`${where} must be two different numbers [min, max].`); return fallback.slice(); }
    return pair[0] < pair[1] ? pair : [pair[1], pair[0]];
  }

  function colorValue(raw) {
    if (raw == null || raw === "") return undefined;
    if (isNum(raw)) return `#${Math.max(0, Math.min(0xffffff, Math.round(raw))).toString(16).padStart(6, "0")}`;
    const text = String(raw).trim().slice(0, 40);
    if (/^0x[0-9a-f]{6}$/i.test(text)) return `#${text.slice(2)}`;
    return text;
  }

  function axisValue(raw, fallback = "y") {
    const text = keyOf(raw);
    if (["x", "y", "z"].includes(text)) return text;
    if (text === "horizontal") return "x";
    if (text === "vertical" || text === "up") return "y";
    if (text === "depth" || text === "forward") return "z";
    return fallback;
  }

  function directionValue(raw, where, issues) {
    if (raw == null || raw === "") return null;
    const text = keyOf(raw);
    const named = { x: [1, 0, 0], "-x": [-1, 0, 0], y: [0, 1, 0], "-y": [0, -1, 0], z: [0, 0, 1], "-z": [0, 0, -1], up: [0, 1, 0], down: [0, -1, 0], left: [-1, 0, 0], right: [1, 0, 0], front: [0, 0, 1], back: [0, 0, -1] };
    if (named[text]) return named[text].slice();
    const list = maybeJson(raw);
    if (Array.isArray(list) && list.length === 3 && list.every(numeric)) {
      const v = list.map(Number);
      const length = Math.hypot(...v);
      if (length > 1e-9) return v.map((value) => value / length);
    }
    issues.errors.push(`${where} must be "x", "y", "z" or a direction [x, y, z].`);
    return null;
  }

  // ------------------------------------------------------------ parts
  // A flag names its part in a few words. A sentence written as a label
  // ("Gas pushes engine forward: thrust") is shortened to the thing it
  // names; the full words stay with the part (label.full) for her to say.
  const LINK_KINDS = {
    crank_slider: "crank", slider_crank: "crank", crank: "crank", piston: "crank", connecting_rod: "crank",
    gear_mesh: "mesh", mesh: "mesh", gear: "mesh", gears: "mesh", gear_train: "mesh",
    belt: "belt", pulley: "belt", chain: "belt",
    follow: "follow", follow_anchor: "follow", ride: "follow", attach: "follow", pin: "follow",
  };
  // The axis a part turns about when it spins: its own "axis", else the
  // axis its kit is built along (a crankshaft, camshaft, motor or casing lies
  // along x, a wheel's axle is z, a gear faces z), else y.
  const KIT_LENGTH_AXIS = { motor: "x", crank: "x", cam: "x", shell: "x", nozzle: "x", loft: "x", beam: "x", wheel: "z", gear: "z" };
  function spinAxisOf(part, kits) {
    if (part.axis) return part.axis;
    // A solid turns about the line its own round operations lie along (a drum
    // of lathes and discs all on x is not spun like a top).
    if (part.shape === "solid" && Array.isArray(part.ops)) {
      const votes = {};
      for (const op of part.ops) {
        const shape = op.shape || op.add || op.cut || op.keep;
        if (!["cylinder", "cone", "lathe", "torus", "gear", "helix"].includes(shape)) continue;
        const axis = (Array.isArray(op.axis) ? ["x", "y", "z"][op.axis.map(Math.abs).indexOf(Math.max(...op.axis.map(Math.abs)))] : String(op.axis || (shape === "gear" ? "z" : "y")).replace(/[+-]/g, "")) || "y";
        votes[axis] = (votes[axis] || 0) + 1;
      }
      const best = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
      if (best) return best[0];
    }
    return KIT_LENGTH_AXIS[part.shape] || (kits && kits.AXIAL.includes(part.shape) ? "y" : "y");
  }
  // A flag names its part in 1–3 words (1–2 is best): "Compressor",
  // "Spark plug". Longer labels are cut down by plain rules, the same for any
  // subject: asides in brackets and after a dash go, a route "A → B" becomes
  // "To B", "A: B" keeps the side that names a thing, a sentence keeps its
  // subject, a clause after a preposition goes, and a noun phrase keeps its
  // last words (English puts the head noun last: "Electron-rich conducting
  // channel" → "Conducting channel").
  const LABEL_WORDS = 3;
  const LABEL_CHARS = 24;
  const FUNCTION_WORD = /^(the|a|an|of|and|or|to|in|on|at|for|with|from|into|by|is|are|its|their)$/i;
  const ARTICLE = /^(the|a|an)\s+/i;
  const ROUTE_WORD = /^(to|from|into|onto|through|around|toward|towards|across|along|inside|between|behind|under|over|past|via|out|in|on)$/i;
  const VERB_WORD = /^(is|are|was|were|has|have|gets?|goes|go|moves?|flows?|pushe?s|push|pulls?|drives?|turns?|spins?|enters?|leaves|carr(?:y|ies)|makes?|gains?|stays?|rides?|flips?|changes?|erupts?|rises?|falls?|opens?|closes?|fires?|burns?|heats?|cools?|sends?|reads?|writes?|stores?|holds?|keeps?|builds?|joins?|binds?|unwinds?|splits?|cop(?:y|ies)|becomes?|forms?|travels?|returns?|exits?|drops?|lifts?|presses|squeezes?|ignites?|compresses|expands?|blocks?|lets?|allows?|switch(?:es)?|conducts?|meets?|grows?|shrinks?|pumps?|fills?|empties|crosses|reaches|wins?)$/i;
  function shortLabel(text, part) {
    // Words, not arrows or signs ("A → B" is two words).
    const words = (t) => t.trim().split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word));
    // (small words carry no weight of their own: "Float and fill valve" is three)
    const fits = (t) => Boolean(t) && words(t).length >= 1 && words(t).filter((word) => !/^(and|or|of|the|a|an|&)$/i.test(word)).length <= LABEL_WORDS && words(t).length <= LABEL_WORDS + 1 && t.length <= LABEL_CHARS;
    const clean = (t) => String(t).replace(/^[\s:;,.\-–—]+|[\s:;,.\-–—]+$/g, "").replace(/\s+/g, " ").trim();
    const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
    const names = (t) => fits(t) && !FUNCTION_WORD.test(words(t)[0]);
    const lowerFirst = (t) => (/^\p{Lu}\p{Ll}/u.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);
    const original = String(text);
    // A numbered step keeps its number ("2 · Compressor").
    const numbered = /^\s*(\d{1,2})\s*[·.)\-:]\s+(.+)$/.exec(original);
    if (numbered) return `${numbered[1]} · ${shortLabel(numbered[2], part)}`;
    let t = clean(original).replace(ARTICLE, "");
    // Asides in brackets go: "Heart (cut open)", "Camera port (CSI)".
    // (Not a formula's own brackets: "f(x,y)".)
    const unbracketed = clean(t.replace(/(^|\s+)[([][^)\]]*[)\]]/g, " "));
    if (unbracketed && words(unbracketed).length) t = unbracketed;
    // A route names where it goes.
    const route = t.split(/\s*(?:→|->|⇒|⟶)\s*/).map(clean).filter(Boolean);
    if (route.length >= 2 || (route.length === 1 && /(?:→|->|⇒|⟶)/.test(t))) {
      const to = route[route.length - 1].replace(ARTICLE, "");
      const phrase = `To ${lowerFirst(to)}`;
      t = fits(phrase) ? phrase : to;
    }
    // "A: B": the side that names a thing (the one before the colon first).
    const sides = t.split(/\s*[:：]\s*/).map(clean).filter(Boolean);
    if (sides.length === 2) {
      const named = [sides[0], sides[1]].find((side) => names(side) && !side.split(/\s+/).slice(1).some((word) => ROUTE_WORD.test(word)));
      if (named) return cap(named);
      t = sides[0];
    }
    // "Name — why", "Name, why", "Name; why" (not a comma inside brackets: "f(x,y)").
    const head = (() => {
      let depth = 0;
      for (let i = 0; i < t.length; i += 1) {
        const ch = t[i];
        if (ch === "(" || ch === "[") depth += 1;
        else if ((ch === ")" || ch === "]") && depth) depth -= 1;
        else if (!depth && (ch === "—" || ch === "–" || ch === "," || ch === ";" || (ch === "-" && t[i - 1] === " " && t[i + 1] === " "))) return clean(t.slice(0, i));
      }
      return t;
    })();
    if (head && head !== t && names(head)) return cap(head);
    const list = t.split(/\s+/);
    // A sentence keeps its subject: "Signal flows forward", "Fuel sprayed in"
    // (a verb with words after it; "Heat pumps" and "Hard drive" are names).
    // (A long label may end on its verb: "The sensor's resistance changes".)
    const subject = (long) => {
      for (let i = 1; i < list.length - (long ? 0 : 1); i += 1) if ((VERB_WORD.test(list[i]) || (long && /^[a-z]{3,}ed$/.test(list[i]))) && !VERB_WORD.test(list[i + 1] || "")) { if (/^(and|or|&)$/i.test(list[i - 1])) continue; const lead = list.slice(0, i).join(" "); return names(lead) ? cap(lead) : null; }
      return null;
    };
    if (fits(t)) return subject(false) || cap(t);
    // The part's id when it reads as words of the label ("hotGas" for "Hot gas drives the turbine").
    const fromId = String(part?.id || "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_\-]+/g, " ").replace(/\s*\d+$/, "").trim().toLowerCase();
    const said = list.map((word) => word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""));
    if (/^[a-z]{3,}( [a-z]{2,}){0,2}$/.test(fromId) && !/^(part|item|thing|object|shape|mesh|group|label|block|arrow|flow|link)$/.test(fromId)
      && fromId.split(" ").some((word) => word.length >= 3 && said.some((w) => w === word || (word.length >= 4 && w.startsWith(word))))) {
      // An id that is only how the thing is qualified takes its noun along
      // ("lagging" for "Lagging strand with its fragments").
      const own = fromId.split(" "); const at = said.findIndex((_, i) => own.every((word, k) => said[i + k] === word));
      if (at >= 0) {
        let end = at + own.length;
        while (end < list.length && !FUNCTION_WORD.test(list[end]) && !ROUTE_WORD.test(list[end]) && !VERB_WORD.test(list[end]) && fits(list.slice(at, end + 1).join(" "))) end += 1;
        if (end > at + own.length) return cap(clean(list.slice(at, end).join(" ")));
      }
      return cap(fromId);
    }
    // A clause after a preposition is where or how: "Cooling air around the liner".
    for (let i = 1; i < list.length; i += 1) if (ROUTE_WORD.test(list[i])) { const lead = list.slice(0, i).join(" "); if (names(lead)) return cap(lead); break; }
    const lead = subject(true);
    if (lead) return lead;
    // Else its last words: the head noun and what qualifies it most closely.
    let tail = list.slice();
    while (tail.length > 1 && !fits(tail.join(" "))) tail = tail.slice(1);
    while (tail.length > 1 && FUNCTION_WORD.test(tail[0])) tail = tail.slice(1);
    return cap(tail.join(" "));
  }

  function normalizeLabel(raw, part, where, ctx, issues) {
    if (raw == null || raw === "" || raw === false) return undefined;
    const shorten = (label) => {
      const short = shortLabel(label.text, part);
      if (short && short !== label.text) {
        issues.repairs.push(`${where}.label "${label.text}" is shown as "${short}" (a flag names the part in 1–3 words; say the rest).`);
        label.full = label.text;
        label.text = short;
      }
      return label;
    };
    if (raw === true) return { text: oneLine(part.name || part.id, 80) };
    if (typeof raw === "string") return shorten({ text: oneLine(raw, 80) });
    if (typeof raw === "object") {
      const text = oneLine(raw.text ?? raw.label ?? raw.name ?? "", 80);
      if (!text) return undefined;
      const label = shorten({ text });
      // Normalized before: the words she says stay with it.
      if (!label.full && typeof raw.full === "string" && raw.full.trim()) label.full = oneLine(raw.full, 160);
      if (raw.at != null) label.at = vec3(raw.at, [0, 0, 0], `${where}.label.at`, ctx, issues, { allowT: false });
      if (raw.color) label.color = colorValue(raw.color);
      // A flag beside the figure instead of in the rows above and below it.
      const side = keyOf(raw.side ?? "");
      if (side === "left" || side === "right") label.side = side;
      return label;
    }
    return undefined;
  }

  function normalizeRepeat(raw, where, ctx, issues) {
    const value = maybeJson(raw);
    if (value == null || value === false) return undefined;
    if (typeof value !== "object" || Array.isArray(value)) { issues.warnings.push(`${where}.repeat must be {count, offset:[x,y,z]}, {radial:n, axis} or {grid:[nx,nz], pitch:[dx,dz]}; drawn once.`); return undefined; }
    if (value.grid != null) {
      const grid = asArray(maybeJson(value.grid)).map((item) => clamp(Math.round(Number(item)) || 1, 1, 200));
      const pitch = asArray(maybeJson(value.pitch ?? value.spacing ?? value.offset ?? 1)).map((item) => Number(item) || 0);
      // Two numbers lie in the ground plane (x, z); three are x, y, z.
      const g = grid.length >= 3 ? grid.slice(0, 3) : [grid[0] || 1, 1, grid[1] || 1];
      const p3 = pitch.length >= 3 ? pitch.slice(0, 3) : [pitch[0] || 1, 0, pitch[1] ?? pitch[0] ?? 1];
      if (g[0] * g[1] * g[2] > 4000) { issues.warnings.push(`${where}.repeat.grid makes ${g[0] * g[1] * g[2]} copies; at most 4000 are drawn.`); return undefined; }
      return { grid: g, pitch: p3 };
    }
    if (value.radial != null) {
      return {
        radial: num(value.radial, 6, `${where}.repeat.radial`, ctx, issues, { min: 2, max: 400, integer: true }),
        axis: axisValue(value.axis, "y"),
        ...(value.radius != null ? { radius: num(value.radius, 1, `${where}.repeat.radius`, ctx, issues, { min: 0 }) } : {}),
      };
    }
    const count = num(value.count ?? value.n ?? value.times, 2, `${where}.repeat.count`, ctx, issues, { min: 1, max: 1000, integer: true });
    return {
      count,
      offset: vec3(value.offset ?? value.step ?? [1, 0, 0], [1, 0, 0], `${where}.repeat.offset`, ctx, issues, { allowT: false }),
      ...(value.rotate != null ? { rotate: vec3(value.rotate, [0, 0, 0], `${where}.repeat.rotate`, ctx, issues, { allowT: false }) } : {}),
      ...(value.scale != null ? { scale: num(value.scale, 1, `${where}.repeat.scale`, ctx, issues, { min: 0.01, max: 100 }) } : {}),
    };
  }

  function normalizeAtoms(raw, where, issues) {
    const list = asArray(maybeJson(raw));
    if (list.length > LIMITS.atoms) issues.warnings.push(`${where}: only the first ${LIMITS.atoms} atoms are drawn.`);
    const atoms = [];
    list.slice(0, LIMITS.atoms).forEach((item, index) => {
      let el; let xyz; let id; let label; let charge;
      if (Array.isArray(item)) { el = item[0]; xyz = item.slice(1, 4); }
      else if (item && typeof item === "object") {
        el = item.el ?? item.element ?? item.symbol ?? item.e ?? item.type;
        xyz = Array.isArray(item.at) ? item.at : Array.isArray(item.pos) ? item.pos : Array.isArray(item.position) ? item.position : [item.x, item.y, item.z ?? 0];
        id = cleanId(item.id);
        label = item.label != null ? oneLine(item.label, 40) : undefined;
        charge = numeric(item.charge) ? Number(item.charge) : undefined;
      }
      const symbol = elementSymbol(el);
      if (!symbol) { issues.errors.push(`${where}[${index}] has an unknown element ${JSON.stringify(el)}; use a symbol like "C", "O", "Na".`); return; }
      if (!Array.isArray(xyz) || xyz.length < 2 || !xyz.slice(0, 3).every((value) => value == null || numeric(value))) { issues.errors.push(`${where}[${index}] (${symbol}) needs a position "at": [x, y, z] in ångströms.`); return; }
      const atom = { el: symbol, at: [Number(xyz[0]) || 0, Number(xyz[1]) || 0, Number(xyz[2]) || 0] };
      if (id) atom.id = id;
      if (label) atom.label = label;
      if (charge !== undefined) atom.charge = charge;
      atoms.push(atom);
    });
    return atoms;
  }

  function normalizeBonds(raw, atoms, where, issues) {
    const list = asArray(maybeJson(raw));
    if (!list.length) return undefined;
    const byId = new Map(atoms.map((atom, index) => [atom.id, index]).filter(([id]) => id));
    const indexOf = (ref) => {
      if (isNum(ref) || /^\d+$/.test(String(ref))) {
        const index = Number(ref);
        return index >= 0 && index < atoms.length ? index : -1;
      }
      return byId.has(cleanId(ref)) ? byId.get(cleanId(ref)) : -1;
    };
    const bonds = [];
    list.slice(0, LIMITS.bonds).forEach((item, index) => {
      let a; let b; let order = 1;
      if (Array.isArray(item)) { [a, b] = item; if (item[2] != null) order = item[2]; }
      else if (item && typeof item === "object") { a = item.a ?? item.from ?? item.i; b = item.b ?? item.to ?? item.j; order = item.order ?? item.type ?? 1; }
      const ia = indexOf(a);
      const ib = indexOf(b);
      if (ia < 0 || ib < 0 || ia === ib) { issues.errors.push(`${where}[${index}] joins ${JSON.stringify(a)} and ${JSON.stringify(b)}; use atom indexes (0-based) or atom ids.`); return; }
      const named = { single: 1, double: 2, triple: 3, aromatic: 1.5, ar: 1.5 }[keyOf(order)];
      const value = named ?? (numeric(order) ? Number(order) : 1);
      bonds.push([ia, ib, [1, 1.5, 2, 3].includes(value) ? value : clamp(Math.round(value), 1, 3)]);
    });
    return bonds;
  }

  function orbitalKey(raw) {
    const text = String(raw == null ? "" : raw).toLowerCase().replace(/[\s_\-^{}()]/g, "").replace(/²/g, "2").replace(/³/g, "3").replace(/−/g, "");
    const match = /^(\d?)([spdf])(.*)$/.exec(text);
    if (!match) return null;
    const [, n, l, rest] = match;
    let m = rest;
    if (l === "s") m = "";
    if (l === "p") m = ["x", "y", "z"].includes(rest) ? rest : rest ? null : "z";
    if (l === "d") {
      const map = { xy: "xy", xz: "xz", zx: "xz", yz: "yz", zy: "yz", x2y2: "x2y2", "x2-y2": "x2y2", z2: "z2", "": "z2" };
      m = map[rest] ?? null;
    }
    if (l === "f") {
      const map = { z3: "z3", "": "z3", xz2: "xz2", yz2: "yz2", xyz: "xyz", zx2y2: "zx2y2", "z(x2y2)": "zx2y2", xx23y2: "xx23y2", "x(x23y2)": "xx23y2", x3: "xx23y2", y3x2y2: "y3x2y2", "y(3x2y2)": "y3x2y2", y3: "y3x2y2" };
      m = map[rest] ?? null;
    }
    if (m == null) return null;
    const shape = `${l}${m}`;
    if (!ORBITAL_SHAPES.includes(shape)) return null;
    const minN = { s: 1, p: 2, d: 3, f: 4 }[l];
    return { shape, n: n ? Math.max(minN, Number(n)) : minN };
  }

  function normalizeLayers(raw, where, issues) {
    const list = asArray(maybeJson(raw));
    const layers = [];
    list.slice(0, 12).forEach((item, index) => {
      const r = Number(item?.r ?? item?.radius ?? item?.outer);
      if (!Number.isFinite(r) || r <= 0) { issues.errors.push(`${where}[${index}] needs "r": its outer radius (any unit, e.g. km).`); return; }
      layers.push({ name: oneLine(item?.name ?? item?.label ?? `Layer ${index + 1}`, 60), r, ...(item?.color ? { color: colorValue(item.color) } : {}) });
    });
    layers.sort((a, b) => a.r - b.r);
    return layers;
  }

  function normalizeCharges(raw, where, ctx, issues) {
    const list = asArray(maybeJson(raw));
    if (!list.length) { issues.errors.push(`${where} needs "charges": [{"q": 1, "at": [-1,0,0]}, {"q": -1, "at": [1,0,0]}].`); return []; }
    return list.slice(0, LIMITS.charges).map((item, index) => ({
      q: num(item?.q ?? item?.charge ?? 1, 1, `${where}[${index}].q`, ctx, issues, { min: -20, max: 20 }),
      at: vec3(item?.at ?? item?.position ?? [0, 0, 0], [0, 0, 0], `${where}[${index}].at`, ctx, issues, { allowT: false }),
      ...(item?.label ? { label: oneLine(item.label, 40) } : {}),
    })).filter((charge) => charge.q !== 0);
  }

  function exprText(raw, where, vars, issues) {
    const text = String(raw == null ? "" : raw).trim().replace(/π/g, "pi").replace(/×/g, "*").replace(/−/g, "-").replace(/^[a-z]\s*\([^)]*\)\s*=\s*|^[a-z]\s*=\s*/i, "");
    if (!text) { issues.errors.push(`${where} is empty; give a formula like "sin(x)*cos(y)".`); return ""; }
    const engine = getEngine();
    if (engine?.compileExpression) {
      try { engine.compileExpression(text, vars); } catch (error) { issues.errors.push(`${where}: ${String(error?.message || error)}`); return ""; }
    }
    return text.slice(0, 600);
  }

  const DIM_FIELDS = {
    box: ["size", "round"],
    sphere: ["radius"],
    cylinder: ["radius", "radiusTop", "radiusBottom", "height", "hollow"],
    cone: ["radius", "height"],
    capsule: ["radius", "length"],
    torus: ["radius", "tube", "arc"],
    ring: ["inner", "outer", "arc"],
    disc: ["radius"],
    plane: ["size"],
    polyhedron: ["radius"],
    helix: ["radius", "turns", "pitch", "length", "wire"],
    gear: ["teeth", "module", "radius", "thickness", "hole"],
  };

  function editDistance(a, b) {
    const row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i += 1) {
      let prev = row[0];
      row[0] = i;
      for (let j = 1; j <= b.length; j += 1) {
        const keep = row[j];
        row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
        prev = keep;
      }
    }
    return row[b.length];
  }

  function nearestShape(Kits, name) {
    if (name.length < 4) return null;
    const limit = name.length >= 8 ? 2 : 1;
    let best = null; let bestDistance = limit + 1;
    for (const word of [...SHAPES, ...(Kits ? Kits.names : []), ...Object.keys(SHAPE_ALIASES), ...(Kits ? Object.keys(Kits.ALIASES) : [])]) {
      if (Math.abs(word.length - name.length) > limit) continue;
      const distance = editDistance(name, word);
      if (distance < bestDistance) { best = word; bestDistance = distance; }
    }
    return best;
  }

  // Which kit a shape word means. Kit names win; a kit alias that is also
  // an older shape word ("pipe", "cable", "node") goes by the fields given.
  function kitShape(Kits, name, raw) {
    if (!name) return null;
    if (Kits.isKit(name)) {
      if (name === "block" && raw.text == null && raw.sub == null) return null;
      if (name === "shaft" && raw.steps == null && raw.length == null) return null;
      if (name === "cable" && (raw.path != null || raw.points != null)) return null;
      if (name === "wire" && raw.path == null && raw.points == null && raw.from == null && raw.to == null) return null;
      if (name === "beam" && raw.profile == null && raw.length == null) return null;
      return { shape: name, hint: null };
    }
    const target = Kits.ALIASES[name];
    if (!target) return null;
    const has = (...keys) => keys.some((key) => raw[key] != null);
    if (name === "node" && !has("text", "sub", "size")) return null;
    if (["pipe", "hose", "root", "nerve"].includes(name) && !has("path", "points")) return null;
    if (name === "axle" && !has("steps")) return null;
    if (name === "cell" && has("cells", "lattice")) return null;
    if (name === "array" && !has("rows", "cols", "values")) return null;
    if (["body", "mass", "rock", "cloud"].includes(name) && !has("stations", "balls", "sticks", "radius")) return null;
    if (name === "layer" && !has("text")) return null;
    return { shape: target, hint: Kits.ALIAS_HINTS[name] || null };
  }

  // A kit's own fields, checked by type. A bad value is left out (the kit
  // then uses its default) and noted, so one slip never loses the model.
  function normalizeKit(Kits, raw, part, shape, where, ctx, issues) {
    const note = (key, value, want) => issues.warnings.push(`${where}.${key} ${JSON.stringify(value).slice(0, 50)} is not ${want}; the ${shape}'s default was used.`);
    const numberOf = (value) => { if (isNum(value)) return value; if (typeof value === "string") { const checked = checkExpr(value, ctx, { allowT: false }); if (isNum(checked.value)) return checked.value; } return null; };
    const list = (value) => { const parsed = maybeJson(value); return Array.isArray(parsed) ? parsed : null; };
    const vector = (value, length) => { const items = list(value); if (!items) return null; const out = items.slice(0, length).map(numberOf); return out.length === length && out.every((item) => item != null) ? out : null; };
    for (const { key, type } of Kits.KITS[shape]) {
      let value = raw[key];
      if (value == null) for (const alias of Kits.FIELD_ALIASES[key] || []) if (raw[alias] != null) { value = raw[alias]; break; }
      if (key === "size" && value == null && (raw.width != null || raw.depth != null || (raw.height != null && !Kits.KITS[shape].some((field) => field.key === "height")))) value = [raw.width ?? raw.w ?? 1, raw.height ?? raw.h ?? 1, raw.depth ?? raw.d ?? 1];
      if (key === "radius" && value == null && raw.diameter != null && numberOf(raw.diameter) != null) value = numberOf(raw.diameter) / 2;
      if (value == null || value === "") continue;
      switch (type) {
        case "n": case "p": case "i": {
          let number = numberOf(value);
          if (number == null && Array.isArray(value) && value.length === 1) number = numberOf(value[0]);
          if (number == null || (type === "p" && !(number > 0))) { if (value === "auto" || value === true) part[key] = "auto"; else note(key, value, type === "p" ? "a number above 0" : "a number"); break; }
          part[key] = type === "i" ? Math.round(number) : number;
          break;
        }
        case "b": part[key] = !(value === false || value === 0 || keyOf(value) === "false" || keyOf(value) === "no" || keyOf(value) === "off"); break;
        case "s": part[key] = String(value).replace(/\s+/g, " ").trim().slice(0, 60); break;
        case "c": { const color = colorValue(value); if (color) part[key] = color; break; }
        case "ax": part[key] = axisValue(value, "y"); break;
        case "dir": {
          const named = keyOf(value);
          if (["x", "+x", "-x", "z", "+z", "-z", "y", "+y", "-y", "left", "right", "front", "back", "up", "down", "north", "south", "east", "west", "rear"].includes(named)) part[key] = named;
          else { const v = vector(value, 3); if (v) part[key] = v; else note(key, value, 'a direction like "+x", "-z" or [x, y, z]'); }
          break;
        }
        case "sz": {
          const one = numberOf(value);
          if (one != null) { part[key] = one; break; }
          const items = list(value);
          const numbers = items ? items.slice(0, 3).map(numberOf) : null;
          if (!numbers || numbers.length < 2 || numbers.some((item) => item == null || !(item > 0))) note(key, value, "a size like [width, depth] or [width, height, depth]");
          else part[key] = numbers;
          break;
        }
        case "v3": { const v = vector(value, 3); if (v) part[key] = v; else note(key, value, "[x, y, z]"); break; }
        case "pts": case "pts2": {
          const items = list(value);
          const width = type === "pts" ? 3 : 2;
          const points = items ? items.slice(0, LIMITS.points).map((item) => { const row = Array.isArray(item) ? item : item && typeof item === "object" ? (width === 3 ? [item.x, item.y, item.z ?? 0] : [item.x ?? item.t, item.y ?? item.r]) : null; if (!row) return null; const numbers = row.slice(0, width).map(numberOf); if (width === 3 && numbers.length === 2) numbers.push(0); return numbers.length === width && numbers.every((n) => n != null) ? numbers : null; }).filter(Boolean) : [];
          if (points.length < (shape === "wire" && raw.from != null && raw.to != null ? 1 : 2)) note(key, value, width === 3 ? "a list of points [[x, y, z], …]" : "a list of pairs [[a, b], …]");
          else part[key] = points;
          break;
        }
        case "nums": { const items = list(value); const numbers = items ? items.flat(3).slice(0, 4096).map(numberOf).filter((item) => item != null) : []; if (numbers.length) part[key] = numbers; else note(key, value, "a list of numbers"); break; }
        case "strs": { const items = list(value) || (typeof value === "string" ? value.split(/\s+/) : null); if (items && items.length) part[key] = items.slice(0, 60).map((item) => String(item).slice(0, 40)); else note(key, value, "a list of words"); break; }
        case "ref": { const v = Array.isArray(maybeJson(value)) ? vector(value, 3) : null; if (v) part[key] = v; else if (typeof value === "string" && value.trim()) part[key] = value.trim().replace(/\s+/g, value.includes(".") ? "_" : "").replace(/[^\p{L}\p{N}_.\-]/gu, "").slice(0, 80); else note(key, value, "a part id or a point [x, y, z]"); break; }
        default: {
          // "any": kept as written when it is plain data of a sensible size.
          const parsed = maybeJson(value);
          try { const text = JSON.stringify(parsed); if (text && text.length <= 60000) part[key] = JSON.parse(text); else note(key, "…", "small enough (60 kB)"); } catch { note(key, "…", "plain data"); }
          break;
        }
      }
    }
    if (shape === "pcb") {
      const finitePair = (point) => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite);
      const boardSize = Array.isArray(part.size) ? part.size : [part.size, part.size];
      const fits = ([x, z]) => (!boardSize[0] || Math.abs(x) <= boardSize[0] / 2) && (!boardSize.at(-1) || Math.abs(z) <= boardSize.at(-1) / 2);
      const pads = new Set();
      for (const [key, max] of [["pads", 256], ["tracks", 256]]) {
        if (part[key] == null) continue;
        if (!Array.isArray(part[key]) || part[key].length > max) { issues.errors.push(`${where}.${key} needs an array of up to ${max} entries.`); continue; }
        for (const item of part[key]) {
          const valid = key === "pads" ? item && /^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/.test(item.id || "") && !pads.has(item.id) && !["constructor", "prototype", "__proto__"].includes(item.id)
            && finitePair(item.at) && fits(item.at) && (item.radius == null || Number.isFinite(item.radius) && item.radius > 0)
            : item && Array.isArray(item.path) && item.path.length >= 2 && item.path.length <= 128 && item.path.every(pt => finitePair(pt) && fits(pt))
              && (item.width == null || Number.isFinite(item.width) && item.width > 0);
          if (!valid) { issues.errors.push(`${where}.${key} has an invalid id, dimension or board-local [x,z] position.`); break; }
          if (key === "pads") pads.add(item.id);
        }
      }
    }
    if (shape === "wire" && Boolean(part.from) !== Boolean(part.to)) issues.errors.push(`${where}: a wire needs both endpoints.`);
    if (ctx.axis && part.axis == null && Kits.AXIAL.includes(shape) && raw.axis == null) part.axis = ctx.axis;
    return part;
  }

  // The ops of a solid that joins another: its own place and default blend
  // and colour go with them.
  function placedOps(part) {
    const at = Array.isArray(part.at) && part.at.every(isNum) ? part.at : null;
    return part.ops.map((op) => ({
      ...op,
      ...(at ? { at: (op.at || [0, 0, 0]).map((v, i) => v + at[i]) } : {}),
      ...(op.blend == null && part.blend != null ? { blend: part.blend } : {}),
      ...(op.color == null && part.color && op.op === "add" ? { color: part.color } : {}),
    }));
  }

  function resolveEnds(part, ids, ctx) {
    const Solid = getSolid();
    if (!Solid || !ctx.solids?.size) return;
    const canon = (value) => {
      if (typeof value !== "string" || Set.prototype.has.call(ids, value)) return value;
      const hit = Solid.resolve(value, ctx.solids);
      return hit ? hit.id : value;
    };
    for (const key of ["from", "to", "around"]) if (typeof part[key] === "string") part[key] = canon(part[key]);
    if (Array.isArray(part.along)) part.along = part.along.map(canon);
  }

  function normalizePart(rawInput, index, ctx, issues, seen) {
    let raw = maybeJson(rawInput);
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) { issues.errors.push(`parts[${index}] must be an object like {"id":"base","shape":"box","size":[2,0.4,2]}.`); return null; }
    let id = cleanId(raw.id ?? raw.name);
    if (!id) id = `part${index + 1}`;
    if (seen.has(id)) {
      let n = 2;
      while (seen.has(`${id}${n}`)) n += 1;
      issues.repairs.push(`part id "${id}" was used twice; the second is "${id}${n}".`);
      id = `${id}${n}`;
    }
    seen.add(id);
    const where = `part "${id}"`;
    let shapeName = keyOf(raw.shape ?? raw.type ?? raw.kind ?? raw.geometry ?? "");
    const inferred = !shapeName
      ? (raw.atoms || raw.name_compound || raw.smiles || raw.cid ? "molecule"
        : raw.ops ? "solid"
        : raw.query || raw.src || raw.asset ? "model"
          : raw.fn ? "surface"
            : raw.xyz ? "curve"
              : raw.path ? "tube"
                : raw.profile ? "lathe"
                  : raw.outline ? "extrude"
                    : raw.from && raw.to ? "arrow"
                      : raw.text ? "text"
                        : raw.size ? "box"
                          : raw.radius ? "sphere" : "")
      : "";
    let polyKind = null;
    if (POLYHEDRA[shapeName] && shapeName !== "cube") polyKind = POLYHEDRA[shapeName];
    const aliasPoly = { tetrahedron: "tetra", octahedron: "octa", dodecahedron: "dodeca", icosahedron: "icosa" };
    if (aliasPoly[shapeName]) polyKind = aliasPoly[shapeName];
    const Kits = getKits();
    let shape = SHAPES.includes(shapeName) ? shapeName : null;
    let hint = null;
    if (!shape && Kits) {
      const kit = kitShape(Kits, shapeName, raw);
      if (kit) { shape = kit.shape; hint = kit.hint; }
    }
    if (!shape) shape = SHAPE_ALIASES[shapeName] || inferred;
    if (!shape && shapeName) {
      // A slip of the pen ("pistn", "cylindr"): the nearest known word.
      const near = nearestShape(Kits, shapeName);
      if (near) {
        const kit = Kits ? kitShape(Kits, near, raw) : null;
        shape = SHAPES.includes(near) ? near : kit ? kit.shape : SHAPE_ALIASES[near] || null;
        if (kit?.hint) hint = kit.hint;
        if (shape) issues.repairs.push(`${where}: shape "${shapeName}" read as "${shape}".`);
      }
    }
    if (!shape && shapeName) {
      // An unknown word: a solid of the size given stands in, so the rest of the model still shows.
      shape = raw.path ? "tube" : raw.radius != null && raw.size == null ? (raw.height != null || raw.length != null ? "cylinder" : "sphere") : "box";
      issues.warnings.push(`${where}: "${shapeName}" is not a shape; drawn as a ${shape}. Build it from parts (see the kit list) or pick the closest shape.`);
    }
    if (!shape) {
      issues.errors.push(`${where} has no shape; give "shape" (box, cylinder, chip, rotor, loft, blob, …).`);
      return null;
    }
    if (hint) raw = { ...hint, ...raw };
    // A plain cylinder named for a part a kit draws in detail ("piston",
    // "rear_wheel", "drive_shaft") becomes that kit, sized from its radius
    // and height: the rings, spokes, windings come for free.
    if (Kits && ["cylinder", "capsule"].includes(shape) && !raw.hollow && !raw.inner) {
      const word = String(raw.id ?? raw.name ?? "").toLowerCase().split(/[^a-z]+/).filter(Boolean).reverse().find((token) => SOLID_KITS[token]);
      if (word) {
        const map = SOLID_KITS[word].size;
        const radius = Number(raw.radius ?? raw.r ?? (raw.diameter != null ? Number(raw.diameter) / 2 : NaN));
        const height = Number(raw.height ?? raw.h ?? raw.length);
        const sized = {};
        if (Number.isFinite(radius) && radius > 0) Object.assign(sized, map(radius, Number.isFinite(height) && height > 0 ? height : null));
        raw = { ...raw };
        for (const key of ["radius", "r", "diameter", "height", "h", "length"]) delete raw[key];
        Object.assign(raw, sized);
        issues.repairs.push(`${where}: the plain ${shape} named "${raw.id ?? word}" is drawn with the ${SOLID_KITS[word].kit} kit (its real detail).`);
        shape = SOLID_KITS[word].kit;
      }
    }
    if (shapeName && shape !== shapeName && !SHAPES.includes(shapeName) && !(Kits && Kits.ALIASES[shapeName] === shape) && SHAPE_ALIASES[shapeName] === shape) issues.repairs.push(`${where}: shape "${shapeName}" read as "${shape}".`);
    const part = { id, shape };
    // Planet presets named by the shape alias ("earth", "moon").
    if (shape === "planet" && ["earth", "moon", "star"].includes(shapeName)) part.preset = shapeName === "star" ? "sun" : shapeName;
    if (shapeName === "pyramid") part.segments = 4;
    if (shapeName === "pipe" && raw.hollow == null && raw.inner == null) part.hollow = "auto";
    const name = oneLine(raw.title ?? raw.display_name ?? "", 80);
    if (name) part.name = name;
    // Transform.
    if (raw.at != null || raw.position != null || raw.pos != null) part.at = vec3(raw.at ?? raw.position ?? raw.pos, [0, 0, 0], `${where}.at`, ctx, issues);
    if (raw.rotate != null || raw.rotation != null) part.rotate = vec3(raw.rotate ?? raw.rotation, [0, 0, 0], `${where}.rotate (degrees)`, ctx, issues);
    if (raw.scale != null) {
      if (numeric(raw.scale) || (typeof raw.scale === "string" && !/^\s*\[/.test(raw.scale))) {
        const s = num(raw.scale, 1, `${where}.scale`, ctx, issues, { allowT: true });
        part.scale = [s, s, s];
      } else part.scale = vec3(raw.scale, [1, 1, 1], `${where}.scale`, ctx, issues);
    }
    if (raw.parent != null && raw.parent !== "") part.parent = cleanId(baseOf(raw.parent));
    // Sits on a surface part: "at" is [x, y] in the surface's own maths
    // coordinates (and an optional lift); the height comes from the surface.
    if (raw.on != null && raw.on !== "" && raw.on !== false) part.on = cleanId(baseOf(raw.on));
    if (raw.group != null && raw.group !== "") part.group = cleanId(raw.group);
    // Look.
    const color = colorValue(raw.color ?? raw.colour);
    if (color) part.color = color;
    if (raw.material != null) {
      const material = keyOf(raw.material);
      const chosen = MATERIALS.includes(material) ? material : MATERIAL_ALIASES[material];
      if (chosen) part.material = chosen;
      else issues.warnings.push(`${where}: material "${raw.material}" is unknown; used plastic (choose ${MATERIALS.join(", ")}).`);
      if (!part.color && ["gold", "copper", "silver", "steel", "iron", "aluminium", "aluminum", "water", "bone", "wood", "stone", "rock", "clay"].includes(material)) part.color = material === "aluminum" ? "aluminium" : material;
    }
    if (raw.opacity != null) part.opacity = num(raw.opacity, 1, `${where}.opacity`, ctx, issues, { min: 0.03, max: 1 });
    if (raw.edges != null) part.edges = Boolean(raw.edges);
    if (raw.flat != null) part.flat = Boolean(raw.flat);
    if (raw.emissive != null && raw.emissive !== false) part.emissive = raw.emissive === true ? true : colorValue(raw.emissive);
    if (raw.hidden != null) part.hidden = Boolean(raw.hidden);
    if (raw.cut === false || raw.section === false) part.cut = false;
    if (raw.shadow === false) part.shadow = false;
    if (raw.explode === false || raw.explode === 0) part.explode = false;
    else if (raw.explode != null) part.explode = vec3(raw.explode, [0, 0, 0], `${where}.explode`, ctx, issues, { allowT: false });
    if (raw.repeat != null) {
      const repeat = normalizeRepeat(raw.repeat, where, ctx, issues);
      if (repeat) part.repeat = repeat;
    }
    const label = normalizeLabel(raw.label ?? raw.caption, part, where, ctx, issues);
    if (label) part.label = label;
    if (raw.info != null) part.info = oneLine(raw.info, 240);
    const dim = (key, fallback, options = {}) => num(raw[key], fallback, `${where}.${key}`, ctx, issues, { allowT: false, ...options });
    // Shape fields.
    switch (shape) {
      case "box": {
        const size = raw.size ?? raw.dimensions ?? raw.dims ?? [raw.width ?? raw.w ?? 1, raw.height ?? raw.h ?? 1, raw.depth ?? raw.d ?? 1];
        part.size = numeric(size) ? [Number(size), Number(size), Number(size)] : vec3(size, [1, 1, 1], `${where}.size`, ctx, issues, { allowT: false });
        if (raw.round != null || raw.radius != null) part.round = num(raw.round ?? raw.radius, 0, `${where}.round`, ctx, issues, { min: 0 });
        break;
      }
      case "sphere": {
        const r = raw.radius ?? raw.r ?? (raw.diameter != null && numeric(raw.diameter) ? Number(raw.diameter) / 2 : raw.size != null && numeric(raw.size) ? Number(raw.size) / 2 : 0.5);
        part.radius = num(r, 0.5, `${where}.radius`, ctx, issues, { allowT: false, min: 1e-4 });
        if (raw.radii != null) part.scale = vec3(raw.radii, [1, 1, 1], `${where}.radii`, ctx, issues, { allowT: false }).map((value) => (isNum(value) && isNum(part.radius) ? value / part.radius : value));
        break;
      }
      case "cylinder":
      case "cone": {
        const r = raw.radius ?? raw.r ?? (raw.diameter != null ? Number(raw.diameter) / 2 : 0.5);
        part.radius = num(r, 0.5, `${where}.radius`, ctx, issues, { allowT: false, min: 0 });
        if (raw.radius_top != null || raw.radiusTop != null) part.radiusTop = num(raw.radius_top ?? raw.radiusTop, part.radius, `${where}.radiusTop`, ctx, issues, { min: 0 });
        if (raw.radius_bottom != null || raw.radiusBottom != null) part.radiusBottom = num(raw.radius_bottom ?? raw.radiusBottom, part.radius, `${where}.radiusBottom`, ctx, issues, { min: 0 });
        part.height = num(raw.height ?? raw.h ?? raw.length ?? 1, 1, `${where}.height`, ctx, issues, { min: 1e-4 });
        if (raw.segments != null || raw.sides != null) part.segments = num(raw.segments ?? raw.sides, 48, `${where}.segments`, ctx, issues, { min: 3, max: 128, integer: true });
        if (raw.hollow != null || raw.inner != null) part.hollow = raw.hollow === true || raw.hollow === "auto" ? "auto" : num(raw.hollow ?? raw.inner, 0, `${where}.hollow`, ctx, issues, { min: 0 });
        if (part.hollow === 0 || raw.hollow === false) delete part.hollow;
        if (raw.open != null) part.open = Boolean(raw.open);
        part.axis = axisValue(raw.axis, "y");
        break;
      }
      case "capsule":
        part.radius = dim("radius", 0.3, { min: 1e-4 });
        part.length = num(raw.length ?? raw.height ?? 1, 1, `${where}.length`, ctx, issues, { min: 0 });
        part.axis = axisValue(raw.axis, "y");
        break;
      case "torus":
        part.radius = dim("radius", 1, { min: 1e-4 });
        part.tube = num(raw.tube ?? raw.thickness ?? (isNum(part.radius) ? part.radius * 0.25 : 0.25), 0.25, `${where}.tube`, ctx, issues, { min: 1e-4 });
        if (raw.arc != null) part.arc = dim("arc", 360, { min: 1, max: 360 });
        part.axis = axisValue(raw.axis, "y");
        break;
      case "ring":
        part.inner = num(raw.inner ?? raw.inner_radius ?? 0.5, 0.5, `${where}.inner`, ctx, issues, { min: 0 });
        part.outer = num(raw.outer ?? raw.outer_radius ?? raw.radius ?? 1, 1, `${where}.outer`, ctx, issues, { min: 1e-4 });
        if (raw.arc != null) part.arc = dim("arc", 360, { min: 1, max: 360 });
        part.axis = axisValue(raw.axis, "y");
        break;
      case "disc":
        part.radius = num(raw.radius ?? raw.r ?? 1, 1, `${where}.radius`, ctx, issues, { min: 1e-4 });
        part.axis = axisValue(raw.axis, "y");
        break;
      case "plane": {
        const size = raw.size ?? [raw.width ?? 2, raw.height ?? raw.depth ?? 2];
        const pair = numeric(size) ? [Number(size), Number(size)] : (Array.isArray(maybeJson(size)) ? maybeJson(size).slice(0, 2) : [2, 2]);
        part.size = pair.map((value, i) => num(value, 2, `${where}.size[${i}]`, ctx, issues, { min: 1e-4 }));
        part.axis = axisValue(raw.axis ?? raw.normal, "y");
        break;
      }
      case "polyhedron":
        part.kind = POLYHEDRA[keyOf(raw.kind ?? raw.solid ?? polyKind ?? "icosa")] || polyKind || "icosa";
        part.radius = dim("radius", 1, { min: 1e-4 });
        if (raw.detail != null) part.detail = num(raw.detail, 0, `${where}.detail`, ctx, issues, { min: 0, max: 5, integer: true });
        if (part.flat == null) part.flat = true;
        break;
      case "tube":
        part.path = points3(raw.path ?? raw.points, `${where}.path`, ctx, issues);
        part.radius = num(raw.radius ?? raw.width ?? 0.05, 0.05, `${where}.radius`, ctx, issues, { min: 1e-4 });
        if (raw.closed != null) part.closed = Boolean(raw.closed);
        if (raw.smooth === false) part.smooth = false;
        break;
      case "lathe":
        part.profile = points2(raw.profile ?? raw.points, `${where}.profile ([radius, y] pairs)`, issues, { min: 2 });
        if (raw.segments != null) part.segments = num(raw.segments, 64, `${where}.segments`, ctx, issues, { min: 3, max: 160, integer: true });
        if (raw.arc != null) part.arc = dim("arc", 360, { min: 1, max: 360 });
        break;
      case "extrude":
        part.outline = points2(raw.outline ?? raw.shape2d ?? raw.points, `${where}.outline`, issues, { min: 3 });
        if (raw.holes != null) part.holes = asArray(maybeJson(raw.holes)).slice(0, 24).map((hole, i) => points2(hole, `${where}.holes[${i}]`, issues, { min: 3 }));
        part.depth = num(raw.depth ?? raw.thickness ?? 0.2, 0.2, `${where}.depth`, ctx, issues, { min: 1e-4 });
        if (raw.bevel != null) part.bevel = num(raw.bevel, 0, `${where}.bevel`, ctx, issues, { min: 0 });
        part.axis = axisValue(raw.axis, "z");
        break;
      case "arrow":
        part.from = vec3(raw.from ?? raw.start ?? [0, 0, 0], [0, 0, 0], `${where}.from`, ctx, issues);
        part.to = vec3(raw.to ?? raw.end ?? raw.vector ?? [1, 0, 0], [1, 0, 0], `${where}.to`, ctx, issues);
        if (raw.radius != null || raw.width != null) part.radius = num(raw.radius ?? raw.width, 0.03, `${where}.radius`, ctx, issues, { min: 1e-4 });
        if (raw.head != null) part.head = num(raw.head, 0.2, `${where}.head`, ctx, issues, { min: 1e-4 });
        if (raw.double === true || raw.both === true) part.double = true;
        if (raw.path != null) { const path = points3(raw.path, `${where}.path`, ctx, issues); if (path.length >= 2) { part.path = path; part.from = path[0]; part.to = path[path.length - 1]; } }
        break;
      case "line":
        part.points = points3(raw.points ?? raw.path, `${where}.points`, ctx, issues);
        if (raw.width != null || raw.radius != null) part.width = num(raw.width ?? raw.radius, 0.012, `${where}.width`, ctx, issues, { min: 1e-4 });
        if (raw.dashed != null) part.dashed = Boolean(raw.dashed);
        if (raw.closed != null) part.closed = Boolean(raw.closed);
        if (raw.arrow != null) part.arrow = Boolean(raw.arrow);
        break;
      case "curve": {
        const xyz = asArray(maybeJson(raw.xyz ?? raw.fn ?? raw.functions));
        if (xyz.length !== 3) issues.errors.push(`${where}.xyz must be three formulas in u, e.g. ["cos(u)", "sin(u)", "u/6"].`);
        else part.xyz = xyz.map((item, i) => exprText(item, `${where}.xyz[${i}]`, ["u", ...ctx.params], issues));
        part.u = range2(raw.u ?? raw.range ?? raw.domain, [0, 2 * Math.PI], `${where}.u`, issues);
        part.width = num(raw.width ?? raw.radius ?? 0.025, 0.025, `${where}.width`, ctx, issues, { min: 1e-4 });
        if (raw.samples != null) part.samples = num(raw.samples, 200, `${where}.samples`, ctx, issues, { min: 8, max: 2000, integer: true });
        if (raw.arrow != null) part.arrow = Boolean(raw.arrow);
        if (keyOf(raw.up) === "z") part.up = "z";
        break;
      }
      case "helix":
        part.radius = dim("radius", 0.5, { min: 1e-4 });
        part.turns = num(raw.turns ?? raw.coils ?? 6, 6, `${where}.turns`, ctx, issues, { min: 0.25, max: 200 });
        if (raw.pitch != null) part.pitch = dim("pitch", 0.2, { min: 1e-4 });
        else part.length = num(raw.length ?? raw.height ?? 2, 2, `${where}.length`, ctx, issues, { min: 1e-4 });
        part.wire = num(raw.wire ?? raw.thickness ?? raw.tube ?? 0.05, 0.05, `${where}.wire`, ctx, issues, { min: 1e-4 });
        part.axis = axisValue(raw.axis, "y");
        break;
      case "gear":
        part.teeth = num(raw.teeth ?? 20, 20, `${where}.teeth`, ctx, issues, { min: 6, max: 200, integer: true });
        if (raw.module != null) part.module = dim("module", 0.1, { min: 1e-4 });
        else part.radius = num(raw.radius ?? raw.pitch_radius ?? 1, 1, `${where}.radius (pitch radius)`, ctx, issues, { min: 1e-4 });
        part.thickness = num(raw.thickness ?? raw.width ?? raw.depth ?? 0.25, 0.25, `${where}.thickness`, ctx, issues, { min: 1e-4 });
        if (raw.hole != null) part.hole = dim("hole", 0, { min: 0 });
        part.axis = axisValue(raw.axis, "z");
        break;
      case "text":
        part.text = oneLine(raw.text ?? raw.label ?? raw.value ?? "", 120);
        if (!part.text) issues.errors.push(`${where} (text) needs "text".`);
        delete part.label;
        break;
      case "group":
        break;
      case "molecule": {
        const nameRaw = raw.name_compound ?? raw.compound ?? raw.molecule ?? raw.name ?? raw.formula_name;
        if (raw.atoms != null) {
          part.atoms = normalizeAtoms(raw.atoms, `${where}.atoms`, issues);
          if (!part.atoms.length) issues.errors.push(`${where} has no usable atoms.`);
          const bonds = normalizeBonds(raw.bonds, part.atoms, `${where}.bonds`, issues);
          if (bonds) part.bonds = bonds;
        } else if (raw.cid != null || nameRaw) {
          if (raw.cid != null) part.cid = String(raw.cid).replace(/\D/g, "").slice(0, 12);
          if (nameRaw) part.compound = oneLine(nameRaw, 80);
          issues.needs.push({ part: id, kind: "molecule", ...(part.cid ? { cid: part.cid } : {}), ...(part.compound ? { name: part.compound } : {}) });
        } else issues.errors.push(`${where} (molecule) needs "atoms" [{"el":"O","at":[0,0,0]}, …] or a compound "name" (e.g. "caffeine") to look up on PubChem.`);
        if (raw.style != null) {
          const style = keyOf(raw.style).replace(/^ball$|^balls$|^ballstick$|^ball_stick$/, "ball_and_stick").replace(/^cpk$|^spacefill$|^space_fill$|^vdw$|^spheres$/, "space_filling").replace(/^sticks$|^licorice$/, "stick").replace(/^wire$|^lines$/, "wireframe");
          part.style = MOLECULE_STYLES.includes(style) ? style : "ball_and_stick";
        }
        if (raw.hydrogens === false || raw.hide_hydrogens === true) part.hydrogens = false;
        if (raw.elements != null) part.elements = Boolean(raw.elements);
        if (raw.scale_atoms != null || raw.atomScale != null) part.atomScale = num(raw.scale_atoms ?? raw.atomScale, 1, `${where}.scale_atoms`, ctx, issues, { min: 0.1, max: 4 });
        break;
      }
      case "protein":
        part.pdb = String(raw.pdb ?? raw.id_pdb ?? raw.code ?? raw.name ?? "").trim().toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 4);
        if (!/^[0-9][0-9A-Z]{3}$/.test(part.pdb)) issues.errors.push(`${where} (protein) needs "pdb": a 4-character PDB id such as "1CRN" or "4HHB".`);
        else if (!Array.isArray(raw.trace)) issues.needs.push({ part: id, kind: "protein", pdb: part.pdb });
        if (Array.isArray(raw.trace)) part.trace = raw.trace.slice(0, 20000);
        break;
      case "lattice": {
        const type = keyOf(raw.lattice ?? raw.structure ?? raw.kind ?? raw.type_lattice ?? raw.crystal ?? "fcc");
        part.lattice = LATTICES.includes(type) ? type : LATTICE_ALIASES[type] || null;
        if (!part.lattice) { issues.errors.push(`${where} (lattice) has an unknown structure "${type}"; use ${LATTICES.join(", ")}.`); part.lattice = "fcc"; }
        if (raw.elements != null || raw.atoms != null) {
          part.elements = asArray(maybeJson(raw.elements ?? raw.atoms)).slice(0, 3).map((el, i) => {
            const symbol = elementSymbol(el);
            if (!symbol) issues.errors.push(`${where}.elements[${i}] ${JSON.stringify(el)} is not an element symbol.`);
            return symbol || "C";
          });
        }
        if (raw.a != null || raw.constant != null) part.a = num(raw.a ?? raw.constant, 4, `${where}.a (lattice constant, Å)`, ctx, issues, { min: 0.5, max: 50 });
        if (raw.c != null) part.c = num(raw.c, 6, `${where}.c`, ctx, issues, { min: 0.5, max: 80 });
        const cells = raw.cells ?? raw.repeat_cells ?? raw.size_cells ?? 1;
        const list = numeric(cells) ? [Number(cells), Number(cells), Number(cells)] : asArray(maybeJson(cells));
        part.cells = [0, 1, 2].map((i) => clamp(Math.round(Number(list[i] ?? list[0] ?? 1)) || 1, 1, LIMITS.cells));
        delete part.repeat;
        if (raw.style != null) part.style = keyOf(raw.style) === "space_filling" || keyOf(raw.style) === "spacefill" ? "space_filling" : keyOf(raw.style) === "points" || keyOf(raw.style) === "lattice" ? "points" : "ball_and_stick";
        if (raw.bonds != null) part.bonds = Boolean(raw.bonds);
        if (raw.cell_edges != null || raw.edges_cell != null || raw.cellEdges != null) part.cellEdges = Boolean(raw.cell_edges ?? raw.edges_cell ?? raw.cellEdges);
        break;
      }
      case "atom": {
        const el = elementSymbol(raw.element ?? raw.el ?? raw.symbol ?? raw.z ?? raw.atomic_number ?? raw.name ?? "");
        if (!el) issues.errors.push(`${where} (atom) needs "element": a symbol like "O" or an atomic number.`);
        part.element = el || "H";
        if (raw.neutrons != null) part.neutrons = num(raw.neutrons, 0, `${where}.neutrons`, ctx, issues, { min: 0, max: 200, integer: true });
        if (raw.charge != null) part.charge = num(raw.charge, 0, `${where}.charge`, ctx, issues, { min: -8, max: 8, integer: true });
        if (raw.shells != null) part.shells = asArray(maybeJson(raw.shells)).slice(0, 7).map((n) => clamp(Math.round(Number(n)) || 0, 0, 50));
        if (raw.spin === false || raw.animate === false) part.spin = false;
        if (keyOf(raw.nucleus) === "sphere") part.nucleus = "sphere";
        break;
      }
      case "orbital": {
        const parsed = orbitalKey(raw.orbital ?? raw.kind ?? raw.name_orbital ?? raw.which ?? raw.type_orbital ?? raw.label?.text ?? raw.orbital_type ?? "2pz");
        if (!parsed) issues.errors.push(`${where} (orbital) needs "orbital": one of s, px, py, pz, dxy, dxz, dyz, dx2-y2, dz2, fz3, fxz2, fyz2, fxyz, fz(x2-y2), fx(x2-3y2), fy(3x2-y2) (optionally with n, e.g. "3dz2").`);
        part.orbital = parsed ? parsed.shape : "pz";
        part.n = parsed ? parsed.n : 2;
        if (raw.n != null && numeric(raw.n)) part.n = clamp(Math.round(Number(raw.n)), part.n, 7);
        part.size = num(raw.size ?? raw.radius ?? 1, 1, `${where}.size`, ctx, issues, { min: 1e-3 });
        if (raw.axes != null) part.axes = Boolean(raw.axes);
        if (raw.nodes != null) part.nodes = Boolean(raw.nodes);
        if (raw.colors != null) part.colors = asArray(maybeJson(raw.colors)).slice(0, 2).map(colorValue);
        break;
      }
      case "dna": {
        part.pairs = num(raw.pairs ?? raw.base_pairs ?? raw.length_bp ?? 21, 21, `${where}.pairs`, ctx, issues, { min: 2, max: 120, integer: true });
        if (raw.sequence != null) {
          const sequence = String(raw.sequence).toUpperCase().replace(/[^ACGTU]/g, "").replace(/U/g, "T").slice(0, 120);
          if (sequence) { part.sequence = sequence; part.pairs = sequence.length; }
        }
        // Left out, the engine lays the helix along the longer side of the view.
        const orientation = keyOf(raw.orientation ?? raw.axis ?? "");
        if (orientation) part.orientation = ["vertical", "y", "up"].includes(orientation) ? "vertical" : "horizontal";
        if (raw.backbone_atoms === true || raw.phosphates === true) part.phosphates = true;
        if (raw.labels_auto === false || raw.features === false) part.features = false;
        break;
      }
      case "planet": {
        const preset = keyOf(raw.preset ?? raw.planet ?? raw.body ?? part.preset ?? "earth");
        part.preset = PLANET_PRESETS.includes(preset) ? preset : (part.preset || "earth");
        if (raw.layers != null) part.layers = normalizeLayers(raw.layers, `${where}.layers`, issues);
        const cut = raw.cutaway ?? raw.cut_away ?? raw.cross_section ?? true;
        part.cutaway = cut === false || keyOf(cut) === "none" || keyOf(cut) === "false" ? false : keyOf(cut) === "wedge" || keyOf(cut) === "half" ? keyOf(cut) : "octant";
        part.radius = num(raw.radius ?? raw.size ?? 1, 1, `${where}.radius`, ctx, issues, { min: 1e-3 });
        if (raw.atmosphere != null) part.atmosphere = Boolean(raw.atmosphere);
        if (raw.tilt != null) part.tilt = num(raw.tilt, 0, `${where}.tilt`, ctx, issues, { min: -180, max: 180 });
        if (raw.surface != null) part.surface = keyOf(raw.surface);
        if (raw.true_scale === true || raw.exact === true || raw.trueScale === true) part.trueScale = true;
        break;
      }
      case "surface": {
        const params = ctx.params;
        part.fn = exprText(raw.fn ?? raw.z ?? raw.f ?? raw.function ?? raw.formula, `${where}.fn`, ["x", "y", ...params], issues);
        part.x = range2(raw.x ?? raw.x_range ?? raw.domain?.[0], [-3, 3], `${where}.x`, issues);
        part.y = range2(raw.y ?? raw.y_range ?? raw.domain?.[1], [-3, 3], `${where}.y`, issues);
        if (raw.z_range != null || raw.clip != null || raw.zRange != null) part.zRange = range2(raw.z_range ?? raw.clip ?? raw.zRange, [-1, 1], `${where}.z_range`, issues);
        // 64 × 64 cells is smooth at board size and light on the GPU.
        part.resolution = num(raw.resolution ?? raw.samples ?? 56, 56, `${where}.resolution`, ctx, issues, { min: 8, max: LIMITS.surface, integer: true });
        if (raw.colormap != null) part.colormap = COLORMAPS.includes(keyOf(raw.colormap)) ? keyOf(raw.colormap) : "viridis";
        if (raw.wire != null || raw.grid != null) part.wire = Boolean(raw.wire ?? raw.grid);
        part.axes = raw.axes !== false;
        if (raw.axis_labels != null || raw.labels_axes != null || raw.axisLabels != null) part.axisLabels = asArray(maybeJson(raw.axis_labels ?? raw.labels_axes ?? raw.axisLabels)).slice(0, 3).map((value) => oneLine(value, 24));
        if (raw.aspect != null) part.aspect = keyOf(raw.aspect) === "equal" ? "equal" : "auto";
        break;
      }
      case "parametric": {
        const xyz = asArray(maybeJson(raw.xyz ?? raw.fn ?? raw.functions));
        if (xyz.length !== 3) issues.errors.push(`${where}.xyz must be three formulas in u and v, e.g. ["(2+cos(v))*cos(u)", "(2+cos(v))*sin(u)", "sin(v)"].`);
        else part.xyz = xyz.map((item, i) => exprText(item, `${where}.xyz[${i}]`, ["u", "v", ...ctx.params], issues));
        part.u = range2(raw.u, [0, 2 * Math.PI], `${where}.u`, issues);
        part.v = range2(raw.v, [0, 2 * Math.PI], `${where}.v`, issues);
        part.resolution = num(raw.resolution ?? 64, 64, `${where}.resolution`, ctx, issues, { min: 8, max: LIMITS.resolution, integer: true });
        if (raw.colormap != null) part.colormap = COLORMAPS.includes(keyOf(raw.colormap)) ? keyOf(raw.colormap) : "viridis";
        if (raw.wire != null) part.wire = Boolean(raw.wire);
        if (raw.axes != null) part.axes = Boolean(raw.axes);
        break;
      }
      case "axes": {
        const rangeRaw = maybeJson(raw.range ?? raw.ranges);
        if (Array.isArray(rangeRaw) && rangeRaw.length === 3 && rangeRaw.every(Array.isArray)) part.range = rangeRaw.map((pair, i) => range2(pair, [-1, 1], `${where}.range[${i}]`, issues));
        else part.length = num(raw.length ?? raw.size ?? 1.5, 1.5, `${where}.length`, ctx, issues, { min: 1e-3 });
        if (raw.ticks != null) part.ticks = raw.ticks === false ? 0 : num(raw.ticks, 4, `${where}.ticks`, ctx, issues, { min: 0, max: 10, integer: true });
        if (raw.names != null || raw.axis_labels != null) part.names = asArray(maybeJson(raw.names ?? raw.axis_labels)).slice(0, 3).map((value) => oneLine(value, 24));
        part.up = keyOf(raw.up) === "y" ? "y" : "z";
        break;
      }
      case "grid":
        part.size = num(raw.size ?? 4, 4, `${where}.size`, ctx, issues, { min: 1e-3 });
        part.divisions = num(raw.divisions ?? 8, 8, `${where}.divisions`, ctx, issues, { min: 1, max: 100, integer: true });
        part.axis = axisValue(raw.axis ?? raw.normal, "y");
        break;
      case "field_lines":
        part.charges = normalizeCharges(raw.charges, `${where}.charges`, ctx, issues);
        part.lines = num(raw.lines ?? raw.density ?? 12, 12, `${where}.lines`, ctx, issues, { min: 2, max: 32, integer: true });
        part.plane = raw.plane === false || keyOf(raw.plane) === "3d" ? false : (["xy", "xz", "yz"].includes(keyOf(raw.plane)) ? keyOf(raw.plane) : "xy");
        if (raw.arrows != null) part.arrows = Boolean(raw.arrows);
        break;
      case "model": {
        const src = String(raw.src ?? raw.url ?? raw.file ?? "").trim().slice(0, 2000);
        const query = oneLine(raw.query ?? raw.search ?? raw.find ?? "", 120);
        const asset = cleanId(raw.asset);
        if (raw.clip === false || typeof raw.clip === "string") part.clip = raw.clip === false ? false : oneLine(raw.clip, 120);
        if (asset) part.asset = asset;
        else if (src) part.src = src;
        else if (query) part.query = query;
        else issues.errors.push(`${where} (model) needs "query" (words to find a free 3D model, e.g. "human heart") or "src" (an https .stl/.glb/.obj URL).`);
        if (!asset && (src || query)) issues.needs.push({ part: id, kind: "model", ...(src ? { src } : {}), ...(query ? { query } : {}) });
        part.size = num(raw.size ?? raw.fit ?? 2, 2, `${where}.size`, ctx, issues, { min: 1e-3 });
        const up = keyOf(raw.up);
        if (up === "y" || up === "z") part.up = up;
        if (raw.format != null) part.format = keyOf(raw.format).replace(/^gltf$/, "glb");
        break;
      }
      case "solid": {
        // Fused shapes: an ordered list of add / cut / keep / paint operations (ren3d/solid-spec.js).
        const Solid = getSolid();
        if (!Solid) { issues.warnings.push(`${where}: solids are not available here; left out.`); seen.delete(id); return null; }
        const solid = Solid.normalize(raw, (text) => issues.warnings.push(`${where} ${text}.`));
        if (!solid.ops.length) { issues.warnings.push(`${where} has no usable "ops" ([{"add":"ellipsoid","size":[2,3,2]}, {"cut":"cylinder", …}]); left out.`); seen.delete(id); return null; }
        for (const op of solid.ops) {
          if (!op.label) continue;
          const named = normalizeLabel(op.label, { id: Solid.regionId(op.name), name: op.name }, `${where} "${op.name}"`, ctx, issues);
          if (named) op.label = named; else delete op.label;
        }
        Object.assign(part, solid);
        const into = raw.into ?? raw.extends ?? raw.extend ?? raw.onto;
        if (into != null && cleanId(baseOf(into)) && cleanId(baseOf(into)) !== id) part.into = cleanId(baseOf(into));
        knowSolid(part, ctx);
        break;
      }
      default:
        if (Kits && Kits.isKit(shape)) normalizeKit(Kits, raw, part, shape, where, ctx, issues);
        break;
    }
    // Shared by every solid part.
    if (raw.side != null && ["bottom", "under", "underside", "below"].includes(keyOf(raw.side))) part.side = "bottom";
    if (raw.start != null || raw.start_offset != null || raw.apart != null) {
      const start = vec3(raw.start ?? raw.start_offset ?? raw.apart, [0, 0, 0], `${where}.start`, ctx, issues, { allowT: false });
      if (start && start.every(isNum) && start.some((value) => value !== 0)) part.start = start;
    }
    if (raw.pivot != null) { const pivot = vec3(raw.pivot, [0, 0, 0], `${where}.pivot`, ctx, issues, { allowT: false }); if (pivot && pivot.every(isNum)) part.pivot = pivot; }
    if (raw.cutaway != null && raw.cutaway !== false && !GENERATORS.has(shape)) {
      const cutaway = maybeJson(raw.cutaway);
      const named = cutaway && typeof cutaway === "object" && !Array.isArray(cutaway) ? cutaway.axis ?? "view" : cutaway;
      // true / "view": the half toward the viewer goes, whichever way the figure turns.
      const facing = named === true || ["view", "viewer", "facing", "camera", "toward", "front_half", "auto"].includes(keyOf(named));
      const axis = facing ? [0, 0, 1] : directionValue(named, `${where}.cutaway`, { errors: [] });
      part.cutaway = { axis: axis || [0, 0, 1], ...(facing ? { view: true } : {}), ...(cutaway && typeof cutaway === "object" && isNum(cutaway.at) ? { at: cutaway.at } : {}) };
      // Opened twice on one plane (a section box in the ops and the cutaway):
      // the two faces would show through each other in patches. One is enough.
      const k = part.cutaway.axis.findIndex((v) => Math.abs(v) > 0.99);
      if (k >= 0 && isNum(part.cutaway.at) && Array.isArray(part.ops)) {
        const plane = part.cutaway.at * Math.sign(part.cutaway.axis[k]);
        const twice = (op) => {
          if (op.op !== "cut" || !op.section || op.rotate?.some((v) => v)) return false;
          const at = op.at?.[k] || 0;
          if (op.shape === "half") return Math.abs(op.normal?.[k] || 0) > 0.99 && Math.abs(at - plane) < 0.05;
          return op.shape === "box" && Array.isArray(op.size) && [at - op.size[k] / 2, at + op.size[k] / 2].some((face) => Math.abs(face - plane) < Math.max(0.05, op.size[k] * 0.02));
        };
        const left = part.ops.filter((op) => !twice(op));
        if (left.length && left.length < part.ops.length) part.ops = left;
      }
    }
    if (raw.spin != null && raw.spin !== false && shape !== "atom" && (numeric(raw.spin) || raw.spin === true)) part.spin = raw.spin === true ? 30 : clamp(Number(raw.spin), -3000, 3000);
    // spin written as {axis, rpm|speed}: the rpm, and the axis when the part has none.
    else if (raw.spin && typeof raw.spin === "object" && !Array.isArray(raw.spin) && shape !== "atom") {
      const rpm = [raw.spin.rpm, raw.spin.speed, raw.spin.rate].find(numeric);
      part.spin = clamp(Number(rpm ?? 30), -3000, 3000);
      const axis = keyOf(raw.spin.axis ?? "");
      if (part.axis == null && ["x", "y", "z"].includes(axis)) part.axis = axis;
      issues.repairs.push(`${where}.spin ${JSON.stringify(raw.spin).slice(0, 60)} is read as spin:${part.spin}${part.axis ? ` about ${part.axis}` : ""} (spin takes rpm).`);
    }
    // Motion on the part itself: bob (to and fro along an axis: a piston, a
    // needle), rock (to and fro about an axis: a pendulum, a lever), pulse (a
    // beat: a heart, a lung), orbit (round another part: a planet, a moon).
    for (const [key, aliases] of [["bob", ["oscillate", "reciprocate", "slide"]], ["rock", ["swing", "sway", "pendulum"]], ["pulse", ["beat", "throb", "breathe"]], ["orbit", ["revolve"]]]) {
      const value = maybeJson([key, ...aliases].map((name) => raw[name]).find((item) => item != null && item !== false));
      if (value == null || shape === "atom") continue;
      part.motion = part.motion || {};
      part.motion[key] = value === true ? {} : numeric(value) ? (key === "orbit" ? { around: [0, 0, 0], rpm: Number(value) } : key === "pulse" ? { amount: Number(value) } : key === "rock" ? { angle: Number(value) } : { amount: Number(value) }) : typeof value === "string" ? { around: value } : value;
    }
    if (raw.mirror != null && shape !== "wing") { const mirror = keyOf(raw.mirror === true ? "z" : raw.mirror); if (["x", "y", "z"].includes(mirror)) part.mirror = mirror; }
    if (DIM_FIELDS[shape]) {
      for (const key of DIM_FIELDS[shape]) {
        const value = part[key];
        const exprs = Array.isArray(value) ? value.filter((item) => typeof item === "string") : typeof value === "string" ? [value] : [];
        if (exprs.length) part.dynamic = true;
      }
    }
    if (GENERATORS.has(shape) && part.explode === undefined && raw.explode == null) part.explode = false;
    // Generators label their own features (layers, shells, grooves) unless told not to.
    if (GENERATORS.has(shape) && (raw.features === false || raw.auto_labels === false || raw.feature_labels === false)) part.features = false;
    // Unknown keys that look like misplaced fields are reported, not fatal.
    return part;
  }

  // ------------------------------------------------------------ paths
  // Formulas compiled with the diagram engine's safe compiler (it reads
  // names in lower case, so variables are passed and looked up lower-cased).
  function compileLower(source, vars) {
    const engine = getEngine();
    if (!engine?.compileExpression) throw new Error("the expression engine is not loaded");
    return engine.compileExpression(String(source), vars.map((name) => String(name).toLowerCase()));
  }

  const lowerKeys = (object) => Object.fromEntries(Object.entries(object || {}).map(([name, value]) => [String(name).toLowerCase(), value]));

  // A surface part as a function of math coordinates: f(x, y) and its
  // numerical gradient, with the params at the given values.
  function surfaceFunction(part, paramValues = {}) {
    if (!part || part.shape !== "surface" || !part.fn) return null;
    const names = Object.keys(paramValues || {});
    let fn;
    try { fn = compileLower(part.fn, ["x", "y", ...names]); } catch { return null; }
    const scope = { ...lowerKeys(paramValues), x: 0, y: 0 };
    const [x0, x1] = part.x || [-3, 3];
    const [y0, y1] = part.y || [-3, 3];
    const zr = Array.isArray(part.zRange) ? part.zRange : null;
    const f = (x, y) => {
      scope.x = x; scope.y = y;
      const z = fn(scope);
      return zr && Number.isFinite(z) ? clamp(z, zr[0], zr[1]) : z;
    };
    const hx = Math.max(1e-6, (x1 - x0) * 1e-4);
    const hy = Math.max(1e-6, (y1 - y0) * 1e-4);
    const grad = (x, y) => [(f(x + hx, y) - f(x - hx, y)) / (2 * hx), (f(x, y + hy) - f(x, y - hy)) / (2 * hy)];
    return { f, grad, x: [x0, x1], y: [y0, y1] };
  }

  // Values the update rules and readouts of a path may use besides its own
  // state variables and the params.
  const PATH_NAMES = ["n", "f", "dfdx", "dfdy", "gx", "gy", "gnorm"];
  const STATE_NAME = /^[A-Za-z][A-Za-z0-9_]{0,15}$/;
  const RESERVED_STATE = new Set(["t", "u", "v", "pi", "e", ...PATH_NAMES]);

  // The points of a path animation: math coordinates [x, y, f(x, y)] on a
  // surface ("on"), else scene coordinates. Pure: board-tool runs it to check
  // the rule, the 3D engine runs it to draw. Returns { points, samples,
  // diverged, error }.
  function computePath(anim, spec, paramValues = null) {
    const values = paramValues || Object.fromEntries(Object.entries(spec?.params || {}).map(([name, def]) => [name, def.value]));
    const names = Object.keys(values);
    const surfacePart = anim.on ? (spec?.parts || []).find((part) => part.id === anim.on && part.shape === "surface") : null;
    const surface = surfacePart ? surfaceFunction(surfacePart, values) : null;
    const zUp = spec?.up === "z";
    const out = { points: [], samples: [], diverged: false, error: null, surface: surfacePart ? surfacePart.id : null };
    const span = surface ? Math.max(surface.x[1] - surface.x[0], surface.y[1] - surface.y[0]) : 0;
    const inBounds = (x, y) => !surface || (x >= surface.x[0] - span * 0.3 && x <= surface.x[1] + span * 0.3 && y >= surface.y[0] - span * 0.3 && y <= surface.y[1] + span * 0.3);
    const pushPoint = (x, y, z, extra = {}) => {
      if (surface) {
        const fz = surface.f(x, y);
        if (![x, y, fz].every(Number.isFinite)) return false;
        out.points.push([x, y, fz]);
        out.samples.push({ ...extra, x, y, f: fz, z: fz });
        return true;
      }
      if (![x, y, z].every(Number.isFinite)) return false;
      out.points.push([x, y, z]);
      out.samples.push({ ...extra, x, y, z });
      return true;
    };
    try {
      if (anim.source === "iterate" && anim.iterate) {
        const update = anim.iterate.update || {};
        const stateNames = Object.keys(update);
        const vars = [...stateNames, ...names, ...PATH_NAMES];
        const rules = stateNames.map((name) => [name.toLowerCase(), compileLower(update[name], vars)]);
        let state = lowerKeys(anim.iterate.start || {});
        for (const name of stateNames) if (!Number.isFinite(state[name.toLowerCase()])) state[name.toLowerCase()] = 0;
        const steps = clamp(Math.round(Number(anim.iterate.steps) || 20), 1, LIMITS.steps);
        const base = lowerKeys(values);
        for (let n = 0; n <= steps; n += 1) {
          const x = Number(state.x ?? 0); const y = Number(state.y ?? 0); const z = Number(state.z ?? 0);
          if (!inBounds(x, y)) { out.diverged = true; break; }
          const scope = { ...base, ...state, n };
          if (surface) {
            const [gx, gy] = surface.grad(x, y);
            Object.assign(scope, { f: surface.f(x, y), dfdx: gx, dfdy: gy, gx, gy, gnorm: Math.hypot(gx, gy) });
          } else Object.assign(scope, { f: 0, dfdx: 0, dfdy: 0, gx: 0, gy: 0, gnorm: 0 });
          const extra = { n, ...state, ...(surface ? { dfdx: scope.dfdx, dfdy: scope.dfdy, gnorm: scope.gnorm } : {}) };
          if (!pushPoint(x, zUp || surface ? y : y, zUp || surface ? z : z, extra)) {
            if (n < 2) out.error = `stops at step ${n}: the point is not a number there (x = ${formatValue(x)}, y = ${formatValue(y)}).`;
            else out.diverged = true;
            break;
          }
          if (n === steps) break;
          const next = {};
          for (const [name, rule] of rules) next[name] = rule(scope);
          const bad = Object.entries(next).find(([, value]) => !Number.isFinite(value));
          if (bad) { if (n < 1) out.error = `stops at step 0: the update for ${bad[0]} is not a number; check the rule.`; else out.diverged = true; break; }
          if (Object.values(next).some((value) => Math.abs(value) > 1e7)) { out.diverged = true; break; }
          state = { ...state, ...next };
        }
      } else if (anim.source === "xyz" && Array.isArray(anim.xyz)) {
        const fns = anim.xyz.map((source) => compileLower(source, ["u", "t", ...names]));
        const [u0, u1] = anim.range || [0, 1];
        const count = clamp(Math.round(Number(anim.samples) || 160), 8, LIMITS.points);
        const base = lowerKeys(values);
        for (let i = 0; i <= count; i += 1) {
          const u = u0 + ((u1 - u0) * i) / count;
          const scope = { ...base, u, t: u };
          const v = fns.map((fn) => fn(scope));
          if (surface) {
            const [x, y] = v.length === 2 ? v : zUp ? [v[0], v[1]] : [v[0], v[2]];
            pushPoint(x, y, 0, { n: i });
          } else {
            const [a, b, c = 0] = v;
            pushPoint(a, b, c, { n: i });
          }
        }
      } else if (Array.isArray(anim.points)) {
        anim.points.forEach((point, i) => {
          const v = point.map(Number);
          if (surface) {
            const [x, y] = v.length === 2 || (v.length === 3 && anim.planar) ? [v[0], v[1]] : zUp ? [v[0], v[1]] : [v[0], v[2]];
            pushPoint(x, y, 0, { n: i });
          } else pushPoint(v[0], v[1], v[2] ?? 0, { n: i });
        });
      }
    } catch (error) {
      out.error = String(error?.message || error).replace(/^Unknown name/, "has the unknown name");
    }
    if (!out.error && out.points.length < 2) out.error = `gives only ${out.points.length} usable point${out.points.length === 1 ? "" : "s"}; a path needs at least 2.`;
    return out;
  }

  // A marker (a ball, a cone…) written in the maths coordinates of the only
  // surface — its height is the surface's value there, or it is far outside
  // the plot's 2-unit box — is meant to sit on that surface.
  function attachToSurface(parts, surface, zUp, paramDefs, issues) {
    const values = Object.fromEntries(Object.entries(paramDefs || {}).map(([name, def]) => [name, def.value]));
    const sf = surfaceFunction(surface, values);
    if (!sf) return;
    const [x0, x1] = sf.x; const [y0, y1] = sf.y;
    let zmin = Infinity; let zmax = -Infinity;
    for (let j = 0; j <= 16; j += 1) for (let i = 0; i <= 16; i += 1) {
      const z = sf.f(x0 + ((x1 - x0) * i) / 16, y0 + ((y1 - y0) * j) / 16);
      if (Number.isFinite(z)) { zmin = Math.min(zmin, z); zmax = Math.max(zmax, z); }
    }
    if (!Number.isFinite(zmin)) return;
    const zspan = Math.max(1e-9, zmax - zmin);
    const names = Object.keys(values);
    const scope = { ...lowerKeys(values), t: 0 };
    const evalAt = (value) => {
      if (typeof value === "number") return value;
      try { return compileLower(value, ["t", ...names])(scope); } catch { return NaN; }
    };
    for (const part of parts) {
      if (part === surface || part.on || part.parent || !Array.isArray(part.at)) continue;
      if (!["sphere", "cone", "box", "polyhedron", "capsule", "torus", "text", "group", "arrow"].includes(part.shape)) continue;
      const [a, b, c] = part.at.map(evalAt);
      if (![a, b, c].every(Number.isFinite)) continue;
      const [x, y, h] = zUp ? [a, b, c] : [a, c, b];
      const padX = (x1 - x0) * 0.25; const padY = (y1 - y0) * 0.25;
      if (x < x0 - padX || x > x1 + padX || y < y0 - padY || y > y1 + padY) continue;
      const fz = sf.f(x, y);
      const onSurface = Number.isFinite(fz) && Math.abs(h - fz) <= zspan * 0.25;
      const outsideBox = Math.max(Math.abs(a), Math.abs(b), Math.abs(c)) > 1.45 && part.shape === "sphere";
      if (!onSurface && !outsideBox) continue;
      part.on = surface.id;
      part.at = zUp ? [part.at[0], part.at[1], 0] : [part.at[0], part.at[2], 0];
      issues.repairs.push(`part "${part.id}" was written in the maths coordinates of surface "${surface.id}", so it now sits on it ("on": "${surface.id}", "at": [x, y]; the height comes from the surface).`);
    }
  }

  function formatValue(value) {
    if (!Number.isFinite(value)) return String(value);
    return String(Math.round(value * 1000) / 1000);
  }

  // Durations: "4s", "600ms", or a number (under 60 = seconds, else ms).
  function durationMs(raw, where, issues) {
    if (raw == null || raw === "") return null;
    let value = NaN;
    if (typeof raw === "number") value = raw < 60 ? raw * 1000 : raw;
    else {
      const match = /^\s*(-?[\d.]+)\s*(ms|milliseconds?|s|secs?|seconds?)?\s*$/i.exec(String(raw));
      if (match) {
        const n = Number(match[1]);
        value = match[2] ? (/^m/i.test(match[2]) ? n : n * 1000) : (n < 60 ? n * 1000 : n);
      }
    }
    if (!Number.isFinite(value) || value <= 0) { issues.warnings.push(`${where} duration ${JSON.stringify(raw)} is not a time; the narration sets it.`); return null; }
    return Math.round(clamp(value, 50, 600000));
  }

  const MIN_STEP_MS = 220;

  // ------------------------------------------------------------ animations & states
  function normalizeAnimation(rawInput, index, ctx, ids, issues, partsById = new Map()) {
    let raw = maybeJson(rawInput);
    if (!raw || typeof raw !== "object") { issues.errors.push(`animations[${index}] must be an object like {"part":"wheel","spin":{"axis":"y","rpm":30}}.`); return null; }
    // The normalized form ({type:"spin", axis, rpm, …}) reads back the same.
    let typed = keyOf(raw.type ?? raw.kind);
    const typeAliases = { follow: "path", trajectory: "path", move_along: "path", along: "path", walk: "path", iterate: "path", iteration: "path", steps: "path", gradient_descent: "descent", descend: "descent", optimize: "descent", optimise: "descent", keyframe: "keyframes", keys: "keyframes", timeline: "keyframes", rotation: "spin", revolve: "orbit", translate: "move", fade: "opacity", oscillate: "bob", reciprocate: "bob", swing: "rock", pendulum: "rock", beat: "pulse", throb: "pulse", contract: "squeeze", compress: "squeeze", inflate: "fill", swell: "fill", breathe: "fill", expand: "fill", flex: "bend", wag: "bend", curl: "bend", peristalsis: "wave", ripple: "wave" };
    if (typeAliases[typed]) typed = typeAliases[typed];
    if (typed && raw[typed] == null) {
      const by = {
        spin: () => ({ spin: { axis: raw.axis, rpm: raw.rpm, speed: raw.speed, phase: raw.phase } }),
        orbit: () => ({ orbit: { center: raw.center, radius: raw.radius, period: raw.period, axis: raw.axis, phase: raw.phase } }),
        move: () => ({ move: { from: raw.from, to: raw.to } }),
        rotate: () => ({ rotate: { from: raw.from, to: raw.to } }),
        scale: () => ({ scale: { from: raw.from, to: raw.to } }),
        path: () => ({ path: raw.points ?? raw.path_points ?? raw.waypoints ?? (raw.iterate || raw.update || raw.rule || raw.xyz || raw.xy || raw.fn ? { iterate: raw.iterate, update: raw.update ?? raw.rule, start: raw.start ?? raw.from ?? raw.initial, steps: raw.steps ?? raw.iterations, xyz: raw.xyz ?? raw.xy ?? raw.fn, range: raw.range ?? raw.u } : undefined) }),
        descent: () => ({ descent: { rate: raw.rate ?? raw.lr ?? raw.learning_rate ?? raw.eta, start: raw.start ?? raw.from ?? raw.initial, steps: raw.steps ?? raw.iterations, momentum: raw.momentum } }),
        keyframes: () => ({ keyframes: raw.keyframes ?? raw.keys ?? raw.frames }),
        opacity: () => ({ opacity: { from: raw.from, to: raw.to } }),
        bob: () => ({ bob: { axis: raw.axis, amount: raw.amount ?? raw.distance, rpm: raw.rpm, phase: raw.phase } }),
        rock: () => ({ rock: { axis: raw.axis, angle: raw.angle, rpm: raw.rpm, phase: raw.phase } }),
        pulse: () => ({ pulse: { amount: raw.amount, rpm: raw.rpm, phase: raw.phase } }),
        squeeze: () => ({ squeeze: { amount: raw.amount, rpm: raw.rpm, phase: raw.phase } }),
        fill: () => ({ fill: { amount: raw.amount, rpm: raw.rpm, phase: raw.phase } }),
        wave: () => ({ wave: { amount: raw.amount, rpm: raw.rpm, phase: raw.phase } }),
        bend: () => ({ bend: { axis: raw.axis, angle: raw.angle, rpm: raw.rpm, phase: raw.phase } }),
      }[typed];
      if (by) raw = { ...raw, ...by() };
    }
    const id = cleanId(raw.id ?? raw.name) || `anim${index + 1}`;
    const where = `animation "${id}"`;
    const targets = [...new Set(asArray(maybeJson(raw.parts ?? raw.part ?? raw.region ?? raw.target ?? raw.targets ?? raw.object)).map((item) => refOf(item, ids, ctx)).filter(Boolean))];
    if (!targets.length) { issues.errors.push(`${where} needs "part": the id of the part to move.`); return null; }
    const missing = targets.filter((target) => !ids.has(baseOf(target)));
    if (missing.length) { issues.errors.push(`${where} moves ${missing.map((m) => `"${m}"`).join(", ")}, which ${missing.length > 1 ? "are not part ids" : "is not a part id"} (ids: ${[...ids].slice(0, 20).join(", ")}).`); return null; }
    const anim = { id, parts: targets };
    // A region of a solid moves with the skin stretching round it.
    const onRegion = targets.some((target) => target.includes("."));
    if (onRegion) {
      const loose = ["spin", "orbit", "path", "descent", "opacity"].find((name) => raw[name] != null && raw[name] !== false);
      if (loose) { issues.warnings.push(`${where}: a region of a solid cannot "${loose}" (it is part of one skin); make it a separate part, or use squeeze, fill, pulse, bend, wave, bob or move. Left out.`); return null; }
    }
    // A path on a surface: named, or the surface its part sits on.
    const onRaw = cleanId(raw.on ?? raw.surface ?? raw.over);
    const surfaceIds = [...partsById.values()].filter((part) => part.shape === "surface").map((part) => part.id);
    const targetOn = partsById.get(targets[0])?.on;
    if (raw.descent != null) {
      const d = typeof raw.descent === "object" && raw.descent ? raw.descent : {};
      const rate = d.rate ?? d.lr ?? d.eta ?? 0.1;
      const rateExpr = typeof rate === "number" ? String(rate) : String(rate).trim() || "0.1";
      const start = d.start ?? raw.start;
      const momentum = d.momentum != null && Number(d.momentum) > 0 ? Number(d.momentum) : 0;
      raw = {
        ...raw,
        path: momentum
          ? { start: { x: firstOf(start, 0, 2), y: firstOf(start, 1, 1), vx: 0, vy: 0 }, update: { vx: `${momentum}*vx - (${rateExpr})*dfdx`, vy: `${momentum}*vy - (${rateExpr})*dfdy`, x: `x + ${momentum}*vx - (${rateExpr})*dfdx`, y: `y + ${momentum}*vy - (${rateExpr})*dfdy` }, steps: d.steps ?? raw.steps ?? 20 }
          : { start: { x: firstOf(start, 0, 2), y: firstOf(start, 1, 1) }, update: { x: `x - (${rateExpr})*dfdx`, y: `y - (${rateExpr})*dfdy` }, steps: d.steps ?? raw.steps ?? 20 },
      };
      issues.repairs.push(`${where}: "descent" became an iterate rule x ← x − ${rateExpr}·∂f/∂x, y ← y − ${rateExpr}·∂f/∂y.`);
    }
    const skinMotion = ["squeeze", "fill", "bend", "wave"].find((name) => raw[name] != null && raw[name] !== false);
    const cyclic = ["bob", "rock", "pulse"].find((name) => raw[name] != null && raw[name] !== false);
    if (skinMotion) {
      // Motions of a solid's skin (squeeze, fill, bend, wave). On a whole
      // part they are its beat or its swing.
      const given = maybeJson(raw[skinMotion]);
      const m = typeof given === "object" && given ? given : numeric(given) ? (skinMotion === "bend" ? { angle: Number(given) } : { amount: Number(given) }) : {};
      const type = onRegion ? skinMotion : skinMotion === "bend" ? "rock" : "pulse";
      anim.type = type;
      anim.rpm = num(m.rpm ?? raw.rpm ?? { squeeze: 70, fill: 15, bend: 40, wave: 20 }[skinMotion], 60, `${where}.${skinMotion}.rpm`, ctx, issues, { min: -2000, max: 2000 });
      anim.phase = num(m.phase ?? raw.phase ?? 0, 0, `${where}.${skinMotion}.phase`, ctx, issues);
      if (skinMotion === "bend") {
        anim.axis = directionValue(m.axis ?? raw.axis ?? "z", `${where}.bend.axis`, issues) || [0, 0, 1];
        anim.angle = num(m.angle ?? m.degrees ?? m.amount ?? raw.angle ?? 20, 20, `${where}.bend.angle`, ctx, issues, { min: -170, max: 170 });
      } else {
        const amount = Math.abs(num(m.amount ?? raw.amount ?? { squeeze: 0.18, fill: 0.16, wave: 0.25 }[skinMotion], 0.18, `${where}.${skinMotion}.amount`, ctx, issues, { min: -3, max: 100 }));
        // (written as a percentage now and then: 20 is 20%)
        const part = clamp(amount > 3 ? amount / 100 : amount, 0, skinMotion === "squeeze" ? 0.65 : 1.2);
        anim.amount = type === "pulse" && skinMotion !== "squeeze" ? -Math.min(part, 0.85) : part; // (a whole part's pulse shrinks it when positive)
      }
    } else if (cyclic) {
      // Endless to-and-fro motion at a rate (rpm = cycles a minute), in step
      // with other parts through "phase" (degrees): pistons on a crank, a
      // pallet fork on a balance wheel, a heart's chambers.
      const m = typeof raw[cyclic] === "object" && raw[cyclic] ? raw[cyclic] : {};
      anim.type = cyclic;
      anim.rpm = num(m.rpm ?? raw.rpm ?? (cyclic === "pulse" ? 70 : 60), 60, `${where}.${cyclic}.rpm`, ctx, issues, { min: -2000, max: 2000 });
      anim.phase = num(m.phase ?? raw.phase ?? 0, 0, `${where}.${cyclic}.phase`, ctx, issues);
      if (cyclic !== "pulse") anim.axis = directionValue(m.axis ?? raw.axis ?? (cyclic === "bob" ? "y" : "z"), `${where}.${cyclic}.axis`, issues) || [0, 1, 0];
      if (cyclic === "bob") anim.amount = num(m.amount ?? m.distance ?? m.stroke ?? 1, 1, `${where}.bob.amount`, ctx, issues);
      if (cyclic === "rock") anim.angle = num(m.angle ?? m.degrees ?? 25, 25, `${where}.rock.angle`, ctx, issues, { min: -180, max: 180 });
      if (cyclic === "pulse") anim.amount = num(m.amount ?? 0.12, 0.12, `${where}.pulse.amount`, ctx, issues, { min: -0.9, max: 2 });
    } else if (raw.spin != null) {
      const spin = typeof raw.spin === "object" && !Array.isArray(raw.spin) ? raw.spin : { axis: raw.spin === true ? "y" : raw.spin };
      anim.type = "spin";
      anim.axis = directionValue(spin.axis ?? "y", `${where}.spin.axis`, issues) || [0, 1, 0];
      anim.rpm = num(spin.rpm ?? (spin.speed != null ? Number(spin.speed) / 6 : 10), 10, `${where}.spin.rpm`, ctx, issues, { min: -2000, max: 2000 });
      if (isNum(spin.phase)) anim.phase = Number(spin.phase);
    } else if (raw.orbit != null) {
      const orbit = raw.orbit;
      anim.type = "orbit";
      anim.center = vec3(orbit.center ?? [0, 0, 0], [0, 0, 0], `${where}.orbit.center`, ctx, issues, { allowT: false });
      anim.radius = num(orbit.radius ?? 2, 2, `${where}.orbit.radius`, ctx, issues, { min: 0 });
      anim.period = num(orbit.period ?? orbit.seconds ?? 8, 8, `${where}.orbit.period`, ctx, issues, { min: 0.05 });
      anim.axis = directionValue(orbit.axis ?? "y", `${where}.orbit.axis`, issues) || [0, 1, 0];
      if (orbit.phase != null) anim.phase = num(orbit.phase, 0, `${where}.orbit.phase`, ctx, issues);
    } else if (raw.move != null || raw.translate != null) {
      const move = raw.move ?? raw.translate;
      anim.type = "move";
      if (Array.isArray(move)) { anim.from = [0, 0, 0]; anim.to = vec3(move, [0, 0, 0], `${where}.move`, ctx, issues, { allowT: false }); }
      else {
        anim.from = vec3(move.from ?? [0, 0, 0], [0, 0, 0], `${where}.move.from`, ctx, issues, { allowT: false });
        anim.to = vec3(move.to ?? move.by ?? [0, 1, 0], [0, 1, 0], `${where}.move.to`, ctx, issues, { allowT: false });
      }
    } else if (raw.rotate != null) {
      const rotate = raw.rotate;
      anim.type = "rotate";
      if (Array.isArray(rotate)) { anim.from = [0, 0, 0]; anim.to = vec3(rotate, [0, 0, 0], `${where}.rotate`, ctx, issues, { allowT: false }); }
      else {
        anim.from = vec3(rotate.from ?? [0, 0, 0], [0, 0, 0], `${where}.rotate.from`, ctx, issues, { allowT: false });
        anim.to = vec3(rotate.to ?? rotate.by ?? [0, 90, 0], [0, 90, 0], `${where}.rotate.to`, ctx, issues, { allowT: false });
      }
    } else if (raw.scale != null) {
      const scale = raw.scale;
      anim.type = "scale";
      anim.from = vec3(Array.isArray(scale) || numeric(scale) ? [1, 1, 1] : scale.from ?? [1, 1, 1], [1, 1, 1], `${where}.scale.from`, ctx, issues, { allowT: false });
      anim.to = vec3(Array.isArray(scale) || numeric(scale) ? scale : scale.to ?? [1.2, 1.2, 1.2], [1.2, 1.2, 1.2], `${where}.scale.to`, ctx, issues, { allowT: false });
    } else if (raw.path != null || raw.source != null) {
      anim.type = "path";
      const path = maybeJson(raw.path);
      const pathObject = path && typeof path === "object" && !Array.isArray(path) ? path : null;
      const iterateRaw = maybeJson(pathObject?.iterate ?? raw.iterate) || (pathObject?.update || pathObject?.rule || raw.update ? { start: pathObject?.start ?? raw.start, update: pathObject?.update ?? pathObject?.rule ?? raw.update, steps: pathObject?.steps ?? raw.steps } : null);
      const xyzRaw = maybeJson(pathObject?.xyz ?? pathObject?.xy ?? pathObject?.fn ?? raw.xyz ?? raw.xy);
      if (raw.source === "iterate" || (iterateRaw && typeof iterateRaw === "object")) {
        anim.source = "iterate";
        const it = iterateRaw && typeof iterateRaw === "object" ? iterateRaw : {};
        const updateRaw = maybeJson(it.update ?? it.rule ?? it.step ?? it.next);
        const update = {};
        if (updateRaw && typeof updateRaw === "object" && !Array.isArray(updateRaw)) {
          for (const [nameRaw, expr] of Object.entries(updateRaw).slice(0, 8)) {
            const name = String(nameRaw).trim().replace(/^(\w+)\s*(?:_?next|')$/i, "$1");
            if (!STATE_NAME.test(name) || RESERVED_STATE.has(name.toLowerCase())) { issues.errors.push(`${where}.update: "${nameRaw}" is not a usable variable name (use names like x, y, vx; not ${[...RESERVED_STATE].join(", ")}).`); continue; }
            const text = String(expr == null ? "" : expr).trim().replace(/^\s*\w+\s*(?:←|<-|:=|=)\s*/, "").replace(/π/g, "pi").replace(/×/g, "*").replace(/−/g, "-").replace(/·/g, "*").replace(/∂f\/∂x/g, "dfdx").replace(/∂f\/∂y/g, "dfdy");
            if (!text) { issues.errors.push(`${where}.update.${name} is empty.`); continue; }
            update[name] = text.slice(0, 400);
          }
        }
        if (!Object.keys(update).length) issues.errors.push(`${where} needs "update": how each variable changes per step, e.g. {"x": "x - eta*dfdx", "y": "y - eta*dfdy"}.`);
        const startRaw = maybeJson(it.start ?? it.from ?? it.initial ?? it.init);
        const start = {};
        const order = Object.keys(update);
        if (Array.isArray(startRaw)) startRaw.slice(0, 8).forEach((value, i) => { const name = ["x", "y", "z"].includes(order[i]) || !order[i] ? ["x", "y", "z"][i] : order[i]; if (numeric(value)) start[name] = Number(value); });
        else if (startRaw && typeof startRaw === "object") for (const [name, value] of Object.entries(startRaw)) { if (numeric(value)) start[String(name).trim()] = Number(value); else if (typeof value === "string") { const checked = checkExpr(value, ctx, { allowT: false }); if (isNum(checked.value)) start[String(name).trim()] = checked.value; } }
        for (const name of order) if (start[name] == null) start[name] = 0;
        anim.iterate = { start, update, steps: num(it.steps ?? it.n ?? it.count ?? it.iterations ?? 20, 20, `${where}.steps`, ctx, issues, { min: 1, max: LIMITS.steps, integer: true }) };
      } else if (xyzRaw != null) {
        const list = asArray(xyzRaw).map((item) => String(item == null ? "" : item).trim().replace(/π/g, "pi").replace(/×/g, "*").replace(/−/g, "-"));
        if (list.length < 2 || list.length > 3) issues.errors.push(`${where}.xyz must be 2 formulas [x(u), y(u)] on a surface or 3 [x(u), y(u), z(u)], with u from "range".`);
        else {
          anim.source = "xyz";
          anim.xyz = list;
          anim.range = range2(pathObject?.range ?? pathObject?.u ?? raw.range ?? raw.u ?? [0, 1], [0, 1], `${where}.range`, issues);
          if (raw.samples != null || pathObject?.samples != null) anim.samples = num(raw.samples ?? pathObject?.samples, 160, `${where}.samples`, ctx, issues, { min: 8, max: LIMITS.points, integer: true });
        }
      } else {
        anim.source = "points";
        const list = asArray(maybeJson(pathObject?.points ?? raw.path));
        anim.points = points3(list.map((point) => (Array.isArray(point) && point.length === 2 ? [point[0], point[1], 0] : point)), `${where}.path`, ctx, issues);
        if (list.length && list.every((point) => Array.isArray(point) && point.length === 2)) anim.planar = true;
        if (raw.planar === true) anim.planar = true;
        if (raw.closed != null) anim.closed = Boolean(raw.closed);
      }
      if (raw.face != null) anim.face = Boolean(raw.face);
      const on = onRaw || cleanId(pathObject?.on) || targetOn || null;
      if (on) {
        if (!surfaceIds.includes(on)) issues.errors.push(`${where}.on is "${on}", which is not a surface part (surfaces: ${surfaceIds.join(", ") || "none"}).`);
        else anim.on = on;
      }
      // What it draws as it goes.
      const iterate = anim.source === "iterate";
      anim.trail = raw.trail != null ? (raw.trail === false ? false : true) : Boolean(iterate || anim.on);
      anim.markers = raw.markers != null || raw.dots != null ? Boolean(raw.markers ?? raw.dots) : iterate;
      const arrow = keyOf(raw.arrow ?? raw.vector ?? "");
      if (arrow && arrow !== "false" && arrow !== "none") anim.arrow = ["gradient", "grad", "descent", "downhill", "-gradient", "_gradient"].includes(arrow) ? "gradient" : "step";
      const readout = raw.readout ?? raw.show ?? raw.caption;
      if (readout != null && readout !== false && readout !== "") {
        const text = typeof readout === "object" ? readout.text ?? readout.template : readout === true ? (iterate ? (anim.on ? "step {n} · f = {f}" : "step {n}") : "") : readout;
        if (text) anim.readout = oneLine(text, 80);
      }
      if (raw.trail_color != null || raw.color != null) anim.color = colorValue(raw.trail_color ?? raw.color);
    } else if (raw.keyframes != null) {
      anim.type = "keyframes";
      const list = asArray(maybeJson(raw.keyframes)).slice(0, 24);
      const keys = [];
      list.forEach((item, i) => {
        if (!item || typeof item !== "object") { issues.errors.push(`${where}.keyframes[${i}] must be an object like {"time": 0.5, "at": [0, 1, 0]}.`); return; }
        const key = { time: Number(item.time ?? item.t ?? item.when ?? item.frac ?? (list.length > 1 ? i / (list.length - 1) : 0)) };
        const position = item.position ?? item.pos ?? item.at ?? item.to;
        if (position != null) key.at = vec3(position, [0, 0, 0], `${where}.keyframes[${i}].at`, ctx, issues, { allowT: false });
        if (item.rotate != null || item.rotation != null) key.rotate = vec3(item.rotate ?? item.rotation, [0, 0, 0], `${where}.keyframes[${i}].rotate`, ctx, issues, { allowT: false });
        if (item.scale != null) key.scale = numeric(item.scale) ? [Number(item.scale), Number(item.scale), Number(item.scale)] : vec3(item.scale, [1, 1, 1], `${where}.keyframes[${i}].scale`, ctx, issues, { allowT: false });
        if (item.opacity != null) key.opacity = clamp(Number(item.opacity) || 0, 0, 1);
        if (!Number.isFinite(key.time)) key.time = i;
        keys.push(key);
      });
      if (keys.length < 2) { issues.errors.push(`${where} needs at least 2 keyframes like [{"time":0,"at":[0,0,0]},{"time":1,"at":[0,2,0]}].`); return null; }
      // Times as fractions of the duration (given in seconds/ms when above 1).
      const maxTime = Math.max(...keys.map((key) => key.time));
      if (maxTime > 1) {
        const total = durationMs(maxTime, where, issues) || maxTime;
        if (raw.duration == null && raw.ms == null) raw = { ...raw, ms: total };
        for (const key of keys) key.time = clamp((durationMs(key.time, where, { warnings: [] }) || 0) / total, 0, 1);
      }
      keys.sort((a, b) => a.time - b.time);
      anim.keys = keys;
    } else if (raw.opacity != null) {
      anim.type = "opacity";
      const op = raw.opacity;
      anim.from = num(typeof op === "object" ? op.from ?? 1 : 1, 1, `${where}.opacity.from`, ctx, issues, { min: 0, max: 1 });
      anim.to = num(typeof op === "object" ? op.to ?? 0.2 : op, 0.2, `${where}.opacity.to`, ctx, issues, { min: 0, max: 1 });
    } else {
      issues.errors.push(`${where} needs one of spin, orbit, move, rotate, scale, path (points, xyz or an iterate rule), keyframes or opacity.`);
      return null;
    }
    // Time: ms (numbers under 60 are seconds). Left out, she paces it to the
    // sentence she is saying while it plays.
    const given = raw.ms != null && Number.isFinite(Number(raw.ms)) ? Math.round(Number(raw.ms)) : durationMs(raw.duration ?? raw.seconds ?? raw.time_ms ?? raw.length_ms, where, issues);
    if (given != null) anim.ms = given;
    if (raw.delayMs != null && Number.isFinite(Number(raw.delayMs))) anim.delayMs = Math.max(0, Math.round(Number(raw.delayMs)));
    else if (raw.delay != null) { const delay = durationMs(raw.delay, `${where} delay`, issues); if (delay) anim.delayMs = delay; }
    const loop = raw.loop ?? raw.repeat ?? (["spin", "orbit", "bob", "rock", "pulse", "squeeze", "fill", "bend", "wave"].includes(anim.type));
    anim.loop = loop === "pingpong" || loop === "yoyo" || loop === "alternate" || loop === "bounce" ? "pingpong" : Boolean(loop);
    if (raw.ease != null) anim.ease = ["linear", "in", "out", "inOut"].includes(String(raw.ease)) ? String(raw.ease) : "inOut";
    anim.autoplay = raw.autoplay != null ? Boolean(raw.autoplay) : raw.play != null ? Boolean(raw.play) : true;
    return anim;
  }

  function firstOf(value, index, fallback) {
    const list = maybeJson(value);
    if (Array.isArray(list) && numeric(list[index])) return Number(list[index]);
    if (list && typeof list === "object" && !Array.isArray(list)) { const v = index === 0 ? list.x : list.y; if (numeric(v)) return Number(v); }
    return fallback;
  }

  function idList(raw, ids, where, issues, ctx = null, { regions = true } = {}) {
    let list = [...new Set(asArray(maybeJson(raw)).map((item) => refOf(item, ids, ctx)).filter(Boolean))];
    const missing = list.filter((id) => !ids.has(baseOf(id)));
    if (missing.length) issues.warnings.push(`${where} names unknown part${missing.length > 1 ? "s" : ""} ${missing.map((m) => `"${m}"`).join(", ")}; ignored.`);
    if (!regions && list.some((id) => id.includes("."))) {
      issues.warnings.push(`${where} names ${list.filter((id) => id.includes(".")).map((id) => `"${id}"`).join(", ")}: a region is part of one skin and cannot be taken off alone; ignored (highlight, focus or xray it, or make it its own part).`);
      list = list.filter((id) => !id.includes("."));
    }
    return list.filter((id) => ids.has(baseOf(id)));
  }

  function normalizeState(rawInput, where, ctx, ids, animIds, paramNames, issues) {
    const raw = maybeJson(rawInput);
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) { issues.errors.push(`${where} must be an object like {"explode":1,"focus":"piston"}.`); return null; }
    const state = {};
    if (raw.explode != null) state.explode = raw.explode === true ? 1 : raw.explode === false ? 0 : clamp(Number(raw.explode) || 0, 0, 1.5);
    if (raw.section != null || raw.cut != null) {
      const section = raw.section ?? raw.cut;
      if (section === false || section === 0 || keyOf(section) === "off") state.section = false;
      else if (section === true || section === 1) state.section = { enabled: true };
      else if (typeof section === "string") { const axis = directionValue(section, `${where}.section`, issues); state.section = axis ? { enabled: true, axis } : { enabled: true }; }
      else if (typeof section === "object") {
        const out = { enabled: section.enabled !== false };
        if (section.axis != null) out.axis = directionValue(section.axis, `${where}.section.axis`, issues) || [1, 0, 0];
        if (section.at != null) out.at = num(section.at, 0, `${where}.section.at`, ctx, issues);
        if (section.parts != null || section.only != null) { const only = asArray(maybeJson(section.parts ?? section.only)).map(cleanId).filter((item) => ids.has(item)); if (only.length) out.parts = only; }
        state.section = out;
      }
    }
    if (raw.xray != null) state.xray = raw.xray === true || raw.xray === false ? raw.xray : idList(raw.xray, ids, `${where}.xray`, issues, ctx);
    if (raw.isolate != null) state.isolate = raw.isolate === false ? false : idList(raw.isolate, ids, `${where}.isolate`, issues, ctx, { regions: false });
    if (raw.hide != null) state.hide = idList(raw.hide, ids, `${where}.hide`, issues, ctx, { regions: false });
    if (raw.show != null) state.show = raw.show === "all" || raw.show === true ? "all" : idList(raw.show, ids, `${where}.show`, issues, ctx);
    if (raw.highlight != null) state.highlight = raw.highlight === false ? false : idList(raw.highlight, ids, `${where}.highlight`, issues, ctx);
    if (raw.focus != null) state.focus = raw.focus === false || raw.focus === "all" ? false : idList(raw.focus, ids, `${where}.focus`, issues, ctx);
    if (raw.view != null) state.view = normalizeView(raw.view, `${where}.view`, ctx, issues);
    // A shot asked for by name, and the parts it is on (ren3d/shots.js). One
    // that is not known is left out: the camera then chooses for itself.
    if (raw.shot != null && raw.shot !== false) {
      const known = typeof raw.shot === "string" ? getShots()?.shotName(raw.shot) : null;
      if (known) state.shot = known; else issues.warnings.push(`${where}.shot ${JSON.stringify(raw.shot)} is not a shot (push, macro, inside, follow, travel, arc, plan, side, hero, wide); left to the camera.`);
    }
    if (raw.on != null && (raw.shot != null || Array.isArray(raw.on))) { const on = idList(raw.on, ids, `${where}.on`, issues, ctx); if (on.length) state.on = on; }
    if (raw.labels != null) state.labels = typeof raw.labels === "boolean" ? raw.labels : idList(raw.labels, ids, `${where}.labels`, issues, ctx);
    if (raw.params != null && typeof raw.params === "object") {
      state.params = {};
      for (const [name, value] of Object.entries(raw.params)) {
        if (!paramNames.includes(name)) { issues.warnings.push(`${where}.params.${name} is not a declared param.`); continue; }
        if (numeric(value)) state.params[name] = Number(value);
      }
    }
    for (const key of ["play", "stop"]) {
      if (raw[key] == null) continue;
      const list = raw[key] === true || raw[key] === "all" ? "all" : asArray(maybeJson(raw[key])).map(cleanId).filter((name) => animIds.has(name));
      state[key] = list;
    }
    if (raw.rotate != null || raw.autoRotate != null) state.autoRotate = Boolean(raw.rotate ?? raw.autoRotate);
    if (raw.say != null) state.say = oneLine(raw.say, 200);
    // A beat's camera: turn the figure (degrees), tilt the view, zoom in.
    const cam = maybeJson(raw.camera);
    if (cam && typeof cam === "object" && !Array.isArray(cam)) {
      const out = {};
      if (numeric(cam.turn ?? cam.yaw)) out.turn = clamp(Number(cam.turn ?? cam.yaw), -180, 180);
      if (numeric(cam.tilt ?? cam.pitch)) out.tilt = clamp(Number(cam.tilt ?? cam.pitch), -80, 80);
      if (numeric(cam.zoom)) out.zoom = clamp(Number(cam.zoom), 0.5, 3);
      if (Object.keys(out).length) state.camera = out;
    }
    return state;
  }

  function normalizeView(raw, where, ctx, issues) {
    const value = maybeJson(raw);
    if (typeof value === "string") {
      const key = keyOf(value).replace(/^isometric$|^three_quarter$|^default$/, "iso").replace(/^side$/, "right").replace(/^above$/, "top").replace(/^below$|^under$/, "bottom").replace(/^rear$/, "back");
      if (VIEWS.includes(key)) return key;
      issues.warnings.push(`${where} "${value}" is unknown; used iso (choose ${VIEWS.join(", ")} or {"from":[x,y,z]}).`);
      return "iso";
    }
    if (Array.isArray(value) && value.length === 3 && value.every(numeric)) return { from: value.map(Number) };
    if (value && typeof value === "object") {
      const out = {};
      if (value.from != null) out.from = vec3(value.from, [3, 2, 4], `${where}.from`, ctx, issues, { allowT: false });
      if (value.to != null) out.to = vec3(value.to, [0, 0, 0], `${where}.to`, ctx, issues, { allowT: false });
      if (value.zoom != null) out.zoom = clamp(Number(value.zoom) || 1, 0.2, 6);
      return out.from || out.to ? out : "iso";
    }
    return "iso";
  }

  // ------------------------------------------------------------ the spec
  // The names a lesson can point at: part ids and the regions of solids
  // ("heart.aorta"), for checking and for telling a model what it may use.
  function refsOf(parts) {
    const Solid = getSolid();
    const list = Array.isArray(parts) ? parts : parts?.parts || [];
    return list.filter((part) => part && part.id).flatMap((part) => [part.id, ...(part.shape === "solid" && Solid ? Solid.regions(part).map((region) => `${part.into || part.id}.${region.id}`) : [])]);
  }

  function normalizeModelSpec(rawInput = {}) {
    const issues = { errors: [], warnings: [], repairs: [], needs: [] };
    let raw = maybeJson(rawInput);
    if (Array.isArray(raw)) raw = { parts: raw };
    if (!raw || typeof raw !== "object") return { spec: { parts: [] }, errors: ['the 3D model must be an object like {"parts":[{"id":"body","shape":"box","size":[2,1,1]}]}.'], warnings: [], repairs: [], needs: [] };
    const spec = {};
    // Params first: parts may use them.
    const params = {};
    const paramsRaw = maybeJson(raw.params ?? raw.sliders ?? raw.parameters);
    if (paramsRaw && typeof paramsRaw === "object") {
      const entries = Array.isArray(paramsRaw) ? paramsRaw.map((item) => [item?.name ?? item?.id, item]) : Object.entries(paramsRaw);
      for (const [nameRaw, value] of entries.slice(0, LIMITS.params)) {
        const name = String(nameRaw || "").trim();
        if (!/^[A-Za-z][A-Za-z0-9_]{0,23}$/.test(name) || ["t", "u", "v", "x", "y", "pi", "e"].includes(name)) { issues.errors.push(`param "${name}" must be a simple name (letters, digits, _; not t, u, v, x, y, pi or e).`); continue; }
        const item = value && typeof value === "object" ? value : { value };
        let min = Number(item.min ?? 0); let max = Number(item.max ?? 1);
        if (!Number.isFinite(min)) min = 0;
        if (!Number.isFinite(max) || max <= min) max = min + 1;
        const start = Number(item.value ?? item.default ?? item.initial ?? min);
        params[name] = {
          min, max,
          value: clamp(Number.isFinite(start) ? start : min, min, max),
          step: Number(item.step) > 0 ? Number(item.step) : Math.max((max - min) / 100, 1e-4),
          ...(item.label ? { label: oneLine(item.label, 60) } : {}),
          ...(item.unit ? { unit: oneLine(item.unit, 12) } : {}),
        };
      }
      if (Object.keys(params).length) spec.params = params;
    }
    const ctx = makeExprContext(Object.keys(params));
    // A model-wide axis for parts that turn about one (an engine laid along x).
    if (raw.axis != null && ["x", "y", "z"].includes(keyOf(raw.axis))) { ctx.axis = keyOf(raw.axis); spec.axis = ctx.axis; }
    // Part ids that already exist (when these parts are added to a model).
    if (Array.isArray(raw.known)) ctx.known = new Set(raw.known.map(cleanId).filter(Boolean));
    // Solids already on the model: their regions can be named.
    for (const item of asArray(maybeJson(raw.context))) {
      const Solid = getSolid();
      if (!Solid || !item || typeof item !== "object" || !(keyOf(item.shape) === "solid" || Array.isArray(item.ops))) continue;
      knowSolid({ id: cleanId(item.id), shape: "solid", ops: Solid.normalize(item).ops, ...(item.into ? { into: cleanId(item.into) } : {}) }, ctx);
    }
    // Parts (an object map is accepted too).
    let partsRaw = maybeJson(raw.parts ?? raw.objects ?? raw.meshes ?? raw.children ?? raw.items);
    if (partsRaw && !Array.isArray(partsRaw) && typeof partsRaw === "object") {
      partsRaw = Object.entries(partsRaw).map(([id, value]) => ({ id, ...(value && typeof value === "object" ? value : {}) }));
    }
    // A single-shape spec ({shape:"molecule", atoms:[…]}).
    if (!partsRaw && (raw.shape || raw.atoms || raw.lattice || raw.fn || raw.query)) partsRaw = [{ ...raw, id: raw.part_id ?? raw.shape ?? "model" }];
    const list = asArray(partsRaw);
    // (motion alone, for parts that stand already, needs none)
    const late = ctx.known?.size && (asArray(maybeJson(raw.animations ?? raw.animation ?? raw.anims)).length || asArray(maybeJson(raw.links ?? raw.kinematics ?? raw.joints)).length);
    if (!list.length && !late) issues.errors.push('needs "parts": [{"id":"base","shape":"box","size":[2,0.4,2],"label":"Base"}, …] (or a generator such as {"shape":"molecule","name":"caffeine"}).');
    if (list.length > LIMITS.parts) issues.warnings.push(`only the first ${LIMITS.parts} parts are used.`);
    const seen = new Set();
    const parts = [];
    // Linked motion written on the follower part: {"link": {"kind": "gear-mesh", "driver": "g1"}}.
    const linksRaw = asArray(maybeJson(raw.links ?? raw.kinematics ?? raw.joints)).slice();
    list.slice(0, LIMITS.parts).forEach((item, index) => {
      const part = normalizePart(item, index, ctx, issues, seen);
      if (part) parts.push(part);
      const own = maybeJson(item?.link ?? item?.drive ?? item?.driven_by);
      if (part && own && typeof own === "object" && !Array.isArray(own)) linksRaw.push({ ...own, follower: part.id });
    });
    // A solid written to join another one in the same model is joined now.
    for (const part of parts.slice()) {
      if (part.shape !== "solid" || !part.into) continue;
      const target = parts.find((other) => other.id === part.into && other.shape === "solid" && other !== part);
      if (target) {
        target.ops.push(...placedOps(part));
        parts.splice(parts.indexOf(part), 1);
        ctx.solids.set(target.id, target);
        ctx.merged = ctx.merged || new Map();
        ctx.merged.set(part.id, target.id);
      } else if (!ctx.known?.has(part.into)) {
        issues.warnings.push(`part "${part.id}" goes into "${part.into}", which is not a solid here; it stands on its own.`);
        delete part.into;
      }
    }
    // Parents exist and form no loop.
    const ids = new Set(parts.map((part) => part.id));
    for (const part of parts) for (const key of ["parent", "on"]) if (ctx.merged?.has(part[key])) part[key] = ctx.merged.get(part[key]);
    // Ends and routes that name a region, spelled as the solid spells it.
    for (const part of parts) resolveEnds(part, ids, ctx);
    for (const part of parts) {
      if (part.parent && !ids.has(part.parent) && !(ctx.known && ctx.known.has(part.parent))) {
        issues.warnings.push(`part "${part.id}" has parent "${part.parent}", which is not a part id; placed at the top level.`);
        delete part.parent;
      }
    }
    const parentOf = new Map(parts.map((part) => [part.id, part.parent]));
    for (const part of parts) {
      const visited = new Set([part.id]);
      let cursor = parentOf.get(part.id);
      while (cursor) {
        if (visited.has(cursor)) { issues.errors.push(`parts "${part.id}" and "${cursor}" are each other's parent; remove one "parent".`); delete part.parent; break; }
        visited.add(cursor);
        cursor = parentOf.get(cursor);
      }
    }
    spec.parts = parts;
    // Parts on a surface (and markers written in a surface's maths coordinates).
    const zUp = keyOf(raw.up) === "z";
    const partsById = new Map(parts.map((part) => [part.id, part]));
    for (const wire of parts.filter(part => part.shape === "wire")) {
      for (const ref of [wire.from, wire.to]) {
        if (typeof ref !== "string") continue;
        const [id, terminal] = ref.split(".");
        const target = partsById.get(id);
        if (!target && !ctx.known?.has(id)) issues.errors.push(`wire "${wire.id}" references missing part "${id}".`);
        if (terminal && target?.shape === "pcb" && !target.pads?.some?.(pad => pad?.id === terminal)) {
          issues.errors.push(`wire "${wire.id}" references unknown pad "${ref}".`);
        }
      }
    }
    const surfaces = parts.filter((part) => part.shape === "surface" && part.fn);
    for (const part of parts) {
      if (!part.on) continue;
      const target = partsById.get(part.on) || (ctx.known && ctx.known.has(part.on) ? { shape: "known" } : null);
      if (!target || target === part) {
        issues.warnings.push(`part "${part.id}" has "on": "${part.on}", which is not a part id (parts: ${[...parts.map((item) => item.id), ...(ctx.known || [])].slice(0, 14).join(", ")}); placed by its "at" alone.`);
        delete part.on;
        continue;
      }
      if (target.shape !== "surface") {
        // Resting on another part: at = [x, z] across its top (+ optional lift).
        if (!part.parent || part.parent === part.on) delete part.parent;
        continue;
      }
      if (part.parent) { issues.warnings.push(`part "${part.id}" sits on surface "${part.on}", so its "parent" is ignored.`); delete part.parent; }
      if (!part.at) part.at = [(target.x[0] + target.x[1]) / 2, (target.y[0] + target.y[1]) / 2, 0];
    }
    if (surfaces.length === 1) attachToSurface(parts, surfaces[0], zUp, params, issues);
    // Scene.
    if (raw.view != null || raw.camera != null) spec.view = normalizeView(raw.view ?? raw.camera, "view", ctx, issues);
    const labels = keyOf(raw.labels ?? raw.label_style ?? "");
    if (labels) spec.labels = LABEL_MODES.includes(labels) ? labels : labels === "false" || labels === "none" || labels === "hide" ? "off" : labels === "true" || labels === "on" ? "callouts" : labels === "numbers" || labels === "numbered" ? "legend" : "callouts";
    if (raw.labels === false) spec.labels = "off";
    const explode = maybeJson(raw.explode ?? raw.exploded);
    if (explode != null) {
      if (typeof explode === "object") spec.explode = { amount: clamp(Number(explode.amount ?? 0) || 0, 0, 1.5), scale: clamp(Number(explode.scale ?? 1) || 1, 0.1, 6) };
      else spec.explode = { amount: explode === true ? 1 : clamp(Number(explode) || 0, 0, 1.5), scale: 1 };
    }
    const section = maybeJson(raw.section ?? raw.cutaway ?? raw.cut);
    if (section != null && section !== false) {
      if (typeof section === "object") spec.section = { enabled: section.enabled !== false, axis: directionValue(section.axis ?? "x", "section.axis", issues) || [1, 0, 0], ...(section.at != null ? { at: num(section.at, 0, "section.at", ctx, issues) } : {}), ...((section.parts ?? section.only) != null ? { parts: asArray(maybeJson(section.parts ?? section.only)).map(cleanId).filter((item) => ids.has(item)) } : {}) };
      else spec.section = { enabled: true, axis: directionValue(section === true ? "x" : section, "section", issues) || [1, 0, 0] };
    }
    const up = keyOf(raw.up);
    if (up === "z") spec.up = "z";
    if (raw.autoRotate != null || raw.auto_rotate != null || typeof raw.spin === "boolean") spec.autoRotate = Boolean(raw.autoRotate ?? raw.auto_rotate ?? raw.spin);
    // Turntable: how lively the figure's slow turn is (0 still, 0.7 default, 2 lively).
    if (numeric(raw.spin)) spec.spin = clamp(Number(raw.spin), 0, 2);
    if (raw.turntable === false) spec.turntable = false;
    if (raw.ink != null) spec.ink = Boolean(raw.ink);
    if (raw.autoplay === false) spec.autoplay = false;
    if (raw.everyFlag === true) spec.everyFlag = true;
    if (raw.pace === false || raw.pace === "live") spec.pace = raw.pace;
    const backdrop = keyOf(raw.backdrop ?? "");
    if (backdrop === "dark" || backdrop === "light") spec.backdrop = backdrop;
    // Where the host sized room for the flags (the on-screen explainer): beside a tall figure or in rows.
    const flagLayout = keyOf(raw.flagLayout ?? "");
    if (flagLayout === "sides" || flagLayout === "rows") spec.flagLayout = flagLayout;
    if (raw.background != null) spec.background = String(raw.background).slice(0, 40);
    if (raw.units != null) spec.units = oneLine(raw.units, 16);
    if (raw.theme != null && ["overlay", "light"].includes(keyOf(raw.theme))) spec.theme = "overlay";
    if (raw.shadow != null) spec.shadow = Boolean(raw.shadow);
    if (raw.style != null && keyOf(raw.style) === "technical") spec.style = "technical";
    if (raw.toolbar === false || raw.controls === false) spec.controls = [];
    else if (raw.controls != null || raw.toolbar != null) {
      spec.controls = asArray(maybeJson(raw.controls ?? raw.toolbar)).map(keyOf).map((item) => ({ cut: "section", cutaway: "section", explode_view: "explode", label: "labels", animate: "play", pause: "play", spin: "rotate", reset_view: "reset" }[item] || item)).filter((item) => CONTROL_ITEMS.includes(item));
    }
    // Animations.
    const animsRaw = asArray(maybeJson(raw.animations ?? raw.animation ?? raw.anims)).slice();
    // Linked motion: a driver moves its followers. Gears in mesh and pulleys
    // on a belt turn their follower at the driver's rpm times the ratio
    // (tooth counts, else radii; meshed gears the other way round). A crank
    // drives a piston through a rod, and a part can ride a point of another
    // part: those two are solved every frame by the engine (spec.links).
    const links = [];
    linksRaw.slice(0, 64).forEach((rawLink, index) => {
      const link = maybeJson(rawLink);
      const where = `links[${index}]`;
      if (!link || typeof link !== "object") return;
      const kind = LINK_KINDS[keyOf(link.kind ?? link.type ?? "")];
      const driver = cleanId(link.driver ?? link.by ?? link.from ?? link.crank ?? "");
      const follower = cleanId(link.follower ?? link.to ?? link.part ?? link.piston ?? "");
      const exists = (id) => ids.has(id) || Boolean(ctx.known?.has(id));
      if (!kind) { issues.warnings.push(`${where}.kind must be crank-slider, gear-mesh, belt or follow; left out.`); return; }
      if (!exists(driver) || !exists(follower) || driver === follower) { issues.warnings.push(`${where} needs a driver and a follower that are two part ids; left out.`); return; }
      if (kind === "mesh" || kind === "belt") {
        const standing = (id) => asArray(maybeJson(raw.context)).find((item) => item && cleanId(item.id) === id);
        const a = partsById.get(driver) || standing(driver); const b = partsById.get(follower) || standing(follower);
        const rpm = isNum(link.rpm) ? Number(link.rpm) : isNum(a?.spin) ? Number(a.spin) : null;
        if (rpm == null) { issues.warnings.push(`${where}: give the driver "${driver}" spin:rpm so "${follower}" can follow it; left out.`); return; }
        const size = (part) => (isNum(part?.teeth) && kind === "mesh" ? Number(part.teeth) : isNum(part?.radius) ? Number(part.radius) : null);
        const ratio = isNum(link.ratio) ? Number(link.ratio) : size(a) && size(b) ? size(a) / size(b) : 1;
        if (b && !partsById.has(follower)) {
          // (it stands already: it is told to turn, not built again)
          animsRaw.push({ id: `spin_${follower}`, part: follower, spin: { axis: spinAxisOf(b, getKits()), rpm: Number(((kind === "mesh" ? -1 : 1) * rpm * ratio).toFixed(4)), ...(kind === "mesh" && isNum(b.teeth) ? { phase: 180 / Number(b.teeth) } : {}) } });
        } else if (b) {
          b.spin = Number(((kind === "mesh" ? -1 : 1) * rpm * ratio).toFixed(4));
          // Meshed teeth sit between each other: half a tooth turned.
          if (kind === "mesh" && isNum(b.teeth)) b.spinPhase = 180 / Number(b.teeth);
        }
        return;
      }
      const entry = { kind, driver, follower };
      if (kind === "crank") {
        const rod = cleanId(link.rod ?? link.connecting_rod ?? "");
        if (rod && exists(rod)) entry.rod = rod;
        for (const key of ["phase", "throw", "length"]) if (isNum(link[key])) entry[key] = Number(link[key]);
      }
      if (kind === "follow" && link.at != null) entry.at = vec3(link.at, [0, 0, 0], `${where}.at`, ctx, issues, { allowT: false });
      links.push(entry);
    });
    if (links.length) spec.links = links;
    // Assembly rules a figure must pass to read on its own (ren3d/assembly.js):
    // discs and rotors share the axis of the casing or shaft they sit on, a
    // cut-open part is drawn solid, a crank-driven slider gets a bore.
    const Assembly = getAssembly();
    if (Assembly) {
      // Parts already on the model (a lesson's later "build"): seen by the
      // rules (a rotor built into the casing from an earlier step), never changed.
      const context = asArray(maybeJson(raw.context)).filter((item) => item && typeof item === "object" && typeof item.id === "string" && !ids.has(item.id)).slice(0, LIMITS.parts).map(copy);
      const fixedIds = new Set(parts.map((part) => part.id));
      const scope = [...context, ...parts];
      // Children written in the figure's coordinates under a parent move into its frame first (the other rules read places).
      for (const fix of Assembly.parentFrames(scope).filter((item) => fixedIds.has(item.id))) issues.repairs.push(`part "${fix.id}" was placed in the figure's coordinates under parent "${fix.parent}"; it is moved into the parent's frame ("at" is relative to the parent).`);
      for (const fix of Assembly.alignAxes(scope).filter((item) => fixedIds.has(item.id))) issues.repairs.push(`part "${fix.id}" turned to the ${fix.axis} axis of "${fix.container}" it sits on (give "axis" to turn it another way).`);
      for (const fix of Assembly.generatorScales(scope, raw.units).filter((item) => fixedIds.has(item.id))) issues.repairs.push(`part "${fix.id}" is drawn in nm to match the parts around it (an ångström-sized helix would dwarf them; give "units" to say which).`);
      for (const id of Assembly.solidCutaways(parts)) issues.repairs.push(`part "${id}" is cut open, so it is drawn solid (the cut shows its inside; see-through on top of it read as an empty block).`);
      for (const raw of Assembly.sliderBores(scope, links).filter((item) => !ids.has(item.id))) {
        const bore = normalizePart(raw, parts.length, ctx, issues, seen);
        if (!bore) continue;
        parts.push(bore);
        ids.add(bore.id);
        partsById.set(bore.id, bore);
        issues.repairs.push(`"${raw.id}": a cut-open bore was added around ${raw.id.replace(/_bore$/, "")}'s stroke (a piston moves inside a cylinder).`);
      }
    }
    // "spin": rpm on a part turns it about its own axis.
    for (const part of parts) {
      if (!isNum(part.spin)) continue;
      // A spec normalized before (the board's, then the engine's) already has it.
      if (animsRaw.some((item) => item && (item.id === `spin_${part.id}` || (item.type === "spin" && (item.part === part.id || (Array.isArray(item.parts) && item.parts.includes(part.id))))))) { delete part.spinPhase; continue; }
      const kits = getKits();
      const axis = spinAxisOf(part, kits);
      animsRaw.push({ id: `spin_${part.id}`, part: part.id, spin: { axis, rpm: part.spin, ...(isNum(part.spinPhase) ? { phase: part.spinPhase } : {}) } });
      delete part.spinPhase;
    }
    // A spin written apart with no axis turns its part about the part's own line too.
    animsRaw.forEach((item, i) => {
      if (!item || typeof item !== "object" || item.spin == null || item.spin === false || Array.isArray(item.spin) || typeof item.spin === "string") return;
      const spin = typeof item.spin === "object" ? item.spin : isNum(item.spin) ? { rpm: item.spin } : {};
      if (spin.axis != null) return;
      const target = cleanId(String([].concat(item.part ?? item.parts ?? [])[0] ?? ""));
      const part = partsById.get(target) || parts.find((entry) => entry.id === target);
      animsRaw[i] = { ...item, spin: { ...spin, axis: item.axis ?? (part ? spinAxisOf(part, getKits()) : "y") } };
    });
    for (const part of parts) {
      if (!part.motion) continue;
      for (const [type, value] of Object.entries(part.motion)) {
        const m = value && typeof value === "object" ? value : {};
        if (type === "orbit") {
          // Round a part (its place) or a point, at the radius the part is placed at.
          const aroundPart = typeof m.around === "string" ? partsById.get(cleanId(m.around)) : null;
          const center = aroundPart ? (Array.isArray(aroundPart.at) ? aroundPart.at.map((v) => (isNum(v) ? v : 0)) : [0, 0, 0]) : Array.isArray(m.around ?? m.center) ? (m.around ?? m.center).map((v) => Number(v) || 0) : [0, 0, 0];
          const at = Array.isArray(part.at) ? part.at.map((v) => (isNum(v) ? v : 0)) : [0, 0, 0];
          const radius = isNum(m.radius) ? m.radius : Math.hypot(at[0] - center[0], at[2] - center[2]) || 2;
          // The angle that puts the part where it was placed (the orbit starts at -z).
          const phase = (Math.atan2(-(at[0] - center[0]), -(at[2] - center[2])) * 180) / Math.PI;
          const period = isNum(m.period) ? m.period : isNum(m.rpm) && m.rpm !== 0 ? 60 / Math.abs(m.rpm) : 8 + radius * 0.4;
          animsRaw.push({ id: `orbit_${part.id}`, part: part.id, orbit: { center, radius, period, axis: m.axis ?? "y", phase } });
        } else animsRaw.push({ id: `${type}_${part.id}`, part: part.id, [type]: m });
      }
      delete part.motion;
    }
    const animations = [];
    const animIds = new Set();
    const movable = ctx.known ? new Set([...ids, ...ctx.known]) : ids;
    animsRaw.slice(0, LIMITS.animations).forEach((item, index) => {
      const anim = normalizeAnimation(item, index, ctx, movable, issues, partsById);
      if (!anim) return;
      if (animIds.has(anim.id)) anim.id = `${anim.id}_${index + 1}`;
      animIds.add(anim.id);
      animations.push(anim);
    });
    // Paths are worked out now, so a rule that breaks is reported before
    // anyone sees it, and a pace too fast to follow is slowed down.
    const probeSpec = { parts, params: spec.params || {}, up: zUp ? "z" : undefined };
    for (const anim of animations) {
      const where = `animation "${anim.id}"`;
      if (anim.type === "path") {
        const result = computePath(anim, probeSpec);
        if (result.error) { issues.errors.push(`${where} ${result.error}`); continue; }
        const first = result.points[0];
        const moves = result.points.some((point) => Math.hypot(point[0] - first[0], point[1] - first[1], point[2] - first[2]) > 1e-9);
        if (!moves) issues.warnings.push(`${where} never moves: every step lands on the same point. Check the update rule (a step of 0, or a start at the minimum).`);
        if (result.diverged) issues.warnings.push(`${where} leaves the ${anim.on ? `surface "${anim.on}"` : "scene"} after ${result.points.length - 1} step${result.points.length === 2 ? "" : "s"} (it diverges${spec.params ? " with these slider values" : ""}).`);
        const stepped = anim.source !== "xyz";
        const minMs = stepped ? MIN_STEP_MS * (result.points.length - 1) : 1500;
        if (anim.ms != null && anim.ms < minMs) {
          issues.repairs.push(`${where} lasted ${anim.ms} ms for ${result.points.length} points, too fast to follow; it now plays over the sentence she says with it (at least ${Math.round(minMs)} ms).`);
          delete anim.ms;
        }
      } else if (anim.ms != null && anim.ms < 300 && !["spin", "orbit", "bob", "rock", "pulse", "squeeze", "fill", "bend", "wave"].includes(anim.type)) {
        issues.repairs.push(`${where} lasted ${anim.ms} ms, too fast to see; it now lasts 300 ms.`);
        anim.ms = 300;
      }
    }
    if (animations.length) spec.animations = animations;
    // A slider that no formula reads would move nothing.
    if (spec.params) {
      const used = JSON.stringify([parts, animations]);
      for (const name of Object.keys(spec.params)) {
        if (!new RegExp(`(^|[^A-Za-z0-9_])${name}([^A-Za-z0-9_(]|$)`, "i").test(used)) issues.warnings.push(`param "${name}" is not used by any formula, so its slider moves nothing; use it in a part or an animation rule (e.g. "x - ${name}*dfdx").`);
      }
    }
    // States (cue targets).
    const statesRaw = maybeJson(raw.states ?? raw.steps_3d ?? raw.cues);
    if (statesRaw && typeof statesRaw === "object") {
      const states = {};
      const entries = Array.isArray(statesRaw) ? statesRaw.map((item, i) => [item?.name ?? item?.id ?? `state${i + 1}`, item]) : Object.entries(statesRaw);
      for (const [nameRaw, value] of entries.slice(0, LIMITS.states)) {
        const name = String(nameRaw || "").trim().slice(0, 60);
        if (!name) continue;
        const state = normalizeState(value, `states.${name}`, ctx, ids, animIds, Object.keys(params), issues);
        if (state) states[name] = state;
      }
      if (Object.keys(states).length) spec.states = states;
    }
    // Timeline steps: build, assemble and move the model in order.
    const stepsRaw = maybeJson(raw.steps ?? raw.timeline ?? raw.sequence);
    if (stepsRaw && typeof stepsRaw === "object") {
      const entries = Array.isArray(stepsRaw) ? stepsRaw.map((item, i) => [item?.id ?? item?.name ?? `step${i + 1}`, item]) : Object.entries(stepsRaw);
      const steps = [];
      const stepIds = new Set();
      // In a lesson the model is built up by later steps ("defer"): a step
      // may name parts that do not exist yet; they are kept and listed in
      // `deferred` so the board can check they get built before it plays.
      const allIds = new DeferringSet([...ids, ...(ctx.known || [])], raw.defer === true);
      for (const [nameRaw, value] of entries.slice(0, LIMITS.states * 2)) {
        if (!value || typeof value !== "object" || Array.isArray(value)) continue;
        let stepId = cleanId(nameRaw) || `step${steps.length + 1}`;
        if (stepIds.has(stepId)) stepId = `${stepId}_${steps.length + 1}`;
        stepIds.add(stepId);
        const where = `steps.${stepId}`;
        const step = { id: stepId };
        // Parts this step adds.
        const built = asArray(maybeJson(value.build ?? value.add ?? value.parts)).filter((item) => item && typeof item === "object");
        if (built.length) {
          step.build = [];
          built.forEach((item, i) => { const part = normalizePart(item, parts.length + i, ctx, issues, seen); if (part) { resolveEnds(part, allIds, ctx); step.build.push(part); allIds.add(part.id); } });
          if (!step.build.length) delete step.build;
        }
        const known = (list, key) => {
          if (list === true || list === "all") return true;
          const out = asArray(maybeJson(list)).map((item) => cleanId(String(item).split(".")[0])).filter(Boolean);
          const missing = out.filter((item) => !allIds.has(item));
          if (missing.length) issues.warnings.push(`${where}.${key} names ${missing.map((item) => `"${item}"`).join(", ")}, not part ids; left out.`);
          return out.filter((item) => allIds.has(item));
        };
        for (const key of ["show", "hide", "assemble", "apart"]) {
          const source = value[key] ?? (key === "assemble" ? value.insert ?? value.attach ?? value.install : key === "apart" ? value.remove ?? value.detach : undefined);
          if (source == null || source === false) continue;
          // (a region of a solid cannot come off alone: naming one never takes the whole solid away)
          const whole = (key === "hide" || key === "apart") && Array.isArray(maybeJson(source)) ? maybeJson(source).filter((item) => !(String(item).includes(".") && ctx.solids?.has(cleanId(baseOf(item))))) : typeof source === "string" && (key === "hide" || key === "apart") && source.includes(".") && ctx.solids?.has(cleanId(baseOf(source))) ? [] : source;
          const list = known(whole, key);
          if (list === true || list.length) step[key] = list;
        }
        for (const key of ["move", "turn"]) {
          const source = maybeJson(value[key] ?? (key === "turn" ? value.rotate : value.offset));
          if (!source || typeof source !== "object" || Array.isArray(source)) continue;
          const out = {};
          for (const [target, vector] of Object.entries(source)) {
            const targetId = cleanId(target);
            if (!allIds.has(targetId)) { issues.warnings.push(`${where}.${key} names "${target}", not a part id; left out.`); continue; }
            const v = vec3(vector, [0, 0, 0], `${where}.${key}.${targetId}`, ctx, issues, { allowT: false });
            if (v && v.every(isNum)) out[targetId] = v;
          }
          if (Object.keys(out).length) step[key] = out;
        }
        // {"pupil":0.5}, {"lung":[1.2,1.1,1.2]}: how big a part is from this step on (1 = as drawn).
        const scaleRaw = maybeJson(value.scale ?? value.resize);
        if (scaleRaw && typeof scaleRaw === "object" && !Array.isArray(scaleRaw)) {
          const out = {};
          for (const [target, amount] of Object.entries(scaleRaw)) {
            const targetId = cleanId(target);
            if (!allIds.has(targetId)) { issues.warnings.push(`${where}.scale names "${target}", not a part id; left out.`); continue; }
            const list = (Array.isArray(amount) ? amount : [amount, amount, amount]).slice(0, 3).map(Number);
            if (list.length === 3 && list.every((v) => Number.isFinite(v) && v > 0)) out[targetId] = list.map((v) => clamp(v, 0.02, 20));
          }
          if (Object.keys(out).length) step.scale = out;
        }
        const setRaw = maybeJson(value.set ?? value.drive);
        if (setRaw && typeof setRaw === "object" && !Array.isArray(setRaw)) {
          const out = {};
          for (const [target, amount] of Object.entries(setRaw)) {
            const ref = String(target).trim().replace(/[^A-Za-z0-9_.\-]/g, "").slice(0, 80);
            if (!allIds.has(ref.split(".")[0])) { issues.warnings.push(`${where}.set names "${target}", not a part (write "partId.driver", e.g. "csi.latch").`); continue; }
            // Only kits with a moving piece have drivers; anything else moves with "move" or "turn".
            const owner = parts.find((item) => item.id === ref.split(".")[0]) || (step.build || []).find((item) => item.id === ref.split(".")[0]);
            const drivers = owner ? KIT_DRIVERS[owner.shape] || [] : null;
            const verb = keyOf(ref.split(".")[1] || "");
            if (drivers && !drivers.includes(verb) && owner && MOTION_VERBS.has(verb)) {
              // "part.spin": 1 (or run, turn, on…) means set it moving: it
              // spins from this step, and a 0 / off / stop stops it.
              const off = amount === false || amount === 0 || ["off", "stop", "false", "0"].includes(keyOf(amount));
              const animId = `spin_${owner.id}`;
              if (!animIds.has(animId)) {
                const kits = getKits();
                const axis = spinAxisOf(owner, getKits());
                const rpm = isNum(Number(amount)) && Math.abs(Number(amount)) > 1 ? clamp(Number(amount), -2000, 2000) : 40;
                animations.push({ id: animId, parts: [owner.id], type: "spin", axis: directionValue(axis, `${where}.set`, issues) || [0, 1, 0], rpm, loop: true, autoplay: false });
                animIds.add(animId);
                spec.animations = animations;
              }
              const list = off ? "stop" : "play";
              step[list] = [...new Set([...(Array.isArray(step[list]) ? step[list] : []), animId])];
              issues.repairs.push(`${where}.set "${target}": ${off ? "stops" : "starts"} ${owner.id} spinning.`);
              continue;
            }
            if (drivers && !drivers.includes(ref.split(".")[1] || "")) { issues.warnings.push(`${where}.set "${target}": a ${owner.shape} has no driver "${ref.split(".")[1] || ""}"${drivers.length ? ` (it has ${drivers.map((name) => `"${owner.id}.${name}"`).join(", ")})` : ""}; move or turn the part instead (move:{"${owner.id}":[dx,dy,dz]}, turn:{"${owner.id}":[deg,deg,deg]}).`); continue; }
            const named = { open: 1, up: 1, lifted: 1, on: 1, true: 1, closed: 0, close: 0, down: 0, locked: 0, off: 0, false: 0 }[keyOf(amount)];
            const number = named ?? Number(amount);
            if (Number.isFinite(number)) out[ref] = clamp(number, -1e6, 1e6);
          }
          if (Object.keys(out).length) step.set = out;
        }
        // What changes state shows it: {"gate":"#e0503a"}, {"body.channel":"blue"}; false gives the part its own colour back.
        const tintRaw = maybeJson(value.tint ?? value.recolor ?? value.recolour ?? (value.color && typeof value.color === "object" ? value.color : undefined));
        if (tintRaw && typeof tintRaw === "object" && !Array.isArray(tintRaw)) {
          const out = {};
          for (const [target, color] of Object.entries(tintRaw)) {
            const [base, ...rest] = String(target).trim().split(".");
            const ref = [cleanId(base), ...rest.map(cleanId)].filter(Boolean).join(".");
            if (!allIds.has(cleanId(base))) { issues.warnings.push(`${where}.tint names "${target}", not a part or region; left out.`); continue; }
            const off = color === false || color === null || ["off", "none", "false", "normal", "reset", "back"].includes(keyOf(color));
            if (off) out[ref] = false; else if (typeof color === "string" && color.trim()) out[ref] = color.trim().slice(0, 40);
          }
          if (Object.keys(out).length) step.tint = out;
        }
        if (value.flow != null) step.flow = typeof value.flow === "object" && !Array.isArray(value.flow) ? Object.fromEntries(Object.entries(value.flow).filter(([target]) => allIds.has(cleanId(target))).map(([target, on]) => [cleanId(target), Boolean(on)])) : known(value.flow, "flow");
        const state = normalizeState(value, where, ctx, allIds, animIds, Object.keys(params), issues);
        if (state) for (const key of ["explode", "section", "xray", "isolate", "highlight", "focus", "view", "camera", "shot", "on", "labels", "params", "play", "stop"]) {
          if (state[key] === undefined) continue;
          step[key] = (key === "play" || key === "stop") && Array.isArray(step[key]) && Array.isArray(state[key]) ? [...new Set([...step[key], ...state[key]])] : state[key];
        }
        const ms = durationMs(value.ms ?? value.duration ?? value.seconds, where, issues);
        if (ms != null) step.ms = clamp(ms, 200, 20000);
        if (value.label != null || value.title != null) step.label = oneLine(value.label ?? value.title, 60);
        steps.push(step);
      }
      if (steps.length) spec.steps = steps;
      if (allIds.deferred.size) issues.deferred = [...allIds.deferred];
    }
    // Parts later steps of a lesson build ("preview", attached by the board
    // from the lesson's own build steps, already checked there): kept as
    // given; the engine shows them as a faint ghost from the first frame and
    // makes each solid when its step builds it.
    const previewRaw = maybeJson(raw.preview);
    if (Array.isArray(previewRaw)) {
      const own = new Set(parts.map((part) => part.id));
      const list = previewRaw.filter((part) => part && typeof part === "object" && !Array.isArray(part) && cleanId(part.id) && !own.has(cleanId(part.id))).slice(0, Math.max(0, LIMITS.parts - parts.length));
      if (list.length) spec.preview = JSON.parse(JSON.stringify(list));
    }
    // Resolved assets ride along unchanged (main fills them).
    if (Array.isArray(raw.assets)) {
      spec.assets = raw.assets.filter((asset) => asset && typeof asset === "object" && cleanId(asset.id) && /^rem:\/\/visual\/[A-Za-z0-9._-]+$/.test(String(asset.url || ""))).slice(0, 8)
        .map((asset) => ({ id: cleanId(asset.id), url: String(asset.url), format: ["stl", "glb", "obj"].includes(asset.format) ? asset.format : "stl", ...(asset.credit ? { credit: oneLine(asset.credit, 200) } : {}) }));
    }
    if (Array.isArray(raw.credits)) spec.credits = raw.credits.slice(0, 8).map((item) => oneLine(item, 200)).filter(Boolean);
    // Labels: too many is noise.
    const labelled = parts.reduce((total, part) => total + (part.label ? 1 : 0) + (part.shape === "solid" ? part.ops.filter((op) => op.label).length : 0), 0);
    if (labelled > LIMITS.labels) issues.warnings.push(`${labelled} labels is too many to read; label the ${LIMITS.labels} that matter.`);
    return { spec, errors: issues.errors, warnings: issues.warnings, repairs: issues.repairs, needs: issues.needs, ...(issues.deferred ? { deferred: issues.deferred } : {}) };
  }

  // Worked examples (valid specs; tests normalize them, render-3d-kit renders
  // them). Other objects than lessons ask for: they teach how, not what.
  const GUIDE_EXAMPLES = [
    ["an SSD fitted to a laptop board (kits, parts resting on parts, assembly steps)", { units: "mm", parts: [
      { id: "board", shape: "pcb", size: [120, 80], label: "Logic board" },
      { id: "cpu", shape: "chip", size: [26, 20], lid: true, text: "CPU", on: "board", at: [-30, -14], label: "Processor" },
      { id: "ram", shape: "chip", size: [11, 9], text: "LPDDR5", on: "board", at: [-6, -26], repeat: { count: 2, offset: [0, 0, 12] }, label: "RAM" },
      { id: "smd", shape: "smd", count: 50, area: [100, 60], on: "board" },
      { id: "slot", shape: "box", size: [6, 4, 24], color: "#232427", on: "board", at: [12, 20], label: "M.2 slot" },
      { id: "ssd", shape: "pcb", size: [42, 22], color: "#1f3a5f", on: "board", at: [36, 20], start: [24, 9, 0], label: "SSD" },
      { id: "nand", shape: "chip", size: [13, 12], text: "NAND", on: "ssd", at: [2, 0], label: "Flash memory" },
      { id: "ctrl", shape: "chip", size: [8, 8], pins: 32, on: "ssd", at: [-12, 0], label: "Controller" },
      { id: "screw", shape: "screw", d: 2, length: 4, on: "ssd", at: [18, 0], start: [0, 10, 0] }],
    steps: [{ id: "slot", focus: ["slot"] }, { id: "insert", assemble: ["ssd"] }, { id: "fix", assemble: ["screw"], turn: { screw: [0, 720, 0] } }, { id: "whole", view: "iso" }] }],
    ["a stomach cut open (organ kit with a chamber, a vessel, flow)", { units: "cm", parts: [
      { id: "stomach", shape: "organ", size: [16, 20, 9], apex: 0.2, tilt: -35, lobes: [[-0.45, 0.55, 0, 0.55]], chambers: [[-0.1, 0.05, 0, 0.75]], septum: false, color: "#d8837a", cutaway: "z", label: "Stomach" },
      { id: "esophagus", shape: "vessel", path: [[-3, 22, 0], [-3.5, 12, 0], [-2, 8, 0]], radius: 1.1, color: "#e0a090", label: "Esophagus" },
      { id: "food", shape: "flow", path: [[-3, 21, 0], [-2.5, 9, 0], [1, 2, 0], [6, -4, 0]], count: 14, kind: "dot", color: "yellow", label: "Food" }],
    steps: [{ id: "open", focus: ["stomach"] }, { id: "digest", flow: { food: true } }] }],
    ["an idea as a 3D scene, how a web page reaches you", { parts: [
      { id: "you", shape: "block", text: "Browser", size: [2.4, 1.4, 1], color: "blue", at: [-6, 0, 0], label: "1 · Browser" },
      { id: "dns", shape: "block", text: "DNS", sub: "name → address", size: [2.4, 1.4, 1], color: "purple", at: [-1, 2.6, 0], label: "2 · DNS" },
      { id: "server", shape: "stack", layers: [{ text: "Web server" }, { text: "App" }, { text: "Database" }], size: [3, 2], at: [6, 0, 0], label: "3 · Server" },
      { id: "req", shape: "link", from: "you", to: "server", flow: true },
      { id: "page", shape: "link", from: "server", to: "you", curve: -0.5, color: "green", flow: true, label: "4 · Page" }] }],
  ];

  // What the model reads: the short reference (guide.js holds the full author
  // prompt). It costs tokens on every call, so every word has to earn its place.
  const MODEL_GUIDE = [
    "MODEL3D {type:\"model3d\", units, parts, steps, view, states}: a real, lit 3D model with handwritten labels; it builds with her voice (a part grows during its sentence, its label appears as she says its name). y is up. A physical thing: real proportions in mm|cm|m, real colours, 15–50 parts from the kits, main body first (it shows at once). Tags: 1–3 words, at most ~5 new per step (about 5 show at once); explaining is for \"say\". An idea: a 3D scene of the idea kits. Never one plain box for a thing that has parts.",
    "DETAIL makes it recognisable: a circuit board carries 20–40 parts (chips, each connector on its real edge, headers, capacitors, an smd scatter); a machine is opened (shell arc or cutaway) with every stage inside and flow arrows (a jet engine: rotor stages via repeat, shaft, combustor, nozzle; a car engine: block with cutaway, piston, rod, crank, valves, cam, spark plug); a vehicle is a loft body with its wings, wheels and engines; an organ is a blob with carved chambers, vessels in and out, valves and flow. Kits over plain solids (piston, shaft, bearing, rotor, vessel, not cylinders).",
    "ASSEMBLE it like the real thing (checked when built): every part touches what holds it (on:id, parent:id, or placed against its surface); stages, discs and wheels on a shaft or in a casing share its axis (axis:\"x\"); a piston slides inside a cylinder bore; a casing is solid and cutaway:true, never see-through; generators (dna, molecule) are in nm or Å like the parts beside them; a tagged part is big enough to point at.",
    "PART {id, shape, at:[x,y,z], rotate:[deg,deg,deg], on:id + at:[x,z] (rests on its top, from its middle, moves with it), parent:id, color, material plastic|paint|metal|chrome|glass|glow|rubber|wood|matte|skin|ghost, opacity, label (a tag; or {text,side:\"left\"}), repeat:{count,offset}|{radial:n,radius,axis}, mirror:\"z\", cutaway:true (opens the half facing the viewer; hatched cut face), spin:rpm, start:[dx,dy,dz] (waits there until a step assembles it), hidden}.",
    "SOLIDS box{size,round} cylinder{radius,height,axis,hollow} cone sphere capsule torus disc helix{radius,turns,length,wire} lathe{profile:[[r,y]…]} extrude{outline,depth} tube{path,radius} arrow{from,to} gear{teeth,radius} text group.",
    "MOTION (a machine never stands still), on a part: spin:rpm · bob:{axis,amount,rpm,phase} (needle) · rock:{axis,angle,rpm,phase} (pendulum, lever) · pulse:amount (heartbeat) · orbit:{around:id,rpm} (planet); flow parts for what travels. LINKS move parts together: links:[{kind:\"crank-slider\",driver:\"crank\",follower:\"piston1\",rod:\"rod1\"} (a spinning crank drives rod and piston; one per cylinder), {kind:\"gear-mesh\"|\"belt\",driver,follower} (turns at the teeth/radius ratio), {kind:\"follow\",driver,follower} (rides on the driver)].",
    "PCB: size:[width,depth], holes:[[x,z,radius],…], pads:[{id,at:[x,z],radius}], tracks:[{path:[[x,z],…],width}]; wire {from:'board.pad1',to:'other.pad2',path:[[x,y,z],…],radius}. Place identified hardware as measured.",
    "KITS (one part = many true details):",
    "electronics pcb{size:[w,d]} chip{size,pins,lid,text} header{pins:[cols,rows]} connector{kind usb_a|usb3|usb_c|rj45|hdmi|micro_hdmi|audio|barrel|sd, stack} fpc{pins,axis} (flat-cable socket; driver \"latch\" 0 shut…1 open; anchor \"slot\") ribbon{from,to: ids or \"id.slot\", width} smd{count,area} capacitor resistor led oscillator button inductor screw{d,length} standoff lens heatsink{size,fins} battery display{size,text} motor magnet wire{path}",
    "machines shaft bearing piston{radius,height,rings} crank{radius,throw,throws} (crankshaft with counterweights; anchors pin1…) cam{lobes,lift} (camshaft) valve{kind:\"poppet\",radius,length} (engine valve; driver \"open\") sparkplug rotor{blades,radius,hub,pitch} (fan, propeller, compressor or turbine stage; turns about y unless given \"axis\":\"x\") shell{profile:[[x,r]…],thickness,arc} (casing, duct, nacelle, nozzle; arc<360 is cut open) wheel",
    "vehicles fuselage{length,width,height,chine 0…1,intakes,canopy} (aircraft or missile body, nose toward -x) · wing{span (one side; mirrored pair by default),root,tip,sweep,dihedral,gap} (wings, stabilators; a fighter's twin canted tails: dihedral 60, gap; an airliner's one fin: dihedral 90, mirror false) · nozzle{radius,length,petals} (driver \"vector\" 0…1 turns it down) · loft{stations:[[x,width,height,y?]…],chine} (hull, car body, canopy)",
    "living organ{size:[w,h,d],apex 0…1,tilt,lobes,ears,chambers,septum} (lobes/ears/chambers [x,y,z,r] from -1 to 1 across it: atria, auricles, ventricles carved with a septum between) · vessel{path,radius,branches:[[points]…]} (aortic arch, pulmonary trunk, venae cavae, airway tree, nerve) · valve{radius,leaflets} (driver \"open\") · blob{balls,sticks,holes} (any soft shape) · membrane · organelle{kind mitochondrion|nucleus|golgi|er|chloroplast}",
    "structures beam{profile I|L|T|C|box,length} truss{span,height,bays} cable{from,to,sag} arch{span,rise}",
    "ideas block{text,sub,size} tokens{texts} stack{layers:[{text,color}]} tensor{rows,cols,layers,values} bars{values,labels,highlight} network{layers:[3,5,2]} (neural net: layers of nodes, values flowing); an idea is a 3D thing with 5+ tags and motion, not boxes joined by wires",
    "any link{from,to,curve,flow:true} (arrow between parts) · flow{path|from+to, count, size (a particle's radius), kind dot|arrow} moving particles (air, blood, current, data)",
    "STEPS (how it goes together or works): steps:[{id, build:[parts], show, hide, assemble:[ids] (slide home from start), apart, move:{id:[dx,dy,dz]}, turn:{id:[deg,deg,deg]}, scale:{id:0.5} (all three counted from how the part was drawn, not from the last step), set:{\"id.driver\":0..1}, flow:{id:true}, tint:{id:\"#color\"|false} (a part changes state: on, hot, charged), focus:[ids], view, camera:{turn,tilt,zoom}, explode, section, xray}]; in a chat they play in order. Cue verbs: a step id, next, back, explode, assemble, cut, xray, solid, front|top|iso, a part id (zoom to it); states:{name:{explode, section:{axis}, xray:[ids kept solid], isolate, highlight, focus, view}}.",
    "SCIENCE (exact; use them over hand-built shapes) molecule{name} lattice{lattice nacl|fcc|bcc|diamond…} atom{element} orbital{orbital:\"3dz2\"} dna planet{preset} protein{pdb} surface{fn:\"x^2+y^2\"} field_lines{charges}; params:{eta:{min,max,value}} are sliders; animations:[{part, type iterate|path|keyframes|spin|orbit}] (gradient descent: a sphere on:\"loss\" at:[x,y], {type:\"iterate\", on:\"loss\", start:{x,y}, update:{x:\"x - eta*dfdx\", y:\"y - eta*dfdy\"}, steps:18}).",
    ...GUIDE_EXAMPLES.map(([name, example]) => `Example, ${name}: ${JSON.stringify(example)}`),
  ].join("\n");

  const THREE_GUIDE = [
    "3D in widget code: `const m = await ren.model(spec)` builds the same declarative model (spec as for model3d) and returns {THREE, scene, camera, renderer, part(id), state(nameOrObject), explode(0..1), section({axis,at}|false), xray(true|ids), isolate(ids), highlight(ids), focus(ids), view(name), setParam(name, value), play(id), stop(id), fit(), labels(on)}.",
    "Low level: `const { THREE, scene, camera, renderer, controls, label, add, animate, fit, invalidate } = await ren.three({ camera:[4,3,6], target:[0,0,0] })` (three.js r128, OrbitControls with zoom, render on demand: call invalidate() after changing the scene outside animate(); fit() frames everything). label(text, Vector3|object3D) pins a decluttered label.",
  ].join("\n");

  return { normalizeModelSpec, refsOf, placedOps, computePath, surfaceFunction, MIN_STEP_MS, MODEL_GUIDE, THREE_GUIDE, SHAPES, GENERATORS: [...GENERATORS], ELEMENT_SYMBOLS, ELEMENT_NAMES, elementSymbol, orbitalKey, LIMITS };
});
