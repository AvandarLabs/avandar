import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import { makeFullDataPage } from "$/models/DataPage/DataPageDocument/fixtures/makeFullDataPage.ts";
import type { Json } from "$/types/database.types.ts";

const PARAGRAPH = {
  type: "paragraph",
  id: "p1",
  content: [{ type: "text", text: "Cases fell in May." }],
};

const GADGET = { type: "gadget", id: "g1", kind: "chart", settings: {} };

function _page(options: { blocks: Json[] } & Record<string, Json>): Json {
  return {
    ...(DataPageDocument.toJson(DataPageDocument.makeEmpty()) as object),
    ...options,
  };
}

/** The blocks a page reads back with, or what went wrong. */
function _readBlocks(blocks: Json[]): unknown {
  const result = DataPageDocument.fromJson(_page({ blocks }));
  return result.status === "ready" ? result.document.blocks : result;
}

function _row(columns: Json[]): Json {
  return { type: "row", id: "r", columns };
}

describe("DataPageDocument reader regressions", () => {
  const filter = {
    id: "f",
    label: "F",
    targets: [],
    mode: "contains",
    default: "",
  };
  const link = { id: "l", fields: [] };

  it("keeps a newer preview when optional metadata and entries are invalid", () => {
    const page = _page({ blocks: [PARAGRAPH], version: 2 });
    const json = {
      ...(page as object),
      header: { title: "Title", subtitle: 5, author: "Author", future: true },
      filters: [filter, { id: "bad" }],
      fieldLinks: [link, null],
    };
    expect(DataPageDocument.fromJson(json)).toMatchObject({
      status: "newer",
      document: {
        header: { title: "Title", author: "Author" },
        filters: [filter],
        fieldLinks: [link],
        blocks: [PARAGRAPH],
      },
    });
    expect(DataPageDocument.fromJson({ ...json, version: 1 }).status).toBe(
      "invalid",
    );
  });

  it.each([{ header: { title: 3 } }, { style: null }, { blocks: null }])(
    "omits a newer preview without required readable parts: %j",
    (part) => {
      expect(
        DataPageDocument.fromJson({
          ...(_page({ blocks: [PARAGRAPH], version: 2 }) as object),
          ...part,
        }),
      ).toEqual({ status: "newer", version: 2, document: undefined });
    },
  );

  it("locks gadgets with duplicate own filter IDs and rejects filter IDs reused across filters", () => {
    const bad = { ...GADGET, ownFilters: [filter, filter] };
    const good = { ...GADGET, ownFilters: [filter] };
    const distinct = {
      ...GADGET,
      id: "g2",
      ownFilters: [{ ...filter, id: "f2" }],
    };
    const nested = {
      type: "container",
      id: "c1",
      surface: "card",
      blocks: [{ ...GADGET, id: "g3", ownFilters: [filter] }],
    };
    expect(_readBlocks([bad])).toEqual([{ type: "unknown", raw: bad }]);
    expect(
      DataPageDocument.fromJson(_page({ filters: [filter], blocks: [good] })),
    ).toEqual({ status: "invalid", problems: [": Id f is repeated"] });
    expect(
      DataPageDocument.fromJson(_page({ blocks: [good, nested] })),
    ).toEqual({ status: "invalid", problems: [": Id f is repeated"] });
    expect(_readBlocks([good, distinct])).toEqual([good, distinct]);
  });

  it.each([
    NaN,
    undefined,
    { type: "future", nested: [Infinity] },
    { type: "future", nested: [undefined] },
  ])("rejects non-JSON block input %j", (block) => {
    const page = { ...(_page({ blocks: [] }) as object), blocks: [block] };
    expect(DataPageDocument.fromJson(page).status).toBe("invalid");
  });

  it("rejects non-JSON values inside known nested blocks", () => {
    const row = _row([
      { id: "a", width: 600, blocks: [PARAGRAPH] },
      { id: "b", width: 600, blocks: [{ ...PARAGRAPH, id: "p2" }] },
    ]);
    const invalidRow = { ...(row as object), extra: { value: NaN } };
    expect(
      DataPageDocument.fromJson({
        ...(_page({ blocks: [] }) as object),
        blocks: [invalidRow],
      }).status,
    ).toBe("invalid");
  });

  it("omits a newer preview when block IDs repeat", () => {
    expect(
      DataPageDocument.fromJson(
        _page({ version: 2, blocks: [PARAGRAPH, PARAGRAPH] }),
      ),
    ).toEqual({ status: "newer", version: 2, document: undefined });
  });

  it("preserves JSON-compatible unknown blocks unchanged", () => {
    const raw = { type: "future", nested: [null, false, 1, { value: "x" }] };
    expect(_readBlocks([raw])).toEqual([{ type: "unknown", raw }]);
  });

  it("stores a deliberately locked gadget unchanged without storage problems", () => {
    const result = DataPageDocument.fromJson(_page({ blocks: [GADGET] }), {
      isGadgetReadable: () => {
        return false;
      },
    });
    expect(result.status).toBe("ready");
    if (result.status !== "ready") {
      throw new Error("Expected a readable page");
    }
    expect(DataPageDocument.getStorageProblems(result.document)).toEqual([]);
    expect(
      (DataPageDocument.toJson(result.document) as { blocks: Json[] }).blocks,
    ).toEqual([GADGET]);
  });

  it("includes the optional title visibility and date range end in the full fixture", () => {
    const page = makeFullDataPage();
    expect(page.header.hideTitle).toBe(true);
    expect(page.blocks).toContainEqual(
      expect.objectContaining({
        type: "image",
        picture: { url: "https://example.org/image.png" },
      }),
    );
    expect(page.filters).toContainEqual(
      expect.objectContaining({ mode: "date_range", end: expect.any(String) }),
    );
  });
});

