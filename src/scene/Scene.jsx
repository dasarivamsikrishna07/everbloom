import { useFrame, useThree } from '@react-three/fiber';
import { U } from '../state/env.js';
import { audio } from '../audio/engine.js';
import SkyController from './SkyController.jsx';
import Sky from './Sky.jsx';
import Terrain from './Terrain.jsx';
import Grass from './Grass.jsx';
import Trees from './Trees.jsx';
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

export const QUALITY = {
  low: { grass: 30000, flowers: 700, carpet: 14000, fireflies: 120, trees: 70, terrain: 120, drops: 2500, flakes: 1500 },
  medium: { grass: 70000, flowers: 1500, carpet: 32000, fireflies: 220, trees: 110, terrain: 170, drops: 4000, flakes: 2500 },
  high: { grass: 130000, flowers: 2600, carpet: 60000, fireflies: 320, trees: 150, terrain: 220, drops: 6000, flakes: 3500 },
};

function Frame() {
  const dpr = useThree((s) => s.viewport.dpr);
  useFrame((_, dt) => {
    U.uDpr.value = dpr;
    audio.update(Math.min(dt, 0.1));
  });
  return null;
}

export default function Scene({ quality }) {
  const q = QUALITY[quality];
  return (
    <>
      <SkyController />
      <Frame />
      <Sky />
      <Terrain segments={q.terrain} />
      <Grass count={q.grass} />
      <Trees count={q.trees} />
      <Flowers wildCount={q.flowers} />
      <FlowerCarpet count={q.carpet} />
      <Fireflies count={q.fireflies} />
      <Precip drops={q.drops} flakes={q.flakes} />
      <Constellation />
      <PlantCursor />
      <Splash />
      <CameraRig />
      <ReelDirector />
      <Picker />
      <Effects />
    </>
  );
}
