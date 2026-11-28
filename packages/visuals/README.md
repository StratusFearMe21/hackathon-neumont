# Visuals

`visuals` generates teaching diagrams with `qwen-3.8-27b` on Cerebras and draws them as editable tldraw shapes. It supports illustrations, worked examples, comparisons, and concept maps with connected arrows.

## Run the example

From the workspace root, run `pnpm --filter visuals example` and open `http://127.0.0.1:4174`. The whiteboard opens with an example diagram. Use **Generate diagram** to add another diagram alongside existing content. The example reads `CEREBRAS_API_KEY` from the workspace `.env.local` or the server environment.

## Draw on an existing whiteboard

Install `visuals` and its `tldraw` peer in the consuming app. Generate a serializable `DiagramGraph` with `generateDiagramData(keywords, options?)` on the server. Set `CEREBRAS_API_KEY` in the server environment. The options accept `apiKey`, `signal`, and `format`.

Pass the `Editor` from the whiteboard's `onMount` callback or `useEditor()` to the browser-side `drawDiagram` function. Call it once when the user shares the diagram. A shared editor propagates the new shapes through its existing document sync.

```tsx
"use client";

import type { Editor } from "tldraw";
import { drawDiagram, type DiagramGraph } from "visuals/react";

export function ShareDiagram({ editor, graph }: { editor: Editor; graph: DiagramGraph }) {
  return <button onClick={() => drawDiagram(editor, graph)}>Add to whiteboard</button>;
}
```

`drawDiagram` returns the inserted shape ID. The diagram is grouped for moving and undoing as a unit. Pass `{ position: { x, y } }` to set its top-left corner in page coordinates. The editor starts from the current viewport and places the diagram beside existing work if it would overlap. Use the returned ID with `editor.getShapePageBounds` if you want to focus the local camera on the new diagram.

## Render a standalone preview

Import `visuals/style.css` in the host app and render `<ConceptDiagram graph={graph} />` from `visuals/react`. On the server, `generateDiagram(keywords, options?)` generates the graph and returns this preview as a React element. The preview accepts `height` and `licenseKey`.
