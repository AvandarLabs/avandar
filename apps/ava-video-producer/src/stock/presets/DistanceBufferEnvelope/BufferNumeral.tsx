import { getScalarTextFromChildren } from "../../graphics-common/getScalarTextFromChildren";
import { PaintedSvgText } from "../../graphics-common/PaintedSvgText/PaintedSvgText";
import {
  STOCK_TEXT_CANVAS,
  getStockRawSlot,
} from "../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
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
 * Measures Distance Buffer's numbers using the inherited body family, the
 * data role's weight and the size of the text element, which may be smaller
 * than the theme's. Classic paints the original SVG element.
 */
export function BufferNumeral({ children, fit }: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const { x, y, textAnchor, fill, fontSize: size } = children.props;
  const raw = getStockRawSlot(theme, {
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
  const fontSize = Number(size);
  const slot = { ...raw, fontSize, role: { ...raw.role, fontSize } };
  const measured = measureSlotForPaint({
    collector,
    slot: fit.container
      ? withContainer({ slot, container: fit.container })
      : slot,
  });
  return (
    <PaintedSvgText fitted={measured} fill={fill}>
      {children}
    </PaintedSvgText>
  );
}
