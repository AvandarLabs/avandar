// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { Editor } from "@tiptap/core";
import { closeHistory, undo, undoDepth } from "@tiptap/pm/history";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { BlockActions } from "@/views/DataPageView/editor/BlockActions/BlockActions";
import { runBlockAction } from "@/views/DataPageView/editor/BlockActions/runBlockAction";
import { createArrangeKeys } from "@/views/DataPageView/editor/createArrangeKeys/createArrangeKeys";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import { createPageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import { startBlockDrag } from "@/views/DataPageView/editor/interactions/startBlockDrag";
import { selectDataPageBlock } from "@/views/DataPageView/editor/selectDataPageBlock";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { createSlashMenuExtension } from "@/views/DataPageView/editor/SlashMenu/createSlashMenuExtension";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";

vi.mock("@/views/DataPageView/editor/interactions/startBlockDrag", () => {
  return { startBlockDrag: vi.fn() };
});

const START = ["a", "b", "c", "d"];
const editors: Editor[] = [];

beforeAll(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
});

afterEach(() => {
  vi.mocked(startBlockDrag).mockClear();
  editors.splice(0).forEach((editor) => {
    editor.destroy();
  });
});

/** Four lines, with one edit in each of two of them that undo can take back. */
function _open() {
  const interactions = createPageInteractions();
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [
      ...createDataPageNodes(),
      DataPageUpkeep,
      createArrangeKeys({ interactions }),
      createSlashMenuExtension(),
    ],
    content: LayoutPages.make(START).toJSON(),
  });
  editors.push(editor);
  const { view } = editor;
  const find = (id: string) => {
    return LayoutPages.find(view.state.doc, id);
  };
  ["b", "c"].forEach((id) => {
    view.dispatch(closeHistory(view.state.tr.insertText("!", find(id) + 2)));
  });
  return {
    view,
    interactions,
    find,
    run: (id: string) => {
      const action = BlockActions.all.find((candidate) => {
        return candidate.id === id;
      })!;
      return runBlockAction({ view, interactions, action });
    },
    getLines: () => {
      return view.state.doc.children.map((node) => {
        return node.textContent;
      });
    },
    undoAll: () => {
      while (undoDepth(view.state) > 0) {
        undo(view.state, view.dispatch);
      }
    },
  };
}

describe("arranging blocks while the plus has a line open", () => {
  it.each(["moveUp", "moveDown", "duplicate", "delete", "placeBeside"])(
    "%s leaves nothing of the line, and undo goes all the way back",
    (id) => {
      const { view, find, run, getLines, undoAll } = _open();
      AddLine.open(view, find("b"));
      run(id);

      expect(getLines().join("")).not.toContain("/");
      undoAll();
      expect(getLines()).toEqual(START);
    },
  );

  it("still undoes a size that was changed before the line came and went", () => {
    const { view, find, run, undoAll } = _open();
    const getSpace = () => {
      return view.state.doc.nodeAt(find("c"))!.attrs.spaceAbove;
    };
    selectDataPageBlock(view, find("c"));
    run("moreSpace");
    expect(getSpace()).toBeGreaterThan(0);
    AddLine.open(view, find("b"));
    AddLine.close({ view });

    undoAll();
    expect(getSpace()).toBeNull();
  });

  it("does nothing to the block the caret was in before", () => {
    const { view, find, run, getLines } = _open();
    AddLine.open(view, find("b"));

    expect(run("delete")).toBe(false);
    expect(getLines()).toEqual(["a", "b!", "c!", "d"]);
  });

  it("still does what was asked to another block", () => {
    const { view, find, run, getLines, undoAll } = _open();
    AddLine.open(view, find("b"));
    selectDataPageBlock(view, find("d"));

    expect(run("moveUp")).toBe(true);
    expect(getLines()).toEqual(["a", "b!", "d", "c!"]);
    undoAll();
    expect(getLines()).toEqual(START);
  });

  it("takes the line away before a drag, and drags the right block", () => {
    const { view, interactions, find, getLines } = _open();
    AddLine.open(view, find("b"));
    interactions.pressGrip({
      view,
      position: find("d"),
      event: new Event("pointerdown") as PointerEvent,
    });

    expect(getLines()).toEqual(["a", "b!", "c!", "d"]);
    expect(startBlockDrag).toHaveBeenCalledWith(
      expect.objectContaining({ position: find("d") }),
    );
  });

  it.each([false, true])(
    "opens the menu only for a surviving target: %s",
    (survives) => {
      const { view, interactions, find } = _open();
      AddLine.open(view, find("b"));
      if (survives) {
        selectDataPageBlock(view, find("d"));
      }
      view.dom.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "/",
          ctrlKey: true,
          cancelable: true,
        }),
      );
      expect(interactions.getSnapshot().isMenuOpen).toBe(survives);
      if (survives) {
        expect(view.state.selection.from).toBe(find("d"));
      }
    },
  );

  it("does not drag the line itself", () => {
    const { view, interactions, find, getLines } = _open();
    AddLine.open(view, find("b"));
    interactions.pressGrip({
      view,
      position: view.state.doc.resolve(view.state.selection.from).before(),
      event: new Event("pointerdown") as PointerEvent,
    });

    expect(getLines()).toEqual(["a", "b!", "c!", "d"]);
    expect(startBlockDrag).not.toHaveBeenCalled();
  });
});
