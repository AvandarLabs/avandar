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

describe("DataPageDocument.fromJson", () => {
  it.each<[string, Json]>([
    ["a type it does not know", { type: "timeline", id: "t1", Steps: [1] }],
    ["a field it does not know", { ...PARAGRAPH, colour: "red" }],
    ["a field that does not fit", { ...GADGET, height: "tall" }],
    ["missing gadget settings", { type: "gadget", id: "g1", kind: "chart" }],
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
  it("accepts optional block and settings properties set to undefined", () => {
    const document: DataPageDocument.T = {
      ...DataPageDocument.makeEmpty(),
      blocks: [
        { type: "paragraph", id: "p1", content: [], hint: undefined },
        {
          type: "gadget",
          id: "g1",
          kind: "chart",
          settings: { label: undefined },
        },
      ],
    };

    expect(DataPageDocument.getStorageProblems(document)).toEqual([]);
    expect(
      DataPageDocument.fromJson(DataPageDocument.toJson(document)).status,
    ).toBe("ready");
  });

  it("reports a gadget whose settings property is undefined", () => {
    const document = DataPageDocument.makeEmpty();
    const gadget = JSON.parse('{"type":"gadget","id":"g1","kind":"chart"}');
    gadget.settings = undefined;
    document.blocks.push(gadget);

    expect(DataPageDocument.getStorageProblems(document)).toEqual([
      expect.stringMatching(/^Block g1: settings: /),
    ]);
  });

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
