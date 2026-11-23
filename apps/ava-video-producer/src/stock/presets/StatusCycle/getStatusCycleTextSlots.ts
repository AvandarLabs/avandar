import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { getStatusTimelineGeometry } from "../../graphics-interface/StatusCycle/getStatusTimelineGeometry";
import { STATE_SIZE } from "../../graphics-interface/StatusCycle/StatusCycle.constants";
import { getInterfaceCounterEnvelope } from "../legacy/getInterfaceCounterEnvelope";
import {
  getInterfaceHeaderSlots,
  getInterfaceTextSlot,
} from "../legacy/getInterfaceTextSlot";
import { getInterfaceTextSlotsWithClearance } from "../legacy/getInterfaceTextSlotsWithClearance";
import { LEGACY_DISPLAY_COPY } from "../legacy/legacyDisplayCopy";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { InterfaceTextClearance } from "../legacy/getInterfaceTextSlotsWithClearance";
import type { StatusCycleInput } from "./StatusCycle.schema";

/** Reserves every active and timeline state, fixed copy and progress value. */
export function getStatusCycleTextSlots(
  context: StockTextSlotContext<StatusCycleInput>,
): readonly SingleLineTextSlot[] {
  return getInterfaceTextSlotsWithClearance(
    _getAuthoredSlots(context),
    _getClearances(context.input),
  );
}

