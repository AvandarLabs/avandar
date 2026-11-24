import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  createSchemaEvolutionNeighbor,
  getSchemaEvolutionSlotDiagnostic,
  HEADER_HEIGHT,
  HEADER_Y,
  SCHEMA_EVOLUTION_ITEM,
  TABLE_ADDED_WIDTH,
  TABLE_INITIAL_X,
  TABLE_ORIGINAL_WIDTH,
  TABLE_SETTLED_X,
} from "../SchemaEvolutionTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SchemaColumnEvolution.schema";

type HeaderSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _getExistingHeaderBounds(
  slot: WrappedTextSlot,
  theme: ResolvedVideoTheme,
) {
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: TABLE_ORIGINAL_WIDTH,
    height: HEADER_HEIGHT,
    radius: theme.semantic.corner.cell * theme.semantic.corner.scale,
    stroke: BOX_HALF_STROKE,
    top: HEADER_Y,
  });
  const left = Math.max(
    TABLE_SETTLED_X + BOX_HALF_STROKE,
    TABLE_SETTLED_X + inset,
  );
  const right = Math.min(
    TABLE_SETTLED_X + TABLE_ORIGINAL_WIDTH - BOX_HALF_STROKE,
    TABLE_SETTLED_X + TABLE_ORIGINAL_WIDTH - inset,
  );
  return {
    x: left,
    y: HEADER_Y + BOX_HALF_STROKE,
    width: Math.max(0.01, right - left),
    height: HEADER_HEIGHT - BOX_HALF_STROKE * 2,
  };
}

function _buildExistingHeaderSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SCHEMA_EVOLUTION_ITEM,
      ["fields", "existingLabel"],
      input.fields.existingLabel,
      TABLE_SETTLED_X + 310,
      162,
      195,
      12,
      3,
    ),
    ...getSchemaEvolutionSlotDiagnostic({
      theme,
      neighbor: createSchemaEvolutionNeighbor(
        "header.originalFrame",
        "sketch.box",
      ),
      includeBox: true,
      includeTravel: true,
    }),
  };
  return {
    ...base,
    availableBounds: _getExistingHeaderBounds(base, theme),
  };
}

function _buildAddedHeaderSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const openingShiftX = TABLE_INITIAL_X - TABLE_SETTLED_X;
  const left = TABLE_SETTLED_X + TABLE_ORIGINAL_WIDTH + BOX_HALF_STROKE;
  const right = Math.min(
    TABLE_SETTLED_X +
      TABLE_ORIGINAL_WIDTH +
      TABLE_ADDED_WIDTH -
      BOX_HALF_STROKE,
    STOCK_TEXT_CANVAS.width - openingShiftX,
  );
  return {
    ...getStockLabelSlot(
      theme,
      SCHEMA_EVOLUTION_ITEM,
      ["fields", "addedLabel"],
      input.fields.addedLabel,
      TABLE_SETTLED_X + 535,
      162,
      230,
      12,
      3,
    ),
    availableBounds: {
      x: left,
      y: HEADER_Y + BOX_HALF_STROKE,
      width: Math.max(0.01, right - left),
      height: HEADER_HEIGHT - BOX_HALF_STROKE * 2,
    },
    ...getSchemaEvolutionSlotDiagnostic({
      theme,
      neighbor: createSchemaEvolutionNeighbor(
        "header.addedFrame",
        "sketch.box",
      ),
      includeBox: true,
      includeTravel: true,
    }),
  };
}

/**
 * Declares `fields.existingLabel` and `fields.addedLabel` with rounded-header
 * corner insets and opening-frame canvas bounds for
 * `getSchemaEvolutionTextSlots`.
 */
export function getSchemaEvolutionHeaderSlots({
  input,
  theme,
}: Readonly<HeaderSlotsOptions>): WrappedTextSlot[] {
  return [
    _buildExistingHeaderSlot(input, theme),
    _buildAddedHeaderSlot(input, theme),
  ];
}
