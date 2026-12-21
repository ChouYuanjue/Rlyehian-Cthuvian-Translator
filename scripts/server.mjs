import { createServer } from "node:http";
import { createHash, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";

const env = process.env;
const port = Number(env.PORT || 18469);
const origin = env.SITE_ORIGIN || `http://127.0.0.1:${port}`;
const publicOrigin = new URL(origin);
const httpsProxy = publicOrigin.protocol === "https:";
const hasKey = Boolean(env.LLM_API_KEY?.trim() && env.LLM_MODEL?.trim());
const gate = env.LLM_GATE_TOKEN?.trim() || "";
if (hasKey && gate.length < 16) throw new Error("Set LLM_GATE_TOKEN (at least 16 characters) before enabling the model.");
env.NGLUI_STANDALONE = "true";
env.LLM_ENABLED = hasKey ? "true" : "false";
env.PUBLIC_LLM_ENABLED = "false";
env.LLM_REQUIRE_GATE = "true";
env.LLM_GATE_TOKEN = gate;
const { default: translate } = await import("../netlify/functions/translate.mjs");

const staticFiles = new Map();
for (const [route, file, type] of [
  ["/", "index.html", "text/html; charset=utf-8"],
  ["/styles.css", "styles.css", "text/css; charset=utf-8"],
  ["/app.js", "app.js", "text/javascript; charset=utf-8"]
]) {
  staticFiles.set(route, [await readFile(new URL(`../public/${file}`, import.meta.url)), type]);
}
const icon = await readFile(new URL("../assets/nglui-mark.svg", import.meta.url));
staticFiles.set("/favicon.svg", [icon, "image/svg+xml"]);
staticFiles.set("/favicon.ico", [icon, "image/svg+xml"]);

const digest = (value) => createHash("sha256").update(value).digest();
const gateDigest = digest(gate);
const budget = [];
let inFlight = 0;
const maxBody = 16 * 1024;

const server = createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (httpsProxy && req.headers.host?.toLowerCase() === publicOrigin.host.toLowerCase()) {
    if (req.headers["x-forwarded-proto"] !== "https") {
      res.setHeader("Cache-Control", "no-store");
      if (req.headers.authorization || req.headers["x-rc1-llm-gate"] || !["GET", "HEAD"].includes(req.method)) {
        req.resume();
        res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ error: "https_required" }));
        return;
      }
      const target = req.url?.startsWith("/") ? req.url : "/";
      res.writeHead(308, { Location: publicOrigin.origin + target });
      res.end();
      return;
    }
    res.setHeader("Strict-Transport-Security", "max-age=86400");
  }
  const path = req.url?.split("?")[0];
  const isRead = req.method === "GET" || req.method === "HEAD";
  const json = (status, value) => {
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    res.end(req.method === "HEAD" ? undefined : JSON.stringify(value));
  };
  try {
    if (isRead && staticFiles.has(path)) {
      const [content, type] = staticFiles.get(path);
      res.writeHead(200, { "Content-Type": type, "Content-Length": content.length, "Cache-Control": "no-cache" });
      res.end(req.method === "HEAD" ? undefined : content);
      return;
    }
    if (isRead && path === "/healthz") return json(200, { ok: true });
    if (isRead && path === "/api/capabilities") return json(200, { protectedModel: hasKey });
    if (path !== "/api/translate") return json(404, { error: "not_found" });
    if (req.method !== "POST") return json(405, { error: "method_not_allowed" });
    if (req.headers.origin && req.headers.origin !== origin) return json(403, { error: "origin_not_allowed" });
    if (Number(req.headers["content-length"]) > maxBody) {
      req.resume();
      return json(413, { error: "request_too_large" });
    }
    let size = 0;
    const chunks = [];
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      size += chunk.length;
      if (size > maxBody) {
        req.resume();
        return json(413, { error: "request_too_large" });
      }
      chunks.push(chunk);
    }
    let body;
    try { body = JSON.parse(Buffer.concat(chunks)); } catch { return json(400, { error: "invalid_json" }); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return json(400, { error: "invalid_json" });
    const requested = body.useLlm === true;
    const presented = req.headers["x-rc1-llm-gate"];
    let modelAuthorized = requested && hasKey && typeof presented === "string" && timingSafeEqual(digest(presented), gateDigest);
    let blockedReason = hasKey ? "llm_gate_required" : "llm_disabled";
    const now = Date.now();
    while (budget.length && budget[0] <= now - 900000) budget.shift();
    if (modelAuthorized && (inFlight >= 2 || budget.length >= 24)) {
      modelAuthorized = false;
      blockedReason = "llm_rate_limited";
    }
    if (modelAuthorized) {
      budget.push(now);
      inFlight++;
    }
    try {
      const response = await translate(new Request(`${origin}/api/translate`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(modelAuthorized ? { "x-rc1-llm-gate": gate } : {}) },
        body: JSON.stringify({ ...body, useLlm: modelAuthorized })
      }));
      const data = await response.json();
      if (response.ok && requested && !modelAuthorized) data.llm = { requested: true, used: false, reason: blockedReason };
      return json(response.status, data);
    } finally {
      if (modelAuthorized) inFlight--;
    }
  } catch {
    if (!res.headersSent) json(500, { error: "internal_error" });
    else res.end();
  }
});
server.requestTimeout = 15000;
server.headersTimeout = 10000;
server.listen(port, "127.0.0.1", () => console.log(`Nglui listening on 127.0.0.1:${server.address().port}`));
