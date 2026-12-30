// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { makeFullDataPage } from "$/models/DataPage/DataPageDocument/fixtures/makeFullDataPage";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { cleanPastedHtml } from "@/views/DataPageView/editor/cleanPastedHtml/cleanPastedHtml";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import { insertDataPageBlock } from "@/views/DataPageView/editor/insertDataPageBlock";
import type { Json } from "$/types/database.types";

const editors: Editor[] = [];

afterEach(() => {
  editors.splice(0).forEach((editor) => {
    editor.destroy();
  });
});

function _open(document_: DataPageDocument.T): Editor {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), DataPageUpkeep],
    content: DataPageEditorAdapter.toEditor(document_),
    editorProps: { transformPastedHTML: cleanPastedHtml },
  });
  editors.push(editor);
  return editor;
}

function _save(editor: Editor): DataPageDocument.T {
  return DataPageEditorAdapter.fromEditor(editor.getJSON());
}

describe("DataPageUpkeep carried blocks", () => {
  it("refuses insertion of a duplicate carried block", () => {
    const page = makeFullDataPage();
    const editor = _open(page);
    const locked = editor.$nodes("lockedBlock")![0]!;
    const block = locked.node.attrs.block as DataPageDocument.Block;
    const before = _save(editor);
    const { tr } = editor.state;
    expect(insertDataPageBlock(tr, { block, position: 0 })).toBeUndefined();
    editor.view.dispatch(tr);
    expect(_save(editor)).toEqual(before);
    expect(DataPageDocument.getStorageProblems(_save(editor))).toEqual([]);
  });

  it("refuses a copied row containing a carried block", () => {
    const page = makeFullDataPage();
    const row = page.blocks.find((block) => {
      return (
        block.type === "row" &&
        block.columns.some((column) => {
          return column.blocks.some((child) => {
            return child.type === "unknown";
          });
        })
      );
    })!;
    const editor = _open(page);
    const before = _save(editor);
    const { tr } = editor.state;
    expect(
      insertDataPageBlock(tr, { block: row, position: 0 }),
    ).toBeUndefined();
    editor.view.dispatch(tr);
    expect(_save(editor)).toEqual(before);
  });

  it("allows a new carried block with unique ids", () => {
    const editor = _open(DataPageDocument.makeEmpty());
    const block: DataPageDocument.Block = {
      type: "unknown",
      raw: { type: "future", id: "new" },
    };
    const { tr } = editor.state;
    expect(insertDataPageBlock(tr, { block, position: 0 })).toBe(0);
    editor.view.dispatch(tr);
    expect(_save(editor).blocks).toContainEqual(block);
    expect(DataPageDocument.getStorageProblems(_save(editor))).toEqual([]);
  });

  it("rejects a duplicate carried block when replacing an invalid blank", () => {
    const block: DataPageDocument.Block = {
      type: "unknown",
      raw: { type: "future", id: "carried" },
    };
    const editor = _open({
      ...DataPageDocument.makeEmpty(),
      blocks: [{ type: "paragraph", id: "blank", content: [] }, block],
    });
    const { tr } = editor.state;
    tr.setNodeAttribute(0, "spaceAbove", -1);
    expect(insertDataPageBlock(tr, { block, position: 0 })).toBeUndefined();
    editor.view.dispatch(tr);
    expect(
      _save(editor).blocks.filter((item) => {
        return item.type === "unknown";
      }),
    ).toHaveLength(1);
  });

  it("allows replacing a blank with a carried block using its id", () => {
    const editor = _open({
      ...DataPageDocument.makeEmpty(),
      blocks: [{ type: "paragraph", id: "same", content: [] }],
    });
    const block: DataPageDocument.Block = {
      type: "unknown",
      raw: { type: "future", id: "same" },
    };
    const { tr } = editor.state;
    expect(insertDataPageBlock(tr, { block, position: 0 })).toBe(0);
    editor.view.dispatch(tr);
    expect(_save(editor).blocks).toEqual([block]);
  });

  it("rejects a carried copy when the replaced blank shares its id", () => {
    const block: DataPageDocument.Block = {
      type: "unknown",
      raw: { type: "future", id: "same" },
    };
    const editor = _open({
      ...DataPageDocument.makeEmpty(),
      blocks: [{ type: "paragraph", id: "same", content: [] }, block],
    });
    const { tr } = editor.state;
    expect(insertDataPageBlock(tr, { block, position: 0 })).toBeUndefined();
    editor.view.dispatch(tr);
    expect(
      _save(editor).blocks.filter((item) => {
        return item.type === "unknown";
      }),
    ).toHaveLength(1);
  });

  it("rejects a carried gadget filter that conflicts with a page filter", () => {
    const page = makeFullDataPage();
    const filter = page.filters[0]!;
    const block: DataPageDocument.Block = {
      type: "unknown",
      raw: {
        type: "gadget",
        id: "locked-new",
        kind: "sample",
        settings: {},
        ownFilters: [filter],
      } as Json,
    };
    const editor = _open({
      ...page,
      blocks: [
        { type: "paragraph", id: "blank", content: [] },
        {
          type: "gadget",
          id: "editable",
          kind: "sample",
          settings: {},
          ownFilters: [filter],
        },
      ],
    });
    const { tr } = editor.state;
    tr.setNodeAttribute(0, "spaceAbove", 2);
    expect(insertDataPageBlock(tr, { block, position: 0 })).toBeUndefined();
    editor.view.dispatch(tr);
    expect(
      _save(editor).blocks.some((item) => {
        return item.type === "unknown";
      }),
    ).toBe(false);
    expect(DataPageDocument.getStorageProblems(_save(editor))).toEqual([]);
  });

  it("keeps the id of the original when a row above it goes away", () => {
    const text = (id: string): DataPageDocument.CellBlock => {
      return {
        type: "paragraph",
        id,
        content: [{ type: "text", text: id }],
      };
    };
    const editor = _open({
      ...DataPageDocument.makeEmpty(),
      blocks: [
        {
          type: "row",
          id: "row",
          columns: ["left", "right"].map((id) => {
            return { id: `column-${id}`, width: 600, blocks: [text(id)] };
          }),
        },
        text("original"),
      ],
    });
    const { tr, doc } = editor.state;
    const row = doc.child(0);
    tr.insert(0, doc.child(1));
    // Without its second column the row is no longer one.
    const copySize = doc.child(1).nodeSize;
    tr.delete(
      copySize + 1 + row.child(0).nodeSize,
      copySize + row.nodeSize - 1,
    );
    editor.view.dispatch(tr);

    const { blocks } = _save(editor);
    expect(blocks).toEqual([
      expect.objectContaining({ id: expect.not.stringMatching("original") }),
      expect.objectContaining({ id: "left" }),
      expect.objectContaining({ id: "original" }),
    ]);
  });
});
