import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPickerCueProgress } from "../../GroupedValuePicker/getPickerCueProgress";
import { usePickerStroke } from "../../GroupedValuePicker/usePickerStroke";
import { REFRESH_CUES } from "../refreshCues.constants";
import { REFRESH_RAIL, REFRESH_ROW } from "../refreshLayout.constants";
import type { RefreshStep } from "../getRefreshPlanFromInput";
import type { ReactNode } from "react";

type Props = {
  step: RefreshStep;
  frame: number;
};

/** How much a row that will change something stands out while it is planned. */
function useEmphasis(frame: number): number {
  const { reveal, exit } = GraphicThemeHooks.useGraphicMotion();
  const { plan, planEnd, calm, calmEnd } = REFRESH_CUES;
  const appeared = getPickerCueProgress({
    frame,
    cue: plan,
    frames: reveal.duration,
    last: planEnd,
    easing: reveal.easing,
  });
  const calmed = getPickerCueProgress({
    frame,
    cue: calm,
    frames: exit.duration,
    last: calmEnd,
    easing: exit.easing,
  });
  return appeared * (1 - calmed);
}

/** The place of a row in the rail: a card, or an empty outline without one. */
export function RefreshSourceEdge({
  step: { index, source, kind },
  frame,
}: Readonly<Props>): ReactNode {
  const { color, corner, dash } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const emphasis = useEmphasis(frame);
  const edge = {
    x: REFRESH_RAIL.left,
    y: REFRESH_ROW.top + index * REFRESH_ROW.pitch,
    width: REFRESH_RAIL.width,
    height: REFRESH_ROW.height,
    rx: scales.corner(corner.chip),
    strokeWidth: usePickerStroke("hairline"),
  };
  return (
    <>
      <SteadyRect
        {...edge}
        fill={source ? color.surface : "none"}
        stroke={color.line}
        strokeDasharray={source ? undefined : dash.placeholder.join(" ")}
      />
      {kind !== "same" && emphasis > 0 ? (
        <SteadyRect
          {...edge}
          fill="none"
          stroke={color.accentAlt}
          strokeOpacity={emphasis}
        />
      ) : null}
    </>
  );
}
