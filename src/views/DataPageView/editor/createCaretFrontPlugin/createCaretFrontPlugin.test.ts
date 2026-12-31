// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { createCaretFrontPlugin } from "@/views/DataPageView/editor/createCaretFrontPlugin/createCaretFrontPlugin";
import { createCanvasItemNodeView } from "@/views/DataPageView/editor/nodeViews/createCanvasItemNodeView/createCanvasItemNodeView";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";

const editors: Editor[] = [];

afterEach(() => {
  editors.splice(0).forEach((editor) => {
    editor.destroy();
  });
  vi.restoreAllMocks();
});

/** Finds the position just after the named text in the test editor. */
function _findEnd({ editor, text }: { editor: Editor; text: string }) {
  let end = 0;
  editor.state.doc.descendants((node, position) => {
    if (node.text === text) {
      end = position + node.nodeSize;
    }
  });
  return end;
}

/** An area with two texts, where `covered` says what the caret's spot shows. */
function _open() {
  const editor = new Editor({
    element: document.body.appendChild(document.createElement("div")),
    extensions: createDataPageNodes({
      canvasItem: createCanvasItemNodeView(),
    }),
    content: LayoutPages.make([{ canvas: [["a"], ["b"]] }]).toJSON(),
  });
  editors.push(editor);
  editor.registerPlugin(createCaretFrontPlugin());
  const { view } = editor;
  const items = view.dom.querySelectorAll("[data-page-canvas-item]");
  const caret = { left: 0, right: 0, top: 0, bottom: 0 };
  vi.spyOn(view, "coordsAtPos").mockReturnValue(caret);
  let seen: Element = items[1]!;
  vi.spyOn(document, "elementFromPoint").mockImplementation(() => {
    return seen;
  });
  return {
    editor,
    cover: () => {
      seen = items[1]!;
    },
    uncover: () => {
      seen = items[0]!;
    },
    putCaretIn: (text: string) => {
      editor.commands.setTextSelection(_findEnd({ editor, text }));
    },
    selectWords: (text: string) => {
      const to = _findEnd({ editor, text });
      editor.commands.setTextSelection({ from: to - text.length, to });
    },
    getFront: () => {
      return [...items].map((item) => {
        return item.hasAttribute("data-caret-front");
      });
    },
  };
}

describe("createCaretFrontPlugin", () => {
  it("fronts the item whose caret lies under another", () => {
    const page = _open();

    page.putCaretIn("a");

    expect(page.getFront()).toEqual([true, false]);
  });

  it("leaves the order alone when words are selected under another", () => {
    const page = _open();

    page.selectWords("a");

    expect(page.getFront()).toEqual([false, false]);
  });

  it("leaves the order alone while the caret's spot can be seen", () => {
    const page = _open();
    page.uncover();

    page.putCaretIn("a");

    expect(page.getFront()).toEqual([false, false]);
  });

  it("keeps the item in front while the caret stays in it", () => {
    const page = _open();
    page.putCaretIn("a");
    page.uncover();

    page.editor.commands.insertContent("!");

    expect(page.getFront()).toEqual([true, false]);
  });

  it("puts the order back when a block is selected", () => {
    const page = _open();
    page.putCaretIn("a");

    const { tr, doc } = page.editor.state;
    const position = LayoutPages.find(doc, "item-page-0-0");
    page.editor.view.dispatch(
      tr.setSelection(NodeSelection.create(doc, position)),
    );

    expect(page.getFront()).toEqual([false, false]);
  });
});
