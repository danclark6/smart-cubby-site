// Builds the Toolbox dictionary files (public/toolbox/dict/) from WordNet.
//
// You only need this to rebuild the dictionary, for example to change the word filter.
// 1. Get the sources (they're not part of the site):
//      npm install --no-save wordnet-db@3.1.14 naughty-words@1.2.0
//      npm pack wndb-with-exceptions@3.0.2 && tar -xzf wndb-with-exceptions-3.0.2.tgz
//    (the last one provides WordNet's irregular forms, like ran -> run, in package/data/*.exc)
// 2. Run:
//      node scripts/build-dictionary.mjs node_modules/wordnet-db/dict package/data node_modules/naughty-words/en.json
//
// What it does:
// - Reads every word, meaning ("sense"), definition, example and synonym in WordNet 3.1.
// - Removes rude and adult meanings for a middle-school audience (see FILTER below),
//   and never lists a removed word as a synonym of a clean one.
// - Writes about 60 small files, each covering a run of the alphabet, plus index.json,
//   so a lookup downloads only one small file from this site.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";

const [dictDir, excDir, badWordsFile, outDir = "public/toolbox/dict"] = process.argv.slice(2);
if (!dictDir || !excDir || !badWordsFile) {
  console.error("Usage: node scripts/build-dictionary.mjs <wordnet dict dir> <exceptions dir> <bad words json> [out dir]");
  process.exit(1);
}

// ---------------- FILTER ----------------
// A meaning is removed if any of these is true:
//  1. WordNet labels it as obscenity, ethnic slur, disparagement or slang.
//  2. Its definition or example says it's offensive or vulgar, or is about sex or private body parts.
//  3. It belongs to a word that is only ever rude (from the LDNOOBW list) or contains one.
// Words on the LDNOOBW list that also have innocent meanings (cock = rooster, tit = bird,
// ass = donkey) keep only those innocent meanings, and are never shown as synonyms elsewhere.
const USAGE_BLOCK = new Set(["obscenity", "ethnic_slur", "disparagement", "slang"]);
const GLOSS_BLOCK = new RegExp(
  "\\b(" + [
    // "offensive" alone also means attacking (sports, military), so only its insulting uses count
    "offensive (?:term|terms|name|word|slang|way|reference|expression)", "considered offensive", "often offensive",
    "vulgar", "obscen\\w*", "(?:derogatory|disparaging|insulting|contemptuous) (?:term|name|word|reference|way|remark)", "ethnic slur", "profanity", "profanities",
    "sexual intercourse", "intercourse", "copulat\\w*", "coitus", "coital", "orgasm\\w*", "masturbat\\w*",
    "erotic\\w*", "pornograph\\w*", "prostitut\\w*", "brothel\\w*", "sexually arous\\w*", "sexual arousal",
    "sexual activity", "sexual act\\w*", "sex act\\w*", "sexual desire", "sexual pleasure", "sexual partner", "sexual relations",
    "sexually transmitted", "sexually explicit", "fornicat\\w*", "adultery", "adulterous", "adulterer\\w*", "adulteress\\w*",
    "lust", "lustful", "rape", "raped", "rapes", "raping", "rapist\\w*", "molest\\w*", "sexual fetish\\w*",
    "genital\\w*", "genitalia", "penis\\w*", "vagina\\w*", "vulva\\w*", "clitor\\w*", "scrotum", "testicle\\w*",
    // not "anus"/"anal": fish and animal descriptions use them ("anal fin"); those words are blocked as words instead
    "milk-secreting", "expletive\\w*", "(?:had|have|having|has) sex", "promiscu\\w*", "sex appeal", "fondl\\w*", "arousing", "petters?", "petting", "mammary", "nipple\\w*", "pubic", "phallus", "phallic", "condom", "condoms", "aphrodisiac\\w*",
    "strip-?tease\\w*", "nude", "naked woman", "obscenely",
  ].join("|") + ")\\b",
  "i"
);

