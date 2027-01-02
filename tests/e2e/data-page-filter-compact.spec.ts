/** Compact filter targets stay separate when a block's filters wrap. */
import { expect, test } from "./fixtures/e2e.fixture";
import { seedDataPageWithDraft } from "./helpers/dataPageHelpers";
import { getPageFilterBlock } from "./helpers/pageFilters/pageFilterBlocksHelpers";
import { addCountyFilter } from "./helpers/pageFilters/pageFilterControlsHelpers";
import { setUpPageFilterSuite } from "./helpers/pageFilters/setUpPageFilterSuite";
import { deleteDataPagesByIds } from "./helpers/seedDataPage";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { MEDIUM_WAIT } from "./helpers/timeouts";
import type { E2EWorkerDb } from "./fixtures/e2e.fixture";
import type { DevDataPage } from "./helpers/openDevDataPage";
import type { Page } from "@playwright/test";

test.describe("compact filter touch targets", () => {
  const { withPage } = setUpPageFilterSuite();

  test("wrapped block filters clear only the touched filter", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      hasTouch: true,
      run: async (editor, devPage) => {
        const admin = createSupabaseAdminClient();
        const id = await _seedWrappedFilters({
          admin,
          editor,
          devPage,
          e2eWorkerDb,
        });
        try {
          const page = await editor.context().newPage();
          await page.setViewportSize({ width: 768, height: 1024 });
          await page.goto(
            `/${e2eWorkerDb.workspaceSlug}/dashboards/edit/${id}`,
          );
          await _expectEachTouchToClearOneFilter(page);
        } finally {
          await deleteDataPagesByIds({ admin, dataPageIds: [id] });
        }
      },
    });
  });
});

const LABELS = [
  "First reporting jurisdiction",
  "Second reporting jurisdiction",
];

/** Seeds a draft with two block filters for the compact touch target spec. */
async function _seedWrappedFilters({
  admin,
  editor,
  devPage,
  e2eWorkerDb,
}: Readonly<{
  admin: ReturnType<typeof createSupabaseAdminClient>;
  editor: Page;
  devPage: DevDataPage;
  e2eWorkerDb: E2EWorkerDb;
}>): Promise<string> {
  await addCountyFilter(editor);
  const document = await devPage.read();
  const county = document.filters[0]!;
  const block = document.blocks[0]!;
  if (block.type !== "gadget") {
    throw new Error("Expected a gadget");
  }
  block.ownFilters = LABELS.map((label) => {
    return {
      ...county,
      id: crypto.randomUUID(),
      label,
      defaults: ["Kern"],
    };
  });
  document.filters = [];
  const workspaceId = await getWorkspaceIdBySlug({
    supabaseAdminClient: admin,
    slug: e2eWorkerDb.workspaceSlug,
  });
  return await seedDataPageWithDraft({
    admin,
    workspaceId,
    ownerEmail: e2eWorkerDb.primaryUser.email,
    document,
  });
}

/** Checks that taps near the row boundary clear one filter at a time. */
async function _expectEachTouchToClearOneFilter(page: Page): Promise<void> {
  const total = getPageFilterBlock({ page, name: "total" });
  const first = total.getByRole("button", {
    name: `Clear ${LABELS[0]}`,
  });
  const second = total.getByRole("button", {
    name: `Clear ${LABELS[1]}`,
  });
  await expect(first).toBeVisible({ timeout: MEDIUM_WAIT });
  await first.evaluate((button) => {
    const group = button.closest(
      "[data-choosable-filter-chip]",
    )!.parentElement!;
    group.style.width = "310px";
  });
  const firstBox = (await first.boundingBox())!;
  const secondBox = (await second.boundingBox())!;
  expect(firstBox.y + firstBox.height).toBeLessThanOrEqual(secondBox.y);
  await page.touchscreen.tap(
    firstBox.x + firstBox.width / 2,
    firstBox.y + firstBox.height - 2,
  );
  await expect(
    total.getByRole("button", { name: `${LABELS[0]}, All` }),
  ).toBeVisible();
  await expect(second).toBeVisible();
  const updatedSecond = (await second.boundingBox())!;
  await page.touchscreen.tap(
    updatedSecond.x + updatedSecond.width / 2,
    updatedSecond.y + 2,
  );
  await expect(
    total.getByRole("button", { name: `${LABELS[1]}, All` }),
  ).toBeVisible();
}
