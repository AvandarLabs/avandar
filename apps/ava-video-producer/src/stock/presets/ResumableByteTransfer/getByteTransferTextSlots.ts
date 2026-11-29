import { prop } from "@avandar/utils";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import {
  getStockLabelSlot,
  withStockTextClearance,
} from "../../primitives/stockTextSlots";
import {
  ByteTransferGeometry as geometry,
  getByteCounterStates,
  getByteTransferPaintBounds,
} from "./ByteTransferGeometry";
import { getByteOffsetTextSlots } from "./getByteOffsetTextSlots";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "./ResumableByteTransfer.schema";

function _getHeadingSlots({
  input,
  theme,
}: StockTextSlotContext<Input>): WrappedTextSlot[] {
  const file = geometry.file;
  return [
    {
      ...getStockLabelSlot(
        theme,
        "resumable-byte-transfer",
        ["file", "label"],
        input.file.label,
        file.x,
        file.y,
        file.width,
        file.fontSize,
        file.maxLines,
      ),
      availableBounds: {
        x: 0,
        y: 0,
        width: 960,
        height: getByteTransferPaintBounds(theme).top,
      },
    },
    _getRetrySlot({ input, theme, canvas: { width: 960, height: 600 } }),
  ];
}
function _getRetrySlot({
  input,
  theme,
}: StockTextSlotContext<Input>): WrappedTextSlot {
  const retry = geometry.retry(input);
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    ...getStockLabelSlot(
      theme,
      "resumable-byte-transfer",
      ["labels", "retry"],
      input.labels.retry,
      retry.x,
      retry.y,
      retry.width,
      retry.fontSize,
      retry.maxLines,
    ),
    availableBounds: {
      x: 0,
      y: 0,
      width: 960,
      height: Math.min(
        geometry.linkY - scales.stroke(theme.semantic.stroke.outline) / 2,
        getByteTransferPaintBounds(theme).top,
      ),
    },
    ..._getRoughNeighbor(theme, "shape", "retry.captionLink", [
      "acknowledgedBytes",
    ]),
  };
}
function _getCounterSlots(
  context: StockTextSlotContext<Input>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const label = getStockLabelSlot.bind(null, theme, "resumable-byte-transfer");
  const states = getByteCounterStates(input);
  return [
    ...geometry.counterX.map((x, index) => {
      return _getCounterHeading(context, x, index);
    }),
    ...geometry.counterX.map((x, index) => {
      return {
        ...label(
          ["file", "sizeBytes"],
          index === 0
            ? `0 / ${input.file.sizeBytes}`
            : String(input.file.sizeBytes),
          x,
          geometry.counterY,
          geometry.counterWidth,
          20,
          1,
        ),
        slotId: `counters.${index === 0 ? "confirmed" : "remaining"}`,
        envelopeTexts: states.map((value) => {
          return index === 0
            ? `${value} / ${input.file.sizeBytes}`
            : String(input.file.sizeBytes - value);
        }),
      };
    }),
    ...geometry.counterX.map((x, index) => {
      return _getUnitSlot(context, x, index);
    }),
  ];
}
function _getCounterHeading(
  { input, theme }: StockTextSlotContext<Input>,
  x: number,
  index: number,
): WrappedTextSlot {
  const bottom = getByteTransferPaintBounds(theme).bottom;
  return {
    ...getStockLabelSlot(
      theme,
      "resumable-byte-transfer",
      ["labels", index === 0 ? "confirmed" : "remaining"],
      index === 0 ? input.labels.confirmed : input.labels.remaining,
      x,
      geometry.headingY,
      geometry.counterWidth,
      14,
      2,
    ),
    availableBounds: { x: 0, y: bottom, width: 960, height: 600 - bottom },
    ..._getRoughNeighbor(theme, "box", "receiver.rails", [
      "file",
      "chunkBytes",
    ]),
  };
}
function _getCounterRelations() {
  const rows = [
    ["labels.confirmed", "labels.remaining"],
    ["counters.confirmed", "counters.remaining"],
    ["labels.unit.confirmed", "labels.unit.remaining"],
  ];
  return rows.flatMap((row, index) => {
    return row.map((slotId, column) => {
      return {
        slotId,
        above: rows[index - 1]?.slice(column, column + 1),
        below: rows[index + 1]?.slice(column, column + 1),
        left: column === 1 ? [row[0]] : undefined,
        right: column === 0 ? [row[1]] : undefined,
      };
    });
  });
}

function _getRoughNeighbor(
  theme: ResolvedVideoTheme,
  kind: "box" | "shape",
  slotId: string,
  fieldPath: ReadonlyArray<string | number>,
): Partial<WrappedTextSlot> {
  return theme.semantic.sketch[kind].roughness
    ? {
        unsupportedGeometry: kind === "box" ? "rough-box" : "rough-shape",
        unsupportedGeometryField: `sketch.${kind}`,
        unsupportedNeighbors: [
          {
            item: "resumable-byte-transfer",
            slotId,
            fieldPath,
            tokenPath: `sketch.${kind}`,
          },
        ],
      }
    : {};
}

function _getUnitSlot(
  { input, theme }: StockTextSlotContext<Input>,
  x: number,
  index: number,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      "resumable-byte-transfer",
      ["labels", "unit"],
      input.labels.unit,
      x,
      geometry.unitY,
      geometry.counterWidth,
      14,
      2,
    ),
    slotId: `labels.unit.${index === 0 ? "confirmed" : "remaining"}`,
  };
}

/** Complete intrinsic byte-transfer text shared by its contract and drawing. */
export function getByteTransferTextSlots(
  context: StockTextSlotContext<Input>,
): readonly TextSlot[] {
  const { input } = context;
  const offsets = input.showOffsets ? getByteOffsetTextSlots(context) : [];
  const slots = [
    ..._getHeadingSlots(context),
    ..._getCounterSlots(context),
    ...offsets,
  ];
  return withStockTextClearance(slots, [
    { slotId: "file.label", below: ["labels.retry"] },
    {
      slotId: "labels.retry",
      above: ["file.label"],
      below: offsets.map(prop("slotId")),
    },
    ..._getCounterRelations(),
    ...offsets.map((slot, index) => {
      return {
        slotId: slot.slotId,
        left: index ? [offsets[index - 1].slotId] : [],
        right: offsets[index + 1] ? [offsets[index + 1].slotId] : [],
      };
    }),
  ]);
}
