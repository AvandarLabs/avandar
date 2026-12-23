import { getSlotWithRoomForSpacing } from "../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { getTypeStyleWithRoom } from "../../primitives/LabelInRoom/getTypeStyleWithRoom";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { SlotWitness } from "../../textFit/measureSlotForPaint";

/** One text of the handoff, where it stands, and the room it has. */
export type EnvelopeTextRoom = SlotWitness & {
  x: number;
  /** The first baseline. */
  y: number;
  /** Where the place's own coordinates start on the canvas. */
  canvasOffset?: { x: number; y: number };
  /** What a bundled font's letters must stay inside. */
  bounds?: StockTextRectangle;
  /** Where the room under the text ends. */
  bottom: number;
  fittedSize: 12 | 14;
  width?: number;
  anchor?: "middle";
};

/**
 * The slot of a text at its painted pose, envelope travel included, with the
 * letter spacing and the line height it has room for. Use it to measure a text
 * that `EnvelopeLabel` paints.
 */
export function useEnvelopeTextSlot({
  text,
  x,
  y,
  canvasOffset = { x: 0, y: 0 },
  bounds,
  bottom,
  slotId,
  fieldPath,
  fittedSize,
  anchor,
  width = 464,
}: Readonly<EnvelopeTextRoom>): WrappedTextSlot {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const roomy = getWrappedSlotFromHint({
    item: "sealed-handoff",
    tokenPath: "text.graphic.data",
    role: data,
    ...{ text, width, anchor },
    x: x + canvasOffset.x,
    y: y + canvasOffset.y,
    fontSize: fittedSize,
    maxLines: 2,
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
  const room = { bottom: bottom + canvasOffset.y };
  const slot = getSlotWithRoomForSpacing({ slot: roomy, ...room });
  return { ...slot, role: getTypeStyleWithRoom({ slot, ...room }) };
}
