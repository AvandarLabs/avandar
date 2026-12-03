import { Text } from "../../graphics-common/Text";
import {
  getScanLinesFieldSlot,
  getScanLinesRowY,
} from "../../presets/ScanLines/getScanLinesTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RowDivider } from "./RowDivider";
import { ScanLinesShared } from "./ScanLinesShared/ScanLinesShared";
import { ScanRowCheck } from "./ScanRowCheck";
import { ScanRowPlaceholder } from "./ScanRowPlaceholder";
import type { ScanRowProps as Props } from "./ScanLinesShared/ScanLinesShared.types";
import type { ReactNode } from "react";

/** One field row: its label, placeholder values, and the check it earns. */
export function ScanRow({
  row,
  index,
  isLast,
  scanY,
  accent,
  showChecks,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const y = getScanLinesRowY(index);
  const slot = getScanLinesFieldSlot({
    text: row,
    index,
    isLast,
    theme: GraphicThemeHooks.useGraphicTheme(),
  });
  const passed = motion.ramp(scanY, y - 12, ScanLinesShared.ROW_PASS_SPAN);
  return (
    <g>
      <Text
        slotContext={slot}
        role="field"
        x={slot.x}
        y={slot.y}
        size={ScanLinesShared.FIELD_SIZE}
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
