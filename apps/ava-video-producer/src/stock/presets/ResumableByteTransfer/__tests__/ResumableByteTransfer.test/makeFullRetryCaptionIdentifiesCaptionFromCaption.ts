import assert from "node:assert/strict";
import { SvgTextEnvelopes } from "../../../../../../tests/helpers/SvgPaintAssertions/SvgTextEnvelopes";
import { type Input } from "../../ResumableByteTransfer.schema";

/**
 * Makes fresh fixture state for the full retry caption identifies every
 * exact checkpoint with offsets shown or hidden.
 */
export function makeFullRetryCaptionIdentifiesCaptionFromCaption({
  caption,
}: Readonly<{
  caption: string;
  input: Readonly<Input>;
}>): { x: number; fontSize: number; right: number } {
  const envelope =
    SvgTextEnvelopes.getTextElementEnvelopesFromMarkup(caption)[0];
  assert.ok(envelope, "Expected visible retry caption text envelope.");
  return {
    x: envelope.left,
    fontSize: envelope.fontSize,
    right: envelope.right,
  };
}
