import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GridBoxes } from "./GridBoxes/GridBoxes";
import { GRID_CUES } from "./gridCues.constants";
import { AssignedReadout } from "./GridFooter/AssignedReadout";
import { GridTotal } from "./GridFooter/GridTotal";
import { PointRoster } from "./GridFooter/PointRoster";
import { GridHeadings } from "./GridHeadings";
import { GridPlot } from "./GridPlot/GridPlot";
import { GridTokens } from "./GridTokens/GridTokens";
import { useGridScene } from "./useGridScene/useGridScene";
import { ZeroCountLegend } from "./ZeroCountLegend";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./SpatialGridBinning.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/** Every point moves from the plot into the one box it is counted in. */
export function SpatialGridBinning({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  const scene = useGridScene({ input, frame, accent });
  const opening = getCueProgress({
    frame,
    cue: 0,
    frames: reveal.duration,
    last: GRID_CUES.plot,
    easing: reveal.easing,
  });
  return (
    <g opacity={opening}>
      <ZeroCountLegend label={input.labels.zero} />
      <GridHeadings copy={input.copy} labels={input.labels} />
      <GridTotal input={input} />
      <CueFadeIn
        frame={frame}
        cue={GRID_CUES.plot}
        last={GRID_CUES.stand}
        step="reveal"
      >
        <GridPlot {...{ input, scene, accent }} />
        <GridBoxes scene={scene} />
        <AssignedReadout
          numAssigned={scene.numAssigned}
          numPoints={input.points.length}
        />
      </CueFadeIn>
      <PointRoster points={input.points} frame={frame} />
      <GridTokens {...{ scene, frame, accent }} />
    </g>
  );
}
