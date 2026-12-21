import { createHash } from "node:crypto";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { isIP } from "node:net";

const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;
const hash = (value) => createHash("sha256").update(value).digest("hex");

export function cloudflareClient(value) {
  if (typeof value !== "string") return null;
  const family = isIP(value);
  if (family === 4) return hash("ipv4:" + value);
  if (family !== 6) return null;
  const normalized = new URL("http://[" + value + "]/").hostname.slice(1,-1);
  const halves = normalized.split("::");
  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves[1] ? halves[1].split(":") : [];
  const words = halves.length === 1 ? left : [
    ...left, ...Array(8 - left.length - right.length).fill("0"), ...right
  ];
  return hash("ipv6-prefix:" + words.slice(0,4).join(":"));
}

export function reservePublicRequest(file, client, now = Date.now()) {
  if (!file || !client) return "llm_public_proxy_required";
  try {
    let saved = [];
    try { saved = JSON.parse(readFileSync(file, "utf8")); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
    if (!Array.isArray(saved)) return "llm_guard_failed";
    const active = saved.filter((entry) => Number.isFinite(entry?.at) && entry.at > now - day);
    const utcStart = Math.floor(now / day) * day;
    if (active.filter(({ at }) => at >= utcStart).length >= 60 ||
        active.filter(({ at }) => at > now - 15 * minute).length >= 12 ||
        active.filter((entry) => entry.client === client && entry.at > now - hour).length >= 6) {
      return "llm_rate_limited";
    }
    active.push({ client, at: now });
    writeFileSync(file + ".new", JSON.stringify(active), { mode: 0o600 });
    renameSync(file + ".new", file);
    return null;
  } catch {
    return "llm_guard_failed";
  }
}
