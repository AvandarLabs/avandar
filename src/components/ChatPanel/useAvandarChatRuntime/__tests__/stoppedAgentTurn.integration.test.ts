// @vitest-environment happy-dom
/**
 * Guards stopping a chat run on the agent path: the real adapter,
 * `runDataAgentTurn`, data agent, and consent gate, with the model, DuckDB,
 * and the modal manager stood in. When the chat runtime aborts the run's
 * signal, the query in flight is cancelled, a pending consent prompt closes,
 * and the run ends without another model call.
 */
import { Model } from "@avandar/models";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { HostedUserMessage } from "$/agent/HostedUserMessage/HostedUserMessage";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { APIClient } from "@/clients/APIClient";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { markOfflineBundleDownloaded } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/__tests__/createChatModelAdapter.fixtures";
import { createChatModelAdapter } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/createChatModelAdapter";
import { readAgentPageContext } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs";
import * as OfflineFallback from "@/components/ChatPanel/useAvandarChatRuntime/offerOfflineChatFallback";
import { PendingAcks } from "@/components/privacy/privacy-helpers/PendingAcks";
import { SessionSecret } from "@/components/privacy/privacy-helpers/SessionSecret";
import { DataAgentFeature } from "@/lib/agent/dataAgent/browser/DataAgentFeature";
import {
  scriptedStream,
  textMessage,
  toolCallMessage,
} from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";
import { OfflineModeStore } from "@/stores/OfflineModeStore/OfflineModeStore";
import type { CreateChatModelAdapterOptions } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/createChatModelAdapter";
import type { ChatModelAdapter } from "@assistant-ui/react";

const {
  closeModalMock,
  openModalMock,
  recordConsentMock,
  runQueryMock,
  streamProxyMock,
} = vi.hoisted(() => {
  return {
    closeModalMock: vi.fn(),
    openModalMock: vi.fn(),
    recordConsentMock: vi.fn(),
    runQueryMock: vi.fn(),
    streamProxyMock: vi.fn(),
  };
});

vi.mock("@earendil-works/pi-agent-core", async (importOriginal) => {
  return { ...(await importOriginal<object>()), streamProxy: streamProxyMock };
});

vi.mock("$/db/supabase/AvaSupabase", async () => {
  const { createMockAvaSupabase } =
    await import("@/components/ChatPanel/useAvandarChatRuntime/__tests__/avaSupabase.fixtures");
  return { AvaSupabase: createMockAvaSupabase() };
});

vi.mock("@mantine/modals", () => {
  return { modals: { open: openModalMock, close: closeModalMock } };
});

vi.mock("@/components/privacy/ConsentModal/ConsentModal", () => {
  return { ConsentModal: vi.fn() };
});

vi.mock(
  "@/clients/privacy/ConsentAuditEntryClient/ConsentAuditEntryClient",
  () => {
    return {
      ConsentAuditEntryClient: { recordConsentDecision: recordConsentMock },
    };
  },
);

vi.mock("@/components/privacy/privacy-helpers/SessionSecret", () => {
  return {
    SessionSecret: {
      hashTextPayload: vi.fn().mockResolvedValue("hash"),
      issueAckToken: vi.fn().mockResolvedValue("token"),
    },
  };
});

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runQueryMock } };
});

vi.mock("@/clients/APIClient", () => {
  return { APIClient: { post: vi.fn() } };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

vi.mock("@/stores/OfflineChatEngineStore/OfflineChatEngineStore", () => {
  return { OfflineChatEngineStore: { complete: vi.fn() } };
});

vi.mock("@/lib/agent/dataAgent/browser/DataAgentFeature", () => {
  return {
    DataAgentFeature: {
      isEnabled: vi.fn().mockReturnValue(true),
    },
  };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      getAllDatasetsWithColumns: vi.fn().mockResolvedValue([
        {
          id: "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb",
          name: "visits.csv",
          columns: [{ name: "email", dataType: "varchar" }],
        },
      ]),
    },
  };
});

vi.mock("@/lib/dataDictionaries/loadColumnCodes/loadColumnCodes", () => {
  return { loadColumnCodes: vi.fn().mockResolvedValue(new Map()) };
});

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs",
  { spy: true },
);

let workspaceCount = 0;

