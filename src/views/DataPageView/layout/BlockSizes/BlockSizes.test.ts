/** Checks size changes for page blocks and rows. */
import { EditorState } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";
import { BlockSizes } from "@/views/DataPageView/layout/BlockSizes/BlockSizes";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import type { SizeStep } from "@/views/DataPageView/layout/BlockSizes/BlockSizes";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

const DOC = LayoutPages.make([
  "a",
  { row: [["#b", "c"], ["#d"], ["e"]], widths: [300, 300, 600] },
]);
const ROW = LayoutPages.find(DOC, "row-page-1");

/** The ids and new sizes that a step changes. */
function _step(options: { doc?: ProseMirrorNode; id: string; step: SizeStep }) {
  const { doc = DOC, id, step } = options;
  return BlockSizes.getStepChanges(doc, {
    position: LayoutPages.find(doc, id),
    step,
  }).map(({ position, attributes }) => {
    return [doc.nodeAt(position)!.attrs.id, attributes];
  });
}

function _withAttribute(options: {
  id: string;
  name: string;
  value: unknown;
}): ProseMirrorNode {
  const { id, name, value } = options;
  return EditorState.create({ doc: DOC }).tr.setNodeAttribute(
    LayoutPages.find(DOC, id),
    name,
    value,
  ).doc;
}

describe("BlockSizes", () => {
  it("widens a column against the next one, and the last against the one before", () => {
    expect(_step({ id: "c", step: "wider" })).toEqual([
      ["column-page-1-0", { width: 400 }],
      ["column-page-1-1", { width: 200 }],
    ]);
    expect(_step({ id: "e", step: "wider" })).toEqual([
      ["column-page-1-1", { width: 200 }],
      ["column-page-1-2", { width: 700 }],
    ]);
  });

  it("stops where the next column would be too narrow", () => {
    const changes = BlockSizes.getGapChanges(DOC, {
      rowPosition: ROW,
      index: 0,
      boundary: 1100,
    });

    expect(
      changes.map(({ attributes }) => {
        return attributes.width;
      }),
    ).toEqual([480, 120]);
  });

  it("changes nothing for the width of a block across the page", () => {
    expect(_step({ id: "a", step: "wider" })).toEqual([]);
  });

  it("changes a gadget's height from its default, down to its least", () => {
    const { height } = _step({ id: "#d", step: "taller" })[0]![1] as {
      height: number;
    };
    expect(height).toBe(
      BlockSizes.getHeight(DOC.nodeAt(LayoutPages.find(DOC, "#d"))!)! + 40,
    );

    const [change] = BlockSizes.getHeightChanges(DOC, {
      position: LayoutPages.find(DOC, "#d"),
      height: 1,
    });
    expect(change!.attributes.height).toBeGreaterThan(40);
    expect(_step({ id: "a", step: "taller" })).toEqual([]);
  });

  it("keeps the space above the first block of a column on its row", () => {
    expect(_step({ id: "#b", step: "moreSpace" })).toEqual([
      ["row-page-1", { spaceAbove: 8 }],
    ]);
    expect(_step({ id: "c", step: "moreSpace" })).toEqual([
      ["c", { spaceAbove: 8 }],
    ]);
  });

  it("clears the space above at zero, and stops there", () => {
    const doc = _withAttribute({ id: "a", name: "spaceAbove", value: 8 });

    expect(_step({ doc, id: "a", step: "lessSpace" })).toEqual([
      ["a", { spaceAbove: null }],
    ]);
    expect(_step({ id: "a", step: "lessSpace" })).toEqual([]);
  });

  it("makes the columns of a row equal", () => {
    const changes = BlockSizes.getEqualWidthChanges(DOC, ROW);

    expect(
      changes.map(({ attributes }) => {
        return attributes.width;
      }),
    ).toEqual([400, 400, 400]);
  });
});
