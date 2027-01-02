/** Checks how the reader handles headings and their contents. */
import { describe, expect, it } from "vitest";
import { EmptySpots } from "$/models/DataPage/reader/EmptySpots/EmptySpots.ts";
import { makeReaderDocument } from "$/models/DataPage/reader/makeReaderDocument/makeReaderDocument.ts";
import {
  makeParagraph,
  makeEmptySpot,
  makeHeading,
  makePage,
  readBlocks,
} from "$/models/DataPage/reader/makeReaderDocument/readerDocumentTestFixtures.ts";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";

describe("makeReaderDocument", () => {
  it("a heading over only empty spots goes", () => {
    const secondHeading = makeHeading({ level: 1, id: "Results" });
    const paragraph = makeParagraph("Results text");

    expect(
      readBlocks([
        makeHeading({ level: 1, id: "Summary" }),
        makeEmptySpot("spot"),
        secondHeading,
        paragraph,
      ]),
    ).toEqual([secondHeading, paragraph]);
  });

  it("a heading with a filled block under it stays", () => {
    const heading = makeHeading({ level: 1, id: "Summary" });
    const paragraph = makeParagraph("Summary text");

    expect(readBlocks([heading, makeEmptySpot("spot"), paragraph])).toEqual([
      heading,
      paragraph,
    ]);
  });

  it("a heading that never had anything under it stays", () => {
    const paragraph = makeParagraph("Summary text");
    const heading = makeHeading({ level: 1, id: "Thank you" });

    expect(readBlocks([paragraph, heading])).toEqual([paragraph, heading]);
  });

  it("a heading whose only subheading goes, goes too", () => {
    const paragraph = makeParagraph("Summary text");

    expect(
      readBlocks([
        paragraph,
        makeHeading({ level: 1, id: "Results" }),
        makeHeading({ level: 2, id: "Details" }),
        makeEmptySpot("spot"),
      ]),
    ).toEqual([paragraph]);
  });

  it.each([1, 2] as const)(
    "an omitted level-one heading still ends the preceding level-%i section",
    (level) => {
      const intro = makeParagraph("Intro");
      const heading = makeHeading({ level, id: "Summary" });

      expect(
        readBlocks([
          intro,
          heading,
          makeHeading({ level: 1, id: "Results" }),
          makeEmptySpot("spot"),
        ]),
      ).toEqual([intro, heading]);
    },
  );

  it("a subheading does not end its heading's part", () => {
    const heading = makeHeading({ level: 1, id: "Results" });
    const subheading = makeHeading({ level: 2, id: "Details" });
    const paragraph = makeParagraph("Details text");

    expect(
      readBlocks([heading, makeEmptySpot("spot"), subheading, paragraph]),
    ).toEqual([heading, subheading, paragraph]);
  });

  it("an empty heading does not cut off what readers see under the one before", () => {
    const heading = makeHeading({ level: 1, id: "Results" });
    const paragraph = makeParagraph("Results text");

    expect(
      readBlocks([
        heading,
        makeEmptySpot("spot"),
        {
          ...makeHeading({ level: 1, id: "empty-heading" }),
          content: [],
          hint: "Next part",
        },
        paragraph,
      ]),
    ).toEqual([heading, paragraph]);
  });

  it("a divider alone does not keep a heading", () => {
    const intro = makeParagraph("Intro");
    const divider = { type: "divider", id: "divider" } as const;
    const secondHeading = makeHeading({ level: 1, id: "Results" });
    const paragraph = makeParagraph("Results text");

    expect(
      readBlocks([
        intro,
        makeHeading({ level: 1, id: "Summary" }),
        makeEmptySpot("spot"),
        divider,
        secondHeading,
        paragraph,
      ]),
    ).toEqual([intro, divider, secondHeading, paragraph]);
  });

  it("a cleared line stays, and is no empty spot", () => {
    const paragraph = makeParagraph("Intro");
    const clearedLine = {
      type: "paragraph",
      id: "cleared",
      content: [],
    } satisfies DataPageDocument.TextBlock;
    const document = makePage([paragraph, clearedLine]);

    expect(makeReaderDocument(document).blocks).toEqual([
      paragraph,
      clearedLine,
    ]);
    expect(
      EmptySpots.getAll(document).filter(({ place }) => {
        return place === "block";
      }),
    ).toEqual([]);
  });

  it("a cleared heading does not keep the heading before its spot", () => {
    const paragraph = makeParagraph("Intro");
    const clearedHeading = {
      ...makeHeading({ level: 1, id: "cleared" }),
      content: [],
    };

    expect(
      readBlocks([
        paragraph,
        makeHeading({ level: 1, id: "Results" }),
        makeEmptySpot("spot"),
        clearedHeading,
      ]),
    ).toEqual([paragraph, clearedHeading]);
  });

  it("a cleared heading leaves a blank line before a spot that goes", () => {
    const paragraph = makeParagraph("Intro");
    const clearedHeading = {
      ...makeHeading({ level: 1, id: "cleared" }),
      content: [],
    };

    expect(
      readBlocks([paragraph, clearedHeading, makeEmptySpot("spot")]),
    ).toEqual([paragraph, clearedHeading]);
  });

  it("a cleared heading does not cut off what readers see under the one before", () => {
    const heading = makeHeading({ level: 1, id: "Results" });
    const clearedHeading = {
      ...makeHeading({ level: 1, id: "cleared" }),
      content: [],
    };
    const paragraph = makeParagraph("Results text");

    expect(
      readBlocks([heading, makeEmptySpot("spot"), clearedHeading, paragraph]),
    ).toEqual([heading, clearedHeading, paragraph]);
  });

  it("a cleared quote or list does not keep a heading over a spot", () => {
    const intro = makeParagraph("Intro");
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
    const secondHeading = makeHeading({ level: 1, id: "Results" });
    const paragraph = makeParagraph("Results text");

    expect(
      readBlocks([
        intro,
        makeHeading({ level: 1, id: "Summary" }),
        makeEmptySpot("spot"),
        clearedQuote,
        clearedList,
        secondHeading,
        paragraph,
      ]),
    ).toEqual([intro, clearedQuote, clearedList, secondHeading, paragraph]);
  });

  it("a quote that only has its source is something to read", () => {
    const heading = makeHeading({ level: 1, id: "Sources" });
    const quote = {
      type: "quote",
      id: "quote",
      content: [],
      cite: "WHO",
    } satisfies DataPageDocument.TextBlock;

    expect(readBlocks([heading, makeEmptySpot("spot"), quote])).toEqual([
      heading,
      quote,
    ]);
  });

  it("a quote with a source keeps its heading even when the quote still has a hint", () => {
    const heading = makeHeading({ level: 1, id: "Sources" });
    const quote = {
      type: "quote",
      id: "quote",
      content: [],
      cite: "WHO",
    } satisfies DataPageDocument.TextBlock;

    expect(
      readBlocks([
        heading,
        makeEmptySpot("spot"),
        { ...quote, hint: "A quote from your source" },
      ]),
    ).toEqual([heading, quote]);
  });
});
