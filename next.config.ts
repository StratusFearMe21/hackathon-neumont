import { execFileSync } from "node:child_process";
import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  // Keep the worker bootstrap on the chunk path that carries its required COEP header.
  supportsImmutableAssets: false,
  cacheComponents: true,
  partialPrefetching: true,
  headers() {
    return [
      {
        source: "/calls/:roomId",
        headers: [
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
        ],
      },
      {
        source: "/moonshine/:asset",
        headers: [{ key: "Cross-Origin-Embedder-Policy", value: "require-corp" }],
      },
      {
        // Next emits the keyphrase worker bootstrap alongside its JavaScript chunks.
        source: "/_next/static/chunks/:asset*",
        headers: [{ key: "Cross-Origin-Embedder-Policy", value: "require-corp" }],
      },
    ];
  },
  outputFileTracingIncludes: {
    "/moonshine/*": ["./node_modules/@moonshine-ai/moonshine-wasm/dist/*"],
    "/keyphrases/**/*": ["./packages/distilbert/node_modules/@litertjs/core/wasm/*"],
  },
  outputFileTracingExcludes: {
    "/keyphrases/**/*": ["./packages/distilbert/litert-model/**"],
  },
};

export default function config(phase: string): NextConfig {
  if (phase === PHASE_PRODUCTION_BUILD && !process.env.NEXT_PUBLIC_DISTILBERT_MODEL_URL) {
    execFileSync(process.execPath, [
      "packages/distilbert/scripts/stage-assets.mjs",
      "--export-if-missing",
    ], { stdio: "inherit" });
  }
  return nextConfig;
}
