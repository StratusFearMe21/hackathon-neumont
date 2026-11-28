"use client";

import { useCallback, useState, type FormEvent } from "react";
import { Tldraw, type Editor } from "tldraw";
import { drawDiagram, type DiagramGraph } from "visuals/react";

const EXAMPLE_KEYWORDS = "equivalent fractions\none half\ntwo quarters";
const EXAMPLE_DIAGRAM: DiagramGraph = {
  title: "Why ½ equals ²⁄₄",
  nodes: [
    {
      id: "half",
      label: "One half",
      description: "One of two equal parts.",
      level: 0,
    },
    {
      id: "quarters",
      label: "Two quarters",
      description: "Two of four equal parts.",
      level: 0,
    },
  ],
  edges: [
    { source: "half", target: "quarters", label: "equals" },
  ],
  visual: {
    kind: "illustration",
    panels: [{ filled: 1, total: 2 }, { filled: 2, total: 4 }].map(({ filled, total }) => ({
      caption: `${filled}/${total}`,
      description: `${filled} of ${total} equal sections are shaded. The shading covers half the bar.`,
      marks: [{
        shape: "parts_bar",
        color: "blue",
        parts: total,
        filled,
        x: 10,
        y: 31,
        width: 80,
        height: 38,
        label: "",
      }],
    })),
  },
};

function showDiagram(editor: Editor, graph: DiagramGraph) {
  const id = drawDiagram(editor, graph);
  const bounds = editor.getShapePageBounds(id);
  if (bounds) editor.zoomToBounds(bounds, { targetZoom: 1, inset: 96 });
}

export default function Page() {
  const [keywords, setKeywords] = useState(EXAMPLE_KEYWORDS);
  const [editor, setEditor] = useState<Editor>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const topics = keywords.split(/[,\n]/).map((keyword) => keyword.trim()).filter(Boolean);

  const mountWhiteboard = useCallback((instance: Editor) => {
    if (!instance.getCurrentPageShapeIds().size) showDiagram(instance, EXAMPLE_DIAGRAM);
    setEditor(instance);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || pending || topics.length === 0) return;

    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/diagram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keywords: topics }),
      });
      const result: { graph: DiagramGraph } | { error: string } = await response.json();
      if ("error" in result) {
        setError(result.error);
      } else if (response.ok) {
        showDiagram(editor, result.graph);
      } else {
        setError("Couldn’t generate a diagram. Try again.");
      }
    } catch {
      setError("Couldn’t generate a diagram. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="demo">
      <header className="intro">
        <h1>Teaching Diagram Builder</h1>
        <p>Turn a list of keywords into a lesson you can explore.</p>
      </header>

      <div className="workspace">
        <form className="panel editor" onSubmit={submit}>
          <label htmlFor="keywords">Keywords</label>
          <p id="keywords-hint">Separate keywords with commas or line breaks.</p>
          <textarea
            id="keywords"
            aria-describedby="keywords-hint"
            value={keywords}
            onChange={(event) => setKeywords(event.target.value)}
            rows={6}
            spellCheck={false}
            autoComplete="off"
          />
          <button type="submit" disabled={!editor || pending || topics.length === 0}>
            {pending ? "Generating diagram…" : "Generate diagram"}
            {!pending && <span aria-hidden="true">→</span>}
          </button>
          {error && <p className="error" role="alert">{error}</p>}
        </form>

        <section className="panel diagram" aria-label="Teaching whiteboard">
          <div className="visuals-canvas">
            <Tldraw onMount={mountWhiteboard} />
          </div>
        </section>
      </div>
    </main>
  );
}
