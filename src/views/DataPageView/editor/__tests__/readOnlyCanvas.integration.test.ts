// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { afterEach, expect, it } from "vitest";
import { createDataPageExtensions } from "@/views/DataPageView/editor/createDataPageExtensions/createDataPageExtensions";
import { createPageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import { createWidgetHostRegistry } from "@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry";

let close = () => {};

afterEach(() => {
  close();
});

/**
 * Opens a page with a filled canvas area, an empty one, and a row that has an
 * empty column.
 */
function _open(editable: boolean): Editor {
  const element = document.body.appendChild(document.createElement("div"));
  const widgetHosts = createWidgetHostRegistry();
  const editor = new Editor({
    element,
    editable,
    content: LayoutPages.make([
      { canvas: [["#a"], ["b"]] },
      { canvas: [] },
      { row: [["c"], [""]] },
      "end",
    ]).toJSON(),
    extensions: createDataPageExtensions({
      interactions: createPageInteractions(),
      widgetHosts,
      onEnterGadget: () => {
        return false;
      },
      onEnterTitle: () => {},
    }),
  });
  close = () => {
    editor.destroy();
    widgetHosts.clearParked();
    element.remove();
  };
  return editor;
}

/** What offers to add something or to change a height, and what says so. */
function _getControls(editor: Editor) {
  const { dom } = editor.view;
  const count = (selector: string) => {
    return dom.querySelectorAll(selector).length;
  };
  return {
    addButtons: count("[data-canvas-bar] > *"),
    bars: count("[data-canvas-bar]:not([hidden])"),
    heightHandles: count(
      "[data-page-canvas] > [data-height-handle]:not([hidden])",
    ),
    hints: count("[data-canvas-hint]:not([hidden])"),
    openSpots: count("[data-open-spot]"),
  };
}

const EDITABLE = {
  addButtons: 2,
  bars: 2,
  heightHandles: 2,
  hints: 1,
  openSpots: 1,
};
const READ_ONLY = {
  addButtons: 0,
  bars: 0,
  heightHandles: 0,
  hints: 0,
  openSpots: 0,
};

it("offers nothing to add or resize while a page cannot be edited", () => {
  const editor = _open(false);
  expect(_getControls(editor)).toEqual(READ_ONLY);
  editor.setEditable(true);
  expect(_getControls(editor)).toEqual(EDITABLE);
  editor.setEditable(false);
  expect(_getControls(editor)).toEqual(READ_ONLY);
});

it("keeps an area as it is when a read-only page is told to empty it", () => {
  const editor = _open(false);
  const { doc, tr } = editor.state;
  const area = doc.child(0);

  editor.view.dispatch(tr.delete(1, area.nodeSize - 1));

  expect(editor.state.doc.eq(doc)).toBe(true);
  expect(_getControls(editor)).toEqual(READ_ONLY);
  editor.setEditable(true);
  expect(_getControls(editor)).toEqual(EDITABLE);
});
