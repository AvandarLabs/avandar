/**
 * Behavioral tests for desktop bootstrap, independent per-part recovery,
 * sequence gap reconciliation, signed-out interaction, RTL/keyboard access,
 * CSP/nonce handling, and desktop Vite config inheritance.
 */

import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { startDesktop, stopDesktop } from "../bootstrap";
import { getDesktopDiagnostics } from "../desktopDiagnostics";
import { getDesktopStyleNonce } from "../desktopStyleNonce";
import {
  expectNoVisibleErrorCodes,
  getExpectedFailureCopyForPart,
  getExpectedManualCopyForPart,
} from "./bootstrap.copy.fixtures";
import {
  ALL_FAILED_HOST_PARTS,
  makeHostSnapshot,
  makeMockDesktopHost,
  makeRetryablePartError,
  makeSinglePartState,
  makeZeroWebServiceCounters,
  mountStyleNonceElement,
  startUnhandledRejectionCapture,
} from "./bootstrap.fixtures";
import {
  expectConcurrentGapAndRetryBounds,
  expectPreSnapshotDuplicateAndReplay,
  expectPreSnapshotGapResnapshot,
  expectStaleGapReconciliation,
} from "./bootstrap.gaps.fixtures";
import {
  preloadDesktopUi,
  resetBootstrapHarness,
  tearDownBootstrapHarness,
  bootDesktopWithSnapshot,
  emitPartsEventInAct,
  makeStartupFailureSnapshot,
} from "./bootstrap.harness.fixtures";
import {
  evaluateDesktopConfigExport,
  expectDesktopViteConfigInheritance,
  expectStrictDesktopPolicy,
  makeSentinelBaseConfig,
  readDesktopPolicyFiles,
} from "./bootstrap.policy.fixtures";
import {
  expectAllRenderedStylesHaveNonce,
  expectRetryRedactionAndLateRejection,
  triggerRejectingComponentRetries,
} from "./bootstrap.scenarios.fixtures";
import {
  expectOrderedDesktopStartup,
  expectRtlPreservedAcrossHandshakeRetry,
} from "./bootstrap.startup.fixtures";
import type {
  HostPartErrors,
  HostParts,
  HostSnapshot,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { WebServiceCounters } from "./bootstrap.fixtures";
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

vi.mock("@mantine/core/styles.css", () => {
  return {};
});
vi.mock("@/config/Theme/animationPresets.css", () => {
  return {};
});
vi.mock("../desktop.css", () => {
  return {};
});
vi.mock("@tauri-apps/api/core", () => {
  return {
    invoke: (...a: unknown[]) => {
      return mockHost.invoke(...a);
    },
  };
});
vi.mock("@tauri-apps/api/event", () => {
  return {
    listen: (...a: unknown[]) => {
      return mockHost.listen(...a);
    },
  };
});
vi.mock("@/main", () => {
  webCounts.mainImports += 1;
  return {};
});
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
  return {
    AvaDexie: {
      syncDBVersion: () => {
        webCounts.dexieCalls += 1;
      },
    },
  };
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
  await bootDesktopWithSnapshot({ hostController, snapshot });
}
async function _startWithFailure(
  part: Part,
  options: { retryable?: boolean } = {},
): Promise<void> {
  await _startWithSnapshot(
    makeStartupFailureSnapshot({ part, retryable: options.retryable }),
  );
}
async function _emitParts(options: {
  seq: number;
  parts: HostParts;
  partErrors?: HostPartErrors;
}): Promise<void> {
  await emitPartsEventInAct({ hostController, ...options });
}

beforeAll(preloadDesktopUi, 15_000);

beforeEach(() => {
  resetBootstrapHarness({ hostController, mockHost, webCounts });
});

afterEach(tearDownBootstrapHarness);

