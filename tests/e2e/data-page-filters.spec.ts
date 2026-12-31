/**
 * Page filters on the page editor's development address, from choosing a field
 * to clearing it. Each test opens its own page with the same blocks over three
 * imported datasets and adds its filters the way an author does. The numbers it
 * expects are computed from the rows written to those datasets.
 */
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import {
  signInAtPath,
  withDataPageContext,
} from "./dataPagePublicLinkTestHelpers";
import { expect, test } from "./fixtures/e2e.fixture";
import { deleteDatasetFixture } from "./helpers/deleteDatasetFixture";
import { deleteMapsByIds } from "./helpers/deleteMapsByIds";
import { importDatasetViaUi } from "./helpers/importDatasetViaUi";
import { openDevDataPage } from "./helpers/openDevDataPage";
import { seedAvaMap } from "./helpers/seedAvaMap";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { tabTo } from "./helpers/tabTo";
import { MEDIUM_WAIT } from "./helpers/timeouts";
import type { E2EWorkerDb } from "./fixtures/e2e.fixture";
import type { DevDataPage } from "./helpers/openDevDataPage";
import type { Browser, Locator, Page } from "@playwright/test";

const CASE_ROWS = [
  { county: "Alameda", date: "2020-01-01", cases: 2 },
  { county: "Alameda", date: "2020-02-01", cases: 3 },
  { county: "Kern", date: "2020-01-01", cases: 4 },
  { county: "Kern", date: "2020-02-01", cases: 6 },
  { county: "Orange", date: "2020-01-01", cases: 20 },
  { county: "Orange", date: "2020-03-01", cases: 30 },
];
/** Alpine has beds and no cases, so choosing it leaves the cases empty. */
const BED_ROWS = [
  { county: "Alameda", beds: 100 },
  { county: "Alpine", beds: 5 },
  { county: "Kern", beds: 50 },
];
/** Fields enough that their list is as tall as it gets. */
const CLINIC_DETAILS = Object.fromEntries(
  Array.from({ length: 10 }, (_, index) => {
    return [`detail_${index + 1}`, "none"];
  }),
);
const CLINIC_ROWS = [
  { clinic: "North", doses: 7, ...CLINIC_DETAILS },
  { clinic: "South", doses: 9, ...CLINIC_DETAILS },
];
const CASES_FILE = "cases.csv";
const BEDS_FILE = "hospital-beds.csv";
const CLINICS_FILE = "clinics.csv";

type CaseRow = (typeof CASE_ROWS)[number];

function _sumCases(rows: readonly CaseRow[]): number {
  return rows.reduce((total, { cases }) => {
    return total + cases;
  }, 0);
}

/** The cases of each month, in order, in one county or in all of them. */
function _getMonthTotals(county?: string): number[] {
  const rows = CASE_ROWS.filter((row) => {
    return !county || row.county === county;
  });
  const months = [
    ...new Set(
      rows.map(({ date }) => {
        return date;
      }),
    ),
  ].toSorted();
  return months.map((month) => {
    return _sumCases(
      rows.filter(({ date }) => {
        return date === month;
      }),
    );
  });
}

/** Each county's part of all cases, in percent. */
function _getShares(): Record<string, number> {
  const total = _sumCases(CASE_ROWS);
  return Object.fromEntries(
    CASE_ROWS.map(({ county }) => {
      const cases = _sumCases(
        CASE_ROWS.filter((row) => {
          return row.county === county;
        }),
      );
      return [county, (100 * cases) / total];
    }),
  );
}

/*
 * What a block that did not follow says in Arabic. Some browsers put invisible
 * direction marks around a name in a list, and others do not.
 */
