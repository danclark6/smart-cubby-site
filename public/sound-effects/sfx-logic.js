// Sound Effects helpers that don't make sound themselves: the Doppler-effect physics and
// saving a sound as a .wav file. The page loads this file; tests/sound-effects.test.mjs checks it.
(function (root) {
  const SPEED_OF_SOUND = 343; // metres per second, in air at about 20 °C
  const MPH = 0.44704; // metres per second in one mile per hour

  // How much higher the pitch is while a source comes toward you, and lower while it moves away.
  // f' = f × c / (c − v) approaching, f × c / (c + v) going away.
  function dopplerShift(mph) {
    const v = mph * MPH;
    const up = SPEED_OF_SOUND / (SPEED_OF_SOUND - v), down = SPEED_OF_SOUND / (SPEED_OF_SOUND + v);
    return { up, down, upPct: (up - 1) * 100, downPct: (1 - down) * 100, semitones: 12 * Math.log2(up / down) };
  }

  // A car (or siren) drives past along a straight road. You stand `closest` metres from the road.
  // For each moment, work out: the pitch you hear (as a multiple of the real pitch),
  // how loud it is, and whether it's to your left or right.
  // Returns arrays of `points` values covering `seconds`, with the car passing you halfway through.
  function dopplerCurve(mph, seconds, closest, points) {
    closest = closest || 8; points = points || 400;
    const v = mph * MPH;
    const ratio = new Float32Array(points), gain = new Float32Array(points), pan = new Float32Array(points);
    for (let i = 0; i < points; i++) {
      const t = (i / (points - 1)) * seconds;
      const x = v * (t - seconds / 2); // negative: still coming; positive: gone past
      const r = Math.hypot(x, closest);
      const towardYou = -v * x / r; // part of the car's speed aimed at you
      ratio[i] = SPEED_OF_SOUND / (SPEED_OF_SOUND - towardYou);
      gain[i] = Math.min(1, Math.pow(closest / r, 1.1));
      pan[i] = Math.max(-0.95, Math.min(0.95, x / r));
    }
    return { ratio, gain, pan };
  }

  // Turn sound (one Float32Array per channel, values -1 to 1) into a .wav file's bytes.
  // 16-bit PCM, the most widely accepted format for video and slideshow apps.
  function encodeWav(channels, sampleRate) {
    const nCh = channels.length, len = channels[0].length;
    const bytes = 44 + len * nCh * 2;
    const buf = new ArrayBuffer(bytes), v = new DataView(buf);
    const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    str(0, "RIFF"); v.setUint32(4, bytes - 8, true); str(8, "WAVE");
    str(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, nCh, true);
    v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * nCh * 2, true); v.setUint16(32, nCh * 2, true); v.setUint16(34, 16, true);
    str(36, "data"); v.setUint32(40, len * nCh * 2, true);
    let o = 44;
    for (let i = 0; i < len; i++) {
      for (let c = 0; c < nCh; c++) {
        const s = Math.max(-1, Math.min(1, channels[c][i]));
        v.setInt16(o, s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff), true);
        o += 2;
      }
    }
    return new Uint8Array(buf);
  }

  // Make a saved sound comfortably loud without clipping: scale so the loudest point is `peak`,
  // and trim silence at the end.
  function normalize(channels, peak, sampleRate) {
    peak = peak || 0.89;
    let max = 0, last = 0;
    for (const ch of channels) for (let i = 0; i < ch.length; i++) { const a = Math.abs(ch[i]); if (a > max) max = a; if (a > 0.0005) last = Math.max(last, i); }
    const g = max > 0 ? peak / max : 1;
    const end = Math.min(channels[0].length, last + 1 + Math.round((sampleRate || 44100) * 0.05));
    return channels.map((ch) => { const out = new Float32Array(end); for (let i = 0; i < end; i++) out[i] = ch[i] * g; return out; });
  }

  root.SfxLogic = { SPEED_OF_SOUND, MPH, dopplerShift, dopplerCurve, encodeWav, normalize };
})(typeof window !== "undefined" ? window : globalThis);
