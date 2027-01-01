import { closeHistory, undo } from "@tiptap/pm/history";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { insertDataPageBlock } from "@/views/DataPageView/editor/insertDataPageBlock";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import { SizedGadgets } from "@/views/DataPageView/layout/fixtures/SizedGadgets";
import type { LayoutPart } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import type { EditorState } from "@tiptap/pm/state";

const { MAP, CHART } = SizedGadgets;

/** Adds a new gadget at the block `at`. Its kind is also its id. */
function _add(options: {
  state: EditorState;
  kind: string;
  at: string;
  height?: number;
}) {
  const { state, kind, at, height } = options;
  const { tr } = state;
  insertDataPageBlock(tr, {
    block: {
      type: "gadget",
      id: kind,
      kind,
      settings: {},
      ...(height === undefined ? {} : { height }),
    },
    position: LayoutPages.find(tr.doc, at),
  });
  return state.apply(closeHistory(tr));
}

describe("a new block in an empty column", () => {
  beforeEach(() => {
    SizedGadgets.mockKinds();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ["map", "chart"],
    ["chart", "map"],
  ])("levels two empty columns that get a %s and then a %s", (first, last) => {
    const empty = SizedGadgets.open({
      page: [{ row: [[""], [""]] }],
      sizes: {},
    });
    const half = _add({ state: empty, kind: first, at: "blank-page-0-0-0" });
    expect(SizedGadgets.getHeights(half.doc)).toEqual({ [first]: null });

    let state = _add({ state: half, kind: last, at: "blank-page-0-1-0" });
    expect(SizedGadgets.getHeights(state.doc)).toEqual({
      map: null,
      chart: 420,
    });

    // One undo takes the new gadget away, and the height it changed.
    undo(state, (undoing) => {
      state = state.apply(undoing);
    });
    expect(state.doc.toJSON()).toEqual(half.doc.toJSON());
  });

  it("keeps a new gadget's chosen height beside a taller gadget", () => {
    const state = SizedGadgets.open({
      page: [{ row: [["#map"], [""]] }],
      sizes: { "#map": MAP },
    });

    const { doc } = _add({
      state,
      kind: "chart",
      at: "blank-page-0-1-0",
      height: 200,
    });

    expect(SizedGadgets.getHeights(doc)).toEqual({ "#map": null, chart: 200 });
  });

  it("grows an unsized neighbor to a taller new gadget's chosen height", () => {
    const state = SizedGadgets.open({
      page: [{ row: [["#chart"], [""]] }],
      sizes: { "#chart": CHART },
    });

    const { doc } = _add({
      state,
      kind: "map",
      at: "blank-page-0-1-0",
      height: 500,
    });

    expect(SizedGadgets.getHeights(doc)).toEqual({ "#chart": 500, map: 500 });
  });

  it.each<{ name: string; row: LayoutPart[][]; at: string }>([
    {
      name: "below something in a column",
      row: [["#map"], ["words"]],
      at: "words",
    },
    {
      name: "in place of the last line of a column",
      row: [["#map"], ["words", ""]],
      at: "blank-page-0-1-1",
    },
    {
      name: "in an empty box",
      row: [["#map"], [{ box: [""] }]],
      at: "blank-page-0-1-0-0",
    },
  ])("changes no height $name", ({ row, at }) => {
    const state = SizedGadgets.open({
      page: [{ row }],
      sizes: { "#map": MAP },
    });

    const { doc } = _add({ state, kind: "chart", at });

    expect(SizedGadgets.getHeights(doc)).toEqual({ "#map": null, chart: null });
  });

  it("changes no height outside a row", () => {
    const state = SizedGadgets.open({
      page: ["#chart", ""],
      sizes: { "#chart": CHART },
    });

    const { doc } = _add({ state, kind: "map", at: "blank-page-1" });

    expect(SizedGadgets.getHeights(doc)).toEqual({ "#chart": null, map: null });
  });
});
