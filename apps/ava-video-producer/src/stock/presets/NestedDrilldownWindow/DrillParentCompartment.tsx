import { Motion } from "../../../motion";
import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { StockRect } from "../../primitives/StockRect";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PARENT_GROUP_CORNER } from "./NestedDrilldownTextGeometry";
import type { ReactNode } from "react";

type Props = {
  group: string;
  index: number;
  isSelected: boolean;
  retainContext: boolean;
  progress: number;
  accent: string;
};

/** Parent groups shrink into a context strip without changing membership. */
export function DrillParentCompartment(props: Readonly<Props>): ReactNode {
  const { group, index, isSelected, retainContext, progress, accent } = props;
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const slot = useStockRawTextSlot(`parentGroups.${index}.label`);
  if (!retainContext && !isSelected && progress === 1) {
    return undefined;
  }
  const opacity = isSelected
    ? 1
    : Motion.mix({
        t: progress,
        from: 1,
        to: retainContext ? atomic.opacity["45"] : 0,
      });
  return (
    <g
      opacity={opacity}
      data-parent-context={retainContext && progress === 1 ? group : undefined}
    >
      <StockRect
        data-parent-group={group}
        x={44 + index * 292}
        y={174}
        width={284}
        height={Motion.mix({ t: progress, from: 390, to: 62 })}
        rx={scales.corner(PARENT_GROUP_CORNER)}
        fill={tokens.color.surface}
        stroke={isSelected ? accent : tokens.color.line}
      />
      <LiteralDataText
        slotContext={slot}
        value={group}
        x={56 + index * 292}
        y={196}
      />
    </g>
  );
}
