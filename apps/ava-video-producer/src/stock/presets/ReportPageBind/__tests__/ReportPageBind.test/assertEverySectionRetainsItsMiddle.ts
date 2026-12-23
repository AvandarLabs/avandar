import assert from "node:assert/strict";
import { SvgAttributes } from "../../../../../../tests/helpers/SvgAttributes";
import { type Input } from "../../ReportPageBind.schema";

/**
 * Asserts that the header and a page are still growing in `middle`, and that
 * `hold` shows both at full width with the page number and the destination.
 */
export function assertEverySectionRetainsItsMiddle({
  middle,
  hold,
  input,
}: Readonly<{ middle: string; hold: string; input: Readonly<Input> }>): void {
  ["page-paper", "header-paper"].forEach((marker) => {
    const getWidth = (markup: string) => {
      return SvgAttributes.getNumberFromMarkup({
        attributes: SvgAttributes.fromMarker({ markup, marker }),
        name: "width",
      });
    };
    const middleWidth = getWidth(middle);
    assert.ok(
      middleWidth > 740 && middleWidth < 800,
      `${marker} ${middleWidth}`,
    );
    assert.equal(getWidth(hold), 800, marker);
  });
  assert.ok(hold.includes(`aria-label="${input.destinationLabel}"`));
  assert.equal(
    (hold.match(/data-page-number=/g) ?? []).length,
    input.showPageNumbers ? input.sections.length : 0,
  );
}