// Words on the list that also have innocent meanings keep only those meanings,
// matched by a phrase in their definition. Any other listed word is left out entirely.
const INNOCENT = {
  ass: /animal|horse/, cock: /chicken|faucet|flow of a liquid|gunlock|firing|turn|tilt|swagger|strut|lofty/, tit: /bird/,
  pussy: /\bcat\b|containing pus/, dick: /detective/, beaver: /rodent|fur|hat|facial armor/, nut: /seed|shell|bolt|fastener|enthusiast|crazy|insane|eccentric|nut tree|head/,
  hooker: /golf|rugby|hook/, screw: /fastener|propeller|inclined-plane|turn|prison|cheat|cheated|tighten|interest|twist/,
  sex: /distinguish organisms|male or female|categories|classifying/, nude: /without clothing|unclothed|not covered/,
  bang: /noise|sound|blow|hit|strike|thrill|bangs|hair|fringe|abrupt|precisely|exactly|directly|slam/,
  blow: /air|wind|exhale|breath|strike|hit|punch|shock|blew|explod|waste|melt|fuse|horn|nose|squander|bubble|blow up|gust|blunder|failed|mess/,
};
// Sexual orientation and gender identity words are kept, with neutral definitions, the same way for
// every orientation. (Only slurs are removed.) WordNet's wording for some of them is dated, so a few
// definitions are replaced here; the replacements match on the original definition.
const IDENTITY = new Set(["gay", "lesbian", "homosexual", "heterosexual", "bisexual", "straight", "straight_person",
  "heterosexual_person", "bisexual_person", "homosexuality", "heterosexuality", "bisexuality", "gayness",
  "straightness", "transgender", "transgendered", "transsexual", "sexual_orientation", "sexual_preference"]);
const REWORD = [
  [/^homosexual or arousing homosexual desires/, "attracted to people of the same sex"],
  [/^a sexual attraction to \(or sexual relations with\) persons of the same sex/, "attraction to people of the same sex"],
  [/^a sexual attraction to \(or sexual relations with\) persons of the opposite sex/, "attraction to people of the opposite sex"],
  [/^sexual activity with both men and women/, "attraction to both men and women"],
];

// Meanings that include any of these words are about private body parts and are removed everywhere.
const SENSITIVE = new Set(["penis", "vagina", "vulva", "clitoris", "testis", "testicle", "scrotum", "labia", "nipple", "phallus",
  "foreskin", "pudendum", "genitalia", "genitals", "anus", "rectum", "semen", "sperm", "condom", "erection", "orgasm", "ejaculation"]);
// Rude words that aren't on the list, removed as synonyms and as words.
const EXTRA_BLOCK = ["homo", "homophile", "tribade", "homoerotic", "homoeroticism", "arse", "arses", "boob", "boobs", "titty", "titties", "goddamn", "goddam", "wank", "wanker", "bollock", "bollocks", "ballock"];

// ---------------- read WordNet ----------------
const POS = { noun: "n", verb: "v", adj: "a", adv: "r" };
const synsets = new Map(); // "n:00001740" -> {pos, words:[{lemma, display}], ptrs, gloss}
for (const [file, p] of Object.entries(POS)) {
  for (const line of readFileSync(join(dictDir, "data." + file), "latin1").split("\n")) {
    if (!line || line.startsWith("  ")) continue;
    const bar = line.indexOf(" | ");
    const head = line.slice(0, bar).split(" "), gloss = line.slice(bar + 3).trim();
    const off = head[0], wc = parseInt(head[3], 16);
    const words = [];
    for (let i = 0; i < wc; i++) {
      const raw = head[4 + 2 * i].replace(/\([a-z]+\)$/, ""); // drop adjective markers like "(a)"
      words.push({ lemma: raw.toLowerCase(), display: raw.replace(/_/g, " ") });
    }
    let i = 4 + 2 * wc;
    const pc = parseInt(head[i], 10), ptrs = [];
    for (let k = 0; k < pc; k++) ptrs.push({ sym: head[i + 1 + 4 * k], off: head[i + 2 + 4 * k], pos: head[i + 3 + 4 * k] === "s" ? "a" : head[i + 3 + 4 * k] });
    synsets.set(p + ":" + off, { pos: p, words, ptrs, gloss });
  }
}

// Sense order per word comes from the index files (most common meaning first).
const senseOrder = new Map(); // lemma -> [synsetKey...] per pos, in order
for (const [file, p] of Object.entries(POS)) {
  for (const line of readFileSync(join(dictDir, "index." + file), "latin1").split("\n")) {
    if (!line || line.startsWith("  ")) continue;
    const f = line.split(" ").filter(Boolean); // lines end with extra spaces
    const lemma = f[0], cnt = parseInt(f[2], 10);
    const offs = f.slice(-cnt); // the last `cnt` fields are the meanings, most common first
    if (!senseOrder.has(lemma)) senseOrder.set(lemma, []);
    senseOrder.get(lemma).push(...offs.map((o) => p + ":" + o));
  }
}

