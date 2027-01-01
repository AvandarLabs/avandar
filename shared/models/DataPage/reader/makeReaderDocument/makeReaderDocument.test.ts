/** Checks which parts of a data page reach its readers. */
import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import { makeRandomDataPage } from "$/models/DataPage/DataPageDocument/fixtures/makeRandomDataPage.ts";
import { EmptySpots } from "$/models/DataPage/reader/EmptySpots/EmptySpots.ts";
import { makeReaderDocument } from "./makeReaderDocument.ts";

function _text(text: string): DataPageDocument.Inline[] {
  return [{ type: "text", text }];
}

function _paragraph(id: string): DataPageDocument.TextBlock {
  return { type: "paragraph", id, content: _text(id) };
}

function _spot(id: string): DataPageDocument.TextBlock {
  return { type: "paragraph", id, content: [], hint: "Say what changed" };
}

function _heading(
  level: 1 | 2,
  id: string,
): Extract<DataPageDocument.TextBlock, { type: "heading" }> {
  return { type: "heading", id, level, content: _text(id) };
}

function _number(id: string, sql: string): DataPageDocument.GadgetBlock {
  return { type: "gadget", id, kind: "number", settings: { query: { sql } } };
}

function _row(
  columns: readonly DataPageDocument.CellBlock[][],
): DataPageDocument.RowBlock {
  return {
    type: "row",
    id: "row",
    columns: columns.map((blocks, index) => {
      return {
        id: `column-${index}`,
        width: DataPageDocument.WIDTH_UNITS / columns.length,
        blocks,
      };
    }),
  };
}

function _page(blocks: DataPageDocument.Block[]): DataPageDocument.T {
  return { ...DataPageDocument.makeEmpty(), blocks };
}

function _read(blocks: DataPageDocument.Block[]): DataPageDocument.Block[] {
  return makeReaderDocument(_page(blocks)).blocks;
}

