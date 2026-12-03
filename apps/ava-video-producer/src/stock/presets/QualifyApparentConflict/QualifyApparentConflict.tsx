import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ContextResolution } from "./ContextResolution/ContextResolution";
import { ContextStatement } from "./ContextStatement";
import { getQualifyApparentConflictTextSlots } from "./getQualifyApparentConflictTextSlots/getQualifyApparentConflictTextSlots";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./QualifyApparentConflict.schema";
import type { ReactNode } from "react";

/** Complete authored context-qualified claims. */
export type Props = GraphicProps & { input: Input };

/** Two original claims resolve into distinct explicitly authored contexts. */
export function QualifyApparentConflict({
  input,
  frame,
  accent,
  ...remainingProps
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getQualifyApparentConflictTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        {input.statements.map((statement, index) => {
          return (
            <ContextStatement
              key={statement.id}
              statement={statement}
              index={index}
              frame={frame}
              accent={accent}
              placement={input.contextPlacement}
            />
          );
        })}
        <ContextResolution
          {...remainingProps}
          input={input}
          frame={frame}
          accent={accent}
        />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
