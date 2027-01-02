/** Checks how the reader handles headings and their contents. */
import { describe, expect, it } from "vitest";
import { EmptySpots } from "$/models/DataPage/reader/EmptySpots/EmptySpots.ts";
import { ReaderDocumentTestFixtures } from "$/models/DataPage/reader/makeReaderDocument/__tests__/ReaderDocumentTestFixtures.ts";
import { makeReaderDocument } from "$/models/DataPage/reader/makeReaderDocument/makeReaderDocument.ts";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";

describe("makeReaderDocument", () => {
  it("a heading over only empty spots goes", () => {
    const secondHeading = ReaderDocumentTestFixtures.makeHeading({
      level: 1,
      id: "Results",
    });
    const paragraph = ReaderDocumentTestFixtures.makeParagraph("Results text");

    expect(
      ReaderDocumentTestFixtures.readBlocks([
        ReaderDocumentTestFixtures.makeHeading({ level: 1, id: "Summary" }),
        ReaderDocumentTestFixtures.makeEmptySpot("spot"),
        secondHeading,
        paragraph,
      ]),
    ).toEqual([secondHeading, paragraph]);
  });

  it("a heading with a filled block under it stays", () => {
    const heading = ReaderDocumentTestFixtures.makeHeading({
      level: 1,
      id: "Summary",
    });
    const paragraph = ReaderDocumentTestFixtures.makeParagraph("Summary text");

    expect(
      ReaderDocumentTestFixtures.readBlocks([
        heading,
        ReaderDocumentTestFixtures.makeEmptySpot("spot"),
        paragraph,
      ]),
    ).toEqual([heading, paragraph]);
  });

  it("a heading that never had anything under it stays", () => {
    const paragraph = ReaderDocumentTestFixtures.makeParagraph("Summary text");
    const heading = ReaderDocumentTestFixtures.makeHeading({
      level: 1,
      id: "Thank you",
    });

    expect(ReaderDocumentTestFixtures.readBlocks([paragraph, heading])).toEqual(
      [paragraph, heading],
    );
  });

  it("a heading whose only subheading goes, goes too", () => {
    const paragraph = ReaderDocumentTestFixtures.makeParagraph("Summary text");

    expect(
      ReaderDocumentTestFixtures.readBlocks([
        paragraph,
        ReaderDocumentTestFixtures.makeHeading({ level: 1, id: "Results" }),
        ReaderDocumentTestFixtures.makeHeading({ level: 2, id: "Details" }),
        ReaderDocumentTestFixtures.makeEmptySpot("spot"),
      ]),
    ).toEqual([paragraph]);
  });

  it.each([1, 2] as const)(
    "an omitted level-one heading still ends the preceding level-%i section",
    (level) => {
      const intro = ReaderDocumentTestFixtures.makeParagraph("Intro");
      const heading = ReaderDocumentTestFixtures.makeHeading({
        level,
        id: "Summary",
      });

      expect(
        ReaderDocumentTestFixtures.readBlocks([
          intro,
          heading,
          ReaderDocumentTestFixtures.makeHeading({ level: 1, id: "Results" }),
          ReaderDocumentTestFixtures.makeEmptySpot("spot"),
        ]),
      ).toEqual([intro, heading]);
    },
  );

  it("a subheading does not end its heading's part", () => {
    const heading = ReaderDocumentTestFixtures.makeHeading({
      level: 1,
      id: "Results",
    });
    const subheading = ReaderDocumentTestFixtures.makeHeading({
      level: 2,
      id: "Details",
    });
    const paragraph = ReaderDocumentTestFixtures.makeParagraph("Details text");

    expect(
      ReaderDocumentTestFixtures.readBlocks([
        heading,
        ReaderDocumentTestFixtures.makeEmptySpot("spot"),
        subheading,
        paragraph,
      ]),
    ).toEqual([heading, subheading, paragraph]);
  });

  it("an empty heading does not cut off what readers see under the one before", () => {
    const heading = ReaderDocumentTestFixtures.makeHeading({
      level: 1,
      id: "Results",
    });
    const paragraph = ReaderDocumentTestFixtures.makeParagraph("Results text");

    expect(
      ReaderDocumentTestFixtures.readBlocks([
        heading,
        ReaderDocumentTestFixtures.makeEmptySpot("spot"),
        {
          ...ReaderDocumentTestFixtures.makeHeading({
            level: 1,
            id: "empty-heading",
          }),
          content: [],
          hint: "Next part",
        },
        paragraph,
      ]),
    ).toEqual([heading, paragraph]);
  });

  it("a divider alone does not keep a heading", () => {
    const intro = ReaderDocumentTestFixtures.makeParagraph("Intro");
    const divider = { type: "divider", id: "divider" } as const;
    const secondHeading = ReaderDocumentTestFixtures.makeHeading({
      level: 1,
      id: "Results",
    });
    const paragraph = ReaderDocumentTestFixtures.makeParagraph("Results text");

    expect(
      ReaderDocumentTestFixtures.readBlocks([
        intro,
        ReaderDocumentTestFixtures.makeHeading({ level: 1, id: "Summary" }),
        ReaderDocumentTestFixtures.makeEmptySpot("spot"),
        divider,
        secondHeading,
        paragraph,
      ]),
    ).toEqual([intro, divider, secondHeading, paragraph]);
  });

  it("a cleared line stays, and is no empty spot", () => {
    const paragraph = ReaderDocumentTestFixtures.makeParagraph("Intro");
    const clearedLine = {
      type: "paragraph",
      id: "cleared",
      content: [],
    } satisfies DataPageDocument.TextBlock;
    const document = ReaderDocumentTestFixtures.makePage([
      paragraph,
      clearedLine,
    ]);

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
    const paragraph = ReaderDocumentTestFixtures.makeParagraph("Intro");
    const clearedHeading = {
      ...ReaderDocumentTestFixtures.makeHeading({ level: 1, id: "cleared" }),
      content: [],
    };

    expect(
      ReaderDocumentTestFixtures.readBlocks([
        paragraph,
        ReaderDocumentTestFixtures.makeHeading({ level: 1, id: "Results" }),
        ReaderDocumentTestFixtures.makeEmptySpot("spot"),
        clearedHeading,
      ]),
    ).toEqual([paragraph, clearedHeading]);
  });

  it("a cleared heading leaves a blank line before a spot that goes", () => {
    const paragraph = ReaderDocumentTestFixtures.makeParagraph("Intro");
    const clearedHeading = {
      ...ReaderDocumentTestFixtures.makeHeading({ level: 1, id: "cleared" }),
      content: [],
    };

    expect(
      ReaderDocumentTestFixtures.readBlocks([
        paragraph,
        clearedHeading,
        ReaderDocumentTestFixtures.makeEmptySpot("spot"),
      ]),
    ).toEqual([paragraph, clearedHeading]);
  });

  it("a cleared heading does not cut off what readers see under the one before", () => {
    const heading = ReaderDocumentTestFixtures.makeHeading({
      level: 1,
      id: "Results",
    });
    const clearedHeading = {
      ...ReaderDocumentTestFixtures.makeHeading({ level: 1, id: "cleared" }),
      content: [],
    };
    const paragraph = ReaderDocumentTestFixtures.makeParagraph("Results text");

    expect(
      ReaderDocumentTestFixtures.readBlocks([
        heading,
        ReaderDocumentTestFixtures.makeEmptySpot("spot"),
        clearedHeading,
        paragraph,
      ]),
    ).toEqual([heading, clearedHeading, paragraph]);
  });

  it("a cleared quote or list does not keep a heading over a spot", () => {
    const intro = ReaderDocumentTestFixtures.makeParagraph("Intro");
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
    const secondHeading = ReaderDocumentTestFixtures.makeHeading({
      level: 1,
      id: "Results",
    });
    const paragraph = ReaderDocumentTestFixtures.makeParagraph("Results text");

    expect(
      ReaderDocumentTestFixtures.readBlocks([
        intro,
        ReaderDocumentTestFixtures.makeHeading({ level: 1, id: "Summary" }),
        ReaderDocumentTestFixtures.makeEmptySpot("spot"),
        clearedQuote,
        clearedList,
        secondHeading,
        paragraph,
      ]),
    ).toEqual([intro, clearedQuote, clearedList, secondHeading, paragraph]);
  });

  it("a quote that only has its source is something to read", () => {
    const heading = ReaderDocumentTestFixtures.makeHeading({
      level: 1,
      id: "Sources",
    });
    const quote = {
      type: "quote",
      id: "quote",
      content: [],
      cite: "WHO",
    } satisfies DataPageDocument.TextBlock;

    expect(
      ReaderDocumentTestFixtures.readBlocks([
        heading,
        ReaderDocumentTestFixtures.makeEmptySpot("spot"),
        quote,
      ]),
    ).toEqual([heading, quote]);
  });

  it("a quote with a source keeps its heading even when the quote still has a hint", () => {
    const heading = ReaderDocumentTestFixtures.makeHeading({
      level: 1,
      id: "Sources",
    });
    const quote = {
      type: "quote",
      id: "quote",
      content: [],
      cite: "WHO",
    } satisfies DataPageDocument.TextBlock;

    expect(
      ReaderDocumentTestFixtures.readBlocks([
        heading,
        ReaderDocumentTestFixtures.makeEmptySpot("spot"),
        { ...quote, hint: "A quote from your source" },
      ]),
    ).toEqual([heading, quote]);
  });
});
