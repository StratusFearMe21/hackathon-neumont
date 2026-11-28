"use client";

import { useSyncExternalStore } from "react";
import type { CoachStatus } from "@/lib/dashboard/types";

const key = "coach-call-availability";
let storedInMemory: string | null = null;
let audioContext: AudioContext | undefined;

function subscribe(onChange: () => void) {
  window.addEventListener(key, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(key, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function read() {
  try { return localStorage.getItem(key); } catch { return storedInMemory; }
}

export function useCoachCallPreference(): { coachId: string; status: CoachStatus } | undefined {
  const value = useSyncExternalStore(subscribe, read, () => null);
  if (!value) return;
  const [coachId, status] = value.split(":");
  if (status === "live" || status === "busy" || status === "offline") return { coachId, status };
}

export function saveCoachCallPreference(coachId: string, status: CoachStatus) {
  storedInMemory = `${coachId}:${status}`;
  try { localStorage.setItem(key, storedInMemory); } catch { /* Use the in-memory preference for this page. */ }
  window.dispatchEvent(new Event(key));
}

export function enableCoachRingtone() {
  if (typeof AudioContext === "undefined") return;
  try {
    audioContext ??= new AudioContext();
    if (audioContext.state !== "running") void audioContext.resume().catch(() => undefined);
  } catch {
    // The incoming call dialog is available even if sound is blocked.
  }
}

export function playCoachRingtone() {
  if (!audioContext || audioContext.state !== "running") return;
  const context = audioContext;

  for (const delay of [0, 0.32]) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = context.currentTime + delay;
    oscillator.frequency.value = 520;
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(0.13, start + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.25);
  }
}