// How often each part of speech is used for a word, to show the common one first.
const tagCount = new Map(); // "lemma|pos" -> count
for (const line of readFileSync(join(dictDir, "index.sense"), "latin1").split("\n")) {
  const m = /^([^%]+)%(\d):\S+ \S+ \d+ (\d+)/.exec(line);
  if (!m) continue;
  const p = { 1: "n", 2: "v", 3: "a", 4: "r", 5: "a" }[m[2]];
  const k = m[1] + "|" + p;
  tagCount.set(k, (tagCount.get(k) || 0) + Number(m[3]));
}

// ---------------- apply the filter ----------------
const badList = JSON.parse(readFileSync(badWordsFile, "utf8")).map((w) => w.toLowerCase().replace(/ /g, "_"));
const badSet = new Set([...badList, ...EXTRA_BLOCK]);
const usageName = (s) => { const t = synsets.get(s.pos + ":" + s.off); return t ? t.words[0].lemma : ""; };

const removed = new Set(); // synset keys removed for everyone
const why = new Map();
for (const [key, s] of synsets) {
  let reason = null;
  for (const ptr of s.ptrs) if (ptr.sym === ";u" && USAGE_BLOCK.has(usageName(ptr))) reason = "usage:" + usageName(ptr);
  const identity = s.words.some((w) => IDENTITY.has(w.lemma));
  if (identity) s.identity = true;
  if (!reason && !identity && GLOSS_BLOCK.test(s.gloss)) reason = "gloss";
  if (!reason && s.words.some((w) => SENSITIVE.has(w.lemma))) reason = "body-part";
  // a meaning shared by two or more listed words (e.g. a body part's slang names) is about a rude topic
  if (!reason && s.words.filter((w) => badSet.has(w.lemma)).length >= 2 && s.words.every((w) => badSet.has(w.lemma) || false)) reason = "all-listed";
  if (reason) { removed.add(key); why.set(key, reason); }
}

// Listed words: blocked outright if they have no innocent meaning left; otherwise "ambiguous".
const blockedWord = new Set();
for (const w of badSet) {
  const keys = senseOrder.get(w) || [];
  const clean = keys.filter((k) => !removed.has(k) && INNOCENT[w] && INNOCENT[w].test(synsets.get(k).gloss));
  if (!clean.length) blockedWord.add(w);
}
// Words whose name contains a blocked word (e.g. compounds) are blocked too.
const blockedParts = [...blockedWord].filter((w) => w.length >= 4);
const isBlocked = (lemma) => blockedWord.has(lemma) || blockedParts.some((b) => ("_" + lemma + "_").includes("_" + b + "_"));
// Definitions that use a word which is only ever rude are removed as well.
const NOT_IN_DEFINITIONS = new Set(["cum"]); // Latin: cum laude
const strongRe = new RegExp("\\b(" + [...blockedWord].filter((w) => !w.includes("_") && w.length >= 3 && !NOT_IN_DEFINITIONS.has(w)).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")\\b", "i");
for (const [key, s] of synsets) if (!removed.has(key) && !s.identity && strongRe.test(s.gloss)) { removed.add(key); why.set(key, "gloss-word"); }

// ---------------- build entries ----------------
function splitGloss(g) {
  const examples = [...g.matchAll(/"([^"]+)"/g)].map((m) => m[1].trim()).filter(Boolean);
  const def = g.replace(/"[^"]*"/g, "").replace(/[;\s]+$/, "").replace(/;\s*;/g, ";").trim();
  return { def: def.replace(/^\(|\)$/g, (m) => m), examples };
}

