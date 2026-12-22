// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { prepareTurnMessages } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/prepareTurnMessages";
import { runDataAgentTurn } from "../runDataAgentTurn";
import {
  buildGadgetContextsMap,
  DASHBOARD_CONTEXT,
  DASHBOARD_ID,
  DASHBOARD_REF,
  DATASET_A,
  DATASET_CONTEXT,
  DATASET_TOKEN,
  makeAgentPage,
  makeDashboardWithTile,
  makeDataAgentTurn,
  OTHER_DATASET_CONTEXT,
  OTHER_DATASET_REF,
  OTHER_DATASET_TOKEN,
} from "./runDataAgentTurn.fixtures";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { ThreadMessages } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/prepareTurnMessages";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";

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

vi.mock("@/clients/dashboards/agentDashboards/agentDashboards", () => ({
  canEditDashboard: vi.fn().mockResolvedValue(true),
  loadWorkspaceDashboardCandidates: vi.fn().mockResolvedValue([]),
}));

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
  return askMock.mock.calls.map(([text]) => {
    return text as string;
  });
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

describe("runDataAgentTurn attached and mentioned gadgets", () => {
  it("sends attached and mentioned blocks and names mentions in the message", async () => {
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);

    await runDataAgentTurn({
      ...makeDataAgentTurn("workspace-mentions", `Totals for ${DATASET_TOKEN}`),
      gadgetContext: {
        attachedRefs: [DASHBOARD_REF],
        contexts: buildGadgetContextsMap(DATASET_CONTEXT, DASHBOARD_CONTEXT),
      },
    });

    const asked = _askedTexts()[0]!;
    expect(asked).toContain("<attached>");
    expect(asked).toContain('1. Dashboard "[dashboard 1]"');
    expect(asked).not.toContain("Weekly outbreak");
    expect(asked).toContain("<mentioned>");
    expect(asked).toContain(
      '@"US deaths": Dataset "US deaths" (query it as t0)',
    );
    expect(asked).toContain('Totals for @"US deaths"');
    expect(asked).not.toContain("@{");
    expect(asked).not.toContain(DATASET_A.id);
    expect(asked).not.toContain(DASHBOARD_REF.gadgetId);
  });

  it("masks a mentioned name that page SQL revealed", async () => {
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    createAgentPageContextMock.mockResolvedValueOnce(
      makeDashboardWithTile(
        `SELECT * FROM t WHERE "patient_name" = 'Jane Doe'`,
      ),
    );

    await runDataAgentTurn(
      {
        ...makeDataAgentTurn(
          "workspace-mention-mask",
          `Visits in ${DATASET_TOKEN}`,
        ),
        gadgetContext: {
          attachedRefs: [],
          contexts: buildGadgetContextsMap({
            ...DATASET_CONTEXT,
            name: "Jane Doe visits",
          }),
        },
      },
      makeAgentPage(`/acme/dashboards/edit/${DASHBOARD_ID}`),
    );

    const asked = _askedTexts()[0]!;
    expect(asked).toContain(`"patient_name" = '<value 1>'`);
    expect(asked).toContain('Visits in @"<value 1> visits"');
    expect(asked).toContain('@"<value 1> visits": Dataset "<value 1> visits"');
    expect(asked).not.toContain("Jane Doe");
  });

  it("describes only the answered message's mentions, naming earlier ones in the recap", async () => {
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);

    await runDataAgentTurn({
      ...makeDataAgentTurn("workspace-recap", [
        `Beds in ${OTHER_DATASET_TOKEN}?`,
        "There are 40.",
        `Totals for ${DATASET_TOKEN}`,
      ]),
      gadgetContext: {
        attachedRefs: [],
        contexts: buildGadgetContextsMap(
          DATASET_CONTEXT,
          OTHER_DATASET_CONTEXT,
        ),
      },
    });

    const asked = _askedTexts()[0]!;
    expect(asked).toContain('User: Beds in @"Hospital beds"?');
    expect(asked).toContain('@"US deaths": Dataset "US deaths"');
    expect(asked).not.toContain('@"Hospital beds": Dataset');
    expect(asked).not.toContain("@{");
    expect(asked).not.toContain(OTHER_DATASET_REF.gadgetId);
  });

  it("sends no gadget blocks when loading failed, keeping last turn's tray", async () => {
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    await runDataAgentTurn({
      ...makeDataAgentTurn("workspace-load-failed", "What is pinned?"),
      gadgetContext: {
        attachedRefs: [DASHBOARD_REF],
        contexts: buildGadgetContextsMap(DASHBOARD_CONTEXT),
      },
    });

    await runDataAgentTurn({
      ...makeDataAgentTurn("workspace-load-failed", [
        "What is pinned?",
        "Done.",
        `Totals for ${DATASET_TOKEN}`,
      ]),
      gadgetContext: { attachedRefs: [DASHBOARD_REF], contexts: undefined },
    });

    const asked = _askedTexts()[1]!;
    expect(_askedTexts()[0]).toContain('1. Dashboard "[dashboard 1]"');
    expect(asked).toContain(
      "<attached>Unchanged since the last message.</attached>",
    );
    expect(asked).not.toContain("<mentioned>");
    expect(asked).toContain('Totals for @"an unavailable dataset"');
    expect(asked).not.toContain("@{");
  });

  it("says once that the tray was emptied", async () => {
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    await runDataAgentTurn({
      ...makeDataAgentTurn("workspace-tray-emptied", "What is pinned?"),
      gadgetContext: {
        attachedRefs: [DASHBOARD_REF],
        contexts: buildGadgetContextsMap(DASHBOARD_CONTEXT),
      },
    });

    await runDataAgentTurn(
      makeDataAgentTurn("workspace-tray-emptied", [
        "What is pinned?",
        "Done.",
        "And now?",
      ]),
    );
    await runDataAgentTurn(
      makeDataAgentTurn("workspace-tray-emptied", [
        "What is pinned?",
        "Done.",
        "And now?",
        "Done.",
        "And still?",
      ]),
    );

    expect(_askedTexts()[1]).toBe(
      "<attached>Nothing is attached any more.</attached>\n\nAnd now?",
    );
    expect(_askedTexts()[2]).toBe("And still?");
  });

  it("says the tray was emptied when loading failed with an empty tray", async () => {
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    await runDataAgentTurn({
      ...makeDataAgentTurn("workspace-load-failed-empty", "What is pinned?"),
      gadgetContext: {
        attachedRefs: [DASHBOARD_REF],
        contexts: buildGadgetContextsMap(DASHBOARD_CONTEXT),
      },
    });

    await runDataAgentTurn({
      ...makeDataAgentTurn("workspace-load-failed-empty", [
        "What is pinned?",
        "Done.",
        `Totals for ${DATASET_TOKEN}`,
      ]),
      gadgetContext: { attachedRefs: [], contexts: undefined },
    });

    expect(_askedTexts()[1]).toContain(
      "<attached>Nothing is attached any more.</attached>",
    );
  });

  it("masks a value an earlier mention's SQL holds in that mention's recap name", async () => {
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    const tileRef: Gadget.Ref = {
      gadgetType: "dashboard_tile",
      gadgetId: DASHBOARD_REF.gadgetId,
      subId: "block-1",
    };

    await runDataAgentTurn({
      ...makeDataAgentTurn("workspace-recap-mask", [
        `Who is in ${ChatMentionToken.buildToken(tileRef)}?`,
        "Two people.",
        "And in total?",
      ]),
      gadgetContext: {
        attachedRefs: [],
        contexts: buildGadgetContextsMap({
          kind: "dashboard_tile",
          ref: tileRef,
          dashboardName: "Weekly outbreak",
          tile: {
            title: "Jane Doe visits",
            chartType: "table",
            sql: `SELECT * FROM t WHERE "patient_name" = 'Jane Doe'`,
          },
        }),
      },
    });

    expect(_askedTexts()[0]).toContain('User: Who is in @"<value 1> visits"?');
  });

  it("does not reactivate a detached dashboard when naming earlier messages on a follow-up", async () => {
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    const firstQuestion = `Inspect ${ChatMentionToken.buildToken(DASHBOARD_REF)}`;
    const gadgetContext = { attachedRefs: [], contexts: buildGadgetContextsMap(DASHBOARD_CONTEXT) };
    await runDataAgentTurn({
      ...makeDataAgentTurn("workspace-retired-mention", firstQuestion), gadgetContext,
    });
    let outcome: unknown;
    askMock.mockImplementationOnce(async () => {
      const host = createDataAgentMock.mock.calls.at(-1)?.[0].host as DataAgentHost;
      outcome = await host.addDashboardBlock?.({
        dashboard: "[dashboard 1]", block: { kind: "HeadingBlock", text: "Notes" },
      });
      return { text: "Done." };
    });
    const result = await runDataAgentTurn({
      ...makeDataAgentTurn("workspace-retired-mention", [firstQuestion, "Done.", "Also add a heading to it"]),
      gadgetContext,
    });
    expect(_askedTexts()[0]).toContain('Inspect @"[dashboard 1]"');
    expect(_askedTexts()[1]).toBe("Also add a heading to it");
    expect(outcome).toEqual({ kind: "not_found" });
    expect(result.content).toEqual([{ type: "text", text: "Done." }]);
    expect(gadgetContext.contexts.size).toBe(1);
  });

  it("neutralizes a stored cold dashboard alias before a new open dashboard reuses its number", async () => {
    getAllDatasetsMock.mockResolvedValue([DATASET_A]);
    const stored = JSON.stringify([
      { role: "user", content: [{ type: "text", text: "Add a heading" }] },
      { role: "assistant", content: [{ type: "text", text: "Added to [dashboard 1]." }] },
      { role: "user", content: [{ type: "text", text: "Also add a note to it" }] },
    ]);
    const messages = createPartialDoubleForTest<ThreadMessages>(JSON.parse(stored));
    const prepared = await prepareTurnMessages({
      messages, attachedRefs: [], workspaceId: DATASET_A.id as never, isAgentTurn: true,
    });
    createAgentPageContextMock.mockResolvedValueOnce(makeDashboardWithTile("SELECT 1"));
    let outcome: unknown;
    const queuePendingEdit = vi.fn();
    askMock.mockImplementationOnce(async (prompt: string) => {
      const host = createDataAgentMock.mock.calls.at(-1)?.[0].host as DataAgentHost;
      const fromHistory = prompt.includes("Assistant: Added to [dashboard 1].")
        ? "[dashboard 1]" : "[earlier dashboard]";
      outcome = await host.addDashboardBlock?.({
        dashboard: fromHistory, block: { kind: "HeadingBlock", text: "Notes" },
      });
      return { text: "Done." };
    });
    const result = await runDataAgentTurn({
      ...makeDataAgentTurn("workspace-cold-collision", "unused", 87),
      apiMessages: prepared.apiMessages,
      dashboardEditor: createPartialDoubleForTest<ReturnType<typeof makeDataAgentTurn>["dashboardEditor"]>({
        activeDashboardId: DASHBOARD_ID,
        route: { dashboardId: DASHBOARD_ID, epoch: 1 },
        dispatch: { queuePendingEdit },
        getState: () => ({ editorData: { root: { props: {} }, content: [] } }),
      }),
    }, makeAgentPage(`/acme/dashboards/edit/${DASHBOARD_ID}`));
    const prompt = _askedTexts()[0]!;
    expect(prompt).toContain('Dashboard: "[dashboard 1]"');
    expect(prompt).toContain("Assistant: Added to [earlier dashboard].");
    expect(prompt).not.toContain("Assistant: Added to [dashboard 1].");
    expect(outcome).toEqual({ kind: "not_found" });
    expect(queuePendingEdit).not.toHaveBeenCalled();
    expect(result.content).toEqual([{ type: "text", text: "Done." }]);
  });
});
