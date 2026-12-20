import { useFrame, useThree } from '@react-three/fiber';
import { U } from '../state/env.js';
import { audio } from '../audio/engine.js';
import SkyController from './SkyController.jsx';
import Sky from './Sky.jsx';
import Terrain from './Terrain.jsx';
import Grass from './Grass.jsx';
import Trees from './Trees.jsx';
import Mountains from './Mountains.jsx';
import Flowers from './Flowers.jsx';
import Precip from './Precip.jsx';
import Constellation from './Constellation.jsx';
import CameraRig from './CameraRig.jsx';
import Picker from './Picker.jsx';
import PlantCursor from './PlantCursor.jsx';
import Splash from './Splash.jsx';
import FlowerCarpet from './FlowerCarpet.jsx';
import Fireflies from './Fireflies.jsx';
import ReelDirector from './ReelDirector.jsx';
import Effects from './Effects.jsx';
import Arbor from './Arbor.jsx';
import Details from './Details.jsx';

export const QUALITY = {
  low: { grass: 90000, flowers: 2600, carpet: 70000, cover: 1.7, fireflies: 120, trees: 160, terrain: 120, mtn: [40, 200], drops: 2500, flakes: 1500 },
  medium: { grass: 200000, flowers: 6000, carpet: 120000, cover: 1.35, fireflies: 220, trees: 260, terrain: 170, mtn: [56, 300], drops: 4000, flakes: 2500 },
  high: { grass: 340000, flowers: 9000, carpet: 170000, cover: 1.12, fireflies: 320, trees: 360, terrain: 220, mtn: [70, 360], drops: 6000, flakes: 3500 },
};

function Frame() {
  const dpr = useThree((s) => s.viewport.dpr);
  useFrame((_, dt) => {
    U.uDpr.value = dpr;
    audio.update(Math.min(dt, 0.1));
  });
  return null;
}

// ?off=grass,carpet,... hides layers, for measuring what each one costs.
const OFF = new Set((new URLSearchParams(window.location.search).get('off') ?? '').split(','));
const on = (name) => !OFF.has(name);

export default function Scene({ quality }) {
  const q = QUALITY[quality];
  return (
    <>
      <SkyController />
      <Frame />
      {on('sky') && <Sky />}
      {on('terrain') && <Terrain segments={q.terrain} trees={q.trees} />}
      {on('mountains') && <Mountains rings={q.mtn[0]} segs={q.mtn[1]} />}
      {on('grass') && <Grass count={q.grass} />}
      {on('trees') && <Trees count={q.trees} />}
      {on('flowers') && <Flowers wildCount={q.flowers} />}
      {on('arbor') && <Arbor />}
      {on('details') && <Details flying={quality === 'low' ? 60 : 140} fallen={quality === 'low' ? 500 : 900} />}
      {on('carpet') && <FlowerCarpet count={q.carpet} cover={q.cover} />}
      {on('fireflies') && <Fireflies count={q.fireflies} />}
      <Precip drops={q.drops} flakes={q.flakes} />
      <Constellation />
      <PlantCursor />
      <Splash />
      <CameraRig />
      <ReelDirector />
      <Picker />
      {on('effects') && <Effects focus={quality !== 'low'} />}
    </>
  );
}
