import type { Node, NodeProps } from "@xyflow/react";
import type { DiagramGraph, TeachingVisual } from "./graph.js";
import { Illustration } from "./illustration.js";

export type TeachingAid = Exclude<TeachingVisual, { kind: "concept_map" }>;

export type TeachingAidNode = Node<{
  visual: TeachingAid;
  concepts: DiagramGraph["nodes"];
}, "teachingAid">;

export function TeachingAidPanel({ data: { visual, concepts } }: NodeProps<TeachingAidNode>) {
  if (visual.kind === "illustration") return <Illustration panels={visual.panels} />;

  if (visual.kind === "comparison") {
    return (
      <div className="visuals-aid">
        <table className="visuals-comparison" aria-label="Concept comparison">
          <thead>
            <tr>
              <th scope="col">Criterion</th>
              {visual.conceptIds.map((id) => (
                <th key={id} scope="col">{concepts.find((concept) => concept.id === id)?.label ?? id}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visual.rows.map((row, index) => (
              <tr key={index}>
                <th scope="row">{row.criterion}</th>
                {row.values.map((value, column) => <td key={column}>{value}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="visuals-aid visuals-example">
      <p className="visuals-example-setup">{visual.setup}</p>
      <ol className="visuals-example-steps">
        {visual.steps.map((step, index) => (
          <li key={index} className="visuals-example-step">
            <strong>{step.label}</strong>
            <ul className="visuals-example-cells" aria-label={`${step.label} values`}>
              {step.cells.map((cell, cellIndex) => {
                const highlighted = step.highlight.includes(cellIndex);
                const muted = !highlighted && step.muted?.includes(cellIndex);
                return (
                  <li key={cellIndex} data-muted={muted || undefined} aria-label={muted ? `${cell}, set aside` : undefined}>
                    {highlighted ? <mark>{cell}</mark> : cell}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>
      <details className="visuals-example-notes nodrag nopan">
        <summary>Step explanations</summary>
        <ol>
          {visual.steps.map((step, index) => <li key={index}>{step.explanation}</li>)}
        </ol>
      </details>
    </div>
  );
}
