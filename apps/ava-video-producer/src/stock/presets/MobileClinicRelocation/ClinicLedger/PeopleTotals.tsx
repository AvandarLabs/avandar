import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LedgerGroup } from "./LedgerGroup";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../MobileClinicRelocation.schema";
import type { ReactNode } from "react";

type Props = {
  copy: Input["copy"];
  numPeople: number;
  numBooked: number;
  /** The first baseline. */
  y: number;
  /** The size of the words of all totals. */
  wordsSize: FitTextSize;
  accent: string;
};

/** Smaller than in the roster, to stand between two lines of the ledger. */
const PERSON_SIZE = 20;

/** Everyone, and how many of them have a slot or none. */
export function PeopleTotals({
  copy,
  numPeople,
  numBooked,
  y,
  wordsSize,
  accent,
}: Readonly<Props>): ReactNode {
  const { highlight } = GraphicThemeHooks.useGraphicTokens().color;
  const renderPerson = (color: string) => {
    return (place: { x: number; y: number }) => {
      return <PersonGlyph {...place} size={PERSON_SIZE} color={color} />;
    };
  };
  return (
    <LedgerGroup
      counts="people"
      {...{ y, wordsSize }}
      total={{ name: "people", label: copy.people, value: String(numPeople) }}
      parts={[
        {
          name: "booked",
          label: copy.booked,
          value: String(numBooked),
          renderMark: renderPerson(accent),
        },
        {
          name: "unbooked",
          label: copy.unbooked,
          value: String(numPeople - numBooked),
          renderMark: renderPerson(highlight),
        },
      ]}
    />
  );
}
