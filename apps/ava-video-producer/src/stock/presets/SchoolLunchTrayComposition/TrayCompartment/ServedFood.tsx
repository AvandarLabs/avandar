import { FoodSymbol } from "../FoodSymbol/FoodSymbol";
import { LUNCH_PLACES } from "../lunchPlaces.constants";
import { ServingSpoon } from "./ServingSpoon";
import type { Input } from "../SchoolLunchTrayComposition.schema";
import type { Serving } from "../useLunchState";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  component: Input["plannedComponents"][number];
  serving: Serving;
};

const { well } = LUNCH_PLACES;

/** Food on its way into a slot or in it, over the spoon that brings it. */
export function ServedFood({
  accent,
  component: { id, symbol },
  serving: { foodRise, hasLanded, isUnderway, spoon },
}: Readonly<Props>): ReactNode {
  return (
    <>
      {spoon ? <ServingSpoon {...spoon} componentId={id} /> : undefined}
      {isUnderway || hasLanded ? (
        <g
          data-served-component={id}
          transform={`translate(${well.x} ${well.y - foodRise})`}
        >
          <FoodSymbol symbol={symbol} color={accent} />
        </g>
      ) : undefined}
    </>
  );
}
