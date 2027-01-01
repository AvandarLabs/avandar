/** Converts saved Puck text, pictures, and layouts. */
import { makeArrayWithLength, prop } from "@avandar/utils";
import { assert, describe, expect, it } from "vitest";
import {
  makeCard,
  makeChart,
  makeColumns,
  makeGrid,
  makeParagraph,
  makeSidebarLayout,
} from "../../__tests__/makeAvaPageConfigs";
import { convertBlocks } from "../convertBlocks";
import type { GenericBlock } from "../../upgradeStoredConfig/upgradeStoredConfig";

function _paragraph(id: string): ReturnType<typeof makeParagraph> {
  return makeParagraph({ id });
}

function _convert(
  content: readonly GenericBlock[],
): ReturnType<typeof convertBlocks> {
  return convertBlocks({
    content,
    context: { isInsideColumn: false, ids: new Set() },
  });
}

describe("convertBlocks", () => {
  it.each([
    { numColumns: 3, leftSpan: 1, rightSpan: 1, widths: [400, 400, 400] },
    { numColumns: 7, leftSpan: 3, rightSpan: 3, widths: [515, 171, 514] },
  ])("gives the visible columns widths of $widths", ({ widths, ...spans }) => {
    const [row] = _convert([
      makeColumns({
        id: "r",
        col1: [_paragraph("a")],
        col2: [_paragraph("b")],
        col3: [_paragraph("c")],
        ...spans,
      }),
    ]).blocks;

    assert(row?.type === "row");
    expect(row.columns.map(prop("width"))).toEqual(widths);
  });

  it.each([
    {
      label: "missing",
      numColumns: 3,
      leftSpan: undefined,
      rightSpan: undefined,
      widths: [400, 400, 400],
    },
    {
      label: "invalid",
      numColumns: 8,
      leftSpan: "bad span",
      rightSpan: 1,
      widths: [900, 150, 150],
    },
    {
      label: "uncoercible",
      numColumns: 8,
      leftSpan: { valueOf: null, toString: null },
      rightSpan: 1,
      widths: [900, 150, 150],
    },
    {
      label: "numeric text",
      numColumns: 4,
      leftSpan: "2",
      rightSpan: 1,
      widths: [600, 300, 300],
    },
  ])(
    "uses the visible column widths for $label spans",
    ({ numColumns, leftSpan, rightSpan, widths }) => {
      const columns = makeColumns();
      const [row] = _convert([
        {
          ...columns,
          props: { ...columns.props, numColumns, leftSpan, rightSpan },
        },
      ]).blocks;

      assert(row?.type === "row");
      expect(row.columns.map(prop("width"))).toEqual(widths);
    },
  );

  it("clamps an oversized span to the remaining columns", () => {
    const { blocks, changes } = _convert([
      makeColumns({
        numColumns: 5,
        leftSpan: 3,
        rightSpan: 99,
        col1: [_paragraph("a")],
        col2: [_paragraph("hidden")],
      }),
    ]);

    expect(blocks).toMatchObject([{ id: "a" }]);
    expect(changes).toContainEqual({
      blockId: "hidden",
      kind: "block_hidden",
      detail: expect.stringContaining("column 2"),
    });
  });

  it("keeps all twelve columns of a grid row", () => {
    const cells = Object.fromEntries(
      makeArrayWithLength(12).map((index) => {
        return [`r1c${index + 1}`, [_paragraph(`cell-${index + 1}`)]];
      }),
    );
    const [row] = _convert([
      makeGrid({ id: "g", numRows: 1, numColumns: 12, ...cells }),
    ]).blocks;

    assert(row?.type === "row");
    expect(row.columns.map(prop("width"))).toEqual(
      makeArrayWithLength(12).map(() => {
        return 100;
      }),
    );
    expect(row.columns.at(-1)).toMatchObject({
      id: "g--c12",
      blocks: [{ id: "cell-12" }],
    });
  });

  it("keeps an empty column as space", () => {
    const [row] = _convert([
      makeColumns({ id: "r", col1: [_paragraph("a")], col2: [] }),
    ]).blocks;

    assert(row?.type === "row");
    expect(row.columns[1]).toEqual({
      id: "r--c2",
      width: 600,
      blocks: [{ type: "paragraph", id: expect.any(String), content: [] }],
    });
  });

  it("unwraps a row with one column", () => {
    const { blocks, changes } = _convert([
      makeColumns({
        id: "one",
        numColumns: 1,
        gap: "lg",
        collapseAt: "lg",
        col1: [_paragraph("a"), _paragraph("b")],
        col2: [],
      }),
    ]);

    expect(blocks).toMatchObject([{ id: "a" }, { id: "b" }]);
    expect(changes).toEqual([]);
  });

  it("reports the gap and window breakpoint of a retained Columns layout", () => {
    const { changes } = _convert([
      makeColumns({ id: "columns", gap: "sm", collapseAt: "lg" }),
    ]);

    expect(changes).toEqual([
      {
        blockId: "columns",
        kind: "spacing_changed",
        detail: expect.stringMatching(/small gap.*large window breakpoint/),
      },
    ]);
  });

  it("reports the old grid gap and that the converted rows can stack", () => {
    const { changes } = _convert([makeGrid({ id: "grid", gap: "xs" })]);

    expect(changes).toEqual([
      {
        blockId: "grid",
        kind: "spacing_changed",
        detail: expect.stringMatching(/extra small gap.*stack on narrow pages/),
      },
    ]);
  });

  it("reports the lost gap between rows of an unwrapped one-column grid", () => {
    const { blocks, changes } = _convert([
      makeGrid({
        id: "grid",
        numRows: 2,
        numColumns: 1,
        gap: "lg",
        r1c1: [_paragraph("first")],
        r1c2: [],
        r2c1: [_paragraph("second")],
        r2c2: [],
      }),
    ]);

    expect(blocks).toMatchObject([{ id: "first" }, { id: "second" }]);
    expect(changes).toEqual([
      {
        blockId: "grid",
        kind: "spacing_changed",
        detail: expect.stringContaining("large gap between rows"),
      },
    ]);
    expect(changes[0]?.detail).not.toMatch(/stack|collapse/);
  });

  it("omits a spacing notice for an unwrapped one-cell grid", () => {
    const { changes } = _convert([
      makeGrid({
        numRows: 1,
        numColumns: 1,
        r1c2: [],
        r2c1: [],
        r2c2: [],
        gap: "lg",
      }),
    ]);

    expect(changes).toEqual([]);
  });

  it("reports blocks in slots the page never showed", () => {
    const chart = makeChart({ id: "hidden-chart" });
    const { blocks, changes } = _convert([
      makeColumns({
        id: "r",
        numColumns: 2,
        col1: [_paragraph("a")],
        col2: [_paragraph("b")],
        col5: [chart],
      }),
    ]);

    expect(JSON.stringify(blocks)).not.toContain(chart.props.id);
    expect(changes).toContainEqual({
      blockId: chart.props.id,
      kind: "block_hidden",
      detail: expect.stringContaining("column 5"),
    });
  });

  it("reports a chart inside a box in a hidden grid cell", () => {
    const chart = makeChart({ id: "hidden-chart" });
    const { blocks, changes } = _convert([
      makeGrid({
        numRows: 1,
        numColumns: 2,
        r2c1: [makeCard({ content: [chart] })],
      }),
    ]);

    expect(JSON.stringify(blocks)).not.toContain(chart.props.id);
    expect(changes).toContainEqual({
      blockId: chart.props.id,
      kind: "block_hidden",
      detail: expect.stringContaining("row 2"),
    });
  });

  it("stacks a row inside a column through a card", () => {
    const inner = makeGrid({
      id: "g",
      numRows: 1,
      numColumns: 2,
      r1c1: [_paragraph("x")],
      r1c2: [_paragraph("y")],
    });
    const { blocks, changes } = _convert([
      makeColumns({
        id: "r",
        col1: [makeCard({ id: "c", content: [inner] })],
        col2: [_paragraph("b")],
      }),
    ]);

    expect(blocks).toMatchObject([
      {
        type: "row",
        columns: [
          {
            blocks: [{ type: "container", blocks: [{ id: "x" }, { id: "y" }] }],
          },
          { blocks: [{ id: "b" }] },
        ],
      },
    ]);
    expect(changes).toContainEqual({
      blockId: "g",
      kind: "rows_stacked",
      detail: expect.any(String),
    });
  });

  it("gives later grid rows ids derived from the first row", () => {
    const { blocks } = _convert([makeGrid({ id: "g" })]);

    expect(blocks).toMatchObject([
      { type: "row", id: "g", columns: [{ id: "g--c1" }, { id: "g--c2" }] },
      {
        type: "row",
        id: "g--r2",
        columns: [{ id: "g--r2--c1" }, { id: "g--r2--c2" }],
      },
    ]);
  });

  it("reports that a start sidebar moves ahead of the main content on phones", () => {
    const { blocks, changes } = _convert([
      makeSidebarLayout({ id: "s", sidebarPosition: "left" }),
    ]);

    expect(blocks).toMatchObject([
      {
        type: "row",
        columns: [
          { width: 400, blocks: [{ id: "sidebar-aside" }] },
          { width: 800, blocks: [{ id: "sidebar-main" }] },
        ],
      },
    ]);
    expect(changes).toContainEqual({
      blockId: "s",
      kind: "phone_order",
      detail: expect.any(String),
    });
  });

  it("keeps the main content first and reports an end sidebar's old spacing", () => {
    const { blocks, changes } = _convert([
      makeSidebarLayout({
        id: "s",
        sidebarPosition: "right",
        gap: "lg",
        collapseAt: "lg",
      }),
    ]);

    expect(blocks).toMatchObject([
      {
        type: "row",
        columns: [
          { width: 800, blocks: [{ id: "sidebar-main" }] },
          { width: 400, blocks: [{ id: "sidebar-aside" }] },
        ],
      },
    ]);
    expect(changes).toEqual([
      {
        blockId: "s",
        kind: "spacing_changed",
        detail: expect.stringMatching(/large gap.*large window breakpoint/),
      },
    ]);
  });

  it("reports the new phone order of a start sidebar stacked inside a column", () => {
    const { blocks, changes } = _convert([
      makeColumns({
        col1: [makeSidebarLayout({ id: "s", sidebarPosition: "left" })],
      }),
    ]);

    expect(blocks).toMatchObject([
      {
        type: "row",
        columns: [
          { blocks: [{ id: "sidebar-aside" }, { id: "sidebar-main" }] },
          { blocks: [{ id: "column-second" }] },
        ],
      },
    ]);
    expect(
      changes.filter(({ blockId }) => {
        return blockId === "s";
      }),
    ).toEqual([
      { blockId: "s", kind: "rows_stacked", detail: expect.any(String) },
      { blockId: "s", kind: "phone_order", detail: expect.any(String) },
    ]);
  });
});
