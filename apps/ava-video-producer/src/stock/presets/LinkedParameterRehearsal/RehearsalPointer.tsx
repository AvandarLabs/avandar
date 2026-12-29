import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  /** The output it belongs to, or undefined for the source. */
  outputId: string | undefined;
  value: number;
  x: number;
  baselineX: number;
  y: number;
  color: string;
  /** How much the pointer and its ring stand out, from 0 to 1. */
  stress: number;
  showsBaseline: boolean;
};

const SOURCE = { pointer: 6, ring: 10 };
const OUTPUT = { pointer: 5, ring: 9 };
const STRESSED_RADIUS = 1.5;
/** The widest ring that leaves a gap around the pointer it holds. */
const MOST_STROKE = 4;

/** The current value on its ruler, and a ring where it started. */
export function RehearsalPointer({
  outputId,
  value,
  x,
  baselineX,
  y,
  color,
  stress,
  showsBaseline,
}: Readonly<Props>): ReactNode {
  const { alpha, sketch, stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const thin = Math.min(scales.stroke(stroke.hairline), MOST_STROKE);
  const wide = Math.min(scales.stroke(stroke.default), MOST_STROKE);
  const radii = outputId === undefined ? SOURCE : OUTPUT;
  const identity =
    outputId === undefined
      ? { "data-source-pointer": "true" }
      : { "data-output-id": outputId };
  return (
    <>
      {showsBaseline ? (
        <g data-baseline-id={outputId ?? "source"} data-ring-stress={stress}>
          <SteadyShape
            shape={{ kind: "circle", cx: baselineX, cy: y, r: radii.ring }}
            profile={sketch.shape}
            fill="none"
            stroke={color}
            strokeWidth={thin + (wide - thin) * stress}
            strokeOpacity={alpha.guide + (1 - alpha.guide) * stress}
          />
        </g>
      ) : undefined}
      <circle
        {...identity}
        data-value={value}
        cx={x}
        cy={y}
        r={radii.pointer + STRESSED_RADIUS * stress}
        fill={color}
      />
    </>
  );
}
