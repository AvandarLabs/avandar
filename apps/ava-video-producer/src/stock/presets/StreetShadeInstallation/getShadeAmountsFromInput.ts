import { prop, propEq } from "@avandar/utils";
import { SHADE_PLACES } from "./getShadeLayoutFromInput";
import type { Input } from "./StreetShadeInstallation.schema";

/** The shade of one site in its unit of area. */
export type ShadeAmounts = Record<
  "existing" | "added" | "shaded" | "unshaded",
  number
>;

function _getSum(amounts: readonly number[]): number {
  return amounts.reduce((sum, amount) => {
    return sum + amount;
  }, 0);
}

/** What each site has, gets and is left with, and all sites together. */
export function getShadeAmountsFromInput({
  zones,
  installations,
}: Readonly<Input>): {
  sites: ShadeAmounts[];
  total: { area: number; shaded: number; unshaded: number };
} {
  const sites = zones.map(({ id, areaM2, existingShadeM2 }): ShadeAmounts => {
    const added = _getSum(
      installations.filter(propEq("zoneId", id)).map(prop("addedShadeM2")),
    );
    const shaded = existingShadeM2 + added;
    return {
      existing: existingShadeM2,
      added,
      shaded,
      unshaded: areaM2 - shaded,
    };
  });
  const area = _getSum(zones.map(prop("areaM2")));
  const shaded =
    _getSum(zones.map(prop("existingShadeM2"))) +
    _getSum(installations.map(prop("addedShadeM2")));
  return { sites, total: { area, shaded, unshaded: area - shaded } };
}

/**
 * The final place of one installation on the bar of its site. It follows the
 * shade that was there and what stands before it in the same site.
 */
export function getStripFromInput({
  input: { zones, installations },
  index,
}: Readonly<{ input: Input; index: number }>): { x: number; width: number } {
  const { zoneId, addedShadeM2 } = installations[index];
  const { areaM2, existingShadeM2 } = zones.find(propEq("id", zoneId))!;
  const before = _getSum(
    installations
      .slice(0, index)
      .filter(propEq("zoneId", zoneId))
      .map(prop("addedShadeM2")),
  );
  const { bar } = SHADE_PLACES;
  return {
    x: bar.x + ((existingShadeM2 + before) / areaM2) * bar.width,
    width: (addedShadeM2 / areaM2) * bar.width,
  };
}
