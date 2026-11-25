import { propEq } from "@avandar/utils";
import {
  createClearedPluginInstallSlot,
  type PluginInstallBuildContext,
} from "./getPluginInstallUtilitySlots";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PluginCapabilityInstall.schema";

function _isAlwaysVisible(): boolean {
  return true;
}

function _buildSocketStatusAndDecisionSlots(
  context: Readonly<PluginInstallBuildContext>,
  isInstall: boolean,
): WrappedTextSlot[] {
  const { input } = context;
  const settledStatusKey = isInstall ? "installed" : "deferred";
  const statusSlots = (["emptySocket", settledStatusKey] as const).map(
    (statusKey) => {
      return createClearedPluginInstallSlot(context, {
        slotId: `copy.${statusKey}`,
        fieldPath: ["copy", statusKey],
        text: input.copy[statusKey],
        x: 500,
        y: 317,
        width: 395,
        fontSize: 12,
        maxLines: 3,
        isSlotVisible: (pose) => {
          return pose.socketStatus === statusKey;
        },
        boxNeighborId: "utility.socket",
        motionNeighborId: "utility.install",
        motionKinds: ["travel", "reveal"],
      });
    },
  );
  return [
    ...statusSlots,
    createClearedPluginInstallSlot(context, {
      slotId: "installation.decisionLabel",
      fieldPath: ["installation", "decisionLabel"],
      text: input.installation.decisionLabel,
      x: 500,
      y: 369,
      width: 395,
      fontSize: 12,
      maxLines: 3,
      isSlotVisible: (pose) => {
        return pose.decisionVisible;
      },
      motionNeighborId: "installation.decision",
      motionKinds: ["reveal"],
    }),
  ];
}

function _buildCategoryLabelSlot(
  context: Readonly<PluginInstallBuildContext>,
  category: Input["categories"][number],
  index: number,
): WrappedTextSlot {
  const isInstall = context.input.installation.choice === "install";
  return createClearedPluginInstallSlot(context, {
    slotId: `categories.${index}.label`,
    fieldPath: ["categories", index, "label"],
    text: category.label,
    x: 500,
    y: 436 + index * 46,
    width: 245,
    fontSize: 12,
    maxLines: 2,
    isSlotVisible: _isAlwaysVisible,
    shapeNeighborId: isInstall ? `categories.${index}.ruler` : undefined,
    motionNeighborId: isInstall ? "tallies.reveal" : undefined,
    motionKinds: ["reveal"],
  });
}

function _buildCategoryCountSlot(
  context: Readonly<PluginInstallBuildContext>,
  category: Input["categories"][number],
  index: number,
): WrappedTextSlot {
  const count = context.input.records.filter(
    propEq("categoryId", category.id),
  ).length;
  return createClearedPluginInstallSlot(context, {
    slotId: `categories.${index}.count`,
    fieldPath: ["categories", index],
    text: String(count),
    x: 910,
    y: 436 + index * 46,
    width: 35,
    fontSize: 14,
    maxLines: 1,
    isSlotVisible: (pose) => {
      return pose.talliesVisible;
    },
    shapeNeighborId: `categories.${index}.ruler`,
    motionNeighborId: "tallies.reveal",
    motionKinds: ["reveal"],
  });
}

/**
 * Declares socket status, decision, result-footer, and category tally slots
 * for `plugin-capability-install`.
 */
export function getPluginInstallCategorySlots(
  context: Readonly<PluginInstallBuildContext>,
): WrappedTextSlot[] {
  const { input } = context;
  const isInstall = input.installation.choice === "install";
  const resultSlots = isInstall
    ? [
        createClearedPluginInstallSlot(context, {
          slotId: "copy.result",
          fieldPath: ["copy", "result"],
          text: input.copy.result,
          x: 55,
          y: 557,
          width: 840,
          fontSize: 12,
          maxLines: 1,
          isSlotVisible: (pose) => {
            return pose.talliesVisible;
          },
          boxNeighborId: "counting.stencil",
          shapeNeighborId: "categories.0.ruler",
          motionNeighborId: "tallies.reveal",
          motionKinds: ["reveal"],
        }),
      ]
    : [];
  const categorySlots = input.categories.flatMap((category, index) => {
    const labelSlot = _buildCategoryLabelSlot(context, category, index);
    return isInstall
      ? [labelSlot, _buildCategoryCountSlot(context, category, index)]
      : [labelSlot];
  });
  return [
    ..._buildSocketStatusAndDecisionSlots(context, isInstall),
    ...resultSlots,
    ...categorySlots,
  ];
}