describe("desktop bootstrap", () => {
  it.each(["session", "database", "query"] as const)(
    "recovers only %s without starting web auth",
    async (part) => {
      await _startWithFailure(part, { retryable: true });
      const alert = screen.getByRole("alert");
      expect(alert).toHaveTextContent(getExpectedFailureCopyForPart(part));
      expectNoVisibleErrorCodes(alert);
      expect(getDesktopDiagnostics().parts[part]).toBe("internal_error");
      fireEvent.click(screen.getByRole("button", { name: "Retry" }));
      await waitFor(() => {
        expect(hostController.retried).toEqual([part]);
      });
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

  it("explains the next step without Retry when another attempt cannot help", async () => {
    await _startWithFailure("database", { retryable: false });
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(getExpectedFailureCopyForPart("database"));
    expect(alert).toHaveTextContent(getExpectedManualCopyForPart("database"));
    expectNoVisibleErrorCodes(alert);
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
    expect(hostController.retried).toEqual([]);
    _expectNoWebServicesInitialized();
  });

  it("retries only the chosen part when all subsystems fail", async () => {
    const snap = makeHostSnapshot({
      seq: 1,
      parts: ALL_FAILED_HOST_PARTS,
      partErrors: {
        session: makeRetryablePartError(),
        database: makeRetryablePartError(),
        query: makeRetryablePartError(),
      },
    });
    await _startWithSnapshot(snap);
    const alerts = screen.getAllByRole("alert");
    expect(alerts).toHaveLength(3);
    const dbAlert = alerts.find((el) => {
      return el.textContent?.includes(
        getExpectedFailureCopyForPart("database"),
      );
    });
    if (!dbAlert) {
      throw new Error("Expected database recovery alert");
    }
    fireEvent.click(within(dbAlert).getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(hostController.retried).toEqual(["database"]);
    });
    _expectNoWebServicesInitialized();
  });

  it("marks desktop synchronously, subscribes first, and imports shell after validation", async () => {
    await expectOrderedDesktopStartup(hostController);
    _expectNoWebServicesInitialized();
  });

  it("buffers pre-snapshot events for duplicate drop, in-order replay, and gap resnapshot", async () => {
    const args = { hostController, startDesktop, emitParts: _emitParts };
    await expectPreSnapshotDuplicateAndReplay(args);
    await expectPreSnapshotGapResnapshot(args);
  });

  it("holds gapped events through stale snapshots and ignores older snapshots", async () => {
    const args = { hostController, startDesktop, emitParts: _emitParts };
    await expectStaleGapReconciliation(args);
  });

  it("recovers from concurrent gap during failing resnapshot and bounds broken hosts", async () => {
    const args = { hostController, startDesktop, emitParts: _emitParts };
    await expectConcurrentGapAndRetryBounds(args);
  });

  it("keeps handshake recovery mounted while retrying and preserves Arabic RTL across retry", async () => {
    await expectRtlPreservedAcrossHandshakeRetry(hostController);
  });

  it("redacts retry errors, hides Retry on non-retryable HostError, and ignores late rejections", async () => {
    await expectRetryRedactionAndLateRejection({
      hostController,
      startWithFailure: _startWithFailure,
      emitParts: _emitParts,
    });
  });

  it("handles rejecting async unlisten and rejecting retry props without unhandled rejections", async () => {
    const capture = startUnhandledRejectionCapture();
    try {
      hostController.setUnlistenHandler(() => {
        return Promise.reject(new Error("unlisten_fail"));
      });
      await _startWithSnapshot(makeHostSnapshot({ seq: 1 }));
      await act(async () => {
        stopDesktop();
      });
      await triggerRejectingComponentRetries();
      await new Promise((done) => {
        setTimeout(done, 20);
      });
      expect(capture.rejections).toEqual([]);
    } finally {
      capture.stop();
    }
  });

  it("reveals signed-out note on click and supports keyboard focus without web auth", async () => {
    await _startWithFailure("database", { retryable: true });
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
    screen.getByRole("button", { name: "Retry" }).focus();
    expect(screen.getByRole("button", { name: "Retry" })).toHaveFocus();
    _expectNoWebServicesInitialized();
  });

  it("keeps Continue in your browser mounted and preserves its note when session is ready", async () => {
    await _startWithSnapshot(
      makeHostSnapshot({
        seq: 1,
        parts: { session: "ready", database: "failed", query: "ready" },
        partErrors: { database: makeRetryablePartError() },
      }),
    );
    const readySessionButton = screen.getByRole("button", {
      name: "Continue in your browser",
    });
    expect(readySessionButton).toBeVisible();
    fireEvent.click(readySessionButton);
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        /not available in this desktop build yet/i,
      );
    });
    await _emitParts({
      seq: 2,
      parts: { session: "ready", database: "ready", query: "ready" },
    });
    await waitFor(() => {
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
    expect(
      screen.getByRole("button", { name: "Continue in your browser" }),
    ).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent(
      /not available in this desktop build yet/i,
    );
    _expectNoWebServicesInitialized();

    await act(async () => {
      stopDesktop();
    });
    resetBootstrapHarness({ hostController, mockHost, webCounts });

    await _startWithSnapshot(
      makeHostSnapshot({
        seq: 1,
        parts: { session: "failed", database: "ready", query: "ready" },
        partErrors: { session: makeRetryablePartError() },
      }),
    );
    const failedSessionButton = screen.getByRole("button", {
      name: "Continue in your browser",
    });
    fireEvent.click(failedSessionButton);
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        /not available in this desktop build yet/i,
      );
    });
    await _emitParts({
      seq: 2,
      parts: { session: "ready", database: "ready", query: "ready" },
    });
    await waitFor(() => {
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
    expect(
      screen.getByRole("button", { name: "Continue in your browser" }),
    ).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent(
      /not available in this desktop build yet/i,
    );
    _expectNoWebServicesInitialized();
  });

  it("applies Tauri style nonces to all rendered style tags, handles IDL fallback, and enforces exact CSP", async () => {
    const placeholder = mountStyleNonceElement("__TAURI_STYLE_NONCE__");
    expect(getDesktopStyleNonce()).toBeUndefined();
    placeholder.setAttribute("nonce", "");
    Object.defineProperty(placeholder, "nonce", {
      configurable: true,
      value: "tauri-idl-nonce-42",
    });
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
    vi.doMock("../../../vite.config", () => {
      return { default: sentinelFactory };
    });
    try {
      const mod = await import("../../../vite.desktop.config");
      const targetEnv: ConfigEnv = {
        command: "build",
        mode: "production",
        isSsrBuild: false,
        isPreview: false,
      };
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
