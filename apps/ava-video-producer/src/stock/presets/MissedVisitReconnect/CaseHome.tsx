import { ObjectGlyph } from "../../primitives/ObjectGlyph/ObjectGlyph";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SceneLabel } from "./SceneLabel";
import type { Input } from "./MissedVisitReconnect.schema";
import type { ReactNode } from "react";

type Props = { item: Input["cases"][number]; y: number; index: number };
/** The original person label, home and empty appointment remain visible. */
export function CaseHome({ item, y, index }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <SceneLabel
        fit={{
          slotId: `cases.${index}.label`,
          fieldPath: ["cases", index, "label"],
        }}
        text={item.label}
        x={32}
        y={y - 6}
        width={165}
        lines={3}
      />
      <ObjectGlyph
        kind="building"
        x={205}
        y={y}
        size={26}
        color={tokens.color.textMuted}
      />
      <StockRect
        data-empty-appointment={item.id}
        x={266}
        y={y - 12}
        width={18}
        height={22}
        fill="none"
        stroke={tokens.color.inactive}
        strokeDasharray={tokens.dash.planned.join(" ")}
      />
    </g>
  );
}
