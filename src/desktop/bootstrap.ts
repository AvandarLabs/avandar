import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { HostContracts } from "$/platform/ipc/contracts/HostContracts";
import {
  applyHostSnapshot,
  getPartErrorCodesWithoutPart,
  getRetainedPartErrorCodesFromSnapshot,
  getSafeDiagnosticCodeFromError,
  makeReconcilerFromSnapshot,
  reconcileHostEvent,
} from "./hostEventReconciler";
import type {
  DesktopDiagnosticCode,
  HostReconcilerState,
} from "./hostEventReconciler";
import type {
  HostEvent,
  HostSnapshot,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { Root } from "react-dom/client";

/** Optional module loader overrides used to verify desktop import ordering. */
export type StartDesktopOptions = {
  loadDesktopRoot?: () => Promise<typeof import("./DesktopRoot")>;
  loadHandshakeRecovery?: () => Promise<
    typeof import("./DesktopHandshakeRecovery")
  >;
};

type DesktopSession = {
  disposed: boolean;
  unlisten?: () => void;
  reactRoot?: Root;
  reconciler?: HostReconcilerState;
  pendingEvents: HostEvent[];
  partErrorCodes: Partial<Record<Part, DesktopDiagnosticCode>>;
  isResnapshotting: boolean;
  staleResnapshotCount: number;
  renderStart?: () => void;
};

const MAX_BUFFERED_EVENTS = 64;
const MAX_STALE_RESNAPSHOTS = 2;

let _activeCleanup: (() => void) | undefined;

function _markDesktopPlatform(): void {
  if (typeof document !== "undefined") {
    document.documentElement.dataset.avaPlatform = "desktop";
  }
  if (typeof window !== "undefined") {
    const desktopWindow: Window & { __AVA_PLATFORM__?: string } = window;
    desktopWindow.__AVA_PLATFORM__ = "desktop";
  }
}

function _loadDefaultDesktopRoot(): Promise<typeof import("./DesktopRoot")> {
  return import("./DesktopRoot");
}

function _loadDefaultHandshakeRecovery(): Promise<
  typeof import("./DesktopHandshakeRecovery")
> {
  return import("./DesktopHandshakeRecovery");
}

function _ensureMountElement(): HTMLElement {
  const existing = document.getElementById("root");
  if (existing) {
    return existing;
  }
  const container = document.createElement("div");
  container.id = "root";
  document.body.append(container);
  return container;
}

async function _fetchValidatedSnapshot(): Promise<HostSnapshot> {
  const request = HostContracts.snapshot.parseRequest({});
  const raw = await invoke(HostContracts.snapshot.name, request);
  return HostContracts.parseSnapshot(raw);
}

function _bufferEvent(options: {
  pendingEvents: HostEvent[];
  event: HostEvent;
}): void {
  const { pendingEvents, event } = options;
  if (pendingEvents.length >= MAX_BUFFERED_EVENTS) {
    pendingEvents.shift();
  }
  pendingEvents.push(event);
}

async function _runResnapshot(session: DesktopSession): Promise<void> {
  if (session.disposed || session.isResnapshotting || !session.reconciler) {
    return;
  }
  session.isResnapshotting = true;
  let shouldRetry = false;
  try {
    const previousLastSeq = session.reconciler.lastSeq;
    const freshSnapshot = await _fetchValidatedSnapshot();
    if (session.disposed || !session.reconciler) {
      return;
    }
    const result = applyHostSnapshot({
      state: session.reconciler,
      snapshot: freshSnapshot,
    });
    session.reconciler = result.state;
    session.partErrorCodes = getRetainedPartErrorCodesFromSnapshot({
      partErrorCodes: session.partErrorCodes,
      snapshot: result.state.snapshot,
    });
    session.renderStart?.();

    if (!result.needsResnapshot) {
      session.staleResnapshotCount = 0;
      return;
    }
    const madeProgress = result.state.lastSeq > previousLastSeq;
    session.staleResnapshotCount = madeProgress
      ? 0
      : session.staleResnapshotCount + 1;
    shouldRetry = session.staleResnapshotCount < MAX_STALE_RESNAPSHOTS;
  } catch {
    // Keep resnapshot target active so newer events do not apply out of order.
  } finally {
    session.isResnapshotting = false;
  }
  if (shouldRetry && !session.disposed) {
    void _runResnapshot(session);
  }
}

function _processHostEvent(options: {
  session: DesktopSession;
  event: HostEvent;
}): void {
  const { session, event } = options;
  if (session.disposed) {
    return;
  }
  if (!session.reconciler) {
    _bufferEvent({ pendingEvents: session.pendingEvents, event });
    return;
  }
  const reconciled = reconcileHostEvent({ state: session.reconciler, event });
  session.reconciler = reconciled.state;

  if (reconciled.action === "apply") {
    session.partErrorCodes = getRetainedPartErrorCodesFromSnapshot({
      partErrorCodes: session.partErrorCodes,
      snapshot: reconciled.state.snapshot,
    });
    session.renderStart?.();
    return;
  }
  if (reconciled.action === "resnapshot") {
    session.staleResnapshotCount = 0;
    void _runResnapshot(session);
  }
}

async function _retryPart(options: {
  session: DesktopSession;
  part: Part;
}): Promise<void> {
  const { session, part } = options;
  if (session.disposed) {
    return;
  }
  try {
    const request = HostContracts.retry.parseRequest({ part });
    const raw = await invoke(HostContracts.retry.name, request);
    HostContracts.retry.parseResponse(raw);
    if (session.disposed) {
      return;
    }
    session.partErrorCodes = getPartErrorCodesWithoutPart({
      partErrorCodes: session.partErrorCodes,
      part,
    });
    session.renderStart?.();
  } catch (error) {
    if (session.disposed) {
      return;
    }
    const code = getSafeDiagnosticCodeFromError({
      error,
      fallback: "retry_failed",
    });
    session.partErrorCodes = { ...session.partErrorCodes, [part]: code };
    session.renderStart?.();
  }
}

async function _mountDesktopStart(options: {
  session: DesktopSession;
  loadDesktopRoot: () => Promise<typeof import("./DesktopRoot")>;
}): Promise<void> {
  const { session, loadDesktopRoot } = options;
  const [{ createElement, StrictMode }, { createRoot }, { DesktopRoot }] =
    await Promise.all([
      import("react"),
      import("react-dom/client"),
      loadDesktopRoot(),
    ]);
  if (session.disposed || !session.reconciler) {
    return;
  }

  const root = createRoot(_ensureMountElement());
  session.reactRoot = root;
  const onRetryPart = (part: Part): Promise<void> => {
    return _retryPart({ session, part });
  };
  session.renderStart = () => {
    if (session.disposed || !session.reconciler) {
      return;
    }
    root.render(
      createElement(
        StrictMode,
        null,
        createElement(DesktopRoot, {
          snapshot: session.reconciler.snapshot,
          retry: onRetryPart,
          partErrorCodes: session.partErrorCodes,
        }),
      ),
    );
  };
  session.renderStart();
}

async function _mountHandshakeRecovery(options: {
  session: DesktopSession;
  error: unknown;
  bootOptions?: StartDesktopOptions;
}): Promise<void> {
  const { session, error, bootOptions } = options;
  const fallback =
    error instanceof TypeError || error instanceof RangeError
      ? "invalid_snapshot"
      : "host_unavailable";
  const diagnosticCode = getSafeDiagnosticCodeFromError({ error, fallback });
  const loadRecovery =
    bootOptions?.loadHandshakeRecovery ?? _loadDefaultHandshakeRecovery;

  const [
    { createElement, StrictMode },
    { createRoot },
    { DesktopHandshakeRecovery },
  ] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    loadRecovery(),
  ]);
  if (session.disposed) {
    return;
  }

  const root = createRoot(_ensureMountElement());
  session.reactRoot = root;
  const onRetryHandshake = (): Promise<void> => {
    return startDesktop(bootOptions);
  };
  root.render(
    createElement(
      StrictMode,
      null,
      createElement(DesktopHandshakeRecovery, {
        diagnosticCode,
        onRetry: onRetryHandshake,
      }),
    ),
  );
}

