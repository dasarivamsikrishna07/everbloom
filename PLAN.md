# Everbloom — build plan

A living 3D garden in the browser. Written from scratch: no code, art or images taken from anyone else.

## What it does

| Feature | How |
|---|---|
| Live sky | Real sun and moon positions from your clock and location (NOAA-style solar formula). Without location, the time zone gives a rough longitude. You can also pick a time by hand. |
| Live weather | Optional. Open-Meteo (free, no key) after the visitor clicks "Use my location". Drives clouds, rain, snow, fog, wind and lightning. Weather can also be picked by hand. |
| Flowers made by code | No flower images. Every petal is one instance of a flat strip that a vertex shader shapes: width profile, cupping, curl and opening angle. 7 invented species. Wind sways stems and heads in the same shader function, so they stay attached. |
| Flowers behave like flowers | Day species close at night, and the Moonflower opens at night and glows. Rain half-closes them. Moving the pointer over them wakes them up, with a soft chime. |
| Planting and growth | Click to plant a seed. It sprouts, buds, then blooms over 1 minute (time-lapse) or 3 real days. Saved in localStorage. |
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
  lib/                  random, noise, terrain height, sun/moon, sky palette, weather, share codec, storage, species
  shaders/chunks.js     shared GLSL: wind, lighting, fog, noise
  scene/                Scene, SkyController, Sky, Terrain, Grass, Trees, Flowers, Precip,
                        Constellation, CameraRig, Picker, PlantCursor, ReelDirector, Effects
  audio/engine.js       Web Audio synth
  record/recorder.js    canvas + audio → MediaRecorder
  ui/                   TopBar, SkyChip, Dock, panels, SpeciesGlyph, Toasts, Banner, Hint
```

- One frame loop. `SkyController` runs first and writes sun, moon, palette, weather and wind into shared uniform objects. Every material references those same objects.
- Everything is instanced: petals and leaves are one draw call, stems one, flower centres one, grass one, tree canopies one, trunks one.
- A small float texture holds each flower's openness and growth. The CPU updates it each frame; shaders read it with `texelFetch`.
- Picking is done by hand: a ray is marched against the terrain height function. No per-object raycasting.
- Post: bloom (sun, stars, Moonflowers, constellation), vignette, ACES tone mapping.
- Quality tiers (auto, or `?q=low|medium|high`) scale grass, flower counts and pixel ratio.

## Design

- **Subject:** a garden you tend, under the real sky. The 3D scene is the hero. The interface stays quiet.
- **Memorable thing:** the interface takes its colour from the sky. Panels are tinted with the current zenith colour and accented with the sun colour by day or moonlight by night, so the UI changes at dusk along with the garden.
- **Palette (fixed tokens):** Pollen `#F2C14E`, Petal `#E8879C`, Lichen `#A9C4A0`, Mist `#E9EEF0`, Night ink `#0F1A2B`, Dusk `#3B2E5A`.
- **Type:** Bricolage Grotesque (variable; width axis used for the wordmark). One family only.
- **Layout:** wordmark top left, sky chip top right, tool dock bottom centre, and panels open upward from the dock. On mobile the dock goes full width.
- **Motion:** one orchestrated moment on load, a camera descent into the valley. Other motion answers what the visitor does. `prefers-reduced-motion` skips the descent.

## Deploy

Vite with `base: './'`. A GitHub Actions workflow deploys to GitHub Pages on every push to `main`.
