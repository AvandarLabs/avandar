import { expect, test } from "./fixtures/e2e.fixture";
import { signInWithEmailPassword } from "./helpers/auth";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";

function _buildHostedResponse(options: {
  turn: number;
  firstToken: string;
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
  return {
    assistantText: "Added the note after the heading.",
    dashboardBlock: {
      kind: "ParagraphBlock",
      text: "Key findings below.",
      position: { after: options.firstToken },
    },
  };
}

test.describe("dashboard chat title and top-level placement", () => {
  test("renames the open dashboard draft and inserts blocks at top and relative positions", async ({
    page,
    e2eWorkerDb,
  }) => {
    const postedContexts: unknown[] = [];
    let turn = 0;

    await page.route("**/functions/v1/chat/*/messages", async (route) => {
      if (route.request().method() !== "POST") {
        await route.fallback();
        return;
      }
      const body = route.request().postDataJSON() as {
        context?: { dashboardInventory?: { items?: Array<{ id: string }> } };
      };
      postedContexts.push(body.context);
      turn += 1;
      const firstToken =
        body.context?.dashboardInventory?.items?.[0]?.id ?? "b1";
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify(_buildHostedResponse({ turn, firstToken })),
      });
    });

    await signInWithEmailPassword(page, {
      email: e2eWorkerDb.primaryUser.email,
      password: e2eWorkerDb.primaryUser.password,
      workspaceSlug: e2eWorkerDb.workspaceSlug,
    });

    await page.goto(`/${e2eWorkerDb.workspaceSlug}/dashboards`);
    await page
      .getByRole("button", { name: "Create a dashboard" })
      .first()
      .click();
    await expect(page).toHaveURL(
      new RegExp(`/${e2eWorkerDb.workspaceSlug}/dashboards/edit/`),
      { timeout: LONG_WAIT },
    );

    const chatToggle = page.getByRole("button", { name: /^chat$/i });
    if (await chatToggle.isVisible()) {
      await chatToggle.click();
    }

    const composer = page
      .getByPlaceholder(/Ask me to add a chart/i)
      .or(page.locator('[data-testid="composer-input"]'))
      .first();

    // 1. Rename dashboard via hosted chat
    await composer.fill("Ponle de titulo Solicitudes Fundacion Oli");
    await composer.press("Enter");
    await expect(page).toHaveTitle(/Solicitudes Fundacion Oli/, {
      timeout: MEDIUM_WAIT,
    });

    // 2. Insert heading at top
    await composer.fill("Add an Executive Summary heading at the top");
    await composer.press("Enter");
    const editorFrame = page.locator("iframe").first().contentFrame();
    await expect(editorFrame.getByText("Executive Summary")).toBeVisible({
      timeout: MEDIUM_WAIT,
    });

    // 3. Insert paragraph after the heading using fresh turn token
    await composer.fill("Add a paragraph after Executive Summary");
    await composer.press("Enter");
    await expect(editorFrame.getByText("Key findings below.")).toBeVisible({
      timeout: MEDIUM_WAIT,
    });

    // Privacy: saved heading text never leaves the browser in posted context
    expect(JSON.stringify(postedContexts)).not.toContain("Executive Summary");
  });
});
