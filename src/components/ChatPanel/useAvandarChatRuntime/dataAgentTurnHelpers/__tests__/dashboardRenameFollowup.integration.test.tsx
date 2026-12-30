import { propEq } from "@avandar/utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AgentDashboards } from "@/clients/dashboards/AgentDashboards/AgentDashboards";
import {
  RENAMED_DASHBOARD_TITLE,
  runRenameFollowupScenario,
} from "./dashboardRenameFollowup.fixtures";

vi.mock("@/clients/dashboards/AgentDashboards/AgentDashboards", () => {
  return {
    AgentDashboards: {
      canEditDashboard: vi.fn().mockResolvedValue(true),
      loadWorkspaceDashboardCandidates: vi.fn(),
      saveDashboardEdit: vi.fn().mockResolvedValue({ kind: "saved" }),
    },
  };
});
vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});
afterEach(() => {
  window.localStorage.clear();
  vi.clearAllMocks();
});

describe("confirmed rename identity on the actual conversation host", () => {
  it.each(["explorer", "shadowed editor"] as const)(
    "offers only the confirmed dashboard on a follow-up after a rename card: %s",
    async (mode) => {
      const {
        prompt,
        outcome,
        result,
        candidate,
        shadowSet,
        registryShadowSet,
        before,
        after,
        submissionCount,
      } = await runRenameFollowupScenario(mode);
      const line =
        prompt.match(/<dashboard_card>[^\n]*<\/dashboard_card>/)?.[0] ?? "";
      expect(line).not.toContain(RENAMED_DASHBOARD_TITLE);
      expect(registryShadowSet).toBe(shadowSet);
      expect([...(shadowSet ?? [])]).toEqual(
        mode === "shadowed editor" ? ["[dashboard 1]"] : [],
      );
      expect(submissionCount).toBe(0);
      expect(after).toBe(before);
      expect(line.match(/\[dashboard \d+\]/g) ?? []).toHaveLength(1);
      expect(line).toContain("Confirmed: renamed [dashboard 1]");
      expect(outcome).toBe("card_shown");
      expect(result.content?.filter(propEq("type", "data"))).toEqual([
        expect.objectContaining({
          data: expect.objectContaining({ candidates: [candidate] }),
        }),
      ]);
      expect(AgentDashboards.saveDashboardEdit).toHaveBeenCalledTimes(1);
    },
  );

  it("finds no dashboard on a follow-up after a cancelled rename card", async () => {
    const {
      prompt,
      outcome,
      shadowSet,
      registryShadowSet,
      activeAliasCount,
      before,
      after,
      submissionCount,
    } = await runRenameFollowupScenario("cancelled");
    const line =
      prompt.match(/<dashboard_card>[^\n]*<\/dashboard_card>/)?.[0] ?? "";
    expect(line).not.toContain(RENAMED_DASHBOARD_TITLE);
    expect(registryShadowSet).toBe(shadowSet);
    expect([...(shadowSet ?? [])]).toEqual([]);
    expect(submissionCount).toBe(0);
    expect(after).toBe(before);
    expect(line).toContain("Cancelled");
    expect(activeAliasCount).toBe(0);
    expect(outcome).toBe("not_found");
    expect(AgentDashboards.saveDashboardEdit).not.toHaveBeenCalled();
  });
});
