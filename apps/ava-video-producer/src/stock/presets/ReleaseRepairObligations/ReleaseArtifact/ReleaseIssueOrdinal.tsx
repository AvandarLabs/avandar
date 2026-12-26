import { ReleaseOrdinalText } from "../ReleaseOrdinalText";
import { getReleaseIssueTabRect } from "./getReleaseIssueTabRect";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { getVisibleReleaseIssueRowsFromInput } from "../getVisibleReleaseIssueRowsFromInput";
import type { Input } from "../ReleaseRepairObligations.schema";
import type { ReactNode } from "react";

type ParentProps = {
  input: Input;
  frame: number;
  accent: string;
  artifactX: number;
};

type Props = {
  input: Input;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  artifactX: Readonly<ParentProps>["artifactX"];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  y: ReturnType<typeof getVisibleReleaseIssueRowsFromInput>[number]["y"];
  ordinal: ReturnType<
    typeof getVisibleReleaseIssueRowsFromInput
  >[number]["ordinal"];
};

function _getOrdinalFit({
  options,
  hasTab,
}: Readonly<{ options: Readonly<Props>; hasTab: boolean }>): TextFitHint {
  const index = options.ordinal - 1;
  const rect = getReleaseIssueTabRect({
    artifactX: options.artifactX,
    y: options.y,
  });
  const sketch = hasTab
    ? options.tokens.sketch.box
    : options.tokens.sketch.shape;
  const roughGeometry = hasTab ? "rough-box" : "rough-shape";
  return {
    slotId: `issues.${index}.artifact.ordinal`,
    fieldPath: ["issues", index],
    container: hasTab
      ? {
          left: rect.x,
          top: rect.y,
          width: rect.width,
          height: rect.height,
          radius: options.scales.corner(2),
          stroke: 0.5,
        }
      : undefined,
    unsupportedGeometry: sketch.roughness ? roughGeometry : undefined,
  };
}

/** Paints the issue ordinal inside its tab or margin notch. */
export function ReleaseIssueOrdinal(options: Readonly<Props>): ReactNode {
  const hasTab = options.input.issueMarks === "tabs";
  return (
    <ReleaseOrdinalText
      notch={
        hasTab
          ? undefined
          : {
              x: options.artifactX,
              y: options.y,
              halfStroke:
                options.scales.stroke(options.tokens.stroke.default) / 2,
            }
      }
      fit={_getOrdinalFit({ options, hasTab })}
    >
      <text
        x={options.artifactX + 5}
        y={options.y + 4}
        textAnchor="middle"
        fontFamily={options.tokens.text.graphic.data.fontFamily}
        fontWeight={options.tokens.text.graphic.data.fontWeight}
        fontSize={options.tokens.text.graphic.data.fontSize}
        fill={options.tokens.text.graphic.data.color}
      >
        {options.ordinal}
      </text>
    </ReleaseOrdinalText>
  );
}