const entries = new Map(); // lemma -> {w: display, s: [senses]}
let keptSenses = 0, droppedSenses = 0;
for (const [lemma, keys] of senseOrder) {
  if (isBlocked(lemma)) { droppedSenses += keys.length; continue; }
  const isListed = badSet.has(lemma);
  const byPos = new Map();
  for (const key of keys) {
    const s = synsets.get(key);
    if (!s || removed.has(key)) { droppedSenses++; continue; }
    // A listed word keeps only the innocent meanings named in INNOCENT (rooster, titmouse, donkey).
    if (isListed && !(INNOCENT[lemma] && INNOCENT[lemma].test(s.gloss))) { droppedSenses++; continue; }
    let { def, examples } = splitGloss(s.gloss);
    for (const [re, plain] of REWORD) if (re.test(def)) { def = plain; examples = []; }
    const syn = [...new Set(s.words.filter((w) => w.lemma !== lemma && !badSet.has(w.lemma) && !isBlocked(w.lemma)).map((w) => w.display))];
    const sense = { d: def };
    if (examples.length) sense.x = examples.slice(0, 2);
    if (syn.length) sense.y = syn.slice(0, 8);
    if (!byPos.has(s.pos)) byPos.set(s.pos, []);
    byPos.get(s.pos).push(sense);
    keptSenses++;
  }
  if (!byPos.size) continue;
  // Show the word as WordNet spells it (capital letters for names), from its first meaning.
  const first = synsets.get(keys.find((k) => !removed.has(k)) || keys[0]);
  const shown = (first && first.words.find((w) => w.lemma === lemma)?.display) || lemma.replace(/_/g, " ");
  const posOrder = [...byPos.keys()].sort((a, b) => (tagCount.get(lemma + "|" + b) || 0) - (tagCount.get(lemma + "|" + a) || 0) || "nvar".indexOf(a) - "nvar".indexOf(b));
  // f: how often the word appears in WordNet's tagged texts, used to show common words first in suggestions
  const freq = ["n", "v", "a", "r"].reduce((t, p) => t + (tagCount.get(lemma + "|" + p) || 0), 0);
  const entry = { w: shown, p: posOrder.map((p) => [p, byPos.get(p)]) };
  if (freq) entry.f = freq;
  // t: only a scientific name (genus, family...), shown after everyday words in suggestions
  if ([...byPos.values()].flat().every((sn) => /^(?:a |any |large |small )?(?:type )?(?:genus|family|order|class|division|subfamily|suborder|phylum|subclass|superfamily|tribe)\b/i.test(sn.d))) entry.t = 1;
  entries.set(lemma, entry);
}

// Irregular forms: geese -> goose, ran -> run, better -> good/well (only to words we kept).
const forms = new Map();
for (const file of ["noun", "verb", "adj", "adv"]) {
  for (const line of readFileSync(join(excDir, file + ".exc"), "latin1").split("\n")) {
    const [form, ...bases] = line.trim().split(" ");
    if (!form || isBlocked(form) || badSet.has(form)) continue;
    const ok = bases.filter((b) => entries.has(b));
    if (!ok.length) continue;
    forms.set(form, [...new Set([...(forms.get(form) || []), ...ok])]);
  }
}

// ---------------- self-check: fail the build if a listed word got through ----------------
const leaks = [];
for (const [lemma, e] of entries) {
  if (badSet.has(lemma) && !INNOCENT[lemma]) leaks.push("word: " + lemma);
  for (const [, senses] of e.p) for (const sn of senses) for (const y of sn.y || []) if (badSet.has(y.toLowerCase().replace(/ /g, "_"))) leaks.push("synonym of " + lemma + ": " + y);
}
for (const [form] of forms) if (badSet.has(form)) leaks.push("form: " + form);
if (leaks.length) { console.error("Filter leak, not writing a broken dictionary:\n" + leaks.slice(0, 40).join("\n")); process.exit(1); }

// ---------------- write files ----------------
const key = (lemma) => lemma.replace(/_/g, " ");
const all = [...new Set([...entries.keys(), ...forms.keys()])].sort();
const TARGET = 450 * 1024; // keep each file under ~450 KB before compression
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
const buckets = [];
let cur = { words: {}, forms: {} }, size = 0, start = null;
function flush() {
  if (start == null) return;
  const name = "d" + String(buckets.length).padStart(2, "0") + ".json";
  writeFileSync(join(outDir, name), JSON.stringify(cur));
  buckets.push([key(start), name]);
  cur = { words: {}, forms: {} }; size = 0; start = null;
}
for (const lemma of all) {
  const e = entries.get(lemma), f = forms.get(lemma);
  const piece = (e ? JSON.stringify(e).length : 0) + (f ? JSON.stringify(f).length : 0) + lemma.length + 8;
  if (size + piece > TARGET) flush();
  if (start == null) start = lemma;
  if (e) cur.words[key(lemma)] = e;
  if (f) cur.forms[key(lemma)] = f.map(key);
  size += piece;
}
flush();
writeFileSync(join(outDir, "index.json"), JSON.stringify({
  source: "WordNet 3.1, Princeton University (filtered for students)",
  words: entries.size, buckets,
}));
writeFileSync(join(outDir, "WORDNET-LICENSE.txt"), readFileSync(join(dictDir, "data.noun"), "latin1").split("\n").slice(0, 29).map((l) => l.replace(/^\s+\d+\s/, "").trimEnd()).join("\n") + "\n");

console.log(JSON.stringify({ words: entries.size, keptSenses, droppedSenses, forms: forms.size, files: buckets.length, blockedWords: blockedWord.size }, null, 1));
if (process.env.SHOW_REMOVED) for (const [k, r] of why) console.log(r, "|", synsets.get(k).words.map((w) => w.lemma).join(","), "|", synsets.get(k).gloss.slice(0, 90));
