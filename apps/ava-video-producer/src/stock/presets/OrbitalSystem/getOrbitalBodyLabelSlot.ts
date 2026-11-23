import { getEffectiveStockTextStyle } from "../../graphics-common/getEffectiveStockTextStyle";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
/** Intrinsic body label geometry before the orbital frame pose is applied. */
export function getOrbitalBodyLabelSlot({
  label,
  index,
  theme,
}: Readonly<{
  label: string;
  index: number;
  theme: ResolvedVideoTheme;
}>): SingleLineTextSlot {
  return {
    item: "orbital-system",
    slotId: `bodies.${index}.label`,
    fieldPath: ["bodies", index, "label"],
    tokenPath: "text.graphic.data",
    text: label,
    ...getEffectiveStockTextStyle({
      role: theme.semantic.text.graphic.data,
      codeRole: theme.semantic.text.graphic.code,
      fontSizes: theme.mantine.fontSizes,
    }),
    policy: "single-line",
    x: 0,
    y: -theme.components.OrbitalSystem.bodyLabelOffset,
    anchor: "middle",
    width: 100,
    classicReference: { fontId: "arial", fontSize: 12 },
  };
}
