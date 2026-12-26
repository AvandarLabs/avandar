import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import { makeFullDataPage } from "$/models/DataPage/DataPageDocument/fixtures/makeFullDataPage.ts";
import { makeRandomDataPage } from "$/models/DataPage/DataPageDocument/fixtures/makeRandomDataPage.ts";
import type { Json } from "$/types/database.types.ts";

const RANDOM_PAGE_COUNT = 3000;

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

/** The same JSON after a trip through text, as storage sends it. */
function _store(document: DataPageDocument.T): unknown {
  return JSON.parse(JSON.stringify(DataPageDocument.toJson(document)));
}

describe("DataPageDocument storage", () => {
  it("reads the full fixture page back as it was", () => {
    const document = makeFullDataPage();

    expect(DataPageDocument.fromJson(_store(document))).toEqual({
      status: "ready",
      document,
    });
  });

  // Seconds of work, and more on a busy machine.
  it(
    `reads ${RANDOM_PAGE_COUNT} random pages back as they were`,
    { timeout: 30_000 },
    () => {
      const changedSeeds = Array.from(
        { length: RANDOM_PAGE_COUNT },
        (_, seed) => {
          return seed;
        },
      ).filter((seed) => {
        const document = makeRandomDataPage({ seed });
        const result = DataPageDocument.fromJson(_store(document));
        return (
          result.status !== "ready" ||
          JSON.stringify(_sortKeys(result.document)) !==
            JSON.stringify(_sortKeys(document))
        );
      });

      expect(changedSeeds).toEqual([]);
    },
  );

  it("makes an empty page that reads back as it was", () => {
    const document = DataPageDocument.makeEmpty();

    expect(DataPageDocument.fromJson(_store(document))).toEqual({
      status: "ready",
      document,
    });
  });
});

/** Orders object keys, because stored JSON does not keep their order. */
function _sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(_sortKeys);
  }
  if (typeof value !== "object" || value === null) {
    return value;
  }
  return Object.fromEntries(
    Object.entries(value)
      .sort(([first], [second]) => {
        return first < second ? -1 : 1;
      })
      .map(([key, inner]) => {
        return [key, _sortKeys(inner)];
      }),
  );
}

