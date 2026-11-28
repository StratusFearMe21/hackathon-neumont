import type { IllustrationVisual } from "./graph.js";

export function Illustration({ panels }: Pick<IllustrationVisual, "panels">) {
  return (
    <div className="visuals-aid visuals-illustration">
      {panels.map((panel, index) => (
        <div key={index} className="visuals-illustration-panel" role="img" aria-label={`${panel.caption}. ${panel.description}`}>
          <div className="visuals-illustration-art">
            {panel.marks.map((mark, markIndex) => (
              <div
                key={markIndex}
                className="visuals-illustration-mark"
                data-shape={mark.shape}
                data-color={mark.color}
                style={{ left: `${mark.x}%`, top: `${mark.y}%`, width: `${mark.width}%`, height: `${mark.height}%` }}
              >
                {mark.shape === "parts_bar" && (
                  <div className="visuals-illustration-parts" style={{ gridTemplateColumns: `repeat(${mark.parts}, minmax(0, 1fr))` }}>
                    {Array.from({ length: mark.parts }, (_, part) => <div key={part} data-filled={part < mark.filled || undefined} />)}
                  </div>
                )}
                {mark.label && <span>{mark.label}</span>}
              </div>
            ))}
          </div>
          <p className="visuals-illustration-caption">{panel.caption}</p>
        </div>
      ))}
    </div>
  );
}
