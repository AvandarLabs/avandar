import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getTypeStyleWithRoom } from "../../primitives/LabelInRoom/getTypeStyleWithRoom";
import {
  measureSlotForPaint,
  type SlotWitness,
} from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = SlotWitness & {
  x: number;
  y: number;
  canvasOffset?: { x: number; y: number };
  bounds?: StockTextRectangle;
  /** Where the room under the label ends, when something stands there. */
  bottom?: number;
  fittedSize: 12 | 14;
  width?: number;
  witnesses?: readonly SlotWitness[];
  anchor?: "middle";
  color?: string;
};

function _getSlotAtCanvasPose({
  props,
  role,
}: Readonly<{
  props: Readonly<Props>;
  role: ReturnType<
    typeof GraphicThemeHooks.useGraphicTokens
  >["text"]["graphic"]["data"];
}>) {
  const {
    text,
    x,
    y,
    canvasOffset = { x: 0, y: 0 },
    bounds,
    slotId,
    fieldPath,
    fittedSize,
    anchor,
    width = 464,
  } = props;
  return getWrappedSlotFromHint({
    item: "sealed-handoff",
    tokenPath: "text.graphic.data",
    role,
    text,
    x: x + canvasOffset.x,
    y: y + canvasOffset.y,
    width,
    fontSize: fittedSize,
    maxLines: 2,
    anchor,
    normalizeWhitespace: true,
    breakLongWords: true,
    hint: {
      slotId,
      fieldPath,
      bounds: bounds && {
        ...bounds,
        x: bounds.x + canvasOffset.x,
        y: bounds.y + canvasOffset.y,
      },
    },
  });
}

/** Measures handoff text at its painted pose, including envelope travel. */
export function EnvelopeLabel(props: Readonly<Props>): ReactNode {
  const { x, y, bottom, canvasOffset, witnesses, color } = props;
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const roomy = _getSlotAtCanvasPose({ props, role });
  const slot =
    bottom === undefined
      ? roomy
      : {
          ...roomy,
          role: getTypeStyleWithRoom({
            slot: roomy,
            bottom: bottom + (canvasOffset?.y ?? 0),
          }),
        };
  const measured = measureSlotForPaint({ collector, slot, witnesses });
  return <PaintedFitText fitted={measured} position={{ x, y }} color={color} />;
}
