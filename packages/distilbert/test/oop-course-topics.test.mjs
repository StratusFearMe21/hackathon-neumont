import assert from "node:assert/strict";
import test from "node:test";
import { Tokenizer } from "@huggingface/tokenizers";
import { DistilBert, KNOWN_PHRASES, OOP_COURSE_TOPICS } from "distilbert";

const questions = [
  ["I still don't get the review material.", "Review"],
  ["Could someone explain compilation to me?", "Compilers"],
  ["I'm lost on how an interpreter works.", "Interpreters"],
  ["Can we go over hybrid execution again?", "Hybrid"],
  ["I have no idea how to use the CLI.", "Command Line"],
  ["I don't understand why you say don't repeat yourself.", "DRY and KISS"],
  ["I'm confused about how to use an ArrayList.", "ArrayLists"],
  ["Why do we need a package declaration?", "Java Packages"],
  ["I don't get the Model-View-Controller pattern.", "Model View Controller (MVC) design pattern"],
  ["Could you walk me through how `extends` works?", "Simple Inheritance"],
  ["I'm confused about whether constructors are inherited.", "Constructor Inheritance"],
  ["Can you explain overriding a constructor?", "Constructor Overriding"],
  ["I don't get why we use @Override.", "Method Overriding"],
  ["How does the protected access modifier work?", "Protected Visibility"],
  ["I don't know how to read a class diagram.", "Unified Modeling Language (UML)"],
  ["I'm confused about generalization and specialization in UML.", "UML Generalization/Specialization"],
  ["I don't get the difference between static and nonstatic.", "Static vs Non-Static"],
  ["Can you walk me through runtime polymorphism?", "Polymorphism"],
  ["I'm confused about what an abstract base class is.", "Abstract Classes"],
  ["I don't understand what a concrete class is.", "Concrete Classes"],
  ["I don't understand how polymorphic array lists work.", "Polymorphic ArrayLists"],
  ["What does the `implements` keyword mean?", "Interfaces"],
  ["How does polymorphism work with interfaces?", "Interface Polymorphism"],
  ["I'm having trouble understanding 2D arrays.", "Multi-Dimensional Arrays"],
  ["I'm confused about the difference between stack and heap.", "Program Data - Stack vs Heap"],
  ["Could you explain primitive vs reference types?", "Value Types and Reference Types"],
  ["What should I study for the final examination?", "Final Exam"],
  ["I'm not sure how to plan the final project presentation.", "Final Project"],
];

// A small WordPiece vocabulary lets this test exercise the package without the model download.
const words = new Set(["[PAD]", "[UNK]", "[CLS]", "[SEP]", "##like"]);
const examples = [
  ...questions.map(([question]) => question),
  ...OOP_COURSE_TOPICS.flatMap(({ label, aliases }) => [label, ...aliases]),
  "I don't understand", "mvc and 2d arrays", "for loops", "this is not covered", "MVClike",
  "abstract and concrete classes", "MVC works",
];
for (const text of examples) {
  for (const token of text.toLowerCase().match(/[a-z0-9]+|[^a-z0-9\s]/g)) {
    if (token !== "mvclike") words.add(token);
  }
}
const tokenizer = new Tokenizer({
  added_tokens: [],
  normalizer: { type: "BertNormalizer", clean_text: true, lowercase: true, handle_chinese_chars: true },
  pre_tokenizer: { type: "BertPreTokenizer" },
  post_processor: null,
  decoder: { type: "WordPiece", prefix: "##", cleanup: true },
  model: {
    type: "WordPiece",
    vocab: Object.fromEntries([...words].map((word, id) => [word, id])),
    unk_token: "[UNK]",
    continuing_subword_prefix: "##",
    max_input_chars_per_word: 100,
  },
}, {});

const sequenceLength = 64;
const vocabulary = { knownPhrases: KNOWN_PHRASES };

function createModel(labels = {}) {
  const model = new DistilBert({
    getInputDetails: () => ["input_ids", "attention_mask"].map((name) => ({
      name, dtype: "int32", shape: [1, sequenceLength],
    })),
    getOutputDetails: () => [{ name: "logits", dtype: "float32", shape: [1, sequenceLength, 3] }],
  }, tokenizer, ["B-KEY", "I-KEY", "O"]);
  model.predict = async () => Float32Array.from({ length: sequenceLength * 3 }, (_, i) =>
    (labels[Math.floor(i / 3)] ?? 2) === i % 3 ? 1 : 0,
  );
  return model;
}

test("recognizes the name and a student phrasing for every syllabus topic", async () => {
  const model = createModel();
  assert.deepEqual(new Set(questions.map(([, label]) => label)), new Set(OOP_COURSE_TOPICS.map(({ label }) => label)));
  for (const [question, label] of questions) {
    assert.deepEqual(await model.extractKeyphrases(question, vocabulary), [label], question);
    assert.deepEqual(await model.extractKeyphrases(`I don't understand ${label}.`, vocabulary), [label], label);
  }
});

test("returns distinct syllabus topics in order and chooses the specific match", async () => {
  const model = createModel();
  assert.deepEqual(
    await model.extractKeyphrases("mvc and 2d arrays and MVC", vocabulary),
    ["Model View Controller (MVC) design pattern", "Multi-Dimensional Arrays"],
  );
  assert.deepEqual(await model.extractKeyphrases("abstract and concrete classes", vocabulary), ["Abstract Classes", "Concrete Classes"]);
  assert.deepEqual(await model.extractKeyphrases("MVClike", vocabulary), []);
  assert.deepEqual(await model.extractKeyphrases("this is not covered", vocabulary), []);
});

test("uses the canonical label when model predictions overlap an alias", async () => {
  const model = createModel();
  const modelWithPredictions = createModel({ 1: 0, 2: 1 });
  assert.deepEqual(
    await modelWithPredictions.extractKeyphrases("MVC works", vocabulary),
    ["Model View Controller (MVC) design pattern"],
  );
  assert.deepEqual(await model.extractKeyphrases("for loops", { knownPhrases: ["for loops"] }), ["for loops"]);
  assert.deepEqual(await model.extractKeyphrases("for loops", vocabulary), ["for loops"]);
  assert.deepEqual(await model.extractKeyphrases("MVC works"), []);
});
