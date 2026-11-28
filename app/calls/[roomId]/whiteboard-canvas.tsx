"use client";

import {
  CameraRecordType,
  Tldraw,
  TLINSTANCE_ID,
  throttle,
  type Editor,
  type TLPageId,
  type TLRecord,
  type TLStore,
} from "tldraw";
import type * as Y from "yjs";

// The center is in page coordinates so differently sized canvases can share it.
export type WhiteboardViewport = { x: number; y: number; zoom: number };

function bindRecords(store: TLStore, records: Y.Map<TLRecord | null>) {
  function applyRecords(ids: Iterable<string>) {
    const puts: TLRecord[] = [];
    const removals: TLRecord["id"][] = [];

    for (const id of ids) {
      const record = records.get(id);
      if (record === null) {
        const current = store.get(id as TLRecord["id"]);
        if (current && store.schema.types[current.typeName].scope === "document") removals.push(current.id);
      } else if (record?.id === id && Object.hasOwn(store.schema.types, record.typeName)) {
        const type = store.schema.types[record.typeName];
        if (type.scope !== "document") continue;
        try {
          puts.push(type.validate(record));
        } catch {
          // Skip invalid records received from participants.
        }
      }
    }

    if (puts.length || removals.length) {
      store.mergeRemoteChanges(() => {
        store.put(puts);
        store.remove(removals);
      });
    }
  }

  function onRecordsChanged(event: Y.YMapEvent<TLRecord | null>) {
    if (event.transaction.origin !== store) applyRecords(event.keysChanged);
  }

  applyRecords(records.keys());
  records.observe(onRecordsChanged);
  const stopListening = store.listen(({ changes }) => {
    records.doc?.transact(() => {
      for (const record of Object.values(changes.added)) records.set(record.id, record);
      for (const [, record] of Object.values(changes.updated)) records.set(record.id, record);
      // A fresh editor already has a default page. Keep its deletion in sync too.
      for (const record of Object.values(changes.removed)) records.set(record.id, null);
    }, store);
  }, { source: "user", scope: "document" });

  return () => {
    stopListening();
    records.unobserve(onRecordsChanged);
  };
}

function bindViewports(editor: Editor, viewports: Y.Map<WhiteboardViewport>) {
  let pendingPage: TLPageId | undefined;
  const publish = throttle((pageId: TLPageId, viewport: WhiteboardViewport) => {
    pendingPage = undefined;
    const current = viewports.get(pageId);
    if (current?.x === viewport.x && current.y === viewport.y && current.zoom === viewport.zoom) return;
    viewports.doc?.transact(() => viewports.set(pageId, viewport), editor);
  }, 50, { leading: false });

  function applyViewport() {
    const viewport = viewports.get(editor.getCurrentPageId());
    const { w, h } = editor.getViewportScreenBounds();
    // tldraw reports 1px dimensions when its container is hidden.
    if (!viewport || w <= 1 || h <= 1) return;
    const { x: centerX, y: centerY, zoom } = viewport;
    if (!Number.isFinite(centerX) || !Number.isFinite(centerY) || !Number.isFinite(zoom) || zoom <= 0) return;

    const x = w / 2 / zoom - centerX;
    const y = h / 2 / zoom - centerY;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const camera = editor.getCamera();
    if (camera.x === x && camera.y === y && camera.z === zoom) return;

    editor.store.mergeRemoteChanges(() => editor.setCamera({ x, y, z: zoom }));
  }

  function onViewportChanged(event: Y.YMapEvent<WhiteboardViewport>) {
    if (event.transaction.origin === editor) return;
    if (pendingPage && event.keysChanged.has(pendingPage)) {
      publish.cancel();
      pendingPage = undefined;
    }
    if (event.keysChanged.has(editor.getCurrentPageId())) applyViewport();
  }

  applyViewport();
  viewports.observe(onViewportChanged);
  const stopPublishing = editor.sideEffects.registerAfterChangeHandler("camera", (before, camera, source) => {
    const pageId = editor.getCurrentPageId();
    if (source !== "user" || camera.id !== CameraRecordType.createId(pageId)) return;
    if (before.x === camera.x && before.y === camera.y && before.z === camera.z) return;
    const { w, h } = editor.getViewportScreenBounds();
    if (w <= 1 || h <= 1) return;

    if (pendingPage && pendingPage !== pageId) publish.flush();
    pendingPage = pageId;
    publish(pageId, { x: w / 2 / camera.z - camera.x, y: h / 2 / camera.z - camera.y, zoom: camera.z });
  });

  const stopRestoring = editor.store.listen(({ changes }) => {
    const [before, after] = changes.updated[TLINSTANCE_ID] ?? [];
    if (before?.typeName !== "instance" || after?.typeName !== "instance") return;
    if (
      before.currentPageId === after.currentPageId &&
      before.screenBounds.w === after.screenBounds.w &&
      before.screenBounds.h === after.screenBounds.h
    ) return;

    publish.flush();
    applyViewport();
  }, { scope: "session" });

  return () => {
    viewports.unobserve(onViewportChanged);
    stopPublishing();
    stopRestoring();
    publish.flush();
    publish.cancel();
  };
}

export default function WhiteboardCanvas({ records, viewports, onEditorChange }: {
  records: Y.Map<TLRecord | null>;
  viewports: Y.Map<WhiteboardViewport>;
  onEditorChange: (editor: Editor | undefined) => void;
}) {
  return (
    <Tldraw
      autoFocus={false}
      licenseKey={process.env.NEXT_PUBLIC_TLDRAW_LICENSE_KEY}
      onMount={(editor) => {
        const unbindRecords = bindRecords(editor.store, records);
        const unbindViewports = bindViewports(editor, viewports);
        onEditorChange(editor);
        return () => {
          onEditorChange(undefined);
          unbindViewports();
          unbindRecords();
        };
      }}
    />
  );
}
