import { FitText } from "../../primitives/FitText/FitText";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CacheLiteral } from "./CacheLiteral";
import { PANEL_CORNER } from "./cacheReuseShape";
import type { Input } from "./CacheReuse.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string };

function _getRequesterPanel(radius: number) {
  return {
    left: 40,
    top: 185,
    width: 300,
    height: 160,
    radius,
    stroke: 0.5,
  };
}
/** A requester keeps the same literal key across both lookups. */
export function CacheRequester({ input, accent }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const requester = _getRequesterPanel(scales.corner(PANEL_CORNER));
  return (
    <g>
      <StockRect
        x={requester.left}
        y={requester.top}
        width={requester.width}
        height={requester.height}
        rx={requester.radius}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <FitText
        fit={{
          slotId: "systemLabels.requester",
          fieldPath: ["systemLabels", "requester"],
          container: requester,
          unsupportedGeometry: tokens.sketch.box.roughness
            ? "rough-box"
            : undefined,
        }}
        text={input.systemLabels.requester}
        x={60}
        y={215}
        width={260}
        fontSize={18}
        maxLines={3}
        normalizeWhitespace
        breakLongWords
      />
      <CacheLiteral
        slotId={"requester.key"}
        fieldPath={["request", "key"]}
        container={requester}
        value={input.request.key}
        x={60}
        y={320}
        color={accent}
      />
    </g>
  );
}
