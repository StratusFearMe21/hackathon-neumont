"use client";

import {
  Background, Controls, MarkerType, Position, ReactFlow, useOnViewportChange, useOptionsStore,
  useReactFlowStoreApi, useViewportStore, type Edge, type Node, type NodeTypes, type Viewport,
} from "@xyflow/react";
import { useEffect, useMemo, useRef, type CSSProperties, type ReactElement } from "react";
import type { DiagramGraph } from "./graph.js";
import { TeachingAidPanel, type TeachingAidNode } from "./teaching-aid.js";

export type { DiagramGraph, TeachingVisual } from "./graph.js";

export type DiagramViewport = { centerX: number; centerY: number; zoom: number };

export interface ConceptDiagramProps {
  graph: DiagramGraph;
  height?: CSSProperties["height"];
  /** Pan and zoom to this point in diagram coordinates when the value changes. */
  viewport?: DiagramViewport;
  /** Reports local movement. `finished` marks the final view of the gesture. */
  onViewportChange?: (viewport: DiagramViewport, finished: boolean) => void;
}

const NODE_WIDTH = 220;
const COLUMN_GAP = 60;
const ROW_SPACING = 128;
const MIN_ZOOM = 0.15;
const MAX_ZOOM = 2;
const nodeTypes = { teachingAid: TeachingAidPanel } satisfies NodeTypes;

function ViewportSync({ viewport, onViewportChange }: Pick<ConceptDiagramProps, "viewport" | "onViewportChange">) {
  const { optionsStore, viewportStore } = useReactFlowStoreApi();
  const fitReady = useOptionsStore((state) => Boolean(state.panZoom) && !state.fitViewQueued);
  const width = useViewportStore((state) => state.width);
  const height = useViewportStore((state) => state.height);
  const received = useRef<DiagramViewport>(undefined);
  const center = useRef<DiagramViewport>(undefined);
  const moving = useRef(false);
  const applying = useRef(false);
  const initialFitDone = useRef(false);

  useOnViewportChange({
    onChange: ({ x, y, zoom }: Viewport) => {
      if (!initialFitDone.current || applying.current) return;
      const size = viewportStore.getState();
      moving.current = true;
      center.current = { centerX: (size.width / 2 - x) / zoom, centerY: (size.height / 2 - y) / zoom, zoom };
      onViewportChange?.(center.current, false);
    },
    onEnd: () => {
      if (!moving.current || !center.current) return;
      moving.current = false;
      onViewportChange?.(center.current, true);
    },
  });

  useEffect(() => () => {
    optionsStore.setState({ onViewportChange: undefined, onViewportChangeEnd: undefined });
  }, [optionsStore]);

  useEffect(() => {
    // Each viewer can fit the diagram locally before anyone moves the shared view.
    if (fitReady) initialFitDone.current = true;
    if (received.current !== viewport) {
      received.current = viewport;
      if (!moving.current) center.current = viewport;
    }
    if (!fitReady || !width || !height || moving.current || !center.current) return;

    const { centerX, centerY, zoom } = center.current;
    const scale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
    const x = width / 2 - centerX * scale;
    const y = height / 2 - centerY * scale;
    const [previousX, previousY, previousZoom] = viewportStore.getState().transform;
    if (Math.abs(previousX - x) < 0.0001 && Math.abs(previousY - y) < 0.0001 && previousZoom === scale) return;

    applying.current = true;
    try {
      void optionsStore.getState().setCenter(centerX, centerY, { zoom: scale });
    } finally {
      applying.current = false;
    }
  }, [fitReady, height, optionsStore, viewport, viewportStore, width]);

  return null;
}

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
        label: <strong title={concept.description}>{concept.label}</strong>,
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
export function ConceptDiagram({ graph, height = 480, viewport, onViewportChange }: ConceptDiagramProps): ReactElement {
  const visual = graph.visual?.kind === "concept_map" ? undefined : graph.visual;
  const graphKey = useMemo(() => JSON.stringify(graph), [graph]);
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
          key={graphKey}
          aria-label={graph.title}
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          fitView={nodes.length > 0}
          fitViewOptions={visual ? { maxZoom: 1, padding: "6%" } : undefined}
          minZoom={MIN_ZOOM}
          maxZoom={MAX_ZOOM}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
        >
          <Background />
          <Controls showInteractive={false} />
          {(viewport || onViewportChange) && <ViewportSync viewport={viewport} onViewportChange={onViewportChange} />}
        </ReactFlow>
      </div>
    </figure>
  );
}
