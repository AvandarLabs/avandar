import { FitText } from "../../primitives/FitText/FitText";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CacheOrigin } from "./CacheOrigin/CacheOrigin";
import { CacheRequester } from "./CacheRequester";
import { getCacheShelfBox, PANEL_CORNER } from "./cacheReuseShape";
import type { Input } from "./CacheReuse.schema";
import type { ReactNode } from "react";

type Props = { input: Input; originActive: number; accent: string };
/** Explicit participant labels distinguish the shelf from the source. */
export function CacheParticipants({
  input,
  originActive,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const shelf = getCacheShelfBox(scales.corner(PANEL_CORNER));
  return (
    <g>
      <CacheRequester input={input} accent={accent} />
      <StockRect
        data-cache-panel="true"
        x={shelf.left}
        y={shelf.top}
        width={shelf.width}
        height={shelf.height}
        rx={shelf.radius}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <FitText
        fit={{
          slotId: "systemLabels.cache",
          fieldPath: ["systemLabels", "cache"],
        }}
        text={input.systemLabels.cache}
        x={430}
        y={155}
        width={470}
        fontSize={18}
        maxLines={2}
        normalizeWhitespace
        breakLongWords
      />
      <CacheOrigin input={input} originActive={originActive} accent={accent} />
    </g>
  );
}
