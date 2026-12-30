import { describe, expect, it } from "vitest";
import {
  DASHBOARD_BLOCK_KINDS,
  DashboardBlockFields,
} from "$/agent/dashboardBlocks/DashboardBlockFields.ts";
import {
  parseChatTitle,
  parsePosition,
} from "$/agent/dashboardBlocks/dashboardEditFieldHelpers.ts";
import type { ChatDashboardPosition } from "$/types/chat.types.ts";

const M = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const MAP = { kind: "Map", mapId: M } as const;

describe("parseDashboardBlockFields", () => {
  it("reads a chart, trimming and unfencing its SQL", () => {
    expect(
      DashboardBlockFields.parseDashboardBlockFields({
        kind: "DataViz",
        prompt: " Deaths ",
        sql: "```sql\nSELECT 1\n```",
        vizType: "line",
      }),
    ).toEqual({
      kind: "valid",
      block: {
        kind: "DataViz",
        prompt: "Deaths",
        sql: "SELECT 1",
        vizType: "line",
      },
    });
  });

  it("reads a chart with no kind when it has prompt and sql", () => {
    const parsed = DashboardBlockFields.parseDashboardBlockFields({
      prompt: "Deaths",
      sql: "SELECT 1",
      vizType: "bar",
    });

    expect(parsed.kind === "valid" && parsed.block.kind).toBe("DataViz");
  });

  it.each([
    [{ kind: "Chart" }, /kind must be one of/],
    [{ kind: "DataViz", prompt: "x", sql: "SELECT 1" }, /vizType/],
    [{ kind: "DataViz", prompt: "x", vizType: "bar" }, /prompt and sql/],
    [{ kind: "HeadingBlock", text: "  " }, /HeadingBlock needs text/],
    [{ kind: "CalloutBlock", title: "x" }, /title and body/],
    [{ kind: "ListBlock", items: ["", " "] }, /at least one item/],
    ["not an object", /must be an object/],
  ])("explains why %j is invalid", (raw, reason) => {
    const parsed = DashboardBlockFields.parseDashboardBlockFields(raw);

    expect(parsed.kind).toBe("invalid");
    expect(parsed.kind === "invalid" && parsed.reason).toMatch(reason);
  });

  it("keeps only allowed optional values", () => {
    expect(
      DashboardBlockFields.parseDashboardBlockFields({
        kind: "HeadingBlock",
        text: "Deaths",
        level: 7,
        align: "center",
      }),
    ).toEqual({
      kind: "valid",
      block: { kind: "HeadingBlock", text: "Deaths", align: "center" },
    });
    expect(
      DashboardBlockFields.parseDashboardBlockFields({
        kind: "CalloutBlock",
        title: "Note",
        body: "Partial",
        tone: "warning",
      }),
    ).toEqual({
      kind: "valid",
      block: {
        kind: "CalloutBlock",
        title: "Note",
        body: "Partial",
        tone: "warning",
      },
    });
  });

  it.each([[null], [7]])(
    "reads a chart whose kind is %j as a DataViz",
    (kind) => {
      expect(
        DashboardBlockFields.parseDashboardBlockFields({
          kind,
          prompt: "Deaths",
          sql: "SELECT 1",
          vizType: "bar",
        }),
      ).toEqual({
        kind: "valid",
        block: {
          kind: "DataViz",
          prompt: "Deaths",
          sql: "SELECT 1",
          vizType: "bar",
        },
      });
    },
  );

  it("rejects a non-string kind when there is no prompt and sql", () => {
    const parsed = DashboardBlockFields.parseDashboardBlockFields({
      kind: null,
      text: "a",
    });

    expect(parsed.kind === "invalid" && parsed.reason).toMatch(
      /kind must be one of/,
    );
  });

  it("keeps only a valid UUID mapId for Map blocks and ignores extra fields", () => {
    expect(
      DashboardBlockFields.parseDashboardBlockFields({
        ...MAP,
        name: "Fake",
        sql: "SELECT 1",
      }),
    ).toEqual({ kind: "valid", block: MAP });
    expect(
      DashboardBlockFields.parseDashboardBlockFields({
        kind: "Map",
        mapId: "not-an-id",
      }).kind,
    ).toBe("invalid");
    expect(
      DashboardBlockFields.parseDashboardBlockFields({ kind: "Map" }).kind,
    ).toBe("invalid");
    expect(
      DashboardBlockFields.parseDashboardBlockFields({
        kind: "Map",
        mapId: null,
      }).kind,
    ).toBe("invalid");
  });

  it.each([
    [
      { kind: "ParagraphBlock", text: "a" },
      { kind: "ParagraphBlock", text: "a" },
    ],
    [
      { kind: "QuoteBlock", quote: "a", cite: "b" },
      { kind: "QuoteBlock", quote: "a", cite: "b" },
    ],
    [{ kind: "DividerBlock" }, { kind: "DividerBlock" }],
    [
      { kind: "ListBlock", items: ["a", " b "], listType: "ordered" },
      { kind: "ListBlock", items: ["a", "b"], listType: "ordered" },
    ],
    [
      { kind: "CodeBlock", code: "x", language: "sql" },
      { kind: "CodeBlock", code: "x", language: "sql" },
    ],
    [
      { kind: "TableBlock", data: "a,b", delimiter: "comma", hasHeader: false },
      { kind: "TableBlock", data: "a,b", delimiter: "comma", hasHeader: false },
    ],
    [
      { kind: "Card", title: "a" },
      { kind: "Card", title: "a" },
    ],
  ])("keeps the fields of each block kind: %j", (raw, block) => {
    expect(DashboardBlockFields.parseDashboardBlockFields(raw)).toEqual({
      kind: "valid",
      block,
    });
  });
});