describe("DataPageDocument.fromJson", () => {
  it.each<[string, Json]>([
    ["a type it does not know", { type: "timeline", id: "t1", Steps: [1] }],
    ["a field it does not know", { ...PARAGRAPH, colour: "red" }],
    ["a field that does not fit", { ...GADGET, height: "tall" }],
    [
      "no blocks inside",
      { type: "container", id: "k", surface: "card", blocks: [] },
    ],
    [
      "widths that do not add up",
      _row([
        { id: "a", width: 600, blocks: [PARAGRAPH] },
        { id: "b", width: 500, blocks: [{ ...PARAGRAPH, id: "p2" }] },
      ]),
    ],
    ["a single column", _row([{ id: "a", width: 1200, blocks: [PARAGRAPH] }])],
    [
      "a first number on a bulleted list",
      {
        type: "list",
        id: "l",
        list: { ordered: false, start: 2, items: [{ content: [] }] },
      },
    ],
    [
      "a link that could run script",
      {
        ...PARAGRAPH,
        content: [
          {
            type: "text",
            text: "results",
            marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }],
          },
        ],
      },
    ],
    [
      "the same formatting twice on one text",
      {
        ...PARAGRAPH,
        content: [
          {
            type: "text",
            text: "results",
            marks: [{ type: "bold" }, { type: "bold" }],
          },
        ],
      },
    ],
    [
      "a canvas item past the end edge",
      {
        type: "canvas",
        id: "k",
        height: 400,
        items: [
          {
            id: "i",
            x: 801,
            y: 0,
            width: 400,
            height: 200,
            blocks: [PARAGRAPH],
          },
        ],
      },
    ],
  ])("keeps a block with %s as it was found", (_name, block) => {
    expect(_readBlocks([block])).toEqual([{ type: "unknown", raw: block }]);
  });

  it("keeps only the row inside a column as found, not the row around it", () => {
    const inner = {
      type: "row",
      id: "inner",
      columns: [
        { id: "c", width: 600, blocks: [{ ...PARAGRAPH, id: "p2" }] },
        { id: "d", width: 600, blocks: [{ ...PARAGRAPH, id: "p3" }] },
      ],
    };

    expect(
      _readBlocks([
        _row([
          { id: "a", width: 600, blocks: [inner] },
          { id: "b", width: 600, blocks: [PARAGRAPH] },
        ]),
      ]),
    ).toMatchObject([
      {
        type: "row",
        columns: [{ blocks: [{ type: "unknown", raw: inner }] }, {}],
      },
    ]);
  });

  it("reads a row inside a container that is on the page itself", () => {
    const row = _row([
      { id: "a", width: 600, blocks: [PARAGRAPH] },
      { id: "b", width: 600, blocks: [{ ...PARAGRAPH, id: "p2" }] },
    ]);

    expect(
      _readBlocks([
        { type: "container", id: "k", surface: "card", blocks: [row] },
      ]),
    ).toMatchObject([{ type: "container", blocks: [{ type: "row" }] }]);
  });

  it("keeps a gadget this version cannot draw as it was found", () => {
    const result = DataPageDocument.fromJson(
      _page({
        blocks: [PARAGRAPH, GADGET, { ...GADGET, id: "g2", kind: "map" }],
      }),
      {
        isGadgetReadable: ({ kind }) => {
          return kind === "map";
        },
      },
    );

    expect(result).toMatchObject({
      document: {
        blocks: [PARAGRAPH, { type: "unknown", raw: GADGET }, { id: "g2" }],
      },
    });
  });

  it.each<[string, Json[]]>([
    ["two blocks", [PARAGRAPH, { ...GADGET, id: "p1" }]],
    [
      "a block and a column",
      [
        { ...PARAGRAPH, id: "a" },
        _row([
          { id: "a", width: 600, blocks: [PARAGRAPH] },
          { id: "b", width: 600, blocks: [{ ...PARAGRAPH, id: "p2" }] },
        ]),
      ],
    ],
    [
      "a block and one it does not know",
      [PARAGRAPH, { type: "timeline", id: "p1" }],
    ],
  ])("refuses a page where %s share an id", (_name, blocks) => {
    expect(DataPageDocument.fromJson(_page({ blocks })).status).toBe("invalid");
  });

  it("refuses a field of the page itself that it does not know", () => {
    expect(
      DataPageDocument.fromJson(_page({ blocks: [PARAGRAPH], colour: "red" })),
    ).toEqual({
      status: "invalid",
      problems: [expect.stringContaining("colour")],
    });
  });

  it.each([null, "text", [], {}, { version: "1" }])(
    "refuses %j, which is not a page",
    (json) => {
      expect(DataPageDocument.fromJson(json).status).toBe("invalid");
    },
  );

  it("shows what it can of a page from a newer version", () => {
    const json = _page({
      blocks: [PARAGRAPH, { type: "timeline" }],
      version: 2,
      assistant: true,
    });

    expect(DataPageDocument.fromJson(json)).toMatchObject({
      status: "newer",
      version: 2,
      document: { blocks: [PARAGRAPH, { type: "unknown" }] },
    });
  });

  it("shows nothing of a newer page whose blocks it cannot find", () => {
    expect(DataPageDocument.fromJson({ version: 2, body: [] })).toEqual({
      status: "newer",
      version: 2,
      document: undefined,
    });
  });
});

describe("DataPageDocument.getStorageProblems", () => {
  it("finds nothing wrong with the full fixture page", () => {
    expect(DataPageDocument.getStorageProblems(makeFullDataPage())).toEqual([]);
  });

  it("names the field that would lock a block", () => {
    const document = DataPageDocument.makeEmpty();
    document.blocks.push({
      type: "gadget",
      id: "g1",
      kind: "chart",
      settings: {},
      height: 10.5,
    });

    expect(DataPageDocument.getStorageProblems(document)).toEqual([
      expect.stringMatching(/^Block g1: height: /),
    ]);
  });

  it("names the id two blocks share", () => {
    const document = DataPageDocument.makeEmpty();
    document.blocks.push(document.blocks[0]!);

    expect(DataPageDocument.getStorageProblems(document)).toEqual([
      expect.stringContaining("is repeated"),
    ]);
  });
});

