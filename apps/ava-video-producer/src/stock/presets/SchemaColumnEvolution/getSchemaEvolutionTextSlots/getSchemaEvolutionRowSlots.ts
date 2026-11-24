import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  createSchemaEvolutionNeighbor,
  getSchemaEvolutionEmphasisStrokeHalf,
  getSchemaEvolutionLaterRowY,
  getSchemaEvolutionSlotDiagnostic,
  LATER_NOTCH_OFFSET_X,
  ROW_HEIGHT,
  ROW_PITCH,
  ROW_START_Y,
  SCHEMA_EVOLUTION_ITEM,
  TABLE_EXPANDED_WIDTH,
  TABLE_ORIGINAL_WIDTH,
  TABLE_SETTLED_X,
  type SchemaEvolutionDiagnostic,
} from "../SchemaEvolutionTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SchemaColumnEvolution.schema";

type RowSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

type RowDescriptor = {
  slotPrefix: string;
  fieldPrefix: ReadonlyArray<string | number>;
  record: Input["earlierRecords"][number];
  addedValue: string;
  addedFieldPath: ReadonlyArray<string | number>;
  rowY: number;
  isLater: boolean;
};

type RowDiagnostics = {
  left: SchemaEvolutionDiagnostic | undefined;
  recorded: SchemaEvolutionDiagnostic | undefined;
  added: SchemaEvolutionDiagnostic | undefined;
};

function _getRowBoxBounds({
  slot,
  rowY,
  boxWidth,
  theme,
  minLeftX,
}: Readonly<{
  slot: WrappedTextSlot;
  rowY: number;
  boxWidth: number;
  theme: ResolvedVideoTheme;
  minLeftX: number;
}>): StockTextRectangle {
  const radius = theme.semantic.corner.chip * theme.semantic.corner.scale;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: boxWidth,
    height: ROW_HEIGHT,
    radius,
    stroke: BOX_HALF_STROKE,
    top: rowY,
  });
  const left = Math.max(
    TABLE_SETTLED_X + BOX_HALF_STROKE,
    TABLE_SETTLED_X + inset,
    minLeftX,
  );
  const right = Math.min(
    TABLE_SETTLED_X + boxWidth - BOX_HALF_STROKE,
    TABLE_SETTLED_X + boxWidth - inset,
  );
  return {
    x: left,
    y: rowY + BOX_HALF_STROKE,
    width: Math.max(0.01, right - left),
    height: ROW_HEIGHT - BOX_HALF_STROKE * 2,
  };
}

function _createBoundedRowSlot(
  options: Readonly<{
    theme: ResolvedVideoTheme;
    fieldPath: ReadonlyArray<string | number>;
    slotId: string;
    text: string;
    x: number;
    y: number;
    width: number;
    maxLines: number;
    diagnostic: SchemaEvolutionDiagnostic | undefined;
    rowY: number;
    boxWidth: number;
    minLeftX: number;
  }>,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      options.theme,
      SCHEMA_EVOLUTION_ITEM,
      options.fieldPath,
      options.text,
      options.x,
      options.y,
      options.width,
      12,
      options.maxLines,
    ),
    slotId: options.slotId,
    ...options.diagnostic,
  };
  return {
    ...base,
    availableBounds: _getRowBoxBounds({
      slot: base,
      rowY: options.rowY,
      boxWidth: options.boxWidth,
      theme: options.theme,
      minLeftX: options.minLeftX,
    }),
  };
}

function _getRowDiagnostics(
  descriptor: Readonly<RowDescriptor>,
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): RowDiagnostics {
  const frameNeighbor = createSchemaEvolutionNeighbor(
    `${descriptor.slotPrefix}.frame`,
    "sketch.box",
  );
  const includeLaterTempo = descriptor.isLater && input.showVersionLabels;
  return {
    left: getSchemaEvolutionSlotDiagnostic({
      theme,
      neighbor: descriptor.isLater
        ? createSchemaEvolutionNeighbor(
            `${descriptor.slotPrefix}.notch`,
            "sketch.shape",
          )
        : frameNeighbor,
      includeBox: true,
      includeShape: descriptor.isLater,
      includeTravel: true,
      includeReveal: descriptor.isLater,
      includeLaterTempo,
    }),
    recorded: getSchemaEvolutionSlotDiagnostic({
      theme,
      neighbor: frameNeighbor,
      includeBox: true,
      includeTravel: true,
      includeReveal: descriptor.isLater,
      includeLaterTempo,
    }),
    added: getSchemaEvolutionSlotDiagnostic({
      theme,
      neighbor: frameNeighbor,
      includeBox: true,
      includeTravel: true,
      includeReveal: true,
      includeExpansionTempo: !descriptor.isLater,
      includeLaterTempo,
    }),
  };
}

