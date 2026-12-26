import { getSchema } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { makeFullDataPage } from "$/models/DataPage/DataPageDocument/fixtures/makeFullDataPage";
import { makeRandomDataPage } from "$/models/DataPage/DataPageDocument/fixtures/makeRandomDataPage";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { InlineAdapter } from "@/views/DataPageView/document/InlineAdapter";

const RANDOM_PAGE_COUNT = 1000;

const schema = getSchema(createDataPageNodes());

/** A page after the editor opened it and saved it without a change. */
function _openAndSave(document: DataPageDocument.T): DataPageDocument.T {
  const node = schema.nodeFromJSON(DataPageEditorAdapter.toEditor(document));
  node.check();
  return DataPageEditorAdapter.fromEditor(node.toJSON());
}

/**
 * The same value with its keys in order, and text in the one form the editor
 * keeps it in. Everything else must come back exactly.
 */
function _canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(_canonicalize);
  }
  if (typeof value !== "object" || value === null) {
    return value;
  }
  const isUnknown = "type" in value && value.type === "unknown";
  return Object.fromEntries(
    Object.entries(value)
      .sort(([a], [b]) => {
        return a < b ? -1 : 1;
      })
      .map(([key, field]) => {
        const text =
          key === "content" && !isUnknown
            ? InlineAdapter.fromNode({ content: field })
            : field;
        return [key, isUnknown ? field : _canonicalize(text)];
      }),
  );
}

describe("DataPageEditorAdapter", () => {
  it("changes nothing on the full fixture page", () => {
    const document = makeFullDataPage();

    expect(_canonicalize(_openAndSave(document))).toEqual(
      _canonicalize(document),
    );
  });

  it(`changes nothing on ${RANDOM_PAGE_COUNT} random pages`, () => {
    const changedSeeds = Array.from(
      { length: RANDOM_PAGE_COUNT },
      (_, seed) => {
        return seed;
      },
    ).filter((seed) => {
      const document = makeRandomDataPage({ seed });
      return (
        JSON.stringify(_canonicalize(_openAndSave(document))) !==
        JSON.stringify(_canonicalize(document))
      );
    });

    expect(changedSeeds).toEqual([]);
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
