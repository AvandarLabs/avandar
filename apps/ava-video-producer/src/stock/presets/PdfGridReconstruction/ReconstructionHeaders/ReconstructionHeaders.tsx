import { ReconstructionColumnHeader } from "./ReconstructionColumnHeader";
import type { Input } from "../PdfGridReconstruction.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  columnXs: number[];
  width: number;
  isResult: boolean;
};

/** Fixed readable headings travel with the reconstructed columns. */
export function ReconstructionHeaders({
  input,
  columnXs,
  width,
  isResult,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {" "}
      {input.grid.columnLabels.map((label, columnIndex) => {
        return (
          // prettier-ignore
          // Column headings are fixed physical slots that may repeat text.
          // react-doctor-disable-next-line no-array-index-as-key
          <ReconstructionColumnHeader key={columnIndex}
            label={label}
            columnIndex={columnIndex}
            columnX={columnXs[columnIndex]}
            width={width}
            isResult={isResult}
          />
        );
      })}
    </g>
  );
}
