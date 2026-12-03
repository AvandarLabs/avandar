import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  PRACTICE_ITEM,
  createPracticeNeighbor,
  getPracticeSlotDiagnostic,
  getPracticeThemeMetrics,
  getPracticeTimelineFromTheme,
  type PracticeFramePose,
} from "../PracticeToWorkSampleTextGeometry";
import {
  getPracticeArtifactSlots,
  type PracticeBuildContext,
} from "./getPracticeArtifactSlots";
import { getPracticeClearanceRelations } from "./getPracticeClearanceRelations";
import { getPracticeSceneObstaclesForPose } from "./getPracticeObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../PracticeToWorkSample.schema";

type LabelSpec = Readonly<{
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  boundedByShapes: boolean;
  isVisible: (pose: Readonly<PracticeFramePose>) => boolean;
}>;

function _finalizeStaticLabel(
  context: Readonly<PracticeBuildContext>,
  spec: LabelSpec,
): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const baseSlot = getStockLabelSlot(
    theme,
    PRACTICE_ITEM,
    spec.fieldPath,
    spec.text,
    spec.x,
    spec.y,
    spec.width,
    spec.fontSize,
    spec.maxLines,
  );
  const obstacles = timeline.filter(spec.isVisible).flatMap((pose) => {
    return getPracticeSceneObstaclesForPose(input, pose, metrics);
  });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.height,
      },
      obstacles,
    }),
    ...getPracticeSlotDiagnostic({
      theme,
      boxNeighbor: spec.boundedByShapes
        ? createPracticeNeighbor("practice.artifact", "sketch.box")
        : undefined,
      shapeNeighbor: spec.boundedByShapes
        ? createPracticeNeighbor("practice.furniture", "sketch.shape")
        : undefined,
      motionNeighbor: spec.boundedByShapes
        ? createPracticeNeighbor("practice.travel", "motion.travel.easing")
        : undefined,
    }),
  };
}

function _hasAnyText(texts: readonly string[]): boolean {
  return texts.some((text) => {
    return text.trim().length > 0;
  });
}

function _alwaysVisible(): boolean {
  return true;
}

function _getTopLabelSpecs(input: Readonly<Input>): LabelSpec[] {
  const topShielded = _hasAnyText([
    input.settingLabels.practice,
    input.settingLabels.application,
    input.learnerLabel,
  ]);
  return [
    {
      fieldPath: ["task", "instruction"],
      text: input.task.instruction,
      x: 48,
      y: 38,
      width: 864,
      fontSize: 20,
      maxLines: 1,
      boundedByShapes: !topShielded,
      isVisible: _alwaysVisible,
    },
    {
      fieldPath: ["settingLabels", "practice"],
      text: input.settingLabels.practice,
      x: 48,
      y: 91,
      width: 390,
      fontSize: 16,
      maxLines: 3,
      boundedByShapes: true,
      isVisible: _alwaysVisible,
    },
    {
      fieldPath: ["settingLabels", "application"],
      text: input.settingLabels.application,
      x: 510,
      y: 91,
      width: 390,
      fontSize: 16,
      maxLines: 3,
      boundedByShapes: true,
      isVisible: _alwaysVisible,
    },
  ];
}

function _getBottomLabelSpecs(input: Readonly<Input>): LabelSpec[] {
  const bottomShielded = _hasAnyText([
    input.workpieces.practiceLabel,
    input.workpieces.applicationLabel,
  ]);
  return [
    {
      fieldPath: ["workpieces", "applicationLabel"],
      text: input.workpieces.applicationLabel,
      x: 590,
      y: 520,
      width: 300,
      fontSize: 16,
      maxLines: 3,
      boundedByShapes: true,
      isVisible: _alwaysVisible,
    },
    {
      fieldPath: ["caption"],
      text: input.caption,
      x: 48,
      y: 589,
      width: 864,
      fontSize: 12,
      maxLines: 1,
      boundedByShapes: !bottomShielded,
      isVisible: _alwaysVisible,
    },
    {
      fieldPath: ["workpieces", "practiceLabel"],
      text: input.workpieces.practiceLabel,
      x: 100,
      y: 520,
      width: 300,
      fontSize: 16,
      maxLines: 3,
      boundedByShapes: true,
      isVisible: (pose) => {
        return pose.practiceMounted;
      },
    },
  ];
}

function _getLearnerClearedBounds(
  context: Readonly<PracticeBuildContext>,
  baseSlot: WrappedTextSlot,
): StockTextRectangle {
  const { input, timeline, metrics } = context;
  const bands = getStockSlotLineBounds(baseSlot);
  return timeline.reduce<StockTextRectangle>((current, pose) => {
    const deltaX = pose.learnerX - 330;
    const shifted = getPracticeSceneObstaclesForPose(input, pose, metrics).map(
      (box) => {
        return {
          xMin: box.xMin - deltaX,
          xMax: box.xMax - deltaX,
          yMin: box.yMin,
          yMax: box.yMax,
        };
      },
    );
    return getIntersectedStockBounds(
      current,
      getBoundsClearedOfObstacles({
        bands,
        initial: {
          left: STOCK_TEXT_CANVAS.x - deltaX,
          top: STOCK_TEXT_CANVAS.y,
          right: STOCK_TEXT_CANVAS.width - deltaX,
          bottom: STOCK_TEXT_CANVAS.height,
        },
        obstacles: shifted,
      }),
    );
  }, STOCK_TEXT_CANVAS);
}

function _getLearnerSlot(
  context: Readonly<PracticeBuildContext>,
): WrappedTextSlot {
  const { input, theme } = context;
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      PRACTICE_ITEM,
      ["learnerLabel"],
      input.learnerLabel,
      330,
      188,
      320,
      14,
      2,
    ),
    anchor: "middle",
  };
  return {
    ...baseSlot,
    availableBounds: _getLearnerClearedBounds(context, baseSlot),
    ...getPracticeSlotDiagnostic({
      theme,
      boxNeighbor: createPracticeNeighbor("practice.artifact", "sketch.box"),
      shapeNeighbor: createPracticeNeighbor("practice.tools", "sketch.shape"),
      motionNeighbor: createPracticeNeighbor(
        "learner.travel",
        "motion.travel.easing",
      ),
    }),
  };
}

function _clampClearedSlot(slot: TextSlot): TextSlot {
  return slot.availableBounds
    ? {
        ...slot,
        availableBounds: getIntersectedStockBounds(
          slot.availableBounds,
          slot.availableBounds,
        ),
      }
    : slot;
}

/**
 * Declares instruction, setting, workpiece, caption, moving learner, and
 * artifact measurement slots for `practice-to-work-sample`.
 */
export function getPracticeToWorkSampleTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const timeline = getPracticeTimelineFromTheme(input, theme);
  const metrics = getPracticeThemeMetrics(theme);
  const context: PracticeBuildContext = { input, theme, timeline, metrics };
  const staticSpecs = [
    ..._getTopLabelSpecs(input),
    ..._getBottomLabelSpecs(input),
  ];
  const slots: TextSlot[] = [
    ...staticSpecs.map((spec) => {
      return _finalizeStaticLabel(context, spec);
    }),
    _getLearnerSlot(context),
    ...getPracticeArtifactSlots(context),
  ];
  return withStockTextClearance(slots, getPracticeClearanceRelations()).map(
    _clampClearedSlot,
  );
}
