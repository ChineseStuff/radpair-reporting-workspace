/**
 * Autosave state machine Pure: no React, no fetch. The editor calls `change()`
 * on every edit; the machine decides when to call `save()` and exposes one state that maps
 * 1:1 to the save indicator.
 */

export type ServerReport = {
  status: "draft" | "signed";
  content: unknown;
  version: number;
  updatedAt: string;
  signedAt: string | null;
  signedBy: string | null;
};

export type SaveFailure =
  | { kind: "network" }
  | { kind: "server" }
  | { kind: "client"; message: string }
  | { kind: "conflict"; code: "VERSION_CONFLICT" | "REPORT_SIGNED"; report: ServerReport | null };

export type SaveResult =
  | { ok: true; version: number; updatedAt: string }
  | { ok: false; failure: SaveFailure };

export type AutosaveStatus = "saved" | "dirty" | "saving" | "failed" | "conflict" | "signed";

export type AutosaveState = {
  status: AutosaveStatus;
  /** Version the next save sends as `baseVersion`; 0 means the report does not exist yet. */
  version: number;
  lastSavedAt: string | null;
  error: string | null;
  /** True while an automatic retry is scheduled. */
  retrying: boolean;
  conflict: { code: "VERSION_CONFLICT" | "REPORT_SIGNED"; report: ServerReport | null } | null;
};

type Options = {
  initialVersion: number;
  signed?: boolean;
  lastSavedAt?: string | null;
  save: (doc: unknown, baseVersion: number) => Promise<SaveResult>;
};

const DEBOUNCE_MS = 1000;
const MAX_WAIT_MS = 5000;
const MAX_RETRY_MS = 30_000;

/** Key order independent, because PostgreSQL JSONB returns object keys in its own order. */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stableStringify(item)}`).join(",")}}`;
  }

  return JSON.stringify(value);
}

function failureMessage(failure: Exclude<SaveFailure, { kind: "conflict" }>) {
  if (failure.kind === "network") return "Can't reach the server, retrying…";
  if (failure.kind === "server") return "Server error, retrying…";

  return failure.message;
}

