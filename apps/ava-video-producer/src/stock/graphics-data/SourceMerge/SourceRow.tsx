import { DrawPath } from "../../graphics-common/DrawPath";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SourceFront } from "./SourceFront";
import {
  MERGE,
  SOURCE_EDGE_CUE,
  SOURCE_EDGE_STEP,
  SOURCE_HEIGHT,
  SOURCE_STEP,
} from "./SourceMerge.constants";
import { SourcePanel } from "./SourcePanel";
import { useMergeLayout } from "./useMergeLayout";
import { useMergeLines } from "./useMergeLines";
import { useSourceTravel } from "./useSourceTravel";
import type { SourceMergeInput } from "../../presets/SourceMerge/SourceMerge.schema";
import type { ReactNode } from "react";

type Source = SourceMergeInput["sources"][number];
type Props = Readonly<{
  source: Source;
  index: number;
  count: number;
  frame: number;
  color: string;
}>;

/**
 * One source: its line into the merge node, the bright front moving along it,
 * and its labelled panel. The stack centers on the hub, so one source meets it
 * on its centerline and two meet it symmetrically.
 */
export function SourceRow({
  source,
  index,
  count,
  frame,
  color,
}: Props): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "SourceMerge",
    props: {},
  });
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const { margin: x } = useMergeLayout();
  const { route } = useMergeLines();
  const travel = useSourceTravel({ index, count, frame });
  const y =
    MERGE.y + (index - (count - 1) / 2) * SOURCE_STEP - SOURCE_HEIGHT / 2;
  const lineCue = SOURCE_EDGE_CUE + index * SOURCE_EDGE_STEP;
  return (
    <g data-merge-source={index}>
      {/* A line of no length would still paint its round cap at the hub. */}
      {frame > lineCue ? (
        <DrawPath
          curve={{ from: travel.from, to: travel.port }}
          frame={frame}
          at={lineCue}
          color={color}
          // `DrawPath` scales the width it is given.
          width={route / stroke.scale}
          opacity={style.edgeAlpha}
        />
      ) : null}
      <SourceFront
        {...{ index, frame, color }}
        samples={travel.samples}
        progress={travel.progress}
      />
      <SourcePanel {...{ source, index, frame, color, x, y }} />
    </g>
  );
}
