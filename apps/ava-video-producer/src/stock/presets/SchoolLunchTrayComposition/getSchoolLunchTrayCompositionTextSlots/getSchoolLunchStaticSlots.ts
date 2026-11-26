import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  SCHOOL_LUNCH_ITEM,
  createSchoolLunchNeighbor,
  getSchoolLunchLearnerX,
  getSchoolLunchSlotDiagnostic,
  type SchoolLunchFramePose,
} from "../SchoolLunchTrayCompositionTextGeometry";
import { getSchoolLunchStaticObstaclesForPose } from "./getSchoolLunchObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SchoolLunchTrayComposition.schema";
import type { SchoolLunchBuildContext } from "./getSchoolLunchCompartmentSlots";

type StaticSlotOptions = {
  context: Readonly<SchoolLunchBuildContext>;
  baseSlot: WrappedTextSlot;
  isVisible: (pose: Readonly<SchoolLunchFramePose>) => boolean;
  includeShapeNeighbor: boolean;
};

type SchoolLunchStaticSlots = {
  planSlot: WrappedTextSlot;
  legendSlots: WrappedTextSlot[];
  learnerSlots: WrappedTextSlot[];
  tallySlots: WrappedTextSlot[];
  captionSlot: WrappedTextSlot;
};

type TallyRowSpec = readonly [readonly string[], string, number, number];

function _alwaysVisible(): boolean {
  return true;
}

function _isTallyVisible(pose: Readonly<SchoolLunchFramePose>): boolean {
  return pose.tallyVisible;
}

function _isSketchedFoodSymbol(
  symbol: Input["plannedComponents"][number]["symbol"] | undefined,
): boolean {
  return symbol === "fruit" || symbol === "vegetables";
}

function _finalizeStaticSlot({
  context,
  baseSlot,
  isVisible,
  includeShapeNeighbor,
}: Readonly<StaticSlotOptions>): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const obstacles = timeline.filter(isVisible).flatMap((pose) => {
    return getSchoolLunchStaticObstaclesForPose(input, pose, metrics);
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
    ...getSchoolLunchSlotDiagnostic({
      theme,
      boxNeighbor: createSchoolLunchNeighbor("lunch.table", "sketch.box"),
      shapeNeighbor: includeShapeNeighbor
        ? createSchoolLunchNeighbor("lunch.symbol", "sketch.shape")
        : undefined,
      motionKinds: ["travel"],
      motionNeighbor: createSchoolLunchNeighbor(
        "trays.travel",
        "motion.travel.easing",
      ),
    }),
  };
}

function _buildLegendPair(
  theme: ResolvedVideoTheme,
  component: Readonly<Input["plannedComponents"][number]>,
  index: number,
): [WrappedTextSlot, WrappedTextSlot] {
  const baseX = 48 + index * 220;
  return [
    {
      ...getStockLabelSlot(
        theme,
        SCHOOL_LUNCH_ITEM,
        ["plannedComponents", index],
        `${index + 1}`,
        baseX + 28,
        79,
        16,
        12,
        1,
      ),
      slotId: `plannedComponents.${index}.index`,
      breakLongWords: false,
    },
    getStockLabelSlot(
      theme,
      SCHOOL_LUNCH_ITEM,
      ["plannedComponents", index, "label"],
      component.label,
      baseX + 48,
      69,
      164,
      14,
      3,
    ),
  ];
}

function _getLegendSlots(
  context: Readonly<SchoolLunchBuildContext>,
): WrappedTextSlot[] {
  const components = context.input.plannedComponents;
  return components.flatMap((component, index) => {
    const isSketched = _isSketchedFoodSymbol(component.symbol);
    const hasSketchedRight = _isSketchedFoodSymbol(
      components[index + 1]?.symbol,
    );
    const [indexSlot, labelSlot] = _buildLegendPair(
      context.theme,
      component,
      index,
    );
    return [
      { baseSlot: indexSlot, includeShapeNeighbor: isSketched },
      {
        baseSlot: labelSlot,
        includeShapeNeighbor: isSketched || hasSketchedRight,
      },
    ].map(({ baseSlot, includeShapeNeighbor }) => {
      return _finalizeStaticSlot({
        context,
        baseSlot,
        isVisible: _alwaysVisible,
        includeShapeNeighbor,
      });
    });
  });
}

