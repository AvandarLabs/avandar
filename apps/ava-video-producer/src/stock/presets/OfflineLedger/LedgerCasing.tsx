import { SketchedShape } from "../../primitives/SketchedShape";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useLedgerCasingContainer } from "./useLedgerCasingContainer";
import type { Input } from "./OfflineLedger.schema";
import type { ReactNode } from "react";

type Props = { shape: Input["deviceShape"]; accent: string };
/** Three casing silhouettes retain the same notebook and storage geometry. */
export function LedgerCasing({ shape, accent }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const container = useLedgerCasingContainer(shape);
  return (
    <g data-casing={shape}>
      <StockRect
        x={container.left}
        y={container.top}
        width={container.width}
        height={container.height}
        rx={container.radius}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
        strokeWidth={container.stroke * 2}
      />
      {shape === "laptop" ? (
        <SketchedShape
          shape={{ kind: "path", d: "M156 494 h648 l32 10 h-712 z" }}
          profile={tokens.sketch.shape}
          fill={tokens.color.elevated}
          stroke={tokens.color.line}
        />
      ) : undefined}
      {shape === "notebook" ? (
        <SketchedShape
          shape={{
            kind: "path",
            d: "M178 108 v382 M168 124 h20 M168 160 h20 M168 196 h20 M168 232 h20 M168 268 h20 M168 304 h20",
          }}
          profile={tokens.sketch.shape}
          stroke={accent}
        />
      ) : undefined}
    </g>
  );
}
