import { ConnectionState, RoomEvent, type ByteStreamHandler, type Participant, type Room } from "livekit-client";
import * as Y from "yjs";

const SYNC_REQUEST = 0;
const UPDATE = 1;
const SYNC_REPLY_REQUEST = 2;
const REMOTE = Symbol("LiveKit document update");

export function connectLiveKitDocument(room: Room, topic: string, doc: Y.Doc, maxMessageBytes: number) {
  const lifetime = new AbortController();

  function send(type: number, bytes: Uint8Array, identity?: string) {
    if (room.state !== ConnectionState.Connected) return;
    if (bytes.byteLength >= maxMessageBytes) {
      console.warn(`The call document for ${topic} exceeded its sync limit.`);
      return;
    }

    const message = new Uint8Array(bytes.byteLength + 1);
    message[0] = type;
    message.set(bytes, 1);
    void room.localParticipant.sendBytes(message, {
      topic,
      destinationIdentities: identity ? [identity] : undefined,
    }).catch((error) => console.warn(`Could not sync the call document for ${topic}.`, error));
  }

  function requestSync() {
    if (room.remoteParticipants.size) send(SYNC_REQUEST, Y.encodeStateVector(doc));
  }

  function syncWithParticipant(participant: Participant) {
    if (participant !== room.localParticipant) send(SYNC_REQUEST, Y.encodeStateVector(doc), participant.identity);
  }

  const receive: ByteStreamHandler = async (reader, { identity }) => {
    const { size } = reader.info;
    if (!size || size < 2 || size > maxMessageBytes || !identity) return;

    try {
      const signal = AbortSignal.any([lifetime.signal, AbortSignal.timeout(30_000)]);
      const message = new Uint8Array(size);
      let offset = 0;
      for await (const chunk of reader.withAbortSignal(signal)) {
        if (offset + chunk.byteLength > size) return;
        message.set(chunk, offset);
        offset += chunk.byteLength;
      }
      if (offset !== size || lifetime.signal.aborted) return;

      const type = message[0];
      const bytes = message.subarray(1);
      if (type === UPDATE) {
        Y.applyUpdate(doc, bytes, REMOTE);
      } else if (type === SYNC_REQUEST || type === SYNC_REPLY_REQUEST) {
        send(UPDATE, Y.encodeStateAsUpdate(doc, bytes), identity);
        // Exchange state in both directions so peers also share edits made while reconnecting.
        if (type === SYNC_REQUEST) send(SYNC_REPLY_REQUEST, Y.encodeStateVector(doc), identity);
      }
    } catch {
      // A participant can disconnect mid-stream or send a malformed update.
    }
  };

  function onUpdate(bytes: Uint8Array, origin: unknown) {
    if (origin !== REMOTE && room.remoteParticipants.size) send(UPDATE, bytes);
  }

  doc.on("update", onUpdate);
  room.registerByteStreamHandler(topic, receive);
  room.on(RoomEvent.Connected, requestSync)
    .on(RoomEvent.Reconnected, requestSync)
    .on(RoomEvent.ParticipantActive, syncWithParticipant);
  requestSync();

  return () => {
    lifetime.abort();
    room.off(RoomEvent.Connected, requestSync)
      .off(RoomEvent.Reconnected, requestSync)
      .off(RoomEvent.ParticipantActive, syncWithParticipant);
    room.unregisterByteStreamHandler(topic);
    doc.off("update", onUpdate);
  };
}
