import { useCallback, useEffect, useState } from "react";
import { useRoomContext } from "@livekit/components-react";
import { RoomEvent, type RemoteParticipant } from "livekit-client";

const TOPIC = "call-transcript";
const MAX_LINE_LENGTH = 3000;
const MAX_LINE_BYTES = 12_000;

export type CallTranscriptLine = { id: string; speaker: string; text: string };

export function useSharedTranscript() {
  const room = useRoomContext();
  const [lines, setLines] = useState<CallTranscriptLine[]>([]);

  const append = useCallback((speaker: string, text: string) => {
    const line = { id: crypto.randomUUID(), speaker, text };
    setLines((current) => [...current, line]);
  }, []);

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
      if (text && text.length <= MAX_LINE_LENGTH) append(participant.name || "Participant", text);
    }

    room.on(RoomEvent.DataReceived, receive);
    return () => { room.off(RoomEvent.DataReceived, receive); };
  }, [room, append]);

  const completeLine = useCallback((transcript: string) => {
    const text = transcript.trim().slice(0, MAX_LINE_LENGTH);
    if (!text) return;
    append("You", text);
    void room.localParticipant.publishData(new TextEncoder().encode(text), {
      topic: TOPIC,
      reliable: true,
    }).catch((error) => console.warn("Could not share a call transcript line.", error));
  }, [room, append]);

  return { lines, completeLine };
}
