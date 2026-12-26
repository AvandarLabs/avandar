import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import type { Json } from "$/types/database.types.ts";

const PARAGRAPH: DataPageDocument.TextBlock = {
  type: "paragraph",
  id: "p1",
  content: [{ type: "text", text: "Cases fell in May." }],
};

describe("DataPageDocument.getStorageProblems", () => {
  it("detects an inner id collision hidden behind an undefined extra key before saving", () => {
    const raw: Json = {
      type: "container",
      id: "b",
      surface: "card",
      unused: undefined,
      blocks: [{ type: "divider", id: "x" }],
    };
    const document: DataPageDocument.T = {
      ...DataPageDocument.makeEmpty(),
      blocks: [
        { type: "unknown", raw },
        { type: "divider", id: "x" },
      ],
    };

    expect(DataPageDocument.getStorageProblems(document)).toEqual([
      ": Id x is repeated",
    ]);
  });

  it("treats undefined extra keys as absent while locking defined extra keys", () => {
    const empty = DataPageDocument.toJson(
      DataPageDocument.makeEmpty(),
    ) as object;
    const withUndefinedExtra = {
      type: "divider",
      id: "d1",
      extra: undefined,
    };
    const withDefinedExtra = { type: "divider", id: "d2", extra: "red" };

    const read = DataPageDocument.fromJson({
      ...empty,
      blocks: [withUndefinedExtra, withDefinedExtra],
    });
    expect(read.status).toBe("ready");
    if (read.status !== "ready") {
      throw new Error("Expected a readable page");
    }
    expect(read.document.blocks).toEqual([
      { type: "divider", id: "d1" },
      { type: "unknown", raw: withDefinedExtra },
    ]);

    const lockedDoc: DataPageDocument.T = {
      ...DataPageDocument.makeEmpty(),
      blocks: [{ type: "unknown", raw: withUndefinedExtra }],
    };
    expect(DataPageDocument.getStorageProblems(lockedDoc)).toEqual([
      expect.stringContaining("Block d1:"),
    ]);
  });

  it("accepts a picture union object whose unused branch is undefined", () => {
    const image: DataPageDocument.ImageBlock = {
      type: "image",
      id: "img1",
      alt: "",
      picture: Object.assign(
        { url: "https://example.org/a.png" },
        { fileId: undefined },
      ),
    };
    const document: DataPageDocument.T = {
      ...DataPageDocument.makeEmpty(),
      blocks: [image],
    };

    expect(DataPageDocument.getStorageProblems(document)).toEqual([]);
  });
  it("reports a page-level unknown block that would reopen as a row or canvas", () => {
    const rawRow: Json = {
      type: "row",
      id: "r",
      columns: [
        { id: "c1", width: 600, blocks: [{ type: "divider", id: "z" }] },
        { id: "c2", width: 600, blocks: [{ type: "divider", id: "y" }] },
      ],
    };
    const rawCanvas: Json = {
      type: "canvas",
      id: "canvas-1",
      height: 300,
      items: [],
    };
    const rowDoc: DataPageDocument.T = {
      ...DataPageDocument.makeEmpty(),
      blocks: [{ type: "unknown", raw: rawRow }],
    };
    const canvasDoc: DataPageDocument.T = {
      ...DataPageDocument.makeEmpty(),
      blocks: [{ type: "unknown", raw: rawCanvas }],
    };
    const unrecognizedDoc: DataPageDocument.T = {
      ...DataPageDocument.makeEmpty(),
      blocks: [{ type: "unknown", raw: { type: "timeline", id: "t1" } }],
    };

    expect(DataPageDocument.getStorageProblems(rowDoc)).toEqual([
      expect.stringContaining("Block r:"),
    ]);
    expect(DataPageDocument.getStorageProblems(canvasDoc)).toEqual([
      expect.stringContaining("Block canvas-1:"),
    ]);
    expect(DataPageDocument.getStorageProblems(unrecognizedDoc)).toEqual([]);
  });

  it("does not blame healthy children when a row fails validation or is misplaced", () => {
    const badRowDoc: DataPageDocument.T = {
      ...DataPageDocument.makeEmpty(),
      blocks: [
        {
          type: "row",
          id: "r",
          columns: [
            { id: "c1", width: 600, blocks: [PARAGRAPH] },
            {
              id: "c2",
              width: 500,
              blocks: [{ ...PARAGRAPH, id: "p2" }],
            },
          ],
        },
      ],
    };
    expect(DataPageDocument.getStorageProblems(badRowDoc)).toEqual([
      "Block r: columns: Column widths must add up to 1200",
    ]);

    const misplacedRow: DataPageDocument.RowBlock = JSON.parse(
      JSON.stringify({
        type: "row",
        id: "outer",
        columns: [
          {
            id: "c1",
            width: 600,
            blocks: [
              {
                type: "row",
                id: "inner",
                columns: [
                  { id: "ic1", width: 600, blocks: [PARAGRAPH] },
                  {
                    id: "ic2",
                    width: 600,
                    blocks: [{ ...PARAGRAPH, id: "p2" }],
                  },
                ],
              },
            ],
          },
          {
            id: "c2",
            width: 600,
            blocks: [{ type: "divider", id: "d1" }],
          },
        ],
      }),
    );
    const misplacedRowDoc: DataPageDocument.T = {
      ...DataPageDocument.makeEmpty(),
      blocks: [misplacedRow],
    };
    expect(DataPageDocument.getStorageProblems(misplacedRowDoc)).toEqual([
      "Block inner: a row cannot go here",
    ]);
  });

  it("reports both a bad container and a bad field on its inner block", () => {
    const badContainer: DataPageDocument.Block = JSON.parse(
      JSON.stringify({
        type: "container",
        id: "c",
        surface: "marble",
        blocks: [{ type: "paragraph", id: "p1", content: [], spaceAbove: 1.5 }],
      }),
    );
    const document: DataPageDocument.T = {
      ...DataPageDocument.makeEmpty(),
      blocks: [badContainer],
    };

    expect(DataPageDocument.getStorageProblems(document)).toEqual([
      expect.stringMatching(/^Block c: surface: /),
      expect.stringMatching(/^Block p1: spaceAbove: /),
    ]);
  });
});
