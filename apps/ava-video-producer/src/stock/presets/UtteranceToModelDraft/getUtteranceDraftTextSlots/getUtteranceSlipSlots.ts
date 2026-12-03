import { propEq } from "@avandar/utils";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  createUtteranceNeighbor,
  getUtteranceDraftItemDescriptors,
  getUtteranceSlotDiagnostic,
  getUtteranceSocketBounds,
  SOCKET_HALF_STROKE,
  SOCKET_HEIGHT,
  SOCKET_LABEL_Y,
  SOCKET_ROLE_Y,
  SOCKET_TEXT_WIDTH,
  SOCKET_TEXT_X,
  SOCKET_WIDTH,
  UTTERANCE_DRAFT_ITEM,
  type UtteranceDraftItemDescriptor,
} from "../UtteranceDraftTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { PlacedPhrasePart } from "../getPhrasePositionsFromSentenceParts";
import type { Input } from "../UtteranceToModelDraft.schema";

type SlipSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
  parts: readonly PlacedPhrasePart[];
};

function _getRoundedSocketBounds(
  slot: WrappedTextSlot,
  theme: ResolvedVideoTheme,
): StockTextRectangle {
  const box = getUtteranceSocketBounds();
  const radius = theme.semantic.corner.cell * theme.semantic.corner.scale;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: SOCKET_WIDTH,
    height: SOCKET_HEIGHT,
    radius,
    stroke: SOCKET_HALF_STROKE,
    top: 0,
  });
  const x = Math.max(box.x, inset);
  const right = Math.min(box.x + box.width, SOCKET_WIDTH - inset);
  return {
    x,
    y: box.y,
    width: Math.max(0.01, right - x),
    height: box.height,
  };
}

function _getCopyTravelBounds(
  sourceX: number,
  sourceY: number,
  destX: number,
  destY: number,
): StockTextRectangle {
  const left = Math.max(-sourceX, -destX);
  const top = Math.max(-sourceY, -destY);
  const right = Math.min(
    STOCK_TEXT_CANVAS.width - sourceX,
    STOCK_TEXT_CANVAS.width - destX,
  );
  const bottom = Math.min(
    STOCK_TEXT_CANVAS.height - sourceY,
    STOCK_TEXT_CANVAS.height - destY,
  );
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _buildCopySlot(
  descriptor: Readonly<UtteranceDraftItemDescriptor>,
  theme: ResolvedVideoTheme,
  parts: readonly PlacedPhrasePart[],
): WrappedTextSlot {
  const partIndex = parts.findIndex(propEq("id", descriptor.partId));
  const sourcePart = parts[partIndex] ?? parts[0];
  const diagnostic = getUtteranceSlotDiagnostic({
    theme,
    neighbor: createUtteranceNeighbor(
      `${descriptor.slotPrefix}.copy`,
      "motion.reveal",
    ),
    includeReveal: true,
    includeTempo: true,
  });
  return {
    ...getStockLabelSlot(
      theme,
      UTTERANCE_DRAFT_ITEM,
      ["sentenceParts", Math.max(0, partIndex), "text"],
      sourcePart.text,
      0,
      0,
      SOCKET_TEXT_WIDTH,
      12,
      3,
    ),
    slotId: `${descriptor.slotPrefix}.copy`,
    availableBounds: _getCopyTravelBounds(
      sourcePart.x,
      sourcePart.y,
      descriptor.x + SOCKET_TEXT_X,
      descriptor.y + SOCKET_LABEL_Y,
    ),
    ...diagnostic,
  };
}

function _buildRoundedSocketSlot(
  theme: ResolvedVideoTheme,
  options: Readonly<{
    fieldPath: ReadonlyArray<string | number>;
    text: string;
    slotId: string;
    y: number;
    fontSize: 12 | 14;
    maxLines: number;
    diagnostic: ReturnType<typeof getUtteranceSlotDiagnostic>;
  }>,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      UTTERANCE_DRAFT_ITEM,
      options.fieldPath,
      options.text,
      SOCKET_TEXT_X,
      options.y,
      SOCKET_TEXT_WIDTH,
      options.fontSize,
      options.maxLines,
    ),
    slotId: options.slotId,
    ...options.diagnostic,
  };
  return {
    ...base,
    availableBounds: _getRoundedSocketBounds(base, theme),
  };
}

function _buildSocketSlots(
  descriptor: Readonly<UtteranceDraftItemDescriptor>,
  theme: ResolvedVideoTheme,
): readonly TextSlot[] {
  const diagnostic = getUtteranceSlotDiagnostic({
    theme,
    neighbor: createUtteranceNeighbor(
      `${descriptor.slotPrefix}.socket`,
      "sketch.box",
    ),
    includeBox: true,
    includeShape: true,
    includeReveal: true,
    includeTempo: true,
  });
  const roleSlot = _buildRoundedSocketSlot(theme, {
    fieldPath: descriptor.roleFieldPath,
    text: descriptor.role,
    slotId: `${descriptor.slotPrefix}.role`,
    y: SOCKET_ROLE_Y,
    fontSize: 12,
    maxLines: 2,
    diagnostic,
  });
  const labelSlot = _buildRoundedSocketSlot(theme, {
    fieldPath: descriptor.labelFieldPath,
    text: descriptor.label,
    slotId: `${descriptor.slotPrefix}.label`,
    y: SOCKET_LABEL_Y,
    fontSize: 14,
    maxLines: 3,
    diagnostic,
  });
  return withStockTextClearance(
    [roleSlot, labelSlot],
    [
      { slotId: roleSlot.slotId, below: [labelSlot.slotId] },
      { slotId: labelSlot.slotId, above: [roleSlot.slotId] },
    ],
  );
}

/**
 * Declares phrase-copy, socket-role, and socket-label slots for every entity,
 * relationship, and optional attribute in `getUtteranceDraftTextSlots`.
 */
export function getUtteranceSlipSlots({
  input,
  theme,
  parts,
}: Readonly<SlipSlotsOptions>): TextSlot[] {
  return getUtteranceDraftItemDescriptors(input).flatMap((descriptor) => {
    return [
      _buildCopySlot(descriptor, theme, parts),
      ..._buildSocketSlots(descriptor, theme),
    ];
  });
}
