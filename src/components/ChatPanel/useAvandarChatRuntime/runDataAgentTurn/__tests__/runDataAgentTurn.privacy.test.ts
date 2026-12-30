// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { runDataAgentTurn } from "../runDataAgentTurn";
import {
  buildGadgetContextsMap,
  DASHBOARD_ID,
  DASHBOARD_REF,
  DATASET_A,
  makeAgentPage,
  makeDashboardWithTile,
  makeDataAgentTurn,
} from "./runDataAgentTurn.fixtures";
import type { AgentGadgetContext } from "$/agent/mentions/AgentGadgetContext";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { CreateDataAgentOptions } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";

const {
  askMock,
  createDataAgentMock,
  createAgentPageContextMock,
  getAllDatasetsMock,
  showQueryInChatMock,
} = vi.hoisted(() => {
  return {
    askMock: vi.fn(),
    createDataAgentMock: vi.fn(),
    createAgentPageContextMock: vi.fn(),
    getAllDatasetsMock: vi.fn(),
    showQueryInChatMock: vi.fn(),
  };
});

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

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/agentPageContext/agentPageNameLoader",
  () => {
    return {
      createAgentPageNameLoader: () => {
        return {
          getDashboard: vi.fn().mockResolvedValue(undefined),
          getMapName: vi.fn().mockResolvedValue(undefined),
          getCaseTypeName: vi.fn().mockResolvedValue(undefined),
        };
      },
    };
  },
);

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/agentPageContext/createAgentPageContext",
  async (importOriginal) => {
    const original = await importOriginal<{
      createAgentPageContext: (...args: never[]) => unknown;
    }>();
    createAgentPageContextMock.mockImplementation(
      original.createAgentPageContext,
    );
    return { createAgentPageContext: createAgentPageContextMock };
  },
);

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/showQueryInChat",
  () => {
    return { showQueryInChat: showQueryInChatMock };
  },
);

function _askedTexts(): string[] {
  return askMock.mock.calls.map(([options]) => {
    return (options as { message: string }).message;
  });
}

function _lastAgentOptions(): CreateDataAgentOptions {
  return createDataAgentMock.mock.calls.at(-1)![0];
}

beforeEach(() => {
  askMock.mockResolvedValue({ text: "Done." });
  createDataAgentMock.mockImplementation(() => {
    return { agent: { abort: vi.fn(), state: { messages: [] } }, ask: askMock };
  });
  showQueryInChatMock.mockResolvedValue({
    kind: "empty",
    columns: [],
    rowCount: 0,
  });
});

afterEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
});

