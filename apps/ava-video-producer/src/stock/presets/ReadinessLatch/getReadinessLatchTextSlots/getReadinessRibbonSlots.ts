import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  createReadinessNeighbor,
  getReadinessNativeDataValueRole,
  getReadinessParticipantAnchor,
  getReadinessSlotDiagnostic,
  READINESS_ITEM,
  type ReadinessFramePose,
  type ReadinessThemeMetrics,
} from "../ReadinessLatchTextGeometry";
import {
  getReadinessRibbonSlotBounds,
  getReadinessSceneObstacles,
} from "./getReadinessRibbonBounds";
import { getReadinessRibbonRelations } from "./getReadinessRibbonRelations";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ReadinessLatch.schema";

function _createStateSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  index: number,
): WrappedTextSlot[] {
  if (!input.showParticipantStates) {
    return [];
  }
  const { horizontal, x, y } = getReadinessParticipantAnchor(input, index);
  const fields: Array<["waiting" | "ready", string]> = input.participants[index]
    .ready
    ? [
        ["waiting", input.copy.waiting],
        ["ready", input.copy.ready],
      ]
    : [["waiting", input.copy.waiting]];
  return fields.map(([field, text]) => {
    return {
      ...getStockLabelSlot(
        theme,
        READINESS_ITEM,
        ["participants", index, field],
        text,
        horizontal ? 720 : x + 4,
        horizontal ? y - 8 : 190,
        horizontal ? 210 : 146,
        12,
        4,
      ),
      anchor: horizontal ? "start" : "middle",
    };
  });
}

function _createWorkSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  index: number,
): TextSlot[] {
  if (!input.showWorkValues) {
    return [];
  }
  const { horizontal, x, y } = getReadinessParticipantAnchor(input, index);
  const unitY = horizontal ? y + 35 : 256;
  const valueRole = getReadinessNativeDataValueRole(theme);
  const workUnits: SingleLineTextSlot = {
    item: READINESS_ITEM,
    slotId: `participants.${index}.workUnits`,
    fieldPath: ["participants", index, "workUnits"],
    tokenPath: "text.graphic.data",
    text: String(input.participants[index].workUnits),
    role: valueRole,
    fontSize: valueRole.fontSize,
    x: horizontal ? 300 : x - 75,
    y: unitY,
    width: STOCK_TEXT_CANVAS.width,
    policy: "single-line",
    classicValidation: { policy: "unbounded" },
    availableBounds: STOCK_TEXT_CANVAS,
  };
  const unitLabel = getStockLabelSlot(
    theme,
    READINESS_ITEM,
    ["participants", index, "unitLabel"],
    input.unitLabel,
    horizontal ? 324 : x - 50,
    unitY,
    horizontal ? 280 : 118,
    12,
    3,
  );
  return [workUnits, unitLabel];
}

function _createParticipantRawSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  index: number,
): TextSlot[] {
  const { horizontal, x, y } = getReadinessParticipantAnchor(input, index);
  const label: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      READINESS_ITEM,
      ["participants", index, "label"],
      input.participants[index].label,
      horizontal ? 40 : x + 4,
      horizontal ? y - 8 : 135,
      horizontal ? 230 : 146,
      12,
      3,
    ),
    anchor: horizontal ? "start" : "middle",
  };
  return [
    label,
    ..._createStateSlots(input, theme, index),
    ..._createWorkSlots(input, theme, index),
  ];
}

function _getSlotDiagnosticForParticipant(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  slotId: string,
  index: number,
): ReturnType<typeof getReadinessSlotDiagnostic> {
  const participant = input.participants[index];
  const isLabel = slotId.endsWith(".label");
  const bordersPin = !isLabel;
  const bordersBox =
    (input.orientation === "horizontal" &&
      index === input.participants.length - 1 &&
      !isLabel) ||
    (input.orientation === "vertical" &&
      index === 0 &&
      slotId.endsWith(".workUnits"));
  return getReadinessSlotDiagnostic({
    theme,
    boxNeighbor: bordersBox
      ? createReadinessNeighbor("result.box", "sketch.box")
      : undefined,
    shapeNeighbor: bordersPin
      ? createReadinessNeighbor(`participants.${index}.pin`, "sketch.shape")
      : undefined,
    motionKinds: bordersPin
      ? participant.ready
        ? ["travel", "reveal"]
        : ["travel"]
      : undefined,
    motionNeighbor: bordersPin
      ? createReadinessNeighbor(
          `participants.${index}.pin`,
          participant.ready ? "motion.reveal.easing" : "motion.travel.easing",
        )
      : undefined,
  });
}

/**
 * Declares and bounds every participant ribbon label, state, work quantity,
 * and unit label for `getReadinessLatchTextSlots`.
 */
export function getReadinessRibbonSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  poses: readonly ReadinessFramePose[],
  metrics: ReadinessThemeMetrics,
): TextSlot[] {
  const obstacles = getReadinessSceneObstacles(input, poses, metrics);
  const bounded = input.participants.flatMap((_unused, index) => {
    return _createParticipantRawSlots(input, theme, index).map((slot) => {
      return {
        ...slot,
        availableBounds: getReadinessRibbonSlotBounds(slot, obstacles),
        ..._getSlotDiagnosticForParticipant(input, theme, slot.slotId, index),
      };
    });
  });
  return [
    ...withStockTextClearance(bounded, getReadinessRibbonRelations(input)),
  ];
}
