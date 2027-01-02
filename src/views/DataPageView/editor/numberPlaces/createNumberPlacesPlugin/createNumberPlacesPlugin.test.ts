// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { createNumberPlacesPlugin } from "@/views/DataPageView/editor/numberPlaces/createNumberPlacesPlugin/createNumberPlacesPlugin";
import { BlockMoves } from "@/views/DataPageView/layout/BlockMoves/BlockMoves";

let editor: Editor;

/** A row, with a letter for each number and "chart" for anything else. */
function _open(columns: string[][]): void {
  const page: DataPageDocument.T = {
    ...DataPageDocument.makeEmpty(),
    blocks: [
      {
        type: "row",
        id: "row",
        columns: columns.map((ids, index) => {
          return {
            id: `column-${index}`,
            width: 1200 / columns.length,
            blocks: ids.map((id) => {
              return {
                type: "gadget" as const,
                id,
                kind: id === "chart" ? "chart" : "number",
                settings: {},
              };
            }),
          };
        }),
      },
      { type: "paragraph", id: "after", content: [] },
    ],
  };
  editor = new Editor({
    element: document.createElement("div"),
    extensions: createDataPageNodes(),
    content: DataPageEditorAdapter.toEditor(page),
  });
  editor.registerPlugin(createNumberPlacesPlugin());
}

/** Where each paired thing sits, as `id: place`, in the order of the page. */
function _getPlaces(): string[] {
  return [...editor.view.dom.querySelectorAll("[data-number-place]")].map(
    (element) => {
      const isFirst = element.hasAttribute("data-first-line");
      return `${element.getAttribute("data-tile-id")}: ${element.getAttribute("data-number-place")}${isFirst ? ", first line" : ""}`;
    },
  );
}

afterEach(() => {
  editor.destroy();
});

describe("createNumberPlacesPlugin", () => {
  it("pairs the columns that hold one number", () => {
    _open([["a"], ["b"], ["c"]]);
    expect(_getPlaces()).toEqual([
      "column-0: start, first line",
      "column-1: end, first line",
      "column-2: alone",
    ]);
  });

  it("pairs the numbers inside a column beside a chart", () => {
    _open([["chart"], ["a", "b", "c"]]);
    expect(_getPlaces()).toEqual([
      "a: start, first line",
      "b: end, first line",
      "c: alone",
    ]);
  });

  it("pairs again after a number leaves the row", () => {
    _open([["a"], ["b"], ["c"]]);
    const { state, view } = editor;
    const { tr } = state;
    // The row starts at 0, its first column at 1, and the number in it at 2.
    BlockMoves.moveBlock(tr, {
      from: 2,
      target: { type: "insert", position: state.doc.content.size },
    });
    view.dispatch(tr);
    expect(_getPlaces()).toEqual([
      "column-1: start, first line",
      "column-2: end, first line",
    ]);
  });

  it("stores nothing", () => {
    _open([["a"], ["b"]]);
    const stored = JSON.stringify(
      DataPageEditorAdapter.fromEditor(editor.getJSON()),
    );
    expect(_getPlaces()).toHaveLength(2);
    expect(stored).not.toContain("number-place");
  });
});
