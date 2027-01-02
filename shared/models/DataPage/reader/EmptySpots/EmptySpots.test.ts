/** Checks which page parts still need an author to fill them in. */
import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import { EmptySpots } from "$/models/DataPage/reader/EmptySpots/EmptySpots.ts";

describe("EmptySpots", () => {
  it("lists enabled empty header parts and nested blocks in reading order", () => {
    const document = {
      ...DataPageDocument.makeEmpty(),
      header: {
        title: "",
        subtitle: " ",
        author: "Author",
        cover: { picture: null, alt: "" },
      },
      blocks: [
        {
          type: "row",
          id: "row",
          columns: [
            {
              id: "left",
              width: 600,
              blocks: [
                {
                  type: "heading",
                  id: "heading",
                  level: 1,
                  hint: "Section heading",
                  content: [{ type: "hardBreak" }, { type: "text", text: " " }],
                },
                {
                  type: "paragraph",
                  id: "cleared",
                  content: [],
                },
              ],
            },
            {
              id: "right",
              width: 600,
              blocks: [
                {
                  type: "image",
                  id: "picture",
                  picture: null,
                  alt: "",
                },
                {
                  type: "gadget",
                  id: "number",
                  kind: "number",
                  settings: { query: { sql: "" } },
                },
              ],
            },
          ],
        },
        {
          type: "quote",
          id: "quote",
          content: [],
          hint: "Quotation",
        },
      ],
    } satisfies DataPageDocument.T;

    expect(EmptySpots.getAll(document)).toEqual([
      { place: "cover" },
      { place: "title" },
      { place: "subtitle" },
      { place: "block", blockId: "heading" },
      { place: "block", blockId: "picture" },
      { place: "block", blockId: "number" },
      { place: "block", blockId: "quote" },
    ]);
  });

  it("counts a list made entirely of hinted blank entries as one spot", () => {
    const document = {
      ...DataPageDocument.makeEmpty(),
      header: { title: "Results" },
      blocks: [
        {
          type: "list",
          id: "list",
          list: {
            ordered: false,
            items: [
              {
                content: [],
                hint: "Parent",
                lists: [
                  { ordered: false, items: [{ content: [], hint: "Child" }] },
                ],
              },
            ],
          },
        },
      ],
    } satisfies DataPageDocument.T;

    expect(EmptySpots.getAll(document)).toEqual([
      { place: "block", blockId: "list" },
    ]);
  });

  it("lists canvas spots by line and logical start without changing paint order", () => {
    const items = [
      { id: "bottom", x: 0, y: 240 },
      { id: "near-end", x: 600, y: 0 },
      { id: "near-start", x: 0, y: 32 },
      { id: "next-line", x: 0, y: 33 },
    ].map(({ id, x, y }): DataPageDocument.CanvasItem => {
      return {
        id,
        x,
        y,
        width: 600,
        height: 100,
        blocks: [{ type: "image", id: `image-${id}`, picture: null, alt: "" }],
      };
    });
    const document = {
      ...DataPageDocument.makeEmpty(),
      header: { title: "Results" },
      blocks: [{ type: "canvas", id: "canvas", height: 400, items }],
    } satisfies DataPageDocument.T;
    const before = structuredClone(document);

    expect(EmptySpots.getAll(document)).toEqual([
      { place: "block", blockId: "image-near-start" },
      { place: "block", blockId: "image-near-end" },
      { place: "block", blockId: "image-next-line" },
      { place: "block", blockId: "image-bottom" },
    ]);
    expect(document).toEqual(before);
    expect(DataPageDocument.getBlocks(document)).toEqual([
      document.blocks[0],
      ...items.flatMap(({ blocks }) => {
        return blocks;
      }),
    ]);
  });

  it("keeps treating a paragraph with text as filled while it has a hint", () => {
    expect(
      EmptySpots.isEmptySpot({
        type: "paragraph",
        id: "paragraph",
        content: [{ type: "text", text: "The results" }],
        hint: "Summary",
      }),
    ).toBe(false);
  });

  it("treats a list with a cleared entry as filled", () => {
    expect(
      EmptySpots.isEmptySpot({
        type: "list",
        id: "list",
        list: { ordered: false, items: [{ content: [] }] },
      }),
    ).toBe(false);
  });

  it("counts a hinted quote with a whitespace-only source as an empty spot", () => {
    expect(
      EmptySpots.isEmptySpot({
        type: "quote",
        id: "quote",
        content: [],
        cite: "  ",
        hint: "A quote from your source",
      }),
    ).toBe(true);
  });
});
