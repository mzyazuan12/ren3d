// Ren 3D kits: the names, aliases and fields of the parametric building
// blocks (the geometry is in kits.js). Shared by the spec normalizer in Node
// (board-tool checks a model before it is shown) and in the widget sandbox.
// Field types: n number · p positive number · i whole number · b true/false ·
// s short text · c colour · ax axis x|y|z · dir direction · sz size (1–3
// numbers) · v3 [x,y,z] · pts [[x,y,z]…] · pts2 [[a,b]…] · nums [n…] ·
// strs ["…"] · ref part id or [x,y,z] · any (kept as written, size-limited).
(function initKitSchema(root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.RenKitSchema = api;
})(typeof globalThis !== "undefined" ? globalThis : this, () => {
  "use strict";

  const KITS = {
    // Electronics
    pcb: "size:sz thickness:p round:n holes:any traces:b pads:any tracks:any",
    chip: "size:sz height:p pins:i package:s lid:b text:s",
    header: "pins:any rows:i pitch:p height:p length:p axis:ax",
    connector: "kind:s size:sz stack:i face:dir insert:c",
    fpc: "pins:i size:sz latch:n axis:ax",
    ribbon: "path:pts from:ref to:ref length:p width:p thickness:p ends:any across:dir loop:b",
    capacitor: "kind:s radius:p height:p size:sz",
    resistor: "kind:s size:sz length:p",
    led: "kind:s size:p",
    oscillator: "size:sz",
    button: "size:p",
    inductor: "size:sz",
    smd: "count:i area:sz seed:i",
    screw: "d:p length:p head:s",
    standoff: "d:p height:p",
    lens: "radius:p height:p",
    heatsink: "size:sz fins:i",
    battery: "kind:s radius:p length:p",
    display: "size:sz text:s",
    wire: "path:pts radius:p from:ref to:ref",
    eyewear: "width:p lensWidth:p lensHeight:p templeLength:p rim:p",
    magnet: "size:sz",
    motor: "radius:p length:p shaft:p axis:ax",
    // Mechanical
    shaft: "length:p radius:p steps:pts2 axis:ax",
    bearing: "inner:p outer:p width:p balls:i axis:ax",
    piston: "radius:p height:p rings:i axis:ax",
    crank: "radius:p throw:p throws:i length:p angle:n axis:ax",
    cam: "radius:p lobes:i length:p lift:p angle:n axis:ax",
    sparkplug: "length:p radius:p axis:ax",
    rotor: "blades:i radius:p hub:p length:p chord:p pitch:n twist:n thickness:p spinner:any ring:b axis:ax",
    shell: "profile:pts2 radius:p length:p thickness:p arc:n start:n axis:ax",
    wheel: "radius:p width:p hub:p spokes:i axis:ax",
    // Vehicles and aircraft
    loft: "stations:any power:p chine:n flat:n axis:ax wall:p inside:c",
    fuselage: "length:p width:p height:p nose:n tail:n chine:n flat:n power:p canopy:b intakes:i",
    nozzle: "radius:p length:p petals:i vector:n axis:ax",
    wing: "span:p root:p tip:p sweep:n dihedral:n thickness:p twist:n gap:n mirror:b",
    // Anatomy and biology
    blob: "balls:any sticks:any holes:any blend:n hollow:n bumps:n detail:i seed:i",
    organ: "size:sz apex:n tilt:n lobes:any ears:any chambers:any septum:any wall:n blend:n bumps:n detail:i seed:i",
    vessel: "path:pts radius:p radii:nums wall:n branches:any",
    valve: "radius:p leaflets:i open:n kind:s length:p axis:ax",
    membrane: "size:sz proteins:i",
    organelle: "kind:s size:p open:b",
    // Structures
    beam: "profile:s length:p size:sz thickness:p axis:ax",
    truss: "span:p height:p bays:i depth:n radius:p",
    cable: "from:ref to:ref sag:n radius:p",
    arch: "span:p rise:p thickness:p depth:p",
    // Concept scenes
    block: "text:s sub:s size:sz round:n face:s",
    tokens: "texts:strs size:sz gap:n colors:any highlight:i",
    stack: "layers:any size:sz gap:n",
    tensor: "rows:i cols:i layers:i values:nums seed:i cell:p gap:n colormap:s plane:s",
    bars: "values:nums labels:strs size:sz highlight:any",
    network: "layers:nums size:sz radius:p seed:i",
    // Built by the engine itself (they join other parts or move).
    link: "from:ref to:ref curve:n arrow:b radius:p dashed:b flow:any",
    flow: "path:pts from:ref to:ref along:any count:i speed:n size:p kind:s spread:n",
  };

  const ALIASES = {
    glasses: "eyewear", eyeglasses: "eyewear", spectacles: "eyewear",
    board: "pcb", circuit_board: "pcb", motherboard: "pcb", breadboard: "pcb", substrate: "pcb",
    ic: "chip", soc: "chip", cpu: "chip", processor: "chip", microchip: "chip", ram: "chip", memory: "chip", controller: "chip", integrated_circuit: "chip", module: "chip",
    pin_header: "header", gpio: "header", pins: "header", pinheader: "header", socket_header: "header",
    port: "connector", jack: "connector", usb: "connector", hdmi: "connector", ethernet: "connector", rj45: "connector", socket: "connector", plug: "connector",
    ffc_connector: "fpc", fpc_connector: "fpc", zif: "fpc", zif_connector: "fpc", csi: "fpc", dsi: "fpc", flat_connector: "fpc", ribbon_connector: "fpc",
    ffc: "ribbon", flex: "ribbon", flex_cable: "ribbon", flat_cable: "ribbon", ribbon_cable: "ribbon", strap: "ribbon", belt: "ribbon", tape: "ribbon",
    cap: "capacitor", electrolytic: "capacitor", diode: "resistor", crystal_oscillator: "oscillator", xtal: "oscillator", switch: "button", coil_smd: "inductor",
    smd_parts: "smd", passives: "smd", components: "smd", bolt: "screw", spacer: "standoff", camera_lens: "lens", sensor_lens: "lens",
    fins: "heatsink", cell_battery: "battery", screen: "display", lcd: "display", oled: "display", monitor: "display", lead: "wire",
    axle: "shaft", spindle: "shaft", driveshaft: "shaft", ball_bearing: "bearing",
    crankshaft: "crank", crank_shaft: "crank", camshaft: "cam", cam_shaft: "cam", spark_plug: "sparkplug", glow_plug: "sparkplug",
    poppet: "valve", poppet_valve: "valve", intake_valve: "valve", exhaust_valve: "valve",
    fan: "rotor", propeller: "rotor", turbine: "rotor", compressor: "rotor", impeller: "rotor", blades: "rotor", bladed_disc: "rotor", lift_fan: "rotor", prop: "rotor",
    casing: "shell", housing: "shell", duct: "shell", nacelle: "shell", cowl: "shell", barrel: "shell", liner: "shell", bell: "shell", intake: "shell", exhaust: "shell",
    tire: "wheel", tyre: "wheel",
    hull: "loft", body: "loft", pod: "loft", canopy: "loft", nose: "loft", airframe: "fuselage", aircraft_body: "fuselage", missile: "fuselage", rocket_body: "fuselage",
    exhaust_nozzle: "nozzle", jet_nozzle: "nozzle", swivel_nozzle: "nozzle", vectoring_nozzle: "nozzle", thrust_vector: "nozzle",
    heart_shell: "organ", stomach: "organ", kidney: "organ", liver: "organ", bladder: "organ", lung: "organ", uterus: "organ", spleen: "organ", organ_shell: "organ",
    vessel_tree: "vessel", artery_tree: "vessel", bronchial_tree: "vessel", aortic_arch: "vessel",
    tail: "wing", fin: "wing", stabilizer: "wing", stabiliser: "wing", canard: "wing", tailplane: "wing", winglet: "wing", airfoil: "wing", rudder: "wing",
    organ: "blob", metaball: "blob", metaballs: "blob", chamber: "blob", tissue: "blob", lobe: "blob", cloud: "blob", rock: "blob", mass: "blob", cell: "blob", soma: "blob", muscle: "blob",
    artery: "vessel", vein: "vessel", bronchus: "vessel", intestine: "vessel", nerve: "vessel", hose: "vessel", pipe: "vessel", aorta: "vessel", capillary: "vessel", trachea: "vessel", axon: "vessel", root: "vessel",
    heart_valve: "valve", leaflets: "valve",
    bilayer: "membrane", lipid_bilayer: "membrane", cell_membrane: "membrane",
    mitochondrion: "organelle", mitochondria: "organelle", nucleus: "organelle", golgi: "organelle", er: "organelle", ribosomes: "organelle", vesicle: "organelle", chloroplast: "organelle", lysosome: "organelle", centriole: "organelle", vacuole: "organelle",
    girder: "beam", i_beam: "beam", ibeam: "beam", joist: "beam", bridge_truss: "truss", catenary: "cable", rope: "cable",
    node: "block", card: "block", token: "block", tile: "block", layer: "block", stage: "block", box_text: "block",
    words: "tokens", sequence: "tokens", layers: "stack", layer_stack: "stack",
    matrix: "tensor", embedding: "tensor", vector_block: "tensor", heatmap: "tensor", grid_cubes: "tensor", array: "tensor", vector3d: "tensor",
    bar_chart: "bars", histogram: "bars", distribution: "bars", probabilities: "bars",
    neural_net: "network", neural_network: "network", mlp: "network", graph_layers: "network",
    edge: "link", connection: "link", arrow_link: "link",
    particles: "flow", stream: "flow", airflow: "flow", bloodflow: "flow", current: "flow", signal: "flow",
  };

  // When the alias itself says which variety is meant.
  const ALIAS_HINTS = {
    usb: { kind: "usb_a" }, hdmi: { kind: "hdmi" }, ethernet: { kind: "rj45" }, rj45: { kind: "rj45" }, soc: { lid: true }, cpu: { lid: true }, processor: { lid: true },
    electrolytic: { kind: "electrolytic" }, diode: { kind: "diode" }, casing: {}, nozzle: {}, belt: { loop: true, ends: "none", color: "#2a2c30" }, canopy: { material: "glass" },
    mitochondrion: { kind: "mitochondrion" }, mitochondria: { kind: "mitochondrion" }, nucleus: { kind: "nucleus" }, golgi: { kind: "golgi" }, er: { kind: "er" }, ribosomes: { kind: "ribosomes" }, vesicle: { kind: "vesicle" }, chloroplast: { kind: "chloroplast" }, lysosome: { kind: "lysosome" }, centriole: { kind: "centriole" }, vacuole: { kind: "vacuole" },
    fin: { dihedral: 90, mirror: false }, rudder: { dihedral: 90, mirror: false }, i_beam: { profile: "I" }, ibeam: { profile: "I" }, artery: { color: "#c8423f" }, aorta: { color: "#c8423f" }, vein: { color: "#4b6fb3" },
    pipe: { wall: "auto" }, hose: {}, lift_fan: {}, missile: { canopy: false, intakes: 0, chine: 0, flat: 0 }, rocket_body: { canopy: false, intakes: 0, chine: 0, flat: 0 }, propeller: { blades: 3 }, prop: { blades: 3 },
    poppet: { kind: "poppet" }, poppet_valve: { kind: "poppet" }, intake_valve: { kind: "poppet" }, exhaust_valve: { kind: "poppet" },
  };

  // Other spellings of a field (the first one present wins).
  const FIELD_ALIASES = {
    size: ["dimensions", "dims"], radius: ["r"], thickness: ["thick", "wall_thickness"], height: ["h"], length: ["len"], count: ["n", "number"],
    path: ["points", "route"], texts: ["tokens", "words", "labels_text"], layers: ["sizes", "nodes"], values: ["data", "probs", "probabilities"],
    profile: ["outline_profile"], stations: ["sections"], balls: ["spheres"], sticks: ["capsules", "tubes"], holes: ["cavities", "chambers"], blades: ["blade_count"], kind: ["variant"],
    wall: ["hollow"], from: ["start_at", "source"], to: ["end_at", "target"], text: ["marking", "title_text"], pins: ["pin_count", "contacts"],
    outer: ["radius", "r", "outer_radius"], inner: ["bore", "hole", "inner_radius"], face: ["facing", "opening"], across: ["width_axis"], radii: ["radiuses"], leaflets: ["cusps", "flaps"],
  };

  const parsed = {};
  for (const [name, text] of Object.entries(KITS)) parsed[name] = text.split(/\s+/).filter(Boolean).map((item) => { const [key, type] = item.split(":"); return { key, type }; });

  const names = Object.keys(KITS);
  const ENGINE_KITS = ["link", "flow"];
  // Kits that turn about an axis: a model-wide "axis" sets their default.
  const AXIAL = names.filter((name) => parsed[name].some((field) => field.key === "axis"));

  return { KITS: parsed, names, ALIASES, ALIAS_HINTS, FIELD_ALIASES, ENGINE_KITS, AXIAL, isKit: (shape) => Object.prototype.hasOwnProperty.call(parsed, shape) };
});
