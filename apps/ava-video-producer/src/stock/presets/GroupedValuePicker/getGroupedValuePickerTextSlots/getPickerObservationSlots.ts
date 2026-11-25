import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import {
  getStockLabelSlot,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  createPickerNeighbor,
  getPickerIdentityLines,
  getPickerSlotDiagnostic,
  getPickerTileHalfStroke,
  GROUPED_VALUE_PICKER_ITEM,
  TILE_HEIGHT,
  TILE_WIDTH,
  TILE_Y,
  type GroupedValuePickerDiagnostic,
} from "../GroupedValuePickerTextGeometry";
import {
  getPickerCopyBoxesAtFrame,
  getPickerDepartureEndFrame,
  getPickerFrameRange,
  type PickerCopyWaypoints,
} from "./getPickerCopyMotion";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../GroupedValuePicker.schema";

type ObservationSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
  waypoints: readonly PickerCopyWaypoints[];
};

type TileBox = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

type CrossTileCopyOptions = {
  slot: TextSlot;
  bounds: StockTextRectangle;
  ownerIndex: number;
  excludeOwner: boolean;
  waypoints: readonly PickerCopyWaypoints[];
  theme: ResolvedVideoTheme;
};

type TileSlotContext = {
  observation: Input["observations"][number];
  index: number;
  tileX: number;
  tile: TileBox;
  hasNullCopy: boolean;
  hasNumericCopy: boolean;
  diagnostic: GroupedValuePickerDiagnostic | undefined;
  options: ObservationSlotsOptions;
};

function _getSlotBoxes(slot: TextSlot): Array<{
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}> {
  if (slot.policy === "single-line") {
    const paint = getStockTextPaint(slot);
    return paint ? [paint] : [];
  }
  return getStockSlotLineBounds(slot);
}

function _applyMidMotionCopyClearance({
  slot,
  bounds,
  ownerIndex,
  excludeOwner,
  waypoints,
  theme,
}: Readonly<CrossTileCopyOptions>): StockTextRectangle {
  const candidateWaypoints = excludeOwner
    ? waypoints.filter((item) => {
        return item.index !== ownerIndex;
      })
    : waypoints;
  const endFrame = getPickerDepartureEndFrame(theme);
  const slotBoxes = _getSlotBoxes(slot);
  if (
    candidateWaypoints.length === 0 ||
    endFrame < 71 ||
    slotBoxes.length === 0
  ) {
    return bounds;
  }
  const hasOverlap = getPickerFrameRange(71, endFrame).some((frame) => {
    return getPickerCopyBoxesAtFrame(candidateWaypoints, frame, theme).some(
      (copyBox) => {
        return slotBoxes.some((box) => {
          return (
            box.xMax > copyBox.left &&
            box.xMin < copyBox.right &&
            box.yMax > copyBox.top &&
            box.yMin < copyBox.bottom
          );
        });
      },
    );
  });
  if (!hasOverlap) {
    return bounds;
  }
  const anchorY = Math.max(
    bounds.y,
    Math.min(bounds.y + bounds.height - 0.01, slotBoxes[0].yMin),
  );
  return { ...bounds, y: anchorY, height: 0.01 };
}

function _buildTileBounds(
  tile: Readonly<TileBox>,
  rightOverride?: number,
  bottomOverride?: number,
): StockTextRectangle {
  const right = Math.min(tile.right, rightOverride ?? tile.right);
  const bottom = Math.min(tile.bottom, bottomOverride ?? tile.bottom);
  return {
    x: tile.left,
    y: tile.top,
    width: Math.max(0.01, right - tile.left),
    height: Math.max(0.01, bottom - tile.top),
  };
}

