import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { InsertItems } from "@/views/DataPageView/editor/InsertItems/InsertItems";

function _find(query: string): string[] {
  return InsertItems.find({
    query,
    translate: ({ message }) => {
      return message ?? "";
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

  it("offers distinct warning and info callouts", () => {
    expect(_find("warning")).toEqual(["warning"]);
    expect(_find("callout")[0]).toBe("callout");
    expect(
      InsertItems.all
        .find(({ id }) => {
          return id === "callout";
        })!
        .makeBlock(),
    ).toMatchObject({ type: "container", surface: "info" });
    expect(
      InsertItems.all
        .find(({ id }) => {
          return id === "warning";
        })!
        .makeBlock(),
    ).toMatchObject({ type: "container", surface: "warning" });
  });

  it("offers everything before someone types", () => {
    expect(_find("")).toHaveLength(InsertItems.all.length);
  });

  it("puts names that start with the search first", () => {
    expect(_find("li")).toEqual(["bulletedList", "numberedList", "divider"]);
    expect(_find("quo")[0]).toBe("quote");
  });

  it("finds a name by several of its words", () => {
    expect(_find("Large head")).toEqual(["heading1"]);
  });

  it("finds nothing for words that are not there", () => {
    expect(_find("xyz")).toEqual([]);
  });
});
