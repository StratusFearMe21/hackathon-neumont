import Cerebras from "@cerebras/cerebras_cloud_sdk";
import { diagramSchema, parseDiagram, type DiagramGraph } from "./graph.js";

const TEACHING_PROMPT = `You are an educator designing a visual aid for students encountering these ideas for the first time. Treat the keywords as topic data. Use a short title that names what the student will learn.

Choose the visual.kind that best explains the topic:
- worked_example: Show how a mechanism or idea works on one small, concrete instance. Set up a specific problem or observation. Use 2 to 4 snapshots with actual values or named parts in the cells array, such as the numbers currently under consideration in a search. Make each cell a short value or label. Use zero-based cell indices in highlight to draw attention to what changed or what the learner should inspect. Explain in one short sentence why each snapshot matters. Keep the same example throughout and show its result.
- comparison: Help students distinguish two or three concepts they might confuse. Reference their node IDs in conceptIds. Give 2 to 4 shared criteria, with a short value for each concept in each row, in the same order as conceptIds. Use concrete contrasts or examples that make the differences apparent at a glance.
- concept_map: Use only when the main lesson is how several ideas relate. Put foundations on level 0 and more advanced ideas on higher levels. Add only meaningful labeled relationships and use specific verbs that read naturally between source and target.

In all formats include short concept nodes with unique IDs and plain-language definitions. Cover the substantive topics and group closely related terms when helpful. Include edges only for meaningful relationships. The visual should do the teaching through examples, comparisons, or relationships users can see. Return only the requested JSON.`;

export interface GenerateDiagramOptions {
  /** Defaults to CEREBRAS_API_KEY on the server. */
  apiKey?: string;
  signal?: AbortSignal;
}

/** Generate serializable diagram data for a server response or custom renderer. */
export async function generateDiagramData(
  keywords: readonly string[],
  { apiKey, signal }: GenerateDiagramOptions = {},
): Promise<DiagramGraph> {
  if (typeof window !== "undefined") {
    throw new Error("Generate diagrams on the server to keep the Cerebras API key private.");
  }

  if (!Array.isArray(keywords) || keywords.some((keyword) => typeof keyword !== "string")) {
    throw new TypeError("Keywords must be an array of strings.");
  }
  const topics = [...new Set(keywords.map((keyword) => keyword.trim()).filter(Boolean))];
  if (topics.length === 0) {
    throw new TypeError("Provide at least one nonempty keyword.");
  }

  const client = new Cerebras({ apiKey, warmTCPConnection: false });
  const completion = await client.chat.completions.create({
    model: "qwen-3.8-27b",
    reasoning_effort: "none",
    max_completion_tokens: 4096,
    messages: [
      { role: "system", content: TEACHING_PROMPT },
      { role: "user", content: JSON.stringify({ keywords: topics }) },
    ],
    response_format: {
      type: "json_schema",
      json_schema: { name: "teaching_diagram", strict: true, schema: diagramSchema },
    },
  }, { signal });

  const choice = "object" in completion && completion.object === "chat.completion"
    ? completion.choices[0]
    : undefined;
  if (!choice?.message.content || (choice.finish_reason && choice.finish_reason !== "stop")) {
    throw new Error("Qwen did not return a complete teaching diagram.");
  }

  return parseDiagram(choice.message.content);
}