const ARABIC_COUNTY = String.raw`\p{Cf}*county\p{Cf}*`;
const NOT_FILTERED_ARABIC = `لم تتم التصفية حسب ${ARABIC_COUNTY}\\.`;
/** "Not filtered by county." and why, as the author reads it. */
const ARABIC_SKIPS = {
  beds: new RegExp(
    `${NOT_FILTERED_ARABIC}.*${ARABIC_COUNTY} في ` +
      String.raw`hospital-beds\.csv غير مرتبط بعد\.`,
    "u",
  ),
  doses: new RegExp(
    `${NOT_FILTERED_ARABIC}.*لا تحتوي هذه البيانات على ${ARABIC_COUNTY}\\.`,
    "u",
  ),
  map: new RegExp(
    `${NOT_FILTERED_ARABIC}.*` + String.raw`الخرائط لا تتبع عوامل التصفية بعد\.`,
    "u",
  ),
};

const TOTAL = _sumCases(CASE_ROWS);
const KERN_TOTAL = _sumCases(
  CASE_ROWS.filter(({ county }) => {
    return county === "Kern";
  }),
);

const seeded: {
  workspaceId?: string;
  mapId?: string;
  datasetIds: Record<string, string>;
} = { datasetIds: {} };

const BLOCK_IDS = {
  total: crypto.randomUUID(),
  months: crypto.randomUUID(),
  shares: crypto.randomUUID(),
  beds: crypto.randomUUID(),
  doses: crypto.randomUUID(),
  map: crypto.randomUUID(),
};

function _makeChart(
  options: Readonly<{
    id: string;
    name: string;
    sql: string;
    vizConfig: object;
  }>,
): object {
  const { id, name, sql, vizConfig } = options;
  return {
    type: "gadget",
    id,
    kind: "chart",
    name,
    settings: {
      query: { sql },
      columns: { keyedBy: "columnName", vizConfig },
    },
  };
}

function _makeBlocks(): object[] {
  const cases = seeded.datasetIds[CASES_FILE];
  return [
    {
      type: "gadget",
      id: BLOCK_IDS.total,
      kind: "number",
      name: "Total cases",
      settings: {
        query: { sql: `SELECT SUM("cases") AS "cases" FROM "${cases}"` },
      },
    },
    _makeChart({
      id: BLOCK_IDS.months,
      name: "Cases by month",
      sql:
        `SELECT "date", SUM("cases") AS "cases" FROM "${cases}" ` +
        `GROUP BY "date" ORDER BY "date"`,
      vizConfig: { vizType: "table" },
    }),
    _makeChart({
      id: BLOCK_IDS.shares,
      name: "Share of cases",
      sql:
        `SELECT "county", SUM("cases") * 100.0 / SUM(SUM("cases")) OVER () ` +
        `AS "share" FROM "${cases}" GROUP BY "county" ORDER BY "county"`,
      vizConfig: {
        vizType: "bar",
        xAxisKey: "county",
        series: [{ renderAs: "bar", key: "share" }],
        withLegend: false,
      },
    }),
    _makeChart({
      id: BLOCK_IDS.beds,
      name: "Beds by county",
      sql:
        `SELECT "county", SUM("beds") AS "beds" ` +
        `FROM "${seeded.datasetIds[BEDS_FILE]}" ` +
        `GROUP BY "county" ORDER BY "county"`,
      vizConfig: { vizType: "table" },
    }),
    _makeChart({
      id: BLOCK_IDS.doses,
      name: "Doses by clinic",
      sql:
        `SELECT "clinic", SUM("doses") AS "doses" ` +
        `FROM "${seeded.datasetIds[CLINICS_FILE]}" ` +
        `GROUP BY "clinic" ORDER BY "clinic"`,
      vizConfig: { vizType: "table" },
    }),
    {
      type: "gadget",
      id: BLOCK_IDS.map,
      kind: "map",
      name: "Where cases are",
      settings: {
        mapId: seeded.mapId,
        view: { type: "saved" },
        showLegend: true,
        isInteractive: true,
      },
    },
  ];
}

/**
 * Lets a test hold back the answer for a county: a query that names it is not
 * handed to the database until the test says so.
 */
