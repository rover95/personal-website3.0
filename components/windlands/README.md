# Windlands island

Migrated from `/Users/rovelastren/data/code/game/games/windlands` into the website's `/windlands` route and the “岛屿” navigation tab.

`IslandScene.tsx` lazily loads the browser-only `engine.js`. The page uses the website's Three.js dependency and has no dependency on the original Vite server, build output or filesystem path.

- `engine.js`: scene assembly, water shader, input and animation; `mountWindlands(host)` returns cleanup.
- `terrain.js`: angular terrain, natural switchback road, roadbed and navigation.
- `daylight.js`: 120-second day cycle and direction-only sky.
- `dog.js`: wandering companion.
- `landmarks.js`: summit altar, crystals and fireflies.

Left-drag to pan, right-drag to orbit, scroll or pinch to zoom, click terrain to walk, use WASD/arrows to move, Space to jump and Shift to run. Touch uses one finger to orbit and two fingers to zoom/rotate. A 16-second opening camera circles the island once and approaches the traveler outside the summit altar; pointer, wheel or movement input cancels it immediately. Grass and treetops share a directional wind animation. The scene contains no interface overlays; the website navigation stays available.

Leaving the page cancels animation, removes global listeners, disposes orbit controls, geometry, materials, textures and the WebGL context. Low-angle water reflection and highlights are reduced to retain the water's base color.
