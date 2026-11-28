"use client";

import { useRouter } from "next/navigation";

export function StartCallButton() {
  const router = useRouter();

  return (
    <div>
      <button type="button" onClick={() => router.push(`/calls/${crypto.randomUUID()}`)}>
        Start video call
      </button>
    </div>
  );
}