describe("DataPageDocument reader regressions", () => {
  const filter = { id: "f", label: "F", targets: [], mode: "contains", default: "" };
  const link = { id: "l", fields: [] };

  it("keeps a newer preview when optional metadata and entries are invalid", () => {
    const page = _page({ blocks: [PARAGRAPH], version: 2 });
    const json = { ...page as object, header: { title: "Title", subtitle: 5, author: "Author", future: true }, filters: [filter, { id: "bad" }], fieldLinks: [link, null] };
    expect(DataPageDocument.fromJson(json)).toMatchObject({ status: "newer", document: { header: { title: "Title", author: "Author" }, filters: [filter], fieldLinks: [link], blocks: [PARAGRAPH] } });
    expect(DataPageDocument.fromJson({ ...json, version: 1 }).status).toBe("invalid");
  });

  it.each([{ header: { title: 3 } }, { style: null }, { blocks: null }])("omits a newer preview without required readable parts: %j", (part) => {
    expect(DataPageDocument.fromJson({ ..._page({ blocks: [PARAGRAPH], version: 2 }) as object, ...part })).toEqual({ status: "newer", version: 2, document: undefined });
  });

  it("locks gadgets with duplicate own filter IDs but permits reuse across gadgets", () => {
    const bad = { ...GADGET, ownFilters: [filter, filter] };
    const good = { ...GADGET, ownFilters: [filter] };
    expect(_readBlocks([bad])).toEqual([{ type: "unknown", raw: bad }]);
    expect(_readBlocks([good, { ...good, id: "g2" }])).toEqual([good, { ...good, id: "g2" }]);
  });

  it.each([NaN, undefined, { type: "future", nested: [Infinity] }, { type: "future", nested: { x: undefined } }])("rejects non-JSON block input %j", (block) => {
    const page = { ..._page({ blocks: [] }) as object, blocks: [block] };
    expect(DataPageDocument.fromJson(page).status).toBe("invalid");
  });

  it("rejects non-JSON values inside known nested blocks", () => {
    const row = _row([
      { id: "a", width: 600, blocks: [PARAGRAPH] },
      { id: "b", width: 600, blocks: [{ ...PARAGRAPH, id: "p2" }] },
    ]);
    const invalidRow = { ...row as object, extra: { value: NaN } };
    expect(DataPageDocument.fromJson({ ..._page({ blocks: [] }) as object, blocks: [invalidRow] }).status).toBe("invalid");
  });

  it("omits a newer preview when block IDs repeat", () => {
    expect(DataPageDocument.fromJson(_page({ version: 2, blocks: [PARAGRAPH, PARAGRAPH] }))).toEqual({ status: "newer", version: 2, document: undefined });
  });

  it("preserves JSON-compatible unknown blocks unchanged", () => {
    const raw = { type: "future", nested: [null, false, 1, { value: "x" }] };
    expect(_readBlocks([raw])).toEqual([{ type: "unknown", raw }]);
  });

  it("stores a deliberately locked gadget unchanged without storage problems", () => {
    const result = DataPageDocument.fromJson(_page({ blocks: [GADGET] }), { isGadgetReadable: () => false });
    expect(result.status).toBe("ready");
    if (result.status !== "ready") { throw new Error("Expected a readable page"); }
    expect(DataPageDocument.getStorageProblems(result.document)).toEqual([]);
    expect((DataPageDocument.toJson(result.document) as { blocks: Json[] }).blocks).toEqual([GADGET]);
  });

  it("includes the optional title visibility and date range end in the full fixture", () => {
    const page = makeFullDataPage();
    expect(page.header.hideTitle).toBe(true);
    expect(page.blocks).toContainEqual(expect.objectContaining({ type: "image", picture: { url: "https://example.org/image.png" } }));
    expect(page.filters).toContainEqual(expect.objectContaining({ mode: "date_range", end: expect.any(String) }));
  });
});

