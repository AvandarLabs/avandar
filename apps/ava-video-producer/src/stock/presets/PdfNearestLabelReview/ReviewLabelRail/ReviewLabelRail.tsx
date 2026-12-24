import { Motion } from "../../../../motion";
import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ReviewTiming } from "../ReviewTiming";
import { CandidateRailLabels } from "./CandidateRailLabels";
import type { Input } from "../PdfNearestLabelReview.schema";
import type { ReactNode } from "react";

type Props = { input: Input; index: number; frame: number; distance: number };
/**
 * Full candidate text stays clear of arbitrarily close or coincident anchors.
 */
export function ReviewLabelRail({
  input,
  index,
  frame,
  distance,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const label = input.labels[index];
  const y = 185 + index * 95;
  const color = index === 0 ? tokens.color.accentAlt : tokens.color.highlight;
  const container = {
    left: 540,
    top: y,
    width: 360,
    height: 92,
    radius: scales.corner(tokens.corner.chip),
    stroke: 0.5,
  };
  return (
    <g
      opacity={ReviewTiming.getCandidateFromFrame({ frame, index, motion })}
      data-candidate-label={label.id}
    >
      <StockRect
        x={540}
        y={y}
        width={360}
        height={92}
        rx={scales.corner(tokens.corner.chip)}
        fill={tokens.color.elevated}
        stroke={color}
      />
      <CandidateRailLabels
        {...{ input, index, frame, distance, y, container }}
      />
    </g>
  );
}
