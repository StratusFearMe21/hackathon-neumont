import { useCallback, useEffect, useRef, useState } from "react";
import { useRoomContext } from "@livekit/components-react";
import { RoomEvent, type RemoteParticipant } from "livekit-client";

const TOPIC = "call-transcript";
const TRANSCRIPT_SNAPSHOT_METHOD = "call-transcript-snapshot";
const TRANSCRIPT_REQUEST_TIMEOUT = 3_000;
const MAX_RECENT_LINES = 40;
const MAX_TRANSCRIPT_LENGTH = 8192;
const MAX_LINE_LENGTH = 3000;
const MAX_LINE_BYTES = 12_000;

export type CallTranscriptLine = { id: string; speaker: string; text: string };
export type TranscriptSnapshots = { transcripts: string[]; missingParticipants: number };

function recentTranscript(lines: string[] = [], draft = "") {
  return [...lines, draft].join("\n").trim().slice(-MAX_TRANSCRIPT_LENGTH);
}

export function useSharedTranscript() {
  const room = useRoomContext();
  const [lines, setLines] = useState<CallTranscriptLine[]>([]);
  const recentLines = useRef(new Map<string, string[]>());
  const localDraft = useRef("");

  const append = useCallback((identity: string, speaker: string, text: string) => {
    const recent = recentLines.current.get(identity) ?? [];
    recent.push(text);
    if (recent.length > MAX_RECENT_LINES) recent.shift();
    recentLines.current.set(identity, recent);

    const line = { id: crypto.randomUUID(), speaker, text };
    setLines((current) => [...current, line]);
  }, []);

  const updateDraft = useCallback((text: string) => {
    localDraft.current = text.trim().slice(0, MAX_LINE_LENGTH);
  }, []);

  const getLocalTranscript = useCallback(() => {
    return recentTranscript(recentLines.current.get(room.localParticipant.identity), localDraft.current);
  }, [room]);

  useEffect(() => {
    const decoder = new TextDecoder();
    function receive(
      payload: Uint8Array,
      participant?: RemoteParticipant,
      _kind?: unknown,
      topic?: string,
    ) {
      if (topic !== TOPIC || !participant || payload.byteLength > MAX_LINE_BYTES) return;
      const text = decoder.decode(payload).trim();
      if (text && text.length <= MAX_LINE_LENGTH) append(participant.identity, participant.name || "Participant", text);
    }

    room.on(RoomEvent.DataReceived, receive);
    room.registerRpcMethod(TRANSCRIPT_SNAPSHOT_METHOD, async () => getLocalTranscript());
    return () => {
      room.off(RoomEvent.DataReceived, receive);
      room.unregisterRpcMethod(TRANSCRIPT_SNAPSHOT_METHOD);
    };
  }, [room, append, getLocalTranscript]);

  const completeLine = useCallback((transcript: string) => {
    const text = transcript.trim().slice(0, MAX_LINE_LENGTH);
    if (!text) return;
    append(room.localParticipant.identity, "You", text);
    void room.localParticipant.publishData(new TextEncoder().encode(text), {
      topic: TOPIC,
      reliable: true,
    }).catch((error) => console.warn("Could not share a call transcript line.", error));
  }, [room, append]);

  const collectTranscripts = useCallback(async (): Promise<TranscriptSnapshots> => {
    const local = getLocalTranscript();
    const peers = await Promise.all([...room.remoteParticipants.keys()].map(async (identity) => {
      try {
        const transcript = await room.localParticipant.performRpc({
          destinationIdentity: identity,
          method: TRANSCRIPT_SNAPSHOT_METHOD,
          payload: "",
          responseTimeout: TRANSCRIPT_REQUEST_TIMEOUT,
        });
        return { transcript: transcript.slice(-MAX_TRANSCRIPT_LENGTH).trim(), responded: true };
      } catch {
        return { transcript: recentTranscript(recentLines.current.get(identity)), responded: false };
      }
    }));

    return {
      transcripts: [local, ...peers.map(({ transcript }) => transcript)].filter(Boolean),
      missingParticipants: peers.filter(({ responded }) => !responded).length,
    };
  }, [room, getLocalTranscript]);

  return { lines, completeLine, updateDraft, collectTranscripts };
}
