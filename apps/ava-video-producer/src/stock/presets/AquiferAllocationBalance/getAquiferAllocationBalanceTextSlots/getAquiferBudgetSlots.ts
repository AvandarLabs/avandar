import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  AQUIFER_ITEM,
  createAquiferNeighbor,
  getAquiferSlotDiagnostic,
  type AquiferFramePose,
  type AquiferThemeMetrics,
} from "../AquiferAllocationBalanceTextGeometry";
import { createAquiferOwnershipKeySlot } from "./createAquiferOwnershipKeySlot";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../AquiferAllocationBalance.schema";

/** Shared theme, timeline, and scaled stroke metrics for Aquifer builders. */
export type AquiferBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly AquiferFramePose[];
  metrics: Readonly<AquiferThemeMetrics>;
};

type BudgetTermSpec = {
  owner: string;
  keyNumber: number | undefined;
  label: string;
  labelPath: ReadonlyArray<string | number>;
  value: number;
  valuePath: ReadonlyArray<string | number>;
};

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

function _getRow0TermSpecs(input: Readonly<Input>): BudgetTermSpec[] {
  const { copy, aquifer, flows } = input;
  return [
    {
      owner: "initial",
      keyNumber: undefined,
      label: copy.initial,
      labelPath: ["copy", "initial"],
      value: aquifer.initialM3,
      valuePath: ["aquifer", "initialM3"],
    },
    {
      owner: "recharge",
      keyNumber: 1,
      label: copy.recharge,
      labelPath: ["copy", "recharge"],
      value: flows.rechargeM3,
      valuePath: ["flows", "rechargeM3"],
    },
    {
      owner: "natural",
      keyNumber: 3,
      label: copy.naturalOutflow,
      labelPath: ["copy", "naturalOutflow"],
      value: flows.naturalOutflowM3,
      valuePath: ["flows", "naturalOutflowM3"],
    },
    {
      owner: "approved",
      keyNumber: 2,
      label: copy.approved,
      labelPath: ["copy", "approved"],
      value: flows.approvedWithdrawalM3,
      valuePath: ["flows", "approvedWithdrawalM3"],
    },
  ];
}

function _getRow1TermSpecs(input: Readonly<Input>): BudgetTermSpec[] {
  const { copy, aquifer, flows } = input;
  const final =
    aquifer.initialM3 +
    flows.rechargeM3 -
    flows.naturalOutflowM3 -
    flows.approvedWithdrawalM3;
  return [
    {
      owner: "final",
      keyNumber: undefined,
      label: copy.final,
      labelPath: ["copy", "final"],
      value: final,
      valuePath: ["flows"],
    },
    {
      owner: "requested",
      keyNumber: undefined,
      label: copy.requested,
      labelPath: ["copy", "requested"],
      value: flows.requestedWithdrawalM3,
      valuePath: ["flows", "requestedWithdrawalM3"],
    },
    ...(input.showUnallocatedRequest
      ? [
          {
            owner: "unallocated",
            keyNumber: 4,
            label: copy.unallocated,
            labelPath: ["copy", "unallocated"],
            value: flows.requestedWithdrawalM3 - flows.approvedWithdrawalM3,
            valuePath: ["flows"],
          },
        ]
      : []),
  ];
}

function _finalizeTermTextSlot(
  theme: ResolvedVideoTheme,
  baseSlot: WrappedTextSlot,
  obstacles: readonly StockObstacleBox[],
  boxNeighborId: string | undefined,
): WrappedTextSlot {
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...getAquiferSlotDiagnostic({
      theme,
      boxNeighbor: boxNeighborId
        ? createAquiferNeighbor(boxNeighborId, "sketch.box")
        : undefined,
      shapeNeighbor: createAquiferNeighbor("ownership.badge", "sketch.shape"),
    }),
  };
}

function _createTermLabelBase(
  theme: ResolvedVideoTheme,
  term: Readonly<BudgetTermSpec>,
  columnX: number,
  rowY: number,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      AQUIFER_ITEM,
      term.labelPath,
      term.label,
      32 + columnX,
      435 + rowY,
      210,
      12,
      3,
    ),
    slotId: `budget.${term.owner}.label`,
  };
}

function _createTermValueBase(
  theme: ResolvedVideoTheme,
  term: Readonly<BudgetTermSpec>,
  columnX: number,
  rowY: number,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      AQUIFER_ITEM,
      term.valuePath,
      String(term.value),
      (term.keyNumber ? 64 : 32) + columnX,
      488 + rowY,
      term.keyNumber ? 178 : 210,
      12,
      1,
    ),
    slotId: `budget.${term.owner}.value`,
  };
}

function _buildBudgetTermSlots(
  context: Readonly<AquiferBuildContext>,
  term: Readonly<BudgetTermSpec>,
  index: number,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  const { input, theme } = context;
  const columnX = (index % 4) * 232;
  const rowY = Math.floor(index / 4) * 75;
  const boxNeighborId =
    term.owner === "initial"
      ? input.showUnallocatedRequest
        ? "unallocated.bar"
        : "request.boundary"
      : undefined;
  const labelBase = _createTermLabelBase(theme, term, columnX, rowY);
  const valueBase = _createTermValueBase(theme, term, columnX, rowY);
  return [
    ...(term.keyNumber
      ? [
          createAquiferOwnershipKeySlot(context, {
            slotId: `budget.${term.owner}.key`,
            fieldPath: term.labelPath,
            keyNumber: term.keyNumber,
            cx: 42 + columnX,
            cy: 484 + rowY,
          }),
        ]
      : []),
    _finalizeTermTextSlot(theme, labelBase, obstacles, boxNeighborId),
    _finalizeTermTextSlot(theme, valueBase, obstacles, boxNeighborId),
  ];
}

/** Declares budget label, value, and ownership-key slots for Aquifer. */
export function getAquiferBudgetSlots(
  context: Readonly<AquiferBuildContext>,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  const specs = [
    ..._getRow0TermSpecs(context.input),
    ..._getRow1TermSpecs(context.input),
  ];
  return specs.flatMap((term, index) => {
    return _buildBudgetTermSlots(context, term, index, obstacles);
  });
}
