import { useCallback, useEffect, useRef, useState } from "react";
import { useRoomContext } from "@livekit/components-react";
import { ConnectionState, RoomEvent, type ByteStreamHandler, type Participant, type Room } from "livekit-client";
import type { DiagramViewport } from "visuals/react";
import * as Y from "yjs";

const UPDATE_INTERVAL_MS = 80;
const MAX_MESSAGE_BYTES = 1024 * 1024;
const SYNC_REQUEST = 0;
const UPDATE = 1;
const SYNC_REPLY_REQUEST = 2;
const REMOTE = Symbol("LiveKit viewport update");

function isViewport(value: unknown): value is DiagramViewport {
  if (!value || typeof value !== "object") return false;
  const { centerX, centerY, zoom } = value as Partial<DiagramViewport>;
  return typeof centerX === "number" && Math.abs(centerX) <= 1e9 &&
    typeof centerY === "number" && Math.abs(centerY) <= 1e9 &&
    typeof zoom === "number" && Number.isFinite(zoom) && zoom > 0;
}

function connectViewport(room: Room, id: string, onViewport: (viewport: DiagramViewport) => void) {
  const topic = `call-visual-viewport:${id}`;
  const doc = new Y.Doc();
  const view = doc.getMap<DiagramViewport>("view");
  const lifetime = new AbortController();
  let pending: DiagramViewport | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastCommit = -Infinity;

  function send(type: number, bytes: Uint8Array, identity?: string) {
    if (room.state !== ConnectionState.Connected || bytes.byteLength >= MAX_MESSAGE_BYTES) return;
    const message = new Uint8Array(bytes.byteLength + 1);
    message[0] = type;
    message.set(bytes, 1);
    void room.localParticipant.sendBytes(message, {
      topic,
      destinationIdentities: identity ? [identity] : undefined,
    }).catch((error) => console.warn("Could not sync the call visual viewport.", error));
  }

  function requestSync() {
    if (room.remoteParticipants.size) send(SYNC_REQUEST, Y.encodeStateVector(doc));
  }

  function syncWithParticipant(participant: Participant) {
    if (participant !== room.localParticipant) send(SYNC_REQUEST, Y.encodeStateVector(doc), participant.identity);
  }

  const receive: ByteStreamHandler = async (reader, { identity }) => {
    const { size } = reader.info;
    if (!size || size < 2 || size > MAX_MESSAGE_BYTES || !identity) return;

    try {
      const signal = AbortSignal.any([lifetime.signal, AbortSignal.timeout(10_000)]);
      const chunks = await reader.readAll({ signal });
      if (lifetime.signal.aborted) return;
      const message = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) {
        message.set(chunk, offset);
        offset += chunk.byteLength;
      }
      if (offset !== size) return;

      const type = message[0];
      const bytes = message.subarray(1);
      if (type === UPDATE) {
        Y.applyUpdate(doc, bytes, REMOTE);
      } else if (type === SYNC_REQUEST || type === SYNC_REPLY_REQUEST) {
        send(UPDATE, Y.encodeStateAsUpdate(doc, bytes), identity);
        // Pull in both directions so edits made during a reconnect also reach the other peers.
        if (type === SYNC_REQUEST) send(SYNC_REPLY_REQUEST, Y.encodeStateVector(doc), identity);
      }
    } catch {
      // A participant can disconnect mid-stream or send a malformed update.
    }
  };

  view.observe((event) => {
    if (!event.keysChanged.has("viewport")) return;
    const viewport = view.get("viewport");
    if (isViewport(viewport)) onViewport(viewport);
  });
  doc.on("update", (bytes: Uint8Array, origin: unknown) => {
    if (origin !== REMOTE) send(UPDATE, bytes);
  });
  room.registerByteStreamHandler(topic, receive);
  room.on(RoomEvent.Connected, requestSync)
    .on(RoomEvent.Reconnected, requestSync)
    .on(RoomEvent.ParticipantActive, syncWithParticipant);
  requestSync();

  function commit() {
    clearTimeout(timer);
    timer = undefined;
    if (!pending) return;
    const next = pending;
    pending = undefined;
    const current = view.get("viewport");
    if (current?.centerX === next.centerX && current.centerY === next.centerY && current.zoom === next.zoom) return;
    lastCommit = performance.now();
    view.set("viewport", next);
  }

  return {
    update(viewport: DiagramViewport, finished: boolean) {
      if (!isViewport(viewport)) return;
      pending = viewport;
      const delay = UPDATE_INTERVAL_MS - (performance.now() - lastCommit);
      if (finished || delay <= 0) commit();
      else timer ??= setTimeout(commit, delay);
    },
    destroy() {
      lifetime.abort();
      clearTimeout(timer);
      room.off(RoomEvent.Connected, requestSync)
        .off(RoomEvent.Reconnected, requestSync)
        .off(RoomEvent.ParticipantActive, syncWithParticipant);
      room.unregisterByteStreamHandler(topic);
      doc.destroy();
    },
  };
}

export function useSharedVisualViewport(visualId: string | undefined, graphKey: string) {
  const room = useRoomContext();
  const [viewport, setViewport] = useState<DiagramViewport>();
  const connection = useRef<ReturnType<typeof connectViewport>>(null);

  useEffect(() => {
    let active = true;
    if (visualId) {
      connection.current = connectViewport(room, visualId, setViewport);
    } else {
      // Older rooms only stored the graph. Give peers a common ID for that visual.
      void crypto.subtle.digest("SHA-256", new TextEncoder().encode(graphKey)).then((buffer) => {
        if (!active) return;
        const hash = Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");
        connection.current = connectViewport(room, `legacy-${hash}`, setViewport);
      }).catch((error) => console.warn("Could not identify the shared call visual.", error));
    }

    return () => {
      active = false;
      connection.current?.destroy();
      connection.current = null;
    };
  }, [graphKey, room, visualId]);

  const onViewportChange = useCallback((next: DiagramViewport, finished: boolean) => {
    connection.current?.update(next, finished);
  }, []);

  return { viewport, onViewportChange };
}