describe("mapDashboardBlockText", () => {
  it("maps SQL with one function and shown text with the other", () => {
    const mapped = DashboardBlockFields.mapDashboardBlockText({
      block: {
        kind: "DataViz",
        prompt: "<value 1>",
        sql: "'<value 1>'",
        vizType: "bar",
      },
      mapSql: (sql) => {
        return sql.replace("<value 1>", "Kings");
      },
      mapText: (text) => {
        return text.replace("<value 1>", "Kings County");
      },
    });

    expect(mapped).toEqual({
      kind: "DataViz",
      prompt: "Kings County",
      sql: "'Kings'",
      vizType: "bar",
    });
  });

  it("maps every item of a list", () => {
    expect(
      DashboardBlockFields.mapDashboardBlockText({
        block: { kind: "ListBlock", items: ["a", "b"] },
        mapSql: (sql) => {
          return sql;
        },
        mapText: (text) => {
          return text.toUpperCase();
        },
      }),
    ).toEqual({ kind: "ListBlock", items: ["A", "B"] });
  });

  it("passes Map blocks through untouched without calling either mapper", () => {
    const mapText = (text: string) => {
      throw new Error(`unexpected mapText(${text})`);
    };
    const mapSql = (sql: string) => {
      throw new Error(`unexpected mapSql(${sql})`);
    };

    expect(
      DashboardBlockFields.mapDashboardBlockText({
        block: MAP,
        mapText,
        mapSql,
      }),
    ).toEqual(MAP);
  });

  it("preserves placement metadata through text mapping", () => {
    expect(
      DashboardBlockFields.mapDashboardBlockText({
        block: {
          kind: "HeadingBlock",
          text: "<value 1>",
          position: { after: "b2" },
        },
        mapSql: (sql) => {
          return sql;
        },
        mapText: (text) => {
          return text.replace("<value 1>", "Summary");
        },
      }),
    ).toEqual({
      kind: "HeadingBlock",
      text: "Summary",
      position: { after: "b2" },
    });
  });
});

