import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LunchCheckedLabel } from "./LunchCheckedLabel";
import type { Input } from "./SchoolLunchTrayComposition.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; complete: number };
/**
 * Authored labels occupy fixed slots with complete text at every accepted
 * bound.
 */
export function LunchTally({
  input,
  frame,
  complete,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g
      opacity={frame >= 108 ? 1 : 0}
      data-complete-trays={complete}
      data-planned-trays={input.trays.length}
    >
      <LunchCheckedLabel slotId="tally.count" />
      <LunchCheckedLabel slotId="labels.matchesPlan" />
      <LunchCheckedLabel slotId="labels.plannedTrays" />
      {input.emphasizeMissingComponents ? (
        <LunchCheckedLabel
          slotId="labels.missing"
          color={tokens.color.highlight}
        />
      ) : null}
    </g>
  );
}
