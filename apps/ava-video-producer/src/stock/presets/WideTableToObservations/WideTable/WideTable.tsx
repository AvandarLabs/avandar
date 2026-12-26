import { LeftOutSign } from "./LeftOutSign";
import { SourceMark } from "./SourceMark";
import { WideCards } from "./WideCards";
import { WideWords } from "./WideWords";
import type { MeasuredCell } from "../measuredCellHelpers";
import type { ObservationLayout } from "../observationLayout/observationLayout.types";
import type { Input } from "../WideTableToObservations.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  cells: readonly MeasuredCell[];
  layout: ObservationLayout;
  accent: string;
};

/**
 * The wide table. It stays as it is while its cells have their turn: each one
 * is lit up with its subject and its measure, and one that gets no row is
 * marked as left out.
 */
export function WideTable(props: Readonly<Props>): ReactNode {
  const { input, frame, cells } = props;
  return (
    <g data-wide-table="">
      <WideCards {...props} />
      {input.showSourceGuides
        ? cells.map((cell) => {
            return <SourceMark key={cell.key} {...{ ...props, cell }} />;
          })
        : undefined}
      <WideWords {...props} />
      {cells.map((cell) => {
        return cell.isOmitted && frame >= cell.turn.from ? (
          <LeftOutSign key={cell.key} {...{ ...props, cell }} />
        ) : undefined;
      })}
    </g>
  );
}
