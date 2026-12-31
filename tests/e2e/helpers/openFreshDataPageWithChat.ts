import { expect } from "../fixtures/e2e.fixture";
import { parseDataPageIdFromEditorUrl } from "./parseDataPageIdFromEditorUrl";
import { LONG_WAIT } from "./timeouts";
import type { Locator, Page } from "@playwright/test";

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

/**
 * Opens a new data page editor with chat ready for a prompt. Use it in
 * data-page-chat E2E specs after sign-in, such as a chart or saved-map turn.
 */
export async function openFreshDataPageWithChat(
  options: Readonly<{
    page: Page;
    workspaceSlug: string;
  }>,
): Promise<{ dataPageId: string; composer: Locator }> {
  const { page, workspaceSlug } = options;
  await page.getByRole("link", { name: /^(Dashboards|Tableros)$/ }).click();
  await expect(page).toHaveURL(new RegExp(`/${workspaceSlug}/dashboards`), {
    timeout: LONG_WAIT,
  });
  await page
    .getByRole("button", { name: /^(Create a dashboard|Crear un tablero)$/ })
    .first()
    .click();
  await expect(page).toHaveURL(
    new RegExp(`/${workspaceSlug}/dashboards/edit/`),
    { timeout: LONG_WAIT },
  );
  const dataPageId = parseDataPageIdFromEditorUrl(page.url());
  if (!dataPageId) {
    throw new Error(`[e2e] missing dashboard id in ${page.url()}`);
  }
  const chatToggle = page.getByRole("button", { name: /^chat$/i });
  if (await chatToggle.isVisible()) {
    await chatToggle.click();
  }
  const composer = page
    .getByPlaceholder(/Ask me to add a chart|Pídeme que agregue un gráfico/i)
    .or(page.locator('[data-testid="composer-input"]'))
    .first();
  return { dataPageId, composer };
}
