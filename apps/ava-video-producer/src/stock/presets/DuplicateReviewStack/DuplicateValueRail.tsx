import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { VALUE_ROW, type DuplicateCard } from "./duplicateCardHelpers";
import type { ReactNode } from "react";
import { propLte } from "@avandar/utils";

type Props = {
  /** One group's cards from the first to the last, from left to right. */
  cards: readonly DuplicateCard[];
  /** From 0 to 1, until it has reached the end of the last value. */
  reached: number;
  opacity: number;
  accent: string;
};

/** How far under the values it runs, over the records' IDs. */
const DISTANCE = 3;

/**
 * The rail along a row of cards as far as it has come, with a short arm up to
 * the end of each value. It changes its height between two cards.
 */
function _getRailPath({
  cards,
  reached,
}: Readonly<Pick<Props, "cards" | "reached">>): string {
  const start = cards[0].x + 1;
  const last = cards[cards.length - 1];
  const end = start + (last.x + last.width - 1 - start) * reached;
  const parts = cards
    .map(({ x, y, width }, index) => {
      const before = cards[index - 1];
      return {
        turn: before ? (before.x + before.width + x) / 2 : start,
        line: y + VALUE_ROW.top + VALUE_ROW.height + DISTANCE,
        arm: x + width - 1,
      };
    })
    .filter(propLte("turn", end));
  const steps = parts.map(({ turn, line }) => {
    return `H${turn}V${line}`;
  });
  const arms = parts.flatMap(({ arm, line }) => {
    return arm <= end ? [`M${arm} ${line}v${-DISTANCE}`] : [];
  });
  const from = `M${start} ${parts[0].line - DISTANCE}`;
  return [from, ...steps, `H${end}`, ...arms].join("");
}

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
  return (
    <g data-comparison-ruler={cards[0].group.id} opacity={opacity}>
      <SteadyShape
        shape={{ kind: "path", d: _getRailPath({ cards, reached }) }}
        profile={sketch.shape}
        stroke={accent}
      />
    </g>
  );
}
