// Sun position + day/night terminator. Pure math, no deps.
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

// Subsolar point (where the sun is directly overhead) for a given Date.
// Low-precision solar position (NOAA-style) — plenty for a shaded overlay.
export function subsolarPoint(date) {
  const ms = date.getTime();
  const jd = ms / 86400000 + 2440587.5; // Julian date
  const n = jd - 2451545.0; // days since J2000
  const L = (280.46 + 0.9856474 * n) % 360; // mean longitude
  const g = rad((357.528 + 0.9856003 * n) % 360); // mean anomaly
  const lambda = rad(L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)); // ecliptic lon
  const eps = rad(23.439 - 0.0000004 * n); // obliquity

  const decl = Math.asin(Math.sin(eps) * Math.sin(lambda)); // declination
  // equation of time (minutes), approximation
  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(g) -
      0.032077 * Math.sin(g) -
      0.014615 * Math.cos(2 * g) -
      0.040849 * Math.sin(2 * g));

  const utcHours = (ms % 86400000) / 3600000;
  // solar noon happens at lon where local solar time = 12
  let lon = -15 * (utcHours - 12 + eqTime / 60);
  lon = ((lon + 540) % 360) - 180; // normalize to [-180, 180)
  return { lat: deg(decl), lon };
}

// GeoJSON polygon covering the night hemisphere.
// Terminator = all points 90° from the subsolar point; polygon closes over
// the pole opposite the sun.
export function nightPolygon(date, steps = 180) {
  const sun = subsolarPoint(date);
  const sunLat = rad(sun.lat);

  const ring = [];
  for (let i = 0; i <= steps; i++) {
    // walk the terminator by hour angle around the antisolar point
    const ha = rad((i / steps) * 360 - 180);
    const lat = deg(Math.atan(-Math.cos(ha) / Math.tan(sunLat || 1e-9)));
    let lon = sun.lon + deg(ha) + 180;
    lon = ((lon + 540) % 360) - 180;
    ring.push([lon, lat]);
  }
  ring.sort((a, b) => a[0] - b[0]);

  // close over the dark pole
  const poleLat = sun.lat > 0 ? -90 : 90;
  const coords = [
    [-180, ring[0][1]],
    ...ring,
    [180, ring[ring.length - 1][1]],
    [180, poleLat],
    [-180, poleLat],
    [-180, ring[0][1]],
  ];

  return {
    type: 'Feature',
    geometry: { type: 'Polygon', coordinates: [coords] },
    properties: {},
  };
}
