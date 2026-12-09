// Matrix math for the Math Tools "Matrices" tool: 2×2 matrices acting on the plane.
// A matrix is [a, b, c, d], meaning
//   | a  b |      first column (a, c) is where î = (1, 0) lands,
//   | c  d |      second column (b, d) is where ĵ = (0, 1) lands.
// The page loads this file; tests/math-tools.test.mjs checks it.
(function (root) {
  const EPS = 1e-9;
  const I = [1, 0, 0, 1];

  function apply(m, x, y) { return [m[0] * x + m[1] * y, m[2] * x + m[3] * y]; }
  // product(B, A): do A first, then B. (B·A)
  function product(B, A) {
    return [B[0] * A[0] + B[1] * A[2], B[0] * A[1] + B[1] * A[3], B[2] * A[0] + B[3] * A[2], B[2] * A[1] + B[3] * A[3]];
  }
  function det(m) { return m[0] * m[3] - m[1] * m[2]; }
  // in-between matrix for animation: t = 0 gives `from`, t = 1 gives `to`
  function lerp(from, to, t) { return from.map((v, i) => v + (to[i] - v) * t); }

  function unit(x, y) { const n = Math.hypot(x, y); return [x / n, y / n]; }
  // the same direction, pointing into the right half (or up), so results are stable and easy to read
  function tidy(v) { let [x, y] = v; if (x < -EPS || (Math.abs(x) <= EPS && y < 0)) { x = -x; y = -y; } return [x + 0, y + 0]; }

  // Eigenvectors: directions that the matrix only stretches (or flips), without turning.
  // Returns {kind: "two" | "one" | "all" | "none", pairs: [{value, vector}], complex?: [re, im]}
  function eigen(m) {
    const [a, b, c, d] = m;
    const tr = a + d, dt = det(m), disc = (tr * tr) / 4 - dt;
    const scale = Math.max(1, Math.abs(a), Math.abs(b), Math.abs(c), Math.abs(d));
    const tol = 1e-9 * scale * scale;
    if (disc < -tol) return { kind: "none", pairs: [], complex: [tr / 2, Math.sqrt(-disc)] };
    const vecFor = (lam) => {
      if (Math.abs(b) > EPS) return tidy(unit(b, lam - a));
      if (Math.abs(c) > EPS) return tidy(unit(lam - d, c));
      return Math.abs(lam - a) <= Math.abs(lam - d) ? [1, 0] : [0, 1]; // diagonal matrix
    };
    if (Math.abs(disc) <= tol) {
      const lam = tr / 2;
      if (Math.abs(b) <= EPS && Math.abs(c) <= EPS && Math.abs(a - d) <= EPS) return { kind: "all", pairs: [{ value: lam, vector: null }] };
      return { kind: "one", pairs: [{ value: lam, vector: vecFor(lam) }] };
    }
    const s = Math.sqrt(disc);
    const l1 = tr / 2 + s, l2 = tr / 2 - s;
    return { kind: "two", pairs: [{ value: l1, vector: vecFor(l1) }, { value: l2, vector: vecFor(l2) }] };
  }

  // Short number text for display: up to 2 decimals, no "−0", real minus sign.
  function num(v) {
    let r = Math.round(v * 100) / 100;
    if (Object.is(r, -0) || Math.abs(r) < 0.005) r = 0;
    return String(r).replace("-", "−");
  }

  const PRESETS = [
    { id: "identity", name: "Do nothing", m: [1, 0, 0, 1], about: "The identity: every point stays where it is." },
    { id: "rot90", name: "Rotate 90°", m: [0, -1, 1, 0], about: "Turns everything a quarter turn counterclockwise." },
    { id: "rot45", name: "Rotate 45°", m: [Math.SQRT1_2, -Math.SQRT1_2, Math.SQRT1_2, Math.SQRT1_2], about: "An eighth of a turn. The numbers are cos 45° and sin 45°." },
    { id: "scale2", name: "Scale ×2", m: [2, 0, 0, 2], about: "Everything twice as far from the center. Areas get 4× bigger." },
    { id: "stretch", name: "Stretch sideways", m: [2, 0, 0, 1], about: "Doubles x, leaves y alone." },
    { id: "shear", name: "Shear", m: [1, 1, 0, 1], about: "Slides each row sideways by its height, like pushing a deck of cards." },
    { id: "mirror", name: "Mirror", m: [-1, 0, 0, 1], about: "Reflects across the y-axis. The F comes out backwards." },
    { id: "swap", name: "Reflect over y = x", m: [0, 1, 1, 0], about: "Swaps x and y." },
    { id: "flatten", name: "Flatten", m: [1, 0, 0, 0], about: "Squashes everything onto the x-axis. Can't be undone." },
  ];

  root.LinAlg = { I, apply, product, det, lerp, eigen, num, PRESETS };
})(typeof window !== "undefined" ? window : globalThis);
