import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getQuarantineStateFromFrame } from "./getQuarantineStateFromFrame";
import { getQuarantineTextSlots } from "./getQuarantineTextSlots";
import { InvalidTableQuarantineLabels } from "./InvalidTableQuarantineLabels/InvalidTableQuarantineLabels";
import { QuarantineAttemptOutcome } from "./QuarantineAttemptOutcome/QuarantineAttemptOutcome";
import { getQuarantineCommittedSlotIds } from "./QuarantineGeometry";
import { QuarantineIncomingSheet } from "./QuarantineIncomingSheet/QuarantineIncomingSheet";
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
/** Invalidation closes reads until a whole replacement precedes reopening. */
export function InvalidTableQuarantine(props: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getQuarantineTextSlots({
    input: props.input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <QuarantineContent {...props} />
    </StockTextSlotsContext.Provider>
  );
}
function QuarantineContent({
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

function QuarantineReloadLabel({
  label,
}: Readonly<{ label: string }>): ReactNode {
  const slot = useStockWrappedTextSlot("labels.reload");
  return (
    <LabelSlots
      slotContexts={[slot]}
      labels={[[label, slot.x, slot.y, slot.width, 16, slot.maxLines]]}
    />
  );
}