/** A fresh adapter on its own workspace, so no conversation carries over. */
function _createAdapter(workspaceId?: string): ChatModelAdapter {
  workspaceCount += 1;
  const id = workspaceId ?? `workspace-stopped-turn-${workspaceCount}`;
  const ref = <T>(current: T) => {
    return { current };
  };
  return createChatModelAdapter(
    createPartialDoubleForTest<CreateChatModelAdapterOptions>({
      chatGenerationRef: ref(0),
      lastTurnRef: ref(undefined),
      pageContextRef: ref(Model.make("ChatPageContext", { app: "other" })),
      userRef: ref({ id: "user-1" }),
      workspaceIdRef: ref(id),
      workspaceRef: ref({ id, slug: "acme" }),
      pathnameRef: ref("/acme/settings"),
      dashboardEditorStateRef: ref({}),
      parseSqlRef: ref(vi.fn()),
      copyRef: ref({ agentUnavailable: "Could not answer." }),
      dataExplorerDispatch: {},
      dashboardEditorDispatch: {},
      chatPanelDispatch: { setPendingClarification: vi.fn() },
      contextTrayRef: ref([]),
      sessionKindRef: ref("data"),
      activeSessionIdRef: ref(undefined),
    }),
  );
}

/** Sends one question whose answer is `sql`, on a run the test can stop. */
function _ask(options: {
  sql: string;
  question?: string;
  workspaceId?: string;
}) {
  const { sql, question = "How many visits?", workspaceId } = options;
  streamProxyMock.mockImplementation(
    scriptedStream([
      toolCallMessage("run_query", { sql, summary: "Visits." }),
      textMessage("Carried on after the stop."),
    ]),
  );
  const controller = new AbortController();
  const run = Promise.resolve(
    _createAdapter(workspaceId).run(
      createPartialDoubleForTest<Parameters<ChatModelAdapter["run"]>[0]>({
        messages: [
          {
            role: "user",
            content: [{ type: "text", text: question }],
            metadata: {},
          },
        ],
        abortSignal: controller.signal,
      }),
    ),
  );
  return {
    run,
    stop: (reason?: unknown) => {
      controller.abort(reason);
    },
  };
}

