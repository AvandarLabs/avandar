// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { ColumnSharingStore } from "@/components/ChatPanel/ColumnSharingStore/ColumnSharingStore";
import { runDataAgentTurn } from "../runDataAgentTurn";
import { DATASET_A, makeDataAgentTurn } from "./runDataAgentTurn.fixtures";
import type { User } from "$/models/User/User";
import type { CreateDataAgentOptions } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";

const { createDataAgentMock, getAllDatasetsMock } = vi.hoisted(() => {
  return { createDataAgentMock: vi.fn(), getAllDatasetsMock: vi.fn() };
});

const { openPromptMock, recordDecisionMock, crossBoundaryMock } = vi.hoisted(
  () => {
    return {
      openPromptMock: vi.fn(),
      recordDecisionMock: vi.fn(),
      crossBoundaryMock: vi.fn(),
    };
  },
);

vi.mock(
  "@/components/privacy/privacy-helpers/openColumnSharingPrompt/openColumnSharingPrompt",
  () => {
    return { openColumnSharingPrompt: openPromptMock };
  },
);

vi.mock(
  "@/components/privacy/privacy-helpers/decideIfDataCanCrossBoundary",
  () => {
    return { decideIfDataCanCrossBoundary: crossBoundaryMock };
  },
);

vi.mock(
  "@/clients/privacy/ConsentAuditEntryClient/ConsentAuditEntryClient",
  () => {
    return {
      ConsentAuditEntryClient: { recordConsentDecision: recordDecisionMock },
    };
  },
);

vi.mock("@/lib/plugins/pluginIndexHelpers", () => {
  return {
    getPluginIndexEntry: () => {
      return undefined;
    },
  };
});

vi.mock("@/lib/plugins/runPluginAiTool/runPluginAiTool", () => {
  return { runPluginAiTool: vi.fn() };
});

vi.mock("@/lib/agent/dataAgent/createDataAgent/createDataAgent", () => {
  return { createDataAgent: createDataAgentMock };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return { DatasetClient: { getAllDatasetsWithColumns: getAllDatasetsMock } };
});

vi.mock("@/lib/dataDictionaries/loadColumnCodes/loadColumnCodes", () => {
  return { loadColumnCodes: vi.fn().mockResolvedValue(new Map()) };
});

function _lastAgentOptions(): CreateDataAgentOptions {
  return createDataAgentMock.mock.calls.at(-1)![0];
}

beforeEach(() => {
  crossBoundaryMock.mockResolvedValue({ approved: true });
  recordDecisionMock.mockResolvedValue(undefined);
  createDataAgentMock.mockImplementation(() => {
    return {
      agent: { abort: vi.fn(), state: { messages: [] } },
      ask: vi.fn().mockResolvedValue({ text: "Done." }),
    };
  });
});

afterEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
});

describe("the labels a hosted conversation may use", () => {
  it("lets the agent use only labels the turn's user still shares", async () => {
    const identity = { workspaceId: "workspace-shares", userId: "user-1" };
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    ColumnSharingStore.share(identity, {
      datasetId: DATASET_A.id,
      datasetName: DATASET_A.name,
      columnNames: ["state"],
    });
    await runDataAgentTurn({
      ...makeDataAgentTurn(identity.workspaceId, "How many?"),
      currentUser: createPartialDoubleForTest<User.T>({ id: identity.userId }),
    });
    const { isColumnShared } = _lastAgentOptions().host;
    const column = { datasetId: DATASET_A.id, columnName: "state" };

    expect(isColumnShared?.(column)).toBe(true);
    ColumnSharingStore.stopSharing({
      identity,
      datasetId: DATASET_A.id,
      conversationId: undefined,
    });
    expect(isColumnShared?.(column)).toBe(false);
  });

  it("shares no labels for a turn with no signed-in user", async () => {
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    await runDataAgentTurn(
      makeDataAgentTurn("workspace-signed-out", "How many?"),
    );
    const { host } = _lastAgentOptions();

    expect(
      host.isColumnShared?.({ datasetId: DATASET_A.id, columnName: "state" }),
    ).toBe(false);
    await expect(
      host.approveColumnLabels?.({
        datasetId: DATASET_A.id,
        datasetName: DATASET_A.name,
        lists: [{ columnName: "state", labels: ["Texas"] }],
      }),
    ).resolves.toEqual([]);
    expect(openPromptMock).not.toHaveBeenCalled();
    expect(crossBoundaryMock).not.toHaveBeenCalled();
  });

  it("prompts once and records only the signed-in user's approved column", async () => {
    const identity = { workspaceId: "workspace-approves", userId: "user-1" };
    const controller = new AbortController();
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    openPromptMock.mockResolvedValue({
      kind: "shared",
      columnNames: ["state"],
    });
    await runDataAgentTurn({
      ...makeDataAgentTurn(identity.workspaceId, "How many?"),
      currentUser: createPartialDoubleForTest<User.T>({ id: identity.userId }),
      sessionId: "chat-approves",
    });
    const { host } = _lastAgentOptions();
    const request = {
      datasetId: DATASET_A.id,
      datasetName: DATASET_A.name,
      lists: [{ columnName: "state", labels: ["Texas"] }],
      signal: controller.signal,
    };

    expect(await host.approveColumnLabels?.(request)).toEqual(["state"]);
    expect(await host.approveColumnLabels?.(request)).toEqual(["state"]);
    expect(openPromptMock).toHaveBeenCalledTimes(1);
    expect(openPromptMock).toHaveBeenCalledWith({
      datasetName: DATASET_A.name,
      lists: request.lists,
      signal: controller.signal,
    });
    expect(crossBoundaryMock).toHaveBeenCalledWith({
      ...identity,
      values: ["Texas"],
      sourceColumn: "state",
      context: "column_labels",
      signal: controller.signal,
    });
    expect(
      host.isColumnShared?.({
        datasetId: DATASET_A.id,
        columnName: "state",
      }),
    ).toBe(true);
    expect(
      ColumnSharingStore.isShared(
        { ...identity, userId: "user-2" },
        { datasetId: DATASET_A.id, columnName: "state" },
      ),
    ).toBe(false);
  });

  it.each([undefined, "chat-refused"])(
    "keeps refusal within conversation %j across follow-ups",
    async (sessionId) => {
      const turn = {
        ...makeDataAgentTurn(`workspace-refuses-${sessionId}`, "How many?"),
        currentUser: createPartialDoubleForTest<User.T>({ id: "user-1" }),
        sessionId,
      };
      getAllDatasetsMock.mockResolvedValue([DATASET_A]);
      openPromptMock.mockResolvedValue({ kind: "refused" });
      await runDataAgentTurn(turn);
      const { host } = _lastAgentOptions();
      const request = {
        datasetId: DATASET_A.id,
        datasetName: DATASET_A.name,
        lists: [{ columnName: "state", labels: ["Texas"] }],
      };

      expect(await host.approveColumnLabels?.(request)).toEqual([]);
      await runDataAgentTurn({
        ...turn,
        apiMessages: makeDataAgentTurn(turn.workspaceId, [
          "How many?",
          "Done.",
          "And now?",
        ]).apiMessages,
      });
      expect(await host.approveColumnLabels?.(request)).toEqual([]);

      expect(createDataAgentMock).toHaveBeenCalledTimes(1);
      expect(openPromptMock).toHaveBeenCalledTimes(1);
      expect(crossBoundaryMock).not.toHaveBeenCalled();
    },
  );
});
