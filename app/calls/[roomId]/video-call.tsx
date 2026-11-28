"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  ControlBar,
  GridLayout,
  LiveKitRoom,
  ParticipantTile,
  RoomAudioRenderer,
  StartAudio,
  useTracks,
} from "@livekit/components-react";
import { Track } from "livekit-client";
import { CallIde } from "./call-ide";
import { CallTranscript } from "./call-transcript";
import { CallVisual } from "./call-visual";
import { CallWhiteboard, type CallWhiteboardHandle } from "./call-whiteboard";
import { useSharedTranscript } from "./use-shared-transcript";
import styles from "./call.module.css";

type ConnectionDetails = { serverUrl: string; token: string };

async function requestConnection(roomId: string, signal?: AbortSignal): Promise<ConnectionDetails | { error: string }> {
  try {
    const response = await fetch(`/api/calls/${roomId}/token`, { method: "POST", signal });
    const data: ConnectionDetails | { error: string } = await response.json();
    if (response.ok && "token" in data) return data;
    return { error: "error" in data ? data.error : "Could not join the call." };
  } catch {
    return { error: "Could not reach the call service. Try again." };
  }
}

export function VideoCall({ roomId, autoJoin }: { roomId: string; autoJoin: boolean }) {
  const [connection, setConnection] = useState<ConnectionDetails>();
  const [joining, setJoining] = useState(autoJoin);
  const [error, setError] = useState("");
  const [copyStatus, setCopyStatus] = useState("");

  function joinCall(signal?: AbortSignal) {
    void requestConnection(roomId, signal).then((data) => {
      if (signal?.aborted) return;
      if ("error" in data) setError(data.error);
      else setConnection(data);
      setJoining(false);
    });
  }

  function joinFromButton() {
    setError("");
    setJoining(true);
    joinCall();
  }

  const joinAutomatically = useEffectEvent(joinCall);
  useEffect(() => {
    if (!autoJoin) return;
    const controller = new AbortController();
    joinAutomatically(controller.signal);
    return () => controller.abort();
  }, [autoJoin, roomId]);

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopyStatus("Invite link copied.");
    } catch {
      setCopyStatus("Copy the invite link from your browser’s address bar.");
    }
  }

  return (
    <>
      <div className={styles.actions}>
        {!connection && (
          <button type="button" onClick={joinFromButton} disabled={joining}>
            {joining ? "Joining…" : "Join call"}
          </button>
        )}
        {!autoJoin && <button type="button" onClick={copyInvite}>Copy invite link</button>}
        {copyStatus && <span role="status">{copyStatus}</span>}
      </div>
      {error && <p role="alert">{error}</p>}
      {connection && (
        <LiveKitRoom
          className={styles.room}
          data-lk-theme="default"
          serverUrl={connection.serverUrl}
          token={connection.token}
          connect
          onDisconnected={() => setConnection(undefined)}
          onError={() => {
            setError("Could not connect to the call. Try joining again.");
            setConnection(undefined);
          }}
        >
          <CallMedia
            roomId={roomId}
            onDeviceError={() => {
              setError("Could not open your camera or microphone. Check your device permissions.");
            }}
          />
        </LiveKitRoom>
      )}
    </>
  );
}

function CallMedia({ roomId, onDeviceError }: { roomId: string; onDeviceError: () => void }) {
  const tracks = useTracks([{ source: Track.Source.Camera, withPlaceholder: true }]);
  const { lines, completeLine, updateDraft, collectTranscripts } = useSharedTranscript();
  const whiteboard = useRef<CallWhiteboardHandle>(null);

  return (
    <>
      <GridLayout className={styles.grid} tracks={tracks}>
        <ParticipantTile />
      </GridLayout>
      <RoomAudioRenderer />
      <StartAudio label="Enable call audio" />
      <ControlBar
        controls={{ screenShare: false, chat: false, settings: false }}
        onDeviceError={onDeviceError}
      />
      <CallWhiteboard ref={whiteboard} />
      <CallIde />
      <CallVisual roomId={roomId} collectTranscripts={collectTranscripts} whiteboard={whiteboard} />
      <CallTranscript lines={lines} onLineCompleted={completeLine} onDraftChanged={updateDraft} />
    </>
  );
}
