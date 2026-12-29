import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HEADING_COLUMNS } from "./ballotCopy/ballotCopy.constants";
import { getLineHeightAboveEdge } from "./ballotCopy/getLineHeightAboveEdge";
import { BallotText } from "./BallotText";
import { ProjectSymbol } from "./ProjectSymbol";
import type { Input } from "./ResidentBudgetBallots.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "projects"> & { heading: string };

const PLACES = {
  firstSymbolX: 66,
  symbolPitch: 40,
  symbolY: 51,
  /** From the last symbol to the heading. */
  headingGap: 24,
  /** First baseline, and the lowest a letter may reach. */
  y: 56,
  bottom: 98,
} as const;

/** What residents choose from: the project symbols, then their heading. */
export function ProjectChoices({
  projects,
  heading,
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const column = { ...HEADING_COLUMNS.choices, text: heading };
  const { firstSymbolX, symbolPitch, symbolY, headingGap, y, bottom } = PLACES;
  return (
    <g>
      {projects.map(({ id, symbol }, index) => {
        return (
          <ProjectSymbol
            key={id}
            symbol={symbol}
            x={firstSymbolX + index * symbolPitch}
            y={symbolY}
          />
        );
      })}
      <BallotText
        {...column}
        x={firstSymbolX + (projects.length - 1) * symbolPitch + headingGap}
        y={y}
        lineHeight={getLineHeightAboveEdge({ ...column, role, y, bottom })}
        fit={{ slotId: "labels.choices", fieldPath: ["labels", "choices"] }}
      />
    </g>
  );
}
