// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { Editor } from "@tiptap/core";
import { GapCursor } from "@tiptap/pm/gapcursor";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { notifySuccess } from "@/utils/notifications/notify";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { BlockGuards } from "@/views/DataPageView/editor/BlockGuards/BlockGuards";
import { createBlockSelectionKeys } from "@/views/DataPageView/editor/createBlockSelectionKeys";
import { createCanvasKeys } from "@/views/DataPageView/editor/createCanvasKeys/createCanvasKeys";
import { createPageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import type { LayoutPart } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import type { Node as ProseMirrorNode, Schema } from "@tiptap/pm/model";

vi.mock("@/utils/notifications/notify", () => {
  return { notifySuccess: vi.fn() };
});

const editors: Editor[] = [];

beforeAll(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
});

afterEach(() => {
  editors.splice(0).forEach((editor) => {
    editor.destroy();
  });
});

function _getSelectedId({ state }: Editor): string | undefined {
  const { selection } = state;
  return selection instanceof NodeSelection
    ? selection.node.attrs.id
    : undefined;
}

/** Cuts what is selected, and returns what lands on the clipboard. */
function _cut(editor: Editor): string {
  const clipboardData = new DataTransfer();
  editor.view.dom.dispatchEvent(
    new ClipboardEvent("cut", { clipboardData, cancelable: true }),
  );
  return clipboardData.getData("text/html");
}

/** Puts the caret between blocks, directly on the page. */
function _putCaretInGap(options: { editor: Editor; position: number }): void {
  const { editor, position } = options;
  const { state, view } = editor;
  const gap = new GapCursor(state.doc.resolve(position));
  view.dispatch(state.tr.setSelection(gap));
}

/** Opens a page. Moving items needs a browser, which has their sizes. */
function _open(parts: readonly LayoutPart[]) {
  const onEnterGadget = vi.fn(() => {
    return true;
  });
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [
      ...createDataPageNodes(),
      BlockGuards,
      createCanvasKeys({
        interactions: createPageInteractions(),
        onEnterGadget,
      }),
      createBlockSelectionKeys({ onEnterGadget }),
    ],
    content: LayoutPages.make(parts).toJSON(),
  });
  editors.push(editor);
  return {
    editor,
    onEnterGadget,
    press: (key: string, modifiers: KeyboardEventInit = {}) => {
      editor.view.dom.dispatchEvent(
        new KeyboardEvent("keydown", { key, cancelable: true, ...modifiers }),
      );
      return _getSelectedId(editor);
    },
    select: (id: string) => {
      const position = LayoutPages.find(editor.state.doc, id);
      const { tr, doc } = editor.state;
      editor.view.dispatch(
        tr.setSelection(NodeSelection.create(doc, position)),
      );
      return _getSelectedId(editor);
    },
    describe: () => {
      return LayoutPages.describe(editor.state.doc);
    },
  };
}

describe("canvas areas from the keyboard", () => {
  it("goes through the items with Tab, and back to the area", () => {
    const page = _open([{ canvas: [["a"], ["#b"], ["c"]] }]);
    page.select("canvas-page-0");

    expect(page.press("Tab")).toBe("item-page-0-0");
    expect(page.press("Tab")).toBe("item-page-0-1");
    expect(page.press("Tab")).toBe("item-page-0-2");
    expect(page.press("Tab", { shiftKey: true })).toBe("item-page-0-1");
    expect(page.press("Tab", { shiftKey: true })).toBe("item-page-0-0");
    expect(page.press("Tab", { shiftKey: true })).toBe("canvas-page-0");
  });

  it("selects the item instead of the only block in it", () => {
    const page = _open([{ canvas: [["#a"], ["b", "c"]] }]);

    expect(page.select("#a")).toBe("item-page-0-0");
    expect(page.select("c")).toBe("c");
  });

  it("selects the area from the gaps above and below it", () => {
    const { editor, press } = _open([{ canvas: [["#a"]] }]);
    const { size } = editor.state.doc.content;

    _putCaretInGap({ editor, position: 0 });
    expect(press("ArrowDown")).toBe("canvas-page-0");
    _putCaretInGap({ editor, position: size });
    expect(press("ArrowUp")).toBe("canvas-page-0");
  });

  it("leaves the arrow keys alone in a gap without an area", () => {
    const { editor, press } = _open(["#a"]);
    const { size } = editor.state.doc.content;

    _putCaretInGap({ editor, position: size });
    press("ArrowDown");
    press("ArrowUp");

    expect(editor.state.selection).toBeInstanceOf(GapCursor);
    expect(editor.state.selection.from).toBe(size);
  });

  it("goes into an item with Enter and out of it with Escape", () => {
    const page = _open([{ canvas: [["#a"], ["b"]] }]);

    page.select("item-page-0-0");
    page.press("Enter");
    expect(page.onEnterGadget).toHaveBeenCalledWith("#a");

    page.select("item-page-0-1");
    page.press("Enter");
    page.editor.commands.insertContent("!");
    expect(page.describe()).toEqual([{ canvas: [["#a"], ["b!"]] }]);
    expect(page.press("Escape")).toBe("item-page-0-1");
    expect(page.press("Escape")).toBe("canvas-page-0");
  });

  it("starts a line below the area with Enter", () => {
    const page = _open([{ canvas: [["a"]] }]);
    page.select("canvas-page-0");

    page.press("Enter");

    expect(page.describe()).toEqual([{ canvas: [["a"]] }, ""]);
  });

  it("copies a gadget that is cut from an area, and leaves it there", () => {
    const page = _open([{ canvas: [["#a"], ["b"]] }]);
    page.select("item-page-0-0");

    expect(_cut(page.editor)).toContain("data-page-canvas-item");
    expect(page.describe()).toEqual([{ canvas: [["#a"], ["b"]] }]);
    expect(notifySuccess).toHaveBeenCalledExactlyOnceWith(
      "Copied. It stays here until you delete it.",
    );
  });

  it("deletes an item as a whole", () => {
    const page = _open([{ canvas: [["#a"], ["b"]] }]);
    page.select("item-page-0-0");

    page.press("Delete");

    expect(page.describe()).toEqual([{ canvas: [["b"]] }]);
  });
});

