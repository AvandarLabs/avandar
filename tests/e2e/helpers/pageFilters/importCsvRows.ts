import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import {
  signInAtPath,
  withDataPageContext,
} from "../../dataPagePublicLinkTestHelpers";
import { importDatasetViaUi } from "../importDatasetViaUi";
import type { E2EWorkerDb } from "../../fixtures/e2e.fixture";
import type { Browser } from "@playwright/test";

type ImportRowsOptions = {
  browser: Browser;
  baseURL: string | undefined;
  e2eWorkerDb: E2EWorkerDb;
  fileName: string;
  rows: ReadonlyArray<Record<string, string | number>>;
};

async function _writeCsv({
  filePath,
  rows,
}: Readonly<
  Pick<ImportRowsOptions, "rows"> & { filePath: string }
>): Promise<void> {
  await writeFile(
    filePath,
    [
      Object.keys(rows[0]!).join(","),
      ...rows.map((row) => {
        return Object.values(row).join(",");
      }),
    ].join("\n"),
  );
}

/**
 * Writes the rows to a CSV file and imports it through the app, for example to
 * give a spec a dataset whose numbers it knows. Resolves to the dataset's id.
 */
export async function importCsvRows(
  options: Readonly<ImportRowsOptions>,
): Promise<string | undefined> {
  const { browser, baseURL, e2eWorkerDb, fileName, rows } = options;
  const { workspaceSlug, primaryUser } = e2eWorkerDb;
  const directory = await mkdtemp(join(tmpdir(), "e2e-page-filters-"));
  const filePath = join(directory, fileName);
  await _writeCsv({ filePath, rows });
  let datasetId: string | undefined;
  // WebKit can only import with a persistent profile, so Chromium does.
  const importer =
    browser.browserType().name() === "webkit"
      ? await chromium.launch({ headless: true })
      : browser;
  try {
    await withDataPageContext({
      browser: importer,
      baseURL,
      run: async (context) => {
        const page = await context.newPage();
        await signInAtPath({
          page,
          path: `/${workspaceSlug}`,
          user: primaryUser,
        });
        await importDatasetViaUi({
          page,
          workspaceSlug,
          filePath,
          expectedRowCount: rows.length,
          onDatasetCreated: (id) => {
            datasetId = id;
          },
        });
      },
    });
  } finally {
    if (importer !== browser) {
      await importer.close();
    }
    await rm(directory, { recursive: true, force: true });
  }
  return datasetId;
}
