import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { AgentDashboards } from "@/clients/dashboards/AgentDashboards/AgentDashboards";
import { AgentDashboardCardStore } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import { AgentDashboardBlock } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import { confirmAgentDashboardCard } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/confirmAgentDashboardCard/confirmAgentDashboardCard";
import { addAgentDashboardBlock } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/addAgentDashboardBlock/addAgentDashboardBlock";
import { buildAgentTurnInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs/buildAgentTurnInputs";
import { getAgentDashboardTargetFromOptions } from "@/lib/agent/dataAgent/dashboards/getAgentDashboardTargetFromOptions";
import { createSqlPlaceholderVault } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";
import type {
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { GetAgentDashboardTargetFromOptions } from "@/lib/agent/dataAgent/dashboards/getAgentDashboardTargetFromOptions";

vi.mock("@/clients/dashboards/AgentDashboards/AgentDashboards", () => {
  return {
    AgentDashboards: {
      canEditDashboard: vi.fn().mockResolvedValue(true),
      loadWorkspaceDashboardCandidates: vi.fn().mockResolvedValue([]),
      saveDashboardEdit: vi.fn().mockResolvedValue({ kind: "saved" }),
    },
  };
});
vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return {
    AnalyticsClient: { logEvent: vi.fn().mockResolvedValue(undefined) },
  };
});

beforeEach(() => {
  vi.mocked(AgentDashboards.canEditDashboard).mockResolvedValue(true);
  vi.mocked(AgentDashboards.loadWorkspaceDashboardCandidates).mockResolvedValue(
    [],
  );
  vi.mocked(AgentDashboards.saveDashboardEdit).mockResolvedValue({
    kind: "saved",
  });
});
afterEach(() => {
  return vi.restoreAllMocks();
});

const COVID = { id: "d-covid", name: "COVID 2022" };
const MORTALITY = { id: "d-mortality", name: "Mortality" };
const COVID_CASES = { id: "d-covid-cases", name: "COVID", chartCount: 1 };

describe.each([
  ["[earlier dashboard]", "[earlier dashboard]"],
  ["[earlier dashboard]", "[earlier dashboard] dashboard"],
  ["[ EARLIER DASHBOARD ]", '"[ EARLIER   DASHBOARD ] DASHBOARD"'],
  ["[dashboard]", "[dashboard]"],
  ["[dashboard]", "[dashboard] dashboard"],
  ["[ DASHBOARD ]", '"[ DASHBOARD ] DASHBOARD"'],
])("reserved name %s requested as %s", (name, requested) => {
  it.each([false, true])(
    "treats reserved forms as literals only without hosted resolution, hosted=%s",
    async (hosted) => {
      const marker = { id: "marker-name", name };
      expect(
        await getAgentDashboardTargetFromOptions(
          _options({
            requested,
            pageDashboard: marker,
            openEditorDashboardId: marker.id,
            ...(hosted
              ? {
                  getDashboardIdFromAlias: () => {
                    return marker.id;
                  },
                }
              : {}),
          }),
        ),
      ).toEqual(
        hosted
          ? { kind: "not_found" }
          : { kind: "editor", dashboardId: marker.id },
      );
    },
  );
});
const COVID_DEATHS = { id: "d-covid-deaths", name: "COVID", chartCount: 2 };

function _options(
  overrides: Partial<GetAgentDashboardTargetFromOptions>,
): GetAgentDashboardTargetFromOptions {
  return {
    requested: "COVID 2022",
    openEditorDashboardId: undefined,
    pageDashboard: undefined,
    contextDashboards: [],
    loadWorkspaceDashboards: vi
      .fn()
      .mockResolvedValue([COVID, MORTALITY, COVID_CASES, COVID_DEATHS]),
    canEdit: vi.fn().mockResolvedValue(true),
    ...overrides,
  };
}

