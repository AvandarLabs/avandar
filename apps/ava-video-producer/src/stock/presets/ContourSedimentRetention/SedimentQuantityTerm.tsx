import { useMemo } from "react";
import { QUANTITY_COPY } from "./ContourLabel/contourCopy.constants";
import { ContourLabel } from "./ContourLabel/ContourLabel";
import type { Input } from "./ContourSedimentRetention.schema";
import type { ReactNode } from "react";

type Props = {
  term: "mobilized" | "retained" | "exported";
  value: number;
  copy: Input["copy"];
  /** Left edge of the term's column. */
  x: number;
};

const UNIT_FIELD = ["copy", "unit"];

/** One mass of the balance, under the name of what it counts. */
export function SedimentQuantityTerm({
  term,
  value,
  copy,
  x,
}: Readonly<Props>): ReactNode {
  const places = useMemo(() => {
    return {
      term: { ...QUANTITY_COPY.term, x },
      amount: { ...QUANTITY_COPY.amount, x },
    };
  }, [x]);
  return (
    <>
      <ContourLabel
        slotId={`copy.${term}`}
        text={copy[term]}
        place={places.term}
      />
      <ContourLabel
        slotId={`sediment.${term}.amount`}
        fieldPath={UNIT_FIELD}
        text={`${value} ${copy.unit}`}
        place={places.amount}
      />
    </>
  );
}
