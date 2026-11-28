import { useEffect, useEffectEvent, useMemo, useRef, useState, type FormEvent } from "react";
import { useConnectionState, useRemoteParticipants, useRoomInfo } from "@livekit/components-react";
import { ConnectionState, RoomEvent } from "livekit-client";
import dynamic from "next/dynamic";
import type { DiagramGraph } from "visuals/react";
import {
  MAX_VISUAL_KEYPHRASES,
  MAX_VISUAL_KEYPHRASE_LENGTH,
  VISUAL_GENERATION_DEADLINE,
  type CallVisualOption,
} from "@/lib/call-visuals";
import type { KeyphraseRequest, KeyphraseResult } from "./keyphrase-worker";
import type { CallTranscriptLine } from "./use-shared-transcript";
import { useSharedVisualViewport } from "./use-shared-visual-viewport";
import styles from "./call.module.css";

const ConceptDiagram = dynamic(() => import("visuals/react").then((module) => module.ConceptDiagram), {
  ssr: false,
  loading: () => <p role="status">Loading visual…</p>,
});
const participantEvents = [RoomEvent.ParticipantAttributesChanged, RoomEvent.ParticipantNameChanged];
const extractionError = "Could not extract keyphrases. You can add your own below.";

type Phrase = { text: string; selected: boolean };

