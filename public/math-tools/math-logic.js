// Math Tools helpers that don't draw anything: angles, radians as fractions of π, and the exact
// sine and cosine values at the special angles. The page loads this file; tests/math-tools.test.mjs checks it.
(function (root) {
  const R2 = "√2/2", R3 = "√3/2";
  // Exact values in the first quadrant; other quadrants reuse these with a sign.
  const FIRST = {
    0: { cos: "1", sin: "0" },
    30: { cos: R3, sin: "1/2" },
    45: { cos: R2, sin: R2 },
    60: { cos: "1/2", sin: R3 },
    90: { cos: "0", sin: "1" },
  };

  // Keep any angle between 0 (included) and 360 (not included).
  function wrap(deg) { const d = ((deg % 360) + 360) % 360; return Math.abs(d - 360) < 1e-9 ? 0 : d; }

  // The angle of a point (x, y) around the origin, measured counterclockwise from the positive x-axis.
  function angleOf(x, y) { return wrap(Math.atan2(y, x) * 180 / Math.PI); }

  // Multiples of 30° and 45°: 0, 30, 45, 60, 90, 120, 135, 150, 180, ...
  const SPECIAL = [];
  for (let d = 0; d < 360; d += 15) if (d % 30 === 0 || d % 45 === 0) SPECIAL.push(d);

  // If the angle is within `within` degrees of a special angle, return that special angle; otherwise null.
  function snap(deg, within) {
    within = within == null ? 3 : within;
    const d = wrap(deg);
    for (const s of SPECIAL.concat([360])) if (Math.abs(d - s) <= within) return s === 360 ? 0 : s;
    return null;
  }

  function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; }

  // Radians written as a fraction of π, for whole-degree angles that make a neat fraction
  // (every special angle does): 150° -> "5π/6", 180° -> "π", 0° -> "0".
  function radiansText(deg) {
    const d = Math.round(wrap(deg));
    if (d === 0) return "0";
    const g = gcd(d, 180), num = d / g, den = 180 / g;
    if (den > 12) return (wrap(deg) * Math.PI / 180).toFixed(2); // e.g. 37° -> "0.65"
    return (num === 1 ? "" : num) + "π" + (den === 1 ? "" : "/" + den);
  }

  // Exact sin and cos at a special angle, e.g. 150° -> {cos: "−√3/2", sin: "1/2"}; null otherwise.
  function exact(deg) {
    const d = wrap(deg);
    if (!SPECIAL.includes(Math.round(d)) || Math.abs(d - Math.round(d)) > 1e-9) return null;
    const q = Math.floor(d / 90) % 4, r = d % 90;
    // reference angle and signs for each quadrant
    let ref, cs, ss;
    if (r === 0) { // on an axis
      const axis = { 0: ["1", "0"], 90: ["0", "1"], 180: ["−1", "0"], 270: ["0", "−1"] }[d];
      return { cos: axis[0], sin: axis[1] };
    }
    if (q === 0) { ref = r; cs = 1; ss = 1; }
    else if (q === 1) { ref = 90 - r; cs = -1; ss = 1; }
    else if (q === 2) { ref = r; cs = -1; ss = -1; }
    else { ref = 90 - r; cs = 1; ss = -1; }
    const v = FIRST[ref];
    return { cos: (cs < 0 ? "−" : "") + v.cos, sin: (ss < 0 ? "−" : "") + v.sin };
  }

  // A decimal for display: 3 places, no "−0.000".
  function dec(v) { const s = (Math.abs(v) < 0.0005 ? 0 : v).toFixed(3); return s.replace("-", "−"); }

  root.MathLogic = { wrap, angleOf, SPECIAL, snap, radiansText, exact, dec };
})(typeof window !== "undefined" ? window : globalThis);
