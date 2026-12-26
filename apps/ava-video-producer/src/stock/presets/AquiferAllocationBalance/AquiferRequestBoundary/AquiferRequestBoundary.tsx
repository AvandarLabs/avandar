import { FitText } from "../../../primitives/FitText/FitText";
import { StockRect } from "../../../primitives/StockRect";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  label: string;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  atomic: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>["atomic"];
};

/** Renders the surface with authored geometry. */
export function AquiferRequestBoundary({
  label,
  scales,
  tokens,
  atomic,
}: Readonly<Props>): ReactNode {
  const box = { x: 32, y: 320, width: 210, height: 78 };
  const radius = scales.corner(tokens.corner.cell);
  return (
    <>
      <StockRect
        {...box}
        rx={radius}
        fill="none"
        stroke={tokens.color.inactive}
        strokeDasharray={atomic.dash.wide.join(" ")}
      />
      <FitText
        text={label}
        x={44}
        y={338}
        width={186}
        fontSize={12}
        maxLines={3}
        breakLongWords
        normalizeWhitespace
        fit={{
          slotId: "cutaway.requested",
          fieldPath: ["copy", "requested"],
          container: {
            left: box.x,
            top: box.y,
            width: box.width,
            height: box.height,
            radius,
            stroke: 0.5,
          },
          unsupportedGeometry: tokens.sketch.box.roughness
            ? "rough-pill"
            : undefined,
        }}
      />
    </>
  );
}
