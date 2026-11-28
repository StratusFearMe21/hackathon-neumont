"use client";

import { useEffect, useRef, useState, type SubmitEvent } from "react";
import { sendCallCommand, type AssignmentCall } from "@/lib/assignment-calls";
import { assignmentCallPath, isRoomUuid } from "@/lib/calls";
import { MAX_GUEST_NAME_LENGTH, readGuestName } from "@/lib/magic-links";

type RequestState = {
  phase: "starting" | "ringing" | "finished";
  message: string;
  id?: string;
  error?: true;
};

const starting: RequestState = { phase: "starting", message: "Looking for a live coach…" };

function rememberAttempt(key: string) {
  const id = crypto.randomUUID();
  try {
    const existing = sessionStorage.getItem(key);
    if (existing && isRoomUuid(existing)) return existing;
    sessionStorage.setItem(key, id);
  } catch {
    // The current page can still make and retry the request without session storage.
  }
  return id;
}

function forgetAttempt(key: string) {
  try { sessionStorage.removeItem(key); } catch { /* Storage can be unavailable. */ }
}

function openCall(id: string) {
  // A full navigation applies the cross-origin isolation headers for the call.
  window.location.replace(new URL(assignmentCallPath(id), window.location.origin).href);
}

export function GuestAssignmentCall({ linkId }: { linkId: string }) {
  const [name, setName] = useState<string>();
  const [error, setError] = useState("");

  if (name) return <AssignmentCallRequest linkId={linkId} guestName={name} />;

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = readGuestName(new FormData(event.currentTarget).get("name"));
    if (name) {
      setName(name);
    } else {
      setError("Enter your name to call a coach.");
    }
  }

  return (
    <form method="post" onSubmit={submit} className="account-stack">
      <label>
        Your name
        <input name="name" autoComplete="name" maxLength={MAX_GUEST_NAME_LENGTH} required />
      </label>
      {error && <p role="alert">{error}</p>}
      <button type="submit">Call a coach</button>
    </form>
  );
}

export function AssignmentCallRequest({ linkId, guestName }: { linkId: string; guestName?: string }) {
  const [run, setRun] = useState(0);
  const [state, setState] = useState(starting);
  const attemptId = useRef<string>(undefined);
  const request = useRef<AbortController>(null);
  const key = guestName === undefined ? `assignment-call:${linkId}` : `assignment-guest-call:${linkId}`;

  useEffect(() => {
    const controller = new AbortController();
    request.current = controller;
    attemptId.current ??= rememberAttempt(key);
    const attempt = attemptId.current;
    let id: string | undefined;
    let timer: number | undefined;

    async function checkCall() {
      try {
        const start: Record<string, string> = { action: "start", linkId, attemptId: attempt };
        if (guestName !== undefined) start.name = guestName;
        const { call } = await sendCallCommand<{ call: AssignmentCall | null }>(
          "/api/assignment-calls", id ? { action: "poll", id } : start, controller.signal,
        );
        if (controller.signal.aborted) return;

        if (call?.state === "ringing") {
          id = call.id;
          setState({ phase: "ringing", id, message: "Ringing coaches for this class…" });
          timer = window.setTimeout(checkCall, 1_500);
          return;
        }

        forgetAttempt(key);
        attemptId.current = undefined;
        if (call?.state === "accepted") {
          openCall(call.id);
        } else {
          const message = call?.state === "cancelled" ? "Call request cancelled."
            : call ? "No coach answered this time."
            : "No live coaches are available for this class right now.";
          setState({ phase: "finished", message });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setState({ phase: "finished", message: error instanceof Error ? error.message : "Could not request a call.", error: true });
        }
      }
    }

    void checkCall();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [guestName, key, linkId, run]);

  async function cancel() {
    if (!state.id) return;
    request.current?.abort();
    setState({ phase: "starting", message: "Cancelling call request…" });

    try {
      const { call } = await sendCallCommand<{ call: AssignmentCall }>(
        "/api/assignment-calls", { action: "cancel", id: state.id },
      );
      forgetAttempt(key);
      attemptId.current = undefined;
      if (call.state === "accepted") {
        openCall(call.id);
      } else {
        setState({ phase: "finished", message: "Call request cancelled." });
      }
    } catch (error) {
      setState({ phase: "finished", message: error instanceof Error ? error.message : "Could not cancel the call.", error: true });
    }
  }

  return (
    <div className="account-stack">
      <p role={state.error ? "alert" : "status"}>{state.message}</p>
      {state.phase === "ringing" && <button type="button" onClick={() => void cancel()}>Cancel call</button>}
      {state.phase === "finished" && <button type="button" onClick={() => {
        setState(starting);
        setRun((current) => current + 1);
      }}>Try again</button>}
    </div>
  );
}
