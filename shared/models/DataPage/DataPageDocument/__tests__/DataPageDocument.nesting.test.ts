import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import type { Json } from "$/types/database.types.ts";

function _page(
  options: { blocks: unknown[] } & Record<string, unknown>,
): unknown {
  return {
    ...(DataPageDocument.toJson(DataPageDocument.makeEmpty()) as object),
    ...options,
  };
}

function _makeDeepArray(depth: number): Json {
  return JSON.parse(`${"[".repeat(depth)}0${"]".repeat(depth)}`) as Json;
}

function _makeDeepContainers(depth: number): Json {
  return Array.from({ length: depth }).reduce<Json>(
    (block, _, index) => {
      return {
        type: "container",
        id: `c-${index}`,
        surface: "card",
        blocks: [block],
      };
    },
    { type: "divider", id: "leaf" },
  );
}

function _makeDeepList(depth: number): Json {
  const list = Array.from({ length: depth }).reduce<Json>(
    (inner) => {
      return { ordered: false, items: [{ content: [], lists: [inner] }] };
    },
    { ordered: false, items: [{ content: [] }] },
  );
  return { type: "list", id: "list-deep", list };
}

describe("DataPageDocument deep nesting and JSON boundaries", () => {
  it("preserves a deeply nested future block on v1 and v2 pages", () => {
    const raw: Json = { type: "future", payload: _makeDeepArray(3000) };

    const v1 = DataPageDocument.fromJson(_page({ blocks: [raw] }));
    expect(v1.status).toBe("ready");
    if (v1.status !== "ready") {
      throw new Error("Expected ready result");
    }
    expect(v1.document.blocks).toEqual([{ type: "unknown", raw }]);
    expect(
      (DataPageDocument.toJson(v1.document) as { blocks: Json[] }).blocks,
    ).toEqual([raw]);

    const v2 = DataPageDocument.fromJson(_page({ version: 2, blocks: [raw] }));
    expect(v2.status).toBe("newer");
    if (v2.status !== "newer" || !v2.document) {
      throw new Error("Expected newer preview");
    }
    expect(v2.document.blocks).toEqual([{ type: "unknown", raw }]);
  });

  it("reads deeply nested gadget settings without throwing", () => {
    const settings = _makeDeepArray(5000);
    const gadget: Json = {
      type: "gadget",
      id: "g1",
      kind: "chart",
      settings,
    };
    const result = DataPageDocument.fromJson(_page({ blocks: [gadget] }));

    expect(result.status).toBe("ready");
    if (result.status !== "ready") {
      throw new Error("Expected ready result");
    }
    expect(result.document.blocks).toEqual([gadget]);
  });

  it("reads 200 nested containers and caps 2000 nested containers without throwing", () => {
    const moderate = DataPageDocument.fromJson(
      _page({ blocks: [_makeDeepContainers(200)] }),
    );
    expect(moderate.status).toBe("ready");
    if (moderate.status !== "ready") {
      throw new Error("Expected ready result");
    }
    expect(DataPageDocument.getIds(moderate.document)).toContain("leaf");

    const excessive = DataPageDocument.fromJson(
      _page({ blocks: [_makeDeepContainers(2000)] }),
    );
    expect(excessive.status).toBe("ready");
    if (excessive.status !== "ready") {
      throw new Error("Expected ready result");
    }
    const reopened = DataPageDocument.fromJson(
      DataPageDocument.toJson(excessive.document),
    );
    expect(reopened).toEqual(excessive);

    const newer = DataPageDocument.fromJson(
      _page({ version: 2, blocks: [_makeDeepContainers(2000)] }),
    );
    expect(newer.status).toBe("newer");
  });

  it("locks a deeply nested list without throwing and rejects deep metadata without throwing", () => {
    const deepList = _makeDeepList(2000);
    const listResult = DataPageDocument.fromJson(_page({ blocks: [deepList] }));
    expect(listResult.status).toBe("ready");
    if (listResult.status !== "ready") {
      throw new Error("Expected ready result");
    }
    expect(listResult.document.blocks).toEqual([
      { type: "unknown", raw: deepList },
    ]);

    const deepMetadata = _page({
      blocks: [{ type: "divider", id: "d1" }],
      header: { title: "Title", extra: _makeDeepArray(3000) },
    });
    expect(DataPageDocument.fromJson(deepMetadata).status).toBe("invalid");
  });

  it("rejects cyclic and sparse block inputs while accepting shared object references", () => {
    const cyclic: Record<string, unknown> = { type: "future" };
    cyclic.self = cyclic;
    expect(DataPageDocument.fromJson(_page({ blocks: [cyclic] })).status).toBe(
      "invalid",
    );

    const sparse: unknown[] = [];
    sparse[1] = 1;
    expect(
      DataPageDocument.fromJson(_page({ blocks: [{ type: "future", sparse }] }))
        .status,
    ).toBe("invalid");

    const shared = { ok: true };
    const dag = { type: "future", pair: [shared, shared] };
    expect(DataPageDocument.fromJson(_page({ blocks: [dag] })).status).toBe(
      "ready",
    );
  });
});
