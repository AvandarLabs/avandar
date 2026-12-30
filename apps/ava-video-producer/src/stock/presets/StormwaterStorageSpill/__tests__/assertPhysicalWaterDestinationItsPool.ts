import assert from "node:assert/strict";
import { SvgAttributes } from "../../../../../tests/helpers/SvgAttributes";
import { type AssertPhysicalWaterDestinationItsPoolOptions } from "./StormwaterStorageSpillContractTestState.types";

/** Asserts an independently authored portion of the rendered contract. */
export function assertPhysicalWaterDestinationItsPool({
  pool,
  color,
  destination,
  physical,
  overflowSide,
}: Readonly<AssertPhysicalWaterDestinationItsPoolOptions>): void {
  assert.equal(pool.match(/fill="([^"]+)"/)![1], color);
  const left = SvgAttributes.getNumberFromMarkup({
    attributes: pool,
    name: "x",
  });
  const right =
    left +
    SvgAttributes.getNumberFromMarkup({ attributes: pool, name: "width" });
  // Before the end at which the water arrives, or in the middle of the basin.
  const expectedKeyX = {
    detained: (left + right) / 2,
    infiltration: right + 18,
    discharge: left - 18,
    overflow: overflowSide === "left" ? right + 28 : left - 28,
  }[destination]!;
  const keyX = SvgAttributes.getNumberFromMarkup({
    attributes: physical,
    name: "cx",
  });
  assert.ok(
    Math.abs(keyX - expectedKeyX) < 1e-9,
    `${destination} key at ${keyX}, not ${expectedKeyX}`,
  );
}
