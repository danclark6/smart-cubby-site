// Calculator math for the Toolbox. Reads an expression like "2(3+4)^2 - sin(30)" and works it out.
// It never uses eval(): it reads the expression piece by piece, so only math can run.
// The page loads this file; tests/toolbox.test.mjs checks it.
(function (root) {
  const FUNCS = {
    sin: (x, deg) => Math.sin(deg ? x * Math.PI / 180 : x),
    cos: (x, deg) => Math.cos(deg ? x * Math.PI / 180 : x),
    tan: (x, deg) => {
      // tan(90°) is undefined, not a huge number
      if (deg && Math.abs(((x % 180) + 180) % 180 - 90) < 1e-9) return NaN;
      return Math.tan(deg ? x * Math.PI / 180 : x);
    },
    asin: (x, deg) => { const r = Math.asin(x); return deg ? r * 180 / Math.PI : r; },
    acos: (x, deg) => { const r = Math.acos(x); return deg ? r * 180 / Math.PI : r; },
    atan: (x, deg) => { const r = Math.atan(x); return deg ? r * 180 / Math.PI : r; },
    ln: (x) => Math.log(x),
    log: (x) => Math.log10(x),
    sqrt: (x) => Math.sqrt(x),
    cbrt: (x) => Math.cbrt(x),
    abs: (x) => Math.abs(x),
  };
  const CONSTS = { "π": Math.PI, pi: Math.PI, e: Math.E };

  class CalcError extends Error {}

  // Turn the text into tokens: numbers, names, operators and brackets.
  function tokenize(src) {
    const s = String(src).replace(/×/g, "*").replace(/÷/g, "/").replace(/[−–]/g, "-").replace(/√/g, "sqrt").replace(/∛/g, "cbrt").replace(/\s+/g, "");
    const out = [];
    let i = 0;
    while (i < s.length) {
      const ch = s[i];
      const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
      if (num && /[\d.]/.test(ch)) { out.push({ t: "num", v: parseFloat(num[0]) }); i += num[0].length; continue; }
      const name = /^(asin|acos|atan|sin|cos|tan|ln|log|sqrt|cbrt|abs|ans|pi|π|e)/i.exec(s.slice(i));
      if (name) { out.push({ t: "name", v: name[0].toLowerCase() }); i += name[0].length; continue; }
      if ("+-*/^()!%".includes(ch)) { out.push({ t: "op", v: ch }); i++; continue; }
      throw new CalcError("I don't understand “" + ch + "”.");
    }
    return out;
  }

  function factorial(n) {
    if (n < 0 || !Number.isInteger(n)) throw new CalcError("Factorial (!) only works on whole numbers 0 or more.");
    if (n > 170) return Infinity;
    let r = 1; for (let k = 2; k <= n; k++) r *= k; return r;
  }

  // Grammar (lowest to highest):  expr = term (+|- term)* ; term = unary ((*|/|implied) unary)* ;
  // unary = (-|+) unary | power ; power = postfix (^ unary)? ; postfix = atom (! | %)* ; atom = number | name | name(expr) | (expr)
  function evaluate(src, opts) {
    opts = opts || {};
    const deg = !!opts.degrees, ans = opts.ans == null ? 0 : opts.ans;
    const toks = tokenize(src);
    if (!toks.length) throw new CalcError("Type something to work out.");
    let p = 0;
    const peek = () => toks[p];
    const isOp = (v) => peek() && peek().t === "op" && peek().v === v;
    const startsAtom = () => peek() && (peek().t === "num" || peek().t === "name" || (peek().t === "op" && peek().v === "("));

    function expr() {
      let v = term();
      while (isOp("+") || isOp("-")) { const op = toks[p++].v; const r = term(); v = op === "+" ? v + r : v - r; }
      return v;
    }
    function term() {
      let v = unary();
      for (;;) {
        if (isOp("*")) { p++; v *= unary(); }
        else if (isOp("/")) { p++; const r = unary(); if (r === 0) throw new CalcError("You can't divide by zero."); v /= r; }
        else if (startsAtom()) v *= power(); // 2π, 3(4+1), 2sin(30)
        else return v;
      }
    }
    function unary() {
      if (isOp("-")) { p++; return -unary(); }
      if (isOp("+")) { p++; return unary(); }
      return power();
    }
    function power() {
      const base = postfix();
      if (isOp("^")) { p++; const ex = unary(); return Math.pow(base, ex); } // right-associative: 2^3^2 = 2^9
      return base;
    }
    function postfix() {
      let v = atom();
      for (;;) {
        if (isOp("!")) { p++; v = factorial(v); }
        else if (isOp("%")) { p++; v = v / 100; }
        else return v;
      }
    }
    function atom() {
      const tk = toks[p];
      if (!tk) throw new CalcError("The expression ends too soon.");
      if (tk.t === "num") { p++; return tk.v; }
      if (tk.t === "op" && tk.v === "(") {
        p++; const v = expr();
        if (isOp(")")) p++; // a missing ")" at the very end is forgiven, like most calculators
        else if (p < toks.length) throw new CalcError("A bracket is missing.");
        return v;
      }
      if (tk.t === "name") {
        p++;
        if (tk.v === "ans") return ans;
        if (tk.v in CONSTS) return CONSTS[tk.v];
        const f = FUNCS[tk.v];
        // A function takes the bracketed value after it, or the next value: "sin 30", "√9"
        const arg = isOp("(") ? atom() : power();
        return f(arg, deg);
      }
      if (tk.t === "op" && tk.v === ")") throw new CalcError("There's an extra “)”.");
      throw new CalcError("Something's missing before “" + tk.v + "”.");
    }

    const v = expr();
    if (p < toks.length) {
      const tk = toks[p];
      throw new CalcError(tk.v === ")" ? "There's an extra “)”." : "Something's missing near “" + tk.v + "”.");
    }
    if (Number.isNaN(v)) throw new CalcError("That's undefined.");
    if (!Number.isFinite(v)) throw new CalcError("That number is too big.");
    return v;
  }

  // Show a result the way people expect: 0.1 + 0.2 = 0.3, not 0.30000000000000004.
  function format(v) {
    if (Object.is(v, -0) || Math.abs(v) < 1e-13) return "0";
    const r = Number(v.toPrecision(12));
    const a = Math.abs(r);
    if (a >= 1e15 || a < 1e-9) return r.toExponential().replace(/\.?0+e/, "e").replace("e+", "e");
    return String(r);
  }

  root.ToolboxCalc = { evaluate, format, CalcError };
})(typeof window !== "undefined" ? window : globalThis);
