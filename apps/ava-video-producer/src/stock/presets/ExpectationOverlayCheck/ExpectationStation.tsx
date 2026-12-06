import { Motion } from "../../../motion";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ComparisonVerdict } from "./ComparisonVerdict/ComparisonVerdict";
import { StationCaptions } from "./StationCaptions";
import { StationSheets } from "./StationSheets";
import type { Input } from "./ExpectationOverlayCheck.schema";
import type { ReactNode } from "react";

type Props = {
  item: Input["tests"][number];
  index: number;
  frame: number;
  input: Input;
  accent: string;
};
/** Frames between neighbouring stations appearing. */
const STATION_STAGGER_FRAMES = 8;
/** Frames a station takes to fade in. */
const STATION_FRAMES = 14;
/**
 * One station retains both values, with explicit mismatch or missing evidence.
 */
export function ExpectationStation({
  item,
  index,
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const state =
    item.observed === null
      ? "unobserved"
      : item.expected === item.observed
        ? "match"
        : "mismatch";
  const judged = frame >= 109;
  const y = 130 + index * 145;
  const comparison = { item, index, y, frame, input, state, accent };
  return (
    <g
      data-case={item.id}
      data-state={state}
      opacity={Motion.ramp({
        frame,
        at: 12 + index * motion.scaleStagger(STATION_STAGGER_FRAMES),
        dur: motion.scale(STATION_FRAMES),
        easing: motion.reveal.easing,
      })}
    >
      <StationCaptions {...{ item, index, input, y }} />
      <StationSheets {...comparison} />
      {judged ? <ComparisonVerdict {...comparison} /> : undefined}
    </g>
  );
}
