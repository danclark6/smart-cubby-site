// Tests for Chemistry Tools: periodic table layout, electron shells, phase diagrams, binding energy.
// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { cleanEvent } from "../netlify/lib/stats-core.mjs";

const sandbox = { Math, Number, String, Object, Array, JSON };
sandbox.window = sandbox;
for (const f of ["elements.js", "chem-logic.js"]) vm.runInNewContext(readFileSync(new URL("../public/chemistry/" + f, import.meta.url), "utf8"), sandbox);
const C = sandbox.ChemLogic;
const E = C.buildElements(sandbox.ELEMENT_ROWS);
const el = (s) => E.find((e) => e.symbol === s);
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
const C2K = (c) => c + 273.15;

test("there are 118 elements, each in its own square", () => {
  assert.equal(E.length, 118);
  assert.equal(new Set(E.map((e) => e.row + "," + e.col)).size, 118);
  for (const e of E) assert.ok(e.col >= 1 && e.col <= 18 && e.row >= 1 && e.row <= 10, e.symbol);
  for (const e of E) assert.ok(C.CATS[e.cat], e.symbol + " has a category");
});

test("groups and periods match the real table", () => {
  const want = { H: [1, 1], He: [18, 1], Li: [1, 2], C: [14, 2], Ne: [18, 2], Na: [1, 3], Cl: [17, 3], K: [1, 4], Sc: [3, 4], Fe: [8, 4], Zn: [12, 4],
    Kr: [18, 4], Ag: [11, 5], Cs: [1, 6], Ba: [2, 6], Hf: [4, 6], Au: [11, 6], Rn: [18, 6], Fr: [1, 7], Rf: [4, 7], Og: [18, 7] };
  for (const [s, [g, p]] of Object.entries(want)) { assert.equal(el(s).group, g, s + " group"); assert.equal(el(s).period, p, s + " period"); }
  assert.equal(el("La").group, null); assert.equal(el("La").row, 9); assert.equal(el("Lr").row, 10);
});

test("electron shells add up and match familiar examples", () => {
  for (const e of E) assert.equal(e.shells.reduce((a, b) => a + b, 0), e.z, e.symbol);
  assert.deepEqual([...el("O").shells], [2, 6]);
  assert.deepEqual([...el("Na").shells], [2, 8, 1]);
  assert.deepEqual([...el("Ca").shells], [2, 8, 8, 2]);
  assert.deepEqual([...el("Fe").shells], [2, 8, 14, 2]);
  assert.equal(el("O").valence, 6); assert.equal(el("Na").valence, 1); assert.equal(el("He").valence, 2);
  assert.equal(el("Ne").valence, 8); assert.equal(el("Fe").valence, null);
});

test("masses read the way textbooks print them", () => {
  assert.equal(C.massText(el("C")), "12.011");
  assert.equal(C.massText(el("H")), "1.008");
  assert.equal(C.massText(el("Tc")), "[" + Math.round(el("Tc").mass) + "]");
  assert.match(C.massText(el("Og")), /^\[\d+\]$/);
});

test("phase diagrams give the real melting, boiling and sublimation points", () => {
  const p = Object.fromEntries(C.PHASES.map((x) => [x.id, x]));
  near(p.water.atOneAtm.melts, C2K(0), 0.02, "water melts");
  near(p.water.atOneAtm.boils, C2K(100), 0.1, "water boils");
  near(p.co2.atOneAtm.sublimes, C2K(-78.5), 0.2, "dry ice sublimes");
  near(p.nitrogen.atOneAtm.boils, C2K(-195.8), 0.2, "nitrogen boils");
  near(p.oxygen.atOneAtm.boils, C2K(-183.0), 0.2, "oxygen boils");
  near(p.methane.atOneAtm.boils, C2K(-161.5), 0.2, "methane boils");
  near(p.ammonia.atOneAtm.boils, C2K(-33.3), 0.2, "ammonia boils");
  near(p.ammonia.atOneAtm.melts, C2K(-77.7), 0.5, "ammonia melts");
  // the liquid–gas line passes through its triple and critical points
  for (const x of C.PHASES) { near(x.vap(x.tp[0]) / x.tp[1], 1, 1e-6, x.id + " triple"); near(x.vap(x.cp[0]) / x.cp[1], 1, 1e-6, x.id + " critical"); }
  // water's vapor pressure at 25 °C is about 3.17 kPa
  near(p.water.vap(C2K(25)), 3169, 100, "water at 25 °C");
});

test("the phase at a point is right", () => {
  const w = C.PHASES.find((x) => x.id === "water"), co2 = C.PHASES.find((x) => x.id === "co2");
  assert.equal(w.phaseAt(C2K(25), C.ATM), "liquid");
  assert.equal(w.phaseAt(C2K(-10), C.ATM), "solid");
  assert.equal(w.phaseAt(C2K(120), C.ATM), "gas");
  assert.equal(w.phaseAt(C2K(-1), 50e6), "liquid", "squeezed ice melts");
  assert.equal(w.phaseAt(C2K(400), 30e6), "supercritical");
  assert.equal(w.phaseAt(C2K(-20), 50), "gas", "ice turns to vapor at very low pressure");
  assert.equal(co2.phaseAt(C2K(-79), C.ATM), "solid");
  assert.equal(co2.phaseAt(C2K(-60), C.ATM), "gas", "no liquid CO₂ at 1 atm");
  assert.equal(co2.phaseAt(C2K(20), 6e6), "liquid", "inside a CO₂ fire extinguisher");
});

test("binding energy peaks at iron and nickel", () => {
  const top = C.NUCLIDES.reduce((a, b) => (b.ba > a.ba ? b : a));
  assert.equal(top.sym + top.A, "Ni62");
  // deuterium + tritium -> helium-4 + neutron releases about 17.6 MeV
  const B = (s, A) => C.NUCLIDES.find((n) => n.sym === s && n.A === A).total;
  near(B("He", 4) - B("H", 2) - B("H", 3), 17.6, 0.05, "D–T fusion");
  // the simple model stays close to the measured values past oxygen
  for (const n of C.NUCLIDES) if (n.A > 16) near(n.ba, C.semf(n.A), 0.25, n.sym + n.A);
});

test("stats accept the chemistry page and its tools", () => {
  assert.deepEqual([...cleanEvent({ e: "view", p: "chemistry" })], ["view", "chemistry"]);
  for (const tool of ["periodic-table", "phase-diagram", "binding-energy"]) assert.deepEqual([...cleanEvent({ e: "ch_use", tool })], ["ch_use", tool]);
  assert.equal(cleanEvent({ e: "ch_use", tool: "nope" }), null);
});
