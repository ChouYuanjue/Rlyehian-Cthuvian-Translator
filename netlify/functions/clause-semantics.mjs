// Clause-level morphemes shared by both AI directions and the literal glossary.
// These are productive constructions, not stored source/translation sentence pairs.
const clauseForms = [
  { rc: "rhan'ph", en: "before", source: /\bbefore\s+(?!(?:and|or|but)\b)[\p{L}\p{N}]/iu, readings: /\b(?:before|prior to|earlier than|ahead of)\b/i },
  { rc: "rhan'ep", en: "after", source: /\bafter\s+(?!(?:and\b|or\b|but\b|all(?:[,.!?;:]|$)))[\p{L}\p{N}]/iu, readings: /\b(?:after|following|once|later than|subsequent to)\b/i },
  { rc: "rhan'ug", en: "until", source: /\buntil\b/i, readings: /\b(?:until|till|up to the time|before)\b/i },
  { rc: "rhan'hai", en: "when", readings: /\b(?:when|upon|at the time|once|as)\b/i },
  { rc: "rhan'mg", en: "while", readings: /\b(?:while|during|throughout|as|meanwhile)\b/i },
  { rc: "ai'gh", en: "if", readings: /\b(?:if|provided|on condition|in the event|should)\b/i },
  { rc: "na'ai'gh", en: "unless", source: /\bunless\b/i, readings: /\b(?:unless|except if|if .*?\b(?:not|never))\b/i }
];

const eventForms = [
  { rc: "ep'rhan", en: "end, cease, stop an event",
    // Skip object-motion or literal nouns like “the stop” and productive “stop X”.
    source: /\b(?:ceas(?:e|es|ed)|stops|stopped)\s*(?:[.!?;,:]|$)/i,
    readings: /\b(?:ends?|ended|ending|ceas(?:e|es|ed|ing)|stop(?:s|ped|ping)?|finish(?:es|ed|ing)?|conclude(?:s|d)?)\b/i },
  { rc: "hai'rhan", en: "begin, start an event",
    readings: /\b(?:begins?|began|begun|beginning|start(?:s|ed|ing)?|commenc(?:e|es|ed|ing))\b/i },
  { rc: "ulh-hral", en: "rain, rainfall (water from air)" }
];

// A compositional clock: light, darkness or sun + phase. These are modern
// Nglui conventions. A person's name Dawn or an abstract dawn is not a clock.
const clockWords = [
  { rc: "nythsuhnagl-hai'rhan", en: "sunrise, the sun rising", source: /\b(?:at|by|past|till|towards?|near|before|after|until|since|from|through|around)\s+(?:sunrise|sunup)\b/iu, readings: /\b(?:sunrise|sunup|sun (?:rises?|rose|comes up|came up))\b/i },
  { rc: "nythsuhnagl-ep'rhan", en: "sunset, the sun setting", source: /\b(?:at|by|past|till|towards?|near|before|after|until|since|from|through|around)\s+(?:sunset|sundown)\b/iu, readings: /\b(?:sunset|sundown|sun (?:sets?|set|goes down|went down|sinks?))\b/i },
  { rc: "yll-rhan-hai'rhan", en: "dawn, first daylight", source: /\b(?:at|by|past|till|towards?|near|before|after|until|since|from|through|around)\s+(?:dawn|daybreak)\b/iu, readings: /\b(?:dawn|daybreak|first light|break of day)\b/i },
  { rc: "yll-rhan-ep'rhan", en: "dusk, fading daylight", source: /\b(?:at|by|past|till|towards?|near|before|after|until|since|from|through|around)\s+(?:dusk)\b/iu, readings: /\b(?:dusk|twilight|fading light)\b/i },
  { rc: "n'ghft-rhan-zhrn", en: "midnight, the middle of the night", source: /\b(?:at|by|past|till|towards?|near|before|after|until|since|from|through|around)\s+(?:midnight)\b/iu, readings: /\b(?:midnight|middle of the night|twelve at night)\b/i },
  { rc: "yll-rhan-zhrn", en: "noon, midday", source: /\b(?:at|by|past|till|towards?|near|before|after|until|since|from|through|around)\s+(?:noon|midday)\b/iu, readings: /\b(?:noon|midday|middle of the day|twelve in the afternoon)\b/i },
  { rc: "n'ghft-rhan-hai'rhan", en: "nightfall, onset of night", source: /\b(?:at|by|past|till|towards?|near|before|after|until|since|from|through|around)\s+(?:nightfall)\b/iu, readings: /\b(?:nightfall|onset of night|night falls|night fell)\b/i },
];

const forms = [...clauseForms, ...eventForms, ...clockWords];

export const CLAUSE_READINGS = Object.fromEntries(forms.map(({ rc, en }) => [rc, en]));

export const clauseGuide = [
  "Use these shared, distinct morphemes in both registers for dependent clauses, event boundaries and times of day: " + JSON.stringify(CLAUSE_READINGS),
  "Place a clause marker immediately before its entire dependent clause. Keep the linked main and dependent clauses, their original temporal direction or condition, and scope of negation. Especially distinguish a negative main clause from a positive dependent event; na negates its own clause.",
  "Use ep'rhan for an event that ceases or ends, not na fhtagn (which means not to wait/dream). Use hai'rhan for its onset. Mark past with nafl' as needed and keep the event subject. A cause is not a purpose or deadline.",
  "Bare digits already express exact counts. Do not add ghrath ('many') to an exact count as if it were a plural marker."
].join("\n");

export function clauseHintsForEnglish(text) {
  return forms.filter(form => form.source?.test(text));
}

export function missingClauseForms(hints, text) {
  return hints.filter(form => !hasRcForm(text, form.rc));
}

export function missingClauseMeanings(source, translation) {
  return forms.filter(form => form.readings && hasRcForm(source, form.rc) && !form.readings.test(translation));
}

function hasRcForm(text, form) {
  return text.toLowerCase().replace(/’/g, "'").split(/[^\p{L}\p{N}'-]+/u).some(token => {
    const base = token.replace(/^(?:nafl'|ilyaa-|mg-)/u, "").replace(/-(yr|ef|ug|agl|hup|vra|li|ep)$/u, "");
    // The temporal root-suffix uses an apostrophe, distinct from nominal role hyphens.
    return base === form;
  });
}

const roleSuffix = /-(yr|ef|ug|agl|hup|vra|li|ep)$/i;
const titleWord = /^\p{Lu}\p{L}+(?:['’-]\p{L}+)*$/u;
const romanPronouns = new Set(["ya", "tha", "hya", "cya", "fya", "gha", "ngha", "sya", "ia"]);

// Nglui inflects a borrowed proper name as Name-role. Preserve the name, not
// the surrounding conlang grammar. Unmarked names remain covered by the prompt.
export function inflectedNames(source) {
  const names = new Map();
  for (const token of source.match(/[\p{L}\p{N}'’-]+/gu) || []) {
    if (!roleSuffix.test(token)) continue;
    const base = token.replace(roleSuffix, "");
    if (titleWord.test(base) && !romanPronouns.has(base.toLowerCase())) names.set(token, base);
  }
  return names;
}

export function removeBorrowedRoles(translation, names) {
  const normalize = token => token.toLowerCase().replace(/’/g, "'");
  const originals = new Map([...names].map(([token, base]) => [normalize(token), base]));
  return translation.replace(/[\p{L}\p{N}'’-]+/gu, token => originals.get(normalize(token)) || token);
}
