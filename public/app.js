const state = {
  direction: "en-to-rc",
};

const sourceText = document.querySelector("#sourceText");
const lowOutput = document.querySelector("#lowOutput");
const highOutput = document.querySelector("#highOutput");
const analysis = document.querySelector("#analysis");
const status = document.querySelector("#status");
const sourceTitle = document.querySelector("#sourceTitle");
const lowTitle = document.querySelector("#lowTitle");
const highTitle = document.querySelector("#highTitle");
const analysisTitle = document.querySelector("#analysisTitle");
const notesPane = document.querySelector(".notes-pane");
const llmToggle = document.querySelector("#llmToggle");
const llmAccessRow = document.querySelector("#llmAccessRow");
const llmAccessCode = document.querySelector("#llmAccessCode");
let standalone = null;
fetch("/api/capabilities", { headers: { Accept: "application/json" } }).then(async response => {
  if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) return;
  const value = await response.json();
  if (typeof value.protectedModel !== "boolean") return;
  standalone = value;
  llmToggle.checked = standalone.publicModel === true;
  llmToggle.disabled = !standalone.protectedModel && !standalone.publicModel;
  if (!standalone.protectedModel) llmAccessRow.remove();
  llmToggle.dispatchEvent(new Event("change"));
}).catch(() => {});

const samples = {
  "en-to-rc": "The scholar wrote a book about the hidden city.",
  "rc-to-en": "ph'nglui mglw'nafh Cthulhu R'lyeh wgah'nagl fhtagn",
};

document.querySelectorAll(".segment").forEach((button) => {
  button.addEventListener("click", () => {
    state.direction = button.dataset.direction;
    document.querySelectorAll(".segment").forEach((item) => item.classList.toggle("is-active", item === button));
    sourceText.value = samples[state.direction];
    syncWorkspaceMode();
    clearOutputs();
    setStatus("Ready");
  });
});

document.querySelector("#sampleBtn").addEventListener("click", () => {
  sourceText.value = samples[state.direction];
  clearOutputs();
  setStatus("Sample loaded");
});

document.querySelector("#translateBtn").addEventListener("click", translate);
llmToggle.addEventListener("change", () => {
  llmAccessRow.hidden = !standalone?.protectedModel || !llmToggle.checked;
  if (!llmToggle.checked) llmAccessCode.value = "";
  document.querySelector("#translateBtn").textContent = llmToggle.checked ? "Translate with AI" : "Translate with rules";
  setStatus("Ready");
});

document.querySelectorAll(".copy").forEach((button) => {
  button.addEventListener("click", async () => {
    const target = document.querySelector(`#${button.dataset.copy}`);
    await navigator.clipboard.writeText(target.value);
    setStatus("Copied");
  });
});

async function translate() {
  const text = sourceText.value.trim();
  if (!text) {
    lowOutput.value = "";
    highOutput.value = "";
    analysis.textContent = "{}";
    return;
  }

  setStatus("Working");
  try {
    const headers = { "Content-Type": "application/json" };
    if (llmToggle.checked && standalone?.protectedModel) {
      if (!llmAccessCode.value.trim()) { setStatus("Enter the AI access code"); llmAccessCode.focus(); return; }
      headers["x-rc1-llm-gate"] = llmAccessCode.value.trim();
    }
    const response = await fetch("/api/translate", {
      method: "POST",
      headers,
      body: JSON.stringify({
        text,
        direction: state.direction,
        useLlm: llmToggle.checked,
      }),
    });
    const payload = await readJsonResponse(response);
    if (!response.ok) {
      throw new Error(payload.error || "Translation failed");
    }
    if (state.direction === "rc-to-en") {
      lowOutput.value = payload.low || "";
      highOutput.value = payload.llm?.translation || (llmToggle.checked ? "LLM translation unavailable." : "Enable AI translation for a natural English rendering.");
    } else {
      lowOutput.value = payload.low || "";
      highOutput.value = payload.high || "";
    }
    analysis.textContent = JSON.stringify({ ...(payload.analysis || {}), llm: payload.llm || null }, null, 2);
    if (payload.llm?.reason === "llm_rate_limited") { setStatus("AI request limit reached; rule-based result shown"); return; }
    if (payload.llm?.reason === "llm_gate_required") { setStatus("Invalid AI access code; rule-based result shown"); return; }
    setStatus(payload.llm?.used ? "AI translation" : payload.llm?.requested ? "Rule-based result (AI unavailable)" : state.direction === "rc-to-en" ? "Glossed" : "Rule-based result");
  } catch (error) {
    setStatus("Error");
    analysis.textContent = JSON.stringify({ error: error.message }, null, 2);
  }
}

function clearOutputs() {
  lowOutput.value = "";
  highOutput.value = "";
  analysis.textContent = "{}";
}

async function readJsonResponse(response) {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return {
      error: response.ok
        ? "Server returned a non-JSON response."
        : `Server returned ${response.status} ${response.statusText || "error"} with non-JSON body.`
    };
  }
}

function syncWorkspaceMode() {
  const reverse = state.direction === "rc-to-en";
  sourceTitle.textContent = reverse ? "R’lyehian" : "English";
  lowTitle.textContent = reverse ? "Literal Gloss" : "Low Register";
  highTitle.textContent = reverse ? "LLM Translation" : "High Register";
  analysisTitle.textContent = "Analysis";
  notesPane.hidden = false;
}

function setStatus(text) {
  status.textContent = text;
}

syncWorkspaceMode();
clearOutputs();
