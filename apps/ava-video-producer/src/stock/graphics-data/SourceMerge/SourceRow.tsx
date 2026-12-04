import { Arrive } from "../../graphics-common/Arrive/Arrive";
import { DrawPath } from "../../graphics-common/DrawPath";
import { Packet } from "../../graphics-common/Packet/Packet";
import { Panel } from "../../graphics-common/Panel";
import { Text } from "../../graphics-common/Text";
import { getSourceMergeSourceLayout } from "../../presets/SourceMerge/getSourceMergeSourceLayout";
import { getFitFromSlot } from "../../textFit/getFitFromSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SourceChip } from "./SourceChip";
import {
  MERGE_INPUT,
  SOURCE_EDGE_CUE,
  SOURCE_EDGE_STEP,
  SOURCE_HEIGHT,
  SOURCE_PACKET_STEP,
  SOURCE_WIDTH,
} from "./SourceMerge.constants";
import type { SourceMergeInput } from "../../presets/SourceMerge/SourceMerge.schema";
import type { ReactNode } from "react";

type Source = SourceMergeInput["sources"][number];
type Props = Readonly<{
  source: Source;
  index: number;
  frame: number;
  color: string;
  showPackets: boolean;
}>;

function useSourceRowDrawing({
  source,
  index,
}: Readonly<{ source: Source; index: number }>) {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "SourceMerge",
    props: {},
  });
  const theme = GraphicThemeHooks.useGraphicTheme();
  const { x, y, chip, name, kind } = getSourceMergeSourceLayout({
    source,
    index,
    theme,
  });
  const from = { x: x + SOURCE_WIDTH, y: y + 43 };
  return { style, x, y, chip, name, kind, from };
}

/**
 * One source: its edge into the merge node, packets, and its labelled panel.
 */
export function SourceRow({
  source,
  index,
  frame,
  color,
  showPackets,
}: Props): ReactNode {
  const { style, x, y, chip, name, kind, from } = useSourceRowDrawing({
    source,
    index,
  });
  return (
    <g>
      <DrawPath
        curve={{ from, to: MERGE_INPUT }}
        frame={frame}
        at={SOURCE_EDGE_CUE + index * SOURCE_EDGE_STEP}
        color={color}
        opacity={style.edgeAlpha}
      />
      {showPackets ? (
        <Packet
          frame={frame}
          from={from}
          to={MERGE_INPUT}
          color={color}
          delay={index * SOURCE_PACKET_STEP}
        />
      ) : null}
      <Arrive frame={frame} index={index}>
        <Panel x={x} y={y} width={SOURCE_WIDTH} height={SOURCE_HEIGHT}>
          <SourceChip {...{ source, chip, color }} textSlot={kind} />
          <Text
            role="itemLabel"
            x={name.x}
            y={name.y}
            fit={getFitFromSlot(name)}
          >
            {source.name}
          </Text>
        </Panel>
      </Arrive>
    </g>
  );
}
