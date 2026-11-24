import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getQuarantineStateFromFrame } from "../getQuarantineStateFromFrame";
import { InvalidTableQuarantineLabels } from "../InvalidTableQuarantineLabels/InvalidTableQuarantineLabels";
import { QuarantineAttemptOutcome } from "../QuarantineAttemptOutcome/QuarantineAttemptOutcome";
import { getQuarantineCommittedSlotIds } from "../QuarantineGeometry";
import { QuarantineIncomingSheet } from "../QuarantineIncomingSheet/QuarantineIncomingSheet";
import { QuarantineReadRoute } from "../QuarantineReadRoute/QuarantineReadRoute";
import { QuarantineShutter } from "../QuarantineShutter/QuarantineShutter";
import { QuarantineTableFrame } from "../QuarantineTableFrame/QuarantineTableFrame";
import { QuarantineReloadLabel } from "./QuarantineReloadLabel";
import type { GraphicProps } from "../../../graphics-common/graphicCommon.types";
import type { Input } from "../InvalidTableQuarantine.schema";
import type { ReactNode } from "react";

/** Inputs used by QuarantineContent for its parent scene. */
type Props = GraphicProps & { input: Input };

/** Renders InvalidTableQuarantine inside its checked text context. */
export function QuarantineContent({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const emphasis = scales.stroke(tokens.stroke.emphasis);
  const {
    isReplaced,
    rows,
    arrival,
    height,
    readable,
    incoming,
    showReload,
    showAttempt,
  } = getQuarantineStateFromFrame({ frame, input, motion });
  return (
    <g data-readable={readable}>
      <QuarantineTableFrame
        {...{ tokens, scales, rows }}
        slotIds={getQuarantineCommittedSlotIds(input, frame, isReplaced)}
      />
      <QuarantineShutter {...{ input, tokens, scales, height }} />
      <QuarantineIncomingSheet {...{ input, arrival, incoming }} />
      <InvalidTableQuarantineLabels readable={readable} input={input} />
      {showReload ? (
        <QuarantineReloadLabel label={input.labels.reload} />
      ) : null}
      <QuarantineAttemptOutcome
        {...{ input, accent, tokens, emphasis, isReplaced, arrival }}
        readable={readable}
        showAttempt={showAttempt}
      />
      <QuarantineReadRoute {...{ accent, atomic, tokens, scales, readable }} />
    </g>
  );
}
