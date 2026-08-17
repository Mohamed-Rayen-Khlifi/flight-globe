import Globe from 'globe.gl';
import * as THREE from 'three';

const IDLE_RESUME_MS = 8000;

// Google-Maps-ish palette on a space background
const COLORS = {
  ocean: '#9ec9e8',
  land: '#f1efe9',
  border: 'rgba(120, 118, 110, 0.55)',
  countryLabel: '#7a7a72',
  capitalLabel: '#3c3c38',
  cityLabel: '#6e6e66',
};

export function initGlobe(el, mapData) {
  const globe = new Globe(el)
    .backgroundImageUrl('/textures/night-sky.png')
    .showAtmosphere(true)
    .atmosphereColor('#88bfff')
    .atmosphereAltitude(0.16);

  globe.globeMaterial(new THREE.MeshLambertMaterial({ color: COLORS.ocean }));
  globe.renderer().setPixelRatio(Math.min(window.devicePixelRatio, 2));

  if (mapData?.countries) {
    globe
      .polygonsData(mapData.countries.features)
      .polygonCapColor(() => COLORS.land)
      .polygonSideColor(() => 'rgba(0,0,0,0)')
      .polygonStrokeColor(() => COLORS.border)
      .polygonAltitude(0.006)
      .polygonsTransitionDuration(0)
      .polygonLabel(({ properties: p }) => `<div style="font-size:12px"><b>${p.name}</b></div>`);
  }

  if (mapData?.places) initLabels(globe, mapData);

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

// Zoom-tiered labels. Every label gets a maxAlt — the highest camera
// altitude at which it is visible — so big countries appear from space and
// microstates/cities only when zoomed in. This is the poor man's version of
// Google Maps' label collision engine: density control by importance.
function initLabels(globe, mapData) {
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  const countryLabels = mapData.countries.features
    .filter((f) => f.properties.labelLat != null)
    .map((f) => {
      const a = f.properties.area;
      const maxAlt = a > 2e6 ? 9 : a > 5e5 ? 2.8 : a > 1.5e5 ? 1.4 : a > 4e4 ? 0.7 : 0.28;
      // font size grows with country area
      const size = clamp(0.65 + 0.28 * Math.log10(Math.max(a, 1e4) / 1e4), 0.7, 2.2);
      return {
        kind: 'country',
        text: f.properties.name.toUpperCase(),
        lat: f.properties.labelLat,
        lng: f.properties.labelLng,
        maxAlt,
        size,
      };
    });

  const placeLabels = mapData.places.map((p) => {
    const maxAlt = p.cap
      ? p.rank <= 1 ? 1.0 : p.rank <= 3 ? 0.65 : p.rank <= 5 ? 0.4 : 0.25
      : p.rank <= 1 ? 0.55 : p.rank <= 4 ? 0.38 : 0.22;
    return {
      kind: p.cap ? 'capital' : 'city',
      text: p.name,
      lat: p.lat,
      lng: p.lng,
      maxAlt,
      size: p.cap ? 0.55 : 0.45,
    };
  });

  const all = [...countryLabels, ...placeLabels];
  const thresholds = [...new Set(all.map((l) => l.maxAlt))].sort((a, b) => b - a);

  globe
    .labelText('text')
    .labelSize('size')
    .labelColor((d) => COLORS[`${d.kind}Label`] ?? COLORS.cityLabel)
    .labelDotRadius((d) => (d.kind === 'capital' ? 0.14 : d.kind === 'city' ? 0.09 : 0))
    .labelAltitude(0.009)
    .labelResolution(2)
    .labelsTransitionDuration(0);

  let lastBucket = null;
  const applyTier = (altitude) => {
    const bucket = thresholds.filter((t) => altitude <= t).length;
    if (bucket !== lastBucket) {
      lastBucket = bucket;
      globe.labelsData(all.filter((l) => altitude <= l.maxAlt));
    }
  };
  applyTier(2.5);
  globe.onZoom(({ altitude }) => applyTier(altitude));
}
