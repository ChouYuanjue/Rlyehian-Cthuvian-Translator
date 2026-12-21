import { createHmac, randomBytes } from "node:crypto";
import { chmodSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  ROOT_SURFACES, TERMS, buildReverseGlossIndex, generatedCommonTermFor,
  normalizeEnglish, validateTermProposal,
} from "../netlify/functions/rc1-runtime.mjs";

const CACHE_TTL = 7 * 24 * 60 * 60 * 1000;
const TERM_TTL = 180 * 24 * 60 * 60 * 1000;
const MAX_CACHE = 1024;
const MAX_TERMS = 2048;
const MAX_CACHE_BYTES = 24 * 1024;
const VERSION = "nglui-memory:1";
let coreGlosses;

function verifiedTerm(item) {
  const { source, rc, components } = item || {};
  // Only ordinary, independently attested dictionary words can be learned. Do not
  // retain a submitted phrase, name, custom gloss, translation or conversation.
  if (typeof source !== "string" || !/^[a-z]{4,30}$/.test(source)
    || Object.hasOwn(TERMS, source) || !generatedCommonTermFor(source)) return null;
  if (!Array.isArray(components) || components.length < 2 || components.length > 6
    || !components.every((root) => typeof root === "string" && Object.hasOwn(ROOT_SURFACES, root))) return null;
  const result = validateTermProposal({ selected_roots: components });
  if (!result.ok || rc !== result.term || rc.length > 72) return null;
  coreGlosses ??= buildReverseGlossIndex();
  if (Object.hasOwn(coreGlosses, rc)) return null;
  return { source, rc, literal_gloss: source, components: [...components] };
}

function recordedTranslation(payload, direction) {
  if (payload?.llm?.used !== true || typeof payload?.low !== "string" || typeof payload?.high !== "string") return null;
  if (direction === "rc-to-en" ? (typeof payload.llm.translation !== "string" || !payload.llm.translation.trim()) : !payload.low.trim() || !payload.high.trim()) return null;
  // IR details may contain the full submitted source; store only what is needed
  // to replay the displayed translation, not a copy of the input or request.
  const llm = { requested: true, used: true };
  if (typeof payload.llm.mode === "string" && /^[a-z_]{1,32}$/.test(payload.llm.mode)) llm.mode = payload.llm.mode;
  if (direction === "rc-to-en") llm.translation = payload.llm.translation;
  return JSON.stringify({ low: payload.low, high: payload.high, llm });
}

