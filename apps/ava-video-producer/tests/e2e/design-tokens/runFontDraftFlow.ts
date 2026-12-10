import { expect, type Locator, type Page } from "@playwright/test";
import { DesignTokenDownloads } from "./DesignTokenDownloads";

type ExportPayload = {
  id: string;
  options: Record<string, unknown>;
};

type RunFontDraftFlowOptions = {
  page: Page;
  themeId: string;
  themeLabel: string;
  getPayload: () => ExportPayload | undefined;
};

const CURATED_FACES = [
  ...["400", "500", "600", "700"].flatMap((weight) => {
    return [
      `Avandar Grove|${weight}`,
      `Avandar Screen|${weight}`,
      `Avandar Circuit|${weight}`,
    ];
  }),
  "Avandar Symbols|400",
  "Avandar Control Symbols|400",
].sort();

async function _listLoadedPlayerFaces(page: Page): Promise<string[]> {
  const handle = await page.locator("iframe").first().elementHandle();
  const frame = await handle?.contentFrame();
  if (!frame) {
    throw new Error("Expected the live player iframe");
  }
  return frame.evaluate(() => {
    return [...document.fonts]
      .filter((face) => {
        return face.status === "loaded";
      })
      .map((face) => {
        return `${face.family.replace(/^['"]|['"]$/g, "")}|${face.weight}`;
      });
  });
}

async function _assertEveryCuratedFaceLoaded(page: Page): Promise<void> {
  await expect
    .poll(async () => {
      const loaded = new Set(await _listLoadedPlayerFaces(page));
      return CURATED_FACES.filter((face) => {
        return loaded.has(face);
      });
    })
    .toEqual(CURATED_FACES);
}

async function _selectPrimaryFont({
  page,
  dialog,
  optionName,
}: Readonly<{
  page: Page;
  dialog: Locator;
  optionName: RegExp;
}>): Promise<void> {
  const row = dialog
    .getByRole("region", { name: "Look and feel" })
    .locator('[data-token-path="atomic.fontFamily.primary"]');
  await row.getByRole("combobox", { name: "Font face · Primary" }).click();
  await page.getByRole("option", { name: optionName }).click();
}

async function _assertFontOverflowAndStaleState(
  options: Readonly<{ page: Page; dialog: Locator }>,
): Promise<void> {
  const { page, dialog } = options;
  const frame = page.frameLocator("iframe");
  await expect(frame.locator('[data-text-fit-error="true"]')).toBeVisible({
    timeout: 15000,
  });
  await expect(frame.locator('[data-stale-preview="true"]')).toBeVisible();
  await expect(dialog.locator('[data-editor-fit-alert="true"]')).toBeVisible();
  await expect(dialog.locator('[data-fit-save-warning="true"]')).toBeVisible();
  await dialog.getByRole("tab", { name: "Details" }).click();
  await expect(
    dialog.getByRole("button", { name: "Download MP4", exact: true }),
  ).toBeDisabled();
}

async function _assertFixedFontDraftExport(
  options: Readonly<{
    page: Page;
    dialog: Locator;
    getPayload: () => ExportPayload | undefined;
  }>,
): Promise<void> {
  const { page, dialog, getPayload } = options;
  await dialog.getByRole("tab", { name: "Design tokens" }).click();
  await _selectPrimaryFont({
    page,
    dialog,
    optionName: /^Figtree Studio \(Measured/,
  });
  await expect(dialog.locator('[data-editor-fit-alert="true"]')).toHaveCount(0);
  await dialog.getByRole("tab", { name: "Details" }).click();
  const download = dialog.getByRole("button", {
    name: "Download MP4",
    exact: true,
  });
  await expect(download).toBeEnabled({ timeout: 15000 });
  await _assertEveryCuratedFaceLoaded(page);
  const identityNode = dialog.locator("[data-acknowledged-theme-hash]");
  const acknowledgedHash =
    (await identityNode.getAttribute("data-acknowledged-theme-hash")) ?? "";
  expect(acknowledgedHash.length).toBeGreaterThan(0);
  await download.click();
  await expect.poll(getPayload).toBeTruthy();
  const payload = getPayload();
  if (!payload) {
    throw new Error("Expected intercepted export payload");
  }
  await DesignTokenDownloads.assertDeliveryMatchesAcknowledgedDraft({
    payload,
    acknowledgedHash,
  });
}

/**
 * Drives the browser font-draft flow: open composition, select overflowing
 * measured face, verify diagnostics/stale banner/disabled download, switch to
 * fitting measured face, and verify export delivery matches acknowledgement.
 */
export async function runFontDraftFlow(
  options: Readonly<RunFontDraftFlowOptions>,
): Promise<void> {
  const { page, themeId, themeLabel, getPayload } = options;
  await page.goto(
    `/motion.html?section=compositions&film=shared-object-handoff&theme=${encodeURIComponent(themeId)}`,
  );
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("button", { name: "Download MP4", exact: true }),
  ).toBeEnabled({ timeout: 20000 });
  await dialog.getByRole("tab", { name: "Design tokens" }).click();
  await expect(dialog.getByRole("combobox", { name: "Theme" })).toHaveValue(
    themeLabel,
    { timeout: 10000 },
  );
  await _selectPrimaryFont({
    page,
    dialog,
    optionName: /^JetBrains Mono \(Measured/,
  });
  await _assertFontOverflowAndStaleState({ page, dialog });
  await _assertFixedFontDraftExport({ page, dialog, getPayload });
}
