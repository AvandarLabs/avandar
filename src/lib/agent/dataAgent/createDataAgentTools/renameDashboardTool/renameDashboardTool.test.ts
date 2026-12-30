import { describe, expect, it, vi } from "vitest";
import { createAddDashboardBlockTool } from "@/lib/agent/dataAgent/createDataAgentTools/createAddDashboardBlockTool/createAddDashboardBlockTool";
import { createRenameDashboardTool } from "@/lib/agent/dataAgent/createDataAgentTools/renameDashboardTool/renameDashboardTool";
import { createDataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import type { QueryToolContext } from "@/lib/agent/dataAgent/createDataAgentTools/runQueryTool";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";

function _makeContext(
  overrides: Partial<DataAgentHost> = {},
): QueryToolContext {
  return {
    aliases: [],
    state: createDataAgentRunState(),
    host: {
      showQuery: vi.fn(),
      readColumnValues: vi.fn(),
      askUser: vi.fn(),
      approveValuesForModel: vi.fn().mockResolvedValue(true),
      checkQuery: vi.fn(),
      addDashboardBlock: vi.fn().mockResolvedValue({ kind: "added_to_editor" }),
      renameDashboard: vi.fn().mockResolvedValue({ kind: "added_to_editor" }),
      ...overrides,
    },
  };
}

describe("createRenameDashboardTool", () => {
  it("renames a dashboard and records a model-safe dashboardAction", async () => {
    const context = _makeContext();
    const tool = createRenameDashboardTool(context);

    const result = await tool.execute("call-1", {
      dashboard: "current",
      title: "Cases for <value 1>",
    });

    expect(context.host.renameDashboard).toHaveBeenCalledWith({
      dashboard: "current",
      title: "Cases for <value 1>",
    });
    expect(result.terminate).toBe(true);
    expect(context.state.dashboardAction).toEqual({
      kind: "rename",
      outcome: { kind: "added_to_editor" },
      title: "Cases for <value 1>",
    });
  });

  it("rejects empty or multi-line titles without calling the host", async () => {
    const context = _makeContext();
    const tool = createRenameDashboardTool(context);

    const empty = await tool.execute("call-1", {
      dashboard: "current",
      title: "   ",
    });
    const multiline = await tool.execute("call-2", {
      dashboard: "current",
      title: "Line 1\nLine 2",
    });

    expect(empty.isError).toBe(true);
    expect(multiline.isError).toBe(true);
    expect(context.host.renameDashboard).not.toHaveBeenCalled();
  });

  it("enforces at most one dashboard edit per answer across add and rename", async () => {
    const context = _makeContext();
    const renameTool = createRenameDashboardTool(context);
    const addTool = createAddDashboardBlockTool({ context });

    await renameTool.execute("call-1", {
      dashboard: "current",
      title: "Applications",
    });
    const second = await addTool.execute("call-2", {
      dashboard: "current",
      block: { kind: "HeadingBlock", text: "Summary", level: 2 },
      summary: "Added heading.",
    });

    expect(second.details).toEqual({ outcome: "second_block" });
    expect(context.host.addDashboardBlock).not.toHaveBeenCalled();
  });

  it("returns unavailable when the host has no renameDashboard", async () => {
    const context = _makeContext({ renameDashboard: undefined });
    const tool = createRenameDashboardTool(context);

    const result = await tool.execute("call-1", {
      dashboard: "current",
      title: "Applications",
    });

    expect(result.details).toEqual({ outcome: "unavailable" });
  });
});
