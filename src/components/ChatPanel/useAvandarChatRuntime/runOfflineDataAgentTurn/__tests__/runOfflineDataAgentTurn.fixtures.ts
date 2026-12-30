import { vi } from "vitest";

/** Dependency doubles for `runOfflineDataAgentTurn.test`. */
const doubles = vi.hoisted(() => {
  return {
    askMock: vi.fn(),
    createOfflineDataAgentMock: vi.fn(),
    decideMock: vi.fn(),
    readAgentPageContextMock: vi.fn(),
    explorerShowQueryMock: vi
      .fn()
      .mockResolvedValue({ kind: "empty", columns: [], rowCount: 0 }),
    showQueryInChatMock: vi.fn(),
    getAllDatasetsMock: vi.fn(),
    abortMock: vi.fn(),
  };
});

/** Test doubles shared by the adjacent regression suite. */
export const {
  askMock,
  createOfflineDataAgentMock,
  decideMock,
  explorerShowQueryMock,
  readAgentPageContextMock,
  showQueryInChatMock,
  getAllDatasetsMock,
  abortMock,
} = doubles;

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/showQueryInChat",
  () => {
    return { showQueryInChat: showQueryInChatMock };
  },
);

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers",
  async (importOriginal) => {
    const original = await importOriginal<object>();
    return {
      ...original,
      createExplorerShowQuery: () => {
        return explorerShowQueryMock;
      },
    };
  },
);

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs/buildAgentTurnInputs",
  async (importOriginal) => {
    const original = await importOriginal<object>();
    return {
      ...original,
      readAgentPageContext: readAgentPageContextMock,
      readAgentPageContextWithLocalDashboard: async (options: {
        page: unknown;
        datasets: unknown;
        workspaceId: unknown;
      }) => {
        return {
          pageContext: await readAgentPageContextMock(
            options.page,
            options.datasets,
            options.workspaceId,
          ),
        };
      },
    };
  },
);

vi.mock(
  "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent",
  () => {
    return { createOfflineDataAgent: createOfflineDataAgentMock };
  },
);

vi.mock(
  "@/components/privacy/privacy-helpers/decideIfDataCanCrossBoundary",
  () => {
    return { decideIfDataCanCrossBoundary: decideMock };
  },
);

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      getAllDatasetsWithColumns: getAllDatasetsMock,
    },
  };
});

vi.mock("@/lib/dataDictionaries/loadColumnCodes/loadColumnCodes", () => {
  return { loadColumnCodes: vi.fn().mockResolvedValue(new Map()) };
});
