import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const workspaceEnv = new URL("../../../.env.local", import.meta.url);
if (!process.env.CEREBRAS_API_KEY && existsSync(workspaceEnv)) {
  const { CEREBRAS_API_KEY } = parseEnv(readFileSync(workspaceEnv, "utf8"));
  if (CEREBRAS_API_KEY) process.env.CEREBRAS_API_KEY = CEREBRAS_API_KEY;
}

/** @type {import("next").NextConfig} */
const config = {
  agentRules: false,
  devIndicators: false,
  turbopack: { root: fileURLToPath(new URL("../../..", import.meta.url)) },
};

export default config;
