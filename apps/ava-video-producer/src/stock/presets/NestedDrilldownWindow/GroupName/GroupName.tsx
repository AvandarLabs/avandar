import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { PaintedLiteralDataText } from "../../../primitives/LiteralDataText/PaintedLiteralDataText/PaintedLiteralDataText";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { PlanBox } from "../drillPlan/drillPlan.types";
import type { GroupNameType } from "./groupNameType";
import type { ReactNode } from "react";

type Props = {
  text: string;
  x: number;
  y: number;
  width: number;
  type: GroupNameType;
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  /** What the name must stay inside. */
  box: PlanBox;
  color?: string;
};

/**
 * The name of a group exactly as supplied, with a mark for every blank. Two
 * groups may differ in nothing but a space.
 */
export function GroupName({
  type: { fontSize, letterSpacing },
  box,
  color,
  ...place
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const themed = getLiteralDataTextSlot({
    ...{ ...place, theme, availableBounds: box },
    item: "nested-drilldown-window",
  });
  const role = { ...themed.role, fontSize, letterSpacing };
  const fitted = measureSlotForPaint({
    collector,
    slot: { ...themed, role, fontSize: fontSize as FitTextSize },
  });
  const { x, y } = place;
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
   * Classic paints exact data at the theme's own size, whatever was measured,
   * so it is scaled. Measured fonts are painted as measured. */
  return fitted?.profile === "classic" ? (
    <g transform={`translate(${x} ${y}) scale(${fontSize / themed.fontSize})`}>
      <PaintedLiteralDataText
        {...{ fitted, color }}
        position={{ x: 0, y: 0 }}
      />
    </g>
  ) : (
    <PaintedLiteralDataText {...{ fitted, color }} />
  );
}
