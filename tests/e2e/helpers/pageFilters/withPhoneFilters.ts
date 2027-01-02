import { expect } from "../../fixtures/e2e.fixture";
import { seedDataPageWithDraft } from "../dataPageHelpers";
import { deleteDataPagesByIds } from "../seedDataPage";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "../supabaseAdminClient";
import { MEDIUM_WAIT } from "../timeouts";
import { installDataHold } from "./dataHoldHelpers";
import { addCountyFilter } from "./pageFilterControlsHelpers";
import type { DevDataPage } from "../openDevDataPage";
import type { setUpPageFilterSuite } from "./setUpPageFilterSuite";
import type { Page } from "@playwright/test";

/** The long label used to verify overflow handling. */
export const PHONE_LONG_NAME = "Reporting jurisdiction ".padEnd(60, "x");

type WithPage = ReturnType<typeof setUpPageFilterSuite>["withPage"];
type PhoneOptions = Omit<Parameters<WithPage>[0], "run" | "hasTouch"> & {
  withPage: WithPage;
  count?: number;
  emptyDefaults?: boolean;
  shortPage?: boolean;
  run: (page: Page) => Promise<void>;
};

async function _seedPhoneFilters({
  editor,
  devPage,
  options,
}: Readonly<{ editor: Page; devPage: DevDataPage; options: PhoneOptions }>) {
  await addCountyFilter(editor);
  await editor.keyboard.press("Escape");
  const document = await devPage.read();
  const county = document.filters[0]!;
  const count = options.count ?? 9;
  document.filters = Array.from({ length: count }, (_, index) => {
    return {
      ...county,
      id: crypto.randomUUID(),
      label:
        index === 0 ? PHONE_LONG_NAME : `County ${index + 1} ${"x".repeat(48)}`,
      defaults:
        !options.emptyDefaults && [0, count - 2, count - 1].includes(index)
          ? ["Kern"]
          : [],
    };
  });
  if (options.shortPage) {
    document.blocks = [
      {
        type: "paragraph",
        id: "intro",
        content: [{ type: "text", text: "A short page." }],
      },
    ];
  }
  const admin = createSupabaseAdminClient();
  const workspaceId = await getWorkspaceIdBySlug({
    supabaseAdminClient: admin,
    slug: options.e2eWorkerDb.workspaceSlug,
  });
  const id = await seedDataPageWithDraft({
    admin,
    workspaceId,
    ownerEmail: options.e2eWorkerDb.primaryUser.email,
    document,
  });
  return { admin, id };
}

/** Opens a saved draft with many county filters in a phone viewport. */
export async function withPhoneFilters(
  options: Readonly<PhoneOptions>,
): Promise<void> {
  const { withPage, ...phoneOptions } = options;
  await withPage({
    ...phoneOptions,
    hasTouch: true,
    run: async (editor, devPage) => {
      const { id, admin } = await _seedPhoneFilters({
        editor,
        devPage,
        options,
      });
      try {
        const page = await editor.context().newPage();
        await page.setViewportSize({ width: 375, height: 667 });
        await installDataHold(page);
        await page.goto(
          `/${options.e2eWorkerDb.workspaceSlug}/dashboards/preview/${id}`,
        );
        const bar = page.getByRole("group", { name: "Page filters" });
        await expect(bar).toBeVisible({ timeout: MEDIUM_WAIT });
        await options.run(page);
      } finally {
        await deleteDataPagesByIds({ admin, dataPageIds: [id] });
      }
    },
  });
}
