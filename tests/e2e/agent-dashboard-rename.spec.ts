import { expect, test } from "./fixtures/e2e.fixture";
import { makeRenameDashboardStream } from "./helpers/agentDashboardStreams";
import { signInWithEmailPassword } from "./helpers/auth";
import { buildScreenshotPath } from "./helpers/buildScreenshotPath";
import { openAgentChat } from "./helpers/openAgentChat";
import { deleteDashboardsByIds, seedDashboard } from "./helpers/seedDashboard";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";

/**
 * The agent renames a dashboard the user names, from the Data Explorer,
 * through a card the user confirms. The model is mocked at the agent proxy,
 * so the test checks what a cancelled and a confirmed card leave saved.
 */

test.describe("agent dashboard renames", () => {
  test("persists the new dashboard name and title only after the user confirms a rename", async ({
    page,
    e2eWorkerDb,
  }) => {
    const admin = createSupabaseAdminClient();
    const { primaryUser, workspaceSlug } = e2eWorkerDb;
    const workspaceId = await getWorkspaceIdBySlug({
      supabaseAdminClient: admin,
      slug: workspaceSlug,
    });
    const dashboardName = `Agent rename ${crypto.randomUUID().slice(0, 6)}`;
    const cancelledTitle = "Should Not Persist";
    const confirmedTitle = "Confirmed Renamed Dashboard";
    const dashboardIds: string[] = [];
    let streamTurn = 0;

    await page.addInitScript(() => {
      window.localStorage.setItem("avandar:data-agent", "on");
    });
    await page.route(
      "**/functions/v1/chat/*/agent/data-agent-v9/api/stream",
      async (route) => {
        streamTurn += 1;
        const body =
          streamTurn === 1
            ? makeRenameDashboardStream({
                callId: "call-rename-1",
                dashboardName,
                title: cancelledTitle,
              })
            : makeRenameDashboardStream({
                callId: "call-rename-2",
                dashboardName,
                title: confirmedTitle,
              });
        await route.fulfill({ contentType: "text/event-stream", body });
      },
    );

    try {
      const dashboardId = await seedDashboard({
        admin,
        workspaceId,
        ownerEmail: primaryUser.email,
        name: dashboardName,
      });
      dashboardIds.push(dashboardId);

      await signInWithEmailPassword(page, {
        email: primaryUser.email,
        password: primaryUser.password,
        workspaceSlug,
      });
      await page.goto(`/${workspaceSlug}/data-explorer`);
      await openAgentChat(page);
      const composer = page.getByLabel("Message", { exact: true });

      // 1. Cancel rename card: DB name and root.props.title stay unchanged
      await composer.fill(`Rename ${dashboardName} to ${cancelledTitle}`);
      await composer.press("Enter");
      const firstCard = page
        .getByRole("group", { name: "Rename dashboard" })
        .first();
      await expect(firstCard.getByText(cancelledTitle)).toBeVisible({
        timeout: MEDIUM_WAIT,
      });
      await firstCard.getByRole("button", { name: "Cancel" }).click();
      await expect(
        firstCard.getByText("The dashboard was not renamed."),
      ).toBeVisible({
        timeout: MEDIUM_WAIT,
      });
      const { data: afterCancel } = await admin
        .from("dashboards")
        .select("name, config")
        .eq("id", dashboardId)
        .single();
      expect(afterCancel?.name).toBe(dashboardName);
      expect(
        (
          afterCancel?.config as {
            root?: { props?: { title?: string } };
          } | null
        )?.root?.props?.title,
      ).toBe(dashboardName);

      // 2. Confirm rename card: persists both name and root.props.title
      await composer.fill(`Rename ${dashboardName} to ${confirmedTitle}`);
      await composer.press("Enter");
      const secondCard = page
        .getByRole("group", { name: "Rename dashboard" })
        .nth(1);
      await expect(secondCard.getByText(confirmedTitle)).toBeVisible({
        timeout: MEDIUM_WAIT,
      });
      await page.screenshot({
        path: buildScreenshotPath("acceptance/04-agent-rename-card.png"),
      });
      await secondCard.getByRole("button", { name: "Confirm" }).click();

      const openLink = secondCard.getByRole("link", {
        name: `Open ${confirmedTitle}`,
      });
      await expect(openLink).toBeVisible({ timeout: MEDIUM_WAIT });
      const { data: afterConfirm } = await admin
        .from("dashboards")
        .select("name, config")
        .eq("id", dashboardId)
        .single();
      expect(afterConfirm?.name).toBe(confirmedTitle);
      expect(
        (
          afterConfirm?.config as {
            root?: { props?: { title?: string } };
          } | null
        )?.root?.props?.title,
      ).toBe(confirmedTitle);

      await openLink.click();
      await expect(page).toHaveURL(/\/dashboards\/edit\//, {
        timeout: LONG_WAIT,
      });
      await expect(page).toHaveTitle(new RegExp(confirmedTitle), {
        timeout: LONG_WAIT,
      });
      await page.screenshot({
        path: buildScreenshotPath("acceptance/05-agent-rename-confirmed.png"),
      });
    } finally {
      await deleteDashboardsByIds({ admin, dashboardIds });
    }
  });
});
