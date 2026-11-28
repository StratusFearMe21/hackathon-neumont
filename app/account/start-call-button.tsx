"use client";

export function StartCallButton() {
  function startCall() {
    // A new document is required for the call's cross-origin isolation headers.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/calls/${crypto.randomUUID()}`);
  }

  return (
    <div>
      <button type="button" onClick={startCall}>
        Start video call
      </button>
    </div>
  );
}