describe("DataPageDocument forward compatibility", () => {
  it("keeps newer filters and field links with additive fields, including targets", () => {
    const filter = {
      id: "f",
      label: "County",
      mode: "contains",
      default: "",
      extra: true,
      targets: [{ datasetId: "d", columnName: "county", future: 1 }],
    };
    const link = {
      id: "l",
      extra: true,
      fields: [
        { caseTypeId: "c", fieldId: "f", ignoreEnding: " County", future: 1 },
      ],
    };
    const json = {
      ...(_page({ blocks: [PARAGRAPH] }) as object),
      version: 2,
      filters: [filter],
      fieldLinks: [link],
    };
    const result = DataPageDocument.fromJson(json);
    expect(result.status).toBe("newer");
    if (result.status !== "newer" || !result.document) {
      throw new Error("Expected a newer page preview");
    }
    expect(result.document.filters).toEqual([
      {
        id: "f",
        label: "County",
        mode: "contains",
        default: "",
        targets: [{ datasetId: "d", columnName: "county" }],
      },
    ]);
    expect(result.document.fieldLinks).toEqual([
      {
        id: "l",
        fields: [{ caseTypeId: "c", fieldId: "f", ignoreEnding: " County" }],
      },
    ]);
    expect(DataPageDocument.fromJson({ ...json, version: 1 }).status).toBe(
      "invalid",
    );
    const filterWithoutExtra = {
      id: filter.id,
      label: filter.label,
      mode: filter.mode,
      default: filter.default,
      targets: filter.targets,
    };
    const linkWithoutExtra = { id: link.id, fields: link.fields };
    expect(
      DataPageDocument.fromJson({
        ...json,
        version: 1,
        filters: [filterWithoutExtra],
        fieldLinks: [],
      }).status,
    ).toBe("invalid");
    expect(
      DataPageDocument.fromJson({
        ...json,
        version: 1,
        filters: [],
        fieldLinks: [linkWithoutExtra],
      }).status,
    ).toBe("invalid");
  });

  it("rejects array metadata that could change or hide serialized content", () => {
    const array = [1];
    Object.defineProperty(array, "toJSON", {
      value: () => {
        return "changed";
      },
    });
    const other = Object.assign([1], { extra: undefined });
    [array, other].forEach((payload) => {
      expect(
        DataPageDocument.fromJson({
          ...(_page({ blocks: [] }) as object),
          blocks: [{ type: "future", payload }],
        }).status,
      ).toBe("invalid");
    });
    const raw = { type: "future", payload: [1, { x: true }] };
    expect(_readBlocks([raw])).toEqual([{ type: "unknown", raw }]);
  });

  it.each([true, false])(
    "preserves gadget settings with a __proto__ key when readable is %s",
    (readable) => {
      const gadget = JSON.parse(
        '{"type":"gadget","id":"g1","kind":"chart","settings":{"__proto__":{"inside":true},"nested":{"__proto__":"kept"}}}',
      ) as Json;
      const json = _page({ blocks: [gadget] });
      const result = DataPageDocument.fromJson(json, {
        isGadgetReadable: () => {
          return readable;
        },
      });
      expect(result.status).toBe("ready");
      if (result.status !== "ready") {
        throw new Error("Expected a readable page");
      }
      const stored = JSON.parse(
        JSON.stringify(DataPageDocument.toJson(result.document)),
      );
      expect(stored.blocks).toEqual([gadget]);
      expect(Object.hasOwn(stored.blocks[0].settings, "__proto__")).toBe(true);
      expect(Object.hasOwn(stored.blocks[0].settings.nested, "__proto__")).toBe(
        true,
      );
    },
  );
});

