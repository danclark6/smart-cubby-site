// Tests for Sound Effects: Doppler physics, .wav saving, the list of sounds, and usage counts.
// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { cleanEvent, SOUNDS } from "../netlify/lib/stats-core.mjs";

const sandbox = { Math, Number, Float32Array, Uint8Array, ArrayBuffer, DataView, String, Object, Array, Set, Map, Error };
sandbox.window = sandbox;
for (const f of ["sfx-logic.js", "sounds.js"]) vm.runInNewContext(readFileSync(new URL("../public/sound-effects/" + f, import.meta.url), "utf8"), sandbox);
const { dopplerShift, dopplerCurve, encodeWav, normalize, SPEED_OF_SOUND } = sandbox.SfxLogic;
const LIST = sandbox.SFX_SOUNDS;
const near = (a, b, tol) => Math.abs(a - b) <= tol;

test("Doppler: textbook numbers at 60 mph", () => {
  const d = dopplerShift(60); // 26.8 m/s
  assert.ok(near(d.up, 343 / (343 - 26.8224), 1e-9));
  assert.ok(near(d.upPct, 8.48, 0.01), "about 8.5% higher coming toward you: " + d.upPct);
  assert.ok(near(d.downPct, 7.25, 0.01), "about 7.2% lower going away: " + d.downPct);
  assert.ok(near(d.semitones, 2.71, 0.01), "the drop is a bit less than three piano keys: " + d.semitones);
});

test("Doppler: faster means a bigger change, and standing still means none", () => {
  assert.equal(dopplerShift(0).up, 1);
  assert.ok(dopplerShift(100).semitones > dopplerShift(30).semitones);
});

test("Doppler curve: high while coming, true pitch when closest, low while leaving", () => {
  const { ratio, gain, pan } = dopplerCurve(60, 6, 8, 601);
  const d = dopplerShift(60);
  assert.ok(near(ratio[0], d.up, 0.01), "starts near the full approaching pitch");
  assert.ok(near(ratio[300], 1, 1e-6), "exactly the real pitch at the closest point");
  assert.ok(near(ratio[600], d.down, 0.01), "ends near the full going-away pitch");
  for (let i = 1; i < 601; i++) assert.ok(ratio[i] <= ratio[i - 1] + 1e-9, "pitch only ever falls");
  assert.equal(Math.max(...gain), gain[300], "loudest when closest");
  assert.ok(pan[0] < -0.8 && pan[600] > 0.8 && near(pan[300], 0, 1e-6), "moves from left to right");
  assert.equal(SPEED_OF_SOUND, 343);
});

test(".wav files have a correct header and the right number of samples", () => {
  const left = new Float32Array([0, 0.5, -0.5, 1, -1, 2]), right = new Float32Array(6);
  const wav = encodeWav([left, right], 44100);
  const v = new DataView(wav.buffer);
  const txt = (o, n) => String.fromCharCode(...wav.slice(o, o + n));
  assert.equal(txt(0, 4), "RIFF"); assert.equal(txt(8, 4), "WAVE"); assert.equal(txt(12, 4), "fmt "); assert.equal(txt(36, 4), "data");
  assert.equal(v.getUint16(22, true), 2, "stereo");
  assert.equal(v.getUint32(24, true), 44100);
  assert.equal(v.getUint16(34, true), 16, "16-bit");
  assert.equal(v.getUint32(40, true), 6 * 2 * 2);
  assert.equal(wav.length, 44 + 24);
  assert.equal(v.getInt16(44 + 4 * 3, true), 32767, "loud samples are clipped, never wrapped around");
  assert.equal(v.getInt16(44 + 4 * 5, true), 32767);
  assert.equal(v.getInt16(44 + 4 * 4, true), -32768);
});

test("saved sounds are made loud without clipping, and trailing silence is trimmed", () => {
  const ch = new Float32Array(44100); ch[100] = 0.25; ch[200] = -0.5;
  const [out] = normalize([ch], 0.89, 44100);
  assert.ok(near(Math.max(...out.map(Math.abs)), 0.89, 1e-6));
  assert.ok(out.length < 3000, "silence after the sound is cut: " + out.length);
});

test("every sound has a name, a hint, a length and a player; ids are unique", () => {
  assert.ok(LIST.length >= 18);
  const ids = new Set();
  for (const s of LIST) {
    assert.match(s.id, /^[a-z-]+$/); assert.ok(!ids.has(s.id), s.id); ids.add(s.id);
    assert.ok(s.name && s.hint, s.id);
    assert.equal(typeof s.play, "function", s.id);
    const len = typeof s.dur === "function" ? s.dur(s.defaults || {}) : s.dur;
    assert.ok(len > 0.2 && len <= 8, s.id + " lasts " + len);
  }
  for (const want of ["thunder", "sonar", "doppler", "spooky-laugh", "slide-whistle", "car-horn", "spring"]) assert.ok(ids.has(want), want);
});

test("usage counts know every sound, and nothing else", () => {
  assert.deepEqual([...SOUNDS].sort(), [...LIST].map((s) => s.id).sort(), "stats list matches the page");
  assert.deepEqual(cleanEvent({ e: "view", p: "sound-effects" }), ["view", "sound-effects"]);
  assert.deepEqual(cleanEvent({ e: "sfx_play", sound: "thunder" }), ["sfx_play", "thunder"]);
  assert.deepEqual(cleanEvent({ e: "sfx_save", sound: "doppler" }), ["sfx_save", "doppler"]);
  assert.equal(cleanEvent({ e: "sfx_play", sound: "<script>" }), null);
});