/** A list item with a line, and a list below that line when one is given. */
type ListLine = string | { text: string; below: readonly string[] };

function _makeListPageNodes({
  schema,
  parts,
}: {
  schema: Schema;
  parts: ReadonlyArray<readonly ListLine[] | string>;
}): ProseMirrorNode[] {
  const { bulletList, listItem, paragraph, canvasArea } = schema.nodes;
  const makeLine = (text: string) => {
    return paragraph!.create(null, schema.text(text));
  };
  const makeList = (lines: readonly ListLine[]): ProseMirrorNode => {
    return bulletList!.create(
      null,
      lines.map((line) => {
        return listItem!.create(
          null,
          typeof line === "string"
            ? makeLine(line)
            : [makeLine(line.text), makeList(line.below)],
        );
      }),
    );
  };
  return parts.map((part) => {
    if (part === "area") {
      return canvasArea!.create({ height: 400 });
    }
    return typeof part === "string" ? makeLine(part) : makeList(part);
  });
}

/** A page of empty areas and bulleted lists, with the caret on one line. */
function _openWithList(options: {
  parts: ReadonlyArray<"area" | readonly ListLine[] | string>;
  caretIn: string;
}) {
  const page = _open([""]);
  const { state, view } = page.editor;
  const nodes = _makeListPageNodes({
    schema: state.schema,
    parts: options.parts,
  });
  view.dispatch(state.tr.replaceWith(0, state.doc.content.size, nodes));
  let caret = 0;
  page.editor.state.doc.descendants((node, position) => {
    if (node.text === options.caretIn) {
      caret = position + 1;
    }
  });
  const { tr, doc } = page.editor.state;
  view.dispatch(tr.setSelection(TextSelection.create(doc, caret)));
  // The caret is on the first and on the last row of its line.
  vi.spyOn(view, "endOfTextblock").mockReturnValue(true);
  return {
    ...page,
    isAreaSelected: () => {
      const { selection } = page.editor.state;
      return (
        selection instanceof NodeSelection &&
        selection.node.type.name === "canvasArea"
      );
    },
  };
}

describe("canvas areas next to a list", () => {
  it.each([
    { parts: [["one", "two"], "area"] },
    { parts: [["one", "two"], "area", "after"] },
    { parts: [[{ text: "one", below: ["two"] }], "area", "after"] },
  ] as const)("selects the area below from the last line, $parts", (given) => {
    const page = _openWithList({ parts: given.parts, caretIn: "two" });

    page.press("ArrowDown");

    expect(page.isAreaSelected()).toBe(true);
  });

  it("selects the area above from the first item", () => {
    const page = _openWithList({
      parts: ["before", "area", ["one", "two"]],
      caretIn: "one",
    });

    page.press("ArrowUp");

    expect(page.isAreaSelected()).toBe(true);
  });

  it.each(["ArrowUp", "ArrowDown"])(
    "does not jump from a middle item with %s",
    (key) => {
      const page = _openWithList({
        parts: ["area", ["one", "two", "three"], "area"],
        caretIn: "two",
      });

      page.press(key);

      expect(page.isAreaSelected()).toBe(false);
    },
  );

  it("does not jump from a line that has a list below it", () => {
    const page = _openWithList({
      parts: [[{ text: "one", below: ["two"] }], "area"],
      caretIn: "one",
    });

    page.press("ArrowDown");

    expect(page.isAreaSelected()).toBe(false);
  });
});
