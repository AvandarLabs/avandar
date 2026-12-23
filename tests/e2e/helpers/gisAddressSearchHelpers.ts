import { expect } from "@playwright/test";
import { expectAddressPreview } from "./expectAddressPreview";
import { layerRow } from "./gisLayerListHelpers";
import { MEDIUM_WAIT, SHORT_WAIT } from "./timeouts";
import type { Locator, Page } from "@playwright/test";

const firstCandidate = {
  label: "350 West 46th Street, New York, NY 10036, United States of America",
  latitude: 40.7603,
  longitude: -73.9885,
  confidence: 0.95,
  precision: "building",
  street: "West 46th Street",
  houseNumber: "350",
  locality: "New York",
};
const secondCandidate = {
  ...firstCandidate,
  latitude: 40.7703,
  longitude: -73.9785,
};

/** Five matches with long labels exercise scrolling in the shortened map. */
export const GEOCODE_CANDIDATES = [
  firstCandidate,
  secondCandidate,
  ...[352, 353, 354].map((houseNumber) => {
    return {
      ...firstCandidate,
      label: `${houseNumber} West 46th Street, Theater District, Manhattan, New York, NY 10036, United States of America`,
      houseNumber: String(houseNumber),
    };
  }),
] as const;

/** Checks that every part of a long search is reachable in the dialog. */
export async function expectAddressSearchReachable(
  dialog: Locator,
): Promise<void> {
  await expect(dialog).toBeInViewport({ ratio: 0.99, timeout: SHORT_WAIT });
  const controls = [
    dialog.getByRole("button", { name: "Click the map" }),
    dialog.getByRole("textbox", { name: "Latitude and longitude" }),
    dialog.getByRole("textbox", { name: "Search an address" }),
    dialog.getByRole("button", { name: /^354 West 46th Street/ }),
    dialog.getByRole("button", { name: "Show on map, match 5" }),
    dialog.getByRole("link", { name: "© OpenStreetMap contributors" }),
    dialog.getByRole("link", { name: "Powered by Geoapify" }),
  ];
  for (const control of controls) {
    await control.scrollIntoViewIfNeeded();
    await expect(control).toBeInViewport({ ratio: 0.99 });
  }
  await expect(dialog).toBeInViewport({ ratio: 0.99 });
}

/** Shows a result and checks that the map pin is visible beside the dialog. */
async function _showPreview({
  dialog,
  candidate,
  ordinal,
}: {
  dialog: Locator;
  candidate: typeof firstCandidate;
  ordinal: number;
}): Promise<void> {
  await dialog
    .getByRole("button", { name: `Show on map, match ${ordinal}` })
    .click();
  await expectAddressPreview({ dialog, candidate, ordinal });
}

type AddressSearchPreviewOptions = {
  page: Page;
  mapRegion: Locator;
  datasetName: string;
  postBodies: readonly unknown[];
  expectedBody: Readonly<{ text: string; lang: string }>;
};

async function _expectTimeoutAndRetry({
  page,
  dialog,
  postBodies,
  expectedBody,
}: Readonly<
  Pick<AddressSearchPreviewOptions, "page" | "postBodies" | "expectedBody"> & {
    dialog: Locator;
  }
>): Promise<void> {
  const input = dialog.getByRole("textbox", { name: "Search an address" });
  await input.fill("  350 W 46th St  ");
  // Allow enough time to detect an unintended debounced search.
  await page.waitForTimeout(650);
  expect.soft(postBodies).toEqual([]);
  await input.press("Enter");
  const retry = dialog.getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible({ timeout: MEDIUM_WAIT });
  await expect(dialog.getByRole("status")).toContainText(
    "Search took too long",
  );
  expect(postBodies).toEqual([expectedBody]);
  await retry.click();
  await expect(
    dialog.getByRole("link", { name: "© OpenStreetMap contributors" }),
  ).toBeVisible({ timeout: MEDIUM_WAIT });
  await expect(
    dialog.getByRole("link", { name: "Powered by Geoapify" }),
  ).toBeVisible();
  await expectAddressSearchReachable(dialog);
  expect(postBodies).toEqual([expectedBody, expectedBody]);
}

async function _expectPreviewSelection({
  dialog,
  mapRegion,
}: Readonly<{ dialog: Locator; mapRegion: Locator }>): Promise<void> {
  const chooseSecond = dialog.getByRole("button", {
    name: `${firstCandidate.label}, match 2`,
  });
  await _showPreview({
    dialog,
    candidate: firstCandidate,
    ordinal: 1,
  });
  await _showPreview({
    dialog,
    candidate: secondCandidate,
    ordinal: 2,
  });
  const previewPins = mapRegion
    .locator(".maplibregl-marker")
    .filter({ hasText: /^[12]$/ });
  await expect(previewPins.filter({ hasText: /^1$/ })).toHaveCount(0);
  await chooseSecond.click();
  await expect(dialog.getByRole("textbox", { name: "Address" })).toHaveValue(
    firstCandidate.label,
  );
  await expect(
    dialog.getByRole("link", { name: "© OpenStreetMap contributors" }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("link", { name: "Powered by Geoapify" }),
  ).toBeVisible();
  await expect(
    dialog.getByText(
      `Location: ${secondCandidate.latitude.toFixed(5)}, ${secondCandidate.longitude.toFixed(5)}`,
    ),
  ).toBeVisible();
  await expect(previewPins).toHaveCount(0);
}

/** Exercises timeout, explicit retry, short-view previews and cancellation. */
export async function verifyAddressSearchPreviewAndCancel({
  page,
  mapRegion,
  datasetName,
  postBodies,
  expectedBody,
}: Readonly<AddressSearchPreviewOptions>): Promise<void> {
  const dialog = page.getByRole("dialog", { name: "Add a place" });
  const addPlace = page.getByRole("button", { name: "Add a place" });
  const originalViewport = page.viewportSize()!;
  await addPlace.click();
  await page.setViewportSize({ width: 1280, height: 720 });
  await page
    .getByRole("button", {
      name: `More actions for the layer ${datasetName}`,
    })
    .click();
  await page.getByRole("menuitem", { name: "Feature list" }).click();
  const featureList = page.getByRole("region", { name: /^Feature list:/ });
  await expect(featureList).toBeVisible();
  await addPlace.click();
  await _expectTimeoutAndRetry({ page, dialog, postBodies, expectedBody });
  await _expectPreviewSelection({ dialog, mapRegion });
  expect(postBodies).toEqual([expectedBody, expectedBody]);
  await addPlace.click();
  await expect(dialog).toBeHidden();
  await featureList.getByRole("button", { name: "Close" }).click();
  await page.setViewportSize(originalViewport);
  await expect(
    layerRow({ page, layerName: datasetName }).getByText(/no rows/i),
  ).toBeVisible();
}

/** Mocks one timeout followed by successful matches, recording every search. */
export async function mockAddressSearch(page: Page): Promise<unknown[]> {
  const postBodies: unknown[] = [];
  // Only intercept POST, so the real browser adapter receives an HTTP 504.
  await page.route("**/functions/v1/geocode/search", async (route) => {
    if (route.request().method() !== "POST") {
      await route.fallback();
      return;
    }
    postBodies.push(route.request().postDataJSON());
    if (postBodies.length === 1) {
      await route.fulfill({ status: 504, body: "Gateway timeout" });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        candidates: GEOCODE_CANDIDATES,
      }),
    });
  });
  return postBodies;
}
