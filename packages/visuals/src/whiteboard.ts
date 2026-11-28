import {
  Box, createShapeId, toRichText, type Editor, type TLArrowBinding, type TLBindingCreate,
  type TLCreateShapePartial, type TLGeoShape, type TLShapeId, type TLTextShape,
} from "tldraw";
import type { DiagramGraph, IllustrationVisual, TeachingVisual } from "./graph.js";

export interface DrawDiagramOptions {
  /** Top-left corner of the diagram in page coordinates. Defaults to an open area near the viewport. */
  position?: { x: number; y: number };
}

const CONTENT_WIDTH = 600;
const GROUP_GAP = 48;
const FONT_SIZE = { s: 1.125, m: 1.5, l: 2.25, xl: 2.75 };

function createLayout(editor: Editor) {
  const shapes: (TLCreateShapePartial & { id: TLShapeId })[] = [];
  const bindings: TLBindingCreate<TLArrowBinding>[] = [];
  const theme = editor.getCurrentTheme();

  function measure(text: string, width: number, size: keyof typeof FONT_SIZE) {
    return editor.textMeasure.measureText(text, {
      maxWidth: width,
      fontFamily: theme.fonts.sans?.fontFamily ?? "var(--tl-font-sans)",
      fontSize: theme.fontSize * FONT_SIZE[size],
      fontWeight: "normal",
      fontStyle: "normal",
      lineHeight: theme.lineHeight,
      padding: "0px",
    }).h;
  }

  function text(value: string, x: number, y: number, w: number, style: Partial<TLTextShape["props"]> = {}) {
    const size = style.size ?? "s";
    shapes.push({
      id: createShapeId(), type: "text", x, y,
      props: { richText: toRichText(value), w, autoSize: false, font: "sans", size, ...style },
    });
    return measure(value, w, size);
  }

  function box(bounds: Box, value = "", style: Partial<TLGeoShape["props"]> = {}) {
    const id = createShapeId();
    shapes.push({
      id, type: "geo", x: bounds.x, y: bounds.y,
      props: {
        geo: "rectangle", w: bounds.w, h: bounds.h, richText: toRichText(value),
        color: "grey", dash: "solid", fill: "semi", font: "sans", size: "s", ...style,
      },
    });
    return id;
  }

  // Leave room for the geo label's built-in padding and wrapping.
  function labelHeight(value: string, width: number) {
    return measure(value, width - 42, "s") + 40;
  }

  return { shapes, bindings, measure, text, box, labelHeight };
}

type Layout = ReturnType<typeof createLayout>;

function drawConceptMap(layout: Layout, graph: DiagramGraph) {
  const width = 240;
  const gap = 112;
  const rows = new Map<number, DiagramGraph["nodes"]>();
  for (const node of graph.nodes) {
    const row = rows.get(node.level) ?? [];
    row.push(node);
    rows.set(node.level, row);
  }
  const diagramWidth = Math.max(CONTENT_WIDTH, ...[...rows.values()].map((row) => row.length * (width + gap) - gap));
  let y = layout.text(graph.title, 0, 0, diagramWidth, { size: "l" }) + 40;
  const nodes = new Map<string, { id: TLShapeId; bounds: Box }>();

  for (const [, row] of [...rows].sort(([a], [b]) => a - b)) {
    const labels = row.map(({ label, description }) => `${label}\n${description}`);
    const height = Math.max(...labels.map((label) => layout.labelHeight(label, width)));
    const rowWidth = row.length * (width + gap) - gap;
    row.forEach((node, column) => {
      const bounds = new Box((diagramWidth - rowWidth) / 2 + column * (width + gap), y, width, height);
      nodes.set(node.id, {
        id: layout.box(bounds, labels[column], { color: "blue", fill: "solid", align: "start" }),
        bounds,
      });
    });
    y += height + gap;
  }

  for (const { source, target, label } of graph.edges) {
    const from = nodes.get(source);
    const to = nodes.get(target);
    if (!from || !to) continue;

    const id = createShapeId();
    const loop = from === to;
    const center = from.bounds.center;
    const otherCenter = to.bounds.center;
    layout.shapes.push({
      id, type: "arrow", x: center.x, y: center.y,
      props: {
        dash: "solid", font: "sans", size: "s", richText: toRichText(label),
        end: { x: otherCenter.x - center.x, y: loop ? 40 : otherCenter.y - center.y },
        bend: loop ? -68 : 0,
      },
    });
    layout.bindings.push(
      {
        type: "arrow", fromId: id, toId: from.id,
        props: { terminal: "start", ...(loop && { normalizedAnchor: { x: 1, y: 0.25 }, isPrecise: true }) },
      },
      {
        type: "arrow", fromId: id, toId: to.id,
        props: { terminal: "end", ...(loop && { normalizedAnchor: { x: 1, y: 0.75 }, isPrecise: true }) },
      },
    );
  }
}

