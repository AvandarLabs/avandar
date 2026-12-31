import { getSchema } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

const schema = getSchema(createDataPageNodes());

function _makeText(id: string): DataPageDocument.CellBlock {
  return { type: "paragraph", id, content: [{ type: "text", text: id }] };
}

const BOX = { type: "container", id: "box", surface: "info" } as const;

function _makeRow(
  blocks: DataPageDocument.CellBlock[],
): DataPageDocument.RowBlock {
  return {
    type: "row",
    id: "row",
    columns: [
      { id: "left", width: 800, blocks },
      { id: "right", width: 400, blocks: [_makeText("b")] },
    ],
  };
}

/** A block as the editor holds it, checked against what may go where. */
function _open(block: DataPageDocument.Block): ProseMirrorNode {
  const node = schema.nodeFromJSON(DataPageEditorAdapter.toEditorBlock(block));
  node.check();
  return node;
}

describe("RowBlockAdapter", () => {
  it("opens a row as columns with blocks that can be edited", () => {
    const row = _open(_makeRow([_makeText("a")]));

    expect(row.toString()).toBe(
      'row(column(paragraph("a")), column(paragraph("b")))',
    );
    expect(row.child(0).attrs).toMatchObject({ id: "left", width: 800 });
  });
});

describe("ContainerBlockAdapter", () => {
  it("lets blocks stand side by side in a box on the page", () => {
    const box = _open({ ...BOX, blocks: [_makeRow([_makeText("a")])] });

    expect(box.toString()).toBe(
      'container(row(column(paragraph("a")), column(paragraph("b"))))',
    );
  });

  it("opens a box in a column as one that holds no rows", () => {
    const row = _open(_makeRow([{ ...BOX, blocks: [_makeText("a")] }]));

    expect(row.child(0).toString()).toBe(
      'column(cellContainer(paragraph("a")))',
    );
  });
});
