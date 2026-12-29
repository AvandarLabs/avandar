/** Tests add_dashboard_block short-circuit preconditions on stale/network. */
import { describe, expect, it, vi } from "vitest";
import { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias";
import { createAddDashboardBlockTool } from "@/lib/agent/dataAgent/createDataAgentTools/createAddDashboardBlockTool/createAddDashboardBlockTool";
import { createDataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";

const ALIASES = SqlTableAlias.fromSchema({
  datasets: [{ id: "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb", name: "Requests" }],
});

describe("add_dashboard_block stale and network_error preconditions", () => {
  it("short-circuits subsequent HeadingBlock and DataViz calls before parsing, consent, SQL, or host", async () => {
    const cases: Array<["stale" | "network_error", boolean]> = [
      ["stale", false],
      ["network_error", true],
    ];

    for (const [outcome, expectError] of cases) {
      const checkQuery = vi.fn();
      const approveValuesForModel = vi.fn().mockResolvedValue(true);
      const addDashboardBlock = vi
        .fn()
        .mockResolvedValueOnce({ kind: outcome });
      const host: DataAgentHost = {
        showQuery: vi.fn(),
        readColumnValues: vi.fn(),
        askUser: vi.fn(),
        approveValuesForModel,
        checkQuery,
        addDashboardBlock,
      };
      const state = createDataAgentRunState();
      const tool = createAddDashboardBlockTool({
        context: { host, aliases: ALIASES, state },
        promptId: "data-agent-v7",
      });

      await tool.execute("call-1", {
        dashboard: "current",
        block: { kind: "Map", mapId: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa" },
        summary: "Added map.",
      });

      const heading = await tool.execute("call-2", {
        dashboard: "current",
        block: { kind: "HeadingBlock", text: "Summary" },
        summary: "Added heading.",
      });
      const chart = await tool.execute("call-3", {
        dashboard: "current",
        block: {
          kind: "DataViz",
          prompt: "Cases",
          sql: 'SELECT COUNT(*) FROM "t0"',
          vizType: "bar",
        },
        summary: "Added chart.",
      });

      [heading, chart].forEach((followUp) => {
        expect(followUp.details).toEqual({ outcome });
        expect(followUp.terminate).toBe(true);
        expect(Boolean(followUp.isError)).toBe(expectError);
      });
      expect(addDashboardBlock).toHaveBeenCalledTimes(1);
      expect(checkQuery).not.toHaveBeenCalled();
      expect(approveValuesForModel).not.toHaveBeenCalled();
      expect(state.dashboardBlock).toBeUndefined();
    }
  });
});
