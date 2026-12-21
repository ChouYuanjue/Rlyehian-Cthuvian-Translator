import test from "node:test";
import assert from "node:assert/strict";
import { glossRc1 } from "../netlify/functions/rc1-runtime.mjs";

test("reading an unlisted compound retains known constituents and marks an unknown part", () => {
  const read = s => glossRc1(s).analysis.analyses[0].gloss;
  assert.match(read("yll-ulh-ghor-ef"), /sound, voice/);
  assert.match(read("ghor-thingxyz-yll-nglui-ef"), /sound.*\[unread: thingxyz\].*window/);
  assert.doesNotMatch(read("yll-nglui-ef"), /unread/);
});

import { numericReading, countedHeads, droppedCounts } from "../netlify/functions/cardinals.mjs";
import { clauseHintsForEnglish, missingClauseMeanings } from "../netlify/functions/clause-semantics.mjs";
import { vocabularyForEnglish } from "../netlify/functions/lexical-anchors.mjs";
import { missingSpans } from "../netlify/functions/model-translation.mjs";

test("spellings and digits agree on real count values without merging separate coordinated numbers", () => {
  assert.equal(numericReading("two hundred and forty-six"), "246");
  assert.equal(numericReading("twenty and three"), "20 and 3");
  assert.equal(numericReading("One-to-one"), "One-to-one");
  assert.deepEqual(missingSpans("23 yll-nglui-ef", "twenty-three windows", true), []);
  assert.deepEqual(missingSpans("23 yll-nglui-ef", "thirty-two windows", true), ["23"]);
});

test("counts must stay with the correct dictionary noun, not merely survive somewhere", () => {
  const s = "seven letters and twelve windows"; const h = vocabularyForEnglish(s, {});
  const facts = countedHeads(s, {...h.reversible,...h.terms});
  assert.equal(facts.length,2);
  const [a,b]=facts;
  assert.deepEqual(droppedCounts(facts, "7 "+a.stem+"-ef, 12 "+b.stem+"-ef"), []);
  assert.equal(droppedCounts(facts, "12 "+a.stem+"-ef, 7 "+b.stem+"-ef").length,2);
  assert.deepEqual(countedHeads("One wonders who Dawn is",{}),[]);
});

test("contrasting clock constructions read back from the submitted passage alone", () => {
  for (const [input, expected] of [["before dawn","dawn"], ["at dusk","dusk"], ["by sundown","sunset"], ["after midnight","midnight"], ["until noon","noon"]]) {
    const h = clauseHintsForEnglish(input).find(item=>item.en.split(",")[0] === expected);
    assert.ok(h,input);
    assert.match(glossRc1(h.rc+"-agl").low, new RegExp(expected));
    assert.ok(missingClauseMeanings(h.rc, "in the rain").length);
    assert.deepEqual(missingClauseMeanings(h.rc, expected), []);
  }
  assert.ok(!clauseHintsForEnglish("Dawn gave her dog a name.").some(h=>h.en.startsWith("dawn")));
});
