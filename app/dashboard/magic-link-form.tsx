"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { MAX_CLASS_CODE_LENGTH } from "@/lib/class-codes";
import { magicLinkPath, MAX_ASSIGNMENT_NAME_LENGTH, MAX_SECTION_LENGTH } from "@/lib/magic-links";
import { createMagicLink } from "./magic-link-actions";
import styles from "./dashboard.module.css";

export function MagicLinkForm({ classCodes = [] }: { classCodes?: string[] }) {
  const [result, action, pending] = useActionState(createMagicLink, null);

  return (
    <section aria-labelledby="magic-link-heading" className={styles.card}>
      <h2 id="magic-link-heading">Create a magic link</h2>
      <form action={action} className={styles.form}>
        <div className={styles.magicLinkFields}>
          <label>
            Class code
            <input
              name="classCode"
              type="text"
              maxLength={MAX_CLASS_CODE_LENGTH}
              list={classCodes.length ? "magic-link-class-codes" : undefined}
              required
            />
          </label>
          {classCodes.length > 0 && (
            <datalist id="magic-link-class-codes">
              {classCodes.map((code) => <option value={code} key={code} />)}
            </datalist>
          )}
          <label>
            Assignment name
            <input name="assignmentName" type="text" maxLength={MAX_ASSIGNMENT_NAME_LENGTH} required />
          </label>
          <label>
            Section
            <input name="section" type="text" maxLength={MAX_SECTION_LENGTH} required />
          </label>
        </div>
        <div>
          <button type="submit" className={styles.primaryButton} disabled={pending}>
            {pending ? "Creating…" : "Create magic link"}
          </button>
        </div>
      </form>
      {!pending && result && ("error" in result
        ? <p role="alert">{result.error}</p>
        : <CreatedMagicLink key={result.linkId} linkId={result.linkId} />)}
    </section>
  );
}

function CreatedMagicLink({ linkId }: { linkId: string }) {
  const path = magicLinkPath(linkId);
  const [message, setMessage] = useState("Magic link created.");

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(new URL(path, window.location.origin).href);
      setMessage("Magic link copied.");
    } catch {
      setMessage("Open the magic link to copy it from the address bar.");
    }
  }

  return (
    <>
      <p role="status">{message}</p>
      <div className={styles.magicLinkActions}>
        <button type="button" className={styles.button} onClick={copyLink}>Copy link</button>
        <Link href={path} prefetch={false}>Open magic link</Link>
      </div>
    </>
  );
}
