import { Motion } from "../../../../motion";
import { FitText } from "../../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ContrastBand } from "../ContrastBand";
import {
  getAlternativePanel,
  getAlternativePanelContainer,
} from "../getAlternativePanel";
import { ContrastPairBrackets } from "./ContrastPairBrackets";
import { useContrastRowPresentation } from "./useContrastRowPresentation";
import type { TextFitHint } from "../../../textFit/textFit.types";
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
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const radius = scales.corner(presentation.tokens.corner.panel);
  const rise = Motion.mix({ t: presentation.entrance, from: 10, to: 0 });
  const brackets = { rowId: props.row.id, frame: props.frame, presentation };

  return (
    <g
      data-criterion={props.row.id}
      opacity={presentation.entrance}
      transform={`translate(0 ${rise})`}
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
      {presentation.labels.map(({ field, ...label }) => {
        return (
          <g key={field} aria-label={label.text}>
            <FitText
              {...label}
              fit={_getCriterionFit({
                index: props.index,
                field,
                radius,
                rise,
              })}
              maxLines={4}
              breakLongWords
              normalizeWhitespace
              anchor="middle"
            />
          </g>
        );
      })}
    </g>
  );
}

type CriterionFitOptions = {
  index: number;
  field: "label" | "leftText" | "rightText";
  radius: number;
  rise: number;
};

function _getCriterionFit({
  index,
  field,
  radius,
  rise,
}: Readonly<CriterionFitOptions>): TextFitHint {
  const container =
    field === "label"
      ? undefined
      : getAlternativePanelContainer(
          getAlternativePanel(Number(field === "rightText"), radius),
          rise,
        );
  return {
    slotId: `criteria.${index}.${field}`,
    fieldPath: ["criteria", index, field],
    container,
  };
}
