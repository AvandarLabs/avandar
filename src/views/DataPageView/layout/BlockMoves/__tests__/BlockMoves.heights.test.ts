import { undo } from "@tiptap/pm/history";
import { EditorState } from "@tiptap/pm/state";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { BlockMoves } from "@/views/DataPageView/layout/BlockMoves/BlockMoves";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import { SizedGadgets } from "@/views/DataPageView/layout/fixtures/SizedGadgets";
import type { LayoutPart } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import type { GadgetSize } from "@/views/DataPageView/layout/fixtures/SizedGadgets";

const { MAP, CHART, NUMBER, UNKNOWN } = SizedGadgets;

/** Puts the block `id` beside another block, and returns the new heights. */
function _putBeside(options: {
  state: EditorState;
  id: string;
  other: string;
}) {
  const { tr } = options.state;
  BlockMoves.moveBlock(tr, {
    from: LayoutPages.find(tr.doc, options.id),
    target: {
      type: "besideBlock",
      position: LayoutPages.find(tr.doc, options.other),
      side: "after",
    },
  });
  return SizedGadgets.getHeights(tr.doc);
}

/** Makes the block `id` a column of the only row, and returns the heights. */
function _putInRow(options: {
  state: EditorState;
  id: string;
  columnIndex: number;
}) {
  const { state, id, columnIndex } = options;
  const { tr } = state;
  BlockMoves.moveBlock(tr, {
    from: LayoutPages.find(tr.doc, id),
    target: {
      type: "besideColumn",
      rowPosition: LayoutPages.find(tr.doc, "row-page-0"),
      columnIndex,
    },
  });
  return SizedGadgets.getHeights(tr.doc);
}

