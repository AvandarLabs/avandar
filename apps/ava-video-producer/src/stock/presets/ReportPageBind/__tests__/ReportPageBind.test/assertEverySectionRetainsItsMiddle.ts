import assert from "node:assert/strict";
import { SvgAttributes } from "../../../../../../tests/helpers/SvgAttributes";
import { type Input } from "../../ReportPageBind.schema";

/**
 * Asserts that a page's paper is still growing in `middle`, and that `hold`
 * shows it at full width with its number and the named destination.
 */
export function assertEverySectionRetainsItsMiddle({
  middle,
  hold,
  input,
}: Readonly<{ middle: string; hold: string; input: Readonly<Input> }>): void {
  const middleWidth = SvgAttributes.getNumberFromMarkup({
    attributes: SvgAttributes.fromMarker({
      markup: middle,
      marker: "page-paper",
    }),
    name: "width",
  });
  assert.ok(middleWidth > 740 && middleWidth < 800, `width ${middleWidth}`);
  assert.equal(
    SvgAttributes.getNumberFromMarkup({
      attributes: SvgAttributes.fromMarker({
        markup: hold,
        marker: "page-paper",
      }),
      name: "width",
    }),
    800,
  );
  assert.ok(hold.includes(`aria-label="${input.destinationLabel}"`));
  assert.equal(
    (hold.match(/data-page-number=/g) ?? []).length,
    input.showPageNumbers ? input.sections.length : 0,
  );
}
