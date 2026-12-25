import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LETTER_RADIUS } from "../coordinationPlan/coordinationPlan.constants";
import { KeyText } from "../KeyText/KeyText";
import type { CoordinationLook } from "../coordinationLook/useCoordinationLook";
import type { StagePoint } from "../coordinationPlan/coordinationPlan.types";
import type { ReactNode } from "react";

type Props = StagePoint & {
  /** Which place it stands for, as an index into the authored places. */
  placeIndex: number;
  look: CoordinationLook;

  /** Names the letter for text fit messages. */
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;

  /** The data attribute that says what the letter is for. */
  part:
    | "data-map-key"
    | "data-place-key"
    | "data-open-place-key"
    | "data-assignment-key";
};

/** The largest letter that stays inside its ring, for the ring's radius. */
const LETTER_SHARE = 1.4;

/**
 * A place's letter in a ring of the place's color. The same key stands at the
 * request, on the map and in the row of every team that works there, which is
 * how the three belong together.
 */
export function PlaceKey({
  x,
  y,
  placeIndex,
  look,
  ...text
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const { line, letter } = look.places[placeIndex];
  return (
    <>
      <SteadyShape
        shape={{ kind: "circle", cx: x, cy: y, r: LETTER_RADIUS }}
        profile={sketch.shape}
        fill={look.surface}
        stroke={line}
        strokeWidth={look.lines.thin}
      />
      <KeyText
        {...text}
        middle={{ x, y }}
        cap={LETTER_RADIUS * LETTER_SHARE}
        color={letter}
        frame={{
          x: x - LETTER_RADIUS,
          y: y - LETTER_RADIUS,
          width: LETTER_RADIUS * 2,
          height: LETTER_RADIUS * 2,
          radius: LETTER_RADIUS,
          line: look.lines.thin,
        }}
      >
        {String.fromCharCode(65 + placeIndex)}
      </KeyText>
    </>
  );
}
