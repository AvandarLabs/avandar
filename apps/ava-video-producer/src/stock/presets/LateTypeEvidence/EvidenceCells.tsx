import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EvidenceGeometry } from "./EvidenceGeometry";
import { EvidenceOutputCell } from "./EvidenceOutputCell";
import { EvidenceSourceCell } from "./EvidenceSourceCell/EvidenceSourceCell";
import type { Input } from "./LateTypeEvidence.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  background: string;
};

/** Two separate column slots retain all authored rows through type review. */
export function EvidenceCells({
  input,
  frame,
  accent,
  background,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      {input.values.map((value, index) => {
        return (
          <g key={`${index}:${value}`}>
            <StockRect
              x={EvidenceGeometry.cell(index).x}
              y={EvidenceGeometry.cell(index).y}
              width={EvidenceGeometry.cell(index).width}
              height={EvidenceGeometry.cell(index).height}
              fill="none"
              stroke={tokens.color.line}
            />
            <StockRect
              x={EvidenceGeometry.cell(index, true).x}
              y={EvidenceGeometry.cell(index).y}
              width={EvidenceGeometry.cell(index).width}
              height={EvidenceGeometry.cell(index).height}
              fill="none"
              stroke={tokens.color.line}
            />
            <EvidenceSourceCell input={input} index={index} frame={frame} />
            <EvidenceOutputCell
              input={input}
              index={index}
              frame={frame}
              accent={accent}
              background={background}
            />
          </g>
        );
      })}
    </g>
  );
}
