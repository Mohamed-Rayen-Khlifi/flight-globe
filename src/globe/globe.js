import Globe from 'globe.gl';

const IDLE_RESUME_MS = 8000;

export function initGlobe(el) {
  const globe = new Globe(el)
    .globeImageUrl('/textures/blue-marble.jpg')
    .bumpImageUrl('/textures/topology.png')
    .backgroundImageUrl('/textures/night-sky.png')
    .showAtmosphere(true)
    .atmosphereColor('lightskyblue')
    .atmosphereAltitude(0.18);

  globe.renderer().setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const controls = globe.controls();
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.35;
  controls.minDistance = 130; // can't enter the sphere
  controls.maxDistance = 800; // can't lose it

  // Pause auto-rotate on interaction, resume after idle.
  let idleTimer = null;
  el.addEventListener('pointerdown', () => {
    controls.autoRotate = false;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => (controls.autoRotate = true), IDLE_RESUME_MS);
  });

  window.addEventListener('resize', () => {
    globe.width(window.innerWidth).height(window.innerHeight);
  });

  return globe;
}
