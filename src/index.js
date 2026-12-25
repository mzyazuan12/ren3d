// The one script a page needs:
//   <script src="src/index.js"></script>
//   const figure = await Ren3D.create(element, spec);
// It loads three.js r128 and the engine's files from its own folder, in order.
(function initLoader(global) {
  "use strict";
  const BASE = new URL(".", document.currentScript.src).href;
  const FIRST = ["vendor/three/three.min.js"];
  const TOGETHER = ["vendor/three/OrbitControls.js", "vendor/three/RoomEnvironment.js", "vendor/three/RoundedBoxGeometry.js", "ren3d/expr.js", "ren3d/kit-schema.js", "ren3d/assembly.js", "ren3d/solid-spec.js", "ren3d/ink.js", "ren3d/shots.js", "ren3d/flags.js", "ren3d/pacer.js", "ren3d/studio.js"];
  const LAST = ["ren3d/solid.js", "ren3d/solid-view.js", "ren3d/geo.js", "ren3d/kits.js", "model3d-spec.js", "ren-3d.js"];
  const LOADERS = { stl: "vendor/three/STLLoader.js", glb: "vendor/three/GLTFLoader.js", obj: "vendor/three/OBJLoader.js" };

  const scripts = new Map();
  function script(file) {
    if (!scripts.has(file)) {
      scripts.set(file, new Promise((resolve, reject) => {
        const tag = document.createElement("script");
        tag.src = BASE + file;
        tag.onload = resolve;
        tag.onerror = () => reject(new Error(`Ren3D could not load ${tag.src}`));
        document.head.append(tag);
      }));
    }
    return scripts.get(file);
  }

  let ready = null;
  function load() {
    ready ||= (async () => {
      if (!global.THREE) for (const file of FIRST) await script(file);
      await Promise.all(TOGETHER.map(script));
      for (const file of LAST) await script(file);
    })();
    return ready;
  }

  // Checks a spec without drawing it: { spec, errors, warnings, repairs, needs }.
  async function check(spec) {
    await load();
    return global.RenModelSpec.normalizeModelSpec(spec);
  }

  // Draws a spec inside element and resolves to the figure's handle.
  // options.assets: { <asset id>: ArrayBuffer } for specs that use STL, GLB or OBJ files.
  async function create(element, spec, options = {}) {
    const checked = await check(spec);
    if (!checked.spec || checked.errors.length) throw new Error(`Ren3D: ${checked.errors.join(" ") || "the spec is empty"}`);
    const formats = new Set((checked.spec.assets || []).map((asset) => asset.format).filter((format) => LOADERS[format]));
    await Promise.all([...formats].map((format) => script(LOADERS[format])));
    if (getComputedStyle(element).position === "static") element.style.position = "relative";
    const figure = global.RenThreeD.create(element, checked.spec, { width: element.clientWidth, height: element.clientHeight, onError: (message) => console.error(`Ren3D: ${message}`), ...options });
    const watch = new ResizeObserver(() => figure.resize(element.clientWidth, element.clientHeight));
    watch.observe(element);
    const destroy = figure.destroy;
    figure.destroy = () => { watch.disconnect(); destroy(); };
    await figure.ready;
    return figure;
  }

  global.Ren3D = { load, check, create };
})(window);
