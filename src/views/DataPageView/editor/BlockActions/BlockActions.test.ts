// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { makeRandomDataPage } from "$/models/DataPage/DataPageDocument/fixtures/makeRandomDataPage";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { BlockActions } from "@/views/DataPageView/editor/BlockActions/BlockActions";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import { findLayoutBlocks } from "@/views/DataPageView/layout/fixtures/findLayoutBlocks";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import type { LayoutPart } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { EditorState } from "@tiptap/pm/state";

const RANDOM_PAGE_COUNT = 25;

const editors: Editor[] = [];

beforeAll(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
});

afterEach(() => {
  editors.splice(0).forEach((editor) => {
    editor.destroy();
  });
});

function _open(doc: ProseMirrorNode): EditorState {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), DataPageUpkeep],
    content: doc.toJSON(),
  });
  editors.push(editor);
  return editor.state;
}

function _select(options: { state: EditorState; position: number }) {
  const { state, position } = options;
  const selection = NodeSelection.create(state.doc, position);
  return {
    state: state.apply(state.tr.setSelection(selection)),
    position,
    node: selection.node,
  };
}

/** What the menu offers for one block of a page. */
function _getOffer(options: { parts: readonly LayoutPart[]; id: string }) {
  const { parts, id } = options;
  const state = _open(LayoutPages.make(parts));
  const position = LayoutPages.find(state.doc, id);
  const context = _select({ state, position });
  const getIds = (wanted: "enabled" | "disabled") => {
    return BlockActions.all.flatMap((action) => {
      return action.getState(context) === wanted ? [action.id] : [];
    });
  };
  return { enabled: getIds("enabled"), disabled: getIds("disabled") };
}

/**
 * Whether a block has the same block beside it. Two blocks that cannot be read
 * may have no id and be equal, and then changing places shows nothing.
 */
function _isBesideItsEqual(options: {
  state: EditorState;
  position: number;
}): boolean {
  const { state, position } = options;
  const { nodeBefore, nodeAfter } = state.doc.resolve(position);
  const nextNode = nodeAfter && state.doc.nodeAt(position + nodeAfter.nodeSize);
  return [nodeBefore, nextNode].some((neighbor) => {
    return nodeAfter !== null && neighbor?.eq(nodeAfter) === true;
  });
}

/** What goes wrong when each entry is chosen for one block. */
function _getProblems(options: {
  state: EditorState;
  position: number;
}): string[] {
  const context = _select(options);
  const { state } = context;
  return BlockActions.all.flatMap((action) => {
    const { tr } = state;
    const isAlreadyOn = action.isOn?.(context) === true;
    if (action.getState(context) !== "enabled" || isAlreadyOn) {
      return [];
    }
    action.apply(tr, context);
    const { doc } = state.apply(tr);
    doc.check();
    const problems = doc.eq(state.doc)
      ? _isBesideItsEqual(options)
        ? []
        : ["nothing changed"]
      : DataPageDocument.getStorageProblems(
          DataPageEditorAdapter.fromEditor(doc.toJSON()),
        );
    return problems.map((problem) => {
      return `${action.id} on ${context.node.type.name}: ${problem}`;
    });
  });
}

describe("BlockActions", () => {
  it("orders arrangement and look choices", () => {
    const equal = BlockActions.all.find((action) => {
      return action.id === "equalColumns";
    });
    const looks = BlockActions.all.filter((action) => {
      return action.group === "look";
    });
    expect(equal?.group).toBe("arrange");
    expect(
      looks.slice(0, 4).map((action) => {
        return action.id;
      }),
    ).toEqual(["look-info", "look-warning", "look-card", "look-none"]);
  });

  it("offers what fits a block, and greys out what would do nothing", () => {
    expect(_getOffer({ parts: ["a", "b"], id: "a" })).toEqual({
      enabled: ["moveDown", "moreSpace", "duplicate", "delete"],
      disabled: ["moveUp", "placeBeside", "lessSpace"],
    });
  });

  it("offers columns and sizes for a gadget in a row", () => {
    const { enabled, disabled } = _getOffer({
      parts: [{ row: [["a"], ["#b", "c"]] }],
      id: "#b",
    });

    expect(enabled).toContain("moveLeft");
    expect(enabled).toContain("widerColumn");
    expect(enabled).toContain("taller");
    expect(disabled).toEqual(
      expect.arrayContaining(["moveRight", "equalColumns"]),
    );
  });

  it("does not offer to copy what cannot be copied safely", () => {
    const { disabled } = _getOffer({ parts: ["?a", "b"], id: "?a" });

    expect(disabled).toContain("duplicate");
  });

  // Seconds of work, and more on a busy machine.
  it(
    "leaves a page that can be saved, whatever is chosen",
    { timeout: 30_000 },
    () => {
      const problems = Array.from({ length: RANDOM_PAGE_COUNT }, (_, seed) => {
        const page = makeRandomDataPage({ seed });
        const state = _open(LayoutPages.open(page));
        return findLayoutBlocks(state.doc).flatMap(([position]) => {
          return _getProblems({ state, position });
        });
      }).flat();

      expect(problems).toEqual([]);
    },
  );
});