describe("DataPageDocument structural keys", () => {
  it("keeps a known block with an extra proto key as unknown", () => {
    const block = JSON.parse(
      '{"type":"paragraph","id":"p","content":[{"type":"text","text":"x","__proto__":{}}]}',
    ) as Json;
    expect(_readBlocks([block])).toEqual([{ type: "unknown", raw: block }]);
    const direct = JSON.parse(
      '{"type":"divider","id":"p","__proto__":{}}',
    ) as Json;
    expect(_readBlocks([direct])).toEqual([{ type: "unknown", raw: direct }]);
  });

  it("locks only a malformed nested block rather than its container", () => {
    const inner = JSON.parse(
      '{"type":"divider","id":"p","__proto__":{}}',
    ) as Json;
    const container = {
      type: "container",
      id: "c",
      surface: "card",
      blocks: [inner],
    };
    expect(_readBlocks([container])).toEqual([
      { ...container, blocks: [{ type: "unknown", raw: inner }] },
    ]);
  });

  it.each(["root", "header", "filter", "link"])(
    "rejects a proto key in version 1 page %s",
    (place) => {
      const page = JSON.parse(JSON.stringify(_page({ blocks: [PARAGRAPH] })));
      const holder =
        place === "root"
          ? page
          : place === "header"
            ? page.header
            : place === "filter"
              ? (page.filters = [
                  {
                    id: "f",
                    label: "",
                    targets: [],
                    mode: "contains",
                    default: "",
                  },
                ])[0]
              : (page.fieldLinks = [{ id: "l", fields: [] }])[0];
      Object.defineProperty(holder, "__proto__", {
        value: {},
        enumerable: true,
      });
      expect(DataPageDocument.fromJson(page).status).toBe("invalid");
    },
  );

  it("locks a malformed row child without locking its row", () => {
    const inner = JSON.parse(
      '{"type":"divider","id":"p","__proto__":{}}',
    ) as Json;
    const row = _row([
      { id: "a", width: 600, blocks: [inner] },
      { id: "b", width: 600, blocks: [PARAGRAPH] },
    ]);
    expect(_readBlocks([row])).toMatchObject([
      {
        type: "row",
        columns: [{ blocks: [{ type: "unknown", raw: inner }] }, {}],
      },
    ]);
  });

  it("treats a proto key on a row column as a malformed row", () => {
    const row = JSON.parse(
      '{"type":"row","id":"r","columns":[{"id":"a","width":600,"blocks":[{"type":"divider","id":"p"}],"__proto__":{}},{"id":"b","width":600,"blocks":[{"type":"divider","id":"q"}]}]}',
    ) as Json;
    expect(_readBlocks([row])).toEqual([{ type: "unknown", raw: row }]);
  });

  it("reads ordinary JSON objects and arrays from another realm", () => {
    const json = JSON.stringify(
      _page({
        blocks: [PARAGRAPH, { type: "future", payload: [1, { x: true }] }],
      }),
    );
    const foreignPage = runInNewContext(
      `JSON.parse(${JSON.stringify(json)})`,
    ) as unknown;
    const result = DataPageDocument.fromJson(foreignPage);
    expect(result).toMatchObject({
      status: "ready",
      document: {
        blocks: [
          PARAGRAPH,
          {
            type: "unknown",
            raw: { type: "future", payload: [1, { x: true }] },
          },
        ],
      },
    });
  });
});