export function openTranslationMemory(directory, { namespace = "", clock = Date.now } = {}) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const file = join(directory, "nglui-memory.sqlite3");
  const db = new DatabaseSync(file);
  try {
    // The database can contain private translated outputs and a per-install
    // random key for opaque lookups. It must never be served as a static file.
    chmodSync(file, 0o600);
    db.exec(`
      PRAGMA busy_timeout=1000;
      PRAGMA secure_delete=ON;
      CREATE TABLE IF NOT EXISTS config (name TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS translation (
        key TEXT PRIMARY KEY, response TEXT NOT NULL, expires INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS translation_expires ON translation(expires);
      CREATE TABLE IF NOT EXISTS lexicon (
        scope TEXT NOT NULL, source TEXT NOT NULL, surface TEXT NOT NULL,
        entry TEXT NOT NULL, expires INTEGER NOT NULL,
        PRIMARY KEY(scope, source), UNIQUE(scope, surface)
      );
      CREATE INDEX IF NOT EXISTS lexicon_expires ON lexicon(expires);
    `);
    db.prepare("INSERT OR IGNORE INTO config VALUES ('lookup-key',?)").run(randomBytes(32).toString("hex"));
    const key = Buffer.from(db.prepare("SELECT value FROM config WHERE name='lookup-key'").get().value, "hex");
    const digest = values => createHmac("sha256", key).update(JSON.stringify(values)).digest("hex");
    const readTranslation = db.prepare("SELECT response FROM translation WHERE key=? AND expires>?");
    const insertTranslation = db.prepare("INSERT OR IGNORE INTO translation VALUES (?,?,?)");
    const readTerm = db.prepare("SELECT entry FROM lexicon WHERE scope=? AND source=? AND expires>?");
    const readReverse = db.prepare("SELECT entry FROM lexicon WHERE scope=? AND surface=? AND expires>?");
    const insertTerm = db.prepare("INSERT OR IGNORE INTO lexicon VALUES (?,?,?,?,?)");
    let lastSweep = -Infinity;
    function sweep(now) {
      if (now - lastSweep < 60_000) return;
      db.prepare("DELETE FROM translation WHERE expires<=?").run(now);
      db.prepare("DELETE FROM lexicon WHERE expires<=?").run(now);
      lastSweep = now;
    }
    sweep(clock());
    return {
      // Scope to the same trusted client. No different client's learned terms
      // can influence a public visitor's translation; no IP is saved in SQLite.
      forClient(client) {
        const scope = digest([VERSION, "scope", client]);
        const cacheKey = (direction, text) => digest([VERSION, namespace, scope, direction, text]);
        const getEntry = (statement, value) => {
          try { return JSON.parse(statement.get(scope, normalizeEnglish(value), clock())?.entry || "null"); }
          catch { return null; }
        };
        return {
          getTerm(source) { return getEntry(readTerm, source); },
          getReverseTerm(surface) { return getEntry(readReverse, surface); },
          get(direction, text) {
            try {
              const now = clock();
              sweep(now);
              const response = readTranslation.get(cacheKey(direction, text), now)?.response;
              if (!response) return null;
              return { ...JSON.parse(response), analysis: { cached: true } };
            } catch { return null; }
          },
          save(direction, text, payload) {
            const response = recordedTranslation(payload, direction);
            if (!response || Buffer.byteLength(response) > MAX_CACHE_BYTES) return payload;
            const now = clock();
            const key = cacheKey(direction, text);
            try {
              db.exec("BEGIN IMMEDIATE");
            } catch { return payload; }
            try {
              sweep(now);
              db.prepare("DELETE FROM translation WHERE key=? AND expires<=?").run(key, now);
              const inserted = insertTranslation.run(key, response, now + CACHE_TTL).changes;
              if (inserted && direction === "en-to-rc" && Array.isArray(payload.analysis?.learnedTerms)) {
                for (const candidate of payload.analysis.learnedTerms.slice(0, 12)) {
                  const item = verifiedTerm(candidate);
                  if (!item) continue;
                  const emitted = payload.low.split(/[^a-z'-]+/);
                  if (!emitted.some(token => {
                    const bare = token.replace(/^l'/, "").replace(/-(?:yr|ef|ug|agl|hup|vra|li|ep)$/i, "");
                    return bare === item.rc || token === item.rc;
                  })) continue;
                  db.prepare("DELETE FROM lexicon WHERE scope=? AND (source=? OR surface=?) AND expires<=?").run(scope, item.source, item.rc, now);
                  insertTerm.run(scope, item.source, item.rc, JSON.stringify(item), now + TERM_TTL);
                }
              }
              db.prepare("DELETE FROM translation WHERE key IN (SELECT key FROM translation ORDER BY expires DESC, rowid DESC LIMIT -1 OFFSET ?)").run(MAX_CACHE);
              db.prepare("DELETE FROM lexicon WHERE rowid IN (SELECT rowid FROM lexicon ORDER BY expires DESC, rowid DESC LIMIT -1 OFFSET ?)").run(MAX_TERMS);
              const canonical = readTranslation.get(key, now)?.response;
              db.exec("COMMIT");
              return !inserted && canonical ? { ...JSON.parse(canonical), analysis: { cached: true } } : payload;
            } catch {
              try { db.exec("ROLLBACK"); } catch {}
              return payload;
            }
          }
        };
      },
      close() { db.close(); }
    };
  } catch (error) {
    db.close();
    throw error;
  }
}
