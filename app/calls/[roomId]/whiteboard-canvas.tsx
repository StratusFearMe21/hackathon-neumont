"use client";

import { Tldraw, type Editor, type TLRecord, type TLStore } from "tldraw";
import type * as Y from "yjs";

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

export default function WhiteboardCanvas({ records, onEditorChange }: {
  records: Y.Map<TLRecord | null>;
  onEditorChange: (editor: Editor | undefined) => void;
}) {
  return (
    <Tldraw
      autoFocus={false}
      licenseKey={process.env.NEXT_PUBLIC_TLDRAW_LICENSE_KEY}
      onMount={(editor) => {
        const unbind = bindRecords(editor.store, records);
        onEditorChange(editor);
        return () => {
          onEditorChange(undefined);
          unbind();
        };
      }}
    />
  );
}
