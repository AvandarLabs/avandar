import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  createPickerNeighbor,
  FLOW_ARROW_BOTTOM_Y,
  getPickerFormulaText,
  getPickerSlotDiagnostic,
  GROUPED_VALUE_PICKER_ITEM,
  RESULT_CARD_X,
} from "../GroupedValuePickerTextGeometry";
import {
  getPickerArrivalEndFrame,
  getPickerCopyBoxesAtFrame,
  getPickerFrameRange,
  type PickerCopyWaypoints,
} from "./getPickerCopyMotion";
import {
  getPickerBayInnerBounds,
  getPickerCopySlots,
} from "./getPickerCopySlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { PickerValueGroup } from "../getPickerGroupsFromInput";
import type { Input } from "../GroupedValuePicker.schema";

type CalculationSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
  groups: readonly PickerValueGroup[];
  waypoints: readonly PickerCopyWaypoints[];
};

function _getModeLabelMotionBottom(
  base: WrappedTextSlot,
  group: Readonly<PickerValueGroup>,
  waypoints: readonly PickerCopyWaypoints[],
  theme: ResolvedVideoTheme,
): number {
  const settledCopyTop =
    group.y + (group.value === null ? 86 : 46) - BOX_HALF_STROKE;
  const startFrame = theme.semantic.motion.press <= 0 ? 92 : 93;
  const endFrame = getPickerArrivalEndFrame(theme);
  const lines = getStockSlotLineBounds(base);
  if (endFrame < startFrame || lines.length === 0) {
    return settledCopyTop;
  }
  const labelTop = Math.min(
    ...lines.map((line) => {
      return line.yMin;
    }),
  );
  return getPickerFrameRange(startFrame, endFrame).reduce<number>(
    (limit, frame) => {
      return getPickerCopyBoxesAtFrame(waypoints, frame, theme).reduce<number>(
        (innerLimit, copyBox) => {
          const overlapsX = lines.some((line) => {
            return line.xMax > copyBox.left && line.xMin < copyBox.right;
          });
          if (!overlapsX || copyBox.bottom <= labelTop) {
            return innerLimit;
          }
          return Math.min(innerLimit, copyBox.top);
        },
        limit,
      );
    },
    settledCopyTop,
  );
}

function _buildModeGroupLabelSlots({
  input,
  theme,
  groups,
  waypoints,
}: Readonly<CalculationSlotsOptions>): WrappedTextSlot[] {
  return groups.map((group, groupIndex) => {
    const base: WrappedTextSlot = {
      ...getStockLabelSlot(
        theme,
        GROUPED_VALUE_PICKER_ITEM,
        group.value === null ? ["labels", "missing"] : ["observations"],
        group.value === null ? input.labels.missing : String(group.value),
        group.x + 8,
        group.y + 18,
        156,
        12,
        5,
      ),
      slotId: `calculation.modeGroups.${groupIndex}.label`,
    };
    const maxBottomY = _getModeLabelMotionBottom(base, group, waypoints, theme);
    return {
      ...base,
      availableBounds: getPickerBayInnerBounds(base, group, theme, maxBottomY),
      ...getPickerSlotDiagnostic({
        theme,
        boxNeighbor: createPickerNeighbor(
          `calculation.modeGroups.${groupIndex}.bay`,
          "sketch.box",
        ),
        includeTravel: true,
      }),
    };
  });
}

function _buildFormulaSlot({
  input,
  theme,
}: Readonly<CalculationSlotsOptions>): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      GROUPED_VALUE_PICKER_ITEM,
      ["observations"],
      getPickerFormulaText(input),
      60,
      440,
      535,
      12,
      6,
    ),
    slotId: "calculation.formula",
  };
  const top =
    input.rule === "first" ? FLOW_ARROW_BOTTOM_Y : 385 + BOX_HALF_STROKE;
  const right = RESULT_CARD_X - BOX_HALF_STROKE;
  return {
    ...base,
    availableBounds: {
      x: STOCK_TEXT_CANVAS.x,
      y: top,
      width: Math.max(0.01, right - STOCK_TEXT_CANVAS.x),
      height: Math.max(0.01, STOCK_TEXT_CANVAS.height - top),
    },
    ...getPickerSlotDiagnostic({
      theme,
      boxNeighbor: createPickerNeighbor("derivedResult.card", "sketch.box"),
      shapeNeighbor:
        input.rule === "first"
          ? createPickerNeighbor("observations.0.arrow", "sketch.shape")
          : undefined,
      includeTravel: true,
    }),
  };
}

function _getCountStepMotionTop(
  base: WrappedTextSlot,
  waypoints: readonly PickerCopyWaypoints[],
  theme: ResolvedVideoTheme,
): number {
  const settledBottom = 385 + BOX_HALF_STROKE;
  const endFrame = getPickerArrivalEndFrame(theme);
  const lines = getStockSlotLineBounds(base);
  if (endFrame < 94 || lines.length === 0) {
    return settledBottom;
  }
  const stepBottom = Math.max(
    ...lines.map((line) => {
      return line.yMax;
    }),
  );
  return getPickerFrameRange(94, endFrame).reduce<number>((limit, frame) => {
    return getPickerCopyBoxesAtFrame(waypoints, frame, theme).reduce<number>(
      (innerLimit, copyBox) => {
        const overlapsX = lines.some((line) => {
          return line.xMax > copyBox.left && line.xMin < copyBox.right;
        });
        if (!overlapsX || copyBox.top >= stepBottom) {
          return innerLimit;
        }
        return Math.max(innerLimit, copyBox.bottom);
      },
      limit,
    );
  }, settledBottom);
}

function _buildCountStepSlot(
  stepIndex: number,
  observationIndex: number,
  waypoints: readonly PickerCopyWaypoints[],
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      GROUPED_VALUE_PICKER_ITEM,
      ["observations"],
      "↦ 1",
      56 + stepIndex * 144,
      402,
      128,
      12,
      1,
    ),
    slotId: `calculation.countSteps.${stepIndex}`,
  };
  const top = _getCountStepMotionTop(base, waypoints, theme);
  return {
    ...base,
    availableBounds: {
      x: STOCK_TEXT_CANVAS.x,
      y: top,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, STOCK_TEXT_CANVAS.height - top),
    },
    ...getPickerSlotDiagnostic({
      theme,
      boxNeighbor: createPickerNeighbor(
        `calculation.copies.${observationIndex}`,
        "sketch.box",
      ),
      includeTravel: true,
    }),
  };
}

function _buildCountStepSlots({
  input,
  theme,
  waypoints,
}: Readonly<CalculationSlotsOptions>): WrappedTextSlot[] {
  if (input.rule !== "count") {
    return [];
  }
  return input.observations
    .flatMap((observation, observationIndex) => {
      return observation.value === null ? [] : [observationIndex];
    })
    .map((observationIndex, stepIndex) => {
      return _buildCountStepSlot(stepIndex, observationIndex, waypoints, theme);
    });
}

/**
 * Declares mode group labels, formulas, count steps, and moving value copies
 * for `getGroupedValuePickerTextSlots`.
 */
export function getPickerCalculationSlots(
  options: Readonly<CalculationSlotsOptions>,
): TextSlot[] {
  if (!options.input.showCalculation) {
    return [];
  }
  const primarySlots =
    options.input.rule === "most-frequent"
      ? _buildModeGroupLabelSlots(options)
      : [_buildFormulaSlot(options)];
  return [
    ...primarySlots,
    ...getPickerCopySlots(options),
    ..._buildCountStepSlots(options),
  ];
}
