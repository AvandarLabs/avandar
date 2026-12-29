/**
 * Shared test doubles and scenario helpers for desktop bootstrap tests.
 * Keeps `bootstrap.test.tsx` focused on behavioral claims and under the
 * file-length limit.
 */

import { vi } from "vitest";
import { HostContracts } from "$/platform/ipc/contracts/HostContracts";
import type {
  HostCloseReplyRequest,
  HostError,
  HostEvent,
  HostPartErrors,
  HostParts,
  HostSnapshot,
  MenuLabels,
  Part,
  PartState,
} from "$/platform/ipc/contracts/HostContracts";

/** Deferred promise handle for controlling async host calls in tests. */
export type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
};

/** Recorded side-effect counters proving web-only services stay inactive. */
export type WebServiceCounters = {
  mainImports: number;
  serviceWorkerCalls: number;
  webAuthCalls: number;
  dexieCalls: number;
  persistedCacheCalls: number;
};

/** Harness tracking mocked Tauri IPC calls and host event delivery. */
export type MockDesktopHost = {
  order: string[];
  retried: Part[];
  menuUpdates: MenuLabels[];
  closeReplies: HostCloseReplyRequest[];
  snapshotCalls: number;
  unlistenCalls: number;
  setSnapshotHandler: (handler: () => Promise<unknown>) => void;
  setRetryHandler: (handler: (part: Part) => Promise<unknown>) => void;
  setMenuHandler: (handler: (labels: MenuLabels) => Promise<unknown>) => void;
  setCloseReplyHandler: (
    handler: (reply: HostCloseReplyRequest) => Promise<unknown>,
  ) => void;
  setListenHandler: (handler: () => Promise<void>) => void;
  setUnlistenHandler: (handler: () => unknown) => void;
  emitHostEvent: (event: HostEvent) => void;
  invokeMock: ReturnType<typeof vi.fn>;
  listenMock: ReturnType<typeof vi.fn>;
  reset: () => void;
};

type HostHandlersState = {
  snapshot: () => Promise<unknown>;
  retry: (part: Part) => Promise<unknown>;
  setMenu: (labels: MenuLabels) => Promise<unknown>;
  closeReply: (reply: HostCloseReplyRequest) => Promise<unknown>;
  listen: () => Promise<void>;
  unlisten: () => unknown;
  listeners: Set<(event: { payload: unknown }) => void>;
};

const EXPECTED_PART_COPY: Record<Part, string> = {
  session: "Could not start your account session",
  database: "Could not open local storage",
  query: "Could not start local queries",
};

const EXPECTED_MANUAL_PART_COPY: Record<Part, string> = {
  session: "Check your computer's keychain or credential permissions",
  database: "Check that Avandar has permission to use its app data folder",
  query: "Close other apps using heavy memory and restart Avandar",
};

const FORBIDDEN_VISIBLE_CODES: readonly string[] = [
  "Diagnostic code", "desktop_session_failed", "desktop_database_failed",
  "desktop_query_failed", "host_unavailable", "invalid_snapshot",
  "retry_failed", "internal_error", "part_not_retryable",
  "unauthorized_origin", "unauthorized_webview", "subframe_denied",
  "close_reply_unknown",
];

const ZERO_WEB_COUNTERS: WebServiceCounters = {
  mainImports: 0, serviceWorkerCalls: 0, webAuthCalls: 0,
  dexieCalls: 0, persistedCacheCalls: 0,
};

function _makeDefaultHandlers(): HostHandlersState {
  return {
    snapshot: async () => { return makeHostSnapshot(); },
    retry: async () => { return undefined; },
    setMenu: async () => { return undefined; },
    closeReply: async () => { return undefined; },
    listen: async () => { return undefined; },
    unlisten: () => { return undefined; },
    listeners: new Set(),
  };
}

function _resetHandlers(handlers: HostHandlersState): void {
  Object.assign(handlers, _makeDefaultHandlers());
}

type MockHostState = {
  order: string[];
  retried: Part[];
  menuUpdates: MenuLabels[];
  closeReplies: HostCloseReplyRequest[];
  snapshotCalls: number;
  unlistenCalls: number;
};

