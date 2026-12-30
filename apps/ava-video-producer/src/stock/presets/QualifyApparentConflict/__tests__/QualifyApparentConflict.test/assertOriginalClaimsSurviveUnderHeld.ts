import { QualifyApparentConflictTestState } from "./QualifyApparentConflictTestState";

const { render: _render } = QualifyApparentConflictTestState;

import assert from "node:assert/strict";
import { SvgAttributes } from "../../../../../../tests/helpers/SvgAttributes";
import { DEFAULT_INPUT } from "../../QualifyApparentConflict.fixtures";

/** The first statement's first baselines: its claim's and its context's. */
function _getBaselines(markup: string): { claim: number; context: number } {
  const claim = markup.match(
    new RegExp(
      `aria-label="${DEFAULT_INPUT.statements[0].claim}"[^>]* y="([^"]+)"`,
    ),
  );
  return {
    claim: Number(claim![1]),
    context: SvgAttributes.getNumberFromMarkup({
      attributes: SvgAttributes.fromMarker({ markup, marker: "context-0" }),
      name: "data-y",
    }),
  };
}

/**
 * Asserts that each authored placement puts the context on its own side of
 * the original claim.
 */
export function assertOriginalClaimsSurviveUnderHeld(held: string): void {
  const above = _getBaselines(held);
  assert.ok(above.context < above.claim);
  const below = _getBaselines(
    _render({
      frame: 150,
      input: { ...DEFAULT_INPUT, contextPlacement: "below" },
    }),
  );
  assert.ok(below.context > below.claim);
}
