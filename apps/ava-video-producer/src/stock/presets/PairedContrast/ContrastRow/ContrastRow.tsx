import { FitText } from "../../../primitives/FitText/FitText";
import { ContrastBand } from "../ContrastBand";
import { ContrastPairBrackets } from "./ContrastPairBrackets";
import { useContrastRowLabelFits } from "./useContrastRowLabelFits";
import { useContrastRowPresentation } from "./useContrastRowPresentation";
import type { Input } from "../PairedContrast.schema.ts";
import type { ReactNode } from "react";

type Props = {
  row: Input["criteria"][number];
  index: number;
  frame: number;
  accent: string;
  isFocused: boolean;
  showBrackets: boolean;
};
/**
 * Paired baselines keep every criterion readable during the resolved contrast.
 */
export function ContrastRow(props: Readonly<Props>): ReactNode {
  const presentation = useContrastRowPresentation(props);
  const labels = useContrastRowLabelFits(props.index, presentation);
  const brackets = { rowId: props.row.id, frame: props.frame, presentation };

  return (
    <g
      data-criterion={props.row.id}
      opacity={presentation.entrance}
      transform={`translate(0 ${presentation.rise})`}
    >
      {props.isFocused ? (
        <ContrastBand
          criterionId={props.row.id}
          y={presentation.y}
          frame={props.frame}
          accent={props.accent}
        />
      ) : null}
      {props.showBrackets ? <ContrastPairBrackets {...brackets} /> : null}
      {labels.map(({ field, ...label }) => {
        return (
          <g key={field} aria-label={label.text}>
            <FitText {...label} />
          </g>
        );
      })}
    </g>
  );
}
