import { GRAPHIC_WIDTH } from "../../graphics-common/graphicCanvas.constants";
import { Panel } from "../../graphics-common/Panel";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DestinationLabels } from "./DestinationLabels";
import { DestinationSlots } from "./DestinationSlots";
import {
  DESTINATION,
  DESTINATION_READABLE,
  OUTPUT_CONTACT,
} from "./SourceMerge.constants";
import type { SourceMergeInput } from "../../presets/SourceMerge/SourceMerge.schema";
import type { ReactNode } from "react";

type Props = Readonly<{
  input: SourceMergeInput;
  frame: number;
  accent: string;
}>;

/** What the destination shows at least on its contact frame. */
const FAINTEST = 0.2;

/**
 * The destination panel the merged output lands in. The whole card stays
 * invisible until the output contacts it, then fades in inside a fixed
 * window so it is readable on the same frame under every theme. It stays
 * mounted while hidden, so text fit is measured on every frame and a
 * refusal never waits for the contact.
 */
export function Destination({ input, frame, accent }: Props): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "SourceMerge",
    props: {},
  });
  const { layout } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const x = GRAPHIC_WIDTH - layout.graphic.margin - DESTINATION.width;
  const shown = getSteadyProgress({
    frame,
    from: OUTPUT_CONTACT,
    to: DESTINATION_READABLE,
    easing: motion.entrance.easing,
  });
  const opacity =
    frame < OUTPUT_CONTACT ? 0 : FAINTEST + (1 - FAINTEST) * shown;
  return (
    <g data-merge-destination="true" opacity={opacity}>
      <Panel
        x={x}
        y={DESTINATION.y}
        width={DESTINATION.width}
        height={DESTINATION.height}
        stroke={accent}
      >
        <StockRect
          x={x + 20}
          y={252}
          width={194}
          height={style.barHeight}
          rx={shapes.corner(style.barHeight / 2)}
          fill={accent}
          fillOpacity={style.barAlpha}
        />
        <DestinationLabels destination={input.destination} x={x} />
        <DestinationSlots x={x} accent={accent} />
      </Panel>
    </g>
  );
}