describe("stopped agent turn", () => {
  // Preload both lazy agent entry points since cold imports can exceed the
  // tests' wait windows.
  beforeAll(async () => {
    await import("@/components/ChatPanel/useAvandarChatRuntime/runDataAgentTurn/runDataAgentTurn");
    await import("@/components/ChatPanel/useAvandarChatRuntime/runOfflineDataAgentTurn/runOfflineDataAgentTurn");
  }, 20_000);

  beforeEach(() => {
    vi.mocked(DataAgentFeature.isEnabled).mockReturnValue(true);
    openModalMock.mockReturnValue("consent-modal");
    recordConsentMock.mockResolvedValue(undefined);
    runQueryMock.mockImplementation(() => {
      return new Promise(() => {});
    });
  });

  afterEach(() => {
    PendingAcks.clearAll();
    vi.clearAllMocks();
  });

  it.each([
    { stage: "hosted dataset metadata", isOffline: false, isDatasetRead: true },
    { stage: "hosted page context", isOffline: false, isDatasetRead: false },
    { stage: "offline dataset metadata", isOffline: true, isDatasetRead: true },
  ])(
    "settles a stopped turn during $stage without waiting for the read",
    async ({ isOffline, isDatasetRead }) => {
      const pendingRead = Promise.withResolvers<never>();
      const read = vi.mocked(
        isDatasetRead
          ? DatasetClient.getAllDatasetsWithColumns
          : readAgentPageContext,
      );
      read.mockReturnValueOnce(pendingRead.promise);
      const offerFallback = vi
        .spyOn(OfflineFallback, "offerOfflineChatFallback")
        .mockResolvedValue(false);
      markOfflineBundleDownloaded();
      OfflineModeStore.setOn(isOffline);
      const { run, stop } = _ask({ sql: "SELECT 1" });
      const onSettled = vi.fn();
      void run.then(onSettled);
      try {
        await vi.waitFor(() => {
          expect(read).toHaveBeenCalled();
        });
        stop(new TypeError("Failed to fetch"));
        await vi.waitFor(() => {
          expect(onSettled).toHaveBeenCalledWith({
            content: [],
            status: { type: "incomplete", reason: "cancelled" },
          });
        });
        expect(offerFallback).not.toHaveBeenCalled();
        expect(streamProxyMock).not.toHaveBeenCalled();
      } finally {
        stop();
        pendingRead.reject(new TypeError("Failed to fetch"));
        await Promise.allSettled([pendingRead.promise, run]);
        offerFallback.mockRestore();
        window.localStorage.clear();
      }
    },
  );

  it("cancels the query in flight and ends the run", async () => {
    const { run, stop } = _ask({ sql: 'SELECT count(*) FROM "t0"' });
    await vi.waitFor(() => {
      expect(runQueryMock).toHaveBeenCalled();
    });

    stop();
    await run;

    expect(runQueryMock.mock.calls[0]![0].signal.aborted).toBe(true);
    expect(streamProxyMock).toHaveBeenCalledTimes(1);
  });

  it("closes the pending consent prompt and runs no query", async () => {
    const { run, stop } = _ask({
      sql: `SELECT count(*) FROM "t0" WHERE "email" = 'jane.doe@example.com'`,
    });
    await vi.waitFor(() => {
      expect(openModalMock).toHaveBeenCalled();
    });

    stop();
    await run;

    expect(closeModalMock).toHaveBeenCalledWith("consent-modal");
    expect(runQueryMock).not.toHaveBeenCalled();
    expect(streamProxyMock).toHaveBeenCalledTimes(1);
  });

  it("cancels user-message consent before starting the agent", async () => {
    const { run, stop } = _ask({
      sql: "SELECT 1",
      question: "Why are women in rural areas poor?",
    });
    await vi.waitFor(() => {
      expect(openModalMock).toHaveBeenCalled();
    });

    stop();

    await expect(run).resolves.toEqual({
      content: [],
      status: { type: "incomplete", reason: "cancelled" },
      metadata: HostedUserMessage.toExcludedMetadata(),
    });
    expect(closeModalMock).toHaveBeenCalledWith("consent-modal");
    expect(streamProxyMock).not.toHaveBeenCalled();
  });

  it("settles stopped user-message preflight while its cancellation audit is pending", async () => {
    const audit = Promise.withResolvers<void>();
    recordConsentMock.mockReturnValueOnce(audit.promise);
    const { run, stop } = _ask({
      sql: "SELECT 1",
      question: "Why are women in rural areas poor?",
    });
    await vi.waitFor(() => {
      return expect(openModalMock).toHaveBeenCalled();
    });
    let isSettled = false;
    void run.then(() => {
      isSettled = true;
    });
    stop();
    try {
      await vi.waitFor(() => {
        return expect(isSettled).toBe(true);
      });
      expect(streamProxyMock).not.toHaveBeenCalled();
    } finally {
      audit.resolve();
      await run;
    }
  });

  it.each([
    { mode: "data agent", isAgentEnabled: true },
    { mode: "hosted chat", isAgentEnabled: false },
  ])(
    "preserves the consent token when a $mode turn stops during ack collection",
    async ({ isAgentEnabled }) => {
      vi.mocked(DataAgentFeature.isEnabled).mockReturnValue(isAgentEnabled);
      const workspaceId = `workspace-ack-${isAgentEnabled ? "agent" : "chat"}`;
      const owner = { workspaceId, userId: "user-1", text: "How many visits?" };
      await PendingAcks.registerAck({ ...owner, ackToken: "approved-token" });
      const hashing = Promise.withResolvers<string>();
      vi.mocked(SessionSecret.hashTextPayload)
        .mockClear()
        .mockReturnValueOnce(hashing.promise);
      const { run, stop } = _ask({ sql: "SELECT 1", workspaceId });
      await vi.waitFor(() => {
        return expect(SessionSecret.hashTextPayload).toHaveBeenCalled();
      });
      stop();
      hashing.resolve("hash");
      await run;
      expect(await PendingAcks.consumeAckForText(owner)).toBe("approved-token");
      expect(streamProxyMock).not.toHaveBeenCalled();
      expect(APIClient.post).not.toHaveBeenCalled();
    },
  );

  it("records the consent it closed as cancelled", async () => {
    const { run, stop } = _ask({
      sql: `SELECT count(*) FROM "t0" WHERE "email" = 'jane.doe@example.com'`,
    });
    await vi.waitFor(() => {
      expect(openModalMock).toHaveBeenCalled();
    });

    stop();
    await run;

    await vi.waitFor(() => {
      expect(recordConsentMock).toHaveBeenCalledWith(
        expect.objectContaining({ decision: "cancelled" }),
      );
    });
  });
});
