import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("the public server reuses a successful whole sentence only for its client, behind the existing limit", { timeout: 15000 }, async (t) => {
  const directory = mkdtempSync(join(tmpdir(), "nglui-server-memory-"));
  const host = "nglui.example";
  let calls = 0;
  const model = http.createServer((req, res) => {
    req.resume();
    req.on("end", () => {
      calls++;
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ translation: "I dream, version " + calls + "." }) } }] }));
    });
  });
  model.listen(0, "127.0.0.1");
  await once(model, "listening");
  const child = spawn(process.execPath, ["scripts/server.mjs"], {
    env: { ...process.env, PORT: "0", SITE_ORIGIN: "https://" + host, NGLUI_STATE_DIR: directory,
      NGLUI_PUBLIC_AI: "true", LLM_GATE_TOKEN: "", LLM_API_KEY: "fake", LLM_MODEL: "memory-fixture",
      LLM_API_BASE_URL: "http://127.0.0.1:" + model.address().port },
    stdio: ["ignore", "pipe", "inherit"]
  });
  t.after(async () => {
    model.close();
    if (child.exitCode === null && child.signalCode === null) {
      child.kill();
      await once(child, "exit");
    }
    rmSync(directory, { recursive: true, force: true });
  });
  const [line] = await Promise.race([
    once(child.stdout, "data"),
    once(child, "exit").then(([code]) => { throw Error("Nglui exited early: " + code); })
  ]);
  const port = +line.toString().match(/127\.0\.0\.1:(\d+)/)?.[1];
  assert.ok(port);
  const exchange = (ip, useLlm = true) => new Promise((resolve, reject) => {
    const body = JSON.stringify({ text: "ya-yr fhtagn", direction: "rc-to-en", useLlm });
    const req = http.request({ host: "127.0.0.1", port, path: "/api/translate", method: "POST",
      headers: { Host: host, "X-Forwarded-Proto": "https", "CF-Connecting-IP": ip, "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(body) } }, res => {
      let content = "";
      res.setEncoding("utf8");
      res.on("data", chunk => { content += chunk; });
      res.on("end", () => { try { resolve(JSON.parse(content)); } catch (error) { reject(error); } });
    });
    req.on("error", reject);
    req.end(body);
  });
  const first = await exchange("203.0.113.44");
  assert.equal(first.llm.translation, "I dream, version 1.");
  assert.equal((await exchange("203.0.113.44")).llm.translation, first.llm.translation);
  assert.equal((await exchange("203.0.113.44", false)).llm.used, false);
  assert.equal((await exchange("203.0.113.45")).llm.translation, "I dream, version 2.");
  for (let i = 0; i < 10; i++) assert.equal((await exchange("203.0.113.44")).llm.translation, first.llm.translation);
  assert.equal((await exchange("203.0.113.44")).llm.reason, "llm_rate_limited");
  assert.equal(calls, 2);
});
