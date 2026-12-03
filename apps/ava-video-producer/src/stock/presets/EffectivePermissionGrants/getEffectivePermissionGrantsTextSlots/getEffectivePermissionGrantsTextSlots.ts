import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  PERMISSION_ITEM,
  createPermissionNeighbor,
  getEffectivePermissionGrantsTimelineFromTheme,
  getPermissionSlotDiagnostic,
  getPermissionThemeMetrics,
} from "../EffectivePermissionGrantsTextGeometry";
import { getEffectiveRoleFromInput } from "../getEffectiveRoleFromInput";
import { PermissionRoles } from "../PermissionRoles";
import { getPermissionClearanceRelations } from "./getPermissionClearanceRelations";
import { getPermissionObstacleBoxes } from "./getPermissionObstacleBoxes";
import {
  getPermissionUpperSlots,
  type PermissionBuildContext,
  type PermissionSlotSpec,
} from "./getPermissionUpperSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../EffectivePermissionGrants.schema";

type SlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

const CANVAS_EDGES: StockBoundsEdges = {
  left: 0,
  top: 0,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

function _createBaseSlot(
  theme: ResolvedVideoTheme,
  spec: Readonly<PermissionSlotSpec>,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      PERMISSION_ITEM,
      spec.fieldPath,
      spec.text,
      spec.x,
      spec.y,
      spec.width,
      spec.fontSize,
      spec.maxLines,
    ),
    slotId: spec.slotId,
  };
}

function _createClearedSlot(
  context: Readonly<PermissionBuildContext>,
  spec: Readonly<PermissionSlotSpec>,
): WrappedTextSlot {
  const baseSlot = _createBaseSlot(context.theme, spec);
  const motionToken = spec.motionKinds.includes("travel")
    ? "motion.travel.easing"
    : "motion.reveal.easing";
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: CANVAS_EDGES,
      obstacles: getPermissionObstacleBoxes({
        input: context.input,
        timeline: context.timeline,
        metrics: context.metrics,
        isSlotVisible: spec.isSlotVisible,
      }),
    }),
    ...getPermissionSlotDiagnostic({
      theme: context.theme,
      shapeNeighbor: spec.shapeNeighborId
        ? createPermissionNeighbor(spec.shapeNeighborId, "sketch.shape")
        : undefined,
      motionNeighbor: createPermissionNeighbor(
        spec.motionNeighborId,
        motionToken,
      ),
      motionKinds: spec.motionKinds,
    }),
  };
}

function _buildGrantSlots(
  context: Readonly<PermissionBuildContext>,
): WrappedTextSlot[] {
  return context.input.grants.map((grant, index) => {
    return _createClearedSlot(context, {
      slotId: `grants.${index}.label`,
      fieldPath: ["grants", index, "label"],
      text: grant.label,
      x: 255 + index * 90 - 40,
      y: 486,
      width: 80,
      fontSize: 12,
      maxLines: 5,
      isSlotVisible: (pose) => {
        return pose.grants[index].labelVisible;
      },
      shapeNeighborId: `grants.${index}.rail`,
      motionNeighborId: `grants.${index}.climb`,
      motionKinds: ["travel", "reveal"],
    });
  });
}

function _buildOutcomeSlots(
  context: Readonly<PermissionBuildContext>,
): WrappedTextSlot[] {
  const { input } = context;
  const effective = getEffectiveRoleFromInput(input);
  const isAllowed =
    PermissionRoles.rank[effective] >= PermissionRoles.rank[input.requiredRole];
  const verdictKey = isAllowed ? "allowed" : "denied";
  return [
    _createClearedSlot(context, {
      slotId: "result.label",
      fieldPath: ["labels", effective],
      text: input.labels[effective],
      x: 720,
      y: 488,
      width: 185,
      fontSize: 16,
      maxLines: 4,
      isSlotVisible: (pose) => {
        return pose.resultLinkVisible;
      },
      shapeNeighborId: "ladder.result",
      motionNeighborId: "ladder.result",
      motionKinds: ["travel", "reveal"],
    }),
    _createClearedSlot(context, {
      slotId: `labels.${verdictKey}`,
      fieldPath: ["labels", verdictKey],
      text: input.labels[verdictKey],
      x: 55,
      y: 580,
      width: 840,
      fontSize: 18,
      maxLines: 1,
      isSlotVisible: (pose) => {
        return pose.verdictVisible;
      },
      shapeNeighborId: "ladder.result",
      motionNeighborId: "verdict.reveal",
      motionKinds: ["travel", "reveal"],
    }),
  ];
}

/**
 * Declares every painted text slot for `effective-permission-grants` in
 * authored viewBox coordinates, shared by Node preflight and SVG rendering.
 */
export function getEffectivePermissionGrantsTextSlots({
  input,
  theme,
}: Readonly<SlotsOptions>): TextSlot[] {
  const context: PermissionBuildContext = {
    input,
    theme,
    timeline: getEffectivePermissionGrantsTimelineFromTheme(input, theme),
    metrics: getPermissionThemeMetrics(theme),
  };
  const declared: TextSlot[] = [
    ...getPermissionUpperSlots({
      context,
      createClearedSlot: _createClearedSlot,
    }),
    ..._buildGrantSlots(context),
    ..._buildOutcomeSlots(context),
  ];
  return [
    ...withStockTextClearance(
      declared,
      getPermissionClearanceRelations({
        input: context.input,
        timeline: context.timeline,
      }),
    ),
  ];
}
