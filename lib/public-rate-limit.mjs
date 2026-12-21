import { isIP } from "node:net";

export function cloudflareClient(value) {
  if (typeof value !== "string") return null;
  const family = isIP(value);
  if (family === 4) return value;
  if (family === 6) return new URL("http://[" + value + "]/").hostname;
  return null;
}

export function minuteLimiter() {
  const visits = new Map();
  let nextCleanup = 0;
  return (client, now = Date.now()) => {
    const cutoff = now - 60_000;
    if (now >= nextCleanup) {
      for (const [address, timestamps] of visits) {
        if (timestamps.at(-1) <= cutoff) visits.delete(address);
      }
      nextCleanup = now + 60_000;
    }
    const recent = (visits.get(client) || []).filter((time) => time > cutoff);
    if (recent.length >= 12) return false;
    recent.push(now);
    visits.set(client, recent);
    return true;
  };
}
