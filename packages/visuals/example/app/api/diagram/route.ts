import { generateDiagramData } from "visuals";

export async function POST(request: Request): Promise<Response> {
  const body: unknown = await request.json().catch(() => null);
  const keywords = body && typeof body === "object" && "keywords" in body ? body.keywords : null;
  if (
    !Array.isArray(keywords) ||
    keywords.some((keyword) => typeof keyword !== "string") ||
    !keywords.some((keyword) => keyword.trim())
  ) {
    return Response.json({ error: "Enter at least one keyword." }, { status: 400 });
  }

  const apiKey = process.env.CEREBRAS_API_KEY?.trim();
  if (!apiKey) {
    return Response.json({ error: "Set CEREBRAS_API_KEY on the server to generate a diagram." }, { status: 503 });
  }

  try {
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(30_000)]);
    const graph = await generateDiagramData(keywords, { apiKey, signal });
    return Response.json({ graph });
  } catch {
    return Response.json({ error: "Cerebras couldn’t generate a diagram. Try again." }, { status: 502 });
  }
}
