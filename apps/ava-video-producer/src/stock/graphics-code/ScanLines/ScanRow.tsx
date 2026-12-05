import { Text } from "../../graphics-common/Text";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RowDivider } from "./RowDivider";
import { RECORDS_PANEL } from "./ScanLines.constants";
import { ScanLinesShared } from "./ScanLinesShared/ScanLinesShared";
import { type ScanRowProps as Props } from "./ScanLinesShared/ScanLinesShared.types";
import { ScanRowCheck } from "./ScanRowCheck";
import { ScanRowPlaceholder } from "./ScanRowPlaceholder";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

function useScanFieldFit(index: number): TextFitHint {
  const { sketch, corner } = GraphicThemeHooks.useGraphicTokens();
  const panel = GraphicThemeHooks.useGraphicProps({
    name: "Panel",
    props: { radius: corner.card },
  });
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  return {
    slotId: `fields.${index}`,
    fieldPath: ["fields", index],
    width: 220,
    classicReference: { fontId: "courier", fontSize: 18, width: 220 },
    container: {
      left: RECORDS_PANEL.x,
      top: RECORDS_PANEL.y,
      width: RECORDS_PANEL.width,
      height: RECORDS_PANEL.height,
      radius: shapes.corner(panel.radius),
      stroke: shapes.stroke(panel.strokeWidth) / 2,
    },
    unsupportedGeometry: sketch.box.roughness ? "rough-pill" : undefined,
  };
}

/** One field row: its label, placeholder values, and the check it earns. */
export function ScanRow({
  row,
  index,
  isLast,
  scanY,
  accent,
  showChecks,
}: Props): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const y = 178 + index * 55;
  const passed = motion.ramp(scanY, y - 12, ScanLinesShared.ROW_PASS_SPAN);
  const fit = useScanFieldFit(index);
  return (
    <g>
      <Text
        role="field"
        x={184}
        y={y + 9}
        size={ScanLinesShared.FIELD_SIZE}
        fit={fit}
      >
        {row}
      </Text>
      <ScanRowPlaceholder y={y} index={index} />
      <ScanRowCheck
        y={y}
        passed={passed}
        accent={accent}
        showChecks={showChecks}
      />
      {isLast ? null : <RowDivider y={y} />}
    </g>
  );
}
