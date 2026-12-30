// @vitest-environment happy-dom
/**
 * Runs the real offline turn and pipeline on a scripted model, to check the
 * steps the user sees and that the saved reply holds only the answer.
 */
import { Model } from "@avandar/models";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { runOfflineChatTurn } from "@/components/ChatPanel/useAvandarChatRuntime/runOfflineChatTurn/runOfflineChatTurn";
import type { RunOfflineChatTurnArgs } from "@/components/ChatPanel/useAvandarChatRuntime/runOfflineChatTurn/runOfflineChatTurn";

const { completeMock } = vi.hoisted(() => {
  return { completeMock: vi.fn() };
});

vi.mock("@/stores/OfflineChatEngineStore/OfflineChatEngineStore", () => {
  return {
    OfflineChatEngineStore: {
      ensureEngine: async () => {
        return { preload: vi.fn(), complete: completeMock, unload: vi.fn() };
      },
    },
  };
});

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/runOfflineChatTurn/fetchOfflineChatSchema/fetchOfflineChatSchema",
  () => {
    return {
      fetchOfflineChatSchema: vi.fn().mockResolvedValue({
        datasets: [{ id: "ds-1", name: "Sales" }],
        columns: [{ dataset_id: "ds-1", name: "amount", data_type: "number" }],
      }),
    };
  },
);

const SQL_REPLY = 'Counting.\n```sql\nSELECT COUNT(*) FROM "ds-1"\n```';

function _makeProgress(): NonNullable<RunOfflineChatTurnArgs["progress"]> {
  return {
    report: vi.fn(),
    setWaitingForUser: vi.fn(),
    setLoadingOfflineAssistant: vi.fn(),
    finish: vi.fn(),
  };
}

function _makeTurn(
  overrides: Partial<RunOfflineChatTurnArgs>,
): RunOfflineChatTurnArgs {
  return createPartialDoubleForTest<RunOfflineChatTurnArgs>({
    workspace: { id: "workspace-1" },
    pageContext: ChatPageContext.createDataExplorerViewContext({
      openDatasetId: "ds-1",
    }),
    messages: [
      Model.make("ChatClientMessage", {
        role: "user",
        content: "How many rows?",
      }),
    ],
    navigatorOnLine: false,
    copy: { noSql: "No answer.", metadataQuery: "From your data." },
    ...overrides,
  });
}

describe("offline assistant steps", () => {
  beforeEach(() => {
    completeMock
      .mockReset()
      .mockResolvedValueOnce('{"summary":"Count sales","proceed":true}')
      .mockResolvedValue(SQL_REPLY);
  });

  it("reports each part of a question about data when it starts", async () => {
    const progress = _makeProgress();

    await runOfflineChatTurn(
      _makeTurn({
        progress,
        executeSql: async () => {
          return { ok: true };
        },
      }),
    );

    expect(vi.mocked(progress.report).mock.calls.flat()).toEqual([
      "reading-datasets",
      "working-on-case-type",
      "deciding",
      "getting-results",
    ]);
  });

  it("says when the model it needs is loading", async () => {
    const progress = _makeProgress();

    await runOfflineChatTurn(_makeTurn({ progress }));

    expect(completeMock).toHaveBeenCalledWith(
      expect.objectContaining({
        onLoadingChange: progress.setLoadingOfflineAssistant,
      }),
    );
  });

  it("returns only the answer, with no status lines in front of it", async () => {
    completeMock.mockReset().mockResolvedValue("Here is what I can do.");

    const result = await runOfflineChatTurn(
      _makeTurn({
        pageContext: ChatPageContext.createOtherViewContext(),
        progress: _makeProgress(),
      }),
    );

    expect(result.assistantText).toBe("Here is what I can do.");
  });

  it("reports retrying after failure and getting results when executing repaired SQL", async () => {
    const progress = _makeProgress();
    const sqlFailure = {
      ok: false as const,
      error: "Binder Error: bad column",
    };
    const thirdExecutionStarted = Promise.withResolvers<void>();
    const thirdExecution = Promise.withResolvers<{ ok: true }>();
    const executeSql = vi
      .fn<NonNullable<RunOfflineChatTurnArgs["executeSql"]>>()
      .mockResolvedValueOnce(sqlFailure)
      .mockResolvedValueOnce(sqlFailure)
      .mockImplementationOnce(async () => {
        thirdExecutionStarted.resolve();
        return thirdExecution.promise;
      });

    const turnPromise = runOfflineChatTurn(_makeTurn({ progress, executeSql }));
    await thirdExecutionStarted.promise;

    expect(vi.mocked(progress.report).mock.calls.flat().slice(-2)).toEqual([
      "retrying-after-failure",
      "getting-results",
    ]);

    thirdExecution.resolve({ ok: true });
    await turnPromise;

    expect(vi.mocked(progress.report).mock.calls.flat()).toEqual([
      "reading-datasets",
      "working-on-case-type",
      "deciding",
      "getting-results",
      "retrying-after-failure",
      "getting-results",
    ]);
  });

  it("does not report getting results when the repair model returns no SQL", async () => {
    completeMock
      .mockReset()
      .mockResolvedValueOnce('{"summary":"Count sales","proceed":true}')
      .mockResolvedValueOnce(SQL_REPLY)
      .mockResolvedValueOnce("Could not fix.");
    const progress = _makeProgress();
    const sqlFailure = {
      ok: false as const,
      error: "Binder Error: bad column",
    };
    const executeSql = vi
      .fn<NonNullable<RunOfflineChatTurnArgs["executeSql"]>>()
      .mockResolvedValueOnce(sqlFailure)
      .mockResolvedValueOnce(sqlFailure);

    await runOfflineChatTurn(_makeTurn({ progress, executeSql }));

    expect(executeSql).toHaveBeenCalledTimes(2);
    expect(vi.mocked(progress.report).mock.calls.flat()).toEqual([
      "reading-datasets",
      "working-on-case-type",
      "deciding",
      "getting-results",
      "retrying-after-failure",
    ]);
  });

  it("reports working on the reply during a plain non-data turn", async () => {
    completeMock.mockReset().mockResolvedValue("Here is what I can do.");
    const progress = _makeProgress();

    await runOfflineChatTurn(
      _makeTurn({
        pageContext: ChatPageContext.createOtherViewContext(),
        progress,
      }),
    );

    expect(vi.mocked(progress.report).mock.calls.flat()).toEqual([
      "reading-datasets",
      "working-on-case-type",
    ]);
  });
});
