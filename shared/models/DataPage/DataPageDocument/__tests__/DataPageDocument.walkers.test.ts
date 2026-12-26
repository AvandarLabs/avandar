import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import { makeFullDataPage } from "$/models/DataPage/DataPageDocument/fixtures/makeFullDataPage.ts";
import { makeRandomDataPage } from "$/models/DataPage/DataPageDocument/fixtures/makeRandomDataPage.ts";

describe("DataPageDocument walkers", () => {
  it("finds every gadget, whatever it sits in", () => {
    const ids = DataPageDocument.getGadgetBlocks(makeFullDataPage()).map(
      ({ id }) => {
        return id;
      },
    );

    expect(ids).toEqual([
      "gadget-wide",
      "gadget-alone",
      "gadget-tall",
      "gadget-top",
      "gadget-bottom",
      "gadget-four-1",
      "gadget-four-2",
      "gadget-four-3",
      "gadget-four-4",
      "gadget-canvas-map",
      "gadget-in-container",
    ]);
  });

  it("finds the ids of blocks, columns, items, and blocks it cannot read", () => {
    const ids = DataPageDocument.getIds({
      ...DataPageDocument.makeEmpty(),
      blocks: [
        {
          type: "row",
          id: "row",
          columns: [
            { id: "a", width: 600, blocks: [{ type: "divider", id: "line" }] },
            {
              id: "b",
              width: 600,
              blocks: [{ type: "unknown", raw: { type: "timeline", id: "t" } }],
            },
          ],
        },
        { type: "canvas", id: "canvas", height: 200, items: [] },
      ],
    });

    expect(ids.sort()).toEqual(["a", "b", "canvas", "line", "row", "t"]);
  });

  it("finds file and URL pictures with their descriptions", () => {
    expect(DataPageDocument.getPictures(makeFullDataPage())).toEqual([
      {
        place: "cover",
        blockId: undefined,
        picture: { fileId: "cover-file" },
        alt: "A clinic at dawn",
      },
      {
        place: "block",
        blockId: "image-1",
        picture: { fileId: "picture-file" },
        alt: "People waiting outside a clinic",
      },
      {
        place: "block",
        blockId: "image-url",
        picture: { url: "https://example.org/image.png" },
        alt: "",
      },
    ]);
  });

  it("changes blocks inside rows, containers, and canvas areas", () => {
    const document = DataPageDocument.mapBlocks(makeFullDataPage(), (block) => {
      return block.type === "gadget" ? { ...block, height: 111 } : block;
    });

    const heights = DataPageDocument.getGadgetBlocks(document).map((gadget) => {
      return gadget.height;
    });
    expect(new Set(heights)).toEqual(new Set([111]));
  });
});

