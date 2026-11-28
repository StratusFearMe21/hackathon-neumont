import type { ReactElement } from "react";
import { ConceptDiagram, type ConceptDiagramProps } from "./diagram.js";
import { generateDiagramData, type GenerateDiagramOptions } from "./generate.js";

export { generateDiagramData, type GenerateDiagramOptions } from "./generate.js";
export type { DiagramGraph, TeachingVisual } from "./graph.js";

/** Generate a teaching diagram and return a React element ready to render. */
export async function generateDiagram(
  keywords: readonly string[],
  options?: GenerateDiagramOptions & Pick<ConceptDiagramProps, "height" | "licenseKey">,
): Promise<ReactElement> {
  const graph = await generateDiagramData(keywords, options);
  return <ConceptDiagram graph={graph} height={options?.height} licenseKey={options?.licenseKey} />;
}
