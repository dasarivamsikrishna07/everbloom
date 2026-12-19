# Everbloom

A living 3D garden in your browser, under your real sky.

- **The sky is real.** The sun and moon sit where they actually are for your time and place, with the right moon phase. Share your location to get live weather too: clouds, rain, snow, fog, wind and storms.
- **Every flower is made by code.** No images. Each petal's shape, cup, curl and opening comes from a few numbers in a shader. Day flowers close at dusk, Moonflowers open at night and glow, and rain makes them half close.
- **Wake them up.** Move over the meadow and the flowers open, each with a soft chime.
- **Garden for real.** Fifteen flowers (rose, tulip, sunflower, lavender, daisy, poppy, lily, peony, marigold, cornflower, moonflower, ranunculus, cosmos, dahlia, zinnia), most in several colours. Click to plant one, drag to plant a row or a bed, water them to grow faster, or dig them up. A seed sprouts, buds and blooms over a minute, or over three real days. Your garden is saved in the browser.
- **A designed garden.** A gravel path runs away from you between beds of one flower and one colour each (red and pink roses, lavender, tulips, peonies, ranunculus, cosmos, dahlias, sunflowers at the back), and beyond them stripes of flowers run to the hills like a flower farm. The grass grows in mixed tufts, the moon rises over the valley at night and fireflies come out.
- **Words in the stars, with hearts.** Write a message ("for you" to start) in handwriting or bold letters; hearts drawn in stars and a little stardust gather around it.
- **Fast.** Flowers near you are drawn in full detail, further ones more simply, and the far valley is a light flower carpet, so it stays smooth while rendering as sharp as your screen allows.
- **Write it in the stars.** Type a message. Petals lift off the flowers and rise into the night sky, then settle as stars that spell it out, joined like a constellation.
- **Share a link.** The whole garden and your message fit inside the URL. Nothing is uploaded.
- **Make a video.** Record a 20-second film (portrait 9:16 for reels, or landscape 16:9) straight from the browser, with sound.
- **Sound with no audio files.** Wind, rain, birds by day, crickets at night, chimes and thunder are all synthesized live with Web Audio.

## Run it

Needs Node.js 18 or newer.

```bash
npm install
npm run dev
```

Open the printed address (usually http://localhost:5173).

Quality is picked automatically. To force a level, add `?q=low`, `?q=medium` or `?q=high` to the address.

## Controls

| Action | How |
|---|---|
| Look around | Drag. Scroll or pinch to zoom. Right-drag to pan. |
| Wake flowers | Move the pointer over them (tap on touch screens) |
| Plant | **Plant**, choose a flower, then click the valley. Keys `1`–`7` pick a flower. |
| Undo a planting | `Ctrl+Z` / `Cmd+Z` |
| Change the time or weather | The time chip, top right |
| Close a panel or stop a video | `Esc` |

## Build and deploy

```bash
npm run build     # outputs to dist/
npm run preview   # serves dist/ locally
```

`.github/workflows/deploy.yml` deploys to GitHub Pages on every push to `main`. In the repository go to **Settings → Pages → Build and deployment**, set the source to **GitHub Actions**, and the site goes live at `https://<user>.github.io/<repo>/`.

## How it's built

React, Three.js through React Three Fiber, and postprocessing (bloom, ACES tone mapping, vignette). [PLAN.md](PLAN.md) has the full architecture. The short version:

- `src/state/env.js`: per-frame state plus the shader uniforms every material shares, so the sky, light, wind and fog stay consistent with no React re-renders.
- `src/scene/Flowers.jsx`: all petals and leaves are one instanced draw call. Each flower's openness and growth live in a small float texture.
- `src/lib/sun.js`: solar position and moon phase.
- `src/scene/Constellation.jsx`: draws the text to a canvas, picks well-spaced points, joins neighbours that stay inside the letters, then flies petals to them.
- `src/audio/engine.js`: the synthesizer.
- `src/record/recorder.js`: canvas and audio into MediaRecorder (MP4 where supported, otherwise WebM).

Weather comes from [Open-Meteo](https://open-meteo.com) (free, no key), and only after the visitor chooses **Use my location**.

## Flower photos

Fourteen of the fifteen flowers use 50 real photographs from Wikimedia Commons (public domain, CC0, CC BY or CC BY-SA), cut out and packed into `public/flowers/atlas.webp`. Each sits on a 3D stem with modelled leaves; each flower picks at random among the photos close to its colour (half of them mirrored), so beds do not repeat; varieties without a matching photo are recoloured from the closest one, or borrow a look-alike (ranunculus from peonies and roses). Lavender stays modelled in code: its thin spikes look better in 3D than as a flat photo. Photographers and licences: [`public/flowers/CREDITS.md`](public/flowers/CREDITS.md). The cut-outs from CC BY-SA photos are shared under CC BY-SA 4.0.

## License

MIT
