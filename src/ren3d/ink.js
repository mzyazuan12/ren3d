// Ink outline, part seams and contact darkening for ren-3d figures.
//
// After the lit frame is drawn, every solid mesh is drawn once more into an
// id buffer (a flat colour per mesh, the cut face of a cut part getting its
// own id) with its depth. One full-screen pass then finds, for each pixel,
// the nearest place within a small ring where the id changes:
//   - an id against the background is the silhouette: inked in the pen colour;
//   - an id against another id is a seam: the colour underneath is darkened;
//   - the same id with a jump in depth (a rail in front of its own deck) is a
//     fold: drawn like a seam.
// The same pass reads the depth ring for a cheap contact darkening where
// parts meet (crevices, the inside of a cut). Nothing runs unless a frame is
// rendered (the engine renders on demand).
//
// Close camera shots (shots.js) use the same pass twice more: what the shot is
// not about fades back a little toward the page (frame.keep, frame.veil), and
// a figure that runs out of the picture ends in a soft edge instead of a hard
// cut (frame.soft). scout() tries camera angles out in a tiny picture: how much
// of the parts a shot is about can be seen from each.
(function attachInk(global) {
  "use strict";

  // Ring of sample offsets in pen units (scaled to device pixels at run time),
  // sorted by distance: 8 directions at 3 radii plus the 4 axis neighbours,
  // so thin details one device pixel wide still find their edge.
  function ringOffsets() {
    const out = [];
    for (const r of [1, 2, 3]) {
      for (let k = 0; k < 8; k += 1) {
        const a = (k / 8) * Math.PI * 2;
        out.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
    }
    return out.sort((p, q) => Math.hypot(...p) - Math.hypot(...q));
  }

  const VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

  function fragmentShader(ring) {
    const taps = ring.map(([x, y]) => `  sampleAt(vec2(${x.toFixed(4)}, ${y.toFixed(4)}), ${Math.hypot(x, y).toFixed(4)}, c, zc, dSil, dSeam);`).join("\n");
    return `
precision highp float;
uniform sampler2D tId;
uniform sampler2D tDepth;
uniform vec2 texel;
uniform float scale;
uniform float halfW;
uniform float seamW;
uniform float seamA;
uniform float inkA;
uniform vec3 ink;
uniform float cameraNear;
uniform float cameraFar;
uniform float ortho;
uniform float foldRel;
uniform float aoRange;
uniform float aoRadius;
uniform float aoStrength;
uniform float wideRadius;
uniform float wideRange;
uniform float wideStrength;
uniform float veil;
uniform vec3 page;
varying vec2 vUv;

float idAt(vec2 uv) {
  vec4 c = texture2D(tId, uv);
  return dot(floor(c.rgb * 255.0 + 0.5), vec3(65536.0, 256.0, 1.0));
}
float linearDepth(vec2 uv) {
  float d = texture2D(tDepth, uv).x;
  if (ortho > 0.5) return cameraNear + d * (cameraFar - cameraNear);
  float z = d * 2.0 - 1.0;
  return (2.0 * cameraNear * cameraFar) / (cameraFar + cameraNear - z * (cameraFar - cameraNear));
}
void sampleAt(vec2 o, float dist, float c, float zc, inout float dSil, inout float dSeam) {
  vec2 uv = vUv + o * scale * texel;
  float s = idAt(uv);
  float d = dist * scale;
  if (s != c) {
    if (s < 0.5 || c < 0.5 || s >= 8388608.0 || c >= 8388608.0) dSil = min(dSil, d);
    else dSeam = min(dSeam, d);
  } else if (c > 0.5 && d < 2.6 * scale) {
    // A fold of one mesh over itself: drawn on the nearer side only.
    float zs = linearDepth(uv);
    if (zs - zc > foldRel * zc) dSeam = min(dSeam, d + 0.5 * scale);
  }
}
void main() {
  float c = idAt(vUv);
  float zc = c > 0.5 ? linearDepth(vUv) : 0.0;
  float dSil = 1e4;
  float dSeam = 1e4;
${taps}
  float sil = inkA * (1.0 - smoothstep(halfW * scale - 0.5, halfW * scale + 0.75, dSil));
  float seam = seamA * (1.0 - smoothstep(seamW * scale - 0.5, seamW * scale + 0.75, dSeam));
  float ao = 0.0;
  if (c > 0.5 && aoStrength > 0.0) {
    // Twelve depth taps on two fixed rings (no per-pixel turn, so no grain):
    // nearer neighbours within range darken this pixel (a crevice, a joint,
    // the inside of a cut).
    float occ = 0.0;
    for (int k = 0; k < 12; k++) {
      float a = float(k) * 0.5236 + (k >= 6 ? 0.2618 : 0.0);
      float r = aoRadius * scale * (k >= 6 ? 0.5 : 1.0);
      vec2 uv = vUv + vec2(cos(a), sin(a)) * r * texel;
      float zs = linearDepth(uv);
      float dz = zc - zs;
      if (dz > 0.0 && idAt(uv) > 0.5) occ += clamp(dz / aoRange, 0.0, 1.0) * (1.0 - smoothstep(aoRange * 2.0, aoRange * 5.0, dz));
    }
    ao = aoStrength * clamp(occ / 12.0, 0.0, 1.0);
    // And a wide, soft one (a fifth of the figure): the far side of a room, the
    // floor of a chamber, a shaft behind its wheel sink back. Depth is measured
    // from this spot's own plane, so a face seen at a slant does not shade
    // itself, and a cut face (one flat section) is left clean.
    if (c < 8388608.0) {
      vec2 o = texel * scale;
      float e = linearDepth(vUv + vec2(o.x, 0.0)) - zc; float w0 = zc - linearDepth(vUv - vec2(o.x, 0.0));
      float n = linearDepth(vUv + vec2(0.0, o.y)) - zc; float s0 = zc - linearDepth(vUv - vec2(0.0, o.y));
      vec2 lean = vec2(abs(e) < abs(w0) ? e : w0, abs(n) < abs(s0) ? n : s0);
      float steep = wideRange / wideRadius * 2.5;
      lean = clamp(lean, -steep, steep);
      float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
      float far = 0.0; float all = 0.0;
      for (int k = 0; k < 28; k++) {
        float t = (float(k) + 0.5) / 28.0;
        float a = float(k) * 2.39996 + turn;
        vec2 at = vec2(cos(a), sin(a)) * wideRadius * sqrt(t);
        vec2 uv = vUv + at * scale * texel;
        float w = 1.0 - 0.6 * t;
        all += w;
        if (idAt(uv) < 0.5) continue;
        float dz = zc + dot(lean, at) - linearDepth(uv);
        far += w * smoothstep(0.08, 0.8, dz / wideRange) * (1.0 - smoothstep(3.0, 7.0, dz / wideRange));
      }
      float shade = clamp(far / all * 1.35, 0.0, 1.0);
      ao = 1.0 - (1.0 - ao) * (1.0 - wideStrength * shade);
    }
  }
  float dark = 1.0 - (1.0 - ao) * (1.0 - seam);
  float a = sil + dark * (1.0 - sil);
  vec3 col = ink * sil;
  if (veil > 0.0 && c > 0.5) {
    // What the shot is not about, faded back toward the page over the pen too
    // (its outline stays, lighter): the subject itself is never touched.
    float back = veil * (1.0 - texture2D(tId, vUv).a);
    col = col * (1.0 - back) + page * back;
    a = 1.0 - (1.0 - a) * (1.0 - back);
  }
  if (a < 0.003) discard;
  gl_FragColor = vec4(col / max(a, 1e-4), a);
}`;
  }

  const ID_VERTEX = `
#include <common>
#include <clipping_planes_pars_vertex>
void main() {
  #include <begin_vertex>
  #include <project_vertex>
  #include <clipping_planes_vertex>
}`;
  const ID_FRAGMENT = `
uniform vec3 idColor;
uniform float idKeep;
#include <clipping_planes_pars_fragment>
void main() {
  #include <clipping_planes_fragment>
  gl_FragColor = vec4(idColor, idKeep);
}`;

  // A plain part's cut face (its back walls): a flat one wins over a face of
  // another part lying right on it, as in the drawing (ren-3d.js capMaterial).
  const LIFT_VERTEX = ID_VERTEX.replace("void main() {", "varying vec3 vCapNormal;\nvoid main() {\n  vCapNormal = normal;");
  const LIFT_FRAGMENT = ID_FRAGMENT.replace("void main() {", "varying vec3 vCapNormal;\nvoid main() {").replace("gl_FragColor", "vec3 turn = fwidth(vCapNormal);\n  gl_FragDepth = gl_FragCoord.z - (turn.x + turn.y + turn.z < 1e-4 ? 1.5e-5 : 0.0);\n  gl_FragColor");

  // A solid's cut face lies on its plane, though back faces stand in for it
  // (ren-3d.js capMaterial): its depth is the plane's, so the shading in the
  // corners behind it does not show through.
  const CAP_FRAGMENT = `
uniform vec3 idColor;
uniform float idKeep;
uniform vec4 capPlane;
uniform vec3 renEye;
uniform mat4 projectionMatrix;
uniform sampler2D fleshMap;
uniform vec3 fleshO;
uniform vec3 fleshU;
uniform vec3 fleshV;
uniform mat4 fleshInv;
uniform float fleshExact;
#include <clipping_planes_pars_fragment>
void main() {
  #include <clipping_planes_fragment>
  gl_FragColor = vec4(idColor, idKeep);
  #if NUM_CLIPPING_PLANES > 0
  mat3 rv = mat3(viewMatrix);
  vec3 rayDir = normalize(transpose(rv) * (-vClipPosition - viewMatrix[3].xyz) - renEye);
  float denom = dot(capPlane.xyz, rayDir);
  if (fleshExact > 0.5 && abs(denom) > 1e-4) {
    vec3 onPlane = renEye - rayDir * ((dot(capPlane.xyz, renEye) + capPlane.w) / denom);
    vec3 fp = (fleshInv * vec4(onPlane, 1.0)).xyz - fleshO;
    vec2 uv = vec2(dot(fp, fleshU), dot(fp, fleshV));
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0 || texture2D(fleshMap, uv).a < 0.5) discard;
    vec4 c = projectionMatrix * viewMatrix * vec4(onPlane, 1.0);
    gl_FragDepth = clamp(c.z / c.w * 0.5 + 0.5, 0.0, 1.0);
  } else gl_FragDepth = gl_FragCoord.z;
  #endif
}`;

  // The figure's soft edge where it runs out of the picture: everything drawn
  // so far (premultiplied) is multiplied down toward those sides.
  const SOFT_FRAGMENT = `
uniform vec4 soft;
varying vec2 vUv;
float edge(float d, float w) { if (w <= 0.0) return 1.0; float t = clamp(d / w, 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
void main() {
  gl_FragColor = vec4(0.0, 0.0, 0.0, edge(vUv.x, soft.x) * edge(1.0 - vUv.y, soft.y) * edge(1.0 - vUv.x, soft.z) * edge(vUv.y, soft.w));
}`;

  function create(THREE, renderer, options = {}) {
    const ring = ringOffsets();
    const pen = {
      ink: new THREE.Color(options.ink || "#1d1f23"),
      halfWidth: options.halfWidth ?? 1.3,
      seamWidth: options.seamWidth ?? 0.75,
      seamStrength: options.seamStrength ?? 0.5,
      inkStrength: options.inkStrength ?? 0.97,
      ao: options.ao ?? 0.34,
      aoRadius: options.aoRadius ?? 9,
    };
    let target = null;
    let size = [0, 0];
    const ids = new WeakMap(); // mesh → { id, mats: {side → material} }
    let nextId = 1;
    const shared = new Map(); // inkKey → id
    const disposables = new Set();
    const composite = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: fragmentShader(ring),
      uniforms: {
        tId: { value: null }, tDepth: { value: null }, texel: { value: new THREE.Vector2(1, 1) }, scale: { value: 1 },
        halfW: { value: pen.halfWidth }, seamW: { value: pen.seamWidth }, seamA: { value: pen.seamStrength }, inkA: { value: pen.inkStrength },
        ink: { value: pen.ink }, cameraNear: { value: 0.1 }, cameraFar: { value: 100 }, ortho: { value: 0 }, foldRel: { value: 0.06 },
        aoRange: { value: 0.05 }, aoRadius: { value: pen.aoRadius }, aoStrength: { value: pen.ao }, wideRadius: { value: 40 }, wideRange: { value: 0.2 }, wideStrength: { value: options.wide ?? 0.46 },
        veil: { value: 0 }, page: { value: new THREE.Color("#ffffff") },
      },
      depthTest: false,
      depthWrite: false,
      transparent: true,
    });
    const triangle = new THREE.BufferGeometry();
    triangle.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    triangle.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    const quad = new THREE.Mesh(triangle, composite);
    quad.frustumCulled = false;
    const quadScene = new THREE.Scene();
    quadScene.add(quad);
    const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    let softPen = null;
    function softEdge(sides) {
      if (!softPen) {
        const mat = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: SOFT_FRAGMENT, uniforms: { soft: { value: new THREE.Vector4() } }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor });
        mat.toneMapped = false;
        const mesh = new THREE.Mesh(triangle, mat); mesh.frustumCulled = false;
        softPen = { mat, scene: new THREE.Scene() }; softPen.scene.add(mesh);
        disposables.add(mat);
      }
      softPen.mat.uniforms.soft.value.set(...sides);
      const autoClear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.render(softPen.scene, quadCamera);
      renderer.autoClear = autoClear;
    }
    const drawingSize = new THREE.Vector2();

    function ensureTarget() {
      renderer.getDrawingBufferSize(drawingSize);
      const w = Math.max(1, Math.round(drawingSize.x));
      const h = Math.max(1, Math.round(drawingSize.y));
      if (target && size[0] === w && size[1] === h) return target;
      target?.depthTexture?.dispose?.();
      target?.dispose?.();
      target = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, format: THREE.RGBAFormat, type: THREE.UnsignedByteType, depthBuffer: true, stencilBuffer: false, generateMipmaps: false });
      target.texture.generateMipmaps = false;
      target.depthTexture = new THREE.DepthTexture(w, h);
      target.depthTexture.type = THREE.UnsignedIntType;
      target.depthTexture.minFilter = THREE.NearestFilter;
      target.depthTexture.magFilter = THREE.NearestFilter;
      size = [w, h];
      composite.uniforms.texel.value.set(1 / w, 1 / h);
      return target;
    }

    // One flat-id material per mesh and face side (clipping follows the
    // mesh's own material, so cut parts and their cut faces line up).
    function idMaterial(mesh, source) {
      let entry = ids.get(mesh);
      if (!entry) {
        // A cut face carries the top bit: the pen draws round it like a silhouette.
        // Pieces of one solid in one colour share an id (inkKey), so no line is drawn between them.
        const key = mesh.userData.inkKey && !mesh.userData.isCap ? mesh.userData.inkKey : null;
        let id = key ? shared.get(key) : 0;
        if (!id) {
          id = nextId | (mesh.userData.isCap || mesh.userData.inkEdge ? 0x800000 : 0);
          nextId = nextId >= 0x7ffffe ? 1 : nextId + 1;
          if (key) shared.set(key, id);
        }
        entry = { id, mats: new Map() };
        ids.set(mesh, entry);
      }
      return flatMaterial(mesh, source, entry.mats, () => new THREE.Color((entry.id >> 16 & 255) / 255, (entry.id >> 8 & 255) / 255, (entry.id & 255) / 255));
    }
    function flatMaterial(mesh, source, mats, colour) {
      const side = source.side ?? THREE.FrontSide;
      let mat = mats.get(side);
      if (!mat) {
        const onPlane = renderer.capabilities?.isWebGL2 ? mesh.userData.capUniforms : null;
        const lift = Boolean(source.userData.capLift);
        mat = new THREE.ShaderMaterial({ vertexShader: lift ? LIFT_VERTEX : ID_VERTEX, fragmentShader: onPlane ? CAP_FRAGMENT : lift ? LIFT_FRAGMENT : ID_FRAGMENT, uniforms: { idColor: { value: colour() }, idKeep: { value: 1 }, ...(onPlane || {}) }, side, clipping: true });
        mat.toneMapped = false;
        mats.set(side, mat);
        disposables.add(mat);
      }
      mat.clippingPlanes = source.clippingPlanes || null;
      // A thin part's depth priority carries over, so its ids do not flicker either.
      mat.polygonOffset = Boolean(source.polygonOffset);
      mat.polygonOffsetFactor = source.polygonOffsetFactor || 0;
      mat.polygonOffsetUnits = source.polygonOffsetUnits || 0;
      return mat;
    }

    // Which meshes take part: solids and see-through parts with enough body;
    // helpers (shadows, halos, decals, lines, labels) are hidden for the pass.
    function inkable(object) {
      if (object.userData.noInk) return false;
      if (!object.isMesh) return false;
      if (object.userData.noFit && !object.userData.isCap) return false;
      const mat = Array.isArray(object.material) ? object.material[0] : object.material;
      if (!mat || mat.wireframe || mat.isShadowMaterial || mat.visible === false) return false;
      if (mat.transparent && (mat.opacity ?? 1) < 0.5) return false;
      if (mat.colorWrite === false) return false;
      return true;
    }

    // A mesh drawn into the id pass as background (id 0) with its depth: it
    // hides what is behind it from this pass without being inked itself.
    const occluders = new WeakMap();
    function occluderMaterial(mesh, source) {
      const side = source.side ?? THREE.FrontSide;
      let mats = occluders.get(mesh);
      if (!mats) { mats = new Map(); occluders.set(mesh, mats); }
      let mat = mats.get(side);
      if (!mat) {
        mat = new THREE.ShaderMaterial({ vertexShader: ID_VERTEX, fragmentShader: ID_FRAGMENT, uniforms: { idColor: { value: new THREE.Color(0, 0, 0) }, idKeep: { value: 1 } }, side, clipping: true });
        mat.toneMapped = false;
        mats.set(side, mat);
        disposables.add(mat);
      }
      mat.clippingPlanes = source.clippingPlanes || null;
      return mat;
    }

    const swapped = [];
    const hidden = [];
    // frame.classify(mesh) → "ink" | "occlude" | "hide" picks what a pass
    // inks (e.g. only a figure's ghost parts, faintly, with the solid parts
    // in front of them hiding them); without it, every solid mesh is inked.
    // Marks where a mesh stands as kept, and nothing else.
    const keepers = new WeakMap();
    function keepMaterial(mesh, source) {
      let mat = keepers.get(mesh);
      if (!mat) {
        mat = new THREE.ShaderMaterial({ vertexShader: ID_VERTEX, fragmentShader: ID_FRAGMENT, uniforms: { idColor: { value: new THREE.Color(0, 0, 0) }, idKeep: { value: 1 } }, side: source.side ?? THREE.FrontSide, clipping: true, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor });
        mat.toneMapped = false;
        keepers.set(mesh, mat);
        disposables.add(mat);
      }
      mat.clippingPlanes = source.clippingPlanes || null;
      return mat;
    }

    function render(scene, camera, frame = {}) {
      const rt = ensureTarget();
      const classify = typeof frame.classify === "function" ? frame.classify : null;
      // (how much of a mesh is kept as it is, 0…1, while the rest of the figure fades back)
      const keep = frame.veil > 0 && typeof frame.keep === "function" ? frame.keep : null;
      scene.traverseVisible((object) => {
        if (object === scene) return;
        const kind = classify && object.isMesh ? classify(object) : null;
        if (object.isMesh && (kind === "ink" || (!kind && inkable(object)))) {
          const source = Array.isArray(object.material) ? object.material[0] : object.material;
          swapped.push(object, object.material);
          object.material = idMaterial(object, source);
          object.material.uniforms.idKeep.value = keep ? keep(object) : 1;
        } else if (object.isMesh && kind === "occlude") {
          const source = Array.isArray(object.material) ? object.material[0] : object.material;
          swapped.push(object, object.material);
          object.material = occluderMaterial(object, source);
        } else if (object.isMesh && keep && keep(object) > 0.5) {
          // (dots of a flow, a glass part: not inked, but they stay as they are)
          const source = Array.isArray(object.material) ? object.material[0] : object.material;
          swapped.push(object, object.material);
          object.material = keepMaterial(object, source);
        } else if (object.isMesh || object.isLine || object.isPoints || object.isSprite) {
          hidden.push(object);
          object.visible = false;
        }
      });
      const background = scene.background;
      const autoShadow = renderer.shadowMap.autoUpdate;
      const clearAlpha = renderer.getClearAlpha();
      const clearColor = renderer.getClearColor(new THREE.Color());
      scene.background = null;
      renderer.shadowMap.autoUpdate = false;
      renderer.setClearColor(0x000000, 0);
      renderer.setRenderTarget(rt);
      renderer.clear(true, true, false);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.setClearColor(clearColor, clearAlpha);
      renderer.shadowMap.autoUpdate = autoShadow;
      scene.background = background;
      for (let i = 0; i < swapped.length; i += 2) swapped[i].material = swapped[i + 1];
      for (const object of hidden) object.visible = true;
      swapped.length = 0;
      hidden.length = 0;
      // Composite over the lit frame already on the canvas.
      const u = composite.uniforms;
      u.tId.value = rt.texture;
      u.tDepth.value = rt.depthTexture;
      u.scale.value = Math.max(1, renderer.getPixelRatio());
      u.cameraNear.value = camera.near;
      u.cameraFar.value = camera.far;
      u.ortho.value = camera.isOrthographicCamera ? 1 : 0;
      u.veil.value = keep ? frame.veil : 0;
      if (keep && frame.page) u.page.value.set(frame.page);
      if (Number.isFinite(frame.aoRange) && frame.aoRange > 0) u.aoRange.value = frame.aoRange;
      if (Number.isFinite(frame.wideRange) && frame.wideRange > 0) u.wideRange.value = frame.wideRange;
      if (Number.isFinite(frame.wideRadius) && frame.wideRadius > 0) u.wideRadius.value = frame.wideRadius;
      const autoClear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.render(quadScene, quadCamera);
      renderer.autoClear = autoClear;
      if (frame.soft) softEdge(frame.soft);
    }

    // Camera angles tried out: each camera draws the figure into a small tile
    // of one picture, its subject marked, and once more the subject alone. Read
    // back together: how much of the subject no other part covers (seen), how
    // much of the frame it takes (area) and whether the frame cuts it (edge).
    //   code(mesh) → 2 the subject, 1 in the way, 0 left out
    // A few tiles a turn, read back once the GPU has them: no frame waits for it.
    // staged(draw) sets the scene up for the drawing and puts it back.
    let scoutTarget = null;
    let disposed = false;
    const scoutMats = new WeakMap();
    async function scout(scene, cameras, { code, width = 84, height = 60, onView = null, staged = (draw) => draw(), few = 3 } = {}) {
      const n = cameras.length;
      if (!n || disposed) return [];
      const target = scoutTarget && scoutTarget.width >= width * n ? scoutTarget : new THREE.WebGLRenderTarget(width * n, height * 2, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true, stencilBuffer: false, generateMipmaps: false });
      if (target !== scoutTarget) { scoutTarget?.dispose(); scoutTarget = target; }
      target.scissorTest = true;
      for (let from = 0; from < n; from += few) {
        if (from) await new Promise((resolve) => setTimeout(resolve, 12));
        if (disposed) return [];
        staged(() => drawTiles(target, scene, cameras.slice(from, from + few), from, { code, width, height, onView }));
      }
      const pixels = await readBack(target, height * 2);
      if (!pixels) return [];
      return cameras.map((_, i) => {
        const count = (row) => { let hit = 0; let edge = 0; let any = 0; for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) { const at = ((row * height + y) * target.width + i * width + x) * 4; if (pixels[at + 3]) any += 1; if (pixels[at] < 128) continue; hit += 1; if (!x || !y || x === width - 1 || y === height - 1) edge += 1; } return { hit, edge, any }; };
        const seen = count(0); const whole = count(1);
        return { seen: whole.hit ? Math.min(1, seen.hit / whole.hit) : 0, area: seen.hit / (width * height), edge: whole.edge > 2, body: seen.any / (width * height) };
      });
    }
    // What one view shows of each part: the figure once more, small, each part
    // in a number of its own. → the numbers, row by row from the top.
    //   code(mesh) → 1…254 a part, 255 in the way, 0 left out
    let countTarget = null;
    async function census(scene, camera, { code, width = 144, height = 104, onView = null, staged = (draw) => draw() } = {}) {
      if (disposed) return null;
      if (!countTarget || countTarget.width !== width || countTarget.height !== height) { countTarget?.dispose(); countTarget = new THREE.WebGLRenderTarget(width, height, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true, stencilBuffer: false, generateMipmaps: false }); countTarget.scissorTest = true; }
      staged(() => drawTiles(countTarget, scene, [camera], 0, { code, width, height, onView, rows: 1, paint: (n) => [n / 255, 0, 0] }));
      const pixels = await readBack(countTarget, height);
      if (!pixels) return null;
      const out = new Uint8Array(width * height);
      for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) out[(height - 1 - y) * width + x] = pixels[(y * width + x) * 4];
      return out;
    }
    const twoTone = (kind) => (kind === 2 ? [1, 0, 0] : [0, 1, 0]);
    function drawTiles(target, scene, cameras, first, { code, width, height, onView, rows = 2, paint = twoTone }) {
      const meshes = []; const away = [];
      scene.traverseVisible((object) => {
        if (object === scene) return;
        const kind = object.isMesh ? code(object) : 0;
        if (kind) meshes.push([object, object.material, kind]);
        else if (object.isMesh || object.isLine || object.isPoints || object.isSprite) away.push(object);
      });
      const background = scene.background; const autoShadow = renderer.shadowMap.autoUpdate; const autoClear = renderer.autoClear;
      const alpha = renderer.getClearAlpha(); const colour = renderer.getClearColor(new THREE.Color());
      // (left out by layer, not by "visible": what hangs on it is still drawn)
      const layers = away.map((object) => object.layers.mask);
      const apart = [];
      try {
        for (const object of away) object.layers.mask = 0;
        for (const [mesh, material] of meshes) {
          let mats = scoutMats.get(mesh);
          if (!mats) { mats = new Map(); scoutMats.set(mesh, mats); }
          mesh.material = flatMaterial(mesh, Array.isArray(material) ? material[0] : material, mats, () => new THREE.Color(0, 0, 0));
        }
        scene.background = null; renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0x000000, 0); renderer.autoClear = true;
        for (let row = 0; row < rows; row += 1) {
          for (const [mesh, , kind] of meshes) {
            mesh.material.uniforms.idColor.value.setRGB(...paint(kind));
            if (row && kind !== 2) { apart.push([mesh, mesh.layers.mask]); mesh.layers.mask = 0; }
          }
          cameras.forEach((camera, i) => {
            onView?.(camera);
            target.viewport.set((first + i) * width, row * height, width, height);
            target.scissor.set((first + i) * width, row * height, width, height);
            renderer.setRenderTarget(target);
            renderer.render(scene, camera);
          });
        }
      } finally {
        for (const [mesh, mask] of apart) mesh.layers.mask = mask;
        away.forEach((object, i) => { object.layers.mask = layers[i]; });
        for (const [mesh, material] of meshes) mesh.material = material;
        renderer.setRenderTarget(null); renderer.setClearColor(colour, alpha); renderer.autoClear = autoClear;
        renderer.shadowMap.autoUpdate = autoShadow; scene.background = background;
      }
    }
    // The picture's bytes without a stall: copied on the GPU, fetched when a fence says so.
    async function readBack(target, rows) {
      const pixels = new Uint8Array(target.width * rows * 4);
      const gl = renderer.getContext();
      if (!renderer.capabilities?.isWebGL2 || !gl.fenceSync) { renderer.readRenderTargetPixels(target, 0, 0, target.width, rows, pixels); return pixels; }
      const buffer = gl.createBuffer();
      renderer.setRenderTarget(target);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, pixels.byteLength, gl.STREAM_READ);
      gl.readPixels(0, 0, target.width, rows, gl.RGBA, gl.UNSIGNED_BYTE, 0);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      renderer.setRenderTarget(null);
      const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      for (let tries = 0; tries < 60 && !disposed && !gl.isContextLost(); tries += 1) {
        await new Promise((resolve) => setTimeout(resolve, 8));
        const state = gl.clientWaitSync(fence, 0, 0);
        if (state === gl.TIMEOUT_EXPIRED) continue;
        if (state === gl.WAIT_FAILED) break;
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
        gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, pixels);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        gl.deleteSync(fence); gl.deleteBuffer(buffer);
        return pixels;
      }
      gl.deleteSync(fence); gl.deleteBuffer(buffer);
      return null;
    }

    function set(next = {}) {
      const u = composite.uniforms;
      if (next.ink) u.ink.value.set(next.ink);
      if (Number.isFinite(next.halfWidth)) u.halfW.value = next.halfWidth;
      if (Number.isFinite(next.seamWidth)) u.seamW.value = next.seamWidth;
      if (Number.isFinite(next.seamStrength)) u.seamA.value = next.seamStrength;
      if (Number.isFinite(next.inkStrength)) u.inkA.value = next.inkStrength;
      if (Number.isFinite(next.ao)) u.aoStrength.value = next.ao;
      if (Number.isFinite(next.aoRadius)) u.aoRadius.value = next.aoRadius;
    }

    function dispose() {
      target?.depthTexture?.dispose?.();
      target?.dispose?.();
      target = null;
      disposed = true;
      scoutTarget?.dispose?.(); countTarget?.dispose?.();
      composite.dispose();
      triangle.dispose();
      for (const mat of disposables) mat.dispose();
      disposables.clear();
    }

    return { render, scout, census, set, dispose, inkable, get size() { return size.slice(); } };
  }

  const api = { create, ringOffsets };
  global.RenInk3D = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
