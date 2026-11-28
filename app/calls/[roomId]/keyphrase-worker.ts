import { DistilBert, KNOWN_PHRASES } from "distilbert";

export type KeyphraseRequest = { id: number; transcript: string };
export type KeyphraseResult = { id: number; phrases: string[] } | { id?: number; error: true };

const wasmBaseUrl = new URL("/keyphrases/wasm/", self.location.origin);
const worker = self as typeof self & { Module?: { locateFile: (filename: string) => string } };

async function loadModel() {
  // Emscripten resolves relative paths from the worker entry script by default.
  worker.Module = { locateFile: (filename) => new URL(filename, wasmBaseUrl).href };
  return DistilBert.load({
    modelBaseUrl: new URL(
      process.env.NEXT_PUBLIC_DISTILBERT_MODEL_URL ?? "/keyphrases/model/",
      self.location.origin,
    ),
    wasmBaseUrl,
  });
}

const model = loadModel().catch((error) => {
  console.warn("Could not initialize the call keyphrase model.", error);
  self.postMessage({ error: true } satisfies KeyphraseResult);
});

async function extract({ id, transcript }: KeyphraseRequest): Promise<KeyphraseResult | undefined> {
  const extractor = await model;
  if (!extractor) return;

  try {
    const words = transcript.trim().split(/\s+/).slice(-extractor.sequenceLength);

    // Keep the most recent words within the model's fixed WordPiece window.
    let start = 0;
    let end = words.length - 1;
    while (start < end) {
      const midpoint = Math.floor((start + end) / 2);
      const input = extractor.tokenize(words.slice(midpoint).join(" "));
      if (input.attentionMask.at(-1) === 0) end = midpoint;
      else start = midpoint + 1;
    }

    const phrases = await extractor.extractKeyphrases(words.slice(start).join(" "), {
      knownPhrases: KNOWN_PHRASES,
    });
    return { id, phrases };
  } catch (error) {
    console.warn("Could not extract call keyphrases.", error);
    return { id, error: true };
  }
}

self.addEventListener("message", ({ data }: MessageEvent<KeyphraseRequest>) => {
  void extract(data).then((result) => {
    if (result) self.postMessage(result);
  });
});
