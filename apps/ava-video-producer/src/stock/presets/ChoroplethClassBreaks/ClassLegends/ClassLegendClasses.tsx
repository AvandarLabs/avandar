import { ClassLegendRow } from "./ClassLegendRow";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { Input } from "../ChoroplethClassBreaks.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: 0 | 1;
  accent: string;
  box: TextFitContainer;
  card: "surface" | undefined;
};

/** From the upper edge of a card to the baseline and the end of each row. */
const ROWS = {
  low: { y: 114, bottom: 134 },
  high: { y: 150, bottom: 170 },
  missing: { y: 188, bottom: 210 },
};

/** The two classes of a scheme, and the zones without data. */
export function ClassLegendClasses({
  input: { schemes, noDataLabel },
  index,
  accent,
  box,
  card,
}: Readonly<Props>): ReactNode {
  const [min, border, max] = schemes[index].breaks;
  const breaksPath = ["schemes", index, "breaks"];
  const rows = [
    { category: "low", text: `[${min}, ${border})`, fieldPath: breaksPath },
    { category: "high", text: `[${border}, ${max}]`, fieldPath: breaksPath },
    { category: "missing", text: noDataLabel, fieldPath: ["noDataLabel"] },
  ] as const;
  return rows.map(({ category, text, fieldPath }) => {
    const { y, bottom } = ROWS[category];
    return (
      <ClassLegendRow
        key={category}
        {...{ category, text, accent, box, card }}
        y={box.top + y}
        bottom={box.top + bottom}
        fit={{
          slotId: `schemes.${index}.${category}`,
          fieldPath,
          container: box,
        }}
      />
    );
  });
}
