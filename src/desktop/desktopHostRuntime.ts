import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { HostContracts } from "$/platform/ipc/contracts/HostContracts";
import { InvalidHostSnapshotError } from "./desktopErrorClassification";
import type {
  HostCloseReplyRequest,
  HostEvent,
  HostSnapshot,
  MenuLabels,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { ReactNode } from "react";
import type { Root } from "react-dom/client";

/** Optional module loader overrides used to verify desktop import ordering. */
export type StartDesktopOptions = {
  loadDesktopRoot?: () => Promise<typeof import("./DesktopRoot")>;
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

/** Marks the document and window globals synchronously as desktop platform. */
export function markDesktopPlatform(): void {
  if (typeof document !== "undefined") {
    document.documentElement.dataset.avaPlatform = "desktop";
  }
  if (typeof window !== "undefined") {
    const desktopWindow: Window & { __AVA_PLATFORM__?: string } = window;
    desktopWindow.__AVA_PLATFORM__ = "desktop";
  }
}

/** Safely invokes a sync or async Tauri `unlisten` handle without rejecting. */
export function safeCallUnlisten(unlisten: (() => unknown) | undefined): void {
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

/**
 * Fetches `host_snapshot` via Tauri IPC and validates it against
 * `HostContracts`, throwing `InvalidHostSnapshotError` only on schema failure.
 */
export async function fetchValidatedHostSnapshot(): Promise<HostSnapshot> {
  const request = HostContracts.snapshot.parseRequest({});
  const raw = await invoke(HostContracts.snapshot.name, request);
  try {
    return HostContracts.parseSnapshot(raw);
  } catch {
    throw new InvalidHostSnapshotError();
  }
}

/** Invokes `host_retry` for a single failed native subsystem and checks ack. */
export async function invokeHostPartRetry(part: Part): Promise<void> {
  const request = HostContracts.retry.parseRequest({ part });
  const raw = await invoke(HostContracts.retry.name, request);
  HostContracts.retry.parseResponse(raw);
}

/** Sends translated native menu labels to the desktop host and checks ack. */
export async function invokeHostSetMenu(labels: MenuLabels): Promise<void> {
  const request = HostContracts.setMenu.parseRequest({ labels });
  const raw = await invoke(HostContracts.setMenu.name, request);
  HostContracts.setMenu.parseResponse(raw);
}

/** Sends a close confirmation reply to the desktop host and checks ack. */
export async function invokeHostCloseReply(
  options: HostCloseReplyRequest,
): Promise<void> {
  const request = HostContracts.closeReply.parseRequest(options);
  const raw = await invoke(HostContracts.closeReply.name, request);
  HostContracts.closeReply.parseResponse(raw);
}

/** Loads React and `DesktopAppFrame` dynamically after handshake settles. */
export async function loadDesktopFrameRuntime(): Promise<DesktopFrameRuntime> {
  const [{ createElement, StrictMode }, { createRoot }, { DesktopAppFrame }] =
    await Promise.all([
      import("react"),
      import("react-dom/client"),
      import("./DesktopAppFrame"),
    ]);
  return { createElement, StrictMode, createRoot, DesktopAppFrame };
}

/**
 * Renders `child` synchronously inside `StrictMode` and `DesktopAppFrame` on
 * an existing or newly created React root so providers and locale stay intact.
 */
export function renderDesktopFrameChild(options: {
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

/** Loads the desktop start root module after snapshot validation succeeds. */
export function loadDefaultDesktopRoot(): Promise<
  typeof import("./DesktopRoot")
> {
  return import("./DesktopRoot");
}

/** Loads the desktop handshake recovery view when initial boot fails. */
export function loadDefaultHandshakeRecovery(): Promise<
  typeof import("./DesktopHandshakeRecovery")
> {
  return import("./DesktopHandshakeRecovery");
}

/** Subscribes to `HostContracts.EVENT_CHANNEL` and forwards valid events. */
export async function subscribeToValidatedHostEvents(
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
