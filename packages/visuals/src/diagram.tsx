"use client";

import { Background, Controls, MarkerType, Position, ReactFlow, type Edge, type Node, type NodeTypes } from "@xyflow/react";
import { useMemo, type CSSProperties, type ReactElement } from "react";
import type { DiagramGraph } from "./graph.js";
import { TeachingAidPanel, type TeachingAidNode } from "./teaching-aid.js";

export type { DiagramGraph, TeachingVisual } from "./graph.js";

export interface ConceptDiagramProps {
  graph: DiagramGraph;
  height?: CSSProperties["height"];
}

const NODE_WIDTH = 220;
const COLUMN_GAP = 60;
const ROW_SPACING = 205;
const nodeTypes = { teachingAid: TeachingAidPanel } satisfies NodeTypes;

function layoutNodes(concepts: DiagramGraph["nodes"]): Node[] {
  const levels = new Map<number, DiagramGraph["nodes"]>();
  for (const concept of concepts) {
    const row = levels.get(concept.level) ?? [];
    row.push(concept);
    levels.set(concept.level, row);
  }

  return [...levels.entries()].sort(([a], [b]) => a - b).flatMap(([, row], rowIndex) => (
    row.map((concept, columnIndex) => ({
      id: concept.id,
      position: {
        x: (columnIndex - (row.length - 1) / 2) * (NODE_WIDTH + COLUMN_GAP) - NODE_WIDTH / 2,
        y: rowIndex * ROW_SPACING,
      },
      sourcePosition: Position.Bottom,
      targetPosition: Position.Top,
      ariaLabel: `${concept.label}. ${concept.description}`,
      data: {
        label: <>
          <strong>{concept.label}</strong>
          <div style={{ marginTop: 4 }}>{concept.description}</div>
        </>,
      },
      style: {
        width: NODE_WIDTH,
        boxSizing: "border-box",
        padding: "12px 14px",
        textAlign: "left",
        lineHeight: 1.4,
        fontSize: 14,
        overflowWrap: "anywhere",
      },
    }))
  ));
}

/** Render a teaching visual with pan and zoom. Import `visuals/style.css` in the host app. */
export function ConceptDiagram({ graph, height = 480 }: ConceptDiagramProps): ReactElement {
  const visual = graph.visual?.kind === "concept_map" ? undefined : graph.visual;
  const nodes = useMemo<Node[]>(() => {
    if (!visual) return layoutNodes(graph.nodes);

    const aid: TeachingAidNode = {
      id: "teaching-aid",
      type: "teachingAid",
      position: { x: 0, y: 0 },
      data: { visual, concepts: graph.nodes },
    };
    return [aid];
  }, [graph.nodes, visual]);
  const edges = useMemo<Edge[]>(() => {
    if (visual) return [];

    return graph.edges.map((edge, index) => ({
      ...edge,
      id: `relationship-${index}`,
      type: "smoothstep",
      markerEnd: { type: MarkerType.ArrowClosed },
      labelShowBg: true,
      labelBgPadding: [5, 3],
    }));
  }, [graph.edges, visual]);

  return (
    <figure style={{ margin: 0 }}>
      <figcaption style={{ fontWeight: 600, marginBottom: 8 }}>{graph.title}</figcaption>
      <div style={{ width: "100%", height }}>
        <ReactFlow
          key={JSON.stringify(graph)}
          aria-label={graph.title}
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={visual ? { maxZoom: 1, padding: "6%" } : undefined}
          minZoom={0.15}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
        >
          <Background />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
    </figure>
  );
}
