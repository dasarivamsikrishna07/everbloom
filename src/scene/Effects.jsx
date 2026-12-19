import { EffectComposer, Bloom, SMAA, Vignette, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';

// No MSAA (multisampling={0}): multisampled float render targets come out black on some GPUs.
// SMAA smooths edges instead, after tone mapping.
export default function Effects() {
  return (
    <EffectComposer multisampling={0} disableNormalPass>
      <Bloom mipmapBlur levels={6} intensity={0.5} luminanceThreshold={1.1} luminanceSmoothing={0.2} radius={0.65} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette offset={0.3} darkness={0.55} />
      <SMAA />
    </EffectComposer>
  );
}
