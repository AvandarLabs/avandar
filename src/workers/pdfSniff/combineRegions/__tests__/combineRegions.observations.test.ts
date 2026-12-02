import { describe, expect, it } from "vitest";
import { combineRegions } from "../combineRegions";
import {
  columnOf,
  createExtractedTable,
  DOC,
  pillarsWith,
  rowsFromPillars,
} from "./combineRegions.fixtures";
import type { ExtractedTable } from "../../pdfSniff.types";

describe("combineRegions: observations normalisation", () => {
  it("normalises regions with different headers to observations", () => {
    const result = combineRegions({
      tables: [
        createExtractedTable("map", [
          ["label", "value"],
          ["Khartoum", "408"],
        ]),
        createExtractedTable("kpi", [
          ["label", "value", "unit"],
          ["cases", "83000", "n"],
        ]),
      ],
      regionLabels: { map: "Deaths by state", kpi: "Headline figures" },
      documentMetadata: DOC,
    });

    expect(result.outputMode).toBe("observations");
    expect(result.cells[0]).toEqual([
      "subject",
      "metric",
      "value",
      "unit",
      "period",
      "page",
      "region_label",
      "confidence",
      "extracted_by",
      "source_text",
      "doc_title",
      "doc_org",
      "doc_date",
      "doc_report_no",
    ]);
  });

  it("carries document metadata onto every observation row", () => {
    // This is the join key that lets sitrep #1 and #2 stack.
    const result = combineRegions({
      tables: [
        createExtractedTable("map", [
          ["label", "value"],
          ["Khartoum", "408"],
        ]),
        createExtractedTable("kpi", [
          ["a", "b", "c"],
          ["1", "2", "3"],
        ]),
      ],
      regionLabels: { map: "m", kpi: "k" },
      documentMetadata: DOC,
    });

    result.cells.slice(1).forEach((row) => {
      expect(row).toContain("Sudan Cholera Operational Update");
      expect(row).toContain("2025-07-03");
    });
  });

  it("marks a flagged row's confidence as needing review", () => {
    const flagged: ExtractedTable = {
      ...createExtractedTable("a", [
        ["label", "value"],
        ["Khartoum", "408"],
      ]),
      flags: [
        {
          rowIndex: 0,
          columnIndex: 0,
          reason: "ambiguous_association",
          detail: "near tie",
        },
      ],
    };

    const result = combineRegions({
      tables: [
        flagged,
        createExtractedTable("b", [
          ["x", "y", "z"],
          ["1", "2", "3"],
        ]),
      ],
      regionLabels: { a: "m", b: "k" },
      documentMetadata: DOC,
    });

    const confidenceIndex = result.cells[0]!.indexOf("confidence");
    expect(result.cells[1]![confidenceIndex]).toBe("review");
  });

  it("mines figures out of repeating-blocks prose rather than putting a paragraph in the value column", () => {
    const sentence =
      "To strengthen surveillance, WHO has expanded EWARS to 573 health " +
      "facilities.";
    const result = pillarsWith([
      "1",
      "Surveillance, early detection and case management",
      sentence,
      "Reporting delays continue to hinder timely confirmation of cases.",
    ]);
    const pillarRows = rowsFromPillars(result);

    expect(pillarRows).toHaveLength(1);
    expect(pillarRows[0]![columnOf(result, "subject")]).toBe(
      "Surveillance, early detection and case management",
    );
    expect(pillarRows[0]![columnOf(result, "metric")]).toBe(
      "health facilities",
    );
    expect(pillarRows[0]![columnOf(result, "value")]).toBe("573");
    expect(pillarRows[0]![columnOf(result, "unit")]).toBe("n");
    expect(pillarRows[0]![columnOf(result, "source_text")]).toBe(sentence);
  });

  it("prefers a measurement's own subject to the row's heading", () => {
    const result = pillarsWith([
      "1",
      "Surveillance, early detection and case management",
      "To strengthen surveillance, WHO has expanded EWARS to 573 health " +
        "facilities in Darfur.",
      "No figures in this field.",
    ]);
    const pillarRows = rowsFromPillars(result);

    expect(pillarRows).toHaveLength(1);
    expect(pillarRows[0]![columnOf(result, "subject")]).toBe("Darfur");
    expect(pillarRows[0]![columnOf(result, "value")]).toBe("573");
  });

  it("drops a repeating-blocks row whose prose carries no figures", () => {
    const result = pillarsWith([
      "2",
      "Community engagement",
      "Partners continued to hold listening sessions with affected residents.",
      "Reporting delays continue to hinder timely confirmation.",
    ]);

    expect(rowsFromPillars(result)).toEqual([]);
    // The other region still contributes, so this is one dropped row rather
    // than a combine that gave up.
    expect(result.cells).toHaveLength(2);
  });

  it("leaves a row whose value is already numeric on the direct path", () => {
    const result = combineRegions({
      tables: [
        createExtractedTable("map", [
          ["label", "value"],
          ["Khartoum", "408"],
        ]),
        createExtractedTable("kpi", [
          ["label", "value", "unit"],
          ["Case fatality rate", "2.6", "percent"],
        ]),
      ],
      regionLabels: { map: "Deaths by state", kpi: "Headline figures" },
      documentMetadata: DOC,
    });

    expect(result.cells).toHaveLength(3);
    expect(result.cells[1]![columnOf(result, "subject")]).toBe("Khartoum");
    expect(result.cells[1]![columnOf(result, "value")]).toBe("408");
    expect(result.cells[1]![columnOf(result, "unit")]).toBe("n");
    expect(result.cells[2]![columnOf(result, "value")]).toBe("2.6");
    expect(result.cells[2]![columnOf(result, "unit")]).toBe("percent");
  });

  it("reads a row's unit from the table's parallel metadata", () => {
    // A labelled graphic's natural schema is [label, value]: a `unit` column
    // there would be noise the document never printed. Observations mode
    // still has to tell 2.6% from a count of 2.6, so the unit rides beside
    // the cells instead.
    const tiles: ExtractedTable = {
      ...createExtractedTable("tiles", [
        ["label", "value"],
        ["Cases", "83000"],
        ["Case fatality rate", "2.6"],
      ]),
      rowUnits: ["n", "percent"],
    };

    const result = combineRegions({
      tables: [
        tiles,
        createExtractedTable("x", [
          ["a", "b", "c"],
          ["1", "2", "3"],
        ]),
      ],
      regionLabels: { tiles: "Headline figures", x: "Other" },
      documentMetadata: DOC,
    });

    expect(result.cells[1]![columnOf(result, "value")]).toBe("83000");
    expect(result.cells[1]![columnOf(result, "unit")]).toBe("n");
    expect(result.cells[2]![columnOf(result, "value")]).toBe("2.6");
    expect(result.cells[2]![columnOf(result, "unit")]).toBe("percent");
  });

  it("still falls back to a bare count where no unit was read", () => {
    const result = combineRegions({
      tables: [
        createExtractedTable("map", [
          ["label", "value"],
          ["Khartoum", "408"],
        ]),
        createExtractedTable("x", [
          ["a", "b", "c"],
          ["1", "2", "3"],
        ]),
      ],
      regionLabels: { map: "Deaths by state", x: "Other" },
      documentMetadata: DOC,
    });

    expect(result.cells[1]![columnOf(result, "unit")]).toBe("n");
  });

  it("lets a region's own unit column win over the parallel metadata", () => {
    // `extractProseMeasures` names a unit per row in its own schema. Nothing
    // should be able to overrule the extractor that read the sentence.
    const prose: ExtractedTable = {
      ...createExtractedTable("prose", [
        ["subject", "metric", "value", "unit", "source_text"],
        ["Sudan", "case fatality rate", "2.6", "percent", "..."],
      ]),
      rowUnits: ["n"],
    };

    const result = combineRegions({
      tables: [
        prose,
        createExtractedTable("x", [
          ["a", "b", "c"],
          ["1", "2", "3"],
        ]),
      ],
      regionLabels: { prose: "Situation update", x: "Other" },
      documentMetadata: DOC,
    });

    expect(result.cells[1]![columnOf(result, "unit")]).toBe("percent");
  });
});
