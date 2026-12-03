import {
  getStockTextPaint,
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import {
  getDuplicateGroupSettledPose,
  getDuplicateGroupStartPose,
} from "../DuplicateReviewTextGeometry";
import {
  getDuplicateReviewGroupHeadingSlots,
  getDuplicateReviewTitleSlots,
} from "./getDuplicateReviewHeadingSlots";
import { getDuplicateReviewRecordSlots } from "./getDuplicateReviewRecordSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../DuplicateReviewStack.schema";

type DuplicateReviewSlotContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  canvas: Readonly<{ width: number; height: number }>;
};

function _clampRight(slot: TextSlot, limitX: number): TextSlot {
  if (!slot.availableBounds) {
    return slot;
  }
  const left = slot.availableBounds.x;
  const right = Math.min(left + slot.availableBounds.width, limitX);
  return {
    ...slot,
    availableBounds: {
      ...slot.availableBounds,
      width: Math.max(0.01, right - left),
    },
  };
}

function _clampLeft(slot: TextSlot, limitX: number): TextSlot {
  if (!slot.availableBounds) {
    return slot;
  }
  const right = slot.availableBounds.x + slot.availableBounds.width;
  const left = Math.max(slot.availableBounds.x, limitX);
  return {
    ...slot,
    availableBounds: {
      ...slot.availableBounds,
      x: left,
      width: Math.max(0.01, right - left),
    },
  };
}

function _applyPairwiseStartHeadingClearance(
  slots: readonly TextSlot[],
  input: Readonly<Input>,
): TextSlot[] {
  if (input.groups.length < 2) {
    return [...slots];
  }
  const byId = new Map(
    slots.map((slot) => {
      return [slot.slotId, slot];
    }),
  );
  const start0 = getDuplicateGroupStartPose(0);
  const start1 = getDuplicateGroupStartPose(1);
  const settled0 = getDuplicateGroupSettledPose(input, 0);
  const settled1 = getDuplicateGroupSettledPose(input, 1);
  (["label", "decision"] as const).forEach((suffix) => {
    const slot0 = byId.get(`groups.0.${suffix}`);
    const slot1 = byId.get(`groups.1.${suffix}`);
    if (!slot0 || !slot1) {
      return;
    }
    const paint0 = getStockTextPaint(slot0);
    const paint1 = getStockTextPaint(slot1);
    if (!paint0 || !paint1) {
      return;
    }
    const limit0 =
      settled0.x + (start1.x + (paint1.xMin - settled1.x) - start0.x);
    const limit1 =
      settled1.x + (start0.x + (paint0.xMax - settled0.x) - start1.x);
    byId.set(slot0.slotId, _clampRight(slot0, limit0));
    byId.set(slot1.slotId, _clampLeft(slot1, limit1));
  });
  return slots.map((slot) => {
    return byId.get(slot.slotId) ?? slot;
  });
}

function _buildRecordRelations(
  groupIndex: number,
  recordIndex: number,
  showRecordIds: boolean,
): StockTextNeighbors[] {
  const prefix = `groups.${groupIndex}.records.${recordIndex}`;
  const label = `${prefix}.label`;
  const value = `${prefix}.comparisonValue`;
  const id = `${prefix}.id`;
  if (!showRecordIds) {
    return [
      { slotId: label, below: [value] },
      { slotId: value, above: [label] },
    ];
  }
  return [
    { slotId: label, below: [value, id] },
    { slotId: value, above: [label], below: [id] },
    { slotId: id, above: [value, label] },
  ];
}

function _buildGroupRelations(
  input: Readonly<Input>,
  group: Input["groups"][number],
  groupIndex: number,
): StockTextNeighbors[] {
  const isPair = input.finalView === "comparison-pair";
  const isResolved = group.retainedId !== null;
  const headingRelations: StockTextNeighbors[] =
    !isPair || !isResolved
      ? [
          {
            slotId: `groups.${groupIndex}.label`,
            below: [`groups.${groupIndex}.decision`],
          },
          {
            slotId: `groups.${groupIndex}.decision`,
            above: [`groups.${groupIndex}.label`],
          },
        ]
      : [];
  const recordRelations = group.records.flatMap((_, recordIndex) => {
    return _buildRecordRelations(groupIndex, recordIndex, input.showRecordIds);
  });
  const roleIds =
    isPair && isResolved
      ? group.records.map((_, recordIndex) => {
          return `groups.${groupIndex}.records.${recordIndex}.role`;
        })
      : [];
  const roleRelations = roleIds.map((slotId, index) => {
    return {
      slotId,
      left: roleIds.slice(0, index),
      right: roleIds.slice(index + 1),
    };
  });
  return [...headingRelations, ...recordRelations, ...roleRelations];
}

function _buildRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const top: StockTextNeighbors[] = [
    { slotId: "title", below: ["comparisonFieldLabel"] },
    { slotId: "comparisonFieldLabel", above: ["title"] },
  ];
  const bothAlternatives =
    input.finalView !== "comparison-pair" &&
    input.groups.length === 2 &&
    input.groups[0].retainedId !== null &&
    input.groups[1].retainedId !== null;
  const alternativesPair: StockTextNeighbors[] = bothAlternatives
    ? [
        { slotId: "groups.0.alternatives", right: ["groups.1.alternatives"] },
        { slotId: "groups.1.alternatives", left: ["groups.0.alternatives"] },
      ]
    : [];
  const groups = input.groups.flatMap((group, groupIndex) => {
    return _buildGroupRelations(input, group, groupIndex);
  });
  return [...top, ...alternativesPair, ...groups];
}

/**
 * Declares every `DuplicateReviewStack` title, comparison field label, group
 * heading, decision status, candidate card, and comparison-pair role slot for
 * `duplicateReviewStackContract` and `DuplicateReviewStack`.
 */
export function getDuplicateReviewTextSlots({
  input,
  theme,
}: Readonly<DuplicateReviewSlotContext>): readonly TextSlot[] {
  const rawSlots: TextSlot[] = [
    ...getDuplicateReviewTitleSlots({ input, theme }),
    ...input.groups.flatMap((group, groupIndex) => {
      return [
        ...getDuplicateReviewGroupHeadingSlots({
          input,
          group,
          groupIndex,
          theme,
        }),
        ...getDuplicateReviewRecordSlots({ input, group, groupIndex, theme }),
      ];
    }),
  ];
  const startCleared = _applyPairwiseStartHeadingClearance(rawSlots, input);
  return withStockTextClearance(startCleared, _buildRelations(input));
}
