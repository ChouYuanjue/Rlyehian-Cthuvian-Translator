// Optional end-to-end test with an installed Chromium browser. node scripts/check-web.mjs [url]
// Set NGLUI_SCREENSHOTS to an existing writable directory to keep desktop/mobile images.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs/promises";
import os from "node:os";
import net from "node:net";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
const binary =
  process.env.EDGE_PATH ||
  (process.platform === "win32"
    ? path.join(
        process.env["ProgramFiles(x86)"],
        "Microsoft",
        "Edge",
        "Application",
        "msedge.exe",
      )
    : "chromium");
let server, browser, socket;
const profile = await fs.mkdtemp(path.join(os.tmpdir(), "nglui-test-"));
try {
  let url = process.argv[2];
  if (!url) {
    const probe = net.createServer();
    await new Promise((r) => probe.listen(0, "127.0.0.1", r));
    const localPort = probe.address().port;
    await new Promise((r) => probe.close(r));
    server = spawn(process.execPath, ["scripts/server.mjs"], {
      env: {
        ...process.env,
        PORT: String(localPort),
        SITE_ORIGIN: "http://127.0.0.1:" + localPort,
        LLM_MODEL: "",
        LLM_API_KEY: "",
      },
      stdio: ["ignore", "pipe", "inherit"],
    });
    const [msg] = await Promise.race([
      once(server.stdout, "data"),
      once(server, "exit").then(() => {
        throw Error("Local server did not start");
      }),
    ]);
    url = msg.toString().match(/127\.0\.0\.1:\d+/)?.[0];
    assert.ok(url);
    url = "http://" + url + "/";
  }
  browser = spawn(
    binary,
    [
      "--headless=new",
      "--disable-extensions",
      "--no-first-run",
      "--disable-background-networking",
      "--remote-debugging-port=0",
      "--user-data-dir=" + profile,
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  let port;
  for (let i = 0; i < 75 && !port; i++) {
    await sleep(150);
    try {
      port = Number(
        (
          await fs.readFile(path.join(profile, "DevToolsActivePort"), "utf8")
        ).split("\n")[0],
      );
    } catch {}
  }
  assert.ok(port, "Chromium did not start");
  const tabs = await (
    await fetch("http://127.0.0.1:" + port + "/json/list")
  ).json();
  socket = new WebSocket(
    tabs.find((t) => t.type === "page").webSocketDebuggerUrl,
  );
  await once(socket, "open");
  let seq = 0;
  const waiters = new Map(),
    errors = [];
  socket.onmessage = (e) => {
    const r = JSON.parse(e.data);
    if (r.method === "Runtime.exceptionThrown")
      errors.push(r.params.exceptionDetails.text);
    if (!waiters.has(r.id)) return;
    const [ok, bad] = waiters.get(r.id);
    waiters.delete(r.id);
    r.error ? bad(Error(JSON.stringify(r.error))) : ok(r.result);
  };
  const cmd = (method, params = {}) =>
    new Promise((ok, bad) => {
      const id = ++seq;
      waiters.set(id, [ok, bad]);
      socket.send(JSON.stringify({ method, params, id }));
    });
  const js = async (expression) => {
    const r = await cmd("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (r.exceptionDetails)
      throw Error(
        r.exceptionDetails.exception?.description || r.exceptionDetails.text,
      );
    return r.result.value;
  };
  async function until(expr) {
    for (let i = 0; i < 100; i++) {
      if (await js(expr)) return;
      await sleep(100);
    }
    throw Error("Timed out: " + expr);
  }
  await cmd("Page.enable");
  await cmd("Runtime.enable");
  await cmd("Network.enable");
  await cmd("Network.setBlockedURLs", { urls: ["*/styles.css*", "*/app.js*"] });
  for (const mobile of [false, true]) {
    const width = mobile ? 390 : 1280,
      height = mobile ? 844 : 900;
    await cmd("Network.setCacheDisabled", { cacheDisabled: mobile });
    if (mobile) await cmd("Network.setUserAgentOverride", {userAgent:"Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36"});
    await cmd("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile,
    });
    await cmd("Page.navigate", { url });
    await until(
      "document.readyState==='complete' && !!document.querySelector('#sourceText') && document.querySelector('#output').textContent.length>0",
    );
    const layout = await js(
      "({width:innerWidth,scroll:document.documentElement.scrollWidth,cta:document.querySelector('#translateBtn').getBoundingClientRect().bottom})",
    );
    assert.equal(await js("getComputedStyle(document.querySelector('#translateBtn')).minHeight"), "44px", "The translator opened without its stylesheet");
    assert.ok(layout.scroll <= width + 1);
    assert.ok(layout.cta < height, "Translate below fold");
    if (process.env.NGLUI_SCREENSHOTS) {
      const shot = await cmd("Page.captureScreenshot", { format: "png" });
      await fs.writeFile(
        path.join(
          process.env.NGLUI_SCREENSHOTS,
          mobile ? "nglui-mobile.png" : "nglui-desktop.png",
        ),
        Buffer.from(shot.data, "base64"),
      );
    }
    await js(
      "(()=>{const a=document.querySelector('#llmToggle');if(a.checked)a.click();document.querySelector('[data-example]').click();document.querySelector('#translateBtn').click()})()",
    );
    await until(
      "document.querySelector('#status').textContent.includes('grammar') && !document.querySelector('#copyBtn').disabled",
    );
    const literary = await js("document.querySelector('#output').textContent");
    assert.ok(literary.length > 6);
    await js("document.querySelector('[data-variant=\"1\"]').click()");
    const explicit = await js("document.querySelector('#output').textContent");
    assert.notEqual(explicit, literary);
    await js("document.querySelector('#swap').click()");
    assert.equal(
      await js("document.querySelector('#sourceText').value"),
      explicit,
    );
    await js("document.querySelector('#translateBtn').click()");
    await until(
      "document.querySelector('#status').textContent.includes('grammar') && !document.querySelector('#copyBtn').disabled",
    );
    assert.equal(
      await js("document.querySelector('[aria-pressed=true]').textContent"),
      "Literal gloss",
    );
    await js(
      "document.querySelector('#clear').click();document.querySelector('#swap').click()",
    );
    assert.equal(
      await js("document.querySelector('#sourceText').value"),
      "The scholar wrote a book about the hidden city.",
    );
    console.log(
      JSON.stringify({
        mobile,
        width,
        height,
        buttonBottom: layout.cta,
        forwardAndReverse: "passed",
      }),
    );
  }
  assert.deepEqual(errors, []);
} finally {
  socket?.close();
  browser?.kill();
  server?.kill();
  await sleep(300);
  await fs
    .rm(profile, {
      force: true,
      recursive: true,
      maxRetries: 5,
      retryDelay: 250,
    })
    .catch(() => {});
}
