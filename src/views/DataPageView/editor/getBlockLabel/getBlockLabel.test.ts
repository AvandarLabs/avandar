import { i18n } from "@lingui/core";
import { IconLetterT } from "@tabler/icons-react";
import { getSchema } from "@tiptap/core";
import { beforeAll, describe, expect, it } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { getBlockLabel } from "@/views/DataPageView/editor/getBlockLabel/getBlockLabel";
import { InsertItems } from "@/views/DataPageView/editor/InsertItems/InsertItems";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { BlockLabel } from "@/views/DataPageView/editor/getBlockLabel/getBlockLabel";

const schema = getSchema(createDataPageNodes());

beforeAll(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
});

function _getLabel(block: DataPageDocument.Block): BlockLabel {
  return getBlockLabel(
    schema.nodeFromJSON(DataPageEditorAdapter.toEditorBlock(block, "page")),
  );
}

function _write(text: string): Array<{ type: "text"; text: string }> {
  return text === "" ? [] : [{ type: "text", text }];
}

function _makeText(text: string): DataPageDocument.CellBlock {
  return { type: "paragraph", id: "text", content: _write(text) };
}

describe("getBlockLabel", () => {
  it.each<{ name: string; block: DataPageDocument.Block; text: string }>([
    {
      name: "the first words of a text",
      block: _makeText("Cases fell by half"),
      text: "Cases fell by half",
    },
    {
      name: "the first lines of a list",
      block: {
        type: "list",
        id: "list",
        list: {
          ordered: false,
          items: [{ content: _write("Beds") }, { content: _write("Staff") }],
        },
      },
      text: "Beds Staff",
    },
    {
      name: "what a blank line is called in the add menu",
      block: _makeText(""),
      text: "Text",
    },
    {
      name: "the name of a gadget",
      block: {
        type: "gadget",
        id: "map",
        kind: "sample",
        name: "Cases by county",
        settings: {},
      },
      text: "Cases by county",
    },
    {
      name: "the configured label of a sample without a name",
      block: {
        type: "gadget",
        id: "sample-0",
        kind: "sample",
        settings: { label: "Cases" },
      },
      text: "Cases",
    },
    {
      name: "the kind of a gadget without a name",
      block: { type: "gadget", id: "map", kind: "sample", settings: {} },
      text: "Sample",
    },
    {
      name: "the title of a box",
      block: {
        type: "container",
        id: "box",
        surface: "info",
        title: "Before you share",
        blocks: [_makeText("Check the names")],
      },
      text: "Before you share",
    },
    {
      name: "the first words in a box without a title",
      block: {
        type: "container",
        id: "box",
        surface: "info",
        blocks: [_makeText("Check the names")],
      },
      text: "Check the names",
    },
    {
      name: "a row, whatever is in it",
      block: {
        type: "row",
        id: "row",
        columns: [
          { id: "one", width: 600, blocks: [_makeText("One")] },
          { id: "two", width: 600, blocks: [_makeText("Two")] },
        ],
      },
      text: "Row",
    },
    {
      name: "a block of a type it does not know",
      block: { type: "mystery", id: "?" } as object as DataPageDocument.Block,
      text: "Part that can't be changed",
    },
  ])("says $name", ({ block, text }) => {
    expect(_getLabel(block).text).toBe(text);
  });

  it("shows a heading the add menu does not offer as text", () => {
    const label = _getLabel({
      type: "heading",
      id: "heading",
      level: 4,
      content: _write("Notes"),
    });

    expect(label).toEqual({ icon: IconLetterT, text: "Notes" });
  });

  it("uses the callout label for an empty card", () => {
    const callout = InsertItems.all.find(({ id }) => {
      return id === "callout";
    })!;
    expect(
      _getLabel({
        type: "container",
        id: "card",
        surface: "card",
        blocks: [_makeText("")],
      }),
    ).toEqual({ icon: callout.icon, text: i18n._(callout.label) });
  });

  it("cuts long texts, which would be laid out on every move", () => {
    expect(_getLabel(_makeText("word ".repeat(500))).text).toHaveLength(80);
  });

  it.each([
    "text",
    "heading1",
    "heading3",
    "numberedList",
    "code",
    "callout",
    "warning",
  ])("has the icon and the name of the add menu: %s", (itemId) => {
    const { icon, label, makeBlock } = InsertItems.all.find(({ id }) => {
      return id === itemId;
    })!;

    expect(_getLabel(makeBlock())).toEqual({ icon, text: i18n._(label) });
  });
});
