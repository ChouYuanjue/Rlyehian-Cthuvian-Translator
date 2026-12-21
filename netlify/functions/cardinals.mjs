// Normalize standalone cardinal phrases as a reading aid, not a substitution
// cipher. Original text (and its syntax, including coordination) stays intact.
const small = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const tens = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const values = new Map([...small.map((s, i) => [s, i]), ...tens.map((s, i) => [s, (i+2)*10])]);
const atom = [...values.keys(),"hundred","thousand"].join("|");
const card = new RegExp("\\b(?:" + atom + ")(?:(?:(?<=hundred|thousand) and |[ -])(?:" + atom + "))*\\b", "giu");

function under100(words) {
  if (words.length === 1) return values.get(words[0]);
  if (words.length === 2 && tens.includes(words[0]) && values.get(words[1]) > 0 && values.get(words[1]) < 10) {
    return values.get(words[0]) + values.get(words[1]);
  }
}
function under1000(words) {
  if (words[1] !== "hundred") return under100(words);
  const digit = values.get(words[0]);
  if (!(digit > 0 && digit < 10)) return;
  const amount = words.length === 2 ? 0 : under100(words.slice(2));
  if (amount != null) return digit * 100 + amount;
}
function amountOf(text) {
  const words = text.toLowerCase().split(/[ -]+/u).filter(s => s !== "and");
  const k = words.indexOf("thousand");
  if (k < 0) return under1000(words);
  const thousands = under1000(words.slice(0,k));
  const rest = k === words.length - 1 ? 0 : under1000(words.slice(k+1));
  if (thousands > 0 && rest != null) return thousands * 1000 + rest;
}

export function numericReading(text) {
  return text.replace(card, (s, index) => {
    if (/[-']/u.test(text[index-1] || "") || /[-']/u.test(text[index+s.length] || "")) return s;
    return amountOf(s) ?? s;
  });
}

// Start with exact counted lexical heads, not every English "one" or a name.
// This keeps "One wonders", "at sixes", "on all fours" and title-case names
// separate from a counted participant. Ambiguous nouns retain their senses.
export function countedHeads(text, stems) {
  const facts = [];
  const rx = new RegExp("(?:" + card.source + "|(?<![.\\w-])\\d{1,6}\\b)" + "[ \\t]+([a-z]+)\\b", "giu");
  for (const m of text.matchAll(rx)) {
    const head = m[1];
    if (!head.endsWith("s") || head[0] !== head[0].toLowerCase()) continue;
    const rc = Object.hasOwn(stems, head) ? stems[head] : null;
    const phrase = m[0].slice(0, m[0].length-head.length).trim();
    const total = /^\d+$/u.test(phrase) ? Number(phrase) : amountOf(phrase);
    if (!rc || rc.includes(" ") || total == null || total === 1) continue;
    facts.push({count: total, head, stem: rc});
  }
  return facts;
}

export function droppedCounts(facts, rendering) {
  const words = (rendering.toLowerCase().match(/[\p{L}\p{N}'-]+|[,:;.!?]/gu) || [])
    .map(w=>w.replace(/-(?:yr|ef|ug|agl|hup|vra|li|ep)$/u,""));
  return facts.filter(({count, stem}) => !words.some((word,i) => {
    if (word !== String(count)) return false;
    for (const next of words.slice(i+1,i+4)) {
      if (next === stem) return true;
      if (/^(?:\d|[,:;.!?])/u.test(next)) break;
    }
    return false;
  }));
}
