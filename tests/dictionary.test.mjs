// Tests for the Toolbox dictionary: the lookup rules and the built dictionary files.
// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import vm from "node:vm";
import { cleanEvent } from "../netlify/lib/stats-core.mjs";

const sandbox = { Math, Number, String, Object, Array, Set, Infinity, Promise };
sandbox.window = sandbox;
vm.runInNewContext(readFileSync(new URL("../public/toolbox/dict-logic.js", import.meta.url), "utf8"), sandbox);
const { normalize, fileFor, candidates, distance, closeMatches, startingWith, resolve } = sandbox.ToolboxDict;

const DIR = new URL("../public/toolbox/dict/", import.meta.url);
const index = JSON.parse(readFileSync(new URL("index.json", DIR)));
const cache = {};
const file = (word) => (cache[fileFor(word, index.buckets)] ||= JSON.parse(readFileSync(new URL(fileFor(word, index.buckets), DIR))));

// The same lookup the page does.
const getFile = async (name) => (cache[name] ||= JSON.parse(readFileSync(new URL(name, DIR))));
const lookup = async (q) => { const r = await resolve(q, index.buckets, getFile); return r.word ? r : null; };
const defs = async (q) => { const r = await lookup(q); return r ? r.entry.p.flatMap(([, ss]) => ss.map((s) => s.d)).join(" | ") : ""; };

test("typed words are tidied before lookup", async () => {
  assert.equal(normalize("  Hello   World! "), "hello world");
  assert.equal(normalize("Don’t"), "don't");
  assert.equal(normalize("ice_cream"), "ice cream");
});

test("everyday words are found, with definitions, examples and synonyms", async () => {
  const r = await lookup("happy");
  assert.ok(r);
  const sense = r.entry.p[0][1][0];
  assert.match(sense.d, /joy|pleasure|happiness/i);
  assert.ok(await lookup("photosynthesis") && await lookup("democracy") && await lookup("ice cream") && await lookup("Paris"));
  assert.ok(r.entry.p.some(([, ss]) => ss.some((s) => (s.y || []).length)), "has synonyms");
});

test("irregular forms find their base word", async () => {
  for (const [form, base] of [["geese", "goose"], ["mice", "mouse"], ["children", "child"], ["ran", "run"], ["went", "go"], ["ate", "eat"], ["better", "good"]]) {
    assert.equal((await lookup(form))?.word, base, form);
  }
});

test("regular endings find their base word", async () => {
  for (const [form, base] of [["cats", "cat"], ["boxes", "box"], ["studies", "study"], ["running", "run"], ["stopped", "stop"], ["bigger", "big"], ["happiest", "happy"], ["making", "make"], ["churches", "church"], ["Walked", "walk"]]) {
    const r = await lookup(form);
    assert.ok(r && (r.word === base || r.also.includes(base)), form + " -> " + (r && r.word) + ", also " + (r && r.also));
  }
});

test("the right file is picked from the index", async () => {
  assert.equal(fileFor("a", [["a", "d0"], ["m", "d1"]]), "d0");
  assert.equal(fileFor("mango", [["a", "d0"], ["m", "d1"]]), "d1");
  assert.equal(fileFor("zebra", [["a", "d0"], ["m", "d1"]]), "d1");
  for (const [start] of index.buckets) assert.ok(file(start).words[start] || file(start).forms[start], "file starts with " + start);
});

test("misspellings get close suggestions", async () => {
  assert.equal(distance("teh", "the", 2), 1, "swapped letters count once");
  assert.ok(closeMatches("elefant", Object.keys(file("elefant").words).concat(Object.keys(file("elephant").words))).includes("elephant"));
  assert.ok(closeMatches("recieve", Object.keys(file("recieve").words)).includes("receive"));
  const miss = await resolve("elefant", index.buckets, getFile);
  assert.equal(miss.word, null);
  assert.ok(miss.near.includes("elephant"), "a lookup that fails suggests elephant: " + miss.near);
});

test("suggestions while typing prefer single words, shortest first", async () => {
  const list = startingWith("dino", file("dino").words);
  assert.equal(list[0], "dinosaur");
  assert.ok(list.every((w) => w.startsWith("dino")));
});

test("filter: innocent meanings stay, rude ones are gone", async () => {
  assert.match(await defs("ass"), /animal/);
  assert.doesNotMatch(await defs("ass"), /sit on/);
  assert.match(await defs("cock"), /chicken/);
  assert.match(await defs("tit"), /bird/);
  assert.match(await defs("pussy"), /cat/);
  assert.match(await defs("sex"), /male or female/);
  assert.doesNotMatch(await defs("sex"), /urge|stimulate/);
  assert.doesNotMatch(await defs("ball"), /reproductive|testis/);
  assert.equal(await lookup("homo"), null);
  for (const w of ["quarterback", "gazelle", "condominium", "canola", "adulterate", "lustrous", "cum laude", "derogatory", "reproduction", "puberty"]) {
    assert.ok(await lookup(w), w + " should be in the dictionary");
  }
});

test("filter: sexual orientation words are kept the same way for everyone, with neutral definitions", async () => {
  for (const w of ["gay", "lesbian", "homosexual", "heterosexual", "bisexual", "transgender", "homosexuality", "heterosexuality"]) {
    assert.ok(await lookup(w), w + " should be in the dictionary");
  }
  assert.match(await defs("gay"), /attracted to people of the same sex/);
  assert.doesNotMatch(await defs("gay"), /arousing/);
});

test("every dictionary file is small enough to load quickly", async () => {
  for (const f of readdirSync(DIR)) assert.ok(statSync(new URL(f, DIR)).size < 500 * 1024, f);
  assert.ok(index.words > 140000, "about 145,000 words");
});

test("usage counts accept the dictionary as a Toolbox tool", async () => {
  assert.deepEqual(cleanEvent({ e: "tb_use", tool: "dictionary" }), ["tb_use", "dictionary"]);
});
