import { TextLayout } from "../../layout/TextLayout";
import { StageTheme } from "../../StageTheme/StageTheme";
import { BarComparisonMotion } from "../BarComparisonMotion/BarComparisonMotion";
import { BarRowBar } from "./BarRowBar/BarRowBar";
import { BarRowLabel } from "./BarRowLabel/BarRowLabel";
import { BarRowValue } from "./BarRowValue/BarRowValue";
import type { RenderRowOptions as Options } from "../BarComparisonScene.types";
import type { CSSProperties, ReactNode } from "react";

type BarRowContent = Omit<Options, "erasable"> & {
  fontSize: number;
  barHeight: number;
  labelWidth: number;
  barWidth: number;
  center: number;
  scene: Options["theme"]["semantic"]["color"]["scene"];
  textStyle: CSSProperties;
  rowAt: number;
  grow: number;
};

function _measureWidestRowValue({
  panel,
  fontSize,
  barRole,
}: Readonly<{
  panel: Options["panel"];
  fontSize: number;
  barRole: Options["theme"]["semantic"]["text"]["stage"]["barLabel"];
}>): number {
  return Math.max(
    ...panel.rows.map((candidate) => {
      return TextLayout.measureTextWidth({
        text: BarComparisonMotion.rowValueLabel({
          row: candidate,
          precision: panel.precision ?? 0,
        }),
        fontSize,
        role: barRole,
        defaultLineHeight: 1.3,
      });
    }),
  );
}

function _getBarColumnMetrics({
  rect,
  panel,
  fontSize,
  barRole,
}: Readonly<{
  rect: Options["rect"];
  panel: Options["panel"];
  fontSize: number;
  barRole: Options["theme"]["semantic"]["text"]["stage"]["barLabel"];
}>): { labelWidth: number; barWidth: number; topOffset: number } {
  const sampleRun = TextLayout.measureTextRun({
    text: BarComparisonMotion.rowValueLabel({
      row: panel.rows[0],
      precision: panel.precision ?? 0,
    }),
    fontSize,
    role: barRole,
    defaultLineHeight: 1.3,
  });
  const labelWidth = rect.width * 0.3;
  if (!sampleRun) {
    return {
      labelWidth,
      barWidth: rect.width * 0.48,
      topOffset: fontSize * 0.65,
    };
  }
  const widestValue = _measureWidestRowValue({ panel, fontSize, barRole });
  const valueColumn = Math.max(
    rect.width * 0.22,
    Math.min(rect.width * 0.34, Math.ceil(widestValue + 16)),
  );
  return {
    labelWidth,
    barWidth: Math.max(
      rect.width * 0.36,
      rect.width - labelWidth - valueColumn,
    ),
    topOffset: ((barRole.lineHeight ?? 1.3) * fontSize) / 2,
  };
}

function _makeBarRowContentFromOptions(
  options: Readonly<Omit<Options, "erasable">>,
): BarRowContent {
  const { rect, pitch, top, rowIndex, theme, frame, beats, motion, panel } =
    options;
  const fontSize = Math.min(26, pitch * 0.42);
  const barRole = theme.semantic.text.stage.barLabel;
  const { labelWidth, barWidth, topOffset } = _getBarColumnMetrics({
    rect,
    panel,
    fontSize,
    barRole,
  });
  const center = top + pitch / 2;
  const textStyle: CSSProperties = {
    position: "absolute",
    top: center - topOffset,
    fontSize,
    ...StageTheme.getStageTextStyle({
      role: barRole,
      fields: ["lineHeight"],
      sizePx: fontSize,
    }),
    whiteSpace: "nowrap",
  };
  const rowAt = rowIndex * motion.stagger.list;
  const grow = motion.ramp(
    frame,
    beats.barsAt + rowAt,
    motion.sheet,
    motion.rise.easing,
  );
  return {
    ...options,
    fontSize,
    barHeight: pitch * 0.58,
    labelWidth,
    barWidth,
    center,
    scene: theme.semantic.color.scene,
    textStyle,
    rowAt,
    grow,
  };
}

/** One row's label, bar and value, each erasable on its own. */
export function renderBarRow({
  erasable,
  ...options
}: Readonly<Options>): ReactNode[] {
  const content = _makeBarRowContentFromOptions(options);
  const { rowIndex } = options;
  return [
    erasable(<BarRowLabel {...content} />, `label-${rowIndex}`),
    erasable(<BarRowBar {...content} />, `bar-${rowIndex}`),
    erasable(<BarRowValue {...content} />, `value-${rowIndex}`),
  ];
}
