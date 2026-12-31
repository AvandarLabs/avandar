import { expect, test } from "./fixtures/e2e.fixture";
import { signInWithEmailPassword } from "./helpers/auth";
import { getChatPanel } from "./helpers/chatPanelFlow";
import { DashboardSeedHelpers } from "./helpers/DashboardSeedHelpers";
import { deleteDashboardsByIds } from "./helpers/seedDashboard";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";

type PostedInventoryItem = {
  id: string;
  ordinal: number;
  kind: string;
  match?: { start: number; end: number };
};

type PostedChatBody = {
  context?: {
    dashboardInventory?: {
      items?: PostedInventoryItem[];
      omitted?: number;
    };
  };
};

function _buildHostedResponse(options: {
  turn: number;
  matchedToken?: string;
}): Record<string, unknown> {
  if (options.turn === 1) {
    return {
      assistantText: "",
      dashboardRename: { title: "Solicitudes Fundacion Oli" },
    };
  }
  if (options.turn === 2) {
    return {
      assistantText: "Added the intro heading at the top.",
      dashboardBlock: {
        kind: "HeadingBlock",
        text: "Executive Summary",
        level: 2,
        position: "top",
      },
    };
  }
  if (options.turn === 3) {
    if (!options.matchedToken) {
      throw new Error("Expected a matched inventory token on turn 3");
    }
    return {
      assistantText: "Added the note after the heading.",
      dashboardBlock: {
        kind: "ParagraphBlock",
        text: "Key findings below.",
        position: { after: options.matchedToken },
      },
    };
  }
  return {
    assistantText: "",
    dashboardRename: { title: "Discarded Draft Title" },
  };
}

