import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { type getMarketPayment } from "./marketScheduleHelpers";
import { VendorReach } from "./VendorReach";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  frame: number;
  payment: ReturnType<typeof getMarketPayment>;
};

/** The shelf, the retailer behind it, and the shopper's basket. */
export function MarketScenery({
  accent,
  frame,
  payment,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const isVendorReaching = frame >= payment.departure;
  return (
    <>
      <SteadyShape
        shape={{ kind: "path", d: "M40 288 H922 M40 288 V304 M922 288 V304" }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.line}
        strokeWidth={Math.min(6, scales.stroke(tokens.stroke.emphasis))}
        fill="none"
      />
      <PersonGlyph
        x={790}
        y={414}
        size={52}
        role="worker"
        color={tokens.color.accentAlt}
        omittedArms={isVendorReaching ? "left" : undefined}
      />
      {isVendorReaching ? <VendorReach {...{ frame, payment }} /> : null}
      <SteadyShape
        shape={{
          kind: "path",
          d: "M304 390 L319 461 H572 L587 390",
        }}
        profile={tokens.sketch.shape}
        stroke={accent}
        strokeWidth={Math.min(6, scales.stroke(tokens.stroke.default))}
        fill="none"
      />
    </>
  );
}
