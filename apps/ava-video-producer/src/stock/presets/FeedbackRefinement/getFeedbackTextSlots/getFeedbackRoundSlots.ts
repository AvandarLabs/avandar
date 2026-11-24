import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { FeedbackTextGeometry as geometry } from "../FeedbackTextGeometry";
import {
  getFeedbackLabelSlot,
  getFeedbackMotionGeometry,
  getFeedbackRoughGeometry,
  type FeedbackMetrics,
  type FeedbackSlotContext,
} from "./getFeedbackSlotHelpers";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../FeedbackRefinement.schema";

function _getRoundLabelSlot(
  context: Readonly<FeedbackSlotContext>,
  index: number,
  label: string,
): WrappedTextSlot {
  const left = -geometry.draftBox.minX;
  const right = geometry.canvas.width - geometry.draftBox.maxX;
  const top = geometry.bracket.legBottomY;
  const bottom = geometry.draftBox.y - geometry.halfStroke;
  const draftBoxNeighbor = {
    item: "feedback-refinement",
    slotId: `rounds.${index}.draftBox`,
    fieldPath: ["rounds", index],
    tokenPath: "sketch.box",
  };
  return {
    ...getFeedbackLabelSlot(
      context,
      ["rounds", index, "label"],
      label,
      geometry.roundLabel,
    ),
    anchor: "middle",
    availableBounds: {
      x: left,
      y: top,
      width: right - left,
      height: bottom - top,
    },
    ...getFeedbackRoughGeometry(context, {
      box: draftBoxNeighbor,
      shape: {
        item: "feedback-refinement",
        slotId: "roleLabels.bracket",
        fieldPath: ["roleLabels"],
        tokenPath: "sketch.shape",
      },
    }),
    ...getFeedbackMotionGeometry(context, ["travel"], draftBoxNeighbor),
  };
}

function _getDraftTextBounds(
  slot: WrappedTextSlot,
  draftCorner: number,
): NonNullable<WrappedTextSlot["availableBounds"]> {
  const { draftBox, halfStroke } = geometry;
  const inset =
    halfStroke +
    getRoundedRectInsetFromTextSlot({
      slot,
      width: draftBox.width,
      height: draftBox.height,
      radius: draftCorner,
      stroke: halfStroke,
      top: draftBox.y,
    });
  const left = Math.max(draftBox.clipX, inset);
  const right = Math.min(
    draftBox.clipX + draftBox.clipWidth,
    draftBox.width - inset,
  );
  const top = Math.max(draftBox.clipY, draftBox.y + halfStroke);
  const bottom = Math.min(
    draftBox.clipY + draftBox.clipHeight,
    draftBox.y + draftBox.height - halfStroke,
  );
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function _getDraftTextSlot(
  context: Readonly<FeedbackSlotContext>,
  index: number,
  key: "draft" | "revised",
  text: string,
  draftCorner: number,
): WrappedTextSlot {
  const slot = getFeedbackLabelSlot(
    context,
    ["rounds", index, key],
    text,
    geometry.draftText,
  );
  const draftBoxNeighbor = {
    item: "feedback-refinement",
    slotId: `rounds.${index}.draftBox`,
    fieldPath: ["rounds", index],
    tokenPath: "sketch.box",
  };
  return {
    ...slot,
    availableBounds: _getDraftTextBounds(slot, draftCorner),
    ...getFeedbackRoughGeometry(context, { box: draftBoxNeighbor }),
    ...getFeedbackMotionGeometry(context, ["travel"], draftBoxNeighbor),
  };
}

/**
 * Declares optional round-label, draft, and revised slots for one review round
 * in draft-local x coordinates for `getFeedbackTextSlots`.
 */
export function getFeedbackRoundDraftSlots(
  context: Readonly<FeedbackSlotContext>,
  round: Input["rounds"][number],
  index: number,
  metrics: FeedbackMetrics,
): WrappedTextSlot[] {
  return [
    ...(context.input.showRoundLabels
      ? [_getRoundLabelSlot(context, index, round.label)]
      : []),
    _getDraftTextSlot(
      context,
      index,
      "draft",
      round.draft,
      metrics.draftCorner,
    ),
    _getDraftTextSlot(
      context,
      index,
      "revised",
      round.revised,
      metrics.draftCorner,
    ),
  ];
}

/**
 * Declares one feedback note slot inside its tightest attached 320 by 78 box
 * for `getFeedbackTextSlots`.
 */
export function getFeedbackNoteSlot(
  context: Readonly<FeedbackSlotContext>,
  index: number,
  text: string,
  noteCorner: number,
): WrappedTextSlot {
  const slot = getFeedbackLabelSlot(
    context,
    ["rounds", index, "feedback"],
    text,
    geometry.noteText,
  );
  const inset =
    geometry.halfStroke +
    getRoundedRectInsetFromTextSlot({
      slot,
      width: geometry.noteBox.minWidth,
      height: geometry.noteBox.height,
      radius: noteCorner,
      stroke: geometry.halfStroke,
    });
  const noteNeighbor = {
    item: "feedback-refinement",
    slotId: `rounds.${index}.note`,
    fieldPath: ["rounds", index],
    tokenPath: "sketch.box",
  };
  return {
    ...slot,
    availableBounds: {
      x: inset,
      y: geometry.halfStroke,
      width: geometry.noteBox.minWidth - 2 * inset,
      height: geometry.noteBox.height - 2 * geometry.halfStroke,
    },
    ...getFeedbackRoughGeometry(context, { box: noteNeighbor }),
    ...getFeedbackMotionGeometry(context, ["travel", "entrance"], noteNeighbor),
  };
}
