import { withStockTextClearance } from "../../../primitives/stockTextSlots";
import {
  getSnapshotThemeMetrics,
  getSnapshotTimelineFromTheme,
  type SnapshotFramePose,
} from "../PublicationSnapshotSliceTextGeometry";
import {
  getSnapshotCellSlots,
  type SnapshotBuildContext,
} from "./getSnapshotCellSlots";
import { getSnapshotClearanceRelations } from "./getSnapshotClearanceRelations";
import {
  createClearedSnapshotSlot,
  getSnapshotHeadingSlots,
  type SnapshotLabelSpec,
} from "./getSnapshotHeadingSlots";
import { getSnapshotMetadataSlots } from "./getSnapshotMetadataSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PublicationSnapshotSlice.schema";

type SlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _isRootVisible(pose: Readonly<SnapshotFramePose>): boolean {
  return pose.rootVisible;
}

function _getTopCopySpecs(input: Readonly<Input>): SnapshotLabelSpec[] {
  return [
    {
      slotId: "copy.context",
      fieldPath: ["copy", "context"],
      text: input.copy.context,
      x: 52,
      y: 40,
      width: 856,
      fontSize: 18,
      maxLines: 2,
      isSlotVisible: _isRootVisible,
      includePublishedFrameOuter: true,
      motionNeighborId: "root.reveal",
    },
    {
      slotId: "copy.source",
      fieldPath: ["copy", "source"],
      text: input.copy.source,
      x: 52,
      y: 90,
      width: 400,
      fontSize: 12,
      maxLines: 3,
      isSlotVisible: _isRootVisible,
      includePublishedFrameOuter: true,
      motionNeighborId: "root.reveal",
    },
    {
      slotId: "copy.result",
      fieldPath: ["copy", "result"],
      text: input.copy.result,
      x: 508,
      y: 90,
      width: 400,
      fontSize: 12,
      maxLines: 3,
      isSlotVisible: _isRootVisible,
      includePublishedFrameOuter: true,
      boxNeighborId: "published.frame",
      motionNeighborId: "root.reveal",
    },
  ];
}

/**
 * Declares every painted text slot for `publication-snapshot-slice` in
 * authored viewBox coordinates, shared by Node preflight and SVG rendering.
 */
export function getPublicationSnapshotSliceTextSlots({
  input,
  theme,
}: Readonly<SlotsOptions>): TextSlot[] {
  const context: SnapshotBuildContext = {
    input,
    theme,
    timeline: getSnapshotTimelineFromTheme(input, theme),
    metrics: getSnapshotThemeMetrics(theme),
  };
  const headingSlots = getSnapshotHeadingSlots(context);
  const snapshotHeadingSlots = headingSlots.filter((slot) => {
    return slot.slotId.startsWith("snapshot.columns.");
  });
  const declared: TextSlot[] = [
    ..._getTopCopySpecs(input).map((spec) => {
      return createClearedSnapshotSlot(context, spec);
    }),
    ...headingSlots,
    ...getSnapshotMetadataSlots(context, snapshotHeadingSlots),
    ...getSnapshotCellSlots(context),
  ];
  return [
    ...withStockTextClearance(declared, getSnapshotClearanceRelations(input)),
  ];
}
