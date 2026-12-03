import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  REUNION_UNIT_HALF_STROKE,
  VOLUNTARY_REUNION_ITEM,
  type ReunionFramePose,
  type ReunionThemeMetrics,
} from "../VoluntaryFamilyReunionTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../VoluntaryFamilyReunion.schema";

/** Base slot plus card/member clearance metadata before obstacle tightening. */
export type ReunionBaseSlotEntry = {
  slot: WrappedTextSlot;
  cardGroupIndex?: number;
  isAcceptance?: boolean;
  memberGlobalIndex?: number;
};

/** Returns the inner rounded-rect bounds of an invitation card for `slot`. */
export function getReunionCardInnerRect(
  slot: Readonly<WrappedTextSlot>,
  groupIndex: number,
  metrics: Readonly<ReunionThemeMetrics>,
): StockTextRectangle {
  const cardX = groupIndex === 0 ? 60 : 680;
  const half = REUNION_UNIT_HALF_STROKE;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: 220,
    height: 116,
    radius: metrics.cardRadius,
    stroke: half,
    top: 194,
  });
  return {
    x: cardX + half + inset,
    y: 194 + half,
    width: Math.max(0.01, 220 - (half + inset) * 2),
    height: Math.max(0.01, 116 - half * 2),
  };
}

function _createCardSlotEntry(
  theme: ResolvedVideoTheme,
  groupIndex: number,
  kind: "heading" | "acceptance",
  text: string,
): ReunionBaseSlotEntry {
  const cardX = groupIndex === 0 ? 60 : 680;
  const isAcceptance = kind === "acceptance";
  return {
    slot: {
      ...getStockLabelSlot(
        theme,
        VOLUNTARY_REUNION_ITEM,
        ["invitationLabels", kind],
        text,
        cardX + 14,
        isAcceptance ? 270 : 216,
        isAcceptance ? 168 : 192,
        12,
        3,
      ),
      slotId: `invitations.${groupIndex}.${kind}`,
    },
    cardGroupIndex: groupIndex,
    isAcceptance,
  };
}

function _createGroupCaptionEntries(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ReunionBaseSlotEntry[] {
  return input.groups.map((group, groupIndex) => {
    return {
      slot: getStockLabelSlot(
        theme,
        VOLUNTARY_REUNION_ITEM,
        ["groups", groupIndex, "label"],
        group.label,
        groupIndex === 0 ? 60 : 580,
        132,
        320,
        14,
        3,
      ),
    };
  });
}

/** Declares base outer meeting, group caption, and scenario entries. */
export function getReunionOuterSlotEntries(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): {
  meetingEntry: ReunionBaseSlotEntry;
  groupEntries: ReunionBaseSlotEntry[];
  scenarioEntry: ReunionBaseSlotEntry;
} {
  const meetingEntry: ReunionBaseSlotEntry = {
    slot: {
      ...getStockLabelSlot(
        theme,
        VOLUNTARY_REUNION_ITEM,
        ["meetingLabel"],
        input.meetingLabel,
        480,
        62,
        820,
        16,
        2,
      ),
      anchor: "middle",
    },
  };
  const scenarioEntry: ReunionBaseSlotEntry = {
    slot: getStockLabelSlot(
      theme,
      VOLUNTARY_REUNION_ITEM,
      ["scenarioCaption"],
      input.scenarioCaption,
      50,
      570,
      860,
      12,
      2,
    ),
  };
  return {
    meetingEntry,
    groupEntries: _createGroupCaptionEntries(input, theme),
    scenarioEntry,
  };
}

/** Declares base heading and acceptance entries inside both cards. */
export function getReunionInvitationSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ReunionBaseSlotEntry[] {
  return [0, 1].flatMap((groupIndex) => {
    return [
      _createCardSlotEntry(
        theme,
        groupIndex,
        "heading",
        input.invitationLabels.heading,
      ),
      _createCardSlotEntry(
        theme,
        groupIndex,
        "acceptance",
        input.invitationLabels.acceptance,
      ),
    ];
  });
}

/** Declares base moving member label entries when `showMemberLabels` is on. */
export function getReunionMemberSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  timeline: readonly ReunionFramePose[],
): ReunionBaseSlotEntry[] {
  const firstPose = timeline[0];
  if (!input.showMemberLabels || !firstPose) {
    return [];
  }
  return firstPose.members.map((member) => {
    const authored =
      input.groups[member.groupIndex].members[member.memberIndex];
    return {
      slot: {
        ...getStockLabelSlot(
          theme,
          VOLUNTARY_REUNION_ITEM,
          ["groups", member.groupIndex, "members", member.memberIndex, "label"],
          authored.label,
          member.finalX,
          444,
          82,
          12,
          5,
        ),
        anchor: "middle",
      },
      memberGlobalIndex: member.globalIndex,
    };
  });
}
