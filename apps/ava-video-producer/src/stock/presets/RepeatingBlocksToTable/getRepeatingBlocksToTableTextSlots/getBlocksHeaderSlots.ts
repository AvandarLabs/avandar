import { prop } from "@avandar/utils";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import {
  BLOCKS_ITEM,
  BLOCKS_UNIT_HALF_STROKE,
  createBlocksBounds,
  createBlocksNeighbor,
  getBlocksSlotDiagnostic,
} from "../RepeatingBlocksTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../RepeatingBlocksToTable.schema";

function _createCopySlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): [WrappedTextSlot, WrappedTextSlot, WrappedTextSlot] {
  const make = (
    field: "context" | "source" | "result",
    x: number,
    y: number,
    width: number,
    size: 14 | 18,
    availableBounds: StockTextRectangle = STOCK_TEXT_CANVAS,
  ): WrappedTextSlot => {
    return {
      ...getStockLabelSlot(
        theme,
        BLOCKS_ITEM,
        ["copy", field],
        input.copy[field],
        x,
        y,
        width,
        size,
        2,
      ),
      availableBounds,
    };
  };
  return [
    make("context", 52, 40, 856, 18),
    make("source", 52, 96, 856, 14),
    {
      ...make("result", 300, 145, 608, 14),
      ...getBlocksSlotDiagnostic({
        theme,
        motionKinds: ["reveal"],
        motionNeighbor: createBlocksNeighbor(
          "copy.result.reveal",
          "motion.reveal.easing",
        ),
      }),
    },
  ];
}

function _createFieldHeadingSlot(
  field: Input["fields"][number],
  index: number,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const base = getStockLabelSlot(
    theme,
    BLOCKS_ITEM,
    ["fields", index, "label"],
    field.label,
    310 + index * 208,
    199,
    172,
    12,
    3,
  );
  return {
    ...base,
    availableBounds: createBlocksBounds({
      left: 300 + index * 208,
      top: 0,
      right: Math.min(STOCK_TEXT_CANVAS.width, 300 + index * 208 + 192),
      bottom: 240 - BLOCKS_UNIT_HALF_STROKE,
    }),
    ...getBlocksSlotDiagnostic({
      theme,
      boxNeighbor: createBlocksNeighbor(`cells.0.${index}.frame`, "sketch.box"),
    }),
  };
}

/**
 * Declares top copy (`copy.context`, `copy.source`, `copy.result`) and column
 * field headings (`fields.*.label`) for `getRepeatingBlocksToTableTextSlots`.
 */
export function getBlocksHeaderSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  const [contextSlot, sourceSlot, resultSlot] = _createCopySlots(input, theme);
  const fieldSlots = input.fields.map((field, index) => {
    return _createFieldHeadingSlot(field, index, theme);
  });
  const fieldIds = fieldSlots.map(prop("slotId"));
  const fieldRelations: StockTextNeighbors[] = fieldSlots.map((slot, index) => {
    return {
      slotId: slot.slotId,
      above: ["copy.result", "copy.source", "copy.context"],
      left: index > 0 ? [`fields.${index - 1}.label`] : undefined,
      right:
        index + 1 < fieldSlots.length
          ? [`fields.${index + 1}.label`]
          : undefined,
    };
  });
  return [
    ...withStockTextClearance(
      [contextSlot, sourceSlot, resultSlot, ...fieldSlots],
      [
        { slotId: "copy.context", below: ["copy.source", "copy.result"] },
        {
          slotId: "copy.source",
          above: ["copy.context"],
          below: ["copy.result", ...fieldIds],
        },
        {
          slotId: "copy.result",
          above: ["copy.source", "copy.context"],
          below: fieldIds,
        },
        ...fieldRelations,
      ],
    ),
  ];
}
