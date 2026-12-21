import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { cloudflareClient, reservePublicRequest } from "../lib/public-budget.mjs";

test("identifies only valid proxy addresses and groups IPv6 prefixes", () => {
  assert.equal(cloudflareClient("spoofed"), null);
  assert.equal(cloudflareClient("192.0.2.1, 198.51.100.1"), null);
  assert.equal(cloudflareClient("2001:db8::3"), cloudflareClient("2001:0db8:0:0::4"));
  assert.notEqual(cloudflareClient("2001:db8::3"), cloudflareClient("2001:db8:0:1::3"));
});

test("charges quota persistently, including all three public limits", (t) => {
  const directory = mkdtempSync(join(tmpdir(), "nglui-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const ledger = join(directory, "quota");
  const start = Date.UTC(2026, 11, 21, 12);
  assert.equal(reservePublicRequest(ledger,null,start), "llm_public_proxy_required");
  for(let i=0;i<6;i++) assert.equal(reservePublicRequest(ledger, "alice", start+i), null);
  assert.equal(reservePublicRequest(ledger,"alice",start+500),"llm_rate_limited");
  for(let i=0;i<6;i++) assert.equal(reservePublicRequest(ledger, "visitor"+i, start+i), null);
  assert.equal(reservePublicRequest(ledger,"bob",start+500),"llm_rate_limited");
  for (let window=1; window<=4; window++) {
    for(let i=0;i<12;i++) assert.equal(reservePublicRequest(ledger, window+"-"+i, start+window*16*60_000+i), null);
  }
  assert.equal(reservePublicRequest(ledger,"bob",start+90*60_000),"llm_rate_limited");
  assert.equal(JSON.parse(readFileSync(ledger)).length, 60);
  assert.equal(reservePublicRequest(ledger,"bob",start+24*60*60_000),null);
  writeFileSync(ledger, "corrupt");
  assert.equal(reservePublicRequest(ledger,"bob",start+24*60*60_000), "llm_guard_failed");
});
