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
  assert.deepEqual(cleanEvent({ e: "mt_use", tool: "unit-circle" }), ["mt_use", "unit-circle"]);
  assert.equal(cleanEvent({ e: "mt_use", tool: "nope" }), null);
});
