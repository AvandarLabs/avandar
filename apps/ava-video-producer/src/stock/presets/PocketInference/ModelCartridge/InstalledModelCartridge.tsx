import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CartridgeText } from "../CartridgeText/CartridgeText";
import { CARTRIDGE } from "../pocketCards";
import type { Input } from "../PocketInference.schema.ts";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string; opacity: number; y: number };

/** The model's cartridge with its name, on its way in or seated. */
export function InstalledModelCartridge({
  input,
  accent,
  opacity,
  y,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g data-cartridge-installation="local" opacity={opacity}>
      <SteadyRect
        data-model-cartridge="resident"
        {...CARTRIDGE}
        y={y}
        rx={scales.corner(6)}
        fill={tokens.color.elevated}
        stroke={accent}
      />
      <CartridgeText {...{ input, y }} />
    </g>
  );
}