function _getLearnerSlots(
  context: Readonly<SchoolLunchBuildContext>,
  hasSketchedLegendSymbol: boolean,
): WrappedTextSlot[] {
  const { input, theme } = context;
  return input.learners.map((learner, index) => {
    const baseSlot: WrappedTextSlot = {
      ...getStockLabelSlot(
        theme,
        SCHOOL_LUNCH_ITEM,
        ["learners", index, "label"],
        learner.label,
        getSchoolLunchLearnerX(index, input.learners.length),
        122,
        132,
        14,
        3,
      ),
      anchor: "middle",
    };
    return _finalizeStaticSlot({
      context,
      baseSlot,
      isVisible: _alwaysVisible,
      includeShapeNeighbor: hasSketchedLegendSymbol,
    });
  });
}

function _buildTallyBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const complete = input.trays.filter((tray) => {
    return tray.componentIds.length === input.plannedComponents.length;
  }).length;
  const rows: readonly TallyRowSpec[] = [
    [["labels", "matchesPlan"], input.labels.matchesPlan, 180, 230],
    [["labels", "plannedTrays"], input.labels.plannedTrays, 440, 220],
    ...(input.emphasizeMissingComponents
      ? ([[["labels", "missing"], input.labels.missing, 690, 220]] as const)
      : []),
  ];
  return [
    {
      ...getStockLabelSlot(
        theme,
        SCHOOL_LUNCH_ITEM,
        ["trays"],
        `${complete} / ${input.trays.length}`,
        48,
        550,
        110,
        24,
        1,
      ),
      slotId: "tally.count",
    },
    ...rows.map(([path, text, x, width]) => {
      return getStockLabelSlot(
        theme,
        SCHOOL_LUNCH_ITEM,
        path,
        text,
        x,
        532,
        width,
        14,
        3,
      );
    }),
  ];
}

function _getEdgeSlots(
  context: Readonly<SchoolLunchBuildContext>,
  hasSketchedLegendSymbol: boolean,
): { planSlot: WrappedTextSlot; captionSlot: WrappedTextSlot } {
  const { input, theme } = context;
  const planBase = getStockLabelSlot(
    theme,
    SCHOOL_LUNCH_ITEM,
    ["labels", "plan"],
    input.labels.plan,
    48,
    34,
    864,
    20,
    1,
  );
  const captionBase = getStockLabelSlot(
    theme,
    SCHOOL_LUNCH_ITEM,
    ["caption"],
    input.caption,
    48,
    589,
    864,
    12,
    1,
  );
  return {
    planSlot: _finalizeStaticSlot({
      context,
      baseSlot: planBase,
      isVisible: _alwaysVisible,
      includeShapeNeighbor: hasSketchedLegendSymbol,
    }),
    captionSlot: _finalizeStaticSlot({
      context,
      baseSlot: captionBase,
      isVisible: _alwaysVisible,
      includeShapeNeighbor: false,
    }),
  };
}

/** Declares non-compartment plan, legend, learner, tally, and caption slots. */
export function getSchoolLunchStaticSlots(
  context: Readonly<SchoolLunchBuildContext>,
): SchoolLunchStaticSlots {
  const hasSketchedLegend = context.input.plannedComponents.some(
    ({ symbol }) => {
      return _isSketchedFoodSymbol(symbol);
    },
  );
  const { planSlot, captionSlot } = _getEdgeSlots(context, hasSketchedLegend);
  const tallySlots = _buildTallyBaseSlots(context.input, context.theme).map(
    (baseSlot) => {
      return _finalizeStaticSlot({
        context,
        baseSlot,
        isVisible: _isTallyVisible,
        includeShapeNeighbor: false,
      });
    },
  );
  return {
    planSlot,
    legendSlots: _getLegendSlots(context),
    learnerSlots: _getLearnerSlots(context, hasSketchedLegend),
    tallySlots,
    captionSlot,
  };
}
