import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CellLiteralValue } from "./CellLiteralValue/CellLiteralValue";
import { CleanupLaneHeading } from "./CleanupLaneHeading";
import { RAIL_CUE, TITLE_CUE } from "./getCleanupEditSpan";
import type { MeasuredSvgTextFit } from "../../graphics-common/MeasuredSvgText";
import type { Input } from "./CellNormalization.schema";
import type { RowTextPlacement } from "./CellNormalizationShared/CellNormalizationShared.types";
import type { ReactNode } from "react";

type Props = {
  row: Input["rows"][number];
  input: Input;
  frame: number;
  rowText: RowTextPlacement;
};
function _getRetainedFit({
  rowText: { index, container },
  label,
}: Readonly<{
  rowText: Readonly<RowTextPlacement>;
  label: "retained" | "retainedSublabel";
}>): MeasuredSvgTextFit {
  return {
    slotId: `rows.${index}.${label}`,
    fieldPath:
      label === "retained"
        ? ["rows", index, "before"]
        : ["columnLabels", "original"],
    container,
  };
}
/** Retained originals use the rail heading or their own inline sublabel. */
export function CleanupRetainedValue({
  row,
  input,
  frame,
  rowText,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const inline = input.comparison === "inline-ghost";
  if (frame < RAIL_CUE) {
    return null;
  }
  const opacity = getSteadyProgress({
    frame,
    from: RAIL_CUE - 1,
    to: TITLE_CUE - 1,
    easing: motion.reveal.easing,
  });
  return (
    <g data-original-value={row.before} opacity={opacity}>
      {inline ? (
        <CleanupLaneHeading
          text={input.columnLabels.original}
          labelRole="original"
          placement="retained"
          x={88}
          y={42}
          isSublabel
          fit={_getRetainedFit({ rowText, label: "retainedSublabel" })}
        />
      ) : undefined}
      <g data-retained-literal={row.id}>
        <CellLiteralValue
          value={row.before}
          offset={rowText.offset}
          fit={_getRetainedFit({ rowText, label: "retained" })}
          x={inline ? 88 : 514}
          y={inline ? 62 : 22}
          showWhitespace={input.showWhitespace}
          color={tokens.color.textMuted}
        />
      </g>
    </g>
  );
}
