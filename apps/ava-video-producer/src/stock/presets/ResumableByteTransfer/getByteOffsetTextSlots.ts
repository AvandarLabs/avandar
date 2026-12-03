import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { getStockTextPaint } from "../../primitives/stockTextSlots";
import {
  ByteTransferGeometry as geometry,
  getByteTransferPaintBounds,
} from "./ByteTransferGeometry";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "./ResumableByteTransfer.schema";

function _getOffset(
  context: StockTextSlotContext<Input>,
  index: number,
): SingleLineTextSlot {
  const { input, theme } = context;
  const start = index * input.file.chunkBytes;
  const chunk = geometry.chunk(
    input,
    start,
    Math.min(start + input.file.chunkBytes, input.file.sizeBytes),
  );
  const slot = getLiteralDataTextSlot({
    theme,
    item: "resumable-byte-transfer",
    slotId: `chunks.${index}.offset`,
    fieldPath: ["file", "chunkBytes"],
    text: String(start),
    x: chunk.x + 4,
    y: geometry.offsetY,
    width: 960 - chunk.x - 4,
  });
  return {
    ...slot,
    availableBounds: _getRegion(context, slot),
    ..._getRoughNeighbor(context, slot, index),
  };
}
function _getRoughNeighbor(
  { theme }: StockTextSlotContext<Input>,
  slot: SingleLineTextSlot,
  index: number,
): Partial<SingleLineTextSlot> {
  const kind = theme.semantic.sketch.shape.roughness ? "shape" : "box";
  if (!theme.semantic.sketch[kind].roughness) {
    return {};
  }
  return {
    unsupportedGeometry: kind === "shape" ? "rough-shape" : "rough-box",
    unsupportedGeometryField: `sketch.${kind}`,
    unsupportedNeighbors: [
      {
        item: slot.item,
        slotId: kind === "shape" ? "retry.checkpoint" : `chunks.${index}.rails`,
        fieldPath: ["file", "chunkBytes"],
        tokenPath: `sketch.${kind}`,
      },
    ],
  };
}
function _getRegion(
  { input, theme }: StockTextSlotContext<Input>,
  slot: SingleLineTextSlot,
) {
  const retry = geometry.retry(input);
  const before = slot.x - 4 < retry.checkpoint;
  const paint = getStockTextPaint(slot);
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const linkStroke = scales.stroke(theme.semantic.stroke.outline) / 2;
  const overlapsLink =
    paint &&
    paint.xMax >= Math.min(retry.x, retry.checkpoint) - linkStroke &&
    paint.xMin <= Math.max(retry.x, retry.checkpoint) + Math.max(linkStroke, 2);
  const top = overlapsLink
    ? Math.max(geometry.linkEndY + 2, geometry.linkEndY + linkStroke)
    : 0;
  const bottom = getByteTransferPaintBounds(theme).top;
  const x = before ? 0 : retry.checkpoint + 0.5;
  return {
    x,
    y: top,
    width: (before ? retry.checkpoint - 0.5 : 960) - x,
    height: bottom - top,
  };
}

/** Exact byte offsets shared by ByteChunk and the transfer preflight. */
export function getByteOffsetTextSlots(
  context: StockTextSlotContext<Input>,
): readonly SingleLineTextSlot[] {
  const { input } = context;
  return Array.from(
    { length: Math.ceil(input.file.sizeBytes / input.file.chunkBytes) },
    (_, index) => {
      return _getOffset(context, index);
    },
  );
}
