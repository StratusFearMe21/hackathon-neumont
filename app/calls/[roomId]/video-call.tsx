"use client";

import { useRef, useState } from "react";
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

export function VideoCall({ roomId }: { roomId: string }) {
  const [connection, setConnection] = useState<ConnectionDetails>();
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");
  const [copyStatus, setCopyStatus] = useState("");

  async function joinCall() {
    setError("");
    setJoining(true);
    try {
      const response = await fetch(`/api/calls/${roomId}/token`, { method: "POST" });
      const data: ConnectionDetails | { error: string } = await response.json();
      if (response.ok && "token" in data) {
        setConnection(data);
      } else {
        setError("error" in data ? data.error : "Could not join the call.");
      }
    } catch {
      setError("Could not reach the call service. Try again.");
    } finally {
      setJoining(false);
    }
  }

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
          <button type="button" onClick={joinCall} disabled={joining}>
            {joining ? "Joining…" : "Join call"}
          </button>
        )}
        <button type="button" onClick={copyInvite}>Copy invite link</button>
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
  const { lines, completeLine } = useSharedTranscript();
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
      <CallVisual roomId={roomId} lines={lines} whiteboard={whiteboard} />
      <CallTranscript lines={lines} onLineCompleted={completeLine} />
    </>
  );
}
