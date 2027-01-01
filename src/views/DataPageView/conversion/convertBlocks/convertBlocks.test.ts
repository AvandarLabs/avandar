/** Conversion of saved Puck text, pictures and layouts to storable page blocks. */
import { makeArrayWithLength, prop } from "@avandar/utils";
import { assert, describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import {
  ALL_BLOCKS,
  makeCallout,
  makeCard,
  makeChart,
  makeCode,
  makeColumns,
  makeEmbed,
  makeFigure,
  makeFilter,
  makeGrid,
  makeHeading,
  makeList,
  makeMap,
  makeParagraph,
  makeQuote,
  makeSection,
  makeSidebarLayout,
  makeTable,
} from "../fixtures/makeAvaPageConfigs";
import { convertBlocks } from "./convertBlocks";
import type { GenericBlock } from "../upgradeStoredConfig/upgradeStoredConfig";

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
      makeArrayWithLength(12).map((index) => [
        `r1c${index + 1}`,
        [_paragraph(`cell-${index + 1}`)],
      ]),
    );
    const [row] = _convert([
      makeGrid({ id: "g", numRows: 1, numColumns: 12, ...cells }),
    ]).blocks;

    assert(row?.type === "row");
    expect(row.columns.map(prop("width"))).toEqual(
      makeArrayWithLength(12).map(() => 100),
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
    expect(changes.filter(({ blockId }) => blockId === "s")).toEqual([
      { blockId: "s", kind: "rows_stacked", detail: expect.any(String) },
      { blockId: "s", kind: "phone_order", detail: expect.any(String) },
    ]);
  });

  it("gives a repeated id a new one and says so", () => {
    const { blocks, changes } = _convert([
      _paragraph("same"),
      _paragraph("same"),
    ]);

    expect(blocks).toMatchObject([{ id: "same" }, { id: "same--2" }]);
    expect(changes).toEqual([
      { blockId: "same--2", previousBlockId: "same", previousBlockType: "ParagraphBlock", kind: "id_changed", detail: expect.any(String) },
    ]);
  });

  it("leaves a later block's saved id available when generating a column id", () => {
    const { blocks, changes } = _convert([
      makeColumns({ id: "r" }),
      _paragraph("r--c1"),
    ]);

    expect(blocks).toMatchObject([
      { type: "row", columns: [{ id: "r--c1--2" }, { id: "r--c2" }] },
      { type: "paragraph", id: "r--c1" },
    ]);
    expect(changes).toContainEqual({
      blockId: "r--c1--2",
      previousBlockId: "r--c1",
      kind: "id_changed",
      detail: expect.any(String),
    });
  });

  it("skips saved ids when repairing a duplicate", () => {
    const { blocks } = _convert([
      _paragraph("same"),
      _paragraph("same"),
      _paragraph("same--2"),
    ]);

    expect(blocks).toMatchObject([
      { id: "same" },
      { id: "same--3" },
      { id: "same--2" },
    ]);
  });

  it("keeps the ids of converted blocks and their columns in the caller's set", () => {
    const ids = new Set(["r--c1"]);
    const { blocks } = convertBlocks({
      content: [makeColumns({ id: "r", col1: [], col2: [_paragraph("b")] })],
      context: { isInsideColumn: false, ids },
    });

    const document = { ...DataPageDocument.makeEmpty(), blocks };
    expect(ids).toEqual(
      new Set(["r--c1", ...DataPageDocument.getIds(document)]),
    );
    expect(document.blocks).toMatchObject([
      { columns: [{ id: "r--c1--2" }, { id: "r--c2" }] },
    ]);
    expect(DataPageDocument.getStorageProblems(document)).toEqual([]);
  });

  it("keeps a heading's displayed text and end alignment", () => {
    const { blocks } = _convert([
      makeHeading({ text: " A  B \r\n\nC ", align: "right", level: 3 }),
    ]);

    expect(blocks).toEqual([
      {
        type: "heading",
        id: "heading",
        level: 3,
        align: "end",
        content: [{ type: "text", text: "A B C" }],
      },
    ]);
  });

  it("keeps the displayed spacing and implicit alignment of a left-aligned paragraph", () => {
    const { blocks } = _convert([
      makeParagraph({ align: "left", text: "\u00a0A\t \nparagraph\u00a0" }),
    ]);

    expect(blocks).toEqual([
      {
        id: "paragraph",
        type: "paragraph",
        content: [{ type: "text", text: "\u00a0A paragraph\u00a0" }],
      },
    ]);
  });

  it("keeps the displayed quote and raw code while omitting blank metadata", () => {
    const { blocks } = _convert([
      makeQuote({ quote: " A\n\t quote ", cite: "  " }),
      makeCode({ code: "one\n  two", language: "\n" }),
    ]);

    expect(blocks).toEqual([
      {
        id: "quote",
        type: "quote",
        content: [{ type: "text", text: "A quote" }],
      },
      { id: "code", type: "code", code: "one\n  two" },
    ]);
  });

  it("preserves ordered items and drops a list without items", () => {
    const { blocks } = _convert([
      makeList({
        items: [{ text: " Collect\n  reports " }, { text: "Compare\ttotals" }],
      }),
      makeList({ id: "empty", items: [] }),
    ]);

    expect(blocks).toEqual([
      {
        id: "list",
        type: "list",
        list: {
          ordered: true,
          items: [
            { content: [{ type: "text", text: "Collect reports" }] },
            { content: [{ type: "text", text: "Compare totals" }] },
          ],
        },
      },
    ]);
  });

  it("keeps an HTTP picture address and its descriptive text", () => {
    const { blocks, changes } = _convert([
      makeFigure({ src: "http://example.org/map.png" }),
    ]);

    expect(blocks).toEqual([
      {
        type: "image",
        id: "figure",
        picture: { url: "http://example.org/map.png" },
        alt: "Map of counties",
        caption: "Reporting counties",
      },
    ]);
    expect(changes).toEqual([]);
  });

  it("keeps a picture with a non-web address as an empty spot", () => {
    const { blocks, changes } = _convert([
      makeFigure({ src: "file:///tmp/map.png" }),
    ]);

    expect(blocks).toMatchObject([{ type: "image", picture: null }]);
    expect(changes).toEqual([
      {
        blockId: "figure",
        kind: "web_address",
        detail: expect.stringContaining("file:///tmp/map.png"),
      },
    ]);
  });

  it("keeps a callout's tone, title and displayed paragraph", () => {
    const { blocks } = _convert([
      makeCallout({ body: " March  totals\nmay\tchange. " }),
    ]);

    expect(blocks).toMatchObject([
      {
        type: "container",
        surface: "info",
        title: "Provisional counts",
        blocks: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "March totals may change." }],
          },
        ],
      },
    ]);
  });

  it("keeps an empty titled card and drops an empty untitled one", () => {
    const { blocks } = _convert([
      makeCard({ id: "titled", content: [] }),
      makeCard({ id: "untitled", title: "  ", content: [makeFilter()] }),
    ]);

    expect(blocks).toEqual([
      {
        type: "container",
        id: "titled",
        surface: "card",
        title: "Case totals",
        blocks: [{ type: "paragraph", id: expect.any(String), content: [] }],
      },
    ]);
  });

  it.each([
    { label: "missing", props: { text: "Saved text", align: "left" } },
    { label: "nonstring", props: { id: 42, text: "Saved text", align: "left" } },
  ])("preserves a paragraph with a $label id inside a card", ({ props }) => {
    const { blocks, changes } = _convert([
      makeCard({ content: [{ type: "ParagraphBlock", props }] }),
    ]);

    expect(blocks).toMatchObject([
      {
        type: "container",
        blocks: [
          {
            id: "block",
            type: "paragraph",
            content: [{ type: "text", text: "Saved text" }],
          },
        ],
      },
    ]);
    expect(changes).toEqual([
      { blockId: "block", previousBlockId: "", previousBlockType: "ParagraphBlock", kind: "id_changed", detail: expect.any(String) },
    ]);
  });

  it("keeps the section surface and reports a padding change", () => {
    const { blocks, changes } = _convert([
      makeSection({ background: "subtle", maxWidth: "full", padding: "lg" }),
    ]);

    expect(blocks).toEqual([
      {
        id: "section",
        type: "container",
        surface: "subtle",
        blocks: [
          {
            id: "section-paragraph",
            type: "paragraph",
            content: [{ type: "text", text: "Cases fell in March." }],
          },
        ],
      },
    ]);
    expect(changes).toEqual([
      {
        blockId: "section",
        kind: "spacing_changed",
        detail: expect.stringContaining("lg"),
      },
    ]);
  });

  it("reports the nonstandard padding lost with an empty section", () => {
    const { blocks, changes } = _convert([
      makeSection({ padding: "lg", content: [] }),
    ]);

    expect(blocks).toEqual([]);
    expect(changes).toEqual([
      {
        blockId: "section",
        kind: "spacing_changed",
        detail: expect.stringMatching(/empty section.*lg padding/),
      },
    ]);
  });

  it("reports an unrecognized block type", () => {
    const { blocks, changes } = _convert([
      { type: "Fictional", props: { id: "unknown" } },
    ]);

    expect(blocks).toEqual([]);
    expect(changes).toEqual([
      {
        blockId: "unknown",
        kind: "block_unknown",
        detail: expect.stringContaining("Fictional"),
      },
    ]);
  });

  it.each(Object.entries(ALL_BLOCKS))(
    "%s converts to storable page content",
    (type, block) => {
      const { blocks } = _convert([block]);
      const empty = DataPageDocument.makeEmpty();

      if (type === "Filter") {
        expect(blocks).toEqual([]);
      } else {
        expect(blocks.length).toBeGreaterThan(0);
      }
      expect(
        DataPageDocument.getStorageProblems({
          ...empty,
          blocks: blocks.length > 0 ? blocks : empty.blocks,
        }),
      ).toEqual([]);
    },
  );

  it("stores every visible gadget under its assigned id", () => {
    const { blocks, changes } = _convert([
      _paragraph("duplicate"),
      makeColumns({
        col1: [
          makeChart({ id: "duplicate" }),
          makeMap({ id: "duplicate" }),
          makeEmbed({ id: "duplicate", url: "file:///saved/report" }),
          makeTable({ id: "duplicate" }),
        ],
        col2: [_paragraph("duplicate--2")],
      }),
    ]);
    const document = { ...DataPageDocument.makeEmpty(), blocks };
    const stored: unknown = JSON.parse(
      JSON.stringify(DataPageDocument.toJson(document)),
    );
    const reopened = DataPageDocument.fromJson(stored, {
      isGadgetReadable: (block) => {
        return GadgetDescriptors.openBlock(block) !== undefined;
      },
    });

    expect(DataPageDocument.getStorageProblems(document)).toEqual([]);
    assert(reopened.status === "ready");
    const gadgets = DataPageDocument.getGadgetBlocks(reopened.document);
    expect(gadgets.map(({ kind, id }) => [kind, id])).toEqual([
      ["chart", "duplicate--3"],
      ["map", "duplicate--4"],
      ["embed", "duplicate--5"],
      ["static_table", "duplicate--6"],
    ]);
    expect(changes).toContainEqual({
      blockId: "duplicate--5",
      kind: "web_address",
      detail: expect.stringContaining("file:///saved/report"),
    });
  });
});
