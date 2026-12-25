# `shape:"solid"`: the JSON contract (v1)

One part = one fused, watertight surface, made of an ordered list of operations. Any subject, organic or machined.
Axes: x right, y up, z toward the viewer. Degrees. Any length unit (numbers are only relative).
Bad or unknown ops are dropped with a note; the rest still builds.

```json
{"id":"mug","shape":"solid","color":"#d9e2ec","material":"ceramic","blend":0.05,"ops":[
  {"add":"cylinder","name":"cup","radius":1,"height":2,"wall":0.12,"open":"top","round":0.04,"inside":"#f6efe2","label":"Cup"},
  {"add":"tube","name":"handle","path":[[0.95,0.6,0],[1.6,0.5,0],[1.6,-0.4,0],[0.95,-0.5,0]],"radius":0.13,"label":"Handle"}
]}
```

## Part fields
All usual part fields work (id, at, rotate, scale, parent, on, color, material, opacity, label, cutaway, repeat, explode). Plus:

| field | meaning |
|---|---|
| `ops` | the operations, in order (required) |
| `blend` | default blend radius for every op. Organic: 5-12% of the body's size. Machined: leave out (0 = crisp edges) |
| `shell` | wall thickness: hollows the body made before the first cut; later cuts open it. `inside` = colour of the inner wall |
| `taper` `twist` `bend` | deform the whole solid along `axis` (default y). taper 0.6 = the + end is 0.6x as wide; twist = degrees end to end; bend = degrees end to end (bends toward +x, or toward +y when axis is x) |
| `bumps` | organic roughness: `0.03` or `{"amount":0.03,"size":0.4,"seed":1}` (size = width of a bump) |
| `cutaway` | opens the solid: `true` (half facing the viewer removed), `"x"` `"y"` `"z"`, or `{"axis":"z","at":0.1}`. Shows real wall thickness, cavities and their colours |
| `cutFace` | `"flesh"` or `"hatch"`; normally left out (metal gets hatching, everything else a plain coloured section) |
| `detail` | 1 (default), 0.6 coarse ... 2 fine. Normally left out; a wall too thin for the mesh, given as `wall` or left by a `cut` just inside the skin, is drawn as thin as it can be (about 1 % of the figure), never torn |
| `into` | id of an earlier solid: these ops are fused into THAT solid (see Building in steps) |

## An operation
The verb is the key, the primitive its value: `{"add":"ellipsoid", ...}`.

| verb | does |
|---|---|
| `add` | fuses the shape on |
| `cut` | removes it. A named cut is a cavity: the name labels it, `color` paints its inner wall |
| `keep` | keeps only what is inside the shape (intersect) |
| `paint` | no geometry: the surface inside the shape takes this op's name and colour (a patch, a stripe, a muzzle, a named spot) |
| `shell` | `{"shell":0.1,"name":"inside","color":"#eee"}` hollows what exists so far, wall 0.1. `"open":"top"` removes the lid |

Fields on every op:

| field | meaning |
|---|---|
| `name` | makes a REGION (see below). Ops with the same name form one region |
| `color` | colour of what this op adds, or of the wall a cut leaves. Left out: the part's colour |
| `blend` | this op's own radius. 0 = machined edge; >0 = flows into the body like flesh, clay or a fillet |
| `at` `rotate` `scale` | place the shape: centre [x,y,z], degrees [x,y,z], number or [x,y,z] |
| `axis` | `"x"` `"y"` `"z"`: the shape's length axis (default y; extrude z; gear z) |
| `label` | flag text for the region (`true` = use the name). Same rules as part labels: 1-3 words |
| `repeat` | `{"count":4,"offset":[1.2,0,0]}` or `{"radial":6,"axis":"y"}` (turns about the solid's origin, or `"center":[x,y,z]`) |
| `mirror` | `"x"` `"y"` `"z"`: also adds the copy mirrored through that axis's zero plane. Two planes at once: `"xz"` (4 copies: four legs, four feet) |
| `names` | one name per copy of a repeat or mirror: `"mirror":"x","names":["right lung","left lung"]` (first = the one as written). Copies can be moved and labelled apart |
| `taper` `twist` `bend` `bumps` | as above, for this op only, along its own axis |
| `wall` | makes the shape hollow with this wall (pipe, vessel, cup, housing). The hollow opens into whatever it was fused to. `inside` = colour of the inner wall. On an `add` that is not hollow, `inside` = colour of its cut face (flesh, pith, bread) |
| `open` | which ends of a hollow shape are open: `"both"` (default for tube, cylinder, cone), `"top"`, `"bottom"` (a tube: `"start"`, `"end"` of its path), `"none"` (default for others); a box also takes `"front"`, `"left"` ... or a list |
| `section` | on a `cut`: `true` = this cut opens the figure, so its faces are drawn as a cross-section in each region's own colour (a wedge or window; better than cutaway when only a corner should go) |

## Primitives
Sizes are full sizes, centred on `at`.

| primitive | fields |
|---|---|
| `ellipsoid` / `sphere` | `size:[w,h,d]` (full widths) or `radius` |
| `box` | `size:[w,h,d]`, `round` (edge radius) |
| `cylinder` / `cone` | `radius`, `height`, `axis`, `round`; `radiusTop` (cone 0); `sides:6` = prism, hex head, pyramid |
| `capsule` | `from`, `to`, `radius`, `radiusTo` (a limb: thick to thin), or `radius` + `height` |
| `torus` | `radius`, `tube`, `axis`, `arc` (degrees) |
| `tube` | `path:[[x,y,z], ...]` (smoothed), `radius` number or one per point `[0.3,0.2,0.1]`; a point's radius may be `[wide,flat]` (leaf, fin, ear, strap, sole: flat = up-down on a lying path, front-back on an upright one; wide = the other way); `wall`; `closed`; `smooth:false`; `ends:"flat"` (default round; hollow tubes are always flat) |
| `helix` | `radius`, `height`, `turns`, `tube` (a spring, a thread when cut) |
| `extrude` | `outline:[[x,y], ...]` (drawn facing you), `depth`, `holes:[[[x,y], ...]]`, `round`, `smooth:true` (curved outline) |
| `lathe` | `profile:[[radius,y], ...]` bottom to top, filled to the axis, `smooth:true`; closed ring when the last point repeats the first |
| `hull` | `points:[[x,y,z], ...]` (4-24): the tight convex body round them (wedge, ramp, gem, rock, roof), `round` |
| `gear` | `teeth`, `radius` (pitch), `height` (thickness), `bore`, `axis` |
| `half` | everything on one side of a plane: `at`, `normal:[x,y,z]` or `"+z"`; the side the normal points to. `{"cut":"half","normal":"+z"}` removes the front |

## Regions: "partId.regionName"
A name works wherever a part id works: `"heart.aorta"`. Spaces, case, `_` and `-` do not matter; a bare `"aorta"` also works when no
part has that id and only one solid has the region.

- label: `label` on the op, or `{"target":"heart.aorta"}` / label lists / flags / point / focus / highlight / glow in a step
- state: `focus`, `highlight`, `labels`, `xray`, colour change. (Not hide, isolate or explode: the skin is one piece; make a separate part for something that must come off)
- flow and link ends: `{"shape":"flow","from":"heart.right atrium","to":"heart.right ventricle"}`.
  Best for pipes and chambers: `{"shape":"flow","along":["heart.vena cava","heart.right atrium","heart.right ventricle","heart.pulmonary artery"]}`
  runs through the middle of each region in order (a tube is followed end to end, a chamber through its centre)
- wire, cable and link ends on a solid: `"engine.port"`

## Region motion
The skin deforms smoothly round the region; the rest stays fused. In `animations` like any other motion:

```json
{"part":"heart.left ventricle","squeeze":{"amount":0.25,"rpm":70,"phase":0}}
{"part":"heart.left atrium","squeeze":{"amount":0.2,"rpm":70,"phase":180}}
{"part":"fish.tail","bend":{"axis":"y","angle":25,"rpm":40}}
```

| motion | does |
|---|---|
| `squeeze` | shrinks and returns, every cycle. `amount` 0.2 = 20%. Opposite `phase` (0 / 180) = takes turns |
| `fill` | the same, swelling (a lung, a bladder) |
| `pulse` | swells and shrinks round its own size |
| `bend` | swings the region about the place where it joins the body: `angle` degrees, `axis` to turn about (tail, limb, finger, flap) |
| `wave` | a bulge travelling along a tube region: `amount`, `rpm` (swallowing, gut, caterpillar) |
| `bob` / `move` / `scale` / `rotate` | move, resize or turn the region, with the skin stretching to follow |

`spin` needs a separate part (a wheel cannot turn inside one skin). Part motions on the whole solid still work, together with region motions.

## Building in steps
The body in step 1; a later step's `build` may fuse more onto it. It keeps its place and its other regions:
`{"id":"vessels","shape":"solid","into":"heart","ops":[...]}` -> new regions are `heart.<name>`.
Ops are valid at any length, so a solid can be drawn from the first few ops while the rest is still being written.

## What shows in a cut
Each op keeps its own colour inside the solid too. Where shapes overlap, the LATER `add` owns the matter: a magma chamber, a seed or
an ore vein added after the rock it sits in shows in the section, though it makes no skin. `section` cuts are crisp unless given a `blend`.

## Order that works
1. the main masses, biggest first, with a generous `blend`
2. hollow tubes (`wall`) running INTO the mass: their hollow opens into it
3. `cut` the cavities, each with a `name` and a `color`; they connect with the hollows they touch
4. `paint` patches; small crisp details last
5. `cutaway` (or a `cut` with `section:true`) to show the inside

Things that must turn, slide or come off are separate parts placed in the solid's cavities.

## Two worked shapes
Machined (no blend): block, bores, port, bolts.
```json
{"id":"block","shape":"solid","color":"#9aa3ad","material":"metal","cutaway":{"axis":"z","at":0.2},"ops":[
  {"add":"box","size":[6,3,2.4],"round":0.12},
  {"cut":"cylinder","name":"bores","color":"#d5dbe1","radius":0.6,"height":4,"at":[-2.1,0,0],"repeat":{"count":4,"offset":[1.4,0,0]},"label":"Cylinder bores"},
  {"cut":"tube","name":"coolant","color":"#5b8fd6","path":[[-3.2,-0.9,0.9],[3.2,-0.9,0.9]],"radius":0.14},
  {"add":"cylinder","sides":6,"name":"bolts","color":"#6b7480","radius":0.2,"height":0.2,"at":[-2.8,1.6,1],"repeat":{"count":5,"offset":[1.4,0,0]}}
]}
```
Organic (blend): a creature's body.
```json
{"id":"duck","shape":"solid","color":"#f0c545","material":"matte","blend":0.25,"ops":[
  {"add":"ellipsoid","name":"body","size":[3,1.7,1.8]},
  {"add":"tube","name":"neck","path":[[0.9,0.4,0],[1.35,1.1,0],[1.5,1.7,0]],"radius":[0.6,0.36,0.42]},
  {"add":"sphere","name":"head","radius":0.55,"at":[1.55,1.95,0]},
  {"add":"tube","name":"bill","color":"#e8892b","blend":0.06,"path":[[1.9,1.9,0],[2.5,1.82,0]],"radius":[[0.26,0.14],[0.22,0.05]]},
  {"add":"tube","name":"tail","path":[[-1.2,0.2,0],[-1.8,0.75,0]],"radius":[0.5,0.12]},
  {"add":"ellipsoid","name":"wing","blend":0.08,"size":[1.7,0.9,0.3],"at":[-0.2,0.15,0.85],"mirror":"z"},
  {"paint":"sphere","name":"eye","color":"#1b1b1f","radius":0.1,"at":[1.72,2.1,0.46],"mirror":"z"}
]}
```

## Accepted slips
`op:"add"` + `shape:"box"` instead of `add:"box"`; `subtract`/`hole`/`difference` = cut; `intersect` = keep; `union` = add;
`position`/`pos` = at; `rotation` = rotate; `smooth`/`fillet` number = blend; `r`, `h`, `diameter`; `points` = path; `length` = height;
ops given as an object map (key = name); `radii:[a,b,c]` (half sizes) on an ellipsoid; trailing commas.
Very small roundings (under about 1/80 of the figure) come out as clean edges.
Limits: 80 ops, 400 copies in all, 64 points per path, 200 per outline.
