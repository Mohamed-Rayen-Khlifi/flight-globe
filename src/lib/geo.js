// Pure spherical geometry. Points are {lat, lon} in degrees.
const R_KM = 6371;
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

export function haversineKm(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R_KM * Math.asin(Math.sqrt(s));
}

// Great-circle midpoint via cartesian average.
export function midpoint(a, b) {
  const la1 = rad(a.lat), lo1 = rad(a.lon);
  const la2 = rad(b.lat), lo2 = rad(b.lon);
  const x = Math.cos(la1) * Math.cos(lo1) + Math.cos(la2) * Math.cos(lo2);
  const y = Math.cos(la1) * Math.sin(lo1) + Math.cos(la2) * Math.sin(lo2);
  const z = Math.sin(la1) + Math.sin(la2);
  return {
    lat: deg(Math.atan2(z, Math.sqrt(x * x + y * y))),
    lon: deg(Math.atan2(y, x)),
  };
}