function _makeInvokeMock(options: {
  host: MockHostState;
  handlers: HostHandlersState;
}): ReturnType<typeof vi.fn> {
  const { host, handlers } = options;
  return vi.fn(async (command: string, payload?: unknown) => {
    host.order.push(`invoke:${command}`);
    if (command === HostContracts.snapshot.name) {
      host.snapshotCalls += 1;
      return await handlers.snapshot();
    }
    if (command === HostContracts.retry.name) {
      const parsed = HostContracts.retry.parseRequest(payload);
      host.retried.push(parsed.part);
      return await handlers.retry(parsed.part);
    }
    if (command === HostContracts.setMenu.name) {
      const parsed = HostContracts.setMenu.parseRequest(payload);
      host.menuUpdates.push(parsed.labels);
      return await handlers.setMenu(parsed.labels);
    }
    if (command === HostContracts.closeReply.name) {
      const parsed = HostContracts.closeReply.parseRequest(payload);
      host.closeReplies.push(parsed);
      return await handlers.closeReply(parsed);
    }
    throw new Error(`Unexpected invoke command: ${command}`);
  });
}

function _makeListenMock(options: {
  host: { order: string[]; unlistenCalls: number };
  handlers: HostHandlersState;
}): ReturnType<typeof vi.fn> {
  const { host, handlers } = options;
  return vi.fn(
    async (
      channel: string,
      callback: (event: { payload: unknown }) => void,
    ) => {
      host.order.push(`listen:${channel}`);
      await handlers.listen();
      handlers.listeners.add(callback);
      return () => {
        host.unlistenCalls += 1;
        handlers.listeners.delete(callback);
        return handlers.unlisten();
      };
    },
  );
}

/** Shared all-ready parts record for healthy desktop bootstrap tests. */
export const READY_HOST_PARTS: HostParts = {
  session: "ready",
  database: "ready",
  query: "ready",
};

/** Shared all-failed parts record for multi-part recovery tests. */
export const ALL_FAILED_HOST_PARTS: HostParts = {
  session: "failed",
  database: "failed",
  query: "failed",
};

/** Returns a zeroed web-service side-effect counter record. */
export function makeZeroWebServiceCounters(): WebServiceCounters {
  return { ...ZERO_WEB_COUNTERS };
}

/** Creates a manually resolvable promise for deterministic async ordering. */
export function makeDeferred<T>(): Deferred<T> {
  let resolvePromise: (value: T) => void = () => {};
  let rejectPromise: (reason: unknown) => void = () => {};
  const promise = new Promise<T>((resolveFn, rejectFn) => {
    resolvePromise = resolveFn;
    rejectPromise = rejectFn;
  });
  return { promise, resolve: resolvePromise, reject: rejectPromise };
}

/** Builds a valid `HostParts` record with every part defaulting to inactive. */
export function makeHostParts(overrides: Partial<HostParts> = {}): HostParts {
  return {
    session: overrides.session ?? "inactive",
    database: overrides.database ?? "inactive",
    query: overrides.query ?? "inactive",
  };
}

/** Builds a retryable typed `HostError` for failed desktop part tests. */
export function makeRetryablePartError(): HostError {
  return { code: "internal_error", retryable: true, details: {} };
}

/** Builds a non-retryable typed `HostError` for failed desktop part tests. */
export function makeNonRetryablePartError(): HostError {
  return { code: "internal_error", retryable: false, details: {} };
}

/** Builds a valid `HostSnapshot` with optional sequence, parts, and errors. */
export function makeHostSnapshot(
  options: {
    seq?: number;
    parts?: Partial<HostParts>;
    partErrors?: HostPartErrors;
  } = {},
): HostSnapshot {
  const { seq = 1, parts = {}, partErrors } = options;
  if (partErrors && Object.keys(partErrors).length > 0) {
    return { seq, platform: "desktop", parts: makeHostParts(parts), partErrors };
  }
  return { seq, platform: "desktop", parts: makeHostParts(parts) };
}

/** Returns the expected user-facing English title for a failed part. */
export function getExpectedFailureCopyForPart(part: Part): string {
  return EXPECTED_PART_COPY[part];
}

