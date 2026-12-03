import { Arrive } from "../../graphics-common/Arrive/Arrive";
import { Panel } from "../../graphics-common/Panel";
import { Text } from "../../graphics-common/Text";
import { getSourceMergeDestinationLayout } from "../../presets/SourceMerge/getSourceMergeDestinationLayout";
import { StockRect } from "../../primitives/StockRect";
import { getFitFromSlot } from "../../textFit/getFitFromSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DestinationSlots } from "./DestinationSlots";
import { DESTINATION } from "./SourceMerge.constants";
import type { SourceMergeInput } from "../../presets/SourceMerge/SourceMerge.schema";
import type { ReactNode } from "react";

type Props = Readonly<{
  input: SourceMergeInput;
  frame: number;
  accent: string;
}>;

function useDestinationDrawing(input: SourceMergeInput) {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "SourceMerge",
    props: {},
  });
  const theme = GraphicThemeHooks.useGraphicTheme();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const layout = getSourceMergeDestinationLayout({
    destination: input.destination,
    theme,
  });
  return { style, shapes, ...layout };
}

/** The destination panel the merged output lands in. */
export function Destination({ input, frame, accent }: Props): ReactNode {
  const { style, shapes, x, center, bar, label, detail } =
    useDestinationDrawing(input);
  return (
    <Arrive frame={frame} at={34}>
      <Panel
        x={x}
        y={DESTINATION.y}
        width={DESTINATION.width}
        height={DESTINATION.height}
        stroke={accent}
      >
        <StockRect
          x={bar.x}
          y={bar.y}
          width={bar.width}
          height={bar.height}
          rx={shapes.corner(style.barHeight / 2)}
          fill={accent}
          fillOpacity={style.barAlpha}
        />
        <Text
          role="title"
          x={center}
          y={label.y}
          anchor="middle"
          fit={getFitFromSlot(label)}
        >
          {input.destination.label}
        </Text>
        <Text
          role="secondary"
          x={center}
          y={detail.y}
          anchor="middle"
          fit={getFitFromSlot(detail)}
        >
          {input.destination.detail}
        </Text>
        <DestinationSlots x={x} accent={accent} />
      </Panel>
    </Arrive>
  );
}