describe("getAgentDashboardTargetFromOptions", () => {
  it("sends current to the open editor", async () => {
    await expect(
      getAgentDashboardTargetFromOptions(
        _options({ requested: "current", openEditorDashboardId: COVID.id }),
      ),
    ).resolves.toEqual({ kind: "editor", dashboardId: COVID.id });
  });

  it("sends current to a card for the page's dashboard with no editor open", async () => {
    await expect(
      getAgentDashboardTargetFromOptions(
        _options({ requested: " Current ", pageDashboard: MORTALITY }),
      ),
    ).resolves.toEqual({ kind: "card", candidates: [MORTALITY] });
  });

  it("says no current dashboard on a page without one", async () => {
    await expect(
      getAgentDashboardTargetFromOptions(_options({ requested: "current" })),
    ).resolves.toEqual({ kind: "no_current" });
  });

  it("matches a name ignoring case, spaces, and a trailing word dashboard", async () => {
    await expect(
      getAgentDashboardTargetFromOptions(
        _options({ requested: "  covid   2022 dashboard" }),
      ),
    ).resolves.toEqual({ kind: "card", candidates: [COVID] });
  });

  it("prefers a mention over a workspace dashboard of the same name", async () => {
    const options = _options({
      requested: "COVID",
      contextDashboards: [COVID_DEATHS],
    });

    await expect(getAgentDashboardTargetFromOptions(options)).resolves.toEqual({
      kind: "card",
      candidates: [COVID_DEATHS],
    });
    expect(options.loadWorkspaceDashboards).not.toHaveBeenCalled();
  });

  it("offers a picker when several dashboards share the name", async () => {
    await expect(
      getAgentDashboardTargetFromOptions(_options({ requested: "COVID" })),
    ).resolves.toEqual({
      kind: "card",
      candidates: [COVID_CASES, COVID_DEATHS],
    });
  });

  it("drops matches the user cannot edit", async () => {
    const canEdit = vi.fn(async (dashboardId: string) => {
      return dashboardId !== COVID_CASES.id;
    });

    await expect(
      getAgentDashboardTargetFromOptions(
        _options({ requested: "COVID", canEdit }),
      ),
    ).resolves.toEqual({ kind: "card", candidates: [COVID_DEATHS] });
  });

  it("goes to the editor when the one match is open there", async () => {
    await expect(
      getAgentDashboardTargetFromOptions(
        _options({ openEditorDashboardId: COVID.id }),
      ),
    ).resolves.toEqual({ kind: "editor", dashboardId: COVID.id });
  });

  it("finds nothing for an unknown or uneditable name", async () => {
    await expect(
      getAgentDashboardTargetFromOptions(_options({ requested: "Budget" })),
    ).resolves.toEqual({ kind: "not_found" });
    await expect(
      getAgentDashboardTargetFromOptions(
        _options({ canEdit: vi.fn().mockResolvedValue(false) }),
      ),
    ).resolves.toEqual({ kind: "not_found" });
  });

  it("resolves scoped [dashboard N] refs by identity, rejects unknown/detached refs, and preserves literal Dashboard #1 on hosted and offline", async () => {
    const activeAliases = new Map([["[dashboard 1]", "dash-b"]]);
    const targetB = await getAgentDashboardTargetFromOptions(
      _options({
        requested: "[dashboard 1]",
        openEditorDashboardId: "dash-a",
        pageDashboard: { id: "dash-a", name: "Untitled dashboard" },
        contextDashboards: [{ id: "dash-b", name: "Cases_Alice" }],
        getDashboardIdFromAlias: (alias) => {
          return activeAliases.get(alias);
        },
      }),
    );
    expect(targetB).toEqual({
      kind: "card",
      candidates: [{ id: "dash-b", name: "Cases_Alice" }],
    });

    // Unknown/retired synthetic token fails closed without workspace fallback.
    const retired = await getAgentDashboardTargetFromOptions(
      _options({
        requested: "[dashboard 99]",
        openEditorDashboardId: "dash-a",
        pageDashboard: { id: "dash-a", name: "Alpha" },
        loadWorkspaceDashboards: vi
          .fn()
          .mockResolvedValue([{ id: "dash-z", name: "[dashboard 99]" }]),
        getDashboardIdFromAlias: (alias) => {
          return activeAliases.get(alias);
        },
      }),
    );
    expect(retired).toEqual({ kind: "not_found" });

    // Literal "Dashboard #1" resolves normally on both hosted and offline.
    const hostedLiteral = await getAgentDashboardTargetFromOptions(
      _options({
        requested: "Dashboard #1",
        openEditorDashboardId: "dash-a",
        pageDashboard: { id: "dash-a", name: "Cases_Alice" },
        contextDashboards: [{ id: "dash-real", name: "Dashboard #1" }],
        getDashboardIdFromAlias: (alias) => {
          return activeAliases.get(alias);
        },
      }),
    );
    expect(hostedLiteral).toEqual({
      kind: "card",
      candidates: [{ id: "dash-real", name: "Dashboard #1" }],
    });

    const offlineLiteral = await getAgentDashboardTargetFromOptions(
      _options({
        requested: "Dashboard #1",
        openEditorDashboardId: "dash-real",
        pageDashboard: { id: "dash-real", name: "Dashboard #1" },
      }),
    );
    expect(offlineLiteral).toEqual({
      kind: "editor",
      dashboardId: "dash-real",
    });
  });

  it("resolves a confirmed card alias on an Explorer follow-up through the workspace id", async () => {
    const candidate = { id: "workspace-target", name: "Cases_Alice" };
    const identity = {
      workspaceId: "workspace-card-followup",
      userId: "user-1",
      sessionId: "session-1",
    };
    const card = AgentDashboardBlock.createEdit({
      proposal: {
        kind: "insert",
        block: { kind: "HeadingBlock", text: "First heading" },
        placement: { edge: "bottom", fallback: false },
      },
      candidates: [candidate],
    });
    vi.spyOn(AgentDashboardCardStore, "setStatus").mockReturnValue(true);
    const status = await confirmAgentDashboardCard({
      card,
      dashboard: candidate,
      identity,
      editor: {
        activeDashboardId: undefined,
        editorData: undefined,
        dispatch: { queuePendingBlock: vi.fn() },
      },
    });
    expect(status.status).toBe("confirmed");
    if (status.status !== "confirmed") {
      throw new Error("Expected confirmed first-turn card");
    }
    vi.spyOn(AgentDashboardCardStore, "listUnreported").mockReturnValue([
      { cardId: card.cardId, status },
    ]);
    const turn = createPartialDoubleForTest<DataAgentTurnOptions>({
      workspaceId: identity.workspaceId,
      currentUser: { id: identity.userId },
      sessionId: identity.sessionId,
      chatGeneration: 1,
      apiMessages: [
        {
          __type: "ChatClientMessage",
          role: "user",
          content: "Also add a heading to it",
        },
      ],
      pageContext: { app: "data-explorer" },
    });
    const conversation = createPartialDoubleForTest<DataAgentConversation>({
      turnRef: { current: turn },
      sqlVault: createSqlPlaceholderVault(),
      datasets: [],
    });
    const inputs = buildAgentTurnInputs({
      conversation,
      turn,
      datasets: [],
      pageContext: turn.pageContext,
      privacy: "hosted",
    });
    expect(inputs.dashboardCardLines?.join("\n")).toContain("[dashboard 1]");
    expect(inputs.dashboardCardLines?.join("\n")).not.toContain("Cases_Alice");
    vi.mocked(
      AgentDashboards.loadWorkspaceDashboardCandidates,
    ).mockResolvedValueOnce([candidate]);
    const cards: DataAgentConversation["dashboardCards"] = [];
    expect(
      await addAgentDashboardBlock({
        turn,
        cards,
        request: {
          dashboard: "[dashboard 1]",
          block: { kind: "HeadingBlock", text: "Next heading" },
        },
      }),
    ).toEqual({ kind: "card_shown" });
    expect(cards[0]?.candidates).toEqual([candidate]);
  });

  it("requires a picker when an active alias also names another editable dashboard", async () => {
    const aliasTarget = { id: "alias-A", name: "Alpha" };
    const literalTarget = { id: "literal-B", name: "[dashboard 1]" };
    expect(
      await getAgentDashboardTargetFromOptions(
        _options({
          requested: '"[dashboard 1]"',
          openEditorDashboardId: aliasTarget.id,
          pageDashboard: aliasTarget,
          getDashboardIdFromAlias: () => {
            return aliasTarget.id;
          },
          loadWorkspaceDashboards: async () => {
            return [aliasTarget, literalTarget];
          },
        }),
      ),
    ).toEqual({ kind: "card", candidates: [aliasTarget, literalTarget] });
  });

  it("resolves a literal alias-shaped name by name when no hosted resolver exists", async () => {
    const literalTarget = { id: "literal-B", name: "[dashboard 1]" };
    expect(
      await getAgentDashboardTargetFromOptions(
        _options({
          requested: "[dashboard 1]",
          loadWorkspaceDashboards: async () => {
            return [literalTarget];
          },
        }),
      ),
    ).toEqual({ kind: "card", candidates: [literalTarget] });
  });
});
