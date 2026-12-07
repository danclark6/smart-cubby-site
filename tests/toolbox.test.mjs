// Tests for the Toolbox: calculator math, tuner pitch finding, and usage counts.
// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { cleanEvent } from "../netlify/lib/stats-core.mjs";

function load(file, name) {
  const sandbox = { Math, Number, Float32Array, Error, String, Object };
  sandbox.window = sandbox;
  vm.runInNewContext(readFileSync(new URL("../public/toolbox/" + file, import.meta.url), "utf8"), sandbox);
  return sandbox[name];
}
const { evaluate, format } = load("calc-logic.js", "ToolboxCalc");
const { detectPitch, noteFor } = load("tuner-logic.js", "ToolboxTuner");
const calc = (s, o) => format(evaluate(s, o));

test("calculator: everyday math and order of operations", () => {
  assert.equal(calc("2+3×4"), "14");
  assert.equal(calc("(2+3)×4"), "20");
  assert.equal(calc("10÷4"), "2.5");
  assert.equal(calc("7−10"), "-3");
  assert.equal(calc("-3^2"), "-9", "minus applies after the power, like on paper");
  assert.equal(calc("2^3^2"), "512", "powers stack from the right");
  assert.equal(calc("0.1+0.2"), "0.3", "no 0.30000000000000004");
  assert.equal(calc("1/3×3"), "1");
});

test("calculator: percent, factorial, roots and constants", () => {
  assert.equal(calc("50%"), "0.5");
  assert.equal(calc("200×15%"), "30");
  assert.equal(calc("5!"), "120");
  assert.equal(calc("0!"), "1");
  assert.equal(calc("√16"), "4");
  assert.equal(calc("√(9)+1"), "4");
  assert.equal(calc("sqrt(2)^2"), "2");
  assert.equal(calc("π"), "3.14159265359");
  assert.equal(calc("e"), "2.71828182846");
  assert.equal(calc("abs(-7)"), "7");
});

test("calculator: implied multiplication", () => {
  assert.equal(calc("2π"), calc("2×π"));
  assert.equal(calc("3(4+1)"), "15");
  assert.equal(calc("(1+1)(2+2)"), "8");
  assert.equal(calc("2sin(30)", { degrees: true }), "1");
});

test("calculator: trig in degrees and radians", () => {
  assert.equal(calc("sin(30)", { degrees: true }), "0.5");
  assert.equal(calc("cos(60)", { degrees: true }), "0.5");
  assert.equal(calc("tan(45)", { degrees: true }), "1");
  assert.equal(calc("sin(π/2)"), "1");
  assert.equal(calc("cos(π)"), "-1");
  assert.equal(calc("asin(0.5)", { degrees: true }), "30");
  assert.equal(calc("atan(1)"), format(Math.PI / 4));
  assert.equal(calc("sin(180)", { degrees: true }), "0", "tiny rounding errors show as 0");
});

test("calculator: logs and the last answer", () => {
  assert.equal(calc("log(1000)"), "3");
  assert.equal(calc("ln(e^2)"), "2");
  assert.equal(calc("ans×2", { ans: 21 }), "42");
});

test("calculator: friendly errors instead of wrong answers", () => {
  const msg = (s, o) => { try { evaluate(s, o); return "no error"; } catch (e) { return e.message; } };
  assert.match(msg("5÷0"), /divide by zero/);
  assert.match(msg("√(-1)"), /undefined/);
  assert.match(msg("tan(90)", { degrees: true }), /undefined/);
  assert.match(msg("log(0)"), /too big|undefined/);
  assert.match(msg("2+"), /ends too soon/);
  assert.match(msg("(1+2))"), /extra/);
  assert.match(msg("2.5!"), /whole numbers/);
  assert.match(msg("3 $ 4"), /understand/);
  assert.match(msg("200!"), /too big/);
  assert.match(msg(""), /Type something/);
  assert.equal(calc("(2+3"), "5", "a missing ) at the end is forgiven");
});

test("calculator: no way to run code", () => {
  for (const bad of ["alert(1)", "constructor", "this", "x=1", "[1]", "1;2", "`1`"]) {
    assert.throws(() => evaluate(bad), undefined, bad);
  }
});

