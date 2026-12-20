import { useQueryClient } from "@tanstack/react-query";
import type { Editor } from "@tiptap/react";
import { useEffect, useState, useSyncExternalStore } from "react";

import { saveReport } from "../../api/reports.ts";
import type { StudyDetail } from "../../api/studies.ts";
import { createAutosave } from "./autosave.ts";

/** demo switch: `?failSave=1` makes the next save fail (when the API allows it). */
function readFaultFlag() {
  return new URLSearchParams(window.location.search).get("failSave") === "1";
}

export function useAutosave(study: StudyDetail, editor: Editor | null) {
  const queryClient = useQueryClient();
  const [autosave] = useState(() => {
    let injectFault = readFaultFlag();

    return createAutosave({
      initialVersion: study.report?.version ?? 0,
      signed: study.report?.status === "signed",
      lastSavedAt: study.report?.updatedAt ?? null,
      async save(doc, baseVersion) {
        const result = await saveReport(study.id, doc, baseVersion, { injectFault });
        injectFault = false;
        // The worklist shows Draft as soon as the first save lands.
        if (result.ok) void queryClient.invalidateQueries({ queryKey: ["studies"], exact: true });

        return result;
      },
    });
  });
  const state = useSyncExternalStore(autosave.subscribe, autosave.getState);

  useEffect(() => {
    if (!editor) return;
    const onUpdate = () => autosave.change(editor.getJSON());
    editor.on("update", onUpdate);

    return () => {
      editor.off("update", onUpdate);
    };
  }, [autosave, editor]);

  useEffect(() => {
    const flush = () => void autosave.flush();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (autosave.hasUnsavedChanges()) event.preventDefault();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", flush);
    window.addEventListener("beforeunload", onBeforeUnload);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", flush);
      window.removeEventListener("beforeunload", onBeforeUnload);
      autosave.dispose();
    };
  }, [autosave]);

  return { autosave, state };
}
