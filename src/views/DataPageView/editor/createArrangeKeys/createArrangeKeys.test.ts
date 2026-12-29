// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { Editor } from "@tiptap/core";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { BlockActionRunner } from "@/views/DataPageView/editor/BlockActions/BlockActionRunner";
import { BlockGuards } from "@/views/DataPageView/editor/BlockGuards/BlockGuards";
import { createArrangeKeys } from "@/views/DataPageView/editor/createArrangeKeys/createArrangeKeys";
import { createBlockSelectionKeys } from "@/views/DataPageView/editor/createBlockSelectionKeys";
import { createPageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import type { LayoutPart } from "@/views/DataPageView/layout/fixtures/LayoutPages";

const editors: Editor[] = [];

beforeAll(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
});

afterEach(() => {
  editors.splice(0).forEach((editor) => {
    editor.destroy();
  });
});

function _open(parts: readonly LayoutPart[]) {
  const interactions = createPageInteractions();
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [
      ...createDataPageNodes(),
      BlockGuards,
      createArrangeKeys(interactions),
      createBlockSelectionKeys({
        onEnterGadget: () => {
          return false;
        },
      }),
    ],
    content: LayoutPages.make(parts).toJSON(),
  });
  editors.push(editor);
  return {
    editor,
    interactions,
    press: (key: string, modifiers: KeyboardEventInit = {}) => {
      editor.view.dom.dispatchEvent(
        new KeyboardEvent("keydown", { key, cancelable: true, ...modifiers }),
      );
    },
    putCaretIn: (id: string) => {
      editor.commands.setTextSelection(
        LayoutPages.find(editor.state.doc, id) + 1,
      );
    },
    describe: () => {
      return LayoutPages.describe(editor.state.doc);
    },
    getSelected: () => {
      return LayoutPages.getSelected(editor.state.selection);
    },
  };
}

describe("arranging from the keyboard", () => {
  it("moves the block around the caret with Alt and Shift", () => {
    const page = _open(["a", "b", "c"]);
    page.putCaretIn("b");

    page.press("ArrowDown", { altKey: true, shiftKey: true });

    expect(page.describe()).toEqual(["a", "c", "b"]);
    expect(page.interactions.getSnapshot().announcement.text).toBe(
      "Block 3 of 3",
    );
  });

  it("leaves multiple selected blocks unchanged and closes the menu", () => {
    const page = _open(["one", "two", "three"]);
    page.editor.commands.setTextSelection({ from: 2, to: 7 });
    expect(BlockActionRunner.getContext(page.editor.state)).toBeUndefined();
    page.press("ArrowDown", { altKey: true, shiftKey: true });
    page.press("/", { ctrlKey: true });
    expect(page.describe()).toEqual(["one", "two", "three"]);
    expect(page.interactions.getSnapshot().isMenuOpen).toBe(false);
  });

  it("moves a single-child box and keeps the caret in its text", () => {
    const page = _open(["a", "b", { box: ["note"] }, "z"]);
    page.putCaretIn("note");
    page.press("ArrowUp", { altKey: true, shiftKey: true });
    expect(page.describe()).toEqual(["a", { box: ["note"] }, "b", "z"]);
    expect(page.interactions.getSnapshot().announcement.text).toBe(
      "Block 2 of 4",
    );
    page.editor.commands.insertContent("!");
    expect(page.describe()).toEqual(["a", { box: ["!note"] }, "b", "z"]);
  });

  it("keeps typing and repeated keyboard moves inside the moved text", () => {
    const page = _open(["one", "two", "three"]);
    page.putCaretIn("three");
    page.press("ArrowUp", { altKey: true, shiftKey: true });
    page.editor.commands.insertContent("!");
    expect(page.describe()).toEqual(["one", "!three", "two"]);
    expect(page.interactions.getSnapshot().announcement.text).toBe(
      "Block 2 of 3",
    );
    page.press("ArrowUp", { altKey: true, shiftKey: true });
    expect(page.describe()).toEqual(["!three", "one", "two"]);
    expect(page.interactions.getSnapshot().announcement.text).toBe(
      "Block 1 of 3",
    );
  });

  it("moves an inner block in a multi-child box", () => {
    const page = _open(["a", { box: ["one", "two"] }, "z"]);
    page.putCaretIn("two");
    page.press("ArrowUp", { altKey: true, shiftKey: true });
    expect(page.describe()).toEqual(["a", { box: ["two", "one"] }, "z"]);
  });

  it("moves a selected block out of a single-child box", () => {
    const page = _open(["a", { box: ["note"] }, "z"]);
    page.putCaretIn("note");
    page.press("Escape");
    page.press("ArrowUp", { altKey: true, shiftKey: true });
    expect(page.describe()).toEqual(["a", "note", { box: [""] }, "z"]);
  });

  it("opens the menu with Shift+F10 only while a block is selected", () => {
    const page = _open(["a"]);
    page.putCaretIn("a");
    page.press("F10", { shiftKey: true });
    expect(page.interactions.getSnapshot().isMenuOpen).toBe(false);

    page.press("Escape");
    page.press("F10", { shiftKey: true });

    expect(page.interactions.getSnapshot().isMenuOpen).toBe(true);
  });

  it("opens the menu with Ctrl and / unless that needs Shift", () => {
    const page = _open(["a"]);
    page.putCaretIn("a");
    page.press("/", { ctrlKey: true, shiftKey: true });
    expect(page.interactions.getSnapshot().isMenuOpen).toBe(false);

    page.press("/", { ctrlKey: true });

    expect(page.interactions.getSnapshot().isMenuOpen).toBe(true);
    expect(page.getSelected()).toBe("a");
  });

  it("selects outwards with Escape and starts a line below with Enter", () => {
    const row: LayoutPart = { row: [["a"], ["b"]] };
    const page = _open([{ box: [row] }]);
    page.putCaretIn("b");

    page.press("Escape");
    expect(page.getSelected()).toBe("b");
    page.press("Escape");
    expect(page.getSelected()).toEqual(row);
    page.press("Escape");
    expect(page.getSelected()).toEqual({ box: [row] });
    page.press("Enter");

    expect(page.describe()).toEqual([{ box: [row] }, ""]);
  });
});
