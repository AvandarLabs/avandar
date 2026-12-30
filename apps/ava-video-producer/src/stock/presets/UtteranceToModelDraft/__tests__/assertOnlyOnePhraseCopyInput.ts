import assert from "node:assert/strict";
import { SvgAttributes } from "../../../../../tests/helpers/SvgAttributes";
import { assertOnlyOnePhraseCopyFrame as _assertOnlyOnePhraseCopyFrame } from "./assertOnlyOnePhraseCopyFrame";
import { _attributes, _render } from "./UtteranceToModelDraftTestHelpers";
import type { fixtures } from "../UtteranceToModelDraft.fixtures";

/**
 * Asserts only one phrase copy travels at a time and that its card comes when
 * the phrase is down.
 */
export function assertOnlyOnePhraseCopyInput(
  input: (typeof fixtures)[number]["input"],
): void {
  Array.from(
    { length: Math.max(0, Math.floor((130 - 39) / 1) + 1) },
    (_, sampleIndex) => {
      return 39 + sampleIndex * 1;
    },
  ).forEach((frame) => {
    return _assertOnlyOnePhraseCopyFrame({ frame, input });
  });
  [52, 68, 83].forEach((frame) => {
    return assert.ok(
      _attributes({
        markup: _render({ frame: frame, input: input }),
        marker: "phrase-copy",
      }).some((copy) => {
        return (
          SvgAttributes.getNumberFromMarkup({
            attributes: copy,
            name: "opacity",
          }) > 0
        );
      }),
    );
  });
}
