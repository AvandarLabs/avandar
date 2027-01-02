/** Checks which authored blocks are omitted together. */
import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import { getLeftOutBlocks } from "$/models/DataPage/reader/getLeftOutBlocks/getLeftOutBlocks.ts";

describe("getLeftOutBlocks", () => {
  it("omits an empty box and canvas item without removing content in another item", () => {
    const heading = {
      type: "heading",
      id: "heading",
      level: 1,
      content: [{ type: "text", text: "Results" }],
    } satisfies DataPageDocument.TextBlock;
    const spot = {
      type: "paragraph",
      id: "spot",
      content: [],
      hint: "Result",
    } satisfies DataPageDocument.TextBlock;
    const blank = {
      type: "paragraph",
      id: "blank",
      content: [],
    } satisfies DataPageDocument.TextBlock;
    const box = {
      type: "container",
      id: "box",
      surface: "card",
      title: "Numbers",
      blocks: [heading, spot],
    } satisfies DataPageDocument.CellContainerBlock;
    const document = {
      ...DataPageDocument.makeEmpty(),
      blocks: [
        {
          type: "canvas",
          id: "canvas",
          height: 300,
          items: [
            {
              id: "first-area",
              x: 0,
              y: 0,
              width: 600,
              height: 200,
              blocks: [box, blank],
            },
            {
              id: "second-area",
              x: 600,
              y: 0,
              width: 600,
              height: 200,
              blocks: [
                {
                  type: "paragraph",
                  id: "intro",
                  content: [{ type: "text", text: "Introduction" }],
                },
              ],
            },
          ],
        },
      ],
    } satisfies DataPageDocument.T;

    expect(getLeftOutBlocks(document)).toEqual(
      new Set([spot, heading, box, blank]),
    );
  });
});
