import {
  getStockLabelSlot,
  getStockRawSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  CLUSTER_EPICURVE_LINK_ITEM,
  getClusterTimelineFromTheme,
} from "../ClusterEpicurveLinkTextGeometry";
import { getCasePositionsFromInput } from "../getCasePositionsFromInput";
import { clearClusterTextSlots } from "./clearClusterTextSlots";
import { getClusterCaseTextSlots } from "./getClusterCaseTextSlots";
import { getClusterClearanceRelations } from "./getClusterClearanceRelations";
import { getClusterCopySlots } from "./getClusterCopySlots";
import { getClusterObstacles } from "./getClusterObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ClusterEpicurveLink.schema";

function _createHistogramAxisSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot[] {
  return Array.from({ length: input.timeBins.length + 1 }, (_unused, index) => {
    return getStockRawSlot(theme, {
      item: CLUSTER_EPICURVE_LINK_ITEM,
      slotId: `histogram.bins.${index}.axis`,
      fieldPath:
        index === input.timeBins.length
          ? ["copy", "unknown"]
          : ["timeBins", index],
      text: index === input.timeBins.length ? "?" : String(index + 1),
      x: 365 + index * 38,
      y: 361,
      width: 38,
      anchor: "middle",
      nativeAttributes: true,
    });
  });
}

function _createTimeBinLabelSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  return input.timeBins.flatMap((bin, index): TextSlot[] => {
    const y = 385 + Math.floor(index / 3) * 48;
    return [
      getStockRawSlot(theme, {
        item: CLUSTER_EPICURVE_LINK_ITEM,
        slotId: `timeBins.${index}.number`,
        fieldPath: ["timeBins", index],
        text: String(index + 1),
        x: 40 + (index % 3) * 195,
        y,
        width: 18,
        anchor: "start",
        nativeAttributes: true,
      }),
      getStockLabelSlot(
        theme,
        CLUSTER_EPICURVE_LINK_ITEM,
        ["timeBins", index, "label"],
        bin.label,
        58 + (index % 3) * 195,
        y,
        175,
        12,
        3,
      ),
    ];
  });
}

/**
 * Declares every mounted heading, case, histogram, lifted-copy, and time-bin
 * slot for `cluster-epicurve-link` with post-clearance obstacle checks and
 * differential attribution.
 */
export function getClusterEpicurveLinkTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const positions = getCasePositionsFromInput(input);
  const timeline = getClusterTimelineFromTheme(input, theme);
  const staticObstacles = getClusterObstacles({ input, theme, positions });
  const baseSlots = [
    ...getClusterCopySlots(input, theme),
    ..._createHistogramAxisSlots(input, theme),
    ..._createTimeBinLabelSlots(input, theme),
    ...getClusterCaseTextSlots({ theme, positions, timeline }),
  ];
  const cleared = withStockTextClearance(
    baseSlots,
    getClusterClearanceRelations(input),
  );
  return clearClusterTextSlots({
    slots: cleared,
    input,
    theme,
    positions,
    timeline,
    staticObstacles,
  });
}