describe("makeReaderDocument", () => {
  it("a heading over only empty spots goes", () => {
    const secondHeading = _heading(1, "Results");
    const paragraph = _paragraph("Results text");

    expect(
      _read([_heading(1, "Summary"), _spot("spot"), secondHeading, paragraph]),
    ).toEqual([secondHeading, paragraph]);
  });

  it("a heading with a filled block under it stays", () => {
    const heading = _heading(1, "Summary");
    const paragraph = _paragraph("Summary text");

    expect(_read([heading, _spot("spot"), paragraph])).toEqual([
      heading,
      paragraph,
    ]);
  });

  it("a heading that never had anything under it stays", () => {
    const paragraph = _paragraph("Summary text");
    const heading = _heading(1, "Thank you");

    expect(_read([paragraph, heading])).toEqual([paragraph, heading]);
  });

  it("a heading whose only subheading goes, goes too", () => {
    const paragraph = _paragraph("Summary text");

    expect(
      _read([
        paragraph,
        _heading(1, "Results"),
        _heading(2, "Details"),
        _spot("spot"),
      ]),
    ).toEqual([paragraph]);
  });

  it.each([1, 2] as const)(
    "an omitted level-one heading still ends the preceding level-%i section",
    (level) => {
      const intro = _paragraph("Intro");
      const heading = _heading(level, "Summary");

      expect(
        _read([intro, heading, _heading(1, "Results"), _spot("spot")]),
      ).toEqual([intro, heading]);
    },
  );

  it("a subheading does not end its heading's part", () => {
    const heading = _heading(1, "Results");
    const subheading = _heading(2, "Details");
    const paragraph = _paragraph("Details text");

    expect(_read([heading, _spot("spot"), subheading, paragraph])).toEqual([
      heading,
      subheading,
      paragraph,
    ]);
  });

  it("an empty heading does not cut off what readers see under the one before", () => {
    const heading = _heading(1, "Results");
    const paragraph = _paragraph("Results text");

    expect(
      _read([
        heading,
        _spot("spot"),
        { ..._heading(1, "empty-heading"), content: [], hint: "Next part" },
        paragraph,
      ]),
    ).toEqual([heading, paragraph]);
  });

  it("a divider alone does not keep a heading", () => {
    const intro = _paragraph("Intro");
    const divider = { type: "divider", id: "divider" } as const;
    const secondHeading = _heading(1, "Results");
    const paragraph = _paragraph("Results text");

    expect(
      _read([
        intro,
        _heading(1, "Summary"),
        _spot("spot"),
        divider,
        secondHeading,
        paragraph,
      ]),
    ).toEqual([intro, divider, secondHeading, paragraph]);
  });

  it("a cleared line stays, and is no empty spot", () => {
    const paragraph = _paragraph("Intro");
    const clearedLine = {
      type: "paragraph",
      id: "cleared",
      content: [],
    } satisfies DataPageDocument.TextBlock;
    const document = _page([paragraph, clearedLine]);

    expect(makeReaderDocument(document).blocks).toEqual([paragraph, clearedLine]);
    expect(
      EmptySpots.getAll(document).filter(({ place }) => {
        return place === "block";
      }),
    ).toEqual([]);
  });

  it("a cleared heading does not keep the heading before its spot", () => {
    const paragraph = _paragraph("Intro");
    const clearedHeading = { ..._heading(1, "cleared"), content: [] };

    expect(
      _read([paragraph, _heading(1, "Results"), _spot("spot"), clearedHeading]),
    ).toEqual([paragraph, clearedHeading]);
  });

  it("a cleared heading leaves a blank line before a spot that goes", () => {
    const paragraph = _paragraph("Intro");
    const clearedHeading = { ..._heading(1, "cleared"), content: [] };

    expect(_read([paragraph, clearedHeading, _spot("spot")])).toEqual([
      paragraph,
      clearedHeading,
    ]);
  });

  it("a cleared heading does not cut off what readers see under the one before", () => {
    const heading = _heading(1, "Results");
    const clearedHeading = { ..._heading(1, "cleared"), content: [] };
    const paragraph = _paragraph("Results text");

    expect(_read([heading, _spot("spot"), clearedHeading, paragraph])).toEqual([
      heading,
      clearedHeading,
      paragraph,
    ]);
  });

  it("a cleared quote or list does not keep a heading over a spot", () => {
    const intro = _paragraph("Intro");
    const clearedQuote = {
      type: "quote",
      id: "cleared-quote",
      content: [],
    } satisfies DataPageDocument.TextBlock;
    const clearedList = {
      type: "list",
      id: "cleared-list",
      list: { ordered: false, items: [{ content: [] }] },
    } satisfies DataPageDocument.TextBlock;
    const secondHeading = _heading(1, "Results");
    const paragraph = _paragraph("Results text");

    expect(
      _read([
        intro,
        _heading(1, "Summary"),
        _spot("spot"),
        clearedQuote,
        clearedList,
        secondHeading,
        paragraph,
      ]),
    ).toEqual([intro, clearedQuote, clearedList, secondHeading, paragraph]);
  });

  it("a quote that only has its source is something to read", () => {
    const heading = _heading(1, "Sources");
    const quote = {
      type: "quote",
      id: "quote",
      content: [],
      cite: "WHO",
    } satisfies DataPageDocument.TextBlock;

    expect(_read([heading, _spot("spot"), quote])).toEqual([heading, quote]);
  });

  it("a quote with a source keeps its heading even when the quote still has a hint", () => {
    const heading = _heading(1, "Sources");
    const quote = {
      type: "quote",
      id: "quote",
      content: [],
      cite: "WHO",
    } satisfies DataPageDocument.TextBlock;

    expect(
      _read([
        heading,
        _spot("spot"),
        { ...quote, hint: "A quote from your source" },
      ]),
    ).toEqual([heading, quote]);
  });

  it("neighbors widen", () => {
    const first = _number("first", "SELECT 1");
    const last = _number("last", "SELECT 2");
    const row = _row([[first], [_number("unconfigured", "")], [last]]);

    expect(_read([row])).toEqual([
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
    const paragraph = _paragraph("Results text");

    expect(_read([_row([[paragraph], [_spot("spot")]])])).toEqual([paragraph]);
  });

  it("a column of blank lines keeps its place", () => {
    const row = _row([
      [_paragraph("Results text")],
      [{ type: "paragraph", id: "blank", content: [] }],
    ]);

    expect(_read([row])).toEqual([row]);
  });

  it("a column with a spot and a blank line counts as empty", () => {
    const paragraph = _paragraph("Results text");
    const row = _row([
      [paragraph],
      [_spot("spot"), { type: "paragraph", id: "blank", content: [] }],
    ]);

    expect(_read([row])).toEqual([paragraph]);
  });

  it("a heading in a column goes with the spot under it", () => {
    const paragraph = _paragraph("Intro");
    const row = _row([
      [paragraph],
      [_heading(2, "Results"), _number("unconfigured", "")],
    ]);

    expect(_read([row])).toEqual([paragraph]);
  });

  it("a heading alone in a column stays", () => {
    const row = _row([[_heading(2, "Results")], [_paragraph("Intro")]]);

    expect(_read([row])).toEqual([row]);
  });

  it("a row of only spots goes, and its heading", () => {
    const paragraph = _paragraph("Intro");
    const row = _row([[_spot("spot")], [_number("unconfigured", "")]]);

    expect(_read([paragraph, _heading(1, "Results"), row])).toEqual([paragraph]);
  });

  it("a box of only spots goes with its title", () => {
    const paragraph = _paragraph("Intro");
    const box = {
      type: "container",
      id: "box",
      surface: "card",
      title: "Numbers",
      blocks: [_spot("spot")],
    } satisfies DataPageDocument.ContainerBlock;

    expect(_read([paragraph, box])).toEqual([paragraph]);
  });

  it("a box with only a title it was given stays", () => {
    const box = {
      type: "container",
      id: "box",
      surface: "card",
      title: "Numbers",
      blocks: [{ type: "paragraph", id: "blank", content: [] }],
    } satisfies DataPageDocument.ContainerBlock;

    expect(_read([box])).toEqual([box]);
  });

  it("a canvas of only spots goes", () => {
    const paragraph = _paragraph("Intro");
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
          blocks: [_spot("spot")],
        },
      ],
    } satisfies DataPageDocument.CanvasBlock;

    expect(_read([paragraph, canvas])).toEqual([paragraph]);
  });

  it("a block this version cannot read goes", () => {
    const paragraph = _paragraph("Intro");
    const unknownBlock = {
      type: "unknown",
      raw: { type: "timeline", id: "future" },
    } as const;

    expect(_read([paragraph, unknownBlock])).toEqual([paragraph]);
  });

  it("a list loses only its empty entries", () => {
    const list = {
      type: "list",
      id: "list",
      list: {
        ordered: false,
        items: [
          { content: _text("One") },
          { content: [], hint: "Next step" },
          {
            content: [],
            hint: "Parent",
            lists: [
              {
                ordered: false,
                items: [{ content: _text("Nested"), hint: "Nested item" }],
              },
            ],
          },
        ],
      },
    } satisfies DataPageDocument.TextBlock;

    expect(_read([list])).toEqual([
      {
        ...list,
        list: {
          ordered: false,
          items: [
            { content: _text("One") },
            {
              content: [],
              lists: [{ ordered: false, items: [{ content: _text("Nested") }] }],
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

    expect(_read([_heading(1, "Results"), list])).toEqual([
      { ...list, list: { ...list.list, items: [blankEntry] } },
    ]);
  });

  it("neighbors widen when a list in the middle column loses a nested entry and only blank entries remain", () => {
    const first = _paragraph("First");
    const last = _paragraph("Last");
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
    const row = _row([[first], [list], [last]]);

    expect(_read([row])).toEqual([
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
    const heading = _heading(1, "Results");
    const entry = {
      content: [],
      lists: [{ ordered: false, items: [{ content: [] }] }],
    } satisfies DataPageDocument.ListItem;
    const list = {
      type: "list",
      id: "list",
      list: { ordered: false, items: [{ ...entry, hint: "Step" }] },
    } satisfies DataPageDocument.TextBlock;

    expect(_read([heading, list])).toEqual([
      heading,
      { ...list, list: { ...list.list, items: [entry] } },
    ]);
  });

  it("a page of only spots is one blank line", () => {
    expect(_read([_spot("spot")])).toMatchObject([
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

  it.each(Array.from({ length: 500 }, (_, index) => {
    return index + 1;
  }))(
    "page %i stays a valid page without empty spots",
    (seed) => {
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
    },
  );
});
