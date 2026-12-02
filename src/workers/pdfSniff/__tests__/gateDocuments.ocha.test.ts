import { describe, expect, it } from "vitest";
import { classifyRegion } from "../classifyRegion/classifyRegion";
import { clipToRegion } from "../clipToRegion/clipToRegion";
import { combineRegions } from "../combineRegions/combineRegions";
import { extractDocumentMetadata } from "../extractDocumentMetadata/extractDocumentMetadata";
import { extractLabelledGraphic } from "../extractors/extractLabelledGraphic/extractLabelledGraphic";
import { extractRepeatingBlocks } from "../extractors/extractRepeatingBlocks/extractRepeatingBlocks";
import {
  byLabel,
  dataRows,
  flaggedRowIndices,
  infoOf,
  OCHA,
  OCHA_BARS,
  OCHA_MAP,
  OCHA_MAP_DEATHS,
  OCHA_PILLARS_PAGE2_LEFT,
  OCHA_PILLARS_PAGE2_RIGHT,
  OCHA_PILLARS_PAGE3_LEFT,
  OCHA_TILES,
  OCHA_TREND,
  pageOf,
} from "./gateDocuments.fixtures";

describe("gate document: OCHA Sudan Cholera Operational Update", () => {
  it("reads 16 state death counts from the map", async () => {
    const region = clipToRegion({
      page: await pageOf(OCHA, 1),
      bbox: OCHA_MAP,
    });
    const table = extractLabelledGraphic(region, { regionId: "map" });
    const rows = dataRows(table);

    const withValue = rows.filter((row) => {
      return row[1] !== "";
    });
    expect(withValue).toHaveLength(16);

    // The extractor also emits one empty row per label it found no figure
    // for, which is the honest report for the two unlabelled states.
    const withoutValue = rows.filter((row) => {
      return row[1] === "";
    });
    expect(
      withoutValue.map((row) => {
        return row[0];
      }),
    ).toEqual(["WEST DARFUR", "CENTRAL DARFUR"]);
    expect(rows).toHaveLength(18);
  });

  it("pairs every map figure with the right state, and none wrongly", async () => {
    const region = clipToRegion({
      page: await pageOf(OCHA, 1),
      bbox: OCHA_MAP,
    });
    const table = extractLabelledGraphic(region, { regionId: "map" });
    const valued = Object.fromEntries(
      Object.entries(byLabel(table)).filter(([, value]) => {
        return value !== "";
      }),
    );

    expect(valued).toEqual(OCHA_MAP_DEATHS);
  });

  it("reads the headline state figures exactly", async () => {
    const region = clipToRegion({
      page: await pageOf(OCHA, 1),
      bbox: OCHA_MAP,
    });
    const table = extractLabelledGraphic(region, { regionId: "map" });
    const labels = byLabel(table);

    expect(labels["KHARTOUM"]).toBe("408");
    expect(labels["WHITE NILE"]).toBe("432");
    expect(labels["AJ JAZIRAH"]).toBe("238");
    expect(labels["GEDAREF"]).toBe("225");
  });

  it("reads the map as a labelled graphic without being told to", async () => {
    const region = clipToRegion({
      page: await pageOf(OCHA, 1),
      bbox: OCHA_MAP,
    });

    expect(classifyRegion(region).shape).toBe("labelled_graphic");
  });

  it("flags no more than 6 map rows for review", async () => {
    const region = clipToRegion({
      page: await pageOf(OCHA, 1),
      bbox: OCHA_MAP,
    });
    const table = extractLabelledGraphic(region, { regionId: "map" });

    expect(flaggedRowIndices(table).size).toBeLessThanOrEqual(6);
  });

  it("reads the three KPI tiles", async () => {
    const region = clipToRegion({
      page: await pageOf(OCHA, 1),
      bbox: OCHA_TILES,
    });
    const table = extractLabelledGraphic(region, { regionId: "tiles" });

    expect(dataRows(table)).toHaveLength(3);
    expect(byLabel(table)).toEqual({
      "CASES SINCE JULY 2024": "83000",
      DEATHS: "2100",
      "CASE FATALITY RATE (CFR)": "2.6",
    });
    expect(table.flags).toHaveLength(0);
    expect(table.cells[0]).toEqual(["label", "value"]);

    const observations = combineRegions({
      tables: [table],
      regionLabels: { tiles: "Headline figures" },
      documentMetadata: {
        title: null,
        organisation: null,
        reportNumber: null,
        publishedAt: null,
      },
      outputMode: "observations",
    });
    const unitIndex = observations.cells[0]!.indexOf("unit");
    const valueIndex = observations.cells[0]!.indexOf("value");
    const unitOf = (value: string) => {
      return observations.cells.slice(1).find((row) => {
        return row[valueIndex] === value;
      })?.[unitIndex];
    };

    expect(unitOf("2.6")).toBe("percent");
    expect(unitOf("83000")).toBe("n");
    expect(unitOf("2100")).toBe("n");
  });

  it("reads the funding-by-pillar bars at their printed magnitude", async () => {
    const region = clipToRegion({
      page: await pageOf(OCHA, 3),
      bbox: OCHA_BARS,
    });
    const table = extractLabelledGraphic(region, { regionId: "bars" });

    expect(dataRows(table)).toHaveLength(6);
    expect(byLabel(table)).toEqual({
      WASH: "3000000",
      Health: "2000000",
      RCCE: "1000000",
      "Log and Supply": "1000000",
      Coordination: "1000000",
      Others: "0",
    });
    expect(table.rowUnits).toEqual(["n", "n", "n", "n", "n", "n"]);
    expect(table.flags).toEqual([]);
    expect(table.chartAxis?.scale).toBe("linear");
    expect(table.chartAxis?.tickCount).toBe(5);
    expect(table.chartAxis?.maxResidual).toBeLessThan(0.01);
    expect(dataRows(table).at(-1)).toEqual(["Others", "0"]);
  });

  it("reads all six response pillars, one column region at a time", async () => {
    const page2 = await pageOf(OCHA, 2);
    const page3 = await pageOf(OCHA, 3);
    const left = extractRepeatingBlocks(
      clipToRegion({ page: page2, bbox: OCHA_PILLARS_PAGE2_LEFT }),
      { regionId: "pillars-2l" },
    );
    const right = extractRepeatingBlocks(
      clipToRegion({ page: page2, bbox: OCHA_PILLARS_PAGE2_RIGHT }),
      { regionId: "pillars-2r" },
    );
    const sixth = extractRepeatingBlocks(
      clipToRegion({ page: page3, bbox: OCHA_PILLARS_PAGE3_LEFT }),
      { regionId: "pillars-3l" },
    );

    const combined = combineRegions({
      tables: [left, right],
      regionLabels: {},
      documentMetadata: {
        title: null,
        organisation: null,
        reportNumber: null,
        publishedAt: null,
      },
    });

    expect(combined.outputMode).toBe("natural");
    expect(combined.cells[0]).toEqual([
      "number",
      "heading",
      "Responses",
      "Challenges",
      "Priorities",
    ]);
    expect(
      combined.cells.slice(1).map((row) => {
        return row[0];
      }),
    ).toEqual(["1", "2", "3", "4", "5"]);
    expect(combined.cells[1]?.[1]).toBe(
      "Surveillance, early detection and case management",
    );
    // Every field of every whole pillar is populated: no shifted columns.
    combined.cells.slice(1).forEach((row) => {
      expect(row).toHaveLength(5);
      row.forEach((cell) => {
        expect(cell.length).toBeGreaterThan(0);
      });
    });
    expect(left.flags).toHaveLength(0);
    expect(right.flags).toHaveLength(0);

    // KNOWN GAP: Pillar 6 straddles page 3's column gutter so the left column
    // carries one field until the region model supports reading order across
    // fragments.
    expect(dataRows(sixth)).toHaveLength(1);
    expect(sixth.cells[0]).toEqual(["number", "heading", "Responses"]);
    expect(sixth.cells[1]?.[0]).toBe("6");
    expect(sixth.cells[1]?.[1]).toBe("Coordination and strategic planning");
  });

  it("reads the document's identity", async () => {
    const meta = extractDocumentMetadata({
      page: await pageOf(OCHA, 1),
      info: await infoOf(OCHA),
    });

    expect(meta.publishedAt).toBe("2025-07-03");
    expect(meta.title).toMatch(/cholera/iu);
  });

  it("reads the weekly trend chart from the area path", async () => {
    const region = clipToRegion({
      page: await pageOf(OCHA, 1),
      bbox: OCHA_TREND,
    });
    const table = extractLabelledGraphic(region, { regionId: "trend" });
    const rows = dataRows(table);

    expect(table.cells[0]).toEqual(["week", "value"]);
    expect(rows).toEqual([
      ["1", "760"],
      ["2", "617"],
      ["3", "685"],
      ["4", "675"],
      ["5", "629"],
      ["6", "644"],
      ["7", "1552"],
      ["8", "2000"],
      ["9", "668"],
      ["10", "498"],
      ["11", "582"],
      ["12", "493"],
      ["13", "631"],
      ["14", "483"],
      ["15", "528"],
      ["16", "797"],
      ["17", "1100"],
      ["18", "967"],
      ["19", "979"],
      ["20", "2784"],
      ["21", "8581"],
      ["22", "4264"],
      ["23", "3039"],
      ["24", "1819"],
      ["25", "918"],
      ["26", "364"],
    ]);
    expect(table.flags).toEqual([]);
    expect(table.rowUnits).toEqual(
      Array.from({ length: 26 }, () => {
        return "n";
      }),
    );

    expect(classifyRegion(region).shape).toBe("labelled_graphic");
  });
});
