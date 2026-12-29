import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CLASS_BREAK_CUES } from "./classBreakCues.constants";
import { ClassBreakHeadings } from "./ClassBreakHeadings";
import { ClassLegends } from "./ClassLegends/ClassLegends";
import { ClassRuler } from "./ClassRuler/ClassRuler";
import { ClassZones } from "./ClassZone/ClassZones";
import { useClassBreak } from "./useClassBreak";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ChoroplethClassBreaks.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * The border between two classes moves over fixed values, and a zone changes
 * its color because the border passes its value.
 */
export function ChoroplethClassBreaks({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  const { openEnd, scene, sceneEnd } = CLASS_BREAK_CUES;
  const classBreak = useClassBreak({ input, frame });
  const opacity = getSteadyProgress({
    frame,
    from: 0,
    to: Math.min(reveal.duration, openEnd),
    easing: reveal.easing,
  });
  return (
    <g opacity={opacity}>
      <ClassBreakHeadings copy={input.copy} />
      <ClassZones {...{ input, frame, accent, classBreak }} />
      <CueFadeIn frame={frame} cue={scene} last={sceneEnd} step="reveal">
        <ClassRuler {...{ input, accent, classBreak }} />
        <ClassLegends {...{ input, accent, classBreak }} />
      </CueFadeIn>
    </g>
  );
}
