# Agent guide: editor, autosave, conflicts, signing

Applies to `apps/web/src/editor/`, `apps/web/src/features/`, `apps/web/src/pages/Study*`. Spec: requirements §5, §6, §7, §9.

## TipTap
- Check the installed TipTap version first (`pnpm-lock.yaml`); v2 and v3 differ (package names, `useEditor` options, extension APIs).
- Use StarterKit configured down to the allowed nodes and marks (spec §3.1) plus Underline. Do not enable anything the server schema rejects.
- Pasting or dropping image files or img HTML tags from outside the app does nothing: do not add TipTap's `Image` extension, and ignore external file drops (`handleDrop`/`handlePaste` return true for files). Key images only come from the study's own images, as `keyImage` nodes.
- `keyImage` is one custom **block atom node** with attrs `{ imageId, caption }` and a React node view (thumbnail, label, caption input, ↑/↓/trash buttons, drag handle). Image URL and label are looked up from the study's images by `imageId`; never store the URL in the document.
- Duplicate guard lives in one place: a ProseMirror plugin `filterTransaction`/`appendTransaction` that drops a second node with the same `imageId`, plus a check in the insert helper that scrolls to the existing figure and shows the "Already in report" toast.
- Backspace/Delete next to a figure selects it first (spec §5.5). Use TipTap keyboard shortcuts on the extension, not global listeners.
- Caption edits update the node attr through a transaction so undo and autosave see them.

## Autosave
- One hook, `useAutosave`, written as a small explicit state machine: `saved | dirty | saving | failed | conflict | signed`. One request in flight; changes during a save are sent next with the new `baseVersion`.
- Debounce 1 s, max wait 5 s, flush on route change, `visibilitychange` and blur. Retry with backoff on network/5xx only.
- Use plain `fetch` through `src/api/client.ts` for saves (not a TanStack mutation queue); TanStack Query is for reads and cache invalidation.
- Never reset editor content on a failed save. The editor content is only replaced by an explicit user choice in the conflict dialog or on first load.

## Conflicts and signing
- 409 `VERSION_CONFLICT` pauses autosave and opens the conflict dialog (Keep mine / Use the other version). 409 `REPORT_SIGNED` offers only "Load the signed report". Copy local text to the clipboard before discarding it.
- Signing: flush the save, confirm dialog (with laterality warnings), `POST /sign`, then `editor.setEditable(false)` and hide editing controls.

## Keep it simple
`localStorage` restore and the `BroadcastChannel` notice are on the cut list. Build them only after every baseline AC passes.