function _buildIdentitySlots(
  context: Readonly<TileSlotContext>,
): SingleLineTextSlot[] {
  const { observation, index, tileX, tile, hasNullCopy, hasNumericCopy } =
    context;
  const { theme, waypoints } = context.options;
  const rightLimit = hasNullCopy ? tileX + 117 - BOX_HALF_STROKE : tile.right;
  const bottomLimit = hasNumericCopy ? 210 - BOX_HALF_STROKE : tile.bottom;
  return getPickerIdentityLines(observation.id).map((line, lineIndex) => {
    const base = getLiteralDataTextSlot({
      theme,
      item: GROUPED_VALUE_PICKER_ITEM,
      slotId: `observations.${index}.id.${lineIndex}`,
      fieldPath: ["observations", index, "id"],
      text: line,
      x: tileX + 8,
      y: 180 + lineIndex * 16,
      width: TILE_WIDTH - 8,
    });
    const bounds = _applyMidMotionCopyClearance({
      slot: base,
      bounds: _buildTileBounds(tile, rightLimit, bottomLimit),
      ownerIndex: index,
      excludeOwner: false,
      waypoints,
      theme,
    });
    return { ...base, availableBounds: bounds, ...context.diagnostic };
  });
}

function _buildMissingMarkSlot(
  context: Readonly<TileSlotContext>,
): WrappedTextSlot[] {
  const { observation, index, tileX, tile, diagnostic, options } = context;
  if (observation.value !== null) {
    return [];
  }
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      options.theme,
      GROUPED_VALUE_PICKER_ITEM,
      ["observations", index, "value"],
      "∅",
      tileX + 120,
      180,
      16,
      12,
      1,
    ),
    slotId: `observations.${index}.missingMark`,
  };
  return [
    {
      ...base,
      availableBounds: _applyMidMotionCopyClearance({
        slot: base,
        bounds: _buildTileBounds(tile),
        ownerIndex: index,
        excludeOwner: true,
        waypoints: options.waypoints,
        theme: options.theme,
      }),
      ...diagnostic,
    },
  ];
}

function _buildValueSlot(context: Readonly<TileSlotContext>): WrappedTextSlot {
  const { observation, index, tileX, tile, hasNullCopy, diagnostic, options } =
    context;
  const isNull = observation.value === null;
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      options.theme,
      GROUPED_VALUE_PICKER_ITEM,
      isNull ? ["labels", "missing"] : ["observations", index, "value"],
      isNull ? options.input.labels.missing : String(observation.value),
      tileX + 8,
      224,
      128,
      12,
      5,
    ),
    slotId: `observations.${index}.value`,
  };
  const valueRight = hasNullCopy ? tileX + 117 - BOX_HALF_STROKE : tile.right;
  return {
    ...base,
    availableBounds: _applyMidMotionCopyClearance({
      slot: base,
      bounds: _buildTileBounds(tile, valueRight),
      ownerIndex: index,
      excludeOwner: !hasNullCopy,
      waypoints: options.waypoints,
      theme: options.theme,
    }),
    ...diagnostic,
  };
}

function _buildObservationTileSlots(
  observation: Input["observations"][number],
  index: number,
  options: Readonly<ObservationSlotsOptions>,
): TextSlot[] {
  const { input, theme, waypoints } = options;
  const tileX = 48 + index * TILE_WIDTH;
  const halfStroke = getPickerTileHalfStroke(input, index, theme);
  const tile: TileBox = {
    left: tileX + halfStroke,
    right: tileX + TILE_WIDTH - halfStroke,
    top: TILE_Y + halfStroke,
    bottom: TILE_Y + TILE_HEIGHT - halfStroke,
  };
  const hasCopy = waypoints.some((item) => {
    return item.index === index;
  });
  const context: TileSlotContext = {
    observation,
    index,
    tileX,
    tile,
    hasNullCopy: hasCopy && observation.value === null,
    hasNumericCopy: hasCopy && observation.value !== null,
    diagnostic: getPickerSlotDiagnostic({
      theme,
      boxNeighbor: createPickerNeighbor(
        `observations.${index}.tile`,
        "sketch.box",
      ),
      includeTravel: waypoints.length > 0,
    }),
    options,
  };
  return [
    ..._buildIdentitySlots(context),
    ..._buildMissingMarkSlot(context),
    _buildValueSlot(context),
  ];
}

/**
 * Declares `observations.<i>.{id.<l>,missingMark,value}` slots for
 * `getGroupedValuePickerTextSlots`.
 */
export function getPickerObservationSlots(
  options: Readonly<ObservationSlotsOptions>,
): TextSlot[] {
  return options.input.observations.flatMap((observation, index) => {
    return _buildObservationTileSlots(observation, index, options);
  });
}
