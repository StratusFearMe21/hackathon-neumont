import { openAsBlob } from "node:fs";
import { join } from "node:path";

// Serve the package's modules together so its workers can resolve their sibling files.
const directory = "node_modules/@moonshine-ai/moonshine-wasm/dist";

export async function GET(_request: Request, { params }: RouteContext<"/moonshine/[asset]">) {
  const { asset } = await params;
  const isWasm = asset === "moonshine.wasm";
  if (!isWasm && asset !== "moonshine.mjs" && !/^[a-z-]+\.js$/.test(asset)) {
    return new Response(null, { status: 404 });
  }

  try {
    const file = await openAsBlob(join(process.cwd(), directory, asset), {
      type: isWasm ? "application/wasm" : "text/javascript",
    });
    return new Response(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return new Response(null, { status: 404 });
  }
}
