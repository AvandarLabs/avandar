import { describe, expect, it, vi } from "vitest";
import { resolveAgentDashboardTarget } from "@/lib/agent/dataAgent/dashboards/resolveAgentDashboardTarget";
import type { ResolveAgentDashboardTargetOptions } from "@/lib/agent/dataAgent/dashboards/resolveAgentDashboardTarget";

const COVID = { id: "d-covid", name: "COVID 2022" };
const MORTALITY = { id: "d-mortality", name: "Mortality" };
const COVID_CASES = { id: "d-covid-cases", name: "COVID", chartCount: 1 };
const COVID_DEATHS = { id: "d-covid-deaths", name: "COVID", chartCount: 2 };

function _options(
  overrides: Partial<ResolveAgentDashboardTargetOptions>,
): ResolveAgentDashboardTargetOptions {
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

describe("resolveAgentDashboardTarget", () => {
  it("sends current to the open editor", async () => {
    await expect(
      resolveAgentDashboardTarget(
        _options({ requested: "current", openEditorDashboardId: COVID.id }),
      ),
    ).resolves.toEqual({ kind: "editor", dashboardId: COVID.id });
  });

  it("sends current to a card for the page's dashboard with no editor open", async () => {
    await expect(
      resolveAgentDashboardTarget(
        _options({ requested: " Current ", pageDashboard: MORTALITY }),
      ),
    ).resolves.toEqual({ kind: "card", candidates: [MORTALITY] });
  });

  it("says no current dashboard on a page without one", async () => {
    await expect(
      resolveAgentDashboardTarget(_options({ requested: "current" })),
    ).resolves.toEqual({ kind: "no_current" });
  });

  it("matches a name ignoring case, spaces, and a trailing word dashboard", async () => {
    await expect(
      resolveAgentDashboardTarget(
        _options({ requested: "  covid   2022 dashboard" }),
      ),
    ).resolves.toEqual({ kind: "card", candidates: [COVID] });
  });

  it("prefers a mention over a workspace dashboard of the same name", async () => {
    const options = _options({
      requested: "COVID",
      contextDashboards: [COVID_DEATHS],
    });

    await expect(resolveAgentDashboardTarget(options)).resolves.toEqual({
      kind: "card",
      candidates: [COVID_DEATHS],
    });
    expect(options.loadWorkspaceDashboards).not.toHaveBeenCalled();
  });

  it("offers a picker when several dashboards share the name", async () => {
    await expect(
      resolveAgentDashboardTarget(_options({ requested: "COVID" })),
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
      resolveAgentDashboardTarget(_options({ requested: "COVID", canEdit })),
    ).resolves.toEqual({ kind: "card", candidates: [COVID_DEATHS] });
  });

  it("goes to the editor when the one match is open there", async () => {
    await expect(
      resolveAgentDashboardTarget(
        _options({ openEditorDashboardId: COVID.id }),
      ),
    ).resolves.toEqual({ kind: "editor", dashboardId: COVID.id });
  });

  it("finds nothing for an unknown or uneditable name", async () => {
    await expect(
      resolveAgentDashboardTarget(_options({ requested: "Budget" })),
    ).resolves.toEqual({ kind: "not_found" });
    await expect(
      resolveAgentDashboardTarget(
        _options({ canEdit: vi.fn().mockResolvedValue(false) }),
      ),
    ).resolves.toEqual({ kind: "not_found" });
  });

  it("resolves scoped [dashboard N] refs by identity, rejects unknown/detached refs, and preserves literal Dashboard #1 on hosted and offline", async () => {
    const activeAliases = new Map([["[dashboard 1]", "dash-b"]]);
    const targetB = await resolveAgentDashboardTarget(
      _options({
        requested: "[dashboard 1]",
        openEditorDashboardId: "dash-a",
        pageDashboard: { id: "dash-a", name: "Untitled dashboard" },
        contextDashboards: [{ id: "dash-b", name: "Cases_Alice" }],
        resolveDashboardAlias: (alias) => {
          return activeAliases.get(alias);
        },
      }),
    );
    expect(targetB).toEqual({
      kind: "card",
      candidates: [{ id: "dash-b", name: "Cases_Alice" }],
    });

    // Unknown/retired synthetic token fails closed without workspace fallback.
    const retired = await resolveAgentDashboardTarget(
      _options({
        requested: "[dashboard 99]",
        openEditorDashboardId: "dash-a",
        pageDashboard: { id: "dash-a", name: "Alpha" },
        loadWorkspaceDashboards: vi
          .fn()
          .mockResolvedValue([{ id: "dash-z", name: "[dashboard 99]" }]),
        resolveDashboardAlias: (alias) => {
          return activeAliases.get(alias);
        },
      }),
    );
    expect(retired).toEqual({ kind: "not_found" });

    // Literal "Dashboard #1" resolves normally on both hosted and offline.
    const hostedLiteral = await resolveAgentDashboardTarget(
      _options({
        requested: "Dashboard #1",
        openEditorDashboardId: "dash-a",
        pageDashboard: { id: "dash-a", name: "Cases_Alice" },
        contextDashboards: [{ id: "dash-real", name: "Dashboard #1" }],
        resolveDashboardAlias: (alias) => {
          return activeAliases.get(alias);
        },
      }),
    );
    expect(hostedLiteral).toEqual({
      kind: "card",
      candidates: [{ id: "dash-real", name: "Dashboard #1" }],
    });

    const offlineLiteral = await resolveAgentDashboardTarget(
      _options({
        requested: "Dashboard #1",
        openEditorDashboardId: "dash-real",
        pageDashboard: { id: "dash-real", name: "Dashboard #1" },
      }),
    );
    expect(offlineLiteral).toEqual({ kind: "editor", dashboardId: "dash-real" });
  });
});
