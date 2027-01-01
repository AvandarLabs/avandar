/** Conversion of saved charts, maps, embedded content, and typed tables. */
import { prop } from "@avandar/utils";
import { assert, describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import {
  AVA_BAR,
  BINDINGS,
  SQL,
  UI_BAR,
  makeChart,
} from "../../__tests__/makeAvaPageConfigs";
import { convertGadgetBlock } from "../convertGadgetBlock";
import type { GenericBlock } from "../../upgradeStoredConfig/upgradeStoredConfig";

function _convert(block: GenericBlock): ReturnType<typeof convertGadgetBlock> {
  return convertGadgetBlock({
    block,
    getId: () => {
      return block.props.id;
    },
  });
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
        columns: {
          keyedBy: "columnId",
          vizConfig: AVA_BAR,
          registry: BINDINGS,
        },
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
    {
      label: "structured",
      expressionKey: "structured:private_literal",
      sqlExpressionKey: "sql:private_literal",
    },
    {
      label: "SQL identity",
      expressionKey: "sql:private_literal",
      sqlExpressionKey: "sql:private_literal",
    },
    { label: "opaque" },
  ])(
    "clears $label bindings from a stale registry and reports the affected chart",
    (identity) => {
      const oldSql = "SELECT 'private_literal' AS old_alias";
      const registry = {
        ...BINDINGS,
        sqlKey: oldSql,
        columns: [
          {
            id: "month-id",
            name: "old_alias",
            dataType: "varchar",
            ...identity,
          },
        ],
      };
      const rawSql = 'SELECT "month" AS "new_alias" FROM source';
      const { block, changes } = convertGadgetBlock({
        block: makeChart({ rawSql, columnBindings: registry }),
        getId: () => {
          return "assigned-chart";
        },
      });
      assert(block);
      const serialized = JSON.stringify(
        DataPageDocument.toJson({
          ...DataPageDocument.makeEmpty(),
          blocks: [block],
        }),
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
            registry: {
              version: 1,
              scopeKey: "chart",
              sqlKey: "",
              columns: [],
            },
          },
        },
      });
      expect(changes).toEqual([
        {
          blockId: "assigned-chart",
          kind: "chart_bindings_cleared",
          detail: expect.stringContaining("bindings"),
        },
      ]);
      expect(JSON.stringify(changes)).not.toContain("old_alias");
      expect(JSON.stringify(changes)).not.toContain("private_literal");
      expect(registry.sqlKey).toBe(oldSql);
    },
  );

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
      DataPageDocument.toJson({
        ...DataPageDocument.makeEmpty(),
        blocks: [block],
      }),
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
    const { changes } = _convert(
      makeChart({
        columnBindings: { ...BINDINGS, sqlKey: "old", columns: [] },
      }),
    );
    expect(changes).toEqual([]);
  });

  it("moves a current legacy registry to the chart reader’s key", () => {
    const rawSql = `  ${SQL}; -- Chart annotation\n`;
    const registry = { ...BINDINGS, metadata: { label: "saved chart" } };
    const { block, changes } = _convert(
      makeChart({ rawSql, columnBindings: registry }),
    );

    expect(block?.settings).toMatchObject({
      query: { sql: rawSql },
      columns: {
        keyedBy: "columnId",
        vizConfig: AVA_BAR,
        registry: { ...registry, sqlKey: rawSql.trim() },
      },
    });
    expect(changes).toEqual([]);
  });

  it("keeps an unfinished chart as an empty spot", () => {
    const { block, changes } = _convert(
      makeChart({
        prompt: "",
        rawSql: "",
        columnBindings: { ...BINDINGS, sqlKey: "", columns: [] },
      }),
    );

    assert(block);
    expect(GadgetDescriptors.openBlock(block)?.isReady).toBe(false);
    expect(block.name).toBeUndefined();
    expect(changes).toEqual([]);
  });

  it.each([AVA_BAR, { vizType: "unreadable" }])(
    "keeps a chart with SQL and an empty question as an empty spot",
    (vizConfig) => {
      const { block, changes } = _convert(
        makeChart({ id: "unnamed", prompt: "", rawSql: SQL, vizConfig }),
      );

      assert(block);
      expect(block.id).toBe("unnamed");
      expect(GadgetDescriptors.openBlock(block)?.isReady).toBe(false);
      expect(block.settings).toMatchObject({
        query: { sql: "" },
        columns: { registry: { columns: [] } },
      });
      expect(block.name).toBeUndefined();
      expect(changes).toEqual([
        {
          blockId: "unnamed",
          kind: "chart_query_removed",
          detail: expect.stringContaining("no question"),
        },
      ]);
    },
  );

  it("does not report a blank question that already showed results", () => {
    const { block, changes } = _convert(makeChart({ prompt: "  " }));

    assert(block);
    expect(GadgetDescriptors.openBlock(block)?.isReady).toBe(true);
    expect(block.settings).toMatchObject({ query: { sql: SQL } });
    expect(changes).toEqual([]);
  });
});
