import { describe, expect, it } from "vitest";
import {
  ALIASES,
  DASH_ID,
  DATASET,
  makeDashboardGadget,
  makeDatasetGadget,
  makeTile,
  makeTileMention,
} from "$/agent/mentions/__tests__/buildAgentContextBlocks.fixtures.ts";
import { buildAgentContextBlocks } from "$/agent/mentions/buildAgentContextBlocks.ts";
import type { AgentGadgetContext } from "$/agent/mentions/AgentGadgetContext.ts";

describe("buildAgentContextBlocks caps and mentions", () => {
  it("leaves out empty blocks", () => {
    const blocks = buildAgentContextBlocks({
      attached: [],
      mentioned: [],
      aliases: ALIASES,
    });
    expect(blocks).toEqual({});
  });

  it("names a dataset in the chat with its alias", () => {
    const { attachedBlock } = buildAgentContextBlocks({
      attached: [DATASET],
      mentioned: [],
      aliases: ALIASES,
    });
    expect(attachedBlock).toContain('1. Dataset "US deaths" (query it as t0)');
  });

  it("marks a dataset outside the chat as not queryable", () => {
    const { attachedBlock } = buildAgentContextBlocks({
      attached: [makeDatasetGadget(0, "New list")],
      mentioned: [],
      aliases: ALIASES,
    });
    expect(attachedBlock).toContain(
      '1. Dataset "New list", not queryable in this chat',
    );
  });

  it("lists only the first five attached gadgets", () => {
    const { attachedBlock } = buildAgentContextBlocks({
      attached: Array.from({ length: 6 }, (_, index) => {
        return makeDatasetGadget(index, `Set ${index + 1}`);
      }),
      mentioned: [],
      aliases: ALIASES,
    });
    expect(attachedBlock).toContain('5. Dataset "Set 5"');
    expect(attachedBlock).not.toContain("Set 6");
  });

  it("lists 12 charts per dashboard and counts the rest", () => {
    const { attachedBlock } = buildAgentContextBlocks({
      attached: [makeDashboardGadget("A", 14)],
      mentioned: [],
      aliases: ALIASES,
    });
    expect(attachedBlock?.match(/: SELECT 1/g)).toHaveLength(12);
    expect(attachedBlock).toContain("2 more charts not listed.");
  });

  it("gives SQL to at most 24 charts across the attached gadgets", () => {
    const { attachedBlock } = buildAgentContextBlocks({
      attached: [
        makeDashboardGadget("A", 12),
        makeDashboardGadget("B", 12),
        makeDashboardGadget("C", 12),
      ],
      mentioned: [],
      aliases: ALIASES,
    });
    expect(attachedBlock?.match(/: SELECT 1/g)).toHaveLength(24);
    expect(attachedBlock?.match(/\(bar\)$/gm)).toHaveLength(12);
  });

  it("lists a mentioned chart past the budget by title only", () => {
    const { mentionedBlock } = buildAgentContextBlocks({
      attached: [makeDashboardGadget("A", 12), makeDashboardGadget("B", 12)],
      mentioned: [makeTileMention("x", "Late chart", "SELECT 42")],
      aliases: ALIASES,
    });
    expect(mentionedBlock).toContain(
      '@"Late chart": Chart "Late chart" on dashboard "C" (bar)\n',
    );
    expect(mentionedBlock).not.toContain("SELECT 42");
  });

  it("does not spend the chart budget on a chart with no SQL", () => {
    const { mentionedBlock } = buildAgentContextBlocks({
      attached: [makeDashboardGadget("A", 12), makeDashboardGadget("B", 11)],
      mentioned: [
        makeTileMention("empty", "Empty chart", ""),
        makeTileMention("late", "Late chart", "SELECT 42"),
      ],
      aliases: ALIASES,
    });
    expect(mentionedBlock).toContain(
      '"Late chart" on dashboard "C" (bar): SELECT 42',
    );
  });

  it("does not spend the chart budget on a dashboard chart with no SQL", () => {
    const withEmptyCharts: AgentGadgetContext = {
      kind: "dashboard",
      ref: { gadgetType: "dashboard", gadgetId: DASH_ID, subId: null },
      name: "B",
      tiles: Array.from({ length: 12 }, (_, index) => {
        return index < 6
          ? makeTile(`Empty ${index + 1}`, "")
          : makeTile(`Chart ${index + 1}`);
      }),
    };
    const { attachedBlock } = buildAgentContextBlocks({
      attached: [
        makeDashboardGadget("A", 12),
        withEmptyCharts,
        makeDashboardGadget("C", 12),
      ],
      mentioned: [],
      aliases: ALIASES,
    });
    // 12 from A, 6 from B, and the 6 left go to C's first charts.
    expect(attachedBlock?.match(/: SELECT 1/g)).toHaveLength(24);
  });

  it("describes a mentioned chart with its SQL", () => {
    const { mentionedBlock } = buildAgentContextBlocks({
      attached: [],
      mentioned: [
        makeTileMention(
          "x",
          "Weekly",
          `SELECT * FROM ${ALIASES[0]!.tableName}`,
        ),
      ],
      aliases: ALIASES,
    });
    expect(mentionedBlock).toContain(
      '@"Weekly": Chart "Weekly" on dashboard "C" (bar): SELECT * FROM "t0"',
    );
  });

  it("describes the first five mentions that are not pointers", () => {
    const { mentionedBlock } = buildAgentContextBlocks({
      attached: [DATASET],
      mentioned: [
        DATASET,
        ...Array.from({ length: 5 }, (_, index) => {
          return makeDatasetGadget(index, `Set ${index + 1}`);
        }),
      ],
      aliases: ALIASES,
    });
    expect(mentionedBlock).toContain('@"Set 5": Dataset "Set 5"');
  });

  it("names a sixth described mention without describing it", () => {
    const { mentionedBlock } = buildAgentContextBlocks({
      attached: [],
      mentioned: Array.from({ length: 6 }, (_, index) => {
        return makeDatasetGadget(index, `Set ${index + 1}`);
      }),
      aliases: ALIASES,
    });
    expect(mentionedBlock).toContain('@"Set 6": mentioned, not described');
  });

  it("describes new mentions after four tray pointers", () => {
    const attached = Array.from({ length: 4 }, (_, index) => {
      return makeDatasetGadget(index, `Pinned ${index + 1}`);
    });
    const { mentionedBlock } = buildAgentContextBlocks({
      attached,
      mentioned: [
        ...attached,
        makeDatasetGadget(5, "New 1"),
        makeDatasetGadget(6, "New 2"),
      ],
      aliases: ALIASES,
    });
    expect(mentionedBlock).toContain('@"New 2": Dataset "New 2"');
  });

  it("points at the page instead of repeating its dashboard", () => {
    const { mentionedBlock } = buildAgentContextBlocks({
      page: {
        app: "dashboard",
        dashboard: { id: DASH_ID, name: "A", tiles: [] },
      },
      attached: [],
      mentioned: [makeDashboardGadget("A", 1)],
      aliases: ALIASES,
    });
    expect(mentionedBlock).toBe(
      [
        "<mentioned>",
        "What each @ in the message refers to:",
        '@"A": Dashboard "A", the dashboard on the current page',
        "</mentioned>",
      ].join("\n"),
    );
  });

  it("points at the tray instead of repeating an attached gadget", () => {
    const { mentionedBlock } = buildAgentContextBlocks({
      attached: [DATASET],
      mentioned: [DATASET],
      aliases: ALIASES,
    });
    expect(mentionedBlock).toContain('@"US deaths": attached above');
  });

  it("tells the model what it cannot see", () => {
    const { mentionedBlock } = buildAgentContextBlocks({
      attached: [],
      mentioned: [
        {
          kind: "unavailable",
          ref: { gadgetType: "map", gadgetId: DASH_ID, subId: null },
        },
      ],
      aliases: ALIASES,
    });
    expect(mentionedBlock).toContain(
      '@"an unavailable map": An unavailable map. You cannot see it.',
    );
  });
});

