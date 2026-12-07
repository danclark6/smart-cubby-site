// Dictionary lookups for the Toolbox: which file holds a word, the base form of a word
// (geese -> goose, running -> run), and suggestions for misspellings.
// The page loads this file; tests/dictionary.test.mjs checks it.
(function (root) {
  // Tidy what a student typed: lower case, plain spaces and apostrophes.
  function normalize(q) {
    return String(q || "")
      .toLowerCase()
      .replace(/[’‘]/g, "'")
      .replace(/[_\s]+/g, " ")
      .replace(/^[^a-z0-9']+|[^a-z0-9'.]+$/g, "")
      .trim();
  }

  // The dictionary is split into files by alphabetical runs; index.json lists where each starts.
  function fileFor(word, buckets) {
    let lo = 0, hi = buckets.length - 1, ans = buckets[0][1];
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (buckets[mid][0] <= word) { ans = buckets[mid][1]; lo = mid + 1; } else hi = mid - 1;
    }
    return ans;
  }

  // Regular endings, after WordNet's own "morphy" rules, plus doubled letters (running -> run).
  const RULES = [
    ["ses", "s"], ["xes", "x"], ["zes", "z"], ["ches", "ch"], ["shes", "sh"], ["men", "man"], ["ies", "y"],
    ["es", "e"], ["es", ""], ["s", ""], ["ed", "e"], ["ed", ""], ["ing", "e"], ["ing", ""],
    ["er", ""], ["est", ""], ["er", "e"], ["est", "e"], ["ier", "y"], ["iest", "y"], ["ied", "y"],
  ];
  // Possible base forms to try, most likely first. The word itself comes first.
  function candidates(word) {
    const out = [word];
    for (const [end, repl] of RULES) {
      if (word.length > end.length + 1 && word.endsWith(end)) {
        const stem = word.slice(0, -end.length) + repl;
        out.push(stem);
        // stopped -> stopp -> stop, bigger -> bigg -> big
        if (!repl && /([b-df-hj-np-tv-z])\1$/.test(stem)) out.push(stem.slice(0, -1));
      }
    }
    return [...new Set(out)];
  }

  // Edit distance with swaps counted as one change (teh -> the).
  function distance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    const d = [];
    for (let i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      let rowMin = Infinity;
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        rowMin = Math.min(rowMin, d[i][j]);
      }
      if (rowMin > max) return max + 1;
    }
    return d[a.length][b.length];
  }

  // Close spellings from a list of words, closest first.
  function closeMatches(word, words, limit) {
    limit = limit || 5;
    const max = word.length <= 4 ? 1 : 2;
    const scored = [];
    for (const w of words) {
      if (w === word || w.includes(" ")) continue;
      const dist = distance(word, w, max);
      if (dist <= max) scored.push([dist, Math.abs(w.length - word.length), w]);
    }
    scored.sort((x, y) => x[0] - y[0] || x[1] - y[1] || (x[2] < y[2] ? -1 : 1));
    return scored.slice(0, limit).map((s) => s[2]);
  }

  // Words that start with what's typed so far (for the suggestion list).
  // words: {word: entry}. Common words first (entry.f), scientific names (entry.t) last,
  // then single words before phrases, then shorter.
  function startingWith(prefix, words, limit) {
    limit = limit || 8;
    const out = [];
    for (const w in words) if (w.startsWith(prefix)) out.push(w);
    const f = (w) => (words[w] && words[w].f) || 0, t = (w) => (words[w] && words[w].t) || 0;
    out.sort((a, b) => f(b) - f(a) || t(a) - t(b) || (a.includes(" ") - b.includes(" ")) || a.length - b.length || (a < b ? -1 : 1));
    return out.slice(0, limit);
  }

  // Find what a student meant. getFile(name) returns (a promise of) one dictionary file.
  // Returns {word, entry, also:[other base words], formOf} or {word: null, near:[suggestions]}.
  //  - "geese", "ate": irregular forms go to their base word first (goose, eat).
  //  - "running": the word's own entry is shown, with "also see run".
  async function resolve(q, buckets, getFile) {
    const word = normalize(q);
    if (!word) return { word: null, near: [] };
    const get = async (w) => (await getFile(fileFor(w, buckets))).words[w] || null;
    const own = await getFile(fileFor(word, buckets));
    const irregular = (own.forms && own.forms[word]) || [];
    for (const base of irregular) {
      const e = await get(base);
      if (e) return { word: base, entry: e, formOf: word, also: own.words[word] ? [word] : [] };
    }
    const bases = [];
    for (const c of candidates(word).slice(1)) if (!bases.includes(c) && (await get(c))) bases.push(c);
    if (own.words[word]) return { word, entry: own.words[word], also: bases.slice(0, 2) };
    if (bases.length) return { word: bases[0], entry: await get(bases[0]), formOf: word, also: bases.slice(1, 3) };
    // Not found: suggest close spellings from this file and its neighbours.
    const i = buckets.findIndex((b) => b[1] === fileFor(word, buckets));
    let pool = Object.keys(own.words);
    if (i > 0) pool = pool.concat(Object.keys((await getFile(buckets[i - 1][1])).words));
    if (i < buckets.length - 1) pool = pool.concat(Object.keys((await getFile(buckets[i + 1][1])).words));
    return { word: null, near: closeMatches(word, pool) };
  }

  root.ToolboxDict = { normalize, fileFor, candidates, distance, closeMatches, startingWith, resolve };
})(typeof window !== "undefined" ? window : globalThis);
