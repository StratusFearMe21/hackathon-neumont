import { ConnectionState, RoomEvent, type ByteStreamHandler, type Participant, type Room } from "livekit-client";
import { applyAwarenessUpdate, Awareness, encodeAwarenessUpdate, removeAwarenessStates } from "y-protocols/awareness";
import * as Y from "yjs";

const CODE_TOPIC = "call-ide";
const PRESENCE_TOPIC = "call-ide-presence";
const MAX_CODE_MESSAGE_BYTES = 8 * 1024 * 1024;
const MAX_PRESENCE_MESSAGE_BYTES = 2048;
const PRESENCE_INTERVAL_MS = 50;
const REMOTE = Symbol("LiveKit IDE update");
const SYNC_REQUEST = 0;
const UPDATE = 1;
const SYNC_REPLY_REQUEST = 2;

export const languages = {
  java: "Java",
  javascript: "JavaScript",
  typescript: "TypeScript",
  python: "Python",
  plaintext: "Plain text",
} as const;

export type IdeLanguage = keyof typeof languages;

export type SharedIde = {
  room: Room;
  text: Y.Text;
  undoManager: Y.UndoManager;
  awareness: Awareness;
  visible: boolean;
  setVisible: (visible: boolean) => void;
  language: IdeLanguage;
  setLanguage: (language: IdeLanguage) => void;
};

export function connectSharedIde(room: Room, onChange: (ide: SharedIde) => void) {
  const lifetime = new AbortController();
  const doc = new Y.Doc();
  const text = doc.getText("code");
  const settings = doc.getMap("settings");
  const undoManager = new Y.UndoManager(text, { trackedOrigins: new Set() });
  const awareness = new Awareness(doc);
  const presenceClients = new Map<string, Set<number>>();
  let presenceTimer: ReturnType<typeof setTimeout> | undefined;

  function publishState() {
    const language = settings.get("language");
    onChange({
      room,
      text,
      undoManager,
      awareness,
      visible: settings.get("visible") === true,
      setVisible: (visible) => settings.set("visible", visible),
      language: typeof language === "string" && Object.hasOwn(languages, language) ? language as IdeLanguage : "java",
      setLanguage: (next) => settings.set("language", next),
    });
  }

  function send(type: number, bytes: Uint8Array, identity?: string) {
    if (room.state !== ConnectionState.Connected || bytes.byteLength >= MAX_CODE_MESSAGE_BYTES) return;
    const message = new Uint8Array(bytes.byteLength + 1);
    message[0] = type;
    message.set(bytes, 1);
    void room.localParticipant.sendBytes(message, {
      topic: CODE_TOPIC,
      destinationIdentities: identity ? [identity] : undefined,
    }).catch((error) => console.warn("Could not sync the call IDE.", error));
  }

  function sendPresence(identity?: string) {
    if (room.state !== ConnectionState.Connected || !room.remoteParticipants.size) return;
    const message = new Uint8Array(encodeAwarenessUpdate(awareness, [doc.clientID]));
    void room.localParticipant.publishData(message, {
      topic: PRESENCE_TOPIC,
      reliable: true,
      destinationIdentities: identity ? [identity] : undefined,
    }).catch((error) => console.warn("Could not share the IDE cursor.", error));
  }

  function requestSync() {
    const name = room.localParticipant.name?.slice(0, 80) || "Participant";
    awareness.setLocalStateField("name", name);
    if (room.remoteParticipants.size) send(SYNC_REQUEST, Y.encodeStateVector(doc));
  }

  function syncWithParticipant(participant: Participant) {
    if (participant !== room.localParticipant) {
      send(SYNC_REQUEST, Y.encodeStateVector(doc), participant.identity);
    }
  }

  const receiveCode: ByteStreamHandler = async (reader, { identity }) => {
    const { size } = reader.info;
    if (!size || size < 2 || size > MAX_CODE_MESSAGE_BYTES || !identity) return;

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
        sendPresence(identity);
        // Pull the other peer's changes too, including edits made during a reconnect.
        if (type === SYNC_REQUEST) send(SYNC_REPLY_REQUEST, Y.encodeStateVector(doc), identity);
      }
    } catch {
      // A participant can disconnect mid-stream or send a malformed update.
    }
  };

  function receivePresence(payload: Uint8Array, participant?: Participant, _kind?: unknown, topic?: string) {
    if (topic !== PRESENCE_TOPIC || !participant || payload.byteLength > MAX_PRESENCE_MESSAGE_BYTES) return;
    try {
      applyAwarenessUpdate(awareness, payload, participant.identity);
    } catch {
      // Ignore malformed presence messages.
    }
  }

  function presenceChanged(changes: { added: number[]; updated: number[] }, origin: unknown) {
    if (origin === "local") {
      presenceTimer ??= setTimeout(() => {
        presenceTimer = undefined;
        sendPresence();
      }, PRESENCE_INTERVAL_MS);
    } else if (typeof origin === "string" && room.remoteParticipants.has(origin)) {
      const clients = presenceClients.get(origin) ?? new Set<number>();
      for (const id of [...changes.added, ...changes.updated]) clients.add(id);
      presenceClients.set(origin, clients);
    }
  }

  function removePresence(participant: Participant) {
    const clients = presenceClients.get(participant.identity);
    if (clients) removeAwarenessStates(awareness, Array.from(clients), REMOTE);
    presenceClients.delete(participant.identity);
  }

  settings.observe(publishState);
  doc.on("update", (bytes: Uint8Array, origin: unknown) => {
    if (origin !== REMOTE && room.remoteParticipants.size) send(UPDATE, bytes);
  });
  awareness.on("update", presenceChanged);
  room.registerByteStreamHandler(CODE_TOPIC, receiveCode);
  room.on(RoomEvent.Connected, requestSync)
    .on(RoomEvent.Reconnected, requestSync)
    .on(RoomEvent.ParticipantActive, syncWithParticipant)
    .on(RoomEvent.ParticipantDisconnected, removePresence)
    .on(RoomEvent.DataReceived, receivePresence);
  publishState();
  requestSync();

  return () => {
    awareness.setLocalState(null);
    sendPresence();
    lifetime.abort();
    clearTimeout(presenceTimer);
    room.off(RoomEvent.Connected, requestSync)
      .off(RoomEvent.Reconnected, requestSync)
      .off(RoomEvent.ParticipantActive, syncWithParticipant)
      .off(RoomEvent.ParticipantDisconnected, removePresence)
      .off(RoomEvent.DataReceived, receivePresence);
    room.unregisterByteStreamHandler(CODE_TOPIC);
    settings.unobserve(publishState);
    awareness.off("update", presenceChanged);
    undoManager.destroy();
    doc.destroy();
  };
}
