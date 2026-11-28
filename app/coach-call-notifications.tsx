"use client";

import { useEffect, useRef, useState } from "react";
import { sendCallCommand, type IncomingAssignmentCall } from "@/lib/assignment-calls";
import { assignmentCallPath } from "@/lib/calls";
import type { CoachStatus } from "@/lib/dashboard/types";
import { enableCoachRingtone, playCoachRingtone, saveCoachCallPreference, useCoachCallPreference } from "./coach-call-preferences";

export function CoachCallNotifications() {
  const preference = useCoachCallPreference();
  const coachId = preference?.status === "live" ? preference.coachId : undefined;
  const [incoming, setIncoming] = useState<(IncomingAssignmentCall & { coachId: string }) | null>(null);
  const [dismissedId, setDismissedId] = useState<string>();

  useEffect(() => {
    if (!coachId) return;
    const events = new EventSource(`/api/coach-calls?coachId=${encodeURIComponent(coachId)}`);
    let reconnectTimer: number | undefined;
    events.onmessage = (event: MessageEvent<string>) => {
      window.clearTimeout(reconnectTimer);
      const { status, incoming }: { status: CoachStatus; incoming: IncomingAssignmentCall | null } = JSON.parse(event.data);
      if (status !== "live") saveCoachCallPreference(coachId, status);
      setIncoming(incoming && { ...incoming, coachId });
    };
    events.onerror = () => {
      window.clearTimeout(reconnectTimer);
      if (events.readyState === EventSource.CLOSED) {
        setIncoming(null);
      } else {
        reconnectTimer = window.setTimeout(() => setIncoming(null), 6_000);
      }
    };

    document.addEventListener("pointerdown", enableCoachRingtone);
    document.addEventListener("keydown", enableCoachRingtone);
    return () => {
      events.close();
      window.clearTimeout(reconnectTimer);
      document.removeEventListener("pointerdown", enableCoachRingtone);
      document.removeEventListener("keydown", enableCoachRingtone);
    };
  }, [coachId]);

  if (!incoming || incoming.coachId !== coachId || incoming.id === dismissedId) return null;
  return <IncomingCallPrompt key={incoming.id} call={incoming} coachId={coachId} onDismiss={setDismissedId} />;
}

function IncomingCallPrompt({ call, coachId, onDismiss }: {
  call: IncomingAssignmentCall;
  coachId: string;
  onDismiss: (id: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    playCoachRingtone();
    const timer = window.setInterval(playCoachRingtone, 3_500);
    return () => {
      window.clearInterval(timer);
      element?.close();
    };
  }, []);

  async function respond(action: "accept" | "decline") {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      await sendCallCommand("/api/coach-calls", { action, coachId, id: call.id });
      if (action === "accept") {
        saveCoachCallPreference(coachId, "busy");
        window.location.assign(new URL(assignmentCallPath(call.id), window.location.origin).href);
      } else {
        onDismiss(call.id);
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not respond to the call.");
      setPending(false);
    }
  }

  return (
    <dialog
      className="incoming-coach-call account-panel"
      ref={dialog}
      role="alertdialog"
      aria-labelledby="incoming-coach-call-heading"
      onCancel={(event) => { event.preventDefault(); void respond("decline"); }}
    >
      <div className="account-stack">
        <h2 id="incoming-coach-call-heading">Incoming coaching call</h2>
        <p><strong>{call.callerName || "A student"}</strong> is asking for help with {call.assignmentName}.</p>
        <p>{call.classCode} · Section {call.section}</p>
        {error && <p role="alert">{error}</p>}
        <div className="incoming-coach-call-actions">
          <button type="button" onClick={() => void respond("accept")} disabled={pending}>Accept call</button>
          <button type="button" onClick={() => void respond("decline")} disabled={pending}>Decline</button>
        </div>
      </div>
    </dialog>
  );
}