describe("DataPageDocument forward compatibility", () => {
  it("keeps newer filters and field links with additive fields, including targets", () => {
    const filter = {
      id: "f", label: "County", mode: "contains", default: "", extra: true,
      targets: [{ datasetId: "d", columnName: "county", future: 1 }],
    };
    const link = {
      id: "l", extra: true,
      fields: [{ caseTypeId: "c", fieldId: "f", ignoreEnding: " County", future: 1 }],
    };
    const json = { ..._page({ blocks: [PARAGRAPH] }) as object, version: 2, filters: [filter], fieldLinks: [link] };
    const result = DataPageDocument.fromJson(json);
    expect(result.status).toBe("newer");
    if (result.status !== "newer" || !result.document) {
      throw new Error("Expected a newer page preview");
    }
    expect(result.document.filters).toEqual([
      { id: "f", label: "County", mode: "contains", default: "", targets: [{ datasetId: "d", columnName: "county" }] },
    ]);
    expect(result.document.fieldLinks).toEqual([
      { id: "l", fields: [{ caseTypeId: "c", fieldId: "f", ignoreEnding: " County" }] },
    ]);
    expect(DataPageDocument.fromJson({ ...json, version: 1 }).status).toBe("invalid");
    const filterWithoutExtra = { id: filter.id, label: filter.label, mode: filter.mode, default: filter.default, targets: filter.targets };
    const linkWithoutExtra = { id: link.id, fields: link.fields };
    expect(DataPageDocument.fromJson({ ...json, version: 1, filters: [filterWithoutExtra], fieldLinks: [] }).status).toBe("invalid");
    expect(DataPageDocument.fromJson({ ...json, version: 1, filters: [], fieldLinks: [linkWithoutExtra] }).status).toBe("invalid");
  });

  it("rejects array metadata that could change or hide serialized content", () => {
    const array = [1];
    Object.defineProperty(array, "toJSON", { value: () => "changed" });
    const other = Object.assign([1], { extra: undefined });
    [array, other].forEach((payload) => {
      expect(DataPageDocument.fromJson({ ..._page({ blocks: [] }) as object, blocks: [{ type: "future", payload }] }).status).toBe("invalid");
    });
    const raw = { type: "future", payload: [1, { x: true }] };
    expect(_readBlocks([raw])).toEqual([{ type: "unknown", raw }]);
  });

  it.each([true, false])("preserves gadget settings with a __proto__ key when readable is %s", (readable) => {
    const gadget = JSON.parse('{"type":"gadget","id":"g1","kind":"chart","settings":{"__proto__":{"inside":true},"nested":{"__proto__":"kept"}}}') as Json;
    const json = _page({ blocks: [gadget] });
    const result = DataPageDocument.fromJson(json, { isGadgetReadable: () => readable });
    expect(result.status).toBe("ready");
    if (result.status !== "ready") { throw new Error("Expected a readable page"); }
    const stored = JSON.parse(JSON.stringify(DataPageDocument.toJson(result.document)));
    expect(stored.blocks).toEqual([gadget]);
    expect(Object.hasOwn(stored.blocks[0].settings, "__proto__")).toBe(true);
    expect(Object.hasOwn(stored.blocks[0].settings.nested, "__proto__")).toBe(true);
  });
});


describe("DataPageDocument structural keys", () => {
  it("keeps a known block with an extra proto key as unknown", () => {
    const block = JSON.parse('{"type":"paragraph","id":"p","content":[{"type":"text","text":"x","__proto__":{}}]}') as Json;
    expect(_readBlocks([block])).toEqual([{ type: "unknown", raw: block }]);
    const direct = JSON.parse('{"type":"divider","id":"p","__proto__":{}}') as Json;
    expect(_readBlocks([direct])).toEqual([{ type: "unknown", raw: direct }]);
  });

  it("locks only a malformed nested block rather than its container", () => {
    const inner = JSON.parse('{"type":"divider","id":"p","__proto__":{}}') as Json;
    const container = { type: "container", id: "c", surface: "card", blocks: [inner] };
    expect(_readBlocks([container])).toEqual([{ ...container, blocks: [{ type: "unknown", raw: inner }] }]);
  });

  it.each(["root", "header", "filter", "link"])("rejects a proto key in version 1 page %s", (place) => {
    const page = JSON.parse(JSON.stringify(_page({ blocks: [PARAGRAPH] })));
    const holder = place === "root" ? page : place === "header" ? page.header : place === "filter" ? (page.filters = [{ id: "f", label: "", targets: [], mode: "contains", default: "" }])[0] : (page.fieldLinks = [{ id: "l", fields: [] }])[0];
    Object.defineProperty(holder, "__proto__", { value: {}, enumerable: true });
    expect(DataPageDocument.fromJson(page).status).toBe("invalid");
  });

  it("locks a malformed row child without locking its row", () => {
    const inner = JSON.parse('{"type":"divider","id":"p","__proto__":{}}') as Json;
    const row = _row([
      { id: "a", width: 600, blocks: [inner] },
      { id: "b", width: 600, blocks: [PARAGRAPH] },
    ]);
    expect(_readBlocks([row])).toMatchObject([{ type: "row", columns: [{ blocks: [{ type: "unknown", raw: inner }] }, {}] }]);
  });

  it("treats a proto key on a row column as a malformed row", () => {
    const row = JSON.parse('{"type":"row","id":"r","columns":[{"id":"a","width":600,"blocks":[{"type":"divider","id":"p"}],"__proto__":{}},{"id":"b","width":600,"blocks":[{"type":"divider","id":"q"}]}]}') as Json;
    expect(_readBlocks([row])).toEqual([{ type: "unknown", raw: row }]);
  });

  it("reads ordinary JSON objects and arrays from another realm", () => {
    const json = JSON.stringify(_page({ blocks: [PARAGRAPH, { type: "future", payload: [1, { x: true }] }] }));
    const foreignPage = runInNewContext(`JSON.parse(${JSON.stringify(json)})`) as unknown;
    const result = DataPageDocument.fromJson(foreignPage);
    expect(result).toMatchObject({ status: "ready", document: { blocks: [PARAGRAPH, { type: "unknown", raw: { type: "future", payload: [1, { x: true }] } }] } });
  });
});
