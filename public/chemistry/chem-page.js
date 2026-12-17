// Chemistry Tools page: tabs, the detail level, and the three tools.
(() => {
  const $ = (id) => document.getElementById(id);
  const C = window.ChemLogic;
  const E = C.buildElements(window.ELEMENT_ROWS);
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs, parent, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; if (parent) parent.append(e); return e; };
  const fmt = (v, d = 2) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString("en-US", { maximumFractionDigits: d });
  const minus = (s) => String(s).replace(/^-/, "−");
  const used = {};
  const markUsed = (tool) => { if (!used[tool]) { used[tool] = true; scHit({ e: "ch_use", tool }); } };
  const isDark = () => getComputedStyle(document.documentElement).getPropertyValue("--panel").trim().toLowerCase() !== "#ffffff";

  // ---------- detail level ----------
  let detail = false;
  try { detail = localStorage.getItem("smartcubby.chem.detail") === "more"; } catch (e) {}
  function setDetail(on) {
    detail = on;
    document.body.classList.toggle("detail", on);
    $("lvlSimple").setAttribute("aria-pressed", String(!on)); $("lvlMore").setAttribute("aria-pressed", String(on));
    try { localStorage.setItem("smartcubby.chem.detail", on ? "more" : "simple"); } catch (e) {}
    showElement(selected); drawPhase(); drawBE();
  }
  $("lvlSimple").onclick = () => setDetail(false);
  $("lvlMore").onclick = () => setDetail(true);

  // ---------- tabs ----------
  const TABS = ["periodic-table", "phase-diagram", "binding-energy"];
  function showTab(id, focus) {
    if (!TABS.includes(id)) id = "periodic-table";
    TABS.forEach((t) => { $(t).hidden = t !== id; $("tab-" + t).setAttribute("aria-selected", String(t === id)); $("tab-" + t).tabIndex = t === id ? 0 : -1; });
    if (focus) $("tab-" + id).focus();
    try { history.replaceState(null, "", "#" + id); } catch (e) {}
    requestAnimationFrame(() => { drawPhase(); drawBE(); });
  }
  TABS.forEach((t, i) => {
    $("tab-" + t).addEventListener("click", () => showTab(t));
    $("tab-" + t).addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); showTab(TABS[(i + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length], true); }
    });
  });

  // =====================================================================
  // PERIODIC TABLE
  // =====================================================================
  const CAT_ORDER = ["alkali", "alkaline", "transition", "post", "metalloid", "nonmetal", "halogen", "noble", "lanthanide", "actinide"];
  const CAT_LIGHT = { alkali: "#f5c2b6", alkaline: "#f7d9a8", transition: "#f0e6a8", post: "#cfe6c4", metalloid: "#b5e0d8", nonmetal: "#bcd6f2", halogen: "#d1cbf3", noble: "#e5c6f0", lanthanide: "#e6dbc8", actinide: "#f2cfdc" };
  const CAT_DARK = { alkali: "#6e3a30", alkaline: "#6b4f25", transition: "#5c5424", post: "#34532e", metalloid: "#22524a", nonmetal: "#2a4a6c", halogen: "#403a6e", noble: "#583667", lanthanide: "#564a38", actinide: "#653447" };
  const TRENDS = {
    en: { key: "en", name: "Electronegativity", unit: "", low: "pulls weakly", high: "pulls strongly",
      simple: "How strongly an atom pulls on electrons it shares. It goes up toward the top right; fluorine pulls hardest.",
      more: "Pauling scale. Increases across a period and up a group; fluorine (3.98) is the highest. Noble gases mostly have no value." },
    radius: { key: "radius", name: "Atom size", unit: " pm", low: "small", high: "large",
      simple: "How big the atom is. Atoms get bigger going down (more shells) and smaller going right (a stronger pull from the nucleus).",
      more: "Van der Waals radius in picometers (pm; 1 pm = a trillionth of a meter). Decreases across a period, increases down a group." },
    ie: { key: "ie", name: "Ionization energy", unit: " eV", low: "easy to remove", high: "hard to remove",
      simple: "How much energy it takes to pull one electron off. Metals on the left lose electrons easily; noble gases hold on tight.",
      more: "First ionization energy in electron volts (1 eV = 96.49 kJ/mol). Increases across a period, decreases down a group." },
  };
  let mode = "groups", focusCat = null, selected = E.find((e) => e.symbol === "C");

  // sequential color: one hue, light to dark (light theme) or dark to light (dark theme)
  const mix = (a, b, t) => { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const A = p(a), B = p(b); return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join(""); };
  const rampEnds = () => (isDark() ? ["#2a2340", "#cdb8f5"] : ["#f2edfa", "#4a2b85"]);
  const lum = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  function trendRange(k) { const v = E.map((e) => e[k]).filter((x) => x != null); return [Math.min(...v), Math.max(...v)]; }
  function colorsFor(e) {
    if (mode === "groups") return { fill: (isDark() ? CAT_DARK : CAT_LIGHT)[e.cat], txt: "var(--ink)" };
    const v = e[TRENDS[mode].key];
    if (v == null) return null;
    const [lo, hi] = trendRange(TRENDS[mode].key), [a, b] = rampEnds();
    const f = mix(a, b, (v - lo) / (hi - lo));
    return { fill: f, txt: lum(f) > 0.5 ? "#232a3a" : "#ffffff" };
  }
  const sup = (s) => s.replace(/(\d)([spdf])(\d+)/g, (m, n, l, k) => n + l + [...k].map((d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d]).join("")).replace(/\]/g, "] ");

  const cells = [];
  function buildTable() {
    const g = $("ptGrid");
    for (const e of E) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "cell"; b.style.gridRow = e.row; b.style.gridColumn = e.col; b.tabIndex = -1;
      b.setAttribute("aria-label", `${e.name}, ${e.z}`); b.setAttribute("aria-pressed", "false");
      b.innerHTML = `<span class="z">${e.z}</span><span class="sym">${e.symbol}</span><span class="sub"></span>`;
      b.onclick = () => { select(e); markUsed("periodic-table"); };
      b.onkeydown = (ev) => move(ev, e);
      g.append(b); cells[e.z] = b;
    }
    // placeholders where the lanthanides and actinides belong
    for (const [row, txt] of [[6, "57–71"], [7, "89–103"]]) { const d = document.createElement("div"); d.className = "cell gap"; d.style.gridRow = row; d.style.gridColumn = 3; d.textContent = txt; d.setAttribute("aria-hidden", "true"); g.append(d); }
  }
  function paint() {
    const showMass = $("showMass").checked, showShells = $("showShells").checked;
    for (const e of E) {
      const b = cells[e.z], c = colorsFor(e);
      b.classList.toggle("nodata", !c);
      b.style.setProperty("--fill", c ? c.fill : ""); b.style.setProperty("--txt", c ? c.txt : "");
      b.classList.toggle("dim", !!focusCat && e.cat !== focusCat);
      const parts = [];
      if (mode !== "groups") { const v = e[TRENDS[mode].key]; parts.push(v == null ? "—" : String(v)); }
      else if (showMass) parts.push(C.massText(e));
      if (showShells) parts.push(e.shells.join("·"));
      b.querySelector(".sub").textContent = parts.join(" ");
      b.querySelector(".sub").hidden = !parts.length;
    }
    legend();
  }
  function legend() {
    const L = $("ptLegend"); L.textContent = "";
    if (mode === "groups") {
      const box = document.createElement("div"); box.className = "legend";
      for (const k of CAT_ORDER) {
        const b = document.createElement("button"); b.type = "button"; b.setAttribute("aria-pressed", String(focusCat === k));
        b.innerHTML = `<i style="background:${(isDark() ? CAT_DARK : CAT_LIGHT)[k]}"></i>${C.CATS[k]}`;
        b.title = "Highlight " + C.CATS[k].toLowerCase() + "s";
        b.onclick = () => { focusCat = focusCat === k ? null : k; markUsed("periodic-table"); paint(); };
        box.append(b);
      }
      L.append(box);
      const p = document.createElement("p"); p.className = "small"; p.textContent = "Click a group name to highlight it."; L.append(p);
    } else {
      const t = TRENDS[mode], [lo, hi] = trendRange(t.key), [a, b] = rampEnds();
      const r = document.createElement("div"); r.className = "ramp";
      r.innerHTML = `<span>${t.low} (${lo}${t.unit})</span><span class="bar" style="background:linear-gradient(90deg, ${a}, ${b})"></span><span>${t.high} (${hi}${t.unit})</span><span class="hatch"></span><span>no data</span>`;
      L.append(r);
      const p = document.createElement("p"); p.className = "trend-note"; p.textContent = detail ? t.more : t.simple; L.append(p);
    }
  }
  document.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => {
    mode = b.dataset.mode; focusCat = null; markUsed("periodic-table");
    document.querySelectorAll("[data-mode]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    paint(); showElement(selected);
  }));
  $("showMass").onchange = paint; $("showShells").onchange = paint;

  // keyboard: arrows move around the table
  function move(ev, e) {
    const d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[ev.key];
    if (!d) return;
    ev.preventDefault();
    let r = e.row, c = e.col;
    for (let i = 0; i < 20; i++) {
      r += d[0]; c += d[1];
      if (r === 8) r += d[0];
      if (r < 1 || r > 10 || c < 1 || c > 18) return;
      const n = E.find((x) => x.row === r && x.col === c);
      if (n) { select(n, true); return; }
    }
  }
  function select(e, focus) {
    if (selected) { cells[selected.z].setAttribute("aria-pressed", "false"); cells[selected.z].tabIndex = -1; }
    selected = e; cells[e.z].setAttribute("aria-pressed", "true"); cells[e.z].tabIndex = 0;
    if (focus) cells[e.z].focus();
    showElement(e);
  }
  $("ptFind").addEventListener("input", () => {
    const q = $("ptFind").value.trim().toLowerCase(); if (!q) return;
    const hit = E.find((e) => String(e.z) === q || e.symbol.toLowerCase() === q) || E.find((e) => e.name.toLowerCase().startsWith(q));
    if (hit) { select(hit); markUsed("periodic-table"); }
  });
  $("ptFind").addEventListener("keydown", (ev) => { if (ev.key === "Enter" && selected) cells[selected.z].focus(); });

  const STATE = { s: "Solid", l: "Liquid", g: "Gas", "?": "Unknown (it lasts too briefly to find out)" };
  function bohr(e) {
    const n = e.shells.length, size = 170, c = size / 2, r0 = 16, step = (c - r0 - 8) / n;
    const svg = el("svg", { class: "bohr", viewBox: `0 0 ${size} ${size}`, role: "img", "aria-label": `Electron shells of ${e.name}: ${e.shells.join(", ")}` });
    e.shells.forEach((k, i) => {
      const r = r0 + step * (i + 1);
      el("circle", { class: "ring", cx: c, cy: c, r }, svg);
      for (let j = 0; j < k; j++) { const a = (j / k) * 2 * Math.PI - Math.PI / 2 + i * 0.3; el("circle", { class: "e" + (i === n - 1 ? " val" : ""), cx: c + r * Math.cos(a), cy: c + r * Math.sin(a), r: k > 18 ? 2 : 3 }, svg); }
    });
    el("circle", { class: "nuc", cx: c, cy: c, r: r0 }, svg);
    el("text", { class: "nucl", x: c, y: c + 5, "text-anchor": "middle" }, svg, e.symbol);
    return svg;
  }
  function showElement(e) {
    if (!e) return;
    const card = $("elCard"), c = colorsFor(e) || { fill: "var(--panel)", txt: "var(--ink)" };
    const rows = [];
    rows.push(["Atomic number", `${e.z} <span class="small">(${e.z} protons${detail ? "" : ", and " + e.z + " electrons"})</span>`]);
    rows.push(["Atomic mass", `<span class="num">${C.massText(e)}</span>${detail ? " u" : ""}${C.massText(e).startsWith("[") ? ' <span class="small">(no stable form; this is its longest-lasting isotope)</span>' : ""}`]);
    rows.push(["At room temp.", STATE[e.state]]);
    rows.push(["Electrons per shell", `<span class="num">${e.shells.join(", ")}</span>`]);
    if (e.valence != null) rows.push(["Valence electrons", `${e.valence} <span class="small">(in the outer shell, ${detail ? "used in bonding" : "shown in coral"})</span>`]);
    if (detail) {
      rows.push(["Configuration", `<span class="num">${sup(e.config)}</span>${e.predicted ? ' <span class="small">(predicted)</span>' : ""}`]);
      rows.push(["Period, group", `${e.period}, ${e.group ?? (e.cat === "lanthanide" ? "lanthanide (f-block)" : "actinide (f-block)")}`]);
    }
    rows.push(["Electronegativity", e.en == null ? '<span class="small">no value</span>' : `<span class="num">${e.en}</span>`]);
    rows.push(["Atom size", e.radius == null ? '<span class="small">not measured</span>' : `<span class="num">${e.radius} pm</span>${detail ? ' <span class="small">(van der Waals radius)</span>' : ""}`]);
    rows.push(["Ionization energy", e.ie == null ? '<span class="small">not measured</span>' : `<span class="num">${e.ie} eV</span>${detail ? ` <span class="small">(${fmt(e.ie * 96.485, 0)} kJ/mol)</span>` : ""}`]);
    card.innerHTML = `<div class="big-tile" style="--fill:${c.fill};--txt:${c.txt}"><span class="z">${e.z}</span><span class="sym">${e.symbol}</span><span class="m">${C.massText(e)}</span></div>
      <div class="el-info"><h3>${e.name}</h3><div class="cat">${C.CATS[e.cat]}</div><dl class="facts">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl></div>`;
    card.append(bohr(e));
  }
  buildTable(); paint(); select(selected);

  // =====================================================================
  // PHASE DIAGRAMS
  // =====================================================================
  let sub = C.PHASES[0], probe = { T: 293.15, P: C.ATM };
  const K0 = 273.15;
  const tText = (T) => detail ? `${minus(fmt(T - K0, 1))} °C (${fmt(T, 1)} K)` : `${minus(fmt(T - K0, 0))} °C`;
  function pText(P) {
    const atm = P / C.ATM;
    const a = atm >= 100 ? fmt(atm, 0) : atm >= 1 ? fmt(atm, 2) : atm >= 0.01 ? fmt(atm, 3) : atm.toPrecision(2);
    if (!detail) return `${a} atm`;
    const kp = P / 1000;
    return `${a} atm (${kp >= 1000 ? fmt(kp / 1000, 2) + " MPa" : kp >= 1 ? fmt(kp, 1) + " kPa" : fmt(P, 0) + " Pa"})`;
  }
  function ranges(s) {
    const [Tt, Pt] = s.tp, [Tc, Pc] = s.cp, span = Tc - Tt;
    return { T0: Tt - 0.35 * span, T1: Tc + 0.25 * span, P0: Math.min(Pt, C.ATM) / 30, P1: Pc * 15 };
  }
  for (const s of C.PHASES) {
    const b = document.createElement("button"); b.type = "button"; b.innerHTML = `${s.name} <span class="small">${s.formula}</span>`; b.setAttribute("aria-pressed", String(s === sub));
    b.onclick = () => { sub = s; markUsed("phase-diagram"); [...$("phSubs").children].forEach((x) => x.setAttribute("aria-pressed", String(x === b))); probe = startProbe(s); drawPhase(); };
    $("phSubs").append(b);
  }
  function startProbe(s) { return { T: s.id === "water" || s.id === "co2" || s.id === "ammonia" ? 293.15 : s.atOneAtm.boils + 10, P: C.ATM }; }
  let geo = null;
  function drawPhase() {
    const svg = $("phSvg"), box = svg.getBoundingClientRect();
    if (box.width < 20) return;
    const W = box.width, H = box.height, m = { l: 78, r: 14, t: 14, b: 46 };
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.textContent = "";
    const s = sub, R = ranges(s), [Tt, Pt] = s.tp, [Tc, Pc] = s.cp;
    const lx = Math.log10(R.P0), hx = Math.log10(R.P1);
    const X = (T) => m.l + (T - R.T0) / (R.T1 - R.T0) * (W - m.l - m.r);
    const Y = (P) => H - m.b - (Math.log10(P) - lx) / (hx - lx) * (H - m.t - m.b);
    geo = { X, Y, R, m, W, H };
    const defs = el("defs", {}, svg);
    const pat = el("pattern", { id: "superHatch", width: 8, height: 8, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
    el("rect", { width: 8, height: 8, fill: "var(--liquid)" }, pat); el("rect", { width: 4, height: 8, fill: "var(--gas)" }, pat);
    const clip = el("clipPath", { id: "plotClip" }, defs); el("rect", { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b }, clip);
    const g = el("g", { "clip-path": "url(#plotClip)" }, svg);
    const path = (pts) => "M" + pts.map(([T, P]) => X(T).toFixed(1) + "," + Y(P).toFixed(1)).join("L");
    // where the solid–gas line drops off the bottom of the map
    const Tsub0 = 1 / (1 / Tt - Math.log(R.P0 / Pt) * 8.314462618 / s.hsub);
    const Tlo = Math.max(R.T0 - 5, Tsub0);
    const subPts = [], vapPts = [];
    for (let i = 0; i <= 60; i++) { const T = Tlo + (Tt - Tlo) * i / 60; subPts.push([T, s.sub(T)]); }
    for (let i = 0; i <= 80; i++) { const T = Tt + (Tc - Tt) * i / 80; vapPts.push([T, s.vap(T)]); }
    const meltTop = [s.meltT(R.P1 * 2), R.P1 * 2];
    const BIG = R.P1 * 2, SMALL = R.P0 / 2;
    // regions
    el("path", { class: "r-gas", d: path([[R.T0 - 50, SMALL], [R.T1 + 50, SMALL], [R.T1 + 50, Pc], [Tc, Pc], ...vapPts.slice().reverse(), ...subPts.slice().reverse(), [Tlo, SMALL]]) + "Z" }, g);
    el("path", { class: "r-solid", d: path([[R.T0 - 50, SMALL], [Tlo, SMALL], ...subPts, meltTop, [R.T0 - 50, BIG]]) + "Z" }, g);
    el("path", { class: "r-liquid", d: path([...vapPts, [Tc, BIG], meltTop]) + "Z" }, g);
    el("path", { class: "r-super", d: path([[Tc, Pc], [R.T1 + 50, Pc], [R.T1 + 50, BIG], [Tc, BIG]]) + "Z" }, g);
    // grid: pressure decades and temperature steps
    const gbase = detail ? 1 : C.ATM;
    for (let d = Math.ceil(Math.log10(R.P0 / gbase)); d <= Math.floor(Math.log10(R.P1 / gbase)); d++) {
      const y = Y(gbase * 10 ** d); el("line", { class: "grid", x1: m.l, x2: W - m.r, y1: y, y2: y, opacity: 0.6 }, g);
    }
    // boundaries
    el("path", { class: "bound", d: path(subPts) }, g);
    el("path", { class: "bound", d: path(vapPts) }, g);
    el("path", { class: "bound approx", d: path([[Tt, Pt], meltTop]) }, g);
    el("path", { class: "dashed", d: path([[Tc, Pc], [R.T1 + 50, Pc]]) + path([[Tc, Pc], [Tc, BIG]]) }, g);
    // 1 atm line
    const ya = Y(C.ATM);
    el("line", { class: "atm", x1: m.l, x2: W - m.r, y1: ya, y2: ya }, g);
    el("text", { class: "atm-lbl", x: W - m.r - 6, y: ya - 6, "text-anchor": "end" }, g, W < 500 ? "1 atm" : "1 atm (normal air pressure)");
    // region labels
    const lbl = (T, P, t) => el("text", { class: "rlbl", x: X(T), y: Y(P), "text-anchor": "middle", style: W < 500 ? "font-size:16px" : "" }, g, t);
    lbl(R.T0 + (Tt - R.T0) * 0.45, 10 ** (lx + (hx - lx) * 0.72), "Solid");
    lbl(Tt + (Tc - Tt) * 0.4, 10 ** (lx + (hx - lx) * 0.7), "Liquid");
    lbl(Tt + (Tc - Tt) * 0.62, 10 ** (lx + (hx - lx) * 0.2), "Gas");
    if (W >= 500) {
      const sc = el("text", { class: "rlbl", x: X((Tc + R.T1) / 2), y: Y(Pc * 4), "text-anchor": "middle", style: "font-size:15px" }, g);
      el("tspan", { x: X((Tc + R.T1) / 2), dy: 0 }, sc, "Super-"); el("tspan", { x: X((Tc + R.T1) / 2), dy: 16 }, sc, "critical");
    }
    // key points
    const key = (T, P, t, dx, anchor) => { el("circle", { class: "key", cx: X(T), cy: Y(P), r: 6 }, g); el("text", { class: "key-lbl", x: X(T) + dx, y: Y(P) + (dx > 0 ? 18 : -10), "text-anchor": anchor }, g, t); };
    key(Tt, Pt, "Triple point", 8, "start");
    key(Tc, Pc, "Critical point", -8, "end");
    // axes
    el("line", { stroke: "var(--ink)", "stroke-width": 1.5, x1: m.l, x2: m.l, y1: m.t, y2: H - m.b }, svg);
    el("line", { stroke: "var(--ink)", "stroke-width": 1.5, x1: m.l, x2: W - m.r, y1: H - m.b, y2: H - m.b }, svg);
    // pressure labels: powers of ten in atmospheres (simple) or pascals (more detail)
    const base = detail ? 1 : C.ATM;
    for (let d = Math.ceil(Math.log10(R.P0 / base)); d <= Math.floor(Math.log10(R.P1 / base)); d++) {
      const P = base * 10 ** d, y = Y(P);
      const t = detail ? (P >= 1e6 ? 10 ** (d - 6) + " MPa" : P >= 1e3 ? 10 ** (d - 3) + " kPa" : P + " Pa")
        : (d >= 0 ? (10 ** d).toLocaleString("en-US") : (10 ** d).toFixed(-d)) + " atm";
      el("text", { x: m.l - 6, y: y + 4, "text-anchor": "end" }, svg, t);
    }
    // temperature ticks: round °C steps
    const spanC = R.T1 - R.T0, step = [5, 10, 20, 25, 50, 100, 200].find((x) => spanC / x <= 8);
    for (let c = Math.ceil((R.T0 - K0) / step) * step; c <= R.T1 - K0; c += step) {
      const x = X(c + K0); el("line", { stroke: "var(--muted)", x1: x, x2: x, y1: H - m.b, y2: H - m.b + 5 }, svg);
      el("text", { x, y: H - m.b + 18, "text-anchor": "middle" }, svg, minus(c) + (detail ? "" : "°"));
    }
    el("text", { class: "ax", x: (m.l + W - m.r) / 2, y: H - 8, "text-anchor": "middle" }, svg, "Temperature (°C)");
    el("text", { class: "ax", x: 14, y: (m.t + H - m.b) / 2, "text-anchor": "middle", transform: `rotate(-90 14 ${(m.t + H - m.b) / 2})` }, svg, detail || W < 500 ? "Pressure" : "Pressure (atmospheres)");
    // the probe
    const px = X(probe.T), py = Y(probe.P);
    el("line", { class: "cross", x1: px, x2: px, y1: m.t, y2: H - m.b }, g); el("line", { class: "cross", x1: m.l, x2: W - m.r, y1: py, y2: py }, g);
    el("circle", { class: "probe-ring", cx: px, cy: py, r: 14 }, g);
    el("circle", { class: "probe", cx: px, cy: py, r: 8 }, g);
    readPhase();
  }
  const PHASE_BLURB = {
    solid: "The particles are locked in place and only vibrate.",
    liquid: "The particles touch but slide past each other, so it flows.",
    gas: "The particles are far apart and fly around freely.",
    supercritical: "Past the critical point, liquid and gas become the same thing: a fluid that flows like a liquid but fills its container like a gas.",
  };
  const PHASE_NAME = (s, ph) => ph === "solid" && s.id === "water" ? "Solid (ice)" : ph === "solid" && s.id === "co2" ? "Solid (dry ice)" : ph === "gas" && s.id === "water" ? "Gas (water vapor)" : C.PHASE_WORDS[ph];
  // Is the point sitting on a line (within a few pixels)? Then two phases are there together.
  function onLine() {
    if (!geo) return null;
    const s = sub, { X, Y } = geo, near = (a, b) => Math.abs(a - b) < 5;
    if (near(X(probe.T), X(s.tp[0])) && near(Y(probe.P), Y(s.tp[1]))) return "triple";
    if (near(X(probe.T), X(s.cp[0])) && near(Y(probe.P), Y(s.cp[1]))) return "critical";
    if (probe.T < s.tp[0] && near(Y(probe.P), Y(s.sub(probe.T)))) return "sub";
    if (probe.T >= s.tp[0] && probe.T <= s.cp[0] && near(Y(probe.P), Y(s.vap(probe.T)))) return "boil";
    if (probe.P > s.tp[1] && near(X(probe.T), X(s.meltT(probe.P)))) return "melt";
    return null;
  }
  const LINE_WORDS = {
    triple: ["Triple point", "Solid, liquid and gas can all exist together here, at the same time."],
    critical: ["Critical point", "The end of the liquid–gas line. Hotter or more squeezed than this, liquid and gas can't be told apart."],
    boil: ["Boiling", "On this line, liquid and gas exist together: the liquid is boiling (or the gas is condensing)."],
    melt: ["Melting", "On this line, solid and liquid exist together: it's melting (or freezing)."],
    sub: ["Subliming", "On this line, solid and gas exist together: the solid turns straight into gas (or the gas into frost)."],
  };
  function readPhase() {
    const s = sub, ph = s.phaseAt(probe.T, probe.P), line = onLine();
    if (line) {
      $("phPhase").textContent = LINE_WORDS[line][0];
      $("phWhere").innerHTML = `At <b>${tText(probe.T)}</b> and <b>${pText(probe.P)}</b>. ${LINE_WORDS[line][1]}`;
    } else {
      $("phPhase").textContent = PHASE_NAME(s, ph);
      $("phWhere").innerHTML = `At <b>${tText(probe.T)}</b> and <b>${pText(probe.P)}</b>, ${s.name.toLowerCase()} is a ${ph === "supercritical" ? "supercritical fluid" : ph}. ${PHASE_BLURB[ph]}`;
    }
    const o = s.atOneAtm, F = [];
    F.push(`<p><b>${s.name} (${s.formula})</b></p><p>${s.note}</p>`);
    if (o.sublimes) F.push(`<p>At 1 atm it <b>sublimes</b> (solid straight to gas) at <b>${tText(o.sublimes)}</b>.</p>`);
    else F.push(`<p>At 1 atm it <b>melts</b> at <b>${tText(o.melts)}</b> and <b>boils</b> at <b>${tText(o.boils)}</b>.</p>`);
    F.push(`<p><b>Triple point:</b> ${tText(s.tp[0])}, ${pText(s.tp[1])}. All three phases can exist together here.</p>`);
    F.push(`<p><b>Critical point:</b> ${tText(s.cp[0])}, ${pText(s.cp[1])}. Above this, there's no difference between liquid and gas.</p>`);
    if (detail) F.push(`<p class="small">Heat to boil at the triple point ≈ ${fmt(s.hvap(s.tp[0]) / 1000, 1)} kJ/mol; to sublime ≈ ${fmt(s.hsub / 1000, 1)} kJ/mol (from the slopes of the lines).</p>`);
    $("phFacts").innerHTML = F.join("");
    // shortcuts
    const chips = $("phChips"); chips.textContent = "";
    const add = (t, T, P) => { const b = document.createElement("button"); b.type = "button"; b.textContent = t; b.onclick = () => { probe = { T, P }; markUsed("phase-diagram"); drawPhase(); }; chips.append(b); };
    add("Room (20 °C, 1 atm)", 293.15, C.ATM);
    add("Triple point", s.tp[0], s.tp[1]);
    add("Critical point", s.cp[0], s.cp[1]);
    const boilAt = (P) => { let lo = s.tp[0], hi = s.cp[0]; for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (s.vap(mid) < P) lo = mid; else hi = mid; } return lo; };
    if (s.atOneAtm.boils) add("Boiling at 1 atm", s.atOneAtm.boils, C.ATM);
    if (s.id === "water") { add("Boiling on Mt. Everest", boilAt(0.33 * C.ATM), 0.33 * C.ATM); add("Boiling in a pressure cooker", boilAt(2 * C.ATM), 2 * C.ATM); }
    if (s.id === "co2") { add("Dry ice at 1 atm", s.atOneAtm.sublimes, C.ATM); add("Squeezed liquid (20 °C, 70 atm)", 293.15, 70 * C.ATM); }
  }
  // clicking, dragging and keys
  function probeFrom(ev) {
    if (!geo) return;
    const b = $("phSvg").getBoundingClientRect(), { R, m, W, H } = geo;
    const x = Math.min(Math.max(ev.clientX - b.left, m.l), W - m.r), y = Math.min(Math.max(ev.clientY - b.top, m.t), H - m.b);
    const T = R.T0 + (x - m.l) / (W - m.l - m.r) * (R.T1 - R.T0);
    const lp = Math.log10(R.P0) + (H - m.b - y) / (H - m.t - m.b) * (Math.log10(R.P1) - Math.log10(R.P0));
    probe = { T, P: 10 ** lp }; markUsed("phase-diagram"); drawPhase();
  }
  let dragging = false;
  $("phSvg").addEventListener("pointerdown", (e) => { dragging = true; $("phSvg").setPointerCapture(e.pointerId); probeFrom(e); });
  $("phSvg").addEventListener("pointermove", (e) => { if (dragging) probeFrom(e); });
  $("phSvg").addEventListener("pointerup", () => (dragging = false));
  $("phSvg").addEventListener("pointercancel", () => (dragging = false));
  $("phSvg").addEventListener("keydown", (e) => {
    if (!geo) return;
    const R = geo.R, dT = (R.T1 - R.T0) / 100;
    const k = { ArrowLeft: [-dT, 1], ArrowRight: [dT, 1], ArrowUp: [0, 1.15], ArrowDown: [0, 1 / 1.15] }[e.key];
    if (!k) return;
    e.preventDefault();
    probe = { T: Math.min(Math.max(probe.T + k[0], R.T0), R.T1), P: Math.min(Math.max(probe.P * k[1], R.P0), R.P1) };
    markUsed("phase-diagram"); drawPhase();
  });

  // =====================================================================
  // BINDING ENERGY
  // =====================================================================
  const NUC = C.NUCLIDES.slice().sort((a, b) => a.A - b.A || a.ba - b.ba);
  let sel = NUC.find((n) => n.sym === "Fe" && n.A === 56), highlight = [], beGeo = null;
  const nameOf = (n) => { const e = E.find((x) => x.symbol === n.sym); const special = { "H2": "Deuterium", "H3": "Tritium" }[n.sym + n.A]; return special ? `${special} (hydrogen-${n.A})` : `${e.name}-${n.A}`; };
  function drawBE() {
    const svg = $("beSvg"), box = svg.getBoundingClientRect();
    if (box.width < 20) return;
    const W = box.width, H = box.height, m = { l: 50, r: 14, t: 16, b: 46 };
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.textContent = "";
    const X = (A) => m.l + A / 250 * (W - m.l - m.r), Y = (v) => H - m.b - v / 9.5 * (H - m.t - m.b);
    beGeo = { X, Y, m, W, H };
    for (let v = 0; v <= 9; v++) { el("line", { class: "grid", x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v) }, svg); el("text", { x: m.l - 8, y: Y(v) + 4, "text-anchor": "end" }, svg, v); }
    for (let A = 0; A <= 250; A += 50) el("text", { x: X(A), y: H - m.b + 18, "text-anchor": "middle" }, svg, A);
    el("line", { stroke: "var(--ink)", "stroke-width": 1.5, x1: m.l, x2: W - m.r, y1: Y(0), y2: Y(0) }, svg);
    el("line", { stroke: "var(--ink)", "stroke-width": 1.5, x1: m.l, x2: m.l, y1: m.t, y2: Y(0) }, svg);
    el("text", { class: "ax", x: (m.l + W - m.r) / 2, y: H - 8, "text-anchor": "middle" }, svg, detail ? "Mass number A (protons + neutrons)" : "Size of the nucleus (protons + neutrons)");
    el("text", { class: "ax", x: 14, y: (m.t + H - m.b) / 2, "text-anchor": "middle", transform: `rotate(-90 14 ${(m.t + H - m.b) / 2})` }, svg, W < 500 ? "MeV per nucleon" : detail ? "Binding energy per nucleon (MeV)" : "How tightly each nucleon is held (MeV)");
    // the peak
    el("rect", { class: "peakband", x: X(50), y: m.t, width: X(66) - X(50), height: Y(0) - m.t }, svg);
    el("text", { class: "tag", x: X(58), y: Y(9.25), "text-anchor": W < 500 ? "start" : "middle" }, svg, W < 500 ? "Iron & nickel" : "Iron & nickel: most tightly held");
    // fusion and fission arrows
    const arrow = (cls, x1, y1, x2, y2, label, lx, ly, anchor) => {
      el("path", { class: "arrow " + cls, d: `M${x1},${y1} L${x2},${y2}` }, svg);
      const a = Math.atan2(y2 - y1, x2 - x1), h = 10;
      el("path", { class: cls, d: `M${x2},${y2} L${x2 - h * Math.cos(a - 0.5)},${y2 - h * Math.sin(a - 0.5)} L${x2 - h * Math.cos(a + 0.5)},${y2 - h * Math.sin(a + 0.5)}Z` }, svg);
      el("text", { class: "tag", x: lx, y: ly, "text-anchor": anchor, style: `fill:var(--${cls === "fus" ? "teal" : "coral"})` }, svg, label);
    };
    const nw = W < 500;
    arrow("fus", X(14), Y(3.2), X(40), Y(6.6), nw ? "Fusion" : "Fusion: small nuclei join", X(16), Y(2.5), "start");
    arrow("fis", X(236), Y(6.1), X(170), Y(7.1), nw ? "Fission" : "Fission: big nuclei split", X(242), Y(5.4), "end");
    if (detail && $("showModel").checked) {
      const pts = []; for (let A = 12; A <= 250; A += 2) pts.push(X(A).toFixed(1) + "," + Y(C.semf(A)).toFixed(1));
      el("path", { class: "model", d: "M" + pts.join("L") }, svg);
      el("text", { class: "tag", x: X(200), y: Y(8.4), style: "fill:var(--teal)" }, svg, "liquid-drop model");
    }
    el("path", { class: "curve", d: "M" + NUC.map((n) => X(n.A).toFixed(1) + "," + Y(n.ba).toFixed(1)).join("L") }, svg);
    for (const n of NUC) {
      const isPeak = (n.sym === "Fe" && n.A === 56) || (n.sym === "Ni" && n.A === 62);
      const hl = highlight.includes(n);
      el("circle", { class: "dot" + (isPeak ? " peak" : "") + (hl ? " hl" : "") + (n === sel ? " sel" : ""), cx: X(n.A), cy: Y(n.ba), r: n === sel ? 7 : 4.5 }, svg);
    }
    // labels for a few landmarks
    for (const [s, A, dx, dy] of W < 500 ? [["H", 2, 8, 4], ["U", 238, -6, -10]] : [["He", 4, 8, 4], ["H", 2, 8, 4], ["U", 238, -6, -10], ["C", 12, 8, 12]]) {
      const n = NUC.find((x) => x.sym === s && x.A === A); el("text", { class: "tag", x: X(n.A) + dx, y: Y(n.ba) + dy, "text-anchor": dx < 0 ? "end" : "start", style: "font-size:12px" }, svg, s + "-" + A);
    }
    if (sel) el("circle", { class: "sel-ring", cx: X(sel.A), cy: Y(sel.ba), r: 12 }, svg);
    readBE();
  }
  function readBE() {
    const n = sel; if (!n) return;
    $("beName").textContent = nameOf(n);
    const Z = E.find((x) => x.symbol === n.sym).z;
    let t = `<b>${fmt(n.ba, 2)} MeV</b> per nucleon. ${detail ? `${Z} protons + ${n.A - Z} neutrons; total binding energy ${fmt(n.total, 1)} MeV.` : `It has ${Z} protons and ${n.A - Z} neutrons.`}`;
    if (n.sym === "He" && n.A === 4) t += " Unusually tight for its size, which is why fusing hydrogen into helium gives off so much energy.";
    if ((n.sym === "Fe" && n.A === 56) || (n.sym === "Ni" && n.A === 62)) t += " This is the top of the curve. Stars can make energy by fusion only up to about here.";
    if (n.sym === "U") t += " Heavy nuclei like this are less tightly held, so splitting them releases energy.";
    $("beText").innerHTML = t;
  }
  function pickBE(ev) {
    if (!beGeo) return;
    const b = $("beSvg").getBoundingClientRect(), x = ev.clientX - b.left, y = ev.clientY - b.top;
    let best = null, bd = 1e9;
    for (const n of NUC) { const d = Math.hypot(beGeo.X(n.A) - x, (beGeo.Y(n.ba) - y) * 0.6); if (d < bd) { bd = d; best = n; } }
    if (best && bd < 60) { sel = best; markUsed("binding-energy"); drawBE(); }
  }
  $("beSvg").addEventListener("pointerdown", pickBE);
  $("beSvg").addEventListener("keydown", (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d) return;
    e.preventDefault(); const i = NUC.indexOf(sel); sel = NUC[Math.min(Math.max(i + d, 0), NUC.length - 1)]; markUsed("binding-energy"); drawBE();
  });
  $("showModel").onchange = drawBE;
  const N = (s, A) => NUC.find((x) => x.sym === s && x.A === A);
  $("exFusion").onclick = () => {
    highlight = [N("H", 2), N("H", 3), N("He", 4)]; sel = N("He", 4); markUsed("binding-energy");
    const gain = N("He", 4).total - N("H", 2).total - N("H", 3).total;
    $("exText").innerHTML = detail
      ? `Deuterium + tritium → helium-4 + a neutron. Binding energy goes from ${fmt(N("H", 2).total, 2)} + ${fmt(N("H", 3).total, 2)} to ${fmt(N("He", 4).total, 2)} MeV, releasing <b>${fmt(gain, 1)} MeV</b>. Burning one methane molecule releases about 9 eV, so this one fusion gives about <b>2 million times</b> more energy.`
      : `In the Sun, tiny hydrogen nuclei join into helium. Helium sits much higher on the curve, so its nucleons are held far more tightly, and the difference comes out as energy: about <b>${fmt(gain, 1)} MeV</b> each time. That's around 2 million times more than burning a molecule of natural gas.`;
    drawBE();
  };
  $("exFission").onclick = () => {
    highlight = [N("U", 235), N("Ba", 138), N("Kr", 84)]; sel = N("U", 235); markUsed("binding-energy");
    $("exText").innerHTML = detail
      ? `Uranium-235 absorbs a neutron and splits into two middle-sized nuclei (often near barium and krypton). They sit about 0.8–0.9 MeV per nucleon higher than uranium (${fmt(N("U", 235).ba, 2)}), and 235 nucleons × ~0.85 MeV ≈ <b>200 MeV</b> released per split.`
      : `In a nuclear power plant, a big uranium nucleus splits into two middle-sized ones. Those pieces sit higher on the curve than uranium, so splitting releases energy: about <b>200 MeV</b> per uranium atom.`;
    drawBE();
  };

  // ---------- start ----------
  new ResizeObserver(() => { drawPhase(); drawBE(); }).observe(document.querySelector(".wrap"));
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { paint(); showElement(selected); });
  window.addEventListener("hashchange", () => showTab(location.hash.slice(1)));
  setDetail(detail);
  showTab(location.hash.slice(1) || "periodic-table");
})();
