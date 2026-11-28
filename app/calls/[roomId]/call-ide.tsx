"use client";

import { useId } from "react";
import { useConnectionState, useRoomContext } from "@livekit/components-react";
import { languages, useSharedIde, type IdeLanguage } from "ide";
import { ConnectionState } from "livekit-client";
import dynamic from "next/dynamic";
import styles from "./call.module.css";

const Editor = dynamic(() => import("ide/editor").then((module) => module.SharedCodeEditor), {
  ssr: false,
  loading: () => <p role="status">Loading editor…</p>,
});

export function CallIde() {
  const room = useRoomContext();
  const connectionState = useConnectionState(room);
  const ide = useSharedIde(room);
  const editorId = useId();

  return (
    <section className={styles.ide} aria-label="Shared IDE">
      <div className={styles.ideControls}>
        <button
          type="button"
          className={styles.visualButton}
          aria-expanded={ide?.visible ?? false}
          aria-controls={editorId}
          disabled={!ide || connectionState !== ConnectionState.Connected}
          onClick={() => ide?.setVisible(!ide.visible)}
        >
          {ide?.visible ? "Hide IDE for everyone" : "Show IDE for everyone"}
        </button>
        {ide?.visible && (
          <label className={styles.ideLanguage}>
            Language
            <select value={ide.language} onChange={(event) => ide.setLanguage(event.target.value as IdeLanguage)}>
              {Object.entries(languages).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        )}
      </div>
      <div id={editorId} hidden={!ide?.visible}>
        {ide?.visible && <Editor {...ide} />}
      </div>
    </section>
  );
}
