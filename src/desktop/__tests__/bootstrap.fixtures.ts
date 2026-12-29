/**
 * Shared test doubles and scenario helpers for desktop bootstrap tests.
 * Keeps `bootstrap.test.tsx` focused on behavioral claims and under the
 * file-length limit.
 */

import { vi } from "vitest";
import { HostContracts } from "$/platform/ipc/contracts/HostContracts";
import type {
  HostCloseReplyRequest,
  HostEvent,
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
  session: "Account session could not start",
  database: "Local storage could not start",
  query: "Local query engine could not start",
};

const EXPECTED_PART_CODES: Record<Part, string> = {
  session: "desktop_session_failed",
  database: "desktop_database_failed",
  query: "desktop_query_failed",
};

const ZERO_WEB_COUNTERS: WebServiceCounters = {
  mainImports: 0,
  serviceWorkerCalls: 0,
  webAuthCalls: 0,
  dexieCalls: 0,
  persistedCacheCalls: 0,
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
  const defaults = _makeDefaultHandlers();
  handlers.snapshot = defaults.snapshot;
  handlers.retry = defaults.retry;
  handlers.setMenu = defaults.setMenu;
  handlers.closeReply = defaults.closeReply;
  handlers.listen = defaults.listen;
  handlers.unlisten = defaults.unlisten;
  handlers.listeners.clear();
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

/** Builds a valid `HostSnapshot` with optional sequence and part overrides. */
export function makeHostSnapshot(
  options: { seq?: number; parts?: Partial<HostParts> } = {},
): HostSnapshot {
  const { seq = 1, parts = {} } = options;
  return { seq, platform: "desktop", parts: makeHostParts(parts) };
}

/** Returns the expected user-facing English copy fragment for a failed part. */
export function getExpectedFailureCopyForPart(part: Part): string {
  return EXPECTED_PART_COPY[part];
}

/** Returns the safe static diagnostic code expected for a failed part. */
export function getExpectedDiagnosticCodeForPart(part: Part): string {
  return EXPECTED_PART_CODES[part];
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
    state.order.length = 0;
    state.retried.length = 0;
    state.menuUpdates.length = 0;
    state.closeReplies.length = 0;
    state.snapshotCalls = 0;
    state.unlistenCalls = 0;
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
    setSnapshotHandler: (handler) => { handlers.snapshot = handler; },
    setRetryHandler: (handler) => { handlers.retry = handler; },
    setMenuHandler: (handler) => { handlers.setMenu = handler; },
    setCloseReplyHandler: (handler) => { handlers.closeReply = handler; },
    setListenHandler: (handler) => { handlers.listen = handler; },
    setUnlistenHandler: (handler) => { handlers.unlisten = handler; },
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
    .forEach((element) => {
      element.remove();
    });
}

/** Inserts a Tauri-style nonce placeholder element into `document.head`. */
export function mountStyleNonceElement(nonce: string): HTMLStyleElement {
  const nonceStyle = document.createElement("style");
  nonceStyle.setAttribute("data-ava-style-nonce", "");
  nonceStyle.setAttribute("nonce", nonce);
  document.head.append(nonceStyle);
  return nonceStyle;
}

/** Builds a sequential snapshot handler for gap + stale snapshot testing. */
export function makeGapSnapshotHandler(options: {
  initialSeq: number;
  staleSnap: Deferred<HostSnapshot>;
  freshSnap: Deferred<HostSnapshot>;
}): () => Promise<HostSnapshot> {
  const { initialSeq, staleSnap, freshSnap } = options;
  let callCount = 0;
  return () => {
    callCount += 1;
    if (callCount === 1) {
      return Promise.resolve(
        makeHostSnapshot({ seq: initialSeq, parts: READY_HOST_PARTS }),
      );
    }
    return callCount === 2 ? staleSnap.promise : freshSnap.promise;
  };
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

/** Builds a snapshot handler that fails via `firstResnap` then recovers. */
export function makeTransientResnapshotHandler(options: {
  initialSeq: number;
  firstResnap: Deferred<HostSnapshot>;
  recoveredSeq: number;
}): () => Promise<HostSnapshot> {
  const { initialSeq, firstResnap, recoveredSeq } = options;
  let calls = 0;
  return () => {
    calls += 1;
    if (calls === 1) {
      return Promise.resolve(
        makeHostSnapshot({ seq: initialSeq, parts: READY_HOST_PARTS }),
      );
    }
    if (calls === 2) {
      return firstResnap.promise;
    }
    return Promise.resolve(
      makeHostSnapshot({ seq: recoveredSeq, parts: READY_HOST_PARTS }),
    );
  };
}

/** Builds a snapshot handler whose initial call succeeds and retries fail. */
export function makePermanentFailureResnapshotHandler(
  initialSeq: number,
): () => Promise<HostSnapshot> {
  let calls = 0;
  return () => {
    calls += 1;
    if (calls === 1) {
      return Promise.resolve(
        makeHostSnapshot({ seq: initialSeq, parts: READY_HOST_PARTS }),
      );
    }
    return Promise.reject(new Error("permanent_fail"));
  };
}
