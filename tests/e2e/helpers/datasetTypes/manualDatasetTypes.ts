import { randomUUID } from "node:crypto";
import { expect } from "@playwright/test";
import { jsPDF } from "jspdf";
import * as XLSX from "xlsx";
import {
  drawRegionOnPdfPreview,
  readReviewGridColumn,
} from "../../PdfImportTestHelpers";
import { signInWithEmailPassword } from "../auth";
import { deleteDatasetFixture } from "../deleteDatasetFixture";
import { LiveSourceTable } from "../liveConnectors/LiveSourceTable";
import {
  ensureCloudStorageCheckedAndSaveDataset,
  parseDatasetIdFromDataManagerUrl,
  pollUntilCloudDatasetToggleShowsOnline,
} from "../manualUploadCloudSyncFlow";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
  WORKSPACES_STORAGE_BUCKET,
} from "../supabaseAdminClient";
import { LONG_WAIT } from "../timeouts";
import type { SavedDataset } from "../saveCloudOnlyDataset";
import type { Adapter } from "./DatasetTypeRegistry";
import type { Page } from "@playwright/test";

type Upload = {
  name: string;
  mimeType: string;
  buffer: Buffer;
  review?: (page: Page) => Promise<void>;
};

async function _reviewXlsx(page: Page): Promise<void> {
  await expect(page.getByText("First 200 rows", { exact: true })).toBeVisible({
    timeout: LONG_WAIT,
  });
  const columns = page.locator("section").filter({
    has: page.getByRole("heading", { name: "Columns", exact: true }),
  });
  for (const [name, label] of [
    ["cases", "Whole number"],
    ["rate", "Decimal"],
    ["reported_on", "Date"],
    ["observed_at", "Timestamp"],
    ["flag", "Boolean"],
    ["note", "Text"],
    ["seq", "Whole number"],
  ] as const) {
    const row = columns
      .getByRole("row")
      .filter({ has: page.getByText(name, { exact: true }) });
    await row.scrollIntoViewIfNeeded();
    await expect(row.getByText(label, { exact: true })).toBeVisible();
  }
  await expect(
    page.getByRole("gridcell", { name: "2026-01-05", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("gridcell", {
      name: "2026-02-14 13:30:00.000",
      exact: true,
    }),
  ).toBeVisible();
}

function _xlsx(): Upload {
  const serials = [46027, 46067, 46111];
  const fractions = [0.25, 0.5625, 0.75];
  const sheet = XLSX.utils.aoa_to_sheet([
    "region,cases,reported_on,rate,observed_at,flag,note,seq".split(","),
    ...Array.from({ length: 701 }, (_, i) => {
      const row = LiveSourceTable.initialRows[i];
      return [
        row?.region,
        row?.cases,
        serials[i],
        row?.rate,
        row ? serials[i]! + fractions[i]! : null,
        i === 0 ? false : i === 1 ? true : null,
        i === 700 ? "review last" : i,
        i + 1,
      ];
    }),
  ]);
  [2, 3, 4].forEach((row) => {
    sheet[`C${row}`]!.z = "yyyy-mm-dd";
  });
  sheet.E2!.z = "yyyy-mm-dd hh:mm:ss";
  sheet.E4!.z = "yyyy-mm-dd hh:mm:ss";
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "Cases");
  return {
    name: "typed.xlsx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from(
      XLSX.write(workbook, { type: "array", bookType: "xlsx" }),
    ),
    review: _reviewXlsx,
  };
}

async function _expectPrintedCells({
  page,
  rows,
}: {
  page: Page;
  rows: ReadonlyArray<readonly string[]>;
}): Promise<void> {
  const reviewTable = page.getByRole("table").filter({
    has: page.getByRole("columnheader", { name: "region", exact: true }),
  });
  await expect(reviewTable.getByRole("columnheader")).toHaveText(rows[0]!);
  for (const [index, name] of rows[0]!.entries()) {
    await expect
      .poll(
        () => {
          return readReviewGridColumn({ page, columnName: name });
        },
        {
          timeout: LONG_WAIT,
        },
      )
      .toEqual(
        rows.slice(1).map((row) => {
          return row[index];
        }),
      );
  }
}

async function _reviewPdf({
  page,
  rows,
}: {
  page: Page;
  rows: ReadonlyArray<readonly string[]>;
}): Promise<void> {
  await expect(
    page.getByRole("heading", { name: "Choose what to read" }),
  ).toBeVisible({ timeout: LONG_WAIT });
  await drawRegionOnPdfPreview({
    page,
    bbox: { x0: 18, y0: 636, x1: 576, y1: 768 },
  });
  const shape = page.getByRole("combobox", { name: "Read as" });
  await expect(shape).toBeVisible({ timeout: LONG_WAIT });
  if ((await shape.inputValue()) !== "Table") {
    await shape.click();
    await page.getByRole("option", { name: "Table", exact: true }).click();
  }
  const printed = page.getByRole("radio", {
    name: "Keep the table's columns",
    exact: true,
  });
  await expect(printed).toBeChecked({ timeout: LONG_WAIT });
  await _expectPrintedCells({ page, rows });
  await page
    .getByRole("textbox", { name: "Row 2, rate", exact: true })
    .fill("2.75");
}

