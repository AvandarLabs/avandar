/**
 * Behavioral tests for desktop bootstrap, independent per-part recovery,
 * sequence gap reconciliation, signed-out interaction, RTL/keyboard access,
 * CSP/nonce handling, and desktop Vite config inheritance.
 */

import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isDesktop } from "$/platform/isDesktop";
import { HostContracts } from "$/platform/ipc/contracts/HostContracts";
import { activateLocale } from "@/i18n/i18n";
import { startDesktop, stopDesktop } from "../bootstrap";
import { getDesktopStyleNonce } from "../desktopStyleNonce";
import {
  ALL_FAILED_HOST_PARTS,
  getExpectedDiagnosticCodeForPart,
  getExpectedFailureCopyForPart,
  makeDeferred,
  makeHostSnapshot,
  makeMockDesktopHost,
  makeSinglePartState,
  makeZeroWebServiceCounters,
  mountStyleNonceElement,
  resetDesktopDom,
  startUnhandledRejectionCapture,
} from "./bootstrap.fixtures";
import {
  evaluateDesktopConfigExport,
  expectDesktopViteConfigInheritance,
  expectStrictDesktopPolicy,
  makeSentinelBaseConfig,
  readDesktopPolicyFiles,
} from "./bootstrap.policy.fixtures";
import {
  expectAllRenderedStylesHaveNonce,
  expectConcurrentGapAndRetryBounds,
  expectPreSnapshotDuplicateAndReplay,
  expectPreSnapshotGapResnapshot,
  expectStaleGapReconciliation,
  triggerRejectingComponentRetries,
} from "./bootstrap.scenarios.fixtures";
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

