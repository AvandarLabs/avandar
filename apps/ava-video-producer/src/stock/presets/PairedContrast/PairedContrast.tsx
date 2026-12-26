import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ContrastAlternative } from "./ContrastAlternative/ContrastAlternative";
import { ContrastHeading } from "./ContrastHeading";
import { ContrastRow } from "./ContrastRow/ContrastRow";
import { getContrastLineCountsFromInput } from "./ContrastRowLayout/getContrastLineCountsFromInput";
import { getContrastRowLayout } from "./ContrastRowLayout/getContrastRowLayout/getContrastRowLayout";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PairedContrast.schema";
import type { ReactNode } from "react";
/** Frame-controlled paired comparison and complete authored content. */
export type Props = GraphicProps & { input: Input };
/** Equal alternatives separate around one shared authored question. */
export function PairedContrast({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const role = tokens.text.graphic.data;
  const layout = getContrastRowLayout({
    ...getContrastLineCountsFromInput({ input, role }),
    lineHeight: role.lineHeight ?? 1.3,
    strokeWidth: scales.stroke(tokens.stroke.default),
  });
  return (
    <g>
      <ContrastHeading
        frame={frame}
        input={input}
        footerBaseline={layout.footer.baseline}
      />
      {input.alternatives.map((alternative, index) => {
        return (
          <ContrastAlternative
            key={alternative.id}
            {...{ alternative, index, frame, accent }}
          />
        );
      })}
      {input.criteria.map((row, index) => {
        return (
          <ContrastRow
            key={row.id}
            {...{ row, index, frame }}
            layout={layout.rows[index]}
            isFocused={row.id === input.focusCriterionId}
            showBrackets={input.showPairBrackets}
          />
        );
      })}
    </g>
  );
}
