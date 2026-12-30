import assert from "node:assert/strict";
import { assertDestinationKeysClearCompleteMarkup as _assertDestinationKeysClearCompleteMarkup } from "./assertDestinationKeysClearCompleteMarkup";
import { getMarkedInk } from "./stormwaterStage";
import { _render } from "./StormwaterStorageSpillTestHelpers";
import type { fixtures } from "../StormwaterStorageSpill.fixtures";

/** Asserts destination keys clear the complete visible overflow crest. */
export function assertDestinationKeysClearCompleteOverflowSide({
  overflowSide,
  input,
}: Readonly<{
  overflowSide: "left" | "right";
  input: (typeof fixtures)[number]["input"];
}>): void {
  const markup = _render({ frame: 150, input: { ...input, overflowSide } });
  const { incomingM3, infiltratedM3, dischargedM3 } = input.event;
  const segments = getMarkedInk({ markup, name: "data-crest" });
  const overflow =
    incomingM3 - infiltratedM3 - dischargedM3 - input.detentionCapacityM3;
  // Along the bank, down into the trench, and the arrowhead at the end.
  assert.equal(segments.length, overflow > 0 ? 3 : 0);
  _assertDestinationKeysClearCompleteMarkup({ markup, segments });
}
