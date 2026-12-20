# Everbloom

A living 3D garden in your browser, under your real sky.

- **The sky is real.** The sun and moon sit where they actually are for your time and place, with the right moon phase. Share your location to get live weather too: clouds, rain, snow, fog, wind and storms.
- **Real flowers on living plants.** Each flower head is a cut-out photograph (see [Flower photos](#flower-photos)) on a 3D stem with modelled leaves, and every species has its own foliage: serrated rose leaflets, blue-green tulip straps, big sunflower hearts, fern-like marigold leaves, feathery cosmos. Lavender is a 3D spike of photographed florets. A planted flower starts as a green bud, opens, and folds back to a bud at night; Moonflowers open at night and glow, and rain makes flowers half close.
- **Wake them up.** Move over the meadow and the flowers open, each with a soft chime.
- **Garden for real.** Fifteen flowers (rose, tulip, sunflower, lavender, daisy, poppy, lily, peony, marigold, cornflower, moonflower, ranunculus, cosmos, dahlia, zinnia), most in several colours. Click to plant one, drag to plant a row or a bed, water them to grow faster, or dig them up. A seed sprouts, buds and blooms over a minute, or over three real days. Your garden is saved in the browser.
- **A designed garden.** A mown lawn path edged with old stones runs away from you between beds of one flower and one colour each (red and pink roses, tulips, lavender, peonies, ranunculus, cosmos, dahlias, sunflowers at the back) to a rose-covered iron arch where the cross path meets it. Beyond the beds, stripes of flowers run to the hills like a flower farm. Petals lie on the lawn and drift on the wind by day, the moon rises over the valley at night and fireflies come out.
- **Fast.** Flowers near you are drawn in full detail, further ones more simply, and the far valley is a light flower carpet, so it stays smooth while rendering as sharp as your screen allows.
- **Write it in the stars.** Type a message ("for you" to start), in handwriting or bold letters. Petals lift off the flowers and rise into the night sky, then settle as stars that spell it out, joined like a constellation, with hearts drawn in stars around it if you like.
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
| Plant | **Garden**, choose a flower and a colour, then click the valley (drag to plant a row or a bed). |
| Pick a flower from the keyboard | `1`–`9` and `0` pick the first ten (rose, tulip, sunflower, lavender, daisy, poppy, lily, peony, marigold, cornflower); `[` and `]` step through all fifteen. `P` plants, `L` goes back to looking. |
| Undo a planting | `Ctrl+Z` / `Cmd+Z` |
| Change the time or weather | The time chip, top right |
| Water or dig up | **Garden**, then **Water** or **Dig up**, then click a flower |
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
- `src/scene/Flowers.jsx`: the near flowers. Photo heads, stems, leaves and buds are each one instanced draw call, with level of detail by distance; each flower's openness and growth live in a small float texture. `LEAF_FORM` sets every species' leaves.
- `src/lib/photos.js`: which photograph each flower wears, and how it is recoloured toward its variety.
- `src/scene/FlowerCarpet.jsx`: tens of thousands of light flower heads from the middle distance to the hills.
- `src/scene/Arbor.jsx` and `src/scene/Details.jsx`: the rose arch, the path's edging stones and the fallen and drifting petals.
- `src/lib/sun.js`: solar position and moon phase.
- `src/scene/Constellation.jsx`: draws the text to a canvas, picks well-spaced points, joins neighbours that stay inside the letters, then flies petals to them.
- `src/audio/engine.js`: the synthesizer.
- `src/record/recorder.js`: canvas and audio into MediaRecorder (MP4 where supported, otherwise WebM).

Weather comes from [Open-Meteo](https://open-meteo.com) (free, no key), and only after the visitor chooses **Use my location**.

## Flower photos

The flower heads come from 51 real photographs from Wikimedia Commons (public domain, CC0, CC BY or CC BY-SA), cut out and packed into `public/flowers/atlas.webp`. Each sits on a 3D stem with modelled leaves; each flower picks at random among the photos close to its colour (half of them mirrored), and a variety with only one close match mixes in the runner-up, so beds do not repeat. Varieties without a matching photo are recoloured from the closest one, keeping the photo's own shading, or borrow a look-alike (ranunculus from peonies and roses, marigolds from an orange double zinnia). Three weaker cut-outs stay in the atlas but are not used. Lavender keeps its 3D spike, and each bud on it is a photographed lavender floret. Photographers and licences: [`public/flowers/CREDITS.md`](public/flowers/CREDITS.md). The cut-outs from CC BY-SA photos are shared under CC BY-SA 4.0.

## License

MIT
