/** Checks how the reader handles containers and page layout. */
import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import { makeRandomDataPage } from "$/models/DataPage/DataPageDocument/fixtures/makeRandomDataPage.ts";
import { EmptySpots } from "$/models/DataPage/reader/EmptySpots/EmptySpots.ts";
import { ReaderDocumentTestFixtures } from "$/models/DataPage/reader/makeReaderDocument/__tests__/ReaderDocumentTestFixtures.ts";
import { makeReaderDocument } from "$/models/DataPage/reader/makeReaderDocument/makeReaderDocument.ts";

describe("makeReaderDocument", () => {
  it("neighbors widen", () => {
    const first = ReaderDocumentTestFixtures.makeNumberBlock({
      id: "first",
      sql: "SELECT 1",
    });
    const last = ReaderDocumentTestFixtures.makeNumberBlock({
      id: "last",
      sql: "SELECT 2",
    });
    const row = ReaderDocumentTestFixtures.makeRow([
      [first],
      [
        ReaderDocumentTestFixtures.makeNumberBlock({
          id: "unconfigured",
          sql: "",
        }),
      ],
      [last],
    ]);

    expect(ReaderDocumentTestFixtures.readBlocks([row])).toEqual([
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
    const paragraph = ReaderDocumentTestFixtures.makeParagraph("Results text");

    expect(
      ReaderDocumentTestFixtures.readBlocks([
        ReaderDocumentTestFixtures.makeRow([
          [paragraph],
          [ReaderDocumentTestFixtures.makeEmptySpot("spot")],
        ]),
      ]),
    ).toEqual([paragraph]);
  });

  it("a column of blank lines keeps its place", () => {
    const row = ReaderDocumentTestFixtures.makeRow([
      [ReaderDocumentTestFixtures.makeParagraph("Results text")],
      [{ type: "paragraph", id: "blank", content: [] }],
    ]);

    expect(ReaderDocumentTestFixtures.readBlocks([row])).toEqual([row]);
  });

  it("a column with a spot and a blank line counts as empty", () => {
    const paragraph = ReaderDocumentTestFixtures.makeParagraph("Results text");
    const row = ReaderDocumentTestFixtures.makeRow([
      [paragraph],
      [
        ReaderDocumentTestFixtures.makeEmptySpot("spot"),
        { type: "paragraph", id: "blank", content: [] },
      ],
    ]);

    expect(ReaderDocumentTestFixtures.readBlocks([row])).toEqual([paragraph]);
  });

  it("a heading in a column goes with the spot under it", () => {
    const paragraph = ReaderDocumentTestFixtures.makeParagraph("Intro");
    const row = ReaderDocumentTestFixtures.makeRow([
      [paragraph],
      [
        ReaderDocumentTestFixtures.makeHeading({ level: 2, id: "Results" }),
        ReaderDocumentTestFixtures.makeNumberBlock({
          id: "unconfigured",
          sql: "",
        }),
      ],
    ]);

    expect(ReaderDocumentTestFixtures.readBlocks([row])).toEqual([paragraph]);
  });

  it("a heading alone in a column stays", () => {
    const row = ReaderDocumentTestFixtures.makeRow([
      [ReaderDocumentTestFixtures.makeHeading({ level: 2, id: "Results" })],
      [ReaderDocumentTestFixtures.makeParagraph("Intro")],
    ]);

    expect(ReaderDocumentTestFixtures.readBlocks([row])).toEqual([row]);
  });

  it("a row of only spots goes, and its heading", () => {
    const paragraph = ReaderDocumentTestFixtures.makeParagraph("Intro");
    const row = ReaderDocumentTestFixtures.makeRow([
      [ReaderDocumentTestFixtures.makeEmptySpot("spot")],
      [
        ReaderDocumentTestFixtures.makeNumberBlock({
          id: "unconfigured",
          sql: "",
        }),
      ],
    ]);

    expect(
      ReaderDocumentTestFixtures.readBlocks([
        paragraph,
        ReaderDocumentTestFixtures.makeHeading({ level: 1, id: "Results" }),
        row,
      ]),
    ).toEqual([paragraph]);
  });

  it("a box of only spots goes with its title", () => {
    const paragraph = ReaderDocumentTestFixtures.makeParagraph("Intro");
    const box = {
      type: "container",
      id: "box",
      surface: "card",
      title: "Numbers",
      blocks: [ReaderDocumentTestFixtures.makeEmptySpot("spot")],
    } satisfies DataPageDocument.ContainerBlock;

    expect(ReaderDocumentTestFixtures.readBlocks([paragraph, box])).toEqual([
      paragraph,
    ]);
  });

  it("a box with only a title it was given stays", () => {
    const box = {
      type: "container",
      id: "box",
      surface: "card",
      title: "Numbers",
      blocks: [{ type: "paragraph", id: "blank", content: [] }],
    } satisfies DataPageDocument.ContainerBlock;

    expect(ReaderDocumentTestFixtures.readBlocks([box])).toEqual([box]);
  });

  it("a canvas of only spots goes", () => {
    const paragraph = ReaderDocumentTestFixtures.makeParagraph("Intro");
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
          blocks: [ReaderDocumentTestFixtures.makeEmptySpot("spot")],
        },
      ],
    } satisfies DataPageDocument.CanvasBlock;

    expect(ReaderDocumentTestFixtures.readBlocks([paragraph, canvas])).toEqual([
      paragraph,
    ]);
  });

  it("a block this version cannot read goes", () => {
    const paragraph = ReaderDocumentTestFixtures.makeParagraph("Intro");
    const unknownBlock = {
      type: "unknown",
      raw: { type: "timeline", id: "future" },
    } as const;

    expect(
      ReaderDocumentTestFixtures.readBlocks([paragraph, unknownBlock]),
    ).toEqual([paragraph]);
  });

  it("a list loses only its empty entries", () => {
    const list = {
      type: "list",
      id: "list",
      list: {
        ordered: false,
        items: [
          { content: ReaderDocumentTestFixtures.makeInlineText("One") },
          { content: [], hint: "Next step" },
          {
            content: [],
            hint: "Parent",
            lists: [
              {
                ordered: false,
                items: [
                  {
                    content:
                      ReaderDocumentTestFixtures.makeInlineText("Nested"),
                    hint: "Nested item",
                  },
                ],
              },
            ],
          },
        ],
      },
    } satisfies DataPageDocument.TextBlock;

    expect(ReaderDocumentTestFixtures.readBlocks([list])).toEqual([
      {
        ...list,
        list: {
          ordered: false,
          items: [
            { content: ReaderDocumentTestFixtures.makeInlineText("One") },
            {
              content: [],
              lists: [
                {
                  ordered: false,
                  items: [
                    {
                      content:
                        ReaderDocumentTestFixtures.makeInlineText("Nested"),
                    },
                  ],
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
      ReaderDocumentTestFixtures.readBlocks([
        ReaderDocumentTestFixtures.makeHeading({ level: 1, id: "Results" }),
        list,
      ]),
    ).toEqual([{ ...list, list: { ...list.list, items: [blankEntry] } }]);
  });

  it("neighbors widen when a list in the middle column loses a nested entry and only blank entries remain", () => {
    const first = ReaderDocumentTestFixtures.makeParagraph("First");
    const last = ReaderDocumentTestFixtures.makeParagraph("Last");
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
    const row = ReaderDocumentTestFixtures.makeRow([[first], [list], [last]]);

    expect(ReaderDocumentTestFixtures.readBlocks([row])).toEqual([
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
    const heading = ReaderDocumentTestFixtures.makeHeading({
      level: 1,
      id: "Results",
    });
    const entry = {
      content: [],
      lists: [{ ordered: false, items: [{ content: [] }] }],
    } satisfies DataPageDocument.ListItem;
    const list = {
      type: "list",
      id: "list",
      list: { ordered: false, items: [{ ...entry, hint: "Step" }] },
    } satisfies DataPageDocument.TextBlock;

    expect(ReaderDocumentTestFixtures.readBlocks([heading, list])).toEqual([
      heading,
      { ...list, list: { ...list.list, items: [entry] } },
    ]);
  });

  it("a page of only spots is one blank line", () => {
    expect(
      ReaderDocumentTestFixtures.readBlocks([
        ReaderDocumentTestFixtures.makeEmptySpot("spot"),
      ]),
    ).toMatchObject([{ type: "paragraph", content: [] }]);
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
