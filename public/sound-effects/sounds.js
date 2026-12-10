// The Smart Cubby sound effects. Every sound is made on the spot by the browser (Web Audio),
// from tones, noise and filters: there are no recordings, so there's nothing to download
// and no one else's sounds to license. The same recipe plays a sound and saves it as a .wav.
//
// Each sound: { id, name, hint, dur (seconds, or a function of the settings), defaults, play(ctx, out, t, p) }
//   ctx: an AudioContext (to play) or OfflineAudioContext (to save)
//   out: where to connect the sound; t: when to start; p: settings (only the Doppler sound has any)
(function (root) {
  const R = () => Math.random();

  // ---------- small building blocks ----------
  function noiseBuffer(ctx, secs, kind) {
    const len = Math.max(1, Math.ceil(ctx.sampleRate * secs));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, brown = 0;
    for (let i = 0; i < len; i++) {
      const w = R() * 2 - 1;
      if (kind === "brown") { brown = (brown + 0.02 * w) / 1.02; d[i] = brown * 3.5; }
      else if (kind === "pink") { b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
      else d[i] = w;
    }
    return buf;
  }
  function noise(ctx, secs, kind) { const s = ctx.createBufferSource(); s.buffer = noiseBuffer(ctx, secs, kind); return s; }
  function osc(ctx, type, freq) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; return o; }
  function gain(ctx, v) { const g = ctx.createGain(); g.gain.value = v == null ? 1 : v; return g; }
  function filter(ctx, type, freq, Q) { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; if (Q != null) f.Q.value = Q; return f; }
  function chain(...nodes) { for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]); return nodes[nodes.length - 1]; }
  // quick attack, then fade away
  function hit(param, t, peak, secs, attack) {
    attack = attack || 0.003;
    param.setValueAtTime(0.0001, t);
    param.linearRampToValueAtTime(peak, t + attack);
    param.exponentialRampToValueAtTime(0.0001, t + attack + secs);
  }
  // fade in, hold, fade out
  function swell(param, t, peak, attack, hold, release) {
    param.setValueAtTime(0.0001, t);
    param.linearRampToValueAtTime(peak, t + attack);
    param.setValueAtTime(peak, t + attack + hold);
    param.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
  }
  // a room or cave echo made from fading noise
  function reverb(ctx, secs, power) {
    const len = Math.ceil(ctx.sampleRate * secs), buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (R() * 2 - 1) * Math.pow(1 - i / len, power || 3); }
    const conv = ctx.createConvolver(); conv.buffer = buf; return conv;
  }
  function start(nodes, t, stop) { for (const n of nodes) { n.start(t); if (stop != null) n.stop(stop); } }
  // a metal cymbal: six square waves at odd ratios, then only the sizzle on top
  function cymbal(ctx, out, t, secs, level) {
    const hp = filter(ctx, "highpass", 7000), bp = filter(ctx, "bandpass", 10000, 0.8), g = gain(ctx, 0);
    const oscs = [205.3, 304.4, 369.6, 522.7, 540, 800].map((f) => { const o = osc(ctx, "square", f * 2); o.connect(hp); return o; });
    const n = noise(ctx, secs + 0.1); const ng = gain(ctx, 0.5); chain(n, ng, hp);
    chain(hp, bp, g, out);
    hit(g.gain, t, level, secs, 0.002);
    start(oscs, t, t + secs + 0.05); n.start(t); n.stop(t + secs + 0.1);
  }
  function snare(ctx, out, t, level) {
    const n = noise(ctx, 0.2), hp = filter(ctx, "highpass", 1500), g = gain(ctx, 0);
    chain(n, hp, g, out); hit(g.gain, t, level, 0.12);
    const o = osc(ctx, "triangle", 190), og = gain(ctx, 0); chain(o, og, out); hit(og.gain, t, level * 0.6, 0.06);
    n.start(t); n.stop(t + 0.2); o.start(t); o.stop(t + 0.1);
  }

  // A sound worked out sample by sample (for voices and machines that oscillators can't fake well).
  // fill(fs, n) returns a Float32Array; it's levelled to `level` and played from a buffer.
  function samples(ctx, out, t, level, fill) {
    const fs = ctx.sampleRate, x = fill(fs);
    let peak = 0; for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
    const buf = ctx.createBuffer(1, x.length, fs), d = buf.getChannelData(0);
    for (let i = 0; i < x.length; i++) d[i] = (x[i] / (peak || 1)) * level;
    const src = ctx.createBufferSource(); src.buffer = buf; src.connect(out); src.start(t);
    return src;
  }
  // A resonance (like one of the mouth's or a horn's), run over the samples in place.
  // freq and bw can be numbers or functions of time in seconds.
  function resonate(x, fs, freq, bw) {
    let y1 = 0, y2 = 0, b1 = 0, b2 = 0, a0 = 0;
    const fF = typeof freq === "function" ? freq : () => freq, fB = typeof bw === "function" ? bw : () => bw;
    for (let i = 0; i < x.length; i++) {
      if (i % 32 === 0) { const F = fF(i / fs), r = Math.exp(-Math.PI * fB(i / fs) / fs); b1 = 2 * r * Math.cos(2 * Math.PI * F / fs); b2 = -r * r; a0 = (1 - r) * 2 * Math.sin(Math.min(Math.PI / 2, 2 * Math.PI * F / fs)); } // a0: about the same peak loudness at any note
      const y = a0 * x[i] + b1 * y1 + b2 * y2; y2 = y1; y1 = y; x[i] = y;
    }
    return x;
  }
  // slowly wandering random value around 0 (for the tiny wobbles in real voices and motors)
  function drift(rate, fs) { let v = 0, target = 0, k = 0; const step = Math.round(fs / rate); return () => { if (k++ % step === 0) target = R() * 2 - 1; v += (target - v) * (rate * 3 / fs); return v; }; }
  // piecewise-linear curve through [time, value] points
  function curve(pts) { return (tt) => { if (tt <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (tt <= pts[i][0]) { const [t0, v0] = pts[i - 1], [t1, v1] = pts[i]; return v0 + (v1 - v0) * (tt - t0) / (t1 - t0); } return pts[pts.length - 1][1]; }; }

  // ---------- the sounds ----------
  const SOUNDS = [
    {
      id: "thunder", name: "Thunder & lightning", hint: "A crack of lightning, then a long rumble", dur: 6.5,
      play(ctx, out, t) {
        // the crack: several sharp bursts
        for (let k = 0; k < 5; k++) {
          const at = t + 0.02 + k * (0.03 + R() * 0.06);
          const n = noise(ctx, 0.5), hp = filter(ctx, "highpass", 1200 + R() * 1500), g = gain(ctx, 0);
          chain(n, hp, g, out); hit(g.gain, at, k === 0 ? 0.75 : 0.4 + R() * 0.3, 0.25 + R() * 0.2, 0.002);
          n.start(at); n.stop(at + 0.5);
        }
        // the rumble: deep noise that rolls up and down
        const n = noise(ctx, 6.5, "brown"), lp = filter(ctx, "lowpass", 260, 0.6), lp2 = filter(ctx, "lowpass", 110, 0.5), g = gain(ctx, 0), g2 = gain(ctx, 0.9);
        chain(n, lp, g, out); chain(n, lp2, g2, g);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(1.1, t + 0.45);
        let at = t + 0.6;
        while (at < t + 4.6) { g.gain.setTargetAtTime(0.4 + R() * 0.7, at, 0.15); at += 0.25 + R() * 0.45; }
        g.gain.setTargetAtTime(0.0001, t + 4.6, 0.55);
        n.start(t); n.stop(t + 6.5);
      },
    },
    {
      id: "sonar", name: "Sonar ping", hint: "A submarine's ping and its echo", dur: 4.5,
      play(ctx, out, t) {
        const echo = ctx.createDelay(1.5), fb = gain(ctx, 0.3), damp = filter(ctx, "lowpass", 2200), wet = gain(ctx, 0.5);
        chain(echo, damp, fb, echo); chain(damp, wet, out);
        const ping = (at, level) => {
          const a = osc(ctx, "sine", 1250), b = osc(ctx, "sine", 1257), g = gain(ctx, 0);
          a.connect(g); b.connect(g); g.connect(out); g.connect(echo);
          hit(g.gain, at, level, 1.1, 0.004);
          start([a, b], at, at + 1.3);
        };
        echo.delayTime.value = 0.62;
        ping(t, 0.6); ping(t + 2.2, 0.18); // the ping, and the faint ping back from the target
      },
    },
    {
      id: "doppler", name: "Doppler effect", hint: "Something zooms past you. Listen to the pitch drop.",
      defaults: { mph: 60, source: "siren" },
      dur: () => 6,
      play(ctx, out, t, p) {
        p = Object.assign({ mph: 60, source: "siren" }, p || {});
        const secs = 6, pts = 600;
        const { ratio, gain: loud, pan } = root.SfxLogic.dopplerCurve(p.mph, secs, 8, pts);
        const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
        const level = gain(ctx, 0);
        if (panner) { chain(level, panner, out); panner.pan.setValueCurveAtTime(pan, t, secs); } else level.connect(out);
        const lg = new Float32Array(pts); for (let i = 0; i < pts; i++) lg[i] = loud[i] * Math.min(1, i / 20, (pts - 1 - i) / 20);
        level.gain.setValueCurveAtTime(lg, t, secs);
        if (p.source === "car") {
          // engine hum and tyre noise; everything gets the same pitch change
          const curve = (base) => { const c = new Float32Array(pts); for (let i = 0; i < pts; i++) c[i] = base * ratio[i]; return c; };
          const e1 = osc(ctx, "sawtooth", 95), e2 = osc(ctx, "square", 190.5), lp = filter(ctx, "lowpass", 900, 1), eg = gain(ctx, 0.5);
          e1.frequency.setValueCurveAtTime(curve(95), t, secs); e2.frequency.setValueCurveAtTime(curve(190.5), t, secs);
          e1.connect(lp); e2.connect(lp); chain(lp, eg, level);
          const n = noise(ctx, secs), bp = filter(ctx, "bandpass", 700, 0.8), ng = gain(ctx, 0.5);
          n.playbackRate.setValueCurveAtTime(ratio, t, secs);
          chain(n, bp, ng, level);
          start([e1, e2, n], t, t + secs);
        } else {
          // a two-tone siren (hi–lo), like a European ambulance
          const f = new Float32Array(pts);
          for (let i = 0; i < pts; i++) { const tt = (i / (pts - 1)) * secs; f[i] = (Math.floor(tt / 0.5) % 2 ? 587.3 : 440) * ratio[i]; }
          const s = osc(ctx, "square", 440), s2 = osc(ctx, "sawtooth", 440), lp = filter(ctx, "lowpass", 2600, 0.8), sg = gain(ctx, 0.35);
          s.frequency.setValueCurveAtTime(f, t, secs); s2.frequency.setValueCurveAtTime(f, t, secs);
          s.connect(lp); s2.connect(lp); chain(lp, sg, level);
          start([s, s2], t, t + secs);
        }
      },
    },
    {
      id: "spooky-laugh", name: "Spooky laugh", hint: "Mwa-ha-ha-ha-ha!", dur: 4.7,
      play(ctx, out, t) {
        // A villain's laugh, made like a real voice: puffs of air from the vocal cords
        // (with the small wobbles real voices have), shaped by the mouth into "ah".
        const room = reverb(ctx, 2.6, 2.2), wet = gain(ctx, 0.38), dry = gain(ctx, 1);
        const voice = gain(ctx, 1); chain(voice, dry, out); chain(voice, room, wet, out);
        // the plan: "Mwa", then quick "ha"s that run together, then a long fading "haaa"
        const HA = 0.25, first = 0.5, n = 6, lastAt = first + n * HA, end = lastAt + 1.1;
        const pitch = [[0, 82], [0.16, 112], [0.45, 96]];
        const has = [];
        for (let k = 0; k <= n; k++) { const at = first + k * HA; has.push(at); pitch.push([at + 0.02, 132 - k * 5], [at + (k === n ? 0.9 : HA - 0.01), (132 - k * 5) * (k === n ? 0.6 : 0.9)]); }
        const f0 = curve(pitch);
        samples(ctx, voice, t, 1, (fs) => {
          const len = Math.ceil(end * fs), src = new Float32Array(len), air = new Float32Array(len);
          const jit = drift(25, fs), shim = drift(18, fs);
          let ph = 0, prev = 0;
          for (let i = 0; i < len; i++) {
            const tt = i / fs, vib = tt > lastAt + 0.2 ? Math.sin(2 * Math.PI * 5.2 * tt) * 0.025 : 0;
            ph += (f0(tt) * (1 + 0.012 * jit() + vib)) / fs; if (ph >= 1) ph -= 1;
            // one puff of air per vocal-cord cycle (a smooth open, a quick close)
            const g = ph < 0.42 ? 0.5 * (1 - Math.cos(Math.PI * ph / 0.42)) : ph < 0.6 ? Math.cos(Math.PI * (ph - 0.42) / 0.36) : 0;
            src[i] = (g - prev) * (1 + 0.08 * shim()); prev = g;
            air[i] = (R() * 2 - 1) * (0.25 + g);
          }
          // how loud the voice and the breath are over time
          const voiced = new Float32Array(len), breath = new Float32Array(len);
          for (let i = 0; i < len; i++) {
            const tt = i / fs; let v = 0, h = 0;
            if (tt < first) v = tt < 0.1 ? 0.35 * tt / 0.1 : tt < 0.16 ? 0.35 + 0.4 * (tt - 0.1) / 0.06 : Math.max(0.12, 0.75 - (tt - 0.16) / 0.35 * 0.63);
            for (let k = 0; k < has.length; k++) {
              const d = tt - has[k], last = k === has.length - 1;
              if (d < -0.005 || d > (last ? 1.1 : HA + 0.01)) continue;
              h = Math.max(h, d < 0.03 ? (d < 0.004 ? Math.max(0, d) / 0.004 : 1 - (d - 0.004) / 0.026) * 0.9 : 0);
              const loud = 1 - k * 0.04;
              // each "ha": a sharp start, held strong, then cut off quickly
              let e = d < 0.024 ? 0.04 : d < 0.032 ? 0.04 + 0.96 * (d - 0.024) / 0.008 : last ? Math.exp(-(d - 0.032) * 2.2) * (d > 0.95 ? (1.1 - d) / 0.15 : 1)
                : d < HA - 0.045 ? 1 - 0.15 * (d - 0.032) / (HA - 0.077) : Math.max(0.04, 0.85 * (1 - (d - (HA - 0.045)) / 0.03));
              v = Math.max(v, e * loud);
            }
            voiced[i] = v; breath[i] = h + v * 0.12;
          }
          for (let i = 0; i < len; i++) src[i] = src[i] * voiced[i] * 40 + air[i] * breath[i] * 0.22;
          // the mouth: "m" (lips closed), opening through "w" into "ah"
          const F1 = curve([[0, 240], [0.1, 280], [0.2, 640], [9, 640]]), F2 = curve([[0, 950], [0.1, 760], [0.24, 1080], [9, 1080]]);
          const parts = [[F1, 90, 1], [F2, 110, 0.4], [2400, 160, 0.09], [3100, 220, 0.03]].map(([F, bw, lvl]) => {
            const y = resonate(Float32Array.from(src), fs, F, bw); for (let i = 0; i < len; i++) y[i] *= lvl; return y; });
          const y = new Float32Array(len);
          for (let i = 0; i < len; i++) { const tt = i / fs, nasal = tt < 0.1 ? 0.25 : 1; y[i] = (parts[0][i] + parts[1][i] * nasal + parts[2][i] * nasal + parts[3][i] * nasal); }
          // soften the top end, like a voice heard across a room rather than a buzzer
          let lp = 0; const k = 1 - Math.exp(-2 * Math.PI * 2800 / fs);
          for (let i = 0; i < len; i++) { lp += (y[i] - lp) * k; y[i] = lp; }
          return y;
        });
      },
    },
    {
      id: "slide-whistle", name: "Slide whistle", hint: "Whee-ooo, up and back down", dur: 2.6,
      play(ctx, out, t) {
        const o = osc(ctx, "sine", 350), o2 = osc(ctx, "triangle", 700), o2g = gain(ctx, 0.08), g = gain(ctx, 0);
        const vib = osc(ctx, "sine", 6), vibAmt = gain(ctx, 8); chain(vib, vibAmt); vibAmt.connect(o.frequency); vibAmt.connect(o2.frequency);
        o.frequency.setValueAtTime(350, t); o.frequency.exponentialRampToValueAtTime(1700, t + 0.95);
        o.frequency.setValueAtTime(1700, t + 1.1); o.frequency.exponentialRampToValueAtTime(300, t + 2.3);
        o2.frequency.setValueAtTime(700, t); o2.frequency.exponentialRampToValueAtTime(3400, t + 0.95);
        o2.frequency.setValueAtTime(3400, t + 1.1); o2.frequency.exponentialRampToValueAtTime(600, t + 2.3);
        o.connect(g); chain(o2, o2g, g); g.connect(out);
        swell(g.gain, t, 0.3, 0.04, 2.15, 0.15);
        const n = noise(ctx, 2.5), hp = filter(ctx, "highpass", 3000), ng = gain(ctx, 0); chain(n, hp, ng, out); swell(ng.gain, t, 0.03, 0.04, 2.15, 0.15);
        start([o, o2, vib, n], t, t + 2.5);
      },
    },
    {
      id: "car-horn", name: "Old car horn", hint: "A-OO-ga! A-OO-ga!", dur: 3.4,
      play(ctx, out, t) {
        // An old Klaxon: a motor spins a toothed wheel that hammers a metal disc, and a trumpet
        // shapes the noise. The disc and trumpet ring at fixed notes, so as the motor speeds up
        // the sound changes from a low "a" growl to a bright "OO", then drops to "ga" as it stops.
        const L = 1.5, gap = 1.7;
        samples(ctx, out, t, 0.42, (fs) => {
          const len = Math.ceil((gap + L + 0.1) * fs), x = new Float32Array(len), jit = drift(30, fs), wear = [1, 0.7, 1.15, 0.85, 1, 0.6, 1.1];
          for (const at of [0, gap]) {
            // "a": the motor starts slow; "OO": it winds up and holds; "ga": power off, it winds down
            const speed = (d) => d < 0.22 ? 85 + 60 * d / 0.22 : d < 0.95 ? 145 + 210 * (1 - Math.exp(-(d - 0.22) / 0.13)) : 355 - 220 * (1 - Math.exp(-(d - 0.95) / 0.22));
            let ph = 0, i0 = Math.round(at * fs), half = false, tooth = 0, scrape = 0;
            for (let i = i0; i < i0 + L * fs && i < len; i++) {
              const d = (i - i0) / fs;
              ph += speed(d) * (1 + 0.035 * jit()) / fs;
              const amp = Math.min(1, d / 0.02) * Math.min(1, (L - d) / 0.3) * (0.5 + 0.5 * Math.min(1, d / 0.5));
              if (ph >= 1) { ph -= 1; half = false; x[i] += amp * wear[tooth++ % wear.length] * (0.8 + 0.4 * R()); scrape = 1; } // a worn tooth hits the disc
              else if (!half && ph >= 0.5) { half = true; x[i] -= amp * 0.5 * R(); }               // the disc rattles back
              x[i] += amp * (R() * 2 - 1) * (0.012 + 0.09 * scrape); scrape *= 0.98;                // metal scraping and motor buzz
            }
          }
          // the disc and the trumpet: fixed resonances, so the "vowel" changes as the pitch sweeps
          const parts = [[480, 70, 1], [1150, 120, 0.4], [2300, 200, 0.12], [3600, 300, 0.035]].map(([F, bw, lvl]) => {
            const y = resonate(Float32Array.from(x), fs, F, bw); for (let i = 0; i < len; i++) y[i] *= lvl; return y; });
          const y = new Float32Array(len); let peak = 0;
          for (let i = 0; i < len; i++) { y[i] = parts[0][i] + parts[1][i] + parts[2][i] + parts[3][i]; peak = Math.max(peak, Math.abs(y[i])); }
          for (let i = 0; i < len; i++) y[i] = Math.tanh(3.2 * y[i] / peak);  // rough, like a tin horn pushed hard
          return y;
        });
      },
    },
    {
      id: "spring", name: "Spring", hint: "Boi-oi-oing!", dur: 1.6,
      play(ctx, out, t) {
        const o = osc(ctx, "triangle", 200), o2 = osc(ctx, "sine", 400), o2g = gain(ctx, 0.25), lp = filter(ctx, "lowpass", 2400), g = gain(ctx, 0);
        const wob = osc(ctx, "sine", 13), depth = gain(ctx, 0);
        chain(wob, depth); depth.connect(o.frequency); depth.connect(o2.frequency);
        depth.gain.setValueAtTime(140, t); depth.gain.exponentialRampToValueAtTime(2, t + 1.35);
        wob.frequency.setValueAtTime(13, t); wob.frequency.linearRampToValueAtTime(9, t + 1.4);
        o.frequency.setValueAtTime(170, t); o.frequency.linearRampToValueAtTime(260, t + 1.4);
        o2.frequency.setValueAtTime(340, t); o2.frequency.linearRampToValueAtTime(520, t + 1.4);
        o.connect(lp); chain(o2, o2g, lp); chain(lp, g, out);
        hit(g.gain, t, 0.8, 1.45, 0.004);
        start([o, o2, wob], t, t + 1.55);
      },
    },
    {
      id: "rimshot", name: "Rimshot", hint: "Ba-dum-tss! For a bad joke", dur: 1.8,
      play(ctx, out, t) {
        const tom = (at, f1, f2, lvl) => {
          const o = osc(ctx, "sine", f1), g = gain(ctx, 0); o.frequency.setValueAtTime(f1, at); o.frequency.exponentialRampToValueAtTime(f2, at + 0.18);
          chain(o, g, out); hit(g.gain, at, lvl, 0.22); o.start(at); o.stop(at + 0.3);
          const n = noise(ctx, 0.08), bp = filter(ctx, "bandpass", 1800, 1), ng = gain(ctx, 0); chain(n, bp, ng, out); hit(ng.gain, at, lvl * 0.4, 0.05); n.start(at); n.stop(at + 0.08);
        };
        tom(t, 230, 160, 0.9); tom(t + 0.17, 160, 105, 1);
        cymbal(ctx, out, t + 0.43, 1.25, 0.5);
        tom(t + 0.43, 90, 55, 0.6);
      },
    },
    {
      id: "sad-trombone", name: "Sad trombone", hint: "Wah wah wah waaah", dur: 3.1,
      play(ctx, out, t) {
        const notes = [[293.66, 0.42], [277.18, 0.42], [261.63, 0.42], [246.94, 1.55]];
        let at = t;
        notes.forEach(([f, len], i) => {
          const last = i === notes.length - 1;
          const o = osc(ctx, "sawtooth", f), lp = filter(ctx, "lowpass", 400, 5), g = gain(ctx, 0);
          chain(o, lp, g, out);
          // the "wah": the mute opening and closing
          lp.frequency.setValueAtTime(350, at); lp.frequency.linearRampToValueAtTime(1700, at + 0.14); lp.frequency.linearRampToValueAtTime(800, at + len * 0.9);
          if (last) {
            const vib = osc(ctx, "sine", 5.5), amt = gain(ctx, 0); chain(vib, amt); amt.connect(o.frequency);
            amt.gain.setValueAtTime(0, at + 0.3); amt.gain.linearRampToValueAtTime(7, at + len);
            o.frequency.setValueAtTime(f, at + len * 0.7); o.frequency.linearRampToValueAtTime(f * 0.94, at + len);
            vib.start(at); vib.stop(at + len + 0.1);
          }
          swell(g.gain, at, 0.36, 0.03, len - 0.1, 0.07);
          o.start(at); o.stop(at + len + 0.05);
          at += len + 0.03;
        });
      },
    },
    {
      id: "laser", name: "Laser zap", hint: "Pew pew pew!", dur: 1.0,
      play(ctx, out, t) {
        for (let k = 0; k < 3; k++) {
          const at = t + k * 0.26;
          const a = osc(ctx, "square", 1600), b = osc(ctx, "sine", 3200), g = gain(ctx, 0), bg = gain(ctx, 0.4);
          a.frequency.setValueAtTime(1700, at); a.frequency.exponentialRampToValueAtTime(110, at + 0.22);
          b.frequency.setValueAtTime(3400, at); b.frequency.exponentialRampToValueAtTime(220, at + 0.22);
          a.connect(g); chain(b, bg, g); g.connect(out);
          hit(g.gain, at, 0.55, 0.22, 0.002);
          start([a, b], at, at + 0.25);
        }
      },
    },
    {
      id: "bomb", name: "Falling bomb", hint: "A long whistle down… then BOOM", dur: 4.2,
      play(ctx, out, t) {
        const o = osc(ctx, "sine", 2000), g = gain(ctx, 0), vib = osc(ctx, "sine", 7), amt = gain(ctx, 12);
        chain(vib, amt); amt.connect(o.frequency);
        o.frequency.setValueAtTime(2100, t); o.frequency.exponentialRampToValueAtTime(450, t + 2.4);
        chain(o, g, out);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.2); g.gain.exponentialRampToValueAtTime(0.5, t + 2.35); g.gain.linearRampToValueAtTime(0.0001, t + 2.42);
        start([o, vib], t, t + 2.45);
        const at = t + 2.45;
        const n = noise(ctx, 1.8, "brown"), lp = filter(ctx, "lowpass", 700, 0.7), ng = gain(ctx, 0); chain(n, lp, ng, out);
        lp.frequency.setValueAtTime(1800, at); lp.frequency.exponentialRampToValueAtTime(120, at + 1.6);
        hit(ng.gain, at, 2.2, 1.6, 0.005); n.start(at); n.stop(at + 1.8);
        const thump = osc(ctx, "sine", 70), tg = gain(ctx, 0); thump.frequency.setValueAtTime(70, at); thump.frequency.exponentialRampToValueAtTime(28, at + 0.7);
        chain(thump, tg, out); hit(tg.gain, at, 1, 0.8, 0.004); thump.start(at); thump.stop(at + 0.9);
        const crack = noise(ctx, 0.2), hp = filter(ctx, "highpass", 1500), cg = gain(ctx, 0); chain(crack, hp, cg, out); hit(cg.gain, at, 0.7, 0.15, 0.001); crack.start(at); crack.stop(at + 0.2);
      },
    },
    {
      id: "buzzer", name: "Wrong-answer buzzer", hint: "Bzzzt! Sorry, that's not it", dur: 1.0,
      play(ctx, out, t) {
        const a = osc(ctx, "square", 120), b = osc(ctx, "sawtooth", 123.5), lp = filter(ctx, "lowpass", 1700, 0.8), g = gain(ctx, 0);
        a.connect(lp); b.connect(lp); chain(lp, g, out);
        swell(g.gain, t, 0.22, 0.01, 0.78, 0.06);
        start([a, b], t, t + 0.9);
      },
    },
    {
      id: "ding", name: "Correct ding", hint: "Ding-ding! You got it", dur: 2.0,
      play(ctx, out, t) {
        const bell = (at, f) => {
          [[1, 1, 1.5], [2, 0.45, 1], [2.76, 0.3, 0.7], [5.4, 0.15, 0.35]].forEach(([mult, lvl, len]) => {
            const o = osc(ctx, "sine", f * mult), g = gain(ctx, 0); chain(o, g, out); hit(g.gain, at, lvl * 0.4, len, 0.002); o.start(at); o.stop(at + len + 0.05);
          });
        };
        bell(t, 1046.5); bell(t + 0.17, 1568);
      },
    },
    {
      id: "drum-roll", name: "Drum roll", hint: "And the winner is…", dur: 3.6,
      play(ctx, out, t) {
        let at = t, k = 0;
        while (at < t + 2.4) {
          const progress = (at - t) / 2.4;
          snare(ctx, out, at, (0.12 + progress * 0.5) * (k % 2 ? 0.8 : 1));
          at += 0.045 + (R() - 0.5) * 0.008; k++;
        }
        cymbal(ctx, out, t + 2.45, 1.1, 0.7);
        snare(ctx, out, t + 2.45, 0.9);
        const o = osc(ctx, "sine", 80), g = gain(ctx, 0); o.frequency.setValueAtTime(80, t + 2.45); o.frequency.exponentialRampToValueAtTime(40, t + 2.9);
        chain(o, g, out); hit(g.gain, t + 2.45, 0.8, 0.45); o.start(t + 2.45); o.stop(t + 3);
      },
    },
    {
      id: "heartbeat", name: "Heartbeat", hint: "Lub-dub, lub-dub", dur: 3.6,
      play(ctx, out, t) {
        const beat = (at, f1, f2, lvl) => {
          const o = osc(ctx, "sine", f1), lp = filter(ctx, "lowpass", 160), g = gain(ctx, 0);
          o.frequency.setValueAtTime(f1, at); o.frequency.exponentialRampToValueAtTime(f2, at + 0.15);
          chain(o, lp, g, out); hit(g.gain, at, lvl, 0.18, 0.008); o.start(at); o.stop(at + 0.25);
          const n = noise(ctx, 0.1, "brown"), nl = filter(ctx, "lowpass", 220), ng = gain(ctx, 0); chain(n, nl, ng, out); hit(ng.gain, at, lvl * 0.6, 0.07); n.start(at); n.stop(at + 0.1);
        };
        for (let k = 0; k < 4; k++) { const at = t + 0.05 + k * 0.85; beat(at, 70, 45, 0.75); beat(at + 0.27, 85, 55, 0.55); }
      },
    },
    {
      id: "wind", name: "Spooky wind", hint: "A howling wind on a dark night", dur: 6.5,
      play(ctx, out, t) {
        const n = noise(ctx, 6.5, "pink"), bp = filter(ctx, "bandpass", 600, 9), bp2 = filter(ctx, "bandpass", 1100, 18), g = gain(ctx, 0), g2 = gain(ctx, 0.5);
        chain(n, bp, g, out); chain(n, bp2, g2, g);
        // slow, uneven gusts
        const pts = 200, c1 = new Float32Array(pts), c2 = new Float32Array(pts), a = R() * 6, b = R() * 6;
        for (let i = 0; i < pts; i++) { const s = (i / pts) * 6.5; c1[i] = 600 + 330 * Math.sin(s * 0.9 + a) + 160 * Math.sin(s * 2.3 + b); c2[i] = 1100 + 450 * Math.sin(s * 0.6 + b) + 200 * Math.sin(s * 1.7 + a); }
        bp.frequency.setValueCurveAtTime(c1, t, 6.5); bp2.frequency.setValueCurveAtTime(c2, t, 6.5);
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(5, t + 1.2); g.gain.setValueAtTime(5, t + 4.8); g.gain.linearRampToValueAtTime(0.0001, t + 6.4);
        n.start(t); n.stop(t + 6.5);
      },
    },
    {
      id: "bubbles", name: "Bubble pops", hint: "Pop, pop… pop pop", dur: 1.8,
      play(ctx, out, t) {
        const times = [0, 0.18, 0.31, 0.62, 0.74, 1.05, 1.18, 1.45];
        times.forEach((dt) => {
          const at = t + dt + R() * 0.04, base = 280 + R() * 300;
          const o = osc(ctx, "sine", base), g = gain(ctx, 0);
          o.frequency.setValueAtTime(base, at); o.frequency.exponentialRampToValueAtTime(base * 4.5, at + 0.045);
          chain(o, g, out); hit(g.gain, at, 0.75, 0.06, 0.002); o.start(at); o.stop(at + 0.08);
        });
      },
    },
    {
      id: "clock", name: "Clock ticking", hint: "Tick, tock, tick, tock", dur: 4.3,
      play(ctx, out, t) {
        for (let k = 0; k < 8; k++) {
          const at = t + 0.05 + k * 0.5, tock = k % 2 === 1;
          const n = noise(ctx, 0.03), bp = filter(ctx, "bandpass", tock ? 2100 : 3200, 6), g = gain(ctx, 0);
          chain(n, bp, g, out); hit(g.gain, at, 3.2, 0.03, 0.001); n.start(at); n.stop(at + 0.03);
          const o = osc(ctx, "sine", tock ? 1500 : 1900), og = gain(ctx, 0); chain(o, og, out); hit(og.gain, at, 0.25, 0.04, 0.001); o.start(at); o.stop(at + 0.06);
        }
      },
    },
  ];

  root.SFX_SOUNDS = SOUNDS;
})(typeof window !== "undefined" ? window : globalThis);
