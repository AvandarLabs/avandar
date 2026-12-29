import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CaseAccent } from "./CaseAccent";
import { CaseChip } from "./CaseChip";
import { CaseLink } from "./CaseLink";
import { CaseMark } from "./CaseMark";
import { CaseRows } from "./CaseRows";
import { GlobeCopy } from "./GlobeCopy";
import { GlobeSurface } from "./GlobeSurface/GlobeSurface";
import { useGlobeCases } from "./useGlobeCases";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./FictionalConflictGlobe.schema";
import type { ReactNode } from "react";

/** Hypothetical surface locations and an authored shortest longitude sweep. */
export type Props = GraphicProps & {
  input: Input;
};

/** The setting is complete one frame before the globe may turn. */
const OPENING = { before: 11, end: 29 };

/** How far the whole setting has appeared. */
function _getOpeningOpacity({
  frame,
  motion,
}: Readonly<{ frame: number; motion: VideoMotion }>): number {
  // Between two frames nothing of it shows early either.
  return frame < OPENING.before + 1
    ? 0
    : getSteadyProgress({
        frame,
        from: OPENING.before,
        to: Math.min(OPENING.before + motion.hero, OPENING.end),
        easing: motion.reveal.easing,
      });
}

/**
 * Real land provides orientation while fictional cases keep their identity: a
 * case has one number, on its mark while it faces the viewer and always in
 * its row.
 */
export function FictionalConflictGlobe({
  input,
  frame,
  accent: color,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { longitude, cases } = useGlobeCases({ input, frame });
  const chips = cases.flatMap(({ side, ...rest }) => {
    return side ? [{ ...rest, side }] : [];
  });
  const marks = cases.filter(({ place }) => {
    return place.isFront;
  });
  return (
    <g
      opacity={_getOpeningOpacity({ frame, motion })}
      data-total-incidents={input.incidents.length}
    >
      <GlobeCopy input={input} />
      <GlobeSurface longitude={longitude} showGraticule={input.showGraticule} />
      {chips.map(({ incident: { id }, place, side }) => {
        return <CaseLink key={id} {...{ id, place, side }} />;
      })}
      {marks.map(({ incident: { id }, place: { x, y } }) => {
        return <CaseMark key={id} {...{ id, x, y, color }} />;
      })}
      {marks.map(({ incident: { id }, place: { x, y }, accent }) => {
        return accent > 0 ? (
          <CaseAccent key={id} {...{ id, x, y, accent }} />
        ) : undefined;
      })}
      {chips.map(({ incident: { id }, place, side, index, accent }) => {
        return (
          <CaseChip key={id} {...{ id, place, side, index, color, accent }} />
        );
      })}
      {input.showLabels ? <CaseRows {...{ cases, color }} /> : undefined}
    </g>
  );
}
