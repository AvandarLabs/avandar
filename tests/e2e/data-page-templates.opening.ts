import { expect, test } from "./fixtures/e2e.fixture";
import { saved, createPage } from "./helpers/dataPageTemplateChecks";
import { deleteDataPagesByIds } from "./helpers/seedDataPage";
import { signInToDataPageWorkspace } from "./helpers/signInToDataPageWorkspace";
import { createSupabaseAdminClient } from "./helpers/supabaseAdminClient";
import { LONG_WAIT } from "./helpers/timeouts";

test.describe("Data page templates and setup", () => {
  test("a donor report preserves its title, template, and type through undo and redo", async ({
    page,
    e2eWorkerDb,
  }) => {
    const admin = createSupabaseAdminClient();
    const ids: string[] = [];
    try {
      await signInToDataPageWorkspace({
        page,
        options: {
          ...e2eWorkerDb.primaryUser,
          workspaceSlug: e2eWorkerDb.workspaceSlug,
        },
      });
      const id = await createPage({ page, ids });
      await page.getByLabel("Page title").fill("A gift report");
      await page.getByRole("button", { name: /Donor report/ }).click();
      await expect(page.getByLabel("Page title")).toHaveValue("A gift report");
      await expect(page.getByLabel("Page content")).toBeFocused();
      const firstSpot = page.getByLabel("Page content").locator("> p").first();
      await expect(firstSpot).toHaveAttribute("data-placeholder", /Thank them/);
      await expect
        .poll(() => {
          return firstSpot.evaluate((paragraph) => {
            const selection = document.getSelection();
            return (
              selection?.isCollapsed === true &&
              selection.anchorOffset === 0 &&
              (selection.anchorNode === paragraph ||
                paragraph.contains(selection.anchorNode))
            );
          });
        })
        .toBe(true);
      const type = async () => {
        return (
          await admin
            .from("data_pages")
            .select("page_type")
            .eq("id", id)
            .single()
            .throwOnError()
        ).data.page_type;
      };
      await saved(page);
      await expect.poll(type, { timeout: LONG_WAIT }).toBe("donor_report");
      await page.keyboard.press("ControlOrMeta+z");
      await expect(
        page.getByRole("group", { name: "Start with" }),
      ).toBeVisible();
      await expect(page.getByLabel("Page title")).toHaveValue("A gift report");
      await saved(page);
      await expect.poll(type, { timeout: LONG_WAIT }).toBe("blank");
      await page.keyboard.press("ControlOrMeta+Shift+z");
      await saved(page);
      await expect.poll(type, { timeout: LONG_WAIT }).toBe("donor_report");
      await page.reload();
      await expect(page.getByLabel("Page title")).toHaveValue("A gift report");
      await expect(page.getByLabel("Page content")).toContainText(
        "What your gift did",
      );
    } finally {
      await deleteDataPagesByIds({ admin, dataPageIds: ids });
    }
  });

  test("typing a letter dismisses the template choices", async ({
    page,
    e2eWorkerDb,
  }) => {
    const admin = createSupabaseAdminClient();
    const ids: string[] = [];
    try {
      await signInToDataPageWorkspace({
        page,
        options: {
          ...e2eWorkerDb.primaryUser,
          workspaceSlug: e2eWorkerDb.workspaceSlug,
        },
      });
      await createPage({ page, ids });
      await page.getByLabel("Page title").press("Enter");
      await page.keyboard.type("A");
      await expect(page.getByRole("group", { name: "Start with" })).toHaveCount(
        0,
      );
      await expect(page.getByLabel("Page content")).toHaveText("A");
    } finally {
      await deleteDataPagesByIds({ admin, dataPageIds: ids });
    }
  });
});
