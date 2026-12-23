import { useMemo } from "react";
import { QUANTITY_COPY } from "./ContourLabel/contourCopy.constants";
import { ContourLabel } from "./ContourLabel/ContourLabel";
import type { Input } from "./ContourSedimentRetention.schema";
import type { ReactNode } from "react";

/** The texts of the three columns, row by row. */
export type QuantityRows = {
  terms: readonly string[];
  amounts: readonly string[];
};

type Props = {
  term: "mobilized" | "retained" | "exported";
  value: number;
  copy: Input["copy"];
  /** What each column counts, and its amount, to share one size each. */
  rows: QuantityRows;
  /** Left edge of the term's column. */
  x: number;
};

const UNIT_FIELD = ["copy", "unit"];

/** One mass of the balance, under the name of what it counts. */
export function SedimentQuantityTerm({
  term,
  value,
  copy,
  rows,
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
        peers={rows.terms}
        place={places.term}
      />
      <ContourLabel
        slotId={`sediment.${term}.amount`}
        fieldPath={UNIT_FIELD}
        text={`${value} ${copy.unit}`}
        peers={rows.amounts}
        place={places.amount}
      />
    </>
  );
}
