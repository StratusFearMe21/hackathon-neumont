import type { DiagramGraph } from "visuals/react";

export const VISUAL_GENERATION_DEADLINE = "visualGenerationDeadline";
export const MAX_VISUAL_KEYPHRASES = 20;
export const MAX_VISUAL_KEYPHRASE_LENGTH = 160;

export type CallVisualOption = {
  label: string;
  graph: DiagramGraph;
  selection: { expiresAt: number; signature: string };
};
