import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { SketchedShape } from "../../primitives/SketchedShape";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPredicatePushdownTextSlots } from "./getPredicatePushdownTextSlots/getPredicatePushdownTextSlots";
import { PushdownLedger } from "./PushdownLedger";
import { PushdownPredicate } from "./PushdownPredicate/PushdownPredicate";
import { PushdownRows } from "./PushdownRows/PushdownRows";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PredicatePushdownBoundary.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & {
  input: Input;
};
const INTRO_FRAMES = 12;
const HEADING_SLOT_IDS = [
  "copy.context",
  "copy.source",
  "copy.result",
  "labels.source",
  "labels.destination",
] as const;
/** Source gates filter row copies before they cross a transfer boundary. */
export function PredicatePushdownBoundary({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const style = GraphicThemeHooks.useGraphicProps({
    name: "PredicatePushdownBoundary",
    props: {},
  });
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const slots = getPredicatePushdownTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g opacity={motion.ramp(frame, 0, motion.scale(INTRO_FRAMES))}>
        <CheckedLabels slots={slots} ids={HEADING_SLOT_IDS} />
        <PushdownPredicate frame={frame} input={input} accent={accent} />
        <SketchedShape
          shape={{ kind: "path", d: "M500 192 V572" }}
          profile={sketch.shape}
          data-boundary="true"
          stroke={color.line}
          strokeWidth={scales.stroke(style.boundaryWidth)}
          strokeDasharray={style.boundaryDash.join(" ")}
        />
        <PushdownRows frame={frame} input={input} accent={accent} />
        <PushdownLedger input={input} frame={frame} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
