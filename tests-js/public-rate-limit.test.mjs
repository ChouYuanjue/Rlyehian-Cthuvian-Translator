import assert from "node:assert/strict";
import test from "node:test";
import { cloudflareClient, minuteLimiter } from "../lib/public-rate-limit.mjs";

test("identifies only valid proxy addresses and normalizes IPv6 spellings", () => {
  assert.equal(cloudflareClient("spoofed"), null);
  assert.equal(cloudflareClient("192.0.2.1, 198.51.100.1"), null);
  assert.equal(cloudflareClient("2001:db8::3"), cloudflareClient("2001:0db8:0:0::3"));
  assert.notEqual(cloudflareClient("2001:db8::3"), cloudflareClient("2001:db8::4"));
});

test("throttles twelve model requests in one rolling minute per IP, with no global cap", () => {
  const limit = minuteLimiter();
  const start = Date.UTC(2026, 11, 21, 12);
  for (let i = 0; i < 12; i++) assert.equal(limit("192.0.2.1", start + i), true);
  assert.equal(limit("192.0.2.1", start + 100), false);
  for (let client = 2; client <= 15; client++) {
    for (let i = 0; i < 12; i++) assert.equal(limit("192.0.2." + client, start + i), true);
  }
  assert.equal(limit("192.0.2.1", start + 59_999), false);
  assert.equal(limit("192.0.2.1", start + 60_000), true);
  assert.equal(limit("192.0.2.1", start + 60_001), true);
});
