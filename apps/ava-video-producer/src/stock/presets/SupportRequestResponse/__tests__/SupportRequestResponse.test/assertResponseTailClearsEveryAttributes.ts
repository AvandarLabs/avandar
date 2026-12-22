import assert from "node:assert/strict";
import { type AssertResponseTailClearsEveryAttributesOptions } from "./SupportRequestResponseTestState";

/**
 * Asserts response tail clears every painted line of accepted dense
 * colleague names.
 */
export function assertResponseTailClearsEveryAttributes({
  line,
  index,
  tailBox,
}: Readonly<AssertResponseTailClearsEveryAttributesOptions>): void {
  assert.doesNotMatch(line.text ?? "", /^[\u0300-\u036f\u200d]/u);
  assert.ok(
    line.right < tailBox.left ||
      line.left > tailBox.right ||
      line.bottom < tailBox.top ||
      line.top > tailBox.bottom,
    `tail intersects colleague line ${index}`,
  );
}
