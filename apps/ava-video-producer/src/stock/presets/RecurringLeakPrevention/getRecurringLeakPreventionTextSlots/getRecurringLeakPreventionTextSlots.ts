import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  LEAK_PREVENTION_ITEM,
  createLeakNeighbor,
  getLeakPreventionTimeline,
  getLeakSlotDiagnostic,
  getLeakThemeMetrics,
  type LeakFramePose,
  type LeakThemeMetrics,
} from "../RecurringLeakPreventionTextGeometry";
import {
  getLeakClearanceRelations,
  type LeakSlotEntry,
} from "./getLeakClearanceRelations";
import { getLeakObstacleBoxes } from "./getLeakObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../RecurringLeakPrevention.schema";

type LeakSlotRequest = {
  input: Input;
  theme: ResolvedVideoTheme;
};

type LeakBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly LeakFramePose[];
  metrics: LeakThemeMetrics;
};

type LeakSlotDescriptor = {
  slotId: string;
  fieldPath: readonly string[];
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  isVisible: (pose: Readonly<LeakFramePose>) => boolean;
};

type PhaseDescriptorOptions = {
  key: "containment" | "repair" | "test";
  text: string;
  isVisible: (pose: Readonly<LeakFramePose>) => boolean;
};

const CANVAS_EDGES: StockBoundsEdges = {
  left: 0,
  top: 0,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

function _createLeakSlotEntry(
  context: Readonly<LeakBuildContext>,
  descriptor: Readonly<LeakSlotDescriptor>,
): LeakSlotEntry {
  const { input, theme, timeline, metrics } = context;
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      LEAK_PREVENTION_ITEM,
      [...descriptor.fieldPath],
      descriptor.text,
      descriptor.x,
      descriptor.y,
      descriptor.width,
      descriptor.fontSize,
      descriptor.maxLines,
    ),
    slotId: descriptor.slotId,
  };
  const obstacles = getLeakObstacleBoxes({
    input,
    timeline,
    metrics,
    isSlotVisible: descriptor.isVisible,
  });
  return {
    isVisible: descriptor.isVisible,
    slot: {
      ...baseSlot,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getStockSlotLineBounds(baseSlot),
        initial: CANVAS_EDGES,
        obstacles,
      }),
      ...getLeakSlotDiagnostic({
        theme,
        boxNeighbor: createLeakNeighbor("catch.tray", "sketch.box"),
        shapeNeighbor: createLeakNeighbor("leak.pipe", "sketch.shape"),
        motionNeighbor: createLeakNeighbor("leak.motion", "motion.travel"),
      }),
    },
  };
}

function _createPhaseDescriptor(
  options: Readonly<PhaseDescriptorOptions>,
): LeakSlotDescriptor {
  return {
    slotId: `labels.${options.key}`,
    fieldPath: ["labels", options.key],
    text: options.text,
    x: 330,
    y: 485,
    width: 270,
    fontSize: 14,
    maxLines: 3,
    isVisible: options.isVisible,
  };
}

function _getPhaseSlotDescriptors(
  input: Readonly<Input>,
): LeakSlotDescriptor[] {
  if (!input.showPhaseCaptions) {
    return [];
  }
  const descriptors: LeakSlotDescriptor[] = [
    _createPhaseDescriptor({
      key: "containment",
      text: input.labels.containment,
      isVisible: (pose) => {
        return pose.phaseCaptionVisible && pose.frame < 63;
      },
    }),
    _createPhaseDescriptor({
      key: "repair",
      text: input.labels.repair,
      isVisible: (pose) => {
        return (
          pose.phaseCaptionVisible &&
          ((pose.frame >= 63 && pose.frame < 107) ||
            (pose.frame >= 107 && input.retest === "not-tested"))
        );
      },
    }),
  ];
  if (input.retest === "not-tested") {
    return descriptors;
  }
  return [
    ...descriptors,
    _createPhaseDescriptor({
      key: "test",
      text: input.labels.test,
      isVisible: (pose) => {
        return pose.phaseCaptionVisible && pose.frame >= 107;
      },
    }),
  ];
}

function _getObservationDescriptor(input: Readonly<Input>): LeakSlotDescriptor {
  const observationKey =
    input.retest === "stopped"
      ? "stopped"
      : input.retest === "still-leaking"
        ? "continued"
        : "untested";
  return {
    slotId: `labels.${observationKey}`,
    fieldPath: ["labels", observationKey],
    text: input.labels[observationKey],
    x: 630,
    y: 485,
    width: 270,
    fontSize: 16,
    maxLines: 3,
    isVisible: (pose) => {
      return pose.observationVisible;
    },
  };
}

function _getLeadingSlotDescriptors(
  input: Readonly<Input>,
): LeakSlotDescriptor[] {
  const isPipeVisible = (pose: Readonly<LeakFramePose>): boolean => {
    return pose.pipeVisible;
  };
  return [
    {
      slotId: "labels.example",
      fieldPath: ["labels", "example"],
      text: input.labels.example,
      x: 60,
      y: 570,
      width: 840,
      fontSize: 14,
      maxLines: 2,
      isVisible: () => {
        return true;
      },
    },
    {
      slotId: "fixtureLabel",
      fieldPath: ["fixtureLabel"],
      text: input.fixtureLabel,
      x: 340,
      y: 145,
      width: 320,
      fontSize: 18,
      maxLines: 3,
      isVisible: isPipeVisible,
    },
    {
      slotId: "workerLabel",
      fieldPath: ["workerLabel"],
      text: input.workerLabel,
      x: 60,
      y: 475,
      width: 250,
      fontSize: 16,
      maxLines: 4,
      isVisible: isPipeVisible,
    },
  ];
}

function _getRepairDescriptor(input: Readonly<Input>): LeakSlotDescriptor {
  return {
    slotId: "repair.label",
    fieldPath: ["repair", "label"],
    text: input.repair.label,
    x: 60,
    y: 100,
    width: 260,
    fontSize: 16,
    maxLines: 4,
    isVisible: (pose) => {
      return pose.repairLabelVisible;
    },
  };
}

/** Declares all text slots for Recurring Leak Prevention with clearances. */
export function getRecurringLeakPreventionTextSlots(
  options: Readonly<LeakSlotRequest>,
): TextSlot[] {
  const { input, theme } = options;
  const timeline = getLeakPreventionTimeline(input, theme);
  const metrics = getLeakThemeMetrics(theme);
  const context: LeakBuildContext = { input, theme, timeline, metrics };
  const phaseDescriptors = _getPhaseSlotDescriptors(input);
  const observationDescriptor = _getObservationDescriptor(input);
  const descriptors: LeakSlotDescriptor[] = [
    ..._getLeadingSlotDescriptors(input),
    ...phaseDescriptors,
    _getRepairDescriptor(input),
    observationDescriptor,
  ];
  const entries = descriptors.map((descriptor) => {
    return _createLeakSlotEntry(context, descriptor);
  });
  const relations = getLeakClearanceRelations({
    entries,
    timeline,
    observationSlotId: observationDescriptor.slotId,
    phaseSlotIds: phaseDescriptors.map((descriptor) => {
      return descriptor.slotId;
    }),
  });
  return [
    ...withStockTextClearance(
      entries.map((entry) => {
        return entry.slot;
      }),
      relations,
    ),
  ];
}
