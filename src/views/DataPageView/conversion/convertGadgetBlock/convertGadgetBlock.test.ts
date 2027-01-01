/** Conversion of saved charts, maps, embedded content, and typed tables. */
import { prop } from "@avandar/utils";
import { assert, describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import {
  AVA_BAR,
  BINDINGS,
  MAP,
  SQL,
  UI_BAR,
  makeChart,
  makeEmbed,
  makeMap,
  makeTable,
} from "../fixtures/makeAvaPageConfigs";
import { convertGadgetBlock } from "./convertGadgetBlock";
import type { GenericBlock } from "../upgradeStoredConfig/upgradeStoredConfig";

function _convert(block: GenericBlock): ReturnType<typeof convertGadgetBlock> {
  return convertGadgetBlock({ block, getId: () => block.props.id });
}

describe("convertGadgetBlock", () => {
  it("keeps a chart's query and settings and stores its question without showing it", () => {
    const { block, changes } = _convert(
      makeChart({ id: "t1", columnBindings: BINDINGS }),
    );

    expect(block).toEqual({
      type: "gadget",
      id: "t1",
      kind: "chart",
      name: "Cases by month",
      hideName: true,
      height: 420,
      settings: {
        query: { sql: SQL, question: "Cases by month" },
        columns: { keyedBy: "columnId", vizConfig: AVA_BAR, registry: BINDINGS },
      },
    });
    expect(changes).toEqual([]);
  });

  it("preserves chart settings keyed by column name", () => {
    const { block, changes } = _convert(makeChart({ version: 0 }));

    expect(block?.settings).toMatchObject({
      columns: { keyedBy: "columnName", vizConfig: UI_BAR },
    });
    expect(changes).toEqual([]);
  });

  it("only stores the current chart query and question", () => {
    const { block } = _convert(
      makeChart({
        generations: [
          {
            prompt: "How many cases does Ana have?",
            rawSql: "SELECT earlier_name FROM x",
          },
        ],
      }),
    );

    const text = JSON.stringify(block);
    expect(text).not.toContain("How many cases does Ana have?");
    expect(text).not.toContain("earlier_name");
    expect(block?.settings).toMatchObject({
      query: { sql: SQL, question: "Cases by month" },
    });
  });

  it.each([
    { label: "structured", expressionKey: "structured:private_literal", sqlExpressionKey: "sql:private_literal" },
    { label: "SQL identity", expressionKey: "sql:private_literal", sqlExpressionKey: "sql:private_literal" },
    { label: "opaque" },
  ])("clears $label bindings from a stale registry and reports the affected chart", (identity) => {
    const oldSql = "SELECT 'private_literal' AS old_alias";
    const registry = {
      ...BINDINGS,
      sqlKey: oldSql,
      columns: [{ id: "month-id", name: "old_alias", dataType: "varchar", ...identity }],
    };
    const rawSql = 'SELECT "month" AS "new_alias" FROM source';
    const { block, changes } = convertGadgetBlock({
      block: makeChart({ rawSql, columnBindings: registry }),
      getId: () => "assigned-chart",
    });
    assert(block);
    const serialized = JSON.stringify(
      DataPageDocument.toJson({ ...DataPageDocument.makeEmpty(), blocks: [block] }),
    );

    expect(serialized).not.toContain("private_literal");
    expect(serialized).not.toContain("old_alias");
    expect(block).toMatchObject({
      id: "assigned-chart",
      settings: {
        query: { sql: rawSql },
        columns: {
          keyedBy: "columnId",
          vizConfig: AVA_BAR,
          registry: { version: 1, scopeKey: "chart", sqlKey: "", columns: [] },
        },
      },
    });
    expect(changes).toEqual([{
      blockId: "assigned-chart",
      kind: "chart_bindings_cleared",
      detail: expect.stringContaining("bindings"),
    }]);
    expect(JSON.stringify(changes)).not.toContain("old_alias");
    expect(JSON.stringify(changes)).not.toContain("private_literal");
    expect(registry.sqlKey).toBe(oldSql);
  });

  it("omits opaque metadata from a stale registry in the stored page", () => {
    const registry = {
      ...BINDINGS,
      sqlKey: "SELECT 1",
      legacySqlMetadata: {
        oldAlias: "stale_registry_alias",
        literal: "stale_registry_literal",
      },
    };
    const { block } = _convert(makeChart({ columnBindings: registry }));
    assert(block);
    const serialized = JSON.stringify(
      DataPageDocument.toJson({ ...DataPageDocument.makeEmpty(), blocks: [block] }),
    );

    expect(serialized).not.toContain("stale_registry_alias");
    expect(serialized).not.toContain("stale_registry_literal");
  });

  it.each(["", "   ", "-- Chart annotation\n", " ; ; "])(
    "clears bindings for SQL %j that normalizes to an empty saved key",
    (rawSql) => {
      const registry = {
        ...BINDINGS,
        sqlKey: "",
        columns: [
          {
            id: "month-id",
            name: "old_alias",
            dataType: "varchar",
            expressionKey: "private_literal",
          },
        ],
      };
      const { block, changes } = _convert(
        makeChart({ rawSql, columnBindings: registry }),
      );

      expect(block?.settings).toMatchObject({
        query: { sql: rawSql },
        columns: {
          keyedBy: "columnId",
          vizConfig: AVA_BAR,
          registry: { sqlKey: "", columns: [] },
        },
      });
      expect(JSON.stringify(block)).not.toContain("old_alias");
      expect(JSON.stringify(block)).not.toContain("private_literal");
      expect(changes.map(prop("kind"))).toEqual(["chart_bindings_cleared"]);
    },
  );

  it("does not report a stale registry with no bindings to clear", () => {
    const { changes } = _convert(makeChart({ columnBindings: { ...BINDINGS, sqlKey: "old", columns: [] } }));
    expect(changes).toEqual([]);
  });

  it("preserves the registry when its key matches the normalized current SQL", () => {
    const rawSql = `  ${SQL}; -- Chart annotation\n`;
    const registry = { ...BINDINGS, metadata: { label: "saved chart" } };
    const { block, changes } = _convert(
      makeChart({ rawSql, columnBindings: registry }),
    );

    expect(block?.settings).toMatchObject({
      query: { sql: rawSql },
      columns: { keyedBy: "columnId", vizConfig: AVA_BAR, registry },
    });
    expect(changes).toEqual([]);
  });

  it("keeps an unfinished chart as an empty spot", () => {
    const { block, changes } = _convert(makeChart({ prompt: "", rawSql: "", columnBindings: { ...BINDINGS, sqlKey: "", columns: [] } }));

    assert(block);
    expect(GadgetDescriptors.openBlock(block)?.isReady).toBe(false);
    expect(block.name).toBeUndefined();
    expect(changes).toEqual([]);
  });

  it("reports that saved SQL will show results for a chart with an empty prompt", () => {
    const { block, changes } = _convert(
      makeChart({ id: "unnamed", prompt: "", rawSql: SQL }),
    );

    assert(block);
    expect(GadgetDescriptors.openBlock(block)?.isReady).toBe(true);
    expect(block.settings).toMatchObject({ query: { sql: SQL } });
    expect(block.name).toBeUndefined();
    expect(changes).toEqual([
      {
        blockId: "unnamed",
        kind: "chart_became_visible",
        detail: expect.stringContaining("empty question"),
      },
    ]);
  });

  it("does not report a blank question that already showed results", () => {
    const { block, changes } = _convert(makeChart({ prompt: "  " }));

    assert(block);
    expect(GadgetDescriptors.openBlock(block)?.isReady).toBe(true);
    expect(changes).toEqual([]);
  });

  it("keeps an ID-keyed chart's saved style while its axis and series await query results", () => {
    const vizConfig = {
      vizType: "bar",
      series: [],
      layout: "stack",
      barGap: "none",
      withLegend: true,
      chartStyle: { yAxis: { label: "Confirmed cases" } },
    };
    const { block, changes } = _convert(makeChart({ vizConfig }));

    expect(block?.settings).toMatchObject({
      columns: { keyedBy: "columnId", vizConfig },
    });
    expect(changes).toEqual([]);
  });

  it.each([
    { vizType: "line", series: [], withLegend: false },
    { vizType: "area", series: [], layout: "split", withLegend: false },
    { vizType: "scatter", series: [] },
    { vizType: "bubble", series: [] },
    { vizType: "radar", series: [], withLegend: true },
    { vizType: "pie", isDonut: true, withLabels: true, labelsType: "value" },
    { vizType: "funnel", nameKey: "month", seriesColors: { March: "#123456" } },
  ])("keeps a saved $vizType before its columns are set", (vizConfig) => {
    const { block, changes } = _convert(
      makeChart({ version: 0, vizType: vizConfig.vizType, vizConfig }),
    );

    expect(block?.settings).toMatchObject({
      columns: { keyedBy: "columnName", vizConfig },
    });
    expect(changes).toEqual([]);
  });

  it.each([
    {
      field: "series mark",
      vizConfig: { ...UI_BAR, series: [{ key: "cases", renderAs: "invalid" }] },
    },
    { field: "layout", vizConfig: { ...UI_BAR, layout: "invalid" } },
    { field: "legend", vizConfig: { ...UI_BAR, withLegend: "false" } },
    {
      field: "axis style",
      vizConfig: { ...UI_BAR, chartStyle: { yAxis: { min: "zero" } } },
    },
    {
      field: "scatter X column",
      vizConfig: { vizType: "scatter", series: [{ key: "cases", xKey: false }] },
    },
  ])("shows a table and reports a malformed $field", ({ vizConfig }) => {
    const { block, changes } = _convert(
      makeChart({ version: 0, vizType: vizConfig.vizType, vizConfig }),
    );

    expect(block?.settings).toMatchObject({
      columns: { keyedBy: "columnName", vizConfig: { vizType: "table" } },
    });
    expect(changes.map(prop("kind"))).toEqual(["chart_settings_unreadable"]);
  });

  it("shows a table and reports unreadable series settings", () => {
    const { block, changes } = _convert(
      makeChart({ version: 0, vizConfig: { vizType: "bar", series: "?" } }),
    );

    expect(block?.settings).toMatchObject({
      query: { sql: SQL },
      columns: { keyedBy: "columnName", vizConfig: { vizType: "table" } },
    });
    expect(changes.map(prop("kind"))).toEqual(["chart_settings_unreadable"]);
  });

  it("keeps a valid column registry when an ID-keyed chart falls back to a table", () => {
    const { block, changes } = _convert(
      makeChart({
        vizConfig: { vizType: "bar", series: [null] },
        columnBindings: BINDINGS,
      }),
    );

    expect(block?.settings).toMatchObject({
      columns: {
        keyedBy: "columnId",
        vizConfig: { vizType: "table" },
        registry: BINDINGS,
      },
    });
    expect(changes.map(prop("kind"))).toEqual(["chart_settings_unreadable"]);
  });

  it("keeps a chart's query usable when the column registry is unreadable", () => {
    const { block, changes } = _convert(
      makeChart({ columnBindings: { ...BINDINGS, columns: [{ id: "gone" }] } }),
    );

    assert(block);
    expect(GadgetDescriptors.openBlock(block)?.isReady).toBe(true);
    expect(block.settings).toMatchObject({
      query: { sql: SQL },
      columns: { vizConfig: { vizType: "table" } },
    });
    expect(changes.map(prop("kind"))).toEqual(["chart_settings_unreadable"]);
  });

  it("keeps plugin chart settings and their column names", () => {
    const vizConfig = {
      vizType: "plugin",
      pluginId: "sample",
      pluginVizId: "chart",
      columnSettings: { category: "month" },
      settings: { label: "Cases" },
    };
    const { block, changes } = _convert(
      makeChart({ version: 0, vizType: "plugin", vizConfig }),
    );

    expect(block?.settings).toMatchObject({
      columns: { keyedBy: "columnName", vizConfig },
    });
    expect(changes).toEqual([]);
  });

  it("keeps a map's saved view, legend, interaction, and height", () => {
    const { block } = _convert(
      makeMap({ id: "m1", heightPx: 640, showLegend: false }),
    );

    expect(block).toMatchObject({
      kind: "map",
      height: 640,
      hideName: true,
      settings: {
        mapId: MAP,
        showLegend: false,
        isInteractive: true,
        view: { type: "saved" },
      },
    });
  });

  it("stores a fractional map height at the nearest whole pixel", () => {
    const { block } = _convert(makeMap({ heightPx: 640.5 }));
    assert(block);
    const document = { ...DataPageDocument.makeEmpty(), blocks: [block] };
    const stored: unknown = JSON.parse(
      JSON.stringify(DataPageDocument.toJson(document)),
    );
    const reopened = DataPageDocument.fromJson(stored, {
      isGadgetReadable: (gadget) => {
        return GadgetDescriptors.openBlock(gadget) !== undefined;
      },
    });

    expect(DataPageDocument.getStorageProblems(document)).toEqual([]);
    assert(reopened.status === "ready");
    expect(DataPageDocument.getGadgetBlocks(reopened.document)).toMatchObject([
      { kind: "map", height: 641, settings: { mapId: MAP } },
    ]);
  });

  it.each([239.8, 1200.2])(
    "uses the legacy default for an out-of-range map height of %s",
    (heightPx) => {
      expect(_convert(makeMap({ heightPx })).block?.height).toBe(480);
    },
  );

  it("keeps a map's bookmarked viewpoint and disabled interaction", () => {
    const view = {
      type: "bookmark",
      bookmarkId: "00000000-0000-4000-8000-000000000003",
    };
    const { block } = _convert({
      type: "Map",
      props: { ...makeMap().props, view, isInteractive: false },
    });

    assert(block);
    expect(GadgetDescriptors.openBlock(block)?.sources.mapIds).toEqual([MAP]);
    expect(block.settings).toMatchObject({ view, isInteractive: false });
  });

  it("keeps the embedded content title for screen readers only", () => {
    const { block } = _convert(
      makeEmbed({
        id: "e1",
        title: "Vaccines by age",
        url: "https://example.org/a",
      }),
    );

    expect(block).toMatchObject({
      kind: "embed",
      name: "Vaccines by age",
      hideName: true,
      height: 480,
      settings: { url: "https://example.org/a" },
    });
  });

  it.each([
    { height: 190, expected: 200 },
    { height: 1201, expected: 1200 },
    { height: 410.8, expected: 411 },
    { height: Number.NaN, expected: 420 },
  ])(
    "stores $expected for an embed's saved height $height",
    ({ height, expected }) => {
      expect(_convert(makeEmbed({ height })).block?.height).toBe(expected);
    },
  );

  it("reports an unsupported embed URL and leaves an unconfigured embed", () => {
    const url = "file:///saved/report";
    const { block, changes } = _convert(makeEmbed({ id: "e1", url }));

    assert(block);
    expect(block.settings).toEqual({ url: "" });
    expect(GadgetDescriptors.openBlock(block)?.isReady).toBe(false);
    expect(changes).toEqual([
      {
        blockId: "e1",
        kind: "web_address",
        detail: expect.stringContaining(url),
      },
    ]);
  });

  it("shows no title above a typed table", () => {
    const { block } = _convert(makeTable({ id: "t1" }));

    expect(block).toEqual({
      type: "gadget",
      id: "t1",
      kind: "static_table",
      hideName: true,
      settings: {
        rows: [["County", "Cases"], ["Kern", "12"]],
        hasHeaderRow: true,
      },
    });
  });

  it("trims rows and cells and leaves out empty cells in a pipe-delimited table", () => {
    const { block } = _convert(
      makeTable({
        data: " Kern || 12 \r\n \n  Marin | 3 ",
        delimiter: "pipe",
        hasHeader: false,
      }),
    );

    expect(block?.settings).toEqual({
      rows: [["Kern", "12"], ["Marin", "3"]],
      hasHeaderRow: false,
    });
  });

  it("omits a table without rows", () => {
    const { block, changes } = _convert(makeTable({ data: " , \n , , " }));

    expect(block).toBeUndefined();
    expect(changes).toEqual([]);
  });
});
