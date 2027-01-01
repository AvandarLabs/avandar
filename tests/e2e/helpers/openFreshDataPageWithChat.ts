import { expect } from "../fixtures/e2e.fixture";
import { seedDataPage } from "./seedDataPage";
import { LONG_WAIT } from "./timeouts";
import type { Locator, Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Mocked hosted chat reply for a data page P-block turn. */
export type ChatDataPageBlockResponse = {
  assistantText: string;
  mapUnavailable?: true;
  dataPageBlock?:
    | {
        kind: "DataViz";
        prompt: string;
        sql: string;
        vizType: "bar" | "line" | "area" | "scatter" | "pie" | "table";
      }
    | {
        kind: "Map";
        mapId: string;
      };
};

type OpenFreshDataPageWithChatOptions = {
  admin: SupabaseClient;
  dataPageIds: string[];
  ownerEmail: string;
  page: Page;
  workspaceId: string;
  workspaceSlug: string;
};

/**
 * Opens a newly seeded legacy data page editor with chat ready for a prompt.
 * Use in data-page-chat E2E specs after sign-in, such as a saved-map turn.
 */
export async function openFreshDataPageWithChat(
  options: Readonly<OpenFreshDataPageWithChatOptions>,
): Promise<{ dataPageId: string; composer: Locator }> {
  const { admin, dataPageIds, ownerEmail, page, workspaceId, workspaceSlug } =
    options;
  const dataPageId = await seedDataPage({
    admin,
    ownerEmail,
    workspaceId,
    name: `Chat dashboard ${crypto.randomUUID()}`,
  });
  dataPageIds.push(dataPageId);
  await page.goto(`/${workspaceSlug}/dashboards/edit/${dataPageId}`);
  const chatToggle = page.getByRole("button", { name: /^chat$/i });
  await expect(chatToggle).toBeVisible({ timeout: LONG_WAIT });
  if ((await chatToggle.getAttribute("aria-pressed")) !== "true") {
    await chatToggle.click();
  }
  const composer = page
    .getByPlaceholder(/Ask me to add a chart|Pídeme que agregue un gráfico/i)
    .or(page.locator('[data-testid="composer-input"]'))
    .first();
  await expect(composer).toBeInViewport();
  return { dataPageId, composer };
}
