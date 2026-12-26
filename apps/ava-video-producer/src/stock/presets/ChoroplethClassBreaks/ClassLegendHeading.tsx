import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./ChoroplethClassBreaks.schema";
import type { ReactNode } from "react";

type Props = {
  scheme: Input["schemes"][number];
  index: number;
  container: TextFitContainer;
  radius: number;
  unitLabel: string;
};
/** The full scheme name and common unit stay inside their own legend panel. */
export function ClassLegendHeading({
  scheme,
  index,
  container,
  radius,
  unitLabel,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const unsupportedGeometry = sketch.box.roughness ? "rough-box" : undefined;
  return (
    <g>
      <StockRect
        x={container.left}
        y={container.top}
        width={container.width}
        height={container.height}
        rx={radius}
        fill={color.surface}
        stroke={color.line}
        strokeWidth={container.stroke * 2}
      />
      <LabelSlots
        fits={[
          {
            slotId: `schemes.${index}.label`,
            fieldPath: ["schemes", index, "label"],
            container,
            unsupportedGeometry,
          },
          {
            slotId: `schemes.${index}.unit`,
            fieldPath: ["unitLabel"],
            container,
            unsupportedGeometry,
          },
        ]}
        labels={[
          [scheme.label, 554, container.top + 21, 346, 14, 3],
          [unitLabel, 554, container.top + 78, 346, 12, 2],
        ]}
      />
    </g>
  );
}
