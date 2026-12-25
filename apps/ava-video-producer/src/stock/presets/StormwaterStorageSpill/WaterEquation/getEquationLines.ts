import { getPaintedWidthFromLayout } from "../../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { getRoomyLabelLayout } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { WaterDestination } from "../WaterBalance/waterDestinations.constants";

/** One text of the equation, with the key that stands before it, if any. */
export type EquationPart = {
  id: string;
  text: string;
  fieldPath: string[];
  destination?: WaterDestination;
};

/** Parts that stay together on one line, such as a sign and its amount. */
export type EquationTerm = readonly EquationPart[];

/** A part with its place in the equation. */
export type PlacedEquationPart = EquationPart & {
  line: number;
  /** Where the text starts, from the left end of the equation. */
  x: number;
  /** The width its slot needs, which is more than the letters take. */
  slotWidth: number;
  keyX?: number;
};

type Options = {
  terms: readonly EquationTerm[];
  width: number;
  role: ResolvedTypeStyle;
  fontSize: FitTextSize;
  keyRadius: number;
};

type MeasuredPart = EquationPart & { advance: number; slotWidth: number };

/** From one part to the next, and from a key to its amount. */
const GAP = 0.5;
const KEY_GAP = 0.35;
/** Wider than any text of the equation. */
const ANY_WIDTH = 4000;

/** How much room a part takes with its key and the theme's letter spacing. */
function _measurePart({
  part,
  role,
  fontSize,
  keyRadius,
}: Readonly<
  Pick<Options, "role" | "fontSize" | "keyRadius"> & { part: EquationPart }
>): MeasuredPart {
  const layout = getRoomyLabelLayout({
    role,
    fontSize,
    text: part.text,
    width: ANY_WIDTH,
    maxLines: 1,
  });
  const painted = layout ? getPaintedWidthFromLayout(layout) : 0;
  const keyWidth = part.destination ? 2 * keyRadius + KEY_GAP * fontSize : 0;
  return {
    ...part,
    advance: keyWidth + painted,
    slotWidth: Math.max(layout?.width ?? 0, painted) + 2 * fontSize,
  };
}

type LineStart = { x: number; line: number };

/** Where each term starts. A term without room moves to the next line. */
function _getTermStarts({
  termWidths,
  width,
  gap,
}: Readonly<{
  termWidths: readonly number[];
  width: number;
  gap: number;
}>): LineStart[] {
  const starts: LineStart[] = [];
  termWidths.forEach((termWidth, index) => {
    const previous = starts[index - 1];
    if (!previous) {
      starts.push({ x: 0, line: 0 });
      return;
    }
    const x = previous.x + termWidths[index - 1] + gap;
    starts.push(
      x + termWidth > width
        ? { x: 0, line: previous.line + 1 }
        : { x, line: previous.line },
    );
  });
  return starts;
}

/** How much room parts take next to each other. */
function _getFullAdvance({
  parts,
  gap,
}: Readonly<{ parts: readonly MeasuredPart[]; gap: number }>): number {
  return parts.reduce((sum, { advance }) => {
    return sum + advance + gap;
  }, 0);
}

/**
 * Sets the terms of the equation one after another, and on a further line
 * where the next one has no room. Each part is measured as it is painted, so
 * no letter spacing of a theme makes two of them meet.
 */
export function getEquationLines({
  terms,
  width,
  role,
  fontSize,
  keyRadius,
}: Readonly<Options>): PlacedEquationPart[] {
  const gap = GAP * fontSize;
  const measuredTerms = terms.map((term) => {
    return term.map((part) => {
      return _measurePart({ part, role, fontSize, keyRadius });
    });
  });
  const starts = _getTermStarts({
    gap,
    width,
    termWidths: measuredTerms.map((parts) => {
      return _getFullAdvance({ parts, gap }) - gap;
    }),
  });
  return measuredTerms.flatMap((parts, termIndex) => {
    const { x: termX, line } = starts[termIndex];
    return parts.map(({ advance: _advance, ...part }, index) => {
      const x = termX + _getFullAdvance({ parts: parts.slice(0, index), gap });
      return part.destination
        ? {
            ...part,
            line,
            keyX: x + keyRadius,
            x: x + 2 * keyRadius + KEY_GAP * fontSize,
          }
        : { ...part, line, x };
    });
  });
}