function drawIllustration(layout: Layout, visual: IllustrationVisual, y: number) {
  const columns = Math.min(2, visual.panels.length);
  const gap = 24;
  const width = (CONTENT_WIDTH - gap * (columns - 1)) / columns;
  const height = width * 0.75;
  const colors = { blue: "blue", green: "green", gold: "orange", purple: "violet", gray: "grey" } as const;
  const geometry = {
    rectangle: "rectangle", ellipse: "ellipse", triangle: "triangle", diamond: "diamond",
    arrow_left: "arrow-left", arrow_right: "arrow-right", arrow_up: "arrow-up", arrow_down: "arrow-down",
  } as const;
  let rowHeight = 0;

  visual.panels.forEach((panel, index) => {
    const column = index % columns;
    if (index > 0 && column === 0) {
      y += rowHeight + gap;
      rowHeight = 0;
    }
    const x = column * (width + gap);
    layout.box(new Box(x, y, width, height));

    for (const mark of panel.marks) {
      const markX = x + (mark.x * width) / 100;
      const markY = y + (mark.y * height) / 100;
      const w = (mark.width * width) / 100;
      const h = (mark.height * height) / 100;
      const color = colors[mark.color];

      if (mark.shape === "parts_bar") {
        const partWidth = w / mark.parts;
        for (let part = 0; part < mark.parts; part++) {
          layout.box(new Box(markX + part * partWidth, markY, partWidth, h), "", {
            color, fill: part < mark.filled ? "fill" : "semi",
          });
        }
      } else if (mark.shape !== "text") {
        layout.box(new Box(markX, markY, w, h), "", { geo: geometry[mark.shape], color, fill: "solid" });
      }

      if (mark.label) {
        const labelWidth = Math.max(w, 48);
        const labelHeight = layout.measure(mark.label, labelWidth, "s");
        layout.text(mark.label, markX + (w - labelWidth) / 2, markY + (h - labelHeight) / 2, labelWidth, { textAlign: "middle" });
      }
    }

    const captionHeight = layout.text(panel.caption, x, y + height + 12, width, { size: "m" });
    const descriptionHeight = layout.text(panel.description, x, y + height + captionHeight + 16, width);
    rowHeight = Math.max(rowHeight, height + captionHeight + descriptionHeight + 16);
  });
}

function drawComparison(layout: Layout, graph: DiagramGraph, visual: Extract<TeachingVisual, { kind: "comparison" }>, y: number) {
  const concepts = new Map(graph.nodes.map(({ id, label }) => [id, label]));
  const rows = [
    ["Criterion", ...visual.conceptIds.map((id) => concepts.get(id) ?? id)],
    ...visual.rows.map(({ criterion, values }) => [criterion, ...values]),
  ];
  const width = Math.max(150, CONTENT_WIDTH / rows[0].length);
  rows.forEach((row, i) => {
    const height = Math.max(...row.map((text) => layout.labelHeight(text, width)));
    row.forEach((cell, column) => {
      layout.box(new Box(column * width, y, width, height), cell, {
        color: i === 0 ? "violet" : "grey",
        fill: i === 0 || column === 0 ? "solid" : "semi",
        align: "start",
      });
    });
    y += height;
  });
}