function _makeDesktopSession(): DesktopSession {
  const session: DesktopSession = {
    disposed: false,
    pendingEvents: [],
    partErrorCodes: {},
    isResnapshotting: false,
    staleResnapshotCount: 0,
  };
  _activeCleanup = () => {
    session.disposed = true;
    session.unlisten?.();
    session.unlisten = undefined;
    session.reactRoot?.unmount();
    session.reactRoot = undefined;
  };
  return session;
}

async function _subscribeToHostEvents(
  session: DesktopSession,
): Promise<boolean> {
  const unlisten = await listen<unknown>(
    HostContracts.EVENT_CHANNEL,
    (tauriEvent) => {
      try {
        const parsedEvent = HostContracts.parseEvent(tauriEvent.payload);
        _processHostEvent({ session, event: parsedEvent });
      } catch {
        // Ignore malformed host events without crashing the renderer.
      }
    },
  );
  if (session.disposed) {
    unlisten();
    return false;
  }
  session.unlisten = unlisten;
  return true;
}

/**
 * Unmounts the active desktop UI root and unsubscribes from host IPC events.
 * Called automatically before restarting a session or during test teardown.
 */
export function stopDesktop(): void {
  const cleanup = _activeCleanup;
  _activeCleanup = undefined;
  cleanup?.();
}

/**
 * Boots the local desktop window before importing application UI.
 *
 * Sets the desktop platform marker synchronously, subscribes to ordered host
 * events before requesting `host_snapshot`, validates the snapshot against
 * `HostContracts`, and dynamically imports the desktop start shell only after
 * validation succeeds. Handshake failures stay in local recovery.
 */
export async function startDesktop(
  options?: StartDesktopOptions,
): Promise<void> {
  _markDesktopPlatform();
  stopDesktop();
  const session = _makeDesktopSession();

  try {
    const subscribed = await _subscribeToHostEvents(session);
    if (!subscribed) {
      return;
    }
    const initialSnapshot = await _fetchValidatedSnapshot();
    if (session.disposed) {
      return;
    }
    session.reconciler = makeReconcilerFromSnapshot(initialSnapshot);
    session.pendingEvents.splice(0).forEach((event) => {
      _processHostEvent({ session, event });
    });
    await _mountDesktopStart({
      session,
      loadDesktopRoot: options?.loadDesktopRoot ?? _loadDefaultDesktopRoot,
    });
  } catch (error) {
    if (session.disposed) {
      return;
    }
    session.unlisten?.();
    session.unlisten = undefined;
    await _mountHandshakeRecovery({ session, error, bootOptions: options });
  }
}
