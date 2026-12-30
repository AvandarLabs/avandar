import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { ClassBreakLabel } from "../ClassBreakLabel";
import { SCHEME_CARDS } from "../classBreakPlaces.constants";
import { useClassBreakStroke } from "../useClassBreakStroke";
import { useClassPaint } from "../useClassPaint";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { ZoneClass } from "../getZoneClass";
import type { ReactNode } from "react";

type Props = {
  category: ZoneClass;
  /** Which values are in the class. */
  text: string;
  y: number;
  bottom: number;
  accent: string;
  card: "surface" | undefined;
  fit: TextFitHint;
};

const SWATCH = { x: SCHEME_CARDS.left + 12, width: 26, height: 16, rise: 12 };
const WORDS = { x: SCHEME_CARDS.left + 48, width: 310, maxLines: 2 };

/** A class with a swatch that is painted exactly like its zones. */
export function ClassLegendRow({
  category,
  text,
  y,
  bottom,
  accent,
  card,
  fit,
}: Readonly<Props>): ReactNode {
  const paint = useClassPaint(accent)[category];
  const strokeWidth = useClassBreakStroke("hairline");
  const { rise, ...swatch } = SWATCH;
  return (
    <>
      <SteadyRect
        {...{ ...swatch, ...paint, strokeWidth }}
        y={y - rise}
        data-class-swatch={category}
        data-missing-class-key={category === "missing" ? "true" : undefined}
      />
      <ClassBreakLabel
        {...{ ...WORDS, text, y, bottom, card, fit }}
        kind="label"
      />
    </>
  );
}
