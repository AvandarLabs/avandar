import { propEq } from "@avandar/utils";
import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SceneLabel } from "./SceneLabel";
import type { Input } from "./MissedVisitReconnect.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  outcome: Input["cases"][number]["outcome"];
  index: number;
};

/** Paints the outcome fraction and its caption on the same ledger rail. */
export function ReconnectOutcomeLabels({
  input,
  outcome,
  index,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <>
      <MeasuredSvgText
        role="label"
        fit={{
          slotId: `outcomes.${outcome}.count`,
          fieldPath: ["cases"],
        }}
      >
        <text
          x={55 + index * 230}
          y={480}
          fill={tokens.color.text}
          fontSize={tokens.text.graphic.label.fontSize}
          fontFamily={tokens.text.graphic.label.fontFamily}
          fontWeight={tokens.text.graphic.label.fontWeight}
        >
          {input.cases.filter(propEq("outcome", outcome)).length}/
          {input.cases.length}
        </text>
      </MeasuredSvgText>
      <SceneLabel
        fit={{
          slotId: `copy.${outcome}`,
          fieldPath: ["copy", outcome],
        }}
        text={input.copy[outcome]}
        x={22 + index * 230}
        y={505}
        width={215}
        lines={4}
      />
    </>
  );
}
