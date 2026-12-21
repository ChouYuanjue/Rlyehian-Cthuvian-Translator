import test from "node:test";
import assert from "node:assert/strict";
import { glossRc1 } from "../netlify/functions/rc1-runtime.mjs";

test("reading an unlisted compound retains known constituents and marks an unknown part", () => {
  const read = s => glossRc1(s).analysis.analyses[0].gloss;
  assert.match(read("yll-ulh-ghor-ef"), /sound, voice/);
  assert.match(read("ghor-thingxyz-yll-nglui-ef"), /sound.*\[unread: thingxyz\].*window/);
  assert.doesNotMatch(read("yll-nglui-ef"), /unread/);
});
