/** Conversion of saved charts, maps, embedded content, and typed tables. */
import { prop } from "@avandar/utils";
import { assert, describe, expect, it } from "vitest";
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

  it("keeps an unfinished chart as an empty spot", () => {
    const { block, changes } = _convert(makeChart({ prompt: "", rawSql: "" }));

    assert(block);
    expect(GadgetDescriptors.openBlock(block)?.isReady).toBe(false);
    expect(block.name).toBeUndefined();
    expect(changes).toEqual([]);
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
