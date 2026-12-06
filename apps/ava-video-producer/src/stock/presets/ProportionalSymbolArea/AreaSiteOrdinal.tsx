import { GenericText } from "../../graphics-common/GenericText";
import {
  getStockRawSlot,
  getStockTextPaint,
} from "../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ProportionalSymbolArea.schema";
import type { ReactNode } from "react";

type Props = {
  site: Input["sites"][number];
  index: number;
  accent: string;
  radius: number;
};

function _getCircleBounds(
  slot: SingleLineTextSlot,
  centerY: number,
  radius: number,
) {
  const paint = getStockTextPaint(slot);
  const extent = paint
    ? Math.max(Math.abs(paint.xMin - slot.x), Math.abs(paint.xMax - slot.x))
    : radius / Math.SQRT2;
  const halfHeight = Math.sqrt(Math.max(0, radius ** 2 - extent ** 2));
  return {
    x: slot.x - radius,
    y: centerY - halfHeight,
    width: radius * 2,
    height: halfHeight * 2,
  };
}

function _getOrdinalSlot(
  { site, index, radius, accent }: Readonly<Props>,
  theme: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>,
  strokeHalf: number,
): SingleLineTextSlot {
  const centerY = 148 + site.y * 4;
  const slot = getStockRawSlot(theme, {
    item: "proportional-symbol-area",
    slotId: `sites.${index}.number`,
    fieldPath: ["sites", index],
    text: String(index + 1),
    x: 48 + site.x * 4,
    y: centerY + 4,
    width: radius * 2,
    anchor: "middle",
    inheritedFamily: true,
  });
  // The key stays fixed while the tiles animate into its settled circle.
  const availableBounds = _getCircleBounds(slot, centerY, radius - strokeHalf);
  const isRough =
    theme.semantic.sketch.shape.roughness && accent && accent !== "none";
  return {
    ...slot,
    availableBounds,
    unsupportedGeometry: isRough ? "rough-shape" : undefined,
  };
}

/** Draws each site's key inside its settled circle using the canvas family. */
export function AreaSiteOrdinal(props: Readonly<Props>): ReactNode {
  const { site, index, accent } = props;
  const theme = GraphicThemeHooks.useGraphicTheme();
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const collector = useTextFitCollector();
  const slot = _getOrdinalSlot(
    props,
    theme,
    scales.stroke(stroke.hairline) / 2,
  );
  const measured = measureSlotForPaint({
    collector,
    slot,
  });
  if (!measured) {
    return null;
  }
  return measured.profile === "classic" ? (
    <text
      x={slot.x}
      y={152 + site.y * 4}
      textAnchor="middle"
      fill={accent}
      fontSize={slot.fontSize}
      fontWeight={slot.role.fontWeight}
    >
      {index + 1}
    </text>
  ) : (
    <GenericText
      x={slot.x}
      y={slot.y}
      anchor="middle"
      role={slot.role}
      style={measured.style}
      run={measured.layout.lines[0]?.run}
      slotId={slot.slotId}
    >
      {slot.text}
    </GenericText>
  );
}
