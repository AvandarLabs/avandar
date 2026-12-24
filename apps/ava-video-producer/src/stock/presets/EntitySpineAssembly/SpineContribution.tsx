import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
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

type ChipRectangle = {
  x: number;
  y: number;
  width: number;
  height: number;
  rx: number;
};

function _getContributionFit({
  authoredIndex,
  chip,
  roughness,
}: Readonly<{
  authoredIndex: number;
  chip: ChipRectangle;
  roughness: number;
}>) {
  return [
    {
      slotId: `contributions.${authoredIndex}.value`,
      fieldPath: ["observations", authoredIndex, "value"],
      container: {
        left: chip.x,
        top: chip.y,
        width: chip.width,
        height: chip.height,
        radius: chip.rx,
        stroke: 0.5,
      },
      unsupportedGeometry: roughness ? ("rough-box" as const) : undefined,
    },
  ];
}
/** A complete numeric value travels from its source into its entity stack. */
export function SpineContribution({
  input,
  observation,
  index,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { x, y, opacity } = getSpineContributionFromFrame({
    input,
    observation,
    index,
    frame,
    motion,
  });
  const authoredIndex = input.observations.indexOf(observation);
  const chip = {
    x: x - 3,
    y: y - 14,
    width: 222,
    height: 18,
    rx: scales.corner(CHIP_CORNER),
  };
  const fits = _getContributionFit({
    authoredIndex,
    chip,
    roughness: tokens.sketch.box.roughness,
  });
  return (
    <g data-spine-contribution={observation.id} opacity={opacity}>
      <StockRect
        data-contribution-body={observation.id}
        {...chip}
        fill={tokens.color.elevated}
        stroke={accent}
      />
      <LabelSlots
        fits={fits}
        labels={[[String(observation.value), x, y, 216, 12, 1]]}
      />
    </g>
  );
}
