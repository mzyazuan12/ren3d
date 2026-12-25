// Studio light for ren-3d figures: a procedurally built white studio with
// four softboxes (a warm overhead key, a tall side strip, a top box and a
// cool back box) baked once into a prefiltered environment; it turns with
// the camera, so reflections and highlights stay where the viewer expects
// them as the figure or the view turns. Also: colour words mapped to the
// tones of real materials (painted steel, rubber, brass, timber) for objects.
(function attachStudio(global) {
  "use strict";

  // Real-world tones for colour words on physical objects (the UI palette
  // stays for concept scenes). Glow and data colours keep their vivid ink.
  const REAL_TONES = {
    red: "#a8322b", crimson: "#8f2228", maroon: "#6b2023", orange: "#d2732c", amber: "#d9962b", yellow: "#dcae2f", gold: "#c9a24a",
    green: "#3f7d4c", lime: "#7fae45", olive: "#6b6b3a", teal: "#2f7f86", cyan: "#3aa2b4", blue: "#3b67ad", navy: "#1f2d4b", indigo: "#38427e",
    purple: "#6c4a93", violet: "#7a5aa8", magenta: "#a8457f", pink: "#d77f9f", brown: "#6e4a30", tan: "#c4a074", beige: "#d8c9a8", buff: "#c99a5c",
    cream: "#ece3cc", ivory: "#eeeadc", white: "#ecebe6", black: "#232427", dark: "#2f3034", gray: "#8a8d93", grey: "#8a8d93", light: "#cfd1d4",
    silver: "#c2c6cb", steel: "#9aa1aa", iron: "#5f6166", aluminium: "#c4c9ce", aluminum: "#c4c9ce", chrome: "#dfe2e6", brass: "#b8994a", bronze: "#9c6b35",
    copper: "#b3693b", wood: "#9b6a3f", teak: "#a3713f", oak: "#b48a57", timber: "#9b6a3f", rubber: "#26272a", plastic: "#e8e8e6", concrete: "#9c9a95",
    stone: "#8b8780", rust: "#8a4b2a", sea: "#2f5f7a", water: "#3d7fa6", sky: "#8fbfe3", glass: "#cfe6f2", paper: "#efebe2", pcb: "#2f7a49",
  };

  function realTone(word) {
    if (word == null) return null;
    const key = String(word).trim().toLowerCase().replace(/[\s_-]+/g, "");
    return REAL_TONES[key] || null;
  }

  // The studio as a small scene: a room darker below than above and four
  // softboxes, in the viewer's frame (the viewer looks along -z from +z).
  function studioScene(THREE) {
    const scene = new THREE.Scene();
    const room = new THREE.BoxGeometry(1, 1, 1, 1, 8, 1);
    const colors = [];
    const pos = room.getAttribute("position");
    for (let i = 0; i < pos.count; i += 1) {
      const y = pos.getY(i) + 0.5;
      // Floor 0.16 → walls 0.42 → ceiling 0.72: a darker room gives metal bands to read by.
      const v = y < 0.2 ? 0.16 + y * 0.9 : 0.34 + (y - 0.2) * 0.48;
      colors.push(v, v, v * 1.02);
    }
    room.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    const roomMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true, toneMapped: false });
    const roomMesh = new THREE.Mesh(room, roomMat);
    roomMesh.scale.set(30, 22, 30);
    roomMesh.position.y = 6;
    scene.add(roomMesh);
    const panel = new THREE.PlaneGeometry(1, 1);
    const box = (color, intensity, at, size, look) => {
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide, toneMapped: false });
      const mesh = new THREE.Mesh(panel, mat);
      mesh.position.set(...at);
      mesh.scale.set(size[0], size[1], 1);
      mesh.lookAt(...(look || [0, 0, 0]));
      scene.add(mesh);
    };
    box("#fff3e2", 9, [-2.6, 10.5, 4.2], [7.5, 5.5]);   // warm overhead key, front left
    box("#ffffff", 5.5, [-11, 3.2, 1.5], [2.2, 9]);    // tall side strip, left
    box("#ffffff", 3.2, [3.5, 11, -3], [5, 3.5]);       // top box, back right
    box("#dfe9ff", 4.2, [8, 4, -9], [6, 4]);           // cool back box (rim)
    box("#ffffff", 1.4, [10.5, 2.5, 6], [3, 6]);        // soft fill, right
    return { scene, dispose: () => { room.dispose(); panel.dispose(); scene.traverse((o) => o.material?.dispose?.()); } };
  }

  const baked = new WeakMap();
  // One prefiltered environment per renderer (shared by every figure in it).
  function environment(THREE, renderer) {
    if (baked.has(renderer)) return baked.get(renderer);
    let result = null;
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const studio = studioScene(THREE);
      const target = pmrem.fromScene(studio.scene, 0.035);
      studio.dispose();
      pmrem.dispose();
      result = target;
    } catch { result = null; }
    baked.set(renderer, result);
    return result;
  }

  // Environment lookups turned by a shared matrix (the studio follows the
  // camera's turn): materials opt in with the REN_ENV_ROT define.
  let patched = false;
  function patchEnvRotation(THREE) {
    if (patched) return true;
    const chunk = THREE.ShaderChunk?.envmap_physical_pars_fragment;
    if (typeof chunk !== "string") return false;
    const a = "vec3 worldNormal = inverseTransformDirection( geometry.normal, viewMatrix );";
    const b = "reflectVec = inverseTransformDirection( reflectVec, viewMatrix );";
    if (!chunk.includes(a) || !chunk.includes(b)) return false;
    THREE.ShaderChunk.envmap_physical_pars_fragment = `#ifdef REN_ENV_ROT\nuniform mat3 renEnvRot;\n#endif\n${chunk
      .replace(a, `${a}\n#ifdef REN_ENV_ROT\nworldNormal = renEnvRot * worldNormal;\n#endif`)
      .replace(b, `${b}\n#ifdef REN_ENV_ROT\nreflectVec = renEnvRot * reflectVec;\n#endif`)}`;
    patched = true;
    return true;
  }

  // Glass: clear in the middle, mirror-like and more opaque at the edges.
  const GLASS_EDGE = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "gl_FragColor = vec4( outgoingLight, diffuseColor.a );",
      "float renFresnel = pow( 1.0 - clamp( abs( dot( normalize( vViewPosition ), normal ) ), 0.0, 1.0 ), 3.0 );\n" +
      "diffuseColor.a = clamp( diffuseColor.a + renFresnel * 0.62, 0.0, 0.92 );\n" +
      "outgoingLight += vec3( 0.55 ) * renFresnel;\n" +
      "gl_FragColor = vec4( outgoingLight, diffuseColor.a );",
    );
  };

  // Contact shadow: the figure seen from under the floor by a small
  // orthographic camera, darker where parts are nearer the ground, blurred
  // twice and laid on the floor. Soft, short and darkest where parts touch
  // down (no shadow map, no long hard shadow). 256² a frame at most.
  const BLUR_VERTEX = "varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
  const BLUR_FRAGMENT = `
