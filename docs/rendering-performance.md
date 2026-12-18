# Rendering performance: what costs what, and what was done about it

Written after 1.0.4, which cut the editor's per-frame draw calls by two thirds.
Everything here was measured, not estimated. Read this before changing anything
in `src/editor/Scene.tsx` or `src/editor/RoomMesh.tsx`.

## The measurement, before any change

Measured on Jo's room (4 pieces, 2.5 x 3.5 x 2.85 m) in the editor at a 412x915
phone viewport, by wrapping the WebGL draw entry points from outside the app
(`drawElements`, `drawArrays` and the instanced variants) and attributing each
draw to the framebuffer that was bound at the time. No source change is needed
to measure this, so it can be repeated on any build, including the live site.

Before 1.0.4, per frame:

| pass | draw calls | share | target |
| --- | --- | --- | --- |
| main pass | 56 | 35% | canvas, 618x1288 buffer |
| directional light shadow map | 53 | 33% | 512x512 |
| contact shadow | 48 | 30% | 512x512 |
| misc | 2 | 1% | 0x0 |
| **total** | **159** | | |

The important shape of that table: the pass that fills the phone screen was the
cheapest, and the two soft-shadow passes together cost almost twice the visible
scene. Each shadow pass walks the same geometry again, so the draw-call count
scales with the room's object count times three.

Triangle count was never a problem: about 5,700 indices, roughly 1,900
triangles per frame. Do not optimise geometry for triangle count here.

## What 1.0.4 changed

Both shadow passes are now baked instead of re-rendered every frame.

1. `ShadowPolicy` in `src/editor/Scene.tsx` walks the scene once per
   `project.updatedAt` and sets `shadow.autoUpdate = false` and
   `shadow.needsUpdate = true` on every light that has a shadow. Three.js then
   renders each shadow map once per design change instead of every frame.
2. `ContactShadows` is keyed on `cs-${project.updatedAt}` and given `frames={1}`,
   so it renders once and remounts (and re-bakes) whenever the design changes.

Both re-bake on any store update to the project: moving a piece, adding or
deleting one, changing a colour, resizing the room. During a drag the maps are
stale until the finger lifts, which is deliberate: the drag only mutates the
three.js object, and the store is written on release.

After 1.0.4, per frame: **56 draw calls, all of them the main pass.**

Visual check: the same view captured before and after is pixel-identical apart
from the frame-counter digits. If you change the shadow policy again, redo that
check by diffing two captures of the same view; do not judge it by eye alone.

## The frame counter is not a measurement

The editor shows an fps counter. It is a rolling estimate and it moves between
runs on the same build (2 fps and 4 fps for the same code in the same headless
environment). Use draw calls for regressions, and treat the counter as a rough
smell test only.

Also: in headless Chrome with the software rasteriser the whole editor runs at
2 to 4 fps regardless, because it is bound by rasterising pixels on a CPU.
Numbers from that environment are a floor, not a phone.

## Not done: batching the room shell

`RoomMesh` builds walls, window and door frames, sills, sashes and niches as
separate meshes. That is not an accident. A `useFrame` in `RoomMesh` toggles
every panel's visibility from the camera's side: the wall between you and the
room becomes a faint ghost so you can see in, and each opening frame follows the
same rule so it does not hang in the air. That per-wall visibility is what makes
the room viewable.

Merging the panels into one geometry would lose the ability to hide one wall,
which is a visible change to the whole editor. If it is ever attempted, the safe
shape is:

- merge the panels of each wall separately, and only when they share one
  material, which keeps four wall meshes instead of roughly eight
- leave the opening frames and sills alone: each is toggled on its own
- keep the ghost pass as it is

Estimated result: the main pass drops from 56 to somewhere near 35, not to zero.
Treat that as an estimate, not a promise. Verify with the draw-call counter
above and with a pixel diff of the same view, because a merge can shift how wall
corners meet.

## How to re-measure

Open the editor on a design, then in the page wrap the WebGL draw entry points
before the app loads (an init script) and count per frame, keyed by the bound
framebuffer. For the per-pass split, wrap `bindFramebuffer` and `viewport` too;
the 512x512 targets are the shadow maps and the null framebuffer is the canvas.
Sample at least ten rendered frames and divide.
