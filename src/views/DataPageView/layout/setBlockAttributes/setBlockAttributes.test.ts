import { closeHistory, history, redo, undo } from "@tiptap/pm/history";
import { EditorState, NodeSelection } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import { setBlockAttributes } from "@/views/DataPageView/layout/setBlockAttributes/setBlockAttributes";
import type { Transaction } from "@tiptap/pm/state";

/** A page with a gadget below a line, both of which can be undone. */
function _open() {
  let state = EditorState.create({
    doc: LayoutPages.make(["a", "#b"]),
    plugins: [history()],
  });
  const dispatch = (tr: Transaction) => {
    state = state.apply(tr);
  };
  return {
    dispatch,
    edit: (change: (tr: Transaction) => void) => {
      const { tr } = state;
      change(tr);
      dispatch(tr);
    },
    getHeight: () => {
      return state.doc.lastChild!.attrs.height;
    },
    getGadgetPosition: () => {
      return LayoutPages.find(state.doc, "#b");
    },
    getSelection: () => {
      return state.selection;
    },
    undo: () => {
      undo(state, dispatch);
    },
    redo: () => {
      redo(state, dispatch);
    },
  };
}

describe("setBlockAttributes", () => {
  it("can be undone after a line came and went right above the block", () => {
    const page = _open();
    const position = page.getGadgetPosition();
    page.edit((tr) => {
      setBlockAttributes(closeHistory(tr), {
        position,
        attributes: { height: 500 },
      });
    });
    page.edit((tr) => {
      const line = tr.doc.type.schema.nodes.paragraph!.create();
      tr.insert(position, line).setMeta("addToHistory", false);
    });
    page.edit((tr) => {
      tr.delete(position, position + 2).setMeta("addToHistory", false);
    });

    page.undo();
    expect(page.getHeight()).toBeNull();
    page.redo();
    expect(page.getHeight()).toBe(500);
  });

  it("is forgotten when the block itself goes", () => {
    const page = _open();
    const position = page.getGadgetPosition();
    page.edit((tr) => {
      setBlockAttributes(closeHistory(tr), {
        position,
        attributes: { height: 500 },
      });
    });
    page.edit((tr) => {
      tr.delete(position, position + 1).setMeta("addToHistory", false);
    });

    expect(page.undo).not.toThrow();
  });

  it("keeps the block selected", () => {
    const page = _open();
    const position = page.getGadgetPosition();
    page.edit((tr) => {
      tr.setSelection(NodeSelection.create(tr.doc, position));
    });
    page.edit((tr) => {
      setBlockAttributes(tr, { position, attributes: { height: 500 } });
    });

    expect(page.getSelection()).toBeInstanceOf(NodeSelection);
    expect(page.getSelection().from).toBe(position);
  });
});