async function _installDataHold(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const post = Worker.prototype.postMessage;
    const hold = { text: "", held: [] as Array<() => void> };
    (window as unknown as { dataHold: typeof hold }).dataHold = hold;
    Worker.prototype.postMessage = function postOrHold(
      this: Worker,
      ...args: unknown[]
    ) {
      const send = () => {
        post.apply(this, args as Parameters<typeof post>);
      };
      const data = (args[0] as { data?: unknown } | undefined)?.data;
      const isHeld =
        !!hold.text &&
        Array.isArray(data) &&
        data.some((item) => {
          return typeof item === "string" && item.includes(hold.text);
        });
      if (isHeld) {
        hold.held.push(send);
        return;
      }
      send();
    } as typeof post;
  });
}

async function _holdData({
  page,
  text,
}: {
  page: Page;
  text: string;
}): Promise<void> {
  await page.evaluate((heldText) => {
    (window as unknown as { dataHold: { text: string } }).dataHold.text =
      heldText;
  }, text);
}

async function _countHeld(page: Page): Promise<number> {
  return page.evaluate(() => {
    return (window as unknown as { dataHold: { held: unknown[] } }).dataHold
      .held.length;
  });
}

async function _releaseData(page: Page): Promise<void> {
  await page.evaluate(() => {
    const hold = (
      window as unknown as {
        dataHold: { text: string; held: Array<() => void> };
      }
    ).dataHold;
    hold.text = "";
    hold.held.splice(0).forEach((send) => {
      send();
    });
  });
}

type WithPageOptions = {
  browser: Browser;
  baseURL: string | undefined;
  e2eWorkerDb: E2EWorkerDb;
  language?: "ar";
  run: (page: Page, devPage: DevDataPage) => Promise<void>;
};

/** Opens the page in a context that can keep the datasets' rows. */
async function _withPage(options: Readonly<WithPageOptions>): Promise<void> {
  const { browser, baseURL, e2eWorkerDb, language, run } = options;
  await withDataPageContext({
    browser,
    baseURL,
    run: async (context) => {
      const page = await context.newPage();
      await _installDataHold(page);
      const devPage = await openDevDataPage(page, {
        e2eWorkerDb,
        blocks: _makeBlocks(),
        language,
      });
      await expect(
        _block({ page, name: "total" }).getByText(String(TOTAL)),
      ).toBeVisible({
        timeout: MEDIUM_WAIT,
      });
      await run(page, devPage);
    },
  });
}

function _block({
  page,
  name,
}: {
  page: Page;
  name: keyof typeof BLOCK_IDS;
}): Locator {
  return page.locator(`[data-tile-id="${BLOCK_IDS[name]}"]`);
}

/** Adds a County filter on the cases, which opens its list of counties. */
async function _addCountyFilter(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Add page filter" }).click();
  // The cases are on the most blocks, so their fields are listed first.
  await page
    .getByRole("option", { name: /^county/i })
    .first()
    .click();
  // Keys reach the popover only once focus has moved into it.
  await expect(
    page.getByRole("combobox", { name: "Search county" }),
  ).toBeFocused();
}

async function _chooseCounty({
  page,
  county,
}: {
  page: Page;
  county: string;
}): Promise<void> {
  await page.getByRole("option", { name: county, exact: true }).click();
  await page.keyboard.press("Escape");
}

/** The last cell of each row of a table block, without its header. */
async function _readLastColumn(block: Locator): Promise<number[]> {
  // Read in one step: a table that is being redrawn takes rows away, and a
  // row asked about afterwards would be waited for.
  const cells = await block
    .getByRole("row")
    .filter({ has: block.page().getByRole("gridcell") })
    .evaluateAll((rows) => {
      return rows.map((row) => {
        const rowCells = row.querySelectorAll('[role="gridcell"]');
        return rowCells[rowCells.length - 1]?.textContent ?? "";
      });
    });
  return cells.map(Number);
}