describe("DataPageDocument.filterBlocks", () => {
  const makeRowPage = (
    widths: readonly number[],
  ): DataPageDocument.T & { blocks: DataPageDocument.RowBlock[] } => {
    return {
      ...DataPageDocument.makeEmpty(),
      blocks: [
        {
          type: "row",
          id: "r",
          spaceAbove: 32,
          columns: widths.map((width, index) => {
            return {
              id: `c${index}`,
              width,
              blocks: [{ type: "paragraph", id: `p${index}`, content: [] }],
            };
          }),
        },
      ],
    };
  };
  const removeBlock = (options: {
    document: DataPageDocument.T;
    id: string;
  }) => {
    return DataPageDocument.filterBlocks(options.document, (block) => {
      return block.type === "unknown" || block.id !== options.id;
    }).blocks;
  };

  it("lets the columns that stay fill the row in proportion", () => {
    const document = makeRowPage([300, 300, 600]);

    expect(removeBlock({ document, id: "p0" })).toMatchObject([
      { columns: [{ width: 400 }, { width: 800 }] },
    ]);
  });

  it("keeps every surviving column positive when rounding many widths", () => {
    const document = makeRowPage([...Array<number>(800).fill(1), 400]);
    expect(DataPageDocument.getStorageProblems(document)).toEqual([]);

    const filtered = DataPageDocument.filterBlocks(document, (block) => {
      return block.type === "unknown" || block.id !== "p800";
    });
    const [row] = filtered.blocks;
    expect(row?.type).toBe("row");
    if (row?.type !== "row") {
      throw new Error("Expected a row");
    }
    const widths = row.columns.map(({ width }) => {
      return width;
    });
    expect(widths).toHaveLength(800);
    expect(
      widths.every((width) => {
        return Number.isInteger(width) && width > 0;
      }),
    ).toBe(true);
    expect(
      widths.reduce((sum, width) => {
        return sum + width;
      }, 0),
    ).toBe(1200);
    expect(DataPageDocument.getStorageProblems(filtered)).toEqual([]);
  });

  it("distributes rounding error evenly across 801 equal surviving columns", () => {
    const document = makeRowPage([...Array<number>(801).fill(1), 399]);
    expect(DataPageDocument.getStorageProblems(document)).toEqual([]);

    const filtered = DataPageDocument.filterBlocks(document, (block) => {
      return block.type === "unknown" || block.id !== "p801";
    });
    const [row] = filtered.blocks;
    expect(row?.type).toBe("row");
    if (row?.type !== "row") {
      throw new Error("Expected a row");
    }
    const widths = row.columns.map(({ width }) => {
      return width;
    });
    expect(
      widths.filter((width) => {
        return width === 2;
      }),
    ).toHaveLength(399);
    expect(
      widths.filter((width) => {
        return width === 1;
      }),
    ).toHaveLength(402);
    expect(DataPageDocument.getStorageProblems(filtered)).toEqual([]);
  });

  it("puts the last column's blocks on the page, with the row's space", () => {
    const document = makeRowPage([600, 600]);

    expect(removeBlock({ document, id: "p0" })).toEqual([
      { type: "paragraph", id: "p1", content: [], spaceAbove: 32 },
    ]);
  });

  it("leaves one blank line when nothing is kept", () => {
    const document = makeRowPage([600, 600]);

    expect(removeBlock({ document, id: "r" })).toMatchObject([
      { type: "paragraph", content: [] },
    ]);
  });

  it("always leaves a page that can be stored", () => {
    const brokenSeeds = Array.from({ length: 500 }, (_, seed) => {
      return seed;
    }).filter((seed) => {
      const document = DataPageDocument.filterBlocks(
        makeRandomDataPage({ seed }),
        ({ type }) => {
          return type !== "gadget" && type !== "paragraph";
        },
      );
      return DataPageDocument.getStorageProblems(document).length > 0;
    });

    expect(brokenSeeds).toEqual([]);
  });

  it.each([
    ["with a colliding inner id", "x", false],
    ["without a colliding inner id", "z", false],
    ["inside a cell container", "x", true],
  ])(
    "keeps a cell-locked row locked when filtering empties its sibling column %s",
    (_label, firstInnerId, wrapInContainer) => {
      const innerRow = {
        type: "row",
        id: "inner-row",
        columns: [
          {
            id: "inner-c1",
            width: 600,
            blocks: [{ type: "divider", id: firstInnerId }],
          },
          {
            id: "inner-c2",
            width: 600,
            blocks: [{ type: "divider", id: "y" }],
          },
        ],
      };
      const firstColumnBlock = wrapInContainer
        ? {
            type: "container",
            id: "cell-box",
            surface: "card",
            blocks: [innerRow],
          }
        : innerRow;
      const source = {
        ...(DataPageDocument.toJson(DataPageDocument.makeEmpty()) as object),
        blocks: [
          { type: "divider", id: "x" },
          {
            type: "row",
            id: "outer-row",
            columns: [
              { id: "c1", width: 600, blocks: [firstColumnBlock] },
              {
                id: "c2",
                width: 600,
                blocks: [{ type: "divider", id: "remove" }],
              },
            ],
          },
        ],
      };

      const opened = DataPageDocument.fromJson(source);
      expect(opened.status).toBe("ready");
      if (opened.status !== "ready") {
        throw new Error("Expected a readable page");
      }

      const filtered = DataPageDocument.filterBlocks(
        opened.document,
        (block) => {
          return block.type === "unknown" || block.id !== "remove";
        },
      );
      expect(DataPageDocument.getStorageProblems(filtered)).toEqual([]);
      expect(DataPageDocument.getIds(filtered)).not.toContain("remove");

      const roundTrip = DataPageDocument.fromJson(
        JSON.parse(JSON.stringify(DataPageDocument.toJson(filtered))),
      );
      expect(roundTrip).toEqual({ status: "ready", document: filtered });
      expect(DataPageDocument.getBlocks(filtered)).toContainEqual({
        type: "unknown",
        raw: innerRow,
      });
    },
  );
});
