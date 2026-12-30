import { toRgba } from "@mantine/core";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";

/** The opaque color that a theme's card has on the ground behind it. */
export function getCardColorFromTheme({
  semantic,
}: Readonly<Pick<ResolvedVideoTheme, "semantic">>): string {
  const { surface, ground } = semantic.color;
  const [card, behind] = [toRgba(surface), toRgba(ground)];
  const channels = (["r", "g", "b"] as const).map((channel) => {
    const mixed = card.a * card[channel] + (1 - card.a) * behind[channel];
    return Math.round(mixed).toString(16).padStart(2, "0");
  });
  return `#${channels.join("")}`;
}
