import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import type { Json } from "$/types/database.types.ts";

const FILTER = {
  id: "shared-filter",
  label: "County",
  targets: [],
  mode: "contains",
  default: "",
};

const GADGET = {
  type: "gadget",
  id: "g1",
  kind: "chart",
  settings: {},
  ownFilters: [FILTER],
};

function _page(options: { blocks: Json[] } & Record<string, Json>): Json {
  return {
    ...(DataPageDocument.toJson(DataPageDocument.makeEmpty()) as object),
    ...options,
  };
}

describe("DataPageDocument newer preview filter collisions", () => {
  it("keeps a newer preview without duplicate filter IDs when page and gadget filters collide", () => {
    const source = _page({ version: 2, filters: [FILTER], blocks: [GADGET] });
    const v1 = DataPageDocument.fromJson({ ...(source as object), version: 1 });
    expect(v1).toEqual({
      status: "invalid",
      problems: [": Id shared-filter is repeated"],
    });

    const v2 = DataPageDocument.fromJson(source);
    expect(v2.status).toBe("newer");
    if (v2.status !== "newer" || !v2.document) {
      throw new Error("Expected a newer preview");
    }
    expect(v2.document.filters).toEqual([]);
    expect(v2.document.blocks).toEqual([GADGET]);
  });

  it("keeps both gadgets readable without duplicate filter IDs when two gadgets share a filter ID in a newer page", () => {
    const secondGadget = { ...GADGET, id: "g2" };
    const source = _page({ version: 2, blocks: [GADGET, secondGadget] });

    const v2 = DataPageDocument.fromJson(source);
    expect(v2.status).toBe("newer");
    if (v2.status !== "newer" || !v2.document) {
      throw new Error("Expected a newer preview");
    }
    expect(v2.document.blocks).toEqual([
      GADGET,
      { ...secondGadget, ownFilters: [] },
    ]);
  });

  it("keeps the page filter when a colliding newer gadget is unreadable", () => {
    const source = _page({ version: 2, filters: [FILTER], blocks: [GADGET] });

    const v2 = DataPageDocument.fromJson(source, {
      isGadgetReadable: () => {
        return false;
      },
    });
    expect(v2.status).toBe("newer");
    if (v2.status !== "newer" || !v2.document) {
      throw new Error("Expected a newer preview");
    }
    expect(v2.document.filters).toEqual([FILTER]);
    expect(v2.document.blocks).toEqual([{ type: "unknown", raw: GADGET }]);
  });

  it("still omits a newer preview when structural block IDs repeat", () => {
    const source = _page({
      version: 2,
      blocks: [
        { type: "divider", id: "dup" },
        { type: "divider", id: "dup" },
      ],
    });

    expect(DataPageDocument.fromJson(source)).toEqual({
      status: "newer",
      version: 2,
      document: undefined,
    });
  });
});