async function _expectLastColumn({
  block,
  values,
}: {
  block: Locator;
  values: readonly number[];
}): Promise<void> {
  await expect
    .poll(
      async () => {
        return _readLastColumn(block);
      },
      { timeout: MEDIUM_WAIT },
    )
    .toEqual(values);
}

/** Waits for the chart's marks to name each county's share. */
async function _expectShares({
  page,
  shares,
}: {
  page: Page;
  shares: Readonly<Record<string, number>>;
}): Promise<void> {
  const marks = _block({ page, name: "shares" }).getByRole("img", {
    name: /, share: /,
  });
  const rounded = Object.fromEntries(
    Object.entries(shares).map(([county, share]) => {
      return [county, Math.round(share)];
    }),
  );
  await expect
    .poll(
      async () => {
        // Read in one step: a chart that is being redrawn takes marks away.
        const labels = await marks.evaluateAll((elements) => {
          return elements.map((element) => {
            return element.getAttribute("aria-label") ?? "";
          });
        });
        return Object.fromEntries(
          labels.map((label) => {
            const [county, share] = label.split(", share: ");
            return [county, Math.round(Number.parseFloat(share!))];
          }),
        );
      },
      { timeout: MEDIUM_WAIT },
    )
    .toEqual(rounded);
}

/**
 * Which of a chip's two texts are cut, and how wide the chip and its value are.
 * An ellipsis is only painted, so the widths are what show a cut.
 */
async function _measureChip(chip: Locator): Promise<{
  isNameCut: boolean;
  isValueCut: boolean;
  chipWidth: number;
  valueWidth: number;
}> {
  return chip.evaluate((button) => {
    const isCut = (element: Element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const room = element.getBoundingClientRect().width;
      return range.getBoundingClientRect().width - room > 0.001;
    };
    const name = button.querySelector("[title]")!;
    const value = button.querySelector("[dir='auto']")!;
    return {
      isNameCut: isCut(name),
      isValueCut: isCut(value),
      chipWidth: button.getBoundingClientRect().width,
      valueWidth: value.getBoundingClientRect().width,
    };
  });
}

/** Turns the County filter just added into one that looks for some text. */
async function _searchCountyText({
  page,
  text,
}: {
  page: Page;
  text: string;
}): Promise<void> {
  await page.getByRole("button", { name: "Filter settings" }).click();
  await page.getByRole("radio", { name: "Text" }).check();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("textbox", { name: "Contains" }).fill(text);
  await page.keyboard.press("Escape");
}

/** Renames the filter of the chip, from its popover, which closes after. */
async function _renameFilter(
  options: Readonly<{ page: Page; chip: Locator; name: string }>,
): Promise<void> {
  const { page, chip, name } = options;
  await chip.click();
  await page.getByRole("button", { name: "Filter settings" }).click();
  await page.getByRole("textbox", { name: "Name" }).fill(name);
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.keyboard.press("Escape");
}

type ImportRowsOptions = {
  browser: Browser;
  baseURL: string | undefined;
  e2eWorkerDb: E2EWorkerDb;
  fileName: string;
  rows: ReadonlyArray<Record<string, string | number>>;
};

/** Writes the rows to a CSV file and imports it through the app. */
async function _importRows(
  options: Readonly<ImportRowsOptions>,
): Promise<void> {
  const { browser, baseURL, e2eWorkerDb, fileName, rows } = options;
  const { workspaceSlug, primaryUser } = e2eWorkerDb;
  const directory = await mkdtemp(join(tmpdir(), "e2e-page-filters-"));
  const filePath = join(directory, fileName);
  await writeFile(
    filePath,
    [
      Object.keys(rows[0]!).join(","),
      ...rows.map((row) => {
        return Object.values(row).join(",");
      }),
    ].join("\n"),
  );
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
            seeded.datasetIds[fileName] = id;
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
}

