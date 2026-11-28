import type { Node, NodeProps } from "@xyflow/react";
import type { DiagramGraph, TeachingVisual } from "./graph.js";

export type TeachingAid = Exclude<TeachingVisual, { kind: "concept_map" }>;

export type TeachingAidNode = Node<{
  visual: TeachingAid;
  concepts: DiagramGraph["nodes"];
}, "teachingAid">;

export function TeachingAidPanel({ data: { visual, concepts } }: NodeProps<TeachingAidNode>) {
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
              {step.cells.map((cell, cellIndex) => (
                <li key={cellIndex}>
                  {step.highlight.includes(cellIndex) ? <mark>{cell}</mark> : cell}
                </li>
              ))}
            </ul>
            <p>{step.explanation}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
