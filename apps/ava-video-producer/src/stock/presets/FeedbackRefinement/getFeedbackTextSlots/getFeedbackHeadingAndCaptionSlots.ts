import {
  getStockTextPaint,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import { FeedbackTextGeometry as geometry } from "../FeedbackTextGeometry";
import {
  getFeedbackLabelSlot,
  getFeedbackRoughGeometry,
  type FeedbackSlotContext,
} from "./getFeedbackSlotHelpers";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";

function _getRoleLabelSlot(
  context: Readonly<FeedbackSlotContext>,
  roleKey: "author" | "reviewer",
  index: number,
  availableBounds: WrappedTextSlot["availableBounds"],
): WrappedTextSlot {
  return {
    ...getFeedbackLabelSlot(
      context,
      ["roleLabels", roleKey],
      context.input.roleLabels[roleKey],
      geometry.roleLabel(index),
    ),
    anchor: "middle",
    availableBounds,
    ...getFeedbackRoughGeometry(context, {
      shape: {
        item: "feedback-refinement",
        slotId: `roleLabels.${roleKey}.bracket`,
        fieldPath: ["roleLabels", roleKey],
        tokenPath: "sketch.shape",
      },
    }),
  };
}

function _getOverlappingTrailIndex(
  context: Readonly<FeedbackSlotContext>,
  slot: WrappedTextSlot,
): number {
  const paint = context.input.showReviewTrail
    ? getStockTextPaint(slot)
    : undefined;
  if (!paint) {
    return -1;
  }
  return context.input.rounds.findIndex((_, index) => {
    const left =
      geometry.noteBox.trailStartX +
      index * geometry.noteBox.trailStrideX -
      geometry.halfStroke;
    const right = left + geometry.noteBox.trailWidth + 2 * geometry.halfStroke;
    return paint.xMax > left && paint.xMin < right;
  });
}

/**
 * Declares the artifact heading and role bracket labels with mutual clearance
 * and bracket-top bounds for `getFeedbackTextSlots`.
 */
export function getFeedbackHeadingAndRoleSlots(
  context: Readonly<FeedbackSlotContext>,
): readonly TextSlot[] {
  const availableBounds = {
    x: 0,
    y: 0,
    width: geometry.canvas.width,
    height: geometry.bracket.topY - geometry.halfStroke,
  };
  const roles = (["author", "reviewer"] as const).map((roleKey, index) => {
    return _getRoleLabelSlot(context, roleKey, index, availableBounds);
  });
  const artifact = {
    ...getFeedbackLabelSlot(
      context,
      ["artifactLabel"],
      context.input.artifactLabel,
      geometry.artifact,
    ),
    availableBounds,
  };
  return withStockTextClearance(
    [artifact, ...roles],
    [
      {
        slotId: "artifactLabel",
        below: ["roleLabels.author", "roleLabels.reviewer"],
      },
      {
        slotId: "roleLabels.author",
        above: ["artifactLabel"],
        right: ["roleLabels.reviewer"],
      },
      {
        slotId: "roleLabels.reviewer",
        above: ["artifactLabel"],
        left: ["roleLabels.author"],
      },
    ],
  );
}

/**
 * Declares the closing artifact caption with guide-line clearance and settled
 * review-trail bounds for `getFeedbackTextSlots`.
 */
export function getFeedbackFinalLabelSlot(
  context: Readonly<FeedbackSlotContext>,
): WrappedTextSlot {
  const slot: WrappedTextSlot = {
    ...getFeedbackLabelSlot(
      context,
      ["finalLabel"],
      context.input.finalLabel,
      geometry.finalLabel,
    ),
    anchor: "middle",
  };
  const overlapIndex = _getOverlappingTrailIndex(context, slot);
  const top = geometry.guideY + geometry.halfStroke;
  const bottom =
    overlapIndex >= 0
      ? geometry.noteBox.trailY - geometry.halfStroke
      : geometry.canvas.height;
  return {
    ...slot,
    availableBounds: {
      x: 0,
      y: top,
      width: geometry.canvas.width,
      height: bottom - top,
    },
    ...getFeedbackRoughGeometry(context, {
      box:
        overlapIndex >= 0
          ? {
              item: "feedback-refinement",
              slotId: `rounds.${overlapIndex}.note`,
              fieldPath: ["rounds", overlapIndex],
              tokenPath: "sketch.box",
            }
          : undefined,
      shape: {
        item: "feedback-refinement",
        slotId: "guideLine",
        fieldPath: ["finalLabel"],
        tokenPath: "sketch.shape",
      },
    }),
  };
}
