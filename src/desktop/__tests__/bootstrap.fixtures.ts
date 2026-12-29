/**
 * Shared test doubles and scenario helpers for desktop bootstrap tests.
 * Keeps `bootstrap.test.tsx` focused on behavioral claims and under the
 * file-length limit.
 */

import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { vi } from "vitest";
import { HostContracts } from "$/platform/ipc/contracts/HostContracts";
import type {
  HostEvent,
  HostParts,
  HostSnapshot,
  Part,
  PartState,
} from "$/platform/ipc/contracts/HostContracts";
import type { ConfigEnv, Plugin, PluginOption, UserConfig } from "vite";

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
  snapshotCalls: number;
  unlistenCalls: number;
  setSnapshotHandler: (handler: () => Promise<unknown>) => void;
  setRetryHandler: (handler: (part: Part) => Promise<unknown>) => void;
  setListenHandler: (handler: () => Promise<void>) => void;
  emitHostEvent: (event: HostEvent) => void;
  invokeMock: ReturnType<typeof vi.fn>;
  listenMock: ReturnType<typeof vi.fn>;
  reset: () => void;
};

type HostHandlersState = {
  snapshot: () => Promise<unknown>;
  retry: (part: Part) => Promise<unknown>;
  listen: () => Promise<void>;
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
    listen: async () => { return undefined; },
    listeners: new Set(),
  };
}

function _resetHandlers(handlers: HostHandlersState): void {
  const defaults = _makeDefaultHandlers();
  handlers.snapshot = defaults.snapshot;
  handlers.retry = defaults.retry;
  handlers.listen = defaults.listen;
  handlers.listeners.clear();
}

function _makeInvokeMock(options: {
  host: { order: string[]; retried: Part[]; snapshotCalls: number };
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
  const state = {
    order: [] as string[],
    retried: [] as Part[],
    snapshotCalls: 0,
    unlistenCalls: 0,
  };
  const invokeMock = _makeInvokeMock({ host: state, handlers });
  const listenMock = _makeListenMock({ host: state, handlers });
  const reset = () => {
    state.order.length = 0;
    state.retried.length = 0;
    state.snapshotCalls = 0;
    state.unlistenCalls = 0;
    invokeMock.mockClear();
    listenMock.mockClear();
    _resetHandlers(handlers);
  };

  return {
    order: state.order,
    retried: state.retried,
    get snapshotCalls() { return state.snapshotCalls; },
    get unlistenCalls() { return state.unlistenCalls; },
    setSnapshotHandler: (handler) => { handlers.snapshot = handler; },
    setRetryHandler: (handler) => { handlers.retry = handler; },
    setListenHandler: (handler) => { handlers.listen = handler; },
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
export function mountStyleNonceElement(nonce: string): void {
  const nonceStyle = document.createElement("style");
  nonceStyle.setAttribute("data-ava-style-nonce", "");
  nonceStyle.setAttribute("nonce", nonce);
  document.head.append(nonceStyle);
}

/** Flattens nested and promise-wrapped Vite plugin arrays into plugins. */
export async function flattenVitePlugins(
  plugins: PluginOption | PluginOption[] | undefined,
): Promise<Plugin[]> {
  if (!plugins) {
    return [];
  }
  const awaited = await plugins;
  if (!awaited || typeof awaited === "boolean") {
    return [];
  }
  if (Array.isArray(awaited)) {
    const nested = await Promise.all(
      awaited.map((item) => {
        return flattenVitePlugins(item);
      }),
    );
    return nested.flat();
  }
  return [awaited];
}

const REQUIRED_CSP_DIRECTIVES = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "object-src 'none'",
  "frame-src 'none'",
  "child-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "ipc:",
  "https://ipc.localhost",
] as const;

/** Asserts that the strict desktop CSP policy and HTML entry match contract. */
export function expectStrictDesktopPolicy(options: {
  csp: string;
  desktopHtml: string;
}): void {
  const { csp, desktopHtml } = options;
  REQUIRED_CSP_DIRECTIVES.forEach((directive) => {
    if (!csp.includes(directive)) {
      throw new Error(`Expected CSP to include "${directive}", got: ${csp}`);
    }
  });
  if (
    csp.includes("'unsafe-eval'") ||
    /(?:^|;\s*)(?:script-src|style-src)\s+[^;]*'unsafe-inline'/.test(csp)
  ) {
    throw new Error(`CSP permits forbidden unsafe directive: ${csp}`);
  }
  if (!desktopHtml.includes("data-ava-style-nonce")) {
    throw new Error("desktop.html must include data-ava-style-nonce");
  }
  ["fonts.googleapis.com", "featurebase", "/src/main.tsx"].forEach((banned) => {
    if (desktopHtml.includes(banned)) {
      throw new Error(`desktop.html must not contain "${banned}"`);
    }
  });
}

/** Reads `tauri.conf.json` CSP and `desktop.html` from the repository root. */
export async function readDesktopPolicyFiles(
  testDir: string,
): Promise<{ csp: string; desktopHtml: string }> {
  const repoRoot = resolve(testDir, "../../..");
  const tauriConfig = JSON.parse(
    await readFile(
      resolve(repoRoot, "apps/desktop/src-tauri/tauri.conf.json"),
      "utf8",
    ),
  ) as { app: { security: { csp?: string } } };
  const desktopHtml = await readFile(resolve(repoRoot, "desktop.html"), "utf8");
  return { csp: tauriConfig.app.security.csp ?? "", desktopHtml };
}

/** Builds a sentinel base Vite config matching `vite.config.ts`'s factory. */
export function makeSentinelBaseConfig(env: ConfigEnv): UserConfig {
  return {
    define: {
      "import.meta.env.VITE_APP_VERSION": '"0.0.0-test"',
      __SENTINEL_BUILD_IDENTITY__: JSON.stringify(
        `${env.command}:${env.mode}:sentinel`,
      ),
    },
    resolve: { alias: { "@": "/src", $: "/shared" } },
    plugins: [
      { name: "vite:react-babel" },
      { name: "lingui" },
      { name: "vite-plugin-pwa" },
      { name: "vite-plugin-pwa:build" },
    ],
  };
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

/** Returns plugin names from a resolved Vite config for assertions. */
export async function getPluginNamesFromViteConfig(
  config: UserConfig,
): Promise<string[]> {
  const plugins = await flattenVitePlugins(config.plugins);
  return plugins.map((plugin) => {
    return plugin.name;
  });
}