describe("runDataAgentTurn page redaction and reply unmasking", () => {
  it("hides personal values in page SQL behind placeholders", async () => {
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    createAgentPageContextMock.mockResolvedValueOnce(
      makeDashboardWithTile(
        `SELECT * FROM t WHERE "email" = 'jane.doe@example.com' AND "last_name" = 'Doe' AND "state" = 'Texas'`,
        "Calls to 555-123-4567",
      ),
    );

    await runDataAgentTurn(
      makeDataAgentTurn("workspace-redaction", "What is this?"),
      makeAgentPage(`/acme/dashboards/edit/${DASHBOARD_ID}`),
    );

    expect(_askedTexts()[0]).toContain(
      `1. "Untitled chart" (table): SELECT * FROM t WHERE "email" = '<value 1>' AND "last_name" = '<value 2>' AND "state" = 'Texas'`,
    );
    expect(_askedTexts()[0]).not.toContain("jane.doe");
    expect(_askedTexts()[0]).not.toContain("'Doe'");
  });

  it("exposes the completed turn's title mask", async () => {
    const titleMaskRef = {
      current: undefined as ((text: string) => string) | undefined,
    };
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    createAgentPageContextMock.mockResolvedValueOnce(
      makeDashboardWithTile(`SELECT * FROM t WHERE "last_name" = 'Doe'`),
    );

    await runDataAgentTurn(
      {
        ...makeDataAgentTurn("workspace-title-mask", "What is this?"),
        titleMaskRef,
      },
      makeAgentPage(`/acme/dashboards/edit/${DASHBOARD_ID}`),
    );

    expect(titleMaskRef.current?.("Visits by Doe")).toBe("Visits by <value 1>");
  });

  it("hides spreadsheet-header filters, alias filters, and titles", async () => {
    getAllDatasetsMock.mockResolvedValue([
      {
        ...DATASET_A,
        columns: [
          { name: "First Name", dataType: "varchar" },
          { name: "state", dataType: "varchar" },
        ],
      },
    ]);
    createAgentPageContextMock.mockResolvedValueOnce(
      makeDashboardWithTile(
        `WITH x AS (SELECT "First Name" AS n, "state" FROM t) SELECT * FROM x WHERE n = 'Ann' OR "First Name" = 'Jane' AND "state" = 'Texas'`,
        "Visits by Jane",
      ),
    );

    await runDataAgentTurn(
      makeDataAgentTurn("workspace-headers", "What is this?"),
      makeAgentPage(`/acme/dashboards/edit/${DASHBOARD_ID}`),
    );

    expect(_askedTexts()[0]).not.toContain("Ann");
    expect(_askedTexts()[0]).not.toContain("Jane");
    expect(_askedTexts()[0]).toContain(`"state" = 'Texas'`);
  });

  it("keeps a value's placeholder across turns and restores it", async () => {
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    createAgentPageContextMock
      .mockResolvedValueOnce(
        makeDashboardWithTile(`SELECT * FROM t WHERE "last_name" = 'Doe'`),
      )
      .mockResolvedValueOnce(
        makeDashboardWithTile(
          `SELECT * FROM t WHERE "last_name" IN ('Roe', 'Doe')`,
        ),
      );
    const page = makeAgentPage(`/acme/dashboards/edit/${DASHBOARD_ID}`);

    await runDataAgentTurn(
      makeDataAgentTurn("workspace-vault", "What is this?"),
      page,
    );
    await runDataAgentTurn(
      makeDataAgentTurn("workspace-vault", [
        "What is this?",
        "Done.",
        "And now?",
      ]),
      page,
    );
    await _lastAgentOptions().host.showQuery({
      sql: `SELECT * FROM t WHERE "last_name" = '<value 1>'`,
      summary: "s",
    });

    expect(createDataAgentMock).toHaveBeenCalledTimes(1);
    expect(_askedTexts()[1]).toContain(
      `"last_name" IN ('<value 2>', '<value 1>')`,
    );
    expect(showQueryInChatMock).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({
          sql: `SELECT * FROM t WHERE "last_name" = 'Doe'`,
        }),
      }),
    );
  });

  it("shows a hosted reply with the real value its placeholder stands for", async () => {
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    createAgentPageContextMock.mockResolvedValueOnce(
      makeDashboardWithTile(`SELECT * FROM t WHERE "last_name" = 'Doe'`),
    );
    askMock.mockResolvedValueOnce({ text: "<value 1> had 2 visits." });

    const result = await runDataAgentTurn(
      makeDataAgentTurn("workspace-reply-unmask", "Who visited?"),
      makeAgentPage(`/acme/dashboards/edit/${DASHBOARD_ID}`),
    );

    expect(result.content?.[0]).toEqual({
      type: "text",
      text: "Doe had 2 visits.",
    });
    expect(result.metadata?.custom).toEqual({
      hostedText: "<value 1> had 2 visits.",
    });
  });

  it("leaves a hosted reply's placeholder as written when no value is held for it", async () => {
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    createAgentPageContextMock.mockResolvedValueOnce(
      makeDashboardWithTile(`SELECT * FROM t WHERE "last_name" = 'Doe'`),
    );
    askMock.mockResolvedValueOnce({ text: "<value 9> had 2 visits." });

    const result = await runDataAgentTurn(
      makeDataAgentTurn("workspace-reply-unknown", "Who visited?"),
      makeAgentPage(`/acme/dashboards/edit/${DASHBOARD_ID}`),
    );

    expect(result).toEqual({
      content: [{ type: "text", text: "<value 9> had 2 visits." }],
    });
  });
});

