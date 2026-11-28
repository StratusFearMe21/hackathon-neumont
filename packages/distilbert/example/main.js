import { DistilBert } from "distilbert";

const SAMPLE = "Graph neural networks improve molecular property prediction in drug discovery. " +
  "They learn from the structure of molecules to estimate properties such as solubility and toxicity.";
const PROGRAMMING_PHRASES = [
  "for loop", "for loops", "while loop", "while loops", "switch statement", "switch statements",
];

const form = document.querySelector("#extract-form");
const paragraph = document.querySelector("#paragraph");
const sample = document.querySelector("#sample");
const extract = document.querySelector("#extract");
const status = document.querySelector("#status");
const results = document.querySelector("#keyphrases");
const empty = document.querySelector("#empty");
const resultsSection = results.closest("section");

let model;

sample.addEventListener("click", () => {
  paragraph.value = SAMPLE;
  paragraph.focus();
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (extract.disabled) return;
  const text = paragraph.value.trim();
  if (!text) {
    status.textContent = "Enter a paragraph to extract keywords.";
    paragraph.focus();
    return;
  }

  extract.disabled = true;
  sample.disabled = true;
  paragraph.readOnly = true;
  resultsSection.setAttribute("aria-busy", "true");
  results.replaceChildren();
  results.hidden = true;
  empty.hidden = false;
  empty.textContent = "Finding keyphrases…";

  try {
    if (!model) {
      status.textContent = "Loading the DistilBERT model…";
      model = await DistilBert.load({ modelBaseUrl: "/model/", wasmBaseUrl: "/wasm/" });
    }

    status.textContent = "Extracting keywords…";
    // Let the browser paint the status before CPU inference starts.
    await new Promise((resolve) => setTimeout(resolve, 0));
    const phrases = await model.extractKeyphrases(text, { knownPhrases: PROGRAMMING_PHRASES });

    for (const phrase of phrases) {
      const item = document.createElement("li");
      item.textContent = phrase;
      results.append(item);
    }
    empty.textContent = "No keyphrases found in this paragraph.";
    empty.hidden = phrases.length > 0;
    results.hidden = phrases.length === 0;
    status.textContent = `${phrases.length} ${phrases.length === 1 ? "keyphrase" : "keyphrases"} found.`;
  } catch (error) {
    console.error(error);
    empty.textContent = "Extraction failed. Try again.";
    status.textContent = model
      ? "The model could not process this paragraph."
      : "Could not load the model. Check that the model export is available.";
  } finally {
    extract.disabled = false;
    sample.disabled = false;
    paragraph.readOnly = false;
    resultsSection.setAttribute("aria-busy", "false");
  }
});
