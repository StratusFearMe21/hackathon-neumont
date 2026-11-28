import { Tokenizer } from "@huggingface/tokenizers";
import {
  getGlobalLiteRtPromise,
  loadLiteRt,
  Tensor,
  type Accelerator,
  type CompiledModel,
} from "@litertjs/core";

const MODEL_FILENAME = "keyphrase-extraction-distilbert-inspec.tflite";

export { KNOWN_PHRASES, OOP_COURSE_TOPICS } from "./oop-course-topics.js";

export interface DistilBertOptions {
  /** Directory containing the model and JSON files. Defaults to /keyphrases/model/. */
  modelBaseUrl?: string | URL;
  /** Directory containing the LiteRT.js WASM assets. Defaults to /keyphrases/wasm/. */
  wasmBaseUrl?: string | URL;
  /** Defaults to the WASM CPU backend. */
  accelerator?: Accelerator;
}

export interface DistilBertInput {
  inputIds: Int32Array;
  attentionMask: Int32Array;
}

export interface KeyphraseExtractionOptions {
  /** Include these terms when they occur as whole words in the input. */
  knownPhrases?: readonly (string | KeyphraseVocabularyEntry)[];
}

export interface KeyphraseVocabularyEntry {
  /** Topic name returned when the name itself or any of its aliases matches. */
  label: string;
  aliases?: readonly string[];
}

export type KeyphraseLabel = "B-KEY" | "I-KEY" | "O";

type TokenSpan = { start: number; end: number; label?: string };

function byLocation(left: TokenSpan, right: TokenSpan): number {
  return left.start - right.start || right.end - left.end;
}

function selectNamedSpans(matches: TokenSpan[]): TokenSpan[] {
  const selected: TokenSpan[] = [];
  for (const span of matches.filter(({ label }) => label !== undefined).sort(byLocation)) {
    const previous = selected.at(-1);
    // An explicit shared alias can name two topics, such as abstract and concrete classes.
    if (
      previous && span.start < previous.end &&
      (span.start !== previous.start || span.end !== previous.end)
    ) continue;
    selected.push(span);
  }
  return selected;
}

function directoryUrl(path: string | URL): URL {
  const url = new URL(path, globalThis.location?.href);
  if (!url.pathname.endsWith("/")) url.pathname += "/";
  return url;
}

