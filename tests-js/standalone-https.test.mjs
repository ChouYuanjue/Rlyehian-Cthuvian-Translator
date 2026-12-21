import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import http from "node:http";
import test from "node:test";

test("standalone origin redirects its public HTTP host and keeps loopback health", { timeout: 10000 }, async (t) => {
  const host = "nglui.example";
  const child = spawn(process.execPath, ["scripts/server.mjs"], {
    env: { ...process.env, PORT: "0", SITE_ORIGIN: "https://" + host, LLM_API_KEY: "", LLM_MODEL: "", LLM_GATE_TOKEN: "" },
    stdio: ["ignore", "pipe", "inherit"]
  });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill();
      await once(child, "exit");
    }
  });
  const [line] = await Promise.race([
    once(child.stdout, "data"),
    once(child, "exit").then(([code]) => { throw Error("Nglui exited early: " + code); })
  ]);
  const port = +line.toString().match(/127\.0\.0\.1:(\d+)/)?.[1];
  assert.ok(port);
  const exchange = (path, headers = {}, method = "GET") => new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, path, method, headers }, (res) => {
      res.resume();
      res.on("end", () => resolve(res));
    });
    req.on("error", reject);
    req.end();
  });
  assert.equal((await exchange("/healthz")).statusCode, 200);
  const redirected = await exchange("/some%20path?a=one%20two", { Host: host, "X-Forwarded-Proto": "http" });
  assert.equal(redirected.statusCode, 308);
  assert.equal(redirected.headers.location, "https://" + host + "/some%20path?a=one%20two");
  const blocked = await exchange("/api/translate", { Host: host, "X-Forwarded-Proto": "http", "X-Rc1-Llm-Gate": "test" }, "POST");
  assert.equal(blocked.statusCode, 400);
  assert.equal(blocked.headers.location, undefined);
  const forwarded = await exchange("/", { Host: host, "X-Forwarded-Proto": "https" });
  assert.equal(forwarded.statusCode, 200);
  assert.match(forwarded.headers["strict-transport-security"], /max-age=[1-9]/);
});
