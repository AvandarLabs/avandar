import { PlacedThesisRow } from "../PlacedThesisRow/PlacedThesisRow";
import css from "./PlacedThesisLine.module.css";
import type { PlacedCopy } from "../../thesisLayout/getThesisLayoutFromContent";
import type { CSSProperties, ReactNode } from "react";

type Props = {
  /** Where the line stands among the supporting lines, from zero. */
  index: number;
  copy: PlacedCopy;
  left: number;
  /** How far the line has entered. Omit it for one that stands there. */
  entrance?: CSSProperties;
};

/** One supporting line of a statement, in as many rows as it needs. */
export function PlacedThesisLine({
  index,
  copy,
  left,
  entrance,
}: Readonly<Props>): ReactNode {
  return (
    <div className={css.placedThesisLine} style={entrance}>
      {copy.rows.map((row, rowIndex) => {
        const name = `line-${index}-${rowIndex}`;
        return (
          <PlacedThesisRow key={name} {...{ name, copy, row, left }}>
            {row.text}
          </PlacedThesisRow>
        );
      })}
    </div>
  );
}
