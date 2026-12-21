import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import test from "node:test";
import handler from "../netlify/functions/translate.mjs";

test("reverse result distinguishes provider failures and caps reads after headers", { timeout: 5000 }, async (t) => {
  let responseCase = "good";
  let calls = 0;
  const provider = createServer((req,res) => {
    calls++;
    req.resume();
    res.writeHead(responseCase === "rate" ? 429 : responseCase === "http" ? 502 : 200,
      { "Content-Type": "application/json" });
    if (responseCase === "slowBody") {
      res.flushHeaders();
      return;
    }
    const envelope = (content, finish_reason = "stop") => JSON.stringify({ choices: [{ message: { content }, finish_reason }] });
    const values = {
      good: envelope("\x60\x60\x60json\n{\"translation\":\"Cthulhu waits in R'lyeh.\"}\n\x60\x60\x60"),
      truncated: envelope("{", "length"),
      empty: envelope(""),
      invalid: envelope("garbage"),
      rate: "{}",
      http: "{}"
    };
    res.end(values[responseCase]);
  });
  provider.listen(0, "127.0.0.1");
  await once(provider, "listening");
  const settings = {
    LLM_API_BASE_URL: "http://127.0.0.1:" + provider.address().port + "/v1",
    LLM_API_KEY: "test-only",
    LLM_MODEL: "mock",
    LLM_ENABLED: "true",
    PUBLIC_LLM_ENABLED: "true",
    LLM_DAILY_LIMIT_PER_IP: "0",
    LLM_REVERSE_TIMEOUT_MS: "1000",
  };
  const saved = Object.fromEntries(Object.keys(settings).map((key) => [key,process.env[key]]));
  Object.assign(process.env,settings);
  t.after(() => {
    for (const [key,value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    provider.closeAllConnections();
    provider.close();
  });
  const request = async () => {
    const res = await handler(new Request("https://test.invalid/api/translate", {
      method: "POST",
      body: JSON.stringify({
        text:"ph'nglui mglw'nafh Cthulhu R'lyeh wgah'nagl fhtagn",
        direction:"rc-to-en",
        useLlm:true
      })
    }));
    assert.equal(res.status,200);
    const output=await res.json();
    assert.match(output.low,/Cthulhu/);
    return output.llm;
  };
  assert.equal((await request()).translation,"Cthulhu waits in R'lyeh.");
  for (const [key,expected] of Object.entries({
    rate:"provider_rate_limited",http:"provider_http_error",truncated:"reverse_output_truncated",
    empty:"empty_reverse_output",invalid:"invalid_reverse_output",slowBody:"provider_timeout",
  })) {
    responseCase=key;
    assert.deepEqual(await request(),{requested:true,used:false,reason:expected});
  }
  assert.equal(calls,7);
});
