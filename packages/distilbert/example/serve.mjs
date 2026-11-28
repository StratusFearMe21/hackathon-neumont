import { createReadStream } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, extname, join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

const example = dirname(fileURLToPath(import.meta.url));
const core = fileURLToPath(import.meta.resolve("@litertjs/core"));
const wasmDir = resolve(dirname(core), "../wasm");
const modelDir = resolve(process.env.DISTILBERT_MODEL_DIR ?? join(example, "../litert-model"));
const modelFiles = [
  "keyphrase-extraction-distilbert-inspec.tflite",
  "config.json",
  "tokenizer.json",
  "tokenizer_config.json",
];

const routes = new Map([
  ["/", join(example, "index.html")],
  ["/main.js", join(example, "main.js")],
  ["/styles.css", join(example, "styles.css")],
  ["/modules/distilbert.js", join(example, "../dist/index.js")],
  ["/modules/oop-course-topics.js", join(example, "../dist/oop-course-topics.js")],
  ["/modules/litert.js", core],
  ["/modules/wasm-utils.js", createRequire(core).resolve("@litertjs/wasm-utils")],
  ["/modules/tokenizers.mjs", fileURLToPath(import.meta.resolve("@huggingface/tokenizers"))],
  ...modelFiles.map((name) => [`/model/${name}`, join(modelDir, name)]),
  ...(await readdir(wasmDir)).map((name) => [`/wasm/${name}`, join(wasmDir, name)]),
]);

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".wasm": "application/wasm",
};

const host = "127.0.0.1";
const port = Number(process.env.PORT ?? 4173);
const server = createServer(async (request, response) => {
  const file = routes.get(request.url?.split("?", 1)[0]);
  if (!file) {
    response.writeHead(404).end();
    return;
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }

  try {
    const { size } = await stat(file);
    response.writeHead(200, {
      "Content-Type": contentTypes[extname(file)] ?? "application/octet-stream",
      "Content-Length": size,
    });
    if (request.method === "HEAD") response.end();
    else await pipeline(createReadStream(file), response);
  } catch (error) {
    if (!response.headersSent) response.writeHead(error.code === "ENOENT" ? 404 : 500).end();
    else response.destroy();
  }
});

server.listen(port, host, () => {
  console.log(`Keyword extraction example at http://${host}:${server.address().port}/`);
});
