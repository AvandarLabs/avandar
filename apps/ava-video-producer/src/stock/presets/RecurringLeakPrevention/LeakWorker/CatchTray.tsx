import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TRAY } from "../leakLayout.constants";
import { LEAK_CUES } from "../leakScheduleHelpers";
import type { ReactNode } from "react";

type Props = { trayX: number; frame: number; accent: string };

const CORNER = 5;

/** The tray that catches the drops and does not stop them. */
export function CatchTray({
  trayX,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <CueFadeIn frame={frame} {...LEAK_CUES.tray}>
      <SteadyRect
        data-catch-tray="true"
        x={trayX}
        y={TRAY.top}
        width={TRAY.width}
        height={TRAY.height}
        rx={Math.min(scales.corner(CORNER), TRAY.height / 2)}
        fill={color.surface}
        stroke={accent}
        strokeWidth={useCappedStroke("default")}
      />
    </CueFadeIn>
  );
}
