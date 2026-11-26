import { prop } from "@avandar/utils";
import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  SPECIMEN_ALIQUOT_BALANCE_ITEM,
  createSpecimenNeighbor,
  getSpecimenSlotDiagnostic,
  getSpecimenThemeMetrics,
  getSpecimenTimelineFromTheme,
  type SpecimenFramePose,
  type SpecimenThemeMetrics,
} from "../SpecimenAliquotBalanceTextGeometry";
import { getSpecimenClearanceRelations } from "./getSpecimenClearanceRelations";
import { getSpecimenObstaclesForPose } from "./getSpecimenObstaclesForPose";
import { getSpecimenTubeSlots } from "./getSpecimenTubeSlots";
import { getSpecimenVolumeEnvelopeTexts } from "./getSpecimenVolumeEnvelopeTexts";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SpecimenAliquotBalance.schema";

type SpecimenBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly SpecimenFramePose[];
  metrics: Readonly<SpecimenThemeMetrics>;
  totalTransferred: number;
  settledRemainder: number;
};

const LEDGER_KEYS = [
  "source",
  "tubes",
  "parentVolume",
  "transferred",
  "remainder",
] as const;

function _getAllSlotBands(slot: WrappedTextSlot) {
  const texts = [slot.text, ...(slot.envelopeTexts ?? [])];
  return texts.flatMap((text) => {
    return getStockSlotLineBounds({
      ...slot,
      text,
      envelopeTexts: undefined,
    });
  });
}

function _finalizeSlot(
  context: Readonly<SpecimenBuildContext>,
  baseSlot: WrappedTextSlot,
  isVisible: (pose: Readonly<SpecimenFramePose>) => boolean,
): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const obstacles = timeline.filter(isVisible).flatMap((pose) => {
    return getSpecimenObstaclesForPose(input, pose, metrics);
  });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: _getAllSlotBands(baseSlot),
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.height,
      },
      obstacles,
    }),
    ...getSpecimenSlotDiagnostic({
      theme,
      shapeNeighbor: createSpecimenNeighbor("tubes.outline", "sketch.shape"),
      motionNeighbor: createSpecimenNeighbor(
        "tubes.fill",
        "motion.entrance.easing",
      ),
    }),
  };
}

function _getCaptionSlots(
  context: Readonly<SpecimenBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const isVisible = (pose: Readonly<SpecimenFramePose>) => {
    return pose.visible;
  };
  return [
    _finalizeSlot(
      context,
      getStockLabelSlot(
        theme,
        SPECIMEN_ALIQUOT_BALANCE_ITEM,
        ["sceneLabel"],
        input.sceneLabel,
        50,
        40,
        850,
        14,
        2,
      ),
      isVisible,
    ),
    _finalizeSlot(
      context,
      getStockLabelSlot(
        theme,
        SPECIMEN_ALIQUOT_BALANCE_ITEM,
        ["unitLabel"],
        input.unitLabel,
        50,
        90,
        620,
        16,
        2,
      ),
      isVisible,
    ),
  ];
}

function _getLedgerValueSpecs(context: Readonly<SpecimenBuildContext>) {
  const { input, totalTransferred, settledRemainder } = context;
  return [
    { fieldPath: ["parent"] as const, text: "1", range: undefined },
    {
      fieldPath: ["aliquots"] as const,
      text: String(input.aliquots.length + 1),
      range: undefined,
    },
    {
      fieldPath: ["parent", "volume"] as const,
      text: String(input.parent.volume),
      range: undefined,
    },
    {
      fieldPath: ["aliquots"] as const,
      text: totalTransferred.toFixed(1),
      range: { minimum: 0, maximum: totalTransferred },
    },
    {
      fieldPath: ["parent", "volume"] as const,
      text: settledRemainder.toFixed(1),
      range: { minimum: settledRemainder, maximum: input.parent.volume },
    },
  ];
}

function _getLedgerSlots(
  context: Readonly<SpecimenBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const isVisible = (pose: Readonly<SpecimenFramePose>) => {
    return pose.visible;
  };
  const specs = _getLedgerValueSpecs(context);
  return LEDGER_KEYS.flatMap((key, index) => {
    const y = 112 + index * 88;
    const labelSlot = getStockLabelSlot(
      theme,
      SPECIMEN_ALIQUOT_BALANCE_ITEM,
      ["copy", key],
      input.copy[key],
      755,
      y,
      175,
      12,
      5,
    );
    const spec = specs[index];
    const valueBase: WrappedTextSlot = {
      ...getStockLabelSlot(
        theme,
        SPECIMEN_ALIQUOT_BALANCE_ITEM,
        spec.fieldPath,
        spec.text,
        740,
        y,
        65,
        18,
        1,
      ),
      slotId: `ledger.${key}`,
      anchor: "end",
      breakLongWords: false,
    };
    const valueSlot: WrappedTextSlot = spec.range
      ? {
          ...valueBase,
          envelopeTexts: getSpecimenVolumeEnvelopeTexts({
            slot: valueBase,
            ...spec.range,
          }),
        }
      : valueBase;
    return [
      _finalizeSlot(context, labelSlot, isVisible),
      _finalizeSlot(context, valueSlot, isVisible),
    ];
  });
}

function _getEquationSlots(
  context: Readonly<SpecimenBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, settledRemainder } = context;
  if (!input.showEquation) {
    return [];
  }
  const volumes = input.aliquots.map(prop("volume")).join(" + ");
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SPECIMEN_ALIQUOT_BALANCE_ITEM,
      ["parent", "volume"],
      `${input.parent.volume} = ${volumes} + ${settledRemainder}`,
      50,
      545,
      620,
      20,
      2,
    ),
    slotId: "equation",
  };
  return [
    _finalizeSlot(context, baseSlot, (pose) => {
      return pose.equationVisible;
    }),
  ];
}

function _clampClearedSlot(slot: TextSlot): TextSlot {
  return slot.availableBounds
    ? {
        ...slot,
        availableBounds: getIntersectedStockBounds(
          slot.availableBounds,
          slot.availableBounds,
        ),
      }
    : slot;
}

/**
 * Declares caption, tube volume/label/ID, ledger, and conditional equation
 * text slots for `specimen-aliquot-balance`.
 */
export function getSpecimenAliquotBalanceTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const totalTransferred = input.aliquots.reduce((total, aliquot) => {
    return total + aliquot.volume;
  }, 0);
  const settledRemainder = input.parent.volume - totalTransferred;
  const context: SpecimenBuildContext = {
    input,
    theme,
    timeline: getSpecimenTimelineFromTheme(input, theme),
    metrics: getSpecimenThemeMetrics(theme),
    totalTransferred,
    settledRemainder,
  };
  const tubeSlots = getSpecimenTubeSlots({
    input,
    theme,
    settledRemainder,
  }).map((slot) => {
    return _finalizeSlot(context, slot, (pose) => {
      return pose.visible;
    });
  });
  const slots = [
    ..._getCaptionSlots(context),
    ...tubeSlots,
    ..._getLedgerSlots(context),
    ..._getEquationSlots(context),
  ];
  return withStockTextClearance(
    slots,
    getSpecimenClearanceRelations(input),
  ).map(_clampClearedSlot);
}
