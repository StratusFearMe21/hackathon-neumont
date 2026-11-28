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
    ];
  },
  outputFileTracingIncludes: {
    "/moonshine/*": ["./node_modules/@moonshine-ai/moonshine-wasm/dist/*"],
  },
};

export default nextConfig;
