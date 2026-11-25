import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CategoryTallies } from "./CategoryTallies";
import { getPluginCapabilityInstallTextSlots } from "./getPluginCapabilityInstallTextSlots/getPluginCapabilityInstallTextSlots";
import { RetainedRecordStrip } from "./RetainedRecordStrip";
import { UtilitySocket } from "./UtilitySocket";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PluginCapabilityInstall.schema";
import type { ReactNode } from "react";

const STATIC_IDS = [
  "copy.workspace",
  "copy.records",
  "utility.fieldLabel",
  "copy.example",
] as const;
const DECISION_IDS = ["installation.decisionLabel"] as const;

/** A complete authored utility-installation study. */
export type Props = GraphicProps & { input: Input };
/** Optional installation exposes one counting operation over unchanged rows. */
export function PluginCapabilityInstall({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = getPluginCapabilityInstallTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <CheckedLabels slots={slots} ids={STATIC_IDS} />
        <RetainedRecordStrip input={input} accent={accent} frame={frame} />
        <UtilitySocket input={input} frame={frame} accent={accent} />
        <g opacity={motion.ramp(frame, 12, motion.scale(43))}>
          <CheckedLabels slots={slots} ids={DECISION_IDS} />
        </g>
        <CategoryTallies input={input} frame={frame} accent={accent} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