function _buildLeftRowSlots(
  descriptor: Readonly<RowDescriptor>,
  diagnostic: SchemaEvolutionDiagnostic | undefined,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const notchRightX = descriptor.isLater
    ? TABLE_SETTLED_X +
      LATER_NOTCH_OFFSET_X +
      getSchemaEvolutionEmphasisStrokeHalf(theme)
    : 0;
  return [
    _createBoundedRowSlot({
      theme,
      fieldPath: [...descriptor.fieldPrefix, "label"],
      slotId: `${descriptor.slotPrefix}.label`,
      text: descriptor.record.label,
      x: TABLE_SETTLED_X + 14,
      y: descriptor.rowY + 16,
      width: 294,
      maxLines: 2,
      diagnostic,
      rowY: descriptor.rowY,
      boxWidth: TABLE_ORIGINAL_WIDTH,
      minLeftX: notchRightX,
    }),
    _createBoundedRowSlot({
      theme,
      fieldPath: [...descriptor.fieldPrefix, "id"],
      slotId: `${descriptor.slotPrefix}.id`,
      text: descriptor.record.id,
      x: TABLE_SETTLED_X + 14,
      y: descriptor.rowY + 52,
      width: 280,
      maxLines: 1,
      diagnostic,
      rowY: descriptor.rowY,
      boxWidth: TABLE_ORIGINAL_WIDTH,
      minLeftX: notchRightX,
    }),
  ];
}

function _buildValueRowSlots(
  descriptor: Readonly<RowDescriptor>,
  diagnostics: Readonly<RowDiagnostics>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  return [
    _createBoundedRowSlot({
      theme,
      fieldPath: [...descriptor.fieldPrefix, "recordedValue"],
      slotId: `${descriptor.slotPrefix}.recordedValue`,
      text: descriptor.record.recordedValue,
      x: TABLE_SETTLED_X + 310,
      y: descriptor.rowY + 15,
      width: 195,
      maxLines: 3,
      diagnostic: diagnostics.recorded,
      rowY: descriptor.rowY,
      boxWidth: TABLE_ORIGINAL_WIDTH,
      minLeftX: 0,
    }),
    _createBoundedRowSlot({
      theme,
      fieldPath: descriptor.addedFieldPath,
      slotId: `${descriptor.slotPrefix}.addedValue`,
      text: descriptor.addedValue,
      x: TABLE_SETTLED_X + 535,
      y: descriptor.rowY + 15,
      width: 230,
      maxLines: 3,
      diagnostic: diagnostics.added,
      rowY: descriptor.rowY,
      boxWidth: TABLE_EXPANDED_WIDTH,
      minLeftX: 0,
    }),
  ];
}

function _buildRowSlots(
  descriptor: Readonly<RowDescriptor>,
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const diagnostics = _getRowDiagnostics(descriptor, input, theme);
  return [
    ..._buildLeftRowSlots(descriptor, diagnostics.left, theme),
    ..._buildValueRowSlots(descriptor, diagnostics, theme),
  ];
}

/**
 * Declares all earlier-record and later-record row text slots with rounded-box
 * insets and later-notch clearance for `getSchemaEvolutionTextSlots`.
 */
export function getSchemaEvolutionRowSlots({
  input,
  theme,
}: Readonly<RowSlotsOptions>): WrappedTextSlot[] {
  const earlierDescriptors: RowDescriptor[] = input.earlierRecords.map(
    (record, index) => {
      return {
        slotPrefix: `earlierRecords.${index}`,
        fieldPrefix: ["earlierRecords", index],
        record,
        addedValue: input.fields.missingLabel,
        addedFieldPath: ["fields", "missingLabel"],
        rowY: ROW_START_Y + index * ROW_PITCH,
        isLater: false,
      };
    },
  );
  const laterDescriptor: RowDescriptor = {
    slotPrefix: "laterRecord",
    fieldPrefix: ["laterRecord"],
    record: input.laterRecord,
    addedValue: input.laterRecord.addedValue ?? input.fields.missingLabel,
    addedFieldPath:
      input.laterRecord.addedValue === null
        ? ["fields", "missingLabel"]
        : ["laterRecord", "addedValue"],
    rowY: getSchemaEvolutionLaterRowY(input),
    isLater: true,
  };
  return [...earlierDescriptors, laterDescriptor].flatMap((descriptor) => {
    return _buildRowSlots(descriptor, input, theme);
  });
}
