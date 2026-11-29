import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  BOUNDARY_ITEM,
  BOUNDARY_SLOT_BOTTOM,
  BOUNDARY_SLOT_TOP,
  BOUNDARY_UNIT_HALF_STROKE,
  createBoundaryNeighbor,
  getBoundarySlotDiagnostic,
} from "../ProtectedWorkBoundaryTextGeometry";
import { getBoundaryObstacleClearedBounds } from "./getBoundaryObstacleBounds";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ProtectedWorkBoundary.schema";
import type { BoundarySlotBuildContext } from "./getBoundaryRequestSlot";

type SlotVariantSpec = {
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  y: number;
  maxLines: number;
};

function _getSlotVariantDiagnostic(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  slotIndex: number,
): ReturnType<typeof getBoundarySlotDiagnostic> {
  return getBoundarySlotDiagnostic({
    theme,
    boxNeighbor: createBoundaryNeighbor(
      `slots.${slotIndex}.body`,
      "sketch.box",
    ),
    shapeNeighbor:
      input.request.placement === "reschedule"
        ? createBoundaryNeighbor("request.link", "sketch.shape")
        : undefined,
    motionNeighbor: createBoundaryNeighbor(
      `slots.${slotIndex}.reveal`,
      "motion.travel.easing",
    ),
  });
}

function _createSlotLabelVariant(
  context: Readonly<BoundarySlotBuildContext>,
  slotIndex: number,
  spec: Readonly<SlotVariantSpec>,
): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const slotWidth = 860 / input.slots.length;
  const slotX = 50 + slotIndex * slotWidth;
  const baseSlot = {
    ...getStockLabelSlot(
      theme,
      BOUNDARY_ITEM,
      spec.fieldPath,
      spec.text,
      slotX + 8,
      spec.y,
      slotWidth - 16,
      12,
      spec.maxLines,
    ),
    slotId: spec.slotId,
  };
  return {
    ...baseSlot,
    availableBounds: getBoundaryObstacleClearedBounds({
      slot: baseSlot,
      initial: {
        left: slotX + BOUNDARY_UNIT_HALF_STROKE,
        top: BOUNDARY_SLOT_TOP + BOUNDARY_UNIT_HALF_STROKE,
        right: slotX + slotWidth - BOUNDARY_UNIT_HALF_STROKE,
        bottom: BOUNDARY_SLOT_BOTTOM - BOUNDARY_UNIT_HALF_STROKE,
      },
      staticObstacles: [],
      timeline,
      input,
      metrics,
      requiresSlotsVisible: true,
      requiresDispositionVisible: false,
    }),
    ..._getSlotVariantDiagnostic(input, theme, slotIndex),
  };
}

/** Declares per-block label, kind, and optional work-commitment slots. */
export function getBoundaryScheduleSlots(
  context: Readonly<BoundarySlotBuildContext>,
): WrappedTextSlot[] {
  const { input } = context;
  return input.slots.flatMap((slot, index) => {
    return [
      ...(input.showSlotLabels
        ? [
            _createSlotLabelVariant(context, index, {
              slotId: `slots.${index}.label`,
              fieldPath: ["slots", index, "label"],
              text: slot.label,
              y: 230,
              maxLines: 5,
            }),
          ]
        : []),
      _createSlotLabelVariant(context, index, {
        slotId: `slots.${index}.kind`,
        fieldPath: ["labels", slot.kind],
        text: input.labels[slot.kind],
        y: 310,
        maxLines: 6,
      }),
      ...(slot.workLabel !== null
        ? [
            _createSlotLabelVariant(context, index, {
              slotId: `slots.${index}.workLabel`,
              fieldPath: ["slots", index, "workLabel"],
              text: slot.workLabel,
              y: 425,
              maxLines: 5,
            }),
          ]
        : []),
    ];
  });
}
