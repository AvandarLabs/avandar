import { getContentColorFromValue } from "../../theme/getContentColorFromValue/getContentColorFromValue";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getReadableColor, LEAST_CONTRAST } from "./getReadableColor";
import type { BarColors, RaceBar } from "./BarRace.types";

/** The colors of every bar in the race. The first bar takes the accent. */
export function useBarColors({
  bars,
  accent,
}: Readonly<{ bars: readonly RaceBar[]; accent: string }>): BarColors[] {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { ground } = tokens.color;
  const textColor = tokens.text.graphic.body.color;
  return bars.map(({ color: value }, index) => {
    const color =
      index === 0
        ? accent
        : getContentColorFromValue({ value, options: { tokens, accent } });
    const getAtLeast = (least: number): string => {
      return getReadableColor({ color, textColor, ground, least });
    };
    return {
      body: color,
      mark: getAtLeast(LEAST_CONTRAST.mark),
      value: getAtLeast(LEAST_CONTRAST.text),
    };
  });
}
