import { normalizeFiniteRange } from "../../../numeric/normalizeFiniteRange/normalizeFiniteRange";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RULER } from "../classBreakPlaces.constants";
import { useClassBreakStroke } from "../useClassBreakStroke";
import { RulerKey } from "./RulerKey";
import { RulerNumber } from "./RulerNumber";
import { RulerPoints } from "./RulerPoints";
import { RulerScale } from "./RulerScale";
import type { Input } from "../ChoroplethClassBreaks.schema";
import type { ClassBreak } from "../useClassBreak";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string; classBreak: ClassBreak };

const { left, width, y, reach } = RULER;

/**
 * The scale of the values in the colors of both classes, which meet at the
 * border, with the border's number over its mark.
 */
export function ClassRuler({
  input,
  accent,
  classBreak: { threshold, text },
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useClassBreakStroke("emphasis");
  const [min, , max] = input.schemes[0].breaks;
  const getX = (value: number): number => {
    return left + width * normalizeFiniteRange({ value, min, max });
  };
  const x = getX(threshold);
  return (
    <>
      <RulerScale {...{ x, accent }} />
      <SteadyShape
        data-threshold="true"
        data-value={threshold}
        shape={{ kind: "line", x1: x, y1: y - reach, x2: x, y2: y + reach }}
        profile={sketch.shape}
        stroke={color.highlight}
        strokeWidth={strokeWidth}
      />
      <RulerNumber {...{ x, text }} />
      {input.showValueRuler ? (
        <>
          <RulerPoints zones={input.zones} getX={getX} />
          <RulerKey zones={input.zones} />
        </>
      ) : undefined}
    </>
  );
}
