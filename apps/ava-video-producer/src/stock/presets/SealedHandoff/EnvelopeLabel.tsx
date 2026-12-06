import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  x: number;
  y: number;
  canvasOffset?: { x: number; y: number };
  bounds?: StockTextRectangle;
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  fittedSize: 12 | 14;
  width?: number;
  envelopeTexts?: readonly string[];
  anchor?: "middle";
  color?: string;
};

/** Measures handoff text at its painted pose, including envelope travel. */
export function EnvelopeLabel(props: Readonly<Props>): ReactNode {
  const { x, y, slotId } = props;
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const slot = _getSlotAtCanvasPose(props, role);
  const measured = measureSlotForPaint({
    collector,
    slot: { ...slot, envelopeTexts: props.envelopeTexts },
  });
  if (!measured) {
    return null;
  }
  const paintedSlot = { ...slot, x, y };
  const color = props.color ?? role.color;
  return measured.profile === "classic" ? (
    <ClassicFitText fitted={{ ...measured, slot: paintedSlot }} color={color} />
  ) : (
    <GenericFitText
      fitted={{ ...measured, slot: paintedSlot }}
      color={color}
      slotId={slotId}
    />
  );
}

function _getSlotAtCanvasPose(
  props: Readonly<Props>,
  role: ReturnType<
    typeof GraphicThemeHooks.useGraphicTokens
  >["text"]["graphic"]["data"],
) {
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