function normalize(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

function readVisual(metadata?: string): { graph: DiagramGraph; id?: string; graphKey: string } | undefined {
  if (!metadata) return;
  try {
    const { visual, visualId } = JSON.parse(metadata);
    if (typeof visual?.title === "string" && Array.isArray(visual.nodes) && Array.isArray(visual.edges)) {
      const id = typeof visualId === "string" && visualId ? visualId : undefined;
      return { graph: visual, id, graphKey: id ?? JSON.stringify(visual) };
    }
  } catch {
    // Rooms may have metadata from another LiveKit integration.
  }
}

function SharedVisual({ graph, id, graphKey }: NonNullable<ReturnType<typeof readVisual>>) {
  const viewportProps = useSharedVisualViewport(id, graphKey);

  return <div className={styles.sharedGraph}>
    <ConceptDiagram graph={graph} height="clamp(18rem, 52vh, 30rem)" {...viewportProps} />
  </div>;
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
  const sharedVisual = useMemo(() => readVisual(metadata), [metadata]);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const worker = useRef<Worker | null>(null);
  const extractionId = useRef(0);
  const pendingExtraction = useRef<number | undefined>(undefined);
  const pendingRequest = useRef<AbortController | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [pending, setPending] = useState<"generate" | "share">();
  const [options, setOptions] = useState<CallVisualOption[]>([]);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [phrases, setPhrases] = useState<Phrase[]>([]);
  const [input, setInput] = useState("");
  const preview = options[previewIndex];
  const busy = Boolean(pending);
  const selected = phrases.filter((phrase) => phrase.selected);
  const atLimit = selected.length >= MAX_VISUAL_KEYPHRASES;

  useEffect(() => () => {
    worker.current?.terminate();
    worker.current = null;
    pendingRequest.current?.abort();
  }, []);

  useEffect(() => {
    if (options.length) heading.current?.focus();
  }, [options]);

  function extractionFailed() {
    if (pendingExtraction.current === undefined) return;
    pendingExtraction.current = undefined;
    setExtracting(false);
    setMessage(extractionError);
  }

  function getWorker() {
    if (worker.current) return worker.current;

    // LiteRT loads its WASM bootstrap with importScripts in a classic worker.
    const instance = new Worker(new URL("./keyphrase-worker.ts", import.meta.url));
    function workerFailed() {
      if (worker.current !== instance) return;
      instance.terminate();
      worker.current = null;
      extractionFailed();
    }

    instance.onmessage = ({ data }: MessageEvent<KeyphraseResult>) => {
      if (worker.current !== instance) return;
      if ("error" in data) {
        if (data.id === undefined || data.id === pendingExtraction.current) workerFailed();
        return;
      }
      if (data.id !== pendingExtraction.current) return;
      pendingExtraction.current = undefined;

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
    return instance;
  }

  const prepareKeyphrases = useEffectEvent(() => {
    try {
      getWorker();
    } catch (error) {
      console.warn("Could not start the call keyphrase worker.", error);
    }
  });
  useEffect(() => {
    if (connected) prepareKeyphrases();
  }, [connected]);

  function openPicker() {
    if (!connected || !dialog.current || dialog.current.open || pendingRequest.current) return;
    const id = ++extractionId.current;
    const transcript = lines.slice(-40).map((line) => line.text).join("\n").slice(-8192);
    pendingExtraction.current = transcript ? id : undefined;
    setPhrases([]);
    setInput("");
    setOptions([]);
    setPreviewIndex(0);
    setMessage("");
    setError("");
    setExtracting(Boolean(transcript));
    dialog.current.showModal();

    if (!transcript) {
      setMessage("The call has no transcript yet. You can add your own keyphrases below.");
      return;
    }

    try {
      getWorker().postMessage({ id, transcript } satisfies KeyphraseRequest);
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

  async function submitVisual(payload: { keywords: string[] } | Pick<CallVisualOption, "graph" | "selection">) {
    if (!connected || pendingRequest.current) return;
    const generating = "keywords" in payload;
    const controller = new AbortController();
    pendingRequest.current = controller;
    setPending(generating ? "generate" : "share");
    setError("");

    try {
      const response = await fetch(`/api/calls/${roomId}/visual`, {
        method: generating ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        const fallback = generating ? "Could not create the visual options." : "Could not share the visual.";
        setError(typeof result?.error === "string" ? result.error : `${fallback} Try again.`);
        return;
      }

      if (generating) {
        const result: { options: CallVisualOption[] } = await response.json();
        setPreviewIndex(0);
        setOptions(result.options);
      } else {
        dialog.current?.close();
      }
    } catch {
      if (!controller.signal.aborted) setError("Could not reach the visual service. Try again.");
    } finally {
      pendingRequest.current = null;
      if (!controller.signal.aborted) setPending(undefined);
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
      {sharedVisual && <SharedVisual key={sharedVisual.graphKey} {...sharedVisual} />}

      <dialog
        className={styles.visualDialog}
        ref={dialog}
        aria-labelledby="visual-dialog-title"
        onCancel={(event) => { if (pendingRequest.current) event.preventDefault(); }}
      >
        <div className={styles.visualDialogHeader}>
          <h2 id="visual-dialog-title" ref={heading} tabIndex={-1}>
            {preview ? "Choose a visual" : "Create a visual"}
          </h2>
          <button type="button" onClick={() => dialog.current?.close()} disabled={busy}>Close</button>
        </div>
        {preview ? (
          <>
            <div className={styles.visualOptions} role="group" aria-label="Visual options">
              {options.map(({ label, graph }, index) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={index === previewIndex}
                  disabled={busy}
                  onClick={() => setPreviewIndex(index)}
                >
                  <strong>{label}</strong>
                  <span>{graph.title}</span>
                </button>
              ))}
            </div>
            <div className={styles.sharedGraph} role="region" aria-label={`${preview.label} preview`}>
              <ConceptDiagram key={preview.label} graph={preview.graph} height="clamp(13rem, 43dvh, 24rem)" />
            </div>
            {error && <p role="alert">{error}</p>}
            <div className={styles.previewActions}>
              <button
                type="button"
                onClick={() => { setOptions([]); setError(""); }}
                disabled={busy}
              >Back to keyphrases</button>
              <button
                type="button"
                className={styles.generateButton}
                disabled={!connected || busy}
                onClick={() => submitVisual({ graph: preview.graph, selection: preview.selection })}
              >{pending === "share" ? "Sharing visual…" : "Share this visual"}</button>
            </div>
          </>
        ) : extracting ? <p role="status">Extracting keyphrases from the call…</p> : (
          <>
            <p role="status">{message || "Select the keyphrases you want to include."}</p>
            {phrases.length > 0 && (
              <div className={styles.phraseList} role="group" aria-label="Keyphrases">
                {phrases.map(({ text, selected }) => (
                  <button
                    type="button"
                    key={text}
                    aria-pressed={selected}
                    disabled={busy || (!selected && atLimit)}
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
                  disabled={busy || atLimit}
                />
                <button type="submit" disabled={!input.trim() || busy || atLimit}>Add</button>
              </div>
            </form>
            {atLimit && <p role="status">You can use up to {MAX_VISUAL_KEYPHRASES} keyphrases.</p>}
            {error && <p role="alert">{error}</p>}
            <button
              type="button"
              className={styles.generateButton}
              disabled={!connected || !selected.length || busy}
              onClick={() => submitVisual({ keywords: selected.map(({ text }) => text) })}
            >
              {pending === "generate" ? "Creating options…" : "Generate visual"}
            </button>
            {pending === "generate" && <p className={styles.visualStatus} role="status">Creating three visual options…</p>}
          </>
        )}
      </dialog>
    </section>
  );
}
