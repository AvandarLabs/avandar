import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  createReturnNeighbor,
  getReturnSlotDiagnostic,
  type ReturnFramePose,
  type ReturnLanePose,
  type ReturnThemeMetrics,
} from "../ReferralReturnAcknowledgementTextGeometry";
import {
  createReturnBaseSlot,
  getReturnDividerObstacle,
  getReturnPersonObstacle,
  getReturnSlipObstacle,
  getReturnSlotLineBands,
  RETURN_BRACKET_OBSTACLES,
  returnRectangleToEdges,
} from "./getReturnSlotHelpers";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ReferralReturnAcknowledgement.schema";

type ReturnLaneContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  metrics: ReturnThemeMetrics;
  timeline: readonly ReturnFramePose[];
};

function _shiftObstacle(
  obstacle: Readonly<StockObstacleBox>,
  deltaX: number,
): StockObstacleBox {
  return {
    xMin: obstacle.xMin - deltaX,
    xMax: obstacle.xMax - deltaX,
    yMin: obstacle.yMin,
    yMax: obstacle.yMax,
  };
}

function _getStaticLaneObstacles(
  index: number,
  laneY: number,
  showLedger: boolean,
): StockObstacleBox[] {
  const topObstacles =
    index === 0
      ? [...RETURN_BRACKET_OBSTACLES]
      : [getReturnDividerObstacle(laneY - (showLedger ? 58 : 72), showLedger)];
  const marker = showLedger
    ? [{ xMin: 350, xMax: 360, yMin: laneY - 5, yMax: laneY + 5 }]
    : [];
  return [
    ...topObstacles,
    getReturnDividerObstacle(laneY, showLedger),
    ...marker,
  ];
}

function _getDynamicLaneObstacles(
  lanePose: Readonly<ReturnLanePose>,
  personHalf: number,
): StockObstacleBox[] {
  const isWalking = lanePose.travel > 0 && lanePose.travel < 1;
  const base = [
    getReturnPersonObstacle(lanePose.x, lanePose.y, isWalking, personHalf),
    getReturnSlipObstacle(lanePose.x, lanePose.y),
  ];
  return lanePose.returned
    ? [
        ...base,
        {
          xMin: lanePose.receiptX,
          xMax: lanePose.receiptX + 25,
          yMin: lanePose.y + 4,
          yMax: lanePose.y + 20,
        },
      ]
    : base;
}

function _getPersonLabelBounds(
  slot: WrappedTextSlot,
  index: number,
  captionBands: readonly StockObstacleBox[],
  context: Readonly<ReturnLaneContext>,
): StockTextRectangle {
  const laneY = 162 + index * (context.input.showLedger ? 58 : 72);
  const restBands = getReturnSlotLineBands(slot);
  const staticBoxes = _getStaticLaneObstacles(
    index,
    laneY,
    context.input.showLedger,
  );
  return context.timeline.reduce<StockTextRectangle>((bounds, pose) => {
    const lanePose = pose.lanes[index];
    const deltaX = lanePose.x - 180;
    const shiftedCanvas: StockTextRectangle = {
      x: STOCK_TEXT_CANVAS.x - deltaX,
      y: STOCK_TEXT_CANVAS.y,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    };
    const obstacles = [
      ...staticBoxes,
      ..._getDynamicLaneObstacles(lanePose, context.metrics.personHalf),
      ...captionBands,
    ].map((box) => {
      return _shiftObstacle(box, deltaX);
    });
    const poseBounds = getBoundsClearedOfObstacles({
      bands: restBands,
      initial: returnRectangleToEdges(shiftedCanvas),
      obstacles,
    });
    return getIntersectedStockBounds(bounds, poseBounds);
  }, STOCK_TEXT_CANVAS);
}

