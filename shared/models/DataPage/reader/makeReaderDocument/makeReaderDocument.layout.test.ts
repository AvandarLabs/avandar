/** Checks how the reader handles containers and page layout. */
import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import { makeRandomDataPage } from "$/models/DataPage/DataPageDocument/fixtures/makeRandomDataPage.ts";
import { EmptySpots } from "$/models/DataPage/reader/EmptySpots/EmptySpots.ts";
import { makeReaderDocument } from "$/models/DataPage/reader/makeReaderDocument/makeReaderDocument.ts";
import {
  makeInlineText,
  makeParagraph,
  makeEmptySpot,
  makeHeading,
  makeNumberBlock,
  makeRow,
  readBlocks,
} from "$/models/DataPage/reader/makeReaderDocument/readerDocumentTestFixtures.ts";

describe("makeReaderDocument", () => {
  it("neighbors widen", () => {
    const first = makeNumberBlock({ id: "first", sql: "SELECT 1" });
    const last = makeNumberBlock({ id: "last", sql: "SELECT 2" });
    const row = makeRow([
      [first],
      [makeNumberBlock({ id: "unconfigured", sql: "" })],
      [last],
    ]);

    expect(readBlocks([row])).toEqual([
      {
        ...row,
        columns: [
          { id: "column-0", width: 600, blocks: [first] },
          { id: "column-2", width: 600, blocks: [last] },
        ],
      },
    ]);
  });

  it("a row left with one column becomes its blocks", () => {
    const paragraph = makeParagraph("Results text");

    expect(
      readBlocks([makeRow([[paragraph], [makeEmptySpot("spot")]])]),
    ).toEqual([paragraph]);
  });

  it("a column of blank lines keeps its place", () => {
    const row = makeRow([
      [makeParagraph("Results text")],
      [{ type: "paragraph", id: "blank", content: [] }],
    ]);

    expect(readBlocks([row])).toEqual([row]);
  });

  it("a column with a spot and a blank line counts as empty", () => {
    const paragraph = makeParagraph("Results text");
    const row = makeRow([
      [paragraph],
      [makeEmptySpot("spot"), { type: "paragraph", id: "blank", content: [] }],
    ]);

    expect(readBlocks([row])).toEqual([paragraph]);
  });

  it("a heading in a column goes with the spot under it", () => {
    const paragraph = makeParagraph("Intro");
    const row = makeRow([
      [paragraph],
      [
        makeHeading({ level: 2, id: "Results" }),
        makeNumberBlock({ id: "unconfigured", sql: "" }),
      ],
    ]);

    expect(readBlocks([row])).toEqual([paragraph]);
  });

  it("a heading alone in a column stays", () => {
    const row = makeRow([
      [makeHeading({ level: 2, id: "Results" })],
      [makeParagraph("Intro")],
    ]);

    expect(readBlocks([row])).toEqual([row]);
  });

  it("a row of only spots goes, and its heading", () => {
    const paragraph = makeParagraph("Intro");
    const row = makeRow([
      [makeEmptySpot("spot")],
      [makeNumberBlock({ id: "unconfigured", sql: "" })],
    ]);

    expect(
      readBlocks([paragraph, makeHeading({ level: 1, id: "Results" }), row]),
    ).toEqual([paragraph]);
  });

  it("a box of only spots goes with its title", () => {
    const paragraph = makeParagraph("Intro");
    const box = {
      type: "container",
      id: "box",
      surface: "card",
      title: "Numbers",
      blocks: [makeEmptySpot("spot")],
    } satisfies DataPageDocument.ContainerBlock;

    expect(readBlocks([paragraph, box])).toEqual([paragraph]);
  });

  it("a box with only a title it was given stays", () => {
    const box = {
      type: "container",
      id: "box",
      surface: "card",
      title: "Numbers",
      blocks: [{ type: "paragraph", id: "blank", content: [] }],
    } satisfies DataPageDocument.ContainerBlock;

    expect(readBlocks([box])).toEqual([box]);
  });

  it("a canvas of only spots goes", () => {
    const paragraph = makeParagraph("Intro");
    const canvas = {
      type: "canvas",
      id: "canvas",
      height: 300,
      items: [
        {
          id: "item",
          x: 0,
          y: 0,
          width: 600,
          height: 200,
          blocks: [makeEmptySpot("spot")],
        },
      ],
    } satisfies DataPageDocument.CanvasBlock;

    expect(readBlocks([paragraph, canvas])).toEqual([paragraph]);
  });

  it("a block this version cannot read goes", () => {
    const paragraph = makeParagraph("Intro");
    const unknownBlock = {
      type: "unknown",
      raw: { type: "timeline", id: "future" },
    } as const;

    expect(readBlocks([paragraph, unknownBlock])).toEqual([paragraph]);
  });

  it("a list loses only its empty entries", () => {
    const list = {
      type: "list",
      id: "list",
      list: {
        ordered: false,
        items: [
          { content: makeInlineText("One") },
          { content: [], hint: "Next step" },
          {
            content: [],
            hint: "Parent",
            lists: [
              {
                ordered: false,
                items: [
                  { content: makeInlineText("Nested"), hint: "Nested item" },
                ],
              },
            ],
          },
        ],
      },
    } satisfies DataPageDocument.TextBlock;

    expect(readBlocks([list])).toEqual([
      {
        ...list,
        list: {
          ordered: false,
          items: [
            { content: makeInlineText("One") },
            {
              content: [],
              lists: [
                {
                  ordered: false,
                  items: [{ content: makeInlineText("Nested") }],
                },
              ],
            },
          ],
        },
      },
    ]);
  });

  it("a list left with a blank entry stays on the page without its heading", () => {
    const blankEntry = { content: [] };
    const list = {
      type: "list",
      id: "list",
      list: {
        ordered: false,
        items: [{ content: [], hint: "Step" }, blankEntry],
      },
    } satisfies DataPageDocument.TextBlock;

    expect(
      readBlocks([makeHeading({ level: 1, id: "Results" }), list]),
    ).toEqual([{ ...list, list: { ...list.list, items: [blankEntry] } }]);
  });

  it("neighbors widen when a list in the middle column loses a nested entry and only blank entries remain", () => {
    const first = makeParagraph("First");
    const last = makeParagraph("Last");
    const list = {
      type: "list",
      id: "list",
      list: {
        ordered: false,
        items: [
          {
            content: [],
            lists: [
              {
                ordered: false,
                items: [{ content: [], hint: "Step" }, { content: [] }],
              },
            ],
          },
        ],
      },
    } satisfies DataPageDocument.TextBlock;
    const row = makeRow([[first], [list], [last]]);

    expect(readBlocks([row])).toEqual([
      {
        ...row,
        columns: [
          { id: "column-0", width: 600, blocks: [first] },
          { id: "column-2", width: 600, blocks: [last] },
        ],
      },
    ]);
  });

  it("a heading stays when a surviving blank list entry only loses its hint", () => {
    const heading = makeHeading({ level: 1, id: "Results" });
    const entry = {
      content: [],
      lists: [{ ordered: false, items: [{ content: [] }] }],
    } satisfies DataPageDocument.ListItem;
    const list = {
      type: "list",
      id: "list",
      list: { ordered: false, items: [{ ...entry, hint: "Step" }] },
    } satisfies DataPageDocument.TextBlock;

    expect(readBlocks([heading, list])).toEqual([
      heading,
      { ...list, list: { ...list.list, items: [entry] } },
    ]);
  });

  it("a page of only spots is one blank line", () => {
    expect(readBlocks([makeEmptySpot("spot")])).toMatchObject([
      { type: "paragraph", content: [] },
    ]);
  });

  it("header parts that are still empty go", () => {
    const document = {
      ...DataPageDocument.makeEmpty(),
      header: {
        title: "Results",
        subtitle: "",
        author: " ",
        date: "2026-01-02",
        cover: { picture: null, alt: "" },
        logo: { picture: { url: "https://example.org/logo.png" }, alt: "Logo" },
      },
    };

    expect(makeReaderDocument(document).header).toEqual({
      title: "Results",
      date: "2026-01-02",
      logo: document.header.logo,
    });
  });

  it.each(
    Array.from({ length: 500 }, (_, index) => {
      return index + 1;
    }),
  )("page %i stays a valid page without empty spots", (seed) => {
    const document = makeRandomDataPage({ seed });
    const before = structuredClone(document);
    const readerDocument = makeReaderDocument(document);

    expect(document).toEqual(before);
    expect(DataPageDocument.getStorageProblems(readerDocument)).toEqual([]);
    expect(
      EmptySpots.getAll(readerDocument).filter(({ place }) => {
        return place === "block";
      }),
    ).toEqual([]);
  });
});
