import {
  controls,
  RESTRICTION_MESSAGE,
} from "../EffectivePermissionGrants.controls";
import { PermissionRoles } from "../PermissionRoles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../EffectivePermissionGrants.schema";
import type {
  PermissionFramePose,
  PermissionThemeMetrics,
} from "../EffectivePermissionGrantsTextGeometry";

/** Shared context for `effective-permission-grants` slot builders. */
export type PermissionBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly PermissionFramePose[];
  metrics: PermissionThemeMetrics;
};

/** Specification for one cleared `effective-permission-grants` text slot. */
export type PermissionSlotSpec = {
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  isSlotVisible: (pose: Readonly<PermissionFramePose>) => boolean;
  shapeNeighborId?: string;
  motionNeighborId: string;
  motionKinds: ReadonlyArray<"travel" | "reveal">;
};

type UpperSlotsOptions = {
  context: Readonly<PermissionBuildContext>;
  createClearedSlot: (
    context: Readonly<PermissionBuildContext>,
    spec: Readonly<PermissionSlotSpec>,
  ) => WrappedTextSlot;
};

function _isAlwaysVisible(): boolean {
  return true;
}

function _buildRestrictedSlot(
  options: Readonly<UpperSlotsOptions>,
): WrappedTextSlot[] {
  const { context, createClearedSlot } = options;
  if (!context.input.restricted) {
    return [];
  }
  return [
    createClearedSlot(context, {
      slotId: "restricted.notice",
      fieldPath: ["restricted"],
      text: RESTRICTION_MESSAGE.message,
      x: 55,
      y: 112,
      width: 620,
      fontSize: 14,
      maxLines: 2,
      isSlotVisible: _isAlwaysVisible,
      shapeNeighborId: "ranks.admin",
      motionNeighborId: "grants.climb",
      motionKinds: ["travel", "reveal"],
    }),
  ];
}

function _buildHeadingSlots(
  options: Readonly<UpperSlotsOptions>,
): WrappedTextSlot[] {
  const { context, createClearedSlot } = options;
  return [
    createClearedSlot(context, {
      slotId: "labels.resource",
      fieldPath: ["labels", "resource"],
      text: context.input.labels.resource,
      x: 55,
      y: 55,
      width: 820,
      fontSize: 20,
      maxLines: 2,
      isSlotVisible: _isAlwaysVisible,
      shapeNeighborId: "ranks.admin",
      motionNeighborId: "grants.climb",
      motionKinds: ["travel", "reveal"],
    }),
    createClearedSlot(context, {
      slotId: "requiredRole.label",
      fieldPath: ["requiredRole"],
      text: controls[2].label.message,
      x: 700,
      y: 115,
      width: 205,
      fontSize: 12,
      maxLines: 2,
      isSlotVisible: _isAlwaysVisible,
      shapeNeighborId: "ladder.notch",
      motionNeighborId: "ladder.result",
      motionKinds: ["travel", "reveal"],
    }),
    ..._buildRestrictedSlot(options),
  ];
}

/** Declares heading and rank text slots for `effective-permission-grants`. */
export function getPermissionUpperSlots(
  options: Readonly<UpperSlotsOptions>,
): WrappedTextSlot[] {
  const { context, createClearedSlot } = options;
  const ranks = PermissionRoles.values.map((role) => {
    return createClearedSlot(context, {
      slotId: `labels.${role}`,
      fieldPath: ["labels", role],
      text: context.input.labels[role],
      x: 55,
      y: 440 - PermissionRoles.rank[role] * 90 + 5,
      width: 145,
      fontSize: 14,
      maxLines: 5,
      isSlotVisible: _isAlwaysVisible,
      shapeNeighborId: `ranks.${role}`,
      motionNeighborId: "grants.climb",
      motionKinds: ["travel", "reveal"],
    });
  });
  return [..._buildHeadingSlots(options), ...ranks];
}