async function fetchJson(url: URL): Promise<Record<string, unknown>> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load ${url.href} (HTTP ${response.status}).`);

  const value: unknown = await response.json();
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`Expected a JSON object at ${url.href}.`);
  }
  return value as Record<string, unknown>;
}

function readLabels(config: Record<string, unknown>): readonly KeyphraseLabel[] {
  const { id2label } = config;
  if (typeof id2label === "object" && id2label !== null) {
    const mapping = id2label as Record<string, unknown>;
    const labels = [mapping[0], mapping[1], mapping[2]];
    if (
      labels.every((label) => label === "B-KEY" || label === "I-KEY" || label === "O") &&
      new Set(labels).size === 3
    ) {
      return Object.freeze(labels);
    }
  }
  throw new Error("Expected B-KEY, I-KEY and O in the exported config.json's id2label map.");
}

function getSequenceLength(model: CompiledModel, labelCount: number): number {
  const inputs = model.getInputDetails();
  const ids = inputs.find(({ name }) => name === "input_ids");
  const mask = inputs.find(({ name }) => name === "attention_mask");
  const length = ids?.shape[1];
  if (
    inputs.length !== 2 || length === undefined || length < 2 || length > 512 ||
    ids?.dtype !== "int32" || ids.shape.length !== 2 || ids.shape[0] !== 1 ||
    mask?.dtype !== "int32" || mask.shape.length !== 2 || mask.shape[0] !== 1 ||
    mask.shape[1] !== length
  ) {
    throw new Error("Expected int32 input_ids and attention_mask with shape [1, sequenceLength].");
  }

  const outputs = model.getOutputDetails();
  const [logits] = outputs;
  if (
    outputs.length !== 1 || logits.name !== "logits" || logits.dtype !== "float32" ||
    logits.shape.length !== 3 || logits.shape[0] !== 1 || logits.shape[1] !== length ||
    logits.shape[2] !== labelCount
  ) {
    throw new Error("Expected float32 logits with shape [1, sequenceLength, 3].");
  }
  return length;
}

export class DistilBert {
  readonly sequenceLength: number;
  private readonly clsId: number;
  private readonly sepId: number;
  private readonly padId: number;
  private pending = Promise.resolve();
  private disposal?: Promise<void>;

  private constructor(
    private readonly model: CompiledModel,
    private readonly tokenizer: Tokenizer,
    readonly labels: readonly KeyphraseLabel[],
  ) {
    this.sequenceLength = getSequenceLength(model, labels.length);
    const clsId = tokenizer.token_to_id("[CLS]");
    const sepId = tokenizer.token_to_id("[SEP]");
    const padId = tokenizer.token_to_id("[PAD]");
    if (clsId === undefined || sepId === undefined || padId === undefined) {
      throw new Error("Expected [CLS], [SEP] and [PAD] in the exported tokenizer.");
    }
    this.clsId = clsId;
    this.sepId = sepId;
    this.padId = padId;
  }

  static async load({
    modelBaseUrl = "/keyphrases/model/",
    wasmBaseUrl = "/keyphrases/wasm/",
    accelerator = "wasm",
  }: DistilBertOptions = {}): Promise<DistilBert> {
    const base = directoryUrl(modelBaseUrl);
    const [tokenizerJson, tokenizerConfig, modelConfig] = await Promise.all([
      fetchJson(new URL("tokenizer.json", base)),
      fetchJson(new URL("tokenizer_config.json", base)),
      fetchJson(new URL("config.json", base)),
    ]);
    const tokenizer = new Tokenizer(tokenizerJson, tokenizerConfig);
    const labels = readLabels(modelConfig);
    const runtime = await (getGlobalLiteRtPromise() ?? loadLiteRt(directoryUrl(wasmBaseUrl).href));
    const model = await runtime.loadAndCompile(new URL(MODEL_FILENAME, base), { accelerator });
    try {
      return new DistilBert(model, tokenizer, labels);
    } catch (error) {
      model.delete();
      throw error;
    }
  }

  /** Encodes one input, reserving two positions for [CLS] and [SEP]. */
  tokenize(text: string): DistilBertInput {
    const { ids } = this.tokenizer.encode(text, { add_special_tokens: false });
    return this.prepareInput(ids);
  }

  private prepareInput(ids: number[]): DistilBertInput {
    const tokens = ids.slice(0, this.sequenceLength - 2);
    const inputIds = new Int32Array(this.sequenceLength).fill(this.padId);
    inputIds[0] = this.clsId;
    inputIds.set(tokens, 1);
    inputIds[tokens.length + 1] = this.sepId;

    const attentionMask = new Int32Array(this.sequenceLength).fill(1, 0, tokens.length + 2);
    return { inputIds, attentionMask };
  }

  /** Returns flat logits in token-major order. Use `labels` for class order. */
  async predict({ inputIds, attentionMask }: DistilBertInput): Promise<Float32Array> {
    if (this.disposal) throw new Error("The DistilBERT model has been disposed.");
    if (inputIds.length !== this.sequenceLength || attentionMask.length !== this.sequenceLength) {
      throw new RangeError(`Both inputs must contain ${this.sequenceLength} values.`);
    }

    const ids = inputIds.slice();
    const mask = attentionMask.slice();
    const prediction = this.pending.then(async () => {
      const shape = [1, this.sequenceLength];
      const environment = this.model.options.environment;
      const tensors: Tensor[] = [];
      try {
        const idsTensor = new Tensor(ids, shape, environment);
        tensors.push(idsTensor);
        const maskTensor = new Tensor(mask, shape, environment);
        tensors.push(maskTensor);
        const { logits } = await this.model.run({ input_ids: idsTensor, attention_mask: maskTensor });
        tensors.push(logits);
        const values = await logits.data();
        if (!(values instanceof Float32Array)) throw new Error("Expected float32 logits.");
        return values;
      } finally {
        for (const tensor of tensors) tensor.delete();
      }
    });
    this.pending = prediction.then(() => undefined, () => undefined);
    return prediction;
  }

  /** Returns unique keyphrases in order of first occurrence. */
  async extractKeyphrases(
    text: string,
    { knownPhrases = [] }: KeyphraseExtractionOptions = {},
  ): Promise<string[]> {
    if (this.disposal) throw new Error("The DistilBERT model has been disposed.");
    const { ids, tokens } = this.tokenizer.encode(text, { add_special_tokens: false });
    const end = Math.min(ids.length, this.sequenceLength - 2);
    if (end === 0) return [];

    const logits = await this.predict(this.prepareInput(ids));
    const matches = this.matchKnownPhrases(tokens, end, knownPhrases);
    const namedSpans = selectNamedSpans(matches);
    const spans = matches.filter(({ label }) => label === undefined);
    let phraseStart: number | undefined;

    for (let index = 0; index < end; index++) {
      // The model card classifies each word using its first WordPiece.
      if (tokens[index].startsWith("##")) continue;
      const offset = (index + 1) * this.labels.length; // Skip [CLS].
      let best = 0;
      for (let label = 1; label < this.labels.length; label++) {
        if (logits[offset + label] > logits[offset + best]) best = label;
      }
      const label = this.labels[best];
      if (label !== "I-KEY" && phraseStart !== undefined) {
        spans.push({ start: phraseStart, end: index });
        phraseStart = undefined;
      }
      if (label !== "O") phraseStart ??= index;
    }
    if (phraseStart !== undefined) spans.push({ start: phraseStart, end });

    const ordered = namedSpans.concat(spans.filter((span) =>
      !namedSpans.some((named) => span.start < named.end && named.start < span.end),
    )).sort(byLocation);

    const phrases = new Set<string>();
    let coveredEnd = 0;
    for (const span of ordered) {
      // A longer keyphrase already includes this occurrence.
      if (span.label === undefined && span.end <= coveredEnd) continue;
      const phrase = span.label ?? this.tokenizer.decode(ids.slice(span.start, span.end)).trim();
      if (!phrase) continue;
      phrases.add(phrase);
      coveredEnd = span.end;
    }
    return [...phrases];
  }

  private matchKnownPhrases(
    tokens: string[],
    limit: number,
    knownPhrases: readonly (string | KeyphraseVocabularyEntry)[],
  ): TokenSpan[] {
    const matches: TokenSpan[] = [];
    for (const knownPhrase of knownPhrases) {
      const label = typeof knownPhrase === "string" ? undefined : knownPhrase.label;
      const variants = typeof knownPhrase === "string"
        ? [knownPhrase]
        : [knownPhrase.label, ...(knownPhrase.aliases ?? [])];

      for (const variant of variants) {
        const phrase = this.tokenizer.encode(variant, { add_special_tokens: false }).tokens;
        if (phrase.length === 0 || phrase.includes("[UNK]")) continue;

        for (let start = 0; start + phrase.length <= limit; start++) {
          const end = start + phrase.length;
          if (tokens[start].startsWith("##") || tokens[end]?.startsWith("##")) continue;
          if (phrase.every((token, offset) => token === tokens[start + offset])) {
            matches.push({ start, end, label });
          }
        }
      }
    }
    return matches;
  }

  /** Waits for pending predictions and releases this model's runtime resources. */
  dispose(): Promise<void> {
    return this.disposal ??= this.pending.then(() => this.model.delete());
  }
}
