// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import { getDataPageBlockPosition } from "@/views/DataPageView/editor/getDataPageBlockPosition";
import { removeDataPageBlock } from "@/views/DataPageView/editor/removeDataPageBlock";
import { BlockFit } from "@/views/DataPageView/layout/BlockMoves/BlockFit";
import type { Json } from "$/types/database.types";

/** A row in a column, which this version keeps and cannot read there. */
const STORED_ROW: DataPageDocument.Block = {
  type: "row",
  id: "stored",
  columns: ["left", "right"].map((id) => {
    return {
      id,
      width: 600,
      blocks: [{ type: "divider", id: `${id}-line` }],
    };
  }),
};

let editor: Editor | undefined;

afterEach(() => {
  editor?.destroy();
});

/** Opens a row of a paragraph and, beside it, the row nobody can read. */
function _open(): Editor {
  const document_: DataPageDocument.T = {
    ...DataPageDocument.makeEmpty(),
    blocks: [
      {
        type: "row",
        id: "row",
        columns: [
          {
            id: "a",
            width: 400,
            blocks: [{ type: "paragraph", id: "text", content: [] }],
          },
          {
            id: "b",
            width: 800,
            blocks: [
              {
                type: "unknown",
                raw: STORED_ROW as Json,
              },
            ],
          },
        ],
      },
    ],
  };
  return new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), DataPageUpkeep],
    content: DataPageEditorAdapter.toEditor(document_),
  });
}

describe("PageRows", () => {
  it("keeps the row of a block that could not be saved outside it", () => {
    editor = _open();
    editor.commands.setTextSelection(3);
    const { tr, selection } = editor.state;
    removeDataPageBlock(tr, getDataPageBlockPosition(selection)!);
    editor.view.dispatch(tr);

    const page = DataPageEditorAdapter.fromEditor(editor.getJSON());
    expect(DataPageDocument.getStorageProblems(page)).toEqual([]);
    expect(page.blocks).toMatchObject([
      {
        type: "row",
        columns: [
          { id: "b", width: 600, blocks: [{ type: "unknown" }] },
          { width: 600, blocks: [{ type: "paragraph", content: [] }] },
        ],
      },
    ]);
  });

  it("does not let such a block out of its column", () => {
    editor = _open();
    const { doc } = editor.state;
    const column = doc.child(0).child(1);

    expect(
      BlockFit.fitBlock({ node: column.child(0), parent: doc, origin: column }),
    ).toBeUndefined();
  });
});
