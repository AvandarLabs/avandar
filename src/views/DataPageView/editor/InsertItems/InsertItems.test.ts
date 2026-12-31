import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { InsertItems } from "@/views/DataPageView/editor/InsertItems/InsertItems";

function _find({
  query,
  translations = {},
}: {
  query: string;
  translations?: Readonly<Record<string, string>>;
}): string[] {
  return InsertItems.find({
    query,
    translate: ({ message = "" }) => {
      return translations[message] ?? message;
    },
  }).map(({ id }) => {
    return id;
  });
}

describe("InsertItems", () => {
  it.each(
    InsertItems.all.map((item) => {
      return [item.id, item] as const;
    }),
  )("makes a block that can be stored: %s", (_id, item) => {
    const document = {
      ...DataPageDocument.makeEmpty(),
      blocks: [item.makeBlock(), item.makeBlock()],
    };

    expect(DataPageDocument.getStorageProblems(document)).toEqual([]);
  });

  it("offers a chart with storable default settings", () => {
    const chart = InsertItems.all.find((item) => {
      return item.id === "chart";
    });
    expect(chart).toBeDefined();
    expect(chart?.makeBlock()).toMatchObject({ type: "gadget", kind: "chart" });
    expect(_find({ query: "chart" })).toContain("chart");
  });

  it("offers everything before someone types", () => {
    expect(_find({ query: "" })).toHaveLength(InsertItems.all.length);
  });

  it("puts names that start with the search first", () => {
    expect(_find({ query: "li" })).toEqual([
      "bulletedList",
      "numberedList",
      "divider",
    ]);
    expect(_find({ query: "quo" })[0]).toBe("quote");
  });

  it("puts the item whose name is the search first", () => {
    expect(_find({ query: "Number" }).slice(0, 2)).toEqual([
      "number",
      "numberedList",
    ]);
  });

  it("matches a whole name in the reader's own language", () => {
    const spanish = { Number: "Número", "Numbered list": "Número de pasos" };

    expect(
      _find({ query: "número", translations: spanish }).slice(0, 2),
    ).toEqual(["number", "numberedList"]);
  });

  it("finds a name by several of its words", () => {
    expect(_find({ query: "Large head" })).toEqual(["heading1"]);
  });

  it("finds nothing for words that are not there", () => {
    expect(_find({ query: "xyz" })).toEqual([]);
  });
});
