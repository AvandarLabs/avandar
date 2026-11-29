import { AreaDrawing } from "./AreaDrawing";
import { AreaTextSlots } from "./AreaTextSlots";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ProportionalSymbolArea.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/** Equal-area unit tiles reshape into circles at fixed authored sites. */
export function ProportionalSymbolArea({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <AreaTextSlots input={input}>
      <AreaDrawing frame={frame} input={input} accent={accent} />
    </AreaTextSlots>
  );
}
