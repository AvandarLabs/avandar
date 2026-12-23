import { DrawPath } from "../../graphics-common/DrawPath";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  MERGE,
  SOURCE_EDGE_CUE,
  SOURCE_EDGE_STEP,
  SOURCE_HEIGHT,
  SOURCE_STEP,
} from "./SourceMerge.constants";
import { SourcePanel } from "./SourcePanel";
import { SourceTravel } from "./SourceTravel";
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
  showPackets: boolean;
}>;

/**
 * One source: its edge into the merge node, one traveling contact on that
 * edge, and its labelled panel. The stack centers on the hub, so one source
 * meets it on its centerline and two meet it symmetrically.
 */
export function SourceRow({
  source,
  index,
  count,
  frame,
  color,
  showPackets,
}: Props): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "SourceMerge",
    props: {},
  });
  const { layout } = GraphicThemeHooks.useGraphicTokens();
  const travel = useSourceTravel({ index, count, frame });
  const x = layout.graphic.margin;
  const y =
    MERGE.y + (index - (count - 1) / 2) * SOURCE_STEP - SOURCE_HEIGHT / 2;
  return (
    <g data-merge-source={index}>
      <DrawPath
        curve={{ from: travel.from, to: travel.port }}
        frame={frame}
        at={SOURCE_EDGE_CUE + index * SOURCE_EDGE_STEP}
        color={color}
        opacity={style.edgeAlpha}
      />
      <SourceTravel {...{ index, frame, color, showPackets, travel }} />
      <SourcePanel {...{ source, index, frame, color, x, y }} />
    </g>
  );
}
