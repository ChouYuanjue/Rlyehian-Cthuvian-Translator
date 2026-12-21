import test from "node:test";
import assert from "node:assert/strict";
import handler from "../netlify/functions/translate.mjs";

function mockProvider(t, respond, env = {}) {
  const settings = {
    LLM_ENABLED: "true", PUBLIC_LLM_ENABLED: "true", LLM_DAILY_LIMIT_PER_IP: "0",
    LLM_API_KEY: "fixture", LLM_MODEL: "fixture", ...env
  };
  const saved = Object.fromEntries(Object.keys(settings).map(k => [k, process.env[k]]));
  Object.assign(process.env, settings);
  t.after(() => {
    for (const k of Object.keys(saved)) if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
  });
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.match(String(url), /\/chat\/completions$/);
    const request = JSON.parse(init.body);
    requests.push(request);
    assert.equal(request.temperature, 0);
    assert.equal(request.response_format.type, "json_object");
    return Response.json({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(await respond(request, requests.length)) } }] });
  });
  return requests;
}

async function translate(text, direction, memory) {
  const result = await handler(new Request("https://test.invalid/api/translate", {
    method: "POST", body: JSON.stringify({ text, direction, useLlm: true })
  }), memory);
  assert.equal(result.status, 200);
  return await result.json();
}