vi.mock("@mantine/core/styles.css", () => { return {}; });
vi.mock("@/config/Theme/animationPresets.css", () => { return {}; });
vi.mock("../desktop.css", () => { return {}; });
vi.mock("@tauri-apps/api/core", () => {
  return { invoke: (...a: unknown[]) => { return mockHost.invoke(...a); } };
});
vi.mock("@tauri-apps/api/event", () => {
  return { listen: (...a: unknown[]) => { return mockHost.listen(...a); } };
});
vi.mock("@/main", () => { webCounts.mainImports += 1; return {}; });
vi.mock("@/lib/offline/registerOfflineServiceWorker/registerOfflineServiceWorker", () => {
  const registerOfflineServiceWorker = () => {
    webCounts.serviceWorkerCalls += 1;
  };
  return { registerOfflineServiceWorker };
});
vi.mock("@/clients/AuthClient/AuthClient", () => {
  const registerSessionExpiredHandler = () => { webCounts.webAuthCalls += 1; };
  return { AuthClient: { registerSessionExpiredHandler } };
});
vi.mock("@/db/dexie/AvaDexie", () => {
  return { AvaDexie: { syncDBVersion: () => { webCounts.dexieCalls += 1; } } };
});
vi.mock("@/components/providers/AvandarQueryClientProvider/AvandarQueryClientProvider", () => {
  const AvandarQueryClientProvider = () => {
    webCounts.persistedCacheCalls += 1;
    return null;
  };
  return { AvandarQueryClientProvider };
});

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
      await _emitParts({
        seq: 2,
        parts: makeSinglePartState({ part, state: "ready" }),
      });
      await waitFor(() => {
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      });
    },
  );

  it("retries only the chosen part when all subsystems fail", async () => {
    const snap = makeHostSnapshot({ seq: 1, parts: ALL_FAILED_HOST_PARTS });
    await _startWithSnapshot(snap);
    const alerts = screen.getAllByRole("alert");
    expect(alerts).toHaveLength(3);
    const dbAlert = alerts.find((el) => {
      return el.textContent?.includes(getExpectedFailureCopyForPart("database"));
    });
    if (!dbAlert) { throw new Error("Expected database recovery alert"); }
    fireEvent.click(within(dbAlert).getByRole("button", { name: "Retry" }));
    await waitFor(() => { expect(hostController.retried).toEqual(["database"]); });
    _expectNoWebServicesInitialized();
  });

  it("marks desktop synchronously, subscribes first, and imports shell after validation", async () => {
    const deferredSnap = makeDeferred<HostSnapshot>();
    let shellImported = false;
    hostController.setSnapshotHandler(() => { return deferredSnap.promise; });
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
    await act(async () => {
      deferredSnap.resolve(makeHostSnapshot({ seq: 1 }));
      await bootPromise;
    });
    await waitFor(() => { expect(screen.getByRole("main")).toBeInTheDocument(); });
    await waitFor(() => {
      expect(hostController.order).toEqual([
        `listen:${HostContracts.EVENT_CHANNEL}`,
        `invoke:${HostContracts.snapshot.name}`,
        "import:DesktopRoot",
        `invoke:${HostContracts.setMenu.name}`,
      ]);
    });
    _expectNoWebServicesInitialized();
  });

  it("buffers pre-snapshot events for duplicate drop, in-order replay, and gap resnapshot", async () => {
    await expectPreSnapshotDuplicateAndReplay({
      hostController,
      startDesktop,
      emitParts: _emitParts,
    });
    await expectPreSnapshotGapResnapshot({
      hostController,
      startDesktop,
      emitParts: _emitParts,
    });
  });

  it("holds gapped events through stale snapshots and ignores older snapshots", async () => {
    await expectStaleGapReconciliation({
      hostController,
      startDesktop,
      emitParts: _emitParts,
    });
  });

  it("recovers from concurrent gap during failing resnapshot and bounds broken hosts", async () => {
    await expectConcurrentGapAndRetryBounds({
      hostController,
      startDesktop,
      emitParts: _emitParts,
    });
  });

  it("classifies malformed snapshots as invalid_snapshot and transport TypeErrors as host_unavailable", async () => {
    let rootLoaded = false;
    let mode: "malformed" | "typeerror" | "ok" = "malformed";
    hostController.setSnapshotHandler(async () => {
      if (mode === "malformed") { return { seq: -1, platform: "web", secret: "MARKER_BAD_SNAP_77" }; }
      if (mode === "typeerror") { throw new TypeError("MARKER_TYPE_ERR_88"); }
      return makeHostSnapshot({ seq: 1 });
    });
    await act(async () => {
      await startDesktop({
        loadDesktopRoot: async () => { rootLoaded = true; return await import("../DesktopRoot"); },
      });
    });
    await waitFor(() => { expect(screen.getByRole("alert")).toHaveTextContent("invalid_snapshot"); });
    expect(rootLoaded).toBe(false);
    expect(document.body.textContent).not.toContain("MARKER_BAD_SNAP_77");
    _expectNoWebServicesInitialized();

    mode = "typeerror";
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => { expect(screen.getByRole("alert")).toHaveTextContent("host_unavailable"); });
    expect(document.body.textContent).not.toContain("MARKER_TYPE_ERR_88");

    mode = "ok";
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => { expect(rootLoaded).toBe(true); });
    await waitFor(() => { expect(screen.queryByRole("alert")).not.toBeInTheDocument(); });
    _expectNoWebServicesInitialized();
  });

  it("keeps handshake recovery mounted while retrying and preserves Arabic RTL across retry", async () => {
    const retryDeferred = makeDeferred<HostSnapshot>();
    let calls = 0;
    hostController.setSnapshotHandler(() => {
      calls += 1;
      return calls === 1 ? Promise.reject(new Error("down")) : retryDeferred.promise;
    });
    await act(async () => { await startDesktop(); });
    await waitFor(() => { expect(screen.getByRole("alert")).toHaveTextContent("host_unavailable"); });

    await act(async () => { await activateLocale("ar"); });
    await waitFor(() => { expect(document.documentElement.dir).toBe("rtl"); });
    const retryButton = screen.getByRole("button");
    fireEvent.click(retryButton);
    fireEvent.click(retryButton);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    await waitFor(() => { expect(hostController.snapshotCalls).toBe(2); });

    const arabicSnap = makeHostSnapshot({
      seq: 1,
      parts: makeSinglePartState({ part: "session", state: "failed" }),
    });
    await act(async () => {
      retryDeferred.resolve(arabicSnap);
      await retryDeferred.promise;
    });
    await waitFor(() => { expect(screen.getByRole("alert")).toHaveTextContent("desktop_session_failed"); });
    expect(document.documentElement.dir).toBe("rtl");
    expect(document.documentElement.lang).toBe("ar");
    expect(screen.queryByRole("button", { name: "Continue in your browser" })).not.toBeInTheDocument();
  });

  it("redacts raw retry errors, shows HostError codes, and drops late rejections after recovery", async () => {
    const lateRetry = makeDeferred<undefined>();
    let mode: "raw" | "host" | "late" = "raw";
    hostController.setRetryHandler(async () => {
      if (mode === "raw") { throw new Error("MARKER_RETRY_SECRET_99"); }
      if (mode === "host") { throw { code: "part_not_retryable", retryable: false, details: {} }; }
      return await lateRetry.promise;
    });
    await _startWithFailure("query");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => { expect(screen.getByRole("alert")).toHaveTextContent("retry_failed"); });
    expect(document.body.textContent).not.toContain("MARKER_RETRY_SECRET_99");

    mode = "host";
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => { expect(screen.getByRole("alert")).toHaveTextContent("part_not_retryable"); });

    mode = "late";
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await _emitParts({ seq: 2, parts: makeSinglePartState({ part: "query", state: "ready" }) });
    await waitFor(() => { expect(screen.queryByRole("alert")).not.toBeInTheDocument(); });
    await act(async () => { lateRetry.reject(new Error("late_failure")); });
    await _emitParts({ seq: 3, parts: makeSinglePartState({ part: "query", state: "failed" }) });
    await waitFor(() => { expect(screen.getByRole("alert")).toHaveTextContent("desktop_query_failed"); });
  });

  it("handles rejecting async unlisten and rejecting retry props without unhandled rejections", async () => {
    const capture = startUnhandledRejectionCapture();
    try {
      hostController.setUnlistenHandler(() => { return Promise.reject(new Error("unlisten_fail")); });
      await _startWithSnapshot(makeHostSnapshot({ seq: 1 }));
      await act(async () => { stopDesktop(); });
      await triggerRejectingComponentRetries();
      await new Promise((done) => { setTimeout(done, 20); });
      expect(capture.rejections).toEqual([]);
    } finally {
      capture.stop();
    }
  });

  it("reveals signed-out note on click and supports keyboard focus without web auth", async () => {
    await _startWithFailure("database");
    const browserButton = screen.getByRole("button", { name: "Continue in your browser" });
    expect(browserButton).toBeVisible();
    expect(browserButton).toHaveAttribute("aria-expanded", "false");
    browserButton.focus();
    expect(browserButton).toHaveFocus();
    fireEvent.click(browserButton);
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(/not available in this desktop build yet/i);
    });
    expect(browserButton).toHaveAttribute("aria-expanded", "true");
    screen.getByRole("button", { name: "Retry" }).focus();
    expect(screen.getByRole("button", { name: "Retry" })).toHaveFocus();
    _expectNoWebServicesInitialized();
  });

  it("applies Tauri style nonces to all rendered style tags, handles IDL fallback, and enforces exact CSP", async () => {
    const placeholder = mountStyleNonceElement("__TAURI_STYLE_NONCE__");
    expect(getDesktopStyleNonce()).toBeUndefined();
    placeholder.setAttribute("nonce", "");
    Object.defineProperty(placeholder, "nonce", { configurable: true, value: "tauri-idl-nonce-42" });
    expect(getDesktopStyleNonce()).toBe("tauri-idl-nonce-42");

    await _startWithSnapshot(makeHostSnapshot({ seq: 1 }));
    expectAllRenderedStylesHaveNonce("tauri-idl-nonce-42");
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
      const targetEnv: ConfigEnv = { command: "build", mode: "production", isSsrBuild: false, isPreview: false };
      const resolvedConfig = await evaluateDesktopConfigExport({
        configExport: mod.default,
        env: targetEnv,
      });
      await expectDesktopViteConfigInheritance({
        resolvedConfig,
        receivedEnvs,
        targetEnv,
      });
    } finally {
      vi.doUnmock("../../../vite.config");
      vi.resetModules();
    }
  });
});
