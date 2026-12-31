import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { HostContracts } from "$/platform/ipc/contracts/HostContracts";
import { SessionContracts } from "$/platform/ipc/contracts/SessionContracts/SessionContracts";
import { InvalidHostSnapshotError } from "./InvalidHostSnapshotError";
import type {
  HostCloseReplyRequest,
  HostEvent,
  HostSnapshot,
  MenuLabels,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type {
  SessionCancelLoginRequest,
  SessionSnapshot,
} from "$/platform/ipc/contracts/SessionContracts/SessionContracts";
import type { ReactNode } from "react";
import type { Root } from "react-dom/client";

/** Optional module loader overrides used to verify desktop import ordering. */
export type StartDesktopOptions = {
  loadDesktopStart?: () => Promise<typeof import("./DesktopStart")>;
  loadHandshakeRecovery?: () => Promise<
    typeof import("./DesktopHandshakeRecovery")
  >;
};

/** Dynamically loaded React and frame primitives for desktop rendering. */
export type DesktopFrameRuntime = {
  createElement: typeof import("react").createElement;
  StrictMode: typeof import("react").StrictMode;
  createRoot: typeof import("react-dom/client").createRoot;
  DesktopAppFrame: typeof import("./DesktopAppFrame").DesktopAppFrame;
};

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

function _markDesktopPlatform(): void {
  if (typeof document !== "undefined") {
    document.documentElement.dataset.avaPlatform = "desktop";
  }
  if (typeof window !== "undefined") {
    const desktopWindow: Window & { __AVA_PLATFORM__?: string } = window;
    desktopWindow.__AVA_PLATFORM__ = "desktop";
  }
}

function _safeCallUnlisten(unlisten: (() => unknown) | undefined): void {
  if (!unlisten) {
    return;
  }
  void Promise.resolve()
    .then(() => {
      return unlisten();
    })
    .catch(() => {
      return undefined;
    });
}

async function _fetchValidatedHostSnapshot(): Promise<HostSnapshot> {
  const request = HostContracts.snapshot.parseRequest({});
  const raw = await invoke(HostContracts.snapshot.name, request);
  try {
    return HostContracts.parseSnapshot(raw);
  } catch {
    throw new InvalidHostSnapshotError();
  }
}

async function _invokeHostPartRetry(part: Part): Promise<void> {
  const request = HostContracts.retry.parseRequest({ part });
  const raw = await invoke(HostContracts.retry.name, request);
  HostContracts.retry.parseResponse(raw);
}

async function _invokeHostSetMenu(labels: MenuLabels): Promise<void> {
  const request = HostContracts.setMenu.parseRequest({ labels });
  const raw = await invoke(HostContracts.setMenu.name, request);
  HostContracts.setMenu.parseResponse(raw);
}

async function _invokeHostCloseReply(
  options: HostCloseReplyRequest,
): Promise<void> {
  const request = HostContracts.closeReply.parseRequest(options);
  const raw = await invoke(HostContracts.closeReply.name, request);
  HostContracts.closeReply.parseResponse(raw);
}

async function _fetchValidatedSessionSnapshot(): Promise<SessionSnapshot> {
  const request = SessionContracts.snapshot.parseRequest({});
  const raw = await invoke(SessionContracts.snapshot.name, request);
  try {
    return SessionContracts.snapshot.parseResponse(raw);
  } catch {
    throw new InvalidHostSnapshotError();
  }
}

async function _invokeSessionSignOut(): Promise<void> {
  const request = SessionContracts.signOut.parseRequest({});
  const raw = await invoke(SessionContracts.signOut.name, request);
  SessionContracts.signOut.parseResponse(raw);
}

async function _invokeSessionStartLogin(): Promise<void> {
  const request = SessionContracts.startLogin.parseRequest({});
  const raw = await invoke(SessionContracts.startLogin.name, request);
  SessionContracts.startLogin.parseResponse(raw);
}

async function _invokeSessionCancelLogin(
  options: SessionCancelLoginRequest,
): Promise<void> {
  const request = SessionContracts.cancelLogin.parseRequest(options);
  const raw = await invoke(SessionContracts.cancelLogin.name, request);
  SessionContracts.cancelLogin.parseResponse(raw);
}

async function _loadDesktopFrameRuntime(): Promise<DesktopFrameRuntime> {
  const [{ createElement, StrictMode }, { createRoot }, { DesktopAppFrame }] =
    await Promise.all([
      import("react"),
      import("react-dom/client"),
      import("./DesktopAppFrame"),
    ]);
  return { createElement, StrictMode, createRoot, DesktopAppFrame };
}

function _renderDesktopFrameChild(options: {
  existingRoot?: Root;
  runtime: DesktopFrameRuntime;
  child: ReactNode;
}): Root {
  const { existingRoot, runtime, child } = options;
  const root = existingRoot ?? runtime.createRoot(_ensureMountElement());
  root.render(
    runtime.createElement(
      runtime.StrictMode,
      null,
      runtime.createElement(runtime.DesktopAppFrame, null, child),
    ),
  );
  return root;
}

function _loadDefaultDesktopStart(): Promise<typeof import("./DesktopStart")> {
  return import("./DesktopStart");
}

function _loadDefaultMenuSync(): Promise<
  typeof import("./DesktopMenuSync/DesktopMenuSync")
> {
  return import("./DesktopMenuSync/DesktopMenuSync");
}

function _loadDefaultHandshakeRecovery(): Promise<
  typeof import("./DesktopHandshakeRecovery")
> {
  return import("./DesktopHandshakeRecovery");
}

async function _subscribeToValidatedHostEvents(
  onEvent: (event: HostEvent) => void,
): Promise<() => unknown> {
  return await listen<unknown>(HostContracts.EVENT_CHANNEL, (tauriEvent) => {
    try {
      onEvent(HostContracts.parseEvent(tauriEvent.payload));
    } catch {
      // Ignore malformed host events without crashing the renderer.
    }
  });
}

/**
 * Tauri host IPC wrappers, event subscription, and lazy React frame loaders
 * for desktop bootstrap.
 */
export const DesktopHostRuntime = {
  /**
   * Marks the document and window globals synchronously as desktop platform.
   */
  markDesktopPlatform: _markDesktopPlatform,
  /**
   * Safely invokes a sync or async Tauri `unlisten` handle without rejecting.
   */
  safeCallUnlisten: _safeCallUnlisten,
  /**
   * Fetches `host_snapshot` via Tauri IPC and validates it against
   * `HostContracts`, throwing `InvalidHostSnapshotError` only on schema
   * failure.
   */
  fetchValidatedHostSnapshot: _fetchValidatedHostSnapshot,
  /**
   * Invokes `host_retry` for a single failed native subsystem and checks ack.
   */
  invokeHostPartRetry: _invokeHostPartRetry,
  /** Sends translated native menu labels to the desktop host and checks ack. */
  invokeHostSetMenu: _invokeHostSetMenu,
  /** Sends a close confirmation reply to the desktop host and checks ack. */
  invokeHostCloseReply: _invokeHostCloseReply,
  /**
   * Fetches `session_snapshot` and validates it, throwing
   * `InvalidHostSnapshotError` only on schema failure.
   */
  fetchValidatedSessionSnapshot: _fetchValidatedSessionSnapshot,
  /** Signs the person out on this computer and checks ack. */
  invokeSessionSignOut: _invokeSessionSignOut,
  /**
   * Opens the sign-in page in the browser and checks the answer. The session
   * snapshot then says how this sign-in stands.
   */
  invokeSessionStartLogin: _invokeSessionStartLogin,
  /** Ends the browser sign-in with the given ID and checks ack. */
  invokeSessionCancelLogin: _invokeSessionCancelLogin,
  /** Loads React and `DesktopAppFrame` dynamically after handshake settles. */
  loadDesktopFrameRuntime: _loadDesktopFrameRuntime,
  /**
   * Renders `child` synchronously inside `StrictMode` and `DesktopAppFrame` on
   * an existing or newly created React root so providers and locale stay
   * intact.
   */
  renderDesktopFrameChild: _renderDesktopFrameChild,
  /** Loads `DesktopStart` after snapshot validation succeeds. */
  loadDefaultDesktopStart: _loadDefaultDesktopStart,
  /** Loads `DesktopMenuSync` dynamically after snapshot validation succeeds. */
  loadDefaultMenuSync: _loadDefaultMenuSync,
  /** Loads the desktop handshake recovery view when initial boot fails. */
  loadDefaultHandshakeRecovery: _loadDefaultHandshakeRecovery,
  /** Subscribes to `HostContracts.EVENT_CHANNEL` and forwards valid events. */
  subscribeToValidatedHostEvents: _subscribeToValidatedHostEvents,
} as const;
