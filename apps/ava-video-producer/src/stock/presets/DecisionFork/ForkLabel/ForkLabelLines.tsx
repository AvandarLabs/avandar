import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClassicForkLabelLines } from "./ClassicForkLabelLines";
import { GenericForkLabelLines } from "./GenericForkLabelLines";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  fitted: StockTextLayout;
  role: "choice" | "question";
  roleStyle: ResolvedTypeStyle;
  fill?: string;
  slotId?: string;
};

/**
 * Paints ForkLabel's already checked lines without changing their glyph runs.
 */
export function ForkLabelLines({
  fitted,
  role,
  roleStyle,
  fill,
  slotId,
}: Readonly<Props>): ReactNode {
  const filter = GraphicThemeHooks.useGraphicFilter(`text.graphic.${role}`);
  return fitted.profile === "classic" ? (
    <ClassicForkLabelLines fitted={fitted} role={role} fill={fill} />
  ) : (
    <GenericForkLabelLines
      fitted={fitted}
      roleStyle={roleStyle}
      fill={fill}
      slotId={slotId}
      filter={filter}
    />
  );
}
