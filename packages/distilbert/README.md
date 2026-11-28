# DistilBERT keyphrase extraction

Run the Inspec DistilBERT model in the browser with LiteRT.js. [Hugging Face model card](https://huggingface.co/ml6team/keyphrase-extraction-distilbert-inspec)

## Local example

Install the workspace dependencies with `pnpm install`. From `packages/distilbert`, export the model and start the example.

```bash
uv run --python 3.12 export_litert.py
pnpm example
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173), paste a paragraph or try the sample, and select **Extract keywords**. The first extraction loads the model from disk. The demo recognizes the OOP course topics and common programming terms such as `for loops`. Set `DISTILBERT_MODEL_DIR` if your export is in a different directory.

## Include the model in a Vercel build

The package archive includes the exported `.tflite` model, `config.json`, `tokenizer.json`, and `tokenizer_config.json`. To create the archive, run these commands from `packages/distilbert`.

```bash
uv run --python 3.12 export_litert.py
pnpm pack
```

In a Next.js app that installs the packed dependency, stage the assets before `next build`. For example, set the app's `build` script to `distilbert-assets && next build`. This copies the model and tokenizer to `public/keyphrases/model/` and the installed LiteRT.js runtime assets to `public/keyphrases/wasm/`. Vercel serves these files as static assets. The browser fetches the roughly 266 MB model when `DistilBert.load()` runs.

For a `workspace:*` dependency, run `node packages/distilbert/scripts/stage-assets.mjs --export-if-missing` from the app root before building. The flag uses the Python exporter if the workspace has no model export. Allow access to the Python dependencies and the Hugging Face checkpoint during that build.

## Inference

Call `DistilBert.load` from browser code, such as an event handler or effect in a Next.js Client Component. Reuse the instance for multiple inputs. WASM is the default accelerator.

```ts
import { DistilBert } from "distilbert";

const model = await DistilBert.load();

try {
  const text = "Graph neural networks improve molecular property prediction.";
  const phrases = await model.extractKeyphrases(text);

  const input = model.tokenize(text);
  const logits = await model.predict(input);
  console.log(phrases, logits, model.labels);
} finally {
  await model.dispose();
}
```

Pass `modelBaseUrl` or `wasmBaseUrl` to use a different asset directory.

`extractKeyphrases` returns unique phrases in order of first occurrence, using the tokenizer's normalized text. `tokenize` pads or truncates to the exported model's fixed `sequenceLength`, including `[CLS]` and `[SEP]`. `predict` accepts two `Int32Array` inputs of that length and returns flat float32 logits in token-major order. The logit for a token and class is at `tokenIndex * model.labels.length + classIndex`.

Use `knownPhrases` to include domain terms the model may miss. It matches whole words in the same token window used for inference and keeps a longer phrase when it covers the same occurrence.

```ts
const phrases = await model.extractKeyphrases(text, {
  knownPhrases: ["for loop", "for loops", "while loop", "while loops"],
});
```

Pass `KNOWN_PHRASES` to use the demo's complete fallback vocabulary, including the syllabus and terms such as `for loops`. An entry with a `label` and `aliases` returns its syllabus name for a matching alias. For example, “I don't understand MVC or 2D arrays” returns `Model View Controller (MVC) design pattern` and `Multi-Dimensional Arrays`. The syllabus vocabulary is also exported as `OOP_COURSE_TOPICS`.

```ts
import { KNOWN_PHRASES } from "distilbert";

const phrases = await model.extractKeyphrases(studentQuestion, {
  knownPhrases: KNOWN_PHRASES,
});
```
