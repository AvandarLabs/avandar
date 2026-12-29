import { PeerContributionRecognitionTestState } from "./PeerContributionRecognitionTestState";

const { markedShape: _markedShape, render } =
  PeerContributionRecognitionTestState;
import { SvgAttributes } from "../../../../../../tests/helpers/SvgAttributes";
import { type Input } from "../../PeerContributionRecognition.schema";
import { assertFocusMovesPointingFingertipFocused as _assertFocusMovesPointingFingertipFocused } from "./assertFocusMovesPointingFingertipFocused";
import { assertPointOnFacingEdge } from "./assertPointOnFacingEdge";

/**
 * Asserts focus moves the pointing fingertip and acknowledgment anchor to
 * the authored object.
 */
export function assertFocusMovesPointingFingertipContribution({
  contribution,
  input,
}: Readonly<{
  contribution: Readonly<Input["contributions"][number]>;
  input: Readonly<Input>;
}>): void {
  const focused = { ...input, focusedContributionId: contribution.id };
  const point = _markedShape({
    markup: render({ frame: 60, input: focused }),
    marker: "pointing-hand",
  });
  const object = _markedShape({
    markup: render({ frame: 60, input: focused }),
    marker: "focused-object",
  });
  assertPointOnFacingEdge({
    object,
    side: "right",
    x: SvgAttributes.getNumberFromMarkup({ attributes: point, name: "cx" }),
    y: SvgAttributes.getNumberFromMarkup({ attributes: point, name: "cy" }),
  });
  _assertFocusMovesPointingFingertipFocused({ focused, object, input });
}
