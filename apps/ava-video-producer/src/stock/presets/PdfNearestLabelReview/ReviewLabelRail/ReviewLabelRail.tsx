import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../../primitives/StockRect";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ReviewTiming } from "../ReviewTiming";
import { DistanceValue } from "./DistanceValue";
import type { Input } from "../PdfNearestLabelReview.schema";
import type { ReactNode } from "react";

type Props = { input: Input; index: number; frame: number; distance: number };
/**
 * Full candidate text stays clear of arbitrarily close or coincident anchors.
 */
export function ReviewLabelRail(props: Readonly<Props>): ReactNode {
  const { input, index, frame, distance } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const indexSlot = useStockWrappedTextSlot(`labels.${index}.index`);
  const textSlot = useStockWrappedTextSlot(`labels.${index}.text`);
  const label = input.labels[index];
  const y = 185 + index * 95;
  const color = index === 0 ? tokens.color.accentAlt : tokens.color.highlight;
  const opacity = ReviewTiming.getCandidateFromFrame({ frame, index, motion });
  return (
    <g opacity={opacity} data-candidate-label={label.id}>
      <StockRect
        x={540}
        y={y}
        width={360}
        height={92}
        rx={scales.corner(tokens.corner.chip)}
        fill={tokens.color.elevated}
        stroke={color}
      />
      <LabelSlots
        labels={[
          [String(index + 1), 550, y + 24, 22, 14, 1],
          [label.text, 582, y + 24, 306, 16, 2],
        ]}
        slotContexts={[indexSlot, textSlot]}
      />
      {input.showDistanceValues ? (
        <DistanceValue
          index={index}
          labelId={label.id}
          distance={distance}
          y={y}
          frame={frame}
        />
      ) : undefined}
    </g>
  );
}
