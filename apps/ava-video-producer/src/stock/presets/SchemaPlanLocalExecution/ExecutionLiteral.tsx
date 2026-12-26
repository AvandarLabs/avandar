import { ClassicLiteralInRoom } from "../../primitives/LiteralDataText/ClassicLiteralInRoom";
import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { PaintedLiteralDataText } from "../../primitives/LiteralDataText/PaintedLiteralDataText/PaintedLiteralDataText";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { withContainer } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  value: string;
  x: number;
  y: number;
  /** The width it has room for. */
  room: number;
  color?: string;
  fit: Required<Pick<TextFitHint, "slotId" | "fieldPath">> &
    Pick<TextFitHint, "container" | "bounds">;
};

/** The largest letters that the rows have room for. */
const MOST_SIZE = 12;

/**
 * An exact value including visible whitespace, measured at its painted
 * baseline. It is set at the theme's data size, as far as there is room.
 */
export function ExecutionLiteral({
  value,
  x,
  y,
  room,
  color,
  fit: { container, bounds, ...source },
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const theme = GraphicThemeHooks.useGraphicTheme();
  const themed = getLiteralDataTextSlot({
    ...source,
    theme,
    item: "schema-plan-local-execution",
    text: value,
    x,
    y,
    width: bounds?.width ?? STOCK_TEXT_CANVAS.width,
    availableBounds: bounds,
  });
  const fontSize = Math.min(themed.fontSize, MOST_SIZE);
  const role = { ...themed.role, fontSize };
  const slot = { ...themed, fontSize, role };
  const measured = measureSlotForPaint({
    collector,
    slot: container ? withContainer({ slot, container }) : slot,
  });
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
   * Classic paints exact data at the theme's own size and spacing, whatever
   * has room, so both are limited here. Measured fonts are painted as they
   * were measured, and one that does not fit is reported. */
  if (measured?.profile !== "classic") {
    return <PaintedLiteralDataText fitted={measured} color={color} />;
  }
  return (
    <ClassicLiteralInRoom
      {...{ measured, value, x, y, room, color }}
      scale={fontSize / themed.fontSize}
    />
  );
}
