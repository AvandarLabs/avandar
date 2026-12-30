import { ReferralConsentWithdrawalTestState } from "./ReferralConsentWithdrawalTestState";

const { render: _render } = ReferralConsentWithdrawalTestState;

import assert from "node:assert/strict";
import { SvgAttributes } from "../../../../../../tests/helpers/SvgAttributes";

/**
 * Asserts the turning hand and the worker touch their actual moving objects.
 */
export function assertTurningHandWorkerTouchFrame(frame: number): void {
  const markup = _render({ frame: frame });
  const card = SvgAttributes.fromMarker({ markup, marker: "contact-card" });
  const x = SvgAttributes.getNumberFromMarkup({ attributes: card, name: "x" });
  const y = SvgAttributes.getNumberFromMarkup({ attributes: card, name: "y" });
  const [width, height] = ["width", "height"].map((name) => {
    return SvgAttributes.getNumberFromMarkup({ attributes: card, name });
  });
  assert.ok(
    SvgAttributes.fromMarker({ markup, marker: "worker-hand" }).includes(
      `L${x + width} ${y + height / 2}`,
    ),
  );
  assert.equal(y, 128, "card never leaves its row");
  assert.ok(x >= 484 && x + width <= 872);
}
