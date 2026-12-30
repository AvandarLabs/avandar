import { describe, expect, it } from "vitest";
import { DataPageBlockFields } from "$/agent/dataPageBlocks/DataPageBlockFields.ts";

const M = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const MAP = { kind: "Map", mapId: M } as const;

describe("parseDataPageBlockFields", () => {
  it("reads a chart, trimming and unfencing its SQL", () => {
    expect(
      DataPageBlockFields.parseDataPageBlockFields({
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
    const parsed = DataPageBlockFields.parseDataPageBlockFields({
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
    const parsed = DataPageBlockFields.parseDataPageBlockFields(raw);

    expect(parsed.kind).toBe("invalid");
    expect(parsed.kind === "invalid" && parsed.reason).toMatch(reason);
  });

  it("keeps only allowed optional values", () => {
    expect(
      DataPageBlockFields.parseDataPageBlockFields({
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
      DataPageBlockFields.parseDataPageBlockFields({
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
        DataPageBlockFields.parseDataPageBlockFields({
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
    const parsed = DataPageBlockFields.parseDataPageBlockFields({
      kind: null,
      text: "a",
    });

    expect(parsed.kind === "invalid" && parsed.reason).toMatch(
      /kind must be one of/,
    );
  });

  it("keeps only a valid UUID mapId for Map blocks and ignores extra fields", () => {
    expect(
      DataPageBlockFields.parseDataPageBlockFields({
        ...MAP,
        name: "Fake",
        sql: "SELECT 1",
      }),
    ).toEqual({ kind: "valid", block: MAP });
    expect(
      DataPageBlockFields.parseDataPageBlockFields({
        kind: "Map",
        mapId: "not-an-id",
      }).kind,
    ).toBe("invalid");
    expect(
      DataPageBlockFields.parseDataPageBlockFields({ kind: "Map" }).kind,
    ).toBe("invalid");
    expect(
      DataPageBlockFields.parseDataPageBlockFields({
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
    expect(DataPageBlockFields.parseDataPageBlockFields(raw)).toEqual({
      kind: "valid",
      block,
    });
  });
});

describe("mapDataPageBlockText", () => {
  it("maps SQL with one function and shown text with the other", () => {
    const mapped = DataPageBlockFields.mapDataPageBlockText({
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
      DataPageBlockFields.mapDataPageBlockText({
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
      DataPageBlockFields.mapDataPageBlockText({
        block: MAP,
        mapText,
        mapSql,
      }),
    ).toEqual(MAP);
  });
});

describe("isMapDataPageBlockInput", () => {
  it("treats trimmed case-insensitive Map kinds as Map inputs", () => {
    expect(
      DataPageBlockFields.getDataPageBlockKindFromRaw({ kind: " Map " }),
    ).toBe("Map");
    expect(DataPageBlockFields.isMapDataPageBlockInput({ kind: "Map" })).toBe(
      true,
    );
    expect(
      DataPageBlockFields.isMapDataPageBlockInput({ kind: " Map " }),
    ).toBe(true);
    expect(
      DataPageBlockFields.isMapDataPageBlockInput({ kind: "\tmap\n" }),
    ).toBe(true);
    expect(
      DataPageBlockFields.isMapDataPageBlockInput({ kind: "DataViz" }),
    ).toBe(false);
    expect(DataPageBlockFields.isMapDataPageBlockInput({ kind: null })).toBe(
      false,
    );
    expect(DataPageBlockFields.isMapDataPageBlockInput(null)).toBe(false);
    expect(DataPageBlockFields.isMapDataPageBlockInput(["Map"])).toBe(false);
  });
});
