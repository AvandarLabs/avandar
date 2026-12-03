import { propEq } from "@avandar/utils";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  CANDIDATE_CORNER,
  CANDIDATE_HEIGHT,
  CANDIDATE_LEFT_X,
  CANDIDATE_OFFSET_Y,
  CANDIDATE_RIGHT_X,
  CANDIDATE_WIDTH,
  CHOICE_MARK_OFFSET_Y,
  createConflictNeighbor,
  FIELD_CONFLICT_ITEM,
  FIELD_Y_BASE,
  FIELD_Y_STEP,
  getConflictEmphasisHalf,
  getConflictSlotDiagnostic,
  type FieldConflictDiagnostic,
} from "../FieldConflictTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../FieldConflictChoice.schema";

type CandidateBoundsOptions = {
  slot: TextSlot;
  cardX: number;
  cardTop: number;
  isChosen: boolean;
  decisionStyle: Input["decisionStyle"];
  theme: ResolvedVideoTheme;
};

type CandidateContext = {
  input: Input;
  field: Input["fields"][number];
  fieldIndex: number;
  source: Input["sources"][number];
  sourceIndex: number;
  theme: ResolvedVideoTheme;
};

function _getCandidateCardBounds({
  slot,
  cardX,
  cardTop,
  isChosen,
  decisionStyle,
  theme,
}: Readonly<CandidateBoundsOptions>): StockTextRectangle {
  const radius = CANDIDATE_CORNER * theme.semantic.corner.scale;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: CANDIDATE_WIDTH,
    height: CANDIDATE_HEIGHT,
    radius,
    stroke: BOX_HALF_STROKE,
    top: cardTop,
  });
  const left = cardX + BOX_HALF_STROKE + inset;
  const right = cardX + CANDIDATE_WIDTH - BOX_HALF_STROKE - inset;
  const railBottom =
    isChosen && decisionStyle === "sliding-rail"
      ? cardTop - CHOICE_MARK_OFFSET_Y + getConflictEmphasisHalf(theme)
      : cardTop + BOX_HALF_STROKE;
  const top = Math.max(cardTop + BOX_HALF_STROKE, railBottom);
  const bottom = cardTop + CANDIDATE_HEIGHT - BOX_HALF_STROKE;
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _buildCandidateDiagnostic(
  fieldIndex: number,
  sourceIndex: number,
  isResolved: boolean,
  isChosen: boolean,
  theme: ResolvedVideoTheme,
): FieldConflictDiagnostic | undefined {
  return getConflictSlotDiagnostic({
    theme,
    boxNeighbor: createConflictNeighbor(
      `fields.${fieldIndex}.candidates.${sourceIndex}.surface`,
      "sketch.box",
    ),
    shapeNeighbor: isChosen
      ? createConflictNeighbor(
          `fields.${fieldIndex}.choiceMark`,
          "sketch.shape",
        )
      : !isResolved
        ? createConflictNeighbor(
            `fields.${fieldIndex}.reviewBracket`,
            "sketch.shape",
          )
        : undefined,
    includeTravel: isResolved,
    includeReveal: true,
  });
}

function _buildCandidateHeadingSlot(
  context: Readonly<CandidateContext>,
  cardX: number,
  cardTop: number,
  isChosen: boolean,
): WrappedTextSlot {
  const key = isChosen ? "result" : "alternatives";
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      context.theme,
      FIELD_CONFLICT_ITEM,
      ["labels", key],
      context.input.labels[key],
      cardX + 12,
      cardTop + 14,
      392,
      12,
      1,
    ),
    slotId: `fields.${context.fieldIndex}.candidates.${context.sourceIndex}.heading`,
  };
  return {
    ...base,
    availableBounds: _getCandidateCardBounds({
      slot: base,
      cardX,
      cardTop,
      isChosen,
      decisionStyle: context.input.decisionStyle,
      theme: context.theme,
    }),
  };
}

function _buildCandidateSourceSlot(
  context: Readonly<CandidateContext>,
  cardX: number,
  cardTop: number,
  isChosen: boolean,
): WrappedTextSlot {
  const { input, fieldIndex, source, sourceIndex, theme } = context;
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      FIELD_CONFLICT_ITEM,
      ["sources", sourceIndex, "label"],
      source.label,
      cardX + 12,
      cardTop + 31,
      392,
      12,
      1,
    ),
    slotId: `fields.${fieldIndex}.candidates.${sourceIndex}.sourceLabel`,
  };
  return {
    ...base,
    availableBounds: _getCandidateCardBounds({
      slot: base,
      cardX,
      cardTop,
      isChosen,
      decisionStyle: input.decisionStyle,
      theme,
    }),
  };
}

function _buildCandidateValueSlot(
  context: Readonly<CandidateContext>,
  cardX: number,
  cardTop: number,
  isChosen: boolean,
): SingleLineTextSlot {
  const { input, field, fieldIndex, source, sourceIndex, theme } = context;
  const candidateIndex = field.candidates.findIndex(
    propEq("sourceId", source.id),
  );
  const candidate = field.candidates[candidateIndex];
  if (!candidate) {
    throw new Error("A validated field must contain every source.");
  }
  const base = getLiteralDataTextSlot({
    theme,
    item: FIELD_CONFLICT_ITEM,
    slotId: `fields.${fieldIndex}.candidates.${sourceIndex}.value`,
    fieldPath: ["fields", fieldIndex, "candidates", candidateIndex, "value"],
    text: candidate.value,
    x: cardX + 12,
    y: cardTop + 54,
    width: CANDIDATE_WIDTH - 12,
  });
  return {
    ...base,
    availableBounds: _getCandidateCardBounds({
      slot: base,
      cardX,
      cardTop,
      isChosen,
      decisionStyle: input.decisionStyle,
      theme,
    }),
  };
}

function _buildOneCandidateSlots(
  context: Readonly<CandidateContext>,
  cardTop: number,
  isResolved: boolean,
): TextSlot[] {
  const { field, fieldIndex, source, sourceIndex, theme } = context;
  const isChosen = field.chosenSourceId === source.id;
  const cardX = isResolved
    ? isChosen
      ? CANDIDATE_LEFT_X
      : CANDIDATE_RIGHT_X
    : CANDIDATE_LEFT_X + sourceIndex * 456;
  const diagnostic = _buildCandidateDiagnostic(
    fieldIndex,
    sourceIndex,
    isResolved,
    isChosen,
    theme,
  );
  const heading = isResolved
    ? [_buildCandidateHeadingSlot(context, cardX, cardTop, isChosen)]
    : [];
  const sourceSlot = _buildCandidateSourceSlot(
    context,
    cardX,
    cardTop,
    isChosen,
  );
  const valueSlot = _buildCandidateValueSlot(context, cardX, cardTop, isChosen);
  return [...heading, sourceSlot, valueSlot].map((slot) => {
    return { ...slot, ...diagnostic };
  });
}

/**
 * Declares candidate heading, source label, and literal value slots for one
 * field in `getFieldConflictTextSlots`.
 */
export function getFieldConflictCandidateSlots(
  input: Readonly<Input>,
  field: Input["fields"][number],
  fieldIndex: number,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  const cardTop = FIELD_Y_BASE + fieldIndex * FIELD_Y_STEP + CANDIDATE_OFFSET_Y;
  const isResolved = field.chosenSourceId !== null;
  return input.sources.flatMap((source, sourceIndex) => {
    return _buildOneCandidateSlots(
      { input, field, fieldIndex, source, sourceIndex, theme },
      cardTop,
      isResolved,
    );
  });
}
