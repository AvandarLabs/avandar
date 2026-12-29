import { Motion } from "../../../motion";
import { getCueOpacity } from "../../primitives/getCueOpacity";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  CENTER_X,
  CONCLUSION_RISE,
  STUB_GAP,
} from "./argumentLayout.constants";
import { CONCLUSION_CUE, CONCLUSION_READ_BY } from "./argumentSchedule";
import { PlacedText } from "./PlacedText";
import { UprightLine } from "./UprightLine";
import type { ArgumentLayout } from "./useArgumentLayout";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  id: string;
  accent: string;
  text: string;
  layout: ArgumentLayout;
  isSuggested: boolean;
};

/** The first baseline a conclusion is admitted at. */
const ADMITTED_Y = 162;

/**
 * Refuses a conclusion that the theme's own line height would run off the
 * canvas. Its lines are painted closer than that where there is less room.
 */
function useConclusionAdmission({
  text,
  rise,
}: Readonly<{ text: string; rise: number }>): void {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const collector = useTextFitCollector();
  measureSlotForPaint({
    collector,
    slot: getWrappedSlotFromHint({
      item: "argument-bridge",
      tokenPath: "text.graphic.data",
      text,
      role,
      x: CENTER_X,
      y: ADMITTED_Y + rise,
      width: 800,
      fontSize: 24,
      maxLines: 4,
      anchor: "middle",
      breakLongWords: true,
      normalizeWhitespace: true,
      hint: {
        slotId: "conclusion",
        fieldPath: ["conclusion"],
        bounds: STOCK_TEXT_CANVAS,
      },
    }),
  });
}

/** How far under its place the conclusion still is. */
function useConclusionRise(frame: number): number {
  const { easing } = GraphicThemeHooks.useGraphicMotion().travel;
  return Motion.mix({
    t: getSteadyProgress({
      frame,
      from: CONCLUSION_CUE,
      to: CONCLUSION_READ_BY,
      easing,
    }),
    from: CONCLUSION_RISE,
    to: 0,
  });
}

/** The conclusion rises off the connective on a stub of its own. */
export function ArgumentConclusion({
  frame,
  id,
  accent,
  text,
  layout: { conclusion, connective, lineWidth },
  isSuggested,
}: Readonly<Props>): ReactNode {
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  const rise = useConclusionRise(frame);
  useConclusionAdmission({ text, rise });
  const bottom = connective.top - STUB_GAP;
  const top = conclusion.bottom + STUB_GAP;
  return (
    <g
      data-conclusion="true"
      opacity={getCueOpacity({
        frame,
        cue: CONCLUSION_CUE,
        fullBy: CONCLUSION_READ_BY,
        step: reveal,
      })}
    >
      <g transform={`translate(0 ${rise})`}>
        <PlacedText label={conclusion} />
      </g>
      <g data-argument-stub="conclusion">
        <UprightLine
          id={`${id}-conclusion-stub`}
          accent={accent}
          x={CENTER_X}
          bottom={bottom}
          top={top}
          width={lineWidth}
          progress={(bottom - top - rise) / (bottom - top)}
          isSuggested={isSuggested}
        />
      </g>
    </g>
  );
}
