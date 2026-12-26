import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getQuarantineStateFromFrame } from "./getQuarantineStateFromFrame";
import { InvalidTableQuarantineLabels } from "./InvalidTableQuarantineLabels/InvalidTableQuarantineLabels";
import { QuarantineAttemptedRow } from "./QuarantineAttemptedRow/QuarantineAttemptedRow";
import { QuarantineAttemptOutcome } from "./QuarantineAttemptOutcome/QuarantineAttemptOutcome";
import { QuarantineReadRoute } from "./QuarantineReadRoute/QuarantineReadRoute";
import { QuarantineShutter } from "./QuarantineShutter/QuarantineShutter";
import { QuarantineTableFrame } from "./QuarantineTableFrame/QuarantineTableFrame";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./InvalidTableQuarantine.schema";
import type { ReactNode } from "react";

/** Frame-driven authored study props. */
export type Props = GraphicProps & {
  input: Input;
};

/**
 * Invalidation withholds every value until a whole replacement is in place
 * and uncovered. The labels, the read route and the rows change together. An
 * attempted row is shown under the table, stopped outside of its cover.
 */
export function InvalidTableQuarantine({
  frame,
  input,
  accent,
  id,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const state = getQuarantineStateFromFrame({ frame, input, motion });
  const { isReadable, isCommitted } = state;
  return (
    <g data-readable={isReadable}>
      <QuarantineTableFrame id={id} input={input} state={state} />
      <QuarantineShutter cover={state.cover} />
      <InvalidTableQuarantineLabels readable={isReadable} input={input} />
      {isCommitted ? (
        <g data-reload-label="true">
          <LabelSlots
            labels={[[input.labels.reload, 680, 390, 230, 16, 4]]}
            fits={[
              { slotId: "labels.reload", fieldPath: ["labels", "reload"] },
            ]}
          />
        </g>
      ) : null}
      <QuarantineAttemptOutcome
        accent={accent}
        outcome={input.attempt.outcome}
        attemptReach={state.attemptReach}
        opening={state.opening}
        isReloadReadable={isReadable && isCommitted}
      />
      <QuarantineReadRoute
        {...{ accent, atomic, tokens, scales }}
        readable={isReadable}
      />
      <QuarantineAttemptedRow {...{ id, state }} attempt={input.attempt} />
    </g>
  );
}