test("calculator: very big and very small numbers", () => {
  assert.equal(calc("10^20"), "1e20");
  assert.equal(calc("2^-40"), "9.09494701773e-13");
  assert.equal(calc("123456789×1000"), "123456789000");
});

// ---- tuner ----
function tone(freq, { rate = 44100, ms = 46, harmonics = [1], noise = 0, amp = 0.5 } = {}) {
  const n = Math.round(rate * ms / 1000), buf = new Float32Array(n);
  let seed = 7;
  for (let i = 0; i < n; i++) {
    let v = 0;
    harmonics.forEach((h, k) => { v += h * Math.sin(2 * Math.PI * freq * (k + 1) * i / rate); });
    seed = (seed * 1103515245 + 12345) % 2147483648;
    buf[i] = amp * v / harmonics.reduce((a, b) => a + b, 0) + noise * (seed / 2147483648 - 0.5);
  }
  return buf;
}

test("tuner: finds the pitch of pure tones across instruments' ranges", () => {
  for (const f of [41.2, 82.41, 110, 196, 261.63, 440, 659.25, 987.77, 1318.5]) {
    const got = detectPitch(tone(f, { ms: f < 60 ? 100 : 46 }), 44100);
    assert.ok(got && Math.abs(1200 * Math.log2(got / f)) < 3, `${f} Hz → ${got}`);
  }
});

test("tuner: real instruments have overtones; it still finds the note, not an octave off", () => {
  const violinA = tone(440, { harmonics: [1, 0.8, 0.6, 0.5, 0.3, 0.2], noise: 0.05 });
  const guitarLowE = tone(82.41, { ms: 80, harmonics: [0.6, 1, 0.7, 0.4, 0.3], noise: 0.05 });
  const a = detectPitch(violinA, 44100), e = detectPitch(guitarLowE, 44100);
  assert.ok(Math.abs(1200 * Math.log2(a / 440)) < 5, "violin A: " + a);
  assert.ok(Math.abs(1200 * Math.log2(e / 82.41)) < 5, "guitar low E: " + e);
});

test("tuner: silence and noise aren't called a note", () => {
  assert.equal(detectPitch(new Float32Array(2048), 44100), null);
  assert.equal(detectPitch(tone(440, { amp: 0.002 }), 44100), null, "too quiet");
  const noise = new Float32Array(2048); let s = 1;
  for (let i = 0; i < noise.length; i++) { s = (s * 16807) % 2147483647; noise[i] = (s / 2147483647 - 0.5) * 0.6; }
  assert.equal(detectPitch(noise, 44100), null, "hiss");
});

test("tuner: note names, octaves and cents", () => {
  const a = noteFor(440);
  assert.deepEqual([a.name, a.octave, a.cents], ["A", 4, 0]);
  const c = noteFor(261.63);
  assert.deepEqual([c.name, c.octave, c.cents], ["C", 4, 0]);
  const sharpA = noteFor(445);
  assert.equal(sharpA.name, "A"); assert.ok(sharpA.cents > 15 && sharpA.cents < 25, "445 Hz is about 20 cents sharp");
  const flatA = noteFor(435);
  assert.ok(flatA.cents < -15 && flatA.cents > -25, "435 Hz is about 20 cents flat");
  const bb = noteFor(466.16);
  assert.deepEqual([bb.name, bb.altName, bb.octave], ["A♯", "B♭", 4]);
  assert.deepEqual([noteFor(82.41).name, noteFor(82.41).octave], ["E", 2], "guitar low E");
});

test("tuner: changing A = 440 moves every note", () => {
  const n = noteFor(442, 442);
  assert.deepEqual([n.name, n.cents], ["A", 0]);
  assert.ok(noteFor(440, 442).cents < -5, "440 Hz is flat when the orchestra tunes to 442");
  assert.ok(Math.abs(noteFor(415, 415).cents) < 1, "Baroque A = 415");
});

test("usage counts accept Toolbox events and nothing else", () => {
  assert.deepEqual(cleanEvent({ e: "view", p: "toolbox" }), ["view", "toolbox"]);
  for (const t of ["coin", "metronome", "calculator", "tuner"]) assert.deepEqual(cleanEvent({ e: "tb_use", tool: t }), ["tb_use", t]);
  assert.equal(cleanEvent({ e: "tb_use", tool: "hacker" }), null);
  assert.equal(cleanEvent({ e: "tb_use" }), null);
});
