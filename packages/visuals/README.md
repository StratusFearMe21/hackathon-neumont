# Visuals

`visuals` turns keywords into an interactive teaching aid using `qwen-3.8-27b` on Cerebras. Qwen chooses an illustration made of shapes and short labels, a worked example with highlighted snapshots, a side-by-side comparison, or a concept map. Illustrations use size, color, and placement to show the idea. Worked examples keep supporting explanations in expandable notes. React Flow provides pan and zoom.

## Run the example

From the workspace root, run `pnpm --filter visuals example` and open `http://127.0.0.1:4174`. Edit the keywords in the example and select **Generate diagram**. The example reads `CEREBRAS_API_KEY` from the workspace `.env.local` or the server environment.

## Use from a React server component

Add `"visuals": "workspace:*"` to the consuming workspace package, install the workspace dependencies, and run `pnpm --filter visuals build`. Set `CEREBRAS_API_KEY` in the server environment and import `visuals/style.css` once in your app.

```tsx
import { generateDiagram } from "visuals";
import "visuals/style.css";

export default async function Lesson() {
  return generateDiagram(["binary search", "sorted arrays", "time complexity"]);
}
```

`generateDiagram(keywords, options?)` resolves to a React element. The options accept `height` (480 px by default), `signal` for cancellation, and `apiKey` to override the server environment variable.

## Render data in the browser

Call `generateDiagramData(keywords, options?)` from a server action or route when the keywords can change in the browser. Pass the resulting `DiagramGraph` to the client and render it with the same stylesheet loaded.

```tsx
"use client";

import { ConceptDiagram, type DiagramGraph } from "visuals/react";

export function LessonDiagram({ graph }: { graph: DiagramGraph }) {
  return <ConceptDiagram graph={graph} height={520} />;
}
```

Both generation functions trim keywords, discard blank entries, and deduplicate exact matches. They reject empty input, provider errors, and invalid diagram responses.
