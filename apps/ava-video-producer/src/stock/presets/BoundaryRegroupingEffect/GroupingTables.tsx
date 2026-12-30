import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GROUPING_CUES } from "./groupingCues";
import { GroupingTable } from "./GroupingTable";
import { useTableTypes } from "./useTableTypes";
import type { Input } from "./BoundaryRegroupingEffect.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

/**
 * Both groupings side by side. The first table steps back with its borders and
 * stays, and the second one gets its numbers once its own borders are closed.
 */
export function GroupingTables(props: Readonly<Props>): ReactNode {
  const { input, frame } = props;
  const { alpha } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const types = useTableTypes(input);
  const quiet = getSteadyProgress({
    frame,
    from: GROUPING_CUES.firstLeaves,
    to: GROUPING_CUES.firstGone,
    easing: motion.dissolve.easing,
  });
  return (
    <g>
      <GroupingTable
        {...{ ...props, types }}
        grouping={0}
        emphasis={1 - (1 - alpha.dimmed) * quiet}
      />
      <CueFadeIn
        frame={frame}
        cue={GROUPING_CUES.nextBorders}
        last={GROUPING_CUES.nextDrawn}
        step="reveal"
      >
        <GroupingTable {...{ ...props, types }} grouping={1} emphasis={1} />
      </CueFadeIn>
    </g>
  );
}
