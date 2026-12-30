import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { PERSON_SIZE, SHOULDER_Y } from "../exchangeLayout.constants";
import { PersonNames } from "./PersonNames";
import { useArrival } from "./useArrival";
import type { Input } from "../ExpertiseRoleExchange.schema";
import type { ExchangeScene } from "../useExchangeScene";
import type { ReactNode } from "react";

type Props = Pick<ExchangeScene, "seats"> & {
  input: Input;
  frame: number;
  accent: string;
};

/**
 * Both people in their seats, with their names and jobs. Each leaves out the
 * inner arm, which `ExchangeHands` paints over the table and what is on it.
 */
export function ExchangePeople({
  seats,
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const getArrival = useArrival();
  return (
    <g>
      {input.people.map((person, index) => {
        const { x, inward } = seats[index];
        return (
          <CueFadeIn
            key={person.id}
            data-person-id={person.id}
            frame={frame}
            {...getArrival(index)}
          >
            <PersonNames {...{ input, index, x }} />
            <g data-exchange-part="body" data-body-of={person.id}>
              <PersonGlyph
                x={x}
                y={SHOULDER_Y}
                size={PERSON_SIZE}
                color={accent}
                omittedArms={inward === 1 ? "right" : "left"}
              />
            </g>
          </CueFadeIn>
        );
      })}
    </g>
  );
}
