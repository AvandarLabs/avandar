/**
 * Behavioral tests for desktop bootstrap, per-part recovery (F3), sequence gap
 * reconciliation, signed-out interaction, RTL/keyboard accessibility, CSP/nonce
 * handling, and desktop Vite config inheritance.
 */

import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isDesktop } from "$/platform/isDesktop";
import { HostContracts } from "$/platform/ipc/contracts/HostContracts";
import { activateLocale } from "@/i18n/i18n";
import { startDesktop, stopDesktop } from "../bootstrap";
import {
  applyHostSnapshot,
  makeReconcilerFromSnapshot,
} from "../hostEventReconciler";
import {
  ALL_FAILED_HOST_PARTS,
  expectStrictDesktopPolicy,
  getExpectedDiagnosticCodeForPart,
  getExpectedFailureCopyForPart,
  getPluginNamesFromViteConfig,
  makeDeferred,
  makeGapSnapshotHandler,
  makeHostSnapshot,
  makeMockDesktopHost,
  makeSentinelBaseConfig,
  makeSinglePartState,
  makeZeroWebServiceCounters,
  mountStyleNonceElement,
  READY_HOST_PARTS,
  readDesktopPolicyFiles,
  resetDesktopDom,
} from "./bootstrap.fixtures";
import type { WebServiceCounters } from "./bootstrap.fixtures";
import type {
  HostParts,
  HostSnapshot,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { ConfigEnv, UserConfig } from "vite";

const mockHost = vi.hoisted(() => {
  return { invoke: vi.fn(), listen: vi.fn() };
});
const webCounts: WebServiceCounters = vi.hoisted(() => {
  return {
    mainImports: 0,
    serviceWorkerCalls: 0,
    webAuthCalls: 0,
    dexieCalls: 0,
    persistedCacheCalls: 0,
  };
});

vi.mock("@tauri-apps/api/core", () => {
  return { invoke: (...a: unknown[]) => { return mockHost.invoke(...a); } };
});
vi.mock("@tauri-apps/api/event", () => {
  return { listen: (...a: unknown[]) => { return mockHost.listen(...a); } };
});
vi.mock("@/main", () => { webCounts.mainImports += 1; return {}; });
vi.mock(
  "@/lib/offline/registerOfflineServiceWorker/registerOfflineServiceWorker",
  () => {
    return {
      registerOfflineServiceWorker: () => {
        webCounts.serviceWorkerCalls += 1;
      },
    };
  },
);
vi.mock("@/clients/AuthClient/AuthClient", () => {
  return {
    AuthClient: {
      registerSessionExpiredHandler: () => {
        webCounts.webAuthCalls += 1;
      },
    },
  };
});
vi.mock("@/db/dexie/AvaDexie", () => {
  return { AvaDexie: { syncDBVersion: () => { webCounts.dexieCalls += 1; } } };
});
vi.mock(
  "@/components/providers/AvandarQueryClientProvider/AvandarQueryClientProvider",
  () => {
    return {
      AvandarQueryClientProvider: () => {
        webCounts.persistedCacheCalls += 1;
        return null;
      },
    };
  },
);

const hostController = makeMockDesktopHost();

function _expectNoWebServicesInitialized(): void {
  expect(webCounts).toEqual(makeZeroWebServiceCounters());
}

async function _startWithSnapshot(snapshot: HostSnapshot): Promise<void> {
  hostController.setSnapshotHandler(async () => { return snapshot; });
  await act(async () => { await startDesktop(); });
  await waitFor(() => { expect(screen.getByRole("main")).toBeInTheDocument(); });
}

async function _startWithFailure(part: Part): Promise<void> {
  const parts = makeSinglePartState({ part, state: "failed" });
  await _startWithSnapshot(makeHostSnapshot({ seq: 1, parts }));
}

async function _emitParts(options: {
  seq: number;
  parts: HostParts;
}): Promise<void> {
  await act(async () => {
    hostController.emitHostEvent({
      seq: options.seq,
      kind: "parts",
      payload: options.parts,
    });
  });
}

beforeEach(() => {
  hostController.reset();
  Object.assign(webCounts, makeZeroWebServiceCounters());
  resetDesktopDom();
  mockHost.invoke.mockImplementation((cmd: string, payload?: unknown) => {
    return hostController.invokeMock(cmd, payload);
  });
  mockHost.listen.mockImplementation(
    (channel: string, cb: (event: { payload: unknown }) => void) => {
      return hostController.listenMock(channel, cb);
    },
  );
});

afterEach(async () => {
  await act(async () => { stopDesktop(); });
  await activateLocale("en");
  resetDesktopDom();
});

describe("desktop bootstrap", () => {
  it.each(["session", "database", "query"] as const)(
    "recovers only %s without starting web auth",
    async (part) => {
      await _startWithFailure(part);
      const alert = screen.getByRole("alert");
      expect(alert).toHaveTextContent(getExpectedFailureCopyForPart(part));
      expect(alert).toHaveTextContent(getExpectedDiagnosticCodeForPart(part));

      fireEvent.click(screen.getByRole("button", { name: "Retry" }));
      await waitFor(() => { expect(hostController.retried).toEqual([part]); });
      _expectNoWebServicesInitialized();

    await _emitParts({ seq: 2, parts: makeSinglePartState({ part, state: "ready" }) });
    await waitFor(() => { expect(screen.queryByRole("alert")).not.toBeInTheDocument(); });
    },
  );

  it("retries only the chosen part when all subsystems fail", async () => {
    await _startWithSnapshot(
      makeHostSnapshot({ seq: 1, parts: ALL_FAILED_HOST_PARTS }),
    );
    const alerts = screen.getAllByRole("alert");
    expect(alerts).toHaveLength(3);
    const databaseAlert = alerts.find((element) => {
      return element.textContent?.includes(getExpectedFailureCopyForPart("database"));
    });
    if (!databaseAlert) {
      throw new Error("Expected database recovery alert");
    }
    fireEvent.click(within(databaseAlert).getByRole("button", { name: "Retry" }));
    await waitFor(() => { expect(hostController.retried).toEqual(["database"]); });
    _expectNoWebServicesInitialized();
  });

  it("marks desktop synchronously, subscribes first, and imports shell after validation", async () => {
    const deferredSnapshot = makeDeferred<HostSnapshot>();
    let shellImported = false;
    hostController.setSnapshotHandler(() => {
      return deferredSnapshot.promise;
    });

    const bootPromise = startDesktop({
      loadDesktopRoot: async () => {
        shellImported = true;
        hostController.order.push("import:DesktopRoot");
        return await import("../DesktopRoot");
      },
    });
    expect(document.documentElement.dataset.avaPlatform).toBe("desktop");
    expect(isDesktop()).toBe(true);
    await waitFor(() => {
      expect(hostController.order).toEqual([
        `listen:${HostContracts.EVENT_CHANNEL}`,
        `invoke:${HostContracts.snapshot.name}`,
      ]);
    });
    expect(shellImported).toBe(false);

    deferredSnapshot.resolve(makeHostSnapshot({ seq: 1 }));
    await act(async () => { await bootPromise; });
    await waitFor(() => { expect(screen.getByRole("main")).toBeInTheDocument(); });
    expect(hostController.order).toEqual([
      `listen:${HostContracts.EVENT_CHANNEL}`,
      `invoke:${HostContracts.snapshot.name}`,
      "import:DesktopRoot",
    ]);
    _expectNoWebServicesInitialized();
  });

  it("holds gapped events through stale snapshots and ignores older snapshots", async () => {
    const staleSnap = makeDeferred<HostSnapshot>();
    const freshSnap = makeDeferred<HostSnapshot>();
    hostController.setSnapshotHandler(
      makeGapSnapshotHandler({ initialSeq: 7, staleSnap, freshSnap }),
    );
    await act(async () => { await startDesktop(); });
    await waitFor(() => { expect(screen.getByRole("main")).toBeInTheDocument(); });

    await _emitParts({ seq: 9, parts: { ...READY_HOST_PARTS, query: "failed" } });
    await waitFor(() => { expect(hostController.snapshotCalls).toBe(2); });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await act(async () => {
      staleSnap.resolve(makeHostSnapshot({ seq: 8, parts: READY_HOST_PARTS }));
      await staleSnap.promise;
    });
    await waitFor(() => { expect(hostController.snapshotCalls).toBe(3); });
    await _emitParts({ seq: 10, parts: { ...READY_HOST_PARTS, database: "failed" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await act(async () => {
      freshSnap.resolve(makeHostSnapshot({ seq: 10, parts: READY_HOST_PARTS }));
      await freshSnap.promise;
    });
    await _emitParts({ seq: 11, parts: { ...READY_HOST_PARTS, query: "failed" } });
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(getExpectedFailureCopyForPart("query"));
    });
    const baseSnap = makeHostSnapshot({ seq: 10, parts: READY_HOST_PARTS });
    const older = applyHostSnapshot({
      state: makeReconcilerFromSnapshot(baseSnap),
      snapshot: makeHostSnapshot({ seq: 6, parts: ALL_FAILED_HOST_PARTS }),
    });
    expect(older.applied).toBe(false);
    expect(older.state.lastSeq).toBe(10);
  });

  it("stays in local recovery without leaking markers on handshake failure", async () => {
    let desktopRootLoaded = false;
    let shouldFail = true;
    hostController.setSnapshotHandler(async () => {
      if (shouldFail) {
        throw new Error("MARKER_HANDSHAKE_SECRET_42");
      }
      return makeHostSnapshot({ seq: 1 });
    });

    await act(async () => {
      await startDesktop({
        loadDesktopRoot: async () => {
          desktopRootLoaded = true;
          return await import("../DesktopRoot");
        },
      });
    });
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("host_unavailable");
    });
    expect(desktopRootLoaded).toBe(false);
    expect(document.body.textContent).not.toContain("MARKER_HANDSHAKE_SECRET_42");
    _expectNoWebServicesInitialized();

    shouldFail = false;
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => { expect(desktopRootLoaded).toBe(true); });
  });

  it("displays safe HostError codes and redacts raw retry errors", async () => {
    hostController.setRetryHandler(async () => {
      throw new Error("MARKER_RETRY_SECRET_99");
    });
    await _startWithFailure("query");

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("retry_failed");
    });
    expect(document.body.textContent).not.toContain("MARKER_RETRY_SECRET_99");

    hostController.setRetryHandler(async () => {
      throw { code: "part_not_retryable", retryable: false, details: {} };
    });
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("part_not_retryable");
    });
  });

  it("reveals signed-out note on click and supports keyboard focus without web auth", async () => {
    await _startWithFailure("database");
    const browserButton = screen.getByRole("button", {
      name: "Continue in your browser",
    });
    expect(browserButton).toBeVisible();
    expect(browserButton).toHaveAttribute("aria-expanded", "false");

    browserButton.focus();
    expect(browserButton).toHaveFocus();
    fireEvent.click(browserButton);
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        /not available in this desktop build yet/i,
      );
    });
    expect(browserButton).toHaveAttribute("aria-expanded", "true");
    const retryButton = screen.getByRole("button", { name: "Retry" });
    retryButton.focus();
    expect(retryButton).toHaveFocus();
    _expectNoWebServicesInitialized();
  });

  it("renders translated Arabic copy and sets document dir to rtl", async () => {
    await _startWithFailure("session");
    await act(async () => { await activateLocale("ar"); });
    await waitFor(() => { expect(document.documentElement.dir).toBe("rtl"); });
    expect(document.documentElement.lang).toBe("ar");
    expect(
      screen.queryByRole("button", { name: "Continue in your browser" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("desktop_session_failed");
  });

  it("applies Tauri style nonces to Mantine style tags under strict CSP", async () => {
    mountStyleNonceElement("tauri-nonce-987654");
    await _startWithSnapshot(makeHostSnapshot({ seq: 1 }));
    const mantineStyles = Array.from(
      document.querySelectorAll("style[data-mantine-styles]"),
    );
    expect(mantineStyles.length).toBeGreaterThan(0);
    mantineStyles.forEach((styleElement) => {
      expect(styleElement.getAttribute("nonce")).toBe("tauri-nonce-987654");
    });
    const policyFiles = await readDesktopPolicyFiles(import.meta.dirname);
    expectStrictDesktopPolicy(policyFiles);
  });

  it("inherits sentinel defines from vite.config.ts for command and mode without PWA", async () => {
    const receivedEnvs: ConfigEnv[] = [];
    const sentinelFactory = vi.fn(
      async (env: ConfigEnv): Promise<UserConfig> => {
        receivedEnvs.push(env);
        return makeSentinelBaseConfig(env);
      },
    );
    vi.resetModules();
    vi.doMock("../../../vite.config", () => { return { default: sentinelFactory }; });
    try {
      const mod = await import("../../../vite.desktop.config");
      const configFactory = mod.default as (
        env: ConfigEnv,
      ) => Promise<UserConfig> | UserConfig;
      const targetEnv: ConfigEnv = { command: "build", mode: "production", isSsrBuild: false, isPreview: false };
      const resolvedConfig = await configFactory(targetEnv);

      expect(receivedEnvs).toEqual([targetEnv]);
      expect(resolvedConfig.define?.__SENTINEL_BUILD_IDENTITY__).toBe('"build:production:sentinel"');
      expect(resolvedConfig.build?.outDir).toBe("dist-desktop");
      const pluginNames = await getPluginNamesFromViteConfig(resolvedConfig);
      expect(pluginNames).toContain("vite:react-babel");
      expect(pluginNames).toContain("lingui");
      expect(pluginNames.some((name) => { return name.startsWith("vite-plugin-pwa"); })).toBe(false);
    } finally {
      vi.doUnmock("../../../vite.config");
      vi.resetModules();
    }
  });
});
