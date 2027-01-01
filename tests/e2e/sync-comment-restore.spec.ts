import { test } from "./fixtures/e2e.fixture";
import { expectRestoredDraftPostsOnce } from "./helpers/expectRestoredDraftPostsOnce";
import { createSupabaseAdminClient } from "./helpers/supabaseAdminClient";
import { SyncTestHostBuild } from "./helpers/syncTestHost/SyncTestHostBuild/SyncTestHostBuild";

test.beforeAll(() => {
  test.setTimeout(180_000);
  SyncTestHostBuild.buildSyncTestHostBinary();
});

(
  [
    {
      title: "in the web app",
      firstPostLocation: "server",
    },
    {
      title: "on a computer that has not sent it yet",
      firstPostLocation: "computer",
    },
    {
      title: "on a computer that already sent it",
      firstPostLocation: "computer_and_server",
    },
    {
      title: "on a computer that still has it after the server refused it",
      firstPostLocation: "refused",
    },
  ] as const
).forEach(({ title, firstPostLocation }) => {
  test(`an update whose answer is lost is posted once after a reload ${title}`, async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await expectRestoredDraftPostsOnce({
      admin: createSupabaseAdminClient(),
      browser,
      baseURL,
      workspaceSlug: e2eWorkerDb.workspaceSlug,
      firstPostLocation,
      otherUserEmail: e2eWorkerDb.secondaryUser.email,
      ...e2eWorkerDb.primaryUser,
    });
  });
});