test("whole-sentence translation handles modern vocabulary without demanding word-perfect IR", async t => {
  const requests = mockProvider(t, () => ({
    low: "Mara-yr na nafl'yll 12 yll-fmagl-ef; Hya-yr nafl'uln s'uhn-mnahn-ef.",
    high: "Mara na nafl'yll 12 yll-fmagl; Hya nafl'uln s'uhn-mnahn.",
    terms: [
      { source: "sensor", roots: ["SEE", "FMAGL"] },
      { source: "Mara", roots: ["SEE", "FMAGL"] },
      { source: "truffle", roots: ["ULH", "MNAHN"] }
    ],
    clauses: [] // Direct translation does not depend on this older response field.
  }));
  const input = "The watcher Mara did not detect 12 with a sensor; she summoned the pact keeper.";
  const result = await translate(input, "en-to-rc");
  assert.equal(requests.length, 1);
  assert.equal(requests[0].messages[1].content, input);
  assert.equal(requests[0].thinking, undefined);
  assert.match(requests[0].messages[0].content, /["]Mara["],["]12["]|["]12["],["]Mara["]/u);
  assert.equal(result.llm.mode, "sentence_translation");
  assert.equal(result.llm.used, true);
  assert.match(result.low, /Mara-yr na .*12 .*;/u);
  assert.match(result.high, /Mara na .*12 .*;/u);
  assert.doesNotMatch(result.low, /zha'|sensor/u);
  assert.deepEqual(result.analysis.learnedTerms, [
    { source: "sensor", rc: "yll-fmagl", literal_gloss: "sensor", components: ["SEE", "FMAGL"] }
  ]);
});

test("a malformed literary variant does not discard the usable explicit translation", async t => {
  const requests = mockProvider(t, () => ({
    low: "Ya-yr na wk'hmr bthnk-ef nglui-ep.",
    high: "I do not transform the body into a gate."
  }), { LLM_DISABLE_THINKING: "true" });
  const result = await translate("I do not transform the body into a gate.", "en-to-rc");
  assert.equal(requests.length, 1);
  assert.deepEqual(requests[0].thinking, { type: "disabled" });
  assert.equal(result.llm.used, true);
  assert.equal(result.high, "Ya na wk'hmr bthnk nglui-ep.");
});

test("a dropped number triggers a single same-deadline repair instead of reporting an incomplete translation", async t => {
  const requests = mockProvider(t, (_req, i) => i === 1 ? {
    low: "Ya-yr yll fmagl-ef.", high: "Ya yll fmagl."
  } : {
    low: "Ya-yr yll 42 fmagl-ef.", high: "Ya yll 42 fmagl."
  });
  const result = await translate("I see 42 devices.", "en-to-rc");
  assert.equal(requests.length, 2);
  assert.match(requests[1].messages.at(-1).content, /numbers/);
  assert.equal(result.llm.used, true);
  assert.match(result.low, /\b42\b/);
});

test("both directions reuse confirmed terminology while long reverse passages still get natural translation", async t => {
  const term = { source: "sensor", rc: "zhrn-yll-fmagl", literal_gloss: "sensor", components: ["ZHRN", "SEE", "FMAGL"] };
  const memory = {
    async getTerm(source) { return source === term.source ? term : null; },
    async getReverseTerm(surface) { return surface === term.rc ? term : null; }
  };
  const passage = "Ya-yr yll zhrn-yll-fmagl-ef. ".repeat(30) + "Cthulhu-yr fhtagn.";
  assert.ok(passage.length > 400);
  const reading = "I see the sensor. ".repeat(30) + "Cthulhu lies dormant.";
  const requests = mockProvider(t, (req, i) => {
    if (i === 1) {
      assert.match(req.messages[0].content, /"sensor":"zhrn-yll-fmagl"/);
      return { low: "Ya-yr yll zhrn-yll-fmagl-ef.", high: "Ya yll zhrn-yll-fmagl." };
    }
    const input = JSON.parse(req.messages[1].content);
    assert.equal(input.source_rc1, passage);
    assert.ok(input.token_analyses.some(a => a.word === "zhrn-yll-fmagl-ef." && a.meaning === "sensor"));
    return { translation: reading };
  });
  const write = await translate("I see the sensor.", "en-to-rc", memory);
  assert.equal(write.llm.used, true);
  assert.equal(write.analysis.learnedTerms, undefined); // Already registered.
  const read = await translate(passage, "rc-to-en", memory);
  assert.equal(read.llm.translation, reading);
  assert.match(read.low, /sensor/u);
  assert.equal(requests.length, 2);
});

test("reading and writing share different markers for before, after, until, and unless", async t => {
  const requests = mockProvider(t, (req, i) => {
    if (i === 1) {
      assert.match(req.messages[0].content, /Active clause\/event markers .*rhan'ph/u);
      return { low: "Ya-yr fhtagn; Nara-yr nafl'yll nglui-ef.", high: "Ya fhtagn; Nara nafl'yll nglui." };
    }
    if (i === 2) {
      assert.match(req.messages.at(-1).content, /Restore these semantic relations.*rhan'ph/u);
      return { low: "Ya-yr fhtagn rhan'ph Nara-yr yll nglui-ef.", high: "Ya fhtagn rhan'ph Nara yll nglui." };
    }
    if (i === 3) {
      const input = JSON.parse(req.messages[1].content);
      assert.ok(input.token_analyses.some(({ word, meaning }) => word === "rhan'ph" && meaning === "before"));
      assert.ok(input.token_analyses.some(({ word, meaning }) => word === "rhan'ep" && meaning === "after"));
      assert.ok(input.token_analyses.some(({ word, meaning }) => word === "rhan'ug" && meaning === "until"));
      assert.ok(input.token_analyses.some(({ word, meaning }) => word === "na'ai'gh" && meaning === "unless"));
      assert.deepEqual(input.inflected_names, { "Ilya-ug": "Ilya" });
      return { translation: "Offer it to Ilya-ug when the prayer has ended. Wait before the gate opens, and remain until nightfall unless there is a summons." };
    }
    assert.match(req.messages.at(-1).content, /rhan'ep/u);
    return { translation: "Offer it to Ilya-ug after the prayer has ended. Wait before the gate opens, and remain until nightfall unless there is a summons." };
  });
  const written = await translate("I wait before Nara sees the gate.", "en-to-rc");
  assert.equal(written.llm.used, true);
  assert.match(written.low, /rhan'ph/);
  const result = await translate(
    "fhayak Ilya-ug rhan'ep vulgtm-yr nafl'ep'rhan. fhtagn rhan'ph nglui-yr ch. fhtagn rhan'ug mglw'nafh-yr hai'rhan na'ai'gh uln.",
    "rc-to-en"
  );
  assert.equal(result.llm.used, true);
  assert.match(result.low, /non-present end, cease, stop an event/u);
  assert.match(result.llm.translation, /\bIlya after the prayer has ended\b/u);
  assert.doesNotMatch(result.llm.translation, /Ilya-ug/);
  assert.equal(requests.length, 4);
});

test("uses an established reversible stem for inflected common words and recognizes its tense", async t => {
  const requests = mockProvider(t, (request, i) => {
    if (i <= 2) {
      assert.match(request.messages[0].content, /"opened":"n'ghcthkha"/u);
      assert.match(request.messages[0].content, /"windows":"yll-nglui"/u);
    }
    if (i === 1) return { low: "Ya-yr opened 3 yll-nglui-ef.", high: "Ya opened 3 yll-nglui." };
    if (i === 2) {
      assert.match(request.messages.at(-1).content, /English common words.*opened/u);
      return { low: "Ya-yr nafl'n'ghcthkha 3 yll-nglui-ef.", high: "Ya nafl'n'ghcthkha 3 yll-nglui." };
    }
    const hints = JSON.parse(request.messages[1].content).token_analyses;
    assert.ok(hints.some(({ meaning }) => meaning === "non-present open"));
    assert.ok(hints.some(({ role, meaning }) => role === "patient / thing affected" && meaning.includes("window")));
    return { translation: "I opened 3 windows." };
  });
  const written = await translate("I opened 3 windows.", "en-to-rc");
  assert.equal(written.llm.used, true);
  assert.doesNotMatch(written.low, /opened/u);
  const read = await translate(written.low, "rc-to-en");
  assert.equal(read.llm.translation, "I opened 3 windows.");
  assert.equal(requests.length, 3);
});

test("keeps a named recipient distinct from the subject of a negative command", async t => {
  const requests = mockProvider(t, (req, i) => {
    const input = JSON.parse(req.messages[1].content);
    assert.deepEqual(input.explicit_recipients_not_agents, ["Asha"]);
    assert.match(input.construction_hint, /action rather than an explicit subject/u);
    assert.ok(input.token_analyses.some(h => h.word === "fhayak" && h.possible_actions.includes("give")));
    if (i === 1) return { translation: "Asha does not offer 2 books." };
    assert.match(req.messages.at(-1).content, /recipients, not the actor.*Asha/u);
    return { translation: "Do not give 2 books to Asha." };
  });
  const result = await translate("na fhayak Asha-ug 2 eeh-ftaghu-ef.", "rc-to-en");
  assert.equal(result.llm.translation, "Do not give 2 books to Asha.");
  assert.equal(requests.length, 2);
});

test("a transient socket failure retries within the same translation request", async t => {
  const requests = mockProvider(t, (_req, i) => {
    if (i === 1) throw new TypeError("fixture connection reset");
    return { low: "Tha-yr yll nglui-ef.", high: "Tha yll nglui." };
  });
  const result = await translate("You see the gate.", "en-to-rc");
  assert.equal(result.llm.used, true);
  assert.equal(requests.length, 2);
  assert.deepEqual(requests[1], requests[0]);
});
