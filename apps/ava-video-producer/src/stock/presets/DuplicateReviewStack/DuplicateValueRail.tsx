import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { VALUE_ROW, type DuplicateCard } from "./getDuplicateCardsFromProgress";
import type { ReactNode } from "react";

type Props = {
  /** One group's cards from the first to the last, side by side. */
  cards: readonly DuplicateCard[];
  /** From 0 to 1, until it has reached the end of the last value. */
  reached: number;
  opacity: number;
  accent: string;
};

/** How far under the values it runs, over the records' IDs. */
const DISTANCE = 3;

/**
 * Joins the values of a row of cards, from the first card's to the last one's.
 * It only says that they are compared, not that they are the same.
 */
export function DuplicateValueRail({
  cards,
  reached,
  opacity,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const [{ x, y, width, group }] = cards;
  const last = cards[cards.length - 1];
  const start = x + 1;
  const end = start + (last.x + width - 1 - start) * reached;
  const top = y + VALUE_ROW.top + VALUE_ROW.height;
  const arms = cards
    .map((card) => {
      return card.x + width - 1;
    })
    .filter((arm) => {
      return arm <= end;
    });
  return (
    <g data-comparison-ruler={group.id} opacity={opacity}>
      <SteadyShape
        shape={{
          kind: "path",
          d: [
            `M${start} ${top}v${DISTANCE}H${end}`,
            ...arms.map((arm) => {
              return `M${arm} ${top + DISTANCE}v${-DISTANCE}`;
            }),
          ].join(""),
        }}
        profile={sketch.shape}
        stroke={accent}
      />
    </g>
  );
}
