import { getTextStyleFromTypeStyle } from "../../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import {
  COUNT_DIVIDER,
  COUNT_SIZE,
  HEADING_SIZE,
} from "../../graphics-interface/DotMatrix/DotMatrix.constants";
import { getCohortGeometryFromInput } from "../../graphics-interface/DotMatrix/getCohortGeometryFromInput";
import { getCohortLegendGeometry } from "../../graphics-interface/DotMatrix/getCohortLegendGeometry";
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
import type { DotMatrixInput } from "./DotMatrix.schema";

/** Declares every cohort string, including the complete count envelope. */
export function getDotMatrixTextSlots(
  context: StockTextSlotContext<DotMatrixInput>,
): readonly SingleLineTextSlot[] {
  return getInterfaceTextSlotsWithClearance(
    _getAuthoredSlots(context),
    _getClearances(context.input),
  );
}

function _getAuthoredSlots({
  input,
  theme,
}: StockTextSlotContext<DotMatrixInput>): readonly SingleLineTextSlot[] {
  const item = "dot-matrix";
  const copy = LEGACY_DISPLAY_COPY[item];
  const cohort = getCohortGeometryFromInput(input);

  const selected = _getSelectedCountSlot(theme, cohort);
  return [
    ...getInterfaceHeaderSlots({
      item,
      theme,
      descriptor: copy.cohortMatrix,
      name: "cohortMatrix",
      pill: { descriptor: copy.fictionalData, name: "fictionalData" },
    }),
    _getHeadingSlot(input, theme),
    {
      ...selected,
      envelopeTexts: getInterfaceCounterEnvelope({
        slot: selected,
        theme,
        maximum: cohort.selectedTotal,
        kind: "reveal",
      }),
    },
    _getCohortTotalSlot(theme, cohort, copy),
    _getCohortLabelSlot(input, theme),
    ..._getLegendSlots(input, theme),
    _getIllustrativeCohortSlot(theme, cohort, copy),
  ];
}

function _getSelectedCountSlot(
  theme: ResolvedVideoTheme,
  cohort: ReturnType<typeof getCohortGeometryFromInput>,
): SingleLineTextSlot {
  const { inset, unsupportedGeometry } = _getDividerClearance(theme);
  return getInterfaceTextSlot({
    item: "dot-matrix",
    theme,
    slotId: "selectedCount",
    fieldPath: ["groups"],
    text: String(cohort.selectedTotal),
    roleName: "figure",
    size: COUNT_SIZE,
    unsupportedGeometry,
    x: 744,
    y: 288,
    width: 152,
    availableBounds: {
      x: COUNT_DIVIDER.x + inset,
      y: COUNT_DIVIDER.y,
      width: 896 - COUNT_DIVIDER.x - inset,
      height: COUNT_DIVIDER.bottom - COUNT_DIVIDER.y,
    },
  });
}

