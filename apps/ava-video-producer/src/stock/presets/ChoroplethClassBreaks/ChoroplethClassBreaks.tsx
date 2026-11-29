import { ClassDrawing } from "./ClassDrawing";
import { ClassTextSlots } from "./ClassTextSlots";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ChoroplethClassBreaks.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/** Moving authored thresholds recolor fixed schematic observations. */
export function ChoroplethClassBreaks({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <ClassTextSlots input={input}>
      <ClassDrawing frame={frame} input={input} accent={accent} />
    </ClassTextSlots>
  );
}