test.describe("page filters", () => {
  test.beforeAll(async ({ e2eWorkerDb }) => {
    const admin = createSupabaseAdminClient();
    seeded.workspaceId = await getWorkspaceIdBySlug({
      supabaseAdminClient: admin,
      slug: e2eWorkerDb.workspaceSlug,
    });
    seeded.mapId = await seedAvaMap({
      admin,
      workspaceId: seeded.workspaceId,
      ownerEmail: e2eWorkerDb.primaryUser.email,
      name: "Where cases are",
    });
  });

  // One hook for each import, so that each has a timeout of its own.
  for (const [fileName, rows] of [
    [CASES_FILE, CASE_ROWS],
    [BEDS_FILE, BED_ROWS],
    [CLINICS_FILE, CLINIC_ROWS],
  ] as const) {
    test.beforeAll(async ({ browser, e2eWorkerDb }, testInfo) => {
      await _importRows({
        browser,
        baseURL: testInfo.project.use.baseURL,
        e2eWorkerDb,
        fileName,
        rows,
      });
    });
  }

  test.afterAll(async () => {
    const admin = createSupabaseAdminClient();
    const { workspaceId, mapId, datasetIds } = seeded;
    const deletions = await Promise.allSettled([
      ...(mapId ? [deleteMapsByIds({ admin, mapIds: [mapId] })] : []),
      ...Object.values(datasetIds).map((datasetId) => {
        return deleteDatasetFixture({
          admin,
          datasetId,
          workspaceId: workspaceId!,
        });
      }),
    ]);
    const errors = deletions.flatMap((deletion) => {
      return deletion.status === "rejected" ? [deletion.reason] : [];
    });
    if (errors.length > 0) {
      throw new AggregateError(errors, "Page filter fixture cleanup failed");
    }
  });

  test("blocks change to a chosen county only once its numbers are there", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await _withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        const total = _block({ page, name: "total" });
        const months = _block({ page, name: "months" });
        await _expectLastColumn({ block: months, values: _getMonthTotals() });
        await _addCountyFilter(page);

        await _holdData({ page, text: "'Kern'" });
        await _chooseCounty({ page, county: "Kern" });
        await expect
          .poll(async () => {
            return _countHeld(page);
          })
          .toBeGreaterThan(0);
        await expect(
          page.getByRole("button", { name: "county, Kern" }),
        ).toBeVisible();
        await expect(total).toContainText(String(TOTAL));
        await expect(total).not.toContainText("Kern");
        await expect(months).not.toContainText("Kern");
        await _releaseData(page);

        await expect(total.getByText(String(KERN_TOTAL))).toBeVisible({
          timeout: MEDIUM_WAIT,
        });
        await expect(total).toContainText("Kern");
        await _expectLastColumn({
          block: months,
          values: _getMonthTotals("Kern"),
        });
        await expect(months).toContainText("Kern");
      },
    });
  });

  test("a block that cannot follow a chosen county says why", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await _withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        await _addCountyFilter(page);
        await _chooseCounty({ page, county: "Kern" });
        await expect(_block({ page, name: "beds" })).toContainText(
          "Not filtered by county. The county in " +
            `${BEDS_FILE} isn't linked yet.`,
        );
        await expect(_block({ page, name: "doses" })).toContainText(
          "Not filtered by county. This data has no county.",
        );
        await expect(_block({ page, name: "map" })).toContainText(
          "Not filtered by county. Maps don't follow filters yet.",
        );
      },
    });
  });

  test("a chart with its filter turned off shows every county and says so", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await _withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        await _addCountyFilter(page);
        await _chooseCounty({ page, county: "Kern" });
        await _expectShares({ page, shares: { Kern: 100 } });
        const shares = _block({ page, name: "shares" });
        await shares.getByRole("button", { name: "Edit chart" }).click();
        await expect(
          page.getByText("Filtering changes what the shares are part of."),
        ).toBeVisible();
        await page
          .getByRole("switch", { name: "Follow county" })
          .click({ force: true });
        await _expectShares({ page, shares: _getShares() });
        await expect(shares).toContainText(
          "Not filtered by county. It is turned off for this block.",
        );
      },
    });
  });

  test("a county without cases leaves nothing until it is cleared from a block", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await _withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        await _addCountyFilter(page);
        // A block only offers to follow once something is chosen.
        await _chooseCounty({ page, county: "Kern" });
        await _block({ page, name: "beds" })
          .getByRole("button", { name: "Filter this too" })
          .click();
        await page.getByRole("button", { name: "county, Kern" }).click();
        await page.getByRole("option", { name: "Alpine", exact: true }).click();
        await _chooseCounty({ page, county: "Kern" });
        const total = _block({ page, name: "total" });
        await expect(total).toContainText("Nothing for Alpine.", {
          timeout: MEDIUM_WAIT,
        });
        await total.getByRole("button", { name: "Clear county" }).click();
        await expect(total.getByText(String(TOTAL))).toBeVisible({
          timeout: MEDIUM_WAIT,
        });
        await expect(
          page.getByRole("button", { name: "county, All" }),
        ).toBeVisible();
      },
    });
  });

  test("the keyboard alone chooses a county with the app in Arabic", async ({
    browser,
    baseURL,
    browserName,
    e2eWorkerDb,
  }) => {
    await _withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      language: "ar",
      run: async (page) => {
        // WebKit moves to buttons with Option and Tab, as Safari does.
        const tabKey = browserName === "webkit" ? "Alt+Tab" : "Tab";
        await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
        await tabTo({
          control: page.getByRole("button", {
            name: "إضافة عامل تصفية للصفحة",
          }),
          tabKey,
        });
        await page.keyboard.press("Enter");
        await expect(
          page.getByRole("option", { name: /^county/ }).first(),
        ).toBeVisible();
        // Keys reach the list only once focus has moved into it.
        await expect(
          page.getByRole("combobox", { name: "البحث في الحقول" }),
        ).toBeFocused();
        await page.keyboard.press("ArrowDown");
        await page.keyboard.press("Enter");
        const search = page.getByRole("combobox", { name: /county/ });
        await expect(search).toBeFocused();
        await expect(page.getByRole("option", { name: "Kern" })).toBeVisible();
        await page.keyboard.type("Ker");
        await expect(page.getByRole("option")).toHaveCount(1);
        await page.keyboard.press("ArrowDown");
        await page.keyboard.press("Space");
        await page.keyboard.press("Escape");
        await expect(
          page.getByRole("button", { name: "county, Kern" }),
        ).toBeFocused();

        const total = _block({ page, name: "total" });
        await expect(total.getByText(String(KERN_TOTAL))).toBeVisible({
          timeout: MEDIUM_WAIT,
        });
        await _expectLastColumn({
          block: _block({ page, name: "months" }),
          values: _getMonthTotals("Kern"),
        });
        for (const name of ["beds", "doses", "map"] as const) {
          await expect(_block({ page, name })).toContainText(
            ARABIC_SKIPS[name],
          );
        }
      },
    });
  });

  test("a choice is still there after a reload because readers start with it", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await _withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page, devPage) => {
        await _addCountyFilter(page);
        await expect(
          page.getByText("Readers start with what you choose here."),
        ).toBeVisible();
        await _chooseCounty({ page, county: "Kern" });
        const stored = await devPage.read();
        expect(stored.filters).toMatchObject([{ defaults: ["Kern"] }]);
        await page.reload();
        await expect(
          page.getByRole("button", { name: "county, Kern" }),
        ).toBeVisible({ timeout: MEDIUM_WAIT });
        await expect(
          _block({ page, name: "total" }).getByText(String(KERN_TOTAL)),
        ).toBeVisible({ timeout: MEDIUM_WAIT });
      },
    });
  });

  test("other data with a county follows after one click and one undo takes it back", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await _withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        const beds = _block({ page, name: "beds" });
        const allBeds = BED_ROWS.map((row) => {
          return row.beds;
        });
        const unlinked =
          `The county in ${BEDS_FILE} isn't linked yet.` as const;
        await _addCountyFilter(page);
        await _chooseCounty({ page, county: "Kern" });
        await expect(beds).toContainText(unlinked);
        await _expectLastColumn({ block: beds, values: allBeds });
        await beds.getByRole("button", { name: "Filter this too" }).click();
        await _expectLastColumn({ block: beds, values: [50] });
        await expect(beds).not.toContainText(unlinked);
        await page.getByRole("button", { name: "Undo", exact: true }).click();
        await expect(beds).toContainText(unlinked, { timeout: MEDIUM_WAIT });
        await _expectLastColumn({ block: beds, values: allBeds });
        await expect(
          page.getByRole("button", { name: "county, Kern" }),
        ).toBeVisible();
      },
    });
  });

  test("the bar stays in reach and covers no block scrolled into view", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await _withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        await _addCountyFilter(page);
        await _chooseCounty({ page, county: "Kern" });
        const bar = page.getByRole("group", { name: "Page filters" });
        for (const size of [
          { width: 1440, height: 700 },
          { width: 375, height: 700 },
        ]) {
          await page.setViewportSize(size);
          for (const name of ["shares", "doses", "map"] as const) {
            const block = _block({ page, name });
            await expect(async () => {
              await block.evaluate((element) => {
                element.scrollIntoView();
              });
              const barBox = (await bar.boundingBox())!;
              const blockBox = (await block.boundingBox())!;
              expect(barBox.y).toBeGreaterThanOrEqual(0);
              expect(barBox.y + barBox.height).toBeLessThan(size.height);
              expect(blockBox.y).toBeGreaterThanOrEqual(
                barBox.y + barBox.height - 1,
              );
            }, `${name} at ${size.width}`).toPass({ timeout: MEDIUM_WAIT });
          }
        }
      },
    });
  });

  test("a choice too long for its chip is cut before the filter's name is", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await _withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        await _addCountyFilter(page);
        const text = "a county name that is far too long for one chip";
        await _searchCountyText({ page, text });
        const chip = page.getByRole("button", {
          name: `county, contains "${text}"`,
        });
        await expect(chip).toBeVisible();
        expect(await _measureChip(chip)).toMatchObject({
          isNameCut: false,
          isValueCut: true,
        });
      },
    });
  });

  test("a filter's name is cut only when its chip has no room for it", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await _withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        const whole = { isNameCut: false, isValueCut: false };
        await _addCountyFilter(page);
        await page.keyboard.press("Escape");
        let chip = page.getByRole("button", { name: "county, All" });
        expect(await _measureChip(chip)).toMatchObject(whole);

        const long = "Reporting health jurisdiction";
        await _renameFilter({ page, chip, name: long });
        chip = page.getByRole("button", { name: `${long}, All` });
        await expect(chip).toBeVisible();
        expect(await _measureChip(chip)).toMatchObject(whole);

        const tooLong =
          "Reporting health jurisdiction of the person who was tested";
        await _renameFilter({ page, chip, name: tooLong });
        await page.getByRole("button", { name: `${tooLong}, All` }).click();
        await _searchCountyText({
          page,
          text: "a county name far too long to show",
        });
        chip = page.getByRole("button", {
          name: new RegExp(`^${tooLong}, contains`),
        });
        await expect(chip).toBeVisible();
        const measured = await _measureChip(chip);
        expect(measured).toMatchObject({ isNameCut: true, isValueCut: true });
        expect(measured.chipWidth).toBeLessThanOrEqual(280);
        // Enough of the value is left to read its first letters.
        expect(measured.valueWidth).toBeGreaterThanOrEqual(24);
      },
    });
  });

  test("the bar is painted like the page it stays on top of", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await _withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        await _addCountyFilter(page);
        await page.keyboard.press("Escape");
        const colors = await page
          .getByRole("group", { name: "Page filters" })
          .evaluate((bar) => {
            const getColor = (element: Element) => {
              return getComputedStyle(element).backgroundColor;
            };
            let behind = bar.parentElement!;
            while (getColor(behind) === "rgba(0, 0, 0, 0)") {
              behind = behind.parentElement!;
            }
            return { bar: getColor(bar), page: getColor(behind) };
          });
        expect(colors.bar).toBe(colors.page);
      },
    });
  });

  test("a long field name wraps inside its block on a narrow screen", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await _withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        await _addCountyFilter(page);
        await page.getByRole("button", { name: "Filter settings" }).click();
        const name = "reporting_health_jurisdiction_of_the_person_tested";
        await page.getByRole("textbox", { name: "Name" }).fill(name);
        await page.getByRole("button", { name: "Back", exact: true }).click();
        await _chooseCounty({ page, county: "Kern" });
        await page.setViewportSize({ width: 375, height: 700 });
        const block = _block({ page, name: "doses" });
        for (const sentence of [
          `Not filtered by ${name}.`,
          `This data has no ${name}.`,
        ]) {
          await expect(async () => {
            const textBox = (await block.getByText(sentence).boundingBox())!;
            const blockBox = (await block.boundingBox())!;
            expect(textBox.x + textBox.width).toBeLessThanOrEqual(
              blockBox.x + blockBox.width + 1,
            );
          }, sentence).toPass({ timeout: MEDIUM_WAIT });
        }
      },
    });
  });

  test("the fields for one block's filter are all in reach in a short window", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await _withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        await page.setViewportSize({ width: 1440, height: 700 });
        // With motion, as most people have it: a popover that has moved into
        // place can hold on to what is inside it.
        await page.emulateMedia({ reducedMotion: "no-preference" });
        const doses = _block({ page, name: "doses" });
        // Puts the button where neither side of it has room for the whole
        // list.
        await doses.evaluate((element) => {
          element.scrollIntoView({ block: "end" });
        });
        await doses.getByRole("button", { name: "Edit chart" }).click();
        await page.getByRole("button", { name: "Only for this block" }).click();
        const fields = page.getByRole("dialog", {
          name: "Filter this block by",
        });
        await expect(
          fields.getByRole("option", { name: /^clinic/ }),
        ).toBeVisible();
        // Counts what a box that scrolls around the list would cut off.
        await expect(fields).toBeInViewport({ ratio: 0.99 });
        const last = fields.getByRole("option", { name: /^detail_10/ });
        await last.scrollIntoViewIfNeeded();
        await expect(last).toBeInViewport({ ratio: 0.99 });
        await fields.getByRole("option", { name: /^clinic/ }).click();
        await expect(
          page.getByRole("combobox", { name: "Search clinic" }),
        ).toBeFocused();
      },
    });
  });

  test("the clear button on a chip brings every county back", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await _withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        await _addCountyFilter(page);
        await _chooseCounty({ page, county: "Kern" });
        const total = _block({ page, name: "total" });
        await expect(total.getByText(String(KERN_TOTAL))).toBeVisible({
          timeout: MEDIUM_WAIT,
        });
        // Pressed near its top and held, as a person may, so that the pressed
        // style is drawn before the release.
        await page
          .getByRole("button", { name: "Clear county" })
          .click({ position: { x: 8, y: 4 }, delay: 200 });
        await expect(
          page.getByRole("button", { name: "county, All" }),
        ).toBeFocused();
        await expect(total.getByText(String(TOTAL))).toBeVisible({
          timeout: MEDIUM_WAIT,
        });
      },
    });
  });
});
