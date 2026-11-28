import { useEffect, useEffectEvent, useMemo, useRef, useState, type FormEvent } from "react";
import { useConnectionState, useRemoteParticipants, useRoomInfo } from "@livekit/components-react";
import { ConnectionState, RoomEvent } from "livekit-client";
import dynamic from "next/dynamic";
import type { DiagramGraph } from "visuals/react";
import {
  MAX_VISUAL_KEYPHRASES,
  MAX_VISUAL_KEYPHRASE_LENGTH,
  VISUAL_GENERATION_DEADLINE,
} from "@/lib/call-visuals";
import type { KeyphraseRequest, KeyphraseResult } from "./keyphrase-worker";
import type { CallTranscriptLine } from "./use-shared-transcript";
import styles from "./call.module.css";

const ConceptDiagram = dynamic(() => import("visuals/react").then((module) => module.ConceptDiagram), {
  ssr: false,
  loading: () => <p role="status">Loading the shared visual…</p>,
});
const participantEvents = [RoomEvent.ParticipantAttributesChanged, RoomEvent.ParticipantNameChanged];
const extractionError = "Could not extract keyphrases. You can add your own below.";

type Phrase = { text: string; selected: boolean };

function normalize(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

function readVisual(metadata?: string): DiagramGraph | undefined {
  if (!metadata) return;
  try {
    const { visual } = JSON.parse(metadata);
    if (typeof visual?.title === "string" && Array.isArray(visual.nodes) && Array.isArray(visual.edges)) {
      return visual;
    }
  } catch {
    // Rooms may have metadata from another LiveKit integration.
  }
}

function GenerationNotice({ deadline, name }: { deadline: number; name: string }) {
  const [expired, setExpired] = useState(() => deadline <= Date.now());

  useEffect(() => {
    const timer = window.setTimeout(() => setExpired(true), Math.max(0, deadline - Date.now()));
    return () => window.clearTimeout(timer);
  }, [deadline]);

  return expired ? null : <p className={styles.visualStatus} role="status">{name} is creating a visual…</p>;
}

export function CallVisual({ roomId, lines }: { roomId: string; lines: CallTranscriptLine[] }) {
  const connected = useConnectionState() === ConnectionState.Connected;
  const participants = useRemoteParticipants({ updateOnlyOn: participantEvents });
  const { metadata } = useRoomInfo();
  const graph = useMemo(() => readVisual(metadata), [metadata]);
  const dialog = useRef<HTMLDialogElement>(null);
  const worker = useRef<Worker | null>(null);
  const extractionId = useRef(0);
  const generation = useRef<AbortController | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [phrases, setPhrases] = useState<Phrase[]>([]);
  const [input, setInput] = useState("");
  const selected = phrases.filter((phrase) => phrase.selected);
  const atLimit = selected.length >= MAX_VISUAL_KEYPHRASES;

  useEffect(() => () => {
    worker.current?.terminate();
    worker.current = null;
    generation.current?.abort();
  }, []);

  function openPicker() {
    if (!connected || !dialog.current || dialog.current.open || generation.current) return;
    const id = ++extractionId.current;
    const transcript = lines.slice(-40).map((line) => line.text).join("\n").slice(-8192);
    setPhrases([]);
    setInput("");
    setMessage("");
    setError("");
    setExtracting(Boolean(transcript));
    dialog.current.showModal();

    if (!transcript) {
      setMessage("The call has no transcript yet. You can add your own keyphrases below.");
      return;
    }

    function extractionFailed() {
      setExtracting(false);
      setMessage(extractionError);
    }

    try {
      if (!worker.current) {
        // LiteRT loads its WASM bootstrap with importScripts in a classic worker.
        const instance = new Worker(new URL("./keyphrase-worker.ts", import.meta.url));
        function workerFailed() {
          instance.terminate();
          worker.current = null;
          extractionFailed();
        }

        instance.onmessage = ({ data }: MessageEvent<KeyphraseResult>) => {
          if (data.id !== extractionId.current) return;
          if ("error" in data) {
            workerFailed();
            return;
          }
          const unique = new Map<string, string>();
          for (const phrase of data.phrases) {
            const text = normalize(phrase);
            if (text && text.length <= MAX_VISUAL_KEYPHRASE_LENGTH && !unique.has(text.toLowerCase())) {
              unique.set(text.toLowerCase(), text);
            }
          }
          setPhrases([...unique.values()].map((text) => ({ text, selected: false })));
          setExtracting(false);
          setMessage(unique.size ? "" : "No keyphrases were found. You can add your own below.");
        };
        instance.onerror = workerFailed;
        worker.current = instance;
      }
      worker.current.postMessage({ id, transcript } satisfies KeyphraseRequest);
    } catch {
      extractionFailed();
    }
  }

  const openFromShortcut = useEffectEvent(openPicker);
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.isComposing ||
        event.altKey || event.ctrlKey || event.metaKey || event.key.toLowerCase() !== "v") return;
      const target = event.target;
      if (target instanceof HTMLElement &&
        (target.isContentEditable || target.closest("input, textarea, select, [role='textbox']"))) return;
      openFromShortcut();
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function addPhrase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = normalize(input);
    if (!text) return;
    const existing = phrases.find((phrase) => phrase.text.toLowerCase() === text.toLowerCase());
    if (atLimit && !existing?.selected) return;

    setPhrases((current) => existing
      ? current.map((phrase) => phrase === existing ? { ...phrase, selected: true } : phrase)
      : [...current, { text, selected: true }]);
    setInput("");
  }

  async function generateVisual() {
    if (!selected.length || !connected || generation.current) return;
    const controller = new AbortController();
    generation.current = controller;
    setGenerating(true);
    setError("");

    try {
      const response = await fetch(`/api/calls/${roomId}/visual`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keywords: selected.map(({ text }) => text) }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        setError(typeof result?.error === "string" ? result.error : "Could not create the visual. Try again.");
        return;
      }
      dialog.current?.close();
    } catch {
      if (!controller.signal.aborted) setError("Could not reach the visual service. Try again.");
    } finally {
      generation.current = null;
      if (!controller.signal.aborted) setGenerating(false);
    }
  }

  return (
    <section className={styles.visual} aria-label="Call visual">
      <button
        type="button"
        className={styles.visualButton}
        onClick={openPicker}
        disabled={!connected}
        aria-keyshortcuts="V"
      >
        Create visual <kbd>V</kbd>
      </button>
      {participants.map((participant) => {
        const deadline = Number(participant.attributes[VISUAL_GENERATION_DEADLINE]);
        return deadline > 0 && <GenerationNotice
          key={`${participant.sid}-${deadline}`}
          deadline={deadline}
          name={participant.name || "A participant"}
        />;
      })}
      {graph && <div className={styles.sharedGraph}>
        <ConceptDiagram graph={graph} height="clamp(18rem, 52vh, 30rem)" />
      </div>}

      <dialog
        className={styles.visualDialog}
        ref={dialog}
        aria-labelledby="visual-dialog-title"
        onCancel={(event) => { if (generation.current) event.preventDefault(); }}
      >
        <div className={styles.visualDialogHeader}>
          <h2 id="visual-dialog-title">Create a visual</h2>
          <button type="button" onClick={() => dialog.current?.close()} disabled={generating}>Close</button>
        </div>
        {extracting ? <p role="status">Extracting keyphrases from the call…</p> : (
          <>
            <p role="status">{message || "Select the keyphrases you want to include."}</p>
            {phrases.length > 0 && (
              <div className={styles.phraseList} role="group" aria-label="Keyphrases">
                {phrases.map(({ text, selected }) => (
                  <button
                    type="button"
                    key={text}
                    aria-pressed={selected}
                    disabled={generating || (!selected && atLimit)}
                    onClick={() => setPhrases((current) => current.map((phrase) =>
                      phrase.text === text ? { ...phrase, selected: !phrase.selected } : phrase
                    ))}
                  >{text}</button>
                ))}
              </div>
            )}
            <form className={styles.phraseForm} onSubmit={addPhrase}>
              <label htmlFor="custom-keyphrase">Add a keyphrase</label>
              <div>
                <input
                  id="custom-keyphrase"
                  value={input}
                  maxLength={MAX_VISUAL_KEYPHRASE_LENGTH}
                  onChange={(event) => setInput(event.target.value)}
                  disabled={generating || atLimit}
                />
                <button type="submit" disabled={!input.trim() || generating || atLimit}>Add</button>
              </div>
            </form>
            {atLimit && <p role="status">You can use up to {MAX_VISUAL_KEYPHRASES} keyphrases.</p>}
            {error && <p role="alert">{error}</p>}
            <button
              type="button"
              className={styles.generateButton}
              disabled={!connected || !selected.length || generating}
              onClick={generateVisual}
            >
              {generating ? "Creating visual…" : "Generate visual"}
            </button>
            {generating && <p className={styles.visualStatus} role="status">Creating and sharing your visual…</p>}
          </>
        )}
      </dialog>
    </section>
  );
}
