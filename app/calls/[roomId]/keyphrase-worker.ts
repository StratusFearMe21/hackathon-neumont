import { DistilBert, KNOWN_PHRASES } from "distilbert";

export type KeyphraseRequest = { id: number; transcripts: string[] };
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

let latestExtractionId: number;

async function extract({ id, transcripts }: KeyphraseRequest): Promise<KeyphraseResult | undefined> {
  const extractor = await model;
  if (!extractor) return;

  try {
    const phrases = new Set<string>();
    for (const transcript of transcripts) {
      const words = transcript.split(/\s+/);

      // Process each speaker's snapshot in fixed WordPiece windows, most recent first.
      for (let end = words.length; end > 0;) {
        if (id !== latestExtractionId) return;
        let start = Math.max(0, end - extractor.sequenceLength);
        let upper = end - 1;
        while (start < upper) {
          const midpoint = Math.floor((start + upper) / 2);
          const input = extractor.tokenize(words.slice(midpoint, end).join(" "));
          if (input.attentionMask.at(-1) === 0) upper = midpoint;
          else start = midpoint + 1;
        }

        const results = await extractor.extractKeyphrases(words.slice(start, end).join(" "), {
          knownPhrases: KNOWN_PHRASES,
        });
        for (const phrase of results) phrases.add(phrase);
        end = start;
      }
    }
    return { id, phrases: [...phrases] };
  } catch (error) {
    console.warn("Could not extract call keyphrases.", error);
    return { id, error: true };
  }
}

self.addEventListener("message", ({ data }: MessageEvent<KeyphraseRequest>) => {
  latestExtractionId = data.id;
  void extract(data).then((result) => {
    if (result && data.id === latestExtractionId) self.postMessage(result);
  });
});
