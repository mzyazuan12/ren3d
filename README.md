<div align="center">

<img src="docs/logo.svg" width="200" alt="ren3d logo: a ball with a quarter cut out">

# ren3d

**A 3D engine from scratch, for AI agents to work with.**

An agent writes what to add and what to cut, as JSON. The engine makes one closed solid, names every part and labels it.<br>
Ask how a heart works, and the agent can build one you can turn and cut open.

<a href="https://github.com/mzyazuan12/ren3d/actions/workflows/test.yml"><img src="https://img.shields.io/github/actions/workflow/status/mzyazuan12/ren3d/test.yml?style=flat-square&label=tests" alt="Test status"></a> <img src="https://img.shields.io/badge/licence-MIT-1d2430?style=flat-square" alt="MIT licence"> <img src="https://img.shields.io/badge/three.js-r128-1d2430?style=flat-square" alt="three.js r128"> <img src="https://img.shields.io/badge/build_step-none-1d2430?style=flat-square" alt="No build step">

<a href="#get-started"><img src="https://img.shields.io/badge/Get_started-c8453b?style=for-the-badge" height="40" alt="Get started"></a> <a href="https://mzyazuan12.github.io/ren3d/"><img src="https://img.shields.io/badge/Try_it_in_the_browser-1d2430?style=for-the-badge" height="40" alt="Try it in the browser"></a>

<img src="docs/figures.png" width="1000" alt="Four figures drawn by ren3d: a heart cut open, a jet engine, DNA being copied, and a transistor, each with labels">

<sub>Four figures from <code>examples/figures</code>. An AI model wrote the shapes, and the engine did the rest.</sub>

</div>

## What it does

The solid modelling is written from scratch: the shapes, the joins, the mesh, the named parts and the cutaways. [three.js](https://threejs.org) draws the result on screen.

- **Solids from operations.** Add, cut, keep and paint about a dozen kinds of shape, with soft or crisp joins. The result is one watertight mesh with sharp edges where they belong.
- **Named regions.** Name an operation `aorta` and you can label it, color it, point at it or make it move, even though it is fused into the rest.
- **Cutaways.** Open any solid along a plane and see real wall thickness, cavities and colored cut faces.
- **Ready-made parts.** Gears, bearings, pistons, springs, belts, circuit parts, molecules, crystals, planets, surfaces and more.
- **Motion and steps.** Spin, squeeze, flow, linked gears and cranks, and steps that show, hide or take apart.
- **Made for agents.** It comes with the prompt that teaches a model the format, repairs common slips in the JSON, and says what is wrong in words a model can act on.

## Get started

You need [Node](https://nodejs.org) 18 or newer. There is nothing to install.

```bash
git clone https://github.com/mzyazuan12/ren3d && cd ren3d && npm start
```

Open http://localhost:8123, pick a figure and change its numbers.

In your own page, copy the `src` folder and add one script:

```html
<div id="stage" style="height: 500px"></div>
<script src="src/index.js"></script>
<script>
  Ren3D.create(document.querySelector("#stage"), {
    background: "transparent",
    theme: "overlay",
    parts: [{
      id: "mug", shape: "solid", color: "#d9e2ec", blend: 0.05,
      cutaway: { axis: "z", at: 0.35 },
      ops: [
        { add: "cylinder", name: "cup", radius: 1, height: 2, wall: 0.12, open: "top", label: "Cup" },
        { add: "tube", name: "handle", radius: 0.13, label: "Handle",
          path: [[0.95, 0.6, 0], [1.6, 0.5, 0], [1.6, -0.4, 0], [0.95, -0.5, 0]] },
      ],
    }],
  });
</script>
```

`create` resolves to a handle with `step`, `focus`, `highlight`, `explode`, `section`, `view`, `destroy` and more.

### Let an agent write the figure

`src/guide.js` is the system prompt Ren uses. The model answers in JSON Lines, one part per line:

```js
const { authorGuide } = require("./src/guide.js");
const { normalizeModelSpec } = require("./src/model3d-spec.js");

const system = authorGuide();                        // send this with your question
const { spec, errors, warnings } = normalizeModelSpec(figure); // check what you put together
```

Every solid operation is described in [docs/SOLID-SPEC.md](docs/SOLID-SPEC.md).

## Compared with HeyClicky

HeyClicky is a Mac app that explains things with 3D figures too. Three AI judges scored both without being told which was which, on four subjects:

| Subject | ren3d | HeyClicky |
|---|---|---|
| Jet engine | **7.2** | 5.8 |
| Heart | **6.8** | 2.7 |
| DNA replication | **6.6** | 3.6 |
| Transistor | **5.5** | 4.7 |
| **Mean, out of 10** | **6.5** | **4.2** |

It is a small test that I ran myself. [How it was done, and what it does not show](docs/BENCHMARK.md).

## Good to know

- It is as good as the shapes it is given. Organic subjects are harder than machines.
- It uses three.js r128, included in `src/vendor`. If your page already has a global `THREE`, that one is used, and newer versions are not tested.
- Proteins, molecules looked up by name and 3D scans need files from the web. Ren downloads those; here `normalizeModelSpec` lists them in `needs` and you pass them in as `assets`.
- This is only the 3D engine. Ren, the assistant it was built for, is not public.

## Privacy

The engine makes no network requests of its own beyond loading the files in `src`. Nothing is sent anywhere.

## Development

```bash
npm test
```

| File | What it holds |
|---|---|
| `src/ren3d/solid.js` | Turns operations into a mesh |
| `src/ren3d/solid-spec.js`, `src/model3d-spec.js` | Read, repair and check the JSON |
| `src/ren3d/kits.js`, `geo.js` | Ready-made parts |
| `src/ren3d/ink.js`, `studio.js`, `flags.js`, `shots.js` | Outline, light, labels, camera |
| `src/ren-3d.js` | The scene: motion, steps, cutaways |

## Licence

[MIT](LICENSE). three.js is MIT, and the label font, Patrick Hand, is under the [Open Font Licence](src/assets/fonts/OFL-PatrickHand.txt).
