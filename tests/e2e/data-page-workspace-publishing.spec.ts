import { expect, test } from "./fixtures/e2eWithGlobalViewerMembership.fixture";
import {
  assignE2ESecondaryMemberBuiltinRoleGroup,
  restoreE2ESecondaryMemberRoleGroup,
} from "./helpers/assignE2ESecondaryMemberRole";
import { signInWithEmailPassword, switchToWorkspaceUser } from "./helpers/auth";
import { deleteDataPagesByIds, seedDataPage } from "./helpers/seedDataPage";
import { openShareModal, setGeneralAccess } from "./helpers/shareModalFlow";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";
import type { Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";

type AdminClient = SupabaseClient;

/**
 * Removes the `resource_shares` rows a spec created for a data page.
 *
 * Deleting the data page row does not take them with it: `resource_shares` is
 * polymorphic, so `resource_id` carries no foreign key to cascade from. A left
 * behind row would grant a later run's user access to a data page id that no
 * longer exists.
 */
async function _deleteDataPageShares(
  options: Readonly<{ admin: AdminClient; dataPageId: string }>,
): Promise<void> {
  const { error } = await options.admin
    .from("resource_shares")
    .delete()
    .eq("resource_type", "data_page")
    .eq("resource_id", options.dataPageId);
  if (error) {
    console.warn(`[e2e] dashboard share cleanup: ${error.message}`);
  }
}

/** Deletes a data page and every share row pointing at it. */
async function _cleanUpDataPage(
  options: Readonly<{ admin: AdminClient; dataPageId: string | undefined }>,
): Promise<void> {
  if (options.dataPageId === undefined) {
    return;
  }
  await _deleteDataPageShares({
    admin: options.admin,
    dataPageId: options.dataPageId,
  });
  await deleteDataPagesByIds({
    admin: options.admin,
    dataPageIds: [options.dataPageId],
  });
}

type SeedDataPageShareOptions = {
  admin: AdminClient;
  dataPageId: string;
  principalUserId: string;
  role: "viewer" | "editor" | "admin";
  workspaceId: string;
};

/**
 * Grants a user a direct data page share.
 *
 * A precondition, not the behavior under test: the specs that use it are about
 * what the share modal offers such a user, not about the sharing write itself
 * (which `share-modal.spec.ts` already drives through the UI).
 */
async function _seedDataPageShare(
  options: Readonly<SeedDataPageShareOptions>,
): Promise<void> {
  const { error } = await options.admin.from("resource_shares").insert({
    resource_type: "data_page",
    resource_id: options.dataPageId,
    workspace_id: options.workspaceId,
    principal_type: "user",
    principal_id: options.principalUserId,
    role: options.role,
  });
  if (error) {
    throw new Error(`Failed to seed dashboard share: ${error.message}`);
  }
}

/**
 * Publishes the open data page to the workspace through the share modal: pick
 * the audience in "General access", then apply it with the footer button.
 *
 * The two steps are deliberately separate in the product: the dropdown only
 * moves the publish target, so the assertion below is what proves the button
 * is the thing that publishes.
 */
async function _publishToWorkspaceViaShareModal(page: Page): Promise<void> {
  await openShareModal(page);
  await setGeneralAccess(page, "Workspace", "viewer");

  const dialog = page.getByRole("dialog", { name: /^Share / });
  await expect(dialog).toContainText("This dashboard is not published yet", {
    timeout: MEDIUM_WAIT,
  });
  // Wait for the custom URL check to come back before pressing publish, the
  // way a user waits for the spinner in that field to become a tick. The
  // seeded data page carries a slug, and `onPrimaryAction` refuses to publish
  // over a slug the server has not answered on yet, silently: pressing the
  // button mid-check does nothing at all and the modal never changes.
  await expect(dialog.getByLabel("Custom URL is available")).toBeVisible({
    timeout: MEDIUM_WAIT,
  });
  await dialog.getByRole("button", { name: "Publish to workspace" }).click();
  await expect(dialog).toContainText(
    "This dashboard is published to your workspace",
    { timeout: LONG_WAIT },
  );

  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toBeHidden({ timeout: MEDIUM_WAIT });
}

test.describe("dashboard workspace publishing", () => {
  test("an owner publishes to the workspace and a colleague can read it", async ({
    page,
    e2eWorkerDb,
    e2eViewerMembership,
  }) => {
    const { workspaceSlug, primaryUser, secondaryUser } = e2eWorkerDb;
    const { admin, workspaceId } = e2eViewerMembership;
    const dataPageName = "E2E workspace publish";
    let dataPageId: string | undefined;

    try {
      // Restricted with no shares opens the modal on "Only me", so picking
      // "Anyone in Data pages" is a real change the user makes, not a no-op.
      dataPageId = await seedDataPage({
        admin,
        workspaceId,
        ownerEmail: primaryUser.email,
        name: dataPageName,
        isRestricted: true,
      });

      await signInWithEmailPassword(page, {
        email: primaryUser.email,
        password: primaryUser.password,
        workspaceSlug,
      });
      await page.goto(`/${workspaceSlug}/dashboards/edit/${dataPageId}`, {
        waitUntil: "domcontentloaded",
      });
      await _publishToWorkspaceViaShareModal(page);

      await switchToWorkspaceUser(page, {
        email: secondaryUser.email,
        password: secondaryUser.password,
        workspaceSlug,
      });

      // Discovery: the colleague finds it in their own index, badged as
      // someone else's data page.
      await page.getByRole("link", { name: "Dashboards", exact: true }).click();
      const dataPageCard = page
        .locator(".mantine-Card-root")
        .filter({ hasText: dataPageName });
      await expect(dataPageCard).toHaveCount(1, { timeout: LONG_WAIT });
      await expect(dataPageCard).toContainText("Shared with you");

      // The link an owner would paste: a cold load of the workspace-scoped
      // published route.
      await page.goto(`/${workspaceSlug}/d/${dataPageId}`, {
        waitUntil: "domcontentloaded",
      });
      await expect(
        page.getByRole("heading", { name: dataPageName }),
      ).toBeVisible({ timeout: LONG_WAIT });
    } finally {
      await _cleanUpDataPage({ admin, dataPageId });
    }
  });

  test("a signed-out visitor is sent to sign in, not to the dashboard", async ({
    page,
    e2eWorkerDb,
    e2eViewerMembership,
  }) => {
    const { workspaceSlug } = e2eWorkerDb;
    const { admin, workspaceId } = e2eViewerMembership;
    const dataPageName = "E2E workspace only";
    let dataPageId: string | undefined;

    try {
      dataPageId = await seedDataPage({
        admin,
        workspaceId,
        ownerEmail: e2eWorkerDb.primaryUser.email,
        name: dataPageName,
        visibility: "workspace",
        snapshotRevision: crypto.randomUUID(),
      });

      await page.goto(`/${workspaceSlug}/d/${dataPageId}`, {
        waitUntil: "domcontentloaded",
      });

      await expect(page).toHaveURL(/\/signin/, { timeout: LONG_WAIT });
      await expect(page.getByText(dataPageName)).toHaveCount(0);
    } finally {
      await _cleanUpDataPage({ admin, dataPageId });
    }
  });

  test("a user without the Dashboards admin role cannot select the public option", async ({
    page,
    e2eWorkerDb,
    e2eViewerMembership,
  }) => {
    const { workspaceSlug, primaryUser, secondaryUser } = e2eWorkerDb;
    const { admin, workspaceId, viewerUserId } = e2eViewerMembership;
    const dataPageName = "E2E publish gate";
    let dataPageId: string | undefined;

    // Global Editor grants the Data pages app at `editor`, which is the tier
    // that may publish to the workspace but not to the web. The resource-level
    // admin share is what keeps the dropdown itself enabled, so the spec tests
    // the option's own disabled state rather than a wholly read-only modal.
    const assignResult = await assignE2ESecondaryMemberBuiltinRoleGroup({
      supabaseAdminClient: admin,
      workspaceId,
      viewerUserId,
      builtinName: "Global Editor",
    });

    try {
      dataPageId = await seedDataPage({
        admin,
        workspaceId,
        ownerEmail: primaryUser.email,
        name: dataPageName,
        isRestricted: true,
      });
      await _seedDataPageShare({
        admin,
        dataPageId,
        workspaceId,
        principalUserId: viewerUserId,
        role: "admin",
      });

      await signInWithEmailPassword(page, {
        email: secondaryUser.email,
        password: secondaryUser.password,
        workspaceSlug,
      });
      await page.goto(`/${workspaceSlug}/dashboards/edit/${dataPageId}`, {
        waitUntil: "domcontentloaded",
      });

      await openShareModal(page);
      const dialog = page.getByRole("dialog", { name: /^Share / });
      await expect(
        dialog.getByText("Only workspace admins can publish to the web."),
      ).toBeVisible({ timeout: MEDIUM_WAIT });

      await dialog.getByRole("combobox", { name: "General access" }).click();
      await expect(
        page.getByRole("option", { name: "Anyone with the link" }),
      ).toHaveAttribute("data-combobox-disabled", "true");
    } finally {
      await _cleanUpDataPage({ admin, dataPageId });
      await restoreE2ESecondaryMemberRoleGroup({
        supabaseAdminClient: admin,
        workspaceId,
        viewerUserId,
        ...assignResult,
      });
    }
  });
});
