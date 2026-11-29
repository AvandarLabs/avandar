import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import {
  SUPPORT_ITEM,
  SUPPORT_UNIT_HALF_STROKE,
  createSupportBounds,
  createSupportNeighbor,
  getSupportSlotDiagnostic,
  getSupportThemeMetrics,
  getSupportTimelineFromTheme,
  type SupportThemeMetrics,
} from "../SupportRequestTextGeometry";
import {
  getSupportLowerSceneSlots,
  type SupportBuildContext,
} from "./getSupportLowerSceneSlots";
import { getSupportObstacleClearedBounds } from "./getSupportObstacleClearedBounds";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SupportRequestResponse.schema";

type SlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

type BubbleSpec = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  boxX: number;
  textX: number;
  neighborId: string;
};

const CANVAS_EDGES = {
  left: 0,
  top: 0,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _createBubbleSlot(
  theme: ResolvedVideoTheme,
  metrics: Readonly<SupportThemeMetrics>,
  spec: Readonly<BubbleSpec>,
): WrappedTextSlot {
  const baseSlot = getStockLabelSlot(
    theme,
    SUPPORT_ITEM,
    spec.fieldPath,
    spec.text,
    spec.textX,
    86,
    350,
    18,
    4,
  );
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 390,
    height: 126,
    radius: metrics.panelRadius,
    stroke: SUPPORT_UNIT_HALF_STROKE,
    top: 55,
  });
  return {
    ...baseSlot,
    availableBounds: createSupportBounds({
      left: spec.boxX + SUPPORT_UNIT_HALF_STROKE + inset,
      top: 55 + SUPPORT_UNIT_HALF_STROKE,
      right: spec.boxX + 390 - SUPPORT_UNIT_HALF_STROKE - inset,
      bottom: 181 - SUPPORT_UNIT_HALF_STROKE,
    }),
    ...getSupportSlotDiagnostic({
      theme,
      boxNeighbor: createSupportNeighbor(spec.neighborId, "sketch.box"),
      motionNeighbor: createSupportNeighbor(
        spec.neighborId,
        "motion.reveal.easing",
      ),
      motionKinds: ["reveal"],
    }),
  };
}

function _createTaskSlot(
  context: Readonly<SupportBuildContext>,
): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const baseSlot = getStockLabelSlot(
    theme,
    SUPPORT_ITEM,
    ["task", "label"],
    input.task.label,
    320,
    238,
    290,
    16,
    3,
  );
  return {
    ...baseSlot,
    availableBounds: getSupportObstacleClearedBounds({
      slot: baseSlot,
      initial: CANVAS_EDGES,
      timeline,
      metrics,
      isSlotVisible: (pose) => {
        return pose.worktableVisible;
      },
      includeBubbles: true,
      includeStaticFurniture: true,
      includeParticipants: true,
    }),
    ...getSupportSlotDiagnostic({
      theme,
      boxNeighbor: createSupportNeighbor("task.body", "sketch.box"),
      shapeNeighbor: createSupportNeighbor("words.tail", "sketch.shape"),
      motionNeighbor: createSupportNeighbor(
        "participants.join",
        "motion.travel.easing",
      ),
    }),
  };
}

function _createColleagueSlot(
  context: Readonly<SupportBuildContext>,
): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const baseSlot = getStockLabelSlot(
    theme,
    SUPPORT_ITEM,
    ["people", "colleague"],
    input.people.colleague,
    700,
    200,
    200,
    20,
    4,
  );
  return {
    ...baseSlot,
    availableBounds: getSupportObstacleClearedBounds({
      slot: baseSlot,
      initial: CANVAS_EDGES,
      timeline,
      metrics,
      isSlotVisible: (pose) => {
        return pose.participantsVisible;
      },
      includeBubbles: true,
      includeStaticFurniture: true,
      includeParticipants: true,
    }),
    ...getSupportSlotDiagnostic({
      theme,
      boxNeighbor: createSupportNeighbor("response.bubble", "sketch.box"),
      shapeNeighbor: createSupportNeighbor("response.tail", "sketch.shape"),
      motionNeighbor: createSupportNeighbor(
        "participants.join",
        "motion.travel.easing",
      ),
    }),
  };
}

function _buildClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const isJoins = input.response.state === "joins";
  const sharedIds = isJoins ? ["labels.shared"] : [];
  return [
    { slotId: "task.label", right: ["people.colleague"] },
    { slotId: "people.colleague", left: ["task.label"] },
    {
      slotId: "people.requester",
      right: ["labels.ownedBy", "labels.open", ...sharedIds],
      below: ["labels.example"],
    },
    {
      slotId: "labels.ownedBy",
      left: ["people.requester"],
      right: sharedIds,
      below: ["labels.open", "labels.example"],
    },
    {
      slotId: "labels.open",
      left: ["people.requester"],
      above: ["labels.ownedBy"],
      below: ["labels.example"],
    },
    ...(isJoins
      ? [
          {
            slotId: "labels.shared",
            left: ["people.requester", "labels.ownedBy"],
            below: ["labels.example"],
          },
        ]
      : []),
    {
      slotId: "labels.example",
      above: [
        "people.requester",
        "labels.ownedBy",
        "labels.open",
        ...sharedIds,
      ],
    },
  ];
}

/**
 * Declares every painted text slot for `support-request-response` in authored
 * viewBox coordinates, shared by Node preflight and SVG rendering.
 */
export function getSupportRequestResponseTextSlots({
  input,
  theme,
}: Readonly<SlotsOptions>): TextSlot[] {
  const metrics = getSupportThemeMetrics(theme);
  const timeline = getSupportTimelineFromTheme(input, theme);
  const context: SupportBuildContext = { input, theme, timeline, metrics };
  const declared: TextSlot[] = [
    _createBubbleSlot(theme, metrics, {
      fieldPath: ["requestText"],
      text: input.requestText,
      boxX: 60,
      textX: 80,
      neighborId: "request.bubble",
    }),
    _createBubbleSlot(theme, metrics, {
      fieldPath: ["response", "text"],
      text: input.response.text,
      boxX: 510,
      textX: 530,
      neighborId: "response.bubble",
    }),
    _createTaskSlot(context),
    _createColleagueSlot(context),
    ...getSupportLowerSceneSlots(context),
  ];
  return [...withStockTextClearance(declared, _buildClearanceRelations(input))];
}
