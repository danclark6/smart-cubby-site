// Chemistry Tools logic: the periodic table layout, electron shells, phase diagrams and nuclear binding energy.
// Shared by the page (window.ChemLogic) and the tests (globalThis.ChemLogic).
(function (root) {
  // ---------- periodic table ----------
  const CATS = {
    alkali: "Alkali metal", alkaline: "Alkaline earth metal", transition: "Transition metal", post: "Post-transition metal",
    metalloid: "Metalloid", nonmetal: "Nonmetal", halogen: "Halogen", noble: "Noble gas", lanthanide: "Lanthanide", actinide: "Actinide",
  };
  const PERIOD_STARTS = [1, 3, 11, 19, 37, 55, 87, 119];

  function periodOf(z) { let p = 0; while (z >= PERIOD_STARTS[p + 1]) p++; return p + 1; }
  function isF(z) { return (z >= 57 && z <= 71) || (z >= 89 && z <= 103); }

  // Group 1–18, or null for the lanthanides and actinides (they sit in their own rows).
  function groupOf(z) {
    if (z === 1) return 1;
    if (z === 2) return 18;
    if (isF(z)) return null;
    const p = periodOf(z), i = z - PERIOD_STARTS[p - 1]; // position within the period, from 0
    const len = PERIOD_STARTS[p] - PERIOD_STARTS[p - 1];
    if (len === 8) return i < 2 ? i + 1 : i + 11;          // periods 2–3: groups 1, 2, 13–18
    if (len === 18) return i + 1;                           // periods 4–5
    // periods 6–7: 2 s-block, then 15 f-block (handled above), then groups 4–18
    return i < 2 ? i + 1 : i - 13;
  }

  // Where each element sits in the drawn table: rows 1–7 for the main table, 9–10 for the f-block rows.
  function cellOf(z) {
    if (isF(z)) { const first = z <= 71 ? 57 : 89; return { row: z <= 71 ? 9 : 10, col: 3 + (z - first) }; }
    return { row: periodOf(z), col: groupOf(z) };
  }

  const CORES = { He: "1s2", Ne: "[He] 2s2 2p6", Ar: "[Ne] 3s2 3p6", Kr: "[Ar] 4s2 3d10 4p6", Xe: "[Kr] 5s2 4d10 5p6", Rn: "[Xe] 6s2 4f14 5d10 6p6" };
  // Every orbital in a configuration, with the noble-gas core written out: [[n, letter, count], ...]
  function fullOrbitals(config) {
    let c = config;
    for (let i = 0; i < 6 && /\[/.test(c); i++) c = c.replace(/\[(\w+)\]/g, (m, g) => " " + CORES[g] + " ");
    const out = [];
    for (const part of c.trim().split(/\s+/)) {
      const m = /^(\d)([spdf])(\d+)$/.exec(part);
      if (m) out.push([+m[1], m[2], +m[3]]);
    }
    return out;
  }
  // Electrons in each shell (n = 1, 2, 3 ...), e.g. oxygen -> [2, 6]
  function shells(config) {
    const s = [];
    for (const [n, , k] of fullOrbitals(config)) s[n - 1] = (s[n - 1] || 0) + k;
    for (let i = 0; i < s.length; i++) s[i] = s[i] || 0;
    return s;
  }
  // Valence electrons for main-group elements; null where it isn't a single simple number.
  function valence(z) {
    const g = groupOf(z);
    if (g === null || (g >= 3 && g <= 12)) return null;
    if (z === 2) return 2;
    return g <= 2 ? g : g - 10;
  }

  function buildElements(rows) {
    return rows.map((r, i) => {
      const z = i + 1, cell = cellOf(z);
      return {
        z, symbol: r[0], name: r[1], mass: r[2], cat: r[3], config: r[4], predicted: !!r[5],
        en: r[6], radius: r[7], ie: r[8], state: r[9], period: periodOf(z), group: groupOf(z), row: cell.row, col: cell.col,
        shells: shells(r[4]), valence: valence(z),
      };
    });
  }

  // Mass shown the way textbooks do: 4 significant decimals at most; whole numbers in brackets for elements
  // with no stable form (their "mass" is the most stable isotope's).
  function massText(el) {
    if (el.z >= 104 || [43, 61, 84, 85, 86, 87, 88, 89, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103].includes(el.z)) return "[" + Math.round(el.mass) + "]";
    return String(Math.round(el.mass * 1000) / 1000);
  }

  // ---------- phase diagrams ----------
  // Measured points: triple point, critical point, and one more point on the liquid–gas line (usually the normal
  // boiling point). The liquid–gas line is fit exactly through those three. Temperatures in kelvin, pressures in pascals.
  const R = 8.314462618;
  const ATM = 101325;
  const SUBSTANCES = [
    { id: "water", name: "Water", formula: "H₂O", tp: [273.16, 611.657], cp: [647.096, 22.064e6], vp: [373.124, ATM], hfus: 6010, melt: -13.5e6,
      note: "Water's melting line tilts backwards: squeeze ice hard enough and it melts. That's because ice is less dense than liquid water (it floats)." },
    { id: "co2", name: "Carbon dioxide", formula: "CO₂", tp: [216.58, 518000], cp: [304.13, 7.3773e6], vp: [273.15, 3.4851e6], sub: [194.686, ATM], melt: 4.7e6,
      note: "Its triple point is above 1 atmosphere, so at normal air pressure solid CO₂ (dry ice) skips the liquid and turns straight into gas." },
    { id: "nitrogen", name: "Nitrogen", formula: "N₂", tp: [63.151, 12523], cp: [126.192, 3.3958e6], vp: [77.355, ATM], hfus: 720, melt: 4.5e6,
      note: "Most of the air you breathe. It boils at −196 °C, so liquid nitrogen boils away fast at room temperature." },
    { id: "oxygen", name: "Oxygen", formula: "O₂", tp: [54.361, 146.33], cp: [154.581, 5.043e6], vp: [90.188, ATM], hfus: 444, melt: 5e6,
      note: "Liquid oxygen is pale blue. Its triple point pressure is tiny, about 1/700 of an atmosphere." },
    { id: "methane", name: "Methane", formula: "CH₄", tp: [90.694, 11696], cp: [190.564, 4.5992e6], vp: [111.667, ATM], hfus: 940, melt: 2.5e6,
      note: "Natural gas. Ships carry it as a liquid at about −162 °C, where it takes up 600 times less space." },
    { id: "ammonia", name: "Ammonia", formula: "NH₃", tp: [195.49, 6060], cp: [405.4, 11.333e6], vp: [239.82, ATM], hfus: 5660, melt: 10e6,
      note: "Ammonia's liquid range is close to room conditions, which is why it was an early refrigerator coolant." },
  ];

  function solve3(m, v) { // Cramer's rule for a 3×3 system
    const d = (a) => a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) - a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0]) + a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]);
    const D = d(m);
    return [0, 1, 2].map((k) => d(m.map((row, i) => row.map((x, j) => (j === k ? v[i] : x)))) / D);
  }

  function makePhase(s) {
    const [Tt, Pt] = s.tp, [Tc, Pc] = s.cp;
    // liquid–gas: ln P = a + b/T + c ln T, exact through the three measured points
    const pts = [s.tp, s.vp, s.cp];
    const [a, b, c] = solve3(pts.map(([T]) => [1, 1 / T, Math.log(T)]), pts.map(([, P]) => Math.log(P)));
    const vap = (T) => Math.exp(a + b / T + c * Math.log(T));
    const hvap = (T) => R * (-b + c * T); // J/mol, from the slope of the line (Clausius–Clapeyron)
    // solid–gas: Clausius–Clapeyron from the triple point
    const hsub = s.sub ? R * Math.log(Pt / s.sub[1]) / (1 / s.sub[0] - 1 / Tt) : hvap(Tt) + s.hfus;
    const sub = (T) => Pt * Math.exp(-(hsub / R) * (1 / T - 1 / Tt));
    // solid–liquid: a straight line from the triple point (approximate slope)
    const meltT = (P) => Tt + (P - Pt) / s.melt;
    const meltP = (T) => Pt + s.melt * (T - Tt);
    function boundary(T) { return T < Tt ? sub(T) : T <= Tc ? vap(T) : Pc; }
    function phaseAt(T, P) {
      if (P <= boundary(T)) return "gas";
      if (T < meltT(P)) return "solid";
      if (T >= Tc && P >= Pc) return "supercritical";
      return "liquid";
    }
    function findT(f, P, lo, hi) { for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (f(m) < P) lo = m; else hi = m; } return (lo + hi) / 2; }
    // what happens at 1 atmosphere
    const atOneAtm = Pt > ATM
      ? { sublimes: findT(sub, ATM, Tt * 0.3, Tt) }
      : { melts: meltT(ATM), boils: findT(vap, ATM, Tt, Tc) };
    return { ...s, vap, sub, meltT, meltP, boundary, phaseAt, hvap, hsub, atOneAtm };
  }
  const PHASES = SUBSTANCES.map(makePhase);

  const PHASE_WORDS = {
    solid: "Solid", liquid: "Liquid", gas: "Gas",
    supercritical: "Supercritical fluid",
  };

  // ---------- nuclear binding energy ----------
  // Binding energy per nucleon (MeV), from measured atomic masses (Atomic Mass Evaluation). [symbol, A, B/A]
  const NUCLIDES = [
    ["H", 2, 1.112], ["H", 3, 2.827], ["He", 3, 2.573], ["He", 4, 7.074], ["Li", 6, 5.332], ["Li", 7, 5.606], ["Be", 9, 6.463],
    ["B", 10, 6.475], ["B", 11, 6.928], ["C", 12, 7.680], ["N", 14, 7.476], ["O", 16, 7.976], ["F", 19, 7.779], ["Ne", 20, 8.032],
    ["Na", 23, 8.112], ["Mg", 24, 8.261], ["Al", 27, 8.332], ["Si", 28, 8.448], ["P", 31, 8.481], ["S", 32, 8.493], ["Cl", 35, 8.520],
    ["Ar", 40, 8.595], ["Ca", 40, 8.551], ["Ti", 48, 8.723], ["Cr", 52, 8.776], ["Fe", 56, 8.790], ["Ni", 62, 8.795], ["Cu", 63, 8.752],
    ["Zn", 64, 8.736], ["Kr", 84, 8.717], ["Sr", 88, 8.733], ["Zr", 90, 8.710], ["Mo", 98, 8.635], ["Ag", 107, 8.554], ["Sn", 120, 8.505],
    ["I", 127, 8.445], ["Xe", 132, 8.428], ["Ba", 138, 8.393], ["Nd", 142, 8.346], ["Gd", 158, 8.202], ["Er", 166, 8.142], ["W", 184, 8.005],
    ["Pt", 195, 7.927], ["Au", 197, 7.916], ["Hg", 202, 7.897], ["Pb", 208, 7.867], ["Bi", 209, 7.848], ["Rn", 222, 7.695], ["Ra", 226, 7.662],
    ["Th", 232, 7.615], ["U", 235, 7.591], ["U", 238, 7.570], ["Pu", 239, 7.560],
  ].map(([sym, A, ba]) => ({ sym, A, ba, total: ba * A }));

  // The "liquid drop" model's prediction (semi-empirical mass formula), for the smooth comparison curve.
  // Z for a given A is the most stable one the model predicts.
  function semf(A) {
    const Z = A / (1.98 + 0.0155 * Math.pow(A, 2 / 3));
    const av = 15.75, as = 17.8, ac = 0.711, aa = 23.7;
    const B = av * A - as * Math.pow(A, 2 / 3) - ac * Z * (Z - 1) / Math.pow(A, 1 / 3) - aa * Math.pow(A - 2 * Z, 2) / A;
    return B / A;
  }

  root.ChemLogic = { CATS, periodOf, groupOf, cellOf, shells, valence, buildElements, massText, SUBSTANCES, PHASES, PHASE_WORDS, ATM, NUCLIDES, semf };
})(typeof window !== "undefined" ? window : globalThis);
