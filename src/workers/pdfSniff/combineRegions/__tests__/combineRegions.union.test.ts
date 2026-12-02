import { describe, expect, it } from "vitest";
import { canKeepPrintedColumns, combineRegions } from "../combineRegions";
import { createExtractedTable, DOC } from "./combineRegions.fixtures";
import type { ExtractedTable } from "../../pdfSniff.types";

describe("combineRegions: natural union and mode selection", () => {
  it("unions regions whose headers match", () => {
    const result = combineRegions({
      tables: [
        createExtractedTable("a", [
          ["District", "Cases"],
          ["Gao", "1204"],
        ]),
        createExtractedTable("b", [
          ["District", "Cases"],
          ["Mopti", "987"],
        ]),
      ],
      regionLabels: { a: "Page 4", b: "Page 5" },
      documentMetadata: DOC,
    });

    expect(result.outputMode).toBe("natural");
    expect(result.cells).toEqual([
      ["District", "Cases"],
      ["Gao", "1204"],
      ["Mopti", "987"],
    ]);
  });

  it("treats headers differing only by case or spacing as matching", () => {
    const result = combineRegions({
      tables: [
        createExtractedTable("a", [
          ["District", "Cases"],
          ["Gao", "1204"],
        ]),
        createExtractedTable("b", [
          [" district ", "CASES"],
          ["Mopti", "987"],
        ]),
      ],
      regionLabels: { a: "Page 4", b: "Page 5" },
      documentMetadata: DOC,
    });

    expect(result.outputMode).toBe("natural");
    expect(result.cells).toHaveLength(3);
  });

  it("keeps a single region in its natural schema", () => {
    const result = combineRegions({
      tables: [
        createExtractedTable("a", [
          ["District", "Cases"],
          ["Gao", "1204"],
        ]),
      ],
      regionLabels: { a: "Table" },
      documentMetadata: DOC,
    });

    expect(result.outputMode).toBe("natural");
    expect(result.cells[0]).toEqual(["District", "Cases"]);
  });

  it("honours an explicit observations request for one region", () => {
    const result = combineRegions({
      tables: [
        createExtractedTable("a", [
          ["label", "value"],
          ["Khartoum", "408"],
        ]),
      ],
      regionLabels: { a: "Deaths" },
      documentMetadata: DOC,
      outputMode: "observations",
    });

    expect(result.outputMode).toBe("observations");
  });

  it("keeps units out of natural mode entirely", () => {
    const map: ExtractedTable = {
      ...createExtractedTable("a", [
        ["label", "value"],
        ["Khartoum", "408"],
      ]),
      rowUnits: ["n"],
    };

    const result = combineRegions({
      tables: [map],
      regionLabels: { a: "Deaths by state" },
      documentMetadata: DOC,
    });

    expect(result.outputMode).toBe("natural");
    expect(result.cells).toEqual([
      ["label", "value"],
      ["Khartoum", "408"],
    ]);
  });

  it("returns an empty result for no tables", () => {
    const result = combineRegions({
      tables: [],
      regionLabels: {},
      documentMetadata: DOC,
    });

    expect(result.cells).toEqual([]);
  });
});

describe("canKeepPrintedColumns", () => {
  // The control asks this to decide whether keeping the printed columns is on
  // offer at all, so it has to agree with what `combineRegions` then does.
  it("is true when the same table continues onto another page", () => {
    const tables = [
      createExtractedTable("r1", [
        ["District", "Cases"],
        ["Khartoum", "12"],
      ]),
      createExtractedTable("r2", [
        ["district", "cases"],
        ["Gezira", "8"],
      ]),
    ];

    expect(canKeepPrintedColumns({ tables })).toBe(true);
    expect(
      combineRegions({ tables, regionLabels: {}, documentMetadata: DOC })
        .outputMode,
    ).toBe("natural");
  });

  it("is false when two regions print different columns", () => {
    const tables = [
      createExtractedTable("r1", [
        ["district", "cases"],
        ["Khartoum", "12"],
      ]),
      createExtractedTable("r2", [
        ["label", "value"],
        ["Week 1", "12"],
      ]),
    ];

    expect(canKeepPrintedColumns({ tables })).toBe(false);
    expect(
      combineRegions({ tables, regionLabels: {}, documentMetadata: DOC })
        .outputMode,
    ).toBe("observations");
  });

  it("is false when nothing produced rows", () => {
    expect(
      canKeepPrintedColumns({
        tables: [createExtractedTable("r1", [["district", "cases"]])],
      }),
    ).toBe(false);
  });
});
