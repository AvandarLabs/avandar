import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BOARD } from "../exchangeLayout.constants";
import type { ReactNode } from "react";

type Props = { gripX: number; accent: string };

const GRIP_RADIUS = 5;
const CORNER = 3;

/** The board that is passed. Whoever holds the grip has it. */
export function PassedBoard({ gripX, accent }: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const stroke = useQuietLineColor({ accent, on: "ground" });
  return (
    <g data-board="">
      <SteadyRect
        x={gripX - BOARD.width / 2}
        y={BOARD.top}
        width={BOARD.width}
        height={BOARD.bottom - BOARD.top}
        rx={scales.corner(CORNER)}
        fill={color.elevated}
        stroke={stroke}
        strokeWidth={strokeWidth}
      />
      <SteadyShape
        shape={{ kind: "circle", cx: gripX, cy: BOARD.gripY, r: GRIP_RADIUS }}
        profile={sketch.shape}
        data-grip=""
        fill={color.ground}
        stroke={stroke}
        strokeWidth={strokeWidth}
      />
    </g>
  );
}