function _getStateCaptionBounds(
  slot: WrappedTextSlot,
  index: number,
  personLabelBands: readonly StockObstacleBox[],
  context: Readonly<ReturnLaneContext>,
): StockTextRectangle {
  const laneY = 162 + index * 72;
  const captionBands = getReturnSlotLineBands(slot);
  const staticBoxes = _getStaticLaneObstacles(index, laneY, false);
  return context.timeline.reduce<StockTextRectangle>((bounds, pose) => {
    const lanePose = pose.lanes[index];
    const deltaX = lanePose.x - 180;
    const shiftedPersonText = personLabelBands.map((box) => {
      return {
        xMin: box.xMin + deltaX,
        xMax: box.xMax + deltaX,
        yMin: box.yMin,
        yMax: box.yMax,
      };
    });
    const obstacles = [
      ...staticBoxes,
      ..._getDynamicLaneObstacles(lanePose, context.metrics.personHalf),
      ...shiftedPersonText,
    ];
    const poseBounds = getBoundsClearedOfObstacles({
      bands: captionBands,
      initial: returnRectangleToEdges(STOCK_TEXT_CANVAS),
      obstacles,
    });
    return getIntersectedStockBounds(bounds, poseBounds);
  }, STOCK_TEXT_CANVAS);
}

function _createStateCaptionBase(
  index: number,
  laneY: number,
  context: Readonly<ReturnLaneContext>,
): WrappedTextSlot {
  const referral = context.input.referrals[index];
  const seenTexts = [
    ...new Set(
      context.timeline.map((pose) => {
        return context.input.copy[pose.lanes[index].state];
      }),
    ),
  ];
  return createReturnBaseSlot(
    {
      fieldPath: ["referrals", index, "stateCaption"],
      text: seenTexts[0],
      envelopeTexts: seenTexts.length > 1 ? seenTexts : undefined,
      x: 370,
      y: laneY - 12,
      width: 220,
      fontSize: 12,
      maxLines: 4,
      breakLongWords: true,
    },
    context.theme,
    getReturnSlotDiagnostic({
      theme: context.theme,
      boxNeighbor: referral.attended
        ? createReturnNeighbor(`referrals.${index}.slip`, "sketch.box")
        : undefined,
      shapeNeighbor: createReturnNeighbor(
        `referrals.${index}.divider`,
        "sketch.shape",
      ),
      motionKinds: ["reveal", "travel"],
      motionNeighbor: createReturnNeighbor(
        `referrals.${index}.travel`,
        "motion.travel.easing",
      ),
    }),
  );
}

/** Declares moving person labels and optional state captions for all lanes. */
export function getReturnLaneSlots(
  context: Readonly<ReturnLaneContext>,
): WrappedTextSlot[] {
  return context.input.referrals.flatMap((referral, index) => {
    const laneY = 162 + index * (context.input.showLedger ? 58 : 72);
    const personBase = createReturnBaseSlot(
      {
        fieldPath: ["referrals", index, "personLabel"],
        text: referral.personLabel,
        x: 202,
        y: laneY - 5,
        width: 145,
        fontSize: 12,
        maxLines: 3,
        breakLongWords: true,
      },
      context.theme,
      getReturnSlotDiagnostic({
        theme: context.theme,
        boxNeighbor: createReturnNeighbor(
          `referrals.${index}.slip`,
          "sketch.box",
        ),
        shapeNeighbor: createReturnNeighbor(
          `referrals.${index}.divider`,
          "sketch.shape",
        ),
        motionKinds: ["reveal", "travel"],
        motionNeighbor: createReturnNeighbor(
          `referrals.${index}.travel`,
          "motion.travel.easing",
        ),
      }),
    );
    if (context.input.showLedger) {
      return [
        {
          ...personBase,
          availableBounds: _getPersonLabelBounds(
            personBase,
            index,
            [],
            context,
          ),
        },
      ];
    }
    const captionBase = _createStateCaptionBase(index, laneY, context);
    const captionBands = getReturnSlotLineBands(captionBase);
    const personBands = getReturnSlotLineBands(personBase);
    return [
      {
        ...personBase,
        availableBounds: _getPersonLabelBounds(
          personBase,
          index,
          captionBands,
          context,
        ),
      },
      {
        ...captionBase,
        availableBounds: _getStateCaptionBounds(
          captionBase,
          index,
          personBands,
          context,
        ),
      },
    ];
  });
}
