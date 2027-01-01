/** Converts saved Puck text, pictures, and layouts. */

import { assert, describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import {
  ALL_BLOCKS,
  makeCallout,
  makeCard,
  makeChart,
  makeCode,
  makeColumns,
  makeEmbed,
  makeFigure,
  makeFilter,
  makeHeading,
  makeList,
  makeMap,
  makeParagraph,
  makeQuote,
  makeSection,
  makeTable,
} from "../../__tests__/makeAvaPageConfigs";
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
  it("keeps a heading's displayed text and end alignment", () => {
    const { blocks } = _convert([
      makeHeading({ text: " A  B \r\n\nC ", align: "right", level: 3 }),
    ]);

    expect(blocks).toEqual([
      {
        type: "heading",
        id: "heading",
        level: 3,
        align: "end",
        content: [{ type: "text", text: "A B C" }],
      },
    ]);
  });

  it("keeps the displayed spacing and implicit alignment of a left-aligned paragraph", () => {
    const { blocks } = _convert([
      makeParagraph({ align: "left", text: "\u00a0A\t \nparagraph\u00a0" }),
    ]);

    expect(blocks).toEqual([
      {
        id: "paragraph",
        type: "paragraph",
        content: [{ type: "text", text: "\u00a0A paragraph\u00a0" }],
      },
    ]);
  });

  it("keeps the displayed quote and raw code while omitting blank metadata", () => {
    const { blocks } = _convert([
      makeQuote({ quote: " A\n\t quote ", cite: "  " }),
      makeCode({ code: "one\n  two", language: "\n" }),
    ]);

    expect(blocks).toEqual([
      {
        id: "quote",
        type: "quote",
        content: [{ type: "text", text: "A quote" }],
      },
      { id: "code", type: "code", code: "one\n  two" },
    ]);
  });

  it("preserves ordered items and drops a list without items", () => {
    const { blocks } = _convert([
      makeList({
        items: [{ text: " Collect\n  reports " }, { text: "Compare\ttotals" }],
      }),
      makeList({ id: "empty", items: [] }),
    ]);

    expect(blocks).toEqual([
      {
        id: "list",
        type: "list",
        list: {
          ordered: true,
          items: [
            { content: [{ type: "text", text: "Collect reports" }] },
            { content: [{ type: "text", text: "Compare totals" }] },
          ],
        },
      },
    ]);
  });

  it("keeps an HTTP picture address and its descriptive text", () => {
    const { blocks, changes } = _convert([
      makeFigure({ src: "http://example.org/map.png" }),
    ]);

    expect(blocks).toEqual([
      {
        type: "image",
        id: "figure",
        picture: { url: "http://example.org/map.png" },
        alt: "Map of counties",
        caption: "Reporting counties",
      },
    ]);
    expect(changes).toEqual([]);
  });

  it("keeps a picture with a non-web address as an empty spot", () => {
    const { blocks, changes } = _convert([
      makeFigure({ src: "file:///tmp/map.png" }),
    ]);

    expect(blocks).toMatchObject([{ type: "image", picture: null }]);
    expect(changes).toEqual([
      {
        blockId: "figure",
        kind: "web_address",
        detail: expect.stringContaining("file:///tmp/map.png"),
      },
    ]);
  });

  it("keeps a callout's tone, title and displayed paragraph", () => {
    const { blocks } = _convert([
      makeCallout({ body: " March  totals\nmay\tchange. " }),
    ]);

    expect(blocks).toMatchObject([
      {
        type: "container",
        surface: "info",
        title: "Provisional counts",
        blocks: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "March totals may change." }],
          },
        ],
      },
    ]);
  });

  it("keeps an empty titled card and drops an empty untitled one", () => {
    const { blocks } = _convert([
      makeCard({ id: "titled", content: [] }),
      makeCard({ id: "untitled", title: "  ", content: [makeFilter()] }),
    ]);

    expect(blocks).toEqual([
      {
        type: "container",
        id: "titled",
        surface: "card",
        title: "Case totals",
        blocks: [{ type: "paragraph", id: expect.any(String), content: [] }],
      },
    ]);
  });

  it.each([
    { label: "missing", props: { text: "Saved text", align: "left" } },
    {
      label: "nonstring",
      props: { id: 42, text: "Saved text", align: "left" },
    },
  ])("preserves a paragraph with a $label id inside a card", ({ props }) => {
    const { blocks, changes } = _convert([
      makeCard({ content: [{ type: "ParagraphBlock", props }] }),
    ]);

    expect(blocks).toMatchObject([
      {
        type: "container",
        blocks: [
          {
            id: "block",
            type: "paragraph",
            content: [{ type: "text", text: "Saved text" }],
          },
        ],
      },
    ]);
    expect(changes).toEqual([
      {
        blockId: "block",
        previousBlockId: "",
        previousBlockType: "ParagraphBlock",
        kind: "id_changed",
        detail: expect.any(String),
      },
    ]);
  });

  it("keeps the section surface and reports a padding change", () => {
    const { blocks, changes } = _convert([
      makeSection({ background: "subtle", maxWidth: "full", padding: "lg" }),
    ]);

    expect(blocks).toEqual([
      {
        id: "section",
        type: "container",
        surface: "subtle",
        blocks: [
          {
            id: "section-paragraph",
            type: "paragraph",
            content: [{ type: "text", text: "Cases fell in March." }],
          },
        ],
      },
    ]);
    expect(changes).toEqual([
      {
        blockId: "section",
        kind: "spacing_changed",
        detail: expect.stringContaining("lg"),
      },
    ]);
  });

  it("reports the nonstandard padding lost with an empty section", () => {
    const { blocks, changes } = _convert([
      makeSection({ padding: "lg", content: [] }),
    ]);

    expect(blocks).toEqual([]);
    expect(changes).toEqual([
      {
        blockId: "section",
        kind: "spacing_changed",
        detail: expect.stringMatching(/empty section.*lg padding/),
      },
    ]);
  });

  it("reports an unrecognized block type", () => {
    const { blocks, changes } = _convert([
      { type: "Fictional", props: { id: "unknown" } },
    ]);

    expect(blocks).toEqual([]);
    expect(changes).toEqual([
      {
        blockId: "unknown",
        kind: "block_unknown",
        detail: expect.stringContaining("Fictional"),
      },
    ]);
  });

  it.each(Object.entries(ALL_BLOCKS))(
    "%s converts to storable page content",
    (type, block) => {
      const { blocks } = _convert([block]);
      const empty = DataPageDocument.makeEmpty();

      if (type === "Filter") {
        expect(blocks).toEqual([]);
      } else {
        expect(blocks.length).toBeGreaterThan(0);
      }
      expect(
        DataPageDocument.getStorageProblems({
          ...empty,
          blocks: blocks.length > 0 ? blocks : empty.blocks,
        }),
      ).toEqual([]);
    },
  );

  it("stores every visible gadget under its assigned id", () => {
    const { blocks, changes } = _convert([
      _paragraph("duplicate"),
      makeColumns({
        col1: [
          makeChart({ id: "duplicate" }),
          makeMap({ id: "duplicate" }),
          makeEmbed({ id: "duplicate", url: "file:///saved/report" }),
          makeTable({ id: "duplicate" }),
        ],
        col2: [_paragraph("duplicate--2")],
      }),
    ]);
    const document = { ...DataPageDocument.makeEmpty(), blocks };
    const stored: unknown = JSON.parse(
      JSON.stringify(DataPageDocument.toJson(document)),
    );
    const reopened = DataPageDocument.fromJson(stored, {
      isGadgetReadable: (block) => {
        return GadgetDescriptors.openBlock(block) !== undefined;
      },
    });

    expect(DataPageDocument.getStorageProblems(document)).toEqual([]);
    assert(reopened.status === "ready");
    const gadgets = DataPageDocument.getGadgetBlocks(reopened.document);
    expect(
      gadgets.map(({ kind, id }) => {
        return [kind, id];
      }),
    ).toEqual([
      ["chart", "duplicate--3"],
      ["map", "duplicate--4"],
      ["embed", "duplicate--5"],
      ["static_table", "duplicate--6"],
    ]);
    expect(changes).toContainEqual({
      blockId: "duplicate--5",
      kind: "web_address",
      detail: expect.stringContaining("file:///saved/report"),
    });
  });
});