describe("runDataAgentTurn mention privacy leaks", () => {
  const tileRef: Gadget.Ref = {
    gadgetType: "dashboard_tile",
    gadgetId: DASHBOARD_REF.gadgetId,
    subId: "block-1",
  };
  const tileContext: AgentGadgetContext = {
    kind: "dashboard_tile",
    ref: tileRef,
    dashboardName: "Clinic",
    tile: {
      title: "Jane Doe visits",
      chartType: "table",
      sql: `SELECT * FROM t WHERE "patient_name" = 'Jane Doe'`,
    },
  };
  const fillerContexts = ["1", "2", "3", "4", "5"].map(
    (digit): AgentGadgetContext => {
      return {
        kind: "dataset",
        ref: {
          gadgetType: "dataset",
          gadgetId: `0000000${digit}-0000-4000-8000-000000000000`,
          subId: null,
        },
        name: `Filler ${digit}`,
      };
    },
  );
  const fillerTokens = fillerContexts
    .map((context) => {
      return ChatMentionToken.buildToken(context.ref);
    })
    .join(" ");

  it("masks the sixth mention's name in the message and its pointer line", async () => {
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);

    await runDataAgentTurn({
      ...makeDataAgentTurn(
        "workspace-sixth-mention",
        `Compare ${fillerTokens} with ${ChatMentionToken.buildToken(tileRef)}`,
      ),
      gadgetContext: {
        attachedRefs: [],
        contexts: buildGadgetContextsMap(...fillerContexts, tileContext),
      },
    });

    const asked = _askedTexts()[0]!;
    expect(asked).toContain("mentioned, not described");
    expect(asked).not.toContain("Jane");
  });

  it("masks the sixth mention's name in the recap after a reload", async () => {
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    const sixthMessage = `Compare ${fillerTokens} with ${ChatMentionToken.buildToken(tileRef)}`;

    await runDataAgentTurn({
      ...makeDataAgentTurn("workspace-sixth-recap", [
        sixthMessage,
        "They differ.",
        sixthMessage,
      ]),
      gadgetContext: {
        attachedRefs: [],
        contexts: buildGadgetContextsMap(...fillerContexts, tileContext),
      },
    });

    const asked = _askedTexts()[0]!;
    expect(asked).toContain("Earlier in this conversation:");
    expect(asked).not.toContain("Jane");
  });

  it("holds: masks a recap-only mention whose dashboard has more than 12 charts", async () => {
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    const bigDashboard: AgentGadgetContext = {
      kind: "dashboard",
      ref: DASHBOARD_REF,
      name: "Jane Doe follow-up",
      tiles: [
        ...Array.from({ length: 12 }, (_, index) => {
          return { title: `C${index}`, chartType: "bar", sql: "SELECT 1" };
        }),
        {
          title: "Visits",
          chartType: "bar",
          sql: `SELECT * FROM t WHERE "patient_name" = 'Jane Doe'`,
        },
      ],
    };

    await runDataAgentTurn({
      ...makeDataAgentTurn("workspace-recap-big", [
        `What is in ${ChatMentionToken.buildToken(DASHBOARD_REF)}?`,
        "Charts.",
        "And in total?",
      ]),
      gadgetContext: {
        attachedRefs: [],
        contexts: buildGadgetContextsMap(bigDashboard),
      },
    });

    expect(_askedTexts()[0]).not.toContain("Jane");
  });

  it("masks a mention's real name that an offline reply quoted, in the recap", async () => {
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);

    await runDataAgentTurn({
      ...makeDataAgentTurn("workspace-offline-reply-recap", [
        `Who is in ${ChatMentionToken.buildToken(tileRef)}?`,
        '"Jane Doe visits" has two rows.',
        "And in total?",
      ]),
      gadgetContext: {
        attachedRefs: [],
        contexts: buildGadgetContextsMap(tileContext),
      },
    });

    const asked = _askedTexts()[0]!;
    expect(asked).toContain("Earlier in this conversation:");
    expect(asked).not.toContain("Jane");
  });
});
