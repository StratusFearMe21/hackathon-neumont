"use client";

import { useCallback, type CSSProperties, type ReactElement } from "react";
import { Tldraw, type Editor } from "tldraw";
import type { DiagramGraph } from "./graph.js";
import { drawDiagram } from "./whiteboard.js";

export type { DiagramGraph, TeachingVisual } from "./graph.js";
export { drawDiagram, type DrawDiagramOptions } from "./whiteboard.js";

export interface ConceptDiagramProps {
  graph: DiagramGraph;
  height?: CSSProperties["height"];
  licenseKey?: string;
}

/** Render a preview on a local tldraw canvas. */
export function ConceptDiagram({ graph, height = 480, licenseKey }: ConceptDiagramProps): ReactElement {
  const mountPreview = useCallback((editor: Editor) => {
    if (editor.getCurrentPageShapeIds().size > 0) return;
    const id = drawDiagram(editor, graph);
    const bounds = editor.getShapePageBounds(id);
    if (bounds) editor.zoomToBounds(bounds, { targetZoom: 1, inset: 24 });
    editor.updateInstanceState({ isReadonly: true });
    editor.setCurrentTool("hand");
  }, [graph]);

  return (
    <figure className="visuals-canvas" aria-label={graph.title} style={{ height }}>
      <Tldraw key={JSON.stringify(graph)} autoFocus={false} hideUi onMount={mountPreview} licenseKey={licenseKey} />
    </figure>
  );
}
