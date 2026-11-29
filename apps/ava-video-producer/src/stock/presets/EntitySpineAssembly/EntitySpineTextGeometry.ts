import { propEq } from "@avandar/utils";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  CheckedWrappedTextSlotContext,
  SingleLineTextSlot,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./EntitySpineAssembly.schema";

/** Stock preset identity for Entity Spine Assembly slots and neighbors. */
export const ENTITY_SPINE_ITEM = "entity-spine-assembly";
/** Half of the default 1 px stroke on cards, rows, and chips. */
export const BOX_HALF_STROKE = 0.5;
/** Left x-coordinate of each observation card. */
export const OBS_CARD_X = 50;
/** Width of each observation card. */
export const OBS_CARD_WIDTH = 340;
/** Height of each observation card. */
export const OBS_CARD_HEIGHT = 54;
/** Top y-coordinate of the first observation card. */
export const OBS_Y_BASE = 104;
/** Vertical spacing between observation cards. */
export const OBS_Y_STEP = 60;
/** Settled left x-coordinate of every entity spine row. */
export const SPINE_SETTLED_X = 460;
/** Initial left x-coordinate of entity 0 before spine rows slide in. */
export const SPINE_START_X_BASE = 495;
/** Per-row rightward stagger of spine rows before sliding in. */
export const SPINE_START_X_STEP = 12;
/** Width of every entity spine row. */
export const SPINE_WIDTH = 440;
/** Height of every entity spine row. */
export const SPINE_HEIGHT = 84;
/** Corner radius of each entity spine row before corner scaling. */
export const SPINE_CORNER = 6;
/** Top y-coordinate of the first entity spine row. */
export const SPINE_Y_BASE = 120;
/** Vertical spacing between entity spine rows. */
export const SPINE_Y_STEP = 100;
/** Settled x-coordinate of the derived result slot inside a spine row. */
export const SPINE_RESULT_X = 690;
/** Initial rightward offset of a missing-value label before attachment. */
export const SPINE_MISSING_SHIFT_X = 30;
/** Initial x-coordinate of foreground contribution chips before sliding in. */
export const START_CHIP_X = 60;
/** Initial baseline y-coordinate of the first foreground contribution chip. */
export const START_CHIP_Y_BASE = 154;
/** Left x-coordinate of foreground contribution stacks and group headers. */
export const STACK_X = 235;
/** Base y-coordinate of the first foreground entity stack. */
export const STACK_Y_BASE = 112;
/** Width of each foreground numeric contribution chip. */
export const CHIP_WIDTH = 222;
/** Height of each foreground numeric contribution chip. */
export const CHIP_HEIGHT = 18;
/** Corner radius of each contribution chip before corner scaling. */
export const CHIP_CORNER = 3;
/** Horizontal offset from contribution text `x` to its chip left edge. */
export const CHIP_OFFSET_X = 3;
/** Vertical offset from contribution baseline `y` to its chip top edge. */
export const CHIP_OFFSET_Y = 14;

/** Unsupported geometry diagnostic fields shared across spine slots. */
export type EntitySpineDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

/** Sorted observation paired with its original input and entity indices. */
export type IndexedSpineObservation = {
  observation: Input["observations"][number];
  originalIndex: number;
  sortedIndex: number;
  entityIndex: number;
};

type SlotDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
  includeTravel?: boolean;
};

/** Returns observations in entity-sorted render order with original indices. */
export function getSortedSpineObservations(
  input: Readonly<Input>,
): IndexedSpineObservation[] {
  const indexed = input.observations.map((observation, originalIndex) => {
    return {
      observation,
      originalIndex,
      entityIndex: input.entities.findIndex(propEq("id", observation.entityId)),
    };
  });
  return [...indexed]
    .sort((first, second) => {
      return first.entityIndex - second.entityIndex;
    })
    .map((entry, sortedIndex) => {
      return { ...entry, sortedIndex };
    });
}

/** Returns the top y-coordinate of one entity's foreground stack group. */
export function getSpineGroupStartY(
  input: Readonly<Input>,
  entityIndex: number,
): number {
  return (
    STACK_Y_BASE +
    input.entities.slice(0, entityIndex).reduce((height, entity) => {
      const count = input.observations.filter(
        propEq("entityId", entity.id),
      ).length;
      return height + (count ? count * 20 + 34 : 0);
    }, 0)
  );
}

/** Returns the summed value for an entity, or `undefined` when absent. */
export function getEntityAggregateSum(
  input: Readonly<Input>,
  entityId: string,
): number | undefined {
  const rows = input.observations.filter(propEq("entityId", entityId));
  if (rows.length === 0) {
    return undefined;
  }
  return rows.reduce((sum, row) => {
    return sum + row.value;
  }, 0);
}

/** Creates a canonical non-text neighbor identity for spine diagnostics. */
export function createSpineNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: ENTITY_SPINE_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/**
 * Returns rough-box, rough-shape, and travel-easing diagnostics for one
 * `EntitySpineAssembly` slot producer.
 */
export function getSpineSlotDiagnostic({
  theme,
  boxNeighbor,
  shapeNeighbor,
  motionNeighbor,
  includeTravel = false,
}: Readonly<SlotDiagnosticOptions>): EntitySpineDiagnostic | undefined {
  if (boxNeighbor && theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [boxNeighbor],
    };
  }
  if (shapeNeighbor && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  const targetNeighbor = motionNeighbor ?? shapeNeighbor ?? boxNeighbor;
  if (!includeTravel || !targetNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel"],
    neighbors: [targetNeighbor],
  });
}

/**
 * Translates a checked wrapped spine slot and its local bounds to the current
 * frame-local row, contribution, or sum pose.
 */
export function translateWrappedSpineSlot(
  slot: CheckedWrappedTextSlotContext,
  x: number,
  y: number,
): CheckedWrappedTextSlotContext {
  const dx = x - slot.x;
  const dy = y - slot.y;
  return {
    ...slot,
    x,
    y,
    availableBounds: slot.availableBounds
      ? {
          ...slot.availableBounds,
          x: slot.availableBounds.x + dx,
          y: slot.availableBounds.y + dy,
        }
      : undefined,
  };
}

/**
 * Translates a checked literal spine slot and its local bounds to the current
 * frame-local entity row pose.
 */
export function translateRawSpineSlot(
  slot: SingleLineTextSlot,
  x: number,
  y: number,
): SingleLineTextSlot {
  const dx = x - slot.x;
  const dy = y - slot.y;
  return {
    ...slot,
    x,
    y,
    availableBounds: slot.availableBounds
      ? {
          ...slot.availableBounds,
          x: slot.availableBounds.x + dx,
          y: slot.availableBounds.y + dy,
        }
      : undefined,
  };
}