export function createAutosave({
  initialVersion,
  signed = false,
  lastSavedAt = null,
  save,
}: Options) {
  let state: AutosaveState = {
    status: signed ? "signed" : "saved",
    version: initialVersion,
    lastSavedAt,
    error: null,
    retrying: false,
    conflict: null,
  };
  const listeners = new Set<() => void>();
  let latest: unknown = null;
  let pending = false;
  let inFlight: Promise<void> | null = null;
  // Documents sent since the last confirmed version; a 409 carrying one of them is a lost response.
  const unconfirmed = new Set<string>();
  let debounceTimer: ReturnType<typeof setTimeout> | undefined;
  let maxWaitTimer: ReturnType<typeof setTimeout> | undefined;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let retryAttempt = 0;
  // Bumped when the server's copy is adopted, so an older save's late response is ignored.
  let generation = 0;

  function set(next: Partial<AutosaveState>) {
    state = { ...state, ...next };
    for (const listener of listeners) listener();
  }

  function clearTimers() {
    clearTimeout(debounceTimer);
    clearTimeout(maxWaitTimer);
    clearTimeout(retryTimer);
    debounceTimer = maxWaitTimer = retryTimer = undefined;
  }

  function confirm(version: number, updatedAt: string) {
    unconfirmed.clear();
    retryAttempt = 0;
    set({ version, lastSavedAt: updatedAt, error: null, retrying: false });
  }

  function handle(result: SaveResult) {
    if (result.ok) {
      confirm(result.version, result.updatedAt);
      if (pending) startSave();
      else set({ status: "saved" });

      return;
    }
    const { failure } = result;
    pending = true;
    if (failure.kind === "conflict") {
      const { code, report } = failure;
      if (
        code === "VERSION_CONFLICT" &&
        report &&
        unconfirmed.has(stableStringify(report.content))
      ) {
        // Our own earlier request reached the server; its response was lost.
        confirm(report.version, report.updatedAt);
        if (stableStringify(latest) === stableStringify(report.content)) {
          pending = false;
          set({ status: "saved" });
        } else {
          startSave();
        }

        return;
      }
      set({ status: "conflict", conflict: { code, report } });

      return;
    }
    const retry = failure.kind !== "client";
    set({ status: "failed", error: failureMessage(failure), retrying: retry });
    if (retry) {
      const delay = Math.min(2000 * 2 ** retryAttempt, MAX_RETRY_MS);
      retryAttempt++;
      retryTimer = setTimeout(startSave, delay);
    }
  }

  function startSave() {
    if (inFlight || !pending || state.status === "conflict" || state.status === "signed") return;
    clearTimers();
    const doc = latest;
    pending = false;
    unconfirmed.add(stableStringify(doc));
    set({ status: "saving", retrying: false });
    const started = generation;
    inFlight = save(doc, state.version)
      .catch((): SaveResult => ({ ok: false, failure: { kind: "network" } }))
      .then((result) => {
        inFlight = null;
        if (started === generation) handle(result);
        // An obsolete response is ignored, but edits made since adoption still need saving.
        else startSave();
      });
  }

  return {
    getState: () => state,

    subscribe(listener: () => void) {
      listeners.add(listener);

      return () => listeners.delete(listener);
    },

    /** Records the latest document; typing never waits for a save. */
    change(doc: unknown) {
      if (state.status === "signed") return;
      latest = doc;
      pending = true;
      // During a conflict autosave is paused; during an outage the scheduled retry sends this.
      if (state.status === "conflict" || (state.status === "failed" && state.retrying)) return;
      if (inFlight) {
        // Sent when the request in flight returns. After adopting a server copy that request is
        // obsolete, so show the edit as unsaved instead of "Saved".
        if (state.status !== "saving") set({ status: "dirty", error: null });

        return;
      }
      set({ status: "dirty", error: null });
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(startSave, DEBOUNCE_MS);
      maxWaitTimer ??= setTimeout(startSave, MAX_WAIT_MS);
    },

    /** Saves now; resolves true when nothing is left unsaved. */
    async flush(): Promise<boolean> {
      let attempted = false;
      for (;;) {
        if (inFlight) {
          await inFlight;
          continue;
        }
        if (state.status === "signed") return true;
        if (state.status === "conflict") return false;
        if (!pending) return true;
        // A rejected document (4xx) is only sent again after the user edits it.
        if (state.status === "failed" && !state.retrying) return false;
        if (attempted && state.status === "failed") return false;
        attempted = true;
        startSave();
      }
    },

    /** Manual Retry from the indicator. */
    retry() {
      if (state.status === "failed") startSave();
    },

    /** Conflict: overwrite the other version with this tab's document. */
    keepMine() {
      const theirs = state.conflict?.report;
      if (state.status !== "conflict" || !theirs || state.conflict?.code !== "VERSION_CONFLICT") {
        return;
      }
      unconfirmed.clear();
      set({ status: "dirty", version: theirs.version, conflict: null });
      pending = true;
      startSave();
    },

    /** Use the server's copy (the other tab's version, or a signed report). */
    acceptServer(report: ServerReport) {
      clearTimers();
      generation++;
      pending = false;
      latest = null;
      unconfirmed.clear();
      retryAttempt = 0;
      set({
        status: report.status === "signed" ? "signed" : "saved",
        version: report.version,
        lastSavedAt: report.updatedAt,
        error: null,
        retrying: false,
        conflict: null,
      });
    },

    hasUnsavedChanges: () => pending || inFlight !== null,

    /** A conflict found outside autosave (e.g. signing): pause and let the user choose. */
    reportConflict(code: "VERSION_CONFLICT" | "REPORT_SIGNED", report: ServerReport | null) {
      clearTimers();
      set({ status: "conflict", conflict: { code, report }, retrying: false });
    },

    dispose: clearTimers,
  };
}

export type Autosave = ReturnType<typeof createAutosave>;
