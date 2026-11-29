import {
  getStockTextPaint,
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import {
  getJoinRowPoses,
  type JoinRowPose,
} from "../KeyedRowZipperTextGeometry";
import { getJoinHeadingSlots } from "./getJoinHeadingSlots";
import { getJoinRowSlots } from "./getJoinRowSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../KeyedRowZipper.schema";

type KeyedRowZipperSlotContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  canvas: Readonly<{ width: number; height: number }>;
};

function _overlapsX(
  slots: readonly TextSlot[],
  firstId: string,
  secondId: string,
): boolean {
  const first = slots.find((slot) => {
    return slot.slotId === firstId;
  });
  const second = slots.find((slot) => {
    return slot.slotId === secondId;
  });
  const firstPaint = first ? getStockTextPaint(first) : undefined;
  const secondPaint = second ? getStockTextPaint(second) : undefined;
  return Boolean(
    firstPaint &&
    secondPaint &&
    firstPaint.xMax > secondPaint.xMin &&
    firstPaint.xMin < secondPaint.xMax,
  );
}

function _getHeadingClearances(
  slots: readonly TextSlot[],
): StockTextNeighbors[] {
  const leftHitsKey = _overlapsX(slots, "labels.left", "labels.key");
  const rightHitsKey = _overlapsX(slots, "labels.right", "labels.key");
  const keyAbove = [
    ...(leftHitsKey ? ["labels.left"] : []),
    ...(rightHitsKey ? ["labels.right"] : []),
    "labels.title",
  ];
  return [
    {
      slotId: "labels.title",
      below: ["labels.left", "labels.right", "labels.key", "labels.result"],
    },
    {
      slotId: "labels.left",
      above: ["labels.title"],
      right: ["labels.right"],
      below: leftHitsKey ? ["labels.key"] : undefined,
    },
    {
      slotId: "labels.right",
      above: ["labels.title"],
      left: ["labels.left"],
      below: rightHitsKey ? ["labels.key"] : undefined,
    },
    { slotId: "labels.key", above: keyAbove },
    { slotId: "labels.result", above: ["labels.title"] },
  ];
}

function _getRowClearances(
  poses: readonly JoinRowPose[],
  slots: readonly TextSlot[],
): StockTextNeighbors[] {
  return poses.flatMap((pose) => {
    const keyId = `${pose.side}Rows.${pose.index}.key`;
    const valueId = `${pose.side}Rows.${pose.index}.value`;
    if (!_overlapsX(slots, keyId, valueId)) {
      return [];
    }
    return [
      { slotId: keyId, below: [valueId] },
      { slotId: valueId, above: [keyId] },
    ];
  });
}

/**
 * Declares every painted text slot of `KeyedRowZipper` in pure Node without
 * mounting React, shared by `keyedRowZipperContract` and the renderer.
 */
export function getKeyedRowZipperTextSlots({
  input,
  theme,
}: Readonly<KeyedRowZipperSlotContext>): TextSlot[] {
  const { results, left, right } = getJoinRowPoses(input);
  const allPoses = [...left, ...right];
  const contextPoses = allPoses.filter((pose) => {
    return pose.isContext;
  });
  const rawSlots: TextSlot[] = [
    ...getJoinHeadingSlots({
      input,
      theme,
      resultCount: results.length,
      contextPoses,
    }),
    ...getJoinRowSlots(input, allPoses, theme),
  ];
  const clearances: StockTextNeighbors[] = [
    ..._getHeadingClearances(rawSlots),
    ..._getRowClearances(allPoses, rawSlots),
  ];
  return [...withStockTextClearance(rawSlots, clearances)];
}
