// Tuner math for the Toolbox: find the pitch of a sound and say which note it is.
// The sound from the microphone is checked right here in the browser and never sent anywhere.
// The page loads this file; tests/toolbox.test.mjs checks it.
(function (root) {
  const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
  const FLATS = ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"];

  // Find the main pitch in a short slice of sound (a list of samples between -1 and 1).
  // Uses the "YIN" method: look for the delay at which the sound best matches itself.
  // Returns the pitch in Hz, or null if it's too quiet or not a clear note.
  function detectPitch(buf, sampleRate, opts) {
    opts = opts || {};
    const minHz = opts.minHz || 40, maxHz = opts.maxHz || 2000, threshold = opts.threshold || 0.12;
    let rms = 0;
    for (let i = 0; i < buf.length; i++) rms += buf[i] * buf[i];
    rms = Math.sqrt(rms / buf.length);
    if (rms < (opts.minLevel || 0.01)) return null;

    const maxLag = Math.min(Math.floor(sampleRate / minHz), Math.floor(buf.length / 2));
    const minLag = Math.max(2, Math.floor(sampleRate / maxHz));
    const n = buf.length - maxLag;
    const d = new Float32Array(maxLag + 1);
    for (let lag = 1; lag <= maxLag; lag++) {
      let sum = 0;
      for (let i = 0; i < n; i++) { const diff = buf[i] - buf[i + lag]; sum += diff * diff; }
      d[lag] = sum;
    }
    // cumulative mean normalized difference
    const cmnd = new Float32Array(maxLag + 1);
    cmnd[0] = 1;
    let running = 0;
    for (let lag = 1; lag <= maxLag; lag++) { running += d[lag]; cmnd[lag] = running ? d[lag] * lag / running : 1; }

    let lag = -1;
    for (let t = minLag; t <= maxLag; t++) {
      if (cmnd[t] < threshold) {
        while (t + 1 <= maxLag && cmnd[t + 1] < cmnd[t]) t++;
        lag = t; break;
      }
    }
    if (lag < 0) return null;
    // refine between samples (parabolic interpolation)
    let better = lag;
    if (lag > 1 && lag < maxLag) {
      const a = cmnd[lag - 1], b = cmnd[lag], c = cmnd[lag + 1];
      const den = a - 2 * b + c;
      if (den) better = lag + (a - c) / (2 * den);
    }
    return sampleRate / better;
  }

  // Which note is this pitch, and how far off is it?
  // cents: -50 to +50. Negative = flat (too low), positive = sharp (too high).
  function noteFor(freq, a4) {
    a4 = a4 || 440;
    const midiFloat = 69 + 12 * Math.log2(freq / a4);
    const midi = Math.round(midiFloat);
    const cents = Math.round((midiFloat - midi) * 100);
    const pc = ((midi % 12) + 12) % 12;
    return {
      name: NAMES[pc],
      altName: FLATS[pc] !== NAMES[pc] ? FLATS[pc] : null,
      octave: Math.floor(midi / 12) - 1,
      cents,
      target: a4 * Math.pow(2, (midi - 69) / 12),
      midi,
    };
  }

  root.ToolboxTuner = { detectPitch, noteFor };
})(typeof window !== "undefined" ? window : globalThis);
