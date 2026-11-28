#!/usr/bin/env node

import { execFileSync, spawnSync } from "node:child_process";
import { constants } from "node:fs";
import { copyFile, cp, mkdir, mkdtemp, open, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const packageDir = fileURLToPath(new URL("../", import.meta.url));
const modelDir = join(packageDir, "litert-model");
const modelFilename = "keyphrase-extraction-distilbert-inspec.tflite";
const modelFiles = [modelFilename, "config.json", "tokenizer.json", "tokenizer_config.json"];

async function hasModelExport() {
  try {
    const files = await Promise.all(modelFiles.map((name) => stat(join(modelDir, name))));
    if (files.some((file) => !file.isFile() || file.size === 0)) return false;

    const model = await open(join(modelDir, modelFilename), "r");
    try {
      const identifier = Buffer.alloc(4);
      await model.read(identifier, 0, identifier.length, 4);
      return identifier.toString("ascii") === "TFL3";
    } finally {
      await model.close();
    }
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

async function exportModel() {
  const args = ["run", "--python", "3.12", "export_litert.py", "--output-dir", modelDir];
  const options = { cwd: packageDir, stdio: "inherit" };
  if (spawnSync("uv", ["--version"], { stdio: "ignore" }).error?.code !== "ENOENT") {
    execFileSync("uv", args, options);
    return;
  }

  const uvDir = await mkdtemp(join(tmpdir(), "distilbert-uv-"));
  try {
    const installer = execFileSync("curl", [
      "--fail", "--silent", "--show-error", "--location", "https://astral.sh/uv/0.13.9/install.sh",
    ]);
    execFileSync("sh", [], {
      input: installer,
      stdio: ["pipe", "inherit", "inherit"],
      env: { ...process.env, UV_UNMANAGED_INSTALL: uvDir },
    });
    execFileSync(join(uvDir, "uv"), args, options);
  } finally {
    await rm(uvDir, { recursive: true, force: true });
  }
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { check: { type: "boolean" }, "export-if-missing": { type: "boolean" } },
});

try {
  if (positionals.length > 1 || (values.check && positionals.length > 0)) {
    throw new Error("Usage: distilbert-assets [public-directory] [--export-if-missing]");
  }

  let hasExport = await hasModelExport();
  if (!hasExport && values["export-if-missing"]) {
    await exportModel();
    hasExport = await hasModelExport();
  }
  if (!hasExport) {
    throw new Error(`Model export missing or incomplete in ${modelDir}. Run uv run --python 3.12 export_litert.py from ${packageDir}.`);
  }

  if (!values.check) {
    const publicDir = resolve(positionals[0] ?? "public");
    const publicModelDir = join(publicDir, "keyphrases", "model");
    const publicWasmDir = join(publicDir, "keyphrases", "wasm");
    const wasmDir = fileURLToPath(new URL("../wasm/", import.meta.resolve("@litertjs/core")));
    await mkdir(publicModelDir, { recursive: true });
    await Promise.all([
      ...modelFiles.map((name) => copyFile(join(modelDir, name), join(publicModelDir, name), constants.COPYFILE_FICLONE)),
      cp(wasmDir, publicWasmDir, { recursive: true, mode: constants.COPYFILE_FICLONE }),
    ]);
    console.log(`Staged DistilBERT model and WASM assets in ${join(publicDir, "keyphrases")}.`);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
