import { SceneLabel } from "../SceneLabel";
import type { Input } from "../ContourSedimentRetention.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  exported: number;
};

/** Paints the mobilized, retained, and exported sediment quantities. */
export function SedimentQuantityTerms({
  input,
  exported,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {(
        [
          { term: "mobilized", value: input.sediment.mobilizedKg },
          { term: "retained", value: input.sediment.retainedKg },
          { term: "exported", value: exported },
        ] as const
      ).map(({ term, value }, index) => {
        return (
          <g key={term}>
            <SceneLabel
              fit={{ slotId: `copy.${term}`, fieldPath: ["copy", term] }}
              text={input.copy[term]}
              x={45 + index * 300}
              y={470}
              width={265}
              lines={3}
            />
            <SceneLabel
              fit={{
                slotId: `sediment.${term}.amount`,
                fieldPath: ["copy", "unit"],
              }}
              text={`${value} ${input.copy.unit}`}
              x={45 + index * 300}
              y={520}
              width={265}
            />
          </g>
        );
      })}
    </>
  );
}
