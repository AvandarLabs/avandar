import assert from "node:assert/strict";
import { SvgTextEnvelopes } from "../../../../../../tests/helpers/SvgPaintAssertions/SvgTextEnvelopes";
import { assertResponseTailClearsEveryAttributes as _assertResponseTailClearsEveryAttributes } from "./assertResponseTailClearsEveryAttributes";

/**
 * Asserts response tail clears every painted line of accepted dense
 * colleague names.
 */
export function assertResponseTailClearsEveryText({
  text,
  colleague,
  tailBox,
}: Readonly<{
  text: RegExpMatchArray;
  colleague: string;
  tailBox: Readonly<{
    left: number;
    right: number;
    top: number;
    bottom: number;
  }>;
}>): void {
  const envelope = SvgTextEnvelopes.getTextElementEnvelopesFromMarkup(
    text[0],
  )[0];
  assert.ok(envelope, "Expected visible colleague label envelope.");
  assert.equal(envelope.fontSize, 20);
  assert.equal(
    envelope.text.replace(/\s/gu, ""),
    colleague.replace(/\s/gu, ""),
  );
  envelope.lines.forEach((line, index) => {
    return _assertResponseTailClearsEveryAttributes({
      line,
      index,
      tailBox,
    });
  });
}
