import { getSchema } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { makeFullDataPage } from "$/models/DataPage/DataPageDocument/fixtures/makeFullDataPage";
import { makeRandomDataPage } from "$/models/DataPage/DataPageDocument/fixtures/makeRandomDataPage";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";

const RANDOM_PAGE_COUNT = 1000;

const schema = getSchema(createDataPageNodes());

/** A page after the editor opened it and saved it without a change. */
function _openAndSave(document: DataPageDocument.T): DataPageDocument.T {
  const node = schema.nodeFromJSON(DataPageEditorAdapter.toEditor(document));
  node.check();
  return DataPageEditorAdapter.fromEditor(node.toJSON());
}

const MARK_ORDER = ["link", "bold", "italic", "underline", "strike", "code"];

function _normalizeInlineContent(
  content: DataPageDocument.Inline[],
): DataPageDocument.Inline[] {
  return content.reduce<DataPageDocument.Inline[]>((normalized, inline) => {
    if (inline.type === "hardBreak") {
      normalized.push(inline);
      return normalized;
    }
    const marks = inline.marks?.toSorted((a, b) => {
      return MARK_ORDER.indexOf(a.type) - MARK_ORDER.indexOf(b.type);
    });
    const current = { ...inline, ...(marks ? { marks } : {}) };
    const previous = normalized.at(-1);
    if (
      previous?.type === "text" &&
      JSON.stringify(previous.marks) === JSON.stringify(current.marks)
    ) {
      previous.text += current.text;
    } else {
      normalized.push(current);
    }
    return normalized;
  }, []);
}

function _normalizeList(list: DataPageDocument.List): void {
  list.items.forEach((item) => {
    item.content = _normalizeInlineContent(item.content);
    item.lists?.forEach(_normalizeList);
  });
}

function _normalizeBlock(block: DataPageDocument.Block): void {
  if (
    block.type === "paragraph" ||
    block.type === "heading" ||
    block.type === "quote"
  ) {
    block.content = _normalizeInlineContent(block.content);
  } else if (block.type === "list") {
    _normalizeList(block.list);
  } else if (block.type === "row") {
    block.columns.forEach(({ blocks }) => {
      blocks.forEach(_normalizeBlock);
    });
  } else if (block.type === "canvas") {
    block.items.forEach(({ blocks }) => {
      blocks.forEach(_normalizeBlock);
    });
  } else if (block.type === "container") {
    block.blocks.forEach(_normalizeBlock);
  }
}

/** Normalizes only text the editor can edit, without decoding its output. */
function _expected(document: DataPageDocument.T): DataPageDocument.T {
  const result = structuredClone(document);
  result.blocks.forEach(_normalizeBlock);
  return result;
}

describe("DataPageEditorAdapter", () => {
  it("changes nothing on the full fixture page", () => {
    const document = makeFullDataPage();

    const expected = _expected(document);
    expect(_openAndSave(document)).toEqual(expected);
  });

  it(`changes nothing on ${RANDOM_PAGE_COUNT} random pages`, () => {
    const changedSeeds = Array.from(
      { length: RANDOM_PAGE_COUNT },
      (_, seed) => {
        return seed;
      },
    ).filter((seed) => {
      const document = makeRandomDataPage({ seed });
      const expected = _expected(document);
      try {
        expect(_openAndSave(document)).toEqual(expected);
        return false;
      } catch {
        return true;
      }
    });

    expect(changedSeeds).toEqual([]);
  });

  it("preserves opaque settings and locked blocks exactly", () => {
    const document = DataPageDocument.makeEmpty();
    document.blocks = [
      { type: "gadget", id: "g1", kind: "sample", settings: { content: null } },
      {
        type: "gadget",
        id: "g2",
        kind: "sample",
        settings: { content: "literal" },
      },
      {
        type: "unknown",
        raw: {
          type: "mystery",
          id: "locked",
          content: [
            { type: "text", text: "a" },
            { type: "text", text: "b" },
          ],
        },
      },
    ];
    const expected = structuredClone(document.blocks);
    expect(_openAndSave(document).blocks).toEqual(expected);
  });

  it("preserves underline on editable text", () => {
    const document = DataPageDocument.makeEmpty();
    document.blocks = [
      {
        type: "paragraph",
        id: "p",
        content: [
          { type: "text", text: "underlined", marks: [{ type: "underline" }] },
        ],
      },
    ];
    const expected = structuredClone(document);
    expect(_openAndSave(document)).toEqual(expected);
  });

  it("makes the same page again when it is opened a second time", () => {
    const once = _openAndSave(makeFullDataPage());

    expect(JSON.stringify(_openAndSave(once))).toBe(JSON.stringify(once));
  });

  it("keeps empty fields, which mean something is still to be filled", () => {
    const blocks: DataPageDocument.Block[] = [
      { type: "quote", id: "q", content: [], cite: "", hint: "" },
      { type: "code", id: "c", code: "", language: "" },
      { type: "paragraph", id: "p", content: [], spaceAbove: 0 },
      { type: "gadget", id: "g", kind: "chart", name: "", settings: null },
    ];

    expect(
      _openAndSave({ ...DataPageDocument.makeEmpty(), blocks }).blocks,
    ).toEqual(blocks);
  });

  it("joins neighboring text that looks alike and orders its formatting", () => {
    const { blocks } = _openAndSave({
      ...DataPageDocument.makeEmpty(),
      blocks: [
        {
          type: "paragraph",
          id: "p",
          content: [
            {
              type: "text",
              text: "Cases ",
              marks: [{ type: "code" }, { type: "bold" }],
            },
            {
              type: "text",
              text: "fell",
              marks: [{ type: "bold" }, { type: "code" }],
            },
          ],
        },
      ],
    });

    expect(blocks).toMatchObject([
      {
        content: [
          { text: "Cases fell", marks: [{ type: "bold" }, { type: "code" }] },
        ],
      },
    ]);
  });
});
