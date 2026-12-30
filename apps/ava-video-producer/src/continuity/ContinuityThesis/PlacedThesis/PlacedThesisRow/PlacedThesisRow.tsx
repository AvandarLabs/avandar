import css from "./PlacedThesisRow.module.css";
import type { PlacedCopy } from "../../thesisLayout/getThesisLayoutFromContent";
import type { ReactNode } from "react";

type Props = {
  /** Which row of the statement it is, for example `line-0-1`. */
  name: string;
  copy: PlacedCopy;
  row: PlacedCopy["rows"][number];
  left: number;
  children: ReactNode;
};

/** One row of a statement's words, at its place on the stage. */
export function PlacedThesisRow({
  name,
  copy,
  row,
  left,
  children,
}: Readonly<Props>): ReactNode {
  return (
    <div
      className={css.placedThesisRow}
      data-thesis-row={name}
      style={{ ...copy.style, left, top: row.top }}
    >
      {children}
    </div>
  );
}
