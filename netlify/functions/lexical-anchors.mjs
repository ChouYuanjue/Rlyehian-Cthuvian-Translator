import { ROOTS, TERMS, buildReverseGlossIndex, generatedCommonTermFor, normalizeEnglish, normalizeTermBase } from "./rc1-runtime.mjs";
import { protectedSpans } from "./model-translation.mjs";

const functionWords = new Set(
  "a an the but and or then afterward before after until when while if unless around with without because of in on by to from about at is am are were was been being be do does did have had has can could shall should will would would not no never may might must who which what whose how this that these those"
    .split(" ")
);
const lex = text => text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) || [];

const commonReverse = buildReverseGlossIndex();
const formsByVerb = new Map();
const meaningsByVerb = new Map();
for (const { surface, verbs } of Object.values(ROOTS)) {
  for (const verb of verbs) {
    const forms = formsByVerb.get(verb) || new Set();
    forms.add(surface);
    formsByVerb.set(verb, forms);
  }
  // Exclude regular inflections while retaining the semantic alternatives.
  const meanings = meaningsByVerb.get(surface) || new Set();
  for (const verb of verbs) meanings.add(normalizeTermBase(verb));
  meaningsByVerb.set(surface, meanings);
}

export function vocabularyForEnglish(text, learned) {
  const words = lex(normalizeEnglish(text));
  const proper = new Set(protectedSpans(text).map(normalizeEnglish));
  const terms = new Map();
  const verbs = new Map();
  const seeds = new Map();
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (proper.has(word)) continue;
    for (let n = Math.min(3, words.length - i); n > 0; n--) {
      const phrase = words.slice(i, i + n).join(" ");
      if (terms.size < 36 && !functionWords.has(phrase)) {
        const exact = Object.hasOwn(learned, phrase) ? learned[phrase] : (Object.hasOwn(TERMS, phrase) ? TERMS[phrase] : null);
        if (exact?.rc) terms.set(phrase, exact.rc);
      }
    }
    if (functionWords.has(word) || !/^[a-z]{3,24}$/.test(word)) continue;
    const base = normalizeTermBase(word);
    if (functionWords.has(base)) continue;
    const baseEntry = learned[base] || (Object.hasOwn(TERMS, base) ? TERMS[base] : null);
    if (baseEntry?.rc && terms.size < 36 && !terms.has(word)) {
      terms.set(word, baseEntry.rc);
    }
    const verb = formsByVerb.get(word);
    if (verb && verbs.size < 28) {
      verbs.set(word, [...verb]);
      continue;
    }
    if (terms.has(word) || seeds.size >= 36) continue;
    const generated = generatedCommonTermFor(word);
    if (!generated?.rc || generated.source_base !== base) continue;
    // Some common entries share a surface with a core or earlier generated entry.
    // Only show the convention that actually reads back to the same lemma.
    const glossHead = commonReverse[normalizeEnglish(generated.rc)]?.split("; ", 1)[0];
    if (glossHead === base) seeds.set(word, generated.rc);
  }
  return { terms: Object.fromEntries(terms), verbs: Object.fromEntries(verbs), reversible: Object.fromEntries(seeds) };
}

export function verbMeanings(word) {
  const base = normalizeEnglish(word).replace(/^(?:nafl'|ilyaa-|mg-)/u, "");
  return [...(meaningsByVerb.get(base) || [])];
}