describe("isMapDashboardBlockInput", () => {
  it("treats trimmed case-insensitive Map kinds as Map inputs", () => {
    expect(
      DashboardBlockFields.getDashboardBlockKindFromRaw({ kind: " Map " }),
    ).toBe("Map");
    expect(DashboardBlockFields.isMapDashboardBlockInput({ kind: "Map" })).toBe(
      true,
    );
    expect(
      DashboardBlockFields.isMapDashboardBlockInput({ kind: " Map " }),
    ).toBe(true);
    expect(
      DashboardBlockFields.isMapDashboardBlockInput({ kind: "\tmap\n" }),
    ).toBe(true);
    expect(
      DashboardBlockFields.isMapDashboardBlockInput({ kind: "DataViz" }),
    ).toBe(false);
    expect(DashboardBlockFields.isMapDashboardBlockInput({ kind: null })).toBe(
      false,
    );
    expect(DashboardBlockFields.isMapDashboardBlockInput(null)).toBe(false);
    expect(DashboardBlockFields.isMapDashboardBlockInput(["Map"])).toBe(false);
  });
});

describe("parseChatTitle", () => {
  it("trims a chat title", () => {
    expect(parseChatTitle("  Applications  ")).toBe("Applications");
  });

  it("accepts exactly 200 characters including multi-byte code points", () => {
    expect(parseChatTitle("a".repeat(200))).toHaveLength(200);
    expect(parseChatTitle("😀".repeat(200))).toBe("😀".repeat(200));
  });

  it.each([
    "",
    " ",
    42,
    null,
    undefined,
    "x".repeat(201),
    "😀".repeat(201),
    "A\nB",
    "A\rB",
    "A\tB",
    "A\u0000B",
    "<b>X</b>",
    "<script>alert(1)</script>",
    "<value 1>",
  ])("rejects invalid title %j", (value) => {
    expect(parseChatTitle(value)).toBeUndefined();
  });
});

describe("parsePosition", () => {
  it.each<[unknown, ChatDashboardPosition]>([
    ["top", "top"],
    ["bottom", "bottom"],
    [{ before: "b1" }, { before: "b1" }],
    [{ after: "b42" }, { after: "b42" }],
  ])("accepts valid position %j", (input, expected) => {
    expect(parsePosition(input)).toEqual(expected);
  });

  it.each([
    null,
    undefined,
    {},
    [],
    "left",
    "top ",
    { before: "" },
    { before: "b0" },
    { before: "b01" },
    { before: "b99999999999999999999" },
    { after: 4 },
    { before: "b1", after: "b2" },
    { after: "b1", x: 1 },
  ])("rejects invalid position %j", (position) => {
    expect(parsePosition(position)).toBeUndefined();
    if (position !== undefined) {
      expect(
        DashboardBlockFields.parseDashboardBlockFields({
          kind: "DividerBlock",
          position,
        }).kind,
      ).toBe("invalid");
    }
  });

  it("accepts each valid position and omission across all block kinds", () => {
    const validByKind: Record<
      (typeof DASHBOARD_BLOCK_KINDS)[number],
      Record<string, unknown>
    > = {
      DataViz: {
        kind: "DataViz",
        prompt: "Total",
        sql: "SELECT 1",
        vizType: "table",
      },
      HeadingBlock: { kind: "HeadingBlock", text: "Overview" },
      ParagraphBlock: { kind: "ParagraphBlock", text: "Notes" },
      QuoteBlock: { kind: "QuoteBlock", quote: "Quoted" },
      DividerBlock: { kind: "DividerBlock" },
      CalloutBlock: { kind: "CalloutBlock", title: "Tip", body: "Detail" },
      ListBlock: { kind: "ListBlock", items: ["One"] },
      CodeBlock: { kind: "CodeBlock", code: "SELECT 1" },
      TableBlock: { kind: "TableBlock", data: "a,b" },
      Card: { kind: "Card", title: "Summary" },
      Map: MAP,
    };
    const positions: Array<ChatDashboardPosition | undefined> = [
      undefined,
      "top",
      "bottom",
      { before: "b1" },
      { after: "b3" },
    ];

    DASHBOARD_BLOCK_KINDS.forEach((kind) => {
      positions.forEach((position) => {
        const raw =
          position === undefined
            ? validByKind[kind]
            : { ...validByKind[kind], position };
        const parsed = DashboardBlockFields.parseDashboardBlockFields(raw);
        expect(parsed.kind).toBe("valid");
        if (parsed.kind === "valid") {
          expect(parsed.block.position).toEqual(position);
        }
      });
    });
  });
});