describe("maxSqlTiles", () => {
  const sqlTile = (title: string) => {
    return makeTile(title, `SELECT '${title}'`);
  };
  const page = {
    app: "dashboard" as const,
    dashboard: {
      id: "d-1",
      name: "COVID 2022",
      tiles: [
        sqlTile("one"),
        sqlTile("two"),
        sqlTile("three"),
        sqlTile("four"),
      ],
    },
  };

  it("keeps SQL for the page's first charts only", () => {
    const { pageBlock } = buildAgentContextBlocks({
      page,
      attached: [],
      mentioned: [],
      aliases: ALIASES,
      maxSqlTiles: 3,
    });

    expect(pageBlock).toContain("SELECT 'three'");
    expect(pageBlock).not.toContain("SELECT 'four'");
    expect(pageBlock).toContain("four");
  });

  it("changes nothing when unset", () => {
    const withoutBudget = buildAgentContextBlocks({
      page,
      attached: [],
      mentioned: [],
      aliases: ALIASES,
    });

    expect(withoutBudget.pageBlock).toContain("SELECT 'four'");
  });

  it("spends what the page leaves on attached gadgets", () => {
    const { attachedBlock } = buildAgentContextBlocks({
      page,
      attached: [
        {
          kind: "dashboard",
          ref: { gadgetType: "dashboard", gadgetId: "d-2", subId: null },
          name: "Mortality",
          tiles: [sqlTile("five")],
        },
      ],
      mentioned: [],
      aliases: ALIASES,
      maxSqlTiles: 3,
    });

    expect(attachedBlock).toContain("five");
    expect(attachedBlock).not.toContain("SELECT 'five'");
  });
});
