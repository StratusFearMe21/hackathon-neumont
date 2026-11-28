import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocalParticipant } from "@livekit/components-react";
import type { SttWorkerHost, TranscriptEvent, TranscriptLine } from "@moonshine-ai/moonshine-wasm";
import type { CallTranscriptLine } from "./use-shared-transcript";
import styles from "./call.module.css";

const MODEL_ID = "local-microphone";

export function CallTranscript({
  lines,
  onLineCompleted,
  onDraftChanged,
}: {
  lines: CallTranscriptLine[];
  onLineCompleted: (text: string) => void;
  onDraftChanged: (text: string) => void;
}) {
  const { isMicrophoneEnabled, microphoneTrack } = useLocalParticipant();
  const track = isMicrophoneEnabled ? microphoneTrack?.audioTrack?.mediaStreamTrack : undefined;
  const [worker, setWorker] = useState<SttWorkerHost | null>();
  const [failedTrack, setFailedTrack] = useState<MediaStreamTrack>();
  const [draft, setDraft] = useState<{ streamId: string; line: TranscriptLine }>();
  const viewport = useRef<HTMLDivElement>(null);
  const followTranscript = useRef(true);

  useLayoutEffect(() => {
    onDraftChanged(draft?.line.text ?? "");
  }, [draft, onDraftChanged]);

  useEffect(() => {
    let disposed = false;
    let host: SttWorkerHost | undefined;

    async function loadModel() {
      try {
        if (!window.crossOriginIsolated) {
          throw new Error("Moonshine requires a cross-origin-isolated page.");
        }

        // Keep the native module URLs so Moonshine can load its worker and WASM siblings.
        const url = new URL("/moonshine/index.js", window.location.origin).href;
        const moonshine: typeof import("@moonshine-ai/moonshine-wasm") = await import(
          /* webpackIgnore: true */ /* turbopackIgnore: true */ url
        );
        if (disposed) return;

        host = new moonshine.SttWorkerHost();
        await host.loadTranscriber({
          transcriberId: MODEL_ID,
          modelArch: moonshine.ModelArch.TinyStreaming,
          source: { kind: "catalog", language: "en" },
        });
        if (!disposed) setWorker(host);
      } catch (error) {
        host?.close();
        if (!disposed) {
          console.warn("Could not load call transcription.", error);
          setWorker(null);
        }
      }
    }

    void loadModel();
    return () => {
      disposed = true;
      host?.close();
    };
  }, []);

  useEffect(() => {
    if (!worker || !track) return;
    const host = worker;
    const microphone = track;
    const streamId = crypto.randomUUID();
    let active = true;
    let context: AudioContext | undefined;
    let source: MediaStreamAudioSourceNode | undefined;
    let worklet: AudioWorkletNode | undefined;
    let streamCreated = false;
    let streamStarted = false;

    function stopCapture() {
      if (active) {
        active = false;
        source?.disconnect();
        worklet?.disconnect();
        worklet?.port.close();
        void context?.close().catch(() => undefined);
      }

      if (streamCreated) {
        streamCreated = false;
        const flush = streamStarted ? host.stop(streamId) : Promise.resolve();
        void flush.catch(() => undefined)
          .then(() => host.closeStream(streamId))
          .catch(() => undefined)
          .finally(() => setDraft((current) => current?.streamId === streamId ? undefined : current));
      }
    }

    function fail(error: unknown) {
      if (!active) return;
      console.warn("Could not transcribe the call microphone.", error);
      setFailedTrack(microphone);
      stopCapture();
    }

    function showDraft({ line }: TranscriptEvent) {
      if (active && !line.isComplete) setDraft({ streamId, line });
    }

    async function startCapture() {
      try {
        context = new AudioContext({ sampleRate: 16000 });
        await context.audioWorklet.addModule("/transcript-audio-worklet.js");
        await context.resume();
        if (!active) return;

        await host.createStream(MODEL_ID, streamId);
        streamCreated = true;
        if (!active) {
          stopCapture();
          return;
        }

        host.setListener(streamId, {
          onLineStarted: showDraft,
          onLineTextChanged: showDraft,
          onLineCompleted: ({ line }) => {
            setDraft((current) =>
              current?.streamId === streamId && current.line.id === line.id ? undefined : current,
            );
            onLineCompleted(line.text);
          },
          onError: ({ error }) => fail(error),
        });
        streamStarted = true;
        await host.start(streamId);
        if (!active) return;

        source = context.createMediaStreamSource(new MediaStream([microphone]));
        worklet = new AudioWorkletNode(context, "call-transcript-audio", {
          channelCount: 1,
          channelCountMode: "explicit",
          numberOfOutputs: 0,
        });
        const sampleRate = context.sampleRate;
        worklet.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
          if (active && microphone.enabled && microphone.readyState === "live") {
            host.addAudio(streamId, data, sampleRate);
          }
        };
        source.connect(worklet);
        setFailedTrack(undefined);
      } catch (error) {
        fail(error);
      }
    }

    void startCapture();
    return stopCapture;
  }, [track, worker, onLineCompleted]);

  useEffect(() => {
    if (followTranscript.current && viewport.current) {
      viewport.current.scrollTop = viewport.current.scrollHeight;
    }
  }, [lines, draft]);

  let status = "Listening to your microphone. Completed lines are shared with the call.";
  if (worker === null) {
    status = "Microphone transcription is unavailable. Rejoin the call to try again.";
  } else if (!worker) {
    status = "Loading transcription for your microphone…";
  } else if (!track) {
    status = "Unmute your microphone to start transcribing.";
  } else if (failedTrack === track) {
    status = "Could not transcribe. Mute and unmute your microphone to try again.";
  }

  return (
    <section className={styles.transcript} aria-label="Live transcript">
      <h2>Live transcript</h2>
      <p className={styles.transcriptStatus} role="status">{status}</p>
      <div
        className={styles.transcriptViewport}
        ref={viewport}
        onScroll={({ currentTarget }) => {
          followTranscript.current =
            currentTarget.scrollHeight - currentTarget.scrollTop - currentTarget.clientHeight < 24;
        }}
      >
        <div role="log" aria-label="Completed transcript lines">
          {lines.map((line) => (
            <p key={line.id}><strong>{line.speaker}</strong> {line.text}</p>
          ))}
        </div>
        {draft?.line.text && <p className={styles.transcriptDraft}>{draft.line.text}</p>}
      </div>
    </section>
  );
}
