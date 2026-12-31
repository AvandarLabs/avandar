import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { US } from "@/lib/agent/dataAgent/offline/__tests__/offlineDataAgent.fixtures";
import { buildOfflineDataAgentSystemPrompt } from "@/lib/agent/dataAgent/offline/buildOfflineDataAgentSystemPrompt/buildOfflineDataAgentSystemPrompt";

/**
 * SHA-256 of the offline prompt for a plain question with no datasets and no
 * dashboard context. A plain question must keep this prompt, since a small
 * model reads a longer prompt less well.
 */
const PLAIN_SQL_PROMPT_SHA256 =
  "249e1098f621a8aa52c2309d7350c699279542e58276457ce68d27661dac0069";
const PLAIN_PLAN_PROMPT_SHA256 =
  "fbf6f7a6eb62bc1593b6dba40ce977b21c83c6f613b4294a5d9442e5df617880";

function _sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

describe("buildOfflineDataAgentSystemPrompt", () => {
  it("tells the offline model about blocks and the dashboard tool when asked to", () => {
    const prompt = buildOfflineDataAgentSystemPrompt({
      datasets: [],
      profiles: [],
      today: "2026-11-11",
      hasDashboardContext: true,
    });
    const planPrompt = buildOfflineDataAgentSystemPrompt({
      datasets: [],
      profiles: [],
      today: "2026-11-11",
      queryStyle: "plan",
      hasDashboardContext: true,
    });

    expect(prompt).toContain("add_dashboard_block");
    expect(prompt).toContain("<current_page>");
    expect(planPrompt).toContain("add_dashboard_block");
    expect(planPrompt).toContain("<current_page>");
  });

  it("keeps the dashboard text out of the prompt for a plain question", () => {
    const prompt = buildOfflineDataAgentSystemPrompt({
      datasets: [],
      profiles: [],
      today: "2026-11-11",
    });
    const planPrompt = buildOfflineDataAgentSystemPrompt({
      datasets: [],
      profiles: [],
      today: "2026-11-11",
      queryStyle: "plan",
    });

    [prompt, planPrompt].forEach((text) => {
      expect(text).not.toContain("add_dashboard_block");
      expect(text).not.toContain("<current_page>");
      expect(text).not.toContain("DASHBOARDS");
    });
    expect(prompt).toContain(
      "Never answer a data question without calling run_query. Never ask",
    );
  });

  it("builds the same prompt for a plain question as before dashboards", () => {
    const prompt = buildOfflineDataAgentSystemPrompt({
      datasets: [],
      profiles: [],
      today: "2026-11-11",
    });
    const planPrompt = buildOfflineDataAgentSystemPrompt({
      datasets: [],
      profiles: [],
      today: "2026-11-11",
      queryStyle: "plan",
    });

    expect(_sha256(prompt)).toBe(PLAIN_SQL_PROMPT_SHA256);
    expect(_sha256(planPrompt)).toBe(PLAIN_PLAN_PROMPT_SHA256);
  });

  it("names the dashboard tools in the never-answer rule once they apply", () => {
    const prompt = buildOfflineDataAgentSystemPrompt({
      datasets: [],
      profiles: [],
      today: "2026-11-11",
      hasDashboardContext: true,
    });

    expect(prompt).toContain(
      "Never answer a data question without calling run_query, or add_dashboard_block / rename_dashboard when the user asks to edit a dashboard. Never ask",
    );
    expect(prompt).toContain("rename_dashboard");
    expect(prompt).toContain("block.position");
  });

  it("adds concise offline map guidance and valid dataset links only when isMapRequest is true", () => {
    const sqlMapPrompt = buildOfflineDataAgentSystemPrompt({
      datasets: [US],
      profiles: [],
      today: "2026-11-11",
      isMapRequest: true,
      workspaceSlug: "acme",
    });
    const planMapPrompt = buildOfflineDataAgentSystemPrompt({
      datasets: [US],
      profiles: [],
      today: "2026-11-11",
      queryStyle: "plan",
      isMapRequest: true,
      workspaceSlug: "acme",
    });
    const noSlugPrompt = buildOfflineDataAgentSystemPrompt({
      datasets: [US],
      profiles: [],
      today: "2026-11-11",
      isMapRequest: true,
      workspaceSlug: "bad/slug",
    });

    [sqlMapPrompt, planMapPrompt].forEach((prompt) => {
      expect(prompt).toMatch(/reconnect/i);
      expect(prompt).toContain(`/acme/map?datasetId=${US.id}`);
      expect(prompt).not.toContain("add_dashboard_block");
    });
    expect(noSlugPrompt).toMatch(/reconnect/i);
    expect(noSlugPrompt).not.toContain("/map?datasetId=");
  });
});
