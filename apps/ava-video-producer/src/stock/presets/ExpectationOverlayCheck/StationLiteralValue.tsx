import { GenericLiteralDataText } from "../../primitives/LiteralDataText/GenericLiteralDataText";
import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { getStockTextPaint } from "../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { withContainer } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  value: string;
  x: number;
  y: number;
  index: number;
  field: "observed" | "expected";
  container: TextFitContainer;
  offset?: { x: number; y: number };
  color?: string;
  scaleY?: number;
};

/** The hinge scales the backdrop and its stroke only on the vertical axis. */
function _fitScaledSheet(
  slot: SingleLineTextSlot,
  container: TextFitContainer,
  scaleY: number,
): SingleLineTextSlot {
  const { left, width, height, radius, stroke } = container;
  const top = container.top + Math.min(0, height * scaleY);
  const magnitude = Math.abs(scaleY);
  const paint = getStockTextPaint(slot);
  const halfVerticalStroke = stroke * magnitude;
  const scaledHeight = height * magnitude;
  const radiusX = Math.min(radius, width / 2);
  const radiusY = Math.min(radius, height / 2) * magnitude;
  const distance = paint
    ? Math.min(
        radiusY,
        Math.max(
          0,
          radiusY - (paint.yMin - top - halfVerticalStroke),
          radiusY - (top + scaledHeight - paint.yMax - halfVerticalStroke),
        ),
      )
    : 0;
  const cornerInset = radiusY
    ? Math.ceil(radiusX * (1 - Math.sqrt(1 - (distance / radiusY) ** 2)) * 64) /
      64
    : 0;
  const inset = stroke + cornerInset;
  const innerWidth = Math.max(0.01, width - 2 * inset);
  return {
    ...slot,
    width: innerWidth,
    availableBounds: {
      x: left + inset,
      y: top + halfVerticalStroke,
      width: innerWidth,
      height: Math.max(0.01, scaledHeight - 2 * halfVerticalStroke),
    },
  };
}

function _getSlot(
  { value, x, y, index, field, container, offset, scaleY = 1 }: Readonly<Props>,
  theme: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>,
) {
  const move = offset ?? { x: 0, y: 0 };
  const slot = getLiteralDataTextSlot({
    theme,
    item: "expectation-overlay-check",
    slotId: `tests.${index}.${field}`,
    fieldPath: ["tests", index, field],
    text: value,
    x: x + move.x,
    y: y + move.y,
    width: container.width,
    unsupportedGeometry: theme.semantic.sketch.box.roughness
      ? "rough-pill"
      : undefined,
  });
  const paintedContainer = {
    ...container,
    left: container.left + move.x,
    top: container.top + move.y,
  };
  return scaleY === 1
    ? withContainer({ slot, container: paintedContainer })
    : _fitScaledSheet(slot, paintedContainer, scaleY);
}

/** Measures the sheet value at its pose and paints in local coordinates. */
export function StationLiteralValue(props: Readonly<Props>): ReactNode {
  const { value, x, y, color } = props;
  const theme = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const collector = useTextFitCollector();
  const slot = _getSlot(props, theme);
  const fitted = measureSlotForPaint({ collector, slot });
  if (!fitted) {
    return null;
  }
  return fitted.profile === "classic" ? (
    <LiteralDataText {...{ value, x, y, color }} />
  ) : (
    <GenericLiteralDataText
      {...{ value, x, y, color }}
      highlight={tokens.color.highlight}
      role={slot.role}
      style={{ ...fitted.style, textTransform: "none" }}
      run={fitted.layout.lines[0]?.run}
      slotId={slot.slotId}
    />
  );
}
