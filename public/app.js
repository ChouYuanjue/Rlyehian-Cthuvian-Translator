const $ = (selector) => document.querySelector(selector);
const variants = [...document.querySelectorAll("[data-variant]")];
const exampleButtons = [...document.querySelectorAll("[data-example]")];
const source = $("#sourceText"),
  output = $("#output"),
  status = $("#status"),
  run = $("#translateBtn"),
  ai = $("#llmToggle"),
  reading = $(".reading"),
  access = $("#llmAccessCode");
const profiles = {
  "en-to-rc": {
    from: "English",
    to: "R’lyehian",
    labels: ["Literary", "Explicit"],
    notes: [
      "A flowing reading, with grammatical endings left implicit.",
      "Grammatical endings make the roles of the words explicit.",
    ],
    examples: [
      ["The hidden city", "The scholar wrote a book about the hidden city."],
      ["A modern phrase", "Please call me after the last train leaves."],
    ],
  },
  "rc-to-en": {
    from: "R’lyehian",
    to: "English",
    labels: ["Natural English", "Literal gloss"],
    notes: [
      "A natural English reading of the whole passage.",
      "A close reading that shows the literal sense of the words.",
    ],
    examples: [
      ["The incantation", "ph'nglui mglw'nafh Cthulhu R'lyeh wgah'nagl fhtagn"],
      ["A short inscription", "Ya-yr na kadishtu nilgh'ri-ef"],
    ],
  },
};
let direction = "en-to-rc",
  variant = 0,
  values = ["", ""],
  active = null,
  serial = 0,
  standalone = null;
const drafts = { "en-to-rc": "", "rc-to-en": "" };
function setStatus(value) {
  status.textContent = value;
}
function display() {
  const profile = profiles[direction];
  variants.forEach((btn, i) => {
    btn.textContent = profile.labels[i];
    btn.setAttribute("aria-pressed", String(i === variant));
  });
  const value = values[variant];
  output.textContent =
    value ||
    (!variant && direction === "rc-to-en" && values[1]
      ? "A natural reading needs AI. The literal gloss is available."
      : "Your translation will appear here.");
  output.classList.toggle("empty", !value);
  $("#copyBtn").disabled = !value;
  $("#legend").textContent = profile.notes[variant];
}
function busy(on) {
  reading.setAttribute("aria-busy", String(on));
  run.disabled = on || !source.value.trim();
  run.firstChild.textContent = on ? "Translating… " : "Translate ";
}
function clear() {
  serial++;
  active?.abort();
  active = null;
  values = ["", ""];
  $("#clear").hidden = !source.value;
  busy(false);
  display();
  setStatus("");
}
function sync() {
  const p = profiles[direction];
  $("#fromLang").textContent = p.from;
  $("#toLang").textContent = p.to;
  source.spellcheck = direction === "en-to-rc";
  source.placeholder = "Write or paste a line in " + p.from + "…";
  exampleButtons.forEach((b, i) => (b.textContent = p.examples[i][0]));
  clear();
}
$("#swap").onclick = () => {
  const value = values[variant] || values.find(Boolean);
  drafts[direction] = source.value;
  direction = direction === "en-to-rc" ? "rc-to-en" : "en-to-rc";
  source.value = value || drafts[direction];
  variant = 0;
  sync();
  setStatus("Now translating from " + profiles[direction].from + ".");
};
variants.forEach(
  (b, i) =>
    (b.onclick = () => {
      variant = i;
      display();
    }),
);
exampleButtons.forEach(
  (b, i) =>
    (b.onclick = () => {
      source.value = profiles[direction].examples[i][1];
      clear();
      source.focus();
    }),
);
$("#clear").onclick = () => {
  source.value = "";
  clear();
  source.focus();
};
source.addEventListener("input", clear);
source.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    if (!run.disabled) translate();
  }
});
function modelMode() {
  $("#llmAccessRow").hidden = !standalone?.protectedModel || !ai.checked;
  if (!ai.checked) access.value = "";
  $("#privacy").textContent = ai.checked
    ? "AI sends this text to the translation model. Switch off for grammar only."
    : "Grammar only. This text will not be sent to a model.";
  clear();
}
ai.onchange = modelMode;
fetch("/api/capabilities", { headers: { Accept: "application/json" } })
  .then(async (r) => {
    if (!r.ok || !r.headers.get("content-type")?.includes("application/json"))
      return;
    const cap = await r.json();
    if (typeof cap.protectedModel !== "boolean") return;
    standalone = cap;
    const enabled = cap.publicModel === true || cap.protectedModel === true;
    ai.disabled = !enabled;
    if (!enabled && ai.checked) {
      ai.checked = false;
      modelMode();
    } else $("#llmAccessRow").hidden = !cap.protectedModel || !ai.checked;
  })
  .catch(() => {});
$("#copyBtn").onclick = async () => {
  if (!values[variant]) return;
  try {
    await navigator.clipboard.writeText(values[variant]);
    setStatus("Copied.");
  } catch {
    const range = document.createRange();
    range.selectNodeContents(output);
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(range);
    output.focus();
    setStatus("Text selected. Use your device’s Copy command.");
  }
};
function fallback(reason) {
  if (reason === "llm_rate_limited" || reason === "provider_rate_limited")
    return "The model is busy. A grammar-only reading is shown; try AI again shortly.";
  if (reason === "llm_gate_required")
    return "Check the AI access code. A grammar-only reading is shown.";
  if (reason === "provider_timeout" || reason === "reverse_timeout")
    return "The model took too long. A grammar-only reading is shown.";
  return "AI was unavailable for this line. A grammar-only reading is shown.";
}
async function translate() {
  const text = source.value.trim();
  if (!text || run.disabled) return;
  const headers = { "content-type": "application/json" };
  if (ai.checked && standalone?.protectedModel) {
    if (!access.value.trim()) {
      setStatus("Enter the AI access code to translate.");
      access.focus();
      return;
    }
    headers["x-rc1-llm-gate"] = access.value.trim();
  }
  const ticket = ++serial;
  active?.abort();
  active = new AbortController();
  busy(true);
  values = ["", ""];
  display();
  setStatus("Translating…");
  try {
    const r = await fetch("/api/translate", {
      method: "POST",
      headers,
      body: JSON.stringify({ text, direction, useLlm: ai.checked }),
      signal: active.signal,
    });
    let p;
    try {
      p = await r.json();
    } catch {
      throw Error("The translator did not reply. Try again.");
    }
    if (ticket !== serial) return;
    if (!r.ok)
      throw Error(
        r.status === 413
          ? "This passage is too long. Try a shorter section."
          : r.status === 429
            ? "Too many requests. Try again in a minute."
            : "The translator could not finish. Please try again.",
      );
    if (direction === "rc-to-en") {
      values = [p.llm?.used ? p.llm.translation || "" : "", p.low || ""];
      if (!values[0]) variant = 1;
    } else values = [p.high || "", p.low || ""];
    if (!values.some(Boolean))
      throw Error("No translation was returned. Please try again.");
    display();
    setStatus(
      p.llm?.used
        ? (p.analysis?.cached ? "From your translation memory." : "Translated with AI.")
        : p.llm?.requested
          ? fallback(p.llm.reason)
          : "Translated with the grammar.",
    );
  } catch (err) {
    if (ticket === serial && err.name !== "AbortError")
      setStatus(err.message || "Translation failed. Please try again.");
  } finally {
    if (ticket === serial) {
      busy(false);
      active = null;
    }
  }
}
run.onclick = translate;
$('a[href="#notes"]').onclick = () => { $("#notes").open = true; };
sync();
