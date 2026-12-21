import { numericReading } from "./cardinals.mjs";
import { setTimeout as delay } from "node:timers/promises";

// One bounded OpenAI-compatible JSON call, shared by both translation directions.
export async function completeTranslation(messages, options) {
  const result = await callProvider(messages, options);
  if (result.reason !== "provider_unavailable" || options.networkRetried || options.signal.aborted) return result;
  options.networkRetried = true;
  try { await delay(120, undefined, { signal: options.signal }); }
  catch { return { reason: "provider_timeout" }; }
  return await callProvider(messages, options);
}

async function callProvider(messages, { signal, maxTokens }) {
  if (!process.env.LLM_API_KEY || !process.env.LLM_MODEL) return { reason: "provider_not_configured" };
  const base = (process.env.LLM_API_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
  try {
    const response = await fetch(base + "/chat/completions", {
      method: "POST",
      headers: { Authorization: "Bearer " + process.env.LLM_API_KEY, "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        model: process.env.LLM_MODEL,
        temperature: 0,
        ...(process.env.LLM_DISABLE_THINKING === "true" ? { thinking: { type: "disabled" } } : {}),
        response_format: { type: "json_object" },
        max_tokens: maxTokens,
        messages
      })
    });
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      return { reason: response.status === 429 ? "provider_rate_limited" : "provider_http_error" };
    }
    const body = await response.json();
    const choice = body?.choices?.[0];
    if (choice?.finish_reason === "length") return { reason: "output_truncated" };
    const content = choice?.message?.content;
    if (typeof content !== "string" || !content.trim()) return { reason: "empty_output" };
    const output = JSON.parse(content.trim().replace(/^\x60{3}(?:json)?\s*([\s\S]*?)\s*\x60{3}$/i, "$1"));
    if (!output || typeof output !== "object" || Array.isArray(output)) return { reason: "invalid_output" };
    return { output };
  } catch (error) {
    if (signal.aborted) return { reason: "provider_timeout" };
    return { reason: error instanceof SyntaxError ? "invalid_output" : "provider_unavailable" };
  }
}

// Copy numeric literals and explicit identifiers in both directions. R'lyehian
// morpheme boundaries and punctuation do not make a protected span disappear.
const anchorsRx = /(?<![\p{L}\p{N}])(?:[A-Z][A-Z0-9]{1,}(?:-[A-Z0-9]+)*|[\p{N}]+(?:[.,:\/-][\p{N}]+)*%?)(?![\p{L}\p{N}])/gu;
const titlesRx = /(?<![\p{L}\p{N}])\p{Lu}\p{Ll}+(?:[-'’]\p{L}+)*(?![\p{L}\p{N}])/gu;
const nameStop = new Set("a an the this that these those i you he she it we they if when before after while or and but imagine english rlyehian".split(" "));
const mythosRx = /\b(?:cthulhu|r['’]?lyeh|yog-sothoth|shub-niggurath|hastur)\b/gi;

function normalized(value) { return value.replace(/’/g, "'").toLowerCase(); }

export function protectedSpans(source, reverse = false) {
  const anchors = [...source.matchAll(anchorsRx), ...source.matchAll(mythosRx)].map(m => m[0]);
  if (!reverse) {
    // Sentence-initial capitalization alone is not proof of a name.
    for (const m of source.matchAll(titlesRx)) {
      const prefix = source.slice(0, m.index).trimEnd();
      const tail = source.slice(m.index + m[0].length);
      if (!nameStop.has(normalized(m[0])) && ((prefix && /[\p{L}\p{N},)]$/u.test(prefix)) || /^\s+\p{Lu}\p{Ll}+/u.test(tail))) anchors.push(m[0]);
    }
  }
  return [...new Set(anchors)];
}

export function missingSpans(source, translation, reverse = false) {
  const plain = normalized(translation);
  const output = reverse ? plain + "\n" + numericReading(plain) : plain;
  return protectedSpans(source, reverse).filter(value => {
    const needle = normalized(value);
    // Rlyeh may be rendered in its attested spelling.
    const alternatives = needle === "rlyeh" || needle === "r'lyeh" ? ["rlyeh", "r'lyeh"] : [needle];
    return !alternatives.some(s => {
      const escaped = s.replace(/[.*+?^$\x7b}()|[\]\\]/g, "\\$&");
      return new RegExp("(?<![\\p{L}\\p{N}])" + escaped + "(?![\\p{L}\\p{N}])", "u").test(output);
    });
  });
}

export function cleanTranslation(value, inputLength) {
  if (typeof value !== "string") return "";
  const text = value.normalize("NFC").trim();
  if (!text || text.length > Math.max(800, inputLength * 7) || /[\0-\x08\x0b\x0c\x0e-\x1f\x7f]|\x60{3}|<\/?[a-z][^>]*>|zha'[a-z0-9]{6,}'zhro/iu.test(text)) return "";
  return /[\p{L}\p{N}]/u.test(text) ? text : "";
}

export function outputTokenBudget(chars, base = 800) {
  return Math.min(4600, base + Math.ceil(chars * 1.9));
}
