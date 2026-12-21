import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = { sheet: TextFitContainer; accent: string };
/** A dashed sheet half remains provisional before the shared commit. */
export function OutboxProposalSheet({
  sheet,
  accent,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  return (
    <StockRect
      x={sheet.left}
      y={sheet.top}
      width={sheet.width}
      height={sheet.height}
      rx={sheet.radius}
      stroke={accent}
      fill="none"
      strokeDasharray={atomic.dash.medium.join(" ")}
    />
  );
}
