import { FitText } from "../../../primitives/FitText/FitText";
import type { ReactNode } from "react";

type Props = {
  terms: ReadonlyArray<{
    field: "habitat" | "otherLand" | "areaUnit";
    label: string;
    value: string;
  }>;
};

/** Prints the land-balance terms and their totals in the ledger. */
export function HabitatLandBalanceTerms({ terms }: Readonly<Props>): ReactNode {
  return (
    <>
      {terms.map(({ field, label, value }, index) => {
        return (
          <g key={field}>
            <FitText
              text={label}
              fit={{ slotId: `copy.${field}.term`, fieldPath: ["copy", field] }}
              x={32 + index * 310}
              y={512}
              width={276}
              fontSize={12}
              maxLines={3}
              breakLongWords
              normalizeWhitespace
            />
            <FitText
              text={value}
              fit={{
                slotId: `balance.${field}`,
                fieldPath: [
                  field === "areaUnit" ? "landBoundaryHa" : "patches",
                ],
              }}
              x={32 + index * 310}
              y={555}
              width={276}
              fontSize={12}
              maxLines={2}
              breakLongWords
              normalizeWhitespace
            />
          </g>
        );
      })}
    </>
  );
}
