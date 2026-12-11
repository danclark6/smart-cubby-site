// Tests for Math Tools: angles, radians as fractions of π, and exact sine/cosine values.
// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { cleanEvent } from "../netlify/lib/stats-core.mjs";

const sandbox = { Math, Number, String, Object, Array };
sandbox.window = sandbox;
vm.runInNewContext(readFileSync(new URL("../public/math-tools/math-logic.js", import.meta.url), "utf8"), sandbox);
const { wrap, angleOf, SPECIAL, snap, radiansText, exact, dec } = sandbox.MathLogic;

// Turn an exact value like "−√3/2" back into a number, to check it against Math.cos / Math.sin.
function value(s) {
  const neg = s.startsWith("−"), body = neg ? s.slice(1) : s;
  const m = /^(√(\d))?(\d*)(?:\/(\d+))?$/.exec(body);
  let v = m[1] ? Math.sqrt(+m[2]) : 1;
  if (m[3]) v *= +m[3];
  if (m[4]) v /= +m[4];
  return neg ? -v : v;
}

test("angles wrap into 0–360 and come from a point's position", () => {
  assert.equal(wrap(370), 10); assert.equal(wrap(-30), 330); assert.equal(wrap(360), 0);
  assert.ok(Math.abs(angleOf(0, 1) - 90) < 1e-9);
  assert.ok(Math.abs(angleOf(-1, 0) - 180) < 1e-9);
  assert.ok(Math.abs(angleOf(0, -1) - 270) < 1e-9);
  assert.ok(Math.abs(angleOf(1, -0.0001) - 360) < 0.01 || angleOf(1, -0.0001) > 359.9);
});

test("the 16 special angles: multiples of 30° and 45°", () => {
  assert.deepEqual([...SPECIAL], [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330]);
});

test("exact sin and cos are right at every special angle, in every quadrant", () => {
  for (const d of SPECIAL) {
    const e = exact(d), r = d * Math.PI / 180;
    assert.ok(e, d + "° has exact values");
    assert.ok(Math.abs(value(e.cos) - Math.cos(r)) < 1e-12, `cos ${d}° = ${e.cos}`);
    assert.ok(Math.abs(value(e.sin) - Math.sin(r)) < 1e-12, `sin ${d}° = ${e.sin}`);
  }
  assert.deepEqual({ ...exact(150) }, { cos: "−√3/2", sin: "1/2" });
  assert.deepEqual({ ...exact(225) }, { cos: "−√2/2", sin: "−√2/2" });
  assert.deepEqual({ ...exact(300) }, { cos: "1/2", sin: "−√3/2" });
  assert.equal(exact(37), null);
  assert.equal(exact(30.5), null);
});

test("radians as fractions of π", () => {
  const want = { 0: "0", 30: "π/6", 45: "π/4", 60: "π/3", 90: "π/2", 120: "2π/3", 135: "3π/4", 150: "5π/6", 180: "π",
    210: "7π/6", 225: "5π/4", 240: "4π/3", 270: "3π/2", 300: "5π/3", 315: "7π/4", 330: "11π/6" };
  for (const [d, r] of Object.entries(want)) assert.equal(radiansText(+d), r, d + "°");
  assert.equal(radiansText(37), "0.65", "other angles as a decimal");
  assert.equal(radiansText(20), "π/9", "whole degrees that make a neat fraction are shown that way");
});

test("snapping to a special angle only happens when close", () => {
  assert.equal(snap(31.5), 30); assert.equal(snap(358.5), 0); assert.equal(snap(136), 135);
  assert.equal(snap(38), null); assert.equal(snap(100), null);
  assert.equal(snap(33, 1), null, "a tighter snap distance");
});

test("decimals: three places, real minus signs, no −0.000", () => {
  assert.equal(dec(Math.cos(Math.PI / 2)), "0.000");
  assert.equal(dec(-0.8660254), "−0.866");
  assert.equal(dec(0.5), "0.500");
});

test("usage counts accept Math Tools", () => {
  assert.deepEqual(cleanEvent({ e: "view", p: "math-tools" }), ["view", "math-tools"]);
  assert.deepEqual(cleanEvent({ e: "view", p: "how-its-built" }), ["view", "how-its-built"]);
  assert.deepEqual(cleanEvent({ e: "mt_use", tool: "unit-circle" }), ["mt_use", "unit-circle"]);
  assert.equal(cleanEvent({ e: "mt_use", tool: "nope" }), null);
});

