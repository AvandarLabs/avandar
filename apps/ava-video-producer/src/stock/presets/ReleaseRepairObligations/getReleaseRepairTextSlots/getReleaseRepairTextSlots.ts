import {
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import { getVisibleReleaseIssueRowsFromInput } from "../getVisibleReleaseIssueRowsFromInput";
import {
  getReleaseFollowUpRows,
  isReleaseInputHeld,
} from "../ReleaseRepairTextGeometry";
import { getReleaseArtifactSlots } from "./getReleaseArtifactSlots";
import { getReleaseCaptionSlots } from "./getReleaseCaptionSlots";
import { getReleaseRegisterSlots } from "./getReleaseRegisterSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ReleaseRepairObligations.schema";

type ReleaseRepairSlotContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  canvas: Readonly<{ width: number; height: number }>;
};

function _buildVerticalChain(ids: readonly string[]): StockTextNeighbors[] {
  return ids.map((slotId, index) => {
    return {
      slotId,
      above: ids.slice(0, index),
      below: ids.slice(index + 1),
    };
  });
}

function _buildArtifactRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const visibleRows = getVisibleReleaseIssueRowsFromInput(input);
  const labelIds = visibleRows.map((row) => {
    return `artifact.issues.${row.ordinal - 1}.label`;
  });
  const chain = _buildVerticalChain([
    "artifact.label",
    "labels.limitations",
    ...labelIds,
  ]);
  const issueRelations = visibleRows.flatMap((row): StockTextNeighbors[] => {
    const issueIndex = row.ordinal - 1;
    const ordinalId = `artifact.issues.${issueIndex}.ordinal`;
    const labelId = `artifact.issues.${issueIndex}.label`;
    const chainEntry = chain.find((entry) => {
      return entry.slotId === labelId;
    });
    return [
      { slotId: ordinalId, right: [labelId] },
      {
        slotId: labelId,
        above: chainEntry?.above,
        below: chainEntry?.below,
        left: [ordinalId],
      },
    ];
  });
  return [chain[0], chain[1], ...issueRelations];
}

function _getColumnIds(issueIndex: number, includeOrdinal: boolean): string[] {
  return [
    ...(includeOrdinal ? [`register.${issueIndex}.ordinal`] : []),
    `register.${issueIndex}.label`,
    `register.${issueIndex}.owner`,
    `register.${issueIndex}.dueLabel`,
  ];
}

function _buildRegisterColumnRelations(
  followUpIndices: readonly number[],
  columnIndex: number,
): StockTextNeighbors[] {
  const issueIndex = followUpIndices[columnIndex];
  const previousArtifact =
    columnIndex > 0
      ? _getColumnIds(followUpIndices[columnIndex - 1], false)
      : [];
  const nextArtifact =
    columnIndex < followUpIndices.length - 1
      ? _getColumnIds(followUpIndices[columnIndex + 1], true)
      : [];
  const [ordinalId, labelId, ownerId, dueId] = _getColumnIds(issueIndex, true);
  return [
    {
      slotId: ordinalId,
      above: ["labels.register"],
      below: ["labels.example"],
      left: previousArtifact,
      right: [labelId],
    },
    {
      slotId: labelId,
      above: ["labels.register"],
      below: [ownerId, dueId, "labels.example"],
      left: [ordinalId, ...previousArtifact],
      right: nextArtifact,
    },
    {
      slotId: ownerId,
      above: ["labels.register", labelId],
      below: [dueId, "labels.example"],
      left: previousArtifact,
      right: nextArtifact,
    },
    {
      slotId: dueId,
      above: ["labels.register", labelId, ownerId],
      below: ["labels.example"],
      left: previousArtifact,
      right: nextArtifact,
    },
  ];
}

function _buildTopCaptionRelations(
  dispositionId: string,
): StockTextNeighbors[] {
  return [
    {
      slotId: "labels.resolved",
      right: ["labels.open", "recipientLabel"],
      below: [dispositionId],
    },
    {
      slotId: "labels.open",
      left: ["labels.resolved"],
      right: ["recipientLabel"],
      below: [dispositionId],
    },
    {
      slotId: "recipientLabel",
      left: ["labels.open", "labels.resolved"],
    },
    {
      slotId: dispositionId,
      above: ["labels.resolved", "labels.open"],
    },
  ];
}

function _buildRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const dispositionId = isReleaseInputHeld(input)
    ? "labels.held"
    : "labels.ready";
  const followUpIndices = getReleaseFollowUpRows(input).map((row) => {
    return row.ordinal - 1;
  });
  const allRegisterIds = followUpIndices.flatMap((issueIndex) => {
    return _getColumnIds(issueIndex, true);
  });
  return [
    ..._buildTopCaptionRelations(dispositionId),
    { slotId: "labels.register", below: [...allRegisterIds, "labels.example"] },
    { slotId: "labels.example", above: ["labels.register", ...allRegisterIds] },
    ..._buildArtifactRelations(input),
    ...followUpIndices.flatMap((_, columnIndex) => {
      return _buildRegisterColumnRelations(followUpIndices, columnIndex);
    }),
  ];
}

/**
 * Declares every `ReleaseRepairObligations` caption, artifact row, raw
 * ordinal, and repair register text slot for
 * `releaseRepairObligationsContract` and `ReleaseRepairObligations`.
 */
export function getReleaseRepairTextSlots({
  input,
  theme,
}: Readonly<ReleaseRepairSlotContext>): readonly TextSlot[] {
  const slots = [
    ...getReleaseCaptionSlots({ input, theme }),
    ...getReleaseArtifactSlots({ input, theme }),
    ...getReleaseRegisterSlots({ input, theme }),
  ];
  return withStockTextClearance(slots, _buildRelations(input));
}
