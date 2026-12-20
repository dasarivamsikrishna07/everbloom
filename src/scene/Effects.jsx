import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { EffectComposer, Bloom, BrightnessContrast, DepthOfField, HueSaturation, SMAA, Vignette, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { env, U } from '../state/env.js';

// No MSAA (multisampling={0}): multisampled float render targets come out black on some GPUs.
// SMAA smooths edges instead, after tone mapping.
// Depth of field like a camera lens: everything from your feet to past what you're looking at
// stays sharp, and only the distance softens. The colour grade adds a little warmth and depth.
export default function Effects({ focus = true }) {
  const dof = useRef();
  const bloom = useRef();
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls);
  useFrame(() => {
    // By day sunlit white petals are bright; only real light sources (sun, moon, fireflies) should bloom.
    const lm = bloom.current?.luminanceMaterial;
    if (lm) lm.threshold = 1.1 + U.uDay.value * 2.6;
    const coc = dof.current?.cocMaterial;
    if (!coc || !controls) return;
    if (env.reelSky) {
      // The video flies its own path and ends on the message in the stars: keep the whole frame sharp.
      coc.focusDistance = 40;
      coc.focusRange = 4000;
      return;
    }
    const d = camera.position.distanceTo(controls.target);
    // Sharp from ~0 to about twice the distance to the point you're looking at.
    coc.focusDistance = d * 1.05;
    coc.focusRange = d * 2.1 + 6;
  });
  return (
    <EffectComposer multisampling={0} disableNormalPass>
      {focus ? <DepthOfField ref={dof} focusDistance={10} focusRange={20} bokehScale={2.4} resolutionScale={0.75} /> : <></>}
      <Bloom ref={bloom} mipmapBlur levels={6} intensity={0.5} luminanceThreshold={1.1} luminanceSmoothing={0.2} radius={0.65} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <HueSaturation saturation={-0.04} />
      <BrightnessContrast contrast={0.06} />
      <Vignette offset={0.3} darkness={0.5} />
      <SMAA />
    </EffectComposer>
  );
}
