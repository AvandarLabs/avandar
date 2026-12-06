import { WorkDecompositionCheckedLabel } from "./WorkDecompositionCheckedLabel";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./WorkDecomposition.schema";
import type { ReactNode } from "react";

type ParentProps = GraphicProps & {
  input: Input;
};

type Props = {
  input: Readonly<ParentProps>["input"];
  accent: Readonly<ParentProps>["accent"];
};

/** Renders the work unit and effort labels in authored paint order. */
export function WorkUnitAndEffortLabels(options: Readonly<Props>): ReactNode {
  return (
    <>
      <WorkDecompositionCheckedLabel slotId="unitLabel" />
      {options.input.showEffortValues ? (
        <WorkDecompositionCheckedLabel
          slotId="totalEffort"
          color={options.accent}
        />
      ) : undefined}
    </>
  );
}
