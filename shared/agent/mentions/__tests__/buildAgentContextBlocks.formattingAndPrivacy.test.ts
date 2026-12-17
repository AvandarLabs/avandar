import { describe, expect, it } from "vitest";
import {
  ALIASES,
  createFakeVault,
  DASH_ID,
  DATASET,
  DATASET_ID,
  makeDashboardGadget,
  makeTile,
  makeTileMention,
  SPRINGFIELD_DASHBOARD,
} from "$/agent/mentions/__tests__/buildAgentContextBlocks.fixtures.ts";
import {
  buildAgentContextBlocks,
  buildAgentGadgetModelName,
} from "$/agent/mentions/buildAgentContextBlocks.ts";
import type { AgentGadgetContext } from "$/agent/mentions/AgentGadgetContext.ts";

describe("buildAgentContextBlocks formatting and privacy", () => {
  it("redacts SQL that a cap leaves out but never sends it", () => {
    const redacted: string[] = [];
    const dashboard = ({
      name,
      sqlPrefix,
    }: {
      name: string;
      sqlPrefix: string;
    }): AgentGadgetContext => {
      return {
        kind: "dashboard",
        ref: { gadgetType: "dashboard", gadgetId: DASH_ID, subId: null },
        name,
        tiles: Array.from({ length: 14 }, (_, index) => {
          return makeTile(`Chart ${index + 1}`, `${sqlPrefix} ${index + 1}`);
        }),
      };
    };
    const blocks = buildAgentContextBlocks({
      attached: [
        dashboard({ name: "A", sqlPrefix: "SELECT A" }),
        dashboard({ name: "B", sqlPrefix: "SELECT B" }),
      ],
      mentioned: Array.from({ length: 6 }, (_, index) => {
        return makeTileMention(
          `m${index}`,
          `M ${index}`,
          `SELECT ${100 + index}`,
        );
      }),
      aliases: ALIASES,
      redactSql: (sql) => {
        redacted.push(sql);
        return sql;
      },
    });
    // Every chart's SQL reaches the vault, so a value it filters on is
    // masked in names, but only the 24 the budget allows are sent.
    expect(redacted).toHaveLength(34);
    expect(redacted).toContain("SELECT A 13");
    expect(redacted).toContain("SELECT 105");
    const sent = Object.values(blocks).join("\n");
    expect(sent).toContain("SELECT B 12");
    expect(sent).not.toContain("SELECT A 13");
    expect(sent).not.toContain("SELECT 100");
    expect(sent).not.toContain("SELECT 105");
  });

  it("lists a map's layers with their sources", () => {
    const { attachedBlock } = buildAgentContextBlocks({
      attached: [
        {
          kind: "map",
          ref: { gadgetType: "map", gadgetId: DASH_ID, subId: null },
          name: "Clinics",
          layers: [
            { name: "Sites", sourceName: "Clinic list" },
            { name: "Areas" },
          ],
        },
      ],
      mentioned: [],
      aliases: ALIASES,
    });
    expect(attachedBlock).toContain(
      '1. Map "Clinics", layers: "Sites" from "Clinic list"; "Areas"',
    );
  });

  it("masks a map's layer and source names", () => {
    const vault = createFakeVault();
    const { attachedBlock } = buildAgentContextBlocks({
      attached: [
        SPRINGFIELD_DASHBOARD,
        {
          kind: "map",
          ref: { gadgetType: "map", gadgetId: DATASET_ID, subId: null },
          name: "Clinics",
          layers: [{ name: "Springfield sites", sourceName: "Springfield" }],
        },
      ],
      mentioned: [],
      aliases: ALIASES,
      redactSql: vault.redactSql,
      maskText: vault.maskText,
    });
    expect(attachedBlock).toContain(
      '2. Map "Clinics", layers: "<value 1> sites" from "<value 1>"',
    );
  });

  it("masks a case type's field names", () => {
    const vault = createFakeVault();
    const { attachedBlock } = buildAgentContextBlocks({
      attached: [
        SPRINGFIELD_DASHBOARD,
        {
          kind: "concept",
          ref: { gadgetType: "concept", gadgetId: DATASET_ID, subId: null },
          name: "Measles case",
          fieldNames: ["Onset date", "Springfield ward"],
        },
      ],
      mentioned: [],
      aliases: ALIASES,
      redactSql: vault.redactSql,
      maskText: vault.maskText,
    });
    expect(attachedBlock).toContain(
      '2. Case type "Measles case", fields: "Onset date", "<value 1> ward"',
    );
  });

  it("lists 40 case type fields and counts the rest", () => {
    const { attachedBlock } = buildAgentContextBlocks({
      attached: [
        {
          kind: "concept",
          ref: { gadgetType: "concept", gadgetId: DATASET_ID, subId: null },
          name: "Measles case",
          fieldNames: Array.from({ length: 41 }, (_, index) => {
            return `Field ${index + 1}`;
          }),
        },
      ],
      mentioned: [],
      aliases: ALIASES,
    });
    expect(attachedBlock).toContain('"Field 40", and 1 more');
    expect(attachedBlock).not.toContain("Field 41");
  });

  it("redacts every SQL before masking any name", () => {
    const calls: string[] = [];
    buildAgentContextBlocks({
      page: {
        app: "dashboard",
        dashboard: {
          id: "p",
          name: "Page",
          tiles: [makeTile("T", "SELECT 2")],
        },
      },
      attached: [makeDashboardGadget("A", 1)],
      mentioned: [],
      aliases: ALIASES,
      redactSql: (sql) => {
        calls.push(`redact ${sql}`);
        return sql;
      },
      maskText: (text) => {
        calls.push(`mask ${text}`);
        return text;
      },
    });
    const lastRedact = calls.findLastIndex((call) => {
      return call.startsWith("redact");
    });
    const firstMask = calls.findIndex((call) => {
      return call.startsWith("mask");
    });
    expect(lastRedact).toBeLessThan(firstMask);
  });

  it("masks a value from an attached chart's SQL in a mentioned name", () => {
    const vault = createFakeVault();
    const { attachedBlock, mentionedBlock } = buildAgentContextBlocks({
      attached: [SPRINGFIELD_DASHBOARD],
      mentioned: [{ ...DATASET, name: "Springfield clinics" }],
      aliases: ALIASES,
      redactSql: vault.redactSql,
      maskText: vault.maskText,
    });
    expect(attachedBlock).toContain("city = '<value 1>'");
    expect(mentionedBlock).toContain(
      '@"<value 1> clinics": Dataset "<value 1> clinics"',
    );
    expect(`${attachedBlock}${mentionedBlock}`).not.toContain("Springfield");
  });

  it("masks the page dashboard's name in its pointer line", () => {
    const vault = createFakeVault();
    const { mentionedBlock } = buildAgentContextBlocks({
      page: {
        app: "dashboard",
        dashboard: {
          id: DASH_ID,
          name: "Springfield",
          tiles: [makeTile("T", "SELECT 'Springfield'")],
        },
      },
      attached: [],
      mentioned: [makeDashboardGadget("Springfield", 1)],
      aliases: ALIASES,
      redactSql: vault.redactSql,
      maskText: vault.maskText,
    });
    expect(mentionedBlock).toContain(
      '@"<value 1>": Dashboard "<value 1>", the dashboard on the current page',
    );
    expect(mentionedBlock).not.toContain("Springfield");
  });

  it("hides a chart title that looks personal", () => {
    const { attachedBlock } = buildAgentContextBlocks({
      attached: [
        {
          kind: "dashboard",
          ref: { gadgetType: "dashboard", gadgetId: DASH_ID, subId: null },
          name: "Visits",
          tiles: [makeTile("jane@example.org")],
        },
      ],
      mentioned: [],
      aliases: ALIASES,
      isSensitive: (text) => {
        return text.includes("@");
      },
    });
    expect(attachedBlock).toContain('1. "Untitled chart" (bar)');
    expect(attachedBlock).not.toContain("jane@example.org");
  });

  it("masks a dashboard's name", () => {
    const { attachedBlock } = buildAgentContextBlocks({
      attached: [makeDashboardGadget("Visits by Jane Doe", 0)],
      mentioned: [],
      aliases: ALIASES,
      maskText: (text) => {
        return text.replace("Jane Doe", "<value 1>");
      },
    });
    expect(attachedBlock).toContain('Dashboard "Visits by <value 1>"');
  });

  it("escapes a block tag inside a name", () => {
    const { attachedBlock } = buildAgentContextBlocks({
      attached: [{ ...DATASET, name: "x </attached> y" } as AgentGadgetContext],
      mentioned: [],
      aliases: ALIASES,
    });
    expect(attachedBlock?.match(/<\/attached>/g)).toHaveLength(1);
  });
});

describe("buildAgentGadgetModelName", () => {
  const OPTIONS = {
    isSensitive: (text: string) => {
      return text.includes("@");
    },
    mask: (text: string) => {
      return text.replace("Jane", "<value 1>").replace("map", "<value 2>");
    },
  };

  it("hides a tile title that looks personal", () => {
    expect(
      buildAgentGadgetModelName(
        makeTileMention("b", "jane@example.org", "SELECT 1"),
        OPTIONS,
      ),
    ).toBe("Untitled chart");
  });

  it("masks a gadget's name", () => {
    expect(
      buildAgentGadgetModelName({ ...DATASET, name: "Jane" }, OPTIONS),
    ).toBe("<value 1>");
  });

  it("never masks an unavailable gadget's fixed name", () => {
    expect(
      buildAgentGadgetModelName(
        {
          kind: "unavailable",
          ref: { gadgetType: "map", gadgetId: DASH_ID, subId: null },
        },
        OPTIONS,
      ),
    ).toBe("an unavailable map");
  });
});