function _getAuthoredSlots({
  input,
  theme,
}: StockTextSlotContext<StatusCycleInput>): readonly SingleLineTextSlot[] {
  const item = "status-cycle";
  const copy = LEGACY_DISPLAY_COPY[item];
  const unsupportedGeometry = theme.semantic.sketch.box.roughness
    ? ("rough-pill" as const)
    : undefined;

  const summaryTop = input.showProgress
    ? 369
    : 323 + (theme.semantic.stroke.outline * theme.semantic.stroke.scale) / 2;
  const percent = _getProgressSlot(theme, unsupportedGeometry, summaryTop);
  return [
    ...getInterfaceHeaderSlots({
      item,
      theme,
      descriptor: copy.statusCycle,
      name: "statusCycle",
      pill: { descriptor: copy.exampleState, name: "exampleState" },
      bottom:
        157 -
        (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2,
    }),
    ...input.states.flatMap((state, index) => {
      return [
        _getLabelSlot(theme, index, state, unsupportedGeometry),
        _getDetailSlot(theme, index, state, unsupportedGeometry),
        _getTimelineSlot(theme, index, state, input.states.length),
      ];
    }),
    _getRunStatusSlot(theme, copy, unsupportedGeometry),
    _getSampleTaskSlot(theme, copy, unsupportedGeometry, summaryTop),
    {
      ...percent,
      envelopeTexts: getInterfaceCounterEnvelope({
        slot: percent,
        theme,
        maximum: 100,
        kind: "travel",
        unit: "%",
      }),
    },
  ];
}

function _getProgressSlot(
  theme: ResolvedVideoTheme,
  unsupportedGeometry: SingleLineTextSlot["unsupportedGeometry"],
  summaryTop: number,
): SingleLineTextSlot {
  return getInterfaceTextSlot({
    item: "status-cycle",
    theme,
    unsupportedGeometry,
    slotId: "progress",
    fieldPath: ["states"],
    text: "100%",
    roleName: "footnote",
    x: 748,
    y: 408,
    anchor: "end",
    width: 536,
    availableBounds: {
      x: 212,
      y: summaryTop,
      width: 536,
      height:
        450 -
        summaryTop -
        (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2,
    },
  });
}

function _getLabelSlot(
  theme: ResolvedVideoTheme,
  index: number,
  state: StatusCycleInput["states"][number],
  unsupportedGeometry: SingleLineTextSlot["unsupportedGeometry"],
): SingleLineTextSlot {
  return getInterfaceTextSlot({
    item: "status-cycle",
    theme,
    unsupportedGeometry,
    slotId: `states.${index}.label`,
    fieldPath: ["states", index, "label"],
    text: state.label,
    roleName: "title",
    size: STATE_SIZE,
    x: 338,
    y: 277,
    width: 398,
    availableBounds: {
      x: 338,
      y:
        157 +
        (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2,
      width: 410,
      height:
        206 -
        (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2,
    },
    classicReference: { fontId: "arial", fontSize: 37 },
    classicValidation: undefined,
  });
}

function _getDetailSlot(
  theme: ResolvedVideoTheme,
  index: number,
  state: StatusCycleInput["states"][number],
  unsupportedGeometry: SingleLineTextSlot["unsupportedGeometry"],
): SingleLineTextSlot {
  return getInterfaceTextSlot({
    item: "status-cycle",
    theme,
    unsupportedGeometry,
    slotId: `states.${index}.detail`,
    fieldPath: ["states", index, "detail"],
    text: state.detail,
    roleName: "label",
    x: 338,
    y: 310,
    width: 398,
    availableBounds: {
      x: 338,
      y:
        157 +
        (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2,
      width: 410,
      height:
        206 -
        (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2,
    },
    classicReference: { fontId: "arial", fontSize: 18 },
    classicValidation: undefined,
  });
}

function _getTimelineSlot(
  theme: ResolvedVideoTheme,
  index: number,
  state: StatusCycleInput["states"][number],
  total: number,
): SingleLineTextSlot {
  const geometry = getStatusTimelineGeometry(index);
  const x = geometry.textX;
  const top =
    450 +
    (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2;
  const width =
    index < total - 1
      ? geometry.connectorX -
        x -
        (theme.semantic.stroke.hairline * theme.semantic.stroke.scale) / 2
      : 960 - x;
  return getInterfaceTextSlot({
    item: "status-cycle",
    theme,
    slotId: `states.${index}.timeline`,
    fieldPath: ["states", index, "label"],
    text: state.label,
    roleName: "secondary",
    x,
    y: 516,
    width,
    availableBounds: {
      x,
      y: top,
      width,
      height: 600 - top,
    },
    unsupportedGeometry: undefined,
  });
}

function _getRunStatusSlot(
  theme: ResolvedVideoTheme,
  copy: (typeof LEGACY_DISPLAY_COPY)["status-cycle"],
  unsupportedGeometry: SingleLineTextSlot["unsupportedGeometry"],
): SingleLineTextSlot {
  return getInterfaceTextSlot({
    item: "status-cycle",
    theme,
    unsupportedGeometry,
    slotId: "displayCopy.runStatus",
    fieldPath: ["displayCopy", "runStatus"],
    text: getStockDisplayCopyFromDescriptor({ descriptor: copy.runStatus }),
    roleName: "footnote",
    x: 212,
    y: 201,
    width: 536,
    availableBounds: {
      x: 212,
      y:
        157 +
        (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2,
      width: 536,
      height:
        82 -
        (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2 -
        (theme.semantic.stroke.outline * theme.semantic.stroke.scale) / 2,
    },
  });
}

function _getSampleTaskSlot(
  theme: ResolvedVideoTheme,
  copy: (typeof LEGACY_DISPLAY_COPY)["status-cycle"],
  unsupportedGeometry: SingleLineTextSlot["unsupportedGeometry"],
  summaryTop: number,
): SingleLineTextSlot {
  return getInterfaceTextSlot({
    item: "status-cycle",
    theme,
    unsupportedGeometry,
    slotId: "displayCopy.sampleTask",
    fieldPath: ["displayCopy", "sampleTask"],
    text: getStockDisplayCopyFromDescriptor({ descriptor: copy.sampleTask }),
    roleName: "footnote",
    x: 212,
    y: 408,
    width: 536,
    availableBounds: {
      x: 212,
      y: summaryTop,
      width: 536,
      height:
        450 -
        summaryTop -
        (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2,
    },
  });
}

function _getClearances(
  input: StatusCycleInput,
): readonly InterfaceTextClearance[] {
  const labels = input.states.map((_, index) => {
    return `states.${index}.label`;
  });
  const details = input.states.map((_, index) => {
    return `states.${index}.detail`;
  });
  return [
    ...labels.map((slotId) => {
      return { slotId, below: details };
    }),
    ...details.map((slotId) => {
      return {
        slotId,
        above: labels,
        below: ["displayCopy.sampleTask", "progress"],
      };
    }),
    { slotId: "displayCopy.sampleTask", right: ["progress"], above: details },
    { slotId: "progress", left: ["displayCopy.sampleTask"], above: details },
  ];
}
