import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import {
  getStockLabelSlot,
  withStockTextClearance,
} from "../../primitives/stockTextSlots";
import { QueueGeometry } from "./QueueGeometry";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "./QueueRelief.schema";

function _getBaySlots({
  input,
  theme,
}: StockTextSlotContext<Input>): WrappedTextSlot[] {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return input.serviceSlots.map((bay, index) => {
    const geometry = QueueGeometry.bay(index);
    // The collapsing outline is a backdrop. Copy keeps the full bay reserve.
    const width = geometry.width;
    const radius = Math.min(scales.corner(6), width / 2, geometry.height / 2);
    return {
      ...getStockLabelSlot(
        theme,
        "queue-relief",
        ["serviceSlots", index, "label"],
        bay.label,
        356,
        geometry.y + 20,
        248,
        14,
        2,
      ),
      availableBounds: {
        x: geometry.x + radius + 0.5,
        y: geometry.y + 0.5,
        width: width - radius * 2 - 1,
        height: 41,
      },
      unsupportedGeometry: theme.semantic.sketch.box.roughness
        ? "rough-box"
        : undefined,
    };
  });
}
function _getItemSlots({
  input,
  theme,
}: StockTextSlotContext<Input>): WrappedTextSlot[] {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const shape = QueueGeometry.item;
  const geometry = QueueGeometry.itemLabel;
  const radius = Math.min(
    scales.corner(shape.radius),
    shape.width / 2,
    shape.height / 2,
  );
  return input.items.map((item, index) => {
    return {
      ...getStockLabelSlot(
        theme,
        "queue-relief",
        ["items", index, "label"],
        item.label,
        geometry.x,
        geometry.y,
        geometry.width,
        geometry.fontSize,
        geometry.maxLines,
      ),
      availableBounds: {
        x: radius + 0.5,
        y: 0.5,
        width: shape.width - radius * 2 - 1,
        height: shape.height - 1,
      },
      unsupportedGeometry: theme.semantic.sketch.box.roughness
        ? "rough-box"
        : undefined,
    };
  });
}

/**
 * Shares all enabled queue copy between queueReliefContract and QueueRelief,
 * including closed bay captions and intrinsic token labels.
 */
export function getQueueTextSlots(
  context: StockTextSlotContext<Input>,
): readonly TextSlot[] {
  const { input, theme } = context;
  const label = getStockLabelSlot.bind(null, theme, "queue-relief");
  const slots: TextSlot[] = [
    label(
      ["capacityChangeLabel"],
      input.capacityChangeLabel,
      44,
      50,
      872,
      24,
      2,
    ),
    {
      ...label(["queueLabel"], input.queueLabel, 44, 105, 276, 14, 3),
      availableBounds: { x: 0, y: 0, width: 960, height: 153.5 },
    },
    {
      ...label(
        ["completionLabel"],
        input.completionLabel,
        648,
        105,
        276,
        14,
        3,
      ),
      availableBounds: { x: 0, y: 0, width: 960, height: 153.5 },
    },
    ..._getBaySlots(context),
    ...(input.showItemLabels ? _getItemSlots(context) : []),
  ];
  return withStockTextClearance(slots, [
    { slotId: "capacityChangeLabel", below: ["queueLabel", "completionLabel"] },
    { slotId: "queueLabel", above: ["capacityChangeLabel"] },
    { slotId: "completionLabel", above: ["capacityChangeLabel"] },
  ]);
}
