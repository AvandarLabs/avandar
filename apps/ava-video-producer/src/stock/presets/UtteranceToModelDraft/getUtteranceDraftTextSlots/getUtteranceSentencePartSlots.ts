import { prop } from "@avandar/utils";
import { getTextBoundsFromRun } from "../../../../textMetrics/getTextBoundsFromRun";
import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import {
  createUtteranceNeighbor,
  DRAFT_CAPTION_BACKING_TOP_Y,
  getUtteranceDefaultStrokeHalf,
  getUtteranceSlotDiagnostic,
  SENTENCE_BACKING_TOP_Y,
  SENTENCE_FONT_SIZE,
  SENTENCE_MAX_X,
  SENTENCE_UNDERLINE_OFFSET_Y,
  UTTERANCE_DRAFT_ITEM,
} from "../UtteranceDraftTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { PlacedPhrasePart } from "../getPhrasePositionsFromSentenceParts";
import type { Input } from "../UtteranceToModelDraft.schema";

type PartSlotOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
  parts: readonly PlacedPhrasePart[];
};

const PART_BACKING_BOUNDS = {
  x: 44,
  y: SENTENCE_BACKING_TOP_Y,
  width: 896,
  height: DRAFT_CAPTION_BACKING_TOP_Y - SENTENCE_BACKING_TOP_Y,
} as const;

function _getMappedPartIds(input: Readonly<Input>): Set<string> {
  return new Set(
    [
      ...input.draft.entities,
      ...input.draft.relationships,
      ...input.draft.attributes,
    ].map(prop("partId")),
  );
}

function _getPartInkBottom(slot: SingleLineTextSlot): number | undefined {
  const measured = getStockTextLayoutFromSlot({
    ...slot,
    availableBounds: undefined,
    unsupportedGeometry: undefined,
    unsupportedNeighbors: undefined,
  });
  if (!measured.ok || measured.value.profile === "classic") {
    return undefined;
  }
  const line = measured.value.layout.lines[0];
  if (!line || line.run.graphemes.length === 0) {
    return undefined;
  }
  const bounds = getTextBoundsFromRun({
    run: line.run,
    anchor: "start",
    baseline: slot.y,
  });
  return bounds.yMax + (slot.role.strokeWidth ?? 0) / 2;
}

function _applyPartUnderlineBounds(
  slot: SingleLineTextSlot,
  isMapped: boolean,
  strokeHalf: number,
): SingleLineTextSlot {
  if (!isMapped || !slot.availableBounds) {
    return slot;
  }
  const inkBottom = _getPartInkBottom(slot);
  const underlineTop = slot.y + SENTENCE_UNDERLINE_OFFSET_Y - strokeHalf;
  if (inkBottom === undefined || inkBottom <= underlineTop) {
    return slot;
  }
  const clampedBottom = Math.min(
    slot.availableBounds.y + slot.availableBounds.height,
    underlineTop,
  );
  return {
    ...slot,
    availableBounds: {
      ...slot.availableBounds,
      height: Math.max(0.01, clampedBottom - slot.availableBounds.y),
    },
  };
}

function _buildPartSlot(
  part: Readonly<PlacedPhrasePart>,
  index: number,
  isMapped: boolean,
  theme: ResolvedVideoTheme,
  strokeHalf: number,
): SingleLineTextSlot {
  const dataRole = theme.semantic.text.graphic.data;
  const diagnostic = isMapped
    ? getUtteranceSlotDiagnostic({
        theme,
        neighbor: createUtteranceNeighbor(
          `sentenceParts.${index}.underline`,
          "sketch.shape",
        ),
        includeShape: true,
        includeReveal: true,
      })
    : undefined;
  const slot: SingleLineTextSlot = {
    item: UTTERANCE_DRAFT_ITEM,
    slotId: `sentenceParts.${index}`,
    fieldPath: ["sentenceParts", index, "text"],
    tokenPath: "text.graphic.data",
    policy: "single-line",
    text: part.suppressCapitalize
      ? (part.effectiveText ?? part.text)
      : part.text,
    role: part.suppressCapitalize
      ? { ...dataRole, textTransform: undefined }
      : dataRole,
    fontSize: SENTENCE_FONT_SIZE,
    x: part.x,
    y: part.y,
    width: Math.max(0.01, SENTENCE_MAX_X - part.x),
    classicValidation: { policy: "unbounded", allowParagraphs: true },
    availableBounds: PART_BACKING_BOUNDS,
    ...diagnostic,
  };
  return _applyPartUnderlineBounds(slot, isMapped, strokeHalf);
}

/**
 * Declares one `SingleLineTextSlot` per source sentence fragment with
 * unbounded Classic validation and strict generic underline/backing bounds.
 */
export function getUtteranceSentencePartSlots({
  input,
  theme,
  parts,
}: Readonly<PartSlotOptions>): SingleLineTextSlot[] {
  const mapped = _getMappedPartIds(input);
  const strokeHalf = getUtteranceDefaultStrokeHalf(theme);
  return parts.map((part, index) => {
    return _buildPartSlot(part, index, mapped.has(part.id), theme, strokeHalf);
  });
}
