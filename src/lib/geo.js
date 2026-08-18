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

// Sample n+1 points along the great circle from a to b (slerp on the unit
// sphere). Longitudes are unwrapped so consecutive points never jump across
// the antimeridian — safe to feed straight into a 2D polyline.
export function greatCirclePoints(a, b, n = 64) {
  return bowedGreatCirclePoints(a, b, n, 0);
}

// Same arc, bowed sideways so coincident routes (out + return, repeats) can
// be told apart. Each point is pushed along the great-circle plane normal,
// scaled by sin(pi*t) — endpoints stay pinned. `bow` is a fraction of the
// arc's angular length; its sign picks the side, and reversing a/b flips the
// normal, so the same sign bows opposite traversal directions apart.
export function bowedGreatCirclePoints(a, b, n = 64, bow = 0) {
  const toVec = (p) => {
    const la = rad(p.lat), lo = rad(p.lon);
    return [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)];
  };
  const [va, vb] = [toVec(a), toVec(b)];
  const dot = Math.min(1, Math.max(-1, va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2]));
  const omega = Math.acos(dot);
  let normal = [0, 0, 0];
  if (bow && omega > 1e-9) {
    const cx = va[1] * vb[2] - va[2] * vb[1];
    const cy = va[2] * vb[0] - va[0] * vb[2];
    const cz = va[0] * vb[1] - va[1] * vb[0];
    const len = Math.hypot(cx, cy, cz) || 1;
    const amp = bow * omega;
    normal = [(cx / len) * amp, (cy / len) * amp, (cz / len) * amp];
  }

  const pts = [];
  let prevLon = null;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    let v;
    if (omega < 1e-9) {
      v = va; // identical (or numerically equal) endpoints
    } else {
      const s0 = Math.sin((1 - t) * omega) / Math.sin(omega);
      const s1 = Math.sin(t * omega) / Math.sin(omega);
      const w = Math.sin(Math.PI * t);
      v = [
        s0 * va[0] + s1 * vb[0] + w * normal[0],
        s0 * va[1] + s1 * vb[1] + w * normal[1],
        s0 * va[2] + s1 * vb[2] + w * normal[2],
      ];
      const norm = Math.hypot(v[0], v[1], v[2]);
      v = [v[0] / norm, v[1] / norm, v[2] / norm];
    }
    const lat = deg(Math.atan2(v[2], Math.sqrt(v[0] * v[0] + v[1] * v[1])));
    let lon = deg(Math.atan2(v[1], v[0]));
    if (prevLon != null) {
      while (lon - prevLon > 180) lon -= 360;
      while (lon - prevLon < -180) lon += 360;
    }
    prevLon = lon;
    pts.push({ lat, lon });
  }
  return pts;
}

// Initial bearing from a to b in degrees (0 = north, 90 = east).
export function bearingDeg(a, b) {
  const la1 = rad(a.lat), la2 = rad(b.lat);
  const dLon = rad(b.lon - a.lon);
  const y = Math.sin(dLon) * Math.cos(la2);
  const x = Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(dLon);
  return (deg(Math.atan2(y, x)) + 360) % 360;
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