/** Returns the expected manual recovery instruction fragment for a part. */
export function getExpectedManualCopyForPart(part: Part): string {
  return EXPECTED_MANUAL_PART_COPY[part];
}

/** Asserts that no allowlisted technical diagnostic code renders in `el`. */
export function expectNoVisibleErrorCodes(element: HTMLElement): void {
  const text = element.textContent ?? "";
  FORBIDDEN_VISIBLE_CODES.forEach((code) => {
    if (text.includes(code)) {
      throw new Error(`Unexpected visible diagnostic code "${code}" in alert`);
    }
  });
}

/** Builds a `HostParts` record with a single part set to the given state. */
export function makeSinglePartState(options: {
  part: Part;
  state: PartState;
  fallback?: PartState;
}): HostParts {
  const { part, state, fallback = "inactive" } = options;
  return {
    session: part === "session" ? state : fallback,
    database: part === "database" ? state : fallback,
    query: part === "query" ? state : fallback,
  };
}

function _resetMockHostState(state: MockHostState): void {
  state.order.length = 0;
  state.retried.length = 0;
  state.menuUpdates.length = 0;
  state.closeReplies.length = 0;
  state.snapshotCalls = 0;
  state.unlistenCalls = 0;
}

/** Creates an isolated mock Tauri host controller for bootstrap tests. */
export function makeMockDesktopHost(): MockDesktopHost {
  const handlers = _makeDefaultHandlers();
  const state: MockHostState = {
    order: [],
    retried: [],
    menuUpdates: [],
    closeReplies: [],
    snapshotCalls: 0,
    unlistenCalls: 0,
  };
  const invokeMock = _makeInvokeMock({ host: state, handlers });
  const listenMock = _makeListenMock({ host: state, handlers });
  const reset = () => {
    _resetMockHostState(state);
    invokeMock.mockClear();
    listenMock.mockClear();
    _resetHandlers(handlers);
  };
  return {
    order: state.order,
    retried: state.retried,
    menuUpdates: state.menuUpdates,
    closeReplies: state.closeReplies,
    get snapshotCalls() { return state.snapshotCalls; },
    get unlistenCalls() { return state.unlistenCalls; },
    setSnapshotHandler: (h) => { handlers.snapshot = h; },
    setRetryHandler: (h) => { handlers.retry = h; },
    setMenuHandler: (h) => { handlers.setMenu = h; },
    setCloseReplyHandler: (h) => { handlers.closeReply = h; },
    setListenHandler: (h) => { handlers.listen = h; },
    setUnlistenHandler: (h) => { handlers.unlisten = h; },
    emitHostEvent: (event) => {
      handlers.listeners.forEach((listener) => {
        listener({ payload: event });
      });
    },
    invokeMock,
    listenMock,
    reset,
  };
}

/** Resets document root, platform markers, and nonce tags between tests. */
export function resetDesktopDom(): void {
  document.body.innerHTML = '<div id="root"></div>';
  document.documentElement.dir = "ltr";
  document.documentElement.lang = "en";
  delete document.documentElement.dataset.avaPlatform;
  const desktopWindow: Window & { __AVA_PLATFORM__?: string } = window;
  delete desktopWindow.__AVA_PLATFORM__;
  document
    .querySelectorAll("style[data-ava-style-nonce], style[data-mantine-styles]")
    .forEach((element) => { element.remove(); });
}

/** Inserts a Tauri-style nonce placeholder element into `document.head`. */
export function mountStyleNonceElement(nonce: string): HTMLStyleElement {
  const nonceStyle = document.createElement("style");
  nonceStyle.setAttribute("data-ava-style-nonce", "");
  nonceStyle.setAttribute("nonce", nonce);
  document.head.append(nonceStyle);
  return nonceStyle;
}

/** Captures Node `unhandledRejection` events during a test step. */
export function startUnhandledRejectionCapture(): {
  rejections: unknown[];
  stop: () => void;
} {
  const rejections: unknown[] = [];
  const onRejection = (reason: unknown) => {
    rejections.push(reason);
  };
  process.on("unhandledRejection", onRejection);
  return {
    rejections,
    stop: () => {
      process.off("unhandledRejection", onRejection);
    },
  };
}
