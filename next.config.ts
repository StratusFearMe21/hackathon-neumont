import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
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

export default nextConfig;
