import { propEq } from "@avandar/utils";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { translateWrappedSpineSlot } from "./EntitySpineTextGeometry";
import { getSpineContributionFromFrame } from "./getSpineContributionFromFrame";
import type { Input } from "./EntitySpineAssembly.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  observation: Input["observations"][number];
  index: number;
  frame: number;
  accent: string;
};
/** A contribution chip's corner before the corner style scales it. */
const CHIP_CORNER = 3;
/** A complete numeric value travels from its source into its entity stack. */
export function SpineContribution(props: Readonly<Props>): ReactNode {
  const { input, observation, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const originalIndex = input.observations.findIndex(
    propEq("id", observation.id),
  );
  const { x, y, opacity } = getSpineContributionFromFrame({
    ...props,
    motion,
  });
  const valueSlot = translateWrappedSpineSlot(
    useStockWrappedTextSlot(`contributions.${originalIndex}.value`),
    x,
    y,
  );
  return (
    <g data-spine-contribution={observation.id} opacity={opacity}>
      <StockRect
        data-contribution-body={observation.id}
        x={x - 3}
        y={y - 14}
        width={222}
        height={18}
        rx={scales.corner(CHIP_CORNER)}
        fill={tokens.color.elevated}
        stroke={accent}
      />
      <LabelSlots
        slotContexts={[valueSlot]}
        labels={[[String(observation.value), x, y, 216, 12, 1]]}
      />
    </g>
  );
}
