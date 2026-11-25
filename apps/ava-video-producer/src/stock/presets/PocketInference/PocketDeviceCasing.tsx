import { SketchedShape } from "../../primitives/SketchedShape";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./PocketInference.schema";
import type { ReactNode } from "react";

type Props = {
  deviceShape: Input["deviceShape"];
};

/** The phone casing's corner, before the theme's corner style. */
const PHONE_CORNER = 38;
const LAPTOP_BASE_SHAPE = {
  kind: "path" as const,
  d: "M142 504 h676 l30 8 h-736 z",
};

/** Renders the device casing rectangle and its laptop base or screen notch. */
export function PocketDeviceCasing({
  deviceShape,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const phone = deviceShape === "phone";
  const laptop = deviceShape === "laptop";
  const notchShape = {
    kind: "path" as const,
    d: phone ? "M438 100 h84" : "M466 100 h28",
  };
  return (
    <>
      <StockRect
        data-device-boundary={deviceShape}
        x={phone ? 174 : 142}
        y={90}
        width={phone ? 612 : 676}
        height={414}
        rx={scales.corner(phone ? PHONE_CORNER : tokens.corner.panel)}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
        strokeWidth={scales.stroke(tokens.stroke.default)}
      />
      {laptop ? (
        <SketchedShape
          shape={LAPTOP_BASE_SHAPE}
          profile={tokens.sketch.shape}
          fill={tokens.color.elevated}
          stroke={tokens.color.line}
        />
      ) : (
        <SketchedShape
          shape={notchShape}
          profile={tokens.sketch.shape}
          stroke={tokens.color.inactive}
          strokeWidth={scales.stroke(tokens.stroke.emphasis)}
        />
      )}
    </>
  );
}
