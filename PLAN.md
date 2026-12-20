# Everbloom — how it is built

A living 3D garden in the browser. The code is written from scratch; the only outside images are the
flower photographs credited in [`public/flowers/CREDITS.md`](public/flowers/CREDITS.md).

## What it does

| Feature | How |
|---|---|
| Live sky | Real sun and moon positions from your clock and location (NOAA-style solar formula). Without location, the time zone gives a rough longitude. You can also pick a time by hand. |
| Live weather | Optional. Open-Meteo (free, no key) after the visitor clicks "Use my location". Drives clouds, rain, snow, fog, wind and lightning; rain also leaves the garden wet and glossy, and it dries slowly afterwards. Weather can also be picked by hand. |
| Fifteen flowers | Rose, tulip, sunflower, lavender, daisy, poppy, lily, peony, marigold, cornflower, moonflower, ranunculus, cosmos, dahlia and zinnia, most in several colours. Each head is a cut-out photograph from the atlas (`public/flowers/atlas.webp`), turned the way that flower holds itself (open faces look up, sunflowers follow the sun, cups and bells face you), on a modelled stem that leans and bows a little. Each species has its own leaves (outline, size, colour and edge: toothed, cut into leaflets, lobed or feathery). Lavender is a 3D spike whose buds are photographed florets. |
| Flowers behave like flowers | A planted flower is a green bud, then opens. Day species fold back to buds at night, and the Moonflower opens at night and glows. Rain half-closes them. Moving the pointer over them wakes them up, with a soft chime. |
| Planting and growth | Click to plant, drag to plant a row or a bed. A seed sprouts, buds, then blooms over 1 minute (time-lapse) or 3 real days. Water to speed it up, dig to remove, `Ctrl+Z` to undo. Saved in localStorage. |
| A designed garden | One plan (`src/lib/garden.js`) feeds the 3D flowers, the far carpet, the grass and the ground: a stone-edged lawn path between single-colour beds, a cross path under a rose-covered iron arch, and flower-farm stripes running to the hills. |
| Share link | The whole garden and your message are packed into the URL hash (5 bytes per flower). Visitors see the garden grown, read the message, and can keep a copy. |
| Sound | Made live with Web Audio: wind, rain, birds by day, crickets by night, a soft pad, bell chimes, thunder. No audio files. |
| Signature ending | "Write it in the stars": petals lift off the flowers, drift up, and become stars that spell your message, joined like a constellation. |
| Video export | A scripted 20-second cinematic (portrait 9:16 or landscape 16:9, 1080p or 720p), recorded in the browser with MediaRecorder, with sound, saved as MP4 where the browser supports it, otherwise WebM. |

## Architecture

```
src/
  main.jsx, App.jsx, styles.css
  state/store.js        zustand: tool, plants, sky mode, weather, message, reel, toasts (persisted parts)
  state/env.js          per-frame mutable state + shared shader uniforms (no React re-renders)
  lib/                  random, noise, terrain height, sun/moon, sky palette, weather, share codec,
                        storage, species, garden plan, trees, photos (which photo each flower wears)
  shaders/chunks.js     shared GLSL: wind, lighting (incl. wet look), fog, noise
  scene/                Scene, SkyController, Sky, Mountains, Terrain, Grass, Trees, Flowers,
                        FlowerCarpet, Arbor (rose arch), Details (stones, petals), Fireflies, Precip,
                        Constellation, CameraRig, Picker, PlantCursor, ReelDirector, Effects, Splash
  audio/engine.js       Web Audio synth
  record/recorder.js    canvas + audio → MediaRecorder
  ui/                   Overlay (masthead, sky chip and panel, dock, toasts, banner, hint),
                        Panels (garden, stars, share, video), SpeciesGlyph, icons, radioKeys, useMoreBelow
```

- One frame loop. `SkyController` runs first and writes sun, moon, palette, weather and wind into shared uniform objects. Every material references those same objects.
- Everything is instanced: photo heads, stems, leaves and petals, buds, grass, tree crowns and trunks, the far flower carpet, stones and petals are each a single draw call.
- Level of detail: full flowers near the camera, simpler ones further out, and past about 34 m only the flower carpet, whose heads grow with distance so the valley stays full on every quality tier.
- A small float texture holds each flower's openness, growth and brush state. The CPU updates it each frame; shaders read it with `texelFetch`.
- Picking is done by hand: a ray is marched against the terrain height function. No per-object raycasting.
- Post: bloom (sun, stars, Moonflowers, constellation), vignette, ACES tone mapping, a light hue/saturation trim.
- Quality tiers (auto, or `?q=low|medium|high`) scale grass, flower counts, carpet density and pixel ratio.

## Design

- **Subject:** a garden you tend, under the real sky. The 3D scene is the hero. The interface stays quiet.
- **The interface takes its colour from the sky.** Panels are dark glass tinted with the current zenith colour (moss green by day, indigo at night) and accented with the sun colour by day or moonlight by night.
- **Type:** Fraunces (italic wordmark, soft upright panel titles), Bricolage Grotesque for everything else, Dancing Script for handwritten messages in the stars.
- **Layout:** wordmark top left, sky chip top right, tool dock bottom centre; panels open above the dock, or float at the side on wide screens. Phones get bottom sheets; short screens (a phone on its side, a laptop at 200%) get the dock as a rail on the right.
- **Motion:** one orchestrated moment on load, a camera descent into the valley. Other motion answers what the visitor does. `prefers-reduced-motion` skips the descent and stops drifting petals.

## Deploy

Vite with `base: './'`, so the build works from any sub-path (GitHub Pages serves it at `/everbloom/`). A GitHub Actions workflow deploys to GitHub Pages on every push to `main`.
