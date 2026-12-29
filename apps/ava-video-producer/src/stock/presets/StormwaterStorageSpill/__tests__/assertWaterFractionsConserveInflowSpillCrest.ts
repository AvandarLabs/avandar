import assert from "node:assert/strict";
import { SvgAttributes } from "../../../../../tests/helpers/SvgAttributes";
import { assertWaterFractionsConserveInflowSpill as _assertWaterFractionsConserveInflowSpill } from "./assertWaterFractionsConserveInflowSpill";
import { type AssertWaterFractionsConserveInflowSpillCrestOptions } from "./StormwaterStorageSpillContractTestState.types";
import { _getSpillContent, _render } from "./StormwaterStorageSpillTestHelpers";

/**
 * Asserts water fractions conserve inflow without positive minima and spill
 * after filling.
 */
export function assertWaterFractionsConserveInflowSpillCrest({
  spill,
  overflow,
  incoming,
  markup,
  input,
  detained,
}: Readonly<AssertWaterFractionsConserveInflowSpillCrestOptions>): void {
  _assertWaterFractionsConserveInflowSpill({
    spill,
    overflow,
    incoming,
    markup,
    input,
    detained,
  });
  [83, 84.75].forEach((frame) => {
    const before = _render({ frame, input });
    assert.equal(_getSpillContent(before), "", `f${frame}`);
    assert.equal(
      SvgAttributes.getNumberFromMarkup({
        attributes: SvgAttributes.fromMarker({
          markup: before,
          marker: "overflow-pool",
        }),
        name: "width",
      }),
      0,
    );
  });
  assert.equal(_getSpillContent(markup).includes("<path"), overflow > 0);
}
