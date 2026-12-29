import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { clipToRegion } from "../clipToRegion/clipToRegion";
import { extractDocumentMetadata } from "../extractDocumentMetadata/extractDocumentMetadata";
import { extractProseMeasures } from "../extractors/extractProseMeasures/extractProseMeasures";
import {
  canonicalFonts,
  committedImcGeometry,
  dataRows,
  IMC,
  IMC_PDF_PRESENT,
  infoOf,
  maybeUpdateImcGateGeometry,
  pageOf,
} from "./gateDocuments.fixtures";
import type { BBox } from "../pdfSniff.types";

const IMC_SKIP_MESSAGE =
  "The IMC situation report PDF is not in the working tree, so the gate " +
  "assertions that read it from the PDF are SKIPPED. Run " +
  "`pnpm fetch-gate-fixtures` to download it. This is expected on a fresh " +
  "checkout: the document has no confirmed redistribution licence, so it is " +
  "gitignored (see public/test-data/pdf/gate/README.md). The IMC extraction " +
  "assertions still ran, against the committed page geometry, but nothing " +
  "has proved that geometry still matches the real document.";

if (!IMC_PDF_PRESENT) {
  console.warn(`\n[merge gate] ${IMC_SKIP_MESSAGE}\n`);
}

await maybeUpdateImcGateGeometry();

/** The situation-update prose in page 1's left column, above the caption. */
const IMC_PROSE: BBox = [30, 248, 385, 422];

/** Full-width "International Medical Corps Response" section on page 1. */
const IMC_RESPONSE: BBox = [30, 44, 580, 220];

describe("gate document: IMC Sudan Cholera SitRep #1 (committed geometry)", () => {
  it("reads the June case and death figures", async () => {
    const { page1 } = await committedImcGeometry();
    const region = clipToRegion({ page: page1, bbox: IMC_PROSE });
    const table = extractProseMeasures(region, { regionId: "prose" });
    const flat = JSON.stringify(table.cells);

    expect(flat).toContain("21563");
    expect(flat).toContain("388");
  });

  it("reads the spelled-out number with a trailing-clause subject", async () => {
    const { page1 } = await committedImcGeometry();
    const region = clipToRegion({ page: page1, bbox: IMC_PROSE });
    const table = extractProseMeasures(region, { regionId: "prose" });

    expect(
      dataRows(table).some((row) => {
        return row[0] === "West Darfur" && row[1] === "death" && row[2] === "1";
      }),
    ).toBe(true);
  });

  it("reads the South Darfur figures with their subject", async () => {
    const { page1 } = await committedImcGeometry();
    const region = clipToRegion({ page: page1, bbox: IMC_PROSE });
    const table = extractProseMeasures(region, { regionId: "prose" });
    const subjectOf = (value: string) => {
      return dataRows(table).find((row) => {
        return row[2] === value;
      })?.[0];
    };

    expect(
      dataRows(table).filter((row) => {
        return row[0] === "South Darfur";
      }),
    ).toHaveLength(2);
    expect(subjectOf("166")).toBe("South Darfur");
    expect(subjectOf("13")).toBe("West Darfur");
    expect(subjectOf("5")).toBe("West Darfur");
    expect(subjectOf("21563")).toBe("");
    expect(subjectOf("388")).toBe("");
  });

  it("reads the Ombada Hospital CTC figures", async () => {
    const { page1 } = await committedImcGeometry();
    const region = clipToRegion({ page: page1, bbox: IMC_RESPONSE });
    const table = extractProseMeasures(region, { regionId: "response" });
    const admitted = dataRows(table).find((row) => {
      return row[1] === "patients";
    });
    const discharged = dataRows(table).find((row) => {
      return row[1] === "discharged";
    });

    expect(admitted?.[2]).toBe("237");
    expect(discharged?.[2]).toBe("253");
  });

  it("reads the report number and date", async () => {
    const { page1, info } = await committedImcGeometry();
    const meta = extractDocumentMetadata({ page: page1, info });

    expect(meta.reportNumber).toBe("1");
    expect(meta.publishedAt).toBe("2025-06-24");
  });
});

describe.skipIf(!IMC_PDF_PRESENT)(
  "gate document: IMC Sudan Cholera SitRep #1 (from the PDF)",
  () => {
    it("still matches the committed geometry the assertions above read", async () => {
      const { page1, info, sourcePdfSha256 } = await committedImcGeometry();
      const { createHash } = await import("node:crypto");

      expect(
        createHash("sha256")
          .update(await readFile(IMC))
          .digest("hex"),
      ).toBe(sourcePdfSha256);
      expect(canonicalFonts(await pageOf(IMC, 1))).toEqual(page1);
      expect(await infoOf(IMC)).toEqual(info);
    });

    it("reads the same figures straight from the PDF", async () => {
      const table = extractProseMeasures(
        clipToRegion({ page: await pageOf(IMC, 1), bbox: IMC_PROSE }),
        { regionId: "prose" },
      );
      const flat = JSON.stringify(table.cells);

      expect(flat).toContain("21563");
      expect(flat).toContain("388");
      expect(
        dataRows(table).some((row) => {
          return row[0] === "West Darfur" && row[2] === "1";
        }),
      ).toBe(true);
    });
  },
);
