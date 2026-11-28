"use client";

import { useState } from "react";
import { isAuthApiError } from "@neon/auth/next";
import { authClient } from "@/lib/auth/client";

export function SignOutButton() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    setPending(true);
    setError("");
    try {
      const { error } = await authClient.signOut();
      if (error) {
        setError(error.message || "Unable to sign out. Try again.");
      } else {
        window.location.replace("/");
      }
    } catch (error) {
      // The auth client throws on any non-2xx response, so surface its message
      // (wrong password, untrusted origin, server error) when it has one.
      setError(isAuthApiError(error) ? error.message : "Unable to reach Neon Auth. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <button type="button" onClick={signOut} disabled={pending}>
        {pending ? "Signing out…" : "Sign out"}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
