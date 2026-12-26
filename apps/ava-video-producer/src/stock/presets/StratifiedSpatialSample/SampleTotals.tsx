import { SampleTotal } from "./SampleTotal";
import type { ReactNode } from "react";

type Props = { frame: number; counts: readonly number[] };

/** Paints the selected, eligible and unsampled counts. */
export function SampleTotals({ frame, counts }: Readonly<Props>): ReactNode {
  const fields = ["selectedSiteIds", "sites", "selectedSiteIds"] as const;
  const names = ["selected", "eligible", "unsampled"] as const;
  return (
    <>
      {counts.map((quantity, index) => {
        return (
          <SampleTotal
            key={names[index]}
            {...{
              frame,
              quantity,
              index,
              field: fields[index],
              name: names[index],
            }}
          />
        );
      })}
    </>
  );
}
