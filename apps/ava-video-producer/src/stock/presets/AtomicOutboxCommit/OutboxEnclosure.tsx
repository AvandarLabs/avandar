import { SketchedShape } from "../../primitives/SketchedShape";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useOutboxEnclosure } from "./useOutboxEnclosure";
import type { ReactNode } from "react";

/** The transaction's outline, split by the boundary between its two stores. */
export function OutboxEnclosure(): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const enclosure = useOutboxEnclosure();
  return (
    <>
      <StockRect
        x={enclosure.left}
        y={enclosure.top}
        width={enclosure.width}
        height={enclosure.height}
        rx={enclosure.radius}
        fill="none"
        stroke={tokens.color.line}
      />
      <SketchedShape
        shape={{ kind: "path", d: "M480 155 V470" }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.line}
        strokeDasharray={atomic.dash.boundary.join(" ")}
      />
    </>
  );
}
