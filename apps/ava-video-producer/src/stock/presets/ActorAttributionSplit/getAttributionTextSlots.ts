import { propEq } from "@avandar/utils";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import {
  getStockLabelSlot,
  getStockTextPaint,
  withStockTextClearance,
} from "../../primitives/stockTextSlots";
import { getChartMotionProgressBounds } from "../legacy/getChartCounterRange";
import { AttributionGeometry } from "./AttributionGeometry";
import { STAMP_CORNER } from "./attributionShape";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "./ActorAttributionSplit.schema";

/**
 * Complete intrinsic labels, including every separately recorded account copy.
 */
export function getAttributionTextSlots(
  context: StockTextSlotContext<Input>,
): readonly TextSlot[] {
  const { input } = context;
  const slots = [
    ..._getCopySlots(context),
    ..._getCollaboratorSlots(context),
    _getStampSlot(
      context,
      input.accounts.findIndex(propEq("id", input.sharedAccountId)),
      "accounts.shared.label",
      false,
    ),
    ..._getEventSlots(context),
  ];
  const cleared = withStockTextClearance(slots, [
    { slotId: "copy.shared", below: ["copy.individual"] },
    { slotId: "copy.individual", above: ["copy.shared"] },
    { slotId: "collaborators.1.label", below: ["copy.choice"] },
    { slotId: "copy.choice", above: ["collaborators.1.label"] },
    { slotId: "copy.example", above: ["copy.historyLimit", "copy.choice"] },
    { slotId: "copy.historyLimit", below: ["copy.example"] },
  ]);
  return _withSharedStampClearance(cleared, context);
}
const COPY_LABELS = [
  ["ledger", 555, 42, 350, 14, 4, { x: 555, y: 0, width: 360, height: 109.5 }],
  [
    "shared",
    45,
    40,
    430,
    14,
    3,
    {
      x: 0,
      y: 0,
      width: 555,
      height:
        AttributionGeometry.collaboratorY(0) -
        AttributionGeometry.actorCircle.r -
        0.5,
    },
  ],
  [
    "individual",
    45,
    100,
    430,
    14,
    3,
    {
      x: 0,
      y: 0,
      width: 555,
      height:
        AttributionGeometry.collaboratorY(0) -
        AttributionGeometry.actorCircle.r -
        0.5,
    },
  ],
  ["choice", 45, 449, 440, 12, 3, { x: 0, y: 0, width: 299.5, height: 575 }],
  [
    "historyLimit",
    555,
    500,
    350,
    14,
    4,
    { x: 555, y: 475.5, width: 405, height: 124.5 },
  ],
  [
    "example",
    45,
    575,
    870,
    12,
    2,
    { x: 0, y: 550.5, width: 960, height: 49.5 },
  ],
] as const;

function _getCopySlots({
  input,
  theme,
}: StockTextSlotContext<Input>): WrappedTextSlot[] {
  return COPY_LABELS.map(([key, x, y, width, size, lines, availableBounds]) => {
    return {
      ...getStockLabelSlot(
        theme,
        "actor-attribution-split",
        ["copy", key],
        input.copy[key],
        x,
        y,
        width,
        size,
        lines,
      ),
      availableBounds,
      unsupportedGeometry: theme.semantic.sketch.box.roughness
        ? "rough-shape"
        : undefined,
    };
  });
}
function _getStampSlot(
  { input, theme }: StockTextSlotContext<Input>,
  accountIndex: number,
  slotId: string,
  imprint: boolean,
): WrappedTextSlot {
  const account = input.accounts[accountIndex];
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const geometry = imprint
    ? AttributionGeometry.imprint
    : AttributionGeometry.stamp;
  const radius = Math.min(
    scales.corner(imprint ? 5 : STAMP_CORNER),
    geometry.width / 2,
    geometry.height / 2,
  );
  const label = getStockLabelSlot.bind(null, theme, "actor-attribution-split");
  return {
    ...label(
      ["accounts", accountIndex, "label"],
      account.label,
      geometry.textX,
      geometry.textY,
      geometry.textWidth,
      12,
      imprint ? 2 : 3,
    ),
    slotId,
    availableBounds: {
      x: radius + 0.5,
      y: imprint ? -8.5 : 0.5,
      width: geometry.width - 2 * radius - 1,
      height: geometry.height - 1,
    },
    unsupportedGeometry: theme.semantic.sketch.box.roughness
      ? "rough-shape"
      : undefined,
  };
}
function _getEventSlots(
  context: StockTextSlotContext<Input>,
): WrappedTextSlot[] {
  const { input } = context;
  return input.events.flatMap((event, index) => {
    const person = input.collaborators.find(
      propEq("id", event.collaboratorId),
    )!;
    const accountIndex = input.accounts.findIndex(
      propEq(
        "id",
        event.phase === "shared"
          ? input.sharedAccountId
          : person.individualAccountId,
      ),
    );
    return [
      _getEventLabel(context, index),
      _getStampSlot(context, accountIndex, `events.${index}.account`, true),
    ];
  });
}