describe("BlockMoves beside a gadget of another height", () => {
  beforeEach(() => {
    SizedGadgets.mockKinds();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each<{
    name: string;
    moved: GadgetSize;
    other: GadgetSize;
    expected: { moved: number | null; other: number | null };
  }>([
    {
      name: "grows to a height someone chose",
      moved: { kind: "chart", height: 200 },
      other: { kind: "chart", height: 500 },
      expected: { moved: 500, other: 500 },
    },
    {
      name: "grows to a height nobody has changed",
      moved: CHART,
      other: MAP,
      expected: { moved: 420, other: null },
    },
    {
      name: "does not get shorter than it looks",
      moved: CHART,
      other: { kind: "chart", height: 100 },
      expected: { moved: null, other: 100 },
    },
    {
      name: "keeps the height of a headline number",
      moved: NUMBER,
      other: { kind: "map", height: 500 },
      expected: { moved: null, other: 500 },
    },
    {
      name: "leaves a kind it does not know as it is",
      moved: UNKNOWN,
      other: { kind: "map", height: 500 },
      expected: { moved: null, other: 500 },
    },
    {
      name: "makes the other one grow while it has its usual height",
      moved: MAP,
      other: CHART,
      expected: { moved: null, other: 420 },
    },
    {
      name: "makes the other one grow to a height someone chose",
      moved: { kind: "chart", height: 500 },
      other: MAP,
      expected: { moved: 500, other: 500 },
    },
    {
      name: "keeps a height that someone gave the other one",
      moved: MAP,
      other: { kind: "chart", height: 200 },
      expected: { moved: null, other: 200 },
    },
    {
      name: "keeps the height of a headline number that is there",
      moved: MAP,
      other: NUMBER,
      expected: { moved: null, other: null },
    },
    {
      name: "leaves a kind it does not know that is there",
      moved: MAP,
      other: UNKNOWN,
      expected: { moved: null, other: null },
    },
  ])("$name", ({ moved, other, expected }) => {
    const state = SizedGadgets.open({
      page: ["#other", "#moved"],
      sizes: { "#other": other, "#moved": moved },
    });

    expect(_putBeside({ state, id: "#moved", other: "#other" })).toEqual({
      "#other": expected.other,
      "#moved": expected.moved,
    });
  });

  it("makes every chart grow that is alone in a column of the row", () => {
    const state = SizedGadgets.open({
      page: [
        {
          row: [
            ["#usual"],
            ["#number"],
            ["#stacked", "words"],
            ["#sized"],
            ["#last"],
          ],
        },
        "#map",
      ],
      sizes: {
        "#usual": CHART,
        "#number": NUMBER,
        "#stacked": CHART,
        "#sized": { kind: "chart", height: 360 },
        "#last": CHART,
        "#map": MAP,
      },
    });

    expect(_putInRow({ state, id: "#map", columnIndex: 1 })).toEqual({
      "#usual": 420,
      "#number": null,
      "#stacked": null,
      "#sized": 360,
      "#last": 420,
      "#map": null,
    });
  });

  it("grows a new column to its taller following neighbor", () => {
    const state = SizedGadgets.open({
      page: [{ row: [["#first"], ["#map"]] }, "#added"],
      sizes: { "#first": CHART, "#map": MAP, "#added": CHART },
    });

    expect(_putInRow({ state, id: "#added", columnIndex: 1 })).toEqual({
      "#first": 420,
      "#map": null,
      "#added": 420,
    });
  });

  it("makes the row level with a chart that grew itself", () => {
    const state = SizedGadgets.open({
      page: [{ row: [["#map"], ["#other"]] }, "#chart"],
      sizes: { "#map": MAP, "#other": CHART, "#chart": CHART },
    });

    expect(_putInRow({ state, id: "#chart", columnIndex: 1 })).toEqual({
      "#map": null,
      "#other": 420,
      "#chart": 420,
    });
  });

  it.each(["#map", "#chart"])(
    "counts what stays behind as alone when %s leaves its column",
    (id) => {
      const state = SizedGadgets.open({
        page: [{ row: [["#map", "#chart"], ["words"]] }],
        sizes: { "#map": MAP, "#chart": CHART },
      });

      expect(_putInRow({ state, id, columnIndex: 1 })).toEqual({
        "#map": null,
        "#chart": 420,
      });
    },
  );

  it("changes no height when a column only changes places", () => {
    const state = SizedGadgets.open({
      page: [{ row: [["#chart"], ["#map"], ["words"]] }],
      sizes: { "#map": MAP, "#chart": CHART },
    });

    expect(_putInRow({ state, id: "#map", columnIndex: 0 })).toEqual({
      "#map": null,
      "#chart": null,
    });
  });

  it("takes the move and all heights back with one undo", () => {
    const before = SizedGadgets.open({
      page: [{ row: [["#a"], ["#b"]] }, "#map"],
      sizes: { "#a": CHART, "#b": CHART, "#map": MAP },
    });
    const { tr } = before;
    BlockMoves.placeBesidePrevious(tr, LayoutPages.find(tr.doc, "#map"));
    let state = before.apply(tr);
    expect(SizedGadgets.getHeights(state.doc)).toMatchObject({
      "#a": 420,
      "#b": 420,
    });

    undo(state, (undoing) => {
      state = state.apply(undoing);
    });

    expect(state.doc.toJSON()).toEqual(before.doc.toJSON());
  });
});

/** A row with a blank line in it, and the gadget `#moved` below it. */
type EmptyColumnCase = {
  name: string;
  row: LayoutPart[][];
  spotId: string;
  moved: GadgetSize;
  sizes: Record<string, GadgetSize>;
  expected: Record<string, number | null>;
};

/** Drops the gadget `id` into the blank line `spotId`. */
function _fill(options: { state: EditorState; id: string; spotId: string }) {
  const { state, id, spotId } = options;
  const { tr } = state;
  BlockMoves.moveBlock(tr, {
    from: LayoutPages.find(tr.doc, id),
    target: { type: "insert", position: LayoutPages.find(tr.doc, spotId) },
  });
  return SizedGadgets.getHeights(tr.doc);
}

describe("BlockMoves into an empty column", () => {
  beforeEach(() => {
    SizedGadgets.mockKinds();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each<EmptyColumnCase>([
    {
      name: "grows to the block before it",
      row: [["#map"], [""]],
      spotId: "blank-page-0-1-0",
      moved: CHART,
      sizes: { "#map": MAP },
      expected: { "#map": null, "#moved": 420 },
    },
    {
      name: "grows to the block after it in the first column",
      row: [[""], ["#map"]],
      spotId: "blank-page-0-0-0",
      moved: CHART,
      sizes: { "#map": MAP },
      expected: { "#map": null, "#moved": 420 },
    },
    {
      name: "grows to the taller one of two",
      row: [["#map"], [""], ["#chart"]],
      spotId: "blank-page-0-1-0",
      moved: CHART,
      sizes: { "#map": MAP, "#chart": { kind: "chart", height: 360 } },
      expected: { "#map": null, "#moved": 420, "#chart": 360 },
    },
    {
      name: "makes the others grow",
      row: [["#chart"], [""], ["#number"], ["#sized"]],
      spotId: "blank-page-0-1-0",
      moved: MAP,
      sizes: {
        "#chart": CHART,
        "#number": NUMBER,
        "#sized": { kind: "chart", height: 200 },
      },
      expected: {
        "#chart": 420,
        "#moved": null,
        "#number": null,
        "#sized": 200,
      },
    },
    {
      name: "keeps the height of a headline number",
      row: [["#map"], [""]],
      spotId: "blank-page-0-1-0",
      moved: NUMBER,
      sizes: { "#map": MAP },
      expected: { "#map": null, "#moved": null },
    },
    {
      name: "does not count a block that shares its column",
      row: [["#map", "words"], [""]],
      spotId: "blank-page-0-1-0",
      moved: CHART,
      sizes: { "#map": MAP },
      expected: { "#map": null, "#moved": null },
    },
    {
      name: "changes nothing in an empty box in a column",
      row: [["#map"], [{ box: [""] }]],
      spotId: "blank-page-0-1-0-0",
      moved: CHART,
      sizes: { "#map": MAP },
      expected: { "#map": null, "#moved": null },
    },
    {
      name: "changes nothing in a column that holds something",
      row: [["#map"], ["words"]],
      spotId: "words",
      moved: CHART,
      sizes: { "#map": MAP },
      expected: { "#map": null, "#moved": null },
    },
  ])("$name", ({ row, spotId, moved, sizes, expected }) => {
    const state = SizedGadgets.open({
      page: [{ row }, "#moved"],
      sizes: { ...sizes, "#moved": moved },
    });

    expect(_fill({ state, id: "#moved", spotId })).toEqual(expected);
  });

  it("moves a gadget sideways into an empty column from the block menu and matches its taller neighbor", () => {
    const { tr } = SizedGadgets.open({
      page: [{ row: [["#chart", "words"], [""], ["#map"]] }],
      sizes: { "#chart": CHART, "#map": MAP },
    });

    BlockMoves.moveBlockSideways(tr, {
      position: LayoutPages.find(tr.doc, "#chart"),
      side: "after",
    });

    expect(LayoutPages.describe(tr.doc)).toEqual([
      { row: [["words"], ["#chart"], ["#map"]] },
    ]);
    expect(SizedGadgets.getHeights(tr.doc)).toEqual({
      "#chart": 420,
      "#map": null,
    });
  });
});

it("does not use a tall picture's pixel height as a gadget height", () => {
  SizedGadgets.mockKinds();
  const page = DataPageDocument.makeEmpty();
  page.blocks = [
    {
      type: "image",
      id: "picture",
      picture: { url: "https://example.org/picture.png" },
      alt: "",
      width: 1500,
      height: 2000,
    },
    { type: "gadget", id: "#chart", kind: "chart", settings: {}, height: 360 },
  ];
  const state = EditorState.create({ doc: LayoutPages.open(page) });
  const { tr } = state;
  BlockMoves.moveBlock(tr, {
    from: LayoutPages.find(tr.doc, "#chart"),
    target: {
      type: "besideBlock",
      position: LayoutPages.find(tr.doc, "picture"),
      side: "after",
    },
  });
  expect(LayoutPages.describe(tr.doc)).toEqual([
    { row: [["picture"], ["#chart"]] },
  ]);
  expect(SizedGadgets.getHeights(tr.doc)).toEqual({ "#chart": 360 });
  vi.restoreAllMocks();
});
