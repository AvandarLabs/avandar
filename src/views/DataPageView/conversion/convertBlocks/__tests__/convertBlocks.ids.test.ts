/** Converts saved Puck text, pictures, and layouts. */

import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { makeColumns, makeParagraph } from "../../__tests__/makeAvaPageConfigs";
import { convertBlocks } from "../convertBlocks";
import type { GenericBlock } from "../../upgradeStoredConfig/upgradeStoredConfig";

function _paragraph(id: string): ReturnType<typeof makeParagraph> {
  return makeParagraph({ id });
}

function _convert(
  content: readonly GenericBlock[],
): ReturnType<typeof convertBlocks> {
  return convertBlocks({
    content,
    context: { isInsideColumn: false, ids: new Set() },
  });
}

describe("convertBlocks", () => {
  it("gives a repeated id a new one and says so", () => {
    const { blocks, changes } = _convert([
      _paragraph("same"),
      _paragraph("same"),
    ]);

    expect(blocks).toMatchObject([{ id: "same" }, { id: "same--2" }]);
    expect(changes).toEqual([
      {
        blockId: "same--2",
        previousBlockId: "same",
        previousBlockType: "ParagraphBlock",
        kind: "id_changed",
        detail: expect.any(String),
      },
    ]);
  });

  it("leaves a later block's saved id available when generating a column id", () => {
    const { blocks, changes } = _convert([
      makeColumns({ id: "r" }),
      _paragraph("r--c1"),
    ]);

    expect(blocks).toMatchObject([
      { type: "row", columns: [{ id: "r--c1--2" }, { id: "r--c2" }] },
      { type: "paragraph", id: "r--c1" },
    ]);
    expect(changes).toContainEqual({
      blockId: "r--c1--2",
      previousBlockId: "r--c1",
      kind: "id_changed",
      detail: expect.any(String),
    });
  });

  it("skips saved ids when repairing a duplicate", () => {
    const { blocks } = _convert([
      _paragraph("same"),
      _paragraph("same"),
      _paragraph("same--2"),
    ]);

    expect(blocks).toMatchObject([
      { id: "same" },
      { id: "same--3" },
      { id: "same--2" },
    ]);
  });

  it("keeps the ids of converted blocks and their columns in the caller's set", () => {
    const ids = new Set(["r--c1"]);
    const { blocks } = convertBlocks({
      content: [makeColumns({ id: "r", col1: [], col2: [_paragraph("b")] })],
      context: { isInsideColumn: false, ids },
    });

    const document = { ...DataPageDocument.makeEmpty(), blocks };
    expect(ids).toEqual(
      new Set(["r--c1", ...DataPageDocument.getIds(document)]),
    );
    expect(document.blocks).toMatchObject([
      { columns: [{ id: "r--c1--2" }, { id: "r--c2" }] },
    ]);
    expect(DataPageDocument.getStorageProblems(document)).toEqual([]);
  });
});
