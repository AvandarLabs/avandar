import { expect } from "@playwright/test";
import type { Locator } from "@playwright/test";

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
  await expect(dialog).toBeInViewport({ ratio: 0.99, timeout: 3_000 });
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
