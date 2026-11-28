"use client";

import { useEffect, useRef } from "react";
import { editor, KeyCode, KeyMod } from "monaco-editor/esm/vs/editor/editor.api.js";
import "monaco-editor/esm/vs/editor/editor.all.js";
import "monaco-editor/esm/vs/basic-languages/java/java.contribution.js";
import "monaco-editor/esm/vs/basic-languages/javascript/javascript.contribution.js";
import "monaco-editor/esm/vs/basic-languages/python/python.contribution.js";
import "monaco-editor/esm/vs/basic-languages/typescript/typescript.contribution.js";
import "monaco-editor/esm/vs/language/typescript/monaco.contribution.js";
import { MonacoBinding } from "y-monaco";
import { createRelativePositionFromTypeIndex } from "yjs";
import type { SharedIde } from "./livekit-ide";
import styles from "./editor.module.css";

const cursorColors = ["#f49cab", "#79d6ff", "#b5e889", "#ffc578", "#ccb1ff", "#6de1cd"];

globalThis.MonacoEnvironment = {
  getWorker(_moduleId, label) {
    if (label === "typescript" || label === "javascript") {
      return new Worker(new URL("./typescript.worker.ts", import.meta.url), { type: "module" });
    }
    return new Worker(new URL("./editor.worker.ts", import.meta.url), { type: "module" });
  },
};

type EditorProps = Pick<SharedIde, "text" | "awareness" | "undoManager" | "language">;

export function SharedCodeEditor({ text, awareness, undoManager, language }: EditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const presenceStyles = useRef<HTMLStyleElement>(null);
  const modelRef = useRef<editor.ITextModel>(null);

  useEffect(() => {
    const model = editor.createModel(text.toString());
    model.setEOL(editor.EndOfLineSequence.LF);
    modelRef.current = model;
    const instance = editor.create(host.current!, {
      model,
      ariaLabel: "Shared code editor",
      theme: "vs-dark",
      automaticLayout: true,
      minimap: { enabled: false },
      // Keep Monaco's word matches from blending with participants' selections.
      occurrencesHighlight: "off",
      scrollBeyondLastLine: false,
    });
    const binding = new MonacoBinding(text, model, new Set([instance]), awareness);
    undoManager.addTrackedOrigin(binding);
    instance.addCommand(KeyMod.CtrlCmd | KeyCode.KeyZ, () => undoManager.undo());
    instance.addCommand(KeyMod.CtrlCmd | KeyMod.Shift | KeyCode.KeyZ, () => undoManager.redo());
    instance.addCommand(KeyMod.CtrlCmd | KeyCode.KeyY, () => undoManager.redo());

    const style = presenceStyles.current!;
    function renderPresence() {
      const rules: string[] = [];
      for (const [id, state] of awareness.getStates()) {
        if (id === awareness.clientID || !state.selection) continue;
        const color = cursorColors[id % cursorColors.length];
        const name = typeof state.name === "string" ? state.name.slice(0, 80) : "Participant";
        rules.push(`.${styles.surface} :is(.yRemoteSelection-${id}, .yRemoteSelectionHead-${id}) {
          --ide-cursor-color: ${color};
          --ide-cursor-name: "${CSS.escape(name)}";
        }`);
      }
      const css = rules.join("\n");
      if (style.textContent !== css) style.textContent = css;
    }

    awareness.on("change", renderPresence);
    const start = createRelativePositionFromTypeIndex(text, 0);
    awareness.setLocalStateField("selection", { anchor: start, head: start });

    return () => {
      awareness.off("change", renderPresence);
      undoManager.removeTrackedOrigin(binding);
      undoManager.stopCapturing();
      binding.destroy();
      awareness.setLocalStateField("selection", null);
      instance.dispose();
      model.dispose();
      modelRef.current = null;
      style.textContent = "";
    };
  }, [awareness, text, undoManager]);

  useEffect(() => {
    if (modelRef.current) editor.setModelLanguage(modelRef.current, language);
  }, [awareness, language, text]);

  return (
    <div className={styles.surface}>
      <div className={styles.host} ref={host} />
      <style ref={presenceStyles} />
    </div>
  );
}