function _getHeadingSlot(
  input: DotMatrixInput,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot {
  return getInterfaceTextSlot({
    item: "dot-matrix",
    theme,
    slotId: "heading",
    fieldPath: ["heading"],
    text: input.heading,
    roleName: "title",
    size: HEADING_SIZE,
    x: 64,
    y: 118,
    width: 620,
    availableBounds: { x: 64, y: 0, width: 620, height: 214 },
    classicReference: { fontId: "arial", fontSize: 31 },
    classicValidation: undefined,
  });
}

function _getCohortTotalSlot(
  theme: ResolvedVideoTheme,
  cohort: ReturnType<typeof getCohortGeometryFromInput>,
  copy: (typeof LEGACY_DISPLAY_COPY)["dot-matrix"],
): SingleLineTextSlot {
  return getInterfaceTextSlot({
    item: "dot-matrix",
    theme,
    slotId: "displayCopy.cohortTotal",
    fieldPath: ["displayCopy", "cohortTotal"],
    text: getStockDisplayCopyFromDescriptor({
      descriptor: copy.cohortTotal,
      values: { count: cohort.cohortTotal },
    }),
    roleName: "question",
    x: 748,
    y: 329,
    width: 148,
    availableBounds: { x: 748, y: 181, width: 148, height: 269 },
  });
}

function _getCohortLabelSlot(
  input: DotMatrixInput,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot {
  return getInterfaceTextSlot({
    item: "dot-matrix",
    theme,
    slotId: "cohortLabel",
    fieldPath: ["cohortLabel"],
    text: input.cohortLabel,
    roleName: "note",
    x: 748,
    y: 362,
    width: 148,
    availableBounds: { x: 748, y: 181, width: 148, height: 269 },
    classicReference: { fontId: "arial", fontSize: 15 },
    classicValidation: undefined,
  });
}

function _getLegendSlot(
  theme: ResolvedVideoTheme,
  group: DotMatrixInput["groups"][number],
  index: number,
  hasFollowingGroup: boolean,
): SingleLineTextSlot {
  const geometry = getCohortLegendGeometry(index);
  return getInterfaceTextSlot({
    item: "dot-matrix",
    theme,
    slotId: `groups.${index}.legend`,
    fieldPath: ["groups", index, "label"],
    text: `${group.value} ${group.label}`,
    roleName: "caption",
    x: geometry.textX,
    y: 498,
    width: geometry.width,
    availableBounds: {
      x: geometry.textX,
      y: 450,
      width: hasFollowingGroup
        ? geometry.followingCircleLeft - geometry.textX
        : geometry.width,
      height: 150,
    },
    classicReference: { fontId: "arial", fontSize: 17, width: 124 },
    classicValidation: { policy: "target", text: group.label },
  });
}

function _getIllustrativeCohortSlot(
  theme: ResolvedVideoTheme,
  cohort: ReturnType<typeof getCohortGeometryFromInput>,
  copy: (typeof LEGACY_DISPLAY_COPY)["dot-matrix"],
): SingleLineTextSlot {
  return getInterfaceTextSlot({
    item: "dot-matrix",
    theme,
    slotId: "displayCopy.illustrativeCohort",
    fieldPath: ["displayCopy", "illustrativeCohort"],
    text: getStockDisplayCopyFromDescriptor({
      descriptor: copy.illustrativeCohort,
      values: { count: cohort.cohortTotal },
    }),
    roleName: "pill",
    x: 64,
    y: 553,
    width: 832,
    availableBounds: { x: 64, y: 450, width: 832, height: 150 },
  });
}

function _getLegendSlots(
  input: DotMatrixInput,
  theme: ResolvedVideoTheme,
): readonly SingleLineTextSlot[] {
  return input.groups.flatMap((group, index) => {
    const slot = _getLegendSlot(
      theme,
      group,
      index,
      index < input.groups.length - 1,
    );
    if (input.showLegend) {
      return [slot];
    }
    const style = getTextStyleFromTypeStyle({
      role: slot.role,
      sizePx: slot.fontSize,
      defaultLineHeight: 1.3,
    });
    return style.ok && style.value.profile === "classic"
      ? [
          {
            ...slot,
            purpose: "classic-validation" as const,
            slotId: `groups.${index}.label`,
            text: group.label,
          },
        ]
      : [];
  });
}

function _getClearances(
  input: DotMatrixInput,
): readonly InterfaceTextClearance[] {
  return [
    { slotId: "displayCopy.cohortMatrix", below: ["heading"] },
    { slotId: "heading", above: ["displayCopy.cohortMatrix"] },
    { slotId: "selectedCount", below: ["displayCopy.cohortTotal"] },
    {
      slotId: "displayCopy.cohortTotal",
      above: ["selectedCount"],
      below: ["cohortLabel"],
    },
    { slotId: "cohortLabel", above: ["displayCopy.cohortTotal"] },
    ...(input.showLegend
      ? [
          {
            slotId: "displayCopy.illustrativeCohort",
            above: input.groups.map((_, index) => {
              return `groups.${index}.legend`;
            }),
          },
        ]
      : []),
    ...(input.showLegend
      ? input.groups.map((_, index) => {
          return {
            slotId: `groups.${index}.legend`,
            below: ["displayCopy.illustrativeCohort"],
          };
        })
      : []),
  ];
}

function _getDividerClearance(theme: ResolvedVideoTheme): Readonly<{
  inset: number;
  unsupportedGeometry: SingleLineTextSlot["unsupportedGeometry"];
}> {
  const width = theme.semantic.stroke.hairline * theme.semantic.stroke.scale;
  const isVisible =
    width > 0 && !/^#[0-9a-f]{6}00$/i.test(theme.semantic.color.line);
  return {
    inset: isVisible ? width / 2 : 0,
    unsupportedGeometry:
      isVisible && theme.semantic.sketch.shape.roughness !== 0
        ? "rough-shape"
        : undefined,
  };
}