uniform sampler2D tMap;
uniform vec2 step;
varying vec2 vUv;
void main() {
  vec4 sum = texture2D(tMap, vUv) * 0.2270270270;
  sum += texture2D(tMap, vUv + step * 1.3846153846) * 0.3162162162;
  sum += texture2D(tMap, vUv - step * 1.3846153846) * 0.3162162162;
  sum += texture2D(tMap, vUv + step * 3.2307692308) * 0.0702702703;
  sum += texture2D(tMap, vUv - step * 3.2307692308) * 0.0702702703;
  gl_FragColor = sum;
}`;
  function createContactShadow(THREE, renderer, { size = 256, darkness = 1.15, opacity = 0.62, blur = 3 } = {}) {
    const opts = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, depthBuffer: true, generateMipmaps: false };
    const target = new THREE.WebGLRenderTarget(size, size, opts);
    const spare = new THREE.WebGLRenderTarget(size, size, { ...opts, depthBuffer: false });
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    camera.rotation.x = Math.PI / 2; // looking up from the floor
    // One depth material per clipping set: a cut part's shadow is cut too.
    // Two shadows in one: the whole figure, however high it stands, lays one
    // soft even footprint; what comes near the floor darkens it there. (With
    // the near parts alone a figure on a few low points stood on loose smudges.)
    const darknessUniform = { value: darkness }; const nearUniform = { value: 1 };
    const shadeDepth = (shader) => {
      shader.uniforms.darkness = darknessUniform; shader.uniforms.nearShare = nearUniform;
      shader.fragmentShader = `uniform float darkness;\nuniform float nearShare;\n${shader.fragmentShader.replace("gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );", "gl_FragColor = vec4( vec3( 0.0 ), max( 1.0 - fragCoordZ / nearShare, 0.36 - 0.26 * fragCoordZ ) * darkness );")}`;
    };
    const depthMats = new Map();
    function depthFor(source) {
      const planes = source?.clippingPlanes?.length ? source.clippingPlanes : null;
      const key = planes || "none";
      let mat = depthMats.get(key);
      if (!mat) {
        mat = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
        mat.onBeforeCompile = shadeDepth;
        mat.customProgramCacheKey = () => "ren-contact-depth-3";
        // (the nearest part over each spot of the floor darkens it, not every layer above it)
        mat.clippingPlanes = planes;
        depthMats.set(key, mat);
      }
      return mat;
    }
    const blurMat = new THREE.ShaderMaterial({ vertexShader: BLUR_VERTEX, fragmentShader: BLUR_FRAGMENT, uniforms: { tMap: { value: null }, step: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false });
    const quadGeo = new THREE.BufferGeometry();
    quadGeo.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    quadGeo.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    const quad = new THREE.Mesh(quadGeo, blurMat);
    quad.frustumCulled = false;
    const quadScene = new THREE.Scene();
    quadScene.add(quad);
    const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: target.texture, transparent: true, opacity, depthWrite: false, toneMapped: false }));
    plane.rotation.x = -Math.PI / 2;
    plane.scale.y = -1; // seen from below: flip back
    plane.renderOrder = -1;
    plane.userData.noFit = true;
    plane.userData.noInk = true;
    plane.raycast = () => {};
    // It fades out where the picture ends: cut off there, it showed as a hard line.
    const canvasSize = { value: new THREE.Vector2(1, 1) };
    plane.material.onBeforeCompile = (shader) => {
      shader.uniforms.canvasSize = canvasSize;
      shader.fragmentShader = `uniform vec2 canvasSize;\n${shader.fragmentShader.replace("#include <dithering_fragment>", "#include <dithering_fragment>\n  vec2 rim = min( gl_FragCoord.xy, canvasSize - gl_FragCoord.xy );\n  float fade = 0.085 * min( canvasSize.x, canvasSize.y );\n  gl_FragColor.a *= smoothstep( 0.0, fade, rim.x ) * smoothstep( 0.0, fade, rim.y );")}`;
    };
    plane.material.customProgramCacheKey = () => "ren-contact-floor";
    plane.onBeforeRender = () => { renderer.getDrawingBufferSize(canvasSize.value); };
    function blurPass(amount) {
      blurMat.uniforms.tMap.value = target.texture;
      blurMat.uniforms.step.value.set(amount / size, 0);
      renderer.setRenderTarget(spare);
      renderer.render(quadScene, quadCamera);
      blurMat.uniforms.tMap.value = spare.texture;
      blurMat.uniforms.step.value.set(0, amount / size);
      renderer.setRenderTarget(target);
      renderer.render(quadScene, quadCamera);
    }
    // box: the figure's world box; hide: objects to leave out (helpers).
    function update(scene, box, hide = []) {
      if (box.isEmpty()) { plane.visible = false; return; }
      const sx = box.max.x - box.min.x; const sz = box.max.z - box.min.z; const sy = box.max.y - box.min.y;
      const span = Math.max(sx, sz) * 1.25 + sy * 0.35;
      const cx = (box.min.x + box.max.x) / 2; const cz = (box.min.z + box.max.z) / 2;
      const floor = box.min.y - sy * 0.002;
      plane.position.set(cx, floor, cz);
      plane.scale.set(span, -span, 1);
      camera.left = -span / 2; camera.right = span / 2; camera.top = span / 2; camera.bottom = -span / 2;
      camera.near = 0;
      camera.far = Math.max(1e-3, sy * 1.01);
      // Parts up to a third of the figure's height above the floor darken it most.
      nearUniform.value = Math.min(1, Math.max(1e-3, Math.min(sy, Math.max(sx, sz)) * 0.55 + sy * 0.1) / camera.far);
      camera.position.set(cx, floor, cz);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      const was = [];
      for (const object of [plane, ...hide]) if (object) { was.push([object, object.visible]); object.visible = false; }
      const swapped = [];
      scene.traverseVisible((object) => {
        if (object === scene) return;
        const mat = Array.isArray(object.material) ? object.material[0] : object.material;
        const solid = object.isMesh && mat && !mat.wireframe && !object.userData.isCap && !object.userData.noFit && !(mat.transparent && (mat.opacity ?? 1) < 0.5) && !mat.isShadowMaterial;
        if (solid) { swapped.push([object, object.material]); object.material = depthFor(mat); }
        else if (object.isMesh || object.isLine || object.isPoints || object.isSprite) { was.push([object, object.visible]); object.visible = false; }
      });
      const background = scene.background;
      const autoShadow = renderer.shadowMap.autoUpdate;
      const clearAlpha = renderer.getClearAlpha();
      const clearColor = renderer.getClearColor(new THREE.Color());
      scene.background = null;
      renderer.shadowMap.autoUpdate = false;
      renderer.setClearColor(0x000000, 0);
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, camera);
      for (const [object, material] of swapped) object.material = material;
      blurPass(blur * 0.5);
      blurPass(blur);
      blurPass(blur * 1.5);
      renderer.setRenderTarget(null);
      renderer.setClearColor(clearColor, clearAlpha);
      renderer.shadowMap.autoUpdate = autoShadow;
      scene.background = background;
      for (const [object, visible] of was) object.visible = visible;
      plane.visible = true;
    }
    function dispose() { target.dispose(); spare.dispose(); for (const mat of depthMats.values()) mat.dispose(); blurMat.dispose(); quadGeo.dispose(); plane.geometry.dispose(); plane.material.dispose(); }
    return { plane, update, dispose };
  }

  const api = { REAL_TONES, realTone, studioScene, environment, patchEnvRotation, GLASS_EDGE, createContactShadow };
  global.RenStudio = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
