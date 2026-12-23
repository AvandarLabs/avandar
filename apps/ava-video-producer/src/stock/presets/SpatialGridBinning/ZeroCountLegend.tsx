import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ZeroSampleValue } from "./ZeroSampleValue";
import type { ReactNode } from "react";

const ZERO_CAPTION_FITS = [
  { slotId: "labels.zero", fieldPath: ["labels", "zero"] },
];

type Props = { label: string };

/** The zero caption names a legend sample, including when no cell is empty. */
export function ZeroCountLegend({ label }: Readonly<Props>): ReactNode {
  const { color, stroke } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g data-zero-legend="observed">
      <LabelSlots
        fits={ZERO_CAPTION_FITS}
        labels={[[label, 496, 130, 420, 12, 2]]}
      />
      <StockRect
        data-zero-sample="observed"
        x={450}
        y={118}
        width={32}
        height={34}
        fill="none"
        stroke={color.line}
        strokeWidth={shapes.stroke(stroke.hairline)}
      />
      <ZeroSampleValue strokeWidth={shapes.stroke(stroke.hairline)} />
    </g>
  );
}
