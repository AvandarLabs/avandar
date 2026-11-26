import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./SurveillanceReportingBackfill.schema";

/** Stock preset identity for Surveillance Reporting Backfill text slots. */
export const SURVEILLANCE_BACKFILL_ITEM = "surveillance-reporting-backfill";

/** Half-width of unscaled 1 px SVG strokes in Backfill scenes. */
export const BACKFILL_UNIT_HALF_STROKE = 0.5;

/** Scaled stroke half-widths and token corner radius for Backfill scenes. */
export type BackfillThemeMetrics = {
  emphasisHalf: number;
  tokenRadius: number;
};

/** One receipt token's live and settled position at a sampled frame. */
export type BackfillTokenPose = {
  recordIndex: number;
  id: string;
  eventBinId: string;
  firstSnapshot: 0 | 1;
  x: number;
  y: number;
  finalX: number;
  finalY: number;
};

/** Reporting tab x-position and token coordinates at one authored frame. */
export type BackfillFramePose = {
  frame: number;
  tabX: number;
  tokens: readonly BackfillTokenPose[];
};

type BackfillDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"entrance" | "travel">;
  motionNeighbor?: TextSlotIdentity;
};

type BackfillSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type OrderedRecordMeta = {
  recordIndex: number;
  id: string;
  eventBinId: string;
  firstSnapshot: 0 | 1;
  binIndex: number;
  rank: number;
  arrival: number;
  finalX: number;
  finalY: number;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _sortRecordsBySnapshot(
  records: Input["records"],
): Array<{ record: Input["records"][number]; recordIndex: number }> {
  return records
    .map((record, recordIndex) => {
      return { record, recordIndex };
    })
    .sort((first, second) => {
      return (
        first.record.firstSnapshot - second.record.firstSnapshot ||
        (first.record.id < second.record.id
          ? -1
          : first.record.id > second.record.id
            ? 1
            : 0)
      );
    });
}

function _buildOrderedRecordMeta(input: Readonly<Input>): OrderedRecordMeta[] {
  const ordered = _sortRecordsBySnapshot(input.records);
  const laterIds = ordered
    .filter(({ record }) => {
      return record.firstSnapshot === 1;
    })
    .map(({ record }) => {
      return record.id;
    });
  return ordered.map(({ record, recordIndex }) => {
    const binIndex = input.eventBins.findIndex((bin) => {
      return bin.id === record.eventBinId;
    });
    const rank = ordered
      .filter((entry) => {
        return entry.record.eventBinId === record.eventBinId;
      })
      .findIndex((entry) => {
        return entry.record.id === record.id;
      });
    return {
      recordIndex,
      id: record.id,
      eventBinId: record.eventBinId,
      firstSnapshot: record.firstSnapshot,
      binIndex,
      rank,
      arrival: laterIds.indexOf(record.id),
      finalX: 68 + ((binIndex + 0.5) * 480) / input.eventBins.length,
      finalY: 470 - rank * 18,
    };
  });
}

/** Returns scaled stroke half-widths and token corner radius from the theme. */
export function getBackfillThemeMetrics(
  theme: ResolvedVideoTheme,
): BackfillThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    tokenRadius: scales.corner(3),
  };
}

/** Creates a non-text neighbor identity for backfill geometry diagnostics. */
export function createBackfillNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: SURVEILLANCE_BACKFILL_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getBackfillSlotDiagnostic(
  options: Readonly<BackfillDiagnosticOptions>,
): BackfillSlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, motionKinds, motionNeighbor } =
    options;
  if (boxNeighbor && theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [boxNeighbor],
    };
  }
  if (shapeNeighbor && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  if (!motionKinds?.length || !motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}

/** Samples the reporting tab and all receipt token poses across 180 frames. */
export function getBackfillTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): BackfillFramePose[] {
  const { scaleStagger } = createVideoMotionScalesFromTokens(
    theme.semantic.motion,
  );
  const meta = _buildOrderedRecordMeta(input);
  return LOOP_FRAMES.map((frame) => {
    const tabProgress = getMotionEasingProgressFromTheme({
      theme,
      kind: "entrance",
      frame,
      startFrame: 36,
      authoredFrames: 36,
    });
    const tokens = meta.map((entry) => {
      const progress =
        entry.firstSnapshot === 0
          ? 1
          : getMotionEasingProgressFromTheme({
              theme,
              kind: "travel",
              frame,
              startFrame: 36 + entry.arrival * scaleStagger(2),
              authoredFrames: 50,
            });
      const startX = 80 + entry.arrival * 43;
      return {
        recordIndex: entry.recordIndex,
        id: entry.id,
        eventBinId: entry.eventBinId,
        firstSnapshot: entry.firstSnapshot,
        x: startX + (entry.finalX - startX) * progress,
        y: 265 + (entry.finalY - 265) * progress,
        finalX: entry.finalX,
        finalY: entry.finalY,
      };
    });
    return { frame, tabX: 60 + 440 * tabProgress, tokens };
  });
}
