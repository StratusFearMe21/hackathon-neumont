"use client";

import { useState, type SubmitEvent } from "react";
import { authClient } from "@/lib/auth/client";
import { isCallId } from "@/lib/calls";

export function AuthForm() {
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const action = creatingAccount ? "Create account" : "Sign in";

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const email = String(fields.get("email") ?? "").trim();
    const password = String(fields.get("password") ?? "");
    const callId = new URLSearchParams(window.location.search).get("call");
    const destination = callId && isCallId(callId) ? `/calls/${callId}` : "/account";
    setPending(true);
    setError("");
    setNotice("");

    try {
      const result = creatingAccount
        ? await authClient.signUp.email({
            name: String(fields.get("name") ?? "").trim(),
            email,
            password,
            callbackURL: destination,
          })
        : await authClient.signIn.email({ email, password });

      if (result.error) {
        setError(result.error.message || "Authentication failed. Try again.");
      } else if (creatingAccount && !result.data?.token) {
        setCreatingAccount(false);
        setNotice("Check your email to verify your account, then sign in.");
      } else {
        window.location.replace(destination);
      }
    } catch {
      setError("Unable to reach Neon Auth. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form method="post" onSubmit={submit} className="account-stack">
      <h2>{action}</h2>
      {creatingAccount && (
        <label>
          Name
          <input name="name" autoComplete="name" required />
        </label>
      )}
      <label>
        Email
        <input name="email" type="email" autoComplete="email" required />
      </label>
      <label>
        Password
        <input
          name="password"
          type="password"
          autoComplete={creatingAccount ? "new-password" : "current-password"}
          minLength={creatingAccount ? 8 : undefined}
          required
        />
      </label>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      <button type="submit" disabled={pending}>
        {pending ? "Please wait…" : action}
      </button>
      <button
        type="button"
        disabled={pending}
        className="account-link"
        onClick={() => {
          setError("");
          setNotice("");
          setCreatingAccount(!creatingAccount);
        }}
      >
        {creatingAccount ? "Back to sign in" : "Create an account"}
      </button>
    </form>
  );
}
