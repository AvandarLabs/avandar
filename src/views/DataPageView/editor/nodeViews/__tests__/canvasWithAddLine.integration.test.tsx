// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { closeHistory, undo, undoDepth } from "@tiptap/pm/history";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { createDataPageExtensions } from "@/views/DataPageView/editor/createDataPageExtensions/createDataPageExtensions";
import { createPageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import { CanvasAreaBar } from "@/views/DataPageView/editor/nodeViews/CanvasAreaBar";
import { OpenSpotButtons } from "@/views/DataPageView/editor/nodeViews/OpenSpotButtons";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import { createWidgetHostRegistry } from "@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry";
import type { ReactNode } from "react";

const START = ["a", { canvas: [["b"]] }, { row: [["c"], [""]] }];
const editors: Array<{ editor: Editor; element: HTMLElement }> = [];

beforeAll(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
});

afterEach(() => {
  cleanup();
  editors.splice(0).forEach(({ editor, element }) => {
    editor.destroy();
    element.remove();
  });
});

/** A page with an edit to undo in its first line, and a line of the plus. */
function _openWithAddLine() {
  const element = document.body.appendChild(document.createElement("div"));
  const editor = new Editor({
    element,
    extensions: createDataPageExtensions({
      interactions: createPageInteractions(),
      onEnterGadget: () => {
        return false;
      },
      onEnterTitle: () => {},
      widgetHosts: createWidgetHostRegistry(),
    }),
    content: LayoutPages.make(START).toJSON(),
  });
  editors.push({ editor, element });
  const { view } = editor;
  view.dispatch(closeHistory(view.state.tr.insertText("!", 2)));
  AddLine.open(view, LayoutPages.find(view.state.doc, "a"));
  expect(view.state.doc.childCount).toBe(START.length + 1);
  return {
    view,
    /** Where the block at an index of the page starts. */
    getTop: (index: number) => {
      return view.state.doc.resolve(0).posAtIndex(index, 0);
    },
    describe: () => {
      return LayoutPages.describe(view.state.doc);
    },
    undoAll: () => {
      while (undoDepth(view.state) > 0) {
        undo(view.state, view.dispatch);
      }
    },
  };
}

function _render(children: ReactNode): void {
  render(
    <I18nProvider i18n={i18n}>
      <MantineProvider>{children}</MantineProvider>
    </I18nProvider>,
  );
}

describe("a canvas area while the plus has a line open", () => {
  it("adds to the area, and undo goes all the way back", () => {
    const {
      view,
      getTop,
      describe: describePage,
      undoAll,
    } = _openWithAddLine();
    _render(
      <CanvasAreaBar
        view={view}
        getAreaPosition={() => {
          return getTop(view.state.doc.childCount - 2);
        }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Text" }));

    expect(describePage()).toEqual([
      "a!",
      { canvas: [["b"], [""]] },
      { row: [["c"], [""]] },
    ]);
    undoAll();
    expect(describePage()).toEqual(START);
  });

  it("fills an empty column, and undo goes all the way back", () => {
    const {
      view,
      getTop,
      describe: describePage,
      undoAll,
    } = _openWithAddLine();
    _render(
      <OpenSpotButtons
        view={view}
        getColumnPosition={() => {
          const row = getTop(view.state.doc.childCount - 1);
          return row + 1 + view.state.doc.nodeAt(row)!.child(0).nodeSize;
        }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Text" }));

    expect(describePage()).toEqual(["a!", ...START.slice(1)]);
    expect(view.state.selection.$from.node(1).type.name).toBe("row");
    undoAll();
    expect(describePage()).toEqual(START);
  });

  it("moves the pressed item and closes the add line", () => {
    const { view, getTop } = _openWithAddLine();
    const getItem = () => {
      return getTop(view.state.doc.childCount - 2) + 1;
    };
    const area = view.nodeDOM(getItem() - 1) as HTMLElement;
    const item = view.nodeDOM(getItem()) as HTMLElement;
    Object.defineProperty(area, "clientWidth", { value: 600 });
    item.style.position = "absolute";
    fireEvent.pointerDown(item.firstElementChild!, {
      pointerId: 1,
      button: 0,
      clientX: 24,
      clientY: 40,
    });
    const end = { pointerId: 1, clientX: 54, clientY: 56 };
    fireEvent.pointerMove(window, end);
    fireEvent.pointerUp(window, end);

    expect(view.state.doc.childCount).toBe(START.length);
    expect(view.state.doc.nodeAt(getItem())?.attrs).toMatchObject({
      x: 60,
      y: 16,
      width: 400,
      height: 80,
    });
  });
});
