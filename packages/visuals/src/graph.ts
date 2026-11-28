export interface DiagramGraph {
  title: string;
  nodes: {
    id: string;
    label: string;
    description: string;
    level: number;
  }[];
  edges: {
    source: string;
    target: string;
    label: string;
  }[];
  visual?: TeachingVisual;
}

export type TeachingVisual =
  | { kind: "concept_map" }
  | { kind: "comparison"; conceptIds: string[]; rows: { criterion: string; values: string[] }[] }
  | {
    kind: "worked_example";
    setup: string;
    steps: { label: string; cells: string[]; highlight: number[]; explanation: string }[];
  };

export const diagramSchema = {
  type: "object",
  additionalProperties: false,
  required: ["title", "nodes", "edges", "visual"],
  properties: {
    title: { type: "string" },
    nodes: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "label", "description", "level"],
        properties: {
          id: { type: "string" },
          label: { type: "string" },
          description: { type: "string" },
          level: { type: "integer", minimum: 0 },
        },
      },
    },
    edges: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["source", "target", "label"],
        properties: {
          source: { type: "string" },
          target: { type: "string" },
          label: { type: "string" },
        },
      },
    },
    visual: {
      anyOf: [
        {
          type: "object",
          additionalProperties: false,
          required: ["kind"],
          properties: { kind: { type: "string", enum: ["concept_map"] } },
        },
        {
          type: "object",
          additionalProperties: false,
          required: ["kind", "conceptIds", "rows"],
          properties: {
            kind: { type: "string", enum: ["comparison"] },
            conceptIds: { type: "array", items: { type: "string" } },
            rows: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                required: ["criterion", "values"],
                properties: {
                  criterion: { type: "string" },
                  values: { type: "array", items: { type: "string" } },
                },
              },
            },
          },
        },
        {
          type: "object",
          additionalProperties: false,
          required: ["kind", "setup", "steps"],
          properties: {
            kind: { type: "string", enum: ["worked_example"] },
            setup: { type: "string" },
            steps: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                required: ["label", "cells", "highlight", "explanation"],
                properties: {
                  label: { type: "string" },
                  cells: { type: "array", items: { type: "string" } },
                  highlight: { type: "array", items: { type: "integer", minimum: 0 } },
                  explanation: { type: "string" },
                },
              },
            },
          },
        },
      ],
    },
  },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readText(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Qwen returned an empty or invalid ${field}.`);
  }
  return value.trim();
}

function readVisual(value: unknown, nodeIds: ReadonlySet<string>): TeachingVisual {
  if (!isRecord(value)) throw new Error("Qwen returned an invalid teaching visual.");

  switch (value.kind) {
    case "concept_map":
      return { kind: value.kind };
    case "comparison": {
      if (!Array.isArray(value.conceptIds) || value.conceptIds.length < 2 || !Array.isArray(value.rows) || !value.rows.length) {
        throw new Error("Qwen returned an incomplete comparison.");
      }
      const conceptIds = value.conceptIds.map((id: unknown) => readText(id, "comparison concept ID"));
      if (new Set(conceptIds).size !== conceptIds.length || conceptIds.some((id) => !nodeIds.has(id))) {
        throw new Error("Qwen returned duplicate or unknown comparison concepts.");
      }
      const rows = value.rows.map((row: unknown) => {
        if (!isRecord(row) || !Array.isArray(row.values) || row.values.length !== conceptIds.length) {
          throw new Error("Qwen returned a comparison row without a value for each concept.");
        }
        return {
          criterion: readText(row.criterion, "comparison criterion"),
          values: row.values.map((cell: unknown) => readText(cell, "comparison value")),
        };
      });
      return { kind: value.kind, conceptIds, rows };
    }
    case "worked_example": {
      if (!Array.isArray(value.steps) || value.steps.length < 2) {
        throw new Error("Qwen returned an incomplete worked example.");
      }
      const steps = value.steps.map((step: unknown) => {
        if (!isRecord(step) || !Array.isArray(step.cells) || !step.cells.length || !Array.isArray(step.highlight)) {
          throw new Error("Qwen returned an invalid worked example step.");
        }
        const cells = step.cells.map((cell: unknown) => readText(cell, "example value"));
        const highlight = step.highlight.map((index: unknown) => {
          if (typeof index !== "number" || !Number.isSafeInteger(index) || index < 0 || index >= cells.length) {
            throw new Error("Qwen returned a highlight outside the worked example step.");
          }
          return index;
        });
        return {
          label: readText(step.label, "example step label"),
          cells,
          highlight,
          explanation: readText(step.explanation, "example step explanation"),
        };
      });
      return { kind: value.kind, setup: readText(value.setup, "example setup"), steps };
    }
    default:
      throw new Error("Qwen returned an unknown teaching visual.");
  }
}

export function parseDiagram(content: string): DiagramGraph {
  let value: unknown;
  try {
    value = JSON.parse(content);
  } catch (error) {
    throw new Error("Qwen returned invalid diagram JSON.", { cause: error });
  }

  if (!isRecord(value) || !Array.isArray(value.nodes) || !value.nodes.length || !Array.isArray(value.edges)) {
    throw new Error("Qwen returned an invalid diagram structure.");
  }

  const title = readText(value.title, "diagram title");
  const nodeIds = new Set<string>();
  const nodes = value.nodes.map((node: unknown) => {
    if (!isRecord(node) || typeof node.level !== "number" || !Number.isSafeInteger(node.level) || node.level < 0) {
      throw new Error("Qwen returned a node with an invalid teaching level.");
    }

    const id = readText(node.id, "node ID");
    if (nodeIds.has(id)) {
      throw new Error("Qwen returned duplicate node IDs.");
    }
    nodeIds.add(id);

    return {
      id,
      label: readText(node.label, "concept label"),
      description: readText(node.description, "concept explanation"),
      level: node.level,
    };
  });

  const edges = value.edges.map((edge: unknown) => {
    if (!isRecord(edge)) {
      throw new Error("Qwen returned an invalid diagram relationship.");
    }

    const source = readText(edge.source, "source node ID");
    const target = readText(edge.target, "target node ID");
    if (!nodeIds.has(source) || !nodeIds.has(target)) {
      throw new Error("Qwen returned a relationship that refers to an unknown node.");
    }

    return { source, target, label: readText(edge.label, "relationship label") };
  });

  const graph: DiagramGraph = { title, nodes, edges };
  if (value.visual !== undefined) graph.visual = readVisual(value.visual, nodeIds);
  return graph;
}
