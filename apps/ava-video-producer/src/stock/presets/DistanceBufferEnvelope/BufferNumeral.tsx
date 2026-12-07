import { GenericText } from "../../graphics-common/GenericText";
import { getScalarTextFromChildren } from "../../graphics-common/getScalarTextFromChildren";
import {
  STOCK_TEXT_CANVAS,
  getStockRawSlot,
} from "../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { withContainer } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactElement, ReactNode, SVGProps } from "react";

type Props = {
  children: ReactElement<SVGProps<SVGTextElement>>;
  fit: Pick<TextFitHint, "container"> &
    Required<Pick<TextFitHint, "slotId" | "fieldPath">>;
};

/**
 * Measures Distance Buffer's numbers using the inherited body family and
 * the data role's size and weight. Classic paints the original SVG element.
 */
export function BufferNumeral({ children, fit }: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const { x, y, textAnchor, fill } = children.props;
  const slot = getStockRawSlot(theme, {
    item: collector?.item ?? "distance-buffer-envelope",
    slotId: fit.slotId,
    fieldPath: fit.fieldPath,
    text: getScalarTextFromChildren(children.props.children),
    x: Number(x),
    y: Number(y),
    anchor:
      textAnchor === "middle" || textAnchor === "end" ? textAnchor : "start",
    width: STOCK_TEXT_CANVAS.width,
    inheritedFamily: true,
  });
  const measured = measureSlotForPaint({
    collector,
    slot: fit.container
      ? withContainer({ slot, container: fit.container })
      : slot,
  });
  if (!measured || measured.profile === "classic") {
    return measured ? children : null;
  }
  return (
    <GenericText
      fill={fill}
      x={slot.x}
      y={slot.y}
      anchor={slot.anchor ?? "start"}
      slotId={slot.slotId}
      role={slot.role}
      style={measured.style}
      run={measured.layout.lines[0]?.run}
    >
      {slot.text}
    </GenericText>
  );
}
