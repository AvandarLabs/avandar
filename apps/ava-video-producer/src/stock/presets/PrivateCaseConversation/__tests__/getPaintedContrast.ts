import { toRgba } from "@mantine/core";
import { TextContrast } from "../../../../videoTheme/TextContrast/TextContrast";

/**
 * The contrast of a painted text with what is behind it, from 1 to 21, when
 * its opacity lets some of that through. Use it to compare how much two texts
 * stand out, whether a color or an opacity makes the difference.
 */
export function getPaintedContrast({
  fill,
  opacity,
  ground,
}: Readonly<{ fill: string; opacity: number; ground: string }>): number {
  const [ink, behind] = [toRgba(fill), toRgba(ground)];
  const alpha = opacity * ink.a;
  const [r, g, b] = (["r", "g", "b"] as const).map((channel) => {
    return Math.round(alpha * ink[channel] + (1 - alpha) * behind[channel]);
  });
  return TextContrast.getContrastRatioFromColors({
    foreground: `rgb(${r}, ${g}, ${b})`,
    background: ground,
  });
}
