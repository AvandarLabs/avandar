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

/** Opens a page with a canvas area and a row that has an empty column. */
function _open(editable: boolean): Editor {
  const element = document.body.appendChild(document.createElement("div"));
  const widgetHosts = createWidgetHostRegistry();
  const editor = new Editor({
    element,
    editable,
    content: LayoutPages.make([
      { canvas: [["#a"], ["b"]] },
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

/** What someone could press to add something or to change a height. */
function _getControls(editor: Editor) {
  const { dom } = editor.view;
  const area = dom.querySelector("[data-page-canvas]")!;
  return {
    canAdd: area.querySelector("[data-canvas-bar]")!.childElementCount > 0,
    canResize: !area.querySelector<HTMLElement>(
      ":scope > [data-height-handle]",
    )!.hidden,
    openSpots: dom.querySelectorAll("[data-open-spot]").length,
  };
}

const EDITABLE = { canAdd: true, canResize: true, openSpots: 1 };
const READ_ONLY = { canAdd: false, canResize: false, openSpots: 0 };

it("offers nothing to add or resize while a page cannot be edited", () => {
  const editor = _open(false);
  expect(_getControls(editor)).toEqual(READ_ONLY);
  editor.setEditable(true);
  expect(_getControls(editor)).toEqual(EDITABLE);
  editor.setEditable(false);
  expect(_getControls(editor)).toEqual(READ_ONLY);
});
