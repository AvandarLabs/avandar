import { isDefined } from "@avandar/utils";
import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  REVISION_RESTORE_ITEM,
  createRevisionNeighbor,
  getRevisionSlotDiagnostic,
  type RevisionFramePose,
  type RevisionThemeMetrics,
} from "../RevisionRestoreTextGeometry";
import { getRevisionNotchBoxesForPose } from "./getRevisionObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../RevisionRestore.schema";

/** Shared theme, timeline, and metrics for Revision Restore slot builders. */
export type RevisionBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly RevisionFramePose[];
  metrics: Readonly<RevisionThemeMetrics>;
  selectedIndex: number;
};

type RoundedBoxSpec = {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
  stroke: number;
};

/** Unions per-line stroked bounds across primary and envelope texts. */
export function getRevisionUnionLineBounds(
  baseSlot: WrappedTextSlot,
): StockSlotLineBox[] {
  const texts = [baseSlot.text, ...(baseSlot.envelopeTexts ?? [])];
  return texts.flatMap((text) => {
    return getStockSlotLineBounds({
      ...baseSlot,
      text,
      envelopeTexts: undefined,
    });
  });
}

function _getRoundedContainerRect(
  baseSlot: WrappedTextSlot,
  box: Readonly<RoundedBoxSpec>,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: box.width,
    height: box.height,
    radius: box.radius,
    stroke: box.stroke,
    top: box.y,
  });
  return getIntersectedStockBounds(STOCK_TEXT_CANVAS, {
    x: box.x + box.stroke + inset,
    y: box.y + box.stroke,
    width: Math.max(0.01, box.width - (box.stroke + inset) * 2),
    height: Math.max(0.01, box.height - box.stroke * 2),
  });
}

function _createCurrentLineBaseSlot(
  context: Readonly<RevisionBuildContext>,
  index: number,
): WrappedTextSlot {
  const { input, theme, selectedIndex } = context;
  const previousContent = input.revisions[input.revisions.length - 1].content;
  const selectedContent = input.revisions[selectedIndex].content;
  const rowTexts = [previousContent[index], selectedContent[index]].filter(
    isDefined,
  );
  const fieldPath =
    previousContent[index] !== undefined
      ? ["revisions", input.revisions.length - 1, "content", index]
      : ["revisions", selectedIndex, "content", index];
  return {
    ...getStockLabelSlot(
      theme,
      REVISION_RESTORE_ITEM,
      fieldPath,
      rowTexts[0],
      294,
      176 + index * 53,
      370,
      16,
      3,
    ),
    slotId: `current.content.${index}`,
    envelopeTexts:
      rowTexts.length > 1 && rowTexts[0] !== rowTexts[1]
        ? [rowTexts[0], rowTexts[1]]
        : undefined,
  };
}

function _buildCurrentLineSlot(
  context: Readonly<RevisionBuildContext>,
  index: number,
  notchObstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  const { input, theme, metrics } = context;
  const baseSlot = _createCurrentLineBaseSlot(context, index);
  const container = _getRoundedContainerRect(baseSlot, {
    x: 270,
    y: 140,
    width: 420,
    height: 200,
    radius: metrics.documentRadius,
    stroke: metrics.defaultHalf,
  });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getRevisionUnionLineBounds(baseSlot),
      initial: {
        left: container.x,
        top: container.y,
        right: container.x + container.width,
        bottom: container.y + container.height,
      },
      obstacles: notchObstacles,
    }),
    ...getRevisionSlotDiagnostic({
      theme,
      boxNeighbor: createRevisionNeighbor("document.frame", "sketch.box"),
      shapeNeighbor: input.showChangedLines
        ? createRevisionNeighbor("document.changeNotch", "sketch.shape")
        : undefined,
      motionNeighbor: createRevisionNeighbor(
        "restore.impression",
        "motion.travel.easing",
      ),
    }),
  };
}

/** Declares working document line slots with frame-invariant swap envelopes. */
export function getRevisionCurrentLineSlots(
  context: Readonly<RevisionBuildContext>,
): WrappedTextSlot[] {
  const { input, timeline, metrics, selectedIndex } = context;
  const selectedContent = input.revisions[selectedIndex].content;
  const previousContent = input.revisions[input.revisions.length - 1].content;
  const numLines = Math.max(previousContent.length, selectedContent.length);
  const notchObstacles = timeline.flatMap((pose) => {
    return getRevisionNotchBoxesForPose(
      previousContent,
      selectedContent,
      pose,
      metrics.heavyHalf,
    );
  });
  return Array.from({ length: numLines }, (_unused, index) => {
    return _buildCurrentLineSlot(context, index, notchObstacles);
  });
}

function _buildSavedCardBaseSlots(
  context: Readonly<RevisionBuildContext>,
  revisionIndex: number,
  cardX: number,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const revision = input.revisions[revisionIndex];
  const labelSlots: WrappedTextSlot[] = input.showVersionLabels
    ? [
        getStockLabelSlot(
          theme,
          REVISION_RESTORE_ITEM,
          ["revisions", revisionIndex, "label"],
          revision.label,
          cardX + 10,
          403,
          185,
          12,
          2,
        ),
      ]
    : [];
  const lineSlots = revision.content.map((line, lineIndex) => {
    return getStockLabelSlot(
      theme,
      REVISION_RESTORE_ITEM,
      ["revisions", revisionIndex, "content", lineIndex],
      line,
      cardX + 10,
      438 + lineIndex * 43,
      185,
      12,
      3,
    );
  });
  return [...labelSlots, ...lineSlots];
}

/** Declares saved history card label and content line slots. */
export function getRevisionSavedCardSlots(
  context: Readonly<RevisionBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, metrics, selectedIndex } = context;
  return input.revisions.flatMap((_revision, revisionIndex) => {
    const cardX = 40 + revisionIndex * 225;
    const cardBox: RoundedBoxSpec = {
      x: cardX,
      y: 382,
      width: 205,
      height: 190,
      radius: metrics.cardRadius,
      stroke:
        revisionIndex === selectedIndex
          ? metrics.defaultHalf
          : metrics.hairlineHalf,
    };
    const diagnostic = getRevisionSlotDiagnostic({
      theme,
      boxNeighbor: createRevisionNeighbor(
        `revisions.${revisionIndex}.card`,
        "sketch.box",
      ),
      shapeNeighbor: createRevisionNeighbor("history.drawer", "sketch.shape"),
      motionNeighbor: createRevisionNeighbor(
        "restore.impression",
        "motion.travel.easing",
      ),
    });
    return _buildSavedCardBaseSlots(context, revisionIndex, cardX).map(
      (baseSlot) => {
        return {
          ...baseSlot,
          availableBounds: _getRoundedContainerRect(baseSlot, cardBox),
          ...diagnostic,
        };
      },
    );
  });
}
