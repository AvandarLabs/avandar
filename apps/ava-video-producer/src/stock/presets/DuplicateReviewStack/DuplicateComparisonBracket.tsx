import { valLte } from "@avandar/utils";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { VALUE_ROW, type DuplicateCard } from "./duplicateCardHelpers";
import type { ReactNode } from "react";

type Props = {
  /** One group's cards from the first to the last. */
  cards: readonly DuplicateCard[];
  /** From 0 to 1, until it has reached the last value. */
  reached: number;
  opacity: number;
  accent: string;
};

/** How far beside the cards it runs down. */
const DISTANCE = 10;

/**
 * Joins the values of one group, from the first card's to the last one's. It
 * only says that they are compared, not that they are the same.
 */
export function DuplicateComparisonBracket({
  cards,
  reached,
  opacity,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const { x, group } = cards[0];
  const rows = cards.map(({ y }) => {
    return y + VALUE_ROW.top + VALUE_ROW.height / 2;
  });
  const end = rows[0] + (rows[rows.length - 1] - rows[0]) * reached;
  const arms = rows.slice(1).filter(valLte(end));
  return (
    <g data-comparison-ruler={group.id} opacity={opacity}>
      <SteadyShape
        shape={{
          kind: "path",
          d: [
            `M${x} ${rows[0]}H${x - DISTANCE}V${end}`,
            ...arms.map((row) => {
              return `M${x - DISTANCE} ${row}H${x}`;
            }),
          ].join(""),
        }}
        profile={sketch.shape}
        stroke={accent}
      />
    </g>
  );
}
