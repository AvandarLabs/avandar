import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CaseChip } from "./CaseChip";
import { CaseLink } from "./CaseLink";
import { CaseMark } from "./CaseMark";
import { CaseRow } from "./CaseRow";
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
  return getSteadyProgress({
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
      {cases.map(({ incident: { id }, place: { x, y, isFront }, accent }) => {
        return isFront ? (
          <CaseMark key={id} {...{ id, x, y, color, accent }} />
        ) : undefined;
      })}
      {chips.map(({ incident: { id }, place, side, index, accent }) => {
        return (
          <CaseChip key={id} {...{ id, place, side, index, color, accent }} />
        );
      })}
      {(input.showLabels ? cases : []).map(({ place, ...rest }) => {
        return (
          <CaseRow
            key={rest.incident.id}
            {...{ ...rest, isFront: place.isFront, color }}
          />
        );
      })}
    </g>
  );
}
