import assert from "node:assert/strict";
import { SvgAttributes } from "../../../../../../tests/helpers/SvgAttributes";
import { type AssertConcentratedInstallationsTileTheirLeftOptions } from "./StreetShadeInstallationTestState";

/**
 * Asserts concentrated installations tile their actual zone without covering
 * unchanged neighbors.
 */
export function assertConcentratedInstallationsTileTheirLeft({
  left,
  right,
  width,
  footprint,
  groundY,
}: Readonly<AssertConcentratedInstallationsTileTheirLeftOptions>): void {
  assert.ok(left >= right - 1e-9);
  assert.ok(left + width <= 885 + 1e-9);
  const y = SvgAttributes.getNumberFromMarkup({
    attributes: footprint,
    name: "y",
  });
  assert.equal(y, groundY);
  assert.equal(
    SvgAttributes.getNumberFromMarkup({
      attributes: footprint,
      name: "height",
    }),
    30,
  );
}
