import { getEffectiveStockTextStyle } from "../../graphics-common/getEffectiveStockTextStyle";
import { STAGE_SPACING } from "../../graphics-data/DataPipeline/DataPipeline.constants";
import {
  STAGE_TOP,
  STAGE_HEIGHT,
  ICON_OFFSET_X,
} from "../../graphics-data/DataPipeline/PipelineStage/PipelineStage.constants";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { DataPipelineInput } from "./DataPipeline.schema";

/** Authored card x and the complete stage inventory, including its ordinal. */
export function getDataPipelineStageLayout({
  stage,
  index,
  theme,
}: GetDataPipelineStageLayoutOptions): Readonly<{
  x: number;
  ordinal: SingleLineTextSlot;
  label: SingleLineTextSlot;
  detail: SingleLineTextSlot;
}> {
  const x = theme.semantic.layout.graphic.margin + index * STAGE_SPACING;
  return {
    x,
    ordinal: _getSlot({
      text: `0${index + 1}`,
      field: "ordinal",
      index,
      theme,
      x,
    }),
    label: _getSlot({ text: stage.label, field: "label", index, theme, x }),
    detail: _getSlot({ text: stage.detail, field: "detail", index, theme, x }),
  };
}
function _getSlot({
  text,
  field,
  index,
  theme,
  x,
}: GetSlotOptions): SingleLineTextSlot {
  const role =
    field === "ordinal" ? "pill" : field === "label" ? "cardTitle" : "note";
  const inset =
    (Math.max(
      theme.components.Panel.strokeWidth,
      theme.components.DataPipeline.activeStrokeAlpha > 0
        ? theme.components.DataPipeline.activeStrokeWidth
        : 0,
    ) *
      theme.semantic.stroke.scale) /
    2;
  return {
    item: "data-pipeline",
    slotId: `stages.${index}.${field}`,
    fieldPath:
      field === "ordinal" ? ["stages", index] : ["stages", index, field],
    tokenPath: `text.graphic.${role}`,
    text,
    ..._getStyle(theme, role),
    policy: "single-line",
    x: x + (field === "ordinal" ? 22 : ICON_OFFSET_X),
    y: field === "ordinal" ? 239 : field === "label" ? 341 : 371,
    anchor: field === "ordinal" ? "start" : "middle",
    width: field === "ordinal" ? 128 : 152,
    availableBounds: _getBounds(x, field, inset),
    unsupportedGeometry: theme.semantic.sketch.box.roughness
      ? "rough-pill"
      : undefined,
    classicReference:
      field === "ordinal"
        ? undefined
        : { fontId: "arial", fontSize: field === "label" ? 22 : 15 },
    classicValidation:
      field === "ordinal" ? { policy: "unbounded" } : undefined,
  };
}
function _getBounds(
  x: number,
  field: "ordinal" | "label" | "detail",
  inset: number,
) {
  const left = Math.max(x + (field === "ordinal" ? 22 : 10), x + inset);
  const right = Math.min(
    x + (field === "ordinal" ? 150 : 162),
    x + 172 - inset,
  );
  return {
    x: left,
    y: STAGE_TOP + inset,
    width: right - left,
    height: STAGE_HEIGHT - inset * 2,
  };
}

type GetDataPipelineStageLayoutOptions = Readonly<{
  stage: DataPipelineInput["stages"][number];
  index: number;
  theme: ResolvedVideoTheme;
}>;

type GetSlotOptions = Readonly<{
  text: string;
  field: "ordinal" | "label" | "detail";
  index: number;
  theme: ResolvedVideoTheme;
  x: number;
}>;

function _getStyle(
  theme: ResolvedVideoTheme,
  role: "pill" | "cardTitle" | "note",
) {
  return getEffectiveStockTextStyle({
    role: theme.semantic.text.graphic[role],
    codeRole: theme.semantic.text.graphic.code,
    fontSizes: theme.mantine.fontSizes,
  });
}
