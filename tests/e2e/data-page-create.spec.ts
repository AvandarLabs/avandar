import { expect, test } from "./fixtures/e2e.fixture";
import { signInWithEmailPassword } from "./helpers/auth";
import { parseDataPageIdFromEditorUrl } from "./helpers/parseDataPageIdFromEditorUrl";
import { deleteDataPagesByIds } from "./helpers/seedDataPage";
import { createSupabaseAdminClient } from "./helpers/supabaseAdminClient";
import { LONG_WAIT } from "./helpers/timeouts";

test.describe("Dashboards — create via UI", () => {
  test("workspace admin can create a dashboard from the empty state", async ({
    page,
    e2eWorkerDb,
  }) => {
    const admin = createSupabaseAdminClient();
    const { workspaceSlug, primaryUser } = e2eWorkerDb;
    const createdDataPageIds: string[] = [];

    try {
      await signInWithEmailPassword(page, {
        email: primaryUser.email,
        password: primaryUser.password,
        workspaceSlug,
      });

      await page.goto(`/${workspaceSlug}/dashboards`);

      await page
        .getByRole("button", { name: "Create a dashboard" })
        .first()
        .click();

      await expect(page).toHaveURL(
        new RegExp(`/${workspaceSlug}/dashboards/edit/`),
        { timeout: LONG_WAIT },
      );

      const dataPageId = parseDataPageIdFromEditorUrl(page.url());
      if (dataPageId) {
        createdDataPageIds.push(dataPageId);
      }
    } finally {
      await deleteDataPagesByIds({ admin, dataPageIds: createdDataPageIds });
    }
  });
});