function drawWorkedExample(layout: Layout, visual: Extract<TeachingVisual, { kind: "worked_example" }>, y: number) {
  const columns = 8;
  const gap = 6;
  const width = (CONTENT_WIDTH - gap * (columns - 1)) / columns;
  y += layout.text(visual.setup, 0, y, CONTENT_WIDTH) + 22;

  visual.steps.forEach((step, index) => {
    y += layout.text(`${index + 1}. ${step.label}`, 0, y, CONTENT_WIDTH, { size: "m" }) + 8;
    for (let start = 0; start < step.cells.length; start += columns) {
      const cells = step.cells.slice(start, start + columns);
      const height = Math.max(...cells.map((cell) => layout.labelHeight(cell, width)));
      cells.forEach((cell, column) => {
        const highlighted = step.highlight.includes(start + column);
        const muted = !highlighted && step.muted?.includes(start + column);
        layout.box(new Box(column * (width + gap), y, width, height), cell, {
          color: highlighted ? "orange" : "grey",
          fill: highlighted ? "solid" : "semi",
          dash: muted ? "dashed" : "solid",
          labelColor: muted ? "grey" : "black",
        });
      });
      y += height + gap;
    }
    y += layout.text(step.explanation, 0, y + 4, CONTENT_WIDTH) + 26;
  });
}

/** Add a diagram to the editor's current page as editable tldraw shapes. Returns the diagram's shape ID. */
export function drawDiagram(editor: Editor, graph: DiagramGraph, { position }: DrawDiagramOptions = {}): TLShapeId {
  if (editor.getIsReadonly()) throw new Error("The whiteboard is read-only.");

  const layout = createLayout(editor);
  const visual = graph.visual;
  if (!visual || visual.kind === "concept_map") {
    drawConceptMap(layout, graph);
  } else {
    const y = layout.text(graph.title, 0, 0, CONTENT_WIDTH, { size: "l" }) + 26;
    switch (visual.kind) {
      case "illustration": drawIllustration(layout, visual, y); break;
      case "comparison": drawComparison(layout, graph, visual, y); break;
      case "worked_example": drawWorkedExample(layout, visual, y); break;
    }
  }

  const { shapes, bindings } = layout;
  const groupId = shapes.length > 1 ? createShapeId() : undefined;
  const id = groupId ?? shapes[0].id;
  if (!editor.canCreateShapes(groupId ? [...shapes, groupId] : shapes)) {
    throw new Error("There isn't enough room for this diagram on the current whiteboard page.");
  }

  const parentId = editor.getCurrentPageId();
  const existing = position ? undefined : editor.getCurrentPageBounds();
  const viewport = editor.getViewportPageBounds();
  editor.markHistoryStoppingPoint("insert teaching diagram");
  editor.run(() => {
    editor.createShapes(shapes.map((shape) => ({ ...shape, parentId })));
    if (groupId) editor.groupShapes(shapes.map((shape) => shape.id), { groupId, select: false });
    editor.createBindings(bindings);

    const shape = editor.getShape(id)!;
    const bounds = editor.getShapePageBounds(shape)!;
    const x = position?.x ?? viewport.center.x - bounds.w / 2;
    const y = position?.y ?? viewport.center.y - bounds.h / 2;
    const padded = new Box(x - GROUP_GAP, y - GROUP_GAP, bounds.w + GROUP_GAP * 2, bounds.h + GROUP_GAP * 2);
    const left = existing?.collides(padded) ? existing.maxX + GROUP_GAP : x;
    editor.updateShape({ id, type: shape.type, x: shape.x + left - bounds.x, y: shape.y + y - bounds.y });
  });
  return id;
}
