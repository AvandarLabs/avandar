import { PersonLedSupportCalendarTestState } from "./PersonLedSupportCalendarTestState";

const { booking: _booking } = PersonLedSupportCalendarTestState;

import assert from "node:assert/strict";
import { SvgAttributes } from "../../../../../../tests/helpers/SvgAttributes";
import { PlannerVisibilityAssertions } from "../../PlannerVisibilityAssertions";

/** From the middle of the tab to each hand, which hold it side by side. */
const GRIPS = { participant: -7, worker: 7 };
/** From the top of the visit's card up to the middle of its tab. */
const RISE = 5;

/** Asserts that a hand is on its own half of the visit's tab. */
export function assertHandOnTab({
  markup,
  bookingId,
  person,
}: Readonly<{
  markup: string;
  bookingId: string;
  person: keyof typeof GRIPS;
}>): void {
  const { x, y, width } = PlannerVisibilityAssertions.getBookingBoxFromMarkup(
    _booking({ markup, id: bookingId }),
  );
  const hand = SvgAttributes.fromMarker({ markup, marker: `${person}-hand` });
  const [handX, handY] = ["cx", "cy"].map((name) => {
    return SvgAttributes.getNumberFromMarkup({ attributes: hand, name });
  });
  assert.ok(Math.abs(handX - (x + width / 2 + GRIPS[person])) < 1e-6);
  assert.ok(Math.abs(handY - (y - RISE)) < 1e-6);
}