function _withSharedStampClearance(
  slots: readonly TextSlot[],
  { theme }: StockTextSlotContext<Input>,
): readonly TextSlot[] {
  const progress = getChartMotionProgressBounds(theme, "travel");
  const bottom =
    245 + 245 * progress.maximum + AttributionGeometry.stamp.height + 0.5;
  return slots.map((slot) => {
    const paint =
      slot.slotId === "copy.example" ? getStockTextPaint(slot) : undefined;
    if (
      !paint ||
      !slot.availableBounds ||
      paint.xMax <= 299.5 ||
      paint.xMin >= 515.5
    ) {
      return slot;
    }
    const region = slot.availableBounds;
    const y = Math.max(region.y, bottom);
    return {
      ...slot,
      availableBounds: { ...region, y, height: region.y + region.height - y },
    };
  });
}

function _getCollaboratorSlots(
  context: StockTextSlotContext<Input>,
): WrappedTextSlot[] {
  const { input } = context;
  return input.collaborators.flatMap((person, index) => {
    const accountIndex = input.accounts.findIndex(
      propEq("id", person.individualAccountId),
    );
    return [
      _getCollaboratorLabel(context, index),
      _getStampSlot(
        context,
        accountIndex,
        `collaborators.${index}.account`,
        false,
      ),
    ];
  });
}
function _getCollaboratorLabel(
  { input, theme }: StockTextSlotContext<Input>,
  index: number,
): WrappedTextSlot {
  const y = AttributionGeometry.collaboratorY(index);
  const bodyBottom =
    y + 50 + (theme.semantic.stroke.emphasis * theme.semantic.stroke.scale) / 2;
  const label = getStockLabelSlot.bind(null, theme, "actor-attribution-split");
  return {
    ...label(
      ["collaborators", index, "label"],
      input.collaborators[index].label,
      45,
      y + 67,
      225,
      12,
      3,
    ),
    availableBounds: {
      x: 0,
      y: bodyBottom,
      width: 299.5,
      height:
        (index
          ? 449
          : AttributionGeometry.collaboratorY(1) -
            AttributionGeometry.actorCircle.r -
            0.5) - bodyBottom,
    },
    unsupportedGeometry: theme.semantic.sketch.shape.roughness
      ? "rough-shape"
      : undefined,
  };
}

function _getEventLabel(
  { input, theme }: StockTextSlotContext<Input>,
  index: number,
): WrappedTextSlot {
  const label = getStockLabelSlot.bind(null, theme, "actor-attribution-split");
  return {
    ...label(
      ["events", index, "label"],
      input.events[index].label,
      575,
      AttributionGeometry.eventLabelY(index),
      320,
      12,
      3,
    ),
    availableBounds: {
      x: 555.5,
      y: index ? AttributionGeometry.eventStampY(index - 1) + 34.5 : 110.5,
      width: 359,
      height: index ? 38 : 50,
    },
    unsupportedGeometry: theme.semantic.sketch.box.roughness
      ? "rough-shape"
      : undefined,
  };
}
