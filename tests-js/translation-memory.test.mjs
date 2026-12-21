import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openTranslationMemory } from "../lib/translation-memory.mjs";

const success = (low = "rhan-ghor-yr fhtagn", high = "rhan-ghor fhtagn", analysis = {}) =>
  ({ low, high, llm: { requested: true, used: true, mode: "sentence_plan" }, analysis });
const term = { source: "radio", rc: "rhan-ghor", components: ["RHAN", "GOR"], literal_gloss: "Never retain this free-text gloss." };
const local = t => {
  const dir = mkdtempSync(join(tmpdir(), "nglui-memory-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};

test("the first successful translation wins after restart, unscoped callers cannot see it", t => {
  const dir = local(t);
  const text = "a visitor's distinctive full message";
  const original = success("fhtagn", "fhtagn", { ir: { source: text } });
  let db = openTranslationMemory(dir, { namespace: "flash" });
  const before = db.forClient("203.0.113.44");
  assert.equal(before.get("en-to-rc", text), null);
  assert.equal(before.save("en-to-rc", text, original), original);
  assert.equal(before.save("en-to-rc", text, success("changed")).low, "fhtagn");
  db.close();
  db = openTranslationMemory(dir, { namespace: "flash" });
  try {
    const after = db.forClient("203.0.113.44");
    assert.deepEqual(after.get("en-to-rc", text), { ...original, analysis: { cached: true } });
    assert.equal(after.get("rc-to-en", text), null);
    assert.equal(after.get("en-to-rc", text + "?"), null);
    assert.equal(db.forClient("203.0.113.45").get("en-to-rc", text), null);
    assert.ok(!readFileSync(join(dir, "nglui-memory.sqlite3")).includes(Buffer.from(text)));
    assert.ok(!readFileSync(join(dir, "nglui-memory.sqlite3")).includes(Buffer.from("203.0.113.44")));
  } finally { db.close(); }
  db = openTranslationMemory(dir, { namespace: "other-model" });
  try { assert.equal(db.forClient("203.0.113.44").get("en-to-rc", text), null); }
  finally { db.close(); }
});

test("only validated, attested, actually rendered compounds enter the private bidirectional lexicon", t => {
  const db = openTranslationMemory(local(t));
  try {
    const client = db.forClient("one");
    const other = db.forClient("two");
    client.save("en-to-rc", "the radio dreams", success(undefined, undefined, { learnedTerms: [
      term,
      { ...term, source: "Alice" },
      { ...term, source: "my private account" },
      { ...term, source: "engine", rc: "looksvalid-but-roots-dont-match" },
      { ...term, source: "library", rc: "fmagl-lloig", components: ["FMAGL", "LLOIG"] },
    ]}));
    const accepted = { ...term, literal_gloss: "radio" };
    assert.deepEqual(client.getTerm("radio"), accepted);
    assert.deepEqual(client.getReverseTerm("rhan-ghor"), accepted);
    for (const source of ["alice", "my private account", "engine", "library"]) assert.equal(client.getTerm(source), null);
    assert.equal(other.getTerm("radio"), null);
    assert.equal(other.getReverseTerm("rhan-ghor"), null);
    client.save("en-to-rc", "different text", success("rhan-ghor-yr fhtagn", "rhan-ghor fhtagn", {
      learnedTerms: [{ ...term, source: "engine" }],
    }));
    assert.equal(client.getTerm("engine"), null);
    assert.deepEqual(client.getReverseTerm("rhan-ghor"), accepted);
  } finally { db.close(); }
});

test("provider fallback and incomplete English rendering never stick; cache expires", t => {
  let now = 1000;
  const db = openTranslationMemory(local(t), { clock: () => now });
  try {
    const client = db.forClient("one");
    const unavailable = { ...success(), llm: { requested: true, used: false, reason: "provider_timeout" }, analysis: { learnedTerms: [term] } };
    client.save("en-to-rc", "radio", unavailable);
    client.save("rc-to-en", "rhan-ghor", success());
    assert.equal(client.get("en-to-rc", "radio"), null);
    assert.equal(client.get("rc-to-en", "rhan-ghor"), null);
    assert.equal(client.getTerm("radio"), null);
    const translated = { ...success("radio", "radio"), llm: { requested: true, used: true, translation: "The radio." } };
    client.save("rc-to-en", "rhan-ghor", translated);
    assert.equal(client.get("rc-to-en", "rhan-ghor").llm.translation, "The radio.");
    now += 8 * 24 * 60 * 60 * 1000;
    assert.equal(client.get("rc-to-en", "rhan-ghor"), null);
  } finally { db.close(); }
});
