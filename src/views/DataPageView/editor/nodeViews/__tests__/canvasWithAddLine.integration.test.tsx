// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { closeHistory, undo, undoDepth } from "@tiptap/pm/history";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createDataPageExtensions } from "@/views/DataPageView/editor/createDataPageExtensions/createDataPageExtensions";
import { createPageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import { startCanvasItemDrag } from "@/views/DataPageView/editor/interactions/startCanvasItemDrag";
import { CanvasAreaBar } from "@/views/DataPageView/editor/nodeViews/CanvasAreaBar";
import { OpenSpotButtons } from "@/views/DataPageView/editor/nodeViews/OpenSpotButtons";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import { createWidgetHostRegistry } from "@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry";
import type { ReactNode } from "react";

vi.mock("@/views/DataPageView/editor/interactions/startCanvasItemDrag", () => {
  return { startCanvasItemDrag: vi.fn() };
});

const START = ["a", { canvas: [["b"]] }, { row: [["c"], [""]] }];
const editors: Editor[] = [];

beforeAll(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
});

afterEach(() => {
  cleanup();
  vi.mocked(startCanvasItemDrag).mockClear();
  editors.splice(0).forEach((editor) => {
    editor.destroy();
  });
});

/** A page with an edit to undo in its first line, and a line of the plus. */
function _openWithAddLine() {
  const editor = new Editor({
    element: document.createElement("div"),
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
  editors.push(editor);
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

  it("drags the item that was pressed", () => {
    const { view, getTop } = _openWithAddLine();
    const getItem = () => {
      return getTop(view.state.doc.childCount - 2) + 1;
    };
    const dom = view.nodeDOM(getItem()) as HTMLElement;
    fireEvent.pointerDown(dom.firstElementChild!);

    expect(view.state.doc.childCount).toBe(START.length);
    expect(startCanvasItemDrag).toHaveBeenCalledWith(
      expect.objectContaining({ position: getItem() }),
    );
  });
});
