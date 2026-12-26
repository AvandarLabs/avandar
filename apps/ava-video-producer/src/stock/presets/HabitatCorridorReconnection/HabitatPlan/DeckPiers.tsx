import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useHolderLine } from "../../../primitives/useHolderLine";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HABITAT_PLACES } from "../habitatPlaces.constants";
import type { ReactNode } from "react";

type Props = { deckY: number };

/** The piers stand beside the road, under the ends of the deck. */
const PIERS_X = [450, 510];
const FOOT_Y = HABITAT_PLACES.patch.y + HABITAT_PLACES.strip.halfWidth;

/** What carries the strip over the road, from the ground to its deck. */
export function DeckPiers({ deckY }: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const piers = PIERS_X.map((x) => {
    return `M${x} ${deckY} V${FOOT_Y}`;
  });
  return (
    <SteadyShape
      shape={{ kind: "path", d: piers.join(" ") }}
      profile={sketch.shape}
      stroke={useHolderLine()}
      strokeWidth={useCappedStroke("default")}
    />
  );
}
