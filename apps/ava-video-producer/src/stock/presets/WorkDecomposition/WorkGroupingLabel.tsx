import { WorkDecompositionCheckedLabel } from "./WorkDecompositionCheckedLabel";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { ReactNode } from "react";

type Props = {
  accent: GraphicProps["accent"];
};

/** Renders the work grouping label in authored paint order. */
export function WorkGroupingLabel(options: Readonly<Props>): ReactNode {
  return (
    <WorkDecompositionCheckedLabel
      slotId="groupingLabel"
      color={options.accent}
    />
  );
}