function _pdf(): Upload {
  const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "portrait" });
  const x = [24, 112, 172, 272, 336, 570];
  x.forEach((position) => {
    return doc.line(position, 80, position, 200);
  });
  [80, 110, 140, 170, 200].forEach((y) => {
    return doc.line(x[0]!, y, x[5]!, y);
  });
  doc.setFontSize(9);
  const rows = [
    ["region", "cases", "reported_on", "rate", "observed_at"],
    ...LiveSourceTable.initialRows.map((row) => {
      return [
        row.region,
        String(row.cases),
        row.reportedOn,
        row.region === "Highlands" ? "2.50" : String(row.rate),
        row.observedAt,
      ];
    }),
  ];
  // Emit each printed column in its own sequence to avoid synthetic
  // inter-column whitespace in PDF.js's content-stream reading order.
  rows[0]!.forEach((_, column) => {
    rows.forEach((row, index) => {
      doc.text(row[column]!, x[column]! + 4, 99 + index * 30);
    });
  });
  return {
    name: "typed.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(doc.output("arraybuffer")),
    review: async (page) => {
      await _reviewPdf({ page, rows });
    },
  };
}

/** Drives an upload from Data Sources into the saved dataset page. */
async function uploadTypedDataset({
  page,
  workspaceSlug,
  datasetName,
  upload,
}: {
  page: Page;
  workspaceSlug: string;
  datasetName: string;
  upload: Upload;
}): Promise<SavedDataset> {
  await page.getByRole("link", { name: "Data Sources" }).click();
  await page.getByRole("button", { name: "Add new dataset" }).click();
  await page.getByRole("tab", { name: "Upload" }).click();
  await page
    .getByRole("tabpanel", { name: "Upload" })
    .locator('input[type="file"]')
    .setInputFiles({
      name: upload.name,
      mimeType: upload.mimeType,
      buffer: upload.buffer,
    });
  await upload.review?.(page);
  await expect(page.getByRole("heading", { name: "Data preview" })).toBeVisible(
    { timeout: LONG_WAIT },
  );
  await page
    .getByRole("textbox", { name: "Dataset name", exact: true })
    .fill(datasetName);
  await ensureCloudStorageCheckedAndSaveDataset({ page, workspaceSlug });
  const datasetId = parseDatasetIdFromDataManagerUrl({
    url: page.url(),
    workspaceSlug,
  });
  expect(datasetId).toBeDefined();
  await pollUntilCloudDatasetToggleShowsOnline(page);
  return { datasetId: datasetId!, datasetName };
}

/** Builds the CSV transport used by manual and linked dataset checks. */
function makeTypedCsvUpload(): Upload {
  return {
    name: "typed.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      LiveSourceTable.makeCsvFromRows(LiveSourceTable.initialRows),
    ),
  };
}

async function _deleteManualDataset({
  admin,
  workspaceId,
  datasetName,
  mimeType,
}: {
  admin: ReturnType<typeof createSupabaseAdminClient>;
  workspaceId: string;
  datasetName: string;
  mimeType: string;
}): Promise<void> {
  const { data } = await admin
    .from("datasets")
    .select("id")
    .eq("workspace_id", workspaceId)
    .eq("name", datasetName)
    .maybeSingle()
    .throwOnError();
  if (data) {
    try {
      await deleteDatasetFixture({
        admin,
        workspaceId,
        datasetId: data.id,
      });
    } finally {
      if (mimeType === "application/pdf") {
        const result = await admin.storage
          .from(WORKSPACES_STORAGE_BUCKET)
          .remove([`${workspaceId}/datasets/${data.id}.original.pdf`]);
        expect(result.error).toBeNull();
      }
    }
  }
}

function _manualAdapter(makeUpload: () => Upload): Adapter {
  return async ({ page, e2eWorkerDb, check }) => {
    const admin = createSupabaseAdminClient();
    const { workspaceSlug, primaryUser } = e2eWorkerDb;
    const workspaceId = await getWorkspaceIdBySlug({
      supabaseAdminClient: admin,
      slug: workspaceSlug,
    });
    const datasetName = `typed-${randomUUID()}`;
    const upload = makeUpload();
    try {
      await signInWithEmailPassword(page, { ...primaryUser, workspaceSlug });
      const dataset = await uploadTypedDataset({
        page,
        workspaceSlug,
        datasetName,
        upload,
      });
      await check(dataset, admin);
    } finally {
      await _deleteManualDataset({
        admin,
        workspaceId,
        datasetName,
        mimeType: upload.mimeType,
      });
    }
  };
}

/**
 * Manual-upload adapters and helpers for the saved dataset contract.
 *
 * `DatasetTypeRegistry` runs `csv`, `xlsx`, and `pdf`. `linkedDatasetTypes`
 * reuses `uploadTypedDataset` after building a CSV from a live source table.
 */
export const manualDatasetTypes = {
  /** Drives an upload from Data Sources into the saved dataset page. */
  uploadTypedDataset,

  /** Builds the CSV transport used by manual and linked dataset checks. */
  makeTypedCsvUpload,

  /** Imports the controlled CSV. */
  csv: _manualAdapter(makeTypedCsvUpload),
  /** Imports the controlled workbook. */
  xlsx: _manualAdapter(_xlsx),
  /** Imports and corrects the controlled PDF table. */
  pdf: _manualAdapter(_pdf),
};
