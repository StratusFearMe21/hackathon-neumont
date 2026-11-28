import { openAsBlob } from "node:fs";
import { join } from "node:path";

const modelFiles = new Set([
  "config.json",
  "tokenizer.json",
  "tokenizer_config.json",
  "keyphrase-extraction-distilbert-inspec.tflite",
]);
const wasmFile = /^litert_wasm(?:_compat|_jspi|_threaded)?_internal\.(?:js|wasm)$/;

export async function GET(_request: Request, { params }: RouteContext<"/keyphrases/[kind]/[asset]">) {
  const { kind, asset } = await params;
  let filename: string;
  let type: string;
  if (kind === "model" && modelFiles.has(asset)) {
    filename = join(/* turbopackIgnore: true */ process.cwd(), "packages/distilbert/litert-model", asset);
    type = asset.endsWith(".json") ? "application/json" : "application/octet-stream";
  } else if (kind === "wasm" && wasmFile.test(asset)) {
    filename = join(process.cwd(), "packages/distilbert/node_modules/@litertjs/core/wasm", asset);
    type = asset.endsWith(".js") ? "text/javascript" : "application/wasm";
  } else {
    return new Response(null, { status: 404 });
  }

  try {
    const file = await openAsBlob(filename, { type });
    return new Response(file, {
      headers: {
        "Cache-Control": "public, max-age=3600",
        "Content-Length": String(file.size),
      },
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return new Response(null, { status: 404 });
  }
}
