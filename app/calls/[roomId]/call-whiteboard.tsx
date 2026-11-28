"use client";

import { useEffect, useId, useImperativeHandle, useRef, useState, type Ref } from "react";
import { useConnectionState, useRoomContext } from "@livekit/components-react";
import { ConnectionState, type Room } from "livekit-client";
import dynamic from "next/dynamic";
import type { Editor, TLRecord } from "tldraw";
import type { DiagramGraph } from "visuals/react";
import * as Y from "yjs";
import { connectLiveKitDocument } from "./livekit-document";
import type { WhiteboardViewport } from "./whiteboard-canvas";
import styles from "./call.module.css";

const WhiteboardCanvas = dynamic(() => import("./whiteboard-canvas"), {
  ssr: false,
  loading: () => <p role="status">Loading whiteboard…</p>,
});

type SharedWhiteboard = {
  room: Room;
  records: Y.Map<TLRecord | null>;
  viewports: Y.Map<WhiteboardViewport>;
  visible: boolean;
  hasOpened: boolean;
  setVisible: (visible: boolean) => void;
};

export type CallWhiteboardHandle = {
  shareDiagram: (graph: DiagramGraph, signal: AbortSignal) => Promise<HTMLElement>;
};

type PendingDiagram = {
  records: SharedWhiteboard["records"];
  insert: (editor: Editor, canvas: HTMLElement) => void;
  fail: (error: unknown) => void;
};

function connectWhiteboard(room: Room, onChange: (whiteboard: SharedWhiteboard) => void) {
  const doc = new Y.Doc();
  const records = doc.getMap<TLRecord | null>("records");
  const viewports = doc.getMap<WhiteboardViewport>("viewports");
  const settings = doc.getMap<boolean>("settings");
  let hasOpened = false;

  function publishState() {
    const visible = settings.get("visible") === true;
    hasOpened ||= visible;
    onChange({ room, records, viewports, visible, hasOpened, setVisible: (next) => settings.set("visible", next) });
  }

  settings.observe(publishState);
  const disconnect = connectLiveKitDocument(room, "call-whiteboard", doc, 64 * 1024 * 1024);
  publishState();

  return () => {
    disconnect();
    settings.unobserve(publishState);
    doc.destroy();
  };
}

export function CallWhiteboard({ ref }: { ref: Ref<CallWhiteboardHandle> }) {
  const room = useRoomContext();
  const connectionState = useConnectionState(room);
  const [whiteboard, setWhiteboard] = useState<SharedWhiteboard>();
  const [editor, setEditor] = useState<Editor>();
  const [pending, setPending] = useState<PendingDiagram>();
  const canvas = useRef<HTMLDivElement>(null);
  const board = whiteboard?.room === room ? whiteboard : undefined;
  const boardId = useId();

  useEffect(() => connectWhiteboard(room, setWhiteboard), [room]);

  useImperativeHandle(ref, () => ({
    async shareDiagram(graph, signal) {
      if (!board || connectionState !== ConnectionState.Connected) {
        throw new Error("The shared whiteboard is still connecting. Try again.");
      }
      const { drawDiagram } = await import("visuals/react");
      signal.throwIfAborted();

      return new Promise<HTMLElement>((resolve, reject) => {
        const ready = AbortSignal.any([signal, AbortSignal.timeout(15_000)]);
        const cancel = () => request.fail(new Error("Could not open the shared whiteboard. Try again."));
        let settled = false;
        function clearRequest() {
          settled = true;
          ready.removeEventListener("abort", cancel);
          setPending((current) => current === request ? undefined : current);
        }
        const request: PendingDiagram = {
          records: board.records,
          insert(instance, container) {
            if (settled || ready.aborted) return;
            instance.updateViewportScreenBounds(instance.getContainer());
            const id = drawDiagram(instance, graph);
            const bounds = instance.getShapePageBounds(id);
            if (bounds) instance.zoomToBounds(bounds, { targetZoom: 1, inset: 96 });
            clearRequest();
            resolve(container);
          },
          fail(error) {
            if (settled) return;
            clearRequest();
            reject(error);
          },
        };
        ready.addEventListener("abort", cancel, { once: true });
        setPending(request);
        board.setVisible(true);
      });
    },
  }), [board, connectionState]);

  useEffect(() => {
    if (!pending) return;
    if (board?.records !== pending.records || connectionState !== ConnectionState.Connected) {
      pending.fail(new Error("The call connection changed. Try again."));
      return;
    }
    if (!board.visible || !editor) return;
    const frame = requestAnimationFrame(() => {
      if (!canvas.current) return;
      try {
        pending.insert(editor, canvas.current);
      } catch (error) {
        pending.fail(error);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [board, connectionState, editor, pending]);

  return (
    <section className={styles.whiteboard} aria-label="Shared whiteboard">
      <button
        type="button"
        className={styles.visualButton}
        aria-expanded={board?.visible ?? false}
        aria-controls={boardId}
        disabled={!board || connectionState !== ConnectionState.Connected}
        onClick={() => board?.setVisible(!board.visible)}
      >
        {board?.visible ? "Hide whiteboard for everyone" : "Show whiteboard for everyone"}
      </button>
      <div id={boardId} ref={canvas} className={styles.whiteboardCanvas} hidden={!board?.visible}>
        {board?.hasOpened && (
          <WhiteboardCanvas records={board.records} viewports={board.viewports} onEditorChange={setEditor} />
        )}
      </div>
    </section>
  );
}