test.describe("dashboard chat title and top-level placement", () => {
  test("renames draft, proves top and relative order, persists on Save, and discards unsaved rename", async ({
    page,
    e2eWorkerDb,
  }) => {
    const admin = createSupabaseAdminClient();
    const workspaceId = await getWorkspaceIdBySlug({
      supabaseAdminClient: admin,
      slug: e2eWorkerDb.workspaceSlug,
    });
    const owner = await DashboardSeedHelpers.getOwner({
      admin,
      ownerEmail: e2eWorkerDb.primaryUser.email,
      workspaceId,
    });
    const initialName = `Seeded Dashboard ${crypto.randomUUID().slice(0, 6)}`;
    const seededId = await DashboardSeedHelpers.insertDashboard({
      admin,
      config: DashboardSeedHelpers.makeDashboardConfigFromContent({
        title: initialName,
        content: [
          {
            type: "HeadingBlock",
            props: {
              id: "seed-heading-1",
              text: "First Section",
              level: 2,
              align: "left",
            },
          },
          {
            type: "ParagraphBlock",
            props: {
              id: "seed-para-2",
              text: "Bottom Anchor",
              align: "left",
            },
          },
        ],
      }),
      failureMessage: "Failed to seed dashboard",
      isRestricted: false,
      missingRowMessage: "Seeded dashboard returned no row",
      name: initialName,
      owner,
      slug: `e2e-hosted-placement-${crypto.randomUUID().slice(0, 8)}`,
      visibility: "draft",
      workspaceId,
    });

    const postedContexts: unknown[] = [];
    let turn = 0;
    let turn3MatchedToken: string | undefined;

    await page.route("**/functions/v1/chat/*/messages", async (route) => {
      if (route.request().method() !== "POST") {
        await route.fallback();
        return;
      }
      const body = route.request().postDataJSON() as PostedChatBody;
      postedContexts.push(body.context);
      turn += 1;
      if (turn === 3) {
        const items = body.context?.dashboardInventory?.items ?? [];
        const matched = items.find((item) => {
          return item.kind === "heading" && item.match !== undefined;
        });
        turn3MatchedToken = matched?.id;
      }
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify(
          _buildHostedResponse({ turn, matchedToken: turn3MatchedToken }),
        ),
      });
    });

    try {
      await signInWithEmailPassword(page, {
        email: e2eWorkerDb.primaryUser.email,
        password: e2eWorkerDb.primaryUser.password,
        workspaceSlug: e2eWorkerDb.workspaceSlug,
      });

      await page.goto(
        `/${e2eWorkerDb.workspaceSlug}/dashboards/edit/${seededId}`,
      );
      const editorFrame = page.locator("iframe").first().contentFrame();
      await expect(editorFrame.getByText("First Section")).toBeVisible({
        timeout: LONG_WAIT,
      });

      const chatToggle = page.getByRole("button", { name: /^chat$/i });
      if (await chatToggle.isVisible()) {
        await chatToggle.click();
      }
      const composer = page
        .getByPlaceholder(/Ask me to add a chart/i)
        .or(page.locator('[data-testid="composer-input"]'))
        .first();

      // 1. Rename dashboard: visible & tab title, no extra heading, Save hint
      await composer.fill("Ponle de titulo Solicitudes Fundacion Oli");
      await composer.press("Enter");
      await expect(page).toHaveTitle(/Solicitudes Fundacion Oli/, {
        timeout: MEDIUM_WAIT,
      });
      await expect(
        editorFrame.getByText("Solicitudes Fundacion Oli"),
      ).toBeVisible({ timeout: MEDIUM_WAIT });
      await expect(
        getChatPanel(page).getByText(
          'Renamed this dashboard to "Solicitudes Fundacion Oli". Remember to Save your changes.',
        ),
      ).toHaveCount(1, { timeout: MEDIUM_WAIT });
      // Still only the one seeded heading, no extra heading block added
      await expect(editorFrame.getByRole("heading", { level: 2 })).toHaveCount(
        1,
      );

      // 2. Insert heading at top: must appear ABOVE "First Section"
      await composer.fill("Add an Executive Summary heading at the top");
      await composer.press("Enter");
      await expect(editorFrame.getByText("Executive Summary")).toBeVisible({
        timeout: MEDIUM_WAIT,
      });

      // 3. Insert paragraph after unsaved heading using real matched token
      await composer.fill("Add a paragraph after Executive Summary");
      await composer.press("Enter");
      await expect(editorFrame.getByText("Key findings below.")).toBeVisible({
        timeout: MEDIUM_WAIT,
      });
      expect(turn3MatchedToken).toMatch(/^b[1-9]\d*$/);

      // Verify exact visual top-to-bottom order:
      // Executive Summary < Key findings below. < First Section < Bottom Anchor
      const boxSummary = await editorFrame
        .getByText("Executive Summary")
        .boundingBox();
      const boxNote = await editorFrame
        .getByText("Key findings below.")
        .boundingBox();
      const boxFirst = await editorFrame
        .getByText("First Section")
        .boundingBox();
      const boxBottom = await editorFrame
        .getByText("Bottom Anchor")
        .boundingBox();
      expect(boxSummary!.y).toBeLessThan(boxNote!.y);
      expect(boxNote!.y).toBeLessThan(boxFirst!.y);
      expect(boxFirst!.y).toBeLessThan(boxBottom!.y);

      await page.screenshot({
        path: ".temp/feat-ava-873-dashboard-chat-title-placement/acceptance/03-hosted-rename-and-placement.png",
      });

      // Privacy: saved block text never leaves the browser in posted context
      expect(JSON.stringify(postedContexts)).not.toMatch(
        /Executive Summary|First Section|Bottom Anchor/,
      );

      // 4. Save persists name + root.props.title and refreshes dashboards list
      await page.getByRole("button", { name: /^Save$/i }).click();
      await expect
        .poll(async () => {
          const { data } = await admin
            .from("dashboards")
            .select("name, config")
            .eq("id", seededId)
            .single();
          return {
            name: data?.name,
            rootTitle: (
              data?.config as { root?: { props?: { title?: string } } } | null
            )?.root?.props?.title,
          };
        })
        .toEqual({
          name: "Solicitudes Fundacion Oli",
          rootTitle: "Solicitudes Fundacion Oli",
        });

      await expect(page.getByText(/dashboard saved successfully/i)).toBeVisible(
        { timeout: MEDIUM_WAIT },
      );
      await page.getByRole("link", { name: "Dashboards", exact: true }).click();
      const savedCard = page
        .locator(".mantine-Card-root")
        .filter({ hasText: "Solicitudes Fundacion Oli" });
      await expect(savedCard).toHaveCount(1, { timeout: LONG_WAIT });

      // 5. Discard: unsaved draft rename leaves persisted name unchanged
      await savedCard.click();
      await expect(
        editorFrame.getByText("Solicitudes Fundacion Oli"),
      ).toBeVisible({ timeout: LONG_WAIT });
      if ((await chatToggle.getAttribute("aria-pressed")) !== "true") {
        await chatToggle.click();
      }
      await composer.fill("Rename this dashboard to Discarded Draft Title");
      await composer.press("Enter");
      await expect(page).toHaveTitle(/Discarded Draft Title/, {
        timeout: MEDIUM_WAIT,
      });
      await page.goto(`/${e2eWorkerDb.workspaceSlug}/dashboards`);
      const { data: afterDiscard } = await admin
        .from("dashboards")
        .select("name")
        .eq("id", seededId)
        .single();
      expect(afterDiscard?.name).toBe("Solicitudes Fundacion Oli");
    } finally {
      await deleteDashboardsByIds({ admin, dashboardIds: [seededId] });
    }
  });
});
