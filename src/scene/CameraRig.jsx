import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { MOUSE, TOUCH, Vector3 } from 'three';
import { env } from '../state/env.js';
import { useStore } from '../state/store.js';
import { heightAt } from '../lib/terrain.js';
import { easeInOutCubic } from '../lib/random.js';

const INTRO_FROM = new Vector3(0, 34, 62);
// Standing at the head of the path, looking down it to the far beds, the hills and the sky.
const HOME = new Vector3(0, 2.3, 10.5);
const HOME_TARGET = new Vector3(0, 1.25, -4);
const INTRO_SECONDS = 4.8;

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Orbit controls + the one orchestrated moment: descending into the valley on load. */
export default function CameraRig() {
  const ref = useRef();
  const camera = useThree((s) => s.camera);
  const intro = useRef({ t: 0, running: !reducedMotion() });
  const reelPhase = useStore((s) => s.reel.phase);
  const gardening = useStore((s) => s.tool !== 'look');

  useEffect(() => {
    env.controls = ref.current;
    if (intro.current.running) camera.position.copy(INTRO_FROM);
    else { camera.position.copy(HOME); env.introDone = true; }
    ref.current.target.copy(HOME_TARGET);
    ref.current.update();
  }, [camera]);

  useFrame(() => {
    const ctl = ref.current;
    if (!ctl) return;
    const it = intro.current;
    if (it.running) {
      it.t += env.dt;
      const k = easeInOutCubic(Math.min(it.t / INTRO_SECONDS, 1));
      camera.position.lerpVectors(INTRO_FROM, HOME, k);
      ctl.target.copy(HOME_TARGET);
      camera.lookAt(HOME_TARGET);
      if (it.t >= INTRO_SECONDS) { it.running = false; env.introDone = true; }
    }
    if (reelPhase !== 'idle') return; // the video director drives the camera
    ctl.enabled = !it.running;
    // Keep the camera above the ground and the target inside the valley.
    const ground = heightAt(camera.position.x, camera.position.z) + 0.7;
    if (camera.position.y < ground) camera.position.y = ground;
    const r = Math.hypot(ctl.target.x, ctl.target.z);
    if (r > 40) ctl.target.multiplyScalar(40 / r);
    const tg = heightAt(ctl.target.x, ctl.target.z);
    if (ctl.target.y < tg + 0.2) ctl.target.y = tg + 0.2;
    if (ctl.target.y > tg + 6) ctl.target.y = tg + 6;
  });

  return (
    <OrbitControls
      ref={ref}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={1.2}
      maxDistance={48}
      maxPolarAngle={1.9}
      minPolarAngle={0.15}
      rotateSpeed={0.55}
      zoomSpeed={0.8}
      panSpeed={0.6}
      screenSpacePanning={false}
      mouseButtons={{ LEFT: gardening ? null : MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: gardening ? MOUSE.ROTATE : MOUSE.PAN }}
      touches={{ ONE: gardening ? null : TOUCH.ROTATE, TWO: TOUCH.DOLLY_ROTATE }}
    />
  );
}

export { HOME, HOME_TARGET };
