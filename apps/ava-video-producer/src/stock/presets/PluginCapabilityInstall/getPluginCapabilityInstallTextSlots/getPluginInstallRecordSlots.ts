import { propEq } from "@avandar/utils";
import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  PLUGIN_INSTALL_ITEM,
  PLUGIN_UNIT_HALF_STROKE,
  createPluginInstallNeighbor,
  getPluginInstallSlotDiagnostic,
} from "../PluginCapabilityInstallTextGeometry";
import { getPluginInstallObstacleBoxes } from "./getPluginInstallObstacleBoxes";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { PluginInstallBuildContext } from "./getPluginInstallUtilitySlots";

function _isAlwaysVisible(): boolean {
  return true;
}

function _getCardInnerRect(
  baseSlot: WrappedTextSlot,
  rowY: number,
  radius: number,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 420,
    height: 47,
    radius,
    stroke: PLUGIN_UNIT_HALF_STROKE,
    top: rowY,
  });
  return {
    x: 45 + PLUGIN_UNIT_HALF_STROKE + inset,
    y: rowY + PLUGIN_UNIT_HALF_STROKE,
    width: Math.max(0.01, 420 - (PLUGIN_UNIT_HALF_STROKE + inset) * 2),
    height: 47 - PLUGIN_UNIT_HALF_STROKE * 2,
  };
}

function _getStencilInnerRect(
  baseSlot: WrappedTextSlot,
  recordCount: number,
  radius: number,
): StockTextRectangle {
  const stencilHeight = recordCount * 48 + 7;
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 225,
    height: stencilHeight,
    radius,
    stroke: PLUGIN_UNIT_HALF_STROKE,
    top: 148,
  });
  return {
    x: 244 + PLUGIN_UNIT_HALF_STROKE + inset,
    y: 148 + PLUGIN_UNIT_HALF_STROKE,
    width: Math.max(0.01, 225 - (PLUGIN_UNIT_HALF_STROKE + inset) * 2),
    height: stencilHeight - PLUGIN_UNIT_HALF_STROKE * 2,
  };
}

function _getRecordDiagnostic(
  context: Readonly<PluginInstallBuildContext>,
  recordIndex: number,
): ReturnType<typeof getPluginInstallSlotDiagnostic> {
  const isInstall = context.input.installation.choice === "install";
  return getPluginInstallSlotDiagnostic({
    theme: context.theme,
    boxNeighbor: createPluginInstallNeighbor(
      `records.${recordIndex}.card`,
      "sketch.box",
    ),
    motionNeighbor: isInstall
      ? createPluginInstallNeighbor("counting.stencil", "motion.reveal.easing")
      : undefined,
    motionKinds: ["reveal"],
  });
}

function _getRecordIdBounds(
  context: Readonly<PluginInstallBuildContext>,
  baseSlot: WrappedTextSlot,
  rowY: number,
): StockTextRectangle {
  const { input, timeline, metrics } = context;
  const card = _getCardInnerRect(baseSlot, rowY, metrics.recordCornerRadius);
  const stencilObstacles = getPluginInstallObstacleBoxes({
    input,
    timeline,
    metrics,
    isSlotVisible: _isAlwaysVisible,
    includeRecordCards: false,
    includeCountingStencil: true,
    includeSocketAndUtility: false,
  });
  return getBoundsClearedOfObstacles({
    bands: getStockSlotLineBounds(baseSlot),
    initial: {
      left: card.x,
      top: card.y,
      right: card.x + card.width,
      bottom: card.y + card.height,
    },
    obstacles: [
      { xMin: 50, xMax: 56, yMin: rowY + 11, yMax: rowY + 17 },
      ...stencilObstacles,
    ],
  });
}

function _buildRecordIdSlot(
  context: Readonly<PluginInstallBuildContext>,
  recordIndex: number,
): WrappedTextSlot {
  const rowY = 153 + recordIndex * 48;
  const baseSlot = getStockLabelSlot(
    context.theme,
    PLUGIN_INSTALL_ITEM,
    ["records", recordIndex, "id"],
    context.input.records[recordIndex].id,
    63,
    rowY + 12,
    180,
    12,
    3,
  );
  return {
    ...baseSlot,
    availableBounds: _getRecordIdBounds(context, baseSlot, rowY),
    ..._getRecordDiagnostic(context, recordIndex),
  };
}

function _buildRecordCategorySlot(
  context: Readonly<PluginInstallBuildContext>,
  recordIndex: number,
): WrappedTextSlot {
  const { input, theme, metrics } = context;
  const record = input.records[recordIndex];
  const categoryIndex = Math.max(
    0,
    input.categories.findIndex(propEq("id", record.categoryId)),
  );
  const rowY = 153 + recordIndex * 48;
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      PLUGIN_INSTALL_ITEM,
      ["categories", categoryIndex, "label"],
      input.categories[categoryIndex].label,
      250,
      rowY + 12,
      205,
      12,
      3,
    ),
    slotId: `records.${recordIndex}.categoryLabel`,
  };
  const card = _getCardInnerRect(baseSlot, rowY, metrics.recordCornerRadius);
  const stencil = _getStencilInnerRect(
    baseSlot,
    input.records.length,
    metrics.stencilCornerRadius,
  );
  return {
    ...baseSlot,
    availableBounds:
      input.installation.choice === "install"
        ? getIntersectedStockBounds(card, stencil)
        : card,
    ..._getRecordDiagnostic(context, recordIndex),
  };
}

/**
 * Declares retained source-record ID and category-label slots with additive
 * card and counting-stencil corner insets.
 */
export function getPluginInstallRecordSlots(
  context: Readonly<PluginInstallBuildContext>,
): WrappedTextSlot[] {
  return context.input.records.flatMap((_record, index) => {
    const categorySlot = _buildRecordCategorySlot(context, index);
    return context.input.showRecordIds
      ? [_buildRecordIdSlot(context, index), categorySlot]
      : [categorySlot];
  });
}