// ---- Matrices ----
const sb2 = { Math, Number, String, Object, Array };
sb2.window = sb2;
vm.runInNewContext(readFileSync(new URL("../public/math-tools/linalg-logic.js", import.meta.url), "utf8"), sb2);
const LA = sb2.LinAlg;
const close = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;
// check that v really is an eigenvector: M v = λ v
function isEigen(m, value, v) { const [x, y] = LA.apply(m, v[0], v[1]); return close(x, value * v[0], 1e-9) && close(y, value * v[1], 1e-9); }

test("matrices: î and ĵ land on the columns, and points move the way the matrix says", () => {
  const m = [2, 1, 0, 3];
  assert.deepEqual([...LA.apply(m, 1, 0)], [2, 0], "î -> first column");
  assert.deepEqual([...LA.apply(m, 0, 1)], [1, 3], "ĵ -> second column");
  assert.deepEqual([...LA.apply(m, 2, -1)], [3, -3]);
});

test("matrices: determinant is the area change, negative when flipped, zero when squashed", () => {
  assert.equal(LA.det([2, 0, 0, 2]), 4);
  assert.equal(LA.det([-1, 0, 0, 1]), -1);
  assert.equal(LA.det([1, 2, 0.5, 1]), 0);
  assert.equal(LA.det([1, 1, 0, 1]), 1, "shear keeps area");
});

test("matrices: B·A means do A first, and order matters", () => {
  const rot = [0, -1, 1, 0], stretch = [2, 0, 0, 1];
  const BA = LA.product(stretch, rot), AB = LA.product(rot, stretch);
  const p = [1, 0];
  const stepByStep = LA.apply(stretch, ...LA.apply(rot, ...p));
  assert.deepEqual([...LA.apply(BA, ...p)], [...stepByStep]);
  assert.notDeepEqual([...BA], [...AB], "rotate-then-stretch is not stretch-then-rotate");
  assert.ok(close(LA.det(BA), LA.det(rot) * LA.det(stretch)), "det(BA) = det(B)·det(A)");
});

test("matrices: animation passes smoothly from the identity to the matrix", () => {
  assert.deepEqual([...LA.lerp(LA.I, [3, 1, 0, 2], 0)], [1, 0, 0, 1]);
  assert.deepEqual([...LA.lerp(LA.I, [3, 1, 0, 2], 1)], [3, 1, 0, 2]);
  assert.deepEqual([...LA.lerp(LA.I, [3, 1, 0, 2], 0.5)], [2, 0.5, 0, 1.5]);
});

test("eigenvectors: two directions, each really just stretched", () => {
  for (const m of [[2, 0, 0, 1], [2, 1, 1, 2], [1, 2, 0.5, 1], [3, 1, 0, 2], [0, 1, 1, 0], [4, -2, 1, 1]]) {
    const e = LA.eigen(m);
    assert.equal(e.kind, "two", JSON.stringify(m));
    for (const { value, vector } of e.pairs) assert.ok(isEigen(m, value, vector), `${JSON.stringify(m)}: λ=${value}, v=${vector}`);
    assert.ok(close(e.pairs[0].value * e.pairs[1].value, LA.det(m), 1e-9), "λ1·λ2 = det");
  }
  const s = LA.eigen([2, 1, 1, 2]);
  assert.ok(close(s.pairs[0].value, 3) && close(s.pairs[1].value, 1));
  const r = LA.eigen([0, 1, 1, 0]); // reflection over y = x
  assert.ok(close(r.pairs[0].value, 1) && close(r.pairs[1].value, -1), "a mirror keeps one line and flips the other");
});

test("eigenvectors: rotations have none, the identity and scalings have every direction, a shear has one", () => {
  assert.equal(LA.eigen([0, -1, 1, 0]).kind, "none");
  assert.equal(LA.eigen(LA.PRESETS.find((p) => p.id === "rot45").m).kind, "none");
  assert.equal(LA.eigen([1, 0, 0, 1]).kind, "all");
  assert.equal(LA.eigen([2, 0, 0, 2]).kind, "all");
  const sh = LA.eigen([1, 1, 0, 1]);
  assert.equal(sh.kind, "one"); assert.deepEqual([...sh.pairs[0].vector], [1, 0]); assert.equal(sh.pairs[0].value, 1);
  const flat = LA.eigen([1, 0, 0, 0]);
  assert.equal(flat.kind, "two"); assert.ok(flat.pairs.some((p) => p.value === 0), "flattening has an eigenvalue of 0");
});

test("matrices: numbers display neatly", () => {
  assert.equal(LA.num(0.70710678), "0.71");
  assert.equal(LA.num(-1), "−1");
  assert.equal(LA.num(-0.001), "0");
  assert.equal(LA.num(2), "2");
});

test("usage counts accept the Matrices tool", () => {
  assert.deepEqual(cleanEvent({ e: "mt_use", tool: "matrices" }), ["mt_use", "matrices"]);
});
