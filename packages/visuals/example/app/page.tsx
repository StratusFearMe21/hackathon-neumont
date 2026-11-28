"use client";

import { useState, type FormEvent } from "react";
import { ConceptDiagram, type DiagramGraph } from "visuals/react";

const EXAMPLE_KEYWORDS = "sorted arrays\nbinary search\ntime complexity";
const EXAMPLE_DIAGRAM: DiagramGraph = {
  title: "How binary search works",
  nodes: [
    {
      id: "sorted-array",
      label: "Sorted array",
      description: "Values are ordered, so you can tell which half could contain your target.",
      level: 0,
    },
    {
      id: "binary-search",
      label: "Binary search",
      description: "Compare the target with the middle value, then continue in the half that could contain it.",
      level: 1,
    },
    {
      id: "complexity",
      label: "Logarithmic time",
      description: "Doubling the array size adds at most one comparison because each step halves the search space.",
      level: 2,
    },
  ],
  edges: [
    { source: "sorted-array", target: "binary-search", label: "enables" },
    { source: "binary-search", target: "complexity", label: "runs in" },
  ],
  visual: {
    kind: "worked_example",
    setup: "Find 13 in this sorted array. The highlighted value is the one we compare with 13.",
    steps: [
      {
        label: "Check the middle",
        cells: ["2", "4", "7", "9", "13", "15", "19"],
        highlight: [3],
        explanation: "9 is smaller than 13, so keep the values to its right.",
      },
      {
        label: "Narrow the search",
        cells: ["13", "15", "19"],
        highlight: [1],
        explanation: "15 is larger than 13, so keep the values to its left.",
      },
      {
        label: "Find the target",
        cells: ["13"],
        highlight: [0],
        explanation: "13 matches the target. Each comparison cut the remaining search space roughly in half.",
      },
    ],
  },
};

export default function Page() {
  const [keywords, setKeywords] = useState(EXAMPLE_KEYWORDS);
  const [graph, setGraph] = useState(EXAMPLE_DIAGRAM);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const topics = keywords.split(/[,\n]/).map((keyword) => keyword.trim()).filter(Boolean);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || topics.length === 0) return;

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
        setGraph(result.graph);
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
          <button type="submit" disabled={pending || topics.length === 0}>
            {pending ? "Generating diagram…" : "Generate diagram"}
            {!pending && <span aria-hidden="true">→</span>}
          </button>
          {error && <p className="error" role="alert">{error}</p>}
        </form>

        <section className="panel diagram" aria-label="Teaching diagram">
          <p className="status" role="status">
            {pending ? "Updating diagram…" : graph === EXAMPLE_DIAGRAM ? "Example diagram" : "Generated diagram"}
          </p>
          <ConceptDiagram graph={graph} height="var(--canvas-height)" />
        </section>
      </div>
    </main>
  );
}
